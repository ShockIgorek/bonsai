import test from 'node:test';
import assert from 'node:assert/strict';
import { getCompletionStats, getCompletionCounts } from '../src/logic/task-stats.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

function event(type, at, id = '') {
  return { at, type, id, mode: 'tinder', reason: '', moodId: 'default' };
}

test('процент выполнения считается по дням', () => {
  installMemoryStorage({
    'bonsai-activity-log': [
      event('complete', NOW - 2 * DAY, 'a'),
      event('complete', NOW - DAY, 'b'),
      event('complete', NOW - 2 * 60 * 60 * 1000, 'c'),
      event('complete', NOW - 60 * 60 * 1000, 'd'),
      event('skip', NOW - 30 * 60 * 1000, 'e')
    ]
  });

  const stats = getCompletionStats({ now: NOW, days: 3 });

  assert.equal(stats.days, 3);
  assert.equal(stats.completed, 4);
  assert.equal(stats.skipped, 1);
  assert.equal(stats.total, 5);
  assert.equal(stats.percent, 80);

  assert.equal(stats.series.length, 3);
  assert.equal(stats.series[0].percent, 100);
  assert.equal(stats.series[1].percent, 100);
  assert.equal(stats.series[2].percent, 67);
});

test('пустой лог не ломает статистику', () => {
  installMemoryStorage();

  const stats = getCompletionStats({ now: NOW, days: 7 });

  assert.equal(stats.total, 0);
  assert.equal(stats.percent, null);
  assert.equal(stats.series.length, 7);
  assert.ok(stats.series.every(day => day.percent === null));
});

test('количество выполнений считается по задачам за период', () => {
  installMemoryStorage({
    'bonsai-log': [
      { taskId: 'a', taskName: 'Зубы', completedAt: NOW - DAY },
      { taskId: 'a', taskName: 'Зубы', completedAt: NOW - 2 * DAY },
      { taskId: 'a', taskName: 'Зубы', completedAt: NOW - 3 * DAY },
      { taskId: 'b', taskName: 'Вода', completedAt: NOW - DAY },
      { taskId: 'b', taskName: 'Вода', completedAt: NOW - 20 * DAY },
      { taskId: 'c', taskName: 'Уборка', completedAt: NOW - 40 * DAY }
    ]
  });

  const week = getCompletionCounts({ now: NOW, days: 7 });
  assert.equal(week.total, 4);
  assert.equal(week.tasks.length, 2);
  assert.deepEqual(week.tasks.map(item => [item.name, item.count]), [
    ['Зубы', 3],
    ['Вода', 1]
  ]);
});

test('без выполнений список пуст', () => {
  installMemoryStorage();
  const result = getCompletionCounts({ now: NOW, days: 7 });
  assert.equal(result.total, 0);
  assert.deepEqual(result.tasks, []);
});
