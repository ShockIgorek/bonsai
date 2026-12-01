import {
  buildConnectionActivation,
  buildConnectionGraph,
  decayConnectionActivation,
  getConnectionMultiplier,
  CONNECTION_BOOST_MIN_MULTIPLIER
} from '../logic/connection-profile.js';

const BOOST_KEY = 'bonsai-connection-boosts';

function readRaw() {
  try {
    const value = JSON.parse(localStorage.getItem(BOOST_KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

function writeRaw(map) {
  localStorage.setItem(BOOST_KEY, JSON.stringify(map));
}

function decayedEntry(entry, now) {
  const ageMs = Math.max(0, now - (Number(entry.createdAt) || now));
  const activation = decayConnectionActivation(entry.activation, ageMs);
  const multiplier = getConnectionMultiplier(activation);

  if (multiplier < CONNECTION_BOOST_MIN_MULTIPLIER) return null;

  return {
    ...entry,
    ageMs,
    activation: Math.round(activation * 10000) / 10000,
    multiplier
  };
}

/**
 * Активные связи. Бонус не обрывается по таймеру:
 * он плавно затухает, пока не станет пренебрежимо малым.
 */
export function getActiveConnectionBoosts(now = Date.now()) {
  const raw = readRaw();
  const result = new Map();
  const nextRaw = {};
  let changed = false;

  for (const [taskId, entry] of Object.entries(raw)) {
    const decayed = decayedEntry(entry, now);
    if (!decayed) {
      changed = true;
      continue;
    }

    result.set(taskId, decayed);
    nextRaw[taskId] = {
      taskId,
      fromTaskId: entry.fromTaskId,
      fromTaskName: entry.fromTaskName,
      viaTaskName: entry.viaTaskName || '',
      count: entry.count || 0,
      activation: entry.activation,
      createdAt: entry.createdAt
    };
  }

  if (changed) writeRaw(nextRaw);
  return result;
}

export function getConnectionBoost(taskId, now = Date.now()) {
  if (!taskId) return null;
  return getActiveConnectionBoosts(now).get(String(taskId)) || null;
}

/**
 * После выполнения задачи строим граф и активируем связанные задачи.
 * Никакого «минимум 2 раза» и «ровно 2 часа»: сила связи непрерывная,
 * а бонус — множитель, который плавно затухает.
 */
export function refreshConnectionBoosts(completedTask, log, now = Date.now()) {
  if (!completedTask || !completedTask.id) return getActiveConnectionBoosts(now);

  const boosts = getActiveConnectionBoosts(now);
  const completedId = String(completedTask.id);
  boosts.delete(completedId);

  const graph = buildConnectionGraph(log, { now });
  const activation = buildConnectionActivation(log, completedId, { graph, now });

  for (const [taskId, item] of activation) {
    if (!taskId || taskId === completedId) continue;

    const existing = boosts.get(taskId);
    if (existing && existing.multiplier >= item.multiplier) continue;

    boosts.set(taskId, {
      taskId,
      fromTaskId: completedId,
      fromTaskName: completedTask.name || item.fromTaskName || 'Задача',
      viaTaskName: item.direct ? '' : item.viaTaskName,
      count: item.count || 0,
      activation: item.activation,
      multiplier: item.multiplier,
      createdAt: now
    });
  }

  const raw = {};
  for (const [taskId, entry] of boosts) {
    raw[taskId] = {
      taskId,
      fromTaskId: entry.fromTaskId,
      fromTaskName: entry.fromTaskName,
      viaTaskName: entry.viaTaskName || '',
      count: entry.count || 0,
      activation: entry.activation,
      createdAt: entry.createdAt
    };
  }
  writeRaw(raw);
  return getActiveConnectionBoosts(now);
}

export function clearConnectionBoosts() {
  localStorage.removeItem(BOOST_KEY);
}
