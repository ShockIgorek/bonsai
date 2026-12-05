import { createFullBackup } from '../data/backup-store.js';
import {
  getYandexToken,
  uploadLatestBackup,
  getLatestBackupInfo
} from '../data/yandex-disk.js';

const KEY = 'bonsai-auto-sync';
const CHECK_MS = 15 * 1000;
const DEBOUNCE_MS = 20 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const PROMPT_COOLDOWN_MS = 10 * 60 * 1000;
const CLOUD_TOLERANCE_MS = 60 * 1000;

const IGNORED_KEYS = new Set([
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
  'bonsai-last-active-at',
  'bonsai-pending-wake-at',
  'bonsai-recovered-summary-at',
  'bonsai-auto-sync',
  'bonsai-current-mode',
  'bonsai-active-activity'
]);

let checkTimer = null;
let debounceTimer = null;
let firstCheckTimer = null;
let retryTimer = null;
let uploadInFlight = false;
let visibilityBound = false;

function readSettings() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

export function getAutoSyncSettings() {
  const stored = readSettings();
  return {
    enabled: stored.enabled !== false,
    lastFingerprint: typeof stored.lastFingerprint === 'string' ? stored.lastFingerprint : '',
    lastUploadAt: Number(stored.lastUploadAt) || 0,
    lastError: typeof stored.lastError === 'string' ? stored.lastError : '',
    lastPromptAt: Number(stored.lastPromptAt) || 0
  };
}

export function saveAutoSyncSettings(patch = {}) {
  const next = {
    ...getAutoSyncSettings(),
    ...patch
  };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

function hashString(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function dataFingerprint() {
  const keys = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key || !key.startsWith('bonsai-')) continue;
    if (IGNORED_KEYS.has(key)) continue;
    keys.push(key);
  }
  keys.sort();

  const parts = [];
  for (const key of keys) {
    parts.push(key, localStorage.getItem(key) || '');
  }
  return hashString(parts.join('\u0000'));
}

export function markAutoSyncUploaded(at = Date.now()) {
  saveAutoSyncSettings({
    lastFingerprint: dataFingerprint(),
    lastUploadAt: at,
    lastError: ''
  });
}

async function uploadNow() {
  const settings = getAutoSyncSettings();
  if (!settings.enabled || uploadInFlight) return;
  if (!getYandexToken()) return;

  const fingerprint = dataFingerprint();
  if (fingerprint === settings.lastFingerprint) return;

  uploadInFlight = true;
  try {
    const backup = createFullBackup({ includeImages: false, keepImageRefs: true });
    await uploadLatestBackup(getYandexToken(), backup);
    saveAutoSyncSettings({
      lastFingerprint: fingerprint,
      lastUploadAt: Date.now(),
      lastError: ''
    });
  } catch (err) {
    console.warn('Авто-бэкап не удался', err);
    saveAutoSyncSettings({ lastError: err.message || 'Ошибка синхронизации' });
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      checkAndUpload();
    }, RETRY_MS);
  } finally {
    uploadInFlight = false;
  }
}

export function flushAutoSync() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  uploadNow();
}

export function checkAndUpload() {
  const settings = getAutoSyncSettings();
  if (!settings.enabled || !getYandexToken()) return;

  const fingerprint = dataFingerprint();
  if (fingerprint === settings.lastFingerprint) return;

  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    uploadNow();
  }, DEBOUNCE_MS);
}

export function startAutoSync() {
  stopAutoSync();

  firstCheckTimer = setTimeout(() => {
    firstCheckTimer = null;
    checkAndUpload();
  }, 5000);

  checkTimer = setInterval(checkAndUpload, CHECK_MS);

  if (!visibilityBound) {
    visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushAutoSync();
    });
  }
}

export function stopAutoSync() {
  if (checkTimer) clearInterval(checkTimer);
  if (firstCheckTimer) clearTimeout(firstCheckTimer);
  if (debounceTimer) clearTimeout(debounceTimer);
  if (retryTimer) clearTimeout(retryTimer);
  checkTimer = null;
  firstCheckTimer = null;
  debounceTimer = null;
  retryTimer = null;
}

/**
 * Проверяет, не новее ли копия на Диске. Если да — вызывает onNewer.
 */
export async function checkCloudNewer(onNewer) {
  const settings = getAutoSyncSettings();
  if (!settings.enabled || !getYandexToken()) return;

  try {
    const info = await getLatestBackupInfo();
    if (!info || !info.modified) return;

    const cloudAt = Date.parse(info.modified);
    if (!Number.isFinite(cloudAt)) return;
    if (cloudAt <= settings.lastUploadAt + CLOUD_TOLERANCE_MS) return;
    if (Date.now() - settings.lastPromptAt < PROMPT_COOLDOWN_MS) return;

    saveAutoSyncSettings({ lastPromptAt: Date.now() });
    if (typeof onNewer === 'function') onNewer({ cloudAt, info });
  } catch (err) {
    console.warn('Не удалось проверить копию на Диске', err);
  }
}
