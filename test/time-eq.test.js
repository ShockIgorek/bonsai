import test from 'node:test';
import assert from 'node:assert/strict';
import { renderTimeEq } from '../src/views/time-eq.js';

function profile() {
  return {
    currentMinutes: 12 * 60,
    points: [
      { minutes: 9 * 60, type: 'actual', at: 1 },
      { minutes: 10 * 60, type: 'actual', at: 2 },
      { minutes: 18 * 60, type: 'subjective', at: null }
    ],
    curve: Array.from({ length: 145 }, (_, index) => ({
      minutes: index * 10,
      value: Math.max(0, 0.4 - Math.abs(index * 10 - 570) / 1440)
    }))
  };
}

test('time eq draws 24 grid segments', () => {
  const html = renderTimeEq(profile(), { interactive: true });
  assert.equal((html.match(/time-eq-grid-line/g) || []).length, 25);
  assert.equal((html.match(/time-eq-grid-line is-major/g) || []).length, 8);
});

test('time eq shows current time and point labels only in interactive mode', () => {
  const central = renderTimeEq(profile(), { interactive: true });
  const side = renderTimeEq(profile(), { interactive: false });

  assert.ok(central.includes('time-eq-now-label'));
  assert.equal((central.match(/time-eq-time/g) || []).length, 2);
  assert.ok(central.includes('12:00'));

  assert.equal(side.includes('time-eq-now-label'), false);
  assert.equal(side.includes('time-eq-time'), false);
});

test('time eq draws a drop line for every point', () => {
  const html = renderTimeEq(profile(), { interactive: true });
  assert.equal((html.match(/time-eq-drop/g) || []).length, 3);
});


test('legend and subjective marker are visible when enabled', () => {
  const html = renderTimeEq(profile(), { interactive: true, legend: true });

  assert.ok(html.includes('time-eq-legend'));
  assert.ok(html.includes('факт 2'));
  assert.ok(html.includes('предположение 1'));
  assert.equal((html.match(/time-eq-subjective-dot|is-subjective/g) || []).length > 0, true);
});
