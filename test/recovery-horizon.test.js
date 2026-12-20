import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { installMemoryStorage, setNow } from './helpers/memory-storage.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const NOW = new Date(2026, 0, 10, 12, 0, 0, 0).getTime();

function setupDom() {
  const window = new Window({ url: 'http://localhost/' });
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.CustomEvent = window.CustomEvent;
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.Element = window.Element;
  globalThis.Node = window.Node;
  if (typeof window.matchMedia !== 'function') {
    window.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  }
  if (typeof globalThis.requestAnimationFrame !== 'function') {
    globalThis.requestAnimationFrame = callback => callback();
  }
  window.document.body.innerHTML = '<div id="app"></div><main id="main-content"></main>';
  return window;
}

function seedTask(deferral) {
  const storage = installMemoryStorage({
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [
        {
          id: 't1',
          name: 'Задача',
          type: 'cyclic',
          priority: 5,
          interval: { totalMinutes: 24 * 60 },
          recoveryMinutes: 8 * 60,
          completionHistory: [{ at: NOW - 2 * HOUR }]
        }
      ]
    },
    'bonsai-recovery-migration': { done: true },
    'bonsai-deferrals': deferral ? { t1: deferral } : {}
  });
  return storage;
}

function timeDeferral(until, createdAt, minutes) {
  return {
    taskId: 't1',
    mode: 'time',
    timeKind: 'custom',
    dayOffset: null,
    boundaryMinutes: 240,
    reason: 'completed',
    createdAt,
    until,
    minutes
  };
}

test('buildNavIndex сохраняет примерное восстановление задачи', async () => {
  const { buildNavIndex } = await import('../src/store.js');

  const nav = buildNavIndex({
    id: 'root',
    name: 'Мои задачи',
    children: [
      {
        id: 't1',
        name: 'Задача',
        type: 'cyclic',
        recoveryMinutes: 480,
        interval: { totalMinutes: 1440 }
      }
    ]
  });

  assert.equal(nav.byId.get('t1').recoveryMinutes, 480);
});

test('выбранный горизонт важнее восстановления и после истечения не подменяется интервалом', async () => {
  seedTask(timeDeferral(NOW + 2 * HOUR, NOW, 120));
  const { getTaskRecoveryState } = await import('../src/data/recovery-store.js');
  const task = {
    id: 't1',
    type: 'cyclic',
    interval: { totalMinutes: 24 * 60 },
    recoveryMinutes: 8 * 60,
    completionHistory: [{ at: NOW - 2 * HOUR }]
  };

  const active = getTaskRecoveryState(task, NOW + HOUR);
  assert.equal(active.source, 'deferral');
  assert.equal(active.remainingMs, HOUR);
  assert.equal(Math.round(active.multiplier * 100), 50);

  const expired = getTaskRecoveryState(task, NOW + 3 * HOUR);
  assert.equal(expired.source, 'deferral');
  assert.equal(expired.multiplier, 1);
  assert.equal(expired.isDue, true);
});

test('на карточке показан срок из «Когда показать снова?», а не примерное восстановление', async () => {
  const window = setupDom();
  seedTask(timeDeferral(NOW + 2 * HOUR, NOW, 120));
  const clock = setNow(NOW);

  try {
    const { renderTinderView } = await import('../src/views/tinder-view.js');
    renderTinderView();

    const main = document.getElementById('main-content');
    const restore = main.querySelector('#tinder-restore-at');
    const countdown = main.querySelector('#tinder-countdown');
    const weight = main.querySelector('#tinder-rating-recovery');

    assert.ok(restore.textContent.trim().startsWith('вернётся'), restore.textContent);
    assert.ok(!restore.textContent.includes('восстановится'));
    assert.ok(countdown.textContent.trim().startsWith('через'), countdown.textContent);
    assert.ok(weight.textContent.trim().startsWith('вес через'), weight.textContent);
    assert.equal(main.querySelector('.tinder-completions').textContent.trim(), 'выполнений: 1');
    assert.ok(!main.textContent.includes('8 ч'), '8-часовое восстановление не должно подменять выбранный срок');
  } finally {
    window.__tinderCleanup?.();
    clock.restore();
    window.close();
  }
});

test('истёкший выбранный горизонт возвращает карточку в обычное состояние', async () => {
  const window = setupDom();
  seedTask({
    ...timeDeferral(NOW - HOUR, NOW - 3 * HOUR, 120)
  });
  const clock = setNow(NOW);

  try {
    const { renderTinderView } = await import('../src/views/tinder-view.js');
    renderTinderView();

    const main = document.getElementById('main-content');
    const status = main.querySelector('.task-status');
    const cooldown = main.querySelector('#tinder-cooldown');
    const complete = main.querySelector('#tinder-complete');

    assert.equal(status.textContent, 'в очереди');
    assert.equal(cooldown.style.display, 'none');
    assert.equal(complete.style.display, 'flex');
  } finally {
    window.__tinderCleanup?.();
    clock.restore();
    window.close();
  }
});
