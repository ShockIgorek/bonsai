import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DAY_BOUNDARY_MINUTES,
  getAutoDayBoundaryMinutes,
  getDayStart,
  getEffectiveDayBoundaryMinutes,
  getNextDayBoundary,
  normalizeDayBoundarySettings
} from '../src/logic/day-boundary.js';

function at(year, month, day, hours, minutes = 0) {
  return new Date(year, month, day, hours, minutes, 0, 0).getTime();
}

test('day boundary defaults to 04:00', () => {
  assert.equal(DEFAULT_DAY_BOUNDARY_MINUTES, 240);
  assert.deepEqual(normalizeDayBoundarySettings(null), {
    mode: 'manual',
    minutes: 240,
    updatedAt: null
  });
});

test('auto boundary takes the middle of the quietest two-hour window', () => {
  const histogram = new Array(288).fill(0);
  for (let index = 0; index < 288; index += 1) {
    const minutes = index * 5;
    histogram[index] = minutes >= 120 && minutes < 360 ? 0 : 5;
  }

  const boundary = getAutoDayBoundaryMinutes(histogram, {
    bucketMinutes: 5,
    windowMinutes: 120,
    minEvents: 20
  });

  assert.equal(boundary, 240);
});

test('auto boundary falls back when there is not enough activity', () => {
  const histogram = new Array(288).fill(0);
  histogram[0] = 1;

  assert.equal(getAutoDayBoundaryMinutes(histogram), null);
  assert.equal(
    getEffectiveDayBoundaryMinutes({ mode: 'auto', minutes: 240 }, histogram),
    240
  );
});

test('next boundary is strict about the current day', () => {
  const late = at(2026, 0, 5, 23, 0);
  const early = at(2026, 0, 5, 1, 0);
  const exact = at(2026, 0, 5, 4, 0);

  assert.equal(getNextDayBoundary(late, 240), at(2026, 0, 6, 4, 0));
  assert.equal(getNextDayBoundary(early, 240), at(2026, 0, 5, 4, 0));
  assert.equal(getNextDayBoundary(exact, 240), exact);
  assert.equal(
    getNextDayBoundary(exact, 240, { inclusive: false }),
    at(2026, 0, 6, 4, 0)
  );
});

test('day start belongs to the previous boundary before wake-up', () => {
  assert.equal(getDayStart(at(2026, 0, 5, 1, 0), 240), at(2026, 0, 4, 4, 0));
  assert.equal(getDayStart(at(2026, 0, 5, 9, 0), 240), at(2026, 0, 5, 4, 0));
});
