/**
 * Modular Wardrobe for Gacha Nebula characters.
 * Persists independent 'outfit', 'hair', and 'palette' snapshots in localStorage
 * and applies only the target layer without overwriting unrelated character domains.
 */

import {
  makeSlotColors,
  normalizeGachaInclusiveConfig,
  type GachaAdjustableSlotId,
  type GachaInclusiveConfig,
  type GachaNebulaConfig,
  type GachaPartAdjustment,
  type GachaSlotColors,
} from './gachaNebulaTypes';

export const GACHA_WARDROBE_STORAGE_KEY = 'odira_gacha_wardrobe_v1';

export type WardrobeItemKind = 'outfit' | 'hair' | 'palette';

export interface WardrobeEntry {
  id: string;
  kind: WardrobeItemKind;
  name: string;
  createdAt: number;
  payload: Partial<GachaNebulaConfig>;
  previewColors: string[];
  builtIn?: boolean;
}

const OUTFIT_NUMERIC_KEYS = [
  'hat',
  'glasses',
  'headAcc1',
  'headAcc2',
  'faceAcc1',
  'faceAcc2',
  'shirt',
  'shirtExtra',
  'jacket',
  'shirtLogo',
  'scarf',
  'belt',
  'sleeves',
  'shoulder',
  'wrist',
  'gloves',
  'pants',
  'socks',
  'thighAcc',
  'knee',
  'shoes',
  'cape',
  'wings',
  'tail',
  'weaponRight',
  'weaponLeft',
  'shield',
] as const;

const OUTFIT_COLOR_KEYS = [
  'hatColors',
  'glassesColors',
  'headAcc1Colors',
  'headAcc2Colors',
  'faceAcc1Colors',
  'faceAcc2Colors',
  'shirtColors',
  'shirtExtraColors',
  'jacketColors',
  'shirtLogoColors',
  'scarfColors',
  'beltColors',
  'sleevesColors',
  'shoulderColors',
  'wristColors',
  'glovesColors',
  'pantsColors',
  'socksColors',
  'thighAccColors',
  'kneeColors',
  'shoesColors',
  'capeColors',
  'wingsColors',
  'tailColors',
  'weaponRightColors',
  'weaponLeftColors',
  'shieldColors',
] as const;

const OUTFIT_ADJUSTMENT_SLOTS: ReadonlyArray<GachaAdjustableSlotId> = [
  'hat',
  'glasses',
  'headAcc1',
  'headAcc2',
  'faceAcc1',
  'faceAcc2',
  'scarf',
  'belt',
  'shirt',
  'shirtLower',
  'shirtExtra',
  'jacket',
  'shirtLogo',
  'sleevesLeft',
  'sleevesRight',
  'sleevesLowerLeft',
  'sleevesLowerRight',
  'shoulderLeft',
  'shoulderRight',
  'glovesLeft',
  'glovesRight',
  'wristLeft',
  'wristRight',
  'pantsPelvis',
  'pantsThighLeft',
  'pantsThighRight',
  'socksThighLeft',
  'socksThighRight',
  'thighAccLeft',
  'thighAccRight',
  'pantsLegLeft',
  'pantsLegRight',
  'socksLegLeft',
  'socksLegRight',
  'kneeLeft',
  'kneeRight',
  'shoeLeft',
  'shoeRight',
  'cape',
  'wings',
  'tail',
  'weaponRight',
  'weaponLeft',
  'shield',
];

const HAIR_NUMERIC_KEYS = [
  'frontHair',
  'rearHair',
  'backHair',
  'ponytail',
  'ponytail2',
  'sideHairLeft',
  'sideHairRight',
  'ahoge',
] as const;

const HAIR_ADJUSTMENT_SLOTS: ReadonlyArray<GachaAdjustableSlotId> = [
  'frontHair',
  'rearHair',
  'backHair',
  'ponytail',
  'ponytail2',
  'sideHairLeft',
  'sideHairRight',
  'ahoge',
];

const PALETTE_COLOR_KEYS = [
  'hairColors',
  'eyeLeftColors',
  'eyeRightColors',
  'pupilLeftColors',
  'pupilRightColors',
  'eyebrowColors',
  'mouthColors',
  'shirtColors',
  'shirtExtraColors',
  'jacketColors',
  'shirtLogoColors',
  'scarfColors',
  'beltColors',
  'sleevesColors',
  'shoulderColors',
  'wristColors',
  'glovesColors',
  'pantsColors',
  'socksColors',
  'thighAccColors',
  'kneeColors',
  'shoesColors',
  'hatColors',
  'glassesColors',
  'headAcc1Colors',
  'headAcc2Colors',
  'faceAcc1Colors',
  'faceAcc2Colors',
  'capeColors',
  'wingsColors',
  'tailColors',
  'weaponRightColors',
  'weaponLeftColors',
  'shieldColors',
] as const;

type OutfitNumericKey = (typeof OUTFIT_NUMERIC_KEYS)[number];
type OutfitColorKey = (typeof OUTFIT_COLOR_KEYS)[number];
type HairNumericKey = (typeof HAIR_NUMERIC_KEYS)[number];
type PaletteColorKey = (typeof PALETTE_COLOR_KEYS)[number];

function cloneSlotColors(colors: GachaSlotColors): GachaSlotColors {
  return {
    c1: colors.c1,
    c2: colors.c2,
    c3: colors.c3,
    ...(colors.c4 !== undefined ? { c4: colors.c4 } : {}),
    ...(colors.c5 !== undefined ? { c5: colors.c5 } : {}),
  };
}

function cloneAdjustment(adj: GachaPartAdjustment): GachaPartAdjustment {
  return {
    dx: adj.dx,
    dy: adj.dy,
    sx: adj.sx,
    sy: adj.sy,
    rot: adj.rot,
    ...(adj.flipX !== undefined ? { flipX: adj.flipX } : {}),
    ...(adj.z !== undefined ? { z: adj.z } : {}),
  };
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value.trim());
}

function normalizePartialSlotColors(raw: unknown): GachaSlotColors | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<Record<keyof GachaSlotColors, unknown>>;
  if (!isValidHexColor(obj.c1)) return undefined;
  const c1 = obj.c1.trim();
  const c2 = isValidHexColor(obj.c2) ? obj.c2.trim() : makeSlotColors(c1).c2;
  const c3 = isValidHexColor(obj.c3) ? obj.c3.trim() : makeSlotColors(c1).c3;
  const result: GachaSlotColors = { c1, c2, c3 };
  if (isValidHexColor(obj.c4)) result.c4 = obj.c4.trim();
  if (isValidHexColor(obj.c5)) result.c5 = obj.c5.trim();
  return result;
}

function extractScopedAdjustments(
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> | undefined,
  allowedSlots: ReadonlyArray<GachaAdjustableSlotId>
): Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> {
  const scoped: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> = {};
  if (!adjustments) return scoped;
  for (const slot of allowedSlots) {
    const entry = adjustments[slot];
    if (entry) {
      scoped[slot] = cloneAdjustment(entry);
    }
  }
  return scoped;
}

function mergeScopedAdjustments(
  current: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> | undefined,
  incoming: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> | undefined,
  scopedSlots: ReadonlyArray<GachaAdjustableSlotId>
): Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> {
  const next: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> = {};
  if (current) {
    for (const [key, val] of Object.entries(current) as Array<
      [GachaAdjustableSlotId, GachaPartAdjustment | undefined]
    >) {
      if (val) {
        next[key] = cloneAdjustment(val);
      }
    }
  }
  for (const slot of scopedSlots) {
    delete next[slot];
    const incomingSlot = incoming?.[slot];
    if (incomingSlot) {
      next[slot] = cloneAdjustment(incomingSlot);
    }
  }
  return next;
}

function collectUniqueColors(candidates: ReadonlyArray<string | undefined>, max = 5): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const hex of candidates) {
    if (!hex || !isValidHexColor(hex)) continue;
    const norm = hex.trim().toUpperCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
    if (out.length >= max) break;
  }
  return out;
}

export function extractOutfitFromGacha(g: GachaNebulaConfig): Partial<GachaNebulaConfig> {
  const payload: Partial<GachaNebulaConfig> = {};

  for (const key of OUTFIT_NUMERIC_KEYS) {
    payload[key] = g[key];
  }
  for (const key of OUTFIT_COLOR_KEYS) {
    payload[key] = cloneSlotColors(g[key]);
  }

  payload.adjustments = extractScopedAdjustments(g.adjustments, OUTFIT_ADJUSTMENT_SLOTS);

  const inc = normalizeGachaInclusiveConfig(g.inclusive);
  payload.inclusive = normalizeGachaInclusiveConfig({
    extraCape: inc.extraCape,
    extraTail: inc.extraTail,
    extraWings: inc.extraWings,
    rings: inc.rings,
    ringsColor: inc.ringsColor,
  });

  return payload;
}

export function extractHairFromGacha(g: GachaNebulaConfig): Partial<GachaNebulaConfig> {
  const payload: Partial<GachaNebulaConfig> = {
    hairColors: cloneSlotColors(g.hairColors),
    hairFadeOpacity: g.hairFadeOpacity,
  };

  for (const key of HAIR_NUMERIC_KEYS) {
    payload[key] = g[key];
  }

  payload.adjustments = extractScopedAdjustments(g.adjustments, HAIR_ADJUSTMENT_SLOTS);

  const inc = normalizeGachaInclusiveConfig(g.inclusive);
  payload.inclusive = normalizeGachaInclusiveConfig({
    afroHairStyle: inc.afroHairStyle,
  });

  return payload;
}

export function extractPaletteFromGacha(g: GachaNebulaConfig): Partial<GachaNebulaConfig> {
  const payload: Partial<GachaNebulaConfig> = {};
  for (const key of PALETTE_COLOR_KEYS) {
    payload[key] = cloneSlotColors(g[key]);
  }
  return payload;
}

export function applyWardrobeEntry(
  current: GachaNebulaConfig,
  entry: WardrobeEntry
): GachaNebulaConfig {
  const payload = entry.payload;

  if (entry.kind === 'outfit') {
    const next: GachaNebulaConfig = { ...current };

    for (const key of OUTFIT_NUMERIC_KEYS) {
      const val = payload[key as OutfitNumericKey];
      if (typeof val === 'number' && Number.isFinite(val)) {
        next[key] = val;
      }
    }

    for (const key of OUTFIT_COLOR_KEYS) {
      const col = payload[key as OutfitColorKey];
      if (col) {
        next[key] = cloneSlotColors(col);
      }
    }

    next.adjustments = mergeScopedAdjustments(
      current.adjustments,
      payload.adjustments,
      OUTFIT_ADJUSTMENT_SLOTS
    );

    if (payload.inclusive) {
      const curInc: GachaInclusiveConfig = normalizeGachaInclusiveConfig(current.inclusive);
      const inInc = payload.inclusive;
      next.inclusive = {
        ...curInc,
        extraCape: inInc.extraCape ?? curInc.extraCape,
        extraTail: inInc.extraTail ?? curInc.extraTail,
        extraWings: inInc.extraWings ?? curInc.extraWings,
        rings: inInc.rings ?? curInc.rings,
        ringsColor: inInc.ringsColor ?? curInc.ringsColor,
      };
    }

    return next;
  }

  if (entry.kind === 'hair') {
    const next: GachaNebulaConfig = { ...current };

    for (const key of HAIR_NUMERIC_KEYS) {
      const val = payload[key as HairNumericKey];
      if (typeof val === 'number' && Number.isFinite(val)) {
        next[key] = val;
      }
    }

    if (payload.hairColors) {
      next.hairColors = cloneSlotColors(payload.hairColors);
    }

    if (typeof payload.hairFadeOpacity === 'number' && Number.isFinite(payload.hairFadeOpacity)) {
      next.hairFadeOpacity = Math.max(0, Math.min(1, payload.hairFadeOpacity));
    }

    next.adjustments = mergeScopedAdjustments(
      current.adjustments,
      payload.adjustments,
      HAIR_ADJUSTMENT_SLOTS
    );

    if (payload.inclusive) {
      const curInc: GachaInclusiveConfig = normalizeGachaInclusiveConfig(current.inclusive);
      next.inclusive = {
        ...curInc,
        afroHairStyle: payload.inclusive.afroHairStyle ?? curInc.afroHairStyle,
      };
    }

    return next;
  }

  // kind === 'palette'
  const next: GachaNebulaConfig = { ...current };
  for (const key of PALETTE_COLOR_KEYS) {
    const col = payload[key as PaletteColorKey];
    if (col) {
      next[key] = cloneSlotColors(col);
    }
  }
  return next;
}

function buildPreviewColors(kind: WardrobeItemKind, payload: Partial<GachaNebulaConfig>): string[] {
  if (kind === 'hair') {
    return collectUniqueColors(
      [
        payload.hairColors?.c1,
        payload.hairColors?.c3,
        payload.hairColors?.c5,
        payload.hairColors?.c4,
        payload.hairColors?.c2,
      ],
      4
    );
  }
  if (kind === 'outfit') {
    return collectUniqueColors(
      [
        payload.jacketColors?.c1,
        payload.shirtColors?.c1,
        payload.scarfColors?.c1,
        payload.pantsColors?.c1,
        payload.capeColors?.c1,
        payload.shoesColors?.c1,
        payload.shirtColors?.c3,
      ],
      5
    );
  }
  return collectUniqueColors(
    [
      payload.hairColors?.c1,
      payload.eyeLeftColors?.c1,
      payload.shirtColors?.c1,
      payload.scarfColors?.c1,
      payload.jacketColors?.c3,
    ],
    5
  );
}

export const BUILTIN_WARDROBE_ENTRIES: ReadonlyArray<WardrobeEntry> = [
  {
    id: 'builtin-outfit-urbano-noturno',
    kind: 'outfit',
    name: 'Urbano Noturno',
    createdAt: 1,
    builtIn: true,
    previewColors: ['#1E293B', '#3B82F6', '#E2E8F0', '#F59E0B'],
    payload: {
      hat: 0,
      glasses: 0,
      headAcc1: 0,
      headAcc2: 0,
      faceAcc1: 0,
      faceAcc2: 0,
      shirt: 14,
      shirtColors: makeSlotColors('#E2E8F0', '#475569', '#3B82F6'),
      shirtExtra: 0,
      shirtExtraColors: makeSlotColors('#CBD5E1', '#475569', '#94A3B8'),
      jacket: 18,
      jacketColors: makeSlotColors('#1E293B', '#0B1120', '#38BDF8'),
      shirtLogo: 0,
      shirtLogoColors: makeSlotColors('#38BDF8', '#0F172A', '#E0F2FE'),
      scarf: 12,
      scarfColors: makeSlotColors('#2563EB', '#172554', '#93C5FD'),
      belt: 8,
      beltColors: makeSlotColors('#0F172A', '#020617', '#F59E0B'),
      sleeves: 14,
      sleevesColors: makeSlotColors('#1E293B', '#0B1120', '#38BDF8'),
      shoulder: 0,
      shoulderColors: makeSlotColors('#334155', '#0F172A', '#94A3B8'),
      wrist: 5,
      wristColors: makeSlotColors('#F59E0B', '#78350F', '#FEF3C7'),
      gloves: 0,
      glovesColors: makeSlotColors('#1E293B', '#0B1120', '#64748B'),
      pants: 12,
      pantsColors: makeSlotColors('#111827', '#030712', '#334155'),
      socks: 6,
      socksColors: makeSlotColors('#E2E8F0', '#64748B', '#38BDF8'),
      thighAcc: 0,
      thighAccColors: makeSlotColors('#1E293B', '#0F172A', '#F59E0B'),
      knee: 0,
      kneeColors: makeSlotColors('#334155', '#0F172A', '#94A3B8'),
      shoes: 15,
      shoesColors: makeSlotColors('#1E293B', '#090D16', '#38BDF8'),
      cape: 0,
      capeColors: makeSlotColors('#1E293B', '#0B1120', '#38BDF8'),
      wings: 0,
      wingsColors: makeSlotColors('#E2E8F0', '#475569', '#93C5FD'),
      tail: 0,
      tailColors: makeSlotColors('#1E293B', '#0B1120', '#64748B'),
      weaponRight: 0,
      weaponRightColors: makeSlotColors('#94A3B8', '#1E293B', '#38BDF8'),
      weaponLeft: 0,
      weaponLeftColors: makeSlotColors('#94A3B8', '#1E293B', '#38BDF8'),
      shield: 0,
      shieldColors: makeSlotColors('#334155', '#0F172A', '#38BDF8'),
      adjustments: {},
      inclusive: normalizeGachaInclusiveConfig({
        extraCape: 'nenhum',
        extraTail: 'nenhum',
        extraWings: 'nenhum',
        rings: 'dir',
        ringsColor: '#F59E0B',
      }),
    },
  },
  {
    id: 'builtin-outfit-guardiao-estelar',
    kind: 'outfit',
    name: 'Guardião Estelar',
    createdAt: 2,
    builtIn: true,
    previewColors: ['#312E81', '#D97706', '#A78BFA', '#1E1B4B'],
    payload: {
      hat: 0,
      glasses: 0,
      headAcc1: 11,
      headAcc1Colors: makeSlotColors('#F59E0B', '#78350F', '#FEF3C7'),
      headAcc2: 0,
      headAcc2Colors: makeSlotColors('#A78BFA', '#3B0764', '#EDE9FE'),
      faceAcc1: 0,
      faceAcc1Colors: makeSlotColors('#F59E0B', '#78350F', '#FEF3C7'),
      faceAcc2: 0,
      faceAcc2Colors: makeSlotColors('#E2E8F0', '#475569', '#FFFFFF'),
      shirt: 32,
      shirtColors: makeSlotColors('#312E81', '#14123D', '#F59E0B'),
      shirtExtra: 6,
      shirtExtraColors: makeSlotColors('#4338CA', '#1E1B4B', '#FDE68A'),
      jacket: 0,
      jacketColors: makeSlotColors('#1E1B4B', '#0C0A24', '#F59E0B'),
      shirtLogo: 0,
      shirtLogoColors: makeSlotColors('#FDE68A', '#78350F', '#FFFFFF'),
      scarf: 0,
      scarfColors: makeSlotColors('#4338CA', '#1E1B4B', '#C4B5FD'),
      belt: 24,
      beltColors: makeSlotColors('#451A03', '#1C0A00', '#F59E0B'),
      sleeves: 26,
      sleevesColors: makeSlotColors('#312E81', '#14123D', '#A78BFA'),
      shoulder: 14,
      shoulderColors: makeSlotColors('#D97706', '#78350F', '#FEF3C7'),
      wrist: 0,
      wristColors: makeSlotColors('#F59E0B', '#78350F', '#FEF3C7'),
      gloves: 9,
      glovesColors: makeSlotColors('#1E1B4B', '#0C0A24', '#F59E0B'),
      pants: 19,
      pantsColors: makeSlotColors('#1E1B4B', '#0C0A24', '#6366F1'),
      socks: 0,
      socksColors: makeSlotColors('#E0E7FF', '#4338CA', '#FFFFFF'),
      thighAcc: 0,
      thighAccColors: makeSlotColors('#312E81', '#14123D', '#F59E0B'),
      knee: 4,
      kneeColors: makeSlotColors('#D97706', '#78350F', '#FEF3C7'),
      shoes: 28,
      shoesColors: makeSlotColors('#2E1065', '#12052B', '#F59E0B'),
      cape: 0,
      capeColors: makeSlotColors('#312E81', '#14123D', '#A78BFA'),
      wings: 0,
      wingsColors: makeSlotColors('#EDE9FE', '#5B21B6', '#FDE68A'),
      tail: 0,
      tailColors: makeSlotColors('#312E81', '#14123D', '#A78BFA'),
      weaponRight: 0,
      weaponRightColors: makeSlotColors('#F59E0B', '#78350F', '#FEF3C7'),
      weaponLeft: 0,
      weaponLeftColors: makeSlotColors('#F59E0B', '#78350F', '#FEF3C7'),
      shield: 0,
      shieldColors: makeSlotColors('#312E81', '#14123D', '#F59E0B'),
      adjustments: {},
      inclusive: normalizeGachaInclusiveConfig({
        extraCape: 'capa_estrelar',
        extraTail: 'nenhum',
        extraWings: 'nenhum',
        rings: 'ambos',
        ringsColor: '#F59E0B',
      }),
    },
  },
  {
    id: 'builtin-hair-box-braids',
    kind: 'hair',
    name: 'Box Braids & Brilho',
    createdAt: 3,
    builtIn: true,
    previewColors: ['#2B1B17', '#6B3E26', '#D97706', '#140C0A'],
    payload: {
      frontHair: 0,
      rearHair: 0,
      backHair: 0,
      ponytail: 0,
      ponytail2: 0,
      sideHairLeft: 0,
      sideHairRight: 0,
      ahoge: 0,
      hairColors: {
        c1: '#2B1B17',
        c2: '#140C0A',
        c3: '#6B3E26',
        c4: '#4A2B1D',
        c5: '#D97706',
      },
      hairFadeOpacity: 0.45,
      adjustments: {},
      inclusive: normalizeGachaInclusiveConfig({
        afroHairStyle: 'box_braids',
      }),
    },
  },
  {
    id: 'builtin-hair-estelar-longo',
    kind: 'hair',
    name: 'Corte Estelar Longo',
    createdAt: 4,
    builtIn: true,
    previewColors: ['#3B4270', '#8EA2F0', '#7C3AED', '#1D203C'],
    payload: {
      frontHair: 24,
      rearHair: 19,
      backHair: 15,
      ponytail: 0,
      ponytail2: 0,
      sideHairLeft: 8,
      sideHairRight: 8,
      ahoge: 5,
      hairColors: {
        c1: '#3B4270',
        c2: '#1D203C',
        c3: '#8EA2F0',
        c4: '#5D68A8',
        c5: '#7C3AED',
      },
      hairFadeOpacity: 0.68,
      adjustments: {},
      inclusive: normalizeGachaInclusiveConfig({
        afroHairStyle: 'nenhum',
      }),
    },
  },
  {
    id: 'builtin-palette-crepusculo-neon',
    kind: 'palette',
    name: 'Crepúsculo Neon',
    createdAt: 5,
    builtIn: true,
    previewColors: ['#312E81', '#06B6D4', '#EC4899', '#0F172A', '#A5F3FC'],
    payload: {
      hairColors: { c1: '#312E81', c2: '#14123D', c3: '#818CF8', c4: '#4F46E5', c5: '#EC4899' },
      eyeLeftColors: { c1: '#06B6D4', c2: '#0E7490', c3: '#FFFFFF', c4: '#A5F3FC' },
      eyeRightColors: { c1: '#06B6D4', c2: '#0E7490', c3: '#FFFFFF', c4: '#A5F3FC' },
      pupilLeftColors: makeSlotColors('#083344', '#020617', '#CFFAFE'),
      pupilRightColors: makeSlotColors('#083344', '#020617', '#CFFAFE'),
      eyebrowColors: makeSlotColors('#262366', '#14123D', '#6366F1'),
      mouthColors: { c1: '#F472B6', c2: '#831843', c3: '#FFFFFF' },
      shirtColors: makeSlotColors('#1E1B4B', '#0C0A24', '#06B6D4'),
      shirtExtraColors: makeSlotColors('#312E81', '#14123D', '#F472B6'),
      jacketColors: makeSlotColors('#0F172A', '#020617', '#EC4899'),
      shirtLogoColors: makeSlotColors('#06B6D4', '#083344', '#ECFEFF'),
      scarfColors: makeSlotColors('#EC4899', '#831843', '#FBCFE8'),
      beltColors: makeSlotColors('#0F172A', '#020617', '#06B6D4'),
      sleevesColors: makeSlotColors('#0F172A', '#020617', '#06B6D4'),
      shoulderColors: makeSlotColors('#312E81', '#14123D', '#EC4899'),
      wristColors: makeSlotColors('#06B6D4', '#0E7490', '#CFFAFE'),
      glovesColors: makeSlotColors('#0F172A', '#020617', '#EC4899'),
      pantsColors: makeSlotColors('#0F172A', '#020617', '#334155'),
      socksColors: makeSlotColors('#1E293B', '#090D16', '#06B6D4'),
      thighAccColors: makeSlotColors('#EC4899', '#831843', '#FBCFE8'),
      kneeColors: makeSlotColors('#1E293B', '#090D16', '#06B6D4'),
      shoesColors: makeSlotColors('#0F172A', '#020617', '#EC4899'),
      hatColors: makeSlotColors('#1E1B4B', '#0C0A24', '#06B6D4'),
      glassesColors: makeSlotColors('#0F172A', '#020617', '#06B6D4'),
      headAcc1Colors: makeSlotColors('#EC4899', '#831843', '#FBCFE8'),
      headAcc2Colors: makeSlotColors('#06B6D4', '#0E7490', '#CFFAFE'),
      faceAcc1Colors: makeSlotColors('#EC4899', '#831843', '#FBCFE8'),
      faceAcc2Colors: makeSlotColors('#06B6D4', '#0E7490', '#CFFAFE'),
      capeColors: makeSlotColors('#1E1B4B', '#0C0A24', '#EC4899'),
      wingsColors: makeSlotColors('#A5F3FC', '#0E7490', '#F472B6'),
      tailColors: makeSlotColors('#312E81', '#14123D', '#EC4899'),
      weaponRightColors: makeSlotColors('#334155', '#0F172A', '#06B6D4'),
      weaponLeftColors: makeSlotColors('#334155', '#0F172A', '#EC4899'),
      shieldColors: makeSlotColors('#1E1B4B', '#0C0A24', '#06B6D4'),
    },
  },
  {
    id: 'builtin-palette-terra-ambar',
    kind: 'palette',
    name: 'Terra & Âmbar',
    createdAt: 6,
    builtIn: true,
    previewColors: ['#7C2D12', '#D97706', '#3F6212', '#FEF3C7', '#451A03'],
    payload: {
      hairColors: { c1: '#5C2D16', c2: '#291208', c3: '#C27849', c4: '#8C4A27', c5: '#D97706' },
      eyeLeftColors: { c1: '#D97706', c2: '#78350F', c3: '#FFFFFF', c4: '#FDE68A' },
      eyeRightColors: { c1: '#D97706', c2: '#78350F', c3: '#FFFFFF', c4: '#FDE68A' },
      pupilLeftColors: makeSlotColors('#451A03', '#1C0A00', '#FEF3C7'),
      pupilRightColors: makeSlotColors('#451A03', '#1C0A00', '#FEF3C7'),
      eyebrowColors: makeSlotColors('#451A03', '#1C0A00', '#7C2D12'),
      mouthColors: { c1: '#D97762', c2: '#6B2A1E', c3: '#FFFFFF' },
      shirtColors: makeSlotColors('#FEF3C7', '#78350F', '#D97706'),
      shirtExtraColors: makeSlotColors('#9A3412', '#431407', '#FDE68A'),
      jacketColors: makeSlotColors('#3F6212', '#1A2E05', '#D97706'),
      shirtLogoColors: makeSlotColors('#D97706', '#78350F', '#FEF3C7'),
      scarfColors: makeSlotColors('#B45309', '#451A03', '#FDE68A'),
      beltColors: makeSlotColors('#451A03', '#1C0A00', '#F59E0B'),
      sleevesColors: makeSlotColors('#3F6212', '#1A2E05', '#BEF264'),
      shoulderColors: makeSlotColors('#7C2D12', '#431407', '#F59E0B'),
      wristColors: makeSlotColors('#D97706', '#78350F', '#FEF3C7'),
      glovesColors: makeSlotColors('#451A03', '#1C0A00', '#B45309'),
      pantsColors: makeSlotColors('#292524', '#0C0A09', '#78716C'),
      socksColors: makeSlotColors('#F5F5F4', '#57534E', '#D97706'),
      thighAccColors: makeSlotColors('#7C2D12', '#431407', '#F59E0B'),
      kneeColors: makeSlotColors('#451A03', '#1C0A00', '#D97706'),
      shoesColors: makeSlotColors('#451A03', '#1C0A00', '#B45309'),
      hatColors: makeSlotColors('#3F6212', '#1A2E05', '#F59E0B'),
      glassesColors: makeSlotColors('#451A03', '#1C0A00', '#FDE68A'),
      headAcc1Colors: makeSlotColors('#D97706', '#78350F', '#FEF3C7'),
      headAcc2Colors: makeSlotColors('#3F6212', '#1A2E05', '#BEF264'),
      faceAcc1Colors: makeSlotColors('#B45309', '#451A03', '#FDE68A'),
      faceAcc2Colors: makeSlotColors('#FEF3C7', '#78350F', '#FFFFFF'),
      capeColors: makeSlotColors('#7C2D12', '#431407', '#F59E0B'),
      wingsColors: makeSlotColors('#FEF3C7', '#78350F', '#F59E0B'),
      tailColors: makeSlotColors('#5C2D16', '#291208', '#D97706'),
      weaponRightColors: makeSlotColors('#78716C', '#292524', '#F59E0B'),
      weaponLeftColors: makeSlotColors('#78716C', '#292524', '#F59E0B'),
      shieldColors: makeSlotColors('#451A03', '#1C0A00', '#F59E0B'),
    },
  },
];

function isWardrobeItemKind(value: unknown): value is WardrobeItemKind {
  return value === 'outfit' || value === 'hair' || value === 'palette';
}

function sanitizeStoredPayload(
  kind: WardrobeItemKind,
  rawPayload: unknown
): Partial<GachaNebulaConfig> {
  if (!rawPayload || typeof rawPayload !== 'object') return {};
  const src = rawPayload as Record<string, unknown>;
  const out: Partial<GachaNebulaConfig> = {};

  if (kind === 'outfit') {
    for (const key of OUTFIT_NUMERIC_KEYS) {
      const v = src[key];
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[key] = v;
      }
    }
    for (const key of OUTFIT_COLOR_KEYS) {
      const col = normalizePartialSlotColors(src[key]);
      if (col) out[key] = col;
    }
    if (src.adjustments && typeof src.adjustments === 'object') {
      out.adjustments = extractScopedAdjustments(
        src.adjustments as Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>,
        OUTFIT_ADJUSTMENT_SLOTS
      );
    }
    if (src.inclusive && typeof src.inclusive === 'object') {
      out.inclusive = normalizeGachaInclusiveConfig(src.inclusive as Partial<GachaInclusiveConfig>);
    }
    return out;
  }

  if (kind === 'hair') {
    for (const key of HAIR_NUMERIC_KEYS) {
      const v = src[key];
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[key] = v;
      }
    }
    const hairCol = normalizePartialSlotColors(src.hairColors);
    if (hairCol) out.hairColors = hairCol;
    if (typeof src.hairFadeOpacity === 'number' && Number.isFinite(src.hairFadeOpacity)) {
      out.hairFadeOpacity = Math.max(0, Math.min(1, src.hairFadeOpacity));
    }
    if (src.adjustments && typeof src.adjustments === 'object') {
      out.adjustments = extractScopedAdjustments(
        src.adjustments as Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>,
        HAIR_ADJUSTMENT_SLOTS
      );
    }
    if (src.inclusive && typeof src.inclusive === 'object') {
      out.inclusive = normalizeGachaInclusiveConfig(src.inclusive as Partial<GachaInclusiveConfig>);
    }
    return out;
  }

  for (const key of PALETTE_COLOR_KEYS) {
    const col = normalizePartialSlotColors(src[key]);
    if (col) out[key] = col;
  }
  return out;
}

function normalizeStoredEntry(raw: unknown): WardrobeEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (!isWardrobeItemKind(obj.kind)) return null;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;

  const payload = sanitizeStoredPayload(obj.kind, obj.payload);
  const rawPreview = Array.isArray(obj.previewColors)
    ? obj.previewColors.filter((c): c is string => isValidHexColor(c))
    : [];
  const previewColors =
    rawPreview.length > 0 ? collectUniqueColors(rawPreview, 5) : buildPreviewColors(obj.kind, payload);

  return {
    id: obj.id.trim(),
    kind: obj.kind,
    name: obj.name.trim().slice(0, 60),
    createdAt:
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
        ? obj.createdAt
        : Date.now(),
    payload,
    previewColors,
    builtIn: false,
  };
}

export function loadWardrobeEntries(): WardrobeEntry[] {
  const userEntries: WardrobeEntry[] = [];
  const builtInIds = new Set(BUILTIN_WARDROBE_ENTRIES.map((e) => e.id));

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(GACHA_WARDROBE_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const seen = new Set<string>(builtInIds);
          for (const item of parsed) {
            const normalized = normalizeStoredEntry(item);
            if (!normalized || seen.has(normalized.id)) continue;
            seen.add(normalized.id);
            userEntries.push(normalized);
          }
        }
      }
    }
  } catch {
    // Ignore corrupt or inaccessible localStorage
  }

  userEntries.sort((a, b) => b.createdAt - a.createdAt);
  return [...userEntries, ...BUILTIN_WARDROBE_ENTRIES];
}

export function saveWardrobeEntries(entries: WardrobeEntry[]): void {
  const userOnly = entries.filter((entry) => !entry.builtIn);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GACHA_WARDROBE_STORAGE_KEY, JSON.stringify(userOnly));
    }
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function createWardrobeEntry(
  kind: WardrobeItemKind,
  name: string,
  g: GachaNebulaConfig
): WardrobeEntry {
  const payload =
    kind === 'outfit'
      ? extractOutfitFromGacha(g)
      : kind === 'hair'
        ? extractHairFromGacha(g)
        : extractPaletteFromGacha(g);

  const fallbackLabel =
    kind === 'outfit' ? 'Outfit' : kind === 'hair' ? 'Penteado' : 'Paleta';
  const cleanName = name.trim().slice(0, 60) || fallbackLabel;
  const randomPart = Math.random().toString(36).slice(2, 8);

  return {
    id: `wardrobe-${kind}-${Date.now()}-${randomPart}`,
    kind,
    name: cleanName,
    createdAt: Date.now(),
    payload,
    previewColors: buildPreviewColors(kind, payload),
    builtIn: false,
  };
}
