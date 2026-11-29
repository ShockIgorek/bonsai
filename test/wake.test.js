import test from 'node:test';
import assert from 'node:assert/strict';
import { getWakeCandidates, applyWakeAdjustment } from '../src/logic/wake.js';
import { getQuotaSessionState } from '../src/logic/task-schedule.js';
import { getCooldownState } from '../src/logic/cyclic-schedule.js';

const H = 3600000;
const BASE = new Date(2026, 0, 6, 14, 0, 0).getTime();

function makeTree(tasks) {
  return {
    id: 'root',
    name: 'Корень',
    children: tasks
  };
}

function intervalTask(id, hoursSinceCompletion, intervalHours = 24) {
  return {
    id,
    name: `Интервал ${id}`,
    type: 'cyclic',
    interval: { totalMinutes: intervalHours * 60 },
    completionHistory: [{ at: BASE - hoursSinceCompletion * H }]
  };
}

function quotaTask(id, deadlineInHours, completed = 1, count = 3) {
  const start = BASE - 2 * H;
  return {
    id,
    name: `Квота ${id}`,
    type: 'cyclic',
    quota: {
      count,
      period: 'day',
      minGap: { mode: 'time', value: 0 },
      sessionStartedAt: start,
      sessionDeadline: BASE + deadlineInHours * H
    },
    completionHistory: Array.from({ length: completed }, (_, index) => ({
      at: start + index * H
    }))
  };
}

test('wake lists only tasks due within six hours', () => {
  const tree = makeTree([
    intervalTask('soon', 20),
    intervalTask('later', 1),
    quotaTask('quota-soon', 3),
    quotaTask('quota-later', 10)
  ]);

  const candidates = getWakeCandidates(tree, BASE);
  assert.deepEqual(
    candidates.map(candidate => candidate.id).sort(),
    ['quota-soon', 'soon']
  );

  // Служебные ссылки на родителей не должны попасть в сохранение.
  assert.doesNotThrow(() => JSON.stringify(tree));
});

test('wake adjustment makes interval task available without bonus', () => {
  const tree = makeTree([intervalTask('soon', 20)]);
  const task = tree.children[0];

  assert.equal(applyWakeAdjustment(tree, BASE), 1);
  assert.equal(task.interval.wakeAdjustedAt, BASE);

  const state = getCooldownState(task, BASE);
  assert.equal(state.isCooling, false);
  assert.equal(state.multiplier, 1);
  assert.equal(state.bonusActive, false);
});

test('wake adjustment shortens the visible cooldown before it happens', () => {
  const tree = makeTree([intervalTask('soon', 20)]);
  const task = tree.children[0];

  applyWakeAdjustment(tree, BASE);

  const half = getCooldownState(task, BASE - 10 * H);
  assert.equal(half.isCooling, true);
  assert.ok(Math.abs(half.ratio - 0.5) < 1e-9);
});

test('wake adjustment closes an active quota session early', () => {
  const tree = makeTree([quotaTask('quota-soon', 3, 2)]);
  const task = tree.children[0];

  assert.equal(applyWakeAdjustment(tree, BASE), 1);
  assert.equal(task.quota.sessionDeadline, BASE);

  const state = getQuotaSessionState(task, BASE);
  assert.equal(state.active, false);
  assert.equal(state.canComplete, true);
  assert.equal(state.completed, 0);
});

test('already adjusted task is not listed again', () => {
  const tree = makeTree([intervalTask('soon', 20)]);
  const task = tree.children[0];
  task.interval.wakeAdjustedAt = BASE - H;

  const candidates = getWakeCandidates(tree, BASE);
  assert.equal(candidates.length, 0);
});
