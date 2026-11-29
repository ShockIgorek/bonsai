import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMoods,
  hideTaskForMood,
  isTaskHiddenForMood
} from '../src/data/moods-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

function seedMoods() {
  return installMemoryStorage({
    'bonsai-moods': [
      {
        id: 'default',
        name: 'Норма',
        theme: 'bonsai',
        hiddenTasks: ['task-1']
      },
      {
        id: 'tired',
        name: 'Устал',
        theme: 'bonsai',
        hiddenTasks: ['task-1']
      }
    ]
  });
}

test('normal mood always shows every task', () => {
  seedMoods();

  assert.equal(isTaskHiddenForMood('default', 'task-1'), false);
  assert.equal(isTaskHiddenForMood('default', 'task-unknown'), false);
});

test('normal mood cannot hide a task', () => {
  seedMoods();

  hideTaskForMood('default', 'task-2');

  const normal = getMoods().find(mood => mood.id === 'default');
  assert.deepEqual(normal.hiddenTasks, ['task-1']);
});

test('other moods keep hiding tasks individually', () => {
  seedMoods();

  assert.equal(isTaskHiddenForMood('tired', 'task-1'), true);
  assert.equal(isTaskHiddenForMood('tired', 'task-2'), false);

  hideTaskForMood('tired', 'task-2');
  assert.equal(isTaskHiddenForMood('tired', 'task-2'), true);
});
