import {
  updateActivity,
  removeActivity,
  getActiveActivity
} from '../data/activities-store.js';
import { openImagePicker } from './image-picker.js';
import { resolveImageSrc } from '../utils/image-src.js';
import { THEMES } from './themes.js';
import { DECK_SORT_GROUPS, getActivityDeckSort, setActivityDeckSort } from '../data/deck-sort.js';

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

        <div class="field-label" style="margin-top: 14px;">Сортировка по умолчанию</div>
        <div class="activity-sort-list" id="activity-sort">
          ${DECK_SORT_GROUPS.map(group => `
            <div class="deck-sort-group">
              <div class="deck-sort-title">${escapeHtml(group.title)}</div>
              <div class="deck-sort-options">
                ${group.options.map(option => {
                  const current = getActivityDeckSort(activity.id);
                  const active = current.metric === group.metric && current.order === option.order;
                  return `<button type="button" class="deck-sort-option ${active ? 'is-active' : ''}"
                    data-sort-metric="${group.metric}" data-sort-order="${option.order}">${escapeHtml(option.label)}</button>`;
                }).join('')}
              </div>
            </div>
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
    });
  });

  overlay.querySelectorAll('[data-sort-metric]').forEach(button => {
    button.addEventListener('click', () => {
      const next = {
        metric: button.dataset.sortMetric,
        order: button.dataset.sortOrder
      };
      setActivityDeckSort(activity.id, next);
      activity.deckSort = next;

      overlay.querySelectorAll('[data-sort-metric]').forEach(item => {
        const active = item.dataset.sortMetric === next.metric && item.dataset.sortOrder === next.order;
        item.classList.toggle('is-active', active);
      });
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
