import {
  getRecoveryMinutes,
  normalizeRecoveryMinutes
} from '../logic/recovery.js';
import { formatInterval } from '../utils/format-time.js';

function roundUnit(value) {
  return Math.round(value * 10) / 10;
}

function splitMinutes(minutes) {
  const value = Math.max(1, Math.round(Number(minutes) || 1));
  if (value >= 30 * 1440) return { value: roundUnit(value / (30 * 1440)), unit: 'months' };
  if (value >= 1440) return { value: roundUnit(value / 1440), unit: 'days' };
  if (value >= 60) return { value: roundUnit(value / 60), unit: 'hours' };
  return { value, unit: 'minutes' };
}

function toMinutes(value, unit) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  if (unit === 'months') return Math.round(number * 30 * 1440);
  if (unit === 'days') return Math.round(number * 1440);
  if (unit === 'hours') return Math.round(number * 60);
  return Math.round(number);
}

export function normalizeRecoveryDraft(task) {
  return {
    recoveryMinutes: getRecoveryMinutes(task),
    minRestMinutes: 1,
    refreshOnNextDay: false
  };
}

export function openRecoverySettingsModal(initial, onSave) {
  const draft = {
    ...normalizeRecoveryDraft(initial),
    ...(initial && typeof initial === 'object' ? initial : {})
  };
  const parts = splitMinutes(draft.recoveryMinutes);

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card" style="max-width: 440px;">
      <div class="modal-header">
        <h2 class="modal-title">Примерное восстановление</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div style="font-size:13px; line-height:1.45; color:var(--text-secondary);">
          После выполнения задача остаётся в колоде, уходит в конец и плавно
          поднимается до обычного веса за это время.
        </div>

        <div style="display:flex; gap:8px;">
          <input class="input-field" id="recovery-soft-value" type="number" min="1" step="0.1" value="${parts.value}" style="flex:1;" />
          <select class="input-field" id="recovery-soft-unit" style="width:140px;">
            <option value="minutes" ${parts.unit === 'minutes' ? 'selected' : ''}>минут</option>
            <option value="hours" ${parts.unit === 'hours' ? 'selected' : ''}>часов</option>
            <option value="days" ${parts.unit === 'days' ? 'selected' : ''}>дней</option>
            <option value="months" ${parts.unit === 'months' ? 'selected' : ''}>месяцев</option>
          </select>
        </div>

        <div style="font-size:11px; line-height:1.4; color:var(--text-muted);">
          Минимум — 1 минута. Это не расписание, а скорость возврата приоритета.
        </div>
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
    const recoveryMinutes = toMinutes(
      overlay.querySelector('#recovery-soft-value').value,
      overlay.querySelector('#recovery-soft-unit').value
    );

    if (recoveryMinutes < 1) {
      alert('Восстановление должно быть хотя бы 1 минута.');
      return;
    }

    const result = {
      minRestMinutes: 1,
      recoveryMinutes: normalizeRecoveryMinutes(recoveryMinutes),
      refreshOnNextDay: false
    };
    close();
    if (typeof onSave === 'function') onSave(result);
  });
}

export function recoverySummary(draft) {
  const recovery = Math.max(1, Number(draft && draft.recoveryMinutes) || 24 * 60);
  return `восстановление ${formatInterval(recovery)}`;
}
