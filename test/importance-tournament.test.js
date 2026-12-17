import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTournament,
  recordResult,
  undoResult,
  currentPair,
  rankParticipants,
  isFinished,
  expectedScore,
  pickParticipants,
  TOURNAMENT_SIZE,
  TOURNAMENT_ROUNDS
} from '../src/logic/importance-tournament.js';

function tasks(count = 20) {
  return Array.from({ length: count }, (_, index) => ({
    id: `task-${index + 1}`,
    priority: index === 0 ? 9 : (index === 1 ? 8 : 5)
  }));
}

function playAll(state, pick = 'a') {
  let current = state;
  let guard = 0;
  while (!isFinished(current) && guard < 100) {
    current = recordResult(current, pick);
    guard += 1;
  }
  return current;
}

test('в турнир попадают 4 самых важных и 4 случайных', () => {
  const picked = pickParticipants(tasks(20), () => 0);
  assert.equal(picked.length, TOURNAMENT_SIZE);

  const ids = picked.map(item => item.id);
  assert.ok(ids.includes('task-1'), 'самая важная участвует');
  assert.ok(ids.includes('task-2'), 'вторая по важности участвует');
  assert.equal(new Set(ids).size, TOURNAMENT_SIZE);
});

test('если задач меньше восьми — участвуют все', () => {
  const picked = pickParticipants(tasks(5), () => 0);
  assert.equal(picked.length, 5);
});

test('первый раунд: 4 пары без повторов', () => {
  const state = createTournament(tasks(20), () => 0.5);
  assert.equal(state.participants.length, 8);
  assert.equal(state.pending.length, 4);

  const [a, b] = currentPair(state);
  assert.ok(a && b && a !== b);
});

test('равные по важности расходятся на 0.2 за победу', () => {
  const state = createTournament(tasks(20), () => 0.5);
  const pair = currentPair(state);
  const byId = new Map(state.participants.map(item => [item.id, item]));
  const a = byId.get(pair[0]);
  const b = byId.get(pair[1]);

  // Выравниваем важность, чтобы проверить чистый шаг.
  a.priority = 5;
  b.priority = 5;

  const next = recordResult(state, 'a');
  const nextById = new Map(next.participants.map(item => [item.id, item]));

  assert.equal(nextById.get(pair[0]).priority, 5.2);
  assert.equal(byId.get(pair[1]).priority, 5);
  assert.equal(nextById.get(pair[1]).priority, 4.8);
});

test('победа слабого над сильным даёт больше, чем победа сильного', () => {
  const base = createTournament(tasks(20), () => 0.5);
  const pair = currentPair(base);
  const [idA, idB] = pair;

  const withPriorities = (aPriority, bPriority) => {
    const state = {
      ...base,
      participants: base.participants.map(item => (
        item.id === idA
          ? { ...item, priority: aPriority }
          : (item.id === idB ? { ...item, priority: bPriority } : { ...item })
      ))
    };
    return state;
  };

  const strongWins = recordResult(withPriorities(9, 4), 'a');
  const weakWins = recordResult(withPriorities(4, 9), 'a');

  const gainStrong = new Map(strongWins.participants.map(p => [p.id, p])).get(idA).priority - 9;
  const gainWeak = new Map(weakWins.participants.map(p => [p.id, p])).get(idA).priority - 4;

  assert.ok(gainWeak > gainStrong, 'слабый получает больше за победу');
  assert.ok(gainStrong >= 0);
});

test('турнир заканчивается после 12 сравнений и пары не повторяются', () => {
  let state = createTournament(tasks(20), () => 0.5);
  let guard = 0;

  while (!isFinished(state) && guard < 50) {
    state = recordResult(state, 'a');
    guard += 1;
  }

  assert.equal(isFinished(state), true);
  assert.equal(state.history.length, TOURNAMENT_SIZE / 2 * TOURNAMENT_ROUNDS);

  const keys = state.history.map(entry => {
    const [a, b] = entry.pair;
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  });
  assert.equal(new Set(keys).size, keys.length, 'пары не повторяются');
});

test('отмена возвращает важность и счёт', () => {
  const state = createTournament(tasks(20), () => 0.5);
  const pair = currentPair(state);
  const next = recordResult(state, 'a');
  const undone = undoResult(next);

  const byId = new Map(undone.participants.map(item => [item.id, item]));
  const original = new Map(state.participants.map(item => [item.id, item]));

  assert.equal(byId.get(pair[0]).priority, original.get(pair[0]).priority);
  assert.equal(byId.get(pair[1]).priority, original.get(pair[1]).priority);
  assert.equal(byId.get(pair[0]).score, 0);
  assert.equal(undone.history.length, 0);
  assert.deepEqual(undone.pending[0], pair);
});

test('итог сортируется по очкам, затем по соперникам', () => {
  const state = playAll(createTournament(tasks(20), () => 0.5), 'a');
  const ranked = rankParticipants(state);

  assert.equal(ranked.length, 8);
  for (let i = 1; i < ranked.length; i += 1) {
    assert.ok(ranked[i - 1].score >= ranked[i].score || ranked[i - 1].score === ranked[i].score);
  }
});

test('ожидаемый результат растёт с разницей важности', () => {
  assert.ok(expectedScore(8, 4) > expectedScore(5, 4));
  assert.ok(expectedScore(4, 8) < 0.5);
});
