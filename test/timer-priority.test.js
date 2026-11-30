import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimerPriority,
  timerPriorityBoost
} from '../src/logic/timer-priority.js';

test('running timer gets the highest priority boost', () => {
  const priority = buildTimerPriority([
    { taskId: 'running', isPaused: false },
    { taskId: 'paused', isPaused: true }
  ]);

  assert.ok(
    timerPriorityBoost('running', priority) > timerPriorityBoost('paused', priority)
  );
  assert.ok(timerPriorityBoost('paused', priority) > timerPriorityBoost('idle', priority));
});

test('paused timers are prioritized too', () => {
  const priority = buildTimerPriority([
    { taskId: 'paused', isPaused: true }
  ]);

  assert.equal(timerPriorityBoost('paused', priority), 1000);
});
