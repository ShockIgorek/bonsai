// Калибровка четырёх измерений: важность, скорость, сложность и время суток.
// Elo-рейтинги живут только внутри сессии, а задачи с фактическими
// замерами являются неподвижными якорями.

export const DIMENSIONS = ['importance', 'time', 'difficulty', 'clock'];
export const TEST_START_RATING = 1000;
export const TEST_K_MAX = 32;
export const TEST_K_MIN = 8;
export const MAX_ACCURACY_LEVEL = 3;

const POINTS_PER_RATING = 20;
const CLOCK_RATING_PER_MINUTE = 5;
const MINUTES_PER_RATING = 1 / CLOCK_RATING_PER_MINUTE;

function clamp(value, min = 0, max = 10) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.max(min, Math.min(max, number));
}

function round(value, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function pairKey(a, b) {
  return [a, b].sort().join('|');
}

function randomFrom(array) {
  return array[Math.floor(Math.random() * array.length)];
}

/**
 * Прогрессивный шаг обучения: новая задача двигается быстро,
 * много раз сравнённая — медленно и осторожно.
 * @param {number} count — сколько раз задачу уже сравнивали в этом измерении
 */
export function learningRate(count = 0) {
  const comparisons = Math.max(0, Number(count) || 0);
  return TEST_K_MIN + (TEST_K_MAX - TEST_K_MIN) / (1 + comparisons);
}

function isAnchor(task, dimension) {
  return !!(task && task.anchors && task.anchors[dimension]);
}

function initialRating(task, dimension) {
  if (dimension === 'time') {
    const speed = 10 - clamp(task.timeScore);
    return TEST_START_RATING + speed * 20;
  }

  if (dimension === 'difficulty') {
    return TEST_START_RATING + clamp(task.difficulty) * 20;
  }

  if (dimension === 'clock') {
    const minutes = Number(task.clockMinutes);
    const value = Number.isFinite(minutes) ? minutes : 720;
    return TEST_START_RATING + (value - 720) * CLOCK_RATING_PER_MINUTE;
  }

  return TEST_START_RATING + clamp(task.values && task.values.importance) * 20;
}

function dimensionState(session, dimension) {
  return session.dimensions[dimension];
}

function isDimensionEligible(task, dimension) {
  // У задач с квотой время не спрашивается и не оценивается.
  return dimension !== 'time' || task.timeEligible !== false;
}

function eligibleTasks(session, dimension) {
  return session.tasks.filter(task => (
    isDimensionEligible(task, dimension) && !isAnchor(task, dimension)
  ));
}

function anchorTasks(session, dimension) {
  return session.tasks.filter(task => (
    isDimensionEligible(task, dimension) && isAnchor(task, dimension)
  ));
}

function levelForCounts(eligible, counts) {
  if (!eligible.length) return MAX_ACCURACY_LEVEL;

  let level = 0;
  for (let next = 1; next <= MAX_ACCURACY_LEVEL; next += 1) {
    if (eligible.every(task => (counts[task.id] || 0) >= next)) {
      level = next;
    } else {
      break;
    }
  }
  return level;
}

function dimensionProgress(session, dimension) {
  const state = dimensionState(session, dimension);
  const eligible = eligibleTasks(session, dimension);
  const anchors = anchorTasks(session, dimension);
  const level = levelForCounts(eligible, state.counts);
  const nextLevel = Math.min(MAX_ACCURACY_LEVEL, level + 1);
  const coveredNext = eligible.filter(task => (state.counts[task.id] || 0) >= nextLevel).length;
  const coverageNext = eligible.length ? coveredNext / eligible.length : 1;
  const canCompare = eligible.length >= 2 || (eligible.length >= 1 && anchors.length >= 1);

  // Объективный прогресс — по общему числу сравнений задачи за всё время.
  const lifetimeCounts = {};
  for (const task of eligible) {
    lifetimeCounts[task.id] = Number(
      task.calibrationCounts && task.calibrationCounts[dimension]
    ) || 0;
  }

  const displayLevel = levelForCounts(eligible, lifetimeCounts);
  const displayNextLevel = Math.min(MAX_ACCURACY_LEVEL, displayLevel + 1);
  const displayCoveredNext = eligible
    .filter(task => lifetimeCounts[task.id] >= displayNextLevel).length;
  const displayCoverageNext = eligible.length ? displayCoveredNext / eligible.length : 1;

  const done = !canCompare || level >= MAX_ACCURACY_LEVEL;

  return {
    dimension,
    eligible: eligible.length,
    anchors: anchors.length,
    level,
    nextLevel,
    coverageNext,
    displayLevel,
    displayNextLevel,
    displayCoverageNext,
    liveComparisons: eligible.reduce((sum, task) => sum + lifetimeCounts[task.id], 0),
    canCompare,
    done,
    comparisons: state.comparisons,
    score: done ? Number.POSITIVE_INFINITY : level + coverageNext
  };
}

export function getCalibrationProgress(session) {
  const dimensions = {};
  let overallLevel = MAX_ACCURACY_LEVEL;
  let displayLevel = MAX_ACCURACY_LEVEL;
  let anyComparable = false;

  for (const dimension of DIMENSIONS) {
    const progress = dimensionProgress(session, dimension);
    dimensions[dimension] = progress;
    if (progress.canCompare) {
      anyComparable = true;
      overallLevel = Math.min(overallLevel, progress.level);
      displayLevel = Math.min(displayLevel, progress.displayLevel);
    }
  }

  if (!anyComparable) {
    overallLevel = 0;
    displayLevel = 0;
  }

  const comparable = DIMENSIONS
    .map(dimension => dimensions[dimension])
    .filter(progress => progress.canCompare);
  const averageNextCoverage = comparable.length
    ? comparable.reduce((sum, progress) => sum + progress.coverageNext, 0) / comparable.length
    : 1;
  const averageDisplayCoverage = comparable.length
    ? comparable.reduce((sum, progress) => sum + progress.displayCoverageNext, 0) / comparable.length
    : 1;

  const labels = ['нет данных', 'примерная', 'средняя', 'высокая'];
  const displayComparisons = Math.round(
    comparable.reduce((sum, progress) => sum + progress.liveComparisons, 0) / 2
  );
  const accuracyLabel = overallLevel > 0
    ? labels[overallLevel]
    : (session.comparisons > 0 ? 'частичная' : 'нет данных');
  const displayAccuracyLabel = displayLevel > 0
    ? labels[displayLevel]
    : (displayComparisons > 0 ? 'частичная' : 'нет данных');

  return {
    dimensions,
    level: overallLevel,
    accuracyLabel,
    progress: Math.min(1, (overallLevel + averageNextCoverage) / MAX_ACCURACY_LEVEL),
    displayLevel,
    displayAccuracyLabel,
    displayProgress: Math.min(
      1,
      (displayLevel + averageDisplayCoverage) / MAX_ACCURACY_LEVEL
    ),
    displayComparisons,
    comparisons: session.comparisons,
    canFinish: session.comparisons > 0
  };
}

export function createCalibrationSession(tasks) {
  const sessionTasks = tasks.map(task => ({ ...task }));
  const dimensions = {};

  for (const dimension of DIMENSIONS) {
    const ratings = {};
    const counts = {};

    for (const task of sessionTasks) {
      ratings[task.id] = initialRating(task, dimension);
      counts[task.id] = 0;
    }

    dimensions[dimension] = {
      ratings,
      counts,
      comparisons: 0,
      lastPairKey: null,
      seenPairs: new Set()
    };
  }

  return {
    tasks: sessionTasks,
    dimensions,
    comparisons: 0,
    lastPairIds: [],
    lastDimension: null
  };
}

function updateRatings(state, winnerId, loserId, score, winnerK, loserK) {
  const winnerRating = state.ratings[winnerId];
  const loserRating = state.ratings[loserId];
  if (!Number.isFinite(winnerRating) || !Number.isFinite(loserRating)) return false;

  const expected = 1 / (1 + Math.pow(10, (loserRating - winnerRating) / 400));
  const result = score - expected;

  const winner = state.winnerAnchor;
  const loser = state.loserAnchor;

  if (!winner) state.ratings[winnerId] = winnerRating + winnerK * result;
  if (!loser) state.ratings[loserId] = loserRating - loserK * result;

  state.counts[winnerId] = (state.counts[winnerId] || 0) + 1;
  state.counts[loserId] = (state.counts[loserId] || 0) + 1;
  state.comparisons += 1;
  return true;
}

function kFor(task, state, dimension) {
  const lifetime = Number(task && task.calibrationCounts && task.calibrationCounts[dimension]) || 0;
  const session = Number(state.counts[task.id]) || 0;
  // Статистика за всё время и счётчик сессии могут пересекаться:
  // берём большее, чтобы не считать одно сравнение дважды.
  return learningRate(Math.max(lifetime, session));
}

export function isCalibrationPairValid(session, dimension, aId, bId) {
  const state = dimensionState(session, dimension);
  if (!state) return false;

  const a = session.tasks.find(task => task.id === aId);
  const b = session.tasks.find(task => task.id === bId);
  if (!a || !b || a.id === b.id) return false;
  if (!isDimensionEligible(a, dimension) || !isDimensionEligible(b, dimension)) return false;
  if (isAnchor(a, dimension) && isAnchor(b, dimension)) return false;

  return true;
}

/**
 * Восстанавливает сохранённую сессию поверх актуального списка задач.
 * Удалённые/скрытые задачи выпадают, новые добавляются с нулевыми счётчиками.
 */
export function restoreCalibrationSession(saved, tasks) {
  const session = createCalibrationSession(tasks);
  if (!saved || typeof saved !== 'object') return session;

  const taskIds = new Set(session.tasks.map(task => task.id));

  for (const dimension of DIMENSIONS) {
    const savedState = saved.dimensions && saved.dimensions[dimension];
    if (!savedState) continue;

    const state = dimensionState(session, dimension);
    for (const task of session.tasks) {
      const rating = Number(savedState.ratings && savedState.ratings[task.id]);
      const count = Number(savedState.counts && savedState.counts[task.id]);

      if (Number.isFinite(rating)) state.ratings[task.id] = rating;
      if (Number.isFinite(count) && count > 0) state.counts[task.id] = Math.floor(count);
    }

    state.comparisons = Math.max(0, Number(savedState.comparisons) || 0);
    state.lastPairKey = typeof savedState.lastPairKey === 'string'
      ? savedState.lastPairKey
      : null;
    state.seenPairs = new Set(
      (Array.isArray(savedState.seenPairs) ? savedState.seenPairs : [])
        .filter(key => (
          typeof key === 'string'
          && key.split('|').every(id => taskIds.has(id))
        ))
    );
  }

  session.comparisons = Math.max(0, Number(saved.comparisons) || 0);
  session.currentPair = null;
  session.lastPairIds = Array.isArray(saved.lastPairIds)
    ? saved.lastPairIds.filter(id => taskIds.has(String(id))).map(String).slice(0, 2)
    : [];
  session.lastDimension = DIMENSIONS.includes(saved.lastDimension)
    ? saved.lastDimension
    : null;

  if (saved.currentPair) {
    const { dimension, aId, bId } = saved.currentPair;
    if (isCalibrationPairValid(session, dimension, aId, bId)) {
      session.currentPair = {
        dimension,
        pair: [
          session.tasks.find(task => task.id === aId),
          session.tasks.find(task => task.id === bId)
        ]
      };
    }
  }

  return session;
}

export function applyCalibrationChoice(session, dimension, winnerId, loserId) {
  const state = dimensionState(session, dimension);
  if (!state) return false;

  const winner = session.tasks.find(task => task.id === winnerId);
  const loser = session.tasks.find(task => task.id === loserId);
  if (!winner || !loser || winnerId === loserId) return false;

  const winnerAnchor = isAnchor(winner, dimension);
  const loserAnchor = isAnchor(loser, dimension);
  if (winnerAnchor && loserAnchor) return false;

  state.winnerAnchor = winnerAnchor;
  state.loserAnchor = loserAnchor;
  const updated = updateRatings(
    state,
    winnerId,
    loserId,
    1,
    kFor(winner, state, dimension),
    kFor(loser, state, dimension)
  );
  delete state.winnerAnchor;
  delete state.loserAnchor;
  if (!updated) return false;

  const key = pairKey(winnerId, loserId);
  state.lastPairKey = key;
  state.seenPairs.add(key);
  session.lastPairIds = [String(winnerId), String(loserId)];
  session.lastDimension = dimension;
  session.comparisons += 1;
  return true;
}

export function applyCalibrationDraw(session, dimension, aId, bId) {
  const state = dimensionState(session, dimension);
  if (!state) return false;

  const a = session.tasks.find(task => task.id === aId);
  const b = session.tasks.find(task => task.id === bId);
  if (!a || !b || aId === bId) return false;

  const aAnchor = isAnchor(a, dimension);
  const bAnchor = isAnchor(b, dimension);
  if (aAnchor && bAnchor) return false;

  state.winnerAnchor = aAnchor;
  state.loserAnchor = bAnchor;
  const updated = updateRatings(
    state,
    aId,
    bId,
    0.5,
    kFor(a, state, dimension),
    kFor(b, state, dimension)
  );
  delete state.winnerAnchor;
  delete state.loserAnchor;
  if (!updated) return false;

  const key = pairKey(aId, bId);
  state.lastPairKey = key;
  state.seenPairs.add(key);
  session.lastPairIds = [String(aId), String(bId)];
  session.lastDimension = dimension;
  session.comparisons += 1;
  return true;
}

/**
 * Снимок состояния перед ответом. Нужен для кнопки «Назад»:
 * ошибочный ответ можно откатить вместе с рейтингами и счётчиками.
 */
export function captureCalibrationUndo(session, dimension, aId, bId) {
  const state = dimensionState(session, dimension);
  if (!state) return null;

  return {
    dimension,
    aId,
    bId,
    aRating: state.ratings[aId],
    bRating: state.ratings[bId],
    aCount: state.counts[aId] || 0,
    bCount: state.counts[bId] || 0,
    comparisons: state.comparisons,
    sessionComparisons: session.comparisons,
    lastPairKey: state.lastPairKey,
    lastPairIds: Array.isArray(session.lastPairIds) ? session.lastPairIds.slice() : [],
    lastDimension: session.lastDimension,
    pairKey: pairKey(aId, bId)
  };
}

/**
 * Откатывает последний ответ и возвращает пару, которую нужно показать снова.
 */
export function undoCalibrationChoice(session, undo) {
  if (!undo) return null;

  const state = dimensionState(session, undo.dimension);
  if (!state) return null;

  const a = session.tasks.find(task => task.id === undo.aId);
  const b = session.tasks.find(task => task.id === undo.bId);
  if (!a || !b) return null;

  state.ratings[undo.aId] = undo.aRating;
  state.ratings[undo.bId] = undo.bRating;
  state.counts[undo.aId] = undo.aCount;
  state.counts[undo.bId] = undo.bCount;
  state.comparisons = undo.comparisons;
  state.seenPairs.delete(undo.pairKey);
  state.lastPairKey = undo.lastPairKey;

  session.comparisons = undo.sessionComparisons;
  session.lastPairIds = undo.lastPairIds.slice();
  session.lastDimension = undo.lastDimension;

  return { dimension: undo.dimension, pair: [a, b] };
}

/**
 * Пропускает пару без ответа: больше не предлагать её в этом измерении.
 * Рейтинги и счётчики сравнений не меняются.
 */
export function skipCalibrationPair(session, dimension, aId, bId) {
  const state = dimensionState(session, dimension);
  if (!state) return false;

  const a = session.tasks.find(task => task.id === aId);
  const b = session.tasks.find(task => task.id === bId);
  if (!a || !b || aId === bId) return false;

  const key = pairKey(aId, bId);
  state.lastPairKey = key;
  state.seenPairs.add(key);
  session.lastPairIds = [String(aId), String(bId)];
  session.lastDimension = dimension;
  return true;
}

function nearestAnchors(task, anchors, state, limit = 2) {
  const rating = state.ratings[task.id];

  return anchors
    .filter(anchor => anchor.id !== task.id)
    .slice()
    .sort((a, b) => (
      Math.abs(state.ratings[a.id] - rating) - Math.abs(state.ratings[b.id] - rating)
    ))
    .slice(0, limit);
}

function pairScore(a, b, dimension, state, level) {
  const counts = state.counts;
  const aAnchor = isAnchor(a, dimension);
  const bAnchor = isAnchor(b, dimension);
  const key = pairKey(a.id, b.id);

  const lifetime = task => Number(
    task.calibrationCounts && task.calibrationCounts[dimension]
  ) || 0;
  let score = -((counts[a.id] || 0) + (counts[b.id] || 0)) * 10;
  score -= (lifetime(a) + lifetime(b)) * 2;

  if (aAnchor || bAnchor) {
    const subjective = aAnchor ? b : a;
    // Первое сравнение с якорем важно, дальше — уже не так сильно.
    score += (counts[subjective.id] || 0) === 0 ? 60 : 10;
  } else {
    const sameParent = a.parentId === b.parentId;
    const crossBranch = a.topBranchId !== b.topBranchId;

    if (sameParent) score += level >= 2 ? 10 : 40;
    else if (crossBranch) score += level >= 1 ? 40 : 10;
  }

  const ratingGap = Math.abs(state.ratings[a.id] - state.ratings[b.id]);
  score -= Math.min(20, ratingGap / 20);

  if (state.seenPairs.has(key)) score -= 1000;
  if (state.lastPairKey === key) score -= 2000;

  return score;
}

function pickPairForDimension(session, dimension) {
  const state = dimensionState(session, dimension);
  const nonAnchors = eligibleTasks(session, dimension);
  const anchors = anchorTasks(session, dimension);
  const lastPair = new Set((session.lastPairIds || []).map(String));

  if (!nonAnchors.length) return null;
  if (nonAnchors.length < 2 && !anchors.length) return null;

  const lifetimeCount = task => Number(
    task.calibrationCounts && task.calibrationCounts[dimension]
  ) || 0;
  const minLifetime = Math.min(...nonAnchors.map(lifetimeCount));
  const fresh = nonAnchors.filter(task => lifetimeCount(task) === minLifetime);

  const zero = fresh.filter(task => (state.counts[task.id] || 0) === 0);

  // Сначала даём каждой новой/давно не калиброванной задаче сравнение.
  if (zero.length) {
    const task = randomFrom(zero);
    const possible = [];

    if (anchors.length) {
      possible.push(...nearestAnchors(task, anchors, state));
    }
    possible.push(...nonAnchors.filter(other => (
      other.id !== task.id && other.parentId === task.parentId
    )));
    possible.push(...nonAnchors.filter(other => other.id !== task.id));

    const unique = [];
    const seen = new Set();
    for (const other of possible) {
      if (!other || other.id === task.id || seen.has(other.id)) continue;
      if (isAnchor(task, dimension) && isAnchor(other, dimension)) continue;
      if (state.seenPairs.has(pairKey(task.id, other.id))) continue;
      seen.add(other.id);
      unique.push(other);
    }

    const preferred = unique.filter(other => !lastPair.has(String(other.id)));
    const fallback = unique.filter(other => !(
      lastPair.has(String(task.id)) && lastPair.has(String(other.id))
    ));

    const choice = randomFrom(preferred.length ? preferred : fallback);
    if (choice) return [task, choice];
  }

  const level = levelForCounts(fresh, state.counts);
  const minCount = Math.min(...fresh.map(task => state.counts[task.id] || 0));
  const pool = fresh
    .filter(task => (state.counts[task.id] || 0) <= minCount + 1)
    .slice();

  // Добавляем представителей других веток, чтобы появились кросс-веточные пары.
  const byBranch = new Map();
  for (const task of nonAnchors) {
    const key = task.topBranchId || task.id;
    if (!byBranch.has(key)) byBranch.set(key, []);
    byBranch.get(key).push(task);
  }
  for (const branchTasks of byBranch.values()) {
    const sorted = branchTasks.slice().sort((a, b) => state.ratings[b.id] - state.ratings[a.id]);
    for (const task of [sorted[0], sorted[sorted.length - 1]]) {
      if (task && !pool.some(item => item.id === task.id)) pool.push(task);
    }
  }

  const candidates = [];
  const seenCandidateKeys = new Set();

  function addCandidate(a, b) {
    if (!a || !b || a.id === b.id) return;
    if (isAnchor(a, dimension) && isAnchor(b, dimension)) return;

    const key = pairKey(a.id, b.id);
    if (seenCandidateKeys.has(key)) return;
    if (state.seenPairs.has(key)) return;
    seenCandidateKeys.add(key);
    candidates.push([a, b]);
  }

  for (let i = 0; i < pool.length; i += 1) {
    for (let j = i + 1; j < pool.length; j += 1) {
      addCandidate(pool[i], pool[j]);
    }
  }

  for (const task of pool) {
    for (const anchor of nearestAnchors(task, anchors, state)) {
      addCandidate(task, anchor);
    }
  }

  const preferred = candidates.filter(([a, b]) => (
    !lastPair.has(String(a.id)) && !lastPair.has(String(b.id))
  ));
  const fallback = candidates.filter(([a, b]) => !(
    lastPair.has(String(a.id)) && lastPair.has(String(b.id))
  ));
  const available = preferred.length ? preferred : fallback;

  if (!available.length) return null;

  available.sort((left, right) => (
    pairScore(right[0], right[1], dimension, state, level)
    - pairScore(left[0], left[1], dimension, state, level)
  ));

  return available[0];
}

export function pickNextPair(session) {
  const ordered = DIMENSIONS
    .map(dimension => dimensionProgress(session, dimension))
    .filter(progress => !progress.done)
    .sort((a, b) => {
      const aScore = a.score + (a.dimension === session.lastDimension ? 0.75 : 0);
      const bScore = b.score + (b.dimension === session.lastDimension ? 0.75 : 0);
      return aScore - bScore
        || a.comparisons - b.comparisons
        || DIMENSIONS.indexOf(a.dimension) - DIMENSIONS.indexOf(b.dimension);
    });

  for (const progress of ordered) {
    const pair = pickPairForDimension(session, progress.dimension);
    if (pair) {
      return { dimension: progress.dimension, pair };
    }
  }

  return null;
}

function ratingToPoints(rating) {
  return clamp((Number(rating) - TEST_START_RATING) / POINTS_PER_RATING);
}

function buildImportanceResult(session) {
  const state = dimensionState(session, 'importance');
  if (!state || state.comparisons === 0) return null;

  const result = {};
  for (const task of session.tasks) {
    if ((state.counts[task.id] || 0) === 0) continue;
    result[task.id] = round(ratingToPoints(state.ratings[task.id]), 1);
  }
  return result;
}

function buildTimeResult(session) {
  const state = dimensionState(session, 'time');
  if (!state || state.comparisons === 0) return null;

  const result = {};
  for (const task of session.tasks) {
    if (isAnchor(task, 'time')) {
      result[task.id] = {
        minutes: round(task.timeMinutes, 1),
        sortTimeScore: null,
        source: 'fact',
        calibrated: false
      };
      continue;
    }

    if ((state.counts[task.id] || 0) === 0) continue;

    // Сравнение отвечает на вопрос «что быстрее», а не на точные минуты.
    // Поэтому сохраняем относительный рейтинг, а оценку минут не трогаем.
    result[task.id] = {
      minutes: null,
      sortTimeScore: round(10 - ratingToPoints(state.ratings[task.id]), 1),
      source: 'calibration',
      calibrated: true
    };
  }
  return result;
}

function buildDifficultyResult(session) {
  const state = dimensionState(session, 'difficulty');
  if (!state || state.comparisons === 0) return null;

  const result = {};
  for (const task of session.tasks) {
    if (isAnchor(task, 'difficulty')) {
      result[task.id] = {
        value: round(task.difficulty, 1),
        source: 'fact',
        calibrated: false
      };
      continue;
    }

    if ((state.counts[task.id] || 0) === 0) continue;

    result[task.id] = {
      value: round(ratingToPoints(state.ratings[task.id]), 1),
      source: 'calibration',
      calibrated: true
    };
  }
  return result;
}

function buildClockResult(session) {
  const state = dimensionState(session, 'clock');
  if (!state || state.comparisons === 0) return null;

  const result = {};
  for (const task of session.tasks) {
    if (isAnchor(task, 'clock')) {
      result[task.id] = {
        minutes: Math.round(Number(task.clockMinutes) || 720),
        source: 'fact',
        comparisons: 0
      };
      continue;
    }

    if ((state.counts[task.id] || 0) === 0) continue;

    const minutes = 720 + (state.ratings[task.id] - TEST_START_RATING) * MINUTES_PER_RATING;
    result[task.id] = {
      minutes: Math.round(clamp(minutes, 0, 1440)),
      source: 'calibration',
      comparisons: state.counts[task.id] || 0
    };
  }
  return result;
}

export function finalizeCalibrationSession(session) {
  return {
    importance: buildImportanceResult(session),
    time: buildTimeResult(session),
    difficulty: buildDifficultyResult(session),
    clock: buildClockResult(session),
    progress: getCalibrationProgress(session)
  };
}
