import test from 'node:test';
import assert from 'node:assert/strict';
import {
  markActivity,
  checkWakeGap,
  getPendingWake,
  clearPendingWake
} from '../src/data/wake-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

const NOW = new Date(2026, 0, 6, 14, 0, 0).getTime();

test('wake gap is detected after four hours of inactivity', () => {
  installMemoryStorage({
    'bonsai-last-active-at': String(NOW - 5 * 60 * 60 * 1000)
  });

  assert.equal(checkWakeGap(NOW), NOW);
  assert.equal(getPendingWake(), NOW);

  clearPendingWake();
  assert.equal(getPendingWake(), null);
});

test('short break does not trigger wake prompt', () => {
  installMemoryStorage({
    'bonsai-last-active-at': String(NOW - 60 * 60 * 1000)
  });

  assert.equal(checkWakeGap(NOW), null);
});

test('first launch just remembers the activity moment', () => {
  const memory = installMemoryStorage();

  assert.equal(checkWakeGap(NOW), null);
  assert.ok(memory.storage.getItem('bonsai-last-active-at'));
});

test('activity resets the gap', () => {
  installMemoryStorage({
    'bonsai-last-active-at': String(NOW - 5 * 60 * 60 * 1000)
  });

  markActivity(NOW, true);
  assert.equal(checkWakeGap(NOW + 60 * 60 * 1000), null);
});
