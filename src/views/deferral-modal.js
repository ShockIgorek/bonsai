import { formatCountdown, formatInterval, formatShortDateTime } from '../utils/format-time.js';
import { getNextDayBoundary, formatBoundaryMinutes } from '../logic/day-boundary.js';
import { MINUTES_PER_DAY, durationToMinutes, splitDuration } from '../logic/time-units.js';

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

const splitMinutes = splitDuration;
const toMinutes = durationToMinutes;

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
  const averageMinutes = Number.isFinite(Number(options.averageMinutes)) && Number(options.averageMinutes) > 0
    ? Math.round(Number(options.averageMinutes))
    : null;
  const averageTasks = Number.isFinite(Number(options.averageTasks)) && Number(options.averageTasks) > 0
    ? Math.round(Number(options.averageTasks))
    : null;
  let mode = options.mode === 'tasks' ? 'tasks' : 'time';
  let minutes = defaultMinutes;
  let tasks = defaultTasks;
  let hasChosen = false;
  let timeKind = options.timeKind === 'day' ? 'day' : 'custom';
  let dayOffset = Number.isFinite(Number(options.dayOffset)) ? Number(options.dayOffset) : null;
  const now = Date.now();
  const boundaryMinutes = Number.isFinite(Number(options.dayBoundaryMinutes))
    ? Number(options.dayBoundaryMinutes)
    : 4 * 60;
  const boundaryLabel = formatBoundaryMinutes(boundaryMinutes);
  const timeParts = splitMinutes(minutes);
  const dayPresets = [
    ...(averageMinutes ? [{ label: `Среднее · ${formatInterval(averageMinutes)}`, value: averageMinutes }] : []),
    { label: '2 часа', value: 120 },
    { label: '6 часов', value: 360 },
    { label: `Завтра · ${boundaryLabel}`, value: minutesUntilDayBoundary(now, boundaryMinutes, 0), dayOffset: 0 },
    { label: `Через 2 дня · ${boundaryLabel}`, value: minutesUntilDayBoundary(now, boundaryMinutes, 1), dayOffset: 1 },
    { label: `Через 3 дня · ${boundaryLabel}`, value: minutesUntilDayBoundary(now, boundaryMinutes, 2), dayOffset: 2 },
    { label: `Неделя · ${boundaryLabel}`, value: minutesUntilDayBoundary(now, boundaryMinutes, 6), dayOffset: 6 },
    { label: '1 месяц', value: 30 * MINUTES_PER_DAY },
    { label: '3 месяца', value: 90 * MINUTES_PER_DAY },
    { label: '6 месяцев', value: 180 * MINUTES_PER_DAY }
  ];

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card" style="max-width: 480px;">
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
        ${options.averageText ? `<div class="deferral-average">${escapeHtml(options.averageText)}</div>` : ''}

        <div class="deferral-mode-row">
          <button class="deferral-mode ${mode === 'time' ? 'is-active' : ''}" type="button" data-mode="time">По времени</button>
          <button class="deferral-mode ${mode === 'tasks' ? 'is-active' : ''}" type="button" data-mode="tasks">После задач</button>
        </div>

        <div id="deferral-time-block" style="display:${mode === 'time' ? 'flex' : 'none'}; flex-direction:column; gap:8px;">
          <div class="deferral-stepper">
            <button type="button" data-step-time="-1">−</button>
            <div class="deferral-input-row">
              <input class="input-field" id="deferral-time-number" type="number" min="1" step="0.1" value="${timeParts.value}" />
              <select class="input-field" id="deferral-time-unit">
                <option value="minutes" ${timeParts.unit === 'minutes' ? 'selected' : ''}>минут</option>
                <option value="hours" ${timeParts.unit === 'hours' ? 'selected' : ''}>часов</option>
                <option value="days" ${timeParts.unit === 'days' ? 'selected' : ''}>дней</option>
                <option value="months" ${timeParts.unit === 'months' ? 'selected' : ''}>месяцев</option>
              </select>
            </div>
            <button type="button" data-step-time="1">+</button>
          </div>
          <div class="deferral-presets">
            ${dayPresets.map(preset => `
              <button type="button" data-time-preset="${preset.value}" ${preset.dayOffset !== undefined ? `data-day-offset="${preset.dayOffset}"` : ''}>${preset.label}</button>
            `).join('')}
          </div>
        </div>

        <div id="deferral-task-block" style="display:${mode === 'tasks' ? 'flex' : 'none'}; flex-direction:column; gap:8px;">
          <div class="deferral-stepper">
            <button type="button" data-step-tasks="-1">−</button>
            <div class="deferral-input-row">
              <input class="input-field" id="deferral-task-number" type="number" min="1" step="1" value="${tasks}" />
              <span class="deferral-input-suffix">задач</span>
            </div>
            <button type="button" data-step-tasks="1">+</button>
          </div>
          ${averageTasks ? `
            <div class="deferral-presets">
              <button type="button" data-average-tasks="${averageTasks}">Среднее · ${averageTasks} задач</button>
            </div>
          ` : ''}
          <div style="font-size:11px; line-height:1.4; color:var(--text-muted);">
            Считаем только выполненные задачи. Это удобно, когда день непредсказуем по времени.
          </div>
        </div>

        <div class="deferral-preview" id="deferral-preview"></div>

        ${reason === 'too_long' || reason === 'too_hard' ? `
          <div class="deferral-hint">
            ${reason === 'too_long'
              ? 'Можно разбить задачу по времени или найти длинный слот.'
              : 'Можно разбить задачу на шаги поменьше.'}
          </div>
        ` : ''}
      </div>

      <div class="modal-footer completion-footer" style="flex-direction: column; gap: 8px;">
        <button class="btn-save completion-submit" type="button" data-action="save" disabled>Показать позже</button>
        <div id="deferral-choice-hint" style="font-size:11px; line-height:1.35; color:var(--text-muted); text-align:center;">
          Выбери срок или измени значение, чтобы сохранить.
        </div>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();
  const timeBlock = overlay.querySelector('#deferral-time-block');
  const taskBlock = overlay.querySelector('#deferral-task-block');
  const timeNumber = overlay.querySelector('#deferral-time-number');
  const timeUnit = overlay.querySelector('#deferral-time-unit');
  const taskNumber = overlay.querySelector('#deferral-task-number');
  const preview = overlay.querySelector('#deferral-preview');
  const saveBtn = overlay.querySelector('[data-action="save"]');
  const choiceHint = overlay.querySelector('#deferral-choice-hint');

  function readTimeFromInputs() {
    const value = toMinutes(timeNumber.value, timeUnit.value);
    if (value >= 1) minutes = value;
  }

  function syncTimeInputs() {
    const parts = splitMinutes(minutes);
    timeNumber.value = String(parts.value);
    timeUnit.value = parts.unit;
  }

  function refreshSave() {
    saveBtn.disabled = !hasChosen;
    if (choiceHint) choiceHint.style.opacity = hasChosen ? '0.55' : '1';
  }

  function refresh() {
    refreshSave();
    timeBlock.style.display = mode === 'time' ? 'flex' : 'none';
    taskBlock.style.display = mode === 'tasks' ? 'flex' : 'none';
    overlay.querySelectorAll('[data-mode]').forEach(button => {
      button.classList.toggle('is-active', button.dataset.mode === mode);
    });

    if (mode === 'tasks') {
      const value = Math.max(1, Math.round(Number(taskNumber.value) || tasks));
      tasks = value;
      preview.innerHTML = `
        <strong>Исходный вес: после ${tasks} выполненных задач</strong>
        <span>Рейтинг растёт линейно по мере выполнений.</span>
      `;
      return;
    }

    readTimeFromInputs();
    const until = now + minutes * 60 * 1000;
    preview.innerHTML = `
      <strong>Исходный вес: ${formatShortDateTime(until)}</strong>
      <span>через ${formatCountdown(minutes * 60 * 1000)} · ${formatInterval(minutes)}</span>
    `;
  }

  overlay.querySelectorAll('[data-mode]').forEach(button => {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      hasChosen = true;
      refresh();
    });
  });

  timeNumber.addEventListener('input', () => {
    hasChosen = true;
    timeKind = 'custom';
    dayOffset = null;
    refresh();
  });
  timeUnit.addEventListener('change', () => {
    hasChosen = true;
    timeKind = 'custom';
    dayOffset = null;
    readTimeFromInputs();
    refresh();
  });
  taskNumber.addEventListener('input', () => {
    hasChosen = true;
    refresh();
  });

  overlay.querySelectorAll('[data-step-time]').forEach(button => {
    button.addEventListener('click', () => {
      hasChosen = true;
      const currentValue = Math.max(1, Math.round(Number(timeNumber.value) || 1));
      const nextValue = clamp(currentValue + Number(button.dataset.stepTime), 1, 3650 * 31);
      timeNumber.value = String(nextValue);
      timeKind = 'custom';
      dayOffset = null;
      minutes = toMinutes(nextValue, timeUnit.value);
      refresh();
    });
  });

  overlay.querySelectorAll('[data-time-preset]').forEach(button => {
    button.addEventListener('click', () => {
      hasChosen = true;
      minutes = Math.max(1, Number(button.dataset.timePreset) || defaultMinutes);
      timeKind = button.dataset.dayOffset === undefined ? 'custom' : 'day';
      dayOffset = button.dataset.dayOffset === undefined ? null : Number(button.dataset.dayOffset);
      mode = 'time';
      syncTimeInputs();
      refresh();
    });
  });

  overlay.querySelectorAll('[data-step-tasks]').forEach(button => {
    button.addEventListener('click', () => {
      hasChosen = true;
      tasks = clamp(tasks + Number(button.dataset.stepTasks), 1, 500);
      taskNumber.value = String(tasks);
      refresh();
    });
  });

  overlay.querySelector('[data-average-tasks]')?.addEventListener('click', (event) => {
    hasChosen = true;
    tasks = Math.max(1, Number(event.currentTarget.dataset.averageTasks) || defaultTasks);
    taskNumber.value = String(tasks);
    refresh();
  });

  const requestClose = () => {
    const ok = window.confirm(
      'Закрыть без выбора срока?\n\nЗадача получит стандартное восстановление.'
    );
    if (ok) close();
  };

  overlay.querySelectorAll('[data-action="close"]').forEach(button => {
    button.addEventListener('click', requestClose);
  });
  // Клик по фону больше не закрывает окно: срок восстановления
  // нужно выбрать осознанно, а не случайным тапом.

  overlay.querySelector('[data-action="save"]').addEventListener('click', () => {
    if (!hasChosen) return;
    if (mode === 'time') readTimeFromInputs();
    if (mode === 'tasks') tasks = Math.max(1, Math.round(Number(taskNumber.value) || tasks));
    close();
    if (typeof onSave === 'function') {
      onSave({ mode, minutes, tasks, reason, timeKind, dayOffset });
    }
  });

  refresh();
  return close;
}
