import { getLog } from '../data/archive-store.js';
import { getActivityLog } from '../data/activity-store.js';
import { buildTaskHistory } from '../logic/task-history.js';
import { getNaturalGapMinutes, getRecoveryState } from '../logic/recovery.js';
import { formatInterval, formatShortDateTime, formatTaskDuration } from '../utils/format-time.js';
import { ICONS } from '../utils/icons.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

const REASON_LABELS = {
  done_already: 'Уже выполнена',
  not_yet: 'Время ещё не пришло',
  not_now: 'Не сейчас',
  too_long: 'Слишком долго',
  too_hard: 'Слишком тяжело',
  dont_want: 'Не хочу',
  completed: 'После выполнения'
};

const TIMER_LABELS = {
  start: 'Таймер запущен',
  pause: 'Таймер на паузе',
  resume: 'Таймер продолжен',
  stop: 'Таймер остановлен'
};

function eventTitle(event) {
  if (event.type === 'complete') return 'Выполнено';
  if (event.type === 'timer') return TIMER_LABELS[event.mode] || 'Таймер';
  if (event.type === 'defer') {
    const reason = REASON_LABELS[event.reason] || 'Отложено';
    return `Отложено: ${reason}`;
  }
  if (event.type === 'skip') {
    return `Пропущено: ${REASON_LABELS[event.reason] || 'без причины'}`;
  }
  return 'Событие';
}

function eventNote(event) {
  if (event.type === 'complete') {
    const parts = [];
    if (Number.isFinite(event.actualMinutes)) {
      parts.push(formatTaskDuration({ actual: event.actualMinutes, estimated: event.actualMinutes }));
    }
    if (Number.isFinite(event.difficulty)) {
      parts.push(`сложность ${event.difficulty.toFixed(1)}`);
    }
    return parts.join(' · ');
  }
  if (event.type === 'defer') {
    return event.mode === 'tasks' ? 'горизонт: после задач' : 'горизонт: по времени';
  }
  return '';
}

function eventIcon(event) {
  if (event.type === 'complete') return ICONS.check;
  if (event.type === 'timer') return ICONS.timer;
  if (event.type === 'defer' || event.type === 'skip') return ICONS.x;
  return ICONS.activity;
}

export function openTaskHistoryView(task, options = {}) {
  if (!task) return;

  const history = buildTaskHistory(task.id, getLog(), getActivityLog(), { limit: 100 });
  const stats = history.stats;
  const recovery = task.type === 'cyclic' ? getRecoveryState(task) : null;
  const naturalGap = getNaturalGapMinutes(task);
  const displayRating = options.ratingData && Number.isFinite(Number(options.ratingData.displayRating))
    ? Number(options.ratingData.displayRating)
    : null;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card" style="max-width: 520px;">
      <div class="modal-header">
        <div style="min-width:0; flex:1;">
          <h2 class="modal-title">История задачи</h2>
          <div style="margin-top:3px; font-size:12px; color:var(--text-muted); overflow-wrap:anywhere;">
            ${escapeHtml(task.name)}
          </div>
        </div>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body" style="gap:10px; max-height:70vh; overflow-y:auto;">
        <div class="task-history-stats">
          <div class="task-history-stat">
            <span>Выполнений</span>
            <strong>${stats.completions}</strong>
          </div>
          <div class="task-history-stat">
            <span>Последнее</span>
            <strong>${stats.lastCompletedAt ? formatShortDateTime(stats.lastCompletedAt) : '—'}</strong>
          </div>
          <div class="task-history-stat">
            <span>Среднее время</span>
            <strong>${stats.averageActualMinutes ? formatInterval(stats.averageActualMinutes) : '—'}</strong>
          </div>
          <div class="task-history-stat">
            <span>Обычный ритм</span>
            <strong>${naturalGap ? `раз в ${formatInterval(naturalGap)}` : '—'}</strong>
          </div>
          ${displayRating !== null ? `
            <div class="task-history-stat">
              <span>Текущий рейтинг</span>
              <strong>${displayRating.toFixed(3)}</strong>
            </div>
          ` : ''}
          ${recovery && recovery.multiplier < 1 ? `
            <div class="task-history-stat">
              <span>Восстановление</span>
              <strong>×${recovery.multiplier.toFixed(2)}</strong>
            </div>
          ` : ''}
        </div>

        <div class="task-history-title">События</div>
        ${history.events.length ? `
          <div class="task-history-list">
            ${history.events.map(event => `
              <div class="task-history-row">
                <span class="task-history-icon">${eventIcon(event)}</span>
                <div class="task-history-main">
                  <div class="task-history-event">${escapeHtml(eventTitle(event))}</div>
                  ${eventNote(event) ? `<div class="task-history-note">${escapeHtml(eventNote(event))}</div>` : ''}
                </div>
                <span class="task-history-date">${formatShortDateTime(event.at)}</span>
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="task-history-empty">Пока нет событий по этой задаче.</div>
        `}
      </div>

      <div class="modal-footer">
        <button class="btn-save" type="button" data-action="close" style="padding: 8px 16px; font-size: 14px;">
          Закрыть
        </button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelectorAll('[data-action="close"]').forEach(button => {
    button.addEventListener('click', close);
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  return close;
}
