const DAY_BOUNDARY_KEY = 'bonsai-day-boundary';
export const DEFAULT_DAY_BOUNDARY_MINUTES = 4 * 60;
export const MIN_BOUNDARY_ACTIVITY = 20;

function clampMinutes(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_DAY_BOUNDARY_MINUTES;
  const rounded = Math.round(number);
  return ((rounded % 1440) + 1440) % 1440;
}

export function normalizeDayBoundarySettings(value) {
  const source = value && typeof value === 'object' ? value : {};

  return {
    mode: source.mode === 'auto' ? 'auto' : 'manual',
    minutes: clampMinutes(source.minutes),
    updatedAt: Number(source.updatedAt) || null
  };
}

export function getDayBoundarySettings() {
  try {
    const value = JSON.parse(localStorage.getItem(DAY_BOUNDARY_KEY) || 'null');
    return normalizeDayBoundarySettings(value);
  } catch (err) {
    return normalizeDayBoundarySettings(null);
  }
}

export function saveDayBoundarySettings(value) {
  const settings = normalizeDayBoundarySettings({
    ...value,
    updatedAt: Date.now()
  });
  localStorage.setItem(DAY_BOUNDARY_KEY, JSON.stringify(settings));
  return settings;
}

export function formatBoundaryMinutes(minutes) {
  const value = clampMinutes(minutes);
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

/**
 * Ищет 2-часовое окно с минимумом активности и берёт его середину.
 * Это и есть автоматическая граница нового дня.
 */
export function getAutoDayBoundaryMinutes(histogram, options = {}) {
  const bucketMinutes = Math.max(1, Number(options.bucketMinutes) || 5);
  const windowMinutes = Math.max(30, Number(options.windowMinutes) || 120);
  const minEvents = Number.isFinite(Number(options.minEvents))
    ? Number(options.minEvents)
    : MIN_BOUNDARY_ACTIVITY;

  if (!Array.isArray(histogram) || !histogram.length) return null;
  const total = histogram.reduce((sum, value) => sum + (Number(value) || 0), 0);
  if (total < minEvents) return null;

  const buckets = histogram.length;
  const values = histogram.map(value => Number(value) || 0);
  const minCount = Math.min(...values);
  const doubled = [...values, ...values];
  let best = null;

  for (let start = 0; start < buckets; start += 1) {
    if (values[start] > minCount) continue;
    if (start > 0 && values[start - 1] <= minCount) continue;

    let length = 0;
    let sum = 0;
    while (length < buckets && doubled[start + length] <= minCount) {
      sum += doubled[start + length];
      length += 1;
    }

    const candidate = { start, length, sum };
    if (
      !best
      || length > best.length
      || (length === best.length && sum < best.sum)
    ) {
      best = candidate;
    }
  }

  if (!best) return null;

  const midpoint = (best.start + best.length / 2) * bucketMinutes;
  return clampMinutes(midpoint);
}

export function getEffectiveDayBoundaryMinutes(settings, histogram) {
  const normalized = normalizeDayBoundarySettings(settings);
  if (normalized.mode !== 'auto') return normalized.minutes;

  const auto = getAutoDayBoundaryMinutes(histogram);
  return auto === null ? normalized.minutes : auto;
}

function boundaryForDate(date, minutes) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Math.floor(minutes / 60),
    minutes % 60,
    0,
    0
  ).getTime();
}

export function getNextDayBoundary(timestamp, minutes, options = {}) {
  const value = Number(timestamp);
  if (!Number.isFinite(value)) return null;
  const inclusive = options.inclusive !== false;
  const boundary = clampMinutes(minutes);
  const date = new Date(value);
  let result = boundaryForDate(date, boundary);

  if (result < value || (!inclusive && result === value)) {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    result = boundaryForDate(next, boundary);
  }

  return result;
}

export function getDayStart(timestamp, minutes) {
  const value = Number(timestamp);
  if (!Number.isFinite(value)) return null;
  const boundary = clampMinutes(minutes);
  const date = new Date(value);
  const current = boundaryForDate(date, boundary);

  if (current <= value) return current;

  const previous = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return boundaryForDate(previous, boundary);
}
