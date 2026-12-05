import {
  createFullBackup,
  validateFullBackup,
  getBackupSummary,
  restoreFullBackup
} from './backup-store.js';

const KEY = 'bonsai-restore-rollback';

/**
 * Снимок текущей базы перед восстановлением из облака.
 * Без фото: ссылки на локальные фото сохраняются, сами фото остаются в IndexedDB.
 */
export function saveRollbackSnapshot() {
  try {
    const backup = createFullBackup({ includeImages: false, keepImageRefs: true });
    localStorage.setItem(KEY, JSON.stringify({ backup, savedAt: Date.now() }));
    return true;
  } catch (err) {
    console.warn('Не удалось сохранить точку отката', err);
    return false;
  }
}

export function getRollbackInfo() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || !raw.backup) return null;
    const error = validateFullBackup(raw.backup);
    if (error) return null;
    const summary = getBackupSummary(raw.backup);
    return {
      savedAt: Number(raw.savedAt) || 0,
      summary,
      backup: raw.backup
    };
  } catch (err) {
    return null;
  }
}

export function clearRollback() {
  localStorage.removeItem(KEY);
}

export function restoreRollback() {
  const info = getRollbackInfo();
  if (!info) return false;

  const when = info.savedAt
    ? new Date(info.savedAt).toLocaleString('ru-RU')
    : 'дата неизвестна';
  const confirmed = window.confirm(
    `Вернуть базу до восстановления от ${when}?\n\n` +
    `Задач: ${info.summary.tasks}, настроений: ${info.summary.moods}.\n` +
    'Текущие данные будут заменены.'
  );
  if (!confirmed) return false;

  restoreFullBackup(info.backup);
  clearRollback();
  window.location.reload();
  return true;
}
