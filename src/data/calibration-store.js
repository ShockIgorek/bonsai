const SESSIONS_KEY = 'bonsai-calibration-sessions';
const DIMENSIONS = ['importance', 'time', 'difficulty', 'clock'];
const SESSION_VERSION = 2;

function readAll() {
  try {
    const value = JSON.parse(localStorage.getItem(SESSIONS_KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

function writeAll(sessions) {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}

function serializeSession(session) {
  const dimensions = {};

  for (const dimension of DIMENSIONS) {
    const state = session.dimensions && session.dimensions[dimension];
    if (!state) continue;

    dimensions[dimension] = {
      ratings: { ...(state.ratings || {}) },
      counts: { ...(state.counts || {}) },
      comparisons: Number(state.comparisons) || 0,
      lastPairKey: state.lastPairKey || null,
      seenPairs: state.seenPairs instanceof Set
        ? Array.from(state.seenPairs)
        : (Array.isArray(state.seenPairs) ? state.seenPairs : [])
    };
  }

  return {
    version: SESSION_VERSION,
    dimensions,
    comparisons: Number(session.comparisons) || 0,
    lastPairIds: Array.isArray(session.lastPairIds)
      ? session.lastPairIds.map(String).slice(0, 2)
      : [],
    lastDimension: session.lastDimension || null,
    currentPair: session.currentPair
      ? {
        dimension: session.currentPair.dimension,
        aId: session.currentPair.pair[0].id,
        bId: session.currentPair.pair[1].id
      }
      : null,
    updatedAt: Date.now()
  };
}

export function loadCalibrationSession(moodId) {
  const sessions = readAll();
  const session = sessions[moodId];
  // Сессии старой математики могли накопить крайние рейтинги.
  // Их прогресс не переносим: сохранённые результаты задач остаются.
  if (!session || session.version !== SESSION_VERSION) return null;
  return session;
}

export function saveCalibrationSession(moodId, session) {
  const sessions = readAll();
  sessions[moodId] = serializeSession(session);
  writeAll(sessions);
}

export function clearCalibrationSession(moodId) {
  const sessions = readAll();
  if (!sessions[moodId]) return;
  delete sessions[moodId];
  writeAll(sessions);
}
