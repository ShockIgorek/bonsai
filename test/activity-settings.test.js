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

test('кнопка настроек занятия открывает окно настроек', async () => {
  installMemoryStorage();
  setupDom();

  const { renderActivitiesScreen } = await import('../src/views/activities.js');
  renderActivitiesScreen({ startup: true });

  const header = document.querySelector('.screen-header');
  assert.ok(header, 'у экрана занятий должна быть общая шапка');
  assert.ok(header.querySelector('.back-btn svg'), 'стрелка назад должна быть SVG');

  const button = document.querySelector('[data-activity-settings]');
  assert.ok(button, 'кнопка настроек должна быть отрисована');

  button.click();

  const modal = document.querySelector('.completion-modal-overlay');
  assert.ok(modal, 'окно настроек должно открыться по клику');
  assert.ok(modal.innerHTML.includes('Тема'), 'в окне должен быть выбор темы');
  assert.ok(modal.innerHTML.includes('изображение'), 'в окне должен быть выбор изображения');
});
