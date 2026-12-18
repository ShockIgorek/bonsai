import { getRecoveryState } from '../logic/recovery.js';
import { getDeferral, isDeferralActive } from './deferral-store.js';
import {
  getDayBoundarySettings,
  getEffectiveDayBoundaryMinutes
} from '../logic/day-boundary.js';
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


/**
 * Единое окно восстановления задачи для списка, навигации и экрана задачи.
 * Явный выбор «Когда показать снова?» (deferral) важнее примерного
 * восстановления и интервала — в том числе после истечения срока:
 * выбранный горизонт не должен подменяться другим таймером.
 */
export function getTaskRecoveryState(task, now = Date.now(), options = {}) {
  if (!task || task.type !== 'cyclic') return null;

  const boundaryMinutes = Number.isFinite(Number(options.boundaryMinutes))
    ? Number(options.boundaryMinutes)
    : getEffectiveDayBoundaryMinutes(
      getDayBoundarySettings(),
      getActivityHistogram({ days: 30, bucketMinutes: 5, now })
    );
  const deferral = options.deferral !== undefined
    ? options.deferral
    : getDeferral(task.id, now, boundaryMinutes);

  if (deferral) {
    const base = getRecoveryState(task, { now });
    const active = isDeferralActive(deferral);
    return {
      ...base,
      recoveryMinutes: deferral.mode === 'time'
        ? Math.max(1, Number(deferral.minutes) || 1)
        : base.recoveryMinutes,
      fullWeightAt: deferral.mode === 'time' ? (Number(deferral.until) || null) : null,
      inRest: false,
      remainingMs: deferral.mode === 'time' ? deferral.remainingMs : 0,
      remainingTasks: deferral.mode === 'tasks' ? deferral.remainingTasks : 0,
      readiness: deferral.multiplier,
      multiplier: deferral.multiplier,
      isDue: !active,
      elapsedMs: deferral.mode === 'time'
        ? Math.max(0, now - (Number(deferral.createdAt) || now))
        : base.elapsedMs,
      softProgress: deferral.multiplier,
      source: 'deferral',
      deferralMode: deferral.mode
    };
  }

  if (!isRecoveryMigrationDone()) return null;
  return { ...getRecoveryState(task, { now }), source: 'recovery' };
}
