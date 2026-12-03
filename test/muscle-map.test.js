import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMuscleMap, muscleLabel } from '../src/views/muscle-map.js';

test('muscle map renders front and back segments', () => {
  const front = renderMuscleMap({ side: 'front', intensities: { chest: 2 } });
  const back = renderMuscleMap({ side: 'back', intensities: { lats: 3 } });

  assert.ok(front.includes('/assets/muscles.svg'));
  assert.ok(front.includes('data-muscle="chest"'));
  assert.ok(front.includes('data-muscle="abs"'));
  assert.ok(front.includes('data-intensity="2"'));
  assert.ok(back.includes('data-muscle="lats"'));
  assert.ok(back.includes('data-muscle="glutes"'));
  assert.ok(back.includes('data-intensity="3"'));
  assert.equal(front.includes('data-muscle="lats"'), false);
});

test('planned map is not interactive and uses planned tone', () => {
  const html = renderMuscleMap({
    side: 'back',
    intensities: { lats: 3 },
    tone: 'planned',
    interactive: false
  });

  assert.ok(html.includes('is-planned'));
  assert.equal(html.includes('tabindex="0"'), false);
  assert.equal(html.includes('muscle-label'), false);
});

test('interactive muscle map is driven by clickable labels', () => {
  const html = renderMuscleMap({ side: 'front', intensities: { chest: 2 }, interactive: true });

  assert.ok(html.includes('class="muscle-label"'));
  assert.ok(html.includes('data-muscle="chest"'));
  assert.ok(html.includes('muscle-label-hit'));
  assert.equal(html.includes('muscle-segment" data-muscle="chest" data-side="front" tabindex'), false);
});

test('maps clip the anatomy base to a single figure', () => {
  const front = renderMuscleMap({ side: 'front', interactive: false });
  const back = renderMuscleMap({ side: 'back', interactive: false });

  assert.ok(front.includes('<rect x="0" y="0" width="203"'));
  assert.ok(back.includes('<rect x="204" y="0" width="203"'));
});

test('muscle labels are human readable', () => {
  assert.equal(muscleLabel('lats'), 'Широчайшие');
  assert.equal(muscleLabel('unknown'), 'unknown');
});
