import test from 'node:test';
import assert from 'node:assert/strict';
import { getSmartOrder, SMART_ORDER_WEIGHTS } from '../src/logic/smart-order.js';
import { getDeckSort, setDeckSort } from '../src/data/deck-sort.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const NOW = new Date(2026, 0, 10, 12, 0, 0, 0).getTime();

function makeTask(options = {}) {
  return {
    id: options.id || 'task_1',
    name: 'Задача',
    type: 'cyclic',
    priority: 5,
    interval: { totalMinutes: 24 * 60 },
    createdAt: NOW - 30 * DAY,
    ...options
  };
}

function dailyHistory(count, lastAt) {
  return Array.from({ length: count }, (_, index) => ({
    at: lastAt - (count - 1 - index) * DAY
  }));
}

test('умный порядок включает веса важности, назревания и новых/забытых', () => {
  assert.deepEqual(SMART_ORDER_WEIGHTS, {
    importance: 0.45,
    due: 0.35,
    discovery: 0.2
  });
});

test('новая задача без истории предлагается наверху', () => {
  const task = makeTask({
    id: `task_${NOW - 2 * DAY}_new`,
    type: 'single',
    createdAt: NOW - 2 * DAY
  });
  const order = getSmartOrder(task, { now: NOW, importance: 5 });

  assert.equal(order.isNew, true);
  assert.equal(order.isForgotten, false);
  assert.equal(order.discovery, 10);
  assert.equal(order.due, 8);
  assert.ok(order.score > 5, 'новая задача должна быть выше средней');
});

test('давно не выполненная задача помечается забытой и получает бонус', () => {
  const task = makeTask({
    completionHistory: dailyHistory(5, NOW - 20 * DAY)
  });
  const order = getSmartOrder(task, { now: NOW, importance: 5 });

  assert.equal(order.isForgotten, true);
  assert.equal(order.discovery, 8);
  assert.equal(order.due, 10);
});

test('только что выполненная задача падает вниз и не застревает в цикле', () => {
  const fresh = makeTask({
    completionHistory: dailyHistory(5, NOW - 10 * 60 * 1000)
  });
  const forgotten = makeTask({
    completionHistory: dailyHistory(5, NOW - 20 * DAY)
  });

  const freshOrder = getSmartOrder(fresh, { now: NOW, importance: 5 });
  const forgottenOrder = getSmartOrder(forgotten, { now: NOW, importance: 5 });

  assert.ok(freshOrder.due < 1, 'после выполнения назревание почти нулевое');
  assert.equal(freshOrder.discovery, 0);
  assert.ok(forgottenOrder.score > freshOrder.score + 2);
});

test('задача на своём ритме выше недавней, но ниже забытой', () => {
  const recent = makeTask({ completionHistory: dailyHistory(5, NOW - 2 * HOUR) });
  const due = makeTask({ completionHistory: dailyHistory(5, NOW - DAY) });
  const forgotten = makeTask({ completionHistory: dailyHistory(5, NOW - 15 * DAY) });

  const recentOrder = getSmartOrder(recent, { now: NOW, importance: 5 });
  const dueOrder = getSmartOrder(due, { now: NOW, importance: 5 });
  const forgottenOrder = getSmartOrder(forgotten, { now: NOW, importance: 5 });

  assert.ok(dueOrder.score > recentOrder.score);
  assert.ok(forgottenOrder.score > dueOrder.score);
});

test('сортировка «Ритм» сохраняется в настройках колоды', () => {
  installMemoryStorage({});
  setDeckSort({ metric: 'smart', order: 'desc' });
  assert.deepEqual(getDeckSort(), { metric: 'smart', order: 'desc' });
});
