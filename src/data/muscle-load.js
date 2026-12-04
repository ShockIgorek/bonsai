import { RECOVERY_HOURS } from './exercise-recovery.js';

const KEY = 'bonsai-muscle-load';
const HOUR = 60 * 60 * 1000;
const DEFAULT_BASE = 10;

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return {
      bases: (value && value.bases) || {},
      load: (value && value.load) || {}
    };
  } catch (err) {
    return { bases: {}, load: {} };
  }
}

function write(value) {
  localStorage.setItem(KEY, JSON.stringify(value));
}

function windowMs(muscle) {
  return (RECOVERY_HOURS[muscle] ?? 48) * HOUR;
}

function decay(points, updatedAt, window, now) {
  if (!points) return 0;
  const t = Math.min(1, Math.max(0, (now - updatedAt) / window));
  const smooth = t * t * (3 - 2 * t);
  return points * (1 - smooth);
}

export function getMuscleBase(muscle) {
  const base = read().bases[muscle];
  return Number.isFinite(base) ? base : DEFAULT_BASE;
}

export function setMuscleBase(muscle, value) {
  const state = read();
  state.bases[muscle] = Math.max(1, Math.min(15, Number(value) || DEFAULT_BASE));
  write(state);
}

export function getMusclePoints(muscle, now = Date.now()) {
  const entry = read().load[muscle];
  if (!entry) return 0;
  return decay(Number(entry.points) || 0, Number(entry.updatedAt) || now, windowMs(muscle), now);
}

export function getMuscleCapacity(muscle, now = Date.now()) {
  const base = getMuscleBase(muscle);
  const points = getMusclePoints(muscle, now);
  return base / (1 + points);
}

export function addMuscleLoad(shares, now = Date.now()) {
  const state = read();
  for (const [muscle, share] of Object.entries(shares || {})) {
    const entry = state.load[muscle];
    const points = entry
      ? decay(Number(entry.points) || 0, Number(entry.updatedAt) || now, windowMs(muscle), now)
      : 0;
    state.load[muscle] = {
      points: points + (Number(share) || 0) / 100,
      updatedAt: now
    };
  }
  write(state);
}

export function exerciseCapacityFactor(exercise, now = Date.now()) {
  const shares = exercise.shares || {};
  let total = 0;
  let sum = 0;
  for (const [muscle, share] of Object.entries(shares)) {
    const weight = Number(share) || 0;
    if (weight <= 0) continue;
    const base = getMuscleBase(muscle);
    total += weight;
    sum += weight * (getMuscleCapacity(muscle, now) / base);
  }
  return total ? sum / total : 1;
}
