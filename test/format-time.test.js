import test from 'node:test';
import assert from 'node:assert/strict';
import { formatActualDuration, getTaskEstimateMinutes } from '../src/utils/format-time.js';

test('фактическое время показывает секунды', () => {
  assert.equal(formatActualDuration(0.5), '30с');
  assert.equal(formatActualDuration(1.5), '1м 30с');
  assert.equal(formatActualDuration(2), '2м');
  assert.equal(formatActualDuration(61.25), '1ч 1м 15с');
});

test('предложение времени берёт фактический замер раньше оценки', () => {
  assert.equal(getTaskEstimateMinutes({ estimated: 20, actual: 45 }), 45);
  assert.equal(getTaskEstimateMinutes({ estimated: 20 }), 20);
  assert.equal(getTaskEstimateMinutes({}), 20);
});
