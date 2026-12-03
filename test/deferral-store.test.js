import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCompletionCount,
  incrementCompletionCount,
  setTimeDeferral,
  setTaskDeferral,
  getDeferral,
  clearDeferral
} from '../src/data/deferral-store.js';
import { getNaturalCompletionGap } from '../src/logic/completion-gap.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

test('time deferral grows linearly from zero to one', () => {
  installMemoryStorage();
  const now = Date.now();
  setTimeDeferral('a', { minutes: 2 * 60, now });

  assert.equal(getDeferral('a', now).multiplier, 0);
  assert.equal(getDeferral('a', now + HOUR).multiplier, 0.5);
  assert.equal(getDeferral('a', now + 2 * HOUR).multiplier, 1);
});

test('task deferral counts only completed tasks', () => {
  installMemoryStorage();
  setTaskDeferral('a', { tasks: 3 });

  assert.equal(getDeferral('a').multiplier, 0);
  incrementCompletionCount();
  assert.equal(Math.round(getDeferral('a').multiplier * 100) / 100, 0.33);
  incrementCompletionCount();
  incrementCompletionCount();
  assert.equal(getDeferral('a').multiplier, 1);
  assert.equal(getCompletionCount(), 3);
});

test('deferral can be cleared', () => {
  installMemoryStorage();
  setTimeDeferral('a', { minutes: 10 });
  assert.ok(getDeferral('a'));
  clearDeferral('a');
  assert.equal(getDeferral('a'), null);
});

test('natural task gap is the median number of completed tasks between repeats', () => {
  const log = [
    { taskId: 'a', completedAt: 1 },
    { taskId: 'b', completedAt: 2 },
    { taskId: 'c', completedAt: 3 },
    { taskId: 'a', completedAt: 4 },
    { taskId: 'd', completedAt: 5 },
    { taskId: 'a', completedAt: 6 }
  ];

  assert.equal(getNaturalCompletionGap(log, 'a'), 2);
});
