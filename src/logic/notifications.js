import { getTasksTree } from '../data/tasks-store.js';
import { buildNavIndex } from '../store.js';
import { getCooldownState } from './cyclic-schedule.js';
import { getDeferral } from '../data/deferral-store.js';
import { getDayBoundarySettings, getEffectiveDayBoundaryMinutes } from './day-boundary.js';
import { getActivityHistogram } from '../data/activity-store.js';

export const AVAILABILITY_TICK_MS = 60 * 1000;

function getBoundaryMinutes() {
  return getEffectiveDayBoundaryMinutes(
    getDayBoundarySettings(),
    getActivityHistogram({ days: 30, bucketMinutes: 5 })
  );
}

function taskPath(node) {
  return node.path.slice(1, -1).join(' / ');
}

function collectAvailability(now, boundaryMinutes) {
  const nav = buildNavIndex(getTasksTree());
  const result = new Map();

  nav.byId.forEach(node => {
    if (!node.isLeaf) return;

    const deferral = getDeferral(node.id, now, boundaryMinutes);
    const deferred = !!(deferral && deferral.mode === 'time' && deferral.remainingMs > 0);
    const cooldown = node.type === 'cyclic' && !deferral ? getCooldownState(node, now) : null;
    const cooling = !!(cooldown && cooldown.hasSchedule && cooldown.isCooling);

    result.set(node.id, {
      id: node.id,
      name: node.name,
      path: taskPath(node),
      unavailable: deferred || cooling,
      deferred,
      cooling
    });
  });

  return result;
}

/**
 * Задачи, которые снова стали доступны в интервале (since, now].
 * Учитываются окончание кулдауна и истечение откладывания по времени.
 * Задача должна быть доступна прямо сейчас.
 */
export function getRecoveredTasks(since, now = Date.now(), options = {}) {
  const from = Number(since);
  if (!Number.isFinite(from) || from <= 0 || from >= now) return [];

  const boundaryMinutes = Number.isFinite(Number(options.boundaryMinutes))
    ? Number(options.boundaryMinutes)
    : getBoundaryMinutes();

  const nav = buildNavIndex(getTasksTree());
  const recovered = [];

  nav.byId.forEach(node => {
    if (!node.isLeaf) return;

    const deferral = getDeferral(node.id, now, boundaryMinutes);
    const cooldown = node.type === 'cyclic' && !deferral ? getCooldownState(node, now) : null;
    const deferredNow = !!(deferral && deferral.mode === 'time' && deferral.remainingMs > 0);
    const coolingNow = !!(cooldown && cooldown.hasSchedule && cooldown.isCooling);

    if (deferredNow || coolingNow) return;

    let at = null;
    let kind = null;

    if (deferral && deferral.mode === 'time') {
      const until = Number(deferral.until);
      if (Number.isFinite(until) && until > from && until <= now) {
        at = until;
        kind = 'deferral';
      }
    }

    if (cooldown && cooldown.hasSchedule) {
      const nextAt = Number(cooldown.nextAt);
      if (Number.isFinite(nextAt) && nextAt > from && nextAt <= now) {
        if (at === null || nextAt > at) {
          at = nextAt;
          kind = 'interval';
        }
      }
    }

    if (at === null) return;

    recovered.push({
      id: node.id,
      name: node.name,
      path: taskPath(node),
      at,
      kind
    });
  });

  return recovered.sort((a, b) => a.at - b.at);
}

/**
 * Следит за переходами «недоступна → доступна», пока приложение открыто.
 * Базовый срез снимается при запуске, поэтому задачи, восстановившиеся
 * до открытия приложения, не выстреливают повторно.
 */
export function startAvailabilityWatcher({ onAvailable, intervalMs = AVAILABILITY_TICK_MS } = {}) {
  let baseline = collectAvailability(Date.now(), getBoundaryMinutes());

  const tick = () => {
    const now = Date.now();
    const current = collectAvailability(now, getBoundaryMinutes());
    const events = [];

    current.forEach((state, id) => {
      const previous = baseline.get(id);
      if (previous && previous.unavailable && !state.unavailable) {
        events.push({
          ...state,
          kind: previous.deferred ? 'deferral' : 'interval'
        });
      }
    });

    baseline = current;
    events.forEach(state => onAvailable?.(state));
  };

  const timer = setInterval(tick, Math.max(10 * 1000, Number(intervalMs) || AVAILABILITY_TICK_MS));

  return {
    stop() {
      clearInterval(timer);
    },
    reset() {
      baseline = collectAvailability(Date.now(), getBoundaryMinutes());
    }
  };
}
