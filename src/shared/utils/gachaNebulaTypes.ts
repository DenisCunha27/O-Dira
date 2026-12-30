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
  | 'wingsLeft'
  | 'wingsRight'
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
  /** Relative Z-order hierarchy offset (-20 = behind, 0 = default, +20 = front) */
  z?: number;
}

export type GachaRigPartName =
  | 'backhair'
  | 'cape'
  | 'tail'
  | 'wings'
  | 'backshoulder'
  | 'backhand'
  | 'backweapon'
  | 'backthigh'
  | 'backfoot'
  | 'body'
  | 'thigh'
  | 'foot'
  | 'belt'
  | 'shield'
  | 'weapon'
  | 'shoulder'
  | 'handx'
  | 'scarf'
  | 'head';

export interface GachaRigBoneOverride {
  dx: number;
  dy: number;
  rot: number;
}

export type GachaExtraAnchor = 'head' | 'body' | 'back';

export interface GachaExtraItem {
  id: string;
  category: GachaPartCategoryKey;
  frameIndex: number;
  label: string;
  anchor: GachaExtraAnchor;
  layerOrder: 'front' | 'back';
  colors: GachaSlotColors;
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  flipX?: boolean;
  opacity?: number;
  /** Relative Z-order among extra items (-20..20) */
  z?: number;
  /** Optional rig bone to follow hierarchically (e.g. 'shoulder', 'thigh', 'head', 'wings') */
  rigPart?: GachaRigPartName;
  /** Optional full limb preset kind so extra arms/legs/eyes/wings behave like originals */
  limbKind?: 'arm' | 'leg' | 'eye' | 'wing';
  /** Secondary color set (e.g. pupil colors for extra eye, outline/detail for extra limb) */
  limbSecondaryColors?: GachaSlotColors;
  /** For extra eyes: pupil frame index (defaults to main pupil) */
  pupilFrameIndex?: number;
  /** For extra eyes: independent pupil movement toggle (default false = follows main eyeGazeX/Y) */
  independentPupil?: boolean;
  /** For extra eyes when independentPupil is true */
  pupilDx?: number;
  pupilDy?: number;
  pupilScale?: number;
  /** For custom vector assets imported from VectorCraft */
  customAssetId?: string;
  customSvg?: string;
  customViewBox?: string;
}

export type GachaAdjustableSlotId =
  | 'head'
  | 'headSkin'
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
  | 'torsoSkin'
  | 'torsoLowerSkin'
  | 'bustContour'
  | 'shirt'
  | 'shirtLower'
  | 'shirtExtra'
  | 'jacket'
  | 'shirtLogo'
  | 'armLeftSkin'
  | 'armRightSkin'
  | 'forearmLeft'
  | 'forearmRight'
  | 'sleevesLeft'
  | 'sleevesRight'
  | 'sleevesLowerLeft'
  | 'sleevesLowerRight'
  | 'shoulderLeft'
  | 'shoulderRight'
  | 'handLeft'
  | 'handRight'
  | 'glovesLeft'
  | 'glovesRight'
  | 'wristLeft'
  | 'wristRight'
  | 'ringsLeft'
  | 'ringsRight'
  | 'pantsPelvis'
  | 'thighLeftSkin'
  | 'thighRightSkin'
  | 'pantsThighLeft'
  | 'pantsThighRight'
  | 'socksThighLeft'
  | 'socksThighRight'
  | 'thighAccLeft'
  | 'thighAccRight'
  | 'footLeftSkin'
  | 'footRightSkin'
  | 'pantsLegLeft'
  | 'pantsLegRight'
  | 'socksLegLeft'
  | 'socksLegRight'
  | 'kneeLeft'
  | 'kneeRight'
  | 'shoeLeft'
  | 'shoeRight'
  | 'cape'
  | 'wings'
  | 'wingsLeft'
  | 'wingsRight'
  | 'tail'
  | 'weaponRight'
  | 'weaponLeft'
  | 'shield'
  | 'wheelchair'
  | 'mobilityAid'
  | 'hearingAidLeft'
  | 'hearingAidRight'
  | 'vitiligoHead'
  | 'vitiligoBody'
  | 'braces'
  | 'fangs'
  | 'pet'
  | 'emote'
  | 'fx';

export type GachaBodyType = 'medio' | 'esguio' | 'curvilineo' | 'plus_size' | 'atletico';

export type GachaBustContour = 'nenhum' | 'suave' | 'medio' | 'acentuado';

export type GachaWheelchairStyle = 'nenhum' | 'esportiva' | 'classica';

export type GachaProsthesisStyle = 'nenhum' | 'bionica' | 'esportiva_lamina' | 'classica';

export type GachaMobilityAidStyle =
  | 'nenhum'
  | 'muleta_esq'
  | 'muleta_dir'
  | 'muletas_par'
  | 'bengala_esq'
  | 'bengala_dir';

export type GachaHearingAidSide = 'nenhum' | 'esq' | 'dir' | 'ambos';

export type GachaVitiligoPattern = 'nenhum' | 'rosto' | 'corpo' | 'rosto_e_corpo' | 'assimetrico';

export type GachaFangsStyle = 'nenhum' | 'pequenas' | 'vampiro';

export type GachaBlushCalibration =
  | 'padrao'
  | 'pele_escura_quente'
  | 'pele_escura_vinho'
  | 'terracota';

export type GachaExtraCapeId =
  | 'nenhum'
  | 'manto_real'
  | 'capa_rasgada'
  | 'poncho_viajante'
  | 'capa_estrelar';

export type GachaExtraTailId =
  | 'nenhum'
  | 'raposa_9_caudas'
  | 'dragao_escamas'
  | 'sereia_leque'
  | 'demonio_seta'
  | 'gato_felpudo';

export type GachaExtraWingsId =
  | 'nenhum'
  | 'anjo_penas'
  | 'borboleta_vitral'
  | 'morcego_membrana'
  | 'fada_cristal'
  | 'mecanica_cyber';

export interface GachaProsthesisConfig {
  armLeft: GachaProsthesisStyle;
  armRight: GachaProsthesisStyle;
  legLeft: GachaProsthesisStyle;
  legRight: GachaProsthesisStyle;
  color: string;
  accent: string;
}

export interface GachaInclusiveConfig {
  /** Real body diversity & decoupled bust contour */
  bodyType: GachaBodyType;
  bustContour: GachaBustContour;

  /** Accessibility items */
  wheelchair: GachaWheelchairStyle;
  wheelchairColor: string;
  prosthesis: GachaProsthesisConfig;
  mobilityAid: GachaMobilityAidStyle;
  mobilityAidColor: string;
  hearingAid: GachaHearingAidSide;
  hearingAidColor: string;

  /** Fine details & inclusive extras */
  pupilScaleLeft: number; // 0.45..1.6 (independent dilation / anisocoria)
  pupilScaleRight: number; // 0.45..1.6
  vitiligo: GachaVitiligoPattern;
  vitiligoColor: string;
  vitiligoOpacity: number;
  braces: boolean;
  bracesColor: string;
  fangs: GachaFangsStyle;
  rings: GachaHearingAidSide;
  ringsColor: string;
  ringsRightColor?: string;
  blushCalibration: GachaBlushCalibration;

  /** Expanded procedural vector capes, tails & wings */
  extraCape: GachaExtraCapeId;
  extraTail: GachaExtraTailId;
  extraWings: GachaExtraWingsId;
}

export interface GachaKeyframe {
  id: string;
  /** Normalized loop position 0..1 */
  time: number;
  rigOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>;
  /** Vertical body bounce/jump offset in Flash units (negative = up) */
  rootDy?: number;
  /** Subtle breathing chest/body scale multiplier (e.g. 1.0..1.035) */
  breatheScale?: number;
  /** Eye blink state (0 = open, 1 = closed) */
  blink?: number;
  eyeGazeX?: number;
  eyeGazeY?: number;
}

export interface GachaLoopAnimation {
  id: string;
  name: string;
  durationMs: number;
  easing: 'ease' | 'linear';
  keyframes: GachaKeyframe[];
}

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
  eyeGazeX?: number; // -10..10 (left/right iris look direction)
  eyeGazeY?: number; // -8..8 (up/down iris look direction)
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
  wingsState?: 'aberta' | 'fechada';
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

  /** Per-slot fine adjustments (Gacha Nebula Adjust feature & direct canvas drag) */
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>;
  /** Per-bone pose overrides applied hierarchically (FK) over the character skeleton */
  rigOverrides?: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>;
  /** Unlimited extra independent pieces (multiple hairs, accessories, wings, props, etc.) */
  extraItems?: GachaExtraItem[];
  /** Optional hidden slots */
  hiddenSlots?: Partial<Record<GachaAdjustableSlotId, boolean>>;
  /** Optional per-slot color overrides (e.g. individual limb or left/right of double assets) */
  slotColorOverrides?: Partial<Record<GachaAdjustableSlotId, GachaSlotColors>>;
  /** Real body diversity, continuous joints, inclusive hair, accessibility & fine details */
  inclusive?: GachaInclusiveConfig;
  /** Optional saved looping keyframe animation */
  loopAnimation?: GachaLoopAnimation | null;
}

export function createDefaultGachaInclusiveConfig(): GachaInclusiveConfig {
  return {
    bodyType: 'medio',
    bustContour: 'nenhum',
    wheelchair: 'nenhum',
    wheelchairColor: '#334155',
    prosthesis: {
      armLeft: 'nenhum',
      armRight: 'nenhum',
      legLeft: 'nenhum',
      legRight: 'nenhum',
      color: '#475569',
      accent: '#38BDF8',
    },
    mobilityAid: 'nenhum',
    mobilityAidColor: '#64748B',
    hearingAid: 'nenhum',
    hearingAidColor: '#38BDF8',
    pupilScaleLeft: 1,
    pupilScaleRight: 1,
    vitiligo: 'nenhum',
    vitiligoColor: '#FFF3EB',
    vitiligoOpacity: 0.85,
    braces: false,
    bracesColor: '#38BDF8',
    fangs: 'nenhum',
    rings: 'nenhum',
    ringsColor: '#F59E0B',
    blushCalibration: 'padrao',
    extraCape: 'nenhum',
    extraTail: 'nenhum',
    extraWings: 'nenhum',
  };
}

export function normalizeGachaInclusiveConfig(
  raw?: Partial<GachaInclusiveConfig> | null
): GachaInclusiveConfig {
  const base = createDefaultGachaInclusiveConfig();
  if (!raw) return base;
  const clamp = (v: unknown, min: number, max: number, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(min, Math.min(max, Math.round(v * 100) / 100))
      : fallback;
  return {
    ...base,
    ...raw,
    prosthesis: {
      ...base.prosthesis,
      ...(raw.prosthesis ?? {}),
    },
    pupilScaleLeft: clamp(raw.pupilScaleLeft, 0.45, 1.6, 1),
    pupilScaleRight: clamp(raw.pupilScaleRight, 0.45, 1.6, 1),
    vitiligoOpacity: clamp(raw.vitiligoOpacity, 0.15, 1, 0.85),
  };
}

export const DEFAULT_PART_ADJUSTMENT: GachaPartAdjustment = {
  dx: 0,
  dy: 0,
  sx: 1,
  sy: 1,
  rot: 0,
  flipX: false,
  z: 0,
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
    headShape: 4,
    handLeft: 1,
    handRight: 1,

    frontHair: 0,
    rearHair: 0,
    backHair: 0,
    ponytail: 0,
    ponytail2: 0,
    sideHairLeft: 0,
    sideHairRight: 0,
    ahoge: 0,
    hairColors: {
      c1: '#3B4270',
      c2: '#1D203C',
      c3: '#8EA2F0',
      c4: '#5D68A8',
      c5: '#6C5CE7',
    },
    hairFadeOpacity: 0.72,

    eyeLeft: 5,
    eyeRight: 5,
    linkEyes: true,
    eyeLeftColors: {
      c1: '#000000',
      c2: '#000000',
      c3: '#000000',
      c4: '#FFFFFF',
    },
    eyeRightColors: {
      c1: '#000000',
      c2: '#000000',
      c3: '#000000',
      c4: '#FFFFFF',
    },
    pupilLeft: 0,
    pupilRight: 0,
    pupilLeftColors: { c1: '#172554', c2: '#0F172A', c3: '#E0F2FE' },
    pupilRightColors: { c1: '#172554', c2: '#0F172A', c3: '#E0F2FE' },
    eyeHighlight: 0,
    eyeHighlightOpacity: 0.9,
    eyeGazeX: 0,
    eyeGazeY: 0,
    eyebrowLeft: 18,
    eyebrowRight: 18,
    eyebrowColors: { c1: '#2A2F54', c2: '#181A30', c3: '#2A2F54' },
    mouth: 6,
    mouthColors: { c1: '#E88C9A', c2: '#6B3440', c3: '#FFFFFF' },
    nose: 12,
    noseColors: { c1: '#D1937C', c2: '#B5745E', c3: '#FCE0D1' },
    blush: 0,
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

    shirt: 0,
    shirtColors: makeSlotColors('#2C334A', '#131724', '#60A5FA'),
    shirtExtra: 0,
    shirtExtraColors: makeSlotColors('#E2E8F0', '#475569', '#94A3B8'),
    jacket: 0,
    jacketColors: makeSlotColors('#1E2436', '#0D101A', '#E2B76A'),
    shirtLogo: 0,
    shirtLogoColors: makeSlotColors('#F8FAFC', '#1E293B', '#60A5FA'),
    scarf: 0,
    scarfColors: makeSlotColors('#3B82F6', '#1E3A8A', '#DBEAFE'),
    belt: 0,
    beltColors: makeSlotColors('#1F2937', '#0B0F17', '#D4A55A'),

    sleeves: 0,
    sleevesColors: makeSlotColors('#1E2436', '#0D101A', '#60A5FA'),
    shoulder: 0,
    shoulderColors: makeSlotColors('#334155', '#0F172A', '#E2B76A'),
    wrist: 0,
    wristColors: makeSlotColors('#D4A55A', '#5C4319', '#FEF3C7'),
    gloves: 0,
    glovesColors: makeSlotColors('#1F2433', '#0B0D14', '#64748B'),

    pants: 0,
    pantsColors: makeSlotColors('#1E2538', '#0C101B', '#475569'),
    socks: 0,
    socksColors: makeSlotColors('#E2E8F0', '#475569', '#60A5FA'),
    thighAcc: 0,
    thighAccColors: makeSlotColors('#272E42', '#0F131E', '#D4A55A'),
    knee: 0,
    kneeColors: makeSlotColors('#334155', '#0F172A', '#94A3B8'),
    shoes: 0,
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

    adjustments: {
      ahoge: { dx: 0, dy: 0, sx: 0.96, sy: 0.96, rot: 0, flipX: false },
      scarf: { dx: -1, dy: -1, sx: 1, sy: 1, rot: 0, flipX: false },
      head: { dx: 0, dy: -2, sx: 0.8, sy: 0.85, rot: 14, flipX: false },
      frontHair: { dx: -8.9, dy: -8.9, sx: 1.07, sy: 1.07, rot: 0, flipX: false },
      headSkin: { dx: 4.5, dy: 6, sx: 0.84, sy: 0.9, rot: 6, flipX: false, z: -2 },
      torsoSkin: { dx: -0.5, dy: 2.1, sx: 1, sy: 1.23, rot: 0, flipX: false, z: 2 },
      eyeLeft: { dx: 5.1, dy: 2.1, sx: 0.87, sy: 0.77, rot: 3, flipX: false, z: 0 },
      eyebrowLeft: { dx: 9.7, dy: 15.2, sx: 1.12, sy: 0.8, rot: 6, flipX: false, z: 0 },
      eyebrowRight: { dx: 3.2, dy: 16.3, sx: 1.13, sy: 0.8, rot: 1, flipX: false, z: 0 },
      eyeRight: { dx: -1.5, dy: 2.6, sx: 0.87, sy: 0.77, rot: -3, flipX: false, z: 0 },
      handLeft: { dx: -4.4, dy: 2.8, sx: 1, sy: 1, rot: 7, flipX: false, z: 0 },
      handRight: { dx: -11.9, dy: -10.5, sx: 1, sy: 1, rot: 59, flipX: false, z: 0 },
      thighRightSkin: { dx: -3, dy: 7.7, sx: 1.06, sy: 1.02, rot: 4, flipX: false, z: 0 },
      footRightSkin: { dx: -8.8, dy: 14.4, sx: 1, sy: 1, rot: 5, flipX: false, z: 0 },
      footLeftSkin: { dx: 0.8, dy: 12.3, sx: 0.96, sy: 1.05, rot: 2, flipX: false, z: 0 },
      thighLeftSkin: { dx: 1.1, dy: 6.9, sx: 1, sy: 1, rot: -4, flipX: false, z: 0 },
      armLeftSkin: { dx: -1.8, dy: 1.4, sx: 0.97, sy: 1.09, rot: 0, flipX: false, z: 0 },
      armRightSkin: { dx: 3.9, dy: -2.1, sx: 1, sy: 1, rot: 0, flipX: false, z: 0 },
      mouth: { dx: 0.8, dy: 1.3, sx: 1.3, sy: 0.83, rot: 0, flipX: false, z: 0 },
      nose: { dx: -3.1, dy: -3, sx: 1.23, sy: 1.23, rot: 1, flipX: false, z: 0 },
    },
    rigOverrides: {
      head: { dx: 2.6, dy: -0.9, rot: -15 },
    },
    extraItems: [],
    hiddenSlots: {},
    inclusive: createDefaultGachaInclusiveConfig(),
    loopAnimation: null,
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
    eyeGazeX:
      typeof raw.eyeGazeX === 'number' && Number.isFinite(raw.eyeGazeX)
        ? Math.max(-10, Math.min(10, Math.round(raw.eyeGazeX * 10) / 10))
        : base.eyeGazeX ?? 0,
    eyeGazeY:
      typeof raw.eyeGazeY === 'number' && Number.isFinite(raw.eyeGazeY)
        ? Math.max(-8, Math.min(8, Math.round(raw.eyeGazeY * 10) / 10))
        : base.eyeGazeY ?? 0,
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
    adjustments: raw.adjustments ? { ...raw.adjustments } : { ...base.adjustments },
    rigOverrides: raw.rigOverrides ? { ...raw.rigOverrides } : { ...base.rigOverrides },
    extraItems: Array.isArray(raw.extraItems) ? raw.extraItems.map((it) => ({ ...it })) : [],
    hiddenSlots: raw.hiddenSlots ? { ...raw.hiddenSlots } : {},
    slotColorOverrides: raw.slotColorOverrides ? { ...raw.slotColorOverrides } : {},
    wingsState: raw.wingsState === 'fechada' ? 'fechada' : 'aberta',
    inclusive: normalizeGachaInclusiveConfig(raw.inclusive),
    loopAnimation: raw.loopAnimation ?? null,
  };
}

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
