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
    sleep: 4,
    readiness: 2,
    soreness: { lats: 2, biceps: 1 }
  }, now);

  const checkin = getTrainingCheckin(now);
  assert.equal(checkin.sleep, 4);
  assert.equal(checkin.readiness, 2);
  assert.equal(checkin.soreness.lats, 2);

  clearTrainingCheckin();
  assert.equal(getTrainingCheckin(now), null);
});

test('training check-in clamps scale values', () => {
  installMemoryStorage();
  const now = Date.now();

  const checkin = saveTrainingCheckin({ sleep: 99, readiness: -5 }, now);
  assert.equal(checkin.sleep, 5);
  assert.equal(checkin.readiness, 1);
});
