import { getMoods, saveMoods } from './moods-store.js';
import { DEFAULT_SORTING } from '../logic/tinder-ranking.js';
import { getDefaultPreset, getSortingPreset } from '../logic/sorting-presets.js';
import { normalizeTempo, directionsFromTempo } from '../logic/tempo-profile.js';

const CRITERIA = ['importance', 'time', 'difficulty'];

function round(value, decimals = 4) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function normalizeSortingConfig(config = {}) {
  const sourceWeights = config.weights && typeof config.weights === 'object'
    ? config.weights
    : {};
  const sourceDirections = config.directions && typeof config.directions === 'object'
    ? config.directions
    : {};

  const weights = {};
  for (const criterion of CRITERIA) {
    const value = Number(sourceWeights[criterion]);
    weights[criterion] = Number.isFinite(value) && value >= 0
      ? value
      : DEFAULT_SORTING.weights[criterion];
  }

  let total = CRITERIA.reduce((sum, criterion) => sum + weights[criterion], 0);
  if (total <= 0) {
    const fallback = getDefaultPreset().weights;
    for (const criterion of CRITERIA) weights[criterion] = fallback[criterion];
    total = CRITERIA.reduce((sum, criterion) => sum + weights[criterion], 0);
  }

  const normalizedWeights = {};
  for (const criterion of CRITERIA) {
    normalizedWeights[criterion] = round(weights[criterion] / total);
  }

  const tempo = normalizeTempo(config.tempo);
  const sourceBase = config.baseDirections && typeof config.baseDirections === 'object'
    ? config.baseDirections
    : sourceDirections;
  const baseDirections = {};
  for (const criterion of CRITERIA) {
    const raw = sourceBase[criterion];
    baseDirections[criterion] = raw === undefined || raw === null || raw === ''
      ? DEFAULT_SORTING.directions[criterion]
      : (Number(raw) < 0 ? -1 : 1);
  }

  const learnedDirections = directionsFromTempo(tempo, baseDirections);
  const directions = {};
  for (const criterion of CRITERIA) {
    const raw = sourceDirections[criterion];
    directions[criterion] = raw === undefined || raw === null || raw === ''
      ? learnedDirections[criterion]
      : (Number(raw) < 0 ? -1 : 1);
  }

  return {
    weights: normalizedWeights,
    directions,
    baseDirections,
    tempo,
    presetId: config.presetId || null
  };
}

export function saveMoodSorting(moodId, config) {
  const moods = getMoods();
  const index = moods.findIndex(mood => mood.id === moodId);
  if (index === -1) return null;

  const normalized = normalizeSortingConfig(config);
  moods[index] = {
    ...moods[index],
    sorting: normalized
  };
  saveMoods(moods);
  return normalized;
}

export function applySortingPreset(moodId, presetId) {
  const preset = getSortingPreset(presetId);
  if (!preset) return null;

  return saveMoodSorting(moodId, {
    weights: preset.weights,
    directions: preset.directions,
    presetId: preset.id
  });
}

export function resetMoodTempo(moodId) {
  const moods = getMoods();
  const index = moods.findIndex(mood => mood.id === moodId);
  if (index === -1) return null;

  const mood = moods[index];
  if (!mood.sorting || !mood.sorting.tempo || !mood.sorting.tempo.evidence) {
    return null;
  }

  const base = mood.sorting.baseDirections
    || mood.sorting.directions
    || DEFAULT_SORTING.directions;

  const normalized = normalizeSortingConfig({
    weights: mood.sorting.weights,
    directions: base,
    baseDirections: base,
    tempo: null,
    presetId: mood.sorting.presetId || null
  });

  moods[index] = { ...mood, sorting: normalized };
  saveMoods(moods);
  return normalized;
}

export function resetMoodSorting(moodId) {
  const moods = getMoods();
  const index = moods.findIndex(mood => mood.id === moodId);
  if (index === -1) return false;

  const next = { ...moods[index] };
  delete next.sorting;
  moods[index] = next;
  saveMoods(moods);
  return true;
}
