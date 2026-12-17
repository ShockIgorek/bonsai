/**
 * Турнир важности.
 *
 * Каждая победа даёт карточке +1 очко, поражение очков не отнимает.
 * У каждой карточки хранится число игр: пары собираются из карточек
 * с наименьшим числом игр, поэтому новые играют чаще.
 * Важность потом нормализуется в 0..10 по набранным очкам.
 */

export const TOURNAMENT_MAX_LEVEL = 3;

export function gamesOf(task) {
  const value = Number(task && task.games);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function winsOf(task) {
  const value = Number(task && task.wins);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function randomOf(list, rng) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/**
 * Пара для очередного сравнения: сначала карточки с наименьшим числом игр,
 * внутри одного уровня — случайно. Возвращает [idA, idB] или null.
 */
export function pickPair(tasks, rng = Math.random) {
  const list = (tasks || []).filter(task => task && task.id);
  if (list.length < 2) return null;

  const minGames = Math.min(...list.map(gamesOf));
  const tier = list.filter(task => gamesOf(task) === minGames);

  if (tier.length >= 2) {
    const first = randomOf(tier, rng);
    const rest = tier.filter(task => task.id !== first.id);
    const second = randomOf(rest, rng);
    return [first.id, second.id];
  }

  const first = tier[0];
  const others = list.filter(task => task.id !== first.id);
  const nextGames = Math.min(...others.map(gamesOf));
  const nextTier = others.filter(task => gamesOf(task) === nextGames);
  const second = randomOf(nextTier, rng);
  return [first.id, second.id];
}

/**
 * Нормализация очков в важность 0..10.
 * При равенстве максимума очков или нуле — важность не меняется.
 */
export function normalizePriority(wins, maxWins) {
  if (!Number.isFinite(maxWins) || maxWins <= 0) return null;
  const value = Math.max(0, Number(wins) || 0);
  return Math.round((value / maxWins) * 100) / 10;
}

/**
 * Прогресс турнира: уровни как в прежней калибровке.
 * Уровень определяется минимумом игр у карточек.
 */
export function tournamentProgress(tasks) {
  const list = (tasks || []).filter(task => task && task.id);
  const total = list.length;
  if (!total) {
    return { level: 0, progress: 0, comparisons: 0, minGames: 0, total: 0 };
  }

  const games = list.map(gamesOf);
  const minGames = Math.min(...games);
  const level = Math.min(TOURNAMENT_MAX_LEVEL, minGames);
  const coverageNext = level >= TOURNAMENT_MAX_LEVEL
    ? 1
    : games.filter(value => value >= minGames + 1).length / total;
  const progress = Math.min(1, (level + coverageNext) / TOURNAMENT_MAX_LEVEL);
  const comparisons = Math.round(games.reduce((sum, value) => sum + value, 0) / 2);

  return {
    level,
    progress,
    comparisons,
    minGames,
    total
  };
}

/**
 * Записывает результат сравнения в список карточек и пересчитывает важность.
 * result: 'a' — победила первая, 'b' — вторая, 'draw' — ничья.
 * Возвращает новый список; исходный не меняется.
 */
export function applyResult(tasks, firstId, secondId, result) {
  const list = (tasks || []).map(task => ({
    ...task,
    wins: winsOf(task),
    games: gamesOf(task),
    priority: Number.isFinite(Number(task.priority)) ? Number(task.priority) : 5
  }));

  const first = list.find(task => task.id === firstId);
  const second = list.find(task => task.id === secondId);
  if (!first || !second) return list;

  first.games += 1;
  second.games += 1;

  if (result === 'a') first.wins += 1;
  else if (result === 'b') second.wins += 1;

  const maxWins = Math.max(...list.map(task => winsOf(task)));
  for (const task of list) {
    const next = normalizePriority(task.wins, maxWins);
    if (next !== null) task.priority = next;
  }

  return list;
}
