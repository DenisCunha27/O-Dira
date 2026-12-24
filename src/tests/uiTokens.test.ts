import { test } from 'vitest';
import assert from 'node:assert/strict';
import { computeContrastColor } from '../core/data/settingsDefaults';
import { computeSliderPercent, stepSliderValue } from '../shared/utils/uiHelpers';

test('computeContrastColor returns readable foreground for dark and light accents', () => {
  assert.equal(computeContrastColor('#3B82F6'), '#FFFFFF');
  assert.equal(computeContrastColor('#1D4ED8'), '#FFFFFF');
  assert.equal(computeContrastColor('#000000'), '#FFFFFF');
  assert.equal(computeContrastColor('#FACC15'), '#0F172A');
  assert.equal(computeContrastColor('#38BDF8'), '#0F172A');
  assert.equal(computeContrastColor('#FFFFFF'), '#0F172A');
  assert.equal(computeContrastColor('#FFF'), '#0F172A');
  assert.equal(computeContrastColor('#000'), '#FFFFFF');
});

test('computeSliderPercent clamps and handles edge spans cleanly', () => {
  assert.equal(computeSliderPercent(50, 0, 100), 50);
  assert.equal(computeSliderPercent(-20, 0, 100), 0);
  assert.equal(computeSliderPercent(150, 0, 100), 100);
  assert.equal(computeSliderPercent(0, -10, 10), 50);
  assert.equal(computeSliderPercent(5, 10, 10), 0);
});

test('stepSliderValue applies fine and Shift 5x steps without float drift', () => {
  assert.equal(stepSliderValue(0.1, 0, 1, 0.1, 1), 0.2);
  assert.equal(stepSliderValue(0.2, 0, 1, 0.1, 1), 0.3);
  assert.equal(stepSliderValue(0.5, 0, 1, 0.05, 1, 5), 0.75);
  assert.equal(stepSliderValue(0.95, 0, 1, 0.1, 1, 5), 1);
  assert.equal(stepSliderValue(2, 0, 100, 5, -1, 5), 0);
});
