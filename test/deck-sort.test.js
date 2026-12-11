import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDeckSort,
  setDeckSort,
  deckSortKey,
  DECK_SORT_DEFAULT,
  getActivityDeckSort,
  setActivityDeckSort,
  orderByMood
} from '../src/data/deck-sort.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

test('по умолчанию колода сортируется по важности', () => {
  installMemoryStorage({});
  assert.deepEqual(getDeckSort(), { metric: 'importance', order: 'desc' });
  assert.deepEqual(getDeckSort(), DECK_SORT_DEFAULT);
});

test('выбор сортировки сохраняется и читается', () => {
  const memory = installMemoryStorage({});
  const saved = setDeckSort({ metric: 'time', order: 'asc' });

  assert.deepEqual(saved, { metric: 'time', order: 'asc' });
  assert.deepEqual(getDeckSort(), { metric: 'time', order: 'asc' });
  assert.equal(
    JSON.parse(memory.storage.getItem('bonsai-deck-sort')).metric,
    'time'
  );
});

test('мусор в настройке не ломает колоду', () => {
  installMemoryStorage({ 'bonsai-deck-sort': '{"metric":"volume","order":"sideways"}' });
  assert.deepEqual(getDeckSort(), DECK_SORT_DEFAULT);

  installMemoryStorage({ 'bonsai-deck-sort': 'не json' });
  assert.deepEqual(getDeckSort(), DECK_SORT_DEFAULT);
});

test('ключ сортировки: desc — большие вперёд, asc — маленькие', () => {
  assert.equal(deckSortKey(8, 'desc'), 8);
  assert.equal(deckSortKey(8, 'asc'), 2);
  assert.equal(deckSortKey(2, 'asc'), 8);
});

test('ключ сортировки зажимается в 0..10', () => {
  assert.equal(deckSortKey(42, 'desc'), 10);
  assert.equal(deckSortKey(-5, 'asc'), 10);
  assert.equal(deckSortKey('нет числа', 'desc'), 5);
});

test('у каждого занятия своя сортировка', () => {
  installMemoryStorage({
    'bonsai-activities': [
      { id: 'clean', name: 'Уборка', type: 'routine', theme: 'bonsai', moodId: 'default' },
      { id: 'sport', name: 'Спорт', type: 'routine', theme: 'forest', moodId: 'default' }
    ]
  });

  setActivityDeckSort('clean', { metric: 'time', order: 'asc' });
  setActivityDeckSort('sport', { metric: 'difficulty', order: 'desc' });

  assert.deepEqual(
    getActivityDeckSort('clean'),
    { metric: 'time', order: 'asc' }
  );
  assert.deepEqual(
    getActivityDeckSort('sport'),
    { metric: 'difficulty', order: 'desc' }
  );
});

test('без своей настройки занятие берёт общую', () => {
  installMemoryStorage({
    'bonsai-activities': [
      { id: 'clean', name: 'Уборка', type: 'routine', theme: 'bonsai', moodId: 'default' }
    ]
  });

  setDeckSort({ metric: 'frequency', order: 'asc' });
  assert.deepEqual(
    getActivityDeckSort('clean'),
    { metric: 'frequency', order: 'asc' }
  );
});

test('сначала задачи настроения, потом остальные', () => {
  const entries = [
    { task: 'a', tagged: false },
    { task: 'b', tagged: true },
    { task: 'c', tagged: false },
    { task: 'd', tagged: true }
  ];
  const score = entry => ({ a: 10, b: 1, c: 9, d: 2 }[entry.task]);

  assert.deepEqual(
    orderByMood(entries, score).map(entry => entry.task),
    ['d', 'b', 'a', 'c']
  );
});
