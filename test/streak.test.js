import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getStreakSegments,
  getDisplayStreakSegments,
  getDisplayStreakSegmentEntries,
  STREAK_SEGMENTS
} from '../src/logic/streak.js';

const H = 3600000;
const BASE = Date.UTC(2026, 0, 1);

function makeTask(completionHours, intervalHours = 20) {
  return {
    interval: { totalMinutes: intervalHours * 60 },
    completionHistory: completionHours.map(hours => ({
      at: BASE + hours * H,
      difficulty: 5
    }))
  };
}

function firstSegments(task, nowHours) {
  return getStreakSegments(task, BASE + nowHours * H).slice(0, 5);
}

test('empty history gives empty strip', () => {
  const segments = getStreakSegments(makeTask([]), BASE);
  assert.equal(segments.length, STREAK_SEGMENTS);
  assert.ok(segments.every(status => status === 'empty'));
});

test('first completion fills the first segment', () => {
  assert.deepEqual(firstSegments(makeTask([0]), 0), ['full', 'empty', 'empty', 'empty', 'empty']);
});

test('completion at 21h is full, at 31h is weak', () => {
  assert.deepEqual(firstSegments(makeTask([0, 21]), 21), ['full', 'full', 'empty', 'empty', 'empty']);
  assert.deepEqual(firstSegments(makeTask([0, 31]), 31), ['full', 'weak', 'empty', 'empty', 'empty']);
});

test('late completion adds missed segments before the current one', () => {
  assert.deepEqual(firstSegments(makeTask([0, 41]), 41), ['full', 'missed', 'full', 'empty', 'empty']);
  assert.deepEqual(firstSegments(makeTask([0, 61]), 61), ['full', 'missed', 'missed', 'full', 'empty']);
});

test('waiting past two intervals adds missed segments', () => {
  assert.deepEqual(firstSegments(makeTask([0]), 41), ['full', 'missed', 'empty', 'empty', 'empty']);
  assert.deepEqual(firstSegments(makeTask([0]), 61), ['full', 'missed', 'missed', 'empty', 'empty']);
});

test('strip always has exactly 10 segments', () => {
  const task = makeTask(Array.from({ length: 20 }, (_, index) => index * 20));
  const segments = getStreakSegments(task, BASE + 19 * 20 * H);
  assert.equal(segments.length, STREAK_SEGMENTS);
});

test('card display ignores pending waiting segments', () => {
  const task = makeTask([0]);

  const stats = getStreakSegments(task, BASE + 41 * H);
  assert.deepEqual(stats.slice(0, 3), ['full', 'missed', 'empty']);

  const display = getDisplayStreakSegments(task, BASE + 41 * H);
  assert.deepEqual(display.slice(0, 3), ['full', 'empty', 'empty']);
});

test('card display starts from the first filled segment', () => {
  // 0, 40ч (пропуск + выполнение), далее 8 выполнений каждые 20ч.
  // В окне последних 10 первым идёт missed, поэтому шкала сдвигается к full.
  const task = makeTask([0, 40, 60, 80, 100, 120, 140, 160, 180, 200]);

  const stats = getStreakSegments(task, BASE + 200 * H);
  assert.equal(stats[0], 'missed');

  const display = getDisplayStreakSegments(task, BASE + 200 * H);
  assert.equal(display[0], 'full');
  assert.equal(display.filter(status => status === 'full').length, 9);
  assert.equal(display[9], 'empty');
});


test('detailed streak entries keep completion timestamps', () => {
  const task = makeTask([0, 31]);
  const entries = getDisplayStreakSegmentEntries(task, BASE + 31 * H);

  assert.equal(entries[0].status, 'full');
  assert.equal(entries[0].at, BASE);
  assert.equal(entries[1].status, 'weak');
  assert.equal(entries[1].at, BASE + 31 * H);
  assert.equal(entries[2].status, 'empty');
  assert.equal(entries[2].at, null);
});
