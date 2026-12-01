import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getQuota,
  isQuotaTask,
  getQuotaSummary,
  getQuotaDeadline,
  getQuotaSessionState,
  ensureQuotaSession,
  getQuotaBarSegments,
  getQuotaProgressSegmentEntries,
  getScheduleSummary,
  validateQuotaMinGap,
  getMaxMinGapMinutes
} from '../src/logic/task-schedule.js';

const H = 3600000;
const BASE = new Date(2026, 0, 6, 14, 0, 0).getTime(); // вторник, 14:00

function makeQuotaTask(quota, history = []) {
  return {
    type: 'cyclic',
    quota: {
      count: 3,
      period: 'day',
      minGap: { mode: 'time', value: 0 },
      ...quota
    },
    completionHistory: history.map((at, index) => ({
      at,
      difficulty: index % 2 ? null : 5
    }))
  };
}

test('task without quota stays an interval task', () => {
  assert.equal(isQuotaTask({ interval: { totalMinutes: 60 } }), false);
  assert.equal(getQuota({ interval: { totalMinutes: 60 } }), null);
});

test('quota summary uses human periods', () => {
  assert.equal(getQuotaSummary({ count: 3, period: 'day' }), '3 раза в день');
  assert.equal(getQuotaSummary({ count: 3, period: 'week' }), '3 раза в неделю');
  assert.equal(getQuotaSummary({ count: 1, period: 'month' }), '1 раз в месяц');
  assert.equal(getQuotaSummary({ count: 4, period: 'custom', periodMinutes: 3 * 24 * 60 }), '4 раза за 3 д');
});

test('day and week deadlines are counted from the start', () => {
  assert.equal(
    getQuotaDeadline(BASE, { period: 'day' }),
    BASE + 24 * H
  );
  assert.equal(
    getQuotaDeadline(BASE, { period: 'week' }),
    BASE + 7 * 24 * H
  );
});

test('month deadline is calendar-based and clamps the day', () => {
  const jan31 = new Date(2026, 0, 31, 10, 30, 0).getTime();
  const feb = new Date(getQuotaDeadline(jan31, { period: 'month' }));
  assert.equal(feb.getMonth(), 1);
  assert.equal(feb.getDate(), 28);
  assert.equal(feb.getHours(), 10);
  assert.equal(feb.getMinutes(), 30);
});

test('first completion starts a session with its own deadline', () => {
  const task = makeQuotaTask({ count: 3, period: 'day' });
  const started = BASE;

  assert.equal(getQuotaSessionState(task, started).active, false);

  ensureQuotaSession(task, started);
  const state = getQuotaSessionState(task, started);
  assert.equal(state.active, true);
  assert.equal(state.completed, 0);
  assert.equal(state.deadline, started + 24 * H);
  assert.equal(state.canComplete, true);
});

test('quota progress is counted inside the session', () => {
  const task = makeQuotaTask({ count: 5, period: 'day' }, [BASE, BASE + H, BASE + 3 * H]);
  task.quota.sessionStartedAt = BASE;
  task.quota.sessionDeadline = BASE + 24 * H;

  const state = getQuotaSessionState(task, BASE + 4 * H);
  assert.equal(state.completed, 3);
  assert.equal(state.remaining, 2);
  assert.equal(state.isDone, false);
  assert.equal(state.canComplete, true);
});

test('completed quota stays done until the deadline', () => {
  const task = makeQuotaTask(
    { count: 3, period: 'day' },
    [BASE, BASE + H, BASE + 2 * H]
  );
  task.quota.sessionStartedAt = BASE;
  task.quota.sessionDeadline = BASE + 24 * H;

  const done = getQuotaSessionState(task, BASE + 5 * H);
  assert.equal(done.isDone, true);
  assert.equal(done.completed, 3);
  assert.equal(done.canComplete, false);
  assert.equal(done.deadline, BASE + 24 * H);

  const expired = getQuotaSessionState(task, BASE + 24 * H);
  assert.equal(expired.active, false);
  assert.equal(expired.expired, true);
  assert.equal(expired.completed, 0);
  assert.equal(expired.canComplete, true);
});

test('next completion after the deadline starts a new session', () => {
  const afterDeadline = BASE + 25 * H;
  const task = makeQuotaTask(
    { count: 3, period: 'day' },
    [BASE, BASE + H, BASE + 2 * H]
  );
  task.quota.sessionStartedAt = BASE;
  task.quota.sessionDeadline = BASE + 24 * H;

  ensureQuotaSession(task, afterDeadline);
  const state = getQuotaSessionState(task, afterDeadline);
  assert.equal(state.active, true);
  assert.equal(state.startedAt, afterDeadline);
  assert.equal(state.completed, 0);
  assert.equal(state.deadline, afterDeadline + 24 * H);
});

test('minimum gap blocks the next completion only inside the quota', () => {
  const task = makeQuotaTask(
    { count: 5, period: 'day', minGap: { mode: 'time', value: 120 } },
    [BASE]
  );
  task.quota.sessionStartedAt = BASE;
  task.quota.sessionDeadline = BASE + 24 * H;

  const early = getQuotaSessionState(task, BASE + 30 * 60 * 1000);
  assert.equal(early.canComplete, false);
  assert.equal(early.minGapRemainingMs, 90 * 60 * 1000);

  const ready = getQuotaSessionState(task, BASE + 2 * H);
  assert.equal(ready.canComplete, true);
  assert.equal(ready.minGapRemainingMs, 0);
});

test('percent minimum gap uses the session length', () => {
  const task = makeQuotaTask(
    { count: 5, period: 'day', minGap: { mode: 'percent', value: 10 } },
    [BASE]
  );
  task.quota.sessionStartedAt = BASE;
  task.quota.sessionDeadline = BASE + 24 * H;

  const state = getQuotaSessionState(task, BASE + 2 * H);
  assert.ok(Math.abs(state.minGapMs - 0.1 * 24 * H) < 1);
  assert.ok(Math.abs(state.minGapRemainingMs - 0.4 * H) < 1);
});

test('minimum gap validation uses period divided by count', () => {
  const quota = { count: 5, period: 'custom', periodMinutes: 10 * 60, minGap: { mode: 'time', value: 0 } };
  assert.equal(getMaxMinGapMinutes(quota), 2 * 60);

  assert.equal(validateQuotaMinGap(quota, { mode: 'time', value: 120 }).ok, true);
  assert.equal(validateQuotaMinGap(quota, { mode: 'time', value: 121 }).ok, false);
  assert.equal(validateQuotaMinGap(quota, { mode: 'percent', value: 20 }).ok, true);
  assert.equal(validateQuotaMinGap(quota, { mode: 'percent', value: 21 }).ok, false);
});

test('minimum gap still applies right after the session deadline', () => {
  const task = makeQuotaTask(
    { count: 3, period: 'day', minGap: { mode: 'time', value: 120 } },
    [BASE - 60 * 60 * 1000]
  );
  task.quota.sessionStartedAt = BASE - 24 * H;
  task.quota.sessionDeadline = BASE;

  const state = getQuotaSessionState(task, BASE + 30 * 60 * 1000);
  assert.equal(state.active, false);
  assert.equal(state.canComplete, false);
  assert.equal(state.minGapRemainingMs, 30 * 60 * 1000);
});

test('quota bar fills by completions', () => {
  const state = { count: 5, completed: 3 };
  assert.deepEqual(getQuotaBarSegments(state), ['full', 'full', 'full', 'empty', 'empty']);

  const big = getQuotaBarSegments({ count: 30, completed: 15 }, 10);
  assert.equal(big.length, 10);
  assert.equal(big.filter(item => item === 'full').length, 5);
  assert.equal(big.filter(item => item === 'empty').length, 5);
});

test('schedule summary describes quota and interval', () => {
  assert.equal(
    getScheduleSummary({ quota: { count: 3, period: 'day', minGap: { mode: 'time', value: 120 } } }),
    '3 раза в день · не чаще 2 ч'
  );
  assert.equal(
    getScheduleSummary({ interval: { totalMinutes: 480 } }),
    'каждые 8 ч'
  );
});


test('quota progress entries expose completion timestamps', () => {
  const task = makeQuotaTask(
    { count: 3, period: 'day' },
    [BASE, BASE + H, BASE + 2 * H]
  );
  task.quota.sessionStartedAt = BASE;
  task.quota.sessionDeadline = BASE + 24 * H;

  const entries = getQuotaProgressSegmentEntries(task, BASE + 3 * H);

  assert.deepEqual(entries.map(entry => entry.status), ['full', 'full', 'full']);
  assert.deepEqual(entries.map(entry => entry.at), [BASE, BASE + H, BASE + 2 * H]);
});
