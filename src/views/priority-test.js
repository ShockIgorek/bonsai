import { getMoodTasks } from '../logic/priority-tasks.js';
import {
  restoreCalibrationSession,
  pickNextPair,
  applyCalibrationChoice,
  applyCalibrationDraw,
  skipCalibrationPair,
  captureCalibrationUndo,
  undoCalibrationChoice,
  getCalibrationProgress,
  finalizeCalibrationSession
} from '../logic/calibration-ranking.js';
import { getMoodPriorities, saveMoodPriorities } from '../data/mood-priorities.js';
import { getTasksTree } from '../data/tasks-store.js';
import {
  loadCalibrationSession,
  saveCalibrationSession,
  clearCalibrationSession
} from '../data/calibration-store.js';
import { incrementCalibrationCounts, decrementCalibrationCounts } from '../data/calibration-stats.js';
import { getMoodSorting, getSortingPreferences } from '../logic/tinder-ranking.js';
import { getTempoSummary } from '../logic/tempo-profile.js';
import { saveTasksTreeWithRecovery, isQuotaError } from '../utils/media-compaction.js';
import { findNodeById } from '../data/task-tree-utils.js';
import { timeToScore } from '../logic/task-metrics.js';
import { hydrateImages } from '../utils/image-src.js';
import { escapeHtml, renderPriorityTaskContent } from './priority-card.js';
import { ICONS } from '../utils/icons.js';

const QUESTION_HTML = {
  importance: 'Какая задача <strong>важнее</strong>?',
  time: 'Какую задачу выполнишь <strong>быстрее</strong>?',
  difficulty: 'Какая задача <strong>сложнее</strong>?',
  clock: 'Какую задачу выполнишь <strong>раньше</strong>?'
};

function formatClock(minutes) {
  const value = ((Math.round(Number(minutes) || 0) % 1440) + 1440) % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function renderChoice(task, dimension, side = '') {
  return `
    <div class="priority-choice ${side ? `side-${side}` : ''}" role="button" tabindex="0" data-id="${escapeHtml(task.id)}">
      ${renderPriorityTaskContent(task, { dimension })}
      <button class="priority-nav-open" type="button" data-nav-task="${escapeHtml(task.id)}" aria-label="Открыть в навигации" title="Открыть в навигации">${ICONS.folder}</button>
      <button class="priority-quick-add" type="button" data-quick-add="${escapeHtml(task.id)}" aria-label="Добавить рядом с задачей">${ICONS.plus}</button>
    </div>
  `;
}

async function saveCalibration(mood, result) {
  const tree = getTasksTree();
  let treeChanged = false;

  if (result.time) {
    for (const [taskId, info] of Object.entries(result.time)) {
      if (info.source === 'fact') continue;

      const node = findNodeById(tree, taskId);
      if (!node) continue;

      if (info.minutes !== null && info.minutes !== undefined) {
        node.duration = {
          ...(node.duration || {}),
          estimated: info.minutes,
          calibrated: true
        };
        node.timeScore = timeToScore(info.minutes);
        delete node.sortTimeScore;
        treeChanged = true;
      }

      if (info.sortTimeScore !== null && info.sortTimeScore !== undefined) {
        // Абсолютные минуты не менялись — это всё ещё оценка.
        // Калиброванным является только относительный рейтинг для сортировки.
        node.sortTimeScore = info.sortTimeScore;
        treeChanged = true;
      }
    }
  }

  if (result.difficulty) {
    for (const [taskId, info] of Object.entries(result.difficulty)) {
      if (info.source === 'fact') continue;

      const node = findNodeById(tree, taskId);
      if (!node) continue;

      node.difficulty = info.value;
      node.difficultyCalibrated = true;
      treeChanged = true;
    }
  }

  if (result.clock) {
    const now = Date.now();

    for (const [taskId, info] of Object.entries(result.clock)) {
      if (info.source === 'fact') continue;
      if (!Number.isFinite(Number(info.minutes))) continue;

      const node = findNodeById(tree, taskId);
      if (!node) continue;

      const existing = Array.isArray(node.timeProfileSubjective)
        ? node.timeProfileSubjective
        : [];
      const otherMood = existing.filter(point => point && point.moodId && point.moodId !== mood.id);
      const moodPoints = existing
        .filter(point => !point || !point.moodId || point.moodId === mood.id)
        .map(point => (point ? { ...point, moodId: mood.id } : point));
      const count = Math.max(1, Math.min(10, Number(info.comparisons) || 1));
      const fresh = Array.from({ length: count }, () => ({
        minutes: Math.round(Math.max(0, Math.min(1440, Number(info.minutes)))),
        moodId: mood.id,
        at: now,
        weight: 1
      }));

      node.timeProfileSubjective = [...otherMood, ...[...moodPoints, ...fresh].slice(-10)];
      treeChanged = true;
    }
  }

  if (treeChanged) {
    await saveTasksTreeWithRecovery(tree);
  }

  if (result.importance) {
    const merged = { ...getMoodPriorities(mood.id), ...result.importance };
    saveMoodPriorities(mood.id, merged);
  }
}

/**
 * Полноэкранная калибровка важности, скорости и сложности.
 */
export function openPriorityTest(mood, onDone) {
  const { tasks } = getMoodTasks(mood.id);

  const screen = document.createElement('div');
  screen.className = 'priority-screen';

  if (tasks.length < 2) {
    screen.innerHTML = `
      <div class="screen-header">
        <button class="back-btn" type="button" data-action="close" aria-label="Закрыть">${ICONS.back}</button>
        <h1 class="screen-header-title">Калибровка · ${escapeHtml(mood.name)}</h1>
        <span class="screen-header-side"></span>
      </div>
      <div class="priority-empty">
        Для калибровки нужно минимум 2 видимые задачи.<br>
        Добавь задачи или измени фильтры этого настроения.
      </div>
    `;
    screen.querySelector('[data-action="close"]').addEventListener('click', () => screen.remove());
    document.getElementById('app').appendChild(screen);
    return;
  }

  let session = restoreCalibrationSession(loadCalibrationSession(mood.id), tasks);
  let current = null;
  let saving = false;
  const undoStack = [];

  function persistSession() {
    try {
      saveCalibrationSession(mood.id, session);
    } catch (err) {
      console.warn('Не удалось сохранить прогресс калибровки', err);
    }
  }

  // Задачи изменились (добавили подзадачу или соседнюю): заново собираем
  // список листьев и восстанавливаем прогресс уже на нём.
  function refreshTasks() {
    const { tasks: freshTasks } = getMoodTasks(mood.id);
    session = restoreCalibrationSession(loadCalibrationSession(mood.id), freshTasks);
    current = null;
    undoStack.length = 0;
    renderPair();
  }

  function bumpLifetimeCounts(a, b, dimension) {
    try {
      const next = incrementCalibrationCounts([a.id, b.id], dimension);
      for (const task of session.tasks) {
        if (next[task.id] === undefined) continue;
        task.calibrationCount = next[task.id];
        if (task.calibrationCounts && dimension) {
          task.calibrationCounts[dimension] =
            (Number(task.calibrationCounts[dimension]) || 0) + 1;
        }
      }
    } catch (err) {
      console.warn('Не удалось обновить счётчики калибровки', err);
    }
  }

  screen.innerHTML = `
    <div class="screen-header">
      <button class="back-btn" type="button" data-action="close" aria-label="Назад">${ICONS.back}</button>
      <h1 class="screen-header-title">Калибровка · ${escapeHtml(mood.name)}</h1>
      <button class="priority-finish" type="button" data-action="finish" disabled>Завершить</button>
    </div>
    <div class="priority-progress">
      <div class="priority-progress-track">
        <div class="priority-progress-fill"></div>
      </div>
      <div class="priority-progress-scale">
        <span data-accuracy="1">примерная</span>
        <span data-accuracy="2">средняя</span>
        <span data-accuracy="3">высокая</span>
      </div>
      <div class="priority-progress-text"></div>
      <div class="priority-weights" id="priority-weights"></div>
    </div>
    <div class="priority-pair"></div>
    <div class="priority-footer">
      Выбери карточку или «=», если разницы нет.
      <br>
      <span style="font-size: 11px; color: var(--text-muted);">
        факт — из таймера или выполнения, оценка — субъективное значение.
        <br>
        Время и сложность применяются ко всем настроениям.
        <br>
        Прогресс сохраняется. Задачи с меньшим числом сравнений идут первыми.
      </span>
    </div>
  `;
  document.getElementById('app').appendChild(screen);

  const pairEl = screen.querySelector('.priority-pair');
  const progressFill = screen.querySelector('.priority-progress-fill');
  const progressText = screen.querySelector('.priority-progress-text');
  const weightsEl = screen.querySelector('#priority-weights');
  const finishBtn = screen.querySelector('[data-action="finish"]');

  function renderWeights() {
    const sorting = getMoodSorting(mood);
    const preferences = getSortingPreferences(sorting);
    weightsEl.innerHTML = `
      <div class="priority-weights-title">Текущие веса</div>
      <div class="priority-weights-grid">
        ${preferences.map(preference => `
          <div class="priority-weight">
            <span class="priority-weight-label">${escapeHtml(preference.label)}</span>
            <span class="priority-weight-share">${Math.round(preference.share * 100)}%</span>
            <span class="priority-weight-bar"><i style="width:${Math.max(2, Math.round(preference.share * 100))}%;"></i></span>
          </div>
        `).join('')}
      </div>
      <div class="priority-weights-tempo">${escapeHtml(getTempoSummary(sorting.directions))}</div>
    `;
  }

  function updateProgress() {
    const progress = getCalibrationProgress(session);
    progressFill.style.width = `${Math.round(progress.displayProgress * 100)}%`;
    progressText.textContent = `Ответов: ${progress.displayComparisons} · точность: ${progress.displayAccuracyLabel}`;
    finishBtn.disabled = !progress.canFinish;

    screen.querySelectorAll('[data-accuracy]').forEach(label => {
      const level = Number(label.dataset.accuracy);
      label.classList.toggle('is-reached', progress.displayLevel >= level);
      label.classList.toggle('is-current', progress.displayLevel === level);
    });

    renderWeights();
    updateUndoButton();
    return progress;
  }

  function updateUndoButton() {
    const button = screen.querySelector('[data-action="undo"]');
    if (button) button.disabled = undoStack.length === 0;
  }

  function renderPair({ resume = false } = {}) {
    current = resume && session.currentPair
      ? session.currentPair
      : pickNextPair(session);

    session.currentPair = current || null;
    persistSession();

    if (!current) {
      pairEl.classList.add('is-finished');
      pairEl.innerHTML = `
        <div class="priority-finished">
          <div class="priority-question">Все доступные пары пройдены</div>
          <div class="priority-actions">
            <button class="priority-undo" type="button" data-action="undo" aria-label="Отменить ответ" title="Отменить ответ" ${undoStack.length ? '' : 'disabled'}>${ICONS.undo}</button>
          </div>
          <div class="priority-empty">Можно завершить и сохранить результат.</div>
        </div>
      `;
      pairEl.querySelector('[data-action="undo"]')?.addEventListener('click', undo);
      updateProgress();
      return;
    }

    pairEl.classList.remove('is-finished');

    const { dimension, pair } = current;
    const [a, b] = pair;

    pairEl.innerHTML = `
      ${renderChoice(a, dimension, 'a')}
      <div class="priority-center">
        <div class="priority-question">${QUESTION_HTML[dimension]}</div>
        <div class="priority-actions">
          <button class="priority-undo" type="button" data-action="undo" aria-label="Отменить ответ" title="Отменить ответ" ${undoStack.length ? '' : 'disabled'}>${ICONS.undo}</button>
          <button class="priority-equal-choice" type="button" data-action="equal" aria-label="Одинаково">=</button>
          <button class="priority-skip" type="button" data-action="skip">Не сравнивать</button>
        </div>
        <div class="priority-key-hint">← → выбрать · = одинаково</div>
      </div>
      ${renderChoice(b, dimension, 'b')}
    `;

    hydrateImages(pairEl);

    pairEl.querySelectorAll('.priority-choice').forEach(card => {
      card.addEventListener('click', (event) => {
        if (event.target.closest('[data-quick-add], [data-photo-add], [data-nav-task]')) return;
        choose(card.dataset.id);
      });
      card.addEventListener('keydown', (event) => {
        if (event.target.closest('[data-quick-add], [data-photo-add], [data-nav-task]')) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        choose(card.dataset.id);
      });
    });

    pairEl.querySelectorAll('[data-nav-task]').forEach(button => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const task = [a, b].find(item => item.id === button.dataset.navTask);
        if (task) goToNavigation(task);
      });
    });

    pairEl.querySelectorAll('[data-photo-add]').forEach(button => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const task = [a, b].find(item => item.id === button.dataset.photoAdd);
        if (!task) return;
        import('./task-quick-photo.js').then(({ openTaskPhoto }) => {
          openTaskPhoto(task, (src) => {
            task.image = src;
            renderPair({ resume: true });
          });
        });
      });
    });

    pairEl.querySelectorAll('[data-quick-add]').forEach(button => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const task = [a, b].find(item => item.id === button.dataset.quickAdd);
        if (!task) return;
        import('./task-quick-add.js').then(({ openTaskQuickAdd }) => {
          openTaskQuickAdd(task, () => refreshTasks());
        });
      });
    });

    pairEl.querySelector('[data-action="equal"]')?.addEventListener('click', chooseEqual);
    pairEl.querySelector('[data-action="skip"]')?.addEventListener('click', chooseSkip);
    pairEl.querySelector('[data-action="undo"]')?.addEventListener('click', undo);
    updateProgress();
  }

  function goToNavigation(task) {
    persistSession();

    const targetPath = Array.isArray(task.pathArray) && task.pathArray.length
      ? task.pathArray
      : String(task.path || '').split(' / ').filter(Boolean);

    localStorage.setItem('bonsai-nav-target-path', JSON.stringify(targetPath));
    localStorage.setItem('bonsai-current-mode', 'navigation');
    cleanup();
    import('../router.js').then(router => router.showMainView('navigation'));
  }

  function choose(winnerId) {
    if (!current) return;
    const [a, b] = current.pair;
    const winner = a.id === winnerId ? a : b;
    const loser = a.id === winnerId ? b : a;
    const undo = captureCalibrationUndo(session, current.dimension, a.id, b.id);

    if (applyCalibrationChoice(session, current.dimension, winner.id, loser.id)) {
      if (undo) undoStack.push(undo);
      bumpLifetimeCounts(winner, loser, current.dimension);
      renderPair();
    }
  }

  function chooseSkip() {
    if (!current) return;
    const [a, b] = current.pair;

    if (skipCalibrationPair(session, current.dimension, a.id, b.id)) {
      renderPair();
    }
  }

  function chooseEqual() {
    if (!current) return;
    const [a, b] = current.pair;
    const undo = captureCalibrationUndo(session, current.dimension, a.id, b.id);

    if (applyCalibrationDraw(session, current.dimension, a.id, b.id)) {
      if (undo) undoStack.push(undo);
      bumpLifetimeCounts(a, b, current.dimension);
      renderPair();
    }
  }

  function undo() {
    if (saving) return;
    const record = undoStack.pop();
    if (!record) return;

    try {
      const next = decrementCalibrationCounts([record.aId, record.bId], record.dimension);
      for (const task of session.tasks) {
        if (task.id !== record.aId && task.id !== record.bId) continue;
        task.calibrationCount = next[task.id] ?? 0;
        if (task.calibrationCounts && record.dimension) {
          task.calibrationCounts[record.dimension] = Math.max(
            0,
            (Number(task.calibrationCounts[record.dimension]) || 0) - 1
          );
        }
      }
    } catch (err) {
      console.warn('Не удалось откатить счётчики калибровки', err);
    }

    const restored = undoCalibrationChoice(session, record);
    session.currentPair = restored
      ? { dimension: restored.dimension, pair: restored.pair }
      : null;
    current = session.currentPair;
    renderPair({ resume: true });
  }

  function onKeyDown(event) {
    if (saving) return;

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      undo();
      return;
    }

    if (!current) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      choose(current.pair[0].id);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      choose(current.pair[1].id);
    } else if (event.key === '=' || event.key === '+') {
      event.preventDefault();
      chooseEqual();
    }
  }

  document.addEventListener('keydown', onKeyDown);

  function cleanup() {
    document.removeEventListener('keydown', onKeyDown);
    screen.remove();
  }

  function requestClose() {
    const progress = getCalibrationProgress(session);
    if (progress.comparisons > 0 && !confirm('Выйти из калибровки? Прогресс сохранится, результаты можно будет завершить позже.')) {
      return;
    }
    persistSession();
    cleanup();
  }

  async function finish() {
    if (saving) return;

    const progress = getCalibrationProgress(session);
    if (!progress.canFinish) return;

    if (progress.displayLevel < 3) {
      const ok = confirm(
        `Текущая точность: ${progress.displayAccuracyLabel}.\n` +
        'Завершить и сохранить результат?'
      );
      if (!ok) return;
    }

    saving = true;
    finishBtn.disabled = true;

    try {
      const result = finalizeCalibrationSession(session);
      await saveCalibration(mood, result);
      // Завершённая сессия больше не нужна: следующий запуск начнёт новый круг.
      // Прогресс-бар опирается на накопленные счётчики, поэтому не сбрасывается.
      clearCalibrationSession(mood.id);
      cleanup();
      if (typeof onDone === 'function') onDone();
    } catch (err) {
      saving = false;
      finishBtn.disabled = false;
      console.error('Не удалось сохранить калибровку', err);
      alert(isQuotaError(err)
        ? 'Не хватает места для сохранения. Уменьши или удали фото.'
        : 'Не удалось сохранить калибровку. Попробуй ещё раз.');
    }
  }

  screen.querySelector('[data-action="close"]').addEventListener('click', requestClose);
  finishBtn.addEventListener('click', finish);

  updateProgress();
  renderPair({ resume: true });
}
