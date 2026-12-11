import test from 'node:test';
import assert from 'node:assert/strict';
import { getTaskCreatedAt, getTaskFrequency } from '../src/logic/task-frequency.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);

function task(overrides = {}) {
  return {
    id: `task_${NOW - 100 * DAY}_abc`,
    completionHistory: [],
    ...overrides
  };
}

function history(offsetsDays) {
  return offsetsDays.map(days => ({ at: NOW - days * DAY }));
}

test('дата создания берётся из id задачи', () => {
  const base = NOW - 50 * DAY;
  assert.equal(getTaskCreatedAt({ id: `task_${base}_xyz` }), base);
  assert.equal(getTaskCreatedAt({ id: 'n12' }), null);
  assert.equal(getTaskCreatedAt({ id: 'n12', createdAt: 123 }), 123);
});

test('ежедневная привычка считается частой', () => {
  const result = getTaskFrequency(task({
    completionHistory: history([10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
  }), NOW);

  assert.equal(result.known, true);
  assert.ok(Math.abs(result.gapDays - 1) < 0.01);
  assert.ok(result.score > 7);
});

test('медиана не даёт одному отпуску испортить привычку', () => {
  const result = getTaskFrequency(task({
    completionHistory: history([40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24])
  }), NOW);

  assert.ok(Math.abs(result.gapDays - 1) < 0.01, `получилось ${result.gapDays}`);
});

test('дубль в пределах минуты не считается событием', () => {
  const base = NOW - 5 * DAY;
  const result = getTaskFrequency(task({
    id: `task_${NOW - 50 * DAY}_x`,
    completionHistory: [
      { at: base },
      { at: base + 20 * 1000 },
      { at: base + DAY }
    ]
  }), NOW);

  assert.ok(result.gapDays >= 1, `получилось ${result.gapDays}`);
});

test('без выполнений частота считается от даты создания', () => {
  const result = getTaskFrequency(task({
    id: `task_${NOW - 12 * DAY}_x`,
    completionHistory: []
  }), NOW);

  assert.equal(result.known, true);
  assert.ok(Math.abs(result.gapDays - 12) < 0.01);
  assert.equal(result.completions, 0);
});

test('слишком молодая задача без истории — данных нет', () => {
  const result = getTaskFrequency(task({
    id: `task_${NOW - 2 * 60 * 60 * 1000}_x`,
    completionHistory: []
  }), NOW);

  assert.equal(result.known, false);
  assert.equal(result.gapDays, null);
});

test('одно выполнение без даты создания — данных нет', () => {
  const result = getTaskFrequency({ id: 'n7', completionHistory: history([3]) }, NOW);
  assert.equal(result.known, false);
});

test('редкая задача получает низкий балл', () => {
  const rare = getTaskFrequency(task({
    id: `task_${NOW - 200 * DAY}_x`,
    completionHistory: history([190, 120, 60])
  }), NOW);

  const often = getTaskFrequency(task({
    completionHistory: history([3, 2, 1])
  }), NOW);

  assert.ok(rare.gapDays > 40, `получилось ${rare.gapDays}`);
  assert.ok(rare.score < 2.5, `получилось ${rare.score}`);
  assert.ok(rare.score < often.score);
});
