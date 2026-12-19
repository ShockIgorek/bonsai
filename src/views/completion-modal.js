import { getTasksTree } from '../data/tasks-store.js';
import { saveTasksTreeWithRecovery, isQuotaError } from '../utils/media-compaction.js';
import { logCompletion } from '../data/archive-store.js';
import { getDifficultyBreakdown } from '../logic/cyclic-schedule.js';
import { DIFFICULTY_LEVELS } from '../logic/difficulty.js';
import { applyActualTimeStats } from '../logic/task-time.js';
import {
  getTimerForTask,
  getTimerElapsedMs,
  pauseTimer,
  resumeTimer,
  stopTimer
} from '../data/timer-store.js';
import {
  formatTimerClock,
  formatTaskDuration,
  formatShortDateTime,
  getTaskEstimateMinutes
} from '../utils/format-time.js';
import { getTaskNotes } from '../logic/task-notes.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

/**
 * Модалка выполнения циклической задачи.
 * Сложность обязательна: легко / средне / тяжело.
 */
export function openCompletionModal(task, moodId, onDone) {
  const difficultyInfo = getDifficultyBreakdown(task);
  let selectedDifficulty = null;

  const estimateMinutes = getTaskEstimateMinutes(task.duration);
  const prefillMinutes = Math.max(1, Math.round(estimateMinutes));

  let activeTimer = getTimerForTask(task.id);
  const resumeAfterCancel = !!(activeTimer && !activeTimer.isPaused);

  const lastNotes = getTaskNotes(task, 3);

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card completion-modal">
      <div class="modal-header">
        <h2 class="modal-title">Выполнить задачу</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div>
          <div class="completion-task-name">${escapeHtml(task.name)}</div>
          ${task.path && task.path.length ? `<div class="completion-task-path">${escapeHtml(task.path.slice(0, -1).join(' / '))}</div>` : ''}
        </div>

        <div class="completion-section">
          <div class="completion-section-title">Заметка</div>
          <textarea
            id="completion-note"
            class="completion-note-input"
            rows="3"
            maxlength="500"
            placeholder="Как прошло? Необязательно"
          ></textarea>
          ${lastNotes.length ? `
            <div class="completion-notes">
              <div class="completion-notes-title">Последние заметки</div>
              ${lastNotes.map(note => `
                <div class="completion-note-item">
                  ${note.at ? `<span class="completion-note-date">${formatShortDateTime(note.at)}</span>` : ''}
                  <span class="completion-note-text">${escapeHtml(note.text)}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

          <div class="completion-section">
            <div class="completion-section-title">Время</div>

            ${activeTimer ? `
              <div class="completion-timer-line">
                <span>По таймеру</span>
                <strong id="completion-timer-display">${formatTimerClock(getTimerElapsedMs(activeTimer))}</strong>
              </div>
              <label class="completion-check">
                <input id="completion-use-timer" type="checkbox" checked />
                Использовать это время
              </label>
            ` : ''}

            <div id="completion-manual-time" style="display: ${activeTimer ? 'none' : 'block'};">
              <div class="completion-time-stepper">
                <button type="button" data-action="time-minus" aria-label="Уменьшить время">−</button>
                <input id="completion-actual-minutes" type="number" min="0" step="1" inputmode="decimal" value="${prefillMinutes}" />
                <span class="completion-time-unit">мин</span>
                <button type="button" data-action="time-plus" aria-label="Увеличить время">+</button>
              </div>
              <div class="completion-time-hint">Оценка: ${formatTaskDuration({ estimated: estimateMinutes })}</div>
              <label class="completion-check">
                <input id="completion-save-time" type="checkbox" checked />
                Записать как фактическое
              </label>
            </div>
          </div>

        <div class="completion-section">
          <div class="completion-section-title">Сложность</div>
          <div class="difficulty-levels" data-difficulty-levels>
            ${DIFFICULTY_LEVELS.map(level => `
              <button
                type="button"
                class="difficulty-level"
                data-difficulty-value="${level.value}"
              >${level.label}</button>
            `).join('')}
          </div>
          <div id="completion-difficulty-error" class="completion-time-hint" style="display: none; color: var(--danger);">
            Выбери сложность
          </div>
          <div class="completion-time-hint">
            ${difficultyInfo.objective !== null
              ? `Среднее по задаче: ${difficultyInfo.objective.toFixed(1)} · итог: ${difficultyInfo.effective.toFixed(1)}`
              : 'После оценки задача начнёт накапливать объективную сложность.'}
          </div>
        </div>

      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="cancel">Отмена</button>
        <button class="btn-save completion-submit" type="button" data-action="complete">Выполнить</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  // Пауза таймера после того, как окно уже в DOM: pauseTimer шлёт событие,
  // на которое Тиндер перерисовывается — это не должно ломать открытие окна.
  if (resumeAfterCancel) {
    try {
      pauseTimer(task.id);
      activeTimer = getTimerForTask(task.id);
    } catch (err) {
      console.warn('Не удалось поставить таймер на паузу', err);
    }
  }

  const difficultyButtons = overlay.querySelectorAll('[data-difficulty-value]');
  const difficultyError = overlay.querySelector('#completion-difficulty-error');
  const useTimerEl = overlay.querySelector('#completion-use-timer');
  const manualTimeEl = overlay.querySelector('#completion-manual-time');
  const timeInput = overlay.querySelector('#completion-actual-minutes');
  let timerInterval = null;
  let saving = false;

  const close = ({ resume = true } = {}) => {
    if (timerInterval) clearInterval(timerInterval);
    overlay.remove();
    if (resume && resumeAfterCancel) resumeTimer(task.id);
  };

  difficultyButtons.forEach(button => {
    button.addEventListener('click', () => {
      selectedDifficulty = Number(button.dataset.difficultyValue);
      difficultyButtons.forEach(item => {
        item.classList.toggle('is-active', item === button);
      });
      difficultyError.style.display = 'none';
    });
  });

  if (useTimerEl) {
    useTimerEl.addEventListener('change', () => {
      manualTimeEl.style.display = useTimerEl.checked ? 'none' : 'block';
    });

    timerInterval = window.setInterval(() => {
      const display = overlay.querySelector('#completion-timer-display');
      if (!display) return;

      const timer = getTimerForTask(task.id);
      display.textContent = formatTimerClock(timer ? getTimerElapsedMs(timer) : 0);
    }, 1000);
  }

  function getActualMinutesForSave() {
    const timer = getTimerForTask(task.id);
    const useTimer = useTimerEl ? useTimerEl.checked : false;

    if (useTimer) {
      if (!timer) return null;
      const minutes = getTimerElapsedMs(timer) / 60000;
      return Math.max(0.05, Math.round(minutes * 10) / 10);
    }

    const saveTimeEl = overlay.querySelector('#completion-save-time');
    if (!saveTimeEl || !saveTimeEl.checked) return null;

    const value = Number(timeInput && timeInput.value);
    if (!Number.isFinite(value) || value <= 0) return null;

    return Math.max(0.05, Math.round(value * 10) / 10);
  }

  async function saveCompletion() {
    if (saving) return;

    if (selectedDifficulty === null) {
      difficultyError.style.display = 'block';
      overlay.querySelector('[data-difficulty-levels]')?.scrollIntoView({ block: 'nearest' });
      return;
    }

    const timerForConfirm = getTimerForTask(task.id);
    if (useTimerEl && useTimerEl.checked && timerForConfirm) {
      const confirmed = window.confirm(
        `Записать время по таймеру: ${formatTimerClock(getTimerElapsedMs(timerForConfirm))}?`
      );
      if (!confirmed) return;
    }

    saving = true;
    document.activeElement?.blur?.();

    try {
      const now = Date.now();
      const actualMinutes = getActualMinutesForSave();
      const rating = selectedDifficulty;
      const note = (overlay.querySelector('#completion-note')?.value || '').trim();
      const tree = getTasksTree();

      function findById(node) {
        if (node.id === task.id) return node;
        if (node.children) {
          for (const child of node.children) {
            const found = findById(child);
            if (found) return found;
          }
        }
        return null;
      }

      const node = findById(tree);
      if (node) {
        if (!Array.isArray(node.completionHistory)) node.completionHistory = [];
        node.completionHistory.push({
          at: now,
          difficulty: rating,
          moodId,
          actualMinutes,
          ...(note ? { note } : {})
        });
        if (node.interval) delete node.interval.wakeAdjustedAt;
        applyActualTimeStats(node);
        await saveTasksTreeWithRecovery(tree);
      }

      if (getTimerForTask(task.id)) stopTimer(task.id);

      logCompletion(
        { ...task, type: 'cyclic', path: task.path || [] },
        moodId,
        { difficulty: rating, actualMinutes, note: note || null }
      );

      close({ resume: false });
      if (typeof onDone === 'function') onDone();
    } catch (err) {
      saving = false;
      console.error('Не удалось сохранить выполнение', err);
      alert(isQuotaError(err)
        ? 'Не хватает места для сохранения. Уменьши или удали фото.'
        : 'Не удалось сохранить выполнение. Попробуй ещё раз.');
    }
  }

  overlay.querySelector('[data-action="time-minus"]')?.addEventListener('click', () => {
    if (!timeInput) return;
    const value = Number(timeInput.value) || 0;
    timeInput.value = String(Math.max(0, value - 1));
  });

  overlay.querySelector('[data-action="time-plus"]')?.addEventListener('click', () => {
    if (!timeInput) return;
    const value = Number(timeInput.value) || 0;
    timeInput.value = String(value + 1);
  });

  overlay.querySelector('[data-action="close"]').addEventListener('click', close);
  overlay.querySelector('[data-action="cancel"]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  overlay.querySelector('[data-action="complete"]').addEventListener('click', saveCompletion);
}
