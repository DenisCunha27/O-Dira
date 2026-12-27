/**
 * Gacha Nebula Character Creator — Data Model, Defaults, Normalization, Presets & Randomizer.
 * Pure TypeScript, zero external dependencies, strict typing (no any).
 */

export type GachaPartCategoryKey =
  | 'frontHair'
  | 'rearHair'
  | 'backHair'
  | 'ponytail'
  | 'sideHair'
  | 'ahoge'
  | 'headShape'
  | 'eyeLeft'
  | 'eyeRight'
  | 'pupils'
  | 'eyeHighlight'
  | 'eyebrows'
  | 'mouth'
  | 'nose'
  | 'blush'
  | 'faceShadow'
  | 'ears'
  | 'hat'
  | 'glasses'
  | 'headAcc'
  | 'faceAcc'
  | 'shirt'
  | 'shirtLower'
  | 'shirtExtra'
  | 'jacket'
  | 'jacketLower'
  | 'shirtLogo'
  | 'scarf'
  | 'belt'
  | 'sleevesUpper'
  | 'sleevesLower'
  | 'shoulder'
  | 'wrist'
  | 'hands'
  | 'gloves'
  | 'pantsPelvis'
  | 'pantsThigh'
  | 'pantsLeg'
  | 'socksThigh'
  | 'socksLeg'
  | 'thighAcc'
  | 'knee'
  | 'shoes'
  | 'cape'
  | 'wings'
  | 'tail'
  | 'weapon'
  | 'shield'
  | 'fx'
  | 'emote'
  | 'shadow'
  | 'pet';

export type GachaColorLayerKey = 'c1' | 'c2' | 'c3' | 'c4' | 'c5';

export interface GachaSlotColors {
  c1: string;
  c2: string;
  c3: string;
  c4?: string;
  c5?: string;
}

export interface GachaPartAdjustment {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  flipX?: boolean;
}

export type GachaAdjustableSlotId =
  | 'head'
  | 'frontHair'
  | 'rearHair'
  | 'backHair'
  | 'ponytail'
  | 'ponytail2'
  | 'sideHairLeft'
  | 'sideHairRight'
  | 'ahoge'
  | 'eyeLeft'
  | 'eyeRight'
  | 'pupilLeft'
  | 'pupilRight'
  | 'eyebrowLeft'
  | 'eyebrowRight'
  | 'mouth'
  | 'nose'
  | 'blush'
  | 'earLeft'
  | 'earRight'
  | 'hat'
  | 'glasses'
  | 'headAcc1'
  | 'headAcc2'
  | 'faceAcc1'
  | 'faceAcc2'
  | 'scarf'
  | 'belt'
  | 'cape'
  | 'wings'
  | 'tail'
  | 'weaponRight'
  | 'weaponLeft'
  | 'shield'
  | 'pet'
  | 'emote'
  | 'fx';

export interface GachaNebulaConfig {
  /** Schema version for future-safe migrations */
  version: 1;
  /** Pose index (0..629) from Gacha Nebula's 630 authentic poses */
  poseIndex: number;
  /** Mirror entire character horizontally */
  flipX: boolean;
  /** Global scale multipliers */
  bodyScale: number;
  headScale: number;

  /** Skin & Head base */
  skinColor: string;
  skinOutline: string;
  headShape: number; // 1..31
  handLeft: number; // 1..64
  handRight: number; // 1..64

  /** Hair (0 = none, 1..N = frame index) */
  frontHair: number;
  rearHair: number;
  backHair: number;
  ponytail: number;
  ponytail2: number;
  sideHairLeft: number;
  sideHairRight: number;
  ahoge: number;
  hairColors: GachaSlotColors; // c1=base, c2=outline, c3=highlight, c4=accent, c5=fade/tip
  hairFadeOpacity: number; // 0..1

  /** Face & Eyes */
  eyeLeft: number;
  eyeRight: number;
  linkEyes: boolean;
  eyeLeftColors: GachaSlotColors; // c1=iris, c2=outline, c3=sclera, c4=sub-iris
  eyeRightColors: GachaSlotColors;
  pupilLeft: number;
  pupilRight: number;
  pupilLeftColors: GachaSlotColors;
  pupilRightColors: GachaSlotColors;
  eyeHighlight: number;
  eyeHighlightOpacity: number;
  eyebrowLeft: number;
  eyebrowRight: number;
  eyebrowColors: GachaSlotColors; // c1=fill, c2=outline
  mouth: number;
  mouthColors: GachaSlotColors; // c1=inner/lips, c2=outline, c3=tongue/teeth
  nose: number;
  noseColors: GachaSlotColors;
  blush: number;
  blushColor: string;
  blushOpacity: number;
  faceShadow: number;
  faceShadowOpacity: number;
  earLeft: number;
  earRight: number;
  earColors: GachaSlotColors;

  /** Head & Face Accessories */
  hat: number;
  hatColors: GachaSlotColors;
  glasses: number;
  glassesColors: GachaSlotColors;
  headAcc1: number;
  headAcc1Colors: GachaSlotColors;
  headAcc2: number;
  headAcc2Colors: GachaSlotColors;
  faceAcc1: number;
  faceAcc1Colors: GachaSlotColors;
  faceAcc2: number;
  faceAcc2Colors: GachaSlotColors;

  /** Clothing — Torso & Neck */
  shirt: number;
  shirtColors: GachaSlotColors;
  shirtExtra: number;
  shirtExtraColors: GachaSlotColors;
  jacket: number;
  jacketColors: GachaSlotColors;
  shirtLogo: number;
  shirtLogoColors: GachaSlotColors;
  scarf: number;
  scarfColors: GachaSlotColors;
  belt: number;
  beltColors: GachaSlotColors;

  /** Clothing — Arms & Hands */
  sleeves: number;
  sleevesColors: GachaSlotColors;
  shoulder: number;
  shoulderColors: GachaSlotColors;
  wrist: number;
  wristColors: GachaSlotColors;
  gloves: number;
  glovesColors: GachaSlotColors;

  /** Clothing — Legs & Feet */
  pants: number;
  pantsColors: GachaSlotColors;
  socks: number;
  socksColors: GachaSlotColors;
  thighAcc: number;
  thighAccColors: GachaSlotColors;
  knee: number;
  kneeColors: GachaSlotColors;
  shoes: number;
  shoesColors: GachaSlotColors;

  /** Back, Weapons & Extras */
  cape: number;
  capeColors: GachaSlotColors;
  wings: number;
  wingsColors: GachaSlotColors;
  tail: number;
  tailColors: GachaSlotColors;
  weaponRight: number;
  weaponRightColors: GachaSlotColors;
  weaponLeft: number;
  weaponLeftColors: GachaSlotColors;
  shield: number;
  shieldColors: GachaSlotColors;

  /** Scene FX, Shadow, Emote & Pet */
  shadow: number;
  shadowOpacity: number;
  fx: number;
  fxColors: GachaSlotColors;
  emote: number;
  pet: number;
  petColors: GachaSlotColors;

  /** Per-slot fine adjustments (Gacha Nebula Adjust feature) */
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>;
  /** Optional hidden slots */
  hiddenSlots?: Partial<Record<GachaAdjustableSlotId, boolean>>;
}

export const DEFAULT_PART_ADJUSTMENT: GachaPartAdjustment = {
  dx: 0,
  dy: 0,
  sx: 1,
  sy: 1,
  rot: 0,
  flipX: false,
};

export function deriveDarkOutline(hex: string, factor = 0.42): string {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : '888888';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function deriveLightTint(hex: string, mix = 0.45): string {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : '888888';
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - mix) + 255 * mix));
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - mix) + 255 * mix));
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - mix) + 255 * mix));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function makeSlotColors(
  c1: string,
  c2?: string,
  c3?: string,
  c4?: string,
  c5?: string
): GachaSlotColors {
  return {
    c1,
    c2: c2 ?? deriveDarkOutline(c1, 0.35),
    c3: c3 ?? deriveLightTint(c1, 0.35),
    ...(c4 ? { c4 } : {}),
    ...(c5 ? { c5 } : {}),
  };
}

export function createDefaultGachaNebulaConfig(): GachaNebulaConfig {
  return {
    version: 1,
    poseIndex: 0,
    flipX: false,
    bodyScale: 1,
    headScale: 1,

    skinColor: '#FCE0D1',
    skinOutline: '#B97A64',
    headShape: 1,
    handLeft: 1,
    handRight: 1,

    frontHair: 12,
    rearHair: 18,
    backHair: 5,
    ponytail: 0,
    ponytail2: 0,
    sideHairLeft: 0,
    sideHairRight: 0,
    ahoge: 4,
    hairColors: {
      c1: '#3B4270',
      c2: '#1D203C',
      c3: '#8EA2F0',
      c4: '#5D68A8',
      c5: '#6C5CE7',
    },
    hairFadeOpacity: 0.72,

    eyeLeft: 12,
    eyeRight: 12,
    linkEyes: true,
    eyeLeftColors: {
      c1: '#4F7DF3',
      c2: '#1B1F36',
      c3: '#FFFFFF',
      c4: '#93C5FD',
    },
    eyeRightColors: {
      c1: '#4F7DF3',
      c2: '#1B1F36',
      c3: '#FFFFFF',
      c4: '#93C5FD',
    },
    pupilLeft: 5,
    pupilRight: 5,
    pupilLeftColors: { c1: '#172554', c2: '#0F172A', c3: '#E0F2FE' },
    pupilRightColors: { c1: '#172554', c2: '#0F172A', c3: '#E0F2FE' },
    eyeHighlight: 2,
    eyeHighlightOpacity: 0.9,
    eyebrowLeft: 4,
    eyebrowRight: 4,
    eyebrowColors: { c1: '#2A2F54', c2: '#181A30', c3: '#2A2F54' },
    mouth: 5,
    mouthColors: { c1: '#E88C9A', c2: '#6B3440', c3: '#FFFFFF' },
    nose: 2,
    noseColors: { c1: '#D1937C', c2: '#B5745E', c3: '#FCE0D1' },
    blush: 3,
    blushColor: '#F48CA0',
    blushOpacity: 0.55,
    faceShadow: 0,
    faceShadowOpacity: 0.45,
    earLeft: 0,
    earRight: 0,
    earColors: { c1: '#FCE0D1', c2: '#B97A64', c3: '#F2B8A2' },

    hat: 0,
    hatColors: makeSlotColors('#2D3448', '#141824', '#E2B76A'),
    glasses: 0,
    glassesColors: makeSlotColors('#242938', '#11141C', '#93C5FD'),
    headAcc1: 0,
    headAcc1Colors: makeSlotColors('#E2B76A', '#6E4E1B', '#FFF5D6'),
    headAcc2: 0,
    headAcc2Colors: makeSlotColors('#7C6BF0', '#2E236E', '#DDD6FE'),
    faceAcc1: 0,
    faceAcc1Colors: makeSlotColors('#F43F5E', '#7F1D1D', '#FDA4AF'),
    faceAcc2: 0,
    faceAcc2Colors: makeSlotColors('#E2E8F0', '#475569', '#FFFFFF'),

    shirt: 14,
    shirtColors: makeSlotColors('#2C334A', '#131724', '#60A5FA'),
    shirtExtra: 0,
    shirtExtraColors: makeSlotColors('#E2E8F0', '#475569', '#94A3B8'),
    jacket: 18,
    jacketColors: makeSlotColors('#1E2436', '#0D101A', '#E2B76A'),
    shirtLogo: 0,
    shirtLogoColors: makeSlotColors('#F8FAFC', '#1E293B', '#60A5FA'),
    scarf: 8,
    scarfColors: makeSlotColors('#3B82F6', '#1E3A8A', '#DBEAFE'),
    belt: 12,
    beltColors: makeSlotColors('#1F2937', '#0B0F17', '#D4A55A'),

    sleeves: 14,
    sleevesColors: makeSlotColors('#1E2436', '#0D101A', '#60A5FA'),
    shoulder: 0,
    shoulderColors: makeSlotColors('#334155', '#0F172A', '#E2B76A'),
    wrist: 4,
    wristColors: makeSlotColors('#D4A55A', '#5C4319', '#FEF3C7'),
    gloves: 0,
    glovesColors: makeSlotColors('#1F2433', '#0B0D14', '#64748B'),

    pants: 8,
    pantsColors: makeSlotColors('#1E2538', '#0C101B', '#475569'),
    socks: 6,
    socksColors: makeSlotColors('#E2E8F0', '#475569', '#60A5FA'),
    thighAcc: 0,
    thighAccColors: makeSlotColors('#272E42', '#0F131E', '#D4A55A'),
    knee: 0,
    kneeColors: makeSlotColors('#334155', '#0F172A', '#94A3B8'),
    shoes: 15,
    shoesColors: makeSlotColors('#242B3D', '#0D1018', '#94A3B8'),

    cape: 0,
    capeColors: makeSlotColors('#312E81', '#14123D', '#A5B4FC'),
    wings: 0,
    wingsColors: makeSlotColors('#F8FAFC', '#64748B', '#BAE6FD'),
    tail: 0,
    tailColors: makeSlotColors('#3B4270', '#1D203C', '#8EA2F0'),
    weaponRight: 0,
    weaponRightColors: makeSlotColors('#94A3B8', '#1E293B', '#E2B76A'),
    weaponLeft: 0,
    weaponLeftColors: makeSlotColors('#94A3B8', '#1E293B', '#E2B76A'),
    shield: 0,
    shieldColors: makeSlotColors('#475569', '#0F172A', '#E2B76A'),

    shadow: 1,
    shadowOpacity: 0.32,
    fx: 0,
    fxColors: makeSlotColors('#60A5FA', '#1D4ED8', '#DBEAFE'),
    emote: 0,
    pet: 0,
    petColors: makeSlotColors('#F59E0B', '#78350F', '#FEF3C7', '#1E293B'),

    adjustments: {},
    hiddenSlots: {},
  };
}

function normalizeSlotColors(
  raw: Partial<GachaSlotColors> | undefined,
  fallback: GachaSlotColors
): GachaSlotColors {
  if (!raw) return { ...fallback };
  return {
    c1: typeof raw.c1 === 'string' && raw.c1 ? raw.c1 : fallback.c1,
    c2: typeof raw.c2 === 'string' && raw.c2 ? raw.c2 : fallback.c2,
    c3: typeof raw.c3 === 'string' && raw.c3 ? raw.c3 : fallback.c3,
    ...(raw.c4 || fallback.c4 ? { c4: raw.c4 || fallback.c4 } : {}),
    ...(raw.c5 || fallback.c5 ? { c5: raw.c5 || fallback.c5 } : {}),
  };
}

export function normalizeGachaNebulaConfig(
  raw?: Partial<GachaNebulaConfig> | null
): GachaNebulaConfig {
  const base = createDefaultGachaNebulaConfig();
  if (!raw) return base;
  return {
    ...base,
    ...raw,
    version: 1,
    hairColors: normalizeSlotColors(raw.hairColors, base.hairColors),
    eyeLeftColors: normalizeSlotColors(raw.eyeLeftColors, base.eyeLeftColors),
    eyeRightColors: normalizeSlotColors(raw.eyeRightColors, base.eyeRightColors),
    pupilLeftColors: normalizeSlotColors(raw.pupilLeftColors, base.pupilLeftColors),
    pupilRightColors: normalizeSlotColors(raw.pupilRightColors, base.pupilRightColors),
    eyebrowColors: normalizeSlotColors(raw.eyebrowColors, base.eyebrowColors),
    mouthColors: normalizeSlotColors(raw.mouthColors, base.mouthColors),
    noseColors: normalizeSlotColors(raw.noseColors, base.noseColors),
    earColors: normalizeSlotColors(raw.earColors, base.earColors),
    hatColors: normalizeSlotColors(raw.hatColors, base.hatColors),
    glassesColors: normalizeSlotColors(raw.glassesColors, base.glassesColors),
    headAcc1Colors: normalizeSlotColors(raw.headAcc1Colors, base.headAcc1Colors),
    headAcc2Colors: normalizeSlotColors(raw.headAcc2Colors, base.headAcc2Colors),
    faceAcc1Colors: normalizeSlotColors(raw.faceAcc1Colors, base.faceAcc1Colors),
    faceAcc2Colors: normalizeSlotColors(raw.faceAcc2Colors, base.faceAcc2Colors),
    shirtColors: normalizeSlotColors(raw.shirtColors, base.shirtColors),
    shirtExtraColors: normalizeSlotColors(raw.shirtExtraColors, base.shirtExtraColors),
    jacketColors: normalizeSlotColors(raw.jacketColors, base.jacketColors),
    shirtLogoColors: normalizeSlotColors(raw.shirtLogoColors, base.shirtLogoColors),
    scarfColors: normalizeSlotColors(raw.scarfColors, base.scarfColors),
    beltColors: normalizeSlotColors(raw.beltColors, base.beltColors),
    sleevesColors: normalizeSlotColors(raw.sleevesColors, base.sleevesColors),
    shoulderColors: normalizeSlotColors(raw.shoulderColors, base.shoulderColors),
    wristColors: normalizeSlotColors(raw.wristColors, base.wristColors),
    glovesColors: normalizeSlotColors(raw.glovesColors, base.glovesColors),
    pantsColors: normalizeSlotColors(raw.pantsColors, base.pantsColors),
    socksColors: normalizeSlotColors(raw.socksColors, base.socksColors),
    thighAccColors: normalizeSlotColors(raw.thighAccColors, base.thighAccColors),
    kneeColors: normalizeSlotColors(raw.kneeColors, base.kneeColors),
    shoesColors: normalizeSlotColors(raw.shoesColors, base.shoesColors),
    capeColors: normalizeSlotColors(raw.capeColors, base.capeColors),
    wingsColors: normalizeSlotColors(raw.wingsColors, base.wingsColors),
    tailColors: normalizeSlotColors(raw.tailColors, base.tailColors),
    weaponRightColors: normalizeSlotColors(raw.weaponRightColors, base.weaponRightColors),
    weaponLeftColors: normalizeSlotColors(raw.weaponLeftColors, base.weaponLeftColors),
    shieldColors: normalizeSlotColors(raw.shieldColors, base.shieldColors),
    fxColors: normalizeSlotColors(raw.fxColors, base.fxColors),
    petColors: normalizeSlotColors(raw.petColors, base.petColors),
    adjustments: raw.adjustments ? { ...raw.adjustments } : {},
    hiddenSlots: raw.hiddenSlots ? { ...raw.hiddenSlots } : {},
  };
}

/** Curated starter presets using authentic Gacha Nebula asset indices */
export interface GachaNebulaPreset {
  id: string;
  label: string;
  swatch: string;
  patch: Partial<GachaNebulaConfig>;
}

export const GACHA_NEBULA_PRESETS: readonly GachaNebulaPreset[] = [
  {
    id: 'estrelar',
    label: 'Estrelar',
    swatch: '#4F7DF3',
    patch: createDefaultGachaNebulaConfig(),
  },
  {
    id: 'cyber',
    label: 'Cyber',
    swatch: '#06B6D4',
    patch: {
      poseIndex: 4,
      skinColor: '#F5D5C6',
      skinOutline: '#A86F5B',
      frontHair: 148,
      rearHair: 88,
      backHair: 24,
      sideHairLeft: 12,
      sideHairRight: 12,
      ahoge: 0,
      hairColors: { c1: '#1E293B', c2: '#090D16', c3: '#22D3EE', c4: '#0891B2', c5: '#06B6D4' },
      eyeLeft: 42,
      eyeRight: 42,
      eyeLeftColors: { c1: '#06B6D4', c2: '#082F49', c3: '#F0F9FF', c4: '#67E8F9' },
      eyeRightColors: { c1: '#06B6D4', c2: '#082F49', c3: '#F0F9FF', c4: '#67E8F9' },
      mouth: 18,
      glasses: 24,
      glassesColors: makeSlotColors('#0E7490', '#083344', '#67E8F9'),
      shirt: 82,
      shirtColors: makeSlotColors('#0F172A', '#020617', '#22D3EE'),
      jacket: 64,
      jacketColors: makeSlotColors('#1E293B', '#090D16', '#06B6D4'),
      sleeves: 64,
      sleevesColors: makeSlotColors('#1E293B', '#090D16', '#22D3EE'),
      pants: 32,
      pantsColors: makeSlotColors('#0F172A', '#020617', '#334155'),
      shoes: 54,
      shoesColors: makeSlotColors('#0F172A', '#020617', '#22D3EE'),
      scarf: 0,
      belt: 40,
      beltColors: makeSlotColors('#1E293B', '#090D16', '#22D3EE'),
      wings: 0,
      cape: 0,
    },
  },
  {
    id: 'arcano',
    label: 'Arcano',
    swatch: '#A855F7',
    patch: {
      poseIndex: 11,
      skinColor: '#FDE8DC',
      skinOutline: '#B88370',
      frontHair: 215,
      rearHair: 140,
      backHair: 68,
      ponytail: 0,
      sideHairLeft: 25,
      sideHairRight: 25,
      ahoge: 14,
      hairColors: { c1: '#EDE9FE', c2: '#5B21B6', c3: '#FFFFFF', c4: '#C4B5FD', c5: '#9333EA' },
      eyeLeft: 76,
      eyeRight: 76,
      eyeLeftColors: { c1: '#A855F7', c2: '#3B0764', c3: '#FFFFFF', c4: '#E9D5FF' },
      eyeRightColors: { c1: '#A855F7', c2: '#3B0764', c3: '#FFFFFF', c4: '#E9D5FF' },
      mouth: 12,
      hat: 34,
      hatColors: makeSlotColors('#3B0764', '#1A0330', '#F59E0B'),
      shirt: 115,
      shirtColors: makeSlotColors('#4C1D95', '#1E0845', '#FBBF24'),
      jacket: 42,
      jacketColors: makeSlotColors('#2E1065', '#12052E', '#F59E0B'),
      sleeves: 88,
      sleevesColors: makeSlotColors('#4C1D95', '#1E0845', '#FBBF24'),
      cape: 22,
      capeColors: makeSlotColors('#3B0764', '#160329', '#C084FC'),
      belt: 76,
      beltColors: makeSlotColors('#2E1065', '#12052E', '#F59E0B'),
      shoes: 44,
      shoesColors: makeSlotColors('#2E1065', '#12052E', '#F59E0B'),
      weaponRight: 112,
      weaponRightColors: makeSlotColors('#F59E0B', '#78350F', '#C084FC'),
    },
  },
  {
    id: 'carmesim',
    label: 'Guerreiro',
    swatch: '#EF4444',
    patch: {
      poseIndex: 28,
      skinColor: '#E5B293',
      skinOutline: '#8F583D',
      frontHair: 74,
      rearHair: 45,
      backHair: 18,
      ahoge: 22,
      hairColors: { c1: '#7F1D1D', c2: '#2C0707', c3: '#F87171', c4: '#B91C1C', c5: '#450A0A' },
      eyeLeft: 28,
      eyeRight: 28,
      eyeLeftColors: { c1: '#F59E0B', c2: '#451A03', c3: '#FFFBEB', c4: '#FDE68A' },
      eyeRightColors: { c1: '#F59E0B', c2: '#451A03', c3: '#FFFBEB', c4: '#FDE68A' },
      eyebrowLeft: 18,
      eyebrowRight: 18,
      mouth: 36,
      shirt: 54,
      shirtColors: makeSlotColors('#27272A', '#09090B', '#DC2626'),
      jacket: 72,
      jacketColors: makeSlotColors('#991B1B', '#3B0808', '#F59E0B'),
      shoulder: 14,
      shoulderColors: makeSlotColors('#52525B', '#18181B', '#F59E0B'),
      sleeves: 48,
      sleevesColors: makeSlotColors('#27272A', '#09090B', '#DC2626'),
      gloves: 6,
      glovesColors: makeSlotColors('#18181B', '#09090B', '#DC2626'),
      pants: 24,
      pantsColors: makeSlotColors('#18181B', '#09090B', '#52525B'),
      shoes: 68,
      shoesColors: makeSlotColors('#27272A', '#09090B', '#F59E0B'),
      cape: 12,
      capeColors: makeSlotColors('#7F1D1D', '#2D0707', '#F59E0B'),
      weaponRight: 24,
      weaponRightColors: makeSlotColors('#CBD5E1', '#334155', '#F59E0B'),
    },
  },
  {
    id: 'celestial',
    label: 'Celestial',
    swatch: '#F59E0B',
    patch: {
      poseIndex: 7,
      skinColor: '#C68B66',
      skinOutline: '#734429',
      frontHair: 310,
      rearHair: 220,
      backHair: 95,
      sideHairLeft: 38,
      sideHairRight: 38,
      hairColors: { c1: '#FEF3C7', c2: '#92400E', c3: '#FFFFFF', c4: '#FDE68A', c5: '#F59E0B' },
      eyeLeft: 112,
      eyeRight: 112,
      eyeLeftColors: { c1: '#38BDF8', c2: '#0C4A6E', c3: '#FFFFFF', c4: '#BAE6FD' },
      eyeRightColors: { c1: '#38BDF8', c2: '#0C4A6E', c3: '#FFFFFF', c4: '#BAE6FD' },
      mouth: 8,
      headAcc1: 124,
      headAcc1Colors: makeSlotColors('#FBBF24', '#92400E', '#FEF3C7'),
      shirt: 168,
      shirtColors: makeSlotColors('#F8FAFC', '#64748B', '#F59E0B'),
      jacket: 0,
      belt: 118,
      beltColors: makeSlotColors('#F8FAFC', '#64748B', '#F59E0B'),
      sleeves: 110,
      sleevesColors: makeSlotColors('#F8FAFC', '#64748B', '#F59E0B'),
      wings: 18,
      wingsColors: makeSlotColors('#FFFFFF', '#94A3B8', '#FEF3C7'),
      shoes: 82,
      shoesColors: makeSlotColors('#F8FAFC', '#64748B', '#F59E0B'),
    },
  },
  {
    id: 'casual',
    label: 'Urbano',
    swatch: '#10B981',
    patch: {
      poseIndex: 2,
      skinColor: '#8D583B',
      skinOutline: '#4A2816',
      frontHair: 265,
      rearHair: 162,
      backHair: 0,
      ponytail: 42,
      ahoge: 8,
      hairColors: { c1: '#1C1917', c2: '#090807', c3: '#57534E', c4: '#292524', c5: '#10B981' },
      eyeLeft: 58,
      eyeRight: 58,
      eyeLeftColors: { c1: '#10B981', c2: '#064E3B', c3: '#FFFFFF', c4: '#6EE7B7' },
      eyeRightColors: { c1: '#10B981', c2: '#064E3B', c3: '#FFFFFF', c4: '#6EE7B7' },
      mouth: 24,
      earLeft: 14,
      earRight: 14,
      earColors: makeSlotColors('#8D583B', '#4A2816', '#B97A57'),
      shirt: 42,
      shirtColors: makeSlotColors('#F1F5F9', '#475569', '#10B981'),
      jacket: 28,
      jacketColors: makeSlotColors('#065F46', '#022C22', '#34D399'),
      sleeves: 32,
      sleevesColors: makeSlotColors('#065F46', '#022C22', '#34D399'),
      pants: 16,
      pantsColors: makeSlotColors('#1E293B', '#0F172A', '#64748B'),
      shoes: 28,
      shoesColors: makeSlotColors('#F8FAFC', '#334155', '#10B981'),
      scarf: 0,
      belt: 18,
      beltColors: makeSlotColors('#27272A', '#09090B', '#D4D4D8'),
    },
  },
];

const RANDOM_SKINS = [
  ['#FFF0E6', '#C28972'],
  ['#FCE0D1', '#B97A64'],
  ['#F2C8AE', '#A56A4E'],
  ['#DDA480', '#8A5236'],
  ['#B87B56', '#693B21'],
  ['#8D583B', '#4A2816'],
  ['#5C3826', '#2D160C'],
] as const;

const RANDOM_PALETTES = [
  ['#3B4270', '#8EA2F0', '#6C5CE7'],
  ['#991B1B', '#FCA5A5', '#F59E0B'],
  ['#0F766E', '#5EEAD4', '#0EA5E9'],
  ['#6D28D9', '#DDD6FE', '#EC4899'],
  ['#1E293B', '#94A3B8', '#38BDF8'],
  ['#B45309', '#FDE68A', '#FB7185'],
  ['#BE185D', '#FBCFE8', '#A855F7'],
  ['#3F6212', '#BEF264', '#14B8A6'],
  ['#F8FAFC', '#CBD5E1', '#6366F1'],
] as const;

function pickInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function pickFrom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export interface GachaCategoryCounts {
  [key: string]: number;
}

export function randomizeGachaNebulaConfig(
  current: GachaNebulaConfig,
  counts: GachaCategoryCounts = {},
  locks: Partial<Record<'hair' | 'face' | 'clothes' | 'accessories' | 'colors' | 'pose', boolean>> = {}
): GachaNebulaConfig {
  const c = (k: string, fallback: number) => Math.max(1, counts[k] ?? fallback);
  const next: GachaNebulaConfig = { ...current };

  const skin = pickFrom(RANDOM_SKINS);
  const hairPal = pickFrom(RANDOM_PALETTES);
  const clothPal = pickFrom(RANDOM_PALETTES);
  const eyePal = pickFrom(RANDOM_PALETTES);

  if (!locks.colors) {
    next.skinColor = skin[0];
    next.skinOutline = skin[1];
    next.hairColors = {
      c1: hairPal[0],
      c2: deriveDarkOutline(hairPal[0], 0.36),
      c3: hairPal[1],
      c4: deriveLightTint(hairPal[0], 0.25),
      c5: hairPal[2],
    };
    next.eyeLeftColors = {
      c1: eyePal[0],
      c2: deriveDarkOutline(eyePal[0], 0.3),
      c3: '#FFFFFF',
      c4: eyePal[1],
    };
    next.eyeRightColors = { ...next.eyeLeftColors };
    next.eyebrowColors = {
      c1: deriveDarkOutline(hairPal[0], 0.72),
      c2: deriveDarkOutline(hairPal[0], 0.35),
      c3: hairPal[0],
    };
    next.shirtColors = makeSlotColors(clothPal[0], undefined, clothPal[2]);
    next.jacketColors = makeSlotColors(deriveDarkOutline(clothPal[0], 0.65), undefined, clothPal[1]);
    next.sleevesColors = makeSlotColors(deriveDarkOutline(clothPal[0], 0.65), undefined, clothPal[2]);
    next.pantsColors = makeSlotColors(deriveDarkOutline(clothPal[0], 0.45), undefined, clothPal[1]);
    next.shoesColors = makeSlotColors(deriveDarkOutline(clothPal[0], 0.4), undefined, clothPal[2]);
    next.beltColors = makeSlotColors(deriveDarkOutline(clothPal[0], 0.5), undefined, clothPal[2]);
    next.scarfColors = makeSlotColors(clothPal[2], undefined, clothPal[1]);
    next.hatColors = makeSlotColors(clothPal[0], undefined, clothPal[2]);
    next.headAcc1Colors = makeSlotColors(clothPal[2], undefined, clothPal[1]);
    next.capeColors = makeSlotColors(clothPal[0], undefined, clothPal[2]);
    next.wingsColors = makeSlotColors(clothPal[1], undefined, clothPal[2]);
    next.tailColors = { ...next.hairColors };
  }

  if (!locks.hair) {
    next.frontHair = pickInt(1, c('frontHair', 425));
    next.rearHair = pickInt(1, c('rearHair', 360));
    next.backHair = Math.random() < 0.75 ? pickInt(1, c('backHair', 147)) : 0;
    next.ponytail = Math.random() < 0.35 ? pickInt(1, c('ponytail', 138)) : 0;
    next.sideHairLeft = Math.random() < 0.4 ? pickInt(1, c('sideHair', 73)) : 0;
    next.sideHairRight = next.sideHairLeft;
    next.ahoge = Math.random() < 0.45 ? pickInt(1, c('ahoge', 70)) : 0;
  }

  if (!locks.face) {
    const eye = pickInt(1, c('eyeLeft', 210));
    next.eyeLeft = eye;
    next.eyeRight = eye;
    next.pupilLeft = Math.random() < 0.85 ? pickInt(1, c('pupils', 140)) : 0;
    next.pupilRight = next.pupilLeft;
    next.eyeHighlight = Math.random() < 0.8 ? pickInt(1, c('eyeHighlight', 34)) : 0;
    const brow = pickInt(1, c('eyebrows', 126));
    next.eyebrowLeft = brow;
    next.eyebrowRight = brow;
    next.mouth = pickInt(1, c('mouth', 358));
    next.nose = Math.random() < 0.7 ? pickInt(1, c('nose', 57)) : 0;
    next.blush = Math.random() < 0.65 ? pickInt(1, c('blush', 58)) : 0;
    next.earLeft = Math.random() < 0.3 ? pickInt(1, c('ears', 83)) : 0;
    next.earRight = next.earLeft;
  }

  if (!locks.clothes) {
    next.shirt = pickInt(1, c('shirt', 324));
    next.jacket = Math.random() < 0.6 ? pickInt(1, c('jacket', 151)) : 0;
    next.sleeves = pickInt(1, c('sleevesUpper', 184));
    next.pants = pickInt(1, c('pantsThigh', 90));
    next.socks = Math.random() < 0.75 ? pickInt(1, c('socksLeg', 170)) : 0;
    next.shoes = pickInt(1, c('shoes', 152));
    next.belt = Math.random() < 0.65 ? pickInt(1, c('belt', 241)) : 0;
    next.scarf = Math.random() < 0.45 ? pickInt(1, c('scarf', 255)) : 0;
  }

  if (!locks.accessories) {
    next.hat = Math.random() < 0.3 ? pickInt(1, c('hat', 191)) : 0;
    next.glasses = Math.random() < 0.25 ? pickInt(1, c('glasses', 91)) : 0;
    next.headAcc1 = Math.random() < 0.45 ? pickInt(1, c('headAcc', 534)) : 0;
    next.faceAcc1 = Math.random() < 0.3 ? pickInt(1, c('faceAcc', 266)) : 0;
    next.cape = Math.random() < 0.25 ? pickInt(1, c('cape', 97)) : 0;
    next.wings = Math.random() < 0.2 ? pickInt(1, c('wings', 84)) : 0;
    next.tail = Math.random() < 0.2 ? pickInt(1, c('tail', 132)) : 0;
    next.weaponRight = Math.random() < 0.25 ? pickInt(1, c('weapon', 425)) : 0;
  }

  if (!locks.pose) {
    next.poseIndex = pickInt(0, Math.min(59, (counts.poses ?? 630) - 1));
  }

  return next;
}
