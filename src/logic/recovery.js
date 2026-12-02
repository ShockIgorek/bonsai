import {
  DEFAULT_DAY_BOUNDARY_MINUTES,
  getNextDayBoundary
} from './day-boundary.js';

export const DEFAULT_MIN_REST_MINUTES = 24 * 60;
export const DEFAULT_RECOVERY_MINUTES = 48 * 60;
export const MIN_MIN_REST_MINUTES = 1;
export const RECOVERY_START_MULTIPLIER = 0.35;
export const RECOVERY_SAMPLE_SIZE = 10;

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.max(min, Math.min(max, number));
}

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[middle];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

export function normalizeMinRestMinutes(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_MIN_REST_MINUTES;
  return Math.max(MIN_MIN_REST_MINUTES, Math.round(number));
}

export function getMinRestMinutes(task) {
  const own = Number(task && task.minRestMinutes);
  if (Number.isFinite(own) && own >= MIN_MIN_REST_MINUTES) {
    return Math.round(own);
  }

  const legacy = Number(task && task.interval && task.interval.totalMinutes);
  if (Number.isFinite(legacy) && legacy >= MIN_MIN_REST_MINUTES) {
    return Math.round(legacy);
  }

  return DEFAULT_MIN_REST_MINUTES;
}

export function normalizeRecoveryMinutes(value, minRestMinutes = DEFAULT_MIN_REST_MINUTES) {
  const minRest = normalizeMinRestMinutes(minRestMinutes);
  const number = Number(value);
  if (!Number.isFinite(number)) return Math.max(minRest, DEFAULT_RECOVERY_MINUTES);
  return Math.max(minRest, Math.round(number));
}

export function getRecoveryMinutes(task) {
  const minRest = getMinRestMinutes(task);
  const own = Number(task && task.recoveryMinutes);
  if (Number.isFinite(own) && own > 0) {
    return Math.max(minRest, Math.round(own));
  }

  const legacy = Number(task && task.interval && task.interval.totalMinutes);
  if (Number.isFinite(legacy) && legacy > 0) {
    return Math.max(minRest, Math.round(legacy));
  }

  return Math.max(minRest, DEFAULT_RECOVERY_MINUTES);
}

export function getRefreshOnNextDay(task) {
  return !(task && task.refreshOnNextDay === false);
}

export function getLastCompletionAt(task) {
  const history = task && Array.isArray(task.completionHistory)
    ? task.completionHistory
    : [];
  let last = null;

  for (const entry of history) {
    const at = Number(entry && entry.at);
    if (Number.isFinite(at) && (last === null || at > last)) last = at;
  }

  return last;
}

export function getNaturalGapMinutes(task) {
  const history = task && Array.isArray(task.completionHistory)
    ? task.completionHistory
    : [];
  const times = history
    .map(entry => Number(entry && entry.at))
    .filter(value => Number.isFinite(value))
    .sort((a, b) => a - b)
    .slice(-(RECOVERY_SAMPLE_SIZE + 1));

  if (times.length < 2) return null;

  const gaps = [];
  for (let index = 1; index < times.length; index += 1) {
    const gap = times[index] - times[index - 1];
    if (gap > 0) gaps.push(gap / 60000);
  }

  return gaps.length ? Math.round(median(gaps)) : null;
}

/**
 * Состояние минимального отдыха.
 *
 * Галочка «обновлять на следующий день» включается, только если после
 * минимального отдыха до границы дня остаётся ещё один полный отдых.
 */
export function getRecoveryState(task, options = {}) {
  const now = Number(options.now) || Date.now();
  const boundaryMinutes = Number.isFinite(Number(options.boundaryMinutes))
    ? Number(options.boundaryMinutes)
    : DEFAULT_DAY_BOUNDARY_MINUTES;
  const minRestMinutes = getMinRestMinutes(task);
  const recoveryMinutes = getRecoveryMinutes(task);
  const refreshOnNextDay = getRefreshOnNextDay(task);
  const lastCompletionAt = getLastCompletionAt(task);
  const naturalGapMinutes = getNaturalGapMinutes(task);
  const restMs = minRestMinutes * 60 * 1000;

  if (lastCompletionAt === null) {
    return {
      minRestMinutes,
      recoveryMinutes,
      refreshOnNextDay,
      lastCompletionAt: null,
      earliestAt: null,
      returnAt: null,
      inRest: false,
      fullWeightAt: null,
      remainingMs: 0,
      naturalGapMinutes,
      readiness: 1,
      multiplier: 1,
      isDue: false,
      elapsedMs: null,
      softProgress: 1
    };
  }

  const earliestAt = lastCompletionAt + restMs;
  const threshold = refreshOnNextDay
    ? lastCompletionAt + 2 * restMs
    : earliestAt;
  let returnAt = refreshOnNextDay
    ? getNextDayBoundary(threshold, boundaryMinutes, { inclusive: true })
    : earliestAt;

  const forcedAt = Number(options.forcedAt) || 0;
  if (forcedAt >= lastCompletionAt) {
    returnAt = lastCompletionAt;
  }

  const inRest = returnAt > now;
  const elapsedMs = Math.max(0, now - lastCompletionAt);
  const softStartAt = returnAt;
  const softMs = Math.max(1, (recoveryMinutes - minRestMinutes) * 60 * 1000);
  const softElapsed = Math.max(0, now - softStartAt);
  const softProgress = clamp(softElapsed / softMs, 0, 1);
  const fullWeightAt = returnAt + softMs;
  const readiness = inRest
    ? 0
    : RECOVERY_START_MULTIPLIER + (1 - RECOVERY_START_MULTIPLIER) * softProgress;

  return {
    minRestMinutes,
    recoveryMinutes,
    refreshOnNextDay,
    lastCompletionAt,
    earliestAt,
    returnAt,
    inRest,
    fullWeightAt,
    remainingMs: Math.max(0, returnAt - now),
    naturalGapMinutes,
    readiness,
    multiplier: readiness,
    isDue: elapsedMs >= recoveryMinutes * 60 * 1000,
    elapsedMs,
    softProgress
  };
}
