import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { installMemoryStorage } from './helpers/memory-storage.js';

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
  window.document.body.innerHTML = '<div id="app"></div><main id="main-content"></main>';
  return window;
}

function seed() {
  return installMemoryStorage({
    'bonsai-tasks-tree': {
      id: 'root',
      name: 'Мои задачи',
      children: [
        { id: 'teeth', name: 'Почистить зубы', type: 'cyclic', difficulty: 2 },
        { id: 'album', name: 'Записать альбом', type: 'single', difficulty: 7 }
      ]
    },
    'bonsai-moods': [
      { id: 'default', name: 'Норма', priorities: {}, hiddenTasks: [] }
    ]
  });
}

test('кнопка отмены включается после ответа и откатывает его', async () => {
  setupDom();
  seed();

  const { openPriorityTest } = await import('../src/views/priority-test.js');
  openPriorityTest({ id: 'default', name: 'Норма', priorities: {}, hiddenTasks: [] });

  const undo = document.querySelector('[data-action="undo"]');
  assert.ok(undo, 'кнопка отмены должна быть в шапке');
  assert.equal(undo.disabled, true, 'до ответов отменять нечего');

  document.querySelector('.priority-choice').click();

  assert.equal(undo.disabled, false, 'после ответа отмену можно нажать');
  assert.ok(
    document.querySelector('.priority-progress-text').textContent.includes('Ответов: 1'),
    'счётчик ответов вырос'
  );

  undo.click();

  assert.equal(undo.disabled, true, 'после отмены история пуста');
  assert.ok(
    document.querySelector('.priority-progress-text').textContent.includes('Ответов: 0'),
    'счётчик ответов вернулся'
  );
  assert.ok(
    document.querySelector('.priority-choice'),
    'пара снова показана'
  );
});
