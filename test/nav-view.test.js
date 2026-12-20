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

test('в навигации у папок сетка фото (до 4), процент выполненных и КД на задачах', async () => {
  const window = setupDom();
  setNow(NOW);
  installMemoryStorage({
    'bonsai-recovery-migration': { done: true },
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

    const folder = document.querySelector('.nav-item[data-id="folder"]');
    assert.ok(folder, 'карточка папки должна быть');
    assert.equal(folder.querySelectorAll('.nav-folder-photos img').length, 4, 'не больше 4 фото');
    assert.equal(folder.querySelector('.nav-folder-count').textContent, '5');
    // В папке: done-2 выполнена, остальные 4 — нет → 20%.
    assert.equal(folder.querySelector('.nav-item-percent').textContent, '20% выполнено');

    const doneTask = document.querySelector('.nav-item[data-id="done-1"]');
    assert.ok(doneTask.querySelector('.nav-cooldown-shade'));
    assert.ok(doneTask.querySelector('.nav-cooldown-hand'));
    assert.match(doneTask.querySelector('.nav-cooldown-percent').textContent, /^\d+%$/);
    const cooldownLabel = doneTask.querySelector('.nav-item-cooldown-label').textContent;
    assert.match(cooldownLabel, /^через .*ч/);

    const activeTask = document.querySelector('.nav-item[data-id="active"]');
    assert.equal(activeTask.querySelector('.nav-cooldown-shade'), null);
  } finally {
    window.__navCleanup?.();
    window.close();
  }
});
