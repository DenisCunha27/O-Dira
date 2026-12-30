import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  applyDragDeformToZone,
  computeHeadFacialLandmarks,
  computePelvisYForDeform,
  DEFAULT_MANNEQUIN_DEFORM,
  deformToLegacyMass,
  DEFORM_MAX,
  DEFORM_MIN,
  interpolateMannequinDeform,
  MANNEQUIN_DEFORM_PRESETS,
  resolveDeformZoneFromPart,
  resolveMannequinDeform,
} from './mannequinDeform';

test('computePelvisYForDeform keeps neutral mannequin grounded at y = 0.960m', () => {
  const pelvisY = computePelvisYForDeform(DEFAULT_MANNEQUIN_DEFORM);
  assert.equal(pelvisY, 0.96);
});

test('computePelvisYForDeform adjusts dynamically with leg length and overall height so soles stay at y = 0', () => {
  const tall = { ...DEFAULT_MANNEQUIN_DEFORM, legsLength: 1.25 };
  const short = { ...DEFAULT_MANNEQUIN_DEFORM, height: 0.8, legsLength: 0.85 };
  assert.ok(computePelvisYForDeform(tall) > 1.15);
  assert.ok(computePelvisYForDeform(short) < 0.72);
  // Verify sole formula: pelvisY - 0.015 - 0.867 * effLegLen - 0.078 === 0
  const effTall = 1.25;
  const soleY = computePelvisYForDeform(tall) - 0.015 - 0.867 * effTall - 0.078;
  assert.ok(Math.abs(soleY) < 1e-3);
});

test('computeHeadFacialLandmarks positions eyes symmetrically, nose centered below eyes, and mouth below nose', () => {
  const lm = computeHeadFacialLandmarks(1, 1, 1);
  // Symmetric eyes
  assert.equal(lm.leftEyePos[0], -lm.rightEyePos[0]);
  assert.equal(lm.leftEyePos[1], lm.rightEyePos[1]);
  assert.equal(lm.leftEyePos[2], lm.rightEyePos[2]);
  assert.ok(lm.leftEyePos[0] > 0.02 && lm.leftEyePos[0] < 0.04);

  // Vertical anatomical order: brow > eyes > nose > mouth > jaw center
  assert.ok(lm.browY > lm.leftEyePos[1]);
  assert.ok(lm.leftEyePos[1] > lm.nosePointPos[1]);
  assert.ok(lm.nosePointPos[1] > lm.mouthPointPos[1]);
  assert.ok(lm.mouthPointPos[1] > lm.jawCenterY);

  // Nose protrudes slightly further forward (+Z) than eyes and mouth
  assert.ok(lm.nosePointPos[2] > lm.leftEyePos[2]);
  assert.ok(lm.nosePointPos[2] > lm.mouthPointPos[2]);
});

test('computeHeadFacialLandmarks scales cleanly when head is deformed wider or taller', () => {
  const base = computeHeadFacialLandmarks(1, 1, 1);
  const wide = computeHeadFacialLandmarks(1.4, 1, 1.28);
  const tall = computeHeadFacialLandmarks(1, 1.35, 1.1);

  assert.ok(wide.leftEyePos[0] > base.leftEyePos[0]);
  assert.ok(wide.nosePointPos[2] > base.nosePointPos[2]);
  assert.ok(tall.leftEyePos[1] > base.leftEyePos[1]);
  assert.ok(tall.leftEyePos[1] - tall.mouthPointPos[1] > base.leftEyePos[1] - base.mouthPointPos[1]);
});

test('resolveMannequinDeform migrates legacy mass cleanly and clamps out-of-range values', () => {
  const resolved = resolveMannequinDeform({
    mass: { torso: 1.2, shoulders: 1.3, arms: 0.9, legs: 1.1, hips: 0.85, head: 1.15 },
  });
  assert.equal(resolved.torsoWidth, 1.2);
  assert.equal(resolved.shoulders, 1.3);
  assert.equal(resolved.headWidth, 1.15);
  assert.equal(resolved.headHeight, 1.15);

  const clamped = resolveMannequinDeform({
    deform: { ...DEFAULT_MANNEQUIN_DEFORM, headWidth: 5, legsThickness: -2 },
  });
  assert.equal(clamped.headWidth, DEFORM_MAX);
  assert.equal(clamped.legsThickness, DEFORM_MIN);
});

test('applyDragDeformToZone deforms width horizontally and length vertically within safe bounds', () => {
  const widerHead = applyDragDeformToZone(DEFAULT_MANNEQUIN_DEFORM, 'head', 60, -40);
  assert.ok(widerHead.headWidth > 1);
  assert.ok(widerHead.headHeight > 1);

  const longerLegs = applyDragDeformToZone(DEFAULT_MANNEQUIN_DEFORM, 'legs', -30, -50);
  assert.ok(longerLegs.legsThickness < 1);
  assert.ok(longerLegs.legsLength > 1);

  const legacy = deformToLegacyMass(widerHead);
  assert.ok(legacy.head > 1);
});

test('resolveDeformZoneFromPart maps joint keys and mesh labels to intuitive deformation zones', () => {
  assert.equal(resolveDeformZoneFromPart('neck', 'Cabeça'), 'head');
  assert.equal(resolveDeformZoneFromPart('leftShoulder', 'Ombro Esquerdo'), 'shoulders');
  assert.equal(resolveDeformZoneFromPart('leftShoulder', 'Braço Esquerdo'), 'arms');
  assert.equal(resolveDeformZoneFromPart('spine', 'Tórax'), 'torso');
  assert.equal(resolveDeformZoneFromPart('spine', 'Pélvis'), 'hips');
  assert.equal(resolveDeformZoneFromPart('rightKnee', 'Canela Direito'), 'legs');
  assert.ok(MANNEQUIN_DEFORM_PRESETS.length >= 4);
});

test('supports optional individual per-limb and extended deformation overrides', () => {
  const leftOnly = applyDragDeformToZone(DEFAULT_MANNEQUIN_DEFORM, 'arms', 60, 40, 0.0042, 'left');
  assert.ok((leftOnly.leftArmThickness ?? 1) > 1);
  assert.ok((leftOnly.leftArmLength ?? 1) > 1);
  assert.equal(leftOnly.rightArmThickness, undefined);
  assert.equal(leftOnly.armsThickness, 1);

  const rightLeg = applyDragDeformToZone(DEFAULT_MANNEQUIN_DEFORM, 'legs', 50, -50, 0.0042, 'right');
  assert.ok((rightLeg.rightLegThickness ?? 1) > 1);
  assert.ok((rightLeg.rightLegLength ?? 1) > 1);
  assert.equal(rightLeg.leftLegThickness, undefined);

  const resolved = resolveMannequinDeform({
    deform: {
      ...DEFAULT_MANNEQUIN_DEFORM,
      neckLength: 1.3,
      torsoDepth: 1.25,
      leftHandScale: 1.4,
      rightFootScale: 0.75,
    },
  });
  assert.equal(resolved.neckLength, 1.3);
  assert.equal(resolved.torsoDepth, 1.25);
  assert.equal(resolved.leftHandScale, 1.4);
  assert.equal(resolved.rightFootScale, 0.75);

  const mid = interpolateMannequinDeform(DEFAULT_MANNEQUIN_DEFORM, resolved, 0.5);
  assert.equal(mid.neckLength, 1.15);
  assert.equal(mid.leftHandScale, 1.2);
});
