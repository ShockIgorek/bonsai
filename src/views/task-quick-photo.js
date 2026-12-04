import { getTasksTree } from '../data/tasks-store.js';
import { findNodeById } from '../data/task-tree-utils.js';
import { saveTasksTreeWithRecovery, isQuotaError } from '../utils/media-compaction.js';
import { openImagePicker } from './image-picker.js';

function findByName(node, name) {
  if (!node || !name) return null;
  if (node.name === name) return node;
  for (const child of node.children || []) {
    const found = findByName(child, name);
    if (found) return found;
  }
  return null;
}

/**
 * Быстрое добавление или замена фото задачи прямо из карточки.
 * @param {object} task — { id, name, image }
 * @param {(src: string) => void} onSaved — вызывается после сохранения
 */
export function openTaskPhoto(task, onSaved) {
  if (!task) return;

  openImagePicker(task.image || '', async (src) => {
    try {
      const tree = getTasksTree();
      const node = findNodeById(tree, task.id) || findByName(tree, task.name);
      if (!node) {
        alert('Не удалось найти задачу для сохранения фото.');
        return;
      }

      node.image = src || '';
      await saveTasksTreeWithRecovery(tree);
      if (typeof onSaved === 'function') onSaved(src || '');
    } catch (err) {
      console.error('Не удалось сохранить фото задачи', err);
      alert(isQuotaError(err)
        ? 'Не хватает места для сохранения. Уменьши или удали фото.'
        : 'Не удалось сохранить фото. Попробуй ещё раз.');
    }
  }, { useImageStore: true });
}
