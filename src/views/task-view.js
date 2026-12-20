import { buildNavIndex } from '../store.js';
import { getTasksTree, saveTasksTree } from '../data/tasks-store.js';
import { createPriorityResolver } from '../data/priority-resolver.js';
import { formatTaskDuration, formatLastCompleted, formatCountdown, formatShortDateTime } from '../utils/format-time.js';
import { getTaskNotes } from '../logic/task-notes.js';
import { applyMetricStyle } from '../utils/metric-style.js';
import {
  getCooldownState,
  getLastCompletionAt,
  getDifficultyBreakdown
} from '../logic/cyclic-schedule.js';
import { getScheduleSummary } from '../logic/task-schedule.js';
import { completeSingleTask } from '../data/archive-store.js';
import { getTaskRecoveryState } from '../data/recovery-store.js';
import { getTimerForTask, stopTimer } from '../data/timer-store.js';
import { isQuotaError } from '../utils/media-compaction.js';
import { imageAttrs, hydrateImages } from '../utils/image-src.js';
import { escapeHtml } from '../utils/escape-html.js';
import { fitTextToLines } from '../utils/fit-text.js';
import { ICONS } from '../utils/icons.js';
import { openAddTaskModal, openDeleteTaskModal } from './task-modal.js';
import { openHorizonForTask } from './task-horizon.js';

const taskViewStyle = document.createElement('style');
taskViewStyle.textContent = `
  .task-view-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
    touch-action: pan-y;
    padding: 20px 16px 32px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    box-sizing: border-box;
  }
  .task-view-body > * {
    flex-shrink: 0;
  }
  .task-view-photo {
    width: calc(100% + 32px);
    margin: 0 -16px;
    background: var(--bg-panel);
    border-radius: 0 0 18px 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    border: none;
    border-bottom: 1px solid var(--border);
    box-sizing: border-box;
  }
  .task-view-photo.is-empty {
    height: 180px;
  }
  .task-view-photo img {
    width: 100%;
    height: auto;
    display: block;
  }
  .task-view-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
  }
  .task-view-action-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .task-view-action-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
  }
  .task-view-action-icon svg {
    width: 18px;
    height: 18px;
    stroke: currentColor;
  }
`;
document.head.appendChild(taskViewStyle);

/**
 * Открывает полноэкранный экран деталей задачи.
 * @param {object} task — объект задачи (из nav.byId)
 * @param {function} onChanged — колбэк после изменений (для перерисовки)
 */
export function openTaskView(task, onChanged) {
  const screen = document.createElement('div');
  screen.className = 'task-view-screen';
  screen.style.cssText = `
    position: absolute;
    inset: 0;
    background: var(--bg-main);
    color: var(--text-main);
    z-index: 2000;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-sizing: border-box;
  `;

  // Получаем данные
  const activeMoodId = localStorage.getItem('bonsai-active-mood') || 'default';
  const isFolder = !task.isLeaf;
  const isCyclic = !isFolder && task.type === 'cyclic';
  const canComplete = !isFolder;
  const recoveryState = isCyclic ? getTaskRecoveryState(task) : null;
  const recoveryActive = !!(recoveryState && recoveryState.multiplier < 1);
  const deferralControlled = !!(recoveryState && recoveryState.source === 'deferral');
  const cooldown = getCooldownState(task);
  const isCooling = isCyclic && cooldown.isCooling && !recoveryActive && !deferralControlled;
  const recoveryRemainingMs = recoveryActive ? recoveryState.remainingMs : 0;
  const lastCompletedAt = getLastCompletionAt(task);
  const nav = buildNavIndex(getTasksTree());
  const priority = createPriorityResolver(nav, activeMoodId).resolve(task.id);
  const difficultyInfo = getDifficultyBreakdown(task);

  screen.innerHTML = `
    <div class="screen-header screen-header--padded">
      <button class="back-btn" data-action="close" aria-label="Назад">${ICONS.back}</button>
      <h1 id="task-view-title" class="task-view-title" style="font-size: 20px; font-weight: 700; line-height: 1.2; margin: 0; flex: 1; white-space: normal; overflow-wrap: anywhere;">${task.name}</h1>
    </div>

    <div class="task-view-body">
      
      <!-- Картинка -->
      <div class="task-view-photo ${task.image ? 'has-image' : 'is-empty'}">
        ${task.image
          ? `<img ${imageAttrs(task.image)} alt="" draggable="false" />`
          : `<span style="display: flex; opacity: 0.55;">${isFolder ? ICONS.folder : ICONS.sprout}</span>`}
      </div>

      <!-- Название и описание -->
      <div>
        <h2 style="font-size: 22px; font-weight: 800; margin: 0 0 8px 0;">${task.name}</h2>
        <p style="font-size: 15px; color: var(--text-secondary); margin: 0; line-height: 1.4;">${task.desc || 'Описание отсутствует'}</p>
      </div>

      ${(() => {
        const notes = getTaskNotes(task, 3);
        if (!notes.length) return '';
        return `
          <div>
            <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 6px;">Последние заметки</div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              ${notes.map(note => `
                <div style="padding: 9px 11px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-panel);">
                  ${note.at ? `<div style="font-size: 10px; color: var(--text-muted); margin-bottom: 2px;">${formatShortDateTime(note.at)}</div>` : ''}
                  <div style="font-size: 13px; line-height: 1.35; color: var(--text-secondary); white-space: pre-wrap; overflow-wrap: anywhere;">${escapeHtml(note.text)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      })()}

      <!-- Путь (где находится) -->
      <div style="font-size: 13px; color: var(--text-muted);">
        ${task.path.slice(1).join(' / ') || 'Мои задачи'}
      </div>

      <!-- Инфо-блок -->
      <div style="display: flex; flex-direction: column; gap: 8px; padding: 16px; background: var(--bg-card); border-radius: 16px; border: 1px solid var(--border);">
        <div style="display: flex; justify-content: space-between;">
          <span style="color: var(--text-secondary);">Время</span>
          <span data-metric="time" style="font-weight: 600; color: color-mix(in srgb, var(--accent) 40%, var(--text-main));">${formatTaskDuration(task.duration)}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span style="color: var(--text-secondary);">Важность</span>
          <span data-metric="priority" style="font-weight: 600; color: var(--accent);">
            ${priority.toFixed(1)} / 10.0
            ${isFolder ? '<span style="font-size: 11px; color: var(--text-muted);">(среднее по подзадачам)</span>' : ''}
          </span>
        </div>
        <div style="display: flex; justify-content: space-between; gap: 12px;">
          <span style="color: var(--text-secondary);">Сложность</span>
          <span data-metric="difficulty" style="font-weight: 600; text-align: right; color: color-mix(in srgb, var(--accent) 40%, var(--text-secondary));">
            ${difficultyInfo.effective.toFixed(1)} / 10.0
            <span style="display: block; font-size: 11px; color: var(--text-muted); font-weight: 500;">
              ${difficultyInfo.objective !== null
                ? `оценка ${difficultyInfo.subjective.toFixed(1)} · среднее ${difficultyInfo.objective.toFixed(1)}`
                : 'среднее появится после выполнений'}
            </span>
          </span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span style="color: var(--text-secondary);">Тип</span>
          <span style="font-weight: 600;">${isCyclic ? 'Циклическая' : 'Одноразовая'}</span>
        </div>
        ${isCyclic ? `
          <div style="display: flex; justify-content: space-between; gap: 12px;">
            <span style="color: var(--text-secondary);">Расписание</span>
            <span style="font-weight: 600; color: var(--accent); text-align: right;">${getScheduleSummary(task)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; gap: 12px;">
            <span style="color: var(--text-secondary);">Последнее выполнение</span>
            <span style="font-weight: 600; text-align: right;">${formatLastCompleted(lastCompletedAt)}</span>
          </div>
          ${(recoveryRemainingMs > 0 || isCooling) ? `
            <div style="display: flex; justify-content: space-between; gap: 12px;">
              <span style="color: var(--text-secondary);">Восстановление через</span>
              <span style="font-weight: 600; color: var(--accent); text-align: right;">${formatCountdown(recoveryRemainingMs > 0 ? recoveryRemainingMs : cooldown.remainingMs)}</span>
            </div>
          ` : ''}
        ` : ''}
      </div>

      <!-- Кнопки действий -->
      <div class="task-view-actions">
        <button id="tv-complete" class="btn-save" style="background: var(--accent); color: var(--bg-main); ${canComplete ? '' : 'opacity: 0.45; cursor: not-allowed;'}" ${canComplete ? '' : 'disabled'}>
          ${canComplete ? 'Выполнить' : 'Сначала закрой подзадачи'}
        </button>
        
        <button id="tv-edit" class="btn-save task-view-action-btn" style="background: var(--bg-panel); color: var(--text-main);">
          <span class="task-view-action-icon" aria-hidden="true">${ICONS.edit}</span>
          Редактировать
        </button>
        
        <button id="tv-subtask" class="btn-save task-view-action-btn" style="background: var(--bg-panel); color: var(--text-main);">
          <span class="task-view-action-icon" aria-hidden="true">${ICONS.plus}</span>
          Добавить подзадачу
        </button>
        
        <button id="tv-delete" class="btn-save task-view-action-btn" style="background: #e5484d; color: white;">
          <span class="task-view-action-icon" aria-hidden="true">${ICONS.trash}</span>
          Удалить
        </button>
      </div>
    </div>
  `;

  document.getElementById('app').appendChild(screen);
  fitTextToLines(screen.querySelector('#task-view-title'), {
    maxSize: 20,
    minSize: 14,
    maxLines: 2
  });
  hydrateImages(screen);

  applyMetricStyle(screen.querySelector('[data-metric="time"]'), task.timeScore);
  applyMetricStyle(screen.querySelector('[data-metric="priority"]'), priority);
  applyMetricStyle(screen.querySelector('[data-metric="difficulty"]'), difficultyInfo.effective);

  const close = () => {
    screen.remove();
    if (typeof onChanged === 'function') onChanged();
  };

  // Закрыть
  screen.querySelector('[data-action="close"]').addEventListener('click', close);

  // Выполнить задачу
  screen.querySelector('#tv-complete')?.addEventListener('click', async () => {
    if (!canComplete) return;

    if (isCyclic) {
      import('./completion-modal.js').then(({ openCompletionModal }) => {
        openCompletionModal(task, activeMoodId, () => {
          close();
          openHorizonForTask(task.id, { reason: 'completed' });
        });
      });
      return;
    }

    const confirmed = window.confirm(
      `Выполнить задачу «${task.name}»?\nОна уйдёт в архив.`
    );
    if (!confirmed) return;

    try {
      if (getTimerForTask(task.id)) stopTimer(task.id);
      await completeSingleTask(task, activeMoodId);
      close();
    } catch (err) {
      console.error('Не удалось выполнить задачу', err);
      alert(isQuotaError(err)
        ? 'Не хватает места для сохранения. Уменьши или удали фото.'
        : 'Не удалось выполнить задачу. Попробуй ещё раз.');
    }
  });

  // Редактировать
  screen.querySelector('#tv-edit')?.addEventListener('click', () => {
    import('./task-modal.js').then(({ openEditTaskModal }) => {
      openEditTaskModal(task, () => {
        close();
        if (typeof onChanged === 'function') onChanged();
      });
    });
  });

  // Добавить подзадачу (открываем полноценную модалку добавления)
  screen.querySelector('#tv-subtask')?.addEventListener('click', () => {
    // Задача станет папкой, поэтому добавляем в неё (по имени)
    openAddTaskModal(task.name, () => {
      close();
      if (typeof onChanged === 'function') onChanged();
    });
  });

  // Удалить
  screen.querySelector('#tv-delete')?.addEventListener('click', () => {
    openDeleteTaskModal(task, close);
  });
}
