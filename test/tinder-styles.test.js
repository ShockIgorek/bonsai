import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('встроенные стили Тиндера синтаксически сбалансированы', () => {
  const source = readFileSync(new URL('../src/views/tinder-view.js', import.meta.url), 'utf8');
  const start = source.indexOf('style.textContent = `');
  const end = source.indexOf('`;', start);
  assert.ok(start !== -1 && end !== -1, 'блок стилей Тиндера должен существовать');

  const css = source.slice(start + 'style.textContent = `'.length, end);
  const open = (css.match(/\{/g) || []).length;
  const close = (css.match(/\}/g) || []).length;

  assert.equal(open, close, 'лишняя или пропущенная фигурная скобка ломает всю вёрстку');
});
