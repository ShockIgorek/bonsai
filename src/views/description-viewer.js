function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

/**
 * Полноэкранный просмотр описания из Тиндера.
 * Сама карточка Тиндера не растягивается: длинный текст живёт в этом окне.
 */
export function openDescriptionViewer(title, text) {
  const overlay = document.createElement('div');
  overlay.className = 'description-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card">
      <div class="modal-header" style="align-items: flex-start; gap: 12px;">
        <div style="min-width: 0; flex: 1;">
          <h2 class="modal-title">Описание</h2>
          <div style="margin-top: 3px; font-size: 12px; line-height: 1.3; color: var(--text-muted); overflow-wrap: anywhere;">
            ${escapeHtml(title)}
          </div>
        </div>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body" style="overflow-y: auto; max-height: 60vh;">
        <div style="font-size: 15px; line-height: 1.5; color: var(--text-secondary); white-space: pre-wrap; overflow-wrap: anywhere;">
          ${text ? escapeHtml(text) : 'Описание отсутствует'}
        </div>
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
}
