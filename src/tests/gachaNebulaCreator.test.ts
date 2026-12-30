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

  it('modular wardrobe applies outfits, hairstyles, and palettes without altering face or body proportions', async () => {
    const { createWardrobeEntry, applyWardrobeEntry } = await import('../shared/utils/gachaWardrobe');
    const source = {
      ...createDefaultGachaNebulaConfig(),
      shirt: 22,
      pants: 14,
      shoes: 9,
      frontHair: 18,
      eyeLeft: 99,
      headShape: 12,
      inclusive: {
        ...createDefaultGachaNebulaConfig().inclusive!,
        bodyType: 'curvilineo' as const,
        vitiligo: 'rosto' as const,
      },
    };
    const target = {
      ...createDefaultGachaNebulaConfig(),
      eyeLeft: 5,
      headShape: 4,
      inclusive: {
        ...createDefaultGachaNebulaConfig().inclusive!,
        bodyType: 'plus_size' as const,
        vitiligo: 'corpo' as const,
      },
    };

    const outfitEntry = createWardrobeEntry('outfit', 'Cena 2', source);
    const dressed = applyWardrobeEntry(target, outfitEntry);
    expect(dressed.shirt).toBe(22);
    expect(dressed.pants).toBe(14);
    expect(dressed.eyeLeft).toBe(5);
    expect(dressed.headShape).toBe(4);
    expect(dressed.inclusive?.bodyType).toBe('plus_size');
    expect(dressed.inclusive?.vitiligo).toBe('corpo');

    const hairEntry = createWardrobeEntry('hair', 'Penteado 2', source);
    const styled = applyWardrobeEntry(target, hairEntry);
    expect(styled.frontHair).toBe(18);
    expect(styled.shirt).toBe(0);
    expect(styled.inclusive?.bodyType).toBe('plus_size');
  });

  it('body diversity profiles adapt clothing bones and keyframe loop engine interpolates smoothly', async () => {
    const { getBodyPartMorphTransform, resolveCalibratedBlush } = await import('../shared/utils/gachaBodyRig');
    const { GACHA_LOOP_PRESETS, sampleGachaAnimation } = await import('../shared/utils/gachaKeyframes');

    expect(getBodyPartMorphTransform('body', 'medio')).toBeUndefined();
    expect(getBodyPartMorphTransform('body', 'plus_size')).toContain('scale(');
    expect(getBodyPartMorphTransform('thigh', 'curvilineo')).toContain('scale(');

    const darkBlush = resolveCalibratedBlush('#F48CA0', 0.5, 'pele_escura_vinho');
    expect(darkBlush.opacity).toBeGreaterThan(0.5);

    const jumpPreset = GACHA_LOOP_PRESETS.find((p) => p.id === 'pular')!;
    expect(jumpPreset).toBeTruthy();
    const mid = sampleGachaAnimation(jumpPreset, 0.45);
    expect(mid.rootDy).toBeLessThan(0);

    const blinkPreset = GACHA_LOOP_PRESETS.find((p) => p.id === 'piscar')!;
    const samples = Array.from({ length: 40 }, (_, i) =>
      sampleGachaAnimation(blinkPreset, i / 40).blink
    );
    expect(Math.max(...samples)).toBeGreaterThan(0.5);
  });

  it('clothing and accessories inherit parent body part adjustments until directly edited', async () => {
    const { getSlotAdjustment, applySlotMoveDrag } = await import('../shared/utils/gachaDirectEdit');
    const base = createDefaultGachaNebulaConfig().adjustments;

    // Shirt inherits torsoSkin spatial transform (sy=1.23) without inheriting torsoSkin z=2
    const shirtInherited = getSlotAdjustment(base, 'shirt');
    expect(shirtInherited.sy).toBe(1.23);
    expect(shirtInherited.dy).toBe(2.1);
    expect(shirtInherited.z).toBe(0);

    // Hat & glasses inherit headSkin spatial transform (sx=0.84, sy=0.9, rot=6) without z=-2
    const hatInherited = getSlotAdjustment(base, 'hat');
    expect(hatInherited.sx).toBe(0.84);
    expect(hatInherited.rot).toBe(6);
    expect(hatInherited.z).toBe(0);

    // Shoes inherit footLeftSkin / footRightSkin; once moved directly, shirt decouples cleanly
    expect(getSlotAdjustment(base, 'shoeLeft').dy).toBe(12.3);
    expect(getSlotAdjustment(base, 'shoeRight').dy).toBe(14.4);
    const moved = applySlotMoveDrag(base, 'shirt', shirtInherited, 10, -5, false);
    const movedPlusTorso = {
      ...moved,
      torsoSkin: { ...base.torsoSkin!, dy: 50 },
    };
    expect(getSlotAdjustment(movedPlusTorso, 'shirt').dy).toBeCloseTo(2.1 - 5, 1);
    expect(getSlotAdjustment(movedPlusTorso, 'jacket').dy).toBe(50);

    // Split torso (torsoSkin -> torsoLowerSkin -> pantsPelvis) & split hands (handLeft -> forearmLeft)
    expect(getSlotAdjustment(base, 'torsoLowerSkin').sy).toBe(1.23);
    expect(getSlotAdjustment(base, 'pantsPelvis').sy).toBe(1.23);
    expect(getSlotAdjustment(base, 'forearmLeft').rot).toBe(7);
    expect(getSlotAdjustment(base, 'forearmRight').rot).toBe(59);
    // Inclusive items inherit mouth / headSkin / handLeft until edited directly
    expect(getSlotAdjustment(base, 'braces').sx).toBe(1.3);
    expect(getSlotAdjustment(base, 'fangs').dy).toBe(1.3);
    expect(getSlotAdjustment(base, 'hearingAidLeft').sx).toBe(0.84);
    expect(getSlotAdjustment(base, 'ringsLeft').rot).toBe(7);
  });

  it('bidirectional Gacha Nebula character code export/import converts offline (|), GN1, and JSON cleanly', async () => {
    const { exportGachaNebulaCode, importGachaNebulaCode } = await import(
      '../shared/utils/gachaNebulaCode'
    );
    const sample = normalizeGachaNebulaConfig({
      frontHair: 42,
      rearHair: 19,
      eyeLeft: 17,
      eyeRight: 17,
      shirt: 33,
      wings: 8,
      wingsState: 'fechada',
      skinColor: '#DDA480',
      slotColorOverrides: {
        armLeftSkin: { c1: '#A855F7', c2: '#4C1D95', c3: '#DDD6FE' },
      },
    });

    const offlineCode = exportGachaNebulaCode(sample, 'Lyra', 'nebula_offline');
    expect(offlineCode).toContain('|');
    expect(offlineCode.startsWith('Lyra|')).toBe(true);
    const fromOffline = importGachaNebulaCode(offlineCode);
    expect(fromOffline.name).toBe('Lyra');
    expect(fromOffline.format).toBe('nebula_offline');
    expect(fromOffline.config.frontHair).toBe(42);
    expect(fromOffline.config.shirt).toBe(33);
    expect(fromOffline.config.skinColor.toUpperCase()).toBe('#DDA480');

    const gn1Code = exportGachaNebulaCode(sample, 'Lyra', 'gn1');
    expect(gn1Code.startsWith('GN1:')).toBe(true);
    const fromGn1 = importGachaNebulaCode(gn1Code);
    expect(fromGn1.format).toBe('gn1');
    expect(fromGn1.config.wingsState).toBe('fechada');
    expect(fromGn1.config.slotColorOverrides?.armLeftSkin?.c1).toBe('#A855F7');
  });

  it('quick poses contain only Pose Padrão and T-Pose presets by default, plus user-created poses', async () => {
    const { BUILTIN_QUICK_POSES, createQuickPose } = await import(
      '../shared/utils/gachaQuickPoses'
    );
    expect(BUILTIN_QUICK_POSES.map((p) => p.name)).toEqual(['Pose Padrão', 'T-Pose']);
    const custom = createQuickPose('Salto Heroico', 0, {
      shoulder: { dx: 0, dy: 0, rot: -110 },
    });
    expect(custom.name).toBe('Salto Heroico');
    expect(custom.builtIn).toBe(false);
    expect(custom.rigOverrides.shoulder?.rot).toBe(-110);
  });

  it('Acenando preset raises arm cleanly, 67 preset exists, wings mirror with Shift, and emotes have zero duplicates', async () => {
    const { GACHA_LOOP_PRESETS, sampleGachaAnimation } = await import(
      '../shared/utils/gachaKeyframes'
    );
    const { applySlotMoveDrag } = await import('../shared/utils/gachaDirectEdit');

    const wave = GACHA_LOOP_PRESETS.find((p) => p.id === 'acenar');
    expect(wave).toBeTruthy();
    expect(sampleGachaAnimation(wave!, 0).rigOverrides.shoulder?.rot).toBeLessThanOrEqual(-115);

    const sixtySeven = GACHA_LOOP_PRESETS.find((p) => p.id === '67');
    expect(sixtySeven).toBeTruthy();
    expect(sixtySeven?.name).toBe('67');
    expect(sixtySeven?.keyframes.length).toBeGreaterThanOrEqual(4);

    // Wings Shift-mirror
    const wingMoved = applySlotMoveDrag(
      {},
      'wingsLeft',
      { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 },
      14,
      -6,
      true
    );
    expect(wingMoved.wingsLeft?.dx).toBe(14);
    expect(wingMoved.wingsRight?.dx).toBe(-14);

    // Emotes have 32 distinct frames (no stacked duplicate in #8 or repeated frames 11..21)
    const emotes = JSON.parse(
      readFileSync(resolve(ASSET_ROOT, 'parts/emote.json'), 'utf8')
    ) as unknown[][];
    expect(emotes.length).toBe(32);
    expect(emotes[8].length).toBe(1);
    const uniqueFrames = new Set(emotes.map((f) => JSON.stringify(f)));
    expect(uniqueFrames.size).toBe(32);
  });

  it('custom vector asset parser sanitizes scripts and layered export names root group after character', async () => {
    const { parseSvgForCustomAsset } = await import('../shared/utils/gachaCustomAssets');
    const { buildLayeredCharacterExport } = await import(
      '../modules/visual/modes/novo/tabs/avatar/avatarPartExporter'
    );

    const parsed = parseSvgForCustomAsset(
      '<svg viewBox="0 0 80 80"><script>alert(1)</script><circle cx="40" cy="40" r="20" fill="#ff0000" onclick="evil()"/></svg>',
      'Brinco Estrela'
    );
    expect(parsed).toBeTruthy();
    expect(parsed?.svgInner).not.toContain('<script');
    expect(parsed?.svgInner).not.toContain('onclick');
    expect(parsed?.viewBox).toBe('0 0 80 80');

    const sampleSvg = `<svg viewBox="0 0 320 640" xmlns="http://www.w3.org/2000/svg"><g data-export-part="eyes"><circle cx="150" cy="120" r="10" fill="#000"/></g><g data-export-part="hair_front"><rect x="120" y="60" width="80" height="40" fill="#333"/></g></svg>`;
    const layered = buildLayeredCharacterExport(sampleSvg, 'Ayla', ['eyes', 'hair_front']);
    expect(layered.groupName).toBe('Ayla');
    expect(layered.parts.length).toBe(2);
    expect(layered.groupedSvg).toContain('data-layer-group-root="true"');
    expect(layered.groupedSvg).toContain('data-layer-name="Ayla"');
  });
});
