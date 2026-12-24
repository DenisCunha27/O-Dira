import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  applyTransformToSelection,
  applyTransformToStrokes,
  computeHandleTransformDrag,
  computeTransformBounds,
  createInitialTransformState,
  getTransformOverlayGeometry,
  hitTestTransformHandle,
  inverseTransformPoint,
  isTransformIdentity,
  partitionTransformStrokes,
  transformPoint,
} from './pixelTransform';
import type { VisualPaintLayer } from '../../core/types/vault';

const sampleStrokes: VisualPaintLayer['strokes'] = [
  {
    id: 's1',
    tool: 'brush',
    color: '#EF4444',
    size: 10,
    opacity: 1,
    points: [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 200, y: 200 },
    ],
  },
  {
    id: 's2',
    tool: 'brush',
    color: '#3B82F6',
    size: 8,
    opacity: 1,
    points: [
      { x: 400, y: 400 },
      { x: 460, y: 440 },
    ],
  },
];

test('computeTransformBounds computes tight stroke bounds and respects active selection', () => {
  const full = computeTransformBounds({
    strokes: sampleStrokes,
    selection: null,
    canvasWidth: 800,
    canvasHeight: 600,
  });
  assert.ok(full);
  assert.ok(full.x < 100 && full.y < 100);
  assert.ok(full.x + full.w > 460 && full.y + full.h > 440);

  const selBounds = computeTransformBounds({
    strokes: sampleStrokes,
    selection: { kind: 'rect', x: 80, y: 80, w: 140, h: 140 },
    canvasWidth: 800,
    canvasHeight: 600,
  });
  assert.deepEqual(selBounds, { x: 80, y: 80, w: 140, h: 140 });

  const empty = computeTransformBounds({
    strokes: [],
    selection: null,
    canvasWidth: 800,
    canvasHeight: 600,
  });
  assert.equal(empty, null);
});

test('transformPoint and inverseTransformPoint round-trip accurately with translate, scale, flip, and rotate', () => {
  const state = {
    ...createInitialTransformState({ x: 100, y: 100, w: 100, h: 80 }),
    tx: 45,
    ty: -30,
    scaleX: -1.5,
    scaleY: 0.75,
    rotationDeg: 37,
  };
  const orig = { x: 125, y: 165 };
  const mapped = transformPoint(orig, state);
  const back = inverseTransformPoint(mapped, state);
  assert.ok(Math.abs(back.x - orig.x) < 1e-6);
  assert.ok(Math.abs(back.y - orig.y) < 1e-6);
});

test('computeHandleTransformDrag pins opposite corner on SE scale and honors aspect lock', () => {
  const start = createInitialTransformState({ x: 100, y: 100, w: 100, h: 100 });
  const nwBefore = transformPoint({ x: 100, y: 100 }, start);

  const scaled = computeHandleTransformDrag({
    startState: start,
    handle: 'se',
    startPointer: { x: 200, y: 200 },
    currentPointer: { x: 300, y: 250 },
    shiftKey: false,
  });
  const nwAfter = transformPoint({ x: 100, y: 100 }, scaled);
  const seAfter = transformPoint({ x: 200, y: 200 }, scaled);

  assert.ok(Math.abs(nwAfter.x - nwBefore.x) < 1e-5);
  assert.ok(Math.abs(nwAfter.y - nwBefore.y) < 1e-5);
  assert.ok(Math.abs(seAfter.x - 300) < 1e-5);
  assert.ok(Math.abs(seAfter.y - 250) < 1e-5);
  assert.ok(Math.abs(scaled.scaleX - 2) < 1e-5);
  assert.ok(Math.abs(scaled.scaleY - 1.5) < 1e-5);

  const locked = computeHandleTransformDrag({
    startState: { ...start, lockAspect: true },
    handle: 'se',
    startPointer: { x: 200, y: 200 },
    currentPointer: { x: 300, y: 250 },
  });
  assert.ok(Math.abs(locked.scaleX - locked.scaleY) < 1e-5);
});

test('computeHandleTransformDrag rotates with optional 15-degree shift snap and constrains move', () => {
  const start = createInitialTransformState({ x: 100, y: 100, w: 100, h: 100 });
  // Center is (150, 150)
  const rotated = computeHandleTransformDrag({
    startState: start,
    handle: 'rotate',
    startPointer: { x: 150, y: 70 },
    currentPointer: { x: 230, y: 150 },
  });
  assert.ok(Math.abs(rotated.rotationDeg - 90) < 1e-4);

  const snapped = computeHandleTransformDrag({
    startState: start,
    handle: 'rotate',
    startPointer: { x: 150, y: 70 },
    currentPointer: { x: 175, y: 75 },
    shiftKey: true,
  });
  assert.equal(snapped.rotationDeg % 15, 0);

  const movedAxis = computeHandleTransformDrag({
    startState: start,
    handle: 'move',
    startPointer: { x: 150, y: 150 },
    currentPointer: { x: 220, y: 162 },
    shiftKey: true,
  });
  assert.equal(movedAxis.tx, 70);
  assert.equal(movedAxis.ty, 0);
});

test('hitTestTransformHandle detects rotate knob, corners, and interior move region', () => {
  const state = createInitialTransformState({ x: 100, y: 100, w: 120, h: 80 });
  const geom = getTransformOverlayGeometry(state, 28);

  assert.equal(hitTestTransformHandle(geom.handles.rotate, state, 12, 28), 'rotate');
  assert.equal(hitTestTransformHandle(geom.handles.nw, state, 12, 28), 'nw');
  assert.equal(hitTestTransformHandle(geom.handles.se, state, 12, 28), 'se');
  assert.equal(hitTestTransformHandle({ x: 160, y: 140 }, state, 12, 28), 'move');
  assert.equal(hitTestTransformHandle({ x: 10, y: 10 }, state, 12, 28), null);
});

test('applyTransformToStrokes transforms only targeted strokes and preserves untouched strokes', () => {
  const selection = { kind: 'rect' as const, x: 80, y: 80, w: 150, h: 150 };
  const { targetIds } = partitionTransformStrokes(sampleStrokes, selection);
  assert.equal(targetIds.has('s1'), true);
  assert.equal(targetIds.has('s2'), false);

  const state = {
    ...createInitialTransformState({ x: 80, y: 80, w: 150, h: 150 }),
    tx: 50,
    ty: 25,
    scaleX: 2,
    scaleY: 2,
  };
  assert.equal(isTransformIdentity(state), false);

  const nextStrokes = applyTransformToStrokes(sampleStrokes, state, targetIds);
  assert.equal(nextStrokes[0].size, 20);
  assert.deepEqual(nextStrokes[1], sampleStrokes[1]);

  const nextSel = applyTransformToSelection(selection, state);
  assert.ok(nextSel && nextSel.kind === 'rect');
  assert.equal(nextSel.w, 300);
  assert.equal(nextSel.h, 300);
});
