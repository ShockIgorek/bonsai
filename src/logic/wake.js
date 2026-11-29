import { getIntervalMinutes, getLastCompletionAt } from './cyclic-schedule.js';
import {
  WAKE_GRACE_MS,
  getQuota,
  getQuotaSessionState
} from './task-schedule.js';

function pathOf(node) {
  const path = [];
  let current = node;
  while (current) {
    path.unshift(current.name);
    current = current.__parent;
  }
  return path;
}

function walkWithParents(node, parent = null, result = [], all = []) {
  if (!node) return result;
  node.__parent = parent;
  all.push(node);
  if (!node.children || node.children.length === 0) {
    result.push(node);
    return result;
  }
  node.children.forEach(child => walkWithParents(child, node, result, all));
  return result;
}

/**
 * Задачи, до восстановления которых осталось не больше 6 часов.
 * Кандидаты на досрочное обновление после пробуждения.
 */
export function getWakeCandidates(root, now = Date.now()) {
  const all = [];
  const leaves = walkWithParents(root, null, [], all);
  const candidates = [];

  for (const task of leaves) {
    if (!task || task.type !== 'cyclic') continue;

    const quota = getQuota(task);
    if (quota) {
      const state = getQuotaSessionState(task, now);
      if (!state.active || !state.deadline) continue;
      const remaining = state.deadline - now;
      if (remaining > 0 && remaining <= WAKE_GRACE_MS) {
        candidates.push({
          id: task.id,
          name: task.name,
          path: pathOf(task),
          kind: 'quota',
          nextAt: state.deadline,
          remainingMs: remaining,
          completed: state.completed,
          count: state.count
        });
      }
      continue;
    }

    const intervalMinutes = getIntervalMinutes(task);
    const lastAt = getLastCompletionAt(task);
    if (!intervalMinutes || !lastAt) continue;

    const adjustedAt = Number(task.interval && task.interval.wakeAdjustedAt) || 0;
    if (adjustedAt >= lastAt) continue;

    const nextAt = lastAt + intervalMinutes * 60000;
    const remaining = nextAt - now;
    if (remaining > 0 && remaining <= WAKE_GRACE_MS) {
      candidates.push({
        id: task.id,
        name: task.name,
        path: pathOf(task),
        kind: 'interval',
        nextAt,
        remainingMs: remaining
      });
    }
  }

  // Убираем служебные ссылки, чтобы не тащить их в сохранение.
  all.forEach(task => { delete task.__parent; });
  return candidates;
}

/**
 * Досрочно завершает кулдауны и сессии квот, до которых осталось ≤ 6 часов.
 * Мутирует дерево, вызывающий сохраняет его.
 */
export function applyWakeAdjustment(root, now = Date.now()) {
  const candidates = getWakeCandidates(root, now);
  const ids = new Set(candidates.map(candidate => candidate.id));
  if (!ids.size) return 0;

  function walk(node) {
    if (!node) return;
    if (ids.has(node.id)) {
      const quota = getQuota(node);
      if (quota) {
        // Сессия закрывается в момент пробуждения. Следующая начнётся
        // с первого выполнения и получит новый дедлайн.
        if (node.quota) node.quota.sessionDeadline = now;
      } else if (node.interval) {
        node.interval.wakeAdjustedAt = now;
      }
    }
    if (node.children) node.children.forEach(walk);
  }

  walk(root);
  return candidates.length;
}
