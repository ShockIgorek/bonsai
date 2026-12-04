const KEY = 'bonsai-exercise-visibility';

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

function write(value) {
  localStorage.setItem(KEY, JSON.stringify(value));
}

export function isExerciseHidden(id, mode) {
  const all = read();
  return Boolean(all[mode] && all[mode][id]);
}

export function setExerciseHidden(id, mode, hidden) {
  const all = read();
  const modeMap = all[mode] || {};
  if (hidden) modeMap[id] = true;
  else delete modeMap[id];
  all[mode] = modeMap;
  write(all);
}

export function getHiddenIds(mode) {
  const all = read();
  return Object.keys(all[mode] || {});
}
