export const TEMPO_THRESHOLD = 0.24;
export const TEMPO_STEP = 0.08;
export const TEMPO_MAX = 1;

const DEFAULT_DIRECTIONS = {
  importance: 1,
  time: -1,
  difficulty: -1
};

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.max(min, Math.min(max, number));
}

function round(value, decimals = 3) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function readTimeScore(task) {
  const calibrated = task && task.sortTimeScore;
  if (calibrated !== null && calibrated !== undefined) {
    const value = Number(calibrated);
    if (Number.isFinite(value)) return value;
  }

  const value = Number(task && task.timeScore);
  return Number.isFinite(value) ? value : 5;
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function normalizeTempo(value) {
  const source = value && typeof value === 'object' ? value : {};

  return {
    time: round(clamp(source.time, -TEMPO_MAX, TEMPO_MAX)),
    difficulty: round(clamp(source.difficulty, -TEMPO_MAX, TEMPO_MAX)),
    evidence: Math.max(0, Math.floor(Number(source.evidence) || 0)),
    updatedAt: Number(source.updatedAt) || null
  };
}

export function directionsFromTempo(tempo, fallback = DEFAULT_DIRECTIONS) {
  const value = normalizeTempo(tempo);
  const base = fallback && typeof fallback === 'object' ? fallback : DEFAULT_DIRECTIONS;

  const directionFor = (key) => {
    const learned = value[key];
    if (learned >= TEMPO_THRESHOLD) return 1;
    if (learned <= -TEMPO_THRESHOLD) return -1;
    return Number(base[key]) < 0 ? -1 : 1;
  };

  return {
    importance: directionFor('importance'),
    time: directionFor('time'),
    difficulty: directionFor('difficulty')
  };
}

/**
 * Один выбор пользователя немного двигает личный темп.
 * Сигнал накапливается, поэтому одно действие не переворачивает колоду.
 */
export function applyTempoEvidence(sorting, evidence) {
  const current = normalizeTempo(sorting && sorting.tempo);
  const baseDirections = sorting && sorting.baseDirections
    ? sorting.baseDirections
    : (sorting && sorting.directions
      ? sorting.directions
      : directionsFromTempo(current));
  const weight = clamp(evidence && evidence.weight, 0.1, 1);
  const timeDelta = Number(evidence && evidence.timeDelta);
  const difficultyDelta = Number(evidence && evidence.difficultyDelta);

  let changed = false;

  if (Number.isFinite(timeDelta) && Math.abs(timeDelta) >= 0.08) {
    current.time = round(clamp(
      current.time + timeDelta * TEMPO_STEP * weight,
      -TEMPO_MAX,
      TEMPO_MAX
    ));
    changed = true;
  }

  if (Number.isFinite(difficultyDelta) && Math.abs(difficultyDelta) >= 0.08) {
    current.difficulty = round(clamp(
      current.difficulty + difficultyDelta * TEMPO_STEP * weight,
      -TEMPO_MAX,
      TEMPO_MAX
    ));
    changed = true;
  }

  if (!changed) return null;

  current.evidence += 1;
  current.updatedAt = Number(evidence && evidence.at) || Date.now();

  return {
    ...(sorting || {}),
    tempo: current,
    baseDirections,
    directions: directionsFromTempo(current, baseDirections)
  };
}

/**
 * Сравнивает выполненную задачу с остальными доступными.
 * Чем глубже пользователь ушёл в колоду, чтобы выполнить именно её,
 * тем сильнее сигнал.
 */
export function buildTempoEvidence(completed, others, options = {}) {
  if (!completed || !Array.isArray(others) || !others.length) return null;

  const otherTimes = others.map(readTimeScore);
  const otherDifficulty = others.map(task => clamp(task && task.difficulty, 0, 10));
  const depth = clamp(options.depth, 0, 1);
  const weight = 0.25 + depth * 0.75;
  const threshold = Number.isFinite(Number(options.threshold))
    ? Number(options.threshold)
    : 0.12;

  const timeDelta = (readTimeScore(completed) - average(otherTimes)) / 5;
  const difficultyDelta = (
    clamp(completed.difficulty, 0, 10) - average(otherDifficulty)
  ) / 5;

  if (Math.abs(timeDelta) < threshold && Math.abs(difficultyDelta) < threshold) {
    return null;
  }

  return {
    timeDelta: round(clamp(timeDelta, -1, 1)),
    difficultyDelta: round(clamp(difficultyDelta, -1, 1)),
    weight: round(weight),
    depth: round(depth),
    at: Number(options.at) || Date.now()
  };
}

export function getTempoSummary(directions) {
  const value = directions || DEFAULT_DIRECTIONS;
  const parts = [
    value.importance > 0 ? 'важное' : 'менее важное',
    value.time > 0 ? 'длинное' : 'короткое',
    value.difficulty > 0 ? 'сложное' : 'простое'
  ];

  return `Сейчас выше: ${parts.join(', ')}.`;
}
