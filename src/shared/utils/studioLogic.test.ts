import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import {
  computeAlignedDeltas,
  computeDistributeDeltas,
  computeSnapGuides,
  computeTimelineLayout,
  findClipAtTime,
  flipVectorShape,
  formatTimecode,
  recomputePathBounds,
  reorderById,
  resizeRectByHandle,
  resizeVectorShape,
  simplifyPathPoints,
  splitClipAtTimelineTime,
  translateVectorShape,
  trimClipEdge,
} from './studioLogic';
import type { StudioFilmClip, StudioVectorShape } from '../../core/types/vault';

describe('VectorCraft & FigCraft pure geometry', () => {
  it('translates freehand path points along with x and y', () => {
    const pathShape: StudioVectorShape = {
      id: 'p1',
      name: 'Traço',
      kind: 'path',
      x: 10,
      y: 20,
      width: 40,
      height: 30,
      fill: 'none',
      stroke: '#fff',
      strokeWidth: 4,
      opacity: 1,
      rotation: 0,
      points: [
        { x: 10, y: 20 },
        { x: 50, y: 50 },
      ],
    };
    const moved = translateVectorShape(pathShape, 25, -10);
    assert.equal(moved.x, 35);
    assert.equal(moved.y, 10);
    assert.deepEqual(moved.points, [
      { x: 35, y: 10 },
      { x: 75, y: 40 },
    ]);
  });

  it('resizes rectangles from all handles and respects aspect lock', () => {
    const nw = resizeRectByHandle({ x: 100, y: 100, width: 100, height: 100 }, 'nw', -20, -30);
    assert.deepEqual(nw, { x: 80, y: 70, width: 120, height: 130 });

    const locked = resizeRectByHandle(
      { x: 0, y: 0, width: 200, height: 100 },
      'se',
      100,
      10,
      { lockAspect: true }
    );
    assert.equal(locked.width, 300);
    assert.equal(locked.height, 150);
  });

  it('scales path anchor points proportionally on resize', () => {
    const shape: StudioVectorShape = {
      id: 'p2',
      name: 'Traço',
      kind: 'path',
      x: 10,
      y: 10,
      width: 100,
      height: 50,
      fill: 'none',
      stroke: '#fff',
      strokeWidth: 4,
      opacity: 1,
      rotation: 0,
      points: [
        { x: 10, y: 10 },
        { x: 110, y: 60 },
      ],
    };
    const resized = resizeVectorShape(shape, 'se', 100, 50);
    assert.equal(resized.width, 200);
    assert.equal(resized.height, 100);
    assert.deepEqual(resized.points, [
      { x: 10, y: 10 },
      { x: 210, y: 110 },
    ]);
  });

  it('simplifies collinear path points via RDP and flips path horizontally', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 10, y: 0.2 },
      { x: 20, y: -0.1 },
      { x: 30, y: 0 },
      { x: 30, y: 40 },
    ];
    const simple = simplifyPathPoints(pts, 2);
    assert.equal(simple.length, 3);

    const shape: StudioVectorShape = recomputePathBounds(
      {
        id: 'f1',
        name: 'P',
        kind: 'path',
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        fill: 'none',
        stroke: '#fff',
        strokeWidth: 2,
        opacity: 1,
        rotation: 0,
      },
      [
        { x: 10, y: 0 },
        { x: 30, y: 20 },
      ]
    );
    const flipped = flipVectorShape(shape, 'h');
    assert.deepEqual(flipped.points, [
      { x: 30, y: 0 },
      { x: 10, y: 20 },
    ]);
  });

  it('computes smart snap guides, alignment, distribution, and reorderById', () => {
    const snapped = computeSnapGuides(
      { x: 48, y: 100, width: 100, height: 40 },
      [{ x: 0, y: 0, width: 200, height: 200 }],
      6
    );
    assert.equal(snapped.x, 50); // centered horizontally on 200px artboard
    assert.equal(snapped.y, 100); // top edge aligns with vertical center (100)
    assert.equal(snapped.guides.length, 2);
    assert.ok(snapped.guides.some((g) => g.axis === 'x' && g.pos === 100 && g.kind === 'center'));
    assert.ok(snapped.guides.some((g) => g.axis === 'y' && g.pos === 100 && g.kind === 'center'));

    const aligned = computeAlignedDeltas(
      [
        { id: 'a', x: 10, y: 10, width: 40, height: 20 },
        { id: 'b', x: 90, y: 50, width: 60, height: 20 },
      ],
      'left'
    );
    assert.equal(aligned.a.dx, 0);
    assert.equal(aligned.b.dx, -80);

    const dist = computeDistributeDeltas(
      [
        { id: 'a', x: 0, y: 0, width: 20, height: 20 },
        { id: 'b', x: 30, y: 0, width: 20, height: 20 },
        { id: 'c', x: 100, y: 0, width: 20, height: 20 },
      ],
      'x'
    );
    assert.equal(dist.b.dx, 20); // 0..20, 50..70, 100..120

    const reordered = reorderById([{ id: '1' }, { id: '2' }, { id: '3' }], '3', '1', 'before');
    assert.deepEqual(
      reordered.map((r) => r.id),
      ['3', '1', '2']
    );
  });
});

describe('FilmCraft timeline math', () => {
  const sampleClips: StudioFilmClip[] = [
    {
      id: 'c1',
      name: 'Intro',
      kind: 'title',
      duration: 4,
      trimStart: 0,
      trimEnd: 4,
      filter: 'none',
      speed: 2, // effective 2s
    },
    {
      id: 'c2',
      name: 'Cena',
      kind: 'video',
      duration: 10,
      trimStart: 1,
      trimEnd: 6,
      filter: 'none',
      speed: 1, // effective 5s
    },
  ];

  it('computes cumulative layout and finds exact source timestamp at playhead', () => {
    const layout = computeTimelineLayout(sampleClips);
    assert.equal(layout.totalDuration, 7);
    const hit = findClipAtTime(sampleClips, 4.5);
    assert.ok(hit);
    assert.equal(hit.span.clip.id, 'c2');
    assert.equal(hit.sourceTime, 3.5); // 1 + (4.5 - 2)
  });

  it('splits clip accurately at timeline playhead respecting speed', () => {
    const withFade: StudioFilmClip[] = [
      { ...sampleClips[0], transition: 'fade' },
      sampleClips[1],
    ];
    const res = splitClipAtTimelineTime(withFade, 1, () => 'c1_part2');
    assert.equal(res.createdId, 'c1_part2');
    assert.equal(res.clips.length, 3);
    assert.equal(res.clips[0].trimEnd, 2); // 1s at 2x speed = 2s source
    assert.equal(res.clips[1].trimStart, 2);
    assert.equal(res.clips[1].trimEnd, 4);
    assert.equal(res.clips[1].transition, 'none');
  });

  it('trims video and image edges safely within bounds and formats timecode', () => {
    const trimmedVid = trimClipEdge(sampleClips[1], 'left', -5);
    assert.equal(trimmedVid.trimStart, 0);
    const trimmedVidRight = trimClipEdge(sampleClips[1], 'right', 20);
    assert.equal(trimmedVidRight.trimEnd, 10);
    assert.equal(formatTimecode(65.4), '01:05.4');
  });
});
