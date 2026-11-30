import { saveImageDataUrl } from './image-store.js';

/**
 * Переносит data URL фото из импортируемого бэкапа в IndexedDB.
 * Так восстановление не упирается в лимит localStorage.
 */
export async function migrateBackupImages(backup) {
  const root = backup && backup.data && backup.data.tasksTree;
  if (!root) return;

  async function walk(node) {
    if (!node) return;

    if (typeof node.image === 'string' && node.image.startsWith('data:image/')) {
      node.image = await saveImageDataUrl(node.image);
    }

    for (const child of node.children || []) {
      await walk(child);
    }
  }

  await walk(root);
}
