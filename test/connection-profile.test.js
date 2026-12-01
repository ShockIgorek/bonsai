import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectionMap,
  getConnectionTargets,
  getConnectionBonus
} from '../src/logic/connection-profile.js';
import {
  getActiveConnectionBoosts,
  getConnectionBoost,
  refreshConnectionBoosts,
  clearConnectionBoosts
} from '../src/data/connection-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';
import { logCompletion } from '../src/data/archive-store.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function morningLog(count = 3) {
  const log = [];
  for (let day = 0; day < count; day += 1) {
    const base = day * DAY;
    log.push(
      { taskId: 'bed', taskName: 'Застелить постель', completedAt: base },
      { taskId: 'teeth', taskName: 'Почистить зубы', completedAt: base + MINUTE },
      { taskId: 'water', taskName: 'Выпить воды', completedAt: base + 2 * MINUTE }
    );
  }
  return log;
}

test('repeated morning sequence creates connections', () => {
  const log = morningLog(3);
  const map = buildConnectionMap(log);

  assert.equal(getConnectionTargets(log, 'bed').length, 2);
  assert.equal(getConnectionTargets(log, 'teeth')[0].taskId, 'water');
  assert.equal(getConnectionTargets(log, 'teeth')[0].count, 3);

  const bedToTeeth = map.get('bed\u0000teeth');
  assert.equal(bedToTeeth.count, 3);
});

test('one sequence is not a repeated pattern', () => {
  const log = morningLog(1);

  assert.deepEqual(getConnectionTargets(log, 'bed'), []);
  assert.deepEqual(getConnectionTargets(log, 'teeth'), []);
});

test('connections do not jump across half a day', () => {
  const log = [
    { taskId: 'bed', taskName: 'Постель', completedAt: 0 },
    { taskId: 'teeth', taskName: 'Зубы', completedAt: 5 * HOUR },
    { taskId: 'bed', taskName: 'Постель', completedAt: DAY },
    { taskId: 'teeth', taskName: 'Зубы', completedAt: DAY + 6 * HOUR }
  ];

  assert.deepEqual(getConnectionTargets(log, 'bed'), []);
});

test('connection bonus grows with repeated pattern', () => {
  assert.equal(getConnectionBonus(2), 1.5);
  assert.equal(getConnectionBonus(3), 1.8);
  assert.equal(getConnectionBonus(6), 2.5);
  assert.equal(getConnectionBonus(100), 2.5);
});

test('after completion the next task gets a series bonus', () => {
  installMemoryStorage({ 'bonsai-log': morningLog(3) });

  const now = 3 * DAY;
  const boosts = refreshConnectionBoosts(
    { id: 'teeth', name: 'Почистить зубы' },
    morningLog(3),
    now
  );

  assert.ok(boosts.has('water'));
  const water = boosts.get('water');
  assert.equal(water.fromTaskName, 'Почистить зубы');
  assert.equal(water.count, 3);
  assert.equal(water.bonus, 1.8);
  assert.equal(water.expiresAt, now + 2 * HOUR);
  assert.equal(getConnectionBoost('water', now).bonus, 1.8);
});

test('completing a boosted task clears its own bonus', () => {
  const log = morningLog(3);
  installMemoryStorage({ 'bonsai-log': log });

  refreshConnectionBoosts({ id: 'teeth', name: 'Почистить зубы' }, log, 3 * DAY);
  assert.ok(getConnectionBoost('water', 3 * DAY));

  refreshConnectionBoosts({ id: 'water', name: 'Выпить воды' }, log, 3 * DAY + MINUTE);
  assert.equal(getConnectionBoost('water', 3 * DAY + MINUTE), null);
});

test('expired connection bonuses are removed', () => {
  installMemoryStorage({ 'bonsai-log': morningLog(3) });
  refreshConnectionBoosts(
    { id: 'teeth', name: 'Почистить зубы' },
    morningLog(3),
    3 * DAY
  );

  assert.ok(getConnectionBoost('water', 3 * DAY + HOUR));
  assert.equal(getConnectionBoost('water', 3 * DAY + 2 * HOUR + 1), null);
});

test('clearing connection boosts removes all bonuses', () => {
  installMemoryStorage({ 'bonsai-log': morningLog(3) });
  refreshConnectionBoosts(
    { id: 'teeth', name: 'Почистить зубы' },
    morningLog(3),
    3 * DAY
  );

  clearConnectionBoosts();
  assert.equal(getActiveConnectionBoosts(3 * DAY).size, 0);
});


test('logging a completion refreshes connection boosts', () => {
  installMemoryStorage({ 'bonsai-log': morningLog(3) });

  logCompletion(
    { id: 'teeth', name: 'Почистить зубы', type: 'cyclic', path: [] },
    'default'
  );

  const boost = getConnectionBoost('water');
  assert.ok(boost);
  assert.equal(boost.fromTaskName, 'Почистить зубы');
});
