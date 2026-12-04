const ACTIVE_KEY = 'bonsai-training-session';
const HISTORY_KEY = 'bonsai-training-sessions';
const HISTORY_LIMIT = 100;

export const SESSION_MODES = {
  strength: {
    id: 'strength',
    label: 'Сила',
    hint: '2 обязательных подхода, отдых 2,5–5 мин',
    restMin: 5, // TODO: вернуть 150 перед реальным тестом
    restMax: 300,
    requiredSets: 2,
    maxSets: 5
  },
  mass: {
    id: 'mass',
    label: 'Масса',
    hint: '2 обязательных подхода, отдых 1,5–3 мин',
    restMin: 5, // TODO: вернуть 90 перед реальным тестом
    restMax: 180,
    requiredSets: 2,
    maxSets: 5
  },
  cardio: {
    id: 'cardio',
    label: 'Кардио',
    hint: 'Короткий отдых 30 с – 1,5 мин',
    restMin: 5, // TODO: вернуть 30 перед реальным тестом
    restMax: 90,
    requiredSets: 2,
    maxSets: 5
  }
};

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value == null ? fallback : value;
  } catch (err) {
    return fallback;
  }
}

function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function dateKey(now) {
  const date = new Date(now);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function getActiveSession() {
  const session = readJSON(ACTIVE_KEY, null);
  return session && session.id ? session : null;
}

export function startSession(mode, now = Date.now()) {
  const session = {
    id: `session-${now}`,
    date: dateKey(now),
    mode: SESSION_MODES[mode] ? mode : 'strength',
    startedAt: now,
    finishedAt: null,
    exercises: [],
    fatigue: {},
    exerciseSets: {}
  };
  writeJSON(ACTIVE_KEY, session);
  return session;
}

export function addExercise(session, exercise, now = Date.now()) {
  session.exercises.push({
    exerciseId: exercise.id,
    name: exercise.name,
    startedAt: now,
    sets: []
  });
  writeJSON(ACTIVE_KEY, session);
  return session.exercises[session.exercises.length - 1];
}

export function logSet(session, exerciseIndex, set, now = Date.now()) {
  const entry = session.exercises[exerciseIndex];
  if (!entry) return null;
  const record = {
    reps: Math.max(0, Math.round(Number(set.reps) || 0)),
    weight: Math.max(0, Number(set.weight) || 0),
    workMs: Math.max(0, Number(set.workMs) || 0),
    restMs: null,
    at: now
  };
  entry.sets.push(record);
  writeJSON(ACTIVE_KEY, session);
  return record;
}

export function updateLastSet(session, exerciseIndex, patch) {
  const entry = session.exercises[exerciseIndex];
  if (!entry || !entry.sets.length) return;
  const last = entry.sets[entry.sets.length - 1];
  if (patch.reps != null) last.reps = Math.max(0, Math.round(Number(patch.reps) || 0));
  if (patch.weight != null) last.weight = Math.max(0, Number(patch.weight) || 0);
  writeJSON(ACTIVE_KEY, session);
}

export function addSessionFatigue(session, exercise, sets = 1) {
  if (!session || !exercise) return;
  session.fatigue = session.fatigue || {};
  session.exerciseSets = session.exerciseSets || {};
  for (const muscle of exercise.primary || []) {
    session.fatigue[muscle] = (session.fatigue[muscle] || 0) + sets;
  }
  for (const muscle of exercise.secondary || []) {
    session.fatigue[muscle] = (session.fatigue[muscle] || 0) + sets * 0.5;
  }
  session.exerciseSets[exercise.id] = (session.exerciseSets[exercise.id] || 0) + sets;
  writeJSON(ACTIVE_KEY, session);
}

export function setSessionActive(session, active) {
  session.active = Boolean(active);
  writeJSON(ACTIVE_KEY, session);
}

export function setRestTime(session, exerciseIndex, restMs) {
  const entry = session.exercises[exerciseIndex];
  if (!entry || !entry.sets.length) return;
  const last = entry.sets[entry.sets.length - 1];
  if (last.restMs == null) {
    last.restMs = Math.max(0, Number(restMs) || 0);
    writeJSON(ACTIVE_KEY, session);
  }
}

export function finishSession(session, now = Date.now()) {
  session.finishedAt = now;
  const history = readJSON(HISTORY_KEY, []);
  history.unshift(session);
  writeJSON(HISTORY_KEY, history.slice(0, HISTORY_LIMIT));
  localStorage.removeItem(ACTIVE_KEY);
  return session;
}

export function cancelSession() {
  localStorage.removeItem(ACTIVE_KEY);
}

export function getSessionHistory() {
  return readJSON(HISTORY_KEY, []);
}

export function sessionStats(session) {
  const exercises = Array.isArray(session && session.exercises) ? session.exercises : [];
  let sets = 0;
  let reps = 0;
  let tonnage = 0;
  for (const exercise of exercises) {
    const entries = Array.isArray(exercise && exercise.sets) ? exercise.sets : [];
    sets += entries.length;
    for (const set of entries) {
      reps += Number(set && set.reps) || 0;
      tonnage += (Number(set && set.reps) || 0) * (Number(set && set.weight) || 0);
    }
  }
  return { sets, reps, tonnage };
}
