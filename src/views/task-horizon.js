import { getTasksTree } from '../data/tasks-store.js';
import { findNodeById } from '../data/task-tree-utils.js';
import { setTaskDeferral, setTimeDeferral } from '../data/deferral-store.js';
import { appendActivity } from '../data/activity-store.js';
import { getLog } from '../data/archive-store.js';
import { getNaturalGapMinutes, getRecoveryMinutes } from '../logic/recovery.js';
import { getNaturalCompletionGap } from '../logic/completion-gap.js';
import {
  getDayBoundarySettings,
  getEffectiveDayBoundaryMinutes
} from '../logic/day-boundary.js';
import { getActivityHistogram } from '../data/activity-store.js';
import { formatInterval } from '../utils/format-time.js';

export function getTaskDayBoundaryMinutes(now = Date.now()) {
  return getEffectiveDayBoundaryMinutes(
    getDayBoundarySettings(),
    getActivityHistogram({ days: 30, bucketMinutes: 5, now })
  );
}

export function getHorizonDefaults(task) {
  const naturalMinutes = getNaturalGapMinutes(task);
  const naturalTasks = getNaturalCompletionGap(getLog(), task.id);
  const defaultMinutes = naturalMinutes || getRecoveryMinutes(task);
  const defaultTasks = naturalTasks || 10;
  const parts = [];

  if (naturalMinutes) parts.push(`обычно раз в ${formatInterval(naturalMinutes)}`);
  if (naturalTasks) parts.push(`обычно после ${naturalTasks} задач`);
  if (!parts.length) parts.push(`по умолчанию ${formatInterval(defaultMinutes)}`);

  return {
    defaultMinutes,
    defaultTasks,
    averageMinutes: naturalMinutes,
    averageTasks: naturalTasks,
    averageText: parts.join(' · ')
  };
}

/**
 * «Умная галочка»: после выполнения или пропуска спрашивает, когда
 * показать задачу снова. Используется Тиндером, Списком и экраном задачи.
 */
export function openHorizonForTask(taskId, options = {}) {
  const node = findNodeById(getTasksTree(), taskId);
  if (!node) return false;

  const defaults = getHorizonDefaults(node);
  const dayBoundaryMinutes = Number.isFinite(Number(options.dayBoundaryMinutes))
    ? Number(options.dayBoundaryMinutes)
    : getTaskDayBoundaryMinutes();

  import('./deferral-modal.js').then(({ openDeferralModal }) => {
    openDeferralModal({
      task: node,
      reason: options.reason || 'completed',
      mode: options.mode,
      defaultMinutes: options.defaultMinutes || defaults.defaultMinutes,
      defaultTasks: options.defaultTasks || defaults.defaultTasks,
      averageMinutes: defaults.averageMinutes,
      averageTasks: defaults.averageTasks,
      averageText: defaults.averageText,
      dayBoundaryMinutes,
      onSave: choice => {
        if (choice.mode === 'tasks') {
          setTaskDeferral(taskId, {
            tasks: choice.tasks,
            reason: choice.reason
          });
        } else {
          setTimeDeferral(taskId, {
            minutes: choice.minutes,
            reason: choice.reason,
            timeKind: choice.timeKind,
            dayOffset: choice.dayOffset,
            boundaryMinutes: dayBoundaryMinutes
          });
        }

        appendActivity('defer', {
          id: taskId,
          mode: choice.mode,
          reason: choice.reason
        });

        if (typeof options.onSaved === 'function') options.onSaved(choice);
      }
    });
  });

  return true;
}
