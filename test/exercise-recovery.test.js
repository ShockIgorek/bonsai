import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECOVERY_HOURS,
  markExerciseDone,
  recoveryUntil,
  recoveryLabel,
  orderForDeck,
  resetRecovery
} from '../src/data/exercise-recovery.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

const HOUR = 60 * 60 * 1000;

test('recovery windows follow the muscle group', () => {
  installMemoryStorage();
  resetRecovery();
  const now = 1_000_000_000_000;

  markExerciseDone({ id: 'push-up', primary: ['chest', 'triceps'] }, now);

  const chest = recoveryUntil({ primary: ['chest'] }, now);
  const triceps = recoveryUntil({ primary: ['triceps'] }, now);
  const quads = recoveryUntil({ primary: ['quads'] }, now);

  assert.equal(chest, now + RECOVERY_HOURS.chest * HOUR);
  assert.equal(triceps, now + RECOVERY_HOURS.triceps * HOUR);
  assert.equal(quads, 0);
});

test('recovering exercises go to the end of the deck', () => {
  installMemoryStorage();
  resetRecovery();
  const now = 1_000_000_000_000;

  const pushUp = { id: 'push-up', name: 'Отжимание', primary: ['chest'], personal: { priority: 9 } };
  const squat = { id: 'squat', name: 'Присед', primary: ['quads'], personal: { priority: 8 } };

  assert.deepEqual(orderForDeck([pushUp, squat], now).map(item => item.id), ['push-up', 'squat']);

  markExerciseDone(pushUp, now);
  assert.deepEqual(orderForDeck([pushUp, squat], now + 1000).map(item => item.id), ['squat', 'push-up']);

  const later = now + RECOVERY_HOURS.chest * HOUR + 1;
  assert.deepEqual(orderForDeck([pushUp, squat], later).map(item => item.id), ['push-up', 'squat']);
});

test('recovery label is human readable', () => {
  assert.equal(recoveryLabel(30 * 60 * 1000), 'меньше часа');
  assert.equal(recoveryLabel(5 * HOUR), '5 ч');
  assert.equal(recoveryLabel(72 * HOUR), '3 д');
  assert.equal(recoveryLabel(52 * HOUR), '2 д 4 ч');
});

test('a trained muscle blocks other exercises for the same group', () => {
  installMemoryStorage();
  resetRecovery();
  const now = 1_000_000_000_000;

  markExerciseDone({ id: 'push-up', primary: ['chest'] }, now);
  const dip = { id: 'chest-dip', primary: ['chest'], personal: { priority: 9 } };
  const row = { id: 'row', primary: ['lats'], personal: { priority: 1 } };

  assert.deepEqual(orderForDeck([dip, row], now + HOUR).map(item => item.id), ['row', 'chest-dip']);
});
