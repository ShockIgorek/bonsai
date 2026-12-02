import { formatCountdown, formatShortDateTime } from '../utils/format-time.js';
import { forceRecoveryReturn } from '../data/recovery-store.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function dayKey(timestamp) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function sortItems(items) {
  return items.slice().sort((a, b) => {
    const dayCompare = dayKey(a.returnAt).localeCompare(dayKey(b.returnAt));
    if (dayCompare !== 0) return dayCompare;
    return (Number(b.importance) || 0) - (Number(a.importance) || 0);
  });
}

export function openRecoveryView(items, options = {}) {
  const now = Date.now();
  const sorted = sortItems(Array.isArray(items) ? items : []);
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card" style="max-width: 520px;">
      <div class="modal-header">
        <div style="min-width: 0; flex: 1;">
          <h2 class="modal-title">Отбой</h2>
          <div style="margin-top: 3px; font-size: 12px; color: var(--text-muted);">
            ${sorted.length} ${sorted.length === 1 ? 'задача' : 'задач'} ждёт возврата
          </div>
        </div>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body" style="gap: 8px; max-height: 65vh; overflow-y: auto;">
        ${sorted.length ? sorted.map(item => `
          <div class="recovery-row" data-recovery-id="${escapeHtml(item.id)}">
            <div class="recovery-row-main">
              <div class="recovery-row-name">${escapeHtml(item.name)}</div>
              <div class="recovery-row-path">${escapeHtml(item.path || '')}</div>
              <div class="recovery-row-meta">
                вернётся ${formatShortDateTime(item.returnAt)}
                · через ${formatCountdown(Math.max(0, item.returnAt - now))}
              </div>
            </div>
            <button class="recovery-return" type="button" data-return-id="${escapeHtml(item.id)}">
              Вернуть
            </button>
          </div>
        `).join('') : `
          <div style="padding: 18px; text-align: center; color: var(--text-muted); font-size: 13px;">
            Сейчас отбой пуст.
          </div>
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

  overlay.querySelectorAll('[data-return-id]').forEach(button => {
    button.addEventListener('click', () => {
      const id = button.dataset.returnId;
      if (!id) return;
      forceRecoveryReturn(id);
      const row = button.closest('.recovery-row');
      if (row) row.remove();
      if (typeof options.onReturn === 'function') options.onReturn(id);
      if (!overlay.querySelector('.recovery-row')) close();
    });
  });
}
