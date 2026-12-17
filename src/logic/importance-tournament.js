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
 * Пара для очередного сравнения: карточки подбираются по близкому рейтингу
 * (набранным очкам). Сначала случайная карточка, затем случайная из
 * ближайших по рейтингу (в пределах 2 очков от ближайшего).
 * Возвращает [idA, idB] или null.
 */
export function pickPair(tasks, rng = Math.random) {
  const list = (tasks || []).filter(task => task && task.id);
  if (list.length < 2) return null;

  const first = randomOf(list, rng);
  const others = list.filter(task => task.id !== first.id);
  const firstRating = winsOf(first);

  const byCloseness = others
    .map(task => ({ task, diff: Math.abs(winsOf(task) - firstRating) }))
    .sort((a, b) => a.diff - b.diff);

  // Берём тех, кто отличается от ближайшего не больше чем на 2 очка.
  const closest = byCloseness[0] ? byCloseness[0].diff : 0;
  const bucket = byCloseness
    .filter(item => item.diff <= closest + 2)
    .map(item => item.task);
  const second = randomOf(bucket.length ? bucket : [byCloseness[0].task], rng);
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
export function applyResult(tasks, firstId, secondId, result, rng = Math.random) {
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

  // Немного рандома: победа даёт от 0.7 до 1 очка.
  const gain = Math.round((0.7 + rng() * 0.3) * 10) / 10;

  if (result === 'a') first.wins = Math.round((first.wins + gain) * 10) / 10;
  else if (result === 'b') second.wins = Math.round((second.wins + gain) * 10) / 10;

  const maxWins = Math.max(...list.map(task => winsOf(task)));
  for (const task of list) {
    const next = normalizePriority(task.wins, maxWins);
    if (next !== null) task.priority = next;
  }

  return list;
}
