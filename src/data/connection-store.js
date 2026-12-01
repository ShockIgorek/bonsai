import {
  getConnectionTargets,
  getConnectionBonus
} from '../logic/connection-profile.js';

const BOOST_KEY = 'bonsai-connection-boosts';
const BOOST_DURATION_MS = 2 * 60 * 60 * 1000;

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

function isActive(entry, now) {
  return entry
    && Number(entry.expiresAt) > now
    && Number(entry.bonus) > 0
    && entry.fromTaskName;
}

/**
 * Активные бонусы связей. Просроченные удаляются при чтении.
 */
export function getActiveConnectionBoosts(now = Date.now()) {
  const raw = readRaw();
  const result = new Map();
  let changed = false;

  for (const [taskId, entry] of Object.entries(raw)) {
    if (!isActive(entry, now)) {
      changed = true;
      continue;
    }
    result.set(taskId, entry);
  }

  if (changed) writeRaw(Object.fromEntries(result));
  return result;
}

export function getConnectionBoost(taskId, now = Date.now()) {
  if (!taskId) return null;
  return getActiveConnectionBoosts(now).get(String(taskId)) || null;
}

/**
 * После выполнения задачи:
 *  1. убираем её собственный бонус;
 *  2. связанным задачам ставим бонус серии, если паттерн повторялся.
 */
export function refreshConnectionBoosts(completedTask, log, now = Date.now()) {
  if (!completedTask || !completedTask.id) return getActiveConnectionBoosts(now);

  const boosts = getActiveConnectionBoosts(now);
  const completedId = String(completedTask.id);
  boosts.delete(completedId);

  const targets = getConnectionTargets(log, completedId, {
    minCount: 2,
    maxPerTask: 10,
    lookback: 6
  });

  for (const target of targets) {
    const taskId = String(target.taskId);
    if (!taskId || taskId === completedId) continue;

    const bonus = getConnectionBonus(target.count);
    const existing = boosts.get(taskId);
    if (existing && Number(existing.bonus) >= bonus) continue;

    boosts.set(taskId, {
      taskId,
      fromTaskId: completedId,
      fromTaskName: completedTask.name || target.fromTaskName || 'Задача',
      count: target.count,
      bonus,
      createdAt: now,
      expiresAt: now + BOOST_DURATION_MS
    });
  }

  writeRaw(Object.fromEntries(boosts));
  return boosts;
}

export function clearConnectionBoosts() {
  localStorage.removeItem(BOOST_KEY);
}
