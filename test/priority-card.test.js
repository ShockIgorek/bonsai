import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPriorityTaskContent } from '../src/views/priority-card.js';

test('карточка без фото показывает плюс для загрузки', () => {
  const html = renderPriorityTaskContent(
    { id: 'a', name: 'Записать альбом', image: '' },
    { dimension: 'importance' }
  );

  assert.ok(html.includes('data-photo-add="a"'));
  assert.ok(html.includes('priority-photo-add'));
});

test('карточка с фото не показывает плюс', () => {
  const html = renderPriorityTaskContent(
    { id: 'a', name: 'Записать альбом', image: 'media-key' },
    { dimension: 'importance' }
  );

  assert.ok(!html.includes('data-photo-add'));
});
