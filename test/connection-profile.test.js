import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectionGraph,
  buildConnectionActivation,
  getConnectionsForTask,
  getConnectionTargets,
  getConnectionMultiplier,
  decayConnectionActivation,
  pickConnectionLinks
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

test('repeated morning sequence creates a connection graph', () => {
  const graph = buildConnectionGraph(morningLog(3), { now: 3 * DAY });
  const connections = getConnectionsForTask(graph, 'teeth');

  assert.equal(connections.targets[0].toTaskId, 'water');
  assert.equal(connections.targets[0].observations, 3);
  assert.ok(connections.targets[0].strength > 0);
  assert.ok(connections.targets[0].multiplier > 1);
  assert.ok(getConnectionsForTask(graph, 'bed').targets.length >= 1);
});

test('one observation already gives a weak connection', () => {
  const graph = buildConnectionGraph(morningLog(1), { now: DAY });
  const targets = getConnectionTargets(morningLog(1), 'bed', { now: DAY });

  assert.ok(targets.length >= 1);
  assert.ok(targets[0].strength > 0);
  assert.ok(targets[0].multiplier > 1);
  assert.ok(graph.edges.size >= 1);
});

test('a three-hour interruption does not break the connection', () => {
  const log = [
    { taskId: 'dishes', taskName: 'Помыть посуду', completedAt: 0 },
    { taskId: 'table', taskName: 'Протереть стол', completedAt: 3 * HOUR },
    { taskId: 'dishes', taskName: 'Помыть посуду', completedAt: DAY },
    { taskId: 'table', taskName: 'Протереть стол', completedAt: DAY + 3 * HOUR }
  ];
  const targets = getConnectionTargets(log, 'dishes', { now: 2 * DAY });

  assert.equal(targets.length, 1);
  assert.equal(targets[0].toTaskId, 'table');
  assert.ok(targets[0].strength > 0.03);
});

test('a long gap weakens but does not cut the connection', () => {
  const pairLog = (gapMinutes) => [
    { taskId: 'a', taskName: 'A', completedAt: 0 },
    { taskId: 'b', taskName: 'B', completedAt: gapMinutes * MINUTE },
    { taskId: 'a', taskName: 'A', completedAt: DAY },
    { taskId: 'b', taskName: 'B', completedAt: DAY + gapMinutes * MINUTE }
  ];

  const near = buildConnectionGraph(pairLog(1), { now: 2 * DAY });
  const far = buildConnectionGraph(pairLog(4 * 60), { now: 2 * DAY });

  const nearEdge = near.bySource.get('a')[0];
  const farEdge = far.bySource.get('a')[0];

  assert.ok(farEdge.strength > 0);
  assert.ok(farEdge.strength < nearEdge.strength);
});

test('connection activates a second-order task weaker than the direct one', () => {
  const log = morningLog(3);
  const graph = buildConnectionGraph(log, { now: 3 * DAY, lookback: 1 });
  const activation = buildConnectionActivation(log, 'bed', {
    graph,
    now: 3 * DAY
  });

  const teeth = activation.get('teeth');
  const water = activation.get('water');

  assert.ok(teeth);
  assert.ok(water);
  assert.equal(teeth.direct, true);
  assert.equal(water.direct, false);
  assert.equal(water.viaTaskName, 'Почистить зубы');
  assert.ok(water.activation < teeth.activation);
});

test('connection strength becomes a multiplier, not an additive bonus', () => {
  assert.equal(getConnectionMultiplier(0), 1);
  assert.equal(getConnectionMultiplier(0.5), 1.5);
  assert.equal(getConnectionMultiplier(1), 2);
});

test('connection boost decays smoothly instead of stopping at two hours', () => {
  assert.equal(decayConnectionActivation(1, 0), 1);
  assert.equal(decayConnectionActivation(1, 3 * HOUR), 0.5);
  assert.equal(decayConnectionActivation(1, 6 * HOUR), 0.25);
});

test('after completion the linked task gets a multiplier', () => {
  const log = morningLog(3);
  installMemoryStorage({ 'bonsai-log': log });

  const now = 3 * DAY;
  const boosts = refreshConnectionBoosts(
    { id: 'teeth', name: 'Почистить зубы' },
    log,
    now
  );

  assert.ok(boosts.has('water'));
  const water = boosts.get('water');
  assert.equal(water.fromTaskName, 'Почистить зубы');
  assert.ok(water.multiplier > 1);
  assert.equal(getConnectionBoost('water', now).multiplier, water.multiplier);
});

test('the connection multiplier weakens over time', () => {
  const log = morningLog(3);
  installMemoryStorage({ 'bonsai-log': log });

  const now = 3 * DAY;
  refreshConnectionBoosts({ id: 'teeth', name: 'Почистить зубы' }, log, now);
  const fresh = getConnectionBoost('water', now);
  const later = getConnectionBoost('water', now + 3 * HOUR);

  assert.ok(later.multiplier < fresh.multiplier);
  assert.equal(getConnectionBoost('water', now + DAY), null);
});

test('completing a boosted task clears its own multiplier', () => {
  const log = morningLog(3);
  installMemoryStorage({ 'bonsai-log': log });

  refreshConnectionBoosts({ id: 'teeth', name: 'Почистить зубы' }, log, 3 * DAY);
  assert.ok(getConnectionBoost('water', 3 * DAY));

  refreshConnectionBoosts({ id: 'water', name: 'Выпить воды' }, log, 3 * DAY + MINUTE);
  assert.equal(getConnectionBoost('water', 3 * DAY + MINUTE), null);
});

test('clearing connection boosts removes all multipliers', () => {
  installMemoryStorage({ 'bonsai-log': morningLog(3) });
  refreshConnectionBoosts(
    { id: 'teeth', name: 'Почистить зубы' },
    morningLog(3),
    3 * DAY
  );

  clearConnectionBoosts();
  assert.equal(getActiveConnectionBoosts(3 * DAY).size, 0);
});

test('logging a completion refreshes connection multipliers', () => {
  const now = Date.now();
  const log = [];
  for (let index = 0; index < 3; index += 1) {
    const base = now - (3 - index) * HOUR;
    log.push(
      { taskId: 'bed', taskName: 'Застелить постель', completedAt: base },
      { taskId: 'teeth', taskName: 'Почистить зубы', completedAt: base + MINUTE },
      { taskId: 'water', taskName: 'Выпить воды', completedAt: base + 2 * MINUTE }
    );
  }
  installMemoryStorage({ 'bonsai-log': log });

  logCompletion(
    { id: 'teeth', name: 'Почистить зубы', type: 'cyclic', path: [] },
    'default'
  );

  const boost = getConnectionBoost('water');
  assert.ok(boost);
  assert.equal(boost.fromTaskName, 'Почистить зубы');
  assert.ok(boost.multiplier > 1);
});


test('quick links use only tasks that are currently in the deck', () => {
  const connections = {
    targets: [
      { toTaskId: 'teeth', toTaskName: 'Почистить зубы', multiplier: 1.4, observations: 6 },
      { toTaskId: 'hidden', toTaskName: 'Скрытая', multiplier: 1.3, observations: 4 },
      { toTaskId: 'water', toTaskName: 'Выпить воды', multiplier: 1.2, observations: 3 }
    ],
    sources: [
      { fromTaskId: 'bed', fromTaskName: 'Застелить постель', multiplier: 1.5, observations: 7 },
      { fromTaskId: 'current', fromTaskName: 'Текущая', multiplier: 1.2, observations: 2 }
    ]
  };

  const next = pickConnectionLinks(
    connections,
    ['teeth', 'water', 'current'],
    'current',
    'next',
    2
  );
  const prev = pickConnectionLinks(
    connections,
    ['bed', 'current'],
    'current',
    'prev',
    2
  );

  assert.deepEqual(next.map(item => item.taskId), ['teeth', 'water']);
  assert.deepEqual(prev.map(item => item.taskId), ['bed']);
});
