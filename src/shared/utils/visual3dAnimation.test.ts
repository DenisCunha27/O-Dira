import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import {
  ANIMATION_PRESETS_3D,
  applyEasing3D,
  bakeProceduralPresetToKeyframes,
  evaluateKeyframes3D,
  sampleProceduralClip3D,
  type AnimationKeyframe3D,
} from './visual3dAnimation';
import { DEFAULT_MANNEQUIN_DEFORM } from './mannequinDeform';

describe('visual3dAnimation', () => {
  it('evaluates easing curves within [0, 1] endpoints', () => {
    for (const mode of ['linear', 'easeInOut', 'easeOut', 'bounce'] as const) {
      assert.equal(applyEasing3D(0, mode), 0);
      assert.ok(Math.abs(applyEasing3D(1, mode) - 1) < 1e-4);
    }
  });

  it('bakes procedural walk clip into editable keyframes and interpolates smoothly', () => {
    const customDeform = { ...DEFAULT_MANNEQUIN_DEFORM, shoulders: 1.35, headWidth: 1.2 };
    const kfs = bakeProceduralPresetToKeyframes('walk', 5, customDeform);
    assert.equal(kfs.length, 5);
    assert.equal(kfs[0].time, 0);
    assert.ok(kfs[4].time > 0);
    assert.equal(kfs[0].deform?.shoulders, 1.35);

    const mid = evaluateKeyframes3D(kfs, kfs[2].time / 2);
    assert.ok(mid);
    assert.ok(Array.isArray(mid.joints.leftHip));
    assert.ok(Number.isFinite(mid.rootY));
    assert.equal(mid.deform?.shoulders, 1.35);
  });

  it('interpolates mannequin deform values smoothly across keyframes', () => {
    const keyframes: AnimationKeyframe3D[] = [
      {
        id: 'kf1',
        time: 0,
        label: 'Normal',
        easing: 'linear',
        rootY: 0,
        rootYaw: 0,
        joints: { spine: [0, 0, 0] },
        deform: { ...DEFAULT_MANNEQUIN_DEFORM },
      },
      {
        id: 'kf2',
        time: 1.0,
        label: 'Esticado',
        easing: 'linear',
        rootY: 0,
        rootYaw: 0,
        joints: { spine: [0.2, 0, 0] },
        deform: {
          ...DEFAULT_MANNEQUIN_DEFORM,
          headWidth: 1.4,
          shoulders: 1.5,
          legsLength: 1.3,
        },
      },
    ];

    const start = evaluateKeyframes3D(keyframes, 0);
    const mid = evaluateKeyframes3D(keyframes, 0.5);
    const end = evaluateKeyframes3D(keyframes, 1.0);

    assert.equal(start?.deform?.headWidth, 1);
    assert.equal(mid?.deform?.headWidth, 1.2);
    assert.equal(mid?.deform?.shoulders, 1.25);
    assert.equal(mid?.deform?.legsLength, 1.15);
    assert.equal(end?.deform?.headWidth, 1.4);
  });

  it('preserves undefined deform when keyframes do not specify deform', () => {
    const kfs = bakeProceduralPresetToKeyframes('idle', 3);
    const mid = evaluateKeyframes3D(kfs, 0.5);
    assert.equal(mid?.deform, undefined);
  });

  it('samples jump clip with positive air height at midpoint', () => {
    const midAir = sampleProceduralClip3D('jump', 0.5);
    assert.ok(midAir.rootY > 0.25);
  });

  it('names the 67 preset strictly "67" and drives alternating opposite-phase arms', () => {
    const meta67 = ANIMATION_PRESETS_3D.find((p) => p.id === '67');
    assert.ok(meta67);
    assert.equal(meta67.label, '67');

    const pQuarter = sampleProceduralClip3D('67', 0.25);
    const pThreeQuarter = sampleProceduralClip3D('67', 0.75);
    // At quarter phase (sin=+1), left arm rises higher (more negative rx) than right arm
    assert.ok(pQuarter.joints.leftShoulder[0] < pQuarter.joints.rightShoulder[0]);
    // At three-quarter phase (sin=-1), right arm rises higher than left arm
    assert.ok(pThreeQuarter.joints.rightShoulder[0] < pThreeQuarter.joints.leftShoulder[0]);
    // Wrists counter-bounce with palms angled inward/up
    assert.ok(pQuarter.joints.leftWrist[0] > pQuarter.joints.rightWrist[0]);
  });
});
