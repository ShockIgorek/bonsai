import { getCooldownState } from './cyclic-schedule.js';
import { getQuota, getQuotaSessionState } from './task-schedule.js';
import { getTimerForTask } from '../data/timer-store.js';

export const TASK_STATUS_LABELS = {
  working: 'в работе',
  paused: 'пауза',
  queued: 'в очереди',
  done: 'завершена',
  hidden: 'скрытая',
  resting: 'в отбое',
  recovering: 'восстановление'
};

export function resolveTaskStatus(task, { hidden = false, timer = null, now = Date.now(), resting = false, recovering = false } = {}) {
  if (timer && !timer.isPaused) return 'working';
  if (timer && timer.isPaused) return 'paused';
  if (hidden) return 'hidden';
  if (resting) return 'resting';
  if (recovering) return 'recovering';

  const quota = getQuota(task);
  if (quota) {
    const state = getQuotaSessionState(task, now);
    if (state && state.isDone) return 'done';
    return 'queued';
  }

  if (task && task.type === 'cyclic') {
    const cooldown = getCooldownState(task, now);
    if (cooldown.isCooling) return 'done';
  }

  return 'queued';
}

export function getTaskStatus(task, options = {}) {
  const timer = options.timer !== undefined
    ? options.timer
    : getTimerForTask(task.id);

  return resolveTaskStatus(task, { ...options, timer });
}
