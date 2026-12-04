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

test('сводка показывает список восстановленных задач', async () => {
  setupDom();

  const { openRecoveredSummary } = await import('../src/views/recovered-summary.js');
  let closed = false;

  openRecoveredSummary([
    { id: 'a', name: 'Полить цветы', path: 'Дом', at: Date.now() - 3600000 },
    { id: 'b', name: 'Записать альбом', path: 'Музыка', at: Date.now() - 1800000 }
  ], { onClose: () => { closed = true; } });

  const overlay = document.querySelector('.completion-modal-overlay');
  assert.ok(overlay, 'окно сводки должно открыться');
  assert.ok(overlay.textContent.includes('2 задачи снова доступны'));
  assert.ok(overlay.textContent.includes('Полить цветы'));
  assert.ok(overlay.textContent.includes('Записать альбом'));

  overlay.querySelector('[data-action="close"]').click();
  assert.equal(closed, true);
  assert.equal(document.querySelector('.completion-modal-overlay'), null);
});
