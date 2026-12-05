import { formatShortDateTime } from '../utils/format-time.js';

/**
 * Предупреждение: на Яндекс.Диске лежит копия новее локальной.
 * Ничего не перезаписываем без выбора пользователя.
 */
export function openCloudNewerPrompt({ cloudAt } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h2 class="modal-title">На Диске есть копия новее</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <div style="font-size: 14px; line-height: 1.45; color: var(--text-secondary);">
          Копия на Яндекс.Диске обновлена
          <strong style="color: var(--text-main);">${escapeHtml(formatShortDateTime(cloudAt))}</strong>.
          Загрузить её или оставить текущие данные?
        </div>
        <div style="font-size: 11px; line-height: 1.4; color: var(--text-muted);">
          При загрузке текущие задачи, настроения, архив и лог будут заменены.
          Если оставить локальную — она станет основной и уйдёт на Диск.
        </div>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="local">Оставить локальную</button>
        <button class="btn-save completion-submit" type="button" data-action="cloud">Загрузить с Диска</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();

  overlay.querySelector('[data-action="close"]').addEventListener('click', close);
  overlay.querySelector('[data-action="local"]').addEventListener('click', close);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });

  overlay.querySelector('[data-action="cloud"]').addEventListener('click', () => {
    close();
    import('./cloud-sync.js').then(module => {
      module.downloadDatabaseFromDisk({ skipConfirm: true });
    });
  });
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}
