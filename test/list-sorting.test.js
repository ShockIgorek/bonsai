import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNavIndex } from '../src/store.js';
import {
  SORT_OPTIONS,
  sortTasks,
  buildGroups,
  buildFolderTree,
  getMetricValue,
  formatAverage
} from '../src/logic/list-sorting.js';

const priorities = {
  work1: 9,
  work2: 3,
  home1: 7,
  home2: 8,
  root1: 10,
  water: 5
};

const resolver = { resolve: id => priorities[id] || 0 };

function makeTree() {
  return {
    id: 'root',
    name: 'Корень',
    children: [
      {
        id: 'work',
        name: 'Работа',
        children: [
          {
            id: 'work1',
            name: 'Отчёт',
            type: 'cyclic',
            duration: { estimated: 10, actual: null },
            difficulty: 5,
            interval: { totalMinutes: 60 }
          },
          {
            id: 'work2',
            name: 'Письмо',
            type: 'single',
            duration: { estimated: 30, actual: null },
            difficulty: 2,
            deadline: '2026-12-31'
          }
        ]
      },
      {
        id: 'home',
        name: 'Дом',
        children: [
          {
            id: 'home1',
            name: 'Посуда',
            type: 'cyclic',
            duration: { estimated: 20, actual: null },
            difficulty: 7,
            interval: { totalMinutes: 1440 }
          },
          {
            id: 'home2',
            name: 'Пыль',
            type: 'single',
            duration: { estimated: 15, actual: null },
            difficulty: 9,
            deadline: '2026-12-01'
          }
        ]
      },
      {
        id: 'root1',
        name: 'Корневая',
        type: 'cyclic',
        duration: { estimated: 5, actual: null },
        difficulty: 1,
        interval: { totalMinutes: 30 }
      },
      {
        id: 'water',
        name: 'Вода',
        type: 'cyclic',
        quota: { count: 5, period: 'day' },
        difficulty: 2
      }
    ]
  };
}

function navAndTasks() {
  const tree = makeTree();
  const nav = buildNavIndex(tree);
  const tasks = Array.from(nav.byId.values())
    .filter(node => node.isLeaf && node.id !== nav.rootId)
    .map(node => ({ ...node, priority: resolver.resolve(node.id) }));
  return { nav, tasks };
}

function option(id) {
  return SORT_OPTIONS.find(item => item.id === id);
}

test('importance sorting puts the most important first', () => {
  const { tasks } = navAndTasks();
  const sorted = sortTasks(tasks, option('importance-desc'), resolver);
  assert.deepEqual(
    sorted.map(task => task.id),
    ['root1', 'work1', 'home2', 'home1', 'water', 'work2']
  );
});

test('time sorting ignores quota tasks and puts them last', () => {
  const { tasks } = navAndTasks();
  const sorted = sortTasks(tasks, option('time-asc'), resolver);
  assert.equal(sorted[0].id, 'root1');
  assert.equal(sorted[sorted.length - 1].id, 'water');
});

test('interval sorting uses interval length', () => {
  const { tasks } = navAndTasks();
  const sorted = sortTasks(tasks, option('interval-asc'), resolver);
  assert.equal(sorted[0].id, 'root1');
  assert.equal(sorted[1].id, 'work1');
  assert.equal(sorted[2].id, 'home1');
  assert.equal(sorted[3].id, 'water');
  assert.ok(['work2', 'home2'].includes(sorted[sorted.length - 1].id));
});

test('deadline sorting puts tasks without deadline last', () => {
  const { tasks } = navAndTasks();
  const sorted = sortTasks(tasks, option('deadline-asc'), resolver);
  assert.equal(sorted[0].id, 'home2');
  assert.equal(sorted[1].id, 'work2');
  assert.ok(['root1', 'work1', 'home1', 'water'].includes(sorted[sorted.length - 1].id));
});

test('folder grouping sorts folders by their average', () => {
  const { nav, tasks } = navAndTasks();
  const groups = buildGroups(tasks, option('importance-desc'), resolver, nav);

  assert.deepEqual(
    groups.map(group => group.name),
    ['Без папки', 'Дом', 'Работа']
  );
  assert.equal(groups[0].average, 7.5);
  assert.equal(groups[1].average, 7.5);
  assert.equal(groups[2].average, 6);
  assert.deepEqual(groups[1].tasks.map(task => task.id), ['home2', 'home1']);
});

test('folder grouping works for interval sorting', () => {
  const { nav, tasks } = navAndTasks();
  const groups = buildGroups(tasks, option('interval-asc'), resolver, nav);
  assert.equal(groups[0].name, 'Работа');
  assert.equal(groups[1].name, 'Без папки');
  assert.equal(groups[2].name, 'Дом');
});

test('folder tree keeps full nested structure', () => {
  const tree = {
    id: 'root',
    name: 'Мои задачи',
    children: [
      {
        id: 'work',
        name: 'Работа',
        children: [
          { id: 'work1', name: 'Отчёт', type: 'single', difficulty: 9 },
          {
            id: 'projects',
            name: 'Проекты',
            children: [
              { id: 'project1', name: 'Сайт', type: 'single', difficulty: 7 },
              { id: 'project2', name: 'Бот', type: 'single', difficulty: 5 }
            ]
          }
        ]
      },
      { id: 'home', name: 'Дом', children: [
        { id: 'home1', name: 'Посуда', type: 'single', difficulty: 3 }
      ] }
    ]
  };

  const nav = buildNavIndex(tree);
  const tasks = Array.from(nav.byId.values())
    .filter(node => node.isLeaf && node.id !== nav.rootId)
    .map(node => ({ ...node }));

  const localResolver = {
    resolve: id => ({ work1: 9, project1: 7, project2: 5, home1: 3 }[id] || 0)
  };
  const result = buildFolderTree(tasks, option('importance-desc'), localResolver, nav);

  assert.deepEqual(result.folders.map(folder => folder.name), ['Работа', 'Дом']);
  const work = result.folders[0];
  assert.deepEqual(work.tasks.map(task => task.id), ['work1']);
  assert.deepEqual(work.children.map(folder => folder.name), ['Проекты']);
  assert.deepEqual(work.children[0].tasks.map(task => task.id), ['project1', 'project2']);
});

test('name sorting is alphabetical and can reverse', () => {
  const { tasks } = navAndTasks();
  const asc = sortTasks(tasks, option('name-asc'), resolver);
  const desc = sortTasks(tasks, option('name-desc'), resolver);
  assert.deepEqual(asc.map(task => task.name), [...asc.map(task => task.name)].sort((a, b) => a.localeCompare(b, 'ru')));
  assert.equal(desc[0].name, asc[asc.length - 1].name);
});

test('metric values expose missing time for quota', () => {
  const { tasks } = navAndTasks();
  const water = tasks.find(task => task.id === 'water');
  assert.equal(getMetricValue(water, 'time', resolver), null);
  assert.equal(getMetricValue(water, 'importance', resolver), 5);
});

test('average formatting is human readable', () => {
  assert.equal(formatAverage(7.5, 'importance'), '7.5');
  assert.equal(formatAverage(90, 'time'), '1ч 30м');
  assert.equal(formatAverage(90, 'interval'), '1 ч 30 мин');
});
