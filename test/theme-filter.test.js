import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_FILTER_STRENGTH,
  getThemeFilter
} from '../src/utils/theme-filter.js';

test('theme photo filter is applied at about 10% strength', () => {
  assert.equal(THEME_FILTER_STRENGTH, 0.1);
  assert.equal(getThemeFilter('noir'), 'grayscale(0.085) contrast(1.006)');
  assert.equal(getThemeFilter('neon'), 'contrast(1.008) saturate(1.02) hue-rotate(30deg)');
  assert.equal(getThemeFilter('ember'), 'sepia(0.032) saturate(1.012) hue-rotate(-2deg)');
});

test('neutral and unknown themes have no photo filter', () => {
  assert.equal(getThemeFilter('dark'), 'none');
  assert.equal(getThemeFilter('light'), 'none');
  assert.equal(getThemeFilter('unknown'), 'none');
});
