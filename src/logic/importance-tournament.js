// Турнир важности: швейцарская система, только важность (priority).
// Участников 8, туров 3, значит каждый играет 3 сравнения (всего 12).
// Победа над сильным даёт больше, поражение от слабого отнимает больше.

export const TOURNAMENT_SIZE = 8;
export const TOURNAMENT_ROUNDS = 3;
export const TOURNAMENT_K = 0.4;

function clampPriority(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 5;
  return Math.max(0, Math.min(10, number));
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function pairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function expectedScore(a, b) {
  return 1 / (1 + 10 ** ((b - a) / 4));
}

/**
 * 4 самых важных + 4 случайных из остальных: у аутсайдеров есть шанс
 * сразиться с верхушкой.
 */
export function pickParticipants(tasks, rng = Math.random) {
  const pool = (tasks || []).filter(task => task && task.id);
  if (pool.length <= TOURNAMENT_SIZE) {
    return pool.map(task => ({ id: task.id, priority: clampPriority(task.priority) }));
  }

  const sorted = pool.slice().sort((a, b) => clampPriority(b.priority) - clampPriority(a.priority));
  const top = sorted.slice(0, 4);
  const rest = sorted.slice(4);
  const chosen = [];

  while (chosen.length < 4 && rest.length) {
    const index = Math.min(rest.length - 1, Math.floor(rng() * rest.length));
    chosen.push(rest.splice(index, 1)[0]);
  }

  return [...top, ...chosen].map(task => ({
    id: task.id,
    priority: clampPriority(task.priority)
  }));
}

function nextPairs(state) {
  const sorted = state.participants
    .slice()
    .sort((a, b) => b.score - a.score || a.seed - b.seed);
  const remaining = sorted.slice();
  const pairs = [];

  while (remaining.length >= 2) {
    const a = remaining.shift();
    let index = remaining.findIndex(b => !state.played.has(pairKey(a.id, b.id)));
    if (index === -1) index = 0;
    const b = remaining.splice(index, 1)[0];
    pairs.push([a.id, b.id]);
  }

  return pairs;
}

export function createTournament(tasks, rng = Math.random) {
  const participants = pickParticipants(tasks, rng).map((item, index) => ({
    id: item.id,
    priority: item.priority,
    initialPriority: item.priority,
    score: 0,
    seed: index,
    opponents: []
  }));

  const state = {
    participants,
    round: 1,
    pending: [],
    played: new Set(),
    history: []
  };

  state.pending = nextPairs(state);
  return state;
}

export function currentPair(state) {
  return state.pending[0] || null;
}

export function totalMatches(state) {
  return state.participants.length / 2 * TOURNAMENT_ROUNDS;
}

export function answeredCount(state) {
  return state.history.length;
}

export function isFinished(state) {
  return state.pending.length === 0 && state.round >= TOURNAMENT_ROUNDS && state.history.length > 0;
}

/**
 * result: 'a' — важнее первая, 'b' — вторая, 'draw' — равны.
 * Возвращает новое состояние, исходное не меняет.
 */
export function recordResult(state, result) {
  const pair = currentPair(state);
  if (!pair) return state;

  const [idA, idB] = pair;
  const next = {
    ...state,
    participants: state.participants.map(item => ({ ...item, opponents: [...item.opponents] })),
    pending: state.pending.slice(1),
    played: new Set(state.played),
    history: state.history.slice()
  };

  const a = next.participants.find(item => item.id === idA);
  const b = next.participants.find(item => item.id === idB);
  if (!a || !b) return state;

  const scoreA = result === 'a' ? 1 : (result === 'b' ? 0 : 0.5);
  const expectedA = expectedScore(a.priority, b.priority);
  const delta = TOURNAMENT_K * (scoreA - expectedA);

  const beforeA = a.priority;
  const beforeB = b.priority;

  a.priority = round1(clampPriority(a.priority + delta));
  b.priority = round1(clampPriority(b.priority - delta));
  a.score += scoreA;
  b.score += 1 - scoreA;
  a.opponents.push(idB);
  b.opponents.push(idA);

  next.played.add(pairKey(idA, idB));
  next.history.push({
    pair,
    result,
    round: state.round,
    priorities: { [idA]: beforeA, [idB]: beforeB },
    scores: { [idA]: a.score - scoreA, [idB]: b.score - (1 - scoreA) }
  });

  if (next.pending.length === 0 && next.round < TOURNAMENT_ROUNDS) {
    next.round += 1;
    next.pending = nextPairs(next);
  }

  return next;
}

export function undoResult(state) {
  if (!state.history.length) return state;

  const last = state.history[state.history.length - 1];
  const next = {
    ...state,
    participants: state.participants.map(item => ({
      ...item,
      opponents: item.opponents.slice()
    })),
    pending: [[last.pair[0], last.pair[1]], ...state.pending],
    played: new Set(state.played),
    history: state.history.slice(0, -1),
    round: last.round
  };

  const [idA, idB] = last.pair;
  const a = next.participants.find(item => item.id === idA);
  const b = next.participants.find(item => item.id === idB);

  a.priority = last.priorities[idA];
  b.priority = last.priorities[idB];
  a.score = last.scores[idA];
  b.score = last.scores[idB];
  a.opponents = a.opponents.filter(id => id !== idB);
  b.opponents = b.opponents.filter(id => id !== idA);

  next.played.delete(pairKey(idA, idB));
  return next;
}

/**
 * Итоговое место: очки, затем сумма очков соперников (Бухгольц),
 * затем важность до турнира.
 */
export function rankParticipants(state) {
  const byId = new Map(state.participants.map(item => [item.id, item]));
  const buchholz = item => item.opponents.reduce((sum, id) => (
    sum + (byId.get(id) ? byId.get(id).score : 0)
  ), 0);

  return state.participants
    .slice()
    .sort((a, b) => (
      b.score - a.score
      || buchholz(b) - buchholz(a)
      || b.initialPriority - a.initialPriority
    ));
}
