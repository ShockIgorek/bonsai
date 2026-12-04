import { EXERCISES } from './exercises.js';
import { legacyRoleForKind } from './exercise-fields.js';

const OVERRIDES_KEY = 'bonsai-exercise-overrides';
const CUSTOM_KEY = 'bonsai-exercise-custom';

function readMap(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

function readArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(value) ? value : [];
  } catch (err) {
    return [];
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function applyOverride(exercise, override) {
  if (!override) return exercise;
  const { personal, ...rest } = override;
  return {
    ...exercise,
    ...rest,
    personal: { ...(exercise.personal || {}), ...(personal || {}) }
  };
}

export function getExercises() {
  const overrides = readMap(OVERRIDES_KEY);
  const custom = readArray(CUSTOM_KEY);
  const builtIn = EXERCISES.map(exercise => applyOverride(exercise, overrides[exercise.id]));
  return [...builtIn, ...custom];
}

export function getExercise(id) {
  return getExercises().find(exercise => exercise.id === id) || null;
}

export function saveExercise(id, patch) {
  const custom = readArray(CUSTOM_KEY);
  const index = custom.findIndex(exercise => exercise.id === id);
  if (index !== -1) {
    const current = custom[index];
    custom[index] = {
      ...current,
      ...patch,
      personal: { ...(current.personal || {}), ...(patch.personal || {}) }
    };
    write(CUSTOM_KEY, custom);
    return custom[index];
  }
  const overrides = readMap(OVERRIDES_KEY);
  const current = overrides[id] || {};
  overrides[id] = {
    ...current,
    ...patch,
    personal: { ...(current.personal || {}), ...(patch.personal || {}) }
  };
  write(OVERRIDES_KEY, overrides);
  return getExercise(id);
}

export function saveExercisePersonal(id, patch) {
  return saveExercise(id, { personal: patch });
}

export function addCustomExercise(data) {
  const custom = readArray(CUSTOM_KEY);
  const now = Date.now();
  const kind = data.kind || 'base';
  const primary = Array.isArray(data.primary) && data.primary.length ? data.primary : [data.group || 'chest'];
  const secondary = Array.isArray(data.secondary) ? data.secondary : [];
  const muscles = {};
  const shares = {};
  for (const muscle of primary) {
    muscles[muscle] = 1;
    shares[muscle] = Math.round(70 / primary.length);
  }
  for (const muscle of secondary) {
    if (muscles[muscle]) continue;
    muscles[muscle] = 0.5;
    shares[muscle] = secondary.length ? Math.round(30 / secondary.length) : 0;
  }

  const exercise = {
    id: `custom-${now}`,
    name: data.name,
    aliases: [],
    level: null,
    levelLabel: '',
    laterality: 'bilateral',
    lateralityLabel: '',
    equipment: 'manual',
    equipmentLabel: data.equipmentLabel || '',
    equipmentKey: data.equipmentKey || 'none',
    kind,
    atWork: Boolean(data.atWork),
    description: data.description || '',
    oneRepMax: data.oneRepMax || null,
    targetReps: data.targetReps || null,
    weight: data.weight || null,
    type: 'strength',
    typeLabel: 'Сила',
    tip: '',
    steps: [],
    mistakes: [],
    cues: [],
    muscles,
    shares,
    primary,
    secondary,
    volume: {},
    image: '/exercises/placeholder.svg',
    video: '',
    source: '',
    personal: {
      role: legacyRoleForKind(kind),
      load: data.load || null,
      current: data.current || null,
      target: data.target || null,
      goal: data.goal || null,
      note: data.note || null,
      priority: 5,
      group: primary[0],
      featured: false
    }
  };
  custom.push(exercise);
  write(CUSTOM_KEY, custom);
  return exercise;
}

export function removeCustomExercise(id) {
  const custom = readArray(CUSTOM_KEY).filter(exercise => exercise.id !== id);
  write(CUSTOM_KEY, custom);
}
