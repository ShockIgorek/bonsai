// Кулдаун циклических задач и объективная сложность.
// Всё считается из completionHistory задачи.

export const BONUS_MULTIPLIER = 1.25;
export const BONUS_WINDOW_END = 1.5;
export const CARD_MIN_OPACITY = 0.35;
export const DIFFICULTY_SAMPLE_SIZE = 10;

export function getIntervalMinutes(task) {
  const minutes = Number(task && task.interval && task.interval.totalMinutes);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
}

export function getCompletionHistory(task) {
  return task && Array.isArray(task.completionHistory) ? task.completionHistory : [];
}

export function getLastCompletionAt(task) {
  const history = getCompletionHistory(task);
  if (!history.length) return null;
  const value = Number(history[history.length - 1].at);
  return Number.isFinite(value) ? value : null;
}

/**
 * Состояние кулдауна.
 * ratio = прошедшее время / интервал.
 * Во время кулдауна множитель линейно растёт 0 → 1.
 * После восстановления до 150% интервала действует бонус 1.25.
 */
export function getCooldownState(task, now = Date.now()) {
  const intervalMinutes = getIntervalMinutes(task);
  const lastAt = getLastCompletionAt(task);

  if (!intervalMinutes || !lastAt) {
    return {
      hasSchedule: false,
      isCooling: false,
      ratio: 1,
      multiplier: 1,
      opacity: 1,
      remainingMs: 0,
      nextAt: null,
      lastAt,
      bonusEndsAt: null,
      bonusRemainingMs: 0
    };
  }

  const intervalMs = intervalMinutes * 60000;
  const baseNextAt = lastAt + intervalMs;
  const wakeAdjustedAt = Number(task && task.interval && task.interval.wakeAdjustedAt) || 0;
  const wakeAdjusted = wakeAdjustedAt > lastAt && wakeAdjustedAt < baseNextAt;
  const nextAt = wakeAdjusted ? wakeAdjustedAt : baseNextAt;
  const effectiveIntervalMs = Math.max(1, nextAt - lastAt);
  const elapsed = Math.max(0, now - lastAt);
  const ratio = elapsed / effectiveIntervalMs;

  if (ratio < 1) {
    const multiplier = Math.max(0, Math.min(1, ratio));
    const opacity = CARD_MIN_OPACITY + (1 - CARD_MIN_OPACITY) * multiplier;

    return {
      hasSchedule: true,
      isCooling: true,
      ratio,
      multiplier,
      opacity,
      remainingMs: Math.max(0, nextAt - now),
      nextAt,
      lastAt,
      wakeAdjusted,
      bonusEndsAt: null,
      bonusRemainingMs: 0
    };
  }

  // Досрочное пробуждение не даёт бонус: это подстройка, а не таймер.
  const bonusActive = !wakeAdjusted && ratio < BONUS_WINDOW_END;
  const bonusEndsAt = bonusActive ? lastAt + intervalMs * BONUS_WINDOW_END : null;
  return {
    hasSchedule: true,
    isCooling: false,
    ratio,
    multiplier: bonusActive ? BONUS_MULTIPLIER : 1,
    opacity: 1,
    remainingMs: 0,
    nextAt,
    lastAt,
    wakeAdjusted,
    bonusActive,
    bonusEndsAt,
    bonusRemainingMs: bonusEndsAt ? Math.max(0, bonusEndsAt - now) : 0
  };
}

export function getDifficultyRatings(task) {
  return getCompletionHistory(task)
    .map(item => item && item.difficulty)
    .filter(value => value !== null && value !== undefined && value !== '')
    .map(value => Number(value))
    .filter(value => Number.isFinite(value))
    .slice(-DIFFICULTY_SAMPLE_SIZE);
}

export function getAverageDifficulty(task) {
  const ratings = getDifficultyRatings(task);
  if (!ratings.length) return null;
  const sum = ratings.reduce((total, value) => total + value, 0);
  return Math.round((sum / ratings.length) * 10) / 10;
}

/**
 * Итоговая сложность: среднее между субъективной базой (три уровня или
 * калибровка) и объективным средним последних 10 оценок.
 */
export function getDifficultyBreakdown(task) {
  const objective = getAverageDifficulty(task);
  const raw = task && task.difficulty;
  const initial = raw === null || raw === undefined || raw === '' ? NaN : Number(raw);
  const subjective = Number.isFinite(initial)
    ? Math.max(0, Math.min(10, initial))
    : 5;

  const effective = objective === null
    ? subjective
    : (objective + subjective) / 2;

  return {
    subjective: Math.round(subjective * 10) / 10,
    objective,
    effective: Math.round(Math.max(0, Math.min(10, effective)) * 10) / 10
  };
}

export function getEffectiveDifficulty(task) {
  return getDifficultyBreakdown(task).effective;
}
