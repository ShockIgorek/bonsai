import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendActivity,
  getActivityHistogram,
  getActivityLog,
  clearActivityLog
} from '../src/data/activity-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

test('activity log keeps events and deduplicates identical actions', () => {
  installMemoryStorage();
  const now = Date.now();

  appendActivity('open', {}, now);
  appendActivity('task-view', { id: 'a' }, now + 1000);
  appendActivity('task-view', { id: 'a' }, now + 2000);
  appendActivity('complete', { id: 'a' }, now + 3000);

  const log = getActivityLog({ now: now + 4000 });
  assert.deepEqual(log.map(event => event.type), ['open', 'task-view', 'complete']);
});

test('activity histogram groups events into five-minute buckets', () => {
  installMemoryStorage();
  const day = new Date(2026, 0, 5);
  const first = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 10, 2).getTime();
  const second = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 10, 7).getTime();

  appendActivity('open', {}, first);
  appendActivity('open', {}, second);

  const histogram = getActivityHistogram({ now: second + 1000, days: 30, bucketMinutes: 5 });
  assert.equal(histogram[Math.floor((10 * 60 + 2) / 5)], 1);
  assert.equal(histogram[Math.floor((10 * 60 + 7) / 5)], 1);
});

test('old activity is removed and log can be cleared', () => {
  const old = Date.now() - 100 * 24 * 60 * 60 * 1000;
  installMemoryStorage({
    'bonsai-activity-log': JSON.stringify([
      { at: old, type: 'open', id: '', mode: '', moodId: '' },
      { at: Date.now(), type: 'complete', id: 'a', mode: '', moodId: '' }
    ])
  });

  const log = getActivityLog();
  assert.equal(log.length, 1);
  assert.equal(log[0].type, 'complete');

  clearActivityLog();
  assert.deepEqual(getActivityLog(), []);
});
