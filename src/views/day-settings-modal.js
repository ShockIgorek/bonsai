import {
  formatBoundaryMinutes,
  getAutoDayBoundaryMinutes,
  getDayBoundarySettings,
  saveDayBoundarySettings
} from '../logic/day-boundary.js';
import { getActivityHistogram } from '../data/activity-store.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function timeValue(minutes) {
  const value = ((Math.round(Number(minutes) || 0) % 1440) + 1440) % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function parseTime(value, fallback = 240) {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  return Math.max(0, Math.min(1439, Number(match[1]) * 60 + Number(match[2])));
}

export function openDaySettingsModal(onSaved) {
  const settings = getDayBoundarySettings();
  const histogram = getActivityHistogram({ days: 30, bucketMinutes: 5 });
  const autoMinutes = getAutoDayBoundaryMinutes(histogram);
  const autoLabel = autoMinutes === null
    ? 'Пока мало данных — используется ручное время.'
    : `По активности получается ${formatBoundaryMinutes(autoMinutes)}.`;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h2 class="modal-title">Граница нового дня</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div style="font-size: 13px; line-height: 1.45; color: var(--text-secondary);">
          В это время задачи, которые уже отдохнули, возвращаются в колоду.
          Ночью приложение не будет показывать их поверх активного экрана.
        </div>

        <label class="input-label" for="day-boundary-time">Ручное время</label>
        <input class="input-field" id="day-boundary-time" type="time" value="${timeValue(settings.minutes)}" />

        <label style="display: flex; align-items: flex-start; gap: 10px; font-size: 14px; color: var(--text-main); cursor: pointer;">
          <input id="day-boundary-auto" type="checkbox" ${settings.mode === 'auto' ? 'checked' : ''} style="margin-top: 3px;" />
          <span>
            Рассчитывать автоматически
            <span style="display: block; margin-top: 3px; font-size: 11px; line-height: 1.35; color: var(--text-muted);">
              ${escapeHtml(autoLabel)}
            </span>
          </span>
        </label>

        <div style="font-size: 11px; line-height: 1.4; color: var(--text-muted);">
          Авторежим ищет самый тихий период за последние 30 дней и берёт его середину.
          Если данных мало, остаётся ручное время.
        </div>
      </div>

      <div class="modal-footer">
        <button class="btn-save" type="button" data-action="save">Сохранить</button>
      </div>
    </div>
  `;

  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();
  const timeInput = overlay.querySelector('#day-boundary-time');
  const autoInput = overlay.querySelector('#day-boundary-auto');

  const syncDisabled = () => {
    timeInput.disabled = autoInput.checked && autoMinutes !== null;
  };
  autoInput.addEventListener('change', syncDisabled);
  syncDisabled();

  overlay.querySelectorAll('[data-action="close"]').forEach(button => {
    button.addEventListener('click', close);
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  overlay.querySelector('[data-action="save"]').addEventListener('click', () => {
    const saved = saveDayBoundarySettings({
      mode: autoInput.checked ? 'auto' : 'manual',
      minutes: parseTime(timeInput.value, settings.minutes)
    });
    close();
    if (typeof onSaved === 'function') onSaved(saved);
  });
}
