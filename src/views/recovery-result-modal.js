import { formatCountdown, formatShortDateTime } from '../utils/format-time.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function openRecoveryResultModal({ task, state, deferral, onEdit }) {
  if (!task) return null;

  const now = Date.now();
  const isTasks = deferral && deferral.mode === 'tasks';
  const fullWeightAt = !isTasks
    ? (Number(deferral && deferral.until) || Number(state && state.fullWeightAt) || now)
    : null;
  const targetTasks = isTasks ? Math.max(1, Number(deferral.targetTasks) || 1) : null;
  const remainingTasks = isTasks
    ? Math.max(0, Number(deferral.remainingTasks) || 0)
    : null;
  const title = deferral && deferral.reason === 'completed'
    ? 'Задача выполнена'
    : 'Задача отложена';
  const recoveryMinutes = Number(
    (deferral && deferral.minutes)
    || (state && state.recoveryMinutes)
    || 24 * 60
  );

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card" style="max-width: 440px;">
      <div class="modal-header">
        <div style="min-width:0; flex:1;">
          <h2 class="modal-title">${title}</h2>
          <div style="margin-top:3px; font-size:12px; color:var(--text-muted); overflow-wrap:anywhere;">
            ${escapeHtml(task.name)}
          </div>
        </div>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div class="recovery-result-block">
          <div class="recovery-result-label">После действия</div>
          <div class="recovery-result-value">в конце колоды</div>
          <div class="recovery-result-note">задача остаётся в колоде, но с нулевым приоритетом</div>
        </div>

        <div class="recovery-result-block">
          <div class="recovery-result-label">Получит исходный вес</div>
          ${isTasks ? `
            <div class="recovery-result-value">после ${targetTasks} задач</div>
            <div class="recovery-result-note">осталось ${remainingTasks} выполненных задач</div>
          ` : `
            <div class="recovery-result-value">${formatShortDateTime(fullWeightAt)}</div>
            <div class="recovery-result-note">
              ${fullWeightAt <= now + 60 * 1000
                ? 'сразу после действия'
                : `через ${formatCountdown(Math.max(0, fullWeightAt - now))}`}
            </div>
          `}
        </div>

        <div style="font-size:12px; line-height:1.45; color:var(--text-muted);">
          ${isTasks
            ? `Рейтинг растёт линейно после ${targetTasks} выполненных задач.`
            : `Восстановление: ${Math.round(recoveryMinutes)} мин. Рейтинг растёт линейно от 0 до исходного.`}
        </div>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="edit">Изменить</button>
        <button class="btn-save completion-submit" type="button" data-action="close">Понятно</button>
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
  overlay.querySelector('[data-action="edit"]')?.addEventListener('click', () => {
    close();
    if (typeof onEdit === 'function') onEdit();
  });

  return close;
}
