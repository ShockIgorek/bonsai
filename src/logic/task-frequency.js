const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_GAP_MS = 60 * 1000;
const MIN_GAP_DAYS = 0.25;
const MAX_GAP_DAYS = 60;

/**
 * Когда задача появилась. Явное поле или время из id вида task_<ms>_<random>.
 */
export function getTaskCreatedAt(task) {
  if (!task) return null;

  const explicit = Number(task.createdAt);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;

  const match = typeof task.id === 'string' ? task.id.match(/^task_(\d{10,13})_/) : null;
  if (match) {
    const value = Number(match[1]);
    if (Number.isFinite(value) && value > 0) return value;
  }

  return null;
}

function completionTimes(task) {
  const history = Array.isArray(task && task.completionHistory) ? task.completionHistory : [];
  return history
    .map(item => Number(item && item.at))
    .filter(value => Number.isFinite(value) && value > 0)
    .sort((a, b) => a - b);
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Средняя частота выполнения как медианный интервал между событиями.
 *
 * Медиана, а не среднее: один отпуск или один сбой не должен
 * превращать ежедневную привычку в «редкую».
 *
 * Дубль в пределах минуты — шум, он схлопывается.
 * Если выполнений не было, берём возраст задачи; слишком молодая — неизвестно.
 */
export function getTaskFrequency(task, now = Date.now()) {
  const createdAt = getTaskCreatedAt(task);
  const times = completionTimes(task);

  const points = [createdAt, ...times]
    .filter(value => Number.isFinite(value) && value > 0)
    .sort((a, b) => a - b);

  const unique = [];
  for (const point of points) {
    if (!unique.length || point - unique[unique.length - 1] >= MIN_GAP_MS) {
      unique.push(point);
    }
  }

  const gaps = [];
  for (let index = 1; index < unique.length; index += 1) {
    gaps.push(unique[index] - unique[index - 1]);
  }

  let gapDays = null;

  if (gaps.length) {
    gapDays = median(gaps) / DAY_MS;
  } else if (createdAt) {
    const ageDays = (now - createdAt) / DAY_MS;
    // Задача появилась только что: судить о частоте не по чему.
    if (ageDays >= 1) gapDays = ageDays;
  }

  if (gapDays === null || !Number.isFinite(gapDays)) {
    return { gapDays: null, score: 0, known: false, completions: times.length };
  }

  const clamped = Math.min(MAX_GAP_DAYS, Math.max(MIN_GAP_DAYS, gapDays));
  const score = 10 * (
    Math.log(MAX_GAP_DAYS) - Math.log(clamped)
  ) / (
    Math.log(MAX_GAP_DAYS) - Math.log(MIN_GAP_DAYS)
  );

  return {
    gapDays,
    score: Math.round(score * 10) / 10,
    known: true,
    completions: times.length
  };
}

/**
 * Человеческая подпись интервала: «каждый день», «раз в 3 дн».
 */
export function formatFrequencyGap(gapDays) {
  const days = Number(gapDays);
  if (!Number.isFinite(days) || days <= 0) return '';

  if (days < 0.25) return 'несколько раз в день';

  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `раз в ${hours} ч`;
  }

  if (days < 1.5) return 'каждый день';
  if (days < 30) return `раз в ${Math.round(days)} дн`;

  const months = Math.round(days / 30);
  return months <= 1 ? 'раз в месяц' : `раз в ${months} мес`;
}

/**
 * Короткое значение без предлога: «3 дн», «каждый день».
 */
export function formatFrequencyValue(gapDays) {
  const days = Number(gapDays);
  if (!Number.isFinite(days) || days <= 0) return '—';

  if (days < 0.25) return 'несколько раз в день';
  if (days < 1) return `${Math.max(1, Math.round(days * 24))} ч`;
  if (days < 1.5) return 'каждый день';
  if (days < 30) return `${Math.round(days)} дн`;

  const months = Math.round(days / 30);
  return months <= 1 ? 'месяц' : `${months} мес`;
}
