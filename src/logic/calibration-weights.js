import { DEFAULT_SORTING } from './tinder-ranking.js';

const CRITERIA = ['importance', 'time', 'difficulty'];
const MIN_WEIGHT = 0.05;
const MAX_WEIGHT = 0.9;

function clampWeight(value) {
  return Math.max(MIN_WEIGHT, Math.min(MAX_WEIGHT, value));
}

function normalize(weights) {
  const source = weights && typeof weights === 'object' ? weights : {};
  const result = {};

  for (const key of CRITERIA) {
    const value = Number(source[key]);
    result[key] = Number.isFinite(value) && value >= 0
      ? value
      : DEFAULT_SORTING.weights[key];
  }

  const total = CRITERIA.reduce((sum, key) => sum + result[key], 0);
  if (total <= 0) return { ...DEFAULT_SORTING.weights };

  for (const key of CRITERIA) result[key] = result[key] / total;
  return result;
}

function valueFor(task, key) {
  if (!task) return null;

  if (key === 'importance') {
    const value = Number(task.values && task.values.importance);
    return Number.isFinite(value) ? value : null;
  }

  if (key === 'time') {
    const value = Number(task.timeScore);
    return Number.isFinite(value) ? value : null;
  }

  const value = Number(task.values && task.values.difficulty);
  return Number.isFinite(value) ? value : null;
}

/**
 * Один ответ калибровки даёт слабый сигнал и по двум другим критериям.
 * Например, если в вопросе про скорость выбрана ещё и более важная задача,
 * вес важности немного растёт. Направления сортировки не меняются.
 */
export function tuneSortingWeights(sorting, dimension, winner, loser, options = {}) {
  if (!dimension || !winner || !loser) return null;

  const step = Number.isFinite(options.step) ? options.step : 0.01;
  const threshold = Number.isFinite(options.threshold) ? options.threshold : 0.5;
  const current = normalize(sorting && sorting.weights);

  const directions = {
    ...DEFAULT_SORTING.directions,
    ...(sorting && sorting.directions && typeof sorting.directions === 'object'
      ? sorting.directions
      : {})
  };

  let changed = false;

  for (const key of CRITERIA) {
    if (key === dimension) continue;

    const winnerValue = valueFor(winner, key);
    const loserValue = valueFor(loser, key);
    if (winnerValue === null || loserValue === null) continue;

    const diff = winnerValue - loserValue;
    if (Math.abs(diff) < threshold) continue;

    const preferredDiff = Number(directions[key]) < 0 ? -diff : diff;
    const delta = step * Math.min(1, Math.abs(diff) / 5);

    current[key] = clampWeight(current[key] + (preferredDiff > 0 ? delta : -delta));
    changed = true;
  }

  if (!changed) return null;

  const total = CRITERIA.reduce((sum, key) => sum + current[key], 0);
  const result = {};
  for (const key of CRITERIA) {
    result[key] = Math.round((current[key] / total) * 10000) / 10000;
  }
  return result;
}
