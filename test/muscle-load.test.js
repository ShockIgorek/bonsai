import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMuscleLoad,
  getMusclePoints,
  getMuscleCapacity,
  getMuscleBase,
  exerciseCapacityFactor
} from '../src/data/muscle-load.js';
import { RECOVERY_HOURS } from '../src/data/exercise-recovery.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

const HOUR = 60 * 60 * 1000;

test('muscle load grows by share and lowers capacity', () => {
  installMemoryStorage();
  const now = 1_000_000_000_000;

  addMuscleLoad({ lats: 70, biceps: 20, forearms: 10 }, now);
  assert.ok(Math.abs(getMusclePoints('lats', now) - 0.7) < 1e-9);
  assert.ok(Math.abs(getMusclePoints('biceps', now) - 0.2) < 1e-9);
  assert.ok(getMuscleCapacity('lats', now) < getMuscleBase('lats'));

  addMuscleLoad({ lats: 70, biceps: 20, forearms: 10 }, now);
  assert.ok(Math.abs(getMusclePoints('lats', now) - 1.4) < 1e-9);
});

test('load recovers over the muscle window', () => {
  installMemoryStorage();
  const now = 1_000_000_000_000;
  addMuscleLoad({ lats: 70 }, now);

  const half = now + (RECOVERY_HOURS.lats * HOUR) / 2;
  const end = now + RECOVERY_HOURS.lats * HOUR + 1;
  assert.ok(getMusclePoints('lats', half) > 0);
  assert.ok(getMusclePoints('lats', end) < 0.01);
});

test('exercise capacity factor weights shares', () => {
  installMemoryStorage();
  const now = 1_000_000_000_000;
  const exercise = { shares: { lats: 70, biceps: 20, forearms: 10 } };

  assert.equal(exerciseCapacityFactor(exercise, now), 1);
  addMuscleLoad(exercise.shares, now);
  const factor = exerciseCapacityFactor(exercise, now);
  assert.ok(factor < 1 && factor > 0.5);
});
