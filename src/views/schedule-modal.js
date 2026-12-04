import { formatInterval } from '../utils/format-time.js';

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

/**
 * Модалка расписания циклической задачи. Только интервал.
 * onSave({ intervalMinutes })
 */
export function openScheduleModal(initial, onSave) {
  const intervalMinutes = Math.max(1, Number(initial && initial.intervalMinutes) || 1440);
  const parts = splitInterval(intervalMinutes);

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card schedule-modal" style="max-height: 92vh;">
      <div class="modal-header">
        <h2 class="modal-title">Расписание</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body" style="overflow-y: auto;">
        <div id="schedule-error" class="schedule-error" style="display: none;"></div>

        <label class="input-label">Повторять каждые</label>
        <div class="schedule-grid schedule-grid-3">
          <label class="schedule-field">
            <input class="input-field" id="schedule-interval-days" type="number" min="0" value="${parts.days}" />
            <span>дн.</span>
          </label>
          <label class="schedule-field">
            <input class="input-field" id="schedule-interval-hours" type="number" min="0" max="23" value="${parts.hours}" />
            <span>ч.</span>
          </label>
          <label class="schedule-field">
            <input class="input-field" id="schedule-interval-minutes" type="number" min="0" max="59" value="${parts.minutes}" />
            <span>мин.</span>
          </label>
        </div>

        <div id="schedule-preview" class="schedule-preview"></div>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="cancel">Отмена</button>
        <button class="btn-save completion-submit" type="button" data-action="save">Сохранить</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const errorEl = overlay.querySelector('#schedule-error');
  const previewEl = overlay.querySelector('#schedule-preview');

  function readIntervalMinutes() {
    return joinInterval(
      overlay.querySelector('#schedule-interval-days').value,
      overlay.querySelector('#schedule-interval-hours').value,
      overlay.querySelector('#schedule-interval-minutes').value
    );
  }

  function refresh() {
    const minutes = readIntervalMinutes();
    const message = minutes <= 0 ? 'Интервал должен быть больше нуля' : '';
    errorEl.textContent = message;
    errorEl.style.display = message ? 'block' : 'none';
    previewEl.innerHTML = minutes > 0
      ? `<span>Повтор каждые ${formatInterval(minutes)}</span>`
      : '';
  }

  ['#schedule-interval-days', '#schedule-interval-hours', '#schedule-interval-minutes']
    .forEach(selector => {
      overlay.querySelector(selector).addEventListener('input', refresh);
    });

  const close = () => overlay.remove();

  const save = () => {
    const minutes = readIntervalMinutes();
    if (minutes <= 0) {
      refresh();
      return;
    }
    if (typeof onSave === 'function') onSave({ intervalMinutes: Math.max(1, minutes) });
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
