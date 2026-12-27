/**
 * Pure math & interaction helpers for direct canvas drag editing and 2D rig posing
 * on Gacha Nebula characters. Supports unbounded/clamped move, rotate, scale, Shift-mirroring,
 * and keyboard arrow nudging. Strict TypeScript, zero external dependencies.
 */

import {
  DEFAULT_PART_ADJUSTMENT,
  type GachaAdjustableSlotId,
  type GachaPartAdjustment,
  type GachaRigBoneOverride,
  type GachaRigPartName,
} from './gachaNebulaTypes';

export type GachaEditToolMode = 'mover' | 'rotacionar' | 'escalar';
export type GachaPoseToolMode = 'rotacionar' | 'mover';
export type GachaCanvasMode = 'visualizar' | 'editar' | 'posar';

export const DEFAULT_RIG_OVERRIDE: GachaRigBoneOverride = {
  dx: 0,
  dy: 0,
  rot: 0,
};

export const GACHA_SLOT_LABELS: Record<GachaAdjustableSlotId, string> = {
  head: 'Cabeça',
  frontHair: 'Franja',
  rearHair: 'Cabelo Traseiro',
  backHair: 'Cabelo Fundo',
  ponytail: 'Rabo 1',
  ponytail2: 'Rabo 2',
  sideHairLeft: 'Lateral Esq.',
  sideHairRight: 'Lateral Dir.',
  ahoge: 'Ahoge',
  eyeLeft: 'Olho Esq.',
  eyeRight: 'Olho Dir.',
  pupilLeft: 'Pupila Esq.',
  pupilRight: 'Pupila Dir.',
  eyebrowLeft: 'Sobrancelha E',
  eyebrowRight: 'Sobrancelha D',
  mouth: 'Boca',
  nose: 'Nariz',
  blush: 'Blush',
  earLeft: 'Orelha Esq.',
  earRight: 'Orelha Dir.',
  hat: 'Chapéu',
  glasses: 'Óculos',
  headAcc1: 'Acess. Cabeça 1',
  headAcc2: 'Acess. Cabeça 2',
  faceAcc1: 'Acess. Rosto 1',
  faceAcc2: 'Acess. Rosto 2',
  scarf: 'Cachecol',
  belt: 'Cinto / Saia',
  cape: 'Capa',
  wings: 'Asas',
  tail: 'Cauda',
  weaponRight: 'Arma Dir.',
  weaponLeft: 'Arma Esq.',
  shield: 'Escudo',
  pet: 'Pet',
  emote: 'Emote',
  fx: 'Efeito FX',
};

export const GACHA_RIG_PART_LABELS: Record<GachaRigPartName, string> = {
  head: 'Cabeça',
  body: 'Torso',
  belt: 'Cintura',
  scarf: 'Pescoço',
  backhair: 'Cabelo Fundo',
  cape: 'Capa',
  tail: 'Cauda',
  wings: 'Asas',
  shoulder: 'Braço Esq.',
  handx: 'Mão Esq.',
  backshoulder: 'Braço Dir.',
  backhand: 'Mão Dir.',
  thigh: 'Coxa Esq.',
  foot: 'Pé Esq.',
  backthigh: 'Coxa Dir.',
  backfoot: 'Pé Dir.',
  weapon: 'Arma Esq.',
  backweapon: 'Arma Dir.',
  shield: 'Escudo',
};

/** Visual skeleton links drawn in Pose mode to connect articulated Gacha Nebula rig parts */
export const GACHA_RIG_BONE_LINKS: ReadonlyArray<readonly [GachaRigPartName, GachaRigPartName]> = [
  ['belt', 'body'],
  ['body', 'head'],
  ['body', 'shoulder'],
  ['shoulder', 'handx'],
  ['body', 'backshoulder'],
  ['backshoulder', 'backhand'],
  ['belt', 'thigh'],
  ['thigh', 'foot'],
  ['belt', 'backthigh'],
  ['backthigh', 'backfoot'],
  ['handx', 'weapon'],
  ['backhand', 'backweapon'],
];

const MIRROR_SLOT_MAP: Partial<Record<GachaAdjustableSlotId, GachaAdjustableSlotId>> = {
  eyeLeft: 'eyeRight',
  eyeRight: 'eyeLeft',
  pupilLeft: 'pupilRight',
  pupilRight: 'pupilLeft',
  eyebrowLeft: 'eyebrowRight',
  eyebrowRight: 'eyebrowLeft',
  earLeft: 'earRight',
  earRight: 'earLeft',
  sideHairLeft: 'sideHairRight',
  sideHairRight: 'sideHairLeft',
  ponytail: 'ponytail2',
  ponytail2: 'ponytail',
  weaponRight: 'weaponLeft',
  weaponLeft: 'weaponRight',
};

const MIRROR_RIG_MAP: Partial<Record<GachaRigPartName, GachaRigPartName>> = {
  shoulder: 'backshoulder',
  backshoulder: 'shoulder',
  handx: 'backhand',
  backhand: 'handx',
  thigh: 'backthigh',
  backthigh: 'thigh',
  foot: 'backfoot',
  backfoot: 'foot',
  weapon: 'backweapon',
  backweapon: 'weapon',
};

export function getMirrorSlotId(slot: GachaAdjustableSlotId): GachaAdjustableSlotId | null {
  return MIRROR_SLOT_MAP[slot] ?? null;
}

export function getMirrorRigPart(part: GachaRigPartName): GachaRigPartName | null {
  return MIRROR_RIG_MAP[part] ?? null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function getSlotAdjustment(
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> | undefined,
  slot: GachaAdjustableSlotId
): GachaPartAdjustment {
  const cur = adjustments?.[slot];
  if (!cur) return { ...DEFAULT_PART_ADJUSTMENT };
  return {
    dx: cur.dx ?? 0,
    dy: cur.dy ?? 0,
    sx: cur.sx ?? 1,
    sy: cur.sy ?? 1,
    rot: cur.rot ?? 0,
    flipX: Boolean(cur.flipX),
  };
}

export function getRigBoneOverride(
  overrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> | undefined,
  part: GachaRigPartName
): GachaRigBoneOverride {
  const cur = overrides?.[part];
  if (!cur) return { ...DEFAULT_RIG_OVERRIDE };
  return {
    dx: cur.dx ?? 0,
    dy: cur.dy ?? 0,
    rot: cur.rot ?? 0,
  };
}

export function applySlotMoveDrag(
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>,
  slot: GachaAdjustableSlotId,
  orig: GachaPartAdjustment,
  deltaX: number,
  deltaY: number,
  mirror: boolean
): Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> {
  const next: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> = {
    ...adjustments,
    [slot]: {
      ...orig,
      dx: round1(clamp(orig.dx + deltaX, -140, 140)),
      dy: round1(clamp(orig.dy + deltaY, -140, 140)),
    },
  };
  if (mirror) {
    const pair = getMirrorSlotId(slot);
    if (pair) {
      const pairBase = getSlotAdjustment(adjustments, pair);
      next[pair] = {
        ...pairBase,
        dx: round1(clamp(pairBase.dx - deltaX, -140, 140)),
        dy: round1(clamp(pairBase.dy + deltaY, -140, 140)),
      };
    }
  }
  return next;
}

export function applySlotScaleDrag(
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>,
  slot: GachaAdjustableSlotId,
  orig: GachaPartAdjustment,
  deltaX: number,
  deltaY: number,
  uniform: boolean,
  mirror: boolean
): Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> {
  const sx = round2(clamp(orig.sx + deltaX * 0.012, 0.25, 2.5));
  const sy = uniform ? sx : round2(clamp(orig.sy + deltaY * 0.012, 0.25, 2.5));
  const next: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> = {
    ...adjustments,
    [slot]: { ...orig, sx, sy },
  };
  if (mirror) {
    const pair = getMirrorSlotId(slot);
    if (pair) {
      const pairBase = getSlotAdjustment(adjustments, pair);
      next[pair] = { ...pairBase, sx, sy };
    }
  }
  return next;
}

export function applySlotRotateDrag(
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>,
  slot: GachaAdjustableSlotId,
  orig: GachaPartAdjustment,
  deltaDeg: number,
  mirror: boolean
): Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> {
  const rot = Math.round(clamp(orig.rot + deltaDeg, -180, 180));
  const next: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> = {
    ...adjustments,
    [slot]: { ...orig, rot },
  };
  if (mirror) {
    const pair = getMirrorSlotId(slot);
    if (pair) {
      const pairBase = getSlotAdjustment(adjustments, pair);
      next[pair] = { ...pairBase, rot: Math.round(clamp(pairBase.rot - deltaDeg, -180, 180)) };
    }
  }
  return next;
}

export function applySlotArrowNudge(
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>,
  slot: GachaAdjustableSlotId,
  key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight',
  step: number,
  mirror: boolean
): Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> {
  const orig = getSlotAdjustment(adjustments, slot);
  const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
  const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
  return applySlotMoveDrag(adjustments, slot, orig, dx, dy, mirror);
}

export function applyRigBoneRotateDrag(
  overrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> | undefined,
  part: GachaRigPartName,
  orig: GachaRigBoneOverride,
  deltaDeg: number,
  mirror: boolean
): Partial<Record<GachaRigPartName, GachaRigBoneOverride>> {
  const rot = Math.round(clamp(orig.rot + deltaDeg, -180, 180));
  const next: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = {
    ...(overrides ?? {}),
    [part]: { ...orig, rot },
  };
  if (mirror) {
    const pair = getMirrorRigPart(part);
    if (pair) {
      const pairBase = getRigBoneOverride(overrides, pair);
      next[pair] = { ...pairBase, rot: Math.round(clamp(pairBase.rot - deltaDeg, -180, 180)) };
    }
  }
  return next;
}

export function applyRigBoneMoveDrag(
  overrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> | undefined,
  part: GachaRigPartName,
  orig: GachaRigBoneOverride,
  deltaX: number,
  deltaY: number,
  mirror: boolean
): Partial<Record<GachaRigPartName, GachaRigBoneOverride>> {
  const next: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = {
    ...(overrides ?? {}),
    [part]: {
      ...orig,
      dx: round1(clamp(orig.dx + deltaX, -120, 120)),
      dy: round1(clamp(orig.dy + deltaY, -120, 120)),
    },
  };
  if (mirror) {
    const pair = getMirrorRigPart(part);
    if (pair) {
      const pairBase = getRigBoneOverride(overrides, pair);
      next[pair] = {
        ...pairBase,
        dx: round1(clamp(pairBase.dx - deltaX, -120, 120)),
        dy: round1(clamp(pairBase.dy + deltaY, -120, 120)),
      };
    }
  }
  return next;
}
