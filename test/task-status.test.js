import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTaskStatus } from '../src/logic/task-status.js';

const NOW = new Date(2026, 0, 6, 14, 0, 0).getTime();
const H = 3600000;

function intervalTask(history = []) {
  return {
    id: 'task',
    name: 'Задача',
    type: 'cyclic',
    interval: { totalMinutes: 60 },
    completionHistory: history
  };
}

test('running timer has working status', () => {
  assert.equal(
    resolveTaskStatus(intervalTask(), { timer: { isPaused: false } }),
    'working'
  );
});

test('paused timer has paused status', () => {
  assert.equal(
    resolveTaskStatus(intervalTask(), { timer: { isPaused: true } }),
    'paused'
  );
});

test('hidden task has hidden status', () => {
  assert.equal(
    resolveTaskStatus(intervalTask(), { hidden: true }),
    'hidden'
  );
});

test('interval cooldown has done status', () => {
  const task = intervalTask([{ at: NOW - 10 * 60 * 1000 }]);
  assert.equal(resolveTaskStatus(task, { now: NOW }), 'done');
});

test('completed quota has done status', () => {
  const start = NOW - H;
  const task = {
    id: 'water',
    type: 'cyclic',
    quota: {
      count: 3,
      period: 'day',
      minGap: { mode: 'time', value: 0 },
      sessionStartedAt: start,
      sessionDeadline: start + 24 * H
    },
    completionHistory: [
      { at: start + 1 },
      { at: start + 2 },
      { at: start + 3 }
    ]
  };

  assert.equal(resolveTaskStatus(task, { now: NOW }), 'done');
});

test('active task has queued status', () => {
  assert.equal(resolveTaskStatus(intervalTask(), { now: NOW }), 'queued');
});


test('resting task has its own status instead of queued', () => {
  assert.equal(
    resolveTaskStatus(intervalTask(), { resting: true }),
    'resting'
  );
});
