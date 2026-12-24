import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  adjustHexLightness,
  resolveKritaPixelShortcut,
  resolveKritaVectorShortcut,
  stepBrushOpacity,
  stepBrushSize,
} from './kritaShortcuts';
import { hexToHsv } from './visualLogic';

test('resolveKritaPixelShortcut maps core Krita tool shortcuts', () => {
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'b' }), { type: 'tool', tool: 'brush' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'e' }), { type: 'toggleEraser' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'p' }), { type: 'tool', tool: 'pipette' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'f' }), { type: 'tool', tool: 'fill' });
  assert.equal(resolveKritaPixelShortcut({ key: 'g' }), null);
  assert.deepEqual(resolveKritaPixelShortcut({ key: 's' }), { type: 'tool', tool: 'lasso' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'q' }), { type: 'tool', tool: 'wand' });
  assert.equal(resolveKritaPixelShortcut({ key: 'r', ctrlKey: true }), null);
  assert.deepEqual(resolveKritaPixelShortcut({ key: 't', ctrlKey: true }), {
    type: 'tool',
    tool: 'transform',
  });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'v' }), {
    type: 'tool',
    tool: 'transform',
  });
  // Bare R opens reference popup rather than rectangular selection
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'r' }), { type: 'toggleRef' });
});

test('resolveKritaPixelShortcut maps brush size, opacity, color lightness, swap, reset, and previous preset', () => {
  assert.deepEqual(resolveKritaPixelShortcut({ key: '[' }), { type: 'brushSize', direction: -1 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: ']' }), { type: 'brushSize', direction: 1 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'i' }), { type: 'brushOpacity', delta: -0.1 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'o' }), { type: 'brushOpacity', delta: 0.1 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'k' }), { type: 'colorValue', delta: -0.08 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'l' }), { type: 'colorValue', delta: 0.08 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'x' }), { type: 'swapColor' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'd' }), { type: 'resetColor' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: '/' }), { type: 'prevPreset' });
});

test('resolveKritaPixelShortcut maps canvas modes, undo/redo, layers, frames, and zoom', () => {
  assert.equal(resolveKritaPixelShortcut({ key: 'w' }), null);
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'm' }), { type: 'cycleSymmetry' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'h' }), { type: 'cycleAssistant' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 't' }), { type: 'toggleTimeline' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'z', ctrlKey: true }), { type: 'undo' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'z', ctrlKey: true, shiftKey: true }), {
    type: 'redo',
  });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'y', ctrlKey: true }), { type: 'redo' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'a', ctrlKey: true, shiftKey: true }), {
    type: 'deselect',
  });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'Insert' }), { type: 'newLayer' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'g', ctrlKey: true }), { type: 'newGroup' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'j', ctrlKey: true }), {
    type: 'duplicateLayer',
  });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'PageUp' }), { type: 'stepLayer', delta: -1 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: 'PageDown' }), { type: 'stepLayer', delta: 1 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: ',' }), { type: 'stepFrame', delta: -1 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: '.' }), { type: 'stepFrame', delta: 1 });
  assert.deepEqual(resolveKritaPixelShortcut({ key: '1' }), { type: 'zoom', mode: '100' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: '2' }), { type: 'zoom', mode: 'fit' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: '+' }), { type: 'zoom', mode: 'in' });
  assert.deepEqual(resolveKritaPixelShortcut({ key: '-' }), { type: 'zoom', mode: 'out' });
});

test('resolveKritaPixelShortcut ignores inputs and editable elements', () => {
  assert.equal(resolveKritaPixelShortcut({ key: 'b', targetTagName: 'INPUT' }), null);
  assert.equal(resolveKritaPixelShortcut({ key: 'e', targetTagName: 'TEXTAREA' }), null);
  assert.equal(resolveKritaPixelShortcut({ key: 'w', targetTagName: 'SELECT' }), null);
  assert.equal(
    resolveKritaPixelShortcut({ key: 'f', targetTagName: 'DIV', targetIsContentEditable: true }),
    null
  );
});

test('resolveKritaVectorShortcut maps Krita-aligned vector tools and modes', () => {
  assert.deepEqual(resolveKritaVectorShortcut({ key: 'b' }), { type: 'tool', tool: 'freehand' });
  assert.deepEqual(resolveKritaVectorShortcut({ key: 'p' }), { type: 'tool', tool: 'pen' });
  assert.deepEqual(resolveKritaVectorShortcut({ key: 'v' }), { type: 'tool', tool: 'select' });
  assert.deepEqual(resolveKritaVectorShortcut({ key: 'm' }), { type: 'toggleSymmetry' });
  assert.deepEqual(resolveKritaVectorShortcut({ key: 'w' }), { type: 'toggleGrid' });
  assert.deepEqual(resolveKritaVectorShortcut({ key: '1' }), { type: 'zoom', mode: '100' });
  assert.deepEqual(resolveKritaVectorShortcut({ key: '2' }), { type: 'zoom', mode: 'fit' });
  assert.deepEqual(resolveKritaVectorShortcut({ key: 'a', ctrlKey: true, shiftKey: true }), {
    type: 'deselect',
  });
});

test('stepBrushSize, stepBrushOpacity, and adjustHexLightness clamp and adjust cleanly', () => {
  assert.equal(stepBrushSize(1, -1), 1);
  assert.equal(stepBrushSize(8, 1), 10);
  assert.equal(stepBrushSize(8, -1), 7);
  assert.equal(stepBrushSize(96, 1), 96);

  assert.equal(stepBrushOpacity(1, -0.1), 0.9);
  assert.equal(stepBrushOpacity(0.1, -0.1), 0.1);
  assert.equal(stepBrushOpacity(0.95, 0.1), 1);

  const darker = adjustHexLightness('#3B82F6', -0.15);
  const lighter = adjustHexLightness('#3B82F6', 0.15);
  assert.ok(hexToHsv(darker).v < hexToHsv('#3B82F6').v);
  assert.ok(hexToHsv(lighter).v > hexToHsv('#3B82F6').v);
});
