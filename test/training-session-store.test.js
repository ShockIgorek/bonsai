import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_MODES,
  getActiveSession,
  startSession,
  addExercise,
  logSet,
  updateLastSet,
  setRestTime,
  finishSession,
  cancelSession,
  getSessionHistory,
  sessionStats,
  addSessionFatigue
} from '../src/data/training-session-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

test('session starts, logs sets and goes to history', () => {
  installMemoryStorage();

  const session = startSession('strength', 1000);
  assert.equal(session.mode, 'strength');
  assert.equal(getActiveSession().id, session.id);

  addExercise(session, { id: 'push-up', name: 'Отжимание' }, 2000);
  logSet(session, 0, { reps: 10, weight: 0, workMs: 30000 }, 3000);
  setRestTime(session, 0, 150000);

  const active = getActiveSession();
  assert.equal(active.exercises.length, 1);
  assert.equal(active.exercises[0].sets.length, 1);
  assert.equal(active.exercises[0].sets[0].reps, 10);
  assert.equal(active.exercises[0].sets[0].restMs, 150000);

  const finished = finishSession(active, 200000);
  assert.equal(finished.finishedAt, 200000);
  assert.equal(getActiveSession(), null);

  const history = getSessionHistory();
  assert.equal(history.length, 1);
  assert.equal(history[0].id, session.id);
});

test('last set can be corrected while resting', () => {
  installMemoryStorage();
  const session = startSession('mass', 1000);
  addExercise(session, { id: 'chest-dip', name: 'Брусья' }, 2000);
  logSet(session, 0, { reps: 8, weight: 0, workMs: 20000 }, 3000);
  updateLastSet(session, 0, { reps: 9, weight: 12 });
  const set = getActiveSession().exercises[0].sets[0];
  assert.equal(set.reps, 9);
  assert.equal(set.weight, 12);
});

test('session stats count sets, reps and tonnage', () => {
  installMemoryStorage();
  const session = startSession('strength', 1000);
  addExercise(session, { id: 'kettlebell-swing', name: 'Махи' }, 2000);
  logSet(session, 0, { reps: 10, weight: 12, workMs: 20000 }, 3000);
  logSet(session, 0, { reps: 8, weight: 12, workMs: 20000 }, 4000);
  updateLastSet(session, 0, { reps: 8 });
  const stats = sessionStats(session);
  assert.equal(stats.sets, 2);
  assert.equal(stats.reps, 18);
  assert.equal(stats.tonnage, 216);
});

test('session fatigue accumulates by muscle and exercise', () => {
  installMemoryStorage();
  const session = startSession('strength', 1000);
  const pullUp = { id: 'pull-up', primary: ['lats', 'biceps'], secondary: ['forearms'] };

  addSessionFatigue(session, pullUp, 1);
  addSessionFatigue(session, pullUp, 1);

  const active = getActiveSession();
  assert.equal(active.fatigue.lats, 2);
  assert.equal(active.fatigue.biceps, 2);
  assert.equal(active.fatigue.forearms, 1);
  assert.equal(active.exerciseSets['pull-up'], 2);
});

test('modes keep their rest windows', () => {
  // TODO: вернуть 150 / 90 / 30 после теста.
  assert.equal(SESSION_MODES.strength.restMin, 5);
  assert.equal(SESSION_MODES.strength.restMax, 300);
  assert.equal(SESSION_MODES.mass.restMin, 5);
  assert.equal(SESSION_MODES.cardio.restMax, 90);
  assert.equal(SESSION_MODES.strength.maxSets, 5);
});

test('cancel removes the active session only', () => {
  installMemoryStorage();
  const session = startSession('mass', 1000);
  addExercise(session, { id: 'push-up', name: 'Отжимание' }, 2000);
  cancelSession();
  assert.equal(getActiveSession(), null);
  assert.equal(getSessionHistory().length, 0);
});
