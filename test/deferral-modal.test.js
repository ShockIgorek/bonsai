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

test('умная галочка требует осознанного выбора срока', async () => {
  setupDom();
  window.confirm = () => true;

  const { openDeferralModal } = await import('../src/views/deferral-modal.js');
  let saved = null;

  openDeferralModal({
    task: { id: 'a', name: 'Задача' },
    defaultMinutes: 1440,
    dayBoundaryMinutes: 240,
    onSave: choice => { saved = choice; }
  });

  const overlay = document.querySelector('.completion-modal-overlay');
  assert.ok(overlay, 'окно должно открыться');

  const save = overlay.querySelector('[data-action="save"]');
  assert.equal(save.disabled, true, 'без выбора срока сохранять нельзя');

  overlay.click();
  assert.ok(document.querySelector('.completion-modal-overlay'), 'клик по фону не закрывает окно');

  overlay.querySelector('[data-time-preset]').click();
  assert.equal(save.disabled, false, 'после выбора срока сохранение доступно');

  save.click();
  assert.equal(document.querySelector('.completion-modal-overlay'), null);
  assert.ok(saved, 'выбор должен сохраниться');
  assert.equal(saved.mode, 'time');
});
