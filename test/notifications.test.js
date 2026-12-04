import test from 'node:test';
import assert from 'node:assert/strict';
import { getRecoveredTasks } from '../src/logic/notifications.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

const NOW = new Date(2026, 5, 1, 12, 0, 0).getTime();
const H = 60 * 60 * 1000;

function seed() {
  installMemoryStorage({
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [
        {
          id: 'cycled',
          name: 'Полить цветы',
          type: 'cyclic',
          interval: { totalMinutes: 60 },
          completionHistory: [{ at: NOW - 2 * H }]
        },
        {
          id: 'fresh',
          name: 'Свежая',
          type: 'cyclic',
          interval: { totalMinutes: 60 },
          completionHistory: [{ at: NOW - 10 * 60 * 1000 }]
        },
        {
          id: 'deferred',
          name: 'Отложенная',
          type: 'single',
          deadline: '2026-06-10'
        },
        {
          id: 'taskdefer',
          name: 'Ждёт N задач',
          type: 'single'
        }
      ]
    },
    'bonsai-deferrals': {
      deferred: {
        taskId: 'deferred',
        mode: 'time',
        timeKind: 'custom',
        createdAt: NOW - 2 * H,
        until: NOW - 30 * 60 * 1000,
        minutes: 90,
        reason: 'not_now'
      },
      taskdefer: {
        taskId: 'taskdefer',
        mode: 'tasks',
        createdAt: NOW - 2 * H,
        baseCompletions: 0,
        targetTasks: 3,
        reason: 'not_now'
      }
    },
    'bonsai-completion-count': '0'
  });
}

test('сводка находит задачи, восстановившиеся во время отсутствия', () => {
  seed();

  const recovered = getRecoveredTasks(NOW - 3 * H, NOW);

  assert.deepEqual(
    recovered.map(task => task.id).sort(),
    ['cycled', 'deferred']
  );

  const cycled = recovered.find(task => task.id === 'cycled');
  assert.equal(cycled.kind, 'interval');
  assert.equal(cycled.at, NOW - H);

  const deferred = recovered.find(task => task.id === 'deferred');
  assert.equal(deferred.kind, 'deferral');
  assert.equal(deferred.at, NOW - 30 * 60 * 1000);
});

test('сводка не берёт задачи, которые ещё недоступны', () => {
  seed();

  const recovered = getRecoveredTasks(NOW - 3 * H, NOW);
  assert.ok(!recovered.some(task => task.id === 'fresh'));
  assert.ok(!recovered.some(task => task.id === 'taskdefer'));
});

test('сводка не берёт восстановление до последнего открытия', () => {
  seed();

  const recovered = getRecoveredTasks(NOW - 20 * 60 * 1000, NOW);
  assert.deepEqual(recovered.map(task => task.id), []);
});

test('сводка не падает на пустом дереве', () => {
  installMemoryStorage();

  assert.deepEqual(getRecoveredTasks(NOW - 3 * H, NOW), []);
});
