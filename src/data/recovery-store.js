import { getRecoveryState } from '../logic/recovery.js';
import { getDayBoundarySettings, getEffectiveDayBoundaryMinutes } from '../logic/day-boundary.js';
import { getActivityHistogram } from './activity-store.js';

const MIGRATION_KEY = 'bonsai-recovery-migration';
const FORCED_KEY = 'bonsai-recovery-forced';

function readForced() {
  try {
    const value = JSON.parse(localStorage.getItem(FORCED_KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch (err) {
    return {};
  }
}

export function isRecoveryMigrationDone() {
  try {
    const value = JSON.parse(localStorage.getItem(MIGRATION_KEY) || 'null');
    return !!(value && value.done);
  } catch (err) {
    return false;
  }
}

export function getRecoveryMigrationState() {
  try {
    const value = JSON.parse(localStorage.getItem(MIGRATION_KEY) || 'null');
    return value && typeof value === 'object' ? value : null;
  } catch (err) {
    return null;
  }
}

export function markRecoveryMigrationDone(extra = {}) {
  const state = {
    done: true,
    completedAt: Date.now(),
    ...extra
  };
  localStorage.setItem(MIGRATION_KEY, JSON.stringify(state));
  return state;
}

export function getForcedReturn(taskId) {
  if (!taskId) return 0;
  return Number(readForced()[String(taskId)]) || 0;
}

export function forceRecoveryReturn(taskId, now = Date.now()) {
  if (!taskId) return false;
  const forced = readForced();
  forced[String(taskId)] = now;
  localStorage.setItem(FORCED_KEY, JSON.stringify(forced));
  return true;
}

export function clearForcedReturn(taskId) {
  if (!taskId) return false;
  const forced = readForced();
  delete forced[String(taskId)];
  localStorage.setItem(FORCED_KEY, JSON.stringify(forced));
  return true;
}

export function clearRecoveryOverrides() {
  localStorage.removeItem(FORCED_KEY);
}

const DRAFT_KEY = 'bonsai-recovery-migration-draft';

export function getRecoveryMigrationDraft() {
  try {
    const value = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    return value && typeof value === 'object' ? value : null;
  } catch (err) {
    return null;
  }
}

export function saveRecoveryMigrationDraft(draft) {
  if (!draft) return null;
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  return draft;
}

export function clearRecoveryMigrationDraft() {
  localStorage.removeItem(DRAFT_KEY);
}


let boundaryCache = { at: 0, minutes: 4 * 60 };

export function getRecoveryBoundaryMinutes(now = Date.now()) {
  if (now - boundaryCache.at < 60 * 1000) return boundaryCache.minutes;
  const minutes = getEffectiveDayBoundaryMinutes(
    getDayBoundarySettings(),
    getActivityHistogram({ days: 30, bucketMinutes: 5 })
  );
  boundaryCache = { at: now, minutes };
  return minutes;
}

export function getTaskRecoveryState(task, now = Date.now()) {
  if (!isRecoveryMigrationDone()) return null;
  if (!task || task.type !== 'cyclic') return null;

  return getRecoveryState(task, {
    now,
    boundaryMinutes: getRecoveryBoundaryMinutes(now),
    forcedAt: getForcedReturn(task.id)
  });
}
