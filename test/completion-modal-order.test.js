import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';

function setupDom() {
  const window = new Window({ url: 'http://localhost/' });
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.localStorage = window.localStorage;
  globalThis.CustomEvent = window.CustomEvent;
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.Element = window.Element;
  globalThis.Node = window.Node;
  window.document.body.innerHTML = '<div id="app"></div>';
  return window;
}

test('в окне выполнения заметка находится выше времени и сложности', async () => {
  const window = setupDom();
  const { openCompletionModal } = await import('../src/views/completion-modal.js');

  openCompletionModal({
    id: 't1',
    name: 'Задача',
    type: 'cyclic',
    duration: { estimated: 20 },
    completionHistory: [{ at: Date.now() - 60000, note: 'прошлая заметка' }]
  }, 'default', () => {});

  const titles = Array.from(document.querySelectorAll('.completion-section-title'))
    .map(node => node.textContent.trim());

  assert.deepEqual(titles, ['Заметка', 'Время', 'Сложность']);
  assert.ok(document.querySelector('#completion-note'));
  assert.ok(document.body.textContent.includes('прошлая заметка'));

  document.querySelector('[data-action="cancel"]')?.click();
  window.close();
});
