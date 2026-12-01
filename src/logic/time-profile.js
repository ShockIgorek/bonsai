export const TIME_PROFILE_POINTS = 10;
export const TIME_PROFILE_MAX_MINUTES = 24 * 60;

function minutesOfDay(timestamp) {
  const date = new Date(Number(timestamp));
  if (!Number.isFinite(date.getTime())) return null;
  return date.getHours() * 60 + date.getMinutes();
}

function readCompletions(task, moodId = null) {
  const history = Array.isArray(task && task.completionHistory)
    ? task.completionHistory
    : [];

  const filtered = moodId
    ? history.filter(item => item && item.moodId === moodId)
    : history;

  return filtered
    .filter(item => Number.isFinite(Number(item && item.at)))
    .slice(-TIME_PROFILE_POINTS);
}

function spreadSigma(points) {
  if (points.length < 2) return 60;

  const values = points.map(point => point.minutes);
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length;
  const deviation = Math.sqrt(variance);

  return Math.max(25, Math.min(120, deviation || 45));
}

function kernelValue(minutes, point, sigma) {
  const diff = (minutes - point.minutes) / sigma;
  return point.weight * Math.exp(-0.5 * diff * diff);
}

function buildCurve(points, sigma) {
  const curve = [];
  const totalWeight = points.reduce((sum, point) => sum + point.weight, 0);

  for (let minute = 0; minute <= TIME_PROFILE_MAX_MINUTES; minute += 10) {
    const value = points.reduce(
      (sum, point) => sum + kernelValue(minute, point, sigma),
      0
    ) / Math.max(TIME_PROFILE_POINTS, totalWeight);

    curve.push({ minutes: minute, value: Math.min(1, value) });
  }

  return curve;
}

/**
 * Временной профиль задачи.
 * Объективные точки — последние 10 выполнений.
 * Если в настроении уже 10 своих выполнений, используем только их.
 * Иначе берём общий профиль и усиливаем точки активного настроения.
 */
export function getTimeProfile(task, options = {}) {
  const activeMoodId = options.activeMoodId || null;
  const now = Number(options.now) || Date.now();

  const globalEntries = readCompletions(task);
  const moodEntries = activeMoodId && activeMoodId !== 'default'
    ? readCompletions(task, activeMoodId)
    : [];

  const useMoodOnly = moodEntries.length >= TIME_PROFILE_POINTS;
  const source = useMoodOnly ? moodEntries : globalEntries;

  const points = source.map(entry => {
    const minutes = minutesOfDay(entry.at);
    if (minutes === null) return null;

    const isMoodPoint = activeMoodId
      && activeMoodId !== 'default'
      && entry.moodId === activeMoodId;

    return {
      at: Number(entry.at),
      minutes,
      weight: !useMoodOnly && isMoodPoint ? 2 : 1,
      type: 'actual'
    };
  }).filter(Boolean);

  const hasEnoughObjective = source.length >= TIME_PROFILE_POINTS
    || globalEntries.length >= TIME_PROFILE_POINTS;

  const subjective = !hasEnoughObjective && Array.isArray(task && task.timeProfileSubjective)
    ? task.timeProfileSubjective.slice(-TIME_PROFILE_POINTS)
    : [];

  for (const point of subjective) {
    const minutes = Number(point && point.minutes);
    if (!Number.isFinite(minutes)) continue;
    points.push({
      at: Number(point.at) || null,
      minutes: Math.max(0, Math.min(TIME_PROFILE_MAX_MINUTES, minutes)),
      weight: Math.max(0.2, Math.min(1, Number(point.weight) || 0.5)),
      type: 'subjective'
    });
  }

  const sigma = spreadSigma(points);
  const curve = buildCurve(points, sigma);
  const currentMinutes = minutesOfDay(now) ?? 0;

  return {
    points,
    curve,
    sigma,
    currentMinutes,
    hasData: points.length > 0,
    useMoodOnly
  };
}
