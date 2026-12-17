import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getTimerForTask,
  getRunningTimer,
  getRunningTimers,
  getPausedTimers,
  getPreferredTimer,
  getTimerElapsedMs,
  startTimer,
  pauseTimer,
  resumeTimer,
  stopTimer
} from '../src/data/timer-store.js';
import { installMemoryStorage, installWindow, setNow } from './helpers/memory-storage.js';

const taskA = {
  id: 'task-1',
  name: 'Первая',
  path: ['Мои задачи', 'Первая']
};

const taskB = {
  id: 'task-2',
  name: 'Вторая',
  path: ['Мои задачи', 'Вторая']
};

test('timer counts elapsed time, pauses and resumes', () => {
  installMemoryStorage();
  installWindow();
  const clock = setNow(1_000_000);

  try {
    startTimer(taskA, 'default');
    assert.equal(getTimerElapsedMs(getTimerForTask('task-1')), 0);

    clock.advance(65_000);
    assert.equal(getTimerElapsedMs(getTimerForTask('task-1')), 65_000);

    pauseTimer('task-1');
    assert.equal(getTimerForTask('task-1').isPaused, true);
    clock.advance(60_000);
    assert.equal(getTimerElapsedMs(getTimerForTask('task-1')), 65_000);

    resumeTimer('task-1');
    clock.advance(5_000);
    assert.equal(getTimerElapsedMs(getTimerForTask('task-1')), 70_000);

    const elapsed = stopTimer('task-1');
    assert.equal(elapsed, 70_000);
    assert.equal(getTimerForTask('task-1'), null);
  } finally {
    clock.restore();
  }
});

test('несколько таймеров идут одновременно', () => {
  installMemoryStorage();
  installWindow();
  const clock = setNow(2_000_000);

  try {
    startTimer(taskA, 'default');
    clock.advance(10_000);
    startTimer(taskB, 'default');
    clock.advance(5_000);

    const first = getTimerForTask('task-1');
    const second = getTimerForTask('task-2');

    assert.equal(first.isPaused, false);
    assert.equal(second.isPaused, false);
    assert.equal(getTimerElapsedMs(first), 15_000);
    assert.equal(getTimerElapsedMs(second), 5_000);
    assert.deepEqual(
      getRunningTimers().map(timer => timer.taskId),
      ['task-2', 'task-1']
    );
    assert.deepEqual(getPausedTimers(), []);
  } finally {
    clock.restore();
  }
});

test('header prefers running timer, then most recently started paused timer', () => {
  installMemoryStorage();
  installWindow();
  const clock = setNow(2_500_000);

  try {
    startTimer(taskA, 'default');
    clock.advance(1_000);
    startTimer(taskB, 'default');
    clock.advance(1_000);
    startTimer({ id: 'task-3', name: 'Третья', path: [] }, 'default');

    assert.equal(getPreferredTimer().taskId, 'task-3');

    pauseTimer('task-3');

    assert.equal(getPreferredTimer().taskId, 'task-2');
    assert.deepEqual(
      getPausedTimers().map(timer => timer.taskId),
      ['task-3']
    );
  } finally {
    clock.restore();
  }
});

test('продолжение одного таймера не останавливает другой', () => {
  installMemoryStorage();
  installWindow();
  const clock = setNow(3_000_000);

  try {
    startTimer(taskA, 'default');
    pauseTimer('task-1');
    startTimer(taskB, 'default');
    clock.advance(5_000);

    resumeTimer('task-1');

    assert.equal(getTimerForTask('task-1').isPaused, false);
    assert.equal(getTimerForTask('task-2').isPaused, false);
    assert.equal(getRunningTimers().length, 2);
    assert.deepEqual(getPausedTimers(), []);
  } finally {
    clock.restore();
  }
});

test('stopping one timer keeps the other paused timer', () => {
  installMemoryStorage();
  installWindow();
  const clock = setNow(4_000_000);

  try {
    startTimer(taskA, 'default');
    startTimer(taskB, 'default');
    pauseTimer('task-2');
    stopTimer('task-1');

    assert.equal(getTimerForTask('task-1'), null);
    assert.equal(getTimerForTask('task-2').isPaused, true);
    assert.equal(getRunningTimer(), null);
  } finally {
    clock.restore();
  }
});

test('legacy single timer migrates to the timer map', () => {
  const memory = installMemoryStorage({
    'bonsai-active-timer': {
      taskId: 'task-1',
      taskName: 'Задача',
      taskPath: ['Мои задачи', 'Задача'],
      moodId: 'default',
      startedAt: 0,
      accumulatedMs: 42_000,
      isPaused: true
    }
  });
  installWindow();

  const timer = getTimerForTask('task-1');
  assert.equal(timer.isPaused, true);
  assert.equal(getTimerElapsedMs(timer), 42_000);
  assert.ok(memory.storage.getItem('bonsai-timers'));
  assert.equal(memory.storage.getItem('bonsai-active-timer'), null);
});

test('paused timer survives reload because state is stored', () => {
  installMemoryStorage({
    'bonsai-timers': {
      'task-1': {
        taskId: 'task-1',
        taskName: 'Задача',
        taskPath: ['Мои задачи', 'Задача'],
        moodId: 'default',
        startedAt: 0,
        accumulatedMs: 42_000,
        isPaused: true,
        updatedAt: 1
      }
    }
  });
  installWindow();

  const timer = getTimerForTask('task-1');
  assert.equal(timer.isPaused, true);
  assert.equal(getTimerElapsedMs(timer), 42_000);
  assert.equal(getPausedTimers().length, 1);
});
