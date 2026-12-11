import {
  updateActivity,
  removeActivity,
  getActiveActivity
} from '../data/activities-store.js';
import { openImagePicker } from './image-picker.js';
import { resolveImageSrc } from '../utils/image-src.js';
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

  const activeId = getActiveActivity()?.id || null;
  const previousTheme = document.documentElement.getAttribute('data-theme') || 'bonsai';

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card activity-settings-card">
      <div class="modal-header">
        <h2 class="modal-title">${escapeHtml(activity.name)}</h2>
        <button class="modal-close" type="button" data-close aria-label="Закрыть">×</button>
      </div>
      <div class="modal-body">
        <div class="activity-settings-preview" id="activity-preview">
          ${activity.image
            ? `<img data-activity-cover alt="">`
            : '<span>Без изображения</span>'}
        </div>
        <button class="btn-save" type="button" id="activity-image" style="background: var(--bg-panel); color: var(--text-main);">
          ${activity.image ? 'Заменить изображение' : 'Добавить изображение'}
        </button>

        <label class="input-label" style="margin-top: 14px;">Название</label>
        <input class="input-field" id="activity-name" type="text" maxlength="40" value="${escapeHtml(activity.name || '')}">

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

  const cover = overlay.querySelector('[data-activity-cover]');
  if (cover && activity.image) {
    resolveImageSrc(activity.image).then(src => {
      if (src && cover.isConnected) cover.src = src;
    });
  }

  const close = () => {
    // Примерку темы откатываем, если правим неактивное занятие.
    if (activity.id !== activeId) {
      document.documentElement.setAttribute('data-theme', previousTheme);
    }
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
    openImagePicker(activity.image || '', async (src) => {
      try {
        updateActivity(activity.id, { image: src });
        activity.image = src;

        const preview = overlay.querySelector('#activity-preview');
        if (preview) {
          if (!src) {
            preview.innerHTML = '<span>Без изображения</span>';
          } else {
            const resolved = await resolveImageSrc(src);
            preview.innerHTML = resolved
              ? `<img src="${escapeHtml(resolved)}" alt="">`
              : '<span>Без изображения</span>';
          }
        }

        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        console.error('Не удалось сохранить фото занятия', err);
        alert('Не удалось сохранить фото. Попробуй другое или меньшее по размеру.');
      }
    }, { useImageStore: true });
  });

  overlay.querySelectorAll('[data-theme]').forEach(button => {
    button.addEventListener('click', () => {
      const theme = button.dataset.theme;
      updateActivity(activity.id, { theme });
      activity.theme = theme;

      // Примерка: видно сразу, даже если занятие не выбрано.
      document.documentElement.setAttribute('data-theme', theme);

      overlay.querySelectorAll('[data-theme]').forEach(item => {
        item.classList.toggle('is-active', item.dataset.theme === theme);
      });
      if (typeof onSaved === 'function') onSaved();
    });
  });

  overlay.querySelector('#activity-save')?.addEventListener('click', () => {
    const nameInput = overlay.querySelector('#activity-name');
    const name = (nameInput?.value || '').trim();
    if (!name) {
      nameInput?.focus();
      return;
    }

    updateActivity(activity.id, { name });
    close();
  });

  overlay.querySelector('#activity-remove')?.addEventListener('click', () => {
    const ok = window.confirm(`Удалить «${activity.name}»? Задачи останутся на месте.`);
    if (!ok) return;
    removeActivity(activity.id);
    close();
  });
}
