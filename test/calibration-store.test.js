import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCalibrationSession,
  restoreCalibrationSession,
  applyCalibrationChoice,
  pickNextPair
} from '../src/logic/calibration-ranking.js';
import {
  loadCalibrationSession,
  saveCalibrationSession,
  clearCalibrationSession
} from '../src/data/calibration-store.js';
import {
  getCalibrationCount,
  incrementCalibrationCounts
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

test('lifetime calibration counts accumulate', () => {
  installMemoryStorage();

  assert.equal(getCalibrationCount('a'), 0);
  assert.deepEqual(incrementCalibrationCounts(['a', 'b']), { a: 1, b: 1 });
  assert.deepEqual(incrementCalibrationCounts(['a']), { a: 2 });
  assert.equal(getCalibrationCount('a'), 2);
  assert.equal(getCalibrationCount('b'), 1);
});
