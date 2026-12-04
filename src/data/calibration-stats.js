const STATS_KEY = 'bonsai-calibration-stats';
const DIMENSIONS = ['importance', 'time', 'difficulty', 'clock'];

function emptyEntry() {
  return { total: 0, importance: 0, time: 0, difficulty: 0, clock: 0 };
}

function normalizeEntry(value) {
  if (typeof value === 'number') {
    const total = Math.max(0, Math.floor(value));
    const base = Math.floor(total / DIMENSIONS.length);
    let remainder = total % DIMENSIONS.length;
    const entry = emptyEntry();

    entry.total = total;
    for (const dimension of DIMENSIONS) {
      entry[dimension] = base + (remainder > 0 ? 1 : 0);
      remainder = Math.max(0, remainder - 1);
    }
    return entry;
  }

  if (!value || typeof value !== 'object') return emptyEntry();

  const entry = emptyEntry();
  for (const dimension of DIMENSIONS) {
    const count = Number(value[dimension]);
    entry[dimension] = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  }

  const storedTotal = Number(value.total);
  entry.total = Number.isFinite(storedTotal) && storedTotal > 0
    ? Math.floor(storedTotal)
    : DIMENSIONS.reduce((sum, dimension) => sum + entry[dimension], 0);

  return entry;
}

function readStats() {
  try {
    const value = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
    if (!value || typeof value !== 'object') return {};

    const result = {};
    for (const [taskId, entry] of Object.entries(value)) {
      result[taskId] = normalizeEntry(entry);
    }
    return result;
  } catch (err) {
    return {};
  }
}

function writeStats(stats) {
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

export function getCalibrationCount(taskId) {
  const entry = readStats()[taskId];
  return entry ? entry.total : 0;
}

export function getAllCalibrationCounts() {
  const stats = readStats();
  const result = {};
  for (const [taskId, entry] of Object.entries(stats)) {
    if (entry.total > 0) result[taskId] = entry.total;
  }
  return result;
}

export function getAllCalibrationCountsByDimension() {
  const stats = readStats();
  const result = {};
  for (const [taskId, entry] of Object.entries(stats)) {
    if (entry.total > 0) {
      result[taskId] = {
        importance: entry.importance,
        time: entry.time,
        difficulty: entry.difficulty,
        clock: entry.clock
      };
    }
  }
  return result;
}

/**
 * Увеличивает общий и покритериальный счётчик участия задач в калибровке.
 * Возвращает актуальные значения total для переданных задач.
 */
export function incrementCalibrationCounts(taskIds, dimension) {
  const stats = readStats();
  const result = {};

  for (const taskId of taskIds) {
    if (!taskId) continue;

    const entry = stats[taskId] || emptyEntry();
    entry.total += 1;
    if (dimension && DIMENSIONS.includes(dimension)) entry[dimension] += 1;

    stats[taskId] = entry;
    result[taskId] = entry.total;
  }

  writeStats(stats);
  return result;
}

/**
 * Откатывает счётчики участия задач в калибровке (кнопка «Назад»).
 * Возвращает актуальные значения total для переданных задач.
 */
export function decrementCalibrationCounts(taskIds, dimension) {
  const stats = readStats();
  const result = {};

  for (const taskId of taskIds) {
    if (!taskId) continue;

    const entry = stats[taskId];
    if (!entry) continue;

    entry.total = Math.max(0, entry.total - 1);
    if (dimension && DIMENSIONS.includes(dimension)) {
      entry[dimension] = Math.max(0, entry[dimension] - 1);
    }

    if (entry.total === 0) {
      delete stats[taskId];
    } else {
      stats[taskId] = entry;
    }
    result[taskId] = entry.total;
  }

  writeStats(stats);
  return result;
}
