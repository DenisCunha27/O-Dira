import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  canRestore3DFromGalleryItem,
  clampMannequinJoint,
  computeArtboardFit,
  computeMocapJoints,
  computePointerZoomPan,
  createMannequinInstance,
  deserializeScene3D,
  detectVisualFormatMode,
  findMoodBoardPath,
  hexToHsv,
  hexToRgba,
  hsvToHex,
  isAnimatedGalleryItem,
  KRITA_BRUSH_PRESETS,
  MANNEQUIN_BODY_PRESETS,
  MANNEQUIN_JOINT_META,
  mirrorPoseJoints,
  parseGallerySearchQuery,
  pushVisualRecentFile,
  serializeScene3D,
  smoothStrokePoints,
  stabilizePoint,
} from './visualLogic';
import {
  computeTooltipCoords,
  mergeAriaDescribedBy,
} from '../ui/AccessibleTooltip';
import type { MoodBoard, Scene3DData } from '../../core/types/vault';

test('detectVisualFormatMode separates raster vs vector formats strictly', () => {
  assert.equal(detectVisualFormatMode({ name: 'arte.png', mimeType: 'image/png' }), 'raster');
  assert.equal(detectVisualFormatMode({ name: 'foto.webp', mimeType: 'image/webp' }), 'raster');
  assert.equal(detectVisualFormatMode({ name: 'icone.svg', mimeType: 'image/svg+xml' }), 'vector');
  assert.equal(detectVisualFormatMode({ name: 'camada.svg' }), 'vector');
  assert.equal(detectVisualFormatMode({ hasVectorShapes: true }), 'vector');
});

test('Scene 3D serializes, deserializes and detects restorable gallery items', () => {
  const mannequin = createMannequinInstance('Referência A');
  const scene: Scene3DData = {
    id: 's3d_test',
    name: 'Cena Teste',
    bgColor: '#10141C',
    lightAzimuth: 45,
    lightElevation: 60,
    lightIntensity: 1.5,
    cameraPosition: [2, 2, 4],
    cameraTarget: [0, 1, 0],
    models: [mannequin],
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const raw = serializeScene3D(scene);
  const restored = deserializeScene3D(raw);
  assert.ok(restored);
  assert.equal(restored.models.length, 1);
  assert.equal(restored.models[0].name, 'Referência A');
  assert.equal(canRestore3DFromGalleryItem({ scene3dData: restored }), true);
  assert.equal(canRestore3DFromGalleryItem({}), false);
});

test('findMoodBoardPath resolves nested Milanote board hierarchy', () => {
  const boards: MoodBoard[] = [
    { id: 'b1', name: 'Raiz', cards: [], connectors: [], strokes: [], updatedAt: '' },
    { id: 'b2', parentBoardId: 'b1', name: 'Subquadro', cards: [], connectors: [], strokes: [], updatedAt: '' },
    { id: 'b3', parentBoardId: 'b2', name: 'Detalhe', cards: [], connectors: [], strokes: [], updatedAt: '' },
  ];
  const path = findMoodBoardPath(boards, 'b3');
  assert.deepEqual(
    path.map((b) => b.id),
    ['b1', 'b2', 'b3']
  );
});

test('pushVisualRecentFile deduplicates and limits recent entries', () => {
  let list = pushVisualRecentFile([], { tool: 'novo', targetId: 'p1', title: 'Arte 1' });
  list = pushVisualRecentFile(list, { tool: 'moodboard', targetId: 'mb1', title: 'Quadro' });
  list = pushVisualRecentFile(list, { tool: 'novo', targetId: 'p1', title: 'Arte 1 Atualizada' });
  assert.equal(list.length, 2);
  assert.equal(list[0].title, 'Arte 1 Atualizada');
});

test('Krita brush presets, stabilizer, smoothing, HSV and 3D joint clamps work deterministically', () => {
  assert.ok(KRITA_BRUSH_PRESETS.length >= 8);
  const stab = stabilizePoint({ x: 0, y: 0 }, { x: 100, y: 50 }, 80);
  assert.ok(stab.x > 18 && stab.x < 22);
  assert.ok(stab.y > 9 && stab.y < 11);

  const smoothed = smoothStrokePoints(
    [
      { x: 0, y: 0 },
      { x: 50, y: 100 },
      { x: 100, y: 0 },
    ],
    1
  );
  assert.ok(smoothed.length > 3);

  const hex = hsvToHex(210, 0.8, 0.9);
  const roundTrip = hexToHsv(hex);
  assert.ok(Math.abs(roundTrip.h - 210) < 3);

  const clamped = clampMannequinJoint('leftElbow', [-5, 2, 2]);
  assert.equal(clamped[0], -2.55);
  assert.equal(clamped[1], 0.35);
});

test('computeMocapJoints 67 preset animates alternating hands within joint limits', () => {
  const q1 = computeMocapJoints('67', 25);
  const q3 = computeMocapJoints('67', 75);

  // Anti-phase arms at 25% vs 75%
  assert.ok(q1.leftShoulder[0] < q1.rightShoulder[0]);
  assert.ok(q3.leftShoulder[0] > q3.rightShoulder[0]);

  // Elbows flexed upward for two-hand weighing gesture
  assert.ok(q1.leftElbow[0] < -1.0);
  assert.ok(q1.rightElbow[0] < -1.0);

  // Every joint stays finite and within declared anatomical limits
  for (const phase of [0, 25, 50, 75]) {
    const pose = computeMocapJoints('67', phase);
    for (const [jointKey, euler] of Object.entries(pose)) {
      const limits = MANNEQUIN_JOINT_META[jointKey];
      assert.ok(limits, `Missing limits for ${jointKey}`);
      for (let i = 0; i < 3; i++) {
        assert.ok(Number.isFinite(euler[i]));
        assert.ok(euler[i] >= limits.min[i] - 1e-6 && euler[i] <= limits.max[i] + 1e-6);
      }
    }
  }
});

test('AccessibleTooltip helpers merge aria-describedby and clamp viewport coordinates', () => {
  assert.equal(mergeAriaDescribedBy(undefined, undefined), undefined);
  assert.equal(mergeAriaDescribedBy('hint-1', 'cg-tip-1'), 'hint-1 cg-tip-1');
  assert.equal(mergeAriaDescribedBy('hint-1 cg-tip-1', 'cg-tip-1'), 'hint-1 cg-tip-1');

  const flipped = computeTooltipCoords(
    { top: 4, bottom: 28, left: 100, right: 160, width: 60, height: 24 },
    { width: 140, height: 40 },
    { width: 1280, height: 800 },
    'top'
  );
  assert.equal(flipped.actualSide, 'bottom');
  assert.ok(flipped.top >= 28);
  assert.ok(flipped.left >= 8);
});

test('computeArtboardFit scales artboards to 75%-85% of viewport and reports real zoom %', () => {
  const fitLandscape = computeArtboardFit({
    viewportWidth: 960,
    viewportHeight: 680,
    artboardWidth: 1200,
    artboardHeight: 900,
    fillRatio: 0.8,
  });
  assert.ok(fitLandscape.width >= 960 * 0.72 && fitLandscape.width <= 960 * 0.85);
  assert.ok(fitLandscape.height <= 680 * 0.85);
  assert.equal(fitLandscape.percent, Math.round(fitLandscape.scale * 100));

  const fitSquare = computeArtboardFit({
    viewportWidth: 1000,
    viewportHeight: 750,
    artboardWidth: 1080,
    artboardHeight: 1080,
  });
  assert.ok(fitSquare.height >= 750 * 0.75 && fitSquare.height <= 750 * 0.85);
  assert.equal(fitSquare.width, fitSquare.height);

  const pan = computePointerZoomPan({
    offsetFromCenterX: 120,
    offsetFromCenterY: -60,
    currentZoom: 1,
    nextZoom: 2,
    currentPan: { x: 0, y: 0 },
  });
  assert.deepEqual(pan, { x: -120, y: 60 });
});

test('All 3D mannequin presets and mocap frames respect anatomical elbow/knee flexion and limits', () => {
  // Elbows never hyperextend > 0; knees never bend forward < 0
  assert.equal(clampMannequinJoint('leftElbow', [1.2, 0, 0])[0], 0);
  assert.equal(clampMannequinJoint('rightElbow', [0.8, 0, 0])[0], 0);
  assert.equal(clampMannequinJoint('leftKnee', [-1.2, 0, 0])[0], 0);
  assert.equal(clampMannequinJoint('rightKnee', [-0.6, 0, 0])[0], 0);

  // Sentado preset must bring hips forward (< -1.2) and bend knees backward (> 1.2)
  assert.ok(MANNEQUIN_BODY_PRESETS.sentado.leftHip[0] < -1.2);
  assert.ok(MANNEQUIN_BODY_PRESETS.sentado.leftKnee[0] > 1.2);

  for (const [presetName, pose] of Object.entries(MANNEQUIN_BODY_PRESETS)) {
    assert.ok(pose.leftElbow[0] <= 0 && pose.rightElbow[0] <= 0, `${presetName} elbow hyperextended`);
    assert.ok(pose.leftKnee[0] >= 0 && pose.rightKnee[0] >= 0, `${presetName} knee bent forward`);
    for (const [k, v] of Object.entries(pose)) {
      const meta = MANNEQUIN_JOINT_META[k];
      assert.ok(meta);
      for (let i = 0; i < 3; i++) {
        assert.ok(v[i] >= meta.min[i] - 1e-6 && v[i] <= meta.max[i] + 1e-6, `${presetName}.${k}[${i}] out of range`);
      }
    }
  }

  for (const preset of ['idle', 'walk', 'run', 'jump', 'combat', '67'] as const) {
    for (const phase of [0, 25, 50, 75]) {
      const pose = computeMocapJoints(preset, phase);
      assert.ok(pose.leftElbow[0] <= 0 && pose.rightElbow[0] <= 0, `${preset}@${phase} elbow > 0`);
      assert.ok(pose.leftKnee[0] >= 0 && pose.rightKnee[0] >= 0, `${preset}@${phase} knee < 0`);
    }
  }

  const mirrored = mirrorPoseJoints(MANNEQUIN_BODY_PRESETS.heroico);
  assert.equal(mirrored.leftShoulder[0], MANNEQUIN_BODY_PRESETS.heroico.rightShoulder[0]);
  assert.equal(mirrored.leftShoulder[2], -MANNEQUIN_BODY_PRESETS.heroico.rightShoulder[2]);
  assert.equal(mirrored.rightHip[0], MANNEQUIN_BODY_PRESETS.heroico.leftHip[0]);
});

test('parseGallerySearchQuery parses @imagem, @video, @pessoa and free text combinations', () => {
  assert.deepEqual(parseGallerySearchQuery('@imagem'), {
    kindFilter: 'image',
    personQueries: [],
    textQuery: '',
  });
  assert.deepEqual(parseGallerySearchQuery('@video'), {
    kindFilter: 'video',
    personQueries: [],
    textQuery: '',
  });
  assert.deepEqual(parseGallerySearchQuery('@imagem @pessoa ana silva paisagem'), {
    kindFilter: 'image',
    personQueries: ['ana silva paisagem'],
    textQuery: '',
  });
  assert.deepEqual(parseGallerySearchQuery('@pessoa ana @video @pessoa joão'), {
    kindFilter: 'video',
    personQueries: ['ana', 'joão'],
    textQuery: '',
  });
  assert.deepEqual(parseGallerySearchQuery('praia @vídeo @pessoa:maria'), {
    kindFilter: 'video',
    personQueries: ['maria'],
    textQuery: 'praia',
  });
});

test('isAnimatedGalleryItem detects GIF, WebP, WebM, video and animation tags', () => {
  assert.equal(isAnimatedGalleryItem({ name: 'walk.gif', mimeType: 'image/gif', kind: 'image', tags: [] }), true);
  assert.equal(isAnimatedGalleryItem({ name: 'loop.webp', mimeType: 'image/webp', kind: 'image', tags: [] }), true);
  assert.equal(isAnimatedGalleryItem({ name: 'clip.webm', mimeType: 'video/webm', kind: 'video', tags: [] }), true);
  assert.equal(isAnimatedGalleryItem({ name: 'frame.png', mimeType: 'image/png', kind: 'image', tags: ['animação'] }), true);
  assert.equal(isAnimatedGalleryItem({ name: 'foto.png', mimeType: 'image/png', kind: 'image', tags: [] }), false);
});

test('hexToRgba converts #RGB and #RRGGBB accurately for marker strokes', () => {
  assert.equal(hexToRgba('#EF4444', 0.36), 'rgba(239, 68, 68, 0.36)');
  assert.equal(hexToRgba('#0f8', 0.4), 'rgba(0, 255, 136, 0.4)');
});

