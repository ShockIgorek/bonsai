import test from 'node:test';
import assert from 'node:assert/strict';
import { installMemoryStorage } from './helpers/memory-storage.js';

class FakeElement {
  constructor(tag = 'div') {
    this.tagName = tag;
    this.innerHTML = '';
    this.dataset = {};
    this.style = {};
    this.children = [];
    this.attributes = {};
    this.classList = {
      values: new Set(),
      add: (...names) => names.forEach(name => this.classList.values.add(name)),
      remove: (...names) => names.forEach(name => this.classList.values.delete(name)),
      toggle: (name, force) => {
        const next = force === undefined ? !this.classList.values.has(name) : force;
        if (next) this.classList.values.add(name);
        else this.classList.values.delete(name);
        return next;
      },
      contains: name => this.classList.values.has(name)
    };
  }

  querySelector() { return null; }
  querySelectorAll() { return []; }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener() {}
  removeEventListener() {}
  setAttribute(name, value) { this.attributes[name] = value; }
  getAttribute(name) { return this.attributes[name] ?? null; }
  closest() { return null; }
  remove() {}
  blur() {}
  focus() {}
  getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 }; }
}

function setupDom(matchesDesktop = false) {
  const app = new FakeElement('div');
  const main = new FakeElement('main');
  const head = new FakeElement('head');
  const body = new FakeElement('body');
  const html = new FakeElement('html');

  globalThis.document = {
    getElementById: id => {
      if (id === 'app') return app;
      if (id === 'main-content') return main;
      return null;
    },
    createElement: tag => new FakeElement(tag),
    documentElement: html,
    head,
    body,
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    activeElement: null,
    visibilityState: 'visible'
  };

  globalThis.window = {
    matchMedia: () => ({ matches: matchesDesktop, addEventListener() {}, addListener() {} }),
    addEventListener() {},
    dispatchEvent() { return true; },
    location: { href: 'http://localhost/' }
  };

  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  };
  globalThis.requestAnimationFrame = callback => callback();

  return { app, main, head, body };
}

test('mobile startup renders layout and activities instead of a black screen', async () => {
  installMemoryStorage();
  const { app, main } = setupDom(false);

  const { initRouter } = await import('../src/router.js');
  initRouter();

  assert.ok(app.innerHTML.includes('layout'), 'layout must be rendered');
  assert.ok(app.innerHTML.includes('tab-bar'), 'tab bar must be rendered');
  assert.ok(main.innerHTML.includes('mood-card'), 'activities screen must be rendered');
  assert.ok(main.innerHTML.length > 1000, 'activities screen must not be empty');
});
