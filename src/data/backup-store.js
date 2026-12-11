import { getTasksTree, saveTasksTree } from './tasks-store.js';
import { getMoods, saveMoods } from './moods-store.js';
import { getActivities, saveActivities } from './activities-store.js';
import { getArchive, getLog, saveArchive, saveLog } from './archive-store.js';
import { isImageRef, getImageDataUrl } from './image-store.js';

export const BACKUP_VERSION = 1;
export const BACKUP_KIND = 'full-backup';

// Постоянные ключи, которые входят в бэкап явными полями.
const EXPLICIT_KEYS = new Set([
  'bonsai-tasks-tree',
  'bonsai-moods',
  'bonsai-activities',
  'bonsai-archive',
  'bonsai-log',
  'bonsai-theme',
  'bonsai-active-mood',
  'bonsai-show-hidden',
  'bonsai-current-mode'
]);

// Временное состояние: таймер, позиция Тиндера, навигационный экран.
// При переносе на другой origin это не нужно и может только запутать.
const TRANSIENT_KEYS = new Set([
  'bonsai-active-timer',
  'bonsai-timers',
  'bonsai-tinder-last-path',
  'bonsai-tinder-restore-index',
  'bonsai-connection-boosts',
  'bonsai-activity-log',
  'bonsai-recovery-forced',
  'bonsai-recovery-migration-draft',
  'bonsai-last-screen',
  'bonsai-yandex-token',
  'bonsai-auto-sync'
]);

function cloneForBackup(value, includeImages, keepImageRefs = false) {
  if (Array.isArray(value)) {
    return value.map(item => cloneForBackup(item, includeImages, keepImageRefs));
  }

  if (value && typeof value === 'object') {
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (key === 'image' && !includeImages && typeof item === 'string') {
        if (keepImageRefs && item.startsWith('idb:')) {
          result[key] = item;
        } else if (item.startsWith('data:') || item.startsWith('idb:')) {
          result[key] = '';
        } else {
          result[key] = item;
        }
      } else {
        result[key] = cloneForBackup(item, includeImages, keepImageRefs);
      }
    }
    return result;
  }

  return value;
}

function readSetting(key, fallback = null) {
  const value = localStorage.getItem(key);
  return value === null ? fallback : value;
}

function writeSetting(key, value) {
  if (value === null || value === undefined) return;
  localStorage.setItem(key, String(value));
}

function collectExtraKeys() {
  const extra = {};

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('bonsai-')) continue;
      if (EXPLICIT_KEYS.has(key) || TRANSIENT_KEYS.has(key)) continue;

      const raw = localStorage.getItem(key);
      if (raw !== null) extra[key] = raw;
    }
  } catch (err) {
    // Бэкап не должен падать из-за одного нечитаемого ключа.
  }

  return extra;
}

function countTasks(node) {
  if (!node) return 0;
  return (node.children || []).reduce((total, child) => (
    total + 1 + countTasks(child)
  ), 0);
}

/**
 * Полный бэкап всех постоянных данных приложения.
 * Фото по умолчанию вырезаются: на телефоне их хранить необязательно.
 * Если появятся новые механики с новыми ключами bonsai-*,
 * они автоматически попадут в extra (кроме временных ключей).
 */
export function createFullBackup({ includeImages = false, keepImageRefs = false } = {}) {
  return {
    app: 'bonsai',
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    buildId: typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : null,
    includesImages: includeImages,
    data: {
      tasksTree: cloneForBackup(getTasksTree(), includeImages, keepImageRefs),
      moods: cloneForBackup(getMoods(), includeImages, keepImageRefs),
      activities: cloneForBackup(getActivities(), includeImages, keepImageRefs),
      archive: cloneForBackup(getArchive(), includeImages, keepImageRefs),
      log: cloneForBackup(getLog(), includeImages, keepImageRefs),
      settings: {
        theme: readSetting('bonsai-theme', 'bonsai'),
        activeMood: readSetting('bonsai-active-mood', 'default'),
        showHidden: readSetting('bonsai-show-hidden', 'false'),
        currentMode: readSetting('bonsai-current-mode', 'tinder')
      },
      extra: collectExtraKeys()
    }
  };
}

function countTreeImages(node) {
  if (!node) return 0;
  const own = isImageRef(node.image) ? 1 : 0;
  return own + (node.children || []).reduce((sum, child) => sum + countTreeImages(child), 0);
}

function countMoodImages(moods) {
  return (moods || []).reduce((sum, mood) => sum + (isImageRef(mood.image) ? 1 : 0), 0);
}

function countActivityImages(activities) {
  return (activities || []).reduce((sum, activity) => sum + (isImageRef(activity.image) ? 1 : 0), 0);
}

async function inlineActivityImages(activities, report) {
  for (const activity of activities || []) {
    if (isImageRef(activity.image)) {
      activity.image = await getImageDataUrl(activity.image);
      report();
    }
  }
}

async function inlineTreeImages(node, report) {
  if (!node) return;
  if (isImageRef(node.image)) {
    node.image = await getImageDataUrl(node.image);
    report();
  }
  for (const child of node.children || []) {
    await inlineTreeImages(child, report);
  }
}

async function inlineMoodImages(moods, report) {
  for (const mood of moods || []) {
    if (isImageRef(mood.image)) {
      mood.image = await getImageDataUrl(mood.image);
      report();
    }
  }
}

/**
 * Полный бэкап с фотографиями из IndexedDB.
 * Файл может быть большим: фото встраиваются как data URL.
 */
export async function createFullBackupWithImages(onProgress) {
  const backup = createFullBackup({ includeImages: true });
  const total = countTreeImages(backup.data.tasksTree)
    + countMoodImages(backup.data.moods)
    + countActivityImages(backup.data.activities);
  let done = 0;

  const report = () => {
    done += 1;
    if (typeof onProgress === 'function') onProgress(done, total);
  };

  if (typeof onProgress === 'function' && total === 0) onProgress(0, 0);

  await inlineTreeImages(backup.data.tasksTree, report);
  await inlineMoodImages(backup.data.moods, report);
  await inlineActivityImages(backup.data.activities, report);
  backup.includesImages = true;
  return backup;
}

export function validateFullBackup(backup) {
  if (!backup || typeof backup !== 'object') {
    return 'Файл не похож на бэкап Bonsai.';
  }

  if (backup.app !== 'bonsai' || backup.kind !== BACKUP_KIND) {
    return 'Это не полный бэкап Bonsai.';
  }

  if (!Number.isInteger(backup.version) || backup.version < 1) {
    return 'Неизвестная версия бэкапа.';
  }

  if (backup.version > BACKUP_VERSION) {
    return 'Бэкап создан более новой версией приложения. Обнови приложение и попробуй снова.';
  }

  const data = backup.data;
  if (!data || typeof data !== 'object') {
    return 'В бэкапе нет данных.';
  }

  if (!data.tasksTree || typeof data.tasksTree !== 'object' || typeof data.tasksTree.name !== 'string') {
    return 'В бэкапе нет дерева задач.';
  }

  if (!Array.isArray(data.moods) || !data.moods.length) {
    return 'В бэкапе нет настроений.';
  }

  if (data.activities != null && !Array.isArray(data.activities)) {
    return 'Повреждён список занятий.';
  }

  if (data.archive != null && !Array.isArray(data.archive)) {
    return 'Повреждён архив задач.';
  }

  if (data.log != null && !Array.isArray(data.log)) {
    return 'Повреждён лог выполнения.';
  }

  if (data.extra != null && typeof data.extra !== 'object') {
    return 'Повреждены дополнительные данные.';
  }

  if (data.testTimers != null && typeof data.testTimers !== 'object') {
    return 'Повреждены тестовые таймеры.';
  }

  return null;
}

export function getBackupSummary(backup) {
  const data = backup && backup.data ? backup.data : {};
  return {
    exportedAt: backup && backup.exportedAt ? backup.exportedAt : null,
    includesImages: !!(backup && backup.includesImages),
    tasks: countTasks(data.tasksTree),
    moods: Array.isArray(data.moods) ? data.moods.length : 0,
    activities: Array.isArray(data.activities) ? data.activities.length : 0,
    archive: Array.isArray(data.archive) ? data.archive.length : 0,
    log: Array.isArray(data.log) ? data.log.length : 0
  };
}

export function restoreFullBackup(backup) {
  const error = validateFullBackup(backup);
  if (error) throw new Error(error);

  const data = backup.data;
  const moods = data.moods;
  const settings = data.settings && typeof data.settings === 'object' ? data.settings : {};

  saveTasksTree(data.tasksTree);
  saveMoods(moods);
  if (Array.isArray(data.activities)) {
    saveActivities(data.activities);
  } else if (data.extra && typeof data.extra['bonsai-activities'] === 'string') {
    // Старые бэкапы хранили занятия в extra.
    try {
      saveActivities(JSON.parse(data.extra['bonsai-activities']));
    } catch (err) {
      console.warn('Не удалось восстановить занятия из старого бэкапа', err);
    }
  }
  saveArchive(Array.isArray(data.archive) ? data.archive : []);
  saveLog(Array.isArray(data.log) ? data.log : []);

  const activeMood = settings.activeMood && moods.some(mood => mood.id === settings.activeMood)
    ? settings.activeMood
    : (moods[0] && moods[0].id) || 'default';

  writeSetting('bonsai-theme', settings.theme || (moods.find(mood => mood.id === activeMood) || {}).theme || 'bonsai');
  writeSetting('bonsai-active-mood', activeMood);
  writeSetting('bonsai-show-hidden', settings.showHidden ?? 'false');
  writeSetting('bonsai-current-mode', settings.currentMode || 'tinder');

  if (data.extra && typeof data.extra === 'object') {
    for (const [key, raw] of Object.entries(data.extra)) {
      if (!key.startsWith('bonsai-')) continue;
      if (EXPLICIT_KEYS.has(key) || TRANSIENT_KEYS.has(key)) continue;
      if (typeof raw !== 'string') continue;
      localStorage.setItem(key, raw);
    }
  }

  for (const key of TRANSIENT_KEYS) {
    // Токен Яндекс.Диска — локальный секрет устройства.
    // Он не входит в бэкап, но и не должен удаляться при восстановлении.
    if (key === 'bonsai-yandex-token') continue;
    localStorage.removeItem(key);
  }

  // Только для тестовых бэкапов: позволяет открыть состояния таймеров.
  // Обычный экспорт приложения никогда не создаёт это поле.
  if (data.testTimers && typeof data.testTimers === 'object') {
    const timers = {};
    for (const [id, timer] of Object.entries(data.testTimers)) {
      if (!timer || typeof timer !== 'object') continue;
      timers[id] = timer;
    }
    if (Object.keys(timers).length) {
      localStorage.setItem('bonsai-timers', JSON.stringify(timers));
    }
  }

  return getBackupSummary(backup);
}
