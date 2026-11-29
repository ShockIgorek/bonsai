import { getTasksTree } from '../data/tasks-store.js';
import { buildNavIndex } from '../store.js';
import { openAddTaskModal } from './task-modal.js';
import { ICONS } from '../utils/icons.js';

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
 * Панель создания задачи с большим плюсом.
 * Открывается свайпом вправо на первой карточке Тиндера.
 */
export function openAddTaskPanel(onSaved) {
  const nav = buildNavIndex(getTasksTree());
  const folders = Array.from(nav.byId.values())
    .filter(node => !node.isLeaf)
    .sort((a, b) => a.path.length - b.path.length || a.name.localeCompare(b.name, 'ru'));

  if (!folders.length) {
    const root = nav.byId.get(nav.rootId);
    folders.push(root);
  }

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card add-task-panel">
      <div class="modal-header">
        <h2 class="modal-title">Новая задача</h2>
        <button class="modal-close" type="button" data-action="close" aria-label="Закрыть">×</button>
      </div>

      <div class="modal-body">
        <button class="add-task-big-plus" type="button" data-action="add" aria-label="Добавить задачу">
          ${ICONS.plus}
        </button>
        <div class="add-task-panel-hint">Нажми плюс, чтобы открыть форму задачи</div>

        <label class="input-label">В папку</label>
        <select class="input-field" id="add-task-folder">
          ${folders.map(folder => `
            <option value="${folder.id}">${escapeHtml(folder.path.join(' / '))}</option>
          `).join('')}
        </select>
      </div>

      <div class="modal-footer completion-footer">
        <button class="btn-save completion-cancel" type="button" data-action="cancel">Отмена</button>
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();
  const folderSelect = overlay.querySelector('#add-task-folder');

  const add = () => {
    const folder = nav.byId.get(folderSelect.value);
    if (!folder) return;
    close();
    openAddTaskModal(folder.name, () => {
      if (typeof onSaved === 'function') onSaved();
    });
  };

  overlay.querySelector('[data-action="add"]').addEventListener('click', add);
  overlay.querySelector('[data-action="close"]').addEventListener('click', close);
  overlay.querySelector('[data-action="cancel"]').addEventListener('click', close);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close();
  });
}
