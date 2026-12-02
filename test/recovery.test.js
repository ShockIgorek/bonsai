import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MIN_REST_MINUTES,
  MIN_MIN_REST_MINUTES,
  getMinRestMinutes,
  getNaturalGapMinutes,
  getRecoveryMinutes,
  getRecoveryState,
  normalizeMinRestMinutes,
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
    minRestMinutes: 120,
    refreshOnNextDay: true,
    completionHistory: [{ at: completedAt }],
    ...options
  };
}

test('minimum rest falls back to legacy interval and never goes below one minute', () => {
  assert.equal(getMinRestMinutes({ interval: { totalMinutes: 180 } }), 180);
  assert.equal(getMinRestMinutes({}), DEFAULT_MIN_REST_MINUTES);
  assert.equal(normalizeMinRestMinutes(0), MIN_MIN_REST_MINUTES);
  assert.equal(normalizeMinRestMinutes(-10), MIN_MIN_REST_MINUTES);
});

test('next-day refresh needs one more full rest before the boundary', () => {
  const boundary = 4 * 60;

  const late = getRecoveryState(task(at(2026, 0, 5, 23, 0)), {
    now: at(2026, 0, 5, 23, 1),
    boundaryMinutes: boundary
  });
  assert.equal(late.returnAt, at(2026, 0, 6, 4, 0));

  const early = getRecoveryState(task(at(2026, 0, 5, 1, 0)), {
    now: at(2026, 0, 5, 1, 1),
    boundaryMinutes: boundary
  });
  assert.equal(early.returnAt, at(2026, 0, 6, 4, 0));
});

test('a one-hour rest can still return on the same morning', () => {
  const state = getRecoveryState(task(at(2026, 0, 5, 0, 0), {
    minRestMinutes: 60
  }), {
    now: at(2026, 0, 5, 0, 1),
    boundaryMinutes: 4 * 60
  });

  assert.equal(state.returnAt, at(2026, 0, 5, 4, 0));
});

test('long rest rounds to the first boundary with the extra rest', () => {
  const boundary = 4 * 60;

  const late = getRecoveryState(task(at(2026, 0, 5, 23, 0), {
    minRestMinutes: 36 * 60
  }), {
    now: at(2026, 0, 5, 23, 1),
    boundaryMinutes: boundary
  });
  assert.equal(late.returnAt, at(2026, 0, 9, 4, 0));

  const morning = getRecoveryState(task(at(2026, 0, 5, 9, 0), {
    minRestMinutes: 36 * 60
  }), {
    now: at(2026, 0, 5, 9, 1),
    boundaryMinutes: boundary
  });
  assert.equal(morning.returnAt, at(2026, 0, 9, 4, 0));
});

test('without next-day refresh the return is exact', () => {
  const completedAt = at(2026, 0, 5, 23, 0);
  const state = getRecoveryState(task(completedAt, {
    refreshOnNextDay: false,
    minRestMinutes: 36 * 60
  }), {
    now: completedAt + MINUTE,
    boundaryMinutes: 4 * 60
  });

  assert.equal(state.returnAt, completedAt + 36 * HOUR);
});

test('forced return makes the task available immediately', () => {
  const completedAt = at(2026, 0, 5, 9, 0);
  const state = getRecoveryState(task(completedAt), {
    now: completedAt + HOUR,
    boundaryMinutes: 4 * 60,
    forcedAt: completedAt + HOUR
  });

  assert.equal(state.inRest, false);
  assert.equal(state.returnAt, completedAt);
});

test('natural rhythm uses the median gap between completions', () => {
  const history = [
    { at: at(2026, 0, 1, 9, 0) },
    { at: at(2026, 0, 2, 9, 0) },
    { at: at(2026, 0, 4, 9, 0) }
  ];

  assert.equal(getNaturalGapMinutes({ completionHistory: history }), 36 * 60);
});

test('readiness grows after rest and is zero during rest', () => {
  const completedAt = at(2026, 0, 5, 9, 0);
  const options = {
    refreshOnNextDay: false,
    minRestMinutes: 2 * 60,
    recoveryMinutes: 8 * 60
  };
  const resting = getRecoveryState(task(completedAt, options), {
    now: completedAt + HOUR,
    boundaryMinutes: 4 * 60
  });
  const ready = getRecoveryState(task(completedAt, options), {
    now: completedAt + 6 * HOUR,
    boundaryMinutes: 4 * 60
  });
  const due = getRecoveryState(task(completedAt, options), {
    now: completedAt + 9 * HOUR,
    boundaryMinutes: 4 * 60
  });

  assert.equal(resting.readiness, 0);
  assert.ok(ready.readiness > 0.45);
  assert.ok(due.readiness > ready.readiness);
  assert.equal(due.multiplier, 1);
});


test('recovery cannot be shorter than minimum rest', () => {
  assert.equal(normalizeRecoveryMinutes(60, 120), 120);
  assert.equal(getRecoveryMinutes({ minRestMinutes: 120, recoveryMinutes: 60 }), 120);
  assert.equal(getRecoveryMinutes({ interval: { totalMinutes: 180 } }), 180);
  assert.equal(getRecoveryMinutes({}), 48 * 60);
});

test('soft recovery starts low only after the task returns', () => {
  const completedAt = at(2026, 0, 5, 9, 0);
  const state = getRecoveryState(task(completedAt, {
    refreshOnNextDay: false,
    minRestMinutes: 2 * 60,
    recoveryMinutes: 8 * 60
  }), {
    now: at(2026, 0, 5, 11, 0),
    boundaryMinutes: 4 * 60
  });

  assert.equal(state.returnAt, at(2026, 0, 5, 11, 0));
  assert.equal(state.fullWeightAt, at(2026, 0, 5, 17, 0));
  assert.ok(Math.abs(state.multiplier - 0.35) < 0.001);
});


test('recovery migration flag and draft survive reload', () => {
  installMemoryStorage();
  assert.equal(isRecoveryMigrationDone(), false);

  saveRecoveryMigrationDraft({
    index: 3,
    values: { a: { minRestMinutes: 60, recoveryMinutes: 120, refreshOnNextDay: true } }
  });
  assert.equal(getRecoveryMigrationDraft().index, 3);

  markRecoveryMigrationDone({ tasks: 5 });
  assert.equal(isRecoveryMigrationDone(), true);

  clearRecoveryMigrationDraft();
  assert.equal(getRecoveryMigrationDraft(), null);
});
