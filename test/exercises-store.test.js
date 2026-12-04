import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getExercises,
  getExercise,
  saveExercisePersonal,
  addCustomExercise,
  removeCustomExercise
} from '../src/data/exercises-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

test('overrides merge into built-in exercises', () => {
  installMemoryStorage();
  const first = getExercises()[0];
  saveExercisePersonal(first.id, { priority: 10, load: 'тест' });

  const updated = getExercise(first.id);
  assert.equal(updated.personal.priority, 10);
  assert.equal(updated.personal.load, 'тест');
  assert.equal(updated.name, first.name);
});

test('custom exercises are added, edited and removed', () => {
  installMemoryStorage();
  const created = addCustomExercise({
    name: 'Тестовое упражнение',
    group: 'chest',
    role: 'base',
    priority: 7
  });

  assert.equal(getExercise(created.id).name, 'Тестовое упражнение');
  assert.equal(getExercise(created.id).image, '/exercises/placeholder.svg');

  saveExercisePersonal(created.id, { priority: 9, note: 'заметка' });
  assert.equal(getExercise(created.id).personal.priority, 9);
  assert.equal(getExercise(created.id).personal.note, 'заметка');

  removeCustomExercise(created.id);
  assert.equal(getExercise(created.id), null);
});

test('overrides survive a fresh read', () => {
  installMemoryStorage();
  const first = getExercises()[0];
  saveExercisePersonal(first.id, { target: '30' });
  assert.equal(getExercise(first.id).personal.target, '30');
  assert.ok(getExercises().some(exercise => exercise.id === first.id));
});
