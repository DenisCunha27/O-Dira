import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  deriveColoredLineArt,
  deriveHairRamp,
  deriveMaterialRamp,
  deriveSkinRamp,
  parseHex,
} from '../shared/utils/avatarColors.ts';
import {
  AVATAR_EARS,
  AVATAR_HAIR_AHOGE,
  AVATAR_HAIR_BACK,
  AVATAR_HAIR_COLOR_MODES,
  AVATAR_HAIR_FRONT,
  AVATAR_HAIR_SIDE,
  AVATAR_HYBRID_FANGS,
  AVATAR_HYBRID_HORNS,
  AVATAR_HYBRID_MARKS,
  AVATAR_HYBRID_WINGS,
  AVATAR_STYLE_PRESETS,
  SKIN_PALETTE,
  countTotalAvatarOptions,
  createDefaultAvatarConfig,
  normalizeAvatarConfig,
  randomizeAvatarConfig,
} from '../shared/utils/avatarCatalog.ts';

test('deriveColoredLineArt produces darker chromatic non-black ink derived from base surface', () => {
  const skinInk = deriveColoredLineArt('#F2C9A8');
  const rgbSkin = parseHex(skinInk);
  assert.notEqual(skinInk.toLowerCase(), '#000000', 'Line-art should not be flat black');
  assert.ok(rgbSkin.r > rgbSkin.b, 'Warm skin line-art should keep warm chromatic hue');

  const emeraldInk = deriveColoredLineArt('#34D399');
  const rgbEm = parseHex(emeraldInk);
  assert.ok(rgbEm.g > rgbEm.r, 'Emerald hair/clothing line-art should keep cool green/teal tint');
});

test('cel-shading ramps expose distinct highlight, base, shadow, and harmonic colored ink', () => {
  const skin = deriveSkinRamp('#F2C9A8');
  assert.notEqual(skin.base, skin.midShade);
  assert.notEqual(skin.base, skin.highlight);
  assert.notEqual(skin.ink.toLowerCase(), '#000000');
  assert.ok(skin.deepAO && skin.sss && skin.innerEar && skin.naturalLip);

  const hair = deriveHairRamp('#4F46E5');
  assert.notEqual(hair.base, hair.midShade);
  assert.notEqual(hair.ink.toLowerCase(), '#000000');
  assert.ok(hair.highlight && hair.specular && hair.shine && hair.deep);

  const mat = deriveMaterialRamp('#DC2626');
  assert.notEqual(mat.base, mat.shade);
  assert.notEqual(mat.ink.toLowerCase(), '#000000');
});

test('4-layer hair, dual coloring, hybrid/fantasy catalog and skin palette are populated', () => {
  assert.ok(AVATAR_HAIR_BACK.length >= 50);
  assert.ok(AVATAR_HAIR_FRONT.length >= 43);
  assert.ok(AVATAR_HAIR_SIDE.length >= 30);
  assert.ok(AVATAR_HAIR_AHOGE.length >= 26);
  assert.ok(AVATAR_HAIR_COLOR_MODES.length >= 5);
  assert.ok(AVATAR_EARS.length >= 15);
  assert.ok(AVATAR_HYBRID_HORNS.length >= 8);
  assert.ok(AVATAR_HYBRID_WINGS.length >= 6);
  assert.ok(AVATAR_HYBRID_MARKS.length >= 8);
  assert.ok(AVATAR_HYBRID_FANGS.length >= 3);
  assert.ok(SKIN_PALETTE.some((s) => s.fantasy === true));
  assert.ok(AVATAR_STYLE_PRESETS.some((p) => p.id === 'fada_astral'));
  assert.ok(countTotalAvatarOptions() > 320);
});

test('normalizeAvatarConfig preserves 4-layer hair, fine-tune sliders, and hybrid defaults', () => {
  const normalized = normalizeAvatarConfig({
    hairTop: 'coques_duplos',
    hairColorMode: 'meio_a_meio',
    hairSecondaryColor: '#38BDF8',
    hybridHorns: 'cristal',
    hybridWings: 'fada',
    hybridMark: 'terceiro_olho',
    hybridFangs: 'caninos_longos',
    eyebrowScale: 1.15,
    mouthTilt: -6,
    accessoryOffsetY: -4,
    accessoryScale: 1.1,
    accessoryTilt: 8,
  });

  assert.equal(normalized.hairTop, 'coques_duplos');
  assert.equal(normalized.hairColorMode, 'meio_a_meio');
  assert.equal(normalized.hairSecondaryColor, '#38BDF8');
  assert.equal(normalized.hybridHorns, 'cristal');
  assert.equal(normalized.hybridWings, 'fada');
  assert.equal(normalized.hybridMark, 'terceiro_olho');
  assert.equal(normalized.hybridFangs, 'caninos_longos');
  assert.equal(normalized.eyebrowScale, 1.15);
  assert.equal(normalized.mouthTilt, -6);
  assert.equal(normalized.accessoryOffsetY, -4);
  assert.equal(normalized.accessoryScale, 1.1);
  assert.equal(normalized.accessoryTilt, 8);
});

test('randomizeAvatarConfig respects category locks including hibrido and cabelo', () => {
  const base = normalizeAvatarConfig({
    ...createDefaultAvatarConfig(),
    ears: 'aquatico',
    hybridHorns: 'aureola_astral',
    hybridWings: 'anjo',
    hairBack: 'afro_puff',
    hairTop: 'coque_baguncado',
    hairColorMode: 'ombre',
  });

  const locked = randomizeAvatarConfig(base, {
    hibrido: true,
    cabelo: true,
  });

  assert.equal(locked.ears, 'aquatico');
  assert.equal(locked.hybridHorns, 'aureola_astral');
  assert.equal(locked.hybridWings, 'anjo');
  assert.equal(locked.hairBack, 'afro_puff');
  assert.equal(locked.hairTop, 'coque_baguncado');
  assert.equal(locked.hairColorMode, 'ombre');
});
