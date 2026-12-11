import { saveImageDataUrl } from './image-store.js';

/**
 * Переносит data URL фото из импортируемого бэкапа в IndexedDB.
 * Так восстановление не упирается в лимит localStorage.
 */
export async function migrateBackupImages(backup, onProgress) {
  const data = backup && backup.data ? backup.data : null;
  if (!data) return;

  // Обложки занятий: data URL -> IndexedDB
  for (const activity of Array.isArray(data.activities) ? data.activities : []) {
    if (typeof activity.image === 'string' && activity.image.startsWith('data:image/')) {
      activity.image = await saveImageDataUrl(activity.image);
    }
  }

  const root = data.tasksTree;
  if (!root) return;

  const nodes = [];

  function collect(node) {
    if (!node) return;
    if (typeof node.image === 'string' && node.image.startsWith('data:image/')) {
      nodes.push(node);
    }
    for (const child of node.children || []) collect(child);
  }

  collect(root);

  if (!nodes.length) {
    if (typeof onProgress === 'function') onProgress(0, 0);
    return;
  }

  let done = 0;
  for (const node of nodes) {
    node.image = await saveImageDataUrl(node.image);
    done += 1;
    if (typeof onProgress === 'function') onProgress(done, nodes.length);
  }
}
