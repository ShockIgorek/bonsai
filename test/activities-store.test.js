import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActivities,
  getVisibleActivities,
  getActiveActivity,
  getActivityMood,
  setActiveActivity
} from '../src/data/activities-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

function seed() {
  return installMemoryStorage({
    'bonsai-moods': [
      {
        id: 'default',
        name: 'Норма',
        theme: 'bonsai',
        priorities: { a: 7 },
        sorting: {
          weights: { importance: 0.6, time: 0.25, difficulty: 0.15 },
          directions: { importance: 1, time: -1, difficulty: -1 }
        },
        hiddenTasks: []
      }
    ]
  });
}

test('migration creates Дела and Тренировку without touching mood data', () => {
  const memory = seed();
  const activities = getActivities();

  assert.deepEqual(activities.map(item => item.id), ['dela', 'training']);
  assert.equal(activities[0].name, 'Дела');
  assert.equal(activities[0].type, 'routine');
  assert.equal(activities[1].type, 'training');
  assert.equal(activities[1].theme, 'training');
  assert.equal(getActiveActivity().id, 'dela');

  assert.equal(memory.storage.getItem('bonsai-active-mood'), 'default');
  assert.ok(memory.storage.getItem('bonsai-moods-archive'));
  assert.ok(memory.storage.getItem('bonsai-moods').includes('Норма'));
});

test('activity mood keeps default priorities and sorting', () => {
  seed();
  const activity = getActiveActivity();
  const mood = getActivityMood(activity);

  assert.equal(mood.id, 'default');
  assert.equal(mood.name, 'Дела');
  assert.equal(mood.priorities.a, 7);
  assert.equal(mood.sorting.weights.importance, 0.6);
});

test('скрытая тренировка не показывается и не выбирается', () => {
  seed();

  assert.deepEqual(getVisibleActivities().map(item => item.id), ['dela']);
  assert.equal(setActiveActivity('training'), null);
  assert.equal(getActiveActivity().id, 'dela');
  assert.equal(setActiveActivity('dela').id, 'dela');
  assert.equal(getActiveActivity().id, 'dela');
});


test('existing activities get the training theme upgrade once', () => {
  installMemoryStorage({
    'bonsai-moods': [{ id: 'default', name: 'Норма', theme: 'bonsai', priorities: {}, sorting: {}, hiddenTasks: [] }],
    'bonsai-activities': [
      { id: 'dela', name: 'Дела', type: 'routine', theme: 'bonsai', moodId: 'default' },
      { id: 'training', name: 'Тренировка', type: 'training', theme: 'bonsai', moodId: null }
    ]
  });

  const activities = getActivities();
  assert.equal(activities[1].theme, 'training');
  assert.equal(activities[0].theme, 'bonsai');
});


test('переключение на скрытую тренировку не меняет тему', () => {
  seed();

  setActiveActivity('dela');
  assert.equal(localStorage.getItem('bonsai-theme'), 'bonsai');
  assert.equal(setActiveActivity('training'), null);
  assert.equal(localStorage.getItem('bonsai-theme'), 'bonsai');
});
