const STATS_KEY = 'bonsai-calibration-stats';

function readStats() {
  try {
    const value = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

function writeStats(stats) {
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

export function getCalibrationCount(taskId) {
  const value = Number(readStats()[taskId]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function getAllCalibrationCounts() {
  const stats = readStats();
  const result = {};
  for (const [taskId, value] of Object.entries(stats)) {
    const count = Number(value);
    if (Number.isFinite(count) && count > 0) result[taskId] = Math.floor(count);
  }
  return result;
}

/**
 * Увеличивает общий счётчик участия задач в калибровке.
 * Возвращает актуальные значения для переданных задач.
 */
export function incrementCalibrationCounts(taskIds) {
  const stats = readStats();
  const result = {};

  for (const taskId of taskIds) {
    if (!taskId) continue;
    const next = (Number(stats[taskId]) || 0) + 1;
    stats[taskId] = next;
    result[taskId] = next;
  }

  writeStats(stats);
  return result;
}
