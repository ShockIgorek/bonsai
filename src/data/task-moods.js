import { getTasksTree, saveTasksTree } from './tasks-store.js';

/**
 * Настроение — это метка на задаче. Одна задача может быть в нескольких.
 * Метка ничего не скрывает: колода только поднимает такие задачи выше.
 */
export function getTaskMoodIds(task) {
  if (!task || !Array.isArray(task.moods)) return [];
  return task.moods.filter(id => typeof id === 'string' && id);
}

function findNode(node, taskId) {
  if (!node) return null;
  if (node.id === taskId) return node;

  const children = Array.isArray(node.children) ? node.children : [];
  for (const child of children) {
    const found = findNode(child, taskId);
    if (found) return found;
  }
  return null;
}

export function findTaskById(taskId) {
  if (!taskId) return null;
  return findNode(getTasksTree(), taskId);
}

/**
 * Полностью заменяет метки задачи. Возвращает сохранённый список.
 */
export function setTaskMoodIds(taskId, moodIds) {
  const tree = getTasksTree();
  const node = findNode(tree, taskId);
  if (!node) return null;

  const next = Array.from(new Set(
    (Array.isArray(moodIds) ? moodIds : []).filter(id => typeof id === 'string' && id)
  ));

  node.moods = next;
  saveTasksTree(tree);
  return next;
}
