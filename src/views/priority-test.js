import { getMoodTasks } from '../logic/priority-tasks.js';
import {
  restoreCalibrationSession,
  pickNextPair,
  applyCalibrationChoice,
  applyCalibrationDraw,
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
import { incrementCalibrationCounts } from '../data/calibration-stats.js';
import { getMoodSorting, getSortingPreferences } from '../logic/tinder-ranking.js';
import { getTempoSummary } from '../logic/tempo-profile.js';
import { saveMoodSorting } from '../data/mood-sorting.js';
import { tuneSortingWeights } from '../logic/calibration-weights.js';
import { saveTasksTreeWithRecovery, isQuotaError } from '../utils/media-compaction.js';
import { findNodeById } from '../data/task-tree-utils.js';
import { timeToScore } from '../logic/task-metrics.js';
import { hydrateImages } from '../utils/image-src.js';
import { escapeHtml, renderPriorityTaskContent } from './priority-card.js';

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

function metricImpactText(task, dimension) {
  if (dimension === 'importance') {
    const value = Number(task.values && task.values.importance);
    return `Важность ${Number.isFinite(value) ? value.toFixed(1) : '—'} ↑`;
  }
  if (dimension === 'time') {
    const value = Number(task.timeScore);
    return `Скорость ${Number.isFinite(value) ? value.toFixed(1) : '—'} ↑`;
  }
  if (dimension === 'difficulty') {
    const value = Number(task.difficulty);
    return `Сложность ${Number.isFinite(value) ? value.toFixed(1) : '—'} ↑`;
  }
  return `Время суток → ${formatClock(task.clockMinutes)}`;
}

function buildImpact(task, other, dimension, sorting) {
  const current = getSortingPreferences(sorting);
  const next = tuneSortingWeights(sorting, dimension, task, other);
  const changes = [];

  if (next) {
    for (const preference of current) {
      const before = Math.round(preference.share * 100);
      const after = Math.round((Number(next[preference.key]) || 0) * 100);
      if (before === after) continue;
      changes.push(`${preference.label.toLowerCase()} ${before}→${after}%`);
    }
  }

  return {
    metric: metricImpactText(task, dimension),
    weights: changes.length
      ? `Веса: ${changes.join(' · ')}`
      : 'Веса не изменятся'
  };
}

function renderChoice(task, dimension, side = '', impact = null) {
  return `
    <button type="button" class="priority-choice ${side ? `side-${side}` : ''}" data-id="${escapeHtml(task.id)}">
      ${renderPriorityTaskContent(task, { dimension, impact })}
    </button>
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
      <div class="priority-header">
        <button class="back-btn" data-action="close" aria-label="Закрыть">←</button>
        <h1 class="priority-title">Калибровка · ${escapeHtml(mood.name)}</h1>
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

  const session = restoreCalibrationSession(loadCalibrationSession(mood.id), tasks);
  let current = null;
  let saving = false;

  function persistSession() {
    try {
      saveCalibrationSession(mood.id, session);
    } catch (err) {
      console.warn('Не удалось сохранить прогресс калибровки', err);
    }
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

  function tuneWeights(dimension, winner, loser) {
    try {
      const sorting = getMoodSorting(mood);
      const nextWeights = tuneSortingWeights(sorting, dimension, winner, loser);
      if (!nextWeights) return;

      const saved = saveMoodSorting(mood.id, {
        weights: nextWeights,
        directions: sorting.directions,
        baseDirections: sorting.baseDirections,
        tempo: sorting.tempo,
        presetId: null
      });
      if (saved) mood.sorting = saved;
    } catch (err) {
      // Автоподстройка весов не должна блокировать саму калибровку.
      console.warn('Не удалось обновить веса сортировки', err);
    }
  }

  screen.innerHTML = `
    <div class="priority-header">
      <button class="back-btn" data-action="close" aria-label="Назад">←</button>
      <h1 class="priority-title">Калибровка · ${escapeHtml(mood.name)}</h1>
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
    progressText.textContent = `Точность: ${progress.displayAccuracyLabel} · сравнений: ${progress.displayComparisons}`;
    finishBtn.disabled = !progress.canFinish;

    screen.querySelectorAll('[data-accuracy]').forEach(label => {
      const level = Number(label.dataset.accuracy);
      label.classList.toggle('is-reached', progress.displayLevel >= level);
      label.classList.toggle('is-current', progress.displayLevel === level);
    });

    renderWeights();
    return progress;
  }

  function renderPair({ resume = false } = {}) {
    current = resume && session.currentPair
      ? session.currentPair
      : pickNextPair(session);

    session.currentPair = current || null;
    persistSession();

    if (!current) {
      pairEl.innerHTML = `
        <div class="priority-center">
          <div class="priority-question">Все доступные пары пройдены</div>
          <div class="priority-empty">Можно завершить и сохранить результат.</div>
        </div>
      `;
      updateProgress();
      return;
    }

    const { dimension, pair } = current;
    const [a, b] = pair;
    const sorting = getMoodSorting(mood);

    pairEl.innerHTML = `
      ${renderChoice(a, dimension, 'a', buildImpact(a, b, dimension, sorting))}
      <div class="priority-center">
        <div class="priority-question">${QUESTION_HTML[dimension]}</div>
        <button class="priority-equal-choice" type="button" data-action="equal" aria-label="Одинаково">=</button>
        <div class="priority-key-hint">← → выбрать · = одинаково</div>
      </div>
      ${renderChoice(b, dimension, 'b', buildImpact(b, a, dimension, sorting))}
    `;

    hydrateImages(pairEl);

    pairEl.querySelectorAll('.priority-choice').forEach(card => {
      card.addEventListener('click', () => choose(card.dataset.id));
    });

    pairEl.querySelector('[data-action="equal"]')?.addEventListener('click', chooseEqual);
    updateProgress();
  }

  function choose(winnerId) {
    if (!current) return;
    const [a, b] = current.pair;
    const winner = a.id === winnerId ? a : b;
    const loser = a.id === winnerId ? b : a;

    if (applyCalibrationChoice(session, current.dimension, winner.id, loser.id)) {
      bumpLifetimeCounts(winner, loser, current.dimension);
      tuneWeights(current.dimension, winner, loser);
      renderPair();
    }
  }

  function chooseEqual() {
    if (!current) return;
    const [a, b] = current.pair;

    if (applyCalibrationDraw(session, current.dimension, a.id, b.id)) {
      bumpLifetimeCounts(a, b, current.dimension);
      renderPair();
    }
  }

  function onKeyDown(event) {
    if (saving || !current) return;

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
