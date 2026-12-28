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

export const BUILTIN_WARDROBE_ENTRIES: ReadonlyArray<WardrobeEntry> = [];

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
