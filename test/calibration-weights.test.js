import test from 'node:test';
import assert from 'node:assert/strict';
import { tuneSortingWeights } from '../src/logic/calibration-weights.js';
import { DEFAULT_SORTING } from '../src/logic/tinder-ranking.js';

function task(id, { importance = 5, time = 5, difficulty = 5 } = {}) {
  return {
    id,
    values: { importance, time, difficulty },
    timeScore: time
  };
}

test('choosing a faster and more important task raises importance weight', () => {
  const weights = tuneSortingWeights(
    DEFAULT_SORTING,
    'time',
    task('winner', { importance: 8, time: 2, difficulty: 5 }),
    task('loser', { importance: 3, time: 8, difficulty: 5 })
  );

  assert.ok(weights);
  assert.ok(weights.importance > DEFAULT_SORTING.weights.importance);
  assert.ok(weights.time > 0);
  assert.ok(weights.difficulty > 0);
  assert.ok(Math.abs(Object.values(weights).reduce((sum, value) => sum + value, 0) - 1) < 0.0001);
});

test('no signal leaves weights untouched', () => {
  const weights = tuneSortingWeights(
    DEFAULT_SORTING,
    'time',
    task('winner', { importance: 5, time: 2, difficulty: 5 }),
    task('loser', { importance: 5, time: 8, difficulty: 5 })
  );

  assert.equal(weights, null);
});
