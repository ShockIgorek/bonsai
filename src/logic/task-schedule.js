import { formatInterval } from '../utils/format-time.js';

export const WAKE_INACTIVITY_MS = 4 * 60 * 60 * 1000;
export const WAKE_GRACE_MS = 6 * 60 * 60 * 1000;

/**
 * Человекочитаемое описание расписания задачи.
 * Квоты больше нет: циклическая задача живёт на интервале.
 */
export function getScheduleSummary(task) {
  const minutes = Number(task && task.interval && task.interval.totalMinutes);
  if (!Number.isFinite(minutes) || minutes <= 0) return 'Расписание не задано';
  return `каждые ${formatInterval(minutes)}`;
}
