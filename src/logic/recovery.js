export const DEFAULT_RECOVERY_MINUTES = 24 * 60;
export const MIN_RECOVERY_MINUTES = 1;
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

export function normalizeRecoveryMinutes(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_RECOVERY_MINUTES;
  return Math.max(MIN_RECOVERY_MINUTES, Math.round(number));
}

export function getRecoveryMinutes(task) {
  const own = Number(task && task.recoveryMinutes);
  if (Number.isFinite(own) && own > 0) return Math.round(own);

  const legacy = Number(task && task.interval && task.interval.totalMinutes);
  if (Number.isFinite(legacy) && legacy > 0) return Math.round(legacy);

  return DEFAULT_RECOVERY_MINUTES;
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

/**
 * Обычный ритм по последним выполнениям.
 * Медиана устойчивее среднего: болезнь или отпуск не должны сразу
 * раздувать восстановление.
 */
export function getNaturalGapMinutes(task) {
  const history = task && Array.isArray(task.completionHistory)
    ? task.completionHistory
    : [];
  const times = history
    .map(entry => Number(entry && entry.at))
    .filter(value => Number.isFinite(value))
    .sort((a, b) => a - b)
    .slice(-(RECOVERY_SAMPLE_SIZE + 1));

  if (times.length < 4) return null;

  const gaps = [];
  for (let index = 1; index < times.length; index += 1) {
    const gap = times[index] - times[index - 1];
    if (gap > 0) gaps.push(gap / 60000);
  }

  if (gaps.length < 3) return null;

  const center = median(gaps);
  const withoutOutlier = gaps.filter(gap => gap <= center * 3);
  const robust = withoutOutlier.length >= 3 ? withoutOutlier : gaps;

  return Math.round(median(robust));
}

/**
 * Мягкое восстановление: задача не скрывается, а остаётся в конце колоды.
 * Рейтинг линейно растёт от 0 до исходного за recoveryMinutes.
 */
export function getRecoveryState(task, options = {}) {
  const now = Number(options.now) || Date.now();
  const recoveryMinutes = getRecoveryMinutes(task);
  const recoveryMs = Math.max(1, recoveryMinutes * 60 * 1000);
  const lastCompletionAt = getLastCompletionAt(task);
  const naturalGapMinutes = getNaturalGapMinutes(task);

  if (lastCompletionAt === null) {
    return {
      recoveryMinutes,
      lastCompletionAt: null,
      fullWeightAt: null,
      inRest: false,
      remainingMs: 0,
      naturalGapMinutes,
      readiness: 1,
      multiplier: 1,
      isDue: false,
      elapsedMs: null,
      softProgress: 1
    };
  }

  const fullWeightAt = lastCompletionAt + recoveryMs;
  const elapsedMs = Math.max(0, now - lastCompletionAt);
  const softProgress = clamp(elapsedMs / recoveryMs, 0, 1);
  const multiplier = softProgress;

  return {
    recoveryMinutes,
    lastCompletionAt,
    fullWeightAt,
    inRest: false,
    remainingMs: Math.max(0, fullWeightAt - now),
    naturalGapMinutes,
    readiness: multiplier,
    multiplier,
    isDue: now >= fullWeightAt,
    elapsedMs,
    softProgress
  };
}
