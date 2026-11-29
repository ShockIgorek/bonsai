import { formatInterval, formatShortDateTime } from '../utils/format-time.js';
import {
  getQuotaDeadline,
  getQuotaSummary,
  validateQuotaMinGap
} from '../logic/task-schedule.js';

function normalizeDraft(initial) {
  const source = initial || {};
  const quota = source.quota || {};
  const minGap = quota.minGap || { mode: 'time', value: 0 };

  return {
    mode: source.mode === 'quota' ? 'quota' : 'interval',
    intervalMinutes: Math.max(1, Number(source.intervalMinutes) || 1440),
    quota: {
      count: Math.max(1, Math.min(99, Math.floor(Number(quota.count) || 1))),
      period: ['day', 'week', 'month', 'custom'].includes(quota.period) ? quota.period : 'day',
      periodMinutes: Math.max(1, Number(quota.periodMinutes) || 1440),
      minGap: {
        mode: minGap.mode === 'percent' ? 'percent' : 'time',
        value: Math.max(0, Number(minGap.value) || 0)
      }
    }
  };
}

function splitInterval(minutes) {
  const total = Math.max(0, Math.floor(Number(minutes) || 0));
  return {
    days: Math.floor(total / 1440),
    hours: Math.floor((total % 1440) / 60),
    minutes: total % 60
  };
}

function joinInterval(days, hours, minutes) {
  return (Number(days) || 0) * 1440 + (Number(hours) || 0) * 60 + (Number(minutes) || 0);
}

function splitCustomPeriod(minutes) {
  if (minutes >= 1440 && minutes % 1440 === 0) {
    return { value: minutes / 1440, unit: 'days' };
  }
  return { value: Math.max(1, Math.round(minutes / 60)), unit: 'hours' };
}

/**
 * Модалка дополнительных параметров циклической задачи.
 * onSave({ mode, intervalMinutes, quota })
 */
export function openScheduleModal(initial, onSave) {
  const draft = normalizeDraft(initial);
  const intervalParts = splitInterval(draft.intervalMinutes);
  const customParts = splitCustomPeriod(draft.quota.periodMinutes);
  const minGapParts = draft.quota.minGap.mode === 'percent'
    ? { value: draft.quota.minGap.value, unit: 'percent' }
    : (draft.quota.minGap.value >= 60
      ? { value: Math.round((draft.quota.minGap.value / 60) * 10) / 10, unit: 'hours' }
      : { value: draft.quota.minGap.value, unit: 'minutes' });

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card schedule-modal" style="max-height: 92vh;">
      <div class="modal-header">
        <h2 class="modal-title">Дополнительные параметры</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body" style="overflow-y: auto;">
        <div class="schedule-mode-row">
          <button class="schedule-mode-btn ${draft.mode === 'interval' ? 'active' : ''}" type="button" data-mode="interval">Интервал</button>
          <button class="schedule-mode-btn ${draft.mode === 'quota' ? 'active' : ''}" type="button" data-mode="quota">Квота за период</button>
        </div>

        <div id="schedule-error" class="schedule-error" style="display: none;"></div>

        <div id="schedule-interval-block" style="display: ${draft.mode === 'interval' ? 'block' : 'none'};">
          <label class="input-label">Повторять каждые</label>
          <div class="schedule-grid schedule-grid-3">
            <label class="schedule-field">
              <input class="input-field" id="schedule-interval-days" type="number" min="0" value="${intervalParts.days}" />
              <span>дн.</span>
            </label>
            <label class="schedule-field">
              <input class="input-field" id="schedule-interval-hours" type="number" min="0" max="23" value="${intervalParts.hours}" />
              <span>ч.</span>
            </label>
            <label class="schedule-field">
              <input class="input-field" id="schedule-interval-minutes" type="number" min="0" max="59" value="${intervalParts.minutes}" />
              <span>мин.</span>
            </label>
          </div>
        </div>

        <div id="schedule-quota-block" style="display: ${draft.mode === 'quota' ? 'block' : 'none'};">
          <label class="input-label">Сколько раз</label>
          <div class="schedule-grid schedule-grid-2">
            <input class="input-field" id="schedule-quota-count" type="number" min="1" max="99" step="1" value="${draft.quota.count}" />
            <select class="input-field" id="schedule-quota-period">
              <option value="day" ${draft.quota.period === 'day' ? 'selected' : ''}>в день</option>
              <option value="week" ${draft.quota.period === 'week' ? 'selected' : ''}>в неделю</option>
              <option value="month" ${draft.quota.period === 'month' ? 'selected' : ''}>в месяц</option>
              <option value="custom" ${draft.quota.period === 'custom' ? 'selected' : ''}>за свой период</option>
            </select>
          </div>

          <div id="schedule-custom-period" style="display: ${draft.quota.period === 'custom' ? 'block' : 'none'};">
            <label class="input-label">Длина периода</label>
            <div class="schedule-grid schedule-grid-2">
              <input class="input-field" id="schedule-period-value" type="number" min="1" step="1" value="${customParts.value}" />
              <select class="input-field" id="schedule-period-unit">
                <option value="days" ${customParts.unit === 'days' ? 'selected' : ''}>дней</option>
                <option value="hours" ${customParts.unit === 'hours' ? 'selected' : ''}>часов</option>
              </select>
            </div>
          </div>

          <label class="completion-check" style="margin-top: 4px;">
            <input id="schedule-gap-enabled" type="checkbox" ${draft.quota.minGap.value > 0 ? 'checked' : ''} />
            Ограничить частоту
          </label>

          <div id="schedule-gap-block" style="display: ${draft.quota.minGap.value > 0 ? 'block' : 'none'};">
            <label class="input-label">Не чаще, чем раз в</label>
            <div class="schedule-grid schedule-grid-2">
              <input class="input-field" id="schedule-gap-value" type="number" min="0" step="0.5" value="${minGapParts.value}" />
              <select class="input-field" id="schedule-gap-unit">
                <option value="minutes" ${minGapParts.unit === 'minutes' ? 'selected' : ''}>минут</option>
                <option value="hours" ${minGapParts.unit === 'hours' ? 'selected' : ''}>часов</option>
                <option value="percent" ${draft.quota.minGap.mode === 'percent' ? 'selected' : ''}>% периода</option>
              </select>
            </div>
          </div>

          <div id="schedule-preview" class="schedule-preview"></div>
        </div>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="cancel">Отмена</button>
        <button class="btn-save completion-submit" type="button" data-action="save">Сохранить</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const modeButtons = overlay.querySelectorAll('[data-mode]');
  const intervalBlock = overlay.querySelector('#schedule-interval-block');
  const quotaBlock = overlay.querySelector('#schedule-quota-block');
  const customPeriod = overlay.querySelector('#schedule-custom-period');
  const gapEnabled = overlay.querySelector('#schedule-gap-enabled');
  const gapBlock = overlay.querySelector('#schedule-gap-block');
  const gapUnit = overlay.querySelector('#schedule-gap-unit');
  const errorEl = overlay.querySelector('#schedule-error');
  const previewEl = overlay.querySelector('#schedule-preview');
  let mode = draft.mode;

  function readQuota() {
    const period = overlay.querySelector('#schedule-quota-period').value;
    const periodValue = Math.max(1, Number(overlay.querySelector('#schedule-period-value').value) || 1);
    const periodUnit = overlay.querySelector('#schedule-period-unit').value;
    const periodMinutes = period === 'custom'
      ? periodValue * (periodUnit === 'days' ? 1440 : 60)
      : (period === 'week' ? 7 * 1440 : (period === 'month' ? 30 * 1440 : 1440));

    const gapOn = gapEnabled.checked;
    const gapUnitValue = gapUnit.value;
    const gapRaw = Math.max(0, Number(overlay.querySelector('#schedule-gap-value').value) || 0);
    const minGap = !gapOn || gapRaw <= 0
      ? { mode: 'time', value: 0 }
      : (gapUnitValue === 'percent'
        ? { mode: 'percent', value: gapRaw }
        : { mode: 'time', value: gapUnitValue === 'hours' ? gapRaw * 60 : gapRaw });

    return {
      count: Math.max(1, Math.min(99, Math.floor(Number(overlay.querySelector('#schedule-quota-count').value) || 1))),
      period,
      periodMinutes: Math.round(periodMinutes),
      minGap
    };
  }

  function readIntervalMinutes() {
    return joinInterval(
      overlay.querySelector('#schedule-interval-days').value,
      overlay.querySelector('#schedule-interval-hours').value,
      overlay.querySelector('#schedule-interval-minutes').value
    );
  }

  function refresh() {
    intervalBlock.style.display = mode === 'interval' ? 'block' : 'none';
    quotaBlock.style.display = mode === 'quota' ? 'block' : 'none';
    modeButtons.forEach(button => {
      button.classList.toggle('active', button.dataset.mode === mode);
    });

    const period = overlay.querySelector('#schedule-quota-period').value;
    customPeriod.style.display = period === 'custom' ? 'block' : 'none';
    gapBlock.style.display = gapEnabled.checked ? 'block' : 'none';

    const quota = readQuota();
    const validation = validateQuotaMinGap(quota, quota.minGap);
    const intervalEmpty = readIntervalMinutes() <= 0;
    const customEmpty = quota.period === 'custom' && quota.periodMinutes <= 0;
    const message = mode === 'interval' && intervalEmpty
      ? 'Интервал должен быть больше нуля'
      : (mode === 'quota' && customEmpty
        ? 'Длина периода должна быть больше нуля'
        : (mode === 'quota' && !validation.ok ? validation.message : ''));

    errorEl.textContent = message;
    errorEl.style.display = message ? 'block' : 'none';

    if (mode === 'quota' && quota.count > 0) {
      const deadline = getQuotaDeadline(Date.now(), quota);
      previewEl.innerHTML = `<span>Если начать сейчас: ${getQuotaSummary(quota)}</span><strong>дедлайн ${formatShortDateTime(deadline)}</strong>`;
    } else {
      previewEl.innerHTML = `<span>Повтор каждые ${formatInterval(readIntervalMinutes())}</span>`;
    }
  }

  modeButtons.forEach(button => {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      refresh();
    });
  });

  overlay.querySelector('#schedule-quota-period').addEventListener('change', refresh);
  overlay.querySelector('#schedule-period-value').addEventListener('input', refresh);
  overlay.querySelector('#schedule-period-unit').addEventListener('change', refresh);
  overlay.querySelector('#schedule-quota-count').addEventListener('input', refresh);
  gapEnabled.addEventListener('change', refresh);
  gapUnit.addEventListener('change', refresh);
  overlay.querySelector('#schedule-gap-value').addEventListener('input', refresh);
  overlay.querySelector('#schedule-interval-days').addEventListener('input', refresh);
  overlay.querySelector('#schedule-interval-hours').addEventListener('input', refresh);
  overlay.querySelector('#schedule-interval-minutes').addEventListener('input', refresh);

  const close = () => overlay.remove();

  const save = () => {
    const quota = readQuota();
    const intervalMinutes = readIntervalMinutes();
    const validation = validateQuotaMinGap(quota, quota.minGap);

    if (mode === 'interval' && intervalMinutes <= 0) {
      refresh();
      return;
    }
    if (mode === 'quota' && (!validation.ok || quota.periodMinutes <= 0)) {
      refresh();
      return;
    }

    if (typeof onSave === 'function') {
      onSave({
        mode,
        intervalMinutes: Math.max(1, intervalMinutes),
        quota
      });
    }
    close();
  };

  overlay.querySelector('[data-action="save"]').addEventListener('click', save);
  overlay.querySelector('[data-action="cancel"]').addEventListener('click', close);
  overlay.querySelector('[data-action="close"]').addEventListener('click', close);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  refresh();
}
