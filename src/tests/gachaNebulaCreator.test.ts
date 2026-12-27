import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createDefaultGachaNebulaConfig,
  deriveDarkOutline,
  deriveLightTint,
  normalizeGachaNebulaConfig,
  randomizeGachaNebulaConfig,
} from '../shared/utils/gachaNebulaTypes';
import { normalizeAvatarConfig } from '../shared/utils/avatarCatalog';

const ASSET_ROOT = resolve(process.cwd(), 'public/assets/gacha-nebula');

describe('Gacha Nebula Character Creator — Data & Asset Integrity', () => {
  it('extracted manifest.json, poses.json, and all 52 part banks exist and are valid JSON', () => {
    const manifestPath = resolve(ASSET_ROOT, 'manifest.json');
    const posesPath = resolve(ASSET_ROOT, 'poses.json');
    expect(existsSync(manifestPath)).toBe(true);
    expect(existsSync(posesPath)).toBe(true);

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      version: string;
      poseCount: number;
      baseSkin: Record<string, unknown[]>;
      categories: Record<string, { count: number; activeCount: number }>;
    };
    expect(manifest.poseCount).toBeGreaterThanOrEqual(630);
    expect(Object.keys(manifest.categories).length).toBeGreaterThanOrEqual(50);
    expect(manifest.baseSkin.body.length).toBeGreaterThan(0);

    const poses = JSON.parse(readFileSync(posesPath, 'utf8')) as unknown[];
    expect(poses.length).toBe(manifest.poseCount);

    for (const catKey of Object.keys(manifest.categories)) {
      const partPath = resolve(ASSET_ROOT, 'parts', `${catKey}.json`);
      expect(existsSync(partPath), `Missing part JSON: ${catKey}.json`).toBe(true);
    }
  });

  it('normalizes partial GachaNebulaConfig cleanly without losing nested color slots', () => {
    const norm = normalizeGachaNebulaConfig({
      frontHair: 300,
      hairColors: { c1: '#ff0055', c2: '#550022', c3: '#ff88aa' },
    });
    expect(norm.version).toBe(1);
    expect(norm.frontHair).toBe(300);
    expect(norm.hairColors.c1).toBe('#ff0055');
    expect(norm.hairColors.c5).toBeTruthy();
    expect(norm.headShape).toBe(4);
    expect(norm.eyeLeft).toBe(5);
    expect(norm.adjustments.headSkin?.sx).toBe(0.84);
    expect(norm.rigOverrides?.head?.rot).toBe(-15);
  });

  it('normalizeAvatarConfig preserves gachaNebula while keeping legacy configs untouched', () => {
    const legacy = normalizeAvatarConfig({ hairColor: '#222222' });
    expect(legacy.gachaNebula).toBeUndefined();

    const withGacha = normalizeAvatarConfig({
      gachaNebula: { ...createDefaultGachaNebulaConfig(), poseIndex: 15 },
    });
    expect(withGacha.gachaNebula?.poseIndex).toBe(15);
  });

  it('randomizeGachaNebulaConfig respects category locks and derives valid outlines', () => {
    const base = createDefaultGachaNebulaConfig();
    const rolled = randomizeGachaNebulaConfig(
      base,
      { frontHair: 425, eyeLeft: 210, shirt: 324, poses: 631 },
      { hair: true, colors: true, pose: true }
    );
    expect(rolled.frontHair).toBe(base.frontHair);
    expect(rolled.hairColors).toEqual(base.hairColors);
    expect(rolled.poseIndex).toBe(base.poseIndex);
    expect(deriveDarkOutline('#804020')).toMatch(/^#[0-9a-f]{6}$/);
    expect(deriveLightTint('#804020')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('direct drag helpers move, scale, rotate, arrow-nudge, and Shift-mirror slots & rig bones cleanly', async () => {
    const {
      applySlotMoveDrag,
      applySlotScaleDrag,
      applySlotRotateDrag,
      applySlotArrowNudge,
      applyRigBoneRotateDrag,
      applyRigBoneMoveDrag,
      DEFAULT_RIG_OVERRIDE,
    } = await import('../shared/utils/gachaDirectEdit');

    const moved = applySlotMoveDrag({}, 'eyeLeft', { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 }, 12, -5, true);
    expect(moved.eyeLeft?.dx).toBe(12);
    expect(moved.eyeLeft?.dy).toBe(-5);
    expect(moved.eyeRight?.dx).toBe(-12);
    expect(moved.eyeRight?.dy).toBe(-5);

    const scaled = applySlotScaleDrag(moved, 'frontHair', { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 }, 20, 10, true, false);
    expect(scaled.frontHair?.sx).toBeGreaterThan(1);
    expect(scaled.frontHair?.sy).toBe(scaled.frontHair?.sx);

    const rotated = applySlotRotateDrag({}, 'eyebrowLeft', { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 }, 15, true);
    expect(rotated.eyebrowLeft?.rot).toBe(15);
    expect(rotated.eyebrowRight?.rot).toBe(-15);

    const nudged = applySlotArrowNudge({}, 'hat', 'ArrowUp', 4, false);
    expect(nudged.hat?.dy).toBe(-4);

    const rigRot = applyRigBoneRotateDrag({}, 'shoulder', DEFAULT_RIG_OVERRIDE, 25, true);
    expect(rigRot.shoulder?.rot).toBe(25);
    expect(rigRot.backshoulder?.rot).toBe(-25);

    const rigMove = applyRigBoneMoveDrag({}, 'handx', DEFAULT_RIG_OVERRIDE, 10, -8, true);
    expect(rigMove.handx?.dx).toBe(10);
    expect(rigMove.backhand?.dx).toBe(-10);
  });

  it('emote.json contains distinct clipped emote icons (not identical full spritesheet)', () => {
    const emotes = JSON.parse(
      readFileSync(resolve(ASSET_ROOT, 'parts/emote.json'), 'utf8')
    ) as Array<Array<{ i?: number }>>;
    expect(emotes.length).toBe(32);
    const uniqueIds = new Set<number>();
    for (const frame of emotes) {
      for (const p of frame) {
        if (typeof p.i === 'number') uniqueIds.add(p.i);
      }
    }
    expect(uniqueIds.size).toBeGreaterThanOrEqual(18);
  });

  it('hierarchical FK solver propagates parent rotations to attached child bones (shoulder->handx->weapon, head->backhair, thigh->foot)', async () => {
    const { computeHierarchicalPoseTransforms } = await import('../shared/utils/gachaDirectEdit');
    const poses = JSON.parse(
      readFileSync(resolve(ASSET_ROOT, 'poses.json'), 'utf8')
    ) as Array<Array<[string, [number, number, number, number, number, number]]>>;
    const restPose = poses[0];

    const neutral = computeHierarchicalPoseTransforms(restPose, {});
    const raised = computeHierarchicalPoseTransforms(restPose, {
      shoulder: { dx: 0, dy: 0, rot: -45 },
      head: { dx: 0, dy: 0, rot: 25 },
      thigh: { dx: 0, dy: 0, rot: 30 },
    });

    // Shoulder rotation must move handx and weapon in world space
    const handNeutral = neutral.pinPositions.get('handx')!;
    const handRaised = raised.pinPositions.get('handx')!;
    expect(Math.hypot(handRaised.x - handNeutral.x, handRaised.y - handNeutral.y)).toBeGreaterThan(10);

    const wpnNeutral = neutral.pinPositions.get('weapon')!;
    const wpnRaised = raised.pinPositions.get('weapon')!;
    expect(Math.hypot(wpnRaised.x - wpnNeutral.x, wpnRaised.y - wpnNeutral.y)).toBeGreaterThan(10);

    // Head rotation must propagate to backhair
    const bhNeutral = neutral.partMatrices.get('backhair')!;
    const bhRotated = raised.partMatrices.get('backhair')!;
    expect(Math.abs(bhRotated[1] - bhNeutral[1])).toBeGreaterThan(0.3);

    // Thigh rotation must move foot in world space
    const footNeutral = neutral.pinPositions.get('foot')!;
    const footRaised = raised.pinPositions.get('foot')!;
    expect(Math.hypot(footRaised.x - footNeutral.x, footRaised.y - footNeutral.y)).toBeGreaterThan(10);
  });
});
