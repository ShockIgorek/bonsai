const KEY = 'bonsai-exercise-priorities';

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

export function getModePriorities(mode) {
  const all = read();
  return all[mode] && typeof all[mode] === 'object' ? all[mode] : {};
}

export function setModePriorities(mode, map) {
  const all = read();
  all[mode] = map;
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function exercisePriority(exercise, mode) {
  const map = getModePriorities(mode);
  const value = map[exercise.id];
  if (Number.isFinite(value)) return value;
  const fallback = exercise.personal && exercise.personal.priority;
  return Number.isFinite(fallback) ? fallback : 5;
}
