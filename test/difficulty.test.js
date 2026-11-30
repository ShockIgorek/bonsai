import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY_LEVELS, difficultyLevel } from '../src/logic/difficulty.js';

test('difficulty levels are non-linear and map back to the same level', () => {
  assert.deepEqual(DIFFICULTY_LEVELS.map(level => level.value), [2.5, 5, 8.5]);
  assert.equal(difficultyLevel(2.5).id, 'easy');
  assert.equal(difficultyLevel(5).id, 'medium');
  assert.equal(difficultyLevel(8.5).id, 'hard');
  assert.equal(difficultyLevel(4.2), null);
});
