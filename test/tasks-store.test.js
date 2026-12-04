import test from 'node:test';
import assert from 'node:assert/strict';
import { getTasksTree } from '../src/data/tasks-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

test('legacy leaf with interval becomes cyclic', () => {
  const memory = installMemoryStorage({
    'bonsai-tasks-tree': {
      name: 'Корень',
      children: [
        {
          id: 'legacy-cyclic',
          name: 'Старая циклическая',
          interval: { totalMinutes: 60 }
        },
        {
          id: 'legacy-single',
          name: 'Старая одноразовая',
          deadline: '2026-12-31'
        }
      ]
    }
  });

  const tree = getTasksTree();
  const [cyclic, single] = tree.children;

  assert.equal(cyclic.type, 'cyclic');
  assert.equal(single.type, 'single');

  const saved = JSON.parse(memory.storage.getItem('bonsai-tasks-tree'));
  assert.equal(saved.children[0].type, 'cyclic');
  assert.equal(saved.children[1].type, 'single');
});

test('folder does not receive a task type', () => {
  const memory = installMemoryStorage({
    'bonsai-tasks-tree': {
      name: 'Корень',
      children: [
        {
          id: 'folder',
          name: 'Папка',
          children: [
            { id: 'child', name: 'Дочерняя', interval: { totalMinutes: 30 } }
          ]
        }
      ]
    }
  });

  const tree = getTasksTree();
  assert.equal(tree.children[0].type, undefined);
  assert.equal(tree.children[0].children[0].type, 'cyclic');

  const saved = JSON.parse(memory.storage.getItem('bonsai-tasks-tree'));
  assert.equal(saved.children[0].type, undefined);
});

test('fresh storage starts with an empty tree, not demo tasks', () => {
  const memory = installMemoryStorage();

  const tree = getTasksTree();

  assert.equal(tree.name, 'Мои задачи');
  assert.deepEqual(tree.children, []);
  assert.ok(memory.storage.getItem('bonsai-tasks-tree'));
});

test('legacy demo root name becomes "Мои задачи"', () => {
  installMemoryStorage({
    'bonsai-tasks-tree': {
      name: 'проживем как нибудь',
      children: []
    }
  });

  const tree = getTasksTree();
  assert.equal(tree.name, 'Мои задачи');
});

test('старая квота переводится в интервал', () => {
  const memory = installMemoryStorage({
    'bonsai-tasks-tree': {
      name: 'Корень',
      children: [
        {
          id: 'water',
          name: 'Вода',
          type: 'cyclic',
          quota: { count: 5, period: 'day', minGap: { mode: 'time', value: 120 } }
        }
      ]
    }
  });

  const tree = getTasksTree();
  const task = tree.children[0];

  assert.equal(task.quota, undefined);
  assert.equal(task.type, 'cyclic');
  assert.equal(task.interval.totalMinutes, 288);
  assert.equal(task.duration.estimated, 20);
  assert.equal(task.timeScore, 0.8);

  const saved = JSON.parse(memory.storage.getItem('bonsai-tasks-tree'));
  assert.equal(saved.children[0].quota, undefined);
  assert.equal(saved.children[0].interval.totalMinutes, 288);
});
