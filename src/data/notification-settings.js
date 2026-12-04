const KEY = 'bonsai-notifications';

const DEFAULTS = {
  enabled: true,
  summary: true
};

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

export function getNotificationSettings() {
  const stored = read();
  return {
    enabled: stored.enabled !== false,
    summary: stored.summary !== false
  };
}

export function saveNotificationSettings(patch = {}) {
  const next = {
    ...getNotificationSettings(),
    ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
    ...(typeof patch.summary === 'boolean' ? { summary: patch.summary } : {})
  };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function isSystemNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission() {
  if (!isSystemNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission() {
  if (!isSystemNotificationSupported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;

  try {
    return await Notification.requestPermission();
  } catch (err) {
    console.warn('Не удалось запросить разрешение на уведомления', err);
    return Notification.permission;
  }
}

export const NOTIFICATION_DEFAULTS = DEFAULTS;
