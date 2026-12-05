import { getNotificationSettings, isSystemNotificationSupported } from '../data/notification-settings.js';
import { getRecoveredTasks, startAvailabilityWatcher } from './notifications.js';
import { getLastActiveAt } from '../data/wake-store.js';
import { openRecoveredSummary } from '../views/recovered-summary.js';
import { showToast } from '../utils/toast.js';

export const SUMMARY_MIN_GAP_MS = 5 * 60 * 1000;
const FLUSH_DELAY_MS = 1200;
const SUMMARY_KEY = 'bonsai-recovered-summary-at';
const SUMMARY_HEARTBEAT_MS = 60 * 1000;

let watcher = null;
let pending = [];
let flushTimer = null;
let summaryTimer = null;

function getSummaryShownAt() {
  const value = Number(localStorage.getItem(SUMMARY_KEY));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function markSummaryShown(now) {
  localStorage.setItem(SUMMARY_KEY, String(now));
}

async function showSystemNotification(title, body, tag) {
  if (!isSystemNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise(resolve => setTimeout(() => resolve(null), 1500))
      ]);
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, options);
        return true;
      }
    }

    new Notification(title, options);
    return true;
  } catch (err) {
    console.warn('Не удалось показать системное уведомление', err);
    return false;
  }
}

function plural(count, one, few, many) {
  const value = Math.abs(count) % 100;
  const last = value % 10;
  if (value > 10 && value < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

async function flushAvailable() {
  clearTimeout(flushTimer);
  flushTimer = null;

  const tasks = pending;
  pending = [];
  if (!tasks.length) return;
  if (!getNotificationSettings().enabled) return;
  if (document.querySelector('.completion-modal-overlay')) return;

  let title;
  let body;

  if (tasks.length === 1) {
    const task = tasks[0];
    title = task.kind === 'deferral'
      ? 'Отложенная задача вернулась'
      : 'Задача снова доступна';
    body = task.path ? `${task.name} · ${task.path}` : task.name;
  } else {
    title = `Снова доступны ${tasks.length} ${plural(tasks.length, 'задача', 'задачи', 'задач')}`;
    const names = tasks.slice(0, 4).map(task => task.name).join(', ');
    body = tasks.length > 4 ? `${names} и ещё ${tasks.length - 4}` : names;
  }

  const tag = tasks.length === 1
    ? `bonsai-task-${tasks[0].id}`
    : `bonsai-batch-${Date.now()}`;

  const shown = await showSystemNotification(title, body, tag);
  if (!shown) showToast(title, body, { duration: 8000 });
}

function queueAvailable(task) {
  if (!getNotificationSettings().enabled) return;
  pending.push(task);
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flushAvailable, FLUSH_DELAY_MS);
}

/**
 * Показывает сводку задач, восстановившихся за время отсутствия.
 * Возвращает true, если окно действительно открылось.
 */
export function showRecoveredSummary(since, now = Date.now()) {
  if (!getNotificationSettings().summary) return false;

  // Уже показанные восстановления не повторяем: новые задачи
  // должны иметь время восстановления позже последней сводки.
  const from = Math.max(Number(since) || 0, getSummaryShownAt());
  if (!from || now - from < SUMMARY_MIN_GAP_MS) return false;
  if (document.querySelector('.completion-modal-overlay')) return false;

  const tasks = getRecoveredTasks(from, now);
  if (!tasks.length) return false;

  markSummaryShown(now);
  openRecoveredSummary(tasks);
  return true;
}

/**
 * Запускает фоновый наблюдатель, пока приложение открыто.
 * lastActive — время последней активности до текущего открытия.
 */
export function startNotificationRuntime({ lastActive = null } = {}) {
  if (!watcher) {
    watcher = startAvailabilityWatcher({ onAvailable: queueAvailable });
  }

  window.setTimeout(() => {
    showRecoveredSummary(lastActive, Date.now());
  }, 250);

  if (!summaryTimer) {
    summaryTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      showRecoveredSummary(getLastActiveAt(), Date.now());
    }, SUMMARY_HEARTBEAT_MS);
  }
}

/**
 * Возврат в приложение: сбрасываем базу наблюдателя, чтобы задачи,
 * восстановившиеся во время отсутствия, не выстрелили второй раз.
 */
export function handleAppReturn(lastActive = null, now = Date.now()) {
  watcher?.reset();
  showRecoveredSummary(lastActive, now);
}

export function stopNotificationRuntime() {
  watcher?.stop();
  watcher = null;
  clearTimeout(flushTimer);
  flushTimer = null;
  if (summaryTimer) clearInterval(summaryTimer);
  summaryTimer = null;
  pending = [];
}
