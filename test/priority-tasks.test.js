import test from 'node:test';
import assert from 'node:assert/strict';
import { getMoodTasks } from '../src/logic/priority-tasks.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

function seed() {
  return installMemoryStorage({
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [
        {
          id: 'folder',
          name: 'Дом',
          children: [
            {
              id: 'measured',
              name: 'С замером',
              type: 'cyclic',
              duration: { estimated: 30, actual: null },
              timeScore: 1.25,
              difficulty: 3,
              completionHistory: [{ at: 1, actualMinutes: 25, difficulty: 7 }]
            },
            {
              id: 'subjective',
              name: 'Без замера',
              type: 'single',
              duration: { estimated: 20, actual: null, calibrated: true },
              timeScore: 0.8,
              sortTimeScore: 2,
              difficulty: 4,
              difficultyCalibrated: true
            },
            {
              id: 'water',
              name: 'Вода',
              type: 'cyclic',
              quota: { count: 5, period: 'day' },
              difficulty: 2
            }
          ]
        }
      ]
    },
    'bonsai-moods': [
      {
        id: 'default',
        name: 'Норма',
        priorities: { measured: 8, subjective: 5 },
        hiddenTasks: []
      },
      {
        id: 'tired',
        name: 'Устал',
        priorities: {},
        hiddenTasks: ['folder']
      }
    ]
  });
}

test('mood tasks expose actual/subjective time and difficulty', () => {
  seed();

  const { tasks } = getMoodTasks('default');
  const measured = tasks.find(task => task.id === 'measured');
  const subjective = tasks.find(task => task.id === 'subjective');

  assert.equal(measured.timeIsActual, true);
  assert.equal(measured.timeMinutes, 25);
  assert.equal(measured.difficultyIsActual, true);
  assert.equal(measured.difficulty, 5);
  assert.equal(measured.anchors.time, true);
  assert.equal(measured.anchors.difficulty, true);
  assert.equal(measured.priority, 8);
  assert.equal(measured.parentName, 'Дом');
  assert.equal(measured.parentIsRoot, false);
  assert.deepEqual(measured.pathArray, ['Мои задачи', 'Дом', 'С замером']);

  const water = tasks.find(task => task.id === 'water');
  assert.equal(water.timeEligible, false);
  assert.equal(water.timeMinutes, null);
  assert.equal(water.timeScore, null);
  assert.equal(water.anchors.time, false);

  assert.equal(subjective.timeIsActual, false);
  assert.equal(subjective.timeMinutes, 20);
  assert.equal(subjective.timeCalibrated, true);
  assert.equal(subjective.difficultyIsActual, false);
  assert.equal(subjective.difficulty, 4);
  assert.equal(subjective.difficultyCalibrated, true);
  assert.equal(subjective.anchors.time, false);
  assert.equal(subjective.priority, 5);
});

test('hidden folder removes its children from calibration', () => {
  seed();

  const { tasks } = getMoodTasks('tired');

  assert.equal(tasks.length, 0);
});

test('ten objective completions make a clock anchor with median time', () => {
  const day = new Date(2026, 0, 1);
  const history = Array.from({ length: 10 }, (_, index) => ({
    at: new Date(day.getFullYear(), day.getMonth(), day.getDate() + index, 9, 30).getTime(),
    difficulty: 5
  }));

  installMemoryStorage({
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [{
        id: 'clocked',
        name: 'Утренняя',
        type: 'cyclic',
        duration: { estimated: 10, actual: null },
        difficulty: 5,
        interval: { totalMinutes: 1440 },
        completionHistory: history
      }]
    },
    'bonsai-moods': [{ id: 'default', name: 'Норма', priorities: {}, hiddenTasks: [] }]
  });

  const { tasks } = getMoodTasks('default');
  const task = tasks.find(item => item.id === 'clocked');

  assert.equal(task.clockAnchor, true);
  assert.equal(task.clockCount, 10);
  assert.equal(task.clockMinutes, 9 * 60 + 30);
  assert.equal(task.anchors.clock, true);
});
