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
  const deferral = {
    taskId: String(taskId),
    mode: 'time',
    reason: options.reason || 'completed',
    createdAt: now,
    until: now + minutes * 60 * 1000,
    minutes,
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

export function getDeferral(taskId, now = Date.now()) {
  if (!taskId) return null;
  const deferral = readDeferrals()[String(taskId)];
  if (!deferral) return null;
  return getDeferralState(deferral, now);
}

export function getDeferralState(deferral, now = Date.now(), completionCount = getCompletionCount()) {
  if (!deferral) return null;

  let multiplier = 1;
  let remainingMs = 0;
  let remainingTasks = 0;

  if (deferral.mode === 'tasks') {
    const elapsed = Math.max(0, completionCount - (Number(deferral.baseCompletions) || 0));
    const target = Math.max(1, Number(deferral.targetTasks) || 1);
    multiplier = Math.max(0, Math.min(1, elapsed / target));
    remainingTasks = Math.max(0, target - elapsed);
  } else {
    const start = Number(deferral.createdAt) || now;
    const until = Number(deferral.until) || now;
    const span = Math.max(1, until - start);
    multiplier = Math.max(0, Math.min(1, (now - start) / span));
    remainingMs = Math.max(0, until - now);
  }

  return {
    ...deferral,
    multiplier,
    remainingMs,
    remainingTasks
  };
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
