import { EXERCISES } from './exercises.js';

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
  return {
    ...exercise,
    personal: { ...(exercise.personal || {}), ...override }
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

export function saveExercisePersonal(id, patch) {
  const custom = readArray(CUSTOM_KEY);
  const index = custom.findIndex(exercise => exercise.id === id);
  if (index !== -1) {
    custom[index].personal = { ...(custom[index].personal || {}), ...patch };
    write(CUSTOM_KEY, custom);
    return custom[index];
  }
  const overrides = readMap(OVERRIDES_KEY);
  overrides[id] = { ...(overrides[id] || {}), ...patch };
  write(OVERRIDES_KEY, overrides);
  return getExercise(id);
}

export function addCustomExercise(data) {
  const custom = readArray(CUSTOM_KEY);
  const now = Date.now();
  const exercise = {
    id: `custom-${now}`,
    name: data.name,
    aliases: [],
    level: null,
    levelLabel: '',
    laterality: 'bilateral',
    lateralityLabel: '',
    equipment: 'manual',
    equipmentLabel: data.equipmentLabel || 'Без инвентаря',
    type: data.type || 'strength',
    typeLabel: 'Сила',
    tip: '',
    steps: [],
    mistakes: [],
    cues: [],
    muscles: { [data.group]: 1 },
    shares: { [data.group]: 100 },
    primary: [data.group],
    secondary: [],
    volume: {},
    image: '/exercises/placeholder.svg',
    video: '',
    source: '',
    personal: {
      role: data.role || 'base',
      load: data.load || null,
      current: data.current || null,
      target: data.target || null,
      goal: data.goal || null,
      note: data.note || null,
      priority: Number(data.priority) || 5,
      group: data.group,
      featured: Boolean(data.featured)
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
