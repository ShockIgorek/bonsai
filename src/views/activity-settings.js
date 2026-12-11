import { updateActivity, removeActivity } from '../data/activities-store.js';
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

        <label class="input-label" style="margin-top: 14px;">Название</label>
        <input class="input-field" id="activity-name" type="text" maxlength="40" value="${escapeHtml(activity.name || '')}">

        <label class="input-label">Описание</label>
        <textarea class="input-field" id="activity-desc" rows="3" maxlength="200" placeholder="Коротко о занятии">${escapeHtml(activity.description || '')}</textarea>

        <div class="field-label" style="margin-top: 14px;">Тема</div>
        <div class="activity-theme-list">
          ${THEMES.map(theme => `
            <button type="button" class="activity-theme-btn ${activity.theme === theme.id ? 'is-active' : ''}" data-theme="${theme.id}">
              ${escapeHtml(theme.name)}
            </button>
          `).join('')}
        </div>

        <button class="btn-save" type="button" id="activity-save" style="margin-top: 16px;">Сохранить</button>
        <button class="btn-danger" type="button" id="activity-remove" style="margin-top: 8px;">Удалить занятие</button>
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

  overlay.querySelector('#activity-save')?.addEventListener('click', () => {
    const nameInput = overlay.querySelector('#activity-name');
    const descInput = overlay.querySelector('#activity-desc');
    const name = (nameInput?.value || '').trim();
    if (!name) {
      nameInput?.focus();
      return;
    }

    updateActivity(activity.id, {
      name,
      description: (descInput?.value || '').trim()
    });
    close();
  });

  overlay.querySelector('#activity-remove')?.addEventListener('click', () => {
    const ok = window.confirm(`Удалить «${activity.name}»? Задачи останутся на месте.`);
    if (!ok) return;
    removeActivity(activity.id);
    close();
  });
}
