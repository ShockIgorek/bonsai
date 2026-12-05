import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { installMemoryStorage } from './helpers/memory-storage.js';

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

test('мобильный старт открывает Тиндер, а не чёрный экран и не экран занятий', async () => {
  const window = setupDom();
  installMemoryStorage();

  const { initRouter } = await import('../src/router.js');
  initRouter();

  const app = document.getElementById('app');
  const main = document.getElementById('main-content');

  assert.ok(app.innerHTML.includes('layout'), 'layout must be rendered');
  assert.ok(app.innerHTML.includes('tab-bar'), 'tab bar must be rendered');
  assert.ok(main.innerHTML.includes('tinder-view'), 'Tinder must be the start screen');
  assert.ok(main.innerHTML.length > 1000, 'Tinder must not be empty');
  assert.ok(!main.innerHTML.includes('mood-card'), 'activities must not be the start screen');

  window.__tinderCleanup?.();
  window.__globalTimerCleanup?.();
  window.close();
});
