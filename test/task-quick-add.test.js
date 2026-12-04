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

test('быстрое добавление предлагает подзадачу и задачу рядом', async () => {
  installMemoryStorage({ 'bonsai-tasks-tree': { id: 'root', name: 'Мои задачи', children: [] } });
  setupDom();

  const { openTaskQuickAdd } = await import('../src/views/task-quick-add.js');
  openTaskQuickAdd({
    id: 'album',
    name: 'Записать альбом',
    parentId: 'music',
    parentName: 'Музыка',
    parentIsRoot: false
  });

  const overlay = document.querySelector('.completion-modal-overlay');
  assert.ok(overlay, 'окно быстрого добавления должно открыться');
  assert.ok(overlay.textContent.includes('Подзадачу'), 'должна быть подзадача');
  assert.ok(overlay.textContent.includes('Записать альбом'), 'должно быть имя задачи');
  assert.ok(overlay.textContent.includes('Музыка'), 'должна быть родительская ветка');
  assert.ok(overlay.textContent.includes('рядом'), 'должна быть задача рядом');
});

test('подзадача открывает редактор с именем задачи', async () => {
  installMemoryStorage({ 'bonsai-tasks-tree': { id: 'root', name: 'Мои задачи', children: [] } });
  setupDom();

  const { openTaskQuickAdd } = await import('../src/views/task-quick-add.js');
  openTaskQuickAdd({
    id: 'album',
    name: 'Записать альбом',
    parentId: 'root',
    parentName: 'Мои задачи',
    parentIsRoot: true
  });

  document.querySelector('[data-target="child"]').click();

  const editor = document.querySelector('.task-editor-screen');
  assert.ok(editor, 'редактор добавления должен открыться');
  assert.ok(editor.textContent.includes('Записать альбом'), 'редактор добавляет внутрь задачи');
});
