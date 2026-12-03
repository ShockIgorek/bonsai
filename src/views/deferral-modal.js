import { formatInterval } from '../utils/format-time.js';
import { getNextDayBoundary, formatBoundaryMinutes } from '../logic/day-boundary.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function formatMinutes(minutes) {
  const value = Math.max(1, Math.round(Number(minutes) || 1));
  return formatInterval(value);
}

function minutesUntilDayBoundary(now, boundaryMinutes, offsetDays = 0) {
  const next = getNextDayBoundary(now, boundaryMinutes, { inclusive: false });
  const target = next + offsetDays * 24 * 60 * 60 * 1000;
  return Math.max(1, Math.round((target - now) / 60000));
}

export function openDeferralModal(options = {}) {
  const task = options.task || {};
  const onSave = options.onSave;
  const reason = options.reason || 'completed';
  const defaultMinutes = Math.max(1, Math.round(Number(options.defaultMinutes) || 24 * 60));
  const defaultTasks = Math.max(1, Math.round(Number(options.defaultTasks) || 10));
  let mode = options.mode === 'tasks' ? 'tasks' : 'time';
  let minutes = defaultMinutes;
  let tasks = defaultTasks;
  const now = Date.now();
  const boundaryMinutes = Number.isFinite(Number(options.dayBoundaryMinutes))
    ? Number(options.dayBoundaryMinutes)
    : 4 * 60;
  const boundaryLabel = formatBoundaryMinutes(boundaryMinutes);
  const dayPresets = [
    { label: '2 часа', value: 120 },
    { label: '6 часов', value: 360 },
    { label: `Завтра · ${boundaryLabel}`, value: minutesUntilDayBoundary(now, boundaryMinutes, 0) },
    { label: `Через 2 дня · ${boundaryLabel}`, value: minutesUntilDayBoundary(now, boundaryMinutes, 1) },
    { label: `Через 3 дня · ${boundaryLabel}`, value: minutesUntilDayBoundary(now, boundaryMinutes, 2) },
    { label: `Через неделю · ${boundaryLabel}`, value: minutesUntilDayBoundary(now, boundaryMinutes, 6) }
  ];

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card" style="max-width: 460px;">
      <div class="modal-header">
        <div style="min-width:0; flex:1;">
          <h2 class="modal-title">Когда показать снова?</h2>
          <div style="margin-top:3px; font-size:12px; color:var(--text-muted); overflow-wrap:anywhere;">
            ${escapeHtml(task.name || 'Задача')}
          </div>
        </div>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div class="deferral-average">
          ${options.averageText ? escapeHtml(options.averageText) : ''}
        </div>

        <div class="deferral-mode-row">
          <button class="deferral-mode ${mode === 'time' ? 'is-active' : ''}" type="button" data-mode="time">По времени</button>
          <button class="deferral-mode ${mode === 'tasks' ? 'is-active' : ''}" type="button" data-mode="tasks">После задач</button>
        </div>

        <div id="deferral-time-block" style="display:${mode === 'time' ? 'flex' : 'none'}; flex-direction:column; gap:8px;">
          <div class="deferral-stepper">
            <button type="button" data-step-time="-1">−</button>
            <div class="deferral-value" id="deferral-time-value">${formatMinutes(minutes)}</div>
            <button type="button" data-step-time="1">+</button>
          </div>
          <div class="deferral-presets">
            ${dayPresets.map(preset => `
              <button type="button" data-time-preset="${preset.value}">${preset.label}</button>
            `).join('')}
          </div>
        </div>

        <div id="deferral-task-block" style="display:${mode === 'tasks' ? 'flex' : 'none'}; flex-direction:column; gap:8px;">
          <div class="deferral-stepper">
            <button type="button" data-step-tasks="-1">−</button>
            <div class="deferral-value" id="deferral-task-value">${tasks} задач</div>
            <button type="button" data-step-tasks="1">+</button>
          </div>
          <div style="font-size:11px; line-height:1.4; color:var(--text-muted);">
            Считаем только выполненные задачи. Это удобно, когда день непредсказуем по времени.
          </div>
        </div>

        ${reason === 'too_long' || reason === 'too_hard' ? `
          <div class="deferral-hint">
            ${reason === 'too_long'
              ? 'Можно разбить задачу по времени или найти длинный слот.'
              : 'Можно разбить задачу на шаги поменьше.'}
          </div>
        ` : ''}
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="close">Отмена</button>
        <button class="btn-save completion-submit" type="button" data-action="save">Показать позже</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();
  const timeValue = overlay.querySelector('#deferral-time-value');
  const taskValue = overlay.querySelector('#deferral-task-value');
  const timeBlock = overlay.querySelector('#deferral-time-block');
  const taskBlock = overlay.querySelector('#deferral-task-block');

  function refresh() {
    timeValue.textContent = formatMinutes(minutes);
    taskValue.textContent = `${tasks} задач`;
    timeBlock.style.display = mode === 'time' ? 'flex' : 'none';
    taskBlock.style.display = mode === 'tasks' ? 'flex' : 'none';
    overlay.querySelectorAll('[data-mode]').forEach(button => {
      button.classList.toggle('is-active', button.dataset.mode === mode);
    });
  }

  overlay.querySelectorAll('[data-mode]').forEach(button => {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      refresh();
    });
  });

  overlay.querySelectorAll('[data-step-time]').forEach(button => {
    button.addEventListener('click', () => {
      const step = minutes < 120 ? 15 : (minutes < 1440 ? 30 : 60);
      minutes = clamp(minutes + Number(button.dataset.stepTime) * step, 1, 365 * 1440);
      refresh();
    });
  });

  overlay.querySelectorAll('[data-time-preset]').forEach(button => {
    button.addEventListener('click', () => {
      minutes = Number(button.dataset.timePreset) || defaultMinutes;
      mode = 'time';
      refresh();
    });
  });

  overlay.querySelectorAll('[data-step-tasks]').forEach(button => {
    button.addEventListener('click', () => {
      tasks = clamp(tasks + Number(button.dataset.stepTasks), 1, 500);
      refresh();
    });
  });

  overlay.querySelectorAll('[data-action="close"]').forEach(button => {
    button.addEventListener('click', close);
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  overlay.querySelector('[data-action="save"]').addEventListener('click', () => {
    close();
    if (typeof onSave === 'function') {
      onSave({ mode, minutes, tasks, reason });
    }
  });

  refresh();
  return close;
}
