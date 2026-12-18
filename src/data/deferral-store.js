import { getNextDayBoundary } from '../logic/day-boundary.js';

const DEFERRAL_KEY = 'bonsai-deferrals';
const COUNTER_KEY = 'bonsai-completion-count';

function readDeferrals() {
  try {
    const value = JSON.parse(localStorage.getItem(DEFERRAL_KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

function writeDeferrals(map) {
  localStorage.setItem(DEFERRAL_KEY, JSON.stringify(map));
}

export function getCompletionCount() {
  return Math.max(0, Math.floor(Number(localStorage.getItem(COUNTER_KEY)) || 0));
}

export function incrementCompletionCount() {
  const next = getCompletionCount() + 1;
  localStorage.setItem(COUNTER_KEY, String(next));
  return next;
}

export function setTimeDeferral(taskId, options = {}) {
  if (!taskId) return null;
  const now = Number(options.now) || Date.now();
  const minutes = Math.max(1, Math.round(Number(options.minutes) || 1));
  const timeKind = options.timeKind === 'day' ? 'day' : 'custom';
  const dayOffset = Number.isFinite(Number(options.dayOffset))
    ? Math.max(0, Math.round(Number(options.dayOffset)))
    : null;
  const boundaryMinutes = Number.isFinite(Number(options.boundaryMinutes))
    ? Number(options.boundaryMinutes)
    : 4 * 60;
  const until = timeKind === 'day'
    ? getNextDayBoundary(now, boundaryMinutes, { inclusive: false })
      + (dayOffset || 0) * 24 * 60 * 60 * 1000
    : now + minutes * 60 * 1000;

  const deferral = {
    taskId: String(taskId),
    mode: 'time',
    timeKind,
    dayOffset,
    boundaryMinutes,
    reason: options.reason || 'completed',
    createdAt: now,
    until,
    minutes: Math.max(1, Math.round((until - now) / 60000)),
    baseCompletions: null,
    targetTasks: null
  };
  const map = readDeferrals();
  map[deferral.taskId] = deferral;
  writeDeferrals(map);
  return deferral;
}

export function setTaskDeferral(taskId, options = {}) {
  if (!taskId) return null;
  const now = Number(options.now) || Date.now();
  const tasks = Math.max(1, Math.round(Number(options.tasks) || 1));
  const deferral = {
    taskId: String(taskId),
    mode: 'tasks',
    reason: options.reason || 'completed',
    createdAt: now,
    until: null,
    minutes: null,
    baseCompletions: getCompletionCount(),
    targetTasks: tasks
  };
  const map = readDeferrals();
  map[deferral.taskId] = deferral;
  writeDeferrals(map);
  return deferral;
}

export function getDeferral(taskId, now = Date.now(), boundaryMinutes = 4 * 60) {
  if (!taskId) return null;
  const deferral = readDeferrals()[String(taskId)];
  if (!deferral) return null;
  return getDeferralState(deferral, now, getCompletionCount(), boundaryMinutes);
}

export function getDeferralState(
  deferral,
  now = Date.now(),
  completionCount = getCompletionCount(),
  boundaryMinutes = 4 * 60
) {
  if (!deferral) return null;

  let multiplier = 1;
  let remainingMs = 0;
  let remainingTasks = 0;
  let until = Number(deferral.until) || now;

  if (deferral.mode === 'tasks') {
    const elapsed = Math.max(0, completionCount - (Number(deferral.baseCompletions) || 0));
    const target = Math.max(1, Number(deferral.targetTasks) || 1);
    multiplier = Math.max(0, Math.min(1, elapsed / target));
    remainingTasks = Math.max(0, target - elapsed);
  } else {
    const start = Number(deferral.createdAt) || now;

    if (deferral.timeKind === 'day') {
      const boundary = Number.isFinite(Number(boundaryMinutes))
        ? Number(boundaryMinutes)
        : (Number(deferral.boundaryMinutes) || 4 * 60);
      until = getNextDayBoundary(start, boundary, { inclusive: false })
        + (Number(deferral.dayOffset) || 0) * 24 * 60 * 60 * 1000;
    }

    const span = Math.max(1, until - start);
    multiplier = Math.max(0, Math.min(1, (now - start) / span));
    remainingMs = Math.max(0, until - now);
  }

  return {
    ...deferral,
    until,
    minutes: deferral.mode === 'time'
      ? Math.max(1, Math.round((until - (Number(deferral.createdAt) || now)) / 60000))
      : deferral.minutes,
    multiplier,
    remainingMs,
    remainingTasks
  };
}

export function isDeferralActive(deferral) {
  if (!deferral) return false;
  if (deferral.mode === 'tasks') return deferral.multiplier < 1;
  return deferral.remainingMs > 0;
}

export function getDeferralMultiplier(taskId, now = Date.now()) {
  const deferral = getDeferral(taskId, now);
  return deferral ? deferral.multiplier : 1;
}

export function clearDeferral(taskId) {
  if (!taskId) return false;
  const map = readDeferrals();
  if (!map[String(taskId)]) return false;
  delete map[String(taskId)];
  writeDeferrals(map);
  return true;
}

export function clearAllDeferrals() {
  localStorage.removeItem(DEFERRAL_KEY);
}

export function getAllDeferrals() {
  return readDeferrals();
}
