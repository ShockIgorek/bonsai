import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getTrainingCheckin,
  saveTrainingCheckin,
  clearTrainingCheckin
} from '../src/data/training-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

test('training check-in saves and restores today values', () => {
  installMemoryStorage();
  const now = Date.now();

  saveTrainingCheckin({
    sleepHours: 7.5,
    readiness: 'fresh',
    mood: 'strong',
    weight: 82,
    pulse: 61,
    soreness: { lats: 1 },
    injuries: { calves: 1 }
  }, now);

  const checkin = getTrainingCheckin(now);
  assert.equal(checkin.sleepHours, 7.5);
  assert.equal(checkin.readiness, 'fresh');
  assert.equal(checkin.mood, 'strong');
  assert.equal(checkin.weight, 82);
  assert.equal(checkin.height, null);
  assert.equal(checkin.pulse, 61);
  assert.equal(checkin.soreness.lats, 1);
  assert.equal(checkin.injuries.calves, 1);

  clearTrainingCheckin();
  assert.equal(getTrainingCheckin(now), null);
});

test('training check-in clamps and normalizes values', () => {
  installMemoryStorage();
  const now = Date.now();

  const checkin = saveTrainingCheckin({
    sleepHours: 99,
    readiness: 'nope',
    mood: undefined,
    weight: -5,
    height: '181.4',
    soreness: { abs: 3, '': 1 },
    injuries: { chest: 0 }
  }, now);

  assert.equal(checkin.sleepHours, 14);
  assert.equal(checkin.readiness, 'normal');
  assert.equal(checkin.mood, 'normal');
  assert.equal(checkin.weight, null);
  assert.equal(checkin.height, 181.4);
  assert.deepEqual(checkin.soreness, { abs: 1 });
  assert.deepEqual(checkin.injuries, {});
});

test('training check-in keeps half-hour sleep steps', () => {
  installMemoryStorage();
  const checkin = saveTrainingCheckin({ sleepHours: 7.3 });
  assert.equal(checkin.sleepHours, 7.5);
});
