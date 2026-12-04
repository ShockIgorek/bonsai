import test from 'node:test';
import assert from 'node:assert/strict';
import { insertTaskIntoFolder } from '../src/data/task-tree-utils.js';

function tree() {
  return {
    id: 'root',
    name: 'Мои задачи',
    children: [
      {
        id: 'music-1',
        name: 'Музыка',
        children: []
      },
      {
        id: 'music-2',
        name: 'Музыка',
        children: []
      }
    ]
  };
}

test('вставка по id не путает одноимённые папки', () => {
  const root = tree();
  const task = { id: 'album', name: 'Записать альбом' };

  const added = insertTaskIntoFolder(root, { id: 'music-2', name: 'Музыка' }, task);

  assert.equal(added, true);
  assert.equal(root.children[0].children.length, 0);
  assert.deepEqual(root.children[1].children, [task]);
});

test('вставка в корень кладёт задачу на верхний уровень', () => {
  const root = tree();
  const task = { id: 'new', name: 'Новая задача' };

  const added = insertTaskIntoFolder(root, { name: 'Мои задачи', isRoot: true }, task);

  assert.equal(added, true);
  assert.equal(root.children.at(-1), task);
});

test('старый способ по имени продолжает работать', () => {
  const root = tree();
  const task = { id: 'new', name: 'Новая задача' };

  const added = insertTaskIntoFolder(root, 'Музыка', task);

  assert.equal(added, true);
  assert.deepEqual(root.children[0].children, [task]);
});

test('неизвестная папка возвращает false и не теряет задачу молча', () => {
  const root = tree();
  const added = insertTaskIntoFolder(root, { id: 'missing', name: 'Нет такой' }, { id: 'x' });

  assert.equal(added, false);
  assert.equal(root.children[0].children.length, 0);
  assert.equal(root.children[1].children.length, 0);
});
