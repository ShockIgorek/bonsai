import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { installMemoryStorage, setNow } from './helpers/memory-storage.js';

const STARTED_AT = new Date(2026, 0, 10, 10, 0, 0, 0).getTime();
const NOW = STARTED_AT + (3600 + 2 * 60 + 5) * 1000;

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

function seedTimer(isPaused = false) {
  return installMemoryStorage({
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [
        {
          id: 't1',
          name: 'Задача',
          type: 'single',
          priority: 5
        }
      ]
    },
    'bonsai-timers': {
      t1: {
        taskId: 't1',
        taskName: 'Задача',
        taskPath: ['Мои задачи', 'Задача'],
        moodId: 'default',
        startedAt: isPaused ? 0 : STARTED_AT,
        accumulatedMs: isPaused ? (3600 + 2 * 60 + 5) * 1000 : 0,
        isPaused,
        lastStartedAt: STARTED_AT,
        updatedAt: STARTED_AT
      }
    }
  });
}

test('запущенный таймер показан по центру карточки цифровыми часами и тикает каждую секунду', async () => {
  const window = setupDom();
  seedTimer(false);
  const clock = setNow(NOW);
  const ticks = [];
  const originalSetInterval = globalThis.setInterval;
  globalThis.setInterval = (fn, ms) => {
    if (ms === 1000) ticks.push(fn);
    return originalSetInterval(() => {}, 60000);
  };

  try {
    const { renderTinderView } = await import('../src/views/tinder-view.js');
    renderTinderView();

    const stack = document.querySelector('.tinder-center-stack');
    const timer = document.querySelector('#tinder-center-timer');
    const clockEl = document.querySelector('#tinder-timer-clock');
    const photoAdd = document.querySelector('#tinder-photo-add');

    assert.ok(stack, 'центральный блок должен быть');
    assert.ok(timer, 'таймер должен быть по центру');
    assert.ok(clockEl, 'цифровые часы должны быть');
    assert.equal(clockEl.textContent, '01:02:05');
    assert.ok(timer.classList.contains('is-running'), 'активный таймер пульсирует');
    assert.ok(photoAdd, 'кнопка фото тоже остаётся на карточке без фото');
    assert.deepEqual(
      Array.from(stack.children).map(child => child.id),
      ['tinder-center-timer', 'tinder-photo-add'],
      'на карточке без фото таймер выше, кнопка фото ниже'
    );
    assert.equal(timer.tagName, 'BUTTON', 'таймер должен быть кликабельной кнопкой');

    clock.advance(1000);
    ticks.forEach(tick => tick());
    assert.equal(clockEl.textContent, '01:02:06');

    timer.click();
    await new Promise(resolve => setTimeout(resolve, 50));
    const overlay = document.querySelector('.completion-modal-overlay');
    assert.ok(overlay, 'по клику на таймер открывается модалка таймера');
    assert.ok(overlay.textContent.includes('Таймер'));
    overlay.querySelector('[data-action="close"]')?.click();
  } finally {
    globalThis.setInterval = originalSetInterval;
    window.__tinderCleanup?.();
    clock.restore();
    window.close();
  }
});

test('таймер на паузе остаётся в центре карточки и не пульсирует', async () => {
  const window = setupDom();
  seedTimer(true);
  const clock = setNow(NOW);

  try {
    const { renderTinderView } = await import('../src/views/tinder-view.js');
    renderTinderView();

    const timer = document.querySelector('#tinder-center-timer');
    const clockEl = document.querySelector('#tinder-timer-clock');
    assert.ok(timer, 'таймер на паузе тоже должен быть в центре');
    assert.ok(timer.classList.contains('is-paused'));
    assert.ok(!timer.classList.contains('is-running'));
    assert.equal(timer.querySelector('.tinder-center-timer-label').textContent, 'пауза');
    assert.equal(clockEl.textContent, '01:02:05');
    assert.ok(document.querySelector('#tinder-photo-add'), 'кнопка фото остаётся ниже');
  } finally {
    window.__tinderCleanup?.();
    clock.restore();
    window.close();
  }
});

function seedNotes({ withPhoto = true, withTimer = false } = {}) {
  const task = {
    id: 't1',
    name: 'Задача',
    type: 'single',
    priority: 5,
    completionHistory: [
      { at: NOW - 3000, note: 'старая заметка' },
      { at: NOW - 2000, note: 'средняя заметка' },
      { at: NOW - 1000, note: 'свежая заметка' }
    ]
  };
  if (withPhoto) task.image = 'idb:missing';

  const seed = {
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [task]
    }
  };
  if (withTimer) {
    seed['bonsai-timers'] = {
      t1: {
        taskId: 't1',
        taskName: 'Задача',
        taskPath: ['Мои задачи', 'Задача'],
        moodId: 'default',
        startedAt: STARTED_AT,
        accumulatedMs: 0,
        isPaused: false,
        lastStartedAt: STARTED_AT,
        updatedAt: STARTED_AT
      }
    };
  }
  return installMemoryStorage(seed);
}

test('прошлые заметки бегут по центру карточки с фото, когда центр свободен', async () => {
  const window = setupDom();
  seedNotes({ withPhoto: true });
  const clock = setNow(NOW);

  try {
    const { renderTinderView } = await import('../src/views/tinder-view.js');
    renderTinderView();

    const centerNotes = document.querySelector('#tinder-center-notes');
    assert.ok(centerNotes, 'прошлые заметки должны быть по центру карточки с фото');
    assert.equal(document.querySelector('#tinder-center-timer'), null);
    assert.equal(document.querySelector('#tinder-photo-add'), null);
    assert.deepEqual(
      Array.from(centerNotes.querySelectorAll('.tinder-desc-marquee span'))
        .map(node => node.textContent),
      ['свежая заметка', 'средняя заметка', 'старая заметка']
    );
    assert.equal(document.querySelectorAll('.tinder-note-line').length, 0, 'внизу заметки не дублируются');
  } finally {
    window.__tinderCleanup?.();
    clock.restore();
    window.close();
  }
});

test('при таймере или кнопке фото прошлые заметки не показываются в центре', async () => {
  const window = setupDom();
  seedNotes({ withPhoto: true, withTimer: true });
  const clock = setNow(NOW);

  try {
    const { renderTinderView } = await import('../src/views/tinder-view.js');
    renderTinderView();

    assert.ok(document.querySelector('#tinder-center-timer'));
    assert.equal(document.querySelector('#tinder-center-notes'), null);
    assert.equal(document.querySelectorAll('.tinder-note-line').length, 3);
  } finally {
    window.__tinderCleanup?.();
    clock.restore();
    window.close();
  }

  const window2 = setupDom();
  seedNotes({ withPhoto: false });
  const clock2 = setNow(NOW);
  try {
    const { renderTinderView } = await import('../src/views/tinder-view.js');
    renderTinderView();

    assert.ok(document.querySelector('#tinder-photo-add'));
    assert.equal(document.querySelector('#tinder-center-notes'), null);
    assert.equal(document.querySelectorAll('.tinder-note-line').length, 3);
  } finally {
    window2.__tinderCleanup?.();
    clock2.restore();
    window2.close();
  }
});
