import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCalibrationSession,
  restoreCalibrationSession,
  applyCalibrationChoice,
  getCalibrationProgress,
  pickNextPair
} from '../src/logic/calibration-ranking.js';
import {
  loadCalibrationSession,
  saveCalibrationSession,
  clearCalibrationSession
} from '../src/data/calibration-store.js';
import {
  getCalibrationCount,
  getAllCalibrationCountsByDimension,
  incrementCalibrationCounts,
  decrementCalibrationCounts
} from '../src/data/calibration-stats.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

function task(id, overrides = {}) {
  return {
    id,
    name: id,
    parentId: 'parent',
    topBranchId: 'branch',
    anchors: { time: false, difficulty: false },
    values: { importance: 5, time: 20, difficulty: 5 },
    timeMinutes: 20,
    timeScore: 5,
    difficulty: 5,
    calibrationCount: 0,
    calibrationCounts: { importance: 0, time: 0, difficulty: 0, clock: 0 },
    ...overrides
  };
}

test('calibration session survives save and load', () => {
  installMemoryStorage();

  const session = createCalibrationSession([task('a'), task('b')]);
  applyCalibrationChoice(session, 'importance', 'a', 'b');
  session.currentPair = { dimension: 'time', pair: [session.tasks[0], session.tasks[1]] };
  saveCalibrationSession('default', session);

  const saved = loadCalibrationSession('default');
  assert.equal(saved.comparisons, 1);
  assert.deepEqual(saved.currentPair, { dimension: 'time', aId: 'a', bId: 'b' });

  const restored = restoreCalibrationSession(saved, [task('a'), task('b')]);
  assert.equal(restored.comparisons, 1);
  assert.equal(restored.currentPair.dimension, 'time');
  assert.deepEqual(restored.currentPair.pair.map(item => item.id), ['a', 'b']);

  clearCalibrationSession('default');
  assert.equal(loadCalibrationSession('default'), null);
});

test('objective progress survives save and restore', () => {
  installMemoryStorage();

  const tasks = [
    task('a', { calibrationCounts: { importance: 2, time: 2, difficulty: 2, clock: 2 } }),
    task('b', { calibrationCounts: { importance: 2, time: 2, difficulty: 2, clock: 2 } })
  ];
  const session = createCalibrationSession(tasks);
  const before = getCalibrationProgress(session);

  saveCalibrationSession('default', session);
  const restored = restoreCalibrationSession(loadCalibrationSession('default'), tasks);
  const after = getCalibrationProgress(restored);

  assert.equal(before.displayLevel, 2);
  assert.equal(after.displayLevel, before.displayLevel);
  assert.equal(after.displayProgress, before.displayProgress);
});

test('deleted task invalidates the saved current pair', () => {
  installMemoryStorage();

  const session = createCalibrationSession([task('a'), task('b'), task('c')]);
  session.currentPair = { dimension: 'importance', pair: [session.tasks[0], session.tasks[1]] };
  saveCalibrationSession('default', session);

  const restored = restoreCalibrationSession(loadCalibrationSession('default'), [
    task('a'),
    task('c')
  ]);

  assert.equal(restored.currentPair, null);
  assert.deepEqual(restored.tasks.map(item => item.id), ['a', 'c']);
});

test('both deleted tasks invalidate the saved current pair', () => {
  installMemoryStorage();

  const session = createCalibrationSession([task('a'), task('b'), task('c')]);
  session.currentPair = { dimension: 'importance', pair: [session.tasks[0], session.tasks[1]] };
  saveCalibrationSession('default', session);

  const restored = restoreCalibrationSession(loadCalibrationSession('default'), [
    task('c')
  ]);

  assert.equal(restored.currentPair, null);
  assert.deepEqual(restored.tasks.map(item => item.id), ['c']);
});

test('new task is added to a restored session with zero counts', () => {
  installMemoryStorage();

  const session = createCalibrationSession([task('old')]);
  session.dimensions.importance.counts.old = 2;
  session.dimensions.importance.comparisons = 2;
  session.comparisons = 2;
  saveCalibrationSession('default', session);

  const restored = restoreCalibrationSession(loadCalibrationSession('default'), [
    task('old'),
    task('new')
  ]);

  const newTask = restored.tasks.find(item => item.id === 'new');
  assert.equal(restored.dimensions.importance.counts.old, 2);
  assert.equal(restored.dimensions.importance.counts.new, 0);
  assert.equal(newTask.calibrationCount, 0);
});

test('new task gets priority over already calibrated tasks', () => {
  installMemoryStorage();

  const session = createCalibrationSession([
    task('old', { calibrationCount: 5 }),
    task('new', { calibrationCount: 0 })
  ]);

  const next = pickNextPair(session);
  assert.ok(next);
  assert.ok(next.pair.some(item => item.id === 'new'));
});

test('lifetime calibration counts accumulate by dimension', () => {
  installMemoryStorage({
    'bonsai-calibration-stats': {
      old: 3
    }
  });

  assert.equal(getCalibrationCount('a'), 0);
  assert.deepEqual(incrementCalibrationCounts(['a', 'b'], 'importance'), { a: 1, b: 1 });
  assert.deepEqual(incrementCalibrationCounts(['a'], 'time'), { a: 2 });
  assert.equal(getCalibrationCount('a'), 2);
  assert.equal(getCalibrationCount('b'), 1);

  const dimensions = getAllCalibrationCountsByDimension();
  assert.deepEqual(dimensions.a, { importance: 1, time: 1, difficulty: 0, clock: 0 });
  assert.deepEqual(dimensions.b, { importance: 1, time: 0, difficulty: 0, clock: 0 });

  // Старый числовой формат распределяется по трём измерениям.
  assert.deepEqual(dimensions.old, { importance: 1, time: 1, difficulty: 1, clock: 0 });
});


test('clock progress and last pair survive save and restore', () => {
  installMemoryStorage();

  const tasks = [task('a'), task('b')];
  const session = createCalibrationSession(tasks);
  applyCalibrationChoice(session, 'clock', 'a', 'b');
  saveCalibrationSession('default', session);

  const saved = loadCalibrationSession('default');
  assert.equal(saved.dimensions.clock.comparisons, 1);
  assert.deepEqual(saved.lastPairIds, ['a', 'b']);

  const restored = restoreCalibrationSession(saved, tasks);
  assert.equal(restored.dimensions.clock.comparisons, 1);
  assert.deepEqual(restored.lastPairIds, ['a', 'b']);
});


test('старая сессия калибровки не восстанавливается', () => {
  installMemoryStorage({
    'bonsai-calibration-sessions': {
      default: {
        version: 1,
        dimensions: {},
        comparisons: 5
      }
    }
  });

  assert.equal(loadCalibrationSession('default'), null);
});


test('отмена ответа уменьшает счётчики калибровки', () => {
  installMemoryStorage();

  incrementCalibrationCounts(['a', 'b'], 'importance');
  const after = decrementCalibrationCounts(['a', 'b'], 'importance');

  assert.deepEqual(after, { a: 0, b: 0 });
  assert.equal(getCalibrationCount('a'), 0);
  assert.equal(getCalibrationCount('b'), 0);
});
