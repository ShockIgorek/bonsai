import { formatShortDateTime } from '../utils/format-time.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function plural(count, one, few, many) {
  const value = Math.abs(count) % 100;
  const last = value % 10;
  if (value > 10 && value < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

/**
 * Сводка задач, которые снова стали доступны, пока приложение было закрыто.
 */
export function openRecoveredSummary(tasks, options = {}) {
  if (!Array.isArray(tasks) || !tasks.length) return null;

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card wake-modal">
      <div class="modal-header">
        <h2 class="modal-title">Пока тебя не было</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div class="recovered-summary-lead">
          ${tasks.length} ${plural(tasks.length, 'задача снова доступна', 'задачи снова доступны', 'задач снова доступны')}.
        </div>

        <div class="wake-list" style="max-height: 42vh; overflow-y: auto;">
          ${tasks.map(task => `
            <div class="wake-item">
              <div class="wake-item-main">
                <strong>${escapeHtml(task.name)}</strong>
                ${task.path ? `<span>${escapeHtml(task.path)}</span>` : ''}
              </div>
              <div class="wake-item-time">${escapeHtml(formatShortDateTime(task.at))}</div>
            </div>
          `).join('')}
        </div>

        <div class="recovered-summary-note">
          Это просто факт: задачи снова можно делать. Ничего не просрочено.
        </div>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-submit" type="button" data-action="close">Понятно</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => {
    overlay.remove();
    if (typeof options.onClose === 'function') options.onClose();
  };

  overlay.querySelectorAll('[data-action="close"]').forEach(button => {
    button.addEventListener('click', close);
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  return { close };
}
