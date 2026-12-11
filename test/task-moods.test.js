import test from 'node:test';
import assert from 'node:assert/strict';
import { getTaskMoodIds, setTaskMoodIds, findTaskById } from '../src/data/task-moods.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

const KEY = 'bonsai-tasks-tree';

function tree() {
  return {
    id: 'root',
    name: 'Корень',
    children: [
      {
        id: 'task_a',
        name: 'Чистить зубы',
        children: [],
        moods: ['morning']
      },
      {
        id: 'folder',
        name: 'Дом',
        children: [
          { id: 'task_b', name: 'Пылесос', children: [] }
        ]
      }
    ]
  };
}

test('метки читаются у задачи, у папки их нет', () => {
  assert.deepEqual(getTaskMoodIds({ moods: ['a', 'b'] }), ['a', 'b']);
  assert.deepEqual(getTaskMoodIds({}), []);
  assert.deepEqual(getTaskMoodIds(null), []);
  assert.deepEqual(getTaskMoodIds({ moods: ['a', 5, '', null] }), ['a']);
});

test('метки сохраняются в дерево и дубли убираются', () => {
  const memory = installMemoryStorage({ [KEY]: tree() });

  const saved = setTaskMoodIds('task_b', ['home', 'home', 'evening']);

  assert.deepEqual(saved, ['home', 'evening']);
  const stored = JSON.parse(memory.storage.getItem(KEY));
  const node = stored.children[1].children[0];
  assert.deepEqual(node.moods, ['home', 'evening']);
});

test('задача находится на любой глубине', () => {
  installMemoryStorage({ [KEY]: tree() });

  assert.equal(findTaskById('task_b').name, 'Пылесос');
  assert.equal(findTaskById('нет такой'), null);
});

test('пустой список снимает все метки', () => {
  const memory = installMemoryStorage({ [KEY]: tree() });

  setTaskMoodIds('task_a', []);
  const stored = JSON.parse(memory.storage.getItem(KEY));
  assert.deepEqual(stored.children[0].moods, []);
});
