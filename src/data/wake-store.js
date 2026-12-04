import { WAKE_INACTIVITY_MS } from '../logic/task-schedule.js';

const ACTIVE_KEY = 'bonsai-last-active-at';
const PENDING_KEY = 'bonsai-pending-wake-at';
const WRITE_INTERVAL_MS = 30 * 1000;

let lastWrittenAt = 0;

export function getLastActiveAt() {
  const value = Number(localStorage.getItem(ACTIVE_KEY));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function markActivity(now = Date.now(), force = false) {
  if (!force && now - lastWrittenAt < WRITE_INTERVAL_MS) return;
  lastWrittenAt = now;
  localStorage.setItem(ACTIVE_KEY, String(now));
}

/**
 * Проверяет, был ли перерыв без активности ≥ 4 часов.
 * Если да — запоминает момент пробуждения для показа подтверждения.
 */
export function checkWakeGap(now = Date.now()) {
  const lastActive = Number(localStorage.getItem(ACTIVE_KEY));

  if (!lastActive) {
    markActivity(now, true);
    return null;
  }

  if (now - lastActive >= WAKE_INACTIVITY_MS) {
    localStorage.setItem(PENDING_KEY, String(now));
    return now;
  }

  return null;
}

export function getPendingWake() {
  const value = Number(localStorage.getItem(PENDING_KEY));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function clearPendingWake() {
  localStorage.removeItem(PENDING_KEY);
}
