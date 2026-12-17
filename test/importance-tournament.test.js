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

test('пара подбирается по близкому рейтингу', () => {
  const tasks = [
    { id: 'a', wins: 10 },
    { id: 'b', wins: 9 },
    { id: 'c', wins: 1 },
    { id: 'd', wins: 2 }
  ];

  // rng=0: первая карточка — «a» (10 очков), из трёх ближайших берётся первая — «b»
  const pair = pickPair(tasks, () => 0);
  assert.deepEqual(pair, ['a', 'b']);
});

test('среди близких по рейтингу есть случайность', () => {
  const tasks = [
    { id: 'a', wins: 10 },
    { id: 'b', wins: 9 },
    { id: 'c', wins: 8 },
    { id: 'd', wins: 1 }
  ];

  let calls = 0;
  const values = [0, 0.9];
  const rng = () => values[calls++ % values.length];

  const pair = pickPair(tasks, rng);
  assert.equal(pair[0], 'a');
  assert.ok(['b', 'c'].includes(pair[1]), 'вторая — из ближайших по рейтингу');
});

test('новичок с нулём очков играет с такими же', () => {
  const tasks = [
    { id: 'old', wins: 10 },
    { id: 'new1', wins: 0 },
    { id: 'new2', wins: 0 }
  ];

  // rng=0.5: первая карточка — new1, ближайшая — new2 (у old разрыв 10)
  const pair = pickPair(tasks, () => 0.5);
  assert.ok(pair.includes('new1') || pair.includes('new2'));
  assert.notDeepEqual(pair, ['old', 'new1']);
  assert.notDeepEqual(pair, ['old', 'new2']);
});

test('меньше двух карточек — пары нет', () => {
  assert.equal(pickPair([{ id: 'a', wins: 0 }]), null);
  assert.equal(pickPair([]), null);
});

test('победа даёт от 0.7 до 1 очка, поражение очков не отнимает', () => {
  const min = applyResult(makeTasks(3), 't1', 't2', 'a', () => 0);
  const max = applyResult(makeTasks(3), 't1', 't2', 'a', () => 0.999);

  assert.equal(winsOf(min.find(t => t.id === 't1')), 0.7);
  assert.equal(winsOf(max.find(t => t.id === 't1')), 1);

  const loser = min.find(t => t.id === 't2');
  assert.equal(winsOf(loser), 0);
  assert.equal(gamesOf(loser), 1);
});

test('ничья даёт игру обоим, но не даёт очков', () => {
  const next = applyResult(makeTasks(2), 't1', 't2', 'draw', () => 0.5);
  assert.equal(winsOf(next[0]), 0);
  assert.equal(winsOf(next[1]), 0);
  assert.equal(gamesOf(next[0]), 1);
  assert.equal(gamesOf(next[1]), 1);
});

test('важность нормализуется в 0..10 по набранным очкам', () => {
  let tasks = makeTasks(3);
  tasks = applyResult(tasks, 't1', 't2', 'a', () => 0.999);

  const byId = Object.fromEntries(tasks.map(task => [task.id, task]));
  assert.equal(byId.t1.priority, 10);
  assert.equal(byId.t2.priority, 0);
  assert.equal(byId.t3.priority, 0);

  tasks = applyResult(tasks, 't1', 't3', 'b', () => 0.5);

  const next = Object.fromEntries(tasks.map(task => [task.id, task]));
  // t1: 1 очко, t3: ~0.9 очка
  assert.equal(next.t1.priority, 10);
  assert.ok(next.t3.priority > 8 && next.t3.priority < 10);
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

  tasks = applyResult(tasks, 't1', 't2', 'a', () => 0.5);
  tasks = applyResult(tasks, 't3', 't4', 'a', () => 0.5);

  const firstRound = tournamentProgress(tasks);
  assert.equal(firstRound.level, 1);
  assert.equal(firstRound.comparisons, 2);
  assert.ok(firstRound.progress >= 1 / 3);
});
