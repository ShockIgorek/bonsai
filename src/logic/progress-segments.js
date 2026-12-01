import { getQuota, getQuotaProgressSegmentEntries } from './task-schedule.js';
import { getDisplayStreakSegmentEntries } from './streak.js';

/**
 * Сегменты прогресса задачи вместе со временем выполнения.
 * Для квоты — текущая сессия, для интервала — последние завершённые циклы.
 */
export function getProgressSegmentEntries(task, now = Date.now()) {
  return getQuota(task)
    ? getQuotaProgressSegmentEntries(task, now)
    : getDisplayStreakSegmentEntries(task, now);
}
