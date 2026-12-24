import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  AVATAR_HAIR_AHOGE,
  AVATAR_HAIR_BACK,
  AVATAR_HAIR_FRONT,
  AVATAR_HAIR_SIDE,
  createDefaultAvatarConfig,
  filterAndGroupHairOptions,
} from './avatarCatalog';
import {
  applyLineartDragDeform,
  applyModeMoveDrag,
  applyModeRotateDrag,
  applyMoveArrowDrag,
  applyMoveArrowStep,
  computeLineStrokeWidth,
  computeShadowScale,
  getMirrorPartId,
  resolveModeTargetKey,
  SCULPT_PART_LIST,
} from './avatarSculpt';

test('createDefaultAvatarConfig produces the illustrated Picrew default portrait', () => {
  const cfg = createDefaultAvatarConfig();
  assert.equal(cfg.outfit, 'nenhum');
  assert.equal(cfg.collar, 'nenhum');
  assert.equal(cfg.backdrop, 'pergaminho');
  assert.equal(cfg.hairBack, 'nenhum');
  assert.equal(cfg.hairFront, 'nenhum');
  assert.equal(cfg.hairSide, 'nenhum');
  assert.equal(cfg.hairTop, 'nenhum');
  assert.equal(cfg.eyes, 'realista');
  assert.equal(cfg.eyebrows, 'suave');
  assert.equal(cfg.nose, 'traco');
  assert.equal(cfg.mouth, 'meio_sorriso');
  assert.equal(cfg.skinColor, '#fcf0e8');
  assert.equal(cfg.glasses, 'nenhum');
  assert.equal(cfg.headgear, 'nenhum');
  assert.equal(cfg.earrings, 'nenhum');
  assert.equal(cfg.necklace, 'nenhum');
  assert.equal(cfg.blushIntensity, 0);
  assert.equal(cfg.rimLight, false);
  assert.equal(cfg.pose, 'neutro');
  assert.equal(cfg.outlineWidth, 2.2);
  assert.equal(cfg.shadowIntensity, 0.42);
});

test('computeLineStrokeWidth and computeShadowScale support zero and upper clamp', () => {
  assert.equal(computeLineStrokeWidth(0), 0);
  assert.equal(computeLineStrokeWidth(2.4), 2.4);
  assert.equal(computeLineStrokeWidth(99), 4.5);
  assert.equal(computeShadowScale(0), 0);
  assert.equal(computeShadowScale(0.45), 1);
  assert.ok(computeShadowScale(1) > 2);
});

test('pulling a single line modifies ONLY that line by default, and Shift mirrors to its equivalent counterpart', () => {
  const base = createDefaultAvatarConfig();

  // Default (Shift NOT held): pulling face_right alters ONLY face_right, leaving face_left untouched
  const soloFace = applyLineartDragDeform('face_right', 45, 12, 194, 120, base, false);
  assert.equal(soloFace.sculptOffsets?.face_right?.dx, 45);
  assert.equal(soloFace.sculptOffsets?.face_right?.dy, 12);
  assert.equal(soloFace.sculptOffsets?.face_left, undefined);

  // Shift held: pulling face_right replicates mirrored (-dx, +dy) onto face_left
  const mirroredFace = applyLineartDragDeform('face_right', 45, 12, 194, 120, base, true);
  assert.equal(mirroredFace.sculptOffsets?.face_right?.dx, 45);
  assert.equal(mirroredFace.sculptOffsets?.face_right?.dy, 12);
  assert.equal(mirroredFace.sculptOffsets?.face_left?.dx, -45);
  assert.equal(mirroredFace.sculptOffsets?.face_left?.dy, 12);

  // Paired stretch part (eye_left): solo vs Shift-mirrored to eye_right
  const soloEye = applyLineartDragDeform('eye_left', -20, -10, 134, 98, base, false);
  assert.ok((soloEye.sculptOffsets?.eye_left?.sx ?? 1) > 1.4);
  assert.equal(soloEye.sculptOffsets?.eye_right, undefined);

  const mirroredEye = applyLineartDragDeform('eye_left', -20, -10, 134, 98, base, true);
  assert.equal(mirroredEye.sculptOffsets?.eye_left?.sx, mirroredEye.sculptOffsets?.eye_right?.sx);
  assert.equal(mirroredEye.sculptOffsets?.eye_left?.sy, mirroredEye.sculptOffsets?.eye_right?.sy);

  // Unpaired part (face_chin, nose): Shift has no mirror counterpart and alters only that part
  assert.equal(getMirrorPartId('face_chin'), null);
  assert.equal(getMirrorPartId('nose'), null);
  const chinWithShift = applyLineartDragDeform('face_chin', 10, 80, 160, 150, base, true);
  assert.equal(chinWithShift.sculptOffsets?.face_chin?.dy, 80);
  assert.equal(Object.keys(chinWithShift.sculptOffsets || {}).length, 1);
});

test('stretching and moving parts have NO upper or positional limits', () => {
  const base = createDefaultAvatarConfig();

  // Huge unlimited move via arrows & arrow drag
  const hugeStep = applyMoveArrowStep('eye_left', -1, 0, 250, base, false);
  assert.equal(hugeStep.sculptOffsets?.eye_left?.dx, -250);

  const hugeDrag = applyMoveArrowDrag('nose', 180, -320, 'xy', base, false);
  assert.equal(hugeDrag.sculptOffsets?.nose?.dx, 180);
  assert.equal(hugeDrag.sculptOffsets?.nose?.dy, -320);

  // Huge unlimited vertex line pull (e.g., stretching shoulder 400px out)
  const hugeBody = applyLineartDragDeform('body_left', -400, -150, 110, 195, base, true);
  assert.equal(hugeBody.sculptOffsets?.body_left?.dx, -400);
  assert.equal(hugeBody.sculptOffsets?.body_left?.dy, -150);
  assert.equal(hugeBody.sculptOffsets?.body_right?.dx, 400);
  assert.equal(hugeBody.sculptOffsets?.body_right?.dy, -150);

  // Huge unlimited stretch on an individual ear (sx > 6x)
  const hugeEar = applyLineartDragDeform('ear_right', 250, 0, 205, 112, base, false);
  assert.ok((hugeEar.sculptOffsets?.ear_right?.sx ?? 1) > 6);
  assert.equal(hugeEar.sculptOffsets?.ear_left, undefined);
});

test('each hair layer (hair_back, hair_side, hair_front, hair_top) edits independently with no limits', () => {
  const base = createDefaultAvatarConfig();
  const frontMoved = applyMoveArrowDrag('hair_front', 42, -18, 'xy', base, false);
  assert.equal(frontMoved.sculptOffsets?.hair_front?.dx, 42);
  assert.equal(frontMoved.sculptOffsets?.hair_front?.dy, -18);
  assert.equal(frontMoved.sculptOffsets?.hair_back, undefined);
  assert.equal(frontMoved.sculptOffsets?.hair_side, undefined);
  assert.equal(frontMoved.sculptOffsets?.hair_top, undefined);

  const backStretched = applyLineartDragDeform('hair_back', 120, 60, 205, 160, base, false);
  assert.ok((backStretched.sculptOffsets?.hair_back?.sx ?? 1) > 3.5);
  assert.ok((backStretched.sculptOffsets?.hair_back?.sy ?? 1) > 2);
  assert.equal(backStretched.sculptOffsets?.hair_front, undefined);
});

test('deform, move, and rotate modes apply distinct transforms to face contours and individual parts', () => {
  const base = createDefaultAvatarConfig();

  // Face contour routing: deform -> face_right, move -> head, rotate -> head
  assert.equal(resolveModeTargetKey('face_right', 'deform'), 'face_right');
  assert.equal(resolveModeTargetKey('face_right', 'move'), 'head');
  assert.equal(resolveModeTargetKey('face_right', 'rotate'), 'head');
  assert.equal(resolveModeTargetKey('body_left', 'move'), 'body');
  assert.equal(resolveModeTargetKey('body_left', 'rotate'), 'body');
  assert.equal(resolveModeTargetKey('eye_left', 'rotate'), 'eye_left');

  // Move mode on face_right shifts whole head
  const movedHead = applyModeMoveDrag('face_right', 24, -15, base, false);
  assert.equal(movedHead.sculptOffsets?.head?.dx, 24);
  assert.equal(movedHead.sculptOffsets?.head?.dy, -15);
  assert.equal(movedHead.sculptOffsets?.face_right, undefined);

  // Rotate mode on face_right rotates whole head (around pivot 160, 104)
  const rotatedHead = applyModeRotateDrag('face_right', 193, 104, 160, 137, base, false);
  assert.equal(rotatedHead.sculptOffsets?.head?.rot, 90);

  // Rotate mode on eye_left with Shift mirrors opposite rotation onto eye_right
  const rotatedEyes = applyModeRotateDrag('eye_left', 144, 104, 154, 104, base, true);
  assert.equal(rotatedEyes.sculptOffsets?.eye_left?.rot, 22);
  assert.equal(rotatedEyes.sculptOffsets?.eye_right?.rot, -22);

  // Rotate mode on hair_front rotates only hair_front
  const rotatedHairFront = applyModeRotateDrag('hair_front', 180, 74, 160, 94, base, false);
  assert.equal(rotatedHairFront.sculptOffsets?.hair_front?.rot, 90);
  assert.equal(rotatedHairFront.sculptOffsets?.hair_back, undefined);
});

test('hair catalog organizes all styles by type and length with Black culture styles across layers', () => {
  const allLayers = [AVATAR_HAIR_BACK, AVATAR_HAIR_FRONT, AVATAR_HAIR_SIDE, AVATAR_HAIR_AHOGE];
  for (const list of allLayers) {
    for (const opt of list) {
      if (opt.id === 'nenhum') continue;
      assert.ok(opt.hairType, `Missing hairType on ${opt.id}`);
      assert.ok(opt.hairLength, `Missing hairLength on ${opt.id}`);
    }
  }

  // Filter crespo + curto on hair back
  const { groups: crespoCurto } = filterAndGroupHairOptions(AVATAR_HAIR_BACK, 'crespo', 'curto');
  assert.equal(crespoCurto.length, 1);
  assert.equal(crespoCurto[0].typeId, 'crespo');
  assert.ok(crespoCurto[0].options.some((o) => o.id === 'taper_fade'));
  assert.ok(crespoCurto[0].options.some((o) => o.id === 'high_top_fade'));
  assert.ok(crespoCurto[0].options.every((o) => o.hairLength === 'curto'));

  // Trancas & Locs are ordered curto -> medio -> longo
  const { groups: trancas } = filterAndGroupHairOptions(AVATAR_HAIR_BACK, 'trancas', 'todos');
  assert.equal(trancas.length, 1);
  const rank = { curto: 0, medio: 1, longo: 2 } as const;
  for (let i = 1; i < trancas[0].options.length; i++) {
    const prev = rank[trancas[0].options[i - 1].hairLength!];
    const curr = rank[trancas[0].options[i].hairLength!];
    assert.ok(prev <= curr, 'Hair options must be ordered from curto to longo');
  }
  assert.ok(trancas[0].options.some((o) => o.id === 'bantu_knots'));
  assert.ok(trancas[0].options.some((o) => o.id === 'fulani_braids'));

  // Front bangs include baby hair, fulani frontal, afro bangs, and curtain
  const { groups: frontAll } = filterAndGroupHairOptions(AVATAR_HAIR_FRONT, 'todos', 'todos');
  const frontIds = frontAll.flatMap((g) => g.options.map((o) => o.id));
  assert.ok(frontIds.includes('baby_hair'));
  assert.ok(frontIds.includes('fulani_frontal'));
  assert.ok(frontIds.includes('afro_franja'));
  assert.ok(frontIds.includes('cortina'));
});

test('arm and hand sculpt parts are not present in SCULPT_PART_LIST', () => {
  const ids = new Set<string>(['arm_left', 'arm_right', 'hand_left', 'hand_right']);
  assert.equal(
    SCULPT_PART_LIST.some((p) => ids.has(p.id)),
    false
  );
});


