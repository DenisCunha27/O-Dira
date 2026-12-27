/**
 * Gacha Nebula — Real Body Diversity Morph Profiles, Seated Wheelchair Rig Overrides
 * & Dark-Skin Blush Calibration.
 * Strict TypeScript, zero `any`, zero external dependencies.
 */

import type {
  GachaBlushCalibration,
  GachaBodyType,
  GachaRigBoneOverride,
  GachaRigPartName,
} from './gachaNebulaTypes';

export interface BodyMorphProfile {
  id: GachaBodyType;
  label: string;
  torsoSx: number;
  torsoSy: number;
  pelvisSx: number;
  armSx: number;
  armOffsetX: number;
  thighSx: number;
  thighOffsetX: number;
  footSx: number;
  waistTaper: number;
}

export const GACHA_BODY_PROFILES: Record<GachaBodyType, BodyMorphProfile> = {
  medio: {
    id: 'medio',
    label: 'Médio',
    torsoSx: 1,
    torsoSy: 1,
    pelvisSx: 1,
    armSx: 1,
    armOffsetX: 0,
    thighSx: 1,
    thighOffsetX: 0,
    footSx: 1,
    waistTaper: 1,
  },
  esguio: {
    id: 'esguio',
    label: 'Esguio',
    torsoSx: 0.86,
    torsoSy: 1.04,
    pelvisSx: 0.88,
    armSx: 0.84,
    armOffsetX: -3.2,
    thighSx: 0.86,
    thighOffsetX: -1.8,
    footSx: 0.9,
    waistTaper: 0.94,
  },
  curvilineo: {
    id: 'curvilineo',
    label: 'Curvilíneo',
    torsoSx: 0.96,
    torsoSy: 1.0,
    pelvisSx: 1.18,
    armSx: 0.95,
    armOffsetX: -0.5,
    thighSx: 1.15,
    thighOffsetX: 2.2,
    footSx: 1.02,
    waistTaper: 0.86,
  },
  plus_size: {
    id: 'plus_size',
    label: 'Plus Size',
    torsoSx: 1.24,
    torsoSy: 1.02,
    pelvisSx: 1.28,
    armSx: 1.2,
    armOffsetX: 4.5,
    thighSx: 1.24,
    thighOffsetX: 3.4,
    footSx: 1.12,
    waistTaper: 1.12,
  },
  atletico: {
    id: 'atletico',
    label: 'Atlético',
    torsoSx: 1.14,
    torsoSy: 1.04,
    pelvisSx: 1.02,
    armSx: 1.14,
    armOffsetX: 3.0,
    thighSx: 1.09,
    thighOffsetX: 1.2,
    footSx: 1.04,
    waistTaper: 0.92,
  },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Returns a bone-local SVG transform string (`translate(...) scale(...)`) that morphs
 * skin AND clothing together on that bone without clipping or detaching limb sockets.
 * Returns `undefined` when `bodyType === 'medio'` or the part is unaffected.
 */
export function getBodyPartMorphTransform(
  partName: string,
  bodyType: GachaBodyType
): string | undefined {
  if (bodyType === 'medio') return undefined;
  const p = GACHA_BODY_PROFILES[bodyType];
  if (!p) return undefined;

  const forearmSx = round2(1 + (p.armSx - 1) * 0.78);
  const beltSy = round2(1 + (p.torsoSy - 1) * 0.5);
  const scarfSx = round2(1 + (p.torsoSx - 1) * 0.72);

  switch (partName) {
    case 'body':
      return `scale(${p.torsoSx} ${p.torsoSy})`;

    case 'belt':
      return `scale(${p.pelvisSx} ${beltSy})`;

    case 'scarf':
      return `scale(${scarfSx} 1)`;

    case 'shoulder':
      // Front/left arm sits on -X side of torso; negative local X moves outward
      return `translate(${round2(-p.armOffsetX)} 0) scale(${p.armSx} 1)`;

    case 'backshoulder':
      // Back/right arm matrix is mirrored horizontally in standard poses; negative local X moves outward to +X world
      return `translate(${round2(-p.armOffsetX)} 0) scale(${p.armSx} 1)`;

    case 'handx':
      return `translate(${round2(-p.armOffsetX)} 0) scale(${forearmSx} 1)`;

    case 'backhand':
      // Back/right hand bone is unmirrored at root (+X side); positive local X matches backshoulder outward shift
      return `translate(${round2(p.armOffsetX)} 0) scale(${forearmSx} 1)`;

    case 'thigh':
      return `translate(${round2(-p.thighOffsetX)} 0) scale(${p.thighSx} 1)`;

    case 'backthigh':
      return `translate(${round2(p.thighOffsetX)} 0) scale(${p.thighSx} 1)`;

    case 'foot':
      return `translate(${round2(-p.thighOffsetX)} 0) scale(${p.footSx} 1)`;

    case 'backfoot':
      return `translate(${round2(p.thighOffsetX)} 0) scale(${p.footSx} 1)`;

    default:
      return undefined;
  }
}

/**
 * Clean seated pose bone overrides automatically applied when the wheelchair is active.
 * Keeps hips centered over the seat cushion, thighs extended forward, knees bent down
 * to the footplate, and arms comfortably angled toward the push-rim / armrest.
 */
export const SEATED_WHEELCHAIR_RIG_OVERRIDES: Partial<
  Record<GachaRigPartName, GachaRigBoneOverride>
> = {
  belt: { dx: 0, dy: 28, rot: 0 },
  thigh: { dx: 4, dy: -4, rot: -74 },
  backthigh: { dx: 6, dy: -4, rot: -70 },
  foot: { dx: -2, dy: 2, rot: 78 },
  backfoot: { dx: -2, dy: 2, rot: 74 },
  shoulder: { dx: 0, dy: 0, rot: -18 },
  backshoulder: { dx: 0, dy: 0, rot: -14 },
};

export type BlushBlendMode = 'multiply' | 'soft-light' | 'normal';

export interface CalibratedBlushStyle {
  id: GachaBlushCalibration;
  label: string;
  color: string | null;
  opacityMultiplier: number;
  opacityAdd: number;
  mixBlendMode: BlushBlendMode;
}

export interface CalibratedBlushResult {
  color: string;
  opacity: number;
  mixBlendMode?: BlushBlendMode;
}

export const CALIBRATED_BLUSH_STYLES: Record<GachaBlushCalibration, CalibratedBlushStyle> = {
  padrao: {
    id: 'padrao',
    label: 'Padrão',
    color: null,
    opacityMultiplier: 1,
    opacityAdd: 0,
    mixBlendMode: 'normal',
  },
  pele_escura_quente: {
    id: 'pele_escura_quente',
    label: 'Pele Escura (Quente)',
    color: '#C84B5B',
    opacityMultiplier: 1.28,
    opacityAdd: 0.14,
    mixBlendMode: 'normal',
  },
  pele_escura_vinho: {
    id: 'pele_escura_vinho',
    label: 'Pele Escura (Vinho)',
    color: '#8F2D56',
    opacityMultiplier: 1.32,
    opacityAdd: 0.16,
    mixBlendMode: 'soft-light',
  },
  terracota: {
    id: 'terracota',
    label: 'Terracota',
    color: '#B85A3A',
    opacityMultiplier: 1.25,
    opacityAdd: 0.14,
    mixBlendMode: 'normal',
  },
};

function clampOpacity(value: number): number {
  if (!Number.isFinite(value)) return 0.55;
  return Math.max(0, Math.min(0.95, Math.round(value * 100) / 100));
}

/**
 * Calibrates blush pigment, opacity, and optional SVG blend mode so cheeks stay
 * naturally luminous and never turn chalky or washed-out on medium-to-deep skin tones.
 */
export function resolveCalibratedBlush(
  baseColor: string,
  baseOpacity: number,
  calibration: GachaBlushCalibration
): CalibratedBlushResult {
  const preset = CALIBRATED_BLUSH_STYLES[calibration];
  if (!preset || calibration === 'padrao') {
    return {
      color: baseColor,
      opacity: clampOpacity(baseOpacity),
      mixBlendMode: 'normal',
    };
  }

  return {
    color: preset.color ?? baseColor,
    opacity: clampOpacity(baseOpacity * preset.opacityMultiplier + preset.opacityAdd),
    mixBlendMode: preset.mixBlendMode,
  };
}
