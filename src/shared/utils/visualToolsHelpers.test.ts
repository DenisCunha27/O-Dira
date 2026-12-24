import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  buildNonDestructiveFilterCss,
  buildStudioAdjustFilterCss,
  buildStudioAdjustTransformCss,
  computeKritaBrushPreviewPx,
  DEFAULT_STUDIO_ADJUST,
  distancePointToSegment,
  doesPointHitStroke,
  getContrastInkForHex,
  hasActiveStudioAdjustments,
  mergeCssFilters,
  normalizeHexColor,
} from './visualToolsHelpers';

test('normalizeHexColor handles 3-digit, 6-digit, missing hash, and invalid input', () => {
  assert.equal(normalizeHexColor('f0a'), '#FF00AA');
  assert.equal(normalizeHexColor('#3b82f6'), '#3B82F6');
  assert.equal(normalizeHexColor('  10b981  '), '#10B981');
  assert.equal(normalizeHexColor('not-a-hex', '#ef4444'), '#EF4444');
});

test('getContrastInkForHex picks readable text ink for light vs dark colors', () => {
  assert.equal(getContrastInkForHex('#FFFFFF'), '#0F172A');
  assert.equal(getContrastInkForHex('#F59E0B'), '#0F172A');
  assert.equal(getContrastInkForHex('#0F172A'), '#FFFFFF');
  assert.equal(getContrastInkForHex('#6366F1'), '#FFFFFF');
});

test('doesPointHitStroke detects points near segments and ignores distant points', () => {
  const stroke = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
  ];
  assert.equal(distancePointToSegment(50, 5, 0, 0, 100, 0), 5);
  assert.equal(doesPointHitStroke(stroke, { x: 50, y: 10 }, 14), true);
  assert.equal(doesPointHitStroke(stroke, { x: 105, y: 60 }, 14), true);
  assert.equal(doesPointHitStroke(stroke, { x: 40, y: 60 }, 14), false);
  assert.equal(doesPointHitStroke([], { x: 0, y: 0 }, 14), false);
});

test('buildNonDestructiveFilterCss returns none at defaults and builds filter list when modified', () => {
  assert.equal(
    buildNonDestructiveFilterCss({ contrast: 100, hue: 0, saturate: 100, sepia: 0, shadow: 0 }),
    'none'
  );
  const css = buildNonDestructiveFilterCss({
    contrast: 120,
    hue: 45,
    saturate: 140,
    sepia: 20,
    shadow: 8,
  });
  assert.match(css, /contrast\(120%\)/);
  assert.match(css, /hue-rotate\(45deg\)/);
  assert.match(css, /saturate\(140%\)/);
  assert.match(css, /sepia\(20%\)/);
  assert.match(css, /drop-shadow\(0 4px 8px/);
});

test('buildStudioAdjustFilterCss respects adjustment layer toggles and compareOriginal', () => {
  assert.equal(buildStudioAdjustFilterCss(DEFAULT_STUDIO_ADJUST), 'none');
  assert.equal(hasActiveStudioAdjustments(DEFAULT_STUDIO_ADJUST), false);

  const modified = {
    ...DEFAULT_STUDIO_ADJUST,
    brightness: 120,
    contrast: 115,
    saturate: 130,
    hue: -15,
    sepia: 20,
  };
  assert.equal(hasActiveStudioAdjustments(modified), true);
  const fullCss = buildStudioAdjustFilterCss(modified);
  assert.match(fullCss, /brightness\(120%\)/);
  assert.match(fullCss, /contrast\(115%\)/);
  assert.match(fullCss, /saturate\(130%\)/);
  assert.match(fullCss, /hue-rotate\(-15deg\)/);
  assert.match(fullCss, /sepia\(20%\)/);

  const bcDisabled = buildStudioAdjustFilterCss({ ...modified, brightnessContrastEnabled: false });
  assert.doesNotMatch(bcDisabled, /brightness|contrast/);
  assert.match(bcDisabled, /saturate\(130%\)/);

  assert.equal(buildStudioAdjustFilterCss({ ...modified, compareOriginal: true }), 'none');
  assert.equal(mergeCssFilters('none', 'contrast(110%)', 'sepia(15%)'), 'contrast(110%) sepia(15%)');
});

test('buildStudioAdjustTransformCss builds rotation and flip transforms cleanly', () => {
  assert.equal(buildStudioAdjustTransformCss(DEFAULT_STUDIO_ADJUST), '');
  assert.equal(
    buildStudioAdjustTransformCss({ ...DEFAULT_STUDIO_ADJUST, rotate: 90, flipH: true }),
    'rotate(90deg) scale(-1, 1)'
  );
  assert.equal(
    buildStudioAdjustTransformCss({ ...DEFAULT_STUDIO_ADJUST, rotate: 90, flipH: true, compareOriginal: true }),
    ''
  );
});

test('computeKritaBrushPreviewPx scales with canvas zoom and clamps extreme sizes', () => {
  assert.equal(
    computeKritaBrushPreviewPx({ brushSize: 20, displayWidth: 500, canvasWidth: 1000, zoom: 1 }),
    10
  );
  assert.equal(
    computeKritaBrushPreviewPx({ brushSize: 20, displayWidth: 500, canvasWidth: 1000, zoom: 2 }),
    20
  );
  assert.equal(
    computeKritaBrushPreviewPx({ brushSize: 1, displayWidth: 400, canvasWidth: 2000, zoom: 0.5 }),
    4
  );
  assert.equal(
    computeKritaBrushPreviewPx({ brushSize: 300, displayWidth: 1200, canvasWidth: 400, zoom: 2 }),
    640
  );
});

