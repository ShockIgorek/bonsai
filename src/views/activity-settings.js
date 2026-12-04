import { updateActivity } from '../data/activities-store.js';
import { openImagePicker } from './image-picker.js';
import { THEMES } from './themes.js';

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function openActivitySettings(activity, onSaved) {
  if (!activity) return;
  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h2 class="modal-title">${escapeHtml(activity.name)}</h2>
        <button class="modal-close" type="button" data-close aria-label="Закрыть">×</button>
      </div>
      <div class="modal-body">
        <div class="activity-settings-preview" id="activity-preview">
          ${activity.image
            ? `<img src="${escapeHtml(activity.image)}" alt="">`
            : '<span>Без изображения</span>'}
        </div>
        <button class="btn-save" type="button" id="activity-image" style="background: var(--bg-panel); color: var(--text-main);">Выбрать изображение</button>

        <div class="exercise-detail-label" style="margin-top: 14px;">Тема</div>
        <div class="activity-theme-list">
          ${THEMES.map(theme => `
            <button type="button" class="activity-theme-btn ${activity.theme === theme.id ? 'is-active' : ''}" data-theme="${theme.id}">
              ${escapeHtml(theme.name)}
            </button>
          `).join('')}
        </div>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => {
    overlay.remove();
    if (typeof onSaved === 'function') onSaved();
  };

  overlay.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', close);
  });
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });

  overlay.querySelector('#activity-image')?.addEventListener('click', () => {
    openImagePicker(activity.image || '', (src) => {
      const updated = updateActivity(activity.id, { image: src });
      if (updated) activity.image = updated.image;
      const preview = overlay.querySelector('#activity-preview');
      if (preview) preview.innerHTML = src ? `<img src="${escapeHtml(src)}" alt="">` : '<span>Без изображения</span>';
      if (typeof onSaved === 'function') onSaved();
    });
  });

  overlay.querySelectorAll('[data-theme]').forEach(button => {
    button.addEventListener('click', () => {
      const theme = button.dataset.theme;
      updateActivity(activity.id, { theme });
      activity.theme = theme;
      overlay.querySelectorAll('[data-theme]').forEach(item => {
        item.classList.toggle('is-active', item.dataset.theme === theme);
      });
      if (typeof onSaved === 'function') onSaved();
    });
  });
}
