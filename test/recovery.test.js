import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RECOVERY_MINUTES,
  MIN_RECOVERY_MINUTES,
  getRecoveryMinutes,
  getNaturalGapMinutes,
  getRecoveryState,
  normalizeRecoveryMinutes
} from '../src/logic/recovery.js';
import {
  isRecoveryMigrationDone,
  markRecoveryMigrationDone,
  getRecoveryMigrationDraft,
  saveRecoveryMigrationDraft,
  clearRecoveryMigrationDraft
} from '../src/data/recovery-store.js';
import { installMemoryStorage } from './helpers/memory-storage.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function at(year, month, day, hours, minutes = 0) {
  return new Date(year, month, day, hours, minutes, 0, 0).getTime();
}

function task(completedAt, options = {}) {
  return {
    recoveryMinutes: 8 * 60,
    completionHistory: [{ at: completedAt }],
    ...options
  };
}

test('recovery falls back to legacy interval and defaults to 24 hours', () => {
  assert.equal(getRecoveryMinutes({ interval: { totalMinutes: 180 } }), 180);
  assert.equal(getRecoveryMinutes({}), DEFAULT_RECOVERY_MINUTES);
  assert.equal(normalizeRecoveryMinutes(0), MIN_RECOVERY_MINUTES);
  assert.equal(normalizeRecoveryMinutes(-10), MIN_RECOVERY_MINUTES);
});

test('recovery grows linearly from zero to the original weight', () => {
  const completedAt = at(2026, 0, 5, 9, 0);
  const start = getRecoveryState(task(completedAt), {
    now: completedAt
  });
  const middle = getRecoveryState(task(completedAt), {
    now: completedAt + 4 * HOUR
  });
  const full = getRecoveryState(task(completedAt), {
    now: completedAt + 8 * HOUR
  });
  const after = getRecoveryState(task(completedAt), {
    now: completedAt + 10 * HOUR
  });

  assert.equal(start.multiplier, 0);
  assert.equal(middle.multiplier, 0.5);
  assert.equal(full.multiplier, 1);
  assert.equal(after.multiplier, 1);
  assert.equal(start.inRest, false);
  assert.equal(full.fullWeightAt, completedAt + 8 * HOUR);
});

test('task without completions is immediately at full weight', () => {
  const state = getRecoveryState({ recoveryMinutes: 120 });

  assert.equal(state.multiplier, 1);
  assert.equal(state.lastCompletionAt, null);
  assert.equal(state.fullWeightAt, null);
});

test('natural rhythm uses the median gap between completions', () => {
  const history = [
    { at: at(2026, 0, 1, 9, 0) },
    { at: at(2026, 0, 2, 9, 0) },
    { at: at(2026, 0, 4, 9, 0) },
    { at: at(2026, 0, 7, 9, 0) }
  ];

  assert.equal(getNaturalGapMinutes({ completionHistory: history }), 48 * 60);
});

test('one long pause does not destroy the median rhythm', () => {
  const history = [
    { at: at(2026, 0, 1, 9, 0) },
    { at: at(2026, 0, 2, 9, 0) },
    { at: at(2026, 0, 3, 9, 0) },
    { at: at(2026, 1, 15, 9, 0) }
  ];

  assert.equal(getNaturalGapMinutes({ completionHistory: history }), 24 * 60);
});

test('recovery migration flag and draft survive reload', () => {
  installMemoryStorage();
  assert.equal(isRecoveryMigrationDone(), false);

  saveRecoveryMigrationDraft({
    index: 3,
    values: { a: { recoveryMinutes: 120 } }
  });
  assert.equal(getRecoveryMigrationDraft().index, 3);

  markRecoveryMigrationDone({ tasks: 5 });
  assert.equal(isRecoveryMigrationDone(), true);

  clearRecoveryMigrationDraft();
  assert.equal(getRecoveryMigrationDraft(), null);
});
