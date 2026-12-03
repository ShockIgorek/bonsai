import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MINUTES_PER_DAY,
  MINUTES_PER_MONTH,
  durationToMinutes,
  splitDuration
} from '../src/logic/time-units.js';

test('duration chooses a readable unit', () => {
  assert.deepEqual(splitDuration(45), { value: 45, unit: 'minutes' });
  assert.deepEqual(splitDuration(90), { value: 1.5, unit: 'hours' });
  assert.deepEqual(splitDuration(24 * 60), { value: 1, unit: 'days' });
  assert.deepEqual(splitDuration(36 * 60), { value: 1.5, unit: 'days' });
  assert.deepEqual(splitDuration(7 * MINUTES_PER_DAY), { value: 7, unit: 'days' });
  assert.deepEqual(splitDuration(45 * MINUTES_PER_DAY), { value: 1.5, unit: 'months' });
  assert.deepEqual(splitDuration(90 * MINUTES_PER_DAY), { value: 3, unit: 'months' });
});

test('duration converts back to minutes', () => {
  assert.equal(durationToMinutes(1.5, 'hours'), 90);
  assert.equal(durationToMinutes(1.5, 'days'), 2160);
  assert.equal(durationToMinutes(1.5, 'months'), MINUTES_PER_MONTH * 1.5);
  assert.equal(durationToMinutes(0, 'days'), 0);
});
