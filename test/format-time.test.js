import test from 'node:test';
import assert from 'node:assert/strict';
import { formatActualDuration, formatDigitalTimer, getTaskEstimateMinutes } from '../src/utils/format-time.js';

test('цифровые часы таймера всегда показывают часы, минуты и секунды', () => {
  assert.equal(formatDigitalTimer(0), '00:00:00');
  assert.equal(formatDigitalTimer(65 * 1000), '00:01:05');
  assert.equal(formatDigitalTimer((3600 + 2 * 60 + 9) * 1000), '01:02:09');
  assert.equal(formatDigitalTimer((100 * 3600 + 5) * 1000), '100:00:05');
});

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
