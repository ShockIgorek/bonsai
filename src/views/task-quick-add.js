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
 * Быстрое добавление из карточки задачи: подзадача или задача рядом.
 * @param {object} task — { id, name, parentId, parentName, parentIsRoot }
 * @param {function} onSaved — вызывается после сохранения задачи
 */
export function openTaskQuickAdd(task, onSaved) {
  if (!task) return;

  const overlay = document.createElement('div');
  overlay.className = 'completion-modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card quick-add-card">
      <div class="modal-header">
        <h2 class="modal-title">Добавить</h2>
        <button class="modal-close" type="button" data-close aria-label="Закрыть">×</button>
      </div>
      <div class="modal-body">
        <div class="quick-add-task">${escapeHtml(task.name)}</div>
        <button class="quick-add-option" type="button" data-target="child">
          <span class="quick-add-icon">${ICONS.plus}</span>
          <span class="quick-add-text">
            <span class="quick-add-title">Подзадачу</span>
            <span class="quick-add-sub">внутрь «${escapeHtml(task.name)}»</span>
          </span>
        </button>
        ${task.parentName ? `
          <button class="quick-add-option" type="button" data-target="sibling">
            <span class="quick-add-icon">${ICONS.plus}</span>
            <span class="quick-add-text">
              <span class="quick-add-title">Задачу рядом</span>
              <span class="quick-add-sub">в «${escapeHtml(task.parentName)}»</span>
            </span>
          </button>
        ` : ''}
      </div>
    </div>
  `;
  document.getElementById('app').appendChild(overlay);

  const close = () => overlay.remove();

  overlay.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', close);
  });
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });

  overlay.querySelectorAll('[data-target]').forEach(button => {
    button.addEventListener('click', () => {
      const target = button.dataset.target;
      close();

      if (target === 'child') {
        openAddTaskModal({ id: task.id, name: task.name }, onSaved);
        return;
      }

      openAddTaskModal({
        id: task.parentId,
        name: task.parentName,
        isRoot: !!task.parentIsRoot
      }, onSaved);
    });
  });
}
