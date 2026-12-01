export const CONNECTION_MIN_COUNT = 2;
export const CONNECTION_MAX_LOOKBACK = 6;
export const CONNECTION_MAX_ENTRIES = 200;
export const CONNECTION_MAX_PER_TASK = 10;
export const CONNECTION_MAX_GAP_MS = 2 * 60 * 60 * 1000;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function validEntries(log) {
  return (Array.isArray(log) ? log : [])
    .filter(entry => entry && entry.taskId && Number.isFinite(Number(entry.completedAt)))
    .map(entry => ({
      taskId: String(entry.taskId),
      taskName: entry.taskName || 'Задача',
      completedAt: Number(entry.completedAt)
    }))
    .sort((a, b) => a.completedAt - b.completedAt);
}

/**
 * Пары «предыдущая → следующая» из последних выполнений.
 * Смотрим до 6 предыдущих задач и только внутри двух часов:
 * утренняя рутина остаётся рутиной, а случайные дела через полдня — нет.
 */
export function buildConnectionMap(log, options = {}) {
  const lookback = clamp(
    Number(options.lookback) || CONNECTION_MAX_LOOKBACK,
    1,
    10
  );
  const maxEntries = Number(options.maxEntries) || CONNECTION_MAX_ENTRIES;
  const maxGapMs = Number(options.maxGapMs) || CONNECTION_MAX_GAP_MS;
  const entries = validEntries(log).slice(-maxEntries);
  const map = new Map();

  for (let index = 0; index < entries.length; index += 1) {
    const target = entries[index];

    for (let back = 1; back <= lookback; back += 1) {
      const source = entries[index - back];
      if (!source) break;

      const gap = target.completedAt - source.completedAt;
      if (gap < 0 || gap > maxGapMs) break;
      if (source.taskId === target.taskId) continue;

      const key = `${source.taskId}\u0000${target.taskId}`;
      const item = map.get(key) || {
        fromTaskId: source.taskId,
        fromTaskName: source.taskName,
        taskId: target.taskId,
        taskName: target.taskName,
        count: 0,
        lastAt: 0
      };

      item.count += 1;
      item.lastAt = Math.max(item.lastAt, target.completedAt);
      item.fromTaskName = source.taskName || item.fromTaskName;
      item.taskName = target.taskName || item.taskName;
      map.set(key, item);
    }
  }

  return map;
}

/**
 * Задачи, которые достаточно часто шли после указанной.
 */
export function getConnectionTargets(log, fromTaskId, options = {}) {
  const minCount = Number(options.minCount) || CONNECTION_MIN_COUNT;
  const maxPerTask = Number(options.maxPerTask) || CONNECTION_MAX_PER_TASK;
  const id = String(fromTaskId);

  return [...buildConnectionMap(log, options).values()]
    .filter(item => item.fromTaskId === id && item.count >= minCount)
    .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt)
    .slice(0, maxPerTask);
}

/**
 * Чем стабильнее паттерн, тем заметнее бонус.
 * Два повтора — уже связь, дальше рост до +2.5.
 */
export function getConnectionBonus(count) {
  const value = Math.max(CONNECTION_MIN_COUNT, Number(count) || CONNECTION_MIN_COUNT);
  return Math.round(Math.min(2.5, 1.5 + (value - 2) * 0.3) * 10) / 10;
}
