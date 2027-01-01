/**
 * Pure math & interaction helpers for direct canvas drag editing and 2D rig posing
 * on Gacha Nebula characters. Supports unbounded/clamped move, rotate, scale, Shift-mirroring,
 * and keyboard arrow nudging. Strict TypeScript, zero external dependencies.
 */

import {
  DEFAULT_PART_ADJUSTMENT,
  type GachaAdjustableSlotId,
  type GachaExtraAnchor,
  type GachaPartAdjustment,
  type GachaPartCategoryKey,
  type GachaRigBoneOverride,
  type GachaRigPartName,
} from './gachaNebulaTypes';
import type { GachaPoseEntry, Matrix6 } from './gachaNebulaLoader';

export type GachaEditToolMode = 'mover' | 'rotacionar' | 'escalar';
export type GachaPoseToolMode = 'rotacionar' | 'mover';
export type GachaCanvasMode = 'visualizar' | 'editar' | 'posar' | 'animar';
export type GachaGizmoHandle =
  | 'body'
  | 'rotate'
  | 'scale'
  | 'scaleX'
  | 'scaleY'
  | 'scaleLeft'
  | 'scaleRight'
  | 'scaleTop'
  | 'scaleBottom';

export const DEFAULT_RIG_OVERRIDE: GachaRigBoneOverride = {
  dx: 0,
  dy: 0,
  rot: 0,
};

export const GACHA_SLOT_LABELS: Record<GachaAdjustableSlotId, string> = {
  head: 'Cabeça',
  headSkin: 'Rosto (Base)',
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
  faceShadow: 'Sombra Facial',
  eyeHighlight: 'Brilho dos Olhos',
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
  torsoSkin: 'Torso Superior',
  torsoLowerSkin: 'Torso Inferior / Cintura',
  bustContour: 'Contorno de Busto',
  shirt: 'Camisa',
  shirtLower: 'Barra Camisa',
  shirtExtra: 'Camisa 2',
  jacket: 'Jaqueta',
  shirtLogo: 'Estampa',
  armLeftSkin: 'Braço Esq.',
  armRightSkin: 'Braço Dir.',
  forearmLeft: 'Antebraço Esq.',
  forearmRight: 'Antebraço Dir.',
  sleevesLeft: 'Manga Esq.',
  sleevesRight: 'Manga Dir.',
  sleevesLowerLeft: 'Punho Esq.',
  sleevesLowerRight: 'Punho Dir.',
  shoulderLeft: 'Ombreira Esq.',
  shoulderRight: 'Ombreira Dir.',
  handLeft: 'Mão Esq.',
  handRight: 'Mão Dir.',
  glovesLeft: 'Luva Esq.',
  glovesRight: 'Luva Dir.',
  wristLeft: 'Pulso Esq.',
  wristRight: 'Pulso Dir.',
  ringsLeft: 'Anéis Esq.',
  ringsRight: 'Anéis Dir.',
  pantsPelvis: 'Calça (Pelve)',
  thighLeftSkin: 'Coxa Esq.',
  thighRightSkin: 'Coxa Dir.',
  pantsThighLeft: 'Calça Coxa E',
  pantsThighRight: 'Calça Coxa D',
  socksThighLeft: 'Meia Coxa E',
  socksThighRight: 'Meia Coxa D',
  thighAccLeft: 'Det. Coxa E',
  thighAccRight: 'Det. Coxa D',
  footLeftSkin: 'Perna/Pé Esq.',
  footRightSkin: 'Perna/Pé Dir.',
  pantsLegLeft: 'Calça Perna E',
  pantsLegRight: 'Calça Perna D',
  socksLegLeft: 'Meia Perna E',
  socksLegRight: 'Meia Perna D',
  kneeLeft: 'Joelho Esq.',
  kneeRight: 'Joelho Dir.',
  shoeLeft: 'Sapato Esq.',
  shoeRight: 'Sapato Dir.',
  cape: 'Capa',
  wings: 'Asas',
  wingsLeft: 'Asa Esq.',
  wingsRight: 'Asa Dir.',
  tail: 'Cauda',
  weaponRight: 'Arma Dir.',
  weaponLeft: 'Arma Esq.',
  shield: 'Escudo',
  wheelchair: 'Cadeira de Rodas',
  mobilityAid: 'Muleta / Bengala',
  hearingAidLeft: 'Aparelho Auditivo Esq.',
  hearingAidRight: 'Aparelho Auditivo Dir.',
  vitiligoHead: 'Vitiligo (Rosto)',
  vitiligoBody: 'Vitiligo (Corpo)',
  braces: 'Aparelho Dentário',
  fangs: 'Presas',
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

/** Anatomical parent map for true Forward Kinematics (FK) rig propagation */
export const GACHA_RIG_PARENT: Partial<Record<GachaRigPartName, GachaRigPartName>> = {
  body: 'belt',
  tail: 'belt',
  thigh: 'belt',
  foot: 'thigh',
  backthigh: 'belt',
  backfoot: 'backthigh',
  head: 'body',
  backhair: 'head',
  scarf: 'body',
  cape: 'body',
  wings: 'body',
  shield: 'body',
  shoulder: 'body',
  handx: 'shoulder',
  weapon: 'handx',
  backshoulder: 'body',
  backhand: 'backshoulder',
  backweapon: 'backhand',
};

/** Default extra-item anchor bone by category so added pieces move with the right body part */
export function getDefaultExtraAnchor(category: GachaPartCategoryKey): GachaExtraAnchor {
  switch (category) {
    case 'frontHair':
    case 'rearHair':
    case 'backHair':
    case 'ponytail':
    case 'sideHair':
    case 'ahoge':
    case 'headShape':
    case 'eyeLeft':
    case 'eyeRight':
    case 'pupils':
    case 'eyeHighlight':
    case 'eyebrows':
    case 'mouth':
    case 'nose':
    case 'blush':
    case 'faceShadow':
    case 'ears':
    case 'hat':
    case 'glasses':
    case 'headAcc':
    case 'faceAcc':
    case 'emote':
      return 'head';
    case 'cape':
    case 'wings':
    case 'tail':
      return 'back';
    default:
      return 'body';
  }
}

const IDENTITY_MAT: Matrix6 = [1, 0, 0, 1, 0, 0];

export function matMul6(m1: Matrix6, m2: Matrix6): Matrix6 {
  const [a1, b1, c1, d1, e1, f1] = m1;
  const [a2, b2, c2, d2, e2, f2] = m2;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

export function applyMat6(m: Matrix6, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function makePivotDeltaMat(px: number, py: number, dx: number, dy: number, rotDeg: number): Matrix6 {
  if (dx === 0 && dy === 0 && rotDeg === 0) return IDENTITY_MAT;
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // T(px + dx, py + dy) * R(rot) * T(-px, -py)
  const tx = px + dx - (cos * px - sin * py);
  const ty = py + dy - (sin * px + cos * py);
  return [cos, sin, -sin, cos, tx, ty];
}

export interface SolvedRigPose {
  /** Final world matrix for each pose part (preserving z-order while propagating parent transforms) */
  partMatrices: Map<GachaRigPartName, Matrix6>;
  /** Accumulated parent-to-self FK chain matrix (for attaching extra items & pins) */
  chainMatrices: Map<GachaRigPartName, Matrix6>;
  /** Live pin coordinates in Flash character space for Pose mode */
  pinPositions: Map<GachaRigPartName, { x: number; y: number; rot: number }>;
}

/**
 * Forward Kinematics (FK) solver for Gacha Nebula's 19-part skeleton.
 * Rotating/moving `belt` moves the whole body; `body` moves head/arms/wings/cape;
 * `head` moves backhair; `shoulder` swings handx+weapon; `thigh` swings foot.
 */
export function computeHierarchicalPoseTransforms(
  pose: GachaPoseEntry,
  overrides?: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>
): SolvedRigPose {
  const restMap = new Map<GachaRigPartName, Matrix6>();
  for (const [partName, mat] of pose) {
    restMap.set(partName as GachaRigPartName, mat);
  }

  const chainMatrices = new Map<GachaRigPartName, Matrix6>();
  const visiting = new Set<GachaRigPartName>();

  const resolveChain = (part: GachaRigPartName): Matrix6 => {
    const cached = chainMatrices.get(part);
    if (cached) return cached;
    if (visiting.has(part)) return IDENTITY_MAT;
    visiting.add(part);

    const parent = GACHA_RIG_PARENT[part];
    const parentChain = parent && restMap.has(parent) ? resolveChain(parent) : IDENTITY_MAT;

    const rest = restMap.get(part) ?? IDENTITY_MAT;
    const ov = overrides?.[part];
    const localDelta =
      ov && (ov.dx !== 0 || ov.dy !== 0 || ov.rot !== 0)
        ? makePivotDeltaMat(rest[4], rest[5], ov.dx, ov.dy, ov.rot)
        : IDENTITY_MAT;

    const fullChain = matMul6(parentChain, localDelta);
    chainMatrices.set(part, fullChain);
    visiting.delete(part);
    return fullChain;
  };

  const partMatrices = new Map<GachaRigPartName, Matrix6>();
  const pinPositions = new Map<GachaRigPartName, { x: number; y: number; rot: number }>();

  for (const [part, rest] of restMap.entries()) {
    const chain = resolveChain(part);
    partMatrices.set(part, matMul6(chain, rest));

    // Place the interactive pin cleanly on the bone's anatomical joint/center
    const localPinY = part === 'head' ? -36 : 0;
    const worldPin = applyMat6(chain, rest[4], rest[5] + localPinY);
    pinPositions.set(part, {
      x: worldPin.x,
      y: worldPin.y,
      rot: overrides?.[part]?.rot ?? 0,
    });
  }

  return { partMatrices, chainMatrices, pinPositions };
}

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
  wingsLeft: 'wingsRight',
  wingsRight: 'wingsLeft',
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
  armLeftSkin: 'armRightSkin',
  armRightSkin: 'armLeftSkin',
  forearmLeft: 'forearmRight',
  forearmRight: 'forearmLeft',
  sleevesLeft: 'sleevesRight',
  sleevesRight: 'sleevesLeft',
  sleevesLowerLeft: 'sleevesLowerRight',
  sleevesLowerRight: 'sleevesLowerLeft',
  shoulderLeft: 'shoulderRight',
  shoulderRight: 'shoulderLeft',
  handLeft: 'handRight',
  handRight: 'handLeft',
  glovesLeft: 'glovesRight',
  glovesRight: 'glovesLeft',
  wristLeft: 'wristRight',
  wristRight: 'wristLeft',
  ringsLeft: 'ringsRight',
  ringsRight: 'ringsLeft',
  hearingAidLeft: 'hearingAidRight',
  hearingAidRight: 'hearingAidLeft',
  thighLeftSkin: 'thighRightSkin',
  thighRightSkin: 'thighLeftSkin',
  pantsThighLeft: 'pantsThighRight',
  pantsThighRight: 'pantsThighLeft',
  socksThighLeft: 'socksThighRight',
  socksThighRight: 'socksThighLeft',
  thighAccLeft: 'thighAccRight',
  thighAccRight: 'thighAccLeft',
  footLeftSkin: 'footRightSkin',
  footRightSkin: 'footLeftSkin',
  pantsLegLeft: 'pantsLegRight',
  pantsLegRight: 'pantsLegLeft',
  socksLegLeft: 'socksLegRight',
  socksLegRight: 'socksLegLeft',
  kneeLeft: 'kneeRight',
  kneeRight: 'kneeLeft',
  shoeLeft: 'shoeRight',
  shoeRight: 'shoeLeft',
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

/**
 * Maps each clothing/accessory slot to the anatomical body part it belongs to.
 * Until a clothing or accessory slot is explicitly edited/moved directly, it automatically
 * inherits the spatial transform (dx, dy, sx, sy, rot, flipX — never z) of its parent body part.
 */
export const GACHA_SLOT_PARENT_PART: Partial<
  Record<GachaAdjustableSlotId, GachaAdjustableSlotId>
> = {
  // Torso (split into upper torsoSkin + lower torsoLowerSkin)
  torsoLowerSkin: 'torsoSkin',
  bustContour: 'torsoSkin',
  vitiligoBody: 'torsoSkin',
  shirt: 'torsoSkin',
  shirtExtra: 'torsoSkin',
  jacket: 'torsoSkin',
  shirtLogo: 'torsoSkin',
  scarf: 'torsoSkin',
  shirtLower: 'torsoLowerSkin',
  pantsPelvis: 'torsoLowerSkin',
  belt: 'torsoLowerSkin',
  // Arms (left / right)
  sleevesLeft: 'armLeftSkin',
  shoulderLeft: 'armLeftSkin',
  sleevesRight: 'armRightSkin',
  shoulderRight: 'armRightSkin',
  // Forearms & Hands (split into forearmLeft/Right + handLeft/Right)
  forearmLeft: 'handLeft',
  forearmRight: 'handRight',
  sleevesLowerLeft: 'forearmLeft',
  sleevesLowerRight: 'forearmRight',
  glovesLeft: 'handLeft',
  wristLeft: 'handLeft',
  ringsLeft: 'handLeft',
  glovesRight: 'handRight',
  wristRight: 'handRight',
  ringsRight: 'handRight',
  // Thighs (left / right)
  pantsThighLeft: 'thighLeftSkin',
  socksThighLeft: 'thighLeftSkin',
  thighAccLeft: 'thighLeftSkin',
  pantsThighRight: 'thighRightSkin',
  socksThighRight: 'thighRightSkin',
  thighAccRight: 'thighRightSkin',
  // Lower legs & feet (left / right)
  pantsLegLeft: 'footLeftSkin',
  socksLegLeft: 'footLeftSkin',
  kneeLeft: 'footLeftSkin',
  shoeLeft: 'footLeftSkin',
  pantsLegRight: 'footRightSkin',
  socksLegRight: 'footRightSkin',
  kneeRight: 'footRightSkin',
  shoeRight: 'footRightSkin',
  // Head accessories, inclusive face details & hair layers inside head space
  hat: 'headSkin',
  glasses: 'headSkin',
  headAcc1: 'headSkin',
  headAcc2: 'headSkin',
  faceAcc1: 'headSkin',
  faceAcc2: 'headSkin',
  earLeft: 'headSkin',
  earRight: 'headSkin',
  hearingAidLeft: 'headSkin',
  hearingAidRight: 'headSkin',
  vitiligoHead: 'headSkin',
  frontHair: 'headSkin',
  rearHair: 'headSkin',
  sideHairLeft: 'headSkin',
  sideHairRight: 'headSkin',
  ahoge: 'headSkin',
  blush: 'headSkin',
  faceShadow: 'headSkin',
  // Mouth extras follow mouth until directly edited
  braces: 'mouth',
  fangs: 'mouth',
};

export function getSlotAdjustment(
  adjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> | undefined,
  slot: GachaAdjustableSlotId
): GachaPartAdjustment {
  const cur = adjustments?.[slot];
  if (cur) {
    return {
      dx: cur.dx ?? 0,
      dy: cur.dy ?? 0,
      sx: cur.sx ?? 1,
      sy: cur.sy ?? 1,
      rot: cur.rot ?? 0,
      flipX: Boolean(cur.flipX),
      z: cur.z ?? 0,
    };
  }
  let cursor = GACHA_SLOT_PARENT_PART[slot];
  const visited = new Set<GachaAdjustableSlotId>([slot]);
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const parentAdj = adjustments?.[cursor];
    if (parentAdj) {
      return {
        dx: parentAdj.dx ?? 0,
        dy: parentAdj.dy ?? 0,
        sx: parentAdj.sx ?? 1,
        sy: parentAdj.sy ?? 1,
        rot: parentAdj.rot ?? 0,
        flipX: Boolean(parentAdj.flipX),
        z: 0,
      };
    }
    cursor = GACHA_SLOT_PARENT_PART[cursor];
  }
  return { ...DEFAULT_PART_ADJUSTMENT };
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
  mirror: boolean,
  axis: 'both' | 'x' | 'y' = 'both'
): Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> {
  const sx =
    axis === 'y' ? orig.sx : round2(clamp(orig.sx + deltaX * 0.012, 0.25, 2.5));
  const sy =
    axis === 'x'
      ? orig.sy
      : axis === 'y'
        ? round2(clamp(orig.sy + deltaY * 0.012, 0.25, 2.5))
        : uniform
          ? sx
          : round2(clamp(orig.sy + deltaY * 0.012, 0.25, 2.5));
  const next: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>> = {
    ...adjustments,
    [slot]: { ...orig, sx, sy },
  };
  if (mirror) {
    const pair = getMirrorSlotId(slot);
    if (pair) {
      const pairBase = getSlotAdjustment(adjustments, pair);
      next[pair] = {
        ...pairBase,
        sx: axis === 'y' ? pairBase.sx : sx,
        sy: axis === 'x' ? pairBase.sy : sy,
      };
    }
  }
  return next;
}

/**
 * Scales a piece from one of its 4 edges while anchoring the OPPOSITE edge in parent space.
 * When `symmetric` (Shift key) is true, stretches both sides symmetrically around the pivot/center
 * without translating dx/dy.
 */
export function applyAnchoredSideScale(
  orig: Pick<GachaPartAdjustment, 'dx' | 'dy' | 'sx' | 'sy' | 'rot' | 'flipX'>,
  side: 'left' | 'right' | 'top' | 'bottom',
  deltaLocal: number,
  bbox: { x: number; y: number; w: number; h: number } | null,
  symmetric: boolean
): { dx: number; dy: number; sx: number; sy: number } {
  const isHoriz = side === 'left' || side === 'right';
  const sign = side === 'right' || side === 'bottom' ? 1 : -1;
  const fx = orig.flipX ? -1 : 1;

  // Sensitivity scales naturally with piece size so small and large pieces both feel responsive
  const rawDelta = deltaLocal * sign * 0.012;
  const nextSx = isHoriz ? round2(clamp(orig.sx + rawDelta, 0.25, 2.5)) : orig.sx;
  const nextSy = isHoriz ? orig.sy : round2(clamp(orig.sy + rawDelta, 0.25, 2.5));

  if (symmetric || !bbox) {
    return { dx: orig.dx, dy: orig.dy, sx: nextSx, sy: nextSy };
  }

  // Opposite edge coordinate in unscaled local space stays fixed in parent space
  const anchorLocalX = isHoriz ? (side === 'right' ? bbox.x : bbox.x + bbox.w) : 0;
  const anchorLocalY = isHoriz ? 0 : side === 'bottom' ? bbox.y : bbox.y + bbox.h;

  const dsx = nextSx - orig.sx;
  const dsy = nextSy - orig.sy;
  const shiftLocalX = -anchorLocalX * dsx * fx;
  const shiftLocalY = -anchorLocalY * dsy;

  const rad = (orig.rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const ddx = cos * shiftLocalX - sin * shiftLocalY;
  const ddy = sin * shiftLocalX + cos * shiftLocalY;

  return {
    dx: round1(clamp(orig.dx + ddx, -140, 140)),
    dy: round1(clamp(orig.dy + ddy, -140, 140)),
    sx: nextSx,
    sy: nextSy,
  };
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
