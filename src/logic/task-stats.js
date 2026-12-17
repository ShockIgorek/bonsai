import { getActivityLog } from '../data/activity-store.js';
import { getLog } from '../data/archive-store.js';
import { getActivityHistogram } from '../data/activity-store.js';
import {
  getDayBoundarySettings,
  getEffectiveDayBoundaryMinutes,
  getDayStart
} from './day-boundary.js';

function dayKey(timestamp) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dayLabel(timestamp) {
  const date = new Date(timestamp);
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Процент выполненных решений по дням: complete / (complete + skip).
 * Учитываются последние 90 дней лёгкого лога активности.
 */
export function getCompletionStats(options = {}) {
  const now = Number(options.now) || Date.now();
  const days = Math.max(1, Math.min(90, Number(options.days) || 14));
  const boundary = getEffectiveDayBoundaryMinutes(
    getDayBoundarySettings(),
    getActivityHistogram({ days: 30, bucketMinutes: 5, now })
  );

  const todayStart = getDayStart(now, boundary);
  const start = new Date(todayStart);
  start.setDate(start.getDate() - (days - 1));
  const from = start.getTime();

  const byDay = new Map();
  let completed = 0;
  let skipped = 0;

  for (const event of getActivityLog({ now })) {
    if (event.type !== 'complete' && event.type !== 'skip') continue;
    if (event.at < from || event.at > now) continue;

    const day = getDayStart(event.at, boundary);
    if (!day) continue;
    const key = dayKey(day);
    const item = byDay.get(key) || { day, completed: 0, skipped: 0 };
    if (event.type === 'complete') {
      item.completed += 1;
      completed += 1;
    } else {
      item.skipped += 1;
      skipped += 1;
    }
    byDay.set(key, item);
  }

  const series = [];
  const cursor = new Date(from);
  for (let index = 0; index < days; index += 1) {
    const day = getDayStart(cursor.getTime(), boundary);
    const key = dayKey(day);
    const item = byDay.get(key) || { day, completed: 0, skipped: 0 };
    const total = item.completed + item.skipped;
    series.push({
      day,
      label: dayLabel(day),
      completed: item.completed,
      skipped: item.skipped,
      total,
      percent: total ? Math.round((item.completed / total) * 100) : null
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  const total = completed + skipped;
  return {
    days,
    series,
    completed,
    skipped,
    total,
    percent: total ? Math.round((completed / total) * 100) : null
  };
}

/**
 * Сколько раз выполнялась каждая задача за период.
 * Источник — лог выполнения (включая одноразовые, ушедшие в архив).
 */
export function getCompletionCounts(options = {}) {
  const now = Number(options.now) || Date.now();
  const days = Math.max(1, Math.min(90, Number(options.days) || 14));
  const boundary = getEffectiveDayBoundaryMinutes(
    getDayBoundarySettings(),
    getActivityHistogram({ days: 30, bucketMinutes: 5, now })
  );

  const todayStart = getDayStart(now, boundary);
  const start = new Date(todayStart);
  start.setDate(start.getDate() - (days - 1));
  const from = start.getTime();

  const byTask = new Map();
  let total = 0;

  for (const entry of getLog()) {
    const at = Number(entry && entry.completedAt);
    if (!Number.isFinite(at) || at < from || at > now) continue;

    const id = entry.taskId || `name:${entry.taskName || ''}`;
    const item = byTask.get(id) || { id, name: entry.taskName || 'Задача', count: 0 };
    item.count += 1;
    total += 1;
    byTask.set(id, item);
  }

  const tasks = Array.from(byTask.values()).sort((a, b) => (
    b.count - a.count || a.name.localeCompare(b.name, 'ru')
  ));

  return { days, total, tasks };
}
