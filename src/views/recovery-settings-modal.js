import {
  getMinRestMinutes,
  getRecoveryMinutes,
  getRefreshOnNextDay,
  normalizeMinRestMinutes,
  normalizeRecoveryMinutes
} from '../logic/recovery.js';
import { formatInterval } from '../utils/format-time.js';

function splitMinutes(minutes) {
  const value = Math.max(1, Math.round(Number(minutes) || 1));
  if (value % 1440 === 0) return { value: value / 1440, unit: 'days' };
  if (value % 60 === 0) return { value: value / 60, unit: 'hours' };
  return { value, unit: 'minutes' };
}

function toMinutes(value, unit) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  if (unit === 'days') return Math.round(number * 1440);
  if (unit === 'hours') return Math.round(number * 60);
  return Math.round(number);
}

export function normalizeRecoveryDraft(task) {
  const minRestMinutes = getMinRestMinutes(task);
  return {
    minRestMinutes,
    recoveryMinutes: getRecoveryMinutes(task),
    refreshOnNextDay: getRefreshOnNextDay(task)
  };
}

export function openRecoverySettingsModal(initial, onSave) {
  const draft = {
    ...normalizeRecoveryDraft(initial),
    ...(initial && typeof initial === 'object' ? initial : {})
  };
  const minParts = splitMinutes(draft.minRestMinutes);
  const recoveryParts = splitMinutes(draft.recoveryMinutes);

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card" style="max-width: 440px;">
      <div class="modal-header">
        <h2 class="modal-title">Отдых и восстановление</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <label class="input-label">Минимальный отдых</label>
        <div style="display:flex; gap:8px;">
          <input class="input-field" id="recovery-min-value" type="number" min="1" step="1" value="${minParts.value}" style="flex:1;" />
          <select class="input-field" id="recovery-min-unit" style="width:130px;">
            <option value="minutes" ${minParts.unit === 'minutes' ? 'selected' : ''}>минут</option>
            <option value="hours" ${minParts.unit === 'hours' ? 'selected' : ''}>часов</option>
            <option value="days" ${minParts.unit === 'days' ? 'selected' : ''}>дней</option>
          </select>
        </div>
        <div style="font-size:11px; line-height:1.4; color:var(--text-muted);">
          Пока идёт отдых, задача не показывается в основной колоде.
        </div>

        <label class="input-label">Примерное восстановление</label>
        <div style="display:flex; gap:8px;">
          <input class="input-field" id="recovery-soft-value" type="number" min="1" step="1" value="${recoveryParts.value}" style="flex:1;" />
          <select class="input-field" id="recovery-soft-unit" style="width:130px;">
            <option value="minutes" ${recoveryParts.unit === 'minutes' ? 'selected' : ''}>минут</option>
            <option value="hours" ${recoveryParts.unit === 'hours' ? 'selected' : ''}>часов</option>
            <option value="days" ${recoveryParts.unit === 'days' ? 'selected' : ''}>дней</option>
          </select>
        </div>
        <div style="font-size:11px; line-height:1.4; color:var(--text-muted);">
          После отдыха приоритет растёт плавно, без резкого возврата наверх.
        </div>

        <label style="display:flex; gap:9px; align-items:flex-start; font-size:13px; color:var(--text-main);">
          <input id="recovery-next-day" type="checkbox" ${draft.refreshOnNextDay ? 'checked' : ''} style="margin-top:3px;" />
          <span>Обновлять на следующий день</span>
        </label>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="close">Отмена</button>
        <button class="btn-save completion-submit" type="button" data-action="save">Сохранить</button>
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

  overlay.querySelector('[data-action="save"]').addEventListener('click', () => {
    const minRestMinutes = toMinutes(
      overlay.querySelector('#recovery-min-value').value,
      overlay.querySelector('#recovery-min-unit').value
    );
    const recoveryMinutes = toMinutes(
      overlay.querySelector('#recovery-soft-value').value,
      overlay.querySelector('#recovery-soft-unit').value
    );

    if (minRestMinutes < 1) {
      alert('Минимальный отдых должен быть хотя бы 1 минута.');
      return;
    }
    if (recoveryMinutes < minRestMinutes) {
      alert('Примерное восстановление не может быть меньше минимального отдыха.');
      return;
    }

    const result = {
      minRestMinutes: normalizeMinRestMinutes(minRestMinutes),
      recoveryMinutes: normalizeRecoveryMinutes(recoveryMinutes, minRestMinutes),
      refreshOnNextDay: overlay.querySelector('#recovery-next-day').checked
    };
    close();
    if (typeof onSave === 'function') onSave(result);
  });
}

export function recoverySummary(draft) {
  const min = Math.max(1, Number(draft && draft.minRestMinutes) || 1440);
  const recovery = Math.max(min, Number(draft && draft.recoveryMinutes) || min);
  return `отдых ${formatInterval(min)} · восстановление ${formatInterval(recovery)}`;
}
