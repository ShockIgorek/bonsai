const KEY = 'bonsai-exercise-recovery';
const HOUR = 60 * 60 * 1000;

// Базовые окна восстановления по группам, часы.
export const RECOVERY_HOURS = {
  chest: 72,
  lats: 72,
  quads: 72,
  glutes: 72,
  hamstrings: 72,
  lowerBack: 72,
  shoulders: 48,
  traps: 48,
  biceps: 48,
  triceps: 48,
  forearms: 24,
  abs: 24,
  calves: 24,
  obliques: 24,
  neck: 24
};

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!value || typeof value !== 'object') return { exercises: {}, muscles: {} };
    return {
      exercises: value.exercises || {},
      muscles: value.muscles || {}
    };
  } catch (err) {
    return { exercises: {}, muscles: {} };
  }
}

function write(value) {
  localStorage.setItem(KEY, JSON.stringify(value));
}

export function markExerciseDone(exercise, now = Date.now()) {
  const store = read();
  store.exercises[exercise.id] = now;
  for (const muscle of exercise.primary || []) {
    store.muscles[muscle] = now;
  }
  for (const muscle of exercise.secondary || []) {
    if (!store.muscles[muscle] || store.muscles[muscle] < now) {
      store.muscles[muscle] = now;
    }
  }
  write(store);
}

export function resetRecovery() {
  localStorage.removeItem(KEY);
}

export function lastDoneAt(exerciseId) {
  return read().exercises[exerciseId] || 0;
}

export function recoveryUntil(exercise, now = Date.now()) {
  const store = read();
  let until = 0;
  for (const muscle of exercise.primary || []) {
    const done = store.muscles[muscle] || 0;
    if (!done) continue;
    const hours = RECOVERY_HOURS[muscle] ?? 48;
    until = Math.max(until, done + hours * HOUR);
  }
  return until;
}

export function recoveryLabel(ms) {
  const hours = Math.ceil(ms / HOUR);
  if (hours <= 1) return 'меньше часа';
  if (hours < 24) return `${hours} ч`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return rest ? `${days} д ${rest} ч` : `${days} д`;
}

export function orderForDeck(exercises, now = Date.now()) {
  const store = read();
  return [...exercises].sort((a, b) => {
    const untilA = recoveryUntil(a, now);
    const untilB = recoveryUntil(b, now);
    const recoveringA = untilA > now;
    const recoveringB = untilB > now;
    if (recoveringA !== recoveringB) return recoveringA ? 1 : -1;
    if (recoveringA) return untilA - untilB;
    const priorityA = a.personal?.priority ?? 0;
    const priorityB = b.personal?.priority ?? 0;
    if (priorityA !== priorityB) return priorityB - priorityA;
    const doneA = store.exercises[a.id] || 0;
    const doneB = store.exercises[b.id] || 0;
    if (doneA !== doneB) return doneA - doneB;
    return a.name.localeCompare(b.name, 'ru');
  });
}
