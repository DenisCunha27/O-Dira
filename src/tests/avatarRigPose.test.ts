import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createDefaultAvatarConfig, normalizeAvatarConfig } from '../shared/utils/avatarCatalog';
import { computeAvatarAnatomy } from '../shared/utils/avatarAnatomy';
import {
  computeRigWorldState,
  createNeutralRigPose,
  mirrorRigPose,
  RIG_POSE_PRESETS,
  solveTwoBoneIK,
} from '../shared/utils/avatarPoseEngine';
import { buildAvatarRigManifest } from '../shared/utils/avatarRigBridge';

test('normalizeAvatarConfig migrates legacy 360 baseAttributes/angleOverrides cleanly without data loss', () => {
  const legacy = {
    baseAttributes: {
      hairColor: '#123456',
      outfit: 'moletom',
      footwear: 'coturno',
    },
    activeAngle: 'perfil_dir' as const,
    angleOverrides: {
      perfil_dir: { hairColor: '#999999' },
    },
  };
  const migrated = normalizeAvatarConfig(legacy);
  assert.equal(migrated.hairColor, '#123456');
  assert.equal(migrated.outfit, 'moletom');
  assert.equal(migrated.footwear, 'coturno');
  assert.equal((migrated as unknown as Record<string, unknown>).angleOverrides, undefined);
  assert.equal((migrated as unknown as Record<string, unknown>).activeAngle, undefined);
  assert.ok(migrated.rigPose);
});

test('2-bone analytical IK reaches target accurately and FK world state stays connected', () => {
  const cfg = createDefaultAvatarConfig();
  const a = computeAvatarAnatomy(cfg);
  const pose = createNeutralRigPose();
  const world = computeRigWorldState(a, pose);

  const shoulder = world.nodes.leftUpperArm;
  const target = { x: shoulder.x - 40, y: shoulder.y + 90 };
  const solved = solveTwoBoneIK(shoulder, target, a.upperArmLen, a.forearmLen, shoulder.parentWorldDeg, -1);

  const nextPose = {
    ...pose,
    joints: {
      ...pose.joints,
      leftUpperArm: solved.upperDeg,
      leftForearm: solved.lowerDeg,
    },
  };
  const solvedWorld = computeRigWorldState(a, nextPose);
  const wrist = solvedWorld.nodes.leftHand;
  const distErr = Math.hypot(wrist.x - target.x, wrist.y - target.y);
  assert.ok(distErr < 1.5, `Expected IK wrist error < 1.5px, got ${distErr}`);
});

test('mirrorRigPose swaps left/right joints, gestures, and depth cleanly', () => {
  const wave = RIG_POSE_PRESETS.find((p) => p.id === 'acenando')!;
  const mirrored = mirrorRigPose({ ...wave.pose, presetId: wave.id });
  assert.equal(mirrored.joints.leftUpperArm, -wave.pose.joints.rightUpperArm);
  assert.equal(mirrored.handGestures.left, wave.pose.handGestures.right);
  assert.equal(RIG_POSE_PRESETS.length >= 10, true);
});

test('buildAvatarRigManifest exposes v2.0 standardized 2D rig bones, pivots, and pose', () => {
  const cfg = createDefaultAvatarConfig();
  const manifest = buildAvatarRigManifest('Aria', cfg);
  assert.equal(manifest.version, '2.0');
  assert.equal(manifest.characterName, 'Aria');
  assert.ok(manifest.bones.some((b) => b.id === 'pelvis'));
  assert.ok(manifest.bones.some((b) => b.id === 'arm_lower_l'));
  assert.ok(manifest.bones.some((b) => b.id === 'foot_r'));
  assert.ok(manifest.pose.joints);
});
