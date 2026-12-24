import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  clampPopupLeft,
  closeReferenceTab,
  cycleCreationMode,
  cycleMobileGuideMode,
  cycleMobileVectorGuideMode,
  isNearPolygonStart,
  MOBILE_PAINT_TOOLS,
  MOBILE_SELECT_TOOLS,
  MOBILE_VECTOR_DRAW_TOOLS,
  MOBILE_VECTOR_NAV_TOOLS,
  MOBILE_VECTOR_SHAPE_TOOLS,
  openReferenceTab,
  popPolygonalLassoVertex,
  pushRecentColor,
  stepMobileToolGroup,
  stepPolygonalLasso,
} from './pixelStudioHelpers';

test('polygonal lasso places vertices, closes near first vertex, and pops last vertex', () => {
  let pts = stepPolygonalLasso([], { x: 10, y: 10 }, 12);
  assert.equal(pts.closed, false);
  assert.equal(pts.points.length, 1);

  // Too few points to close even if near start
  assert.equal(isNearPolygonStart(pts.points, { x: 12, y: 12 }, 12), false);

  pts = stepPolygonalLasso(pts.points, { x: 110, y: 10 }, 12);
  pts = stepPolygonalLasso(pts.points, { x: 110, y: 110 }, 12);
  assert.equal(pts.points.length, 3);
  assert.equal(pts.closed, false);

  // Exact duplicate click is ignored
  const dup = stepPolygonalLasso(pts.points, { x: 110, y: 110 }, 12);
  assert.equal(dup.points.length, 3);

  // Clicking near start closes the polygon
  assert.equal(isNearPolygonStart(pts.points, { x: 16, y: 14 }, 12), true);
  const closed = stepPolygonalLasso(pts.points, { x: 16, y: 14 }, 12);
  assert.equal(closed.closed, true);
  assert.equal(closed.points.length, 3);

  // Pop removes last vertex cleanly
  const popped = popPolygonalLassoVertex(pts.points);
  assert.equal(popped.length, 2);
  assert.deepEqual(popPolygonalLassoVertex([{ x: 1, y: 1 }]), []);
});

test('pushRecentColor normalizes, deduplicates case-insensitively, and caps length', () => {
  const base = ['#EF4444', '#3B82F6', '#10B981'];
  assert.deepEqual(pushRecentColor(base, '#3b82f6'), ['#3B82F6', '#EF4444', '#10B981']);
  assert.deepEqual(pushRecentColor(base, 'not-a-hex'), base);

  let list: string[] = [];
  for (let i = 0; i < 12; i++) {
    const hex = `#0000${i.toString(16).padStart(2, '0')}`;
    list = pushRecentColor(list, hex, 6);
  }
  assert.equal(list.length, 6);
  assert.equal(list[0], '#00000B');
});

test('reference tab helpers open unique tabs and choose adjacent tab on close', () => {
  let state = openReferenceTab([], 'img-1');
  assert.equal(state.tabs.length, 1);
  assert.equal(state.activeTabId, 'img-1');

  // Re-opening existing item activates it without duplicating
  const reopen = openReferenceTab(state.tabs, 'img-1');
  assert.equal(reopen.tabs.length, 1);
  assert.equal(reopen.activeTabId, 'img-1');

  state = openReferenceTab(state.tabs, 'img-2');
  state = openReferenceTab(state.tabs, 'img-3');
  assert.equal(state.tabs.length, 3);
  assert.equal(state.activeTabId, 'img-3');

  // Closing active last tab falls back to img-2
  const afterCloseLast = closeReferenceTab(state.tabs, state.activeTabId, 'img-3');
  assert.deepEqual(
    afterCloseLast.tabs.map((t) => t.id),
    ['img-1', 'img-2']
  );
  assert.equal(afterCloseLast.activeTabId, 'img-2');

  // Closing inactive tab keeps active tab unchanged
  const afterCloseInactive = closeReferenceTab(
    afterCloseLast.tabs,
    afterCloseLast.activeTabId,
    'img-1'
  );
  assert.equal(afterCloseInactive.activeTabId, 'img-2');

  // Closing the final tab clears activeTabId
  const afterCloseAll = closeReferenceTab(
    afterCloseInactive.tabs,
    afterCloseInactive.activeTabId,
    'img-2'
  );
  assert.equal(afterCloseAll.tabs.length, 0);
  assert.equal(afterCloseAll.activeTabId, null);
});

test('cycleCreationMode toggles pixel -> vector -> personagem -> pixel', () => {
  assert.equal(cycleCreationMode('pixel'), 'vector');
  assert.equal(cycleCreationMode('vector'), 'personagem');
  assert.equal(cycleCreationMode('personagem'), 'pixel');
});

test('stepMobileToolGroup activates remembered tool first and cycles when already active', () => {
  // Starting on brush: tapping paint group cycles brush -> eraser -> pipette -> fill -> brush
  assert.equal(stepMobileToolGroup('brush', 'brush', MOBILE_PAINT_TOOLS), 'eraser');
  assert.equal(stepMobileToolGroup('eraser', 'eraser', MOBILE_PAINT_TOOLS), 'pipette');
  assert.equal(stepMobileToolGroup('pipette', 'pipette', MOBILE_PAINT_TOOLS), 'fill');
  assert.equal(stepMobileToolGroup('fill', 'fill', MOBILE_PAINT_TOOLS), 'brush');

  // Switching from brush to select group activates remembered select tool without skipping
  assert.equal(stepMobileToolGroup('brush', 'lasso', MOBILE_SELECT_TOOLS), 'lasso');
  assert.equal(stepMobileToolGroup('brush', 'wand', MOBILE_SELECT_TOOLS), 'wand');

  // Repeat taps inside select group cycle lasso -> wand -> transform -> lasso
  assert.equal(stepMobileToolGroup('lasso', 'lasso', MOBILE_SELECT_TOOLS), 'wand');
  assert.equal(stepMobileToolGroup('wand', 'wand', MOBILE_SELECT_TOOLS), 'transform');
  assert.equal(stepMobileToolGroup('transform', 'transform', MOBILE_SELECT_TOOLS), 'lasso');
});

test('cycleMobileGuideMode walks symmetry rulers and assistants in a single cycle', () => {
  let state = { symmetry: 'none' as const, assistant: 'none' as const };
  const expected: Array<{ symmetry: string; assistant: string }> = [
    { symmetry: 'mirrorX', assistant: 'none' },
    { symmetry: 'mirrorXY', assistant: 'none' },
    { symmetry: 'radial6', assistant: 'none' },
    { symmetry: 'none', assistant: 'persp1' },
    { symmetry: 'none', assistant: 'persp2' },
    { symmetry: 'none', assistant: 'parallel' },
    { symmetry: 'none', assistant: 'ellipse' },
    { symmetry: 'none', assistant: 'none' },
  ];
  for (const exp of expected) {
    state = cycleMobileGuideMode(state) as typeof state;
    assert.deepEqual(state, exp);
  }
  // Dual active state (e.g. from desktop shortcuts) resets cleanly to off
  assert.deepEqual(cycleMobileGuideMode({ symmetry: 'mirrorX', assistant: 'persp1' }), {
    symmetry: 'none',
    assistant: 'none',
  });
});

test('vector mobile tool groups and guide cycle work cleanly', () => {
  assert.equal(stepMobileToolGroup('select', 'select', MOBILE_VECTOR_NAV_TOOLS), 'pan');
  assert.equal(stepMobileToolGroup('pan', 'pan', MOBILE_VECTOR_NAV_TOOLS), 'select');

  assert.equal(stepMobileToolGroup('select', 'pen', MOBILE_VECTOR_DRAW_TOOLS), 'pen');
  assert.equal(stepMobileToolGroup('pen', 'pen', MOBILE_VECTOR_DRAW_TOOLS), 'freehand');
  assert.equal(stepMobileToolGroup('freehand', 'freehand', MOBILE_VECTOR_DRAW_TOOLS), 'text');
  assert.equal(stepMobileToolGroup('text', 'text', MOBILE_VECTOR_DRAW_TOOLS), 'pen');

  assert.equal(stepMobileToolGroup('select', 'rect', MOBILE_VECTOR_SHAPE_TOOLS), 'rect');
  assert.equal(stepMobileToolGroup('rect', 'rect', MOBILE_VECTOR_SHAPE_TOOLS), 'ellipse');
  assert.equal(stepMobileToolGroup('line', 'line', MOBILE_VECTOR_SHAPE_TOOLS), 'rect');

  let g = { symmetryX: false, showGrid: false, snapEnabled: true };
  g = cycleMobileVectorGuideMode(g);
  assert.deepEqual(g, { symmetryX: false, showGrid: true, snapEnabled: true });
  g = cycleMobileVectorGuideMode(g);
  assert.deepEqual(g, { symmetryX: true, showGrid: false, snapEnabled: true });
  g = cycleMobileVectorGuideMode(g);
  assert.deepEqual(g, { symmetryX: true, showGrid: true, snapEnabled: true });
  g = cycleMobileVectorGuideMode(g);
  assert.deepEqual(g, { symmetryX: false, showGrid: false, snapEnabled: false });
  g = cycleMobileVectorGuideMode(g);
  assert.deepEqual(g, { symmetryX: false, showGrid: false, snapEnabled: true });
});

test('clampPopupLeft keeps long-press mini popup within mobile viewport edges', () => {
  // Near left edge
  assert.equal(clampPopupLeft(24, 180, 390, 8), 8);
  // Centered cleanly
  assert.equal(clampPopupLeft(195, 180, 390, 8), 105);
  // Near right edge
  assert.equal(clampPopupLeft(370, 180, 390, 8), 202);
});
