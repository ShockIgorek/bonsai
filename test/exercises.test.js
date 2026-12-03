import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXERCISES, getExercise, exercisesForMuscle } from '../src/data/exercises.js';
import { MUSCLE_LABELS } from '../src/views/muscle-map.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('exercise database has unique ids and required fields', () => {
  assert.ok(EXERCISES.length > 0);
  const ids = new Set();

  for (const exercise of EXERCISES) {
    assert.ok(exercise.id, 'id is required');
    assert.equal(ids.has(exercise.id), false, `duplicate id ${exercise.id}`);
    ids.add(exercise.id);
    assert.ok(exercise.name, `name is required for ${exercise.id}`);
    assert.ok(Array.isArray(exercise.steps) && exercise.steps.length > 0, `steps are required for ${exercise.id}`);
    assert.ok(exercise.image.startsWith('/exercises/'), `image path is wrong for ${exercise.id}`);
    assert.ok(exercise.source.startsWith('http'), `source is required for ${exercise.id}`);
  }
});

test('exercise muscles use the map keys', () => {
  for (const exercise of EXERCISES) {
    for (const key of Object.keys(exercise.muscles || {})) {
      assert.ok(MUSCLE_LABELS[key], `${exercise.id} uses unknown muscle ${key}`);
    }
    for (const key of Object.keys(exercise.shares || {})) {
      assert.ok(MUSCLE_LABELS[key], `${exercise.id} uses unknown muscle share ${key}`);
    }
  }
});

test('exercise covers exist on disk', () => {
  for (const exercise of EXERCISES) {
    const file = path.join(ROOT, 'public', exercise.image);
    assert.ok(fs.existsSync(file), `missing cover ${exercise.image}`);
  }
});

test('exercise lookup helpers work', () => {
  const first = EXERCISES[0];
  assert.equal(getExercise(first.id).name, first.name);
  assert.equal(getExercise('nope'), null);
  assert.ok(exercisesForMuscle('glutes').some(item => item.id === 'kettlebell-swing'));
});
