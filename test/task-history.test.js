import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTaskHistory } from '../src/logic/task-history.js';

function at(minutes) {
  return new Date(2026, 0, 5, 10, minutes).getTime();
}

test('task history merges completions, timers and deferrals', () => {
  const log = [
    { taskId: 'a', completedAt: at(0), actualMinutes: 12, difficulty: 4 },
    { taskId: 'b', completedAt: at(1), actualMinutes: 30 },
    { taskId: 'a', completedAt: at(20), actualMinutes: 18, difficulty: 6 }
  ];
  const activity = [
    { at: at(2), type: 'timer', id: 'a', mode: 'start' },
    { at: at(3), type: 'timer', id: 'a', mode: 'stop' },
    { at: at(4), type: 'skip', id: 'a', reason: 'not_now' },
    { at: at(5), type: 'defer', id: 'a', mode: 'time', reason: 'too_long' },
    { at: at(6), type: 'timer', id: 'b', mode: 'start' }
  ];

  const history = buildTaskHistory('a', log, activity);

  assert.equal(history.stats.completions, 2);
  assert.equal(history.stats.lastCompletedAt, at(20));
  assert.equal(history.stats.averageActualMinutes, 15);
  assert.deepEqual(
    history.events.map(event => event.type),
    ['complete', 'defer', 'skip', 'timer', 'timer', 'complete']
  );
  assert.equal(history.events[1].reason, 'too_long');
});

test('task history keeps only the requested task and respects the limit', () => {
  const log = [
    { taskId: 'a', completedAt: at(1), actualMinutes: 10 },
    { taskId: 'a', completedAt: at(2), actualMinutes: 11 },
    { taskId: 'a', completedAt: at(3), actualMinutes: 12 },
    { taskId: 'b', completedAt: at(4), actualMinutes: 13 }
  ];

  const history = buildTaskHistory('a', log, [], { limit: 2 });

  assert.equal(history.stats.completions, 3);
  assert.equal(history.events.length, 2);
  assert.ok(history.events.every(event => event.type === 'complete'));
});
