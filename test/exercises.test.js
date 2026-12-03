import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXERCISES, getExercise, exercisesForMuscle } from '../src/data/exercises.js';
import { MUSCLE_LABELS } from '../src/views/muscle-map.js';
import { MUSCLE_PRIORITY } from '../src/data/muscle-priorities.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('exercise database has unique ids and required fields', () => {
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

test('every exercise splits muscles into primary and secondary', () => {
  for (const exercise of EXERCISES) {
    assert.ok(Array.isArray(exercise.primary) && exercise.primary.length > 0, `${exercise.id} has no primary muscles`);
    assert.ok(Array.isArray(exercise.secondary), `${exercise.id} has no secondary list`);
    const all = [...exercise.primary, ...exercise.secondary].sort();
    assert.deepEqual(all, Object.keys(exercise.muscles || {}).sort(), `${exercise.id} muscle groups do not match muscles`);
    for (const key of [...exercise.primary, ...exercise.secondary]) {
      assert.ok(MUSCLE_LABELS[key], `${exercise.id} uses unknown muscle ${key}`);
    }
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

test('personal notes have a known role', () => {
  const roles = new Set(['warmup', 'base', 'harder', 'finisher', 'stretch']);
  for (const exercise of EXERCISES) {
    if (!exercise.personal) continue;
    assert.ok(roles.has(exercise.personal.role), `${exercise.id} has unknown role ${exercise.personal.role}`);
    for (const key of ['load', 'current', 'target', 'goal', 'note', 'group']) {
      const value = exercise.personal[key];
      assert.ok(value === null || value === undefined || typeof value === 'string', `${exercise.id} ${key} must be a string`);
    }
    const priority = exercise.personal.priority;
    assert.ok(priority === null || priority === undefined || (Number.isFinite(priority) && priority >= 1 && priority <= 10), `${exercise.id} priority must be 1..10`);
    assert.ok(exercise.personal.featured === undefined || typeof exercise.personal.featured === 'boolean', `${exercise.id} featured must be boolean`);
  }
});

test('muscle group priorities are valid', () => {
  for (const [muscle, value] of Object.entries(MUSCLE_PRIORITY)) {
    assert.ok(MUSCLE_LABELS[muscle], `unknown muscle priority ${muscle}`);
    assert.ok(value >= 1 && value <= 10, `${muscle} priority out of range`);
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
  assert.equal(getExercise('nope'), null);
  if (!first) return;
  assert.equal(getExercise(first.id).name, first.name);
  assert.ok(exercisesForMuscle(first.primary[0]).some(item => item.id === first.id));
});
