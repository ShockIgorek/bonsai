import { escapeHtml } from '../utils/escape-html.js';
import { getVisibleActivities, addActivity } from '../data/activities-store.js';

/**
 * Выбор занятий (настроений) для задачи. Одна задача может быть в нескольких.
 * Ничего не скрывает: метка только поднимает задачу выше в колоде.
 */
export function openMoodPicker(options = {}) {
  const selected = new Set(
    (Array.isArray(options.selected) ? options.selected : []).filter(Boolean)
  );
  const onSave = typeof options.onSave === 'function' ? options.onSave : null;

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';

  const render = () => {
    const activities = getVisibleActivities();

    overlay.innerHTML = `
      <div class="modal-card mood-picker-card">
        <div class="modal-header">
          <div style="min-width:0; flex:1;">
            <h2 class="modal-title">Настроения</h2>
            <div class="mood-picker-subtitle">${escapeHtml(options.taskName || '')}</div>
          </div>
          <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
        </div>

        <div class="modal-body mood-picker-body">
          <div class="mood-picker-hint">Можно выбрать несколько. Колода поднимет эти задачи выше.</div>

          <div class="mood-picker-list">
            ${activities.map(activity => `
              <button
                class="mood-pick ${selected.has(activity.id) ? 'is-on' : ''}"
                type="button"
                data-activity="${escapeHtml(activity.id)}"
              >${escapeHtml(activity.name)}</button>
            `).join('')}
          </div>

          <div class="mood-picker-new">
            <input id="mood-new-name" class="mood-picker-input" type="text" placeholder="Новое настроение" maxlength="40">
            <button id="mood-new-add" class="mood-picker-add" type="button">Добавить</button>
          </div>

          <button id="mood-picker-done" class="btn-save mood-picker-done" type="button">Готово</button>
        </div>
      </div>
    `;

    overlay.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      close();
    });

    overlay.querySelectorAll('[data-activity]').forEach(button => {
      button.addEventListener('click', () => {
        const id = button.dataset.activity;
        if (selected.has(id)) selected.delete(id);
        else selected.add(id);
        button.classList.toggle('is-on', selected.has(id));
      });
    });

    const input = overlay.querySelector('#mood-new-name');
    const add = () => {
      const name = (input?.value || '').trim();
      if (!name) return;
      const created = addActivity({ name });
      selected.add(created.id);
      render();
    };

    overlay.querySelector('#mood-new-add')?.addEventListener('click', add);
    input?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        add();
      }
    });

    overlay.querySelector('#mood-picker-done')?.addEventListener('click', () => {
      close();
      if (onSave) onSave(Array.from(selected));
    });
  };

  const close = () => {
    overlay.remove();
  };

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });

  render();
  document.getElementById('app').appendChild(overlay);
  return overlay;
}
