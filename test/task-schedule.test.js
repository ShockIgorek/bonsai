import test from 'node:test';
import assert from 'node:assert/strict';
import { getScheduleSummary, WAKE_GRACE_MS, WAKE_INACTIVITY_MS } from '../src/logic/task-schedule.js';

test('расписание описывает интервал', () => {
  assert.equal(
    getScheduleSummary({ interval: { totalMinutes: 90 } }),
    'каждые 1 ч 30 мин'
  );
  assert.equal(
    getScheduleSummary({ interval: { totalMinutes: 1440 } }),
    'каждые 1 д'
  );
});

test('без интервала расписание не задано', () => {
  assert.equal(getScheduleSummary({}), 'Расписание не задано');
  assert.equal(getScheduleSummary({ interval: { totalMinutes: 0 } }), 'Расписание не задано');
});

test('константы пробуждения остались на месте', () => {
  assert.equal(WAKE_INACTIVITY_MS, 4 * 60 * 60 * 1000);
  assert.equal(WAKE_GRACE_MS, 6 * 60 * 60 * 1000);
});
