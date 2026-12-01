import test from 'node:test';
import assert from 'node:assert/strict';
import { getTimeProfile } from '../src/logic/time-profile.js';

const DAY = new Date(2026, 0, 1);

function at(hours, minutes = 0, day = 0) {
  return new Date(
    DAY.getFullYear(),
    DAY.getMonth(),
    DAY.getDate() + day,
    hours,
    minutes
  ).getTime();
}

function task(history, extra = {}) {
  return {
    completionHistory: history.map(item => ({
      at: item.at ?? at(item.hours, item.minutes, item.day || 0),
      moodId: item.moodId || 'default'
    })),
    ...extra
  };
}

test('time profile uses only the last 10 completions', () => {
  const history = Array.from({ length: 12 }, (_, index) => ({
    hours: 8 + index,
    minutes: 0
  }));

  const profile = getTimeProfile(task(history));
  assert.equal(profile.points.length, 10);
  assert.equal(profile.points[0].minutes, 10 * 60);
  assert.equal(profile.points[9].minutes, 19 * 60);
});

test('mood points get more weight while there are fewer than 10', () => {
  const profile = getTimeProfile(
    task([
      { hours: 9, moodId: 'focus' },
      { hours: 10, moodId: 'focus' },
      { hours: 18, moodId: 'default' }
    ]),
    { activeMoodId: 'focus' }
  );

  const weights = profile.points.map(point => point.weight);
  assert.deepEqual(weights, [2, 2, 1]);
});

test('ten mood completions replace the global profile', () => {
  const history = [
    ...Array.from({ length: 10 }, () => ({ hours: 9, minutes: 0, moodId: 'focus' })),
    { hours: 20, moodId: 'default' }
  ];

  const profile = getTimeProfile(task(history), { activeMoodId: 'focus' });
  assert.equal(profile.useMoodOnly, true);
  assert.equal(profile.points.length, 10);
  assert.ok(profile.points.every(point => point.minutes === 9 * 60));
});

test('time axis does not wrap around midnight', () => {
  const profile = getTimeProfile(
    task([
      { hours: 0, minutes: 10 },
      { hours: 23, minutes: 50 }
    ])
  );

  const start = profile.curve[0];
  const middle = profile.curve[72];
  const end = profile.curve[profile.curve.length - 1];

  assert.ok(start.value > 0.05);
  assert.ok(end.value > 0.05);
  assert.ok(middle.value < start.value);
  assert.ok(middle.value < end.value);
});

test('subjective points are kept separate from actual ones', () => {
  const profile = getTimeProfile(task([{ hours: 9 }], {
    timeProfileSubjective: [{ minutes: 16 * 60, weight: 0.5 }]
  }));

  assert.equal(profile.points.filter(point => point.type === 'actual').length, 1);
  assert.equal(profile.points.filter(point => point.type === 'subjective').length, 1);
});


test('objective points dominate the 10-point window', () => {
  const history = Array.from({ length: 9 }, () => ({ hours: 9 }));
  const profile = getTimeProfile(task(history, {
    timeProfileSubjective: [
      { minutes: 12 * 60, moodId: 'default' },
      { minutes: 13 * 60, moodId: 'default' }
    ]
  }));

  assert.equal(profile.points.length, 10);
  assert.equal(profile.points.filter(point => point.type === 'actual').length, 9);
  assert.equal(profile.points.filter(point => point.type === 'subjective').length, 1);
});

test('ten objective points remove subjective points completely', () => {
  const history = Array.from({ length: 10 }, () => ({ hours: 9 }));
  const profile = getTimeProfile(task(history, {
    timeProfileSubjective: [{ minutes: 12 * 60, moodId: 'default' }]
  }));

  assert.equal(profile.points.length, 10);
  assert.equal(profile.points.some(point => point.type === 'subjective'), false);
});
