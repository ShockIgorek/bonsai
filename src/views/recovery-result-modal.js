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

export function openRecoveryResultModal({ task, state, onEdit }) {
  if (!task || !state) return null;

  const now = Date.now();
  const returnAt = Number(state.returnAt) || now;
  const fullWeightAt = Number(state.fullWeightAt) || returnAt;
  const sameMoment = Math.abs(fullWeightAt - returnAt) < 60 * 1000;

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card" style="max-width: 440px;">
      <div class="modal-header">
        <div style="min-width:0; flex:1;">
          <h2 class="modal-title">Задача выполнена</h2>
          <div style="margin-top:3px; font-size:12px; color:var(--text-muted); overflow-wrap:anywhere;">
            ${escapeHtml(task.name)}
          </div>
        </div>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div class="recovery-result-block">
          <div class="recovery-result-label">Вернётся в колоду</div>
          <div class="recovery-result-value">${formatShortDateTime(returnAt)}</div>
          <div class="recovery-result-note">через ${formatCountdown(Math.max(0, returnAt - now))}</div>
        </div>

        <div class="recovery-result-block">
          <div class="recovery-result-label">Изначальный вес</div>
          <div class="recovery-result-value">${formatShortDateTime(fullWeightAt)}</div>
          <div class="recovery-result-note">
            ${sameMoment
              ? 'сразу при возврате'
              : `через ${formatCountdown(Math.max(0, fullWeightAt - now))}`}
          </div>
        </div>

        <div style="font-size:12px; line-height:1.45; color:var(--text-muted);">
          После возврата приоритет растёт постепенно: ${Math.round(state.minRestMinutes)} мин отдыха,
          затем ${Math.round(state.recoveryMinutes)} мин до обычного веса.
        </div>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="edit">Изменить отдых</button>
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
