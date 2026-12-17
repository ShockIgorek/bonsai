import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pickPair,
  applyResult,
  normalizePriority,
  tournamentProgress,
  gamesOf,
  winsOf
} from '../src/logic/importance-tournament.js';

function makeTasks(count = 8) {
  return Array.from({ length: count }, (_, index) => ({
    id: `t${index + 1}`,
    priority: 5,
    wins: 0,
    games: 0
  }));
}

test('пара собирается из карточек с наименьшим числом игр', () => {
  const tasks = [
    { id: 'a', games: 2 },
    { id: 'b', games: 0 },
    { id: 'c', games: 1 },
    { id: 'd', games: 0 }
  ];

  const pair = pickPair(tasks, () => 0);
  assert.deepEqual(pair.slice().sort(), ['b', 'd']);
});

test('если карточка с минимумом одна — вторая берётся из следующего уровня', () => {
  const tasks = [
    { id: 'a', games: 3 },
    { id: 'b', games: 1 },
    { id: 'c', games: 2 },
    { id: 'd', games: 2 }
  ];

  const pair = pickPair(tasks, () => 0);
  assert.equal(pair[0], 'b');
  assert.ok(['c', 'd'].includes(pair[1]));
});

test('пары случайны внутри уровня', () => {
  const tasks = makeTasks(4);
  const values = [0.1, 0.9];
  let calls = 0;
  const rng = () => values[calls++ % values.length];

  const pair = pickPair(tasks, rng);
  assert.equal(new Set(pair).size, 2);
});

test('меньше двух карточек — пары нет', () => {
  assert.equal(pickPair([{ id: 'a', games: 0 }]), null);
  assert.equal(pickPair([]), null);
});

test('победа даёт очко, поражение очков не отнимает, обе карточки получают игру', () => {
  const tasks = makeTasks(3);
  const next = applyResult(tasks, 't1', 't2', 'a');

  const a = next.find(task => task.id === 't1');
  const b = next.find(task => task.id === 't2');
  const c = next.find(task => task.id === 't3');

  assert.equal(winsOf(a), 1);
  assert.equal(gamesOf(a), 1);
  assert.equal(winsOf(b), 0);
  assert.equal(gamesOf(b), 1);
  assert.equal(gamesOf(c), 0);
  assert.equal(winsOf(c), 0);
});

test('ничья даёт игру обоим, но не даёт очков', () => {
  const next = applyResult(makeTasks(2), 't1', 't2', 'draw');
  assert.equal(winsOf(next[0]), 0);
  assert.equal(winsOf(next[1]), 0);
  assert.equal(gamesOf(next[0]), 1);
  assert.equal(gamesOf(next[1]), 1);
});

test('важность нормализуется в 0..10 по набранным очкам', () => {
  let tasks = makeTasks(3);
  tasks = applyResult(tasks, 't1', 't2', 'a');

  const byId = Object.fromEntries(tasks.map(task => [task.id, task]));
  assert.equal(byId.t1.priority, 10);
  assert.equal(byId.t2.priority, 0);
  assert.equal(byId.t3.priority, 0);

  tasks = applyResult(tasks, 't1', 't2', 'a');
  tasks = applyResult(tasks, 't1', 't3', 'b');

  const next = Object.fromEntries(tasks.map(task => [task.id, task]));
  // t1: 2 очка, t3: 1 очко
  assert.equal(next.t1.priority, 10);
  assert.equal(next.t3.priority, 5);
  assert.equal(next.t2.priority, 0);
});

test('при нуле очков важность не меняется', () => {
  assert.equal(normalizePriority(0, 0), null);
  assert.equal(normalizePriority(2, 0), null);
});

test('прогресс растёт по мере того, как все карточки получают игры', () => {
  let tasks = makeTasks(4);
  const initial = tournamentProgress(tasks);
  assert.equal(initial.level, 0);
  assert.equal(initial.progress, 0);

  tasks = applyResult(tasks, 't1', 't2', 'a');
  tasks = applyResult(tasks, 't3', 't4', 'a');

  const firstRound = tournamentProgress(tasks);
  assert.equal(firstRound.level, 1);
  assert.equal(firstRound.comparisons, 2);
  assert.ok(firstRound.progress >= 1 / 3);

  // все по два раза
  let twice = tasks;
  for (const [a, b] of [['t1', 't3'], ['t2', 't4']]) {
    twice = applyResult(twice, a, b, 'a');
  }
  const secondRound = tournamentProgress(twice);
  assert.equal(secondRound.level, 2);
  assert.ok(secondRound.progress > firstRound.progress);
});

test('новая карточка участвует чаще, пока не догонит остальных', () => {
  let tasks = [
    { id: 'old1', wins: 3, games: 3 },
    { id: 'old2', wins: 2, games: 3 },
    { id: 'new', wins: 0, games: 0 }
  ];

  const seen = new Set();
  for (let i = 0; i < 6; i += 1) {
    const pair = pickPair(tasks, () => 0.4);
    assert.ok(pair.includes('new') || pair.every(id => id.startsWith('old')), 'в паре есть новая карточка');
    seen.add(pair.join('+'));
    tasks = applyResult(tasks, pair[0], pair[1], 'a');
  }

  const updated = Object.fromEntries(tasks.map(task => [task.id, task]));
  assert.ok(updated.new.games > 0);
  assert.ok(updated.new.games <= updated.old1.games + 1);
  assert.ok(seen.size >= 2, 'пары меняются');
});
