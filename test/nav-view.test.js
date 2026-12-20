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
  globalThis.localStorage = window.localStorage;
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

function leaf(id, name, options = {}) {
  return {
    id,
    name,
    type: 'cyclic',
    priority: 5,
    interval: { totalMinutes: 24 * 60 },
    recoveryMinutes: 8 * 60,
    ...options
  };
}

test('тап по карточке задачи надёжно открывает просмотр', async () => {
  const window = setupDom();
  setNow(NOW);
  installMemoryStorage({
    'bonsai-recovery-migration': { done: true },
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [
        leaf('tap-target', 'Задача для тапа', {
          completionHistory: [{ at: NOW - HOUR, note: 'заметка после выполнения' }]
        })
      ]
    }
  });

  try {
    const { renderNavView } = await import('../src/views/nav-view.js');
    renderNavView();

    const item = document.querySelector('.nav-item[data-id="tap-target"]');
    assert.ok(item);
    const target = item.querySelector('.nav-cooldown-percent');
    assert.ok(target, 'задача должна быть в восстановлении');

    target.dispatchEvent(new window.PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 7,
      pointerType: 'touch',
      clientX: 20,
      clientY: 20
    }));
    target.dispatchEvent(new window.PointerEvent('pointerup', {
      bubbles: true,
      pointerId: 7,
      pointerType: 'touch',
      clientX: 22,
      clientY: 23
    }));

    const taskView = document.querySelector('.task-view-screen');
    assert.ok(taskView, 'просмотр задачи должен открыться');
    assert.ok(taskView.querySelector('.task-view-photo'));
    assert.ok(taskView.querySelector('.task-view-body'));
    assert.ok(taskView.textContent.includes('заметка после выполнения'), 'заметка тоже должна отрисоваться');
    const editButton = taskView.querySelector('#tv-edit');
    assert.ok(editButton.querySelector('svg'), 'у кнопки редактирования SVG-карандаш');
    assert.ok(!editButton.textContent.includes('✏️'));
    assert.ok(!taskView.textContent.includes('➕'));
    assert.ok(!taskView.textContent.includes('🗑️'));
    taskView.querySelector('[data-action="close"]')?.click();
  } finally {
    window.__navCleanup?.();
    window.close();
  }
});

test('долгое удержание включает drag, карточка следует за пальцем и отпускание завершает жест', async () => {
  const window = setupDom();
  setNow(NOW);
  installMemoryStorage({
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [leaf('drag-target', 'Задача для драга')]
    }
  });

  try {
    const { renderNavView } = await import('../src/views/nav-view.js');
    renderNavView();

    const item = document.querySelector('.nav-item[data-id="drag-target"]');
    item.dispatchEvent(new window.PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 9,
      pointerType: 'touch',
      clientX: 20,
      clientY: 20
    }));

    await new Promise(resolve => setTimeout(resolve, 120));
    assert.ok(item.classList.contains('nav-item-drag'), 'drag должен начаться после удержания');
    assert.ok(document.querySelector('.nav-drag-bar'), 'плашка перетаскивания должна появиться');

    window.dispatchEvent(new window.PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 9,
      pointerType: 'touch',
      clientX: 60,
      clientY: 55
    }));
    assert.match(item.style.transform, /translate\(40px, 35px\)/);

    window.dispatchEvent(new window.PointerEvent('pointerup', {
      bubbles: true,
      pointerId: 9,
      pointerType: 'touch',
      clientX: 60,
      clientY: 55
    }));
    assert.equal(item.classList.contains('nav-item-drag'), false);
    assert.equal(document.querySelector('.nav-drag-bar'), null);
    assert.equal(document.querySelector('.task-view-screen'), null, 'drag не открывает просмотр');
  } finally {
    window.__navCleanup?.();
    window.close();
  }
});

test('в навигации у папок сетка фото (до 4), процент выполненных и КД на задачах', async () => {
  const window = setupDom();
  setNow(NOW);
  installMemoryStorage({
    'bonsai-recovery-migration': { done: true },
    'bonsai-timers': {
      active: {
        taskId: 'active',
        taskName: 'В очереди',
        taskPath: ['Мои задачи', 'В очереди'],
        moodId: 'default',
        startedAt: NOW - 75 * 1000,
        accumulatedMs: 0,
        isPaused: false,
        lastStartedAt: NOW - 75 * 1000,
        updatedAt: NOW - 75 * 1000
      }
    },
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [
        leaf('done-1', 'Сделано раз', {
          image: 'idb:a',
          completionHistory: [{ at: NOW - HOUR }]
        }),
        leaf('active', 'В очереди', {
          image: 'idb:b',
          completionHistory: [{ at: NOW - 30 * HOUR }]
        }),
        {
          id: 'folder',
          name: 'Папка',
          children: [
            leaf('done-2', 'Сделано два', {
              image: 'idb:c',
              completionHistory: [{ at: NOW - 2 * HOUR }]
            }),
            leaf('photo-4', 'Фото 4', { image: 'idb:d' }),
            leaf('photo-5', 'Фото 5', { image: 'idb:e' }),
            leaf('photo-6', 'Фото 6', { image: 'idb:f' }),
            leaf('photo-7', 'Фото 7', { image: 'idb:g' })
          ]
        }
      ]
    }
  });

  try {
    const { renderNavView } = await import('../src/views/nav-view.js');
    renderNavView();

    const order = Array.from(document.querySelectorAll('.nav-item'))
      .map(item => item.dataset.id);
    assert.deepEqual(
      order,
      ['folder', 'active', 'done-1'],
      'папки сверху, задачи — от старого выполнения к свежему'
    );

    const folder = document.querySelector('.nav-item[data-id="folder"]');
    assert.ok(folder, 'карточка папки должна быть');
    assert.equal(folder.querySelectorAll('.nav-folder-photos img').length, 4, 'не больше 4 фото');
    assert.equal(folder.querySelector('.nav-folder-count').textContent, '5');
    // В папке: done-2 выполнена, остальные 4 — нет → 20%.
    assert.equal(folder.querySelector('.nav-item-percent').textContent, '20% выполнено');
    const folderMarquee = folder.querySelector('[data-nav-marquee]');
    assert.ok(folderMarquee, 'у папки есть бегущая строка со списком вложенного');
    assert.ok(folderMarquee.textContent.includes('Сделано два'));
    assert.ok(folderMarquee.textContent.includes('Фото 7'));

    const doneTask = document.querySelector('.nav-item[data-id="done-1"]');
    assert.equal(doneTask.querySelector('.nav-item-completions').textContent, '1');
    assert.ok(doneTask.querySelector('.nav-cooldown-shade'));
    assert.ok(doneTask.querySelector('.nav-cooldown-hand'));
    assert.match(doneTask.querySelector('.nav-cooldown-percent').textContent, /^\d+%$/);
    const cooldownLabel = doneTask.querySelector('.nav-item-cooldown-label').textContent;
    assert.match(cooldownLabel, /^через .*ч/);

    const activeTask = document.querySelector('.nav-item[data-id="active"]');
    assert.equal(activeTask.querySelector('.nav-cooldown-shade'), null);
    assert.ok(activeTask.classList.contains('is-task'));
    assert.ok(folder.classList.contains('is-folder'));

    const timerLabel = activeTask.querySelector('.nav-task-timer');
    assert.match(timerLabel.textContent, /00:01:15/);
    assert.ok(activeTask.querySelector('.nav-action-timer.is-running'));
    assert.equal(activeTask.querySelector('.nav-task-since').textContent, '1д 6ч');

    const doneTaskSince = doneTask.querySelector('.nav-task-since');
    assert.equal(doneTaskSince.textContent, '1ч');

    const actions = activeTask.querySelectorAll('[data-nav-action]');
    assert.equal(actions.length, 2, 'кнопки таймера и выполнения');
    actions[0].click();
    await new Promise(resolve => setTimeout(resolve, 50));
    const timerOverlay = document.querySelector('.completion-modal-overlay');
    assert.ok(timerOverlay && timerOverlay.textContent.includes('Таймер'));
    timerOverlay.querySelector('[data-action="close"]')?.click();
  } finally {
    window.__navCleanup?.();
    window.close();
  }
});
