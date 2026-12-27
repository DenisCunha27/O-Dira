import { useId } from 'react';
import type {
  CharacterAvatarConfig,
  CharacterExtraPart,
} from '../../../../../../core/types/vault';
import {
  GachaNebulaSvg,
  type GachaEditInteractive,
  type GachaPoseInteractive,
} from './GachaNebulaSvg';
import type { SampledGachaAnimFrame } from '../../../../../../shared/utils/gachaKeyframes';
import { normalizeAvatarConfig } from '../../../../../../shared/utils/avatarCatalog';
import {
  renderArticulatedArm,
  renderArticulatedLeg,
  renderHybridTail,
  renderOuterwearBackLayer,
  renderPelvisAndSkirts,
  renderTorsoOuterwearAndHarness,
} from './avatarFullBody';
import { computeAvatarAnatomy } from '../../../../../../shared/utils/avatarAnatomy';
import {
  computeRigWorldState,
  normalizeRigPose,
  type RigJointId,
} from '../../../../../../shared/utils/avatarPoseEngine';
import {
  clamp,
  deriveHairRamp,
  deriveIrisRamp,
  deriveMaterialRamp,
  deriveSkinRamp,
  getLightVector,
  mixHex,
  shiftColor,
} from '../../../../../../shared/utils/avatarColors';
import {
  renderAnimalEars,
  renderBangsShadow,
  renderCustomHairExtras,
  renderCustomHairStrands,
  renderHairAhoge,
  renderHairBack,
  renderHairFront,
  renderHairSide,
  type HairRenderCtx,
} from './avatarHair';
import {
  renderBackAccessory,
  renderNeckAccessoriesOnly,
  renderNeckBone,
  renderTorsoClothingOnly,
  renderTorsoSkinOnly,
  getBodyContourPaths,
  type OutfitRenderCtx,
} from './avatarOutfit';
import {
  FULL_COVERAGE_HEADGEAR,
  renderBackdrop,
  renderEarrings,
  renderEffect,
  renderFrameAndText,
  renderGlasses,
  renderHeadgear,
  type AccRenderCtx,
} from './avatarAccessories';
import {
  renderHybridExtraEars,
  renderHybridFangs,
  renderHybridHorns,
  renderHybridMarks,
  renderHybridShoulderWings,
  type HybridRenderCtx,
} from './avatarHybrid';
import {
  computeLineStrokeWidth,
  computeShadowScale,
  type SculptPartId,
  type SculptToolMode,
} from '../../../../../../shared/utils/avatarSculpt';
import {
  buildAccessoryTransformAttr,
  EDITABLE_ACCESSORY_SPECS,
  getAccessoryTransform,
  isAccessoryEquipped,
  type AccessoryGizmoHandle,
  type EditableAccessoryId,
} from '../../../../../../shared/utils/avatarAccessoryDirectEdit';

export interface AvatarAccessoryInteractive {
  enabled: boolean;
  selectedId: EditableAccessoryId | null;
  onAccessoryPointerDown: (
    id: EditableAccessoryId,
    handle: AccessoryGizmoHandle,
    e: React.PointerEvent<SVGElement>
  ) => void;
}

export interface AvatarSculptInteractive {
  enabled: boolean;
  toolMode: SculptToolMode;
  activePart: SculptPartId | null;
  hoveredPart: SculptPartId | null;
  soloHairLayer?: 'hair_back' | 'hair_side' | 'hair_front' | 'hair_top' | null;
  onHoverPart: (part: SculptPartId | null) => void;
  onLineartPointerDown: (part: SculptPartId, e: React.PointerEvent<SVGElement>) => void;
}

export interface AvatarPoseInteractive {
  enabled: boolean;
  ikEnabled: boolean;
  selectedJoint: RigJointId | null;
  onRootPointerDown: (e: React.PointerEvent<SVGElement>) => void;
  onJointPointerDown: (joint: RigJointId, e: React.PointerEvent<SVGElement>) => void;
}

export interface AvatarExtraPartInteractive {
  enabled: boolean;
  selectedId: string | null;
  onExtraPartPointerDown: (id: string, e: React.PointerEvent<SVGElement>) => void;
}

interface AvatarSvgProps {
  config: CharacterAvatarConfig;
  name?: string;
  transparent?: boolean;
  className?: string;
  svgRef?: React.Ref<SVGSVGElement>;
  sculptInteractive?: AvatarSculptInteractive;
  poseInteractive?: AvatarPoseInteractive;
  accessoryInteractive?: AvatarAccessoryInteractive;
  extraPartInteractive?: AvatarExtraPartInteractive;
  cropMode?: 'bust' | 'full';
  viewBoxOverride?: string;
  gachaEditInteractive?: GachaEditInteractive;
  gachaPoseInteractive?: GachaPoseInteractive;
  gachaAnimFrame?: SampledGachaAnimFrame | null;
}

/**
 * Rigid anatomical anchor system in unified 5.6-head space:
 * - Full-body: `0 0 320 640` (cx=160, crown=48..chin=150 [102px], waist=268, crotch=322, feet=602)
 * - Bust crop: `32 16 256 256` (cx=160, top=16..bottom=272)
 * Hair/headgear/glasses submodules authored in legacy 200-centered head space map via HEAD_SUBMODULE_XF.
 */
const AVATAR_ANCHORS = {
  cx: 160,
  crownY: 34,
  browY: 82,
  eyeY: 96,
  eyeHalfSpan: 17.5,
  earLx: 121.5,
  earRx: 198.5,
  noseY: 112,
  mouthY: 124,
  chinY: 138,
  neckTopY: 132,
  neckBottomY: 158,
  shoulderY: 169,
  headPivotY: 96,
  bodyPivotY: 182,
  bustViewBox: '64 10 192 184',
  fullViewBox: '0 0 320 640',
  cartoonStrokeWidth: 2.0,
} as const;

/** Maps legacy 200-centered cranium/face space (temples 136..264, eyeY=180, crown=94, chin=256) onto 160-centered 320×640 space */
const HEAD_SUBMODULE_XF = 'translate(160,96) scale(0.61,0.625) translate(-200,-180)';

/** Head is authored natively at the ~5.4-head indie/Picrew proportion (crown=34, chin=138) */
const HEAD_PROPORTION_XF = '';

interface FaceLineOffsets {
  top?: { dx?: number; dy?: number };
  left?: { dx?: number; dy?: number };
  right?: { dx?: number; dy?: number };
  chin?: { dx?: number; dy?: number };
}

/** Build anatomical face silhouette & individual draggable contour segments with unlimited per-line displacement */
function buildFaceGeometry(
  shape: string,
  jawDelta: number,
  lengthDelta: number,
  lines?: FaceLineOffsets
) {
  const jw = jawDelta * 0.55;
  const fl = lengthDelta * 0.62;

  let templeW = 38.5;
  let cheekW = 37.8;
  let cheekY = 104;
  let jawW = 28.0 + jw;
  let jawY = 123 + fl * 0.45;
  let chinW = 10.2 + jw * 0.42;
  let chinY = AVATAR_ANCHORS.chinY + fl;

  switch (shape) {
    case 'suave':
      templeW = 38.6;
      cheekW = 37.8;
      cheekY = 104;
      jawW = 27.6 + jw;
      jawY = 122.5 + fl * 0.45;
      chinW = 9.8 + jw * 0.4;
      chinY = 138 + fl;
      break;
    case 'anime':
      templeW = 37.5;
      cheekW = 36.4;
      cheekY = 106;
      jawW = 25.0 + jw;
      jawY = 124 + fl * 0.45;
      chinW = 6.5 + jw * 0.3;
      chinY = 140 + fl;
      break;
    case 'diamante':
      templeW = 36.2;
      cheekW = 39.2;
      cheekY = 105;
      jawW = 26.2 + jw;
      jawY = 124 + fl * 0.45;
      chinW = 8.2 + jw * 0.35;
      chinY = 140.5 + fl;
      break;
    case 'angular':
      templeW = 38.0;
      cheekW = 37.8;
      cheekY = 104;
      jawW = 31.8 + jw;
      jawY = 126 + fl * 0.45;
      chinW = 12.2 + jw * 0.45;
      chinY = 141 + fl;
      break;
    case 'quadrado':
      templeW = 38.0;
      cheekW = 37.5;
      cheekY = 105;
      jawW = 32.0 + jw;
      jawY = 127 + fl * 0.45;
      chinW = 14.0 + jw * 0.48;
      chinY = 140 + fl;
      break;
    case 'coracao':
      templeW = 39.2;
      cheekW = 38.0;
      cheekY = 104;
      jawW = 25.6 + jw;
      jawY = 123 + fl * 0.45;
      chinW = 7.6 + jw * 0.3;
      chinY = 139.5 + fl;
      break;
    case 'redondo':
      templeW = 39.4;
      cheekW = 40.4;
      cheekY = 107;
      jawW = 32.5 + jw;
      jawY = 125 + fl * 0.4;
      chinW = 14.2 + jw * 0.45;
      chinY = 137 + fl;
      break;
    case 'alongado':
      templeW = 36.0;
      cheekW = 35.8;
      cheekY = 106;
      jawW = 28.0 + jw;
      jawY = 128 + fl * 0.5;
      chinW = 10.6 + jw * 0.4;
      chinY = 144 + fl;
      break;
    case 'chibi':
      templeW = 40.0;
      cheekW = 41.0;
      cheekY = 109;
      jawW = 32.2 + jw;
      jawY = 125 + fl * 0.35;
      chinW = 13.0 + jw * 0.4;
      chinY = 136 + fl;
      break;
    case 'gacha_redondo':
      templeW = 39.6;
      cheekW = 40.6;
      cheekY = 108;
      jawW = 31.4 + jw;
      jawY = 124 + fl * 0.38;
      chinW = 11.4 + jw * 0.38;
      chinY = 137 + fl;
      break;
    case 'felino_afiado':
      templeW = 38.4;
      cheekW = 38.8;
      cheekY = 104;
      jawW = 24.4 + jw;
      jawY = 124 + fl * 0.45;
      chinW = 5.6 + jw * 0.25;
      chinY = 141 + fl;
      break;
    case 'suave_longo':
      templeW = 36.4;
      cheekW = 36.6;
      cheekY = 107;
      jawW = 27.2 + jw;
      jawY = 127 + fl * 0.5;
      chinW = 9.2 + jw * 0.35;
      chinY = 143 + fl;
      break;
    case 'robusto_firme':
      templeW = 38.8;
      cheekW = 39.0;
      cheekY = 105;
      jawW = 33.8 + jw;
      jawY = 127 + fl * 0.45;
      chinW = 15.2 + jw * 0.5;
      chinY = 140.5 + fl;
      break;
    case 'oval':
    default:
      break;
  }

  const cx = AVATAR_ANCHORS.cx;
  const topDx = lines?.top?.dx ?? 0;
  const topDy = lines?.top?.dy ?? 0;
  const leftDx = lines?.left?.dx ?? 0;
  const leftDy = lines?.left?.dy ?? 0;
  const rightDx = lines?.right?.dx ?? 0;
  const rightDy = lines?.right?.dy ?? 0;
  const chinDx = lines?.chin?.dx ?? 0;
  const chinDy = lines?.chin?.dy ?? 0;

  const topX = cx + topDx;
  const topY = AVATAR_ANCHORS.crownY + topDy;

  const lxT = cx - templeW + leftDx * 0.55;
  const lyT = 82 + leftDy * 0.4;
  const rxT = cx + templeW + rightDx * 0.55;
  const ryT = 82 + rightDy * 0.4;

  const lxC = cx - cheekW + leftDx;
  const lyC = cheekY + leftDy;
  const rxC = cx + cheekW + rightDx;
  const ryC = cheekY + rightDy;

  const lxJ = cx - jawW + leftDx;
  const lyJ = jawY + leftDy;
  const rxJ = cx + jawW + rightDx;
  const ryJ = jawY + rightDy;

  const lxCh = cx - chinW + chinDx + leftDx * 0.22;
  const lyCh = chinY - 0.6 + chinDy + leftDy * 0.18;
  const rxCh = cx + chinW + chinDx + rightDx * 0.22;
  const ryCh = chinY - 0.6 + chinDy + rightDy * 0.18;
  const chinMidY = chinY + 1 + chinDy;

  const topCtrlLY = 52 + topDy * 0.55 + leftDy * 0.2;
  const topCtrlRY = 52 + topDy * 0.55 + rightDy * 0.2;

  // Strictly convex cheek → jaw → chin flow (no hollow cheeks): the jaw tangent follows the cheek→chin direction
  const jawTangent = (xC: number, yC: number, xCh: number, yCh: number) => {
    const dx = xCh - xC;
    const dy = yCh - yC;
    const len = Math.max(1, Math.hypot(dx, dy));
    return [dx / len, dy / len] as const;
  };
  const [rtx, rty] = jawTangent(rxC, ryC, rxCh, ryCh);
  const [ltx, lty] = jawTangent(lxC, lyC, lxCh, lyCh);
  const rJawIn = `${rxJ - rtx * 6},${ryJ - rty * 6}`;
  const rJawOut = `${rxJ + rtx * 6},${ryJ + rty * 6}`;
  const lJawIn = `${lxJ - ltx * 6},${lyJ - lty * 6}`;
  const lJawOut = `${lxJ + ltx * 6},${lyJ + lty * 6}`;

  const fullPath = [
    `M ${lxT},${lyT}`,
    `C ${lxT},${topCtrlLY} ${topX - templeW * 0.58},${topY} ${topX},${topY}`,
    `C ${topX + templeW * 0.58},${topY} ${rxT},${topCtrlRY} ${rxT},${ryT}`,
    `C ${rxT},${ryT + 8} ${rxC + 0.4},${ryC - 5} ${rxC},${ryC}`,
    `C ${rxC},${ryC + 6.5} ${rJawIn} ${rxJ},${ryJ}`,
    `C ${rJawOut} ${rxCh + 5.8},${ryCh - 0.5} ${rxCh},${ryCh}`,
    `C ${cx + chinDx + chinW * 0.45},${chinMidY} ${cx + chinDx - chinW * 0.45},${chinMidY} ${lxCh},${lyCh}`,
    `C ${lxCh - 5.8},${lyCh - 0.5} ${lJawOut} ${lxJ},${lyJ}`,
    `C ${lJawIn} ${lxC},${lyC + 6.5} ${lxC},${lyC}`,
    `C ${lxC - 0.4},${lyC - 5} ${lxT},${lyT + 8} ${lxT},${lyT} Z`,
  ].join(' ');

  const segTop = `M ${lxT},${lyT} C ${lxT},${topCtrlLY} ${topX - templeW * 0.58},${topY} ${topX},${topY} C ${topX + templeW * 0.58},${topY} ${rxT},${topCtrlRY} ${rxT},${ryT}`;
  const segRight = `M ${rxT},${ryT} C ${rxT},${ryT + 8} ${rxC + 0.4},${ryC - 5} ${rxC},${ryC} C ${rxC},${ryC + 6.5} ${rJawIn} ${rxJ},${ryJ} C ${rJawOut} ${rxCh + 5.8},${ryCh - 0.5} ${rxCh},${ryCh}`;
  const segChin = `M ${rxCh},${ryCh} C ${cx + chinDx + chinW * 0.45},${chinMidY} ${cx + chinDx - chinW * 0.45},${chinMidY} ${lxCh},${lyCh}`;
  const segLeft = `M ${lxCh},${lyCh} C ${lxCh - 5.8},${lyCh - 0.5} ${lJawOut} ${lxJ},${lyJ} C ${lJawIn} ${lxC},${lyC + 6.5} ${lxC},${lyC} C ${lxC - 0.4},${lyC - 5} ${lxT},${lyT + 8} ${lxT},${lyT}`;

  return {
    fullPath,
    segTop,
    segRight,
    segChin,
    segLeft,
    anchors: {
      face_top: [topX, topY] as [number, number],
      face_right: [(rxC + rxJ) * 0.5, (ryC + ryJ) * 0.5] as [number, number],
      face_chin: [cx + chinDx, chinMidY] as [number, number],
      face_left: [(lxC + lxJ) * 0.5, (lyC + lyJ) * 0.5] as [number, number],
    },
  };
}

/** Eye geometry specs scaled proportionally to 320×640 head anchors */
function getEyeSpec(style: string, side: 'left' | 'right') {
  if (style === 'piscando' && side === 'right') {
    return { mode: 'wink' as const };
  }
  if (style === 'fechado') return { mode: 'closed' as const };
  if (style === 'alegre') return { mode: 'happy' as const };
  if (style === 'fechado_feliz') return { mode: 'happy_soft' as const };
  if (style === 'arco') return { mode: 'arch' as const };
  if (style === 'redondo') return { mode: 'button' as const };

  let w = 9.4;
  let topH = 5.4;
  let botH = 3.7;
  let innerY = 0.9;
  let outerY = -0.7;
  let lashThick = 1.7;
  let wingLen = 2.4;
  let wingLift = 1.2;
  let irisR = 4.6;
  let irisY = 0.1;
  let lidDrop = 0;
  let creaseGap = 2.7;
  let lowerLash = 0.55;
  let extraLashes = false;
  let darkSclera = false;

  switch (style) {
    case 'brilhante':
      w = 9.4;
      topH = 4.6;
      botH = 3.2;
      outerY = -0.5;
      lashThick = 1.65;
      wingLen = 1.1;
      wingLift = 0.65;
      irisR = 4.75;
      irisY = -0.25;
      creaseGap = 2.4;
      extraLashes = true;
      break;
    case 'suave':
      w = 9.3;
      topH = 5.6;
      botH = 4.0;
      innerY = 0.7;
      outerY = 0.1;
      lashThick = 1.45;
      wingLen = 1.9;
      wingLift = 0.6;
      irisR = 4.5;
      creaseGap = 2.9;
      break;
    case 'intenso':
      w = 9.7;
      topH = 4.4;
      botH = 3.2;
      innerY = 1.2;
      outerY = -1.2;
      lashThick = 1.85;
      wingLen = 2.2;
      irisR = 4.35;
      irisY = -0.1;
      lidDrop = 0.8;
      creaseGap = 2.2;
      lowerLash = 0.7;
      break;
    case 'encapuzado':
      w = 9.6;
      topH = 3.6;
      botH = 3.3;
      innerY = 0.7;
      outerY = -0.35;
      lashThick = 1.55;
      wingLen = 1.5;
      irisR = 4.0;
      irisY = -0.3;
      lidDrop = 1.3;
      creaseGap = 1.7;
      lowerLash = 0.65;
      break;
    case 'felino':
      w = 10.1;
      topH = 4.9;
      botH = 3.3;
      innerY = 1.6;
      outerY = -2.1;
      lashThick = 2.1;
      wingLen = 3.9;
      wingLift = 2.4;
      irisR = 4.25;
      creaseGap = 2.6;
      extraLashes = true;
      break;
    case 'determinado':
      w = 9.6;
      topH = 4.4;
      botH = 3.4;
      innerY = 1.3;
      outerY = -0.9;
      lashThick = 1.75;
      wingLen = 2.0;
      irisR = 4.15;
      lidDrop = 0.7;
      creaseGap = 2.3;
      lowerLash = 0.68;
      break;
    case 'duro':
      w = 9.9;
      topH = 3.85;
      botH = 2.95;
      innerY = 1.5;
      outerY = -1.5;
      lashThick = 1.9;
      wingLen = 2.9;
      wingLift = 1.6;
      irisR = 3.85;
      lidDrop = 0.95;
      creaseGap = 2.1;
      lowerLash = 0.72;
      break;
    case 'sereno':
      w = 9.5;
      topH = 4.0;
      botH = 3.3;
      innerY = 0.6;
      outerY = 0;
      lashThick = 1.6;
      wingLen = 2.5;
      wingLift = 0.8;
      irisR = 4.2;
      irisY = 0.25;
      lidDrop = 1.05;
      creaseGap = 2.8;
      break;
    case 'sonolento':
      w = 9.4;
      topH = 3.1;
      botH = 3.4;
      innerY = 0.5;
      outerY = 0.7;
      lashThick = 1.5;
      wingLen = 1.6;
      wingLift = 0.12;
      irisR = 4.15;
      irisY = 0.12;
      lidDrop = 1.5;
      creaseGap = 3.0;
      break;
    case 'melancolico':
      w = 9.4;
      topH = 4.9;
      botH = 4.0;
      innerY = -0.25;
      outerY = 1.4;
      lashThick = 1.5;
      wingLen = 1.5;
      wingLift = -0.25;
      irisR = 4.45;
      irisY = 0.3;
      creaseGap = 2.9;
      break;
    case 'meigo':
      w = 9.1;
      topH = 4.5;
      botH = 3.1;
      innerY = 0.55;
      outerY = 0.0;
      lashThick = 1.6;
      wingLen = 0.75;
      wingLift = 0.35;
      irisR = 4.7;
      irisY = -0.2;
      extraLashes = false;
      break;
    case 'cilios':
      w = 9.7;
      topH = 5.7;
      botH = 3.9;
      innerY = 0.9;
      outerY = -1.2;
      lashThick = 2.3;
      wingLen = 4.2;
      wingLift = 2.3;
      irisR = 4.6;
      extraLashes = true;
      lowerLash = 0.72;
      break;
    case 'grande_gacha':
      w = 10.0;
      topH = 7.4;
      botH = 5.1;
      innerY = 0.7;
      outerY = -0.35;
      lashThick = 2.15;
      wingLen = 2.6;
      irisR = 5.6;
      irisY = 0.25;
      extraLashes = true;
      creaseGap = 3.0;
      break;
    case 'estreito':
      w = 10.0;
      topH = 2.9;
      botH = 2.35;
      innerY = 1.05;
      outerY = -1.3;
      lashThick = 1.7;
      wingLen = 3.0;
      wingLift = 1.4;
      irisR = 3.55;
      lidDrop = 1.05;
      creaseGap = 2.4;
      break;
    case 'surpreso':
      w = 9.4;
      topH = 7.0;
      botH = 5.0;
      innerY = 0.5;
      outerY = -0.25;
      lashThick = 1.6;
      wingLen = 1.75;
      irisR = 4.2;
      irisY = 0.12;
      creaseGap = 3.2;
      break;
    case 'vazio':
      w = 9.7;
      topH = 5.1;
      botH = 3.6;
      innerY = 0.95;
      outerY = -1.05;
      lashThick = 1.8;
      wingLen = 2.9;
      irisR = 4.1;
      darkSclera = true;
      break;
    case 'gacha_brilho':
      w = 10.1;
      topH = 7.3;
      botH = 5.2;
      innerY = 0.65;
      outerY = -0.45;
      lashThick = 2.2;
      wingLen = 2.8;
      wingLift = 1.5;
      irisR = 5.55;
      irisY = 0.2;
      extraLashes = true;
      creaseGap = 2.9;
      break;
    case 'gacha_estrela':
      w = 10.3;
      topH = 7.6;
      botH = 5.4;
      innerY = 0.55;
      outerY = -0.75;
      lashThick = 2.35;
      wingLen = 3.2;
      wingLift = 1.9;
      irisR = 5.75;
      irisY = 0.1;
      extraLashes = true;
      creaseGap = 3.1;
      break;
    case 'hetero_brilho':
      w = 9.9;
      topH = 6.9;
      botH = 5.0;
      innerY = 0.8;
      outerY = -0.85;
      lashThick = 2.1;
      wingLen = 3.0;
      wingLift = 1.65;
      irisR = 5.35;
      irisY = 0.15;
      extraLashes = true;
      creaseGap = 2.75;
      break;
    case 'anime_foco':
      w = 9.9;
      topH = 4.6;
      botH = 3.3;
      innerY = 1.4;
      outerY = -1.35;
      lashThick = 2.05;
      wingLen = 3.2;
      wingLift = 1.7;
      irisR = 4.35;
      lidDrop = 0.65;
      creaseGap = 2.2;
      lowerLash = 0.72;
      break;
    case 'picrew_doce':
      w = 9.2;
      topH = 4.35;
      botH = 3.0;
      innerY = 0.8;
      outerY = -0.65;
      lashThick = 1.75;
      wingLen = 0.55;
      wingLift = 0.35;
      irisR = 4.7;
      irisY = -0.35;
      creaseGap = 2.3;
      lowerLash = 0.9;
      extraLashes = false;
      break;
    case 'olho_clinico':
      w = 9.5;
      topH = 4.2;
      botH = 3.4;
      innerY = 0.9;
      outerY = -0.5;
      lashThick = 1.5;
      wingLen = 1.7;
      irisR = 3.7;
      lidDrop = 0.65;
      creaseGap = 2.4;
      break;
    case 'semicerrado':
      w = 9.8;
      topH = 3.25;
      botH = 3.2;
      innerY = 0.75;
      outerY = 0.25;
      lashThick = 1.65;
      wingLen = 2.1;
      wingLift = 0.35;
      irisR = 4.1;
      lidDrop = 1.45;
      creaseGap = 2.6;
      break;
    case 'realista':
      w = 9.2;
      topH = 4.25;
      botH = 3.05;
      innerY = 0.7;
      outerY = -0.35;
      lashThick = 1.6;
      wingLen = 1.05;
      wingLift = 0.45;
      irisR = 4.0;
      irisY = -0.1;
      creaseGap = 2.4;
      lowerLash = 0.92;
      break;
    case 'piscando':
    default:
      break;
  }

  // Stylize proportions into expressive, punchy indie/Picrew eye shapes matching busto_com_cabelo.png & olhos_sheet_1.png
  return {
    mode: 'open' as const,
    w: +(w * 1.06).toFixed(2),
    topH: +(topH * 1.62).toFixed(2),
    botH: +(botH * 1.54).toFixed(2),
    innerY: +(innerY * 0.8).toFixed(2),
    outerY: +(outerY * 0.9).toFixed(2),
    lashThick: +(lashThick * 1.75).toFixed(2),
    wingLen: +(wingLen * 0.95).toFixed(2),
    wingLift: +(wingLift * 0.95).toFixed(2),
    irisR: +(irisR * 1.64).toFixed(2),
    irisY: +(irisY + 0.15).toFixed(2),
    lidDrop: +(lidDrop * 0.85).toFixed(2),
    creaseGap: +(creaseGap * 1.1).toFixed(2),
    lowerLash: Math.min(0.26, lowerLash * 0.36),
    extraLashes,
    darkSclera,
  };
}

/**
 * Stylized cartoon / cel-shaded avatar renderer with crisp uniform line-art (1.75px baseline),
 * clean cel shading (zero blurry spots on skin), and unified 5.6-head anatomy
 * across bust (`32 16 256 256`) and full-body (`0 0 320 640`).
 */
export function AvatarSvg({
  config: rawConfig,
  name,
  transparent = false,
  className,
  svgRef,
  sculptInteractive,
  poseInteractive,
  accessoryInteractive,
  extraPartInteractive,
  cropMode = 'bust',
  viewBoxOverride,
  gachaEditInteractive,
  gachaPoseInteractive,
  gachaAnimFrame,
}: AvatarSvgProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = normalizeAvatarConfig(rawConfig);
  if (c.gachaNebula) {
    return (
      <GachaNebulaSvg
        config={c}
        name={name}
        transparent={transparent}
        className={className}
        svgRef={svgRef}
        cropMode={cropMode}
        viewBoxOverride={viewBoxOverride}
        editInteractive={gachaEditInteractive}
        poseInteractive={gachaPoseInteractive}
        animFrame={gachaAnimFrame}
      />
    );
  }
  const rigPose = normalizeRigPose(c.rigPose);

  const shadowScale = computeShadowScale(c.shadowIntensity);
  const isHq = shadowScale >= 1.5;
  const sw = computeLineStrokeWidth(c.outlineWidth);

  const skin = deriveSkinRamp(c.skinColor, c.skinShadeColor, c.outlineColor);
  const hairMode = c.hairColorMode || (c.hairUseGradient ? 'ombre' : 'solido');
  const hairSecColor = c.hairSecondaryColor || c.hairTipColor || c.hairColor;
  const hair = deriveHairRamp(
    c.hairColor,
    hairMode === 'ombre' || c.hairUseGradient ? hairSecColor : c.hairColor,
    c.outlineColor
  );
  const outfit = deriveMaterialRamp(c.outfitColor, c.outlineColor);
  const accent = deriveMaterialRamp(c.outfitAccent, c.outlineColor);
  const collar = deriveMaterialRamp(c.collarColor, c.outlineColor);
  const beard = deriveHairRamp(c.facialHairColor || c.hairColor, undefined, c.outlineColor);

  const leftIris = deriveIrisRamp(c.eyeColorLeft);
  const rightIris = deriveIrisRamp(c.heterochromia ? c.eyeColorRight : c.eyeColorLeft);

  const light = getLightVector(c.lightDir || 'esquerda');
  const rimEnabled = c.rimLight !== false;
  const rimColor = c.rimLightColor || '#7dd3fc';
  const rimOpacity = rimEnabled ? clamp(c.rimLightIntensity ?? 0.55, 0, 1) : 0;

  const jawW = c.jawWidth ?? 0;
  const faceL = c.faceLength ?? 0;
  const faceGeo = buildFaceGeometry(c.faceShape, jawW, faceL, {
    top: c.sculptOffsets?.face_top,
    left: c.sculptOffsets?.face_left,
    right: c.sculptOffsets?.face_right,
    chin: c.sculptOffsets?.face_chin,
  });
  const facePath = faceGeo.fullPath;

  const zoom = clamp(c.zoom ?? 1, 0.85, 1.45);
  const camY = clamp(c.offsetY ?? 0, -36, 36) * 0.62;
  const flipX = Boolean(c.flipX);

  const cx = AVATAR_ANCHORS.cx;

  const poseMeta = (() => {
    switch (c.pose) {
      case 'inclinado_esq':
        return { body: `rotate(-4 ${cx} ${AVATAR_ANCHORS.bodyPivotY})`, headTilt: -5, headY: 0, headX: -1.5 };
      case 'inclinado_dir':
        return { body: `rotate(4 ${cx} ${AVATAR_ANCHORS.bodyPivotY})`, headTilt: 5, headY: 0, headX: 1.5 };
      case 'heroico':
        return { body: 'translate(0 -4) scale(1.02)', headTilt: -2, headY: -2.5, headX: 0 };
      case 'timido':
        return { body: `translate(0 4) rotate(-2 ${cx} 180)`, headTilt: -4.5, headY: 3, headX: -1.2 };
      case 'pensativo':
        return { body: `translate(2 2.5) rotate(2.5 ${cx} 175)`, headTilt: 4.5, headY: 1.5, headX: 1.2 };
      case 'aceno':
        return { body: `translate(-2 -1.5) rotate(-2 ${cx} 185)`, headTilt: 3, headY: -0.8, headX: -0.8 };
      case 'mistico':
        return { body: 'translate(0 -6)', headTilt: -2, headY: -2, headX: 0 };
      case 'altivo':
        return { body: `translate(0 -3) rotate(1.5 ${cx} 190)`, headTilt: -3.5, headY: -3, headX: 0.8 };
      case 'espreita':
        return { body: 'translate(0 5.5) scale(1.03)', headTilt: 2.5, headY: 4.5, headX: 0 };
      case 'neutro':
      default:
        return { body: '', headTilt: 0, headY: 0, headX: 0 };
    }
  })();

  // Rigid anatomical facial landmarks derived from AVATAR_ANCHORS
  const eyeY = AVATAR_ANCHORS.eyeY + (c.eyeOffsetY ?? 0) * 0.6;
  const eyeLx = cx - AVATAR_ANCHORS.eyeHalfSpan - (c.eyeSpacing ?? 0) * 0.35;
  const eyeRx = cx + AVATAR_ANCHORS.eyeHalfSpan + (c.eyeSpacing ?? 0) * 0.35;
  const eyeScale = clamp(c.eyeScale ?? 1, 0.72, 1.32);
  const eyeTilt = clamp(c.eyeTilt ?? 0, -14, 14);

  const gazeShift = (() => {
    switch (c.eyeGaze) {
      case 'esquerda':
        return { x: -1.9, y: 0 };
      case 'direita':
        return { x: 1.9, y: 0 };
      case 'cima':
        return { x: 0, y: -1.3 };
      case 'baixo':
        return { x: 0, y: 1.3 };
      case 'centro':
      default:
        return { x: 0, y: 0 };
    }
  })();

  const browY = AVATAR_ANCHORS.browY + (c.eyebrowOffsetY ?? 0) * 0.58;
  const browScale = clamp(c.eyebrowScale ?? 1, 0.72, 1.32);
  const browTilt = clamp(c.eyebrowTilt ?? 0, -14, 14);
  const noseY = AVATAR_ANCHORS.noseY + (c.noseOffsetY ?? 0) * 0.58;
  const noseScale = clamp(c.noseScale ?? 1, 0.72, 1.32);
  const mouthY = AVATAR_ANCHORS.mouthY + (c.mouthOffsetY ?? 0) * 0.58 + faceL * 0.16;
  const mouthScale = clamp(c.mouthScale ?? 1, 0.72, 1.35);
  const mouthTilt = clamp(c.mouthTilt ?? 0, -14, 14);

  const accOffsetY = clamp(c.accessoryOffsetY ?? 0, -24, 24) * 0.6;
  const accScale = clamp(c.accessoryScale ?? 1, 0.72, 1.32);
  const accTilt = clamp(c.accessoryTilt ?? 0, -16, 16);
  const fineAccXf =
    accOffsetY !== 0 || accScale !== 1 || accTilt !== 0
      ? `translate(${cx}, ${104 + accOffsetY}) rotate(${accTilt}) scale(${accScale}) translate(-${cx}, -104)`
      : undefined;

  const lipIntensity = clamp(c.lipIntensity ?? 0.5, 0, 1);
  const lipMid = mixHex(skin.naturalLip, c.mouthColor || '#a65352', lipIntensity);
  const lipUpper = shiftColor(lipMid, -4, 6, -12);
  const lipLower = shiftColor(lipMid, 4, -2, 6);
  const lipGloss = mixHex(lipLower, '#ffffff', 0.58);
  const lipLine = mixHex(skin.ink, shiftColor(lipMid, -6, 8, -28), 0.6);

  const chinBottomY =
    (c.faceShape === 'alongado'
      ? 144
      : c.faceShape === 'angular'
        ? 141
        : c.faceShape === 'redondo'
          ? 137
          : c.faceShape === 'chibi'
            ? 136
            : 138) +
    faceL * 0.62;

  const hidden = c.hiddenParts || {};

  const isCircleFrame = !hidden.frame && (c.frame === 'circular' || c.frame === 'moldura_rpg');

  // Compensate stroke thickness inside scaled head submodule space
  const headSubSw = sw / 0.585;

  const hideHairByHeadgear =
    !hidden.headgear &&
    c.headgear !== 'nenhum' &&
    (c.hideHairUnderHeadgear === 'esconder' ||
      (c.hideHairUnderHeadgear !== 'mostrar' && FULL_COVERAGE_HEADGEAR.has(c.headgear)));
  const hairCtx: HairRenderCtx = {
    c: {
      ...(hidden.hair_streak ? { ...c, hairStreak: 'nenhum' } : c),
      ...(hideHairByHeadgear ? { hairBack: 'nenhum', hairFront: 'nenhum', hairSide: 'nenhum', hairTop: 'nenhum', hairAhoge: 'nenhum' } : {}),
    },
    uid,
    hair,
    skin,
    sw: headSubSw,
    rimSide: light.rimSide,
    rimColor,
    rimOpacity,
    isHq,
    shadowScale,
  };

  const outfitCtx: OutfitRenderCtx = {
    c: {
      ...c,
      outfit: hidden.outfit ? 'nenhum' : c.outfit,
      collar: hidden.collar ? 'nenhum' : c.collar,
      necklace: hidden.necklace ? 'nenhum' : c.necklace,
    },
    uid,
    skin,
    outfit,
    accent,
    collar,
    sw,
    rimSide: light.rimSide,
    rimColor,
    rimOpacity,
    isHq,
    shadowScale,
    hidden,
  };

  const accCtx: AccRenderCtx = {
    c,
    uid,
    sw,
    name,
    cropMode,
  };

  const headAccCtx: AccRenderCtx = {
    c,
    uid,
    sw: headSubSw,
    name,
  };

  const hybridCtx: HybridRenderCtx = {
    cfg: c,
    uid,
    skin,
    hair,
    sw,
  };

  // --- Side Ears (attached at x=125/195, lobes around x=120.5/199.5, y=122 to align with renderEarrings) ---
  const renderSideEars = (onlySide?: 'left' | 'right', overrideStyle?: string) => {
    const e = overrideStyle ?? c.ears;
    if (
      e === 'oculto' ||
      e === 'gato' ||
      e === 'lince' ||
      e === 'lobo' ||
      e === 'raposa' ||
      e === 'coelho' ||
      e === 'coelho_caido' ||
      e === 'aquatico' ||
      e === 'emplumado'
    ) {
      return null;
    }

    const renderHalf = (mirror: boolean) => (
      <g transform={mirror ? 'translate(320,0) scale(-1,1)' : undefined}>
        {e === 'humano' && (
          <g>
            <path
              d="M123.5,91 C115.5,88.5 111.5,95 112.8,104.5 C114,113.5 117.5,118.5 122,117.5 C124,117 124.8,114 125.2,111 Z"
              fill={skin.base}
              stroke={skin.ink}
              strokeWidth={sw}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M122.2,95 C117.8,94.5 115.6,98.8 116.8,105.5 C117.8,110.5 120.2,113 122.8,112.5 Z"
              fill={skin.innerEar}
              opacity="0.48"
              stroke="none"
            />
            <path
              d="M121.6,98.5 C118.4,98.2 117.2,102 118.4,106.8"
              fill="none"
              stroke={skin.ink}
              strokeWidth={Math.max(1.0, sw * 0.56)}
              strokeLinecap="round"
              opacity="0.58"
            />
          </g>
        )}
        {e === 'elfo' && (
          <g>
            <path
              d="M126,102.5 C118,100 107,93 101,88 C105,100 110,111 115.5,120 C118.5,124 123,125.5 126,122 Z"
              fill={skin.base}
              stroke={skin.ink}
              strokeWidth={sw * 0.9}
              strokeLinejoin="round"
            />
            <path
              d="M124,106 C116.5,103.5 109.5,98 105.5,93 C109.5,102 113,111.5 118,117.5 C120.5,120 123,120.5 125,118 Z"
              fill={skin.innerEar}
              opacity="0.68"
            />
            <path
              d="M124,109 C118,106 112.5,101.5 108.5,97"
              fill="none"
              stroke={skin.deepAO}
              strokeWidth={Math.max(0.7, sw * 0.48)}
              strokeLinecap="round"
              opacity="0.58"
            />
          </g>
        )}
        {e === 'elfo_longo' && (
          <g>
            <path
              d="M126,102.5 C114,99 99,88 89,80 C96,96 106,111 114,121 C118,125 123,125.5 126,122 Z"
              fill={skin.base}
              stroke={skin.ink}
              strokeWidth={sw * 0.9}
              strokeLinejoin="round"
            />
            <path
              d="M124,106 C114,103 102,94 94.5,86 C101,99 109,111.5 116.5,118 C119.5,120.5 123,121 125,118.5 Z"
              fill={skin.innerEar}
              opacity="0.65"
            />
          </g>
        )}
        {e === 'caido' && (
          <g>
            <path
              d="M126,103 C113,103 100,108 90,115 C100,121 110,124 119,125 C122.5,125.5 125.5,124 126.5,120.5 Z"
              fill={skin.base}
              stroke={skin.ink}
              strokeWidth={sw * 0.9}
              strokeLinejoin="round"
            />
            <path
              d="M123.5,107 C113,108 102,111.5 95,116 C103.5,119.5 112,121.5 120,121.5 Z"
              fill={skin.innerEar}
              opacity="0.68"
            />
          </g>
        )}
        {e === 'morcego' && (
          <g>
            <path
              d="M126,101 C116.5,93.5 106,85 100,78 C101,91 103.5,101 107,108 L103,112 C107,119 114,125 123.5,125.5 L127,120 Z"
              fill={skin.midShade}
              stroke={skin.ink}
              strokeWidth={sw * 0.9}
              strokeLinejoin="round"
            />
            <path
              d="M123.5,104.5 C115.5,98 108,91.5 104,85 C106,99 111,113 120,120 Z"
              fill={skin.innerEar}
              opacity="0.82"
            />
          </g>
        )}
        {e === 'draconico' && (
          <g>
            <path
              d="M126,102 L103,87.5 L109,101 L98.5,103.5 L108,113 L102,119 L117.5,125 L126,121 Z"
              fill={skin.base}
              stroke={skin.ink}
              strokeWidth={sw * 0.88}
              strokeLinejoin="round"
            />
            <path
              d="M124,105.5 L108.5,94.5 L112.5,103.5 L105,106 L112.5,113 L120,120 Z"
              fill={skin.innerEar}
              opacity="0.72"
            />
          </g>
        )}
        {e === 'cibernetico' && (
          <g>
            <path
              d="M126.5,99.5 L117,102 L113,113 L116.5,124 L125.5,125.5 Z"
              fill="#262e3d"
              stroke="#0f131c"
              strokeWidth={sw * 0.9}
              strokeLinejoin="round"
            />
            <polygon points="124,103.5 118,105.5 116,113 119,120.5 124,121.8" fill="#3a4559" />
            <path
              d="M117.8,108 L117.8,117.5"
              stroke={rimColor}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.9"
            />
            <circle cx="121.2" cy="113" r="1.4" fill={rimColor} opacity="0.85" />
          </g>
        )}
      </g>
    );

    if (onlySide === 'left') return renderHalf(false);
    if (onlySide === 'right') return renderHalf(true);
    return (
      <g>
        {renderHalf(false)}
        {renderHalf(true)}
      </g>
    );
  };

  // --- Warm Illustrated Face Shading & Soft Airbrushed Picrew Blush ---
  const renderFaceShading = () => {
    const shOpacity = clamp((isHq ? 0.3 : 0.16) * shadowScale, 0, 0.72);
    const sssOpacity = clamp((isHq ? 0.14 : 0.08) * shadowScale, 0, 0.36);
    const jawAoOp = clamp(0.14 * shadowScale, 0, 0.5);
    const isLeftKey = light.x < 0;
    const isRightKey = light.x > 0;
    const isTopKey = c.lightDir === 'topo';
    const isBottomKey = c.lightDir === 'baixo';
    const blushBaseOp = clamp((c.blushIntensity ?? 0) * 1.12, 0, 0.92);

    return (
      <g clipPath={`url(#faceClip_${uid})`} pointerEvents="none">
        {/* Soft lateral directional cel-shading band */}
        {isLeftKey && shadowScale > 0.05 && (
          <>
            <path
              d="M181,48 C190,74 191,108 183,132 C176,144 164,151 151,158 L205,158 L205,48 Z"
              fill={skin.sss}
              opacity={sssOpacity}
            />
            <path
              d="M185,48 C193,74 194,108 186,133 C180,145 169,151 157,158 L206,158 L206,48 Z"
              fill={skin.midShade}
              opacity={shOpacity}
            />
          </>
        )}
        {isRightKey && shadowScale > 0.05 && (
          <>
            <path
              d="M139,48 C130,74 129,108 137,132 C144,144 156,151 169,158 L115,158 L115,48 Z"
              fill={skin.sss}
              opacity={sssOpacity}
            />
            <path
              d="M135,48 C127,74 126,108 134,133 C140,145 151,151 163,158 L114,158 L114,48 Z"
              fill={skin.midShade}
              opacity={shOpacity}
            />
          </>
        )}
        {isTopKey && shadowScale > 0.05 && (
          <path
            d="M114,127 Q160,139 206,127 L206,160 L114,160 Z"
            fill={skin.midShade}
            opacity={shOpacity * 0.65}
          />
        )}
        {isBottomKey && shadowScale > 0.05 && (
          <path
            d="M114,46 L206,46 L206,99 Q160,87 114,99 Z"
            fill={skin.deepAO}
            opacity={shOpacity * 0.7}
          />
        )}

        {/* Forehead glossy highlight only in HQ style */}
        {isHq && !isBottomKey && shadowScale > 0.05 && (
          <ellipse
            cx={isLeftKey ? 152 : isRightKey ? 168 : 160}
            cy="81"
            rx="14"
            ry="5"
            fill={skin.highlight}
            opacity={clamp(0.2 * shadowScale, 0, 0.3)}
          />
        )}

        {/* Subtle lower-jaw ambient occlusion rim */}
        <path
          d={`M125,${chinBottomY - 5} Q160,${chinBottomY + 4.5} 195,${chinBottomY - 5} L195,${chinBottomY + 10} L125,${chinBottomY + 10} Z`}
          fill={skin.deepAO}
          opacity={jawAoOp}
        />

        {/* Soft airbrushed radial coral-peach cheek & nose-bridge blush (Maddel_art signature) */}
        {(c.blushIntensity ?? 0) > 0 && (
          <g opacity={blushBaseOp}>
            <ellipse
              cx={eyeLx - 1.5}
              cy={eyeY + 12}
              rx="15"
              ry="8.8"
              fill={`url(#blushRadial_${uid})`}
            />
            <ellipse
              cx={eyeRx + 1.5}
              cy={eyeY + 12}
              rx="15"
              ry="8.8"
              fill={`url(#blushRadial_${uid})`}
            />
          </g>
        )}

        {/* Soft diffused nose-bridge warmth when faceDetail === 'rubor_nariz' */}
        {c.faceDetail === 'rubor_nariz' && (
          <ellipse
            cx={cx}
            cy={noseY - 4}
            rx="15.5"
            ry="7.5"
            fill={`url(#blushRadial_${uid})`}
            opacity={clamp(Math.max(0.62, blushBaseOp * 0.95), 0.5, 0.92)}
          />
        )}

        {/* Vitiligo organic patches (4 customizable patterns) */}
        {!hidden.face_mark && (c.faceMark === 'vitiligo' || c.faceMark === 'vitiligo_suave' || c.faceMark === 'vitiligo_rosto' || c.faceMark === 'vitiligo_corpo') && (
          <g fill={shiftColor(c.skinColor, 4, -18, 22)} opacity={c.faceMark === 'vitiligo_suave' ? 0.52 : 0.78}>
            {(c.faceMark === 'vitiligo' || c.faceMark === 'vitiligo_corpo') && (
              <>
                <path d={`M${eyeLx - 12},${eyeY - 8} C${eyeLx - 1},${eyeY - 12} ${eyeLx + 9},${eyeY - 4} ${eyeLx + 5.5},${eyeY + 7} C${eyeLx - 1},${eyeY + 11} ${eyeLx - 13},${eyeY + 8} ${eyeLx - 12},${eyeY - 8} Z`} />
                <path d={`M169,${mouthY - 1} C179,${mouthY - 4.5} 189,${mouthY + 3.5} 184,${mouthY + 15} C175,${mouthY + 19} 165,${mouthY + 12} 169,${mouthY - 1} Z`} />
                <ellipse cx="149" cy={chinBottomY - 6} rx="7" ry="4" />
              </>
            )}
            {c.faceMark === 'vitiligo_suave' && (
              <>
                <path d={`M${eyeRx - 6},${eyeY - 5} C${eyeRx + 4},${eyeY - 9} ${eyeRx + 12},${eyeY} ${eyeRx + 8},${eyeY + 9} C${eyeRx + 1},${eyeY + 12} ${eyeRx - 7},${eyeY + 6} ${eyeRx - 6},${eyeY - 5} Z`} />
                <ellipse cx="152" cy={mouthY + 8} rx="5.5" ry="3.2" />
              </>
            )}
            {c.faceMark === 'vitiligo_rosto' && (
              <>
                <path d={`M136,78 C154,70 166,80 162,98 C152,108 134,104 136,78 Z`} />
                <path d={`M${eyeRx - 2},${eyeY + 12} C${eyeRx + 14},${eyeY + 8} ${eyeRx + 18},${eyeY + 24} ${eyeRx + 6},${eyeY + 32} C${eyeRx - 4},${eyeY + 28} ${eyeRx - 8},${eyeY + 18} ${eyeRx - 2},${eyeY + 12} Z`} />
              </>
            )}
          </g>
        )}

        {/* Crisp hair bangs cast shadow mapped onto head */}
        {!hidden.hair_front && (
          <g transform={HEAD_SUBMODULE_XF}>{renderBangsShadow(hairCtx)}</g>
        )}

        {/* Crisp inner rim light along shadow jawline */}
        {rimOpacity > 0 && (
          <g fill="none" stroke={rimColor} strokeLinecap="round">
            {light.rimSide >= 0 && (
              <path
                d={`M194,91 C195,108 192,125 184,137 C178,145 170,149 162,${chinBottomY}`}
                strokeWidth={isHq ? 2.4 : 1.9}
                opacity={rimOpacity * (light.rimSide === 0 ? 0.42 : 0.72)}
              />
            )}
            {light.rimSide <= 0 && (
              <path
                d={`M126,91 C125,108 128,125 136,137 C142,145 150,149 158,${chinBottomY}`}
                strokeWidth={isHq ? 2.4 : 1.9}
                opacity={rimOpacity * (light.rimSide === 0 ? 0.42 : 0.72)}
              />
            )}
          </g>
        )}
      </g>
    );
  };

  // --- Age & Expression Lines ---
  const renderAgeDetails = () => {
    const age = c.ageDetail || 'nenhum';
    if (age === 'nenhum') return null;
    const lineCol = skin.deepAO;
    return (
      <g pointerEvents="none" fill="none" strokeLinecap="round">
        {age === 'jovem' && (
          <path
            d={`M158,${noseY + 3} Q160,${noseY + 7} 158,${mouthY - 3.5} M162,${noseY + 3} Q160,${noseY + 7} 162,${mouthY - 3.5}`}
            stroke={skin.midShade}
            strokeWidth="0.7"
            opacity="0.34"
          />
        )}
        {(age === 'olheiras' || age === 'veterano') && (
          <>
            <path
              d={`M${eyeLx - 8},${eyeY + 4} Q${eyeLx},${eyeY + 9} ${eyeLx + 7.5},${eyeY + 5}`}
              fill={mixHex(skin.deepAO, '#4c3f6e', 0.35)}
              opacity="0.28"
              stroke="none"
            />
            <path
              d={`M${eyeRx - 7.5},${eyeY + 5} Q${eyeRx},${eyeY + 9} ${eyeRx + 8},${eyeY + 4}`}
              fill={mixHex(skin.deepAO, '#4c3f6e', 0.35)}
              opacity="0.28"
              stroke="none"
            />
            <path
              d={`M${eyeLx - 6},${eyeY + 6} Q${eyeLx + 0.5},${eyeY + 8.5} ${eyeLx + 6.5},${eyeY + 5.5}`}
              stroke={lineCol}
              strokeWidth="0.8"
              opacity="0.45"
            />
            <path
              d={`M${eyeRx - 6.5},${eyeY + 5.5} Q${eyeRx - 0.5},${eyeY + 8.5} ${eyeRx + 6},${eyeY + 6}`}
              stroke={lineCol}
              strokeWidth="0.8"
              opacity="0.45"
            />
          </>
        )}
        {(age === 'sulco_suave' || age === 'maduro' || age === 'veterano') && (
          <>
            <path
              d={`M151,${noseY + 2.5} Q147,${mouthY - 3} 146,${mouthY + 2.5}`}
              stroke={lineCol}
              strokeWidth={age === 'sulco_suave' ? 0.7 : 0.88}
              opacity={age === 'sulco_suave' ? 0.28 : 0.42}
            />
            <path
              d={`M169,${noseY + 2.5} Q173,${mouthY - 3} 174,${mouthY + 2.5}`}
              stroke={lineCol}
              strokeWidth={age === 'sulco_suave' ? 0.7 : 0.88}
              opacity={age === 'sulco_suave' ? 0.28 : 0.42}
            />
          </>
        )}
        {(age === 'maduro' || age === 'veterano') && (
          <>
            <path
              d={`M${eyeLx - 10},${eyeY - 0.5} L${eyeLx - 13.5},${eyeY - 1.8} M${eyeLx - 10},${eyeY + 1.2} L${eyeLx - 13},${eyeY + 2.4}`}
              stroke={lineCol}
              strokeWidth="0.7"
              opacity="0.38"
            />
            <path
              d={`M${eyeRx + 10},${eyeY - 0.5} L${eyeRx + 13.5},${eyeY - 1.8} M${eyeRx + 10},${eyeY + 1.2} L${eyeRx + 13},${eyeY + 2.4}`}
              stroke={lineCol}
              strokeWidth="0.7"
              opacity="0.38"
            />
            <path
              d={`M157.5,${browY - 1} L158,${browY + 3.5} M162.5,${browY - 1} L162,${browY + 3.5}`}
              stroke={lineCol}
              strokeWidth="0.72"
              opacity="0.36"
            />
          </>
        )}
        {age === 'veterano' && (
          <>
            <path
              d="M145,80 Q160,78 175,80 M148,84 Q160,82.5 172,84"
              stroke={lineCol}
              strokeWidth="0.72"
              opacity="0.34"
            />
            <path
              d="M132,124 Q137,129 140,134 M188,124 Q183,129 180,134"
              stroke={lineCol}
              strokeWidth="0.75"
              opacity="0.32"
            />
          </>
        )}
      </g>
    );
  };

  // --- Makeup Layer (crisp vector shapes, zero face blur smudges) ---
  const renderMakeup = (overrideStyle?: string, overrideColor?: string) => {
    const mk = overrideStyle ?? (c.makeup || 'nenhum');
    if (mk === 'nenhum') return null;
    const col = overrideColor || c.makeupColor || '#241b24';
    const op = clamp(c.makeupIntensity ?? 0.5, 0.1, 1);

    switch (mk) {
      case 'delineado':
        return (
          <g fill={col} opacity={op * 0.85}>
            <path d={`M${eyeLx - 9},${eyeY - 1.2} L${eyeLx - 14.5},${eyeY - 4} L${eyeLx - 8},${eyeY - 3} Z`} />
            <path d={`M${eyeRx + 9},${eyeY - 1.2} L${eyeRx + 14.5},${eyeY - 4} L${eyeRx + 8},${eyeY - 3} Z`} />
          </g>
        );
      case 'esfumado':
        return (
          <g fill={col} opacity={op * 0.34}>
            <ellipse cx={eyeLx - 1} cy={eyeY - 2.2} rx="11.5" ry="6.2" />
            <ellipse cx={eyeRx + 1} cy={eyeY - 2.2} rx="11.5" ry="6.2" />
            <ellipse cx={eyeLx} cy={eyeY + 3.5} rx="8.5" ry="2.8" opacity="0.65" />
            <ellipse cx={eyeRx} cy={eyeY + 3.5} rx="8.5" ry="2.8" opacity="0.65" />
          </g>
        );
      case 'sombra_suave':
        return (
          <g fill={col} opacity={op * 0.3}>
            <ellipse cx={eyeLx - 0.5} cy={eyeY - 3.4} rx="10.5" ry="4.8" />
            <ellipse cx={eyeRx + 0.5} cy={eyeY - 3.4} rx="10.5" ry="4.8" />
          </g>
        );
      case 'sombra_dourada':
        return (
          <g>
            <g fill={col} opacity={op * 0.34}>
              <ellipse cx={eyeLx - 1} cy={eyeY - 3.4} rx="10.5" ry="4.8" />
              <ellipse cx={eyeRx + 1} cy={eyeY - 3.4} rx="10.5" ry="4.8" />
            </g>
            <g fill="#fff9db" opacity={op * 0.85}>
              <circle cx={eyeLx + 8} cy={eyeY + 0.6} r="1.1" />
              <circle cx={eyeRx - 8} cy={eyeY + 0.6} r="1.1" />
              <circle cx={eyeLx - 2.2} cy={eyeY - 5.8} r="0.75" />
              <circle cx={eyeRx + 2.2} cy={eyeY - 5.8} r="0.75" />
            </g>
          </g>
        );
      case 'gotico':
        return (
          <g opacity={op * 0.8}>
            <g fill={col} opacity="0.38">
              <ellipse cx={eyeLx - 1} cy={eyeY - 1} rx="12" ry="7.2" />
              <ellipse cx={eyeRx + 1} cy={eyeY - 1} rx="12" ry="7.2" />
            </g>
            <path
              d={`M${eyeLx - 9},${eyeY - 1.2} L${eyeLx - 15.5},${eyeY - 4.8} L${eyeLx - 7.5},${eyeY - 3.5} Z M${eyeRx + 9},${eyeY - 1.2} L${eyeRx + 15.5},${eyeY - 4.8} L${eyeRx + 7.5},${eyeY - 3.5} Z`}
              fill={col}
            />
            <path
              d={`M${eyeLx - 0.5},${eyeY + 5.8} L${eyeLx - 0.5},${eyeY + 9.2} M${eyeRx + 0.5},${eyeY + 5.8} L${eyeRx + 0.5},${eyeY + 9.2}`}
              stroke={col}
              strokeWidth="1.0"
              strokeLinecap="round"
            />
          </g>
        );
      case 'glitter':
        return (
          <g fill={col} opacity={op * 0.88}>
            {[
              [eyeLx - 9, eyeY + 7, 1.0], [eyeLx - 5.5, eyeY + 9.5, 0.75], [eyeLx - 11.5, eyeY + 10, 0.65],
              [eyeLx - 2.2, eyeY + 8.2, 0.85], [eyeLx - 8, eyeY - 6.5, 0.7],
              [eyeRx + 9, eyeY + 7, 1.0], [eyeRx + 5.5, eyeY + 9.5, 0.75], [eyeRx + 11.5, eyeY + 10, 0.65],
              [eyeRx + 2.2, eyeY + 8.2, 0.85], [eyeRx + 8, eyeY - 6.5, 0.7],
              [158.8, noseY - 0.5, 0.75], [161.8, noseY + 0.6, 0.65],
            ].map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} />
            ))}
          </g>
        );
      case 'pintura_guerra':
        return (
          <g fill={col} opacity={op * 0.78} clipPath={`url(#faceClip_${uid})`}>
            <path d={`M123,${eyeY + 7} Q139,${eyeY + 9.2} 152,${eyeY + 7} L151,${eyeY + 12} Q138,${eyeY + 13.8} 124,${eyeY + 11.5} Z`} />
            <path d={`M197,${eyeY + 7} Q181,${eyeY + 9.2} 168,${eyeY + 7} L169,${eyeY + 12} Q182,${eyeY + 13.8} 196,${eyeY + 11.5} Z`} />
            <path d={`M153,${noseY - 6} L167,${noseY - 6} L166,${noseY - 2.4} L154,${noseY - 2.4} Z`} opacity="0.85" />
          </g>
        );
      case 'tribal':
        return (
          <g stroke={col} fill="none" strokeWidth="1.35" strokeLinecap="round" opacity={op * 0.82}>
            <path d={`M${eyeLx - 14},${eyeY + 5.8} L${eyeLx - 5.8},${eyeY + 9.2} L${eyeLx - 10.5},${eyeY + 12.8}`} />
            <path d={`M${eyeRx + 14},${eyeY + 5.8} L${eyeRx + 5.8},${eyeY + 9.2} L${eyeRx + 10.5},${eyeY + 12.8}`} />
            <path d={`M160,${browY - 8} L157,${browY - 3.5} L160,${browY + 0.6} L163,${browY - 3.5} Z`} fill={col} stroke="none" />
            <path d={`M160,${mouthY + 5.8} L160,${chinBottomY - 3.5}`} strokeWidth="1.5" />
          </g>
        );
      case 'teatral':
        return (
          <g fill={col} opacity={op * 0.78}>
            <polygon points={`${eyeLx},${eyeY - 12.8} ${eyeLx - 3.4},${eyeY - 5.2} ${eyeLx + 3.4},${eyeY - 5.2}`} />
            <polygon points={`${eyeLx},${eyeY + 13.8} ${eyeLx - 2.9},${eyeY + 5.2} ${eyeLx + 2.9},${eyeY + 5.2}`} />
            <polygon points={`${eyeRx},${eyeY - 12.8} ${eyeRx - 3.4},${eyeY - 5.2} ${eyeRx + 3.4},${eyeY - 5.2}`} />
            <polygon points={`${eyeRx},${eyeY + 13.8} ${eyeRx - 2.9},${eyeY + 5.2} ${eyeRx + 2.9},${eyeY + 5.2}`} />
          </g>
        );
      case 'lagrima_dourada':
        return (
          <g fill={col} opacity={op * 0.9}>
            <path d={`M${eyeLx},${eyeY + 4.6} C${eyeLx - 1.2},${eyeY + 10.5} ${eyeLx - 1.8},${eyeY + 15} ${eyeLx},${eyeY + 16.2} C${eyeLx + 1.8},${eyeY + 15} ${eyeLx + 1.2},${eyeY + 10.5} ${eyeLx},${eyeY + 4.6} Z`} />
            <path d={`M${eyeRx},${eyeY + 4.6} C${eyeRx - 1.2},${eyeY + 10.5} ${eyeRx - 1.8},${eyeY + 15} ${eyeRx},${eyeY + 16.2} C${eyeRx + 1.8},${eyeY + 15} ${eyeRx + 1.2},${eyeY + 10.5} ${eyeRx},${eyeY + 4.6} Z`} />
            <circle cx={eyeLx} cy={eyeY + 19.5} r="1.05" />
            <circle cx={eyeRx} cy={eyeY + 19.5} r="1.05" />
          </g>
        );
      case 'cyber_linhas':
        return (
          <g stroke={col} fill="none" strokeWidth="0.95" opacity={op * 0.85} clipPath={`url(#faceClip_${uid})`}>
            <path d={`M125,${eyeY + 8} L137,${eyeY + 8} L142.5,${eyeY + 15} L142.5,${mouthY + 10.5}`} />
            <path d={`M195,${eyeY + 8} L183,${eyeY + 8} L177.5,${eyeY + 15} L177.5,${mouthY + 10.5}`} />
            <circle cx="137" cy={eyeY + 8} r="1.25" fill={col} stroke="none" />
            <circle cx="183" cy={eyeY + 8} r="1.25" fill={col} stroke="none" />
          </g>
        );
      case 'blush_gacha':
        return (
          <g opacity={op * 0.85}>
            <ellipse cx={eyeLx - 2} cy={eyeY + 10.5} rx="9" ry="4.5" fill={col} opacity="0.45" />
            <ellipse cx={eyeRx + 2} cy={eyeY + 10.5} rx="9" ry="4.5" fill={col} opacity="0.45" />
            <circle cx={eyeLx - 5} cy={eyeY + 10} r="1.1" fill="#ffffff" opacity="0.85" />
            <circle cx={eyeRx + 5} cy={eyeY + 10} r="1.1" fill="#ffffff" opacity="0.85" />
          </g>
        );
      case 'delineado_asa':
        return (
          <g fill={col} opacity={op * 0.92}>
            <path d={`M${eyeLx - 8.5},${eyeY - 1} L${eyeLx - 16},${eyeY - 5.5} L${eyeLx - 10.5},${eyeY - 4.4} L${eyeLx - 7.5},${eyeY - 2.6} Z`} />
            <path d={`M${eyeRx + 8.5},${eyeY - 1} L${eyeRx + 16},${eyeY - 5.5} L${eyeRx + 10.5},${eyeY - 4.4} L${eyeRx + 7.5},${eyeY - 2.6} Z`} />
          </g>
        );
      case 'sombra_neon':
        return (
          <g opacity={op * 0.72}>
            <path d={`M${eyeLx - 11},${eyeY - 1} Q${eyeLx},${eyeY - 10} ${eyeLx + 9.5},${eyeY - 2} Q${eyeLx},${eyeY - 5.5} ${eyeLx - 11},${eyeY - 1} Z`} fill={col} />
            <path d={`M${eyeRx + 11},${eyeY - 1} Q${eyeRx},${eyeY - 10} ${eyeRx - 9.5},${eyeY - 2} Q${eyeRx},${eyeY - 5.5} ${eyeRx + 11},${eyeY - 1} Z`} fill={col} />
          </g>
        );
      case 'estrela_olho':
        return (
          <g fill={col} opacity={op * 0.92}>
            <polygon points={`${eyeLx - 8},${eyeY + 6} ${eyeLx - 6.8},${eyeY + 8.6} ${eyeLx - 4.2},${eyeY + 9.5} ${eyeLx - 6.8},${eyeY + 10.4} ${eyeLx - 8},${eyeY + 13} ${eyeLx - 9.2},${eyeY + 10.4} ${eyeLx - 11.8},${eyeY + 9.5} ${eyeLx - 9.2},${eyeY + 8.6}`} />
            <polygon points={`${eyeRx + 8},${eyeY + 6} ${eyeRx + 9.2},${eyeY + 8.6} ${eyeRx + 11.8},${eyeY + 9.5} ${eyeRx + 9.2},${eyeY + 10.4} ${eyeRx + 8},${eyeY + 13} ${eyeRx + 6.8},${eyeY + 10.4} ${eyeRx + 4.2},${eyeY + 9.5} ${eyeRx + 6.8},${eyeY + 8.6}`} />
          </g>
        );
      case 'grafismo_indigena':
        return (
          <g stroke={c.faceMarkColor || '#991b1b'} fill="none" strokeWidth="1.45" strokeLinecap="round" opacity="0.88">
            <path d={`M${eyeLx - 13},${eyeY + 10} L${eyeLx - 2},${eyeY + 10} M${eyeLx - 12},${eyeY + 14} L${eyeLx - 4},${eyeY + 14}`} />
            <path d={`M${eyeRx + 13},${eyeY + 10} L${eyeRx + 2},${eyeY + 10} M${eyeRx + 12},${eyeY + 14} L${eyeRx + 4},${eyeY + 14}`} />
            <path d={`M156,74 L160,78 L164,74 M160,78 L160,84`} />
          </g>
        );
      case 'bindi_tilak':
        return (
          <g>
            <path d="M160,74 C162,78 162,82 160,85 C158,82 158,78 160,74 Z" fill={c.faceMarkColor || '#dc2626'} />
            <circle cx="160" cy="81.5" r="1.15" fill="#facc15" />
          </g>
        );
      case 'henna_mehndi':
        return (
          <g stroke={c.faceMarkColor || '#7c2d12'} fill="none" strokeWidth="0.9" opacity="0.72" strokeLinecap="round">
            <path d="M155,78 Q160,72 165,78 Q160,84 155,78 Z" />
            <circle cx="160" cy="78" r="1.2" fill={c.faceMarkColor || '#7c2d12'} stroke="none" />
          </g>
        );
      case 'blush_coracao':
        return (
          <g fill={col} opacity={op * 0.85}>
            <path d={`M${eyeLx - 4},${eyeY + 13.5} C${eyeLx - 7},${eyeY + 10.5} ${eyeLx - 6.5},${eyeY + 7.5} ${eyeLx - 4},${eyeY + 9.6} C${eyeLx - 1.5},${eyeY + 7.5} ${eyeLx - 1},${eyeY + 10.5} ${eyeLx - 4},${eyeY + 13.5} Z`} />
            <path d={`M${eyeRx + 4},${eyeY + 13.5} C${eyeRx + 1},${eyeY + 10.5} ${eyeRx + 1.5},${eyeY + 7.5} ${eyeRx + 4},${eyeY + 9.6} C${eyeRx + 6.5},${eyeY + 7.5} ${eyeRx + 7},${eyeY + 10.5} ${eyeRx + 4},${eyeY + 13.5} Z`} />
          </g>
        );
      case 'blush_fita':
        return (
          <rect
            x="130"
            y={eyeY + 8}
            width="60"
            height="6.2"
            rx="3.1"
            fill={col}
            opacity={op * 0.42}
            clipPath={`url(#faceClip_${uid})`}
          />
        );
      default:
        return null;
    }
  };

  // --- Layered Eye with Razor-Sharp Catchlights ---
  const renderEye = (side: 'left' | 'right', overrideStyle?: string, overrideColor?: string) => {
    const ecx = side === 'left' ? eyeLx : eyeRx;
    const isLeft = side === 'left';
    const dir = isLeft ? 1 : -1;
    const iris = overrideColor
      ? deriveIrisRamp(overrideColor)
      : isLeft
        ? leftIris
        : rightIris;
    const rot = isLeft ? eyeTilt : -eyeTilt;
    const spec = getEyeSpec(overrideStyle ?? c.eyes, side);
    const lashInk = mixHex(c.outlineColor || '#2D1C14', '#1E110B', 0.42);

    if (spec.mode === 'closed' || spec.mode === 'wink') {
      const smileCurve = spec.mode === 'wink' ? -1.8 : 2.3;
      return (
        <g transform={`translate(${ecx},${eyeY}) rotate(${rot}) scale(${eyeScale})`}>
          <path
            d={`M${-9.2 * dir},${smileCurve === -1.8 ? 1.2 : -0.6} Q0,${smileCurve + 1.8} ${8.8 * dir},0.6`}
            fill="none"
            stroke={skin.deepAO}
            strokeWidth="0.8"
            opacity="0.4"
            transform="translate(0,-3.5)"
          />
          <path
            d={`M${-9.6 * dir},${smileCurve === -1.8 ? 0.6 : -0.6} Q0,${smileCurve + 1.2} ${8.8 * dir},0.6 Q0,${smileCurve - 0.9} ${-9.6 * dir},${smileCurve === -1.8 ? 0.6 : -0.6} Z`}
            fill={lashInk}
          />
          <path
            d={`M${-9.2 * dir},${smileCurve === -1.8 ? 0.6 : -0.6} L${-12 * dir},${smileCurve === -1.8 ? -1.8 : 1.2}`}
            stroke={lashInk}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>
      );
    }

    if (spec.mode === 'happy' || spec.mode === 'happy_soft' || spec.mode === 'arch') {
      const archH = spec.mode === 'happy' ? -5.2 : spec.mode === 'happy_soft' ? -3.4 : -4.0;
      return (
        <g transform={`translate(${ecx},${eyeY}) rotate(${rot}) scale(${eyeScale})`}>
          <path
            d={`M${-9.2 * dir},1.8 Q0,${archH - 1.2} ${8.8 * dir},1.8 Q0,${archH + 1.9} ${-9.2 * dir},1.8 Z`}
            fill={lashInk}
          />
          {spec.mode === 'happy_soft' && (
            <path
              d={`M${-7.2 * dir},4.0 Q0,1.4 ${7.2 * dir},4.0`}
              fill="none"
              stroke={skin.subsurface}
              strokeWidth="1.0"
              strokeLinecap="round"
              opacity="0.65"
            />
          )}
          <path
            d={`M${-8.8 * dir},1.2 L${-11.5 * dir},-1.2`}
            stroke={lashInk}
            strokeWidth="1.15"
            strokeLinecap="round"
          />
        </g>
      );
    }

    if (spec.mode === 'button') {
      return (
        <g transform={`translate(${ecx},${eyeY}) scale(${eyeScale})`}>
          <ellipse cx="0" cy="0" rx="3.6" ry="4.2" fill={iris.limbal} />
          <ellipse cx="0" cy="0.35" rx="2.55" ry="3.0" fill={iris.base} />
          <circle cx={light.catchX * 2.8} cy={light.catchY * 2.8} r="1.25" fill="#ffffff" />
          <circle cx={-light.catchX * 2.0} cy={-light.catchY * 2.0} r="0.55" fill="#ffffff" opacity="0.8" />
        </g>
      );
    }

    const {
      w,
      topH,
      botH,
      innerY,
      outerY,
      lashThick,
      wingLen,
      wingLift,
      irisR,
      irisY,
      lidDrop,
      creaseGap,
      lowerLash,
      extraLashes,
      darkSclera,
    } = spec;

    const ox = -w * dir;
    const ix = w * dir;
    // Smooth single-arch wide rounded-almond cartoon eye aperture (no pointed peak)
    const aperturePath = [
      `M ${ox},${outerY}`,
      `C ${-w * 0.56 * dir},${-topH * 1.22} ${w * 0.48 * dir},${-topH * 1.22} ${ix},${innerY}`,
      `C ${w * 0.56 * dir},${botH * 1.08} ${-w * 0.54 * dir},${botH * 1.12} ${ox},${outerY} Z`,
    ].join(' ');

    // Smooth, even-curved tapered upper lash contour wrapping seamlessly from outer wing to inner corner
    const upperLashPath = [
      `M ${ox - wingLen * dir},${outerY - wingLift}`,
      `C ${-w * 0.58 * dir},${-topH * 1.24 - lashThick * 1.05} ${w * 0.48 * dir},${-topH * 1.24 - lashThick * 0.85} ${ix + 0.35 * dir},${innerY - 0.15}`,
      `L ${ix},${innerY + 0.35}`,
      `C ${w * 0.46 * dir},${-topH * 1.16} ${-w * 0.54 * dir},${-topH * 1.14} ${ox},${outerY + 0.35}`,
      `Z`,
    ].join(' ');

    const clipId = isLeft ? `eyeClipL_${uid}` : `eyeClipR_${uid}`;
    const irisGradId = isLeft ? `irisGradL_${uid}` : `irisGradR_${uid}`;
    const ixPos = gazeShift.x;
    const iyPos = irisY + gazeShift.y;
    const pr = irisR * 0.48;
    const isPaleBlind = c.pupil === 'nenhum';

    const renderPupil = () => {
      const pCol = darkSclera ? iris.causticCore : '#0d101c';
      switch (c.pupil) {
        case 'nenhum':
          return <circle cx="0" cy="0" r={pr * 0.9} fill="#e8edf5" opacity="0.55" />;
        case 'gato':
          return <ellipse cx="0" cy="0" rx={pr * 0.42} ry={irisR * 0.8} fill={pCol} />;
        case 'fenda_dragao':
          return (
            <path
              d={`M0,${-irisR * 0.85} Q${pr * 0.55},0 0,${irisR * 0.85} Q${-pr * 0.55},0 0,${-irisR * 0.85} Z`}
              fill={pCol}
            />
          );
        case 'estrela':
          return (
            <polygon
              points={Array.from({ length: 8 }, (_, i) => {
                const ang = (i * Math.PI) / 4;
                const rad = i % 2 === 0 ? pr * 1.25 : pr * 0.5;
                return `${Math.cos(ang) * rad},${Math.sin(ang) * rad}`;
              }).join(' ')}
              fill={darkSclera ? '#ffffff' : pCol}
            />
          );
        case 'coracao':
          return (
            <path
              d={`M0,${pr * 0.95} C${-pr * 1.3},${pr * 0.1} ${-pr * 1.1},${-pr * 1.0} 0,${-pr * 0.35} C${pr * 1.1},${-pr * 1.0} ${pr * 1.3},${pr * 0.1} 0,${pr * 0.95} Z`}
              fill={pCol}
            />
          );
        case 'diamante':
          return (
            <polygon
              points={`0,${-pr * 1.25} ${pr * 0.85},0 0,${pr * 1.25} ${-pr * 0.85},0`}
              fill={pCol}
            />
          );
        case 'anel':
          return (
            <g>
              <circle cx="0" cy="0" r={pr * 1.1} fill="none" stroke={pCol} strokeWidth="0.95" />
              <circle cx="0" cy="0" r={pr * 0.45} fill={iris.causticCore} opacity="0.85" />
            </g>
          );
        case 'duplo_anel':
          return (
            <g>
              <circle cx="0" cy="0" r={irisR * 0.7} fill="none" stroke={iris.causticCore} strokeWidth="0.6" opacity="0.7" />
              <circle cx="0" cy="0" r={pr * 0.92} fill={pCol} />
              <circle cx="0" cy="0" r={pr * 0.36} fill={iris.causticCore} opacity="0.9" />
            </g>
          );
        case 'cruz':
          return (
            <path
              d={`M${-pr * 0.36},${-pr * 1.25} H${pr * 0.36} V${-pr * 0.36} H${pr * 1.25} V${pr * 0.36} H${pr * 0.36} V${pr * 1.25} H${-pr * 0.36} V${pr * 0.36} H${-pr * 1.25} V${-pr * 0.36} H${-pr * 0.36} Z`}
              fill={pCol}
            />
          );
        case 'mira':
          return (
            <g stroke={iris.causticCore} fill="none" strokeWidth="0.6">
              <circle cx="0" cy="0" r={irisR * 0.66} opacity="0.85" />
              <line x1={-irisR * 0.88} y1="0" x2={-pr * 0.55} y2="0" />
              <line x1={pr * 0.55} y1="0" x2={irisR * 0.88} y2="0" />
              <line x1="0" y1={-irisR * 0.88} x2="0" y2={-pr * 0.55} />
              <line x1="0" y1={pr * 0.55} x2="0" y2={irisR * 0.88} />
              <circle cx="0" cy="0" r={pr * 0.55} fill={pCol} stroke="none" />
            </g>
          );
        case 'floral':
          return (
            <g>
              {Array.from({ length: 5 }, (_, i) => {
                const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
                return (
                  <circle
                    key={i}
                    cx={Math.cos(ang) * pr * 0.55}
                    cy={Math.sin(ang) * pr * 0.55}
                    r={pr * 0.42}
                    fill={iris.causticCore}
                    opacity="0.72"
                  />
                );
              })}
              <circle cx="0" cy="0" r={pr * 0.55} fill={pCol} />
            </g>
          );
        case 'espiral':
          return (
            <path
              d="M0,0 C0.9,-0.9 1.8,0 1.2,1.2 C0.3,2.3 -1.8,1.8 -2.1,0 C-2.3,-2.1 -0.3,-3.2 1.8,-2.6"
              fill="none"
              stroke={pCol}
              strokeWidth="0.75"
              strokeLinecap="round"
            />
          );
        case 'brilho':
          return (
            <g>
              <circle cx="0" cy="0" r={pr * 0.96} fill={pCol} />
              <circle cx="0" cy="0" r={pr * 1.25} fill="none" stroke={iris.caustic} strokeWidth="0.4" opacity="0.65" />
            </g>
          );
        case 'lua':
          return (
            <path
              d={`M${pr * 0.35},${-pr * 1.05} A${pr * 1.1},${pr * 1.1} 0 1 0 ${pr * 0.35},${pr * 1.05} A${pr * 0.78},${pr * 0.78} 0 1 1 ${pr * 0.35},${-pr * 1.05} Z`}
              fill={darkSclera ? '#fef08a' : pCol}
            />
          );
        case 'sol':
          return (
            <g>
              <circle cx="0" cy="0" r={pr * 0.7} fill={pCol} />
              {Array.from({ length: 8 }, (_, i) => {
                const a = (i * Math.PI) / 4;
                return (
                  <line
                    key={i}
                    x1={Math.cos(a) * pr * 0.85}
                    y1={Math.sin(a) * pr * 0.85}
                    x2={Math.cos(a) * pr * 1.38}
                    y2={Math.sin(a) * pr * 1.38}
                    stroke={iris.causticCore}
                    strokeWidth="0.58"
                    strokeLinecap="round"
                  />
                );
              })}
            </g>
          );
        case 'engrenagem':
          return (
            <g>
              <circle cx="0" cy="0" r={pr * 0.86} fill="none" stroke={pCol} strokeWidth="0.85" strokeDasharray="1.1 0.85" />
              <circle cx="0" cy="0" r={pr * 0.42} fill={iris.causticCore} />
            </g>
          );
        case 'infinito':
          return (
            <path
              d={`M0,0 C${pr * 0.7},${-pr * 0.95} ${pr * 1.4},${pr * 0.95} 0,0 C${-pr * 0.7},${-pr * 0.95} ${-pr * 1.4},${pr * 0.95} 0,0`}
              fill="none"
              stroke={pCol}
              strokeWidth="0.72"
            />
          );
        case 'gota':
          return (
            <path
              d={`M0,${-pr * 1.25} C${pr * 0.95},${-pr * 0.15} ${pr * 0.95},${pr * 1.05} 0,${pr * 1.05} C${-pr * 0.95},${pr * 1.05} ${-pr * 0.95},${-pr * 0.15} 0,${-pr * 1.25} Z`}
              fill={pCol}
            />
          );
        case 'chama':
          return (
            <path
              d={`M0,${-pr * 1.35} C${pr * 0.55},${-pr * 0.55} ${pr * 1.1},${pr * 0.25} ${pr * 0.45},${pr * 1.05} C${pr * 0.15},${pr * 0.65} ${-pr * 0.15},${pr * 0.65} ${-pr * 0.45},${pr * 1.05} C${-pr * 1.1},${pr * 0.25} ${-pr * 0.55},${-pr * 0.55} 0,${-pr * 1.35} Z`}
              fill={pCol}
            />
          );
        case 'padrao':
        default:
          return <circle cx="0" cy="0" r={pr * 0.96} fill={pCol} />;
      }
    };

    const catchX = light.catchX * irisR * 0.78;
    const catchY = light.catchY * irisR * 0.72;

    return (
      <g transform={`translate(${ecx},${eyeY}) rotate(${rot}) scale(${eyeScale})`}>
        <defs>
          <clipPath id={clipId}>
            <path d={aperturePath} />
          </clipPath>
          <linearGradient id={irisGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={iris.upperShadow} />
            <stop offset="48%" stopColor={iris.base} />
            <stop offset="100%" stopColor={iris.caustic} />
          </linearGradient>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          {/* Clean bright sclera for crisp stylized eye contrast */}
          <path d={aperturePath} fill={darkSclera ? '#141824' : '#FAF8F5'} />

          {/* Matte 2-tone cel iris with crisp circular catchlights */}
          <g transform={`translate(${ixPos},${iyPos})`}>
            {/* Espresso iris outline rim */}
            <circle cx="0" cy="0" r={irisR + 0.65} fill={isPaleBlind ? '#8d99aa' : iris.limbal} />
            {/* Rich 2-tone iris fill */}
            <circle
              cx="0"
              cy="0"
              r={irisR - 0.3}
              fill={isPaleBlind ? '#d2dae6' : `url(#${irisGradId})`}
            />
            {/* Lower luminous crescent reflection */}
            {!isPaleBlind && (
              <path
                d={`M${-irisR * 0.64},${irisR * 0.16} A${irisR * 0.7},${irisR * 0.68} 0 0 0 ${irisR * 0.64},${irisR * 0.16} Q0,${irisR * 0.54} ${-irisR * 0.64},${irisR * 0.16} Z`}
                fill={iris.causticCore}
                opacity="0.52"
              />
            )}
            {/* Clean cel top iris shadow band */}
            <ellipse
              cx="0"
              cy={-irisR * 0.62}
              rx={irisR * 1.05}
              ry={irisR * 0.56}
              fill={isPaleBlind ? '#7c8798' : iris.upperShadow}
              opacity="0.62"
            />
            {renderPupil()}
            {/* Two crisp circular cartoon specular catchlights (busto_com_cabelo & olhos_sheet_1 signature) */}
            <circle
              cx={catchX * 0.8}
              cy={catchY * 0.75}
              r={c.pupil === 'brilho' ? 2.65 : 2.35}
              fill="#ffffff"
              opacity={isPaleBlind ? 0.7 : 1}
            />
            <circle
              cx={-catchX * 0.72}
              cy={Math.max(1.45, -catchY * 0.8)}
              r={c.pupil === 'brilho' ? 1.25 : 1.05}
              fill="#ffffff"
              opacity={isPaleBlind ? 0.55 : 0.96}
            />
          </g>

          {/* Subtle warm upper eyelid shadow band */}
          <path
            d={`M${ox - 1.8 * dir},${outerY - 1.6} C${-w * 0.55 * dir},${-topH + 2.1 + lidDrop} ${w * 0.35 * dir},${-topH + 2.2 + lidDrop} ${ix + 1.8 * dir},${innerY - 0.5} L${ix + 1.8 * dir},${-topH - 6} L${ox - 1.8 * dir},${-topH - 6} Z`}
            fill={darkSclera ? '#05070d' : lashInk}
            opacity={darkSclera ? 0.55 : 0.14}
          />
        </g>

        {/* Delicate lower lid hint keeping the eye bright and cute (like busto_com_cabelo.png) */}
        <path
          d={`M${ox * 0.82},${outerY + 0.8} C${-w * 0.44 * dir},${botH * 1.12} ${w * 0.46 * dir},${botH * 1.08} ${ix * 0.82},${innerY + 0.4}`}
          fill="none"
          stroke={lashInk}
          strokeWidth={Math.max(0.75, sw * 0.38)}
          opacity={Math.max(0.28, lowerLash)}
          strokeLinecap="round"
        />

        {/* Bold stylized upper lash */}
        <path d={upperLashPath} fill={lashInk} stroke={lashInk} strokeWidth="0.65" strokeLinejoin="round" />

        {extraLashes && (
          <g stroke={lashInk} strokeLinecap="round">
            <path
              d={`M${ox - 0.9 * dir},${outerY - 1.3} L${ox - (wingLen + 1.5) * dir},${outerY - wingLift - 1.6}`}
              strokeWidth="1.05"
            />
            <path
              d={`M${-w * 0.78 * dir},${-topH * 0.62} L${(-w * 0.78 - 2.3) * dir},${-topH * 0.62 - 1.8}`}
              strokeWidth="0.9"
            />
          </g>
        )}

        {/* Delicate inner-top cartoon eyelid fold */}
        <path
          d={`M${-w * 0.36 * dir},${-topH - creaseGap * 0.56} Q${w * 0.14 * dir},${-topH - creaseGap * 0.96} ${w * 0.6 * dir},${innerY - creaseGap * 0.74}`}
          fill="none"
          stroke={skin.ink}
          strokeWidth={sw === 0 ? 0 : Math.max(0.6, sw * 0.38)}
          opacity={clamp(0.46 * Math.max(0.35, shadowScale), 0, 0.72)}
          strokeLinecap="round"
        />
      </g>
    );
  };

  // --- Tapered Eyebrows ---
  const renderEyebrows = (onlySide?: 'left' | 'right', overrideStyle?: string, overrideColor?: string) => {
    const style = overrideStyle ?? c.eyebrows;
    if (style === 'nenhuma') return null;
    const col = overrideColor || c.eyebrowColor || hair.root;
    const colInk = shiftColor(col, -6, 6, -18);

    const drawBrow = (side: 'left' | 'right') => {
      const isLeft = side === 'left';
      const dir = isLeft ? 1 : -1;
      const ecx = isLeft ? eyeLx : eyeRx;
      const tilt = isLeft ? browTilt : -browTilt;

      let d = '';
      let extraY = 0;
      let extraRot = 0;

      switch (style) {
        case 'suave':
          d = `M${8.8 * dir},0.6 C${3.5 * dir},-2.3 ${-3 * dir},-2.9 ${-11 * dir},0.6 C${-3.5 * dir},-0.9 ${3 * dir},-0.6 ${8.8 * dir},2.0 Z`;
          break;
        case 'reta':
          d = `M${9.4 * dir},0 L${-11 * dir},-0.3 L${-11 * dir},0.7 C${-3.5 * dir},1.6 ${3.5 * dir},2.0 ${9.4 * dir},2.1 Z`;
          break;
        case 'arqueada':
          d = `M${8.8 * dir},1.2 C${3 * dir},-1.2 ${-3 * dir},-4.6 ${-7 * dir},-2.9 C${-9.4 * dir},-1.7 ${-11.5 * dir},0.6 ${-12 * dir},1.4 C${-8.8 * dir},-0.6 ${-6.4 * dir},-1.5 ${-3.5 * dir},-1.5 C${1.8 * dir},-0.9 ${5.2 * dir},1.3 ${8.8 * dir},2.7 Z`;
          break;
        case 'levantada':
          if (!isLeft) {
            extraY = -2.4;
            extraRot = -5;
          }
          d = `M${8.8 * dir},0.9 C${3 * dir},-1.8 ${-3.5 * dir},-3.5 ${-11 * dir},0.6 C${-3.5 * dir},-1.3 ${2.3 * dir},0.3 ${8.8 * dir},2.6 Z`;
          break;
        case 'brava':
          extraRot = isLeft ? 8 : -8;
          d = `M${9.4 * dir},1.2 C${3.5 * dir},-1.2 ${-4 * dir},-2.9 ${-11.5 * dir},-1.2 C${-4.6 * dir},-0.1 ${2.3 * dir},1.8 ${9.4 * dir},3.5 Z`;
          break;
        case 'triste':
          extraRot = isLeft ? -10 : 10;
          d = `M${8.8 * dir},-0.6 C${2.3 * dir},-1.2 ${-4 * dir},0 ${-10.5 * dir},2.3 C${-4 * dir},1.8 ${2.3 * dir},1.2 ${8.8 * dir},1.6 Z`;
          break;
        case 'ondulada':
          d = `M${8.8 * dir},1.2 C${4.6 * dir},-2.3 ${-1.2 * dir},1.2 ${-5.8 * dir},-2.3 C${-8.8 * dir},-3.5 ${-11 * dir},-0.6 ${-12 * dir},1.2 C${-8.8 * dir},0 ${-6.4 * dir},-0.9 ${-2.9 * dir},0.6 C${1.2 * dir},1.8 ${5.2 * dir},0.6 ${8.8 * dir},2.6 Z`;
          break;
        case 'grossa':
          d = `M${9.8 * dir},-0.9 C${3.5 * dir},-3.4 ${-4.6 * dir},-3.8 ${-11.5 * dir},-0.5 C${-11 * dir},1.3 ${-8.8 * dir},1.8 ${-5.8 * dir},1.3 C${-0.6 * dir},1.0 ${4.6 * dir},2.3 ${9.8 * dir},2.7 Z`;
          break;
        case 'fina':
          d = `M${8.8 * dir},0.6 C${3 * dir},-2.0 ${-4 * dir},-2.9 ${-11.5 * dir},0.7 C${-4.6 * dir},-1.5 ${2.3 * dir},-0.9 ${8.8 * dir},1.5 Z`;
          break;
        case 'curta':
          d = `M${7.5 * dir},0 C${2.3 * dir},-2.4 ${-3.5 * dir},-2.4 ${-7.5 * dir},0.3 C${-2.9 * dir},-0.2 ${2.3 * dir},0.9 ${7.5 * dir},2.0 Z`;
          break;
        case 'picrew_curta':
          extraY = -0.8;
          d = `M${6.2 * dir},0.3 C${1.8 * dir},-1.8 ${-2.8 * dir},-1.9 ${-6.4 * dir},0.4 C${-2.4 * dir},0.4 ${1.8 * dir},1.2 ${6.2 * dir},1.7 Z`;
          break;
        case 'gacha_alta':
          extraY = -1.6;
          d = `M${8.4 * dir},1.2 C${2.8 * dir},-2.2 ${-3.6 * dir},-3.4 ${-10.2 * dir},0.6 C${-3.4 * dir},-1.2 ${2.8 * dir},-0.4 ${8.4 * dir},2.2 Z`;
          break;
        case 'dupla_fina':
          d = `M${8.8 * dir},0.5 C${3 * dir},-2.0 ${-4 * dir},-2.8 ${-11.2 * dir},0.5 C${-4.4 * dir},-1.4 ${2.4 * dir},-0.8 ${8.8 * dir},1.4 Z`;
          break;
        case 'serena_reta':
          d = `M${9.0 * dir},0.4 L${-10.4 * dir},0.2 L${-10.4 * dir},1.1 C${-3.2 * dir},1.6 ${3.2 * dir},1.8 ${9.0 * dir},1.8 Z`;
          break;
        case 'dramatica':
          extraRot = isLeft ? 5 : -5;
          d = `M${9.4 * dir},1.6 C${3.4 * dir},-0.8 ${-2.8 * dir},-4.8 ${-7.8 * dir},-3.2 C${-10 * dir},-2.2 ${-12 * dir},0.2 ${-12.5 * dir},1.2 C${-8.8 * dir},-0.8 ${-6 * dir},-1.6 ${-3 * dir},-1.2 C${2 * dir},-0.2 ${5.4 * dir},1.8 ${9.4 * dir},3.1 Z`;
          break;
        case 'realista':
          d = `M${9.6 * dir},0.5 C${3.8 * dir},-2.9 ${-3.2 * dir},-3.7 ${-7.8 * dir},-2.1 C${-10.2 * dir},-0.8 ${-11.8 * dir},0.4 ${-12.2 * dir},1.5 C${-8.4 * dir},0.1 ${-5.4 * dir},-0.5 ${-2.0 * dir},-0.3 C${2.6 * dir},0.2 ${6.0 * dir},1.7 ${9.6 * dir},2.6 Z`;
          break;
        case 'corte':
        case 'duplo_corte':
        case 'corte_triplo':
        default:
          d = `M${9.4 * dir},0.35 C${3.5 * dir},-2.6 ${-3.5 * dir},-3.5 ${-7.5 * dir},-2.0 C${-9.8 * dir},-0.9 ${-11.5 * dir},0.35 ${-12 * dir},1.2 C${-8.2 * dir},-0.2 ${-5.8 * dir},-0.7 ${-2.3 * dir},-0.5 C${2.3 * dir},-0.1 ${5.8 * dir},1.5 ${9.4 * dir},2.4 Z`;
          break;
      }

      const showCut1 = (style === 'corte' || style === 'duplo_corte' || style === 'corte_triplo') && isLeft;
      const showCut2 = (style === 'duplo_corte' || style === 'corte_triplo') && isLeft;
      const showCut3 = style === 'corte_triplo' && isLeft;

      return (
        <g transform={`translate(${ecx},${browY + extraY}) rotate(${tilt + extraRot}) scale(${browScale})`}>
          <path d={d} fill={col} stroke={colInk} strokeWidth={Math.max(0.35, sw * 0.25)} strokeLinejoin="round" />
          {style === 'dupla_fina' && (
            <path d={d} fill={col} opacity="0.45" transform="translate(0,-2.1) scale(0.86,0.65)" />
          )}
          {showCut1 && (
            <line x1={-5.2 * dir} y1="-3.5" x2={-6.6 * dir} y2="2.5" stroke={skin.base} strokeWidth="1.4" />
          )}
          {showCut2 && (
            <line x1={-2.6 * dir} y1="-3.5" x2={-3.9 * dir} y2="2.5" stroke={skin.base} strokeWidth="1.2" />
          )}
          {showCut3 && (
            <line x1={-7.6 * dir} y1="-3.2" x2={-8.8 * dir} y2="2.5" stroke={skin.base} strokeWidth="1.15" />
          )}
        </g>
      );
    };

    if (onlySide === 'left') return drawBrow('left');
    if (onlySide === 'right') return drawBrow('right');
    return (
      <g>
        {drawBrow('left')}
        {drawBrow('right')}
      </g>
    );
  };

  // --- Tapered Painterly Line-Art Noses (consistent warm ink & crisp cel shadow) ---
  const renderNose = (overrideStyle?: string) => {
    const n = overrideStyle ?? c.nose;
    if (n === 'nenhum') return null;
    const s = light.noseShadowSide || 1;
    const shCol = skin.midShade;
    const aoCol = skin.deepAO;
    const hiCol = skin.highlight;
    const noseInk = mixHex(skin.ink, skin.deepAO, 0.22);
    const lineSw = Math.max(1.1, sw * 0.72);
    const shOp = clamp(0.46 * Math.max(0.55, shadowScale), 0.24, 0.72);

    return (
      <g transform={`translate(${cx},${noseY}) scale(${noseScale * 0.62})`} strokeLinecap="round" strokeLinejoin="round">
        {n === 'ponto' && (
          <>
            <path d={`M0,-5 L${s * 3.2},1.2 L0,3.2 Z`} fill={shCol} opacity={shOp * 0.78} />
            <path d={`M-2.2,0.8 Q0,2.6 2.2,0.8`} fill="none" stroke={noseInk} strokeWidth={lineSw * 1.05} />
            <circle cx={-s * 0.9} cy="-1.4" r="1.2" fill={hiCol} opacity="0.68" />
          </>
        )}
        {n === 'traco' && (
          <>
            {/* Signature minimalist indie curved L-hook nose matching exemplo_proporcao_corpo.png & busto_com_cabelo.png */}
            <path d={`M${-s * 1.2},-5.5 L${s * 3.8},1.2 C${s * 2.2},4.0 -2.4,4.0 -3.4,1.6 Z`} fill={shCol} opacity={shOp * 0.75} />
            <path
              d={`M${-s * 1.6},-5.5 C${-s * 2.0},-1.8 ${-s * 1.8},1.4 0.2,2.4 C2.0,3.2 3.8,2.2 4.6,0.6`}
              fill="none"
              stroke={noseInk}
              strokeWidth={lineSw * 1.38}
            />
          </>
        )}
        {n === 'sombra' && (
          <>
            <path d={`M${s * 0.4},-24 C${s * 1.8},-13 ${s * 4.8},-5 ${s * 5.6},0.4 C${s * 2.6},3.8 ${-s * 2.2},3.8 ${-s * 4.2},1.2 C-1,-0.5 ${s * 0.2},-12 ${s * 0.4},-24 Z`} fill={shCol} opacity={shOp * 0.95} />
            <path d={`M${s * 1.6},-16 Q${s * 3.6},-4 ${s * 4.2},0.8 Q0,3.2 ${-s * 2.8},1.4`} fill="none" stroke={noseInk} strokeWidth={lineSw * 0.92} opacity="0.88" />
            <path d={`M${-s * 1.1},-19 L${-s * 1.2},-3`} stroke={hiCol} strokeWidth="1.5" opacity="0.58" />
          </>
        )}
        {n === 'botao' && (
          <>
            <path d={`M${-s * 0.6},-16 L${s * 4.2},-2.5 C${s * 5.8},2.4 0,4.8 -4.8,1.8 C-3.6,-1.8 0,-8 ${-s * 0.6},-16 Z`} fill={shCol} opacity={shOp * 0.82} />
            <path d="M-5.8,0.8 C-3.2,4.4 3.2,4.4 5.8,0.8" fill="none" stroke={noseInk} strokeWidth={lineSw * 1.05} />
            <path d="M-4.6,0.4 Q-3.6,-1.6 -1.8,-1.2 M4.6,0.4 Q3.6,-1.6 1.8,-1.2" fill="none" stroke={noseInk} strokeWidth={lineSw * 0.72} opacity="0.72" />
            <ellipse cx={-s * 0.8} cy="-2.2" rx="2.2" ry="1.4" fill={hiCol} opacity="0.7" />
          </>
        )}
        {n === 'suave' && (
          <>
            <path d={`M${s * 0.4},-23 C${s * 2.0},-12 ${s * 4.4},-4 ${s * 5.8},0.6 C${s * 3.0},4.0 -3.0,4.0 -4.8,1.2 C-1.8,2.0 ${s * 1.8},0.8 ${s * 0.4},-23 Z`} fill={shCol} opacity={shOp * 0.82} />
            <path d={`M${s * 1.4},-19 Q${s * 2.6},-6 ${s * 2.2},0.4 Q0,3.2 -2.8,1.4`} fill="none" stroke={noseInk} strokeWidth={lineSw * 0.96} />
            <path d="M-5.2,0.8 Q-3.8,2.4 -2.2,1.6 M2.2,1.6 Q3.8,2.4 5.2,0.8" fill="none" stroke={noseInk} strokeWidth={lineSw * 0.88} />
          </>
        )}
        {n === 'fino' && (
          <>
            <path d={`M${s * 0.2},-27 L${s * 3.8},-1.5 L${s * 4.4},1.8 C${s * 1.6},4.2 -1.6,4.2 -3.4,1.8 L0,0.2 Z`} fill={shCol} opacity={shOp * 0.9} />
            <path d={`M${s * 1.0},-25 L${s * 2.6},-2.2 Q${s * 3.0},1.4 -1.6,2.8`} fill="none" stroke={noseInk} strokeWidth={lineSw * 1.05} />
            <path d={`M${-s * 0.9},-23 L${-s * 1.0},-3`} stroke={hiCol} strokeWidth="1.4" opacity="0.62" />
          </>
        )}
        {n === 'curvo' && (
          <>
            <path d={`M${s * 0.4},-22 C${s * 1.8},-11 ${s * 4.8},-5 ${s * 6.0},-0.8 C${s * 3.4},3.2 -3.4,3.2 -5.0,0.4 Z`} fill={shCol} opacity={shOp * 0.85} />
            <path d={`M${s * 1.2},-20 Q${s * 2.2},-8 ${s * 4.4},-1.6 C${s * 4.8},1.6 0,3.8 -3.6,1.8`} fill="none" stroke={noseInk} strokeWidth={lineSw * 1.05} />
            <path d="M-4.6,0.4 Q-3.4,1.8 -2.0,1.2" fill="none" stroke={noseInk} strokeWidth={lineSw * 0.85} />
          </>
        )}
        {n === 'aquilino' && (
          <>
            <path d={`M${s * 0.2},-27 C${s * 3.8},-18 ${s * 4.2},-10 ${s * 6.0},-0.8 L0,4.8 L-4.5,1.2 C-1.8,0 ${s * 0.2},-13 ${s * 0.2},-27 Z`} fill={shCol} opacity={shOp * 0.95} />
            <path d={`M${s * 1.0},-25 C${s * 4.2},-16 ${s * 4.0},-7 ${s * 2.8},-1.2 C${s * 2.2},2.2 0,4.2 ${-s * 2.8},2.2`} fill="none" stroke={noseInk} strokeWidth={lineSw * 1.08} />
            <path d={`M${-s * 3.4},1.2 Q${-s * 4.6},-0.4 ${-s * 2.6},-1.2`} fill="none" stroke={noseInk} strokeWidth={lineSw * 0.78} />
          </>
        )}
        {n === 'romano' && (
          <>
            <path d={`M${s * 0.6},-28 L${s * 5.6},-12 L${s * 7.2},0.5 C${s * 3.8},4.6 -3.8,4.6 -6.6,1.2 C-2.8,2.0 ${s * 1.2},-10 ${s * 0.6},-28 Z`} fill={shCol} opacity={shOp * 0.94} />
            <path d={`M${s * 1.2},-25 L${s * 3.8},-11 L${s * 4.4},-0.4 Q0,4.4 -4.6,1.6`} fill="none" stroke={noseInk} strokeWidth={lineSw * 1.08} />
            <path d="M-6.4,0.6 Q-4.6,2.2 -3.0,1.4 M3.0,1.4 Q4.6,2.2 6.4,0.6" fill="none" stroke={noseInk} strokeWidth={lineSw * 0.88} />
          </>
        )}
        {n === 'largo' && (
          <>
            <path d={`M${s * 1.0},-23 C${s * 3.4},-12 ${s * 7.2},-4 ${s * 9.2},0.6 C${s * 4.8},4.8 -4.8,4.8 -8.8,0.8 C-3.6,2.6 ${s * 1.0},-8 ${s * 1.0},-23 Z`} fill={shCol} opacity={shOp * 0.88} />
            <path d={`M${s * 1.6},-20 Q${s * 3.2},-8 ${s * 4.8},-0.6`} fill="none" stroke={noseInk} strokeWidth={lineSw * 0.9} opacity="0.78" />
            <path d="M-8.8,0.4 C-6.4,-2.2 -4.0,-1.8 -2.8,0.2 M8.8,0.4 C6.4,-2.2 4.0,-1.8 2.8,0.2" fill="none" stroke={noseInk} strokeWidth={lineSw * 0.95} />
            <path d="M-6.8,1.8 Q0,4.6 6.8,1.8" fill="none" stroke={noseInk} strokeWidth={lineSw * 1.05} />
          </>
        )}
        {n === 'classico' && (
          <>
            <path
              d={`M${s * 0.4},-25 C${s * 2.2},-13 ${s * 4.8},-4 ${s * 6.4},0.6 C${s * 3.4},4.0 -3.4,4.0 -5.6,1.0 C-2.2,2.2 ${s * 1.8},0.6 ${s * 0.4},-25 Z`}
              fill={shCol}
              opacity={shOp * 0.88}
            />
            <path d={`M${s * 1.0},-23 C${s * 1.8},-12 ${s * 2.8},-4 ${s * 2.4},0.4 Q0,3.6 -3.2,1.6`} fill="none" stroke={noseInk} strokeWidth={lineSw * 1.08} />
            <path d="M-5.4,0.8 Q-4.0,2.2 -2.6,1.4 M2.6,1.4 Q4.0,2.2 5.4,0.8" fill="none" stroke={noseInk} strokeWidth={lineSw * 0.88} />
            <path d={`M${-s * 1.0},-21 L${-s * 1.1},-3`} stroke={hiCol} strokeWidth="1.4" opacity="0.58" />
          </>
        )}
        {n === 'anime_sombra' && (
          <>
            <polygon points={`${-s * 0.4},-12 ${s * 4.4},0.8 0,3.4`} fill={shCol} opacity={shOp} />
            <path d={`M${s * 1.4},-8 L${s * 3.6},0.8 L-0.8,2.6`} fill="none" stroke={noseInk} strokeWidth={lineSw * 1.02} />
          </>
        )}
        {n === 'gacha_min' && (
          <>
            <path d={`M${-s * 0.8},-3 L${s * 1.6},0.8 L0,2.2`} fill={shCol} opacity={shOp * 0.72} />
            <path d={`M${-s * 0.8},-3.2 L${s * 1.8},0.8 L-0.8,2.2`} fill="none" stroke={noseInk} strokeWidth={lineSw * 1.05} />
          </>
        )}
        {n === 'sculpt_largo' && (
          <>
            <path d={`M${s * 1.0},-25 L${s * 8.4},0.4 C${s * 4.4},4.6 -4.4,4.6 -8.0,0.8 L-1.6,-23 Z`} fill={shCol} opacity={shOp * 0.92} />
            <path d={`M${s * 1.4},-22 L${s * 3.4},-4 L${s * 4.2},0.8`} fill="none" stroke={noseInk} strokeWidth={lineSw * 0.95} opacity="0.82" />
            <path d="M-7.8,0.6 C-5.4,3.8 5.4,3.8 7.8,0.6" fill="none" stroke={noseInk} strokeWidth={lineSw * 1.05} />
            <path d="M-8.0,0.4 Q-5.8,-2.0 -3.8,-0.6 M8.0,0.4 Q5.8,-2.0 3.8,-0.6" fill="none" stroke={noseInk} strokeWidth={lineSw * 0.82} />
          </>
        )}
        {n === 'pontudo' && (
          <>
            <path d={`M0,-24 L${s * 5.6},-0.4 L0,3.6 Z`} fill={shCol} opacity={shOp * 0.95} />
            <path d={`M${s * 0.6},-22.5 L${s * 5.2},-0.4 L-1.6,2.8`} fill="none" stroke={noseInk} strokeWidth={lineSw * 1.1} />
          </>
        )}
      </g>
    );
  };

  // --- Facial Hair (scaled cleanly around cx=160, chinBottomY~150, mouthY~135) ---
  const renderFacialHair = (overrideStyle?: string) => {
    const fh = overrideStyle ?? (c.facialHair || 'nenhum');
    if (fh === 'nenhum') return null;
    const col = beard.base;
    const deep = beard.deep;
    const ink = beard.ink;

    return (
      <g transform={`translate(160,104) scale(0.56,0.61) translate(-200,-180)`}>
        {fh === 'por_fazer' && (
          <g fill={deep} opacity="0.34">
            {[-28, -20, -12, -4, 4, 12, 20, 28].map((dx, i) => (
              <circle key={i} cx={200 + dx} cy={244 + (i % 3) * 3} r="1.2" />
            ))}
            {[-18, -10, -2, 6, 14].map((dx, i) => (
              <circle key={`u${i}`} cx={200 + dx} cy={224 + (i % 2)} r="1.0" />
            ))}
          </g>
        )}
        {fh === 'costeletas' && (
          <g fill={col} stroke={ink} strokeWidth={headSubSw * 0.45}>
            <path d="M135,168 L148,172 L146,216 L136,222 Z" />
            <path d="M265,168 L252,172 L254,216 L264,222 Z" />
          </g>
        )}
        {fh === 'bigode_fino' && (
          <path
            d="M200,224 C190,222 181,226 174,231 C182,229.2 191,227.2 200,227.6 C209,227.2 218,229.2 226,231 C219,226 210,222 200,224 Z"
            fill={col}
            stroke={ink}
            strokeWidth={headSubSw * 0.4}
          />
        )}
        {fh === 'bigode_cheio' && (
          <path
            d="M200,222 C186,220 175,228 171,236 C181,234 191,230 200,230 C209,230 219,234 229,236 C225,228 214,220 200,222 Z"
            fill={col}
            stroke={ink}
            strokeWidth={headSubSw * 0.55}
            strokeLinejoin="round"
          />
        )}
        {fh === 'cavanhaque' && (
          <g fill={col} stroke={ink} strokeWidth={headSubSw * 0.5} strokeLinejoin="round">
            <path d="M200,223 C188,222 178,228 176,234 C184,231 192,229 200,229 C208,229 216,231 224,234 C222,228 212,222 200,223 Z" />
            <path d="M184,242 C188,246 212,246 216,242 C215,254 208,260 200,261 C192,260 185,254 184,242 Z" />
          </g>
        )}
        {fh === 'mosqueteiro' && (
          <g fill={col} stroke={ink} strokeWidth={headSubSw * 0.45} strokeLinejoin="round">
            <path d="M200,223 C189,221 177,228 166,227 C174,233 189,229 200,229 C211,229 226,233 234,227 C223,228 211,221 200,223 Z" />
            <path d="M194,239 L206,239 L200,263 Z" />
          </g>
        )}
        {fh === 'barba_curta' && (
          <g>
            <path
              d="M138,184 L147,190 C150,216 164,226 180,226 C188,220 212,220 220,226 C236,226 250,216 253,190 L262,184 C262,206 252,230 248,233 C238,248 216,258 200,259 C184,258 162,248 152,233 C148,230 138,206 138,184 Z"
              fill={col}
              stroke={ink}
              strokeWidth={headSubSw * 0.65}
              strokeLinejoin="round"
            />
            <ellipse cx="200" cy="233" rx="17" ry="7.5" fill={skin.base} />
            <path d="M200,222 C187,221 177,228 175,234 C184,230 192,229 200,229 C208,229 216,230 225,234 C223,228 213,221 200,222 Z" fill={col} />
          </g>
        )}
        {(fh === 'barba_cheia' || fh === 'barba_pontuda' || fh === 'barba_lenhador' || fh === 'tranca_barba') && (
          <g>
            <path
              d={
                fh === 'barba_pontuda'
                  ? 'M138,184 L148,192 C154,218 168,226 184,225 Q200,221 216,225 C232,226 246,218 252,192 L262,184 C262,212 254,236 238,252 L200,282 L162,252 C146,236 138,212 138,184 Z'
                  : fh === 'barba_lenhador'
                    ? 'M135,180 L149,192 C156,216 170,224 185,223 Q200,219 215,223 C230,224 244,216 251,192 L265,180 C272,216 268,250 252,274 C234,296 218,304 200,305 C182,304 166,296 148,274 C132,250 128,216 135,180 Z'
                    : fh === 'tranca_barba'
                      ? 'M136,182 L149,192 C156,216 170,224 185,223 Q200,219 215,223 C230,224 244,216 251,192 L264,182 C268,214 262,244 244,262 C230,276 218,282 214,282 L212,318 L200,334 L188,318 L186,282 C182,282 170,276 156,262 C138,244 132,214 136,182 Z'
                      : 'M137,182 L149,190 C154,216 168,225 184,224 Q200,220 216,224 C232,225 246,216 251,190 L263,182 C266,210 262,234 250,250 C236,268 218,278 200,279 C182,278 164,268 150,250 C138,234 134,210 137,182 Z'
              }
              fill={col}
              stroke={ink}
              strokeWidth={headSubSw * 0.78}
              strokeLinejoin="round"
            />
            {fh === 'tranca_barba' && (
              <>
                <rect x="184" y="278" width="32" height="6" rx="2" fill="#d4ad55" stroke="#5c4314" strokeWidth="1" />
                <rect x="187" y="313" width="26" height="5" rx="2" fill="#d4ad55" stroke="#5c4314" strokeWidth="1" />
              </>
            )}
            <ellipse cx="200" cy="233" rx="16.5" ry="7.5" fill={skin.base} />
            <path
              d="M200,222 C185,220 174,228 172,236 C182,232 192,229.5 200,229.5 C208,229.5 218,232 228,236 C226,228 215,220 200,222 Z"
              fill={col}
              stroke={ink}
              strokeWidth={headSubSw * 0.4}
            />
          </g>
        )}
        {fh === 'bigode_curvo' && (
          <path
            d="M200,223 C187,221 174,230 162,224 C166,235 184,233 200,229 C216,233 234,235 238,224 C226,230 213,221 200,223 Z"
            fill={col}
            stroke={ink}
            strokeWidth={headSubSw * 0.48}
          />
        )}
        {fh === 'cavanhaque_duplo' && (
          <g fill={col} stroke={ink} strokeWidth={headSubSw * 0.45}>
            <path d="M188,244 L196,244 L191,264 Z" />
            <path d="M204,244 L212,244 L209,264 Z" />
          </g>
        )}
        {fh === 'costeletas_longas' && (
          <g fill={col} stroke={ink} strokeWidth={headSubSw * 0.5}>
            <path d="M135,166 L149,172 L146,236 L136,242 Z" />
            <path d="M265,166 L251,172 L254,236 L264,242 Z" />
          </g>
        )}
        {fh === 'barba_aparada' && (
          <path
            d="M140,188 L149,194 C154,220 172,238 200,240 C228,238 246,220 251,194 L260,188 C258,218 244,246 200,256 C156,246 142,218 140,188 Z"
            fill={col}
            stroke={ink}
            strokeWidth={headSubSw * 0.55}
            opacity="0.86"
          />
        )}
      </g>
    );
  };

  // --- Sculpted Lips & Minimal Ink Mouths ---
  const renderMouth = (overrideStyle?: string) => {
    const m = overrideStyle ?? c.mouth;
    const isStrongLip = m === 'batom' || m === 'sereno_labios';
    const hasTintedLips = isStrongLip || lipIntensity > 0.22;
    const upperOp = isStrongLip ? 0.94 : hasTintedLips ? clamp(lipIntensity * 0.92, 0.16, 0.92) : 0;
    const lowerOp = isStrongLip ? 0.88 : hasTintedLips ? clamp(lipIntensity * 0.86, 0.14, 0.86) : 0;
    const glossOp = isStrongLip ? 0.65 : hasTintedLips && lipIntensity > 0.42 ? clamp((lipIntensity - 0.35) * 0.72, 0, 0.55) : 0;

    const underShadow = (w: number, y = 7.4) => (
      <path
        d={`M${-w},${y} Q0,${y + 2.2} ${w},${y}`}
        fill="none"
        stroke={skin.subsurface}
        strokeWidth="1.25"
        strokeLinecap="round"
        opacity={hasTintedLips ? 0.65 : 0.48}
      />
    );

    const drawClosedLips = (
      lx: number,
      ly: number,
      rx: number,
      ry: number,
      midY: number,
      uH: number,
      lH: number
    ) => (
      <g>
        {underShadow((rx - lx) * 0.22, midY + lH + 1.8)}
        {upperOp > 0.01 && (
          <path
            d={`M${lx},${ly} C${lx * 0.48},${midY - uH * 1.15} ${lx * 0.16},${midY - uH * 1.05} 0,${midY - uH * 0.65} C${rx * 0.16},${midY - uH * 1.05} ${rx * 0.48},${midY - uH * 1.15} ${rx},${ry} Q0,${midY + 0.8} ${lx},${ly} Z`}
            fill={lipUpper}
            opacity={upperOp}
          />
        )}
        {lowerOp > 0.01 && (
          <path
            d={`M${lx * 0.86},${ly + 0.4} Q0,${midY + 0.8} ${rx * 0.86},${ry + 0.4} C${rx * 0.48},${midY + lH * 1.1} ${lx * 0.48},${midY + lH * 1.1} ${lx * 0.86},${ly + 0.4} Z`}
            fill={lipLower}
            opacity={lowerOp}
          />
        )}
        {glossOp > 0.01 && (
          <ellipse
            cx={light.x < 0 ? -2.2 : light.x > 0 ? 2.2 : 0}
            cy={midY + lH * 0.56}
            rx={Math.max(2.6, (rx - lx) * 0.14)}
            ry={Math.max(0.85, lH * 0.24)}
            fill={lipGloss}
            opacity={glossOp}
          />
        )}
        <path
          d={`M${lx},${ly} Q${lx * 0.35},${midY + 0.5} 0,${midY + 0.9} Q${rx * 0.35},${midY + 0.5} ${rx},${ry}`}
          fill="none"
          stroke={hasTintedLips ? lipLine : skin.ink}
          strokeWidth={Math.max(1.65, sw * 0.92)}
          strokeLinecap="round"
        />
      </g>
    );

    return (
      <g transform={`translate(${cx},${mouthY}) rotate(${mouthTilt}) scale(${mouthScale * 0.58})`}>
        {m === 'meio_sorriso' && drawClosedLips(-14.5, -0.4, 15.5, -2.2, 0.8, 4.0, 5.2)}
        {m === 'sorriso' && drawClosedLips(-16.5, -2.0, 16.5, -2.0, 1.8, 3.8, 5.0)}
        {m === 'sorriso_suave' && drawClosedLips(-13.2, -1.2, 13.2, -1.2, 1.4, 3.4, 4.6)}
        {m === 'confiante' && drawClosedLips(-14.0, 0.8, 17.5, -3.4, 0.2, 3.8, 4.8)}
        {m === 'sereno_labios' && drawClosedLips(-15.5, -0.3, 15.5, -0.3, 0.6, 5.2, 6.8)}
        {m === 'neutro' && drawClosedLips(-13.5, 0.2, 13.5, 0.2, 0.2, 3.6, 4.8)}
        {m === 'calmo' && drawClosedLips(-14.2, -0.8, 14.2, -0.8, 0.9, 4.0, 5.0)}
        {m === 'serio' && drawClosedLips(-14.5, 1.0, 14.5, 1.0, -0.2, 3.2, 4.4)}
        {m === 'determinado' && (
          <g>
            {drawClosedLips(-15.5, 1.2, 15.5, 0.8, -0.5, 2.8, 4.0)}
            <path d="M-16.5,0.6 L-15,2.2 M16.5,0.2 L15,1.8" stroke={skin.deepAO} strokeWidth="0.9" opacity="0.5" />
          </g>
        )}
        {m === 'ladino' && drawClosedLips(-11.5, 1.6, 17.5, -3.8, 0.4, 3.5, 4.8)}
        {m === 'batom' && (
          <g>
            {drawClosedLips(-16.0, -0.6, 16.0, -0.6, 0.7, 5.4, 6.6)}
            <path d="M-6,-3.8 Q-3,-5.4 0,-3.2 Q3,-5.4 6,-3.8" fill="none" stroke={skin.highlight} strokeWidth="0.9" opacity="0.55" />
          </g>
        )}
        {m === 'triste' && drawClosedLips(-13.5, 2.8, 13.5, 2.8, -1.2, 3.8, 5.2)}
        {m === 'beicinho' && drawClosedLips(-10.5, 1.4, 10.5, 1.4, -0.8, 4.8, 6.8)}
        {m === 'aberto' && (
          <g>
            {underShadow(9, 12.2)}
            <path d="M-16,-2.2 Q0,1.2 16,-2.2 C13.5,8.2 7.5,11.2 0,11.2 C-7.5,11.2 -13.5,8.2 -16,-2.2 Z" fill="#42171d" stroke={lipLine} strokeWidth={Math.max(0.9, sw * 0.65)} />
            <path d="M-13.5,-1.5 Q0,1.0 13.5,-1.5 L11.5,2.4 Q0,3.8 -11.5,2.4 Z" fill="#f5f2eb" />
            <ellipse cx="0" cy="8.2" rx="8.2" ry="3.4" fill="#b85a62" opacity="0.82" />
            <path d="M-16,-2.2 C-8,-6.2 -3,-5.5 0,-3.8 C3,-5.5 8,-6.2 16,-2.2 Q0,0.4 -16,-2.2 Z" fill={lipUpper} opacity={upperOp} />
            <path d="M-10.5,9.5 Q0,13.6 10.5,9.5 Q0,11.2 -10.5,9.5 Z" fill={lipLower} opacity={lowerOp} />
          </g>
        )}
        {m === 'sorriso_gacha' && (
          <g>
            {underShadow(7.5, 11.4)}
            <path d="M-13.5,-1.8 Q0,0.5 13.5,-1.8 C12,7.8 6.5,10.6 0,10.6 C-6.5,10.6 -12,7.8 -13.5,-1.8 Z" fill="#521d26" stroke={lipLine} strokeWidth={Math.max(1.0, sw * 0.72)} />
            <ellipse cx="0" cy="7.2" rx="7.2" ry="3.6" fill="#e07a86" opacity="0.88" />
            <path d="M-10.5,-1.2 Q0,0.8 10.5,-1.2 L9.2,1.6 Q0,2.5 -9.2,1.6 Z" fill="#ffffff" />
          </g>
        )}
        {m === 'risada' && (
          <g>
            {underShadow(10, 14.5)}
            <path d="M-18.5,-3.2 Q0,0.6 18.5,-3.2 C16,10.5 9,13.8 0,13.8 C-9,13.8 -16,10.5 -18.5,-3.2 Z" fill="#381218" stroke={lipLine} strokeWidth={Math.max(0.95, sw * 0.68)} />
            <path d="M-16,-2.4 Q0,0.4 16,-2.4 L14,2.8 Q0,4.2 -14,2.8 Z" fill="#f7f4ee" />
            <path d="M-9,10.4 Q0,6.2 9,10.4 Q0,13.6 -9,10.4 Z" fill="#c2636b" />
            <path d="M-18.5,-3.2 C-9,-6.8 -3,-5.8 0,-4.4 C3,-5.8 9,-6.8 18.5,-3.2 Q0,-0.4 -18.5,-3.2 Z" fill={lipUpper} opacity={upperOp} />
          </g>
        )}
        {m === 'sorriso_dente' && (
          <g>
            {underShadow(9.5, 10.2)}
            <path d="M-17.5,-2.4 Q0,1.4 17.5,-2.4 C15.2,6.4 8.5,8.4 0,8.4 C-8.5,8.4 -15.2,6.4 -17.5,-2.4 Z" fill="#f9f7f2" stroke={lipLine} strokeWidth={Math.max(1.0, sw * 0.72)} />
            <path d="M-14.5,2.4 Q0,4.2 14.5,2.4" fill="none" stroke={lipLine} strokeWidth="0.7" opacity="0.45" />
          </g>
        )}
        {m === 'presa' && (
          <g>
            {drawClosedLips(-14.5, -0.6, 16.5, -2.6, 0.8, 3.8, 5.0)}
            <polygon points="7.2,-0.2 10.8,-0.8 9.2,4.4" fill="#f8f6f0" stroke={lipLine} strokeWidth="0.65" strokeLinejoin="round" />
          </g>
        )}
        {m === 'dupla_presa' && (
          <g>
            {drawClosedLips(-15.5, -1.2, 15.5, -1.2, 0.8, 3.6, 4.8)}
            <polygon points="-10.8,-0.6 -7.2,-0.2 -9.0,4.8" fill="#f8f6f0" stroke={lipLine} strokeWidth="0.65" strokeLinejoin="round" />
            <polygon points="7.2,-0.2 10.8,-0.6 9.0,4.8" fill="#f8f6f0" stroke={lipLine} strokeWidth="0.65" strokeLinejoin="round" />
          </g>
        )}
        {(m === 'surpreso' || m === 'chibi_o' || m === 'bocejo') && (
          <g>
            {underShadow(5.5, m === 'bocejo' ? 12.2 : 9.6)}
            <ellipse cx="0" cy="2.2" rx={m === 'chibi_o' ? 5.2 : 6.8} ry={m === 'bocejo' ? 9.2 : 6.8} fill={lipUpper} opacity={upperOp * 0.85} />
            <ellipse cx="0" cy="2.2" rx={m === 'chibi_o' ? 3.6 : 4.8} ry={m === 'bocejo' ? 7.4 : 4.8} fill="#42171d" stroke={lipLine} strokeWidth="0.9" />
            <ellipse cx="0" cy={m === 'bocejo' ? 6.4 : 4.8} rx="3.2" ry="1.8" fill="#b85a62" opacity="0.7" />
          </g>
        )}
        {m === 'gato' && (
          <g>
            {underShadow(7, 6.8)}
            <path d="M-13,-0.5 Q-6.5,4.2 0,-0.4 Q6.5,4.2 13,-0.5" fill="none" stroke={lipLine} strokeWidth={Math.max(1.1, sw * 0.82)} strokeLinecap="round" strokeLinejoin="round" />
            <ellipse cx="0" cy="3.8" rx="4.6" ry="2.2" fill={lipLower} opacity={lowerOp * 0.72} />
          </g>
        )}
        {m === 'lingua' && (
          <g>
            {drawClosedLips(-14.5, -1.0, 14.5, -1.0, 1.2, 3.6, 4.4)}
            <path d="M-5.5,1.2 C-6,8.2 -3.2,11.2 0.4,11.2 C4.2,11.2 6.8,8.0 6.2,1.0 Z" fill="#cf6b76" stroke={lipLine} strokeWidth="0.85" />
            <line x1="0.4" y1="2.2" x2="0.4" y2="8.2" stroke="#8f3845" strokeWidth="0.8" opacity="0.6" />
          </g>
        )}
        {m === 'ondulado' && (
          <g>
            {underShadow(7, 6.2)}
            <path d="M-14,1.2 Q-7,-2.2 0,1.2 Q7,4.2 14,0.4" fill="none" stroke={lipLine} strokeWidth={Math.max(1.05, sw * 0.78)} strokeLinecap="round" />
          </g>
        )}
        {(m === 'assobio' || m === 'beijo') && (
          <g>
            {underShadow(4.5, 7.2)}
            <ellipse cx="0" cy="1.2" rx={m === 'beijo' ? 6.6 : 5.5} ry={m === 'beijo' ? 5.2 : 4.4} fill={lipLower} opacity={upperOp} />
            <circle cx="0" cy="1.2" r={m === 'beijo' ? 1.8 : 2.6} fill="#42171d" stroke={lipLine} strokeWidth="0.8" />
            <circle cx="-1.8" cy="3.2" r="0.85" fill={lipGloss} opacity={glossOp} />
          </g>
        )}
        {m === 'mordida' && (
          <g>
            {drawClosedLips(-14.5, -0.4, 14.5, -0.4, 0.8, 3.6, 5.4)}
            <rect x="-8" y="-1.0" width="16" height="3.2" rx="1" fill="#f7f4ee" stroke={lipLine} strokeWidth="0.6" />
          </g>
        )}
      </g>
    );
  };

  // --- Primary Face Marks ---
  const renderFaceMarks = (overrideStyle?: string, overrideColor?: string) => {
    const fm = overrideStyle ?? c.faceMark;
    if (!fm || fm === 'nenhum' || fm === 'vitiligo' || fm === 'vitiligo_suave' || fm === 'vitiligo_rosto' || fm === 'vitiligo_corpo') return null;
    const col = overrideColor || c.faceMarkColor || '#e8c78b';
    const scarCore = mixHex(skin.sss, '#9c4549', 0.48);
    const scarHi = shiftColor(c.skinColor, 2, -10, 14);

    switch (fm) {
      case 'sardas':
        return (
          <g fill={mixHex(skin.deepAO, '#7a4424', 0.55)} opacity="0.58">
            {[
              [134, 114, 0.85], [138, 116, 0.75], [142, 115, 0.9], [136, 119, 0.7], [146, 117, 0.75],
              [152, 116, 0.7], [157, 115, 0.75], [160, 117, 0.7], [164, 115, 0.75], [168, 116, 0.7],
              [174, 117, 0.75], [178, 115, 0.9], [182, 116, 0.75], [186, 114, 0.85], [184, 119, 0.7],
            ].map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} />
            ))}
          </g>
        );
      case 'cicatriz_olho':
        return (
          <g strokeLinecap="round" fill="none">
            <path d={`M${eyeRx - 3.5},${browY - 7} Q${eyeRx + 1.2},${eyeY + 1} ${eyeRx + 5.2},${eyeY + 15}`} stroke={scarHi} strokeWidth="2.1" opacity="0.55" />
            <path d={`M${eyeRx - 3.5},${browY - 7} Q${eyeRx + 1.2},${eyeY + 1} ${eyeRx + 5.2},${eyeY + 15}`} stroke={scarCore} strokeWidth="1.1" opacity="0.88" />
          </g>
        );
      case 'cicatriz_nariz':
        return (
          <g strokeLinecap="round" fill="none">
            <path d={`M152,${noseY - 6} Q160,${noseY - 7.5} 168.5,${noseY - 4.5}`} stroke={scarHi} strokeWidth="2.0" opacity="0.55" />
            <path d={`M152,${noseY - 6} Q160,${noseY - 7.5} 168.5,${noseY - 4.5}`} stroke={scarCore} strokeWidth="1.05" opacity="0.86" />
          </g>
        );
      case 'cicatriz_labio':
        return (
          <g strokeLinecap="round" fill="none">
            <path d={`M164.5,${mouthY - 5} L162.8,${mouthY + 6.5}`} stroke={scarHi} strokeWidth="1.8" opacity="0.58" />
            <path d={`M164.5,${mouthY - 5} L162.8,${mouthY + 6.5}`} stroke={scarCore} strokeWidth="0.95" opacity="0.88" />
          </g>
        );
      case 'cicatriz_bochecha':
        return (
          <g strokeLinecap="round" fill="none">
            <path d={`M${eyeLx - 10.5},${eyeY + 10.5} Q${eyeLx - 1.2},${eyeY + 15} ${eyeLx + 5.8},${eyeY + 19.5}`} stroke={scarHi} strokeWidth="1.9" opacity="0.52" />
            <path d={`M${eyeLx - 10.5},${eyeY + 10.5} Q${eyeLx - 1.2},${eyeY + 15} ${eyeLx + 5.8},${eyeY + 19.5}`} stroke={scarCore} strokeWidth="1.0" opacity="0.88" />
          </g>
        );
      case 'cicatriz_x':
        return (
          <g strokeLinecap="round" fill="none">
            <path d={`M${eyeLx - 8},${eyeY + 9} L${eyeLx - 0.6},${eyeY + 17} M${eyeLx - 0.6},${eyeY + 9} L${eyeLx - 8},${eyeY + 17}`} stroke={scarHi} strokeWidth="1.8" opacity="0.5" />
            <path d={`M${eyeLx - 8},${eyeY + 9} L${eyeLx - 0.6},${eyeY + 17} M${eyeLx - 0.6},${eyeY + 9} L${eyeLx - 8},${eyeY + 17}`} stroke={scarCore} strokeWidth="0.95" opacity="0.88" />
          </g>
        );
      case 'bandaid':
        return (
          <g transform={`translate(${cx},${noseY - 4.5}) rotate(-6) scale(0.6)`}>
            <rect x="-15" y="-5" width="30" height="10" rx="4.5" fill="#e9cfb4" stroke={skin.ink} strokeWidth="1.1" />
            <rect x="-6" y="-4" width="12" height="8" rx="1.5" fill="#f4e6d7" />
          </g>
        );
      case 'pinta_olho':
        return <circle cx={eyeRx + 3.5} cy={eyeY + 7.5} r="1.1" fill={skin.ink} opacity="0.88" />;
      case 'pinta_boca':
        return <circle cx="150" cy={mouthY + 3.5} r="1.1" fill={skin.ink} opacity="0.88" />;
      case 'runas':
        return (
          <g stroke={col} fill="none" strokeWidth="1.0" strokeLinecap="round" opacity="0.88">
            <path d="M160,76 L157,82 L160,88 L163,82 Z" />
            <circle cx="160" cy="82" r="0.9" fill={col} stroke="none" />
            <path d={`M${eyeLx - 9},${eyeY + 9.2} L${eyeLx - 3.5},${eyeY + 12.8} L${eyeLx - 8},${eyeY + 17}`} />
            <path d={`M${eyeRx + 9},${eyeY + 9.2} L${eyeRx + 3.5},${eyeY + 12.8} L${eyeRx + 8},${eyeY + 17}`} />
          </g>
        );
      case 'lua_testa':
        return (
          <path d="M162.2,76.5 A5.2,5.2 0 1 0 162.2,86.5 A3.8,3.8 0 1 1 162.2,76.5 Z" fill={col} opacity="0.92" />
        );
      case 'olho_terceiro':
        return (
          <g transform="translate(160,82) scale(0.6)">
            <path d="M-11,0 Q0,-8 11,0 Q0,8 -11,0 Z" fill="#f7f4ef" stroke={skin.ink} strokeWidth="1.4" />
            <circle cx="0" cy="0" r="4.2" fill={col} />
            <ellipse cx="0" cy="0" rx="1.4" ry="3.2" fill="#0b0e17" />
            <circle cx="-1.3" cy="-1.3" r="1.0" fill="#ffffff" />
          </g>
        );
      case 'escamas':
        return (
          <g fill="none" stroke={col} strokeWidth="0.85" opacity="0.65" clipPath={`url(#faceClip_${uid})`}>
            {[0, 1, 2].map((r) =>
              [0, 1, 2].map((k) => (
                <path key={`l${r}${k}`} d={`M${127 + k * 4.5 + (r % 2) * 2.2},${112 + r * 4} A2.4,2.4 0 0 0 ${131.5 + k * 4.5 + (r % 2) * 2.2},${112 + r * 4}`} />
              ))
            )}
            {[0, 1, 2].map((r) =>
              [0, 1, 2].map((k) => (
                <path key={`r${r}${k}`} d={`M${193 - k * 4.5 - (r % 2) * 2.2},${112 + r * 4} A2.4,2.4 0 0 1 ${188.5 - k * 4.5 - (r % 2) * 2.2},${112 + r * 4}`} />
              ))
            )}
          </g>
        );
      case 'rachaduras':
        return (
          <g fill="none" stroke={col} strokeWidth="0.9" strokeLinecap="round" opacity="0.82">
            <path d={`M${eyeRx + 9},${eyeY - 10} L${eyeRx + 5},${eyeY - 3.5} L${eyeRx + 8},${eyeY + 4.5} L${eyeRx + 3.5},${eyeY + 14}`} />
            <path d={`M${eyeRx + 5},${eyeY - 3.5} L${eyeRx + 11.5},${eyeY + 0.6}`} strokeWidth="0.65" />
          </g>
        );
      case 'coracao_bochecha':
        return (
          <path
            d={`M${eyeRx + 7},${eyeY + 14} C${eyeRx + 3.5},${eyeY + 11} ${eyeRx + 4},${eyeY + 7.5} ${eyeRx + 7},${eyeY + 9.8} C${eyeRx + 10},${eyeY + 7.5} ${eyeRx + 10.5},${eyeY + 11} ${eyeRx + 7},${eyeY + 14} Z`}
            fill={col}
            opacity="0.86"
          />
        );
      case 'estrela_bochecha':
        return (
          <polygon
            points={Array.from({ length: 10 }, (_, i) => {
              const a = (i * Math.PI) / 5 - Math.PI / 2;
              const r = i % 2 === 0 ? 3.2 : 1.5;
              return `${eyeRx + 7 + Math.cos(a) * r},${eyeY + 11 + Math.sin(a) * r}`;
            }).join(' ')}
            fill={col}
            opacity="0.88"
          />
        );
      case 'lagrimas':
        return (
          <g fill="#bae6fd" opacity="0.78">
            <path d={`M${eyeLx + 3.5},${eyeY + 4} C${eyeLx + 2.3},${eyeY + 9.2} ${eyeLx + 1.2},${eyeY + 14} ${eyeLx + 3.5},${eyeY + 15} C${eyeLx + 5.8},${eyeY + 14} ${eyeLx + 4.6},${eyeY + 9.2} ${eyeLx + 3.5},${eyeY + 4} Z`} />
            <path d={`M${eyeRx - 3.5},${eyeY + 4} C${eyeRx - 4.6},${eyeY + 8.6} ${eyeRx - 5.8},${eyeY + 12} ${eyeRx - 3.5},${eyeY + 13.2} C${eyeRx - 1.2},${eyeY + 12} ${eyeRx - 2.3},${eyeY + 8.6} ${eyeRx - 3.5},${eyeY + 4} Z`} />
          </g>
        );
      case 'tatuagem_tribo':
        return (
          <g stroke={col} fill="none" strokeWidth="1.2" strokeLinecap="round" opacity="0.85">
            <path d={`M${eyeLx - 12},${eyeY + 8} L${eyeLx - 4},${eyeY + 12} L${eyeLx - 9},${eyeY + 16}`} />
            <path d={`M${eyeRx + 12},${eyeY + 8} L${eyeRx + 4},${eyeY + 12} L${eyeRx + 9},${eyeY + 16}`} />
          </g>
        );
      case 'garras':
        return (
          <g stroke={scarCore} fill="none" strokeWidth="1.15" strokeLinecap="round" opacity="0.86">
            <path d={`M${eyeRx - 2},${eyeY + 5} L${eyeRx + 6},${eyeY + 16}`} />
            <path d={`M${eyeRx + 2},${eyeY + 4} L${eyeRx + 10},${eyeY + 15}`} />
            <path d={`M${eyeRx + 6},${eyeY + 3} L${eyeRx + 13},${eyeY + 13}`} />
          </g>
        );
      case 'estrelinhas':
        return (
          <g fill={col} opacity="0.9">
            {[
              [eyeLx - 6, eyeY + 11, 2.2],
              [eyeRx + 6, eyeY + 11, 2.2],
              [eyeRx + 10, eyeY + 14.5, 1.4],
            ].map(([x, y, r], i) => (
              <polygon key={i} points={`${x},${y - r} ${x + r * 0.3},${y - r * 0.3} ${x + r},${y} ${x + r * 0.3},${y + r * 0.3} ${x},${y + r} ${x - r * 0.3},${y + r * 0.3} ${x - r},${y} ${x - r * 0.3},${y - r * 0.3}`} />
            ))}
          </g>
        );
      case 'borboleta':
        return (
          <g transform={`translate(${eyeRx + 7},${eyeY + 11}) scale(0.75)`} fill={col} opacity="0.88">
            <ellipse cx="-2.4" cy="-1.2" rx="2.6" ry="2.0" transform="rotate(-24 -2.4 -1.2)" />
            <ellipse cx="2.4" cy="-1.2" rx="2.6" ry="2.0" transform="rotate(24 2.4 -1.2)" />
            <ellipse cx="-1.8" cy="1.8" rx="1.8" ry="1.4" />
            <ellipse cx="1.8" cy="1.8" rx="1.8" ry="1.4" />
          </g>
        );
      case 'grafismo_indigena':
        return (
          <g stroke={c.faceMarkColor || '#991b1b'} fill="none" strokeWidth="1.45" strokeLinecap="round" opacity="0.88">
            <path d={`M${eyeLx - 13},${eyeY + 10} L${eyeLx - 2},${eyeY + 10} M${eyeLx - 12},${eyeY + 14} L${eyeLx - 4},${eyeY + 14}`} />
            <path d={`M${eyeRx + 13},${eyeY + 10} L${eyeRx + 2},${eyeY + 10} M${eyeRx + 12},${eyeY + 14} L${eyeRx + 4},${eyeY + 14}`} />
            <path d={`M156,74 L160,78 L164,74 M160,78 L160,84`} />
          </g>
        );
      case 'bindi_tilak':
        return (
          <g>
            <path d="M160,74 C162,78 162,82 160,85 C158,82 158,78 160,74 Z" fill={c.faceMarkColor || '#dc2626'} />
            <circle cx="160" cy="81.5" r="1.15" fill="#facc15" />
          </g>
        );
      case 'henna_mehndi':
        return (
          <g stroke={c.faceMarkColor || '#7c2d12'} fill="none" strokeWidth="0.9" opacity="0.72" strokeLinecap="round">
            <path d="M155,78 Q160,72 165,78 Q160,84 155,78 Z" />
            <circle cx="160" cy="78" r="1.2" fill={c.faceMarkColor || '#7c2d12'} stroke="none" />
          </g>
        );
      case 'blush_coracao':
        return (
          <g fill={col} opacity="0.88">
            <path d={`M${eyeLx - 5},${eyeY + 13.5} C${eyeLx - 8},${eyeY + 10.5} ${eyeLx - 7.5},${eyeY + 7.5} ${eyeLx - 5},${eyeY + 9.6} C${eyeLx - 2.5},${eyeY + 7.5} ${eyeLx - 2},${eyeY + 10.5} ${eyeLx - 5},${eyeY + 13.5} Z`} />
            <path d={`M${eyeRx + 5},${eyeY + 13.5} C${eyeRx + 2},${eyeY + 10.5} ${eyeRx + 2.5},${eyeY + 7.5} ${eyeRx + 5},${eyeY + 9.6} C${eyeRx + 7.5},${eyeY + 7.5} ${eyeRx + 8},${eyeY + 10.5} ${eyeRx + 5},${eyeY + 13.5} Z`} />
          </g>
        );
      case 'blush_fita':
        return (
          <g transform={`translate(${eyeRx + 6},${eyeY + 12}) rotate(-14)`}>
            <rect x="-7.5" y="-2.8" width="15" height="5.6" rx="2.4" fill={col || '#f4d6be'} stroke={skin.ink} strokeWidth="0.9" />
            <rect x="-2.8" y="-2.2" width="5.6" height="4.4" rx="1" fill="#ffffff" opacity="0.55" />
          </g>
        );
      case 'sardas_douradas':
        return (
          <g fill="#facc15" opacity="0.85">
            {[
              [136, 115, 0.95], [142, 117, 0.85], [148, 115, 0.8], [156, 116, 0.85],
              [164, 116, 0.85], [172, 115, 0.8], [178, 117, 0.85], [184, 115, 0.95],
            ].map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} />
            ))}
          </g>
        );
      default:
        return null;
    }
  };

  // --- Secondary Stackable Face Details ---
  const renderFaceDetails = (overrideStyle?: string, overrideColor?: string) => {
    const fd = overrideStyle ?? c.faceDetail;
    if (!fd || fd === 'nenhum' || fd === 'rubor_nariz' || fd === 'pinta_pescoco' || fd === 'tatuagem_pescoco') {
      return null;
    }
    const metal = '#d8dfe8';
    const metalDk = '#525f75';
    const fCol = overrideColor || c.faceDetailColor || mixHex(skin.deepAO, '#7a4424', 0.55);

    switch (fd) {
      case 'sardas_douradas':
        return (
          <g fill="#facc15" opacity="0.88">
            {[
              [136, 115, 0.95], [142, 117, 0.85], [148, 115, 0.8], [156, 116, 0.85],
              [164, 116, 0.85], [172, 115, 0.8], [178, 117, 0.85], [184, 115, 0.95],
            ].map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} />
            ))}
          </g>
        );
      case 'sardas_leves':
        return (
          <g fill={fCol} opacity="0.46">
            {[
              [136, 115, 0.7], [141, 117, 0.65], [146, 115.5, 0.7], [156.5, 116, 0.6], [163.5, 116, 0.6],
              [174, 115.5, 0.7], [179, 117, 0.65], [184, 115, 0.7],
            ].map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} />
            ))}
          </g>
        );
      case 'sardas_intensas':
        return (
          <g fill={fCol} opacity="0.62">
            {[
              [131, 113, 0.75], [135, 117, 0.8], [139, 114, 0.65], [143, 118, 0.75], [147, 115, 0.8],
              [152, 117, 0.7], [157, 115, 0.75], [161, 117, 0.7], [166, 115, 0.75], [171, 117, 0.7],
              [176, 115, 0.8], [181, 118, 0.75], [185, 114, 0.65], [189, 117, 0.8],
            ].map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} />
            ))}
          </g>
        );
      case 'pinta_olho':
        return <circle cx={eyeLx - 3.5} cy={eyeY + 7} r="1.05" fill={skin.ink} opacity="0.88" />;
      case 'pinta_boca':
        return <circle cx="170" cy={mouthY + 3} r="1.05" fill={skin.ink} opacity="0.88" />;
      case 'piercing_nariz':
        return (
          <g>
            <circle cx={163.8} cy={noseY - 0.5} r="1.05" fill={metal} stroke={metalDk} strokeWidth="0.4" />
            <circle cx={163.5} cy={noseY - 0.75} r="0.38" fill="#ffffff" />
          </g>
        );
      case 'piercing_septo':
        return (
          <path
            d={`M158.1,${noseY + 1.1} A2.0,2.0 0 1 0 161.9,${noseY + 1.1}`}
            fill="none"
            stroke={c.earringsColor || '#d4ad55'}
            strokeWidth="1.05"
            strokeLinecap="round"
          />
        );
      case 'piercing_sobrancelha':
        return (
          <g fill={metal} stroke={metalDk} strokeWidth="0.4">
            <line x1={eyeRx + 8} y1={browY - 3} x2={eyeRx + 7} y2={browY + 2.3} stroke={metalDk} strokeWidth="0.95" />
            <circle cx={eyeRx + 8} cy={browY - 3} r="0.95" />
            <circle cx={eyeRx + 7} cy={browY + 2.3} r="0.95" />
          </g>
        );
      case 'piercing_labio':
        return (
          <g>
            <path
              d={`M164.6,${mouthY + 0.9} C165.8,${mouthY + 2.6} 165.8,${mouthY + 4.8} 164.4,${mouthY + 5.1}`}
              fill="none"
              stroke={metal}
              strokeWidth="1.05"
              strokeLinecap="round"
            />
            <circle cx="165" cy={mouthY + 4} r="0.65" fill="#ffffff" opacity="0.85" />
          </g>
        );
      case 'piercing_duplo':
        return (
          <g fill="none" stroke={metal} strokeWidth="1.05" strokeLinecap="round">
            <path d={`M155.4,${mouthY + 0.9} C154.2,${mouthY + 2.6} 154.2,${mouthY + 4.8} 155.6,${mouthY + 5.1}`} />
            <path d={`M164.6,${mouthY + 0.9} C165.8,${mouthY + 2.6} 165.8,${mouthY + 4.8} 164.4,${mouthY + 5.1}`} />
          </g>
        );
      case 'piercing_ponte':
        return (
          <g fill={metal} stroke={metalDk} strokeWidth="0.45">
            <line x1="156.5" y1={eyeY + 0.5} x2="163.5" y2={eyeY + 0.5} stroke={metalDk} strokeWidth="0.9" />
            <circle cx="156.5" cy={eyeY + 0.5} r="0.95" />
            <circle cx="163.5" cy={eyeY + 0.5} r="0.95" />
          </g>
        );
      case 'pinta_testa':
        return <circle cx="160" cy={browY - 8} r="1.25" fill={skin.ink} opacity="0.88" />;
      case 'rubor_bochecha':
        return (
          <g fill={c.blushColor || '#e06c75'} opacity="0.34">
            <ellipse cx={eyeLx - 2} cy={eyeY + 11.5} rx="8.5" ry="3.8" />
            <ellipse cx={eyeRx + 2} cy={eyeY + 11.5} rx="8.5" ry="3.8" />
          </g>
        );
      case 'brilho_nariz':
        return <ellipse cx={cx} cy={noseY - 1.2} rx="2.1" ry="1.15" fill="#ffffff" opacity="0.72" />;
      case 'aparelho_auditivo':
        return (
          <g stroke={skin.ink} strokeWidth="0.75">
            <path d={`M${AVATAR_ANCHORS.earRx - 1},${eyeY - 1} C${AVATAR_ANCHORS.earRx + 5.5},${eyeY - 2} ${AVATAR_ANCHORS.earRx + 6},${eyeY + 9} ${AVATAR_ANCHORS.earRx + 1.5},${eyeY + 12}`} fill="none" stroke={c.faceDetailColor || '#38bdf8'} strokeWidth="2.4" strokeLinecap="round" />
            <circle cx={AVATAR_ANCHORS.earRx - 0.5} cy={eyeY + 9} r="1.6" fill={c.faceDetailColor || '#38bdf8'} />
          </g>
        );
      case 'bandaid_bochecha':
        return (
          <g transform={`translate(${eyeLx - 5},${eyeY + 12}) rotate(14)`}>
            <rect x="-7.5" y="-2.8" width="15" height="5.6" rx="2.4" fill="#e9cfb4" stroke={skin.ink} strokeWidth="0.9" />
            <rect x="-2.6" y="-2.1" width="5.2" height="4.2" rx="0.9" fill="#f8ede0" stroke="none" />
          </g>
        );
      default:
        return null;
    }
  };

  const camCy = 112;

  // Camera + pose transform chain
  const cameraTransform = [
    `translate(${cx}, ${camCy + camY})`,
    `scale(${flipX ? -zoom : zoom}, ${zoom})`,
    `translate(-${cx}, -${camCy})`,
  ].join(' ');

  const buildSculptTransform = (key: string, px: number, py: number): string | undefined => {
    const s = c.sculptOffsets?.[key];
    if (!s) return undefined;
    const dx = s.dx ?? 0;
    const dy = s.dy ?? 0;
    const sx = Math.max(0.08, s.sx ?? 1);
    const sy = Math.max(0.08, s.sy ?? 1);
    const rot = s.rot ?? 0;
    if (dx === 0 && dy === 0 && sx === 1 && sy === 1 && rot === 0) return undefined;
    return [
      `translate(${px + dx}, ${py + dy})`,
      rot ? `rotate(${rot})` : '',
      sx !== 1 || sy !== 1 ? `scale(${sx}, ${sy})` : '',
      `translate(${-px}, ${-py})`,
    ]
      .filter(Boolean)
      .join(' ');
  };

  const scHead = c.sculptOffsets?.head;
  const headTransform = [
    `translate(${cx + poseMeta.headX + (scHead?.dx ?? 0)}, ${AVATAR_ANCHORS.headPivotY + poseMeta.headY + (scHead?.dy ?? 0)})`,
    `rotate(${poseMeta.headTilt + (scHead?.rot ?? 0)})`,
    `scale(${(c.headScale ?? 1) * Math.max(0.08, scHead?.sx ?? 1)}, ${(c.headScale ?? 1) * Math.max(0.08, scHead?.sy ?? 1)})`,
    `translate(-${cx}, -${AVATAR_ANCHORS.headPivotY})`,
  ].join(' ');
  const fullHeadTransform = [headTransform, HEAD_PROPORTION_XF].filter(Boolean).join(' ');
  const anatomy = computeAvatarAnatomy(c);
  const rigWorld = poseInteractive?.enabled ? computeRigWorldState(anatomy, rigPose) : null;
  const fullBodyCtx = { c, pose: rigPose, skin, sw, shadowScale, hidden };

  const pelvisPivot = anatomy.JOINTS.pelvisCenter;
  const pelvisTransform = `translate(${(pelvisPivot.x + rigPose.rootOffset.x).toFixed(2)},${(pelvisPivot.y + rigPose.rootOffset.y).toFixed(2)}) rotate(${rigPose.joints.pelvis}) translate(${(-pelvisPivot.x).toFixed(2)},${(-pelvisPivot.y).toFixed(2)})`;
  const torsoTransform = `translate(${cx},${anatomy.waistY}) rotate(${rigPose.joints.torso}) translate(${-cx},${-anatomy.waistY})`;
  const neckTransform = `translate(${anatomy.JOINTS.neckBase.x},${anatomy.JOINTS.neckBase.y}) rotate(${rigPose.joints.neck}) translate(${-anatomy.JOINTS.neckBase.x},${-anatomy.JOINTS.neckBase.y})`;
  const headRigTransform = `translate(${cx},${anatomy.neckTopY}) rotate(${rigPose.joints.head}) translate(${-cx},${-anatomy.neckTopY})`;
  const hairBackSwayTransform = rigPose.joints.hairBack
    ? `translate(${cx},86) rotate(${rigPose.joints.hairBack}) translate(${-cx},-86)`
    : undefined;

  const scBody = c.sculptOffsets?.body;
  const bodyScaleX = (c.bodyScale ?? 1) * Math.max(0.08, scBody?.sx ?? 1);
  const bodyScaleY = (c.bodyScale ?? 1) * Math.max(0.08, scBody?.sy ?? 1);
  const bodyDx = scBody?.dx ?? 0;
  const bodyDy = scBody?.dy ?? 0;
  const bodyRot = scBody?.rot ?? 0;
  const bodyScaleTransform =
    bodyScaleX !== 1 || bodyScaleY !== 1 || bodyDx !== 0 || bodyDy !== 0 || bodyRot !== 0
      ? [
          `translate(${cx + bodyDx}, ${AVATAR_ANCHORS.bodyPivotY + bodyDy})`,
          bodyRot ? `rotate(${bodyRot})` : '',
          bodyScaleX !== 1 || bodyScaleY !== 1 ? `scale(${bodyScaleX}, ${bodyScaleY})` : '',
          `translate(-${cx}, -${AVATAR_ANCHORS.bodyPivotY})`,
        ]
          .filter(Boolean)
          .join(' ')
      : undefined;

  const scFace = buildSculptTransform('face', cx, 112);
  const scEars = buildSculptTransform('ears', cx, 110);
  const scEarLeft = buildSculptTransform('ear_left', 125, 112);
  const scEarRight = buildSculptTransform('ear_right', 195, 112);
  const scEyes = buildSculptTransform('eyes', cx, eyeY);
  const scEyeLeft = buildSculptTransform('eye_left', eyeLx, eyeY);
  const scEyeRight = buildSculptTransform('eye_right', eyeRx, eyeY);
  const scBrows = buildSculptTransform('brows', cx, browY);
  const scBrowLeft = buildSculptTransform('brow_left', eyeLx, browY);
  const scBrowRight = buildSculptTransform('brow_right', eyeRx, browY);
  const scNose = buildSculptTransform('nose', cx, noseY);
  const scMouth = buildSculptTransform('mouth', cx, mouthY);
  const scHair = buildSculptTransform('hair', cx, 86);
  const scHairBack = buildSculptTransform('hair_back', cx, 134);
  const scHairSide = buildSculptTransform('hair_side', cx, 110);
  const scHairFront = buildSculptTransform('hair_front', cx, 74);
  const scHairTop = buildSculptTransform('hair_top', cx, 48);

  const bodyContours = getBodyContourPaths(c);

  const modeCursor =
    sculptInteractive?.toolMode === 'move'
      ? 'cursor-move'
      : 'cursor-grab active:cursor-grabbing';

  const renderContourHit = (
    partId: SculptPartId,
    d: string,
    hitWidth = 11,
    cursor = modeCursor
  ) => {
    if (!sculptInteractive?.enabled) return null;

    return (
      <path
        data-sculpt-ui="true"
        data-sculpt-part={partId}
        d={d}
        fill="none"
        stroke="transparent"
        strokeWidth={hitWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cursor}
        onPointerEnter={() => sculptInteractive.onHoverPart(partId)}
        onPointerLeave={() => sculptInteractive.onHoverPart(null)}
        onPointerDown={(e) => sculptInteractive.onLineartPointerDown(partId, e)}
      />
    );
  };

  const hairLayerInteractiveProps = (
    partId: 'hair_back' | 'hair_side' | 'hair_front' | 'hair_top',
    isPresent: boolean
  ) => {
    if (!sculptInteractive?.enabled || !isPresent) return {};
    const solo = sculptInteractive.soloHairLayer;
    if (solo && solo !== partId) {
      return { style: { pointerEvents: 'none' as const } };
    }
    return {
      'data-sculpt-part': partId,
      className: modeCursor,
      onPointerEnter: () => sculptInteractive.onHoverPart(partId),
      onPointerLeave: () => sculptInteractive.onHoverPart(null),
      onPointerDown: (e: React.PointerEvent<SVGGElement>) =>
        sculptInteractive.onLineartPointerDown(partId, e),
    };
  };

  const buildLayerTransform = (key: string, px: number, py: number): string | undefined => {
    const t = c.layerTransforms?.[key];
    if (!t) return undefined;
    const dx = (t.dx ?? 0) * 0.6;
    const dy = (t.dy ?? 0) * 0.6;
    const sc = Math.max(0.08, t.scale ?? 1);
    const rot = t.rotate ?? 0;
    const sk = t.skewX ?? 0;
    const mir = Boolean(t.mirror);
    if (dx === 0 && dy === 0 && sc === 1 && rot === 0 && sk === 0 && !mir) return undefined;
    return [
      `translate(${px + dx}, ${py + dy})`,
      rot ? `rotate(${rot})` : '',
      sk ? `skewX(${sk})` : '',
      `scale(${mir ? -sc : sc}, ${sc})`,
      `translate(${-px}, ${-py})`,
    ]
      .filter(Boolean)
      .join(' ');
  };

  const xfHair = buildLayerTransform('cabelo', cx, 88);
  const xfHairBack = buildLayerTransform('cabelo_tras', cx, 134);
  const xfHairSide = buildLayerTransform('cabelo_lados', cx, 110);
  const xfHairFront = buildLayerTransform('cabelo_franja', cx, 74);
  const xfHairTop = buildLayerTransform('cabelo_topo', cx, 48);
  const xfEyes = buildLayerTransform('olhos', cx, eyeY);
  const xfAccessories = buildLayerTransform('acessorios', cx, 122);
  const xfHeadgear = buildLayerTransform('chapeu', cx, 62);
  const xfGlasses = buildLayerTransform('oculos', cx, eyeY);
  const xfMouth = buildLayerTransform('boca', cx, mouthY);

  const customLayers = c.customPicrewLayers || {};
  const customSlots = (['fundo', 'corpo', 'roupa', 'rosto', 'cabelo', 'acessorios'] as const).filter(
    (k) => Boolean(customLayers[k]?.dataUrl)
  );

  const renderCustomPicrewLayer = (slot: 'fundo' | 'corpo' | 'roupa' | 'rosto' | 'cabelo' | 'acessorios') => {
    const layer = customLayers[slot];
    if (!layer?.dataUrl) return null;
    const sc = clamp(layer.scale ?? 1, 0.4, 1.8);
    const dy = clamp(layer.offsetY ?? 0, -80, 80);
    const op = clamp(layer.opacity ?? 1, 0.05, 1);
    return (
      <g
        transform={`translate(${cx}, ${112 + dy}) scale(${sc}) translate(${-cx}, -112)`}
        opacity={op}
        pointerEvents="none"
      >
        <image
          href={layer.dataUrl}
          x={72}
          y={24}
          width={176}
          height={176}
          preserveAspectRatio="xMidYMid meet"
          filter={`url(#tintLayer_${uid}_${slot})`}
        />
      </g>
    );
  };

  const accDirectProps = (id: EditableAccessoryId) => {
    const enabled = Boolean(accessoryInteractive?.enabled && isAccessoryEquipped(c, id));
    if (!enabled) return {};
    return {
      'data-acc-id': id,
      style: { cursor: 'move', pointerEvents: 'visiblePainted' as const },
      onPointerDown: (e: React.PointerEvent<SVGGElement>) => {
        e.stopPropagation();
        accessoryInteractive?.onAccessoryPointerDown(id, 'move', e);
      },
    };
  };

  const renderExtraPartContent = (part: CharacterExtraPart) => {
    const col = part.color;
    const pHair = col ? deriveHairRamp(col, c.hairTipColor, c.hairHighlightColor) : hair;
    const localHairCtx: HairRenderCtx = {
      ...hairCtx,
      hair: pHair,
      c: {
        ...hairCtx.c,
        hairBack: part.kind === 'hairBack' ? part.styleId : 'nenhum',
        hairFront: part.kind === 'hairFront' ? part.styleId : 'nenhum',
        hairSide: part.kind === 'hairSide' ? part.styleId : 'nenhum',
        hairAhoge: part.kind === 'hairAhoge' ? part.styleId : 'nenhum',
        hairTop: part.kind === 'hairTop' ? part.styleId : 'nenhum',
        ...(col ? { hairColor: col, hairTipColor: col } : {}),
      },
    };
    const localHeadAccCtx: AccRenderCtx = {
      ...headAccCtx,
      c: {
        ...headAccCtx.c,
        glasses: part.kind === 'glasses' ? part.styleId : 'nenhum',
        headgear: part.kind === 'headgear' ? part.styleId : 'nenhum',
        earrings: part.kind === 'earrings' ? part.styleId : 'nenhum',
        ...(col
          ? {
              glassesColor: part.kind === 'glasses' ? col : headAccCtx.c.glassesColor,
              headgearColor: part.kind === 'headgear' ? col : headAccCtx.c.headgearColor,
              earringsColor: part.kind === 'earrings' ? col : headAccCtx.c.earringsColor,
            }
          : {}),
      },
    };
    const localHybridCtx: HybridRenderCtx = {
      ...hybridCtx,
      cfg: {
        ...hybridCtx.cfg,
        hybridHorns: part.kind === 'hybridHorns' ? part.styleId : 'nenhum',
        hybridWings: part.kind === 'hybridWings' ? part.styleId : 'nenhum',
        hybridMark: part.kind === 'hybridMark' ? part.styleId : 'nenhum',
        ...(col
          ? {
              hybridHornsColor: part.kind === 'hybridHorns' ? col : hybridCtx.cfg.hybridHornsColor,
              hybridWingsColor: part.kind === 'hybridWings' ? col : hybridCtx.cfg.hybridWingsColor,
              hybridMarkColor: part.kind === 'hybridMark' ? col : hybridCtx.cfg.hybridMarkColor,
            }
          : {}),
      },
    };
    switch (part.kind) {
      case 'eyes':
        return renderEye('left', part.styleId, col);
      case 'eyebrows':
        return renderEyebrows('left', part.styleId, col);
      case 'nose':
        return renderNose(part.styleId);
      case 'mouth':
        return renderMouth(part.styleId);
      case 'ears':
        return renderSideEars('left', part.styleId);
      case 'faceMark':
        return renderFaceMarks(part.styleId, col);
      case 'facialHair':
        return renderFacialHair(part.styleId);
      case 'makeup':
        return renderMakeup(part.styleId, col);
      case 'faceDetail':
        return renderFaceDetails(part.styleId, col);
      case 'hairBack':
        return <g transform={HEAD_SUBMODULE_XF}>{renderHairBack(localHairCtx)}</g>;
      case 'hairFront':
        return <g transform={HEAD_SUBMODULE_XF}>{renderHairFront(localHairCtx)}</g>;
      case 'hairSide':
        return <g transform={HEAD_SUBMODULE_XF}>{renderHairSide(localHairCtx)}</g>;
      case 'hairAhoge':
        return <g transform={HEAD_SUBMODULE_XF}>{renderHairAhoge(localHairCtx)}</g>;
      case 'hairTop':
        return <g transform={HEAD_SUBMODULE_XF}>{renderAnimalEars(localHairCtx)}</g>;
      case 'glasses':
        return <g transform={HEAD_SUBMODULE_XF}>{renderGlasses(localHeadAccCtx)}</g>;
      case 'headgear':
        return <g transform={HEAD_SUBMODULE_XF}>{renderHeadgear(localHeadAccCtx)}</g>;
      case 'earrings':
        return <g transform={HEAD_SUBMODULE_XF}>{renderEarrings(localHeadAccCtx)}</g>;
      case 'necklace':
        return renderNeckAccessoriesOnly({
          ...outfitCtx,
          c: { ...outfitCtx.c, necklace: part.styleId, ...(col ? { necklaceColor: col } : {}) },
        });
      case 'backAccessory':
        return renderBackAccessory({
          ...outfitCtx,
          c: { ...outfitCtx.c, backAccessory: part.styleId, ...(col ? { backAccessoryColor: col } : {}) },
        });
      case 'hybridHorns':
        return renderHybridHorns(localHybridCtx);
      case 'hybridWings':
        return renderHybridShoulderWings(localHybridCtx);
      case 'hybridMark':
        return renderHybridMarks(localHybridCtx);
      case 'hybridTail':
        return renderHybridTail({
          ...fullBodyCtx,
          c: { ...fullBodyCtx.c, hybridTail: part.styleId, ...(col ? { hybridTailColor: col } : {}) },
        });
      case 'outfit':
        return renderTorsoClothingOnly({
          ...outfitCtx,
          c: { ...outfitCtx.c, outfit: part.styleId, ...(col ? { outfitColor: col } : {}) },
        });
      case 'outerwear':
        return renderTorsoOuterwearAndHarness({
          ...fullBodyCtx,
          c: { ...fullBodyCtx.c, outerwear: part.styleId, ...(col ? { outerwearColor: col } : {}) },
        });
      case 'bottomOutfit':
        return renderPelvisAndSkirts({
          ...fullBodyCtx,
          c: { ...fullBodyCtx.c, bottomOutfit: part.styleId, ...(col ? { bottomColor: col } : {}) },
        });
      case 'effect':
        return renderEffect({ ...accCtx, c: { ...accCtx.c, effect: part.styleId } });
      default:
        return null;
    }
  };

  const renderExtraParts = (layerFilter: 'back' | 'front') => {
    const list = (c.extraParts ?? []).filter((p) => (p.layerOrder ?? 'front') === layerFilter);
    if (list.length === 0) return null;
    const pivotX = 160;
    const pivotY = 104;
    return (
      <g data-export-part={`extra_parts_${layerFilter}`}>
        {list.map((part) => {
          const isSelected = Boolean(extraPartInteractive?.enabled && extraPartInteractive.selectedId === part.id);
          const scaleX = (part.flipX ? -1 : 1) * (part.sx || 1);
          const scaleY = part.sy || 1;
          const xf = `translate(${part.dx.toFixed(1)}, ${part.dy.toFixed(1)}) translate(${pivotX}, ${pivotY}) rotate(${part.rot.toFixed(1)}) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}) translate(${-pivotX}, ${-pivotY})`;
          return (
            <g
              key={part.id}
              data-extra-part-id={part.id}
              transform={xf}
              opacity={part.opacity ?? 1}
              style={
                extraPartInteractive?.enabled
                  ? { cursor: 'move', pointerEvents: 'visiblePainted' }
                  : undefined
              }
              onPointerDown={
                extraPartInteractive?.enabled
                  ? (e) => {
                      e.stopPropagation();
                      extraPartInteractive.onExtraPartPointerDown(part.id, e);
                    }
                  : undefined
              }
            >
              {renderExtraPartContent(part)}
              {isSelected && (
                <circle
                  cx={pivotX}
                  cy={pivotY}
                  r="14"
                  fill="rgba(56,189,248,0.12)"
                  stroke="#38bdf8"
                  strokeWidth="1.4"
                  strokeDasharray="3 2"
                  data-sculpt-ui="true"
                />
              )}
            </g>
          );
        })}
      </g>
    );
  };

  const renderAccessoryGizmoForBone = (boneSvgId: string) => {
    if (!accessoryInteractive?.enabled || !accessoryInteractive.selectedId) return null;
    const id = accessoryInteractive.selectedId;
    if (!isAccessoryEquipped(c, id)) return null;
    const spec = EDITABLE_ACCESSORY_SPECS[id];
    if (spec.parentBoneSvgId !== boneSvgId) return null;
    const xf = getAccessoryTransform(c, id);
    const cxG = spec.ax + xf.dx;
    const cyG = spec.ay + xf.dy;
    const hw = spec.boxW * xf.sx * 0.5;
    const hh = spec.boxH * xf.sy * 0.5;
    const hr = 3.4;
    const onH = (handle: AccessoryGizmoHandle) => (e: React.PointerEvent<SVGElement>) => {
      e.stopPropagation();
      accessoryInteractive.onAccessoryPointerDown(id, handle, e);
    };
    return (
      <g
        data-sculpt-ui="true"
        data-acc-gizmo={id}
        transform={`translate(${cxG.toFixed(2)},${cyG.toFixed(2)}) rotate(${xf.rot.toFixed(1)})`}
      >
        <rect
          x={-hw}
          y={-hh}
          width={hw * 2}
          height={hh * 2}
          rx="2.5"
          fill="rgba(56,189,248,0.06)"
          stroke="#38bdf8"
          strokeWidth="1.2"
          strokeDasharray="3.5 2.5"
          style={{ cursor: 'move' }}
          onPointerDown={onH('move')}
        />
        <line x1="0" y1={-hh} x2="0" y2={-hh - 14} stroke="#38bdf8" strokeWidth="1.2" />
        <circle
          cx="0"
          cy={-hh - 17}
          r={hr + 0.8}
          fill="#0f172a"
          stroke="#38bdf8"
          strokeWidth="1.5"
          data-acc-handle="rotate"
          style={{ cursor: 'grab' }}
          onPointerDown={onH('rotate')}
        />
        {(
          [
            ['nw', -hw, -hh, 'nwse-resize'],
            ['ne', hw, -hh, 'nesw-resize'],
            ['sw', -hw, hh, 'nesw-resize'],
            ['se', hw, hh, 'nwse-resize'],
          ] as const
        ).map(([h, hx, hy, cur]) => (
          <rect
            key={h}
            x={hx - hr}
            y={hy - hr}
            width={hr * 2}
            height={hr * 2}
            rx="1.2"
            fill="#ffffff"
            stroke="#0284c7"
            strokeWidth="1.3"
            data-acc-handle={h}
            style={{ cursor: cur }}
            onPointerDown={onH(h)}
          />
        ))}
        {(
          [
            ['n', 0, -hh, 'ns-resize'],
            ['s', 0, hh, 'ns-resize'],
            ['w', -hw, 0, 'ew-resize'],
            ['e', hw, 0, 'ew-resize'],
          ] as const
        ).map(([h, hx, hy, cur]) => (
          <circle
            key={h}
            cx={hx}
            cy={hy}
            r={hr * 0.82}
            fill="#38bdf8"
            stroke="#0f172a"
            strokeWidth="1.1"
            data-acc-handle={h}
            style={{ cursor: cur }}
            onPointerDown={onH(h)}
          />
        ))}
      </g>
    );
  };

  return (
    <svg
      ref={svgRef}
      viewBox={viewBoxOverride || (cropMode === 'full' ? AVATAR_ANCHORS.fullViewBox : AVATAR_ANCHORS.bustViewBox)}
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={name ? `Retrato de ${name}` : 'Retrato do personagem'}
    >
      <defs>
        <linearGradient id={`bgGrad_${uid}`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor={c.backdropColorA} />
          <stop offset="100%" stopColor={c.backdropColorB} />
        </linearGradient>

        <radialGradient id={`vig_${uid}`} cx="50%" cy="46%" r="64%">
          <stop offset="48%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#040509" stopOpacity="0.82" />
        </radialGradient>

        <radialGradient id={`blushRadial_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={c.blushColor || '#EA8C6B'} stopOpacity="0.68" />
          <stop offset="58%" stopColor={c.blushColor || '#EA8C6B'} stopOpacity="0.28" />
          <stop offset="100%" stopColor={c.blushColor || '#EA8C6B'} stopOpacity="0" />
        </radialGradient>

        <filter id={`softBlur_${uid}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6.5" />
        </filter>

        <filter id={`inkBrush_${uid}`} x="-4%" y="-4%" width="108%" height="108%">
          <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="2" seed="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.65" xChannelSelector="R" yChannelSelector="G" />
        </filter>

        <linearGradient
          id={`skinGrad_${uid}`}
          x1={light.grad.x1}
          y1={light.grad.y1}
          x2={light.grad.x2}
          y2={light.grad.y2}
        >
          <stop offset="0%" stopColor={skin.highlight} />
          <stop offset="42%" stopColor={skin.base} />
          <stop offset="86%" stopColor={skin.midShade} />
          <stop offset="100%" stopColor={mixHex(skin.midShade, skin.sss, 0.35)} />
        </linearGradient>

        <linearGradient id={`skinNeckGrad_${uid}`} x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor={skin.midShade} />
          <stop offset="38%" stopColor={skin.base} />
          <stop offset="86%" stopColor={skin.base} />
          <stop offset="100%" stopColor={skin.midShade} />
        </linearGradient>

        <linearGradient id={`hairGrad_${uid}`} x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor={hair.base} />
          <stop offset={`${Math.round(clamp(c.hairGradientStop ?? 0.55, 0.15, 0.85) * 100)}%`} stopColor={hair.base} />
          <stop
            offset={`${Math.min(95, Math.round(clamp(c.hairGradientStop ?? 0.55, 0.15, 0.85) * 100) + 22)}%`}
            stopColor={hairMode === 'ombre' ? mixHex(hair.base, hairSecColor, 0.58) : hair.base}
          />
          <stop offset="100%" stopColor={hairMode === 'ombre' ? hairSecColor : hair.midShade} />
        </linearGradient>

        <linearGradient id={`hairBackGrad_${uid}`} x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor={hair.root} />
          <stop offset={`${Math.round(clamp(c.hairGradientStop ?? 0.55, 0.15, 0.85) * 100)}%`} stopColor={hair.root} />
          <stop offset="100%" stopColor={hairMode === 'ombre' ? shiftColor(hairSecColor, -8, 10, -14) : hair.deep} />
        </linearGradient>

        <linearGradient
          id={`outfitGrad_${uid}`}
          x1={light.grad.x1}
          y1={light.grad.y1}
          x2={light.grad.x2}
          y2={light.grad.y2}
        >
          <stop offset="0%" stopColor={outfit.highlight} />
          <stop offset="46%" stopColor={outfit.base} />
          <stop offset="100%" stopColor={outfit.shade} />
        </linearGradient>

        <linearGradient id={`metalGrad_${uid}`} x1="0.15" y1="0" x2="0.88" y2="1">
          <stop offset="0%" stopColor={outfit.shade} />
          <stop offset="26%" stopColor={mixHex(outfit.highlight, '#e2e8f0', 0.55)} />
          <stop offset="52%" stopColor={outfit.base} />
          <stop offset="76%" stopColor={mixHex(outfit.highlight, '#cbd5e1', 0.3)} />
          <stop offset="100%" stopColor={outfit.deep} />
        </linearGradient>

        <clipPath id={`faceClip_${uid}`}>
          <path d={facePath} />
        </clipPath>
        <clipPath id={`rightHalf_${uid}`}>
          <rect x="200" y="-120" width="300" height="700" />
        </clipPath>
        <clipPath id={`clipCircle_${uid}`}>
          <circle cx="160" cy="112" r="81" />
        </clipPath>

        {customSlots.map((slot) => {
          const tintColor = customLayers[slot]?.tintColor || '#ffffff';
          return (
            <filter
              key={slot}
              id={`tintLayer_${uid}_${slot}`}
              x="-10%"
              y="-10%"
              width="120%"
              height="120%"
              colorInterpolationFilters="sRGB"
            >
              <feFlood floodColor={tintColor} result="flood" />
              <feBlend in="SourceGraphic" in2="flood" mode="multiply" result="tinted" />
              <feComposite in="tinted" in2="SourceAlpha" operator="in" />
            </filter>
          );
        })}
      </defs>

      <g clipPath={isCircleFrame ? `url(#clipCircle_${uid})` : undefined}>
        {/* 1. Atmospheric backdrop */}
        {!hidden.backdrop && (
          <g data-export-part="backdrop" data-export-backdrop="true">
            {renderBackdrop(accCtx, transparent)}
          </g>
        )}
        {renderCustomPicrewLayer('fundo')}

        {/* 2. Character camera & hierarchical 2D articulated rig root */}
        <g transform={cropMode === 'full' ? undefined : cameraTransform}>
          <g transform={poseMeta.body || undefined}>
            <g
              id="rig-pelvis"
              data-rig-bone="pelvis"
              data-pivot-x={pelvisPivot.x}
              data-pivot-y={pelvisPivot.y}
              transform={cropMode === 'full' ? pelvisTransform : undefined}
            >
              <g id="rig-body-root" transform={bodyScaleTransform}>
                {/* Back accessories, hybrid tail & back outerwear/cape layer (behind back hair when outerwearOverHair !== 'front') */}
                {cropMode === 'full' && !hidden.body && (
                  <g transform={buildAccessoryTransformAttr('hybridTail', c)} {...accDirectProps('hybridTail')}>
                    {renderHybridTail(fullBodyCtx)}
                  </g>
                )}
                {cropMode === 'full' && !hidden.body && rigPose.limbDepth.outerwearOverHair !== 'front' && renderOuterwearBackLayer(fullBodyCtx)}

                {/* Back-depth legs (when limbDepth === 'back') */}
                {cropMode === 'full' && !hidden.body && rigPose.limbDepth.leftLeg === 'back' && renderArticulatedLeg(fullBodyCtx, 'left')}
                {cropMode === 'full' && !hidden.body && rigPose.limbDepth.rightLeg === 'back' && renderArticulatedLeg(fullBodyCtx, 'right')}

                {/* Front-depth legs */}
                {cropMode === 'full' && !hidden.body && rigPose.limbDepth.leftLeg !== 'back' && renderArticulatedLeg(fullBodyCtx, 'left')}
                {cropMode === 'full' && !hidden.body && rigPose.limbDepth.rightLeg !== 'back' && renderArticulatedLeg(fullBodyCtx, 'right')}

                {/* Pelvis base, waistband, skirts, full-dress lower & belts */}
                {cropMode === 'full' && !hidden.body && renderPelvisAndSkirts(fullBodyCtx)}

                {/* Nested Torso Bone (pivots at waist) */}
                <g
                  id="rig-torso"
                  data-rig-bone="torso"
                  data-pivot-x={cx}
                  data-pivot-y={anatomy.waistY}
                  transform={cropMode === 'full' ? torsoTransform : undefined}
                >
                  {/* Back wings & back accessories attached to torso */}
                  <g id="rig-wings" data-rig-bone="wings" data-pivot-x="160" data-pivot-y="204" data-export-part="back_accessory" transform={xfAccessories}>
                    {!hidden.back_accessory && (
                      <g transform={buildAccessoryTransformAttr('backAccessory', c)} {...accDirectProps('backAccessory')}>
                        {renderBackAccessory(outfitCtx)}
                      </g>
                    )}
                    {!hidden.hybrid_wings && (
                      <g transform={buildAccessoryTransformAttr('hybridWings', c)} {...accDirectProps('hybridWings')}>
                        {renderHybridShoulderWings(hybridCtx)}
                      </g>
                    )}
                  </g>

                  {/* Back hair mass + custom back strands/extras synced to neck -> head -> hairBack sway */}
                  {!hidden.hair_back && (
                    <g transform={cropMode === 'full' ? neckTransform : undefined}>
                      <g transform={cropMode === 'full' ? headRigTransform : undefined}>
                        <g transform={hairBackSwayTransform}>
                          <g id="rig-hair-back" data-rig-bone="hair_back" data-pivot-x="160" data-pivot-y="86" data-export-part="hair_back" transform={fullHeadTransform}>
                            <g transform={scHair}>
                              <g transform={xfHair}>
                                <g transform={scHairBack}>
                                  <g transform={xfHairBack} {...hairLayerInteractiveProps('hair_back', c.hairBack !== 'nenhum')}>
                                    <g transform={HEAD_SUBMODULE_XF}>
                                      {renderHairBack(hairCtx)}
                                      {renderCustomHairExtras(hairCtx, 'back')}
                                      {renderCustomHairStrands(hairCtx, 'back')}
                                    </g>
                                    {renderExtraParts('back')}
                                  </g>
                                </g>
                              </g>
                            </g>
                          </g>
                        </g>
                      </g>
                    </g>
                  )}

                  {/* Optional outerwear/cape back layer OVER back hair */}
                  {cropMode === 'full' && !hidden.body && rigPose.limbDepth.outerwearOverHair === 'front' && renderOuterwearBackLayer(fullBodyCtx)}

                  {/* Back-depth arms (behind torso for hands-behind-back / dynamic poses) */}
                  {cropMode === 'full' && !hidden.body && rigPose.limbDepth.leftArm === 'back' && renderArticulatedArm(fullBodyCtx, 'left')}
                  {cropMode === 'full' && !hidden.body && rigPose.limbDepth.rightArm === 'back' && renderArticulatedArm(fullBodyCtx, 'right')}

                  {/* 1. Bare Torso Skin (always behind neck & clothing) */}
                  {!hidden.body && renderTorsoSkinOnly(outfitCtx)}

                  {/* 2. Neck Bone BEHIND Collar (DEFAULT so turtlenecks/hoodies/collars wrap naturally over neck!) */}
                  {!hidden.body && rigPose.limbDepth.neck !== 'front' && (
                    <g
                      id="rig-neck"
                      data-rig-bone="neck"
                      data-pivot-x={anatomy.JOINTS.neckBase.x}
                      data-pivot-y={anatomy.JOINTS.neckBase.y}
                      transform={cropMode === 'full' ? neckTransform : undefined}
                    >
                      {renderNeckBone(outfitCtx)}
                    </g>
                  )}

                  {/* 3. Optional Neck Accessory BEHIND Collar */}
                  {!hidden.body && (rigPose.limbDepth.neckAccessory === 'back' || getAccessoryTransform(c, 'necklace').layerOrder === 'back') && (
                    <g transform={buildAccessoryTransformAttr('necklace', c)} {...accDirectProps('necklace')}>
                      {renderNeckAccessoriesOnly(outfitCtx)}
                    </g>
                  )}

                  {/* 4. Torso Clothing (tops, turtlenecks, hoodies, collars, outerwear front & chest harness) */}
                  {!hidden.body && (
                    <g>
                      {renderTorsoClothingOnly(outfitCtx)}
                      {cropMode === 'full' && renderTorsoOuterwearAndHarness(fullBodyCtx)}
                      {renderCustomPicrewLayer('corpo')}
                      {sculptInteractive?.enabled && (
                        <g data-sculpt-ui="true">
                          {renderContourHit('body_left', bodyContours.left, 13)}
                          {renderContourHit('body_right', bodyContours.right, 13)}
                        </g>
                      )}
                    </g>
                  )}

                  {/* 5. Optional Neck Bone IN FRONT OF Collar (when user toggles Pescoço/Gola -> Na Frente) */}
                  {!hidden.body && rigPose.limbDepth.neck === 'front' && (
                    <g
                      id="rig-neck"
                      data-rig-bone="neck"
                      data-pivot-x={anatomy.JOINTS.neckBase.x}
                      data-pivot-y={anatomy.JOINTS.neckBase.y}
                      transform={cropMode === 'full' ? neckTransform : undefined}
                    >
                      {renderNeckBone(outfitCtx)}
                    </g>
                  )}

                  {/* 6. Default Neck Accessory IN FRONT OF Collar */}
                  {!hidden.body && rigPose.limbDepth.neckAccessory !== 'back' && getAccessoryTransform(c, 'necklace').layerOrder !== 'back' && (
                    <g transform={buildAccessoryTransformAttr('necklace', c)} {...accDirectProps('necklace')}>
                      {renderNeckAccessoriesOnly(outfitCtx)}
                    </g>
                  )}

                  {/* 7. Head Bone attached cleanly to the tip of the Neck Bone (ALWAYS above collar & synced with neck rotation!) */}
                  <g transform={cropMode === 'full' ? neckTransform : undefined}>
                    <g
                      id="rig-head"
                      data-rig-bone="head"
                      data-pivot-x={cx}
                      data-pivot-y={anatomy.neckTopY}
                      data-sculpt-head="true"
                      transform={[cropMode === 'full' ? headRigTransform : '', fullHeadTransform].filter(Boolean).join(' ') || undefined}
                    >
                      {/* Independent Left & Right Side Ears (behind hair_side by default) */}
                      {rigPose.limbDepth.ears !== 'front' && (
                        <g transform={scEars}>
                          {!hidden.ears && (
                            <g data-export-part="ears">
                              <g transform={scEarLeft}>
                                {renderSideEars('left')}
                                {renderContourHit(
                                  'ear_left',
                                  'M122.5,92 C115.5,90 111.5,99 113.5,108 C115.5,115 120.5,117 124.5,114',
                                  11
                                )}
                              </g>
                              <g transform={scEarRight}>
                                {renderSideEars('right')}
                                {renderContourHit(
                                  'ear_right',
                                  'M197.5,92 C204.5,90 208.5,99 206.5,108 C204.5,115 199.5,117 195.5,114',
                                  11
                                )}
                              </g>
                            </g>
                          )}
                          {!hidden.hybrid_ears && (
                            <g data-export-part="ears">{renderHybridExtraEars(hybridCtx)}</g>
                          )}
                          {!hidden.earrings && (
                            <g data-export-part="earrings" transform={fineAccXf}>
                              <g transform={xfAccessories}>
                                <g transform={HEAD_SUBMODULE_XF}>{renderEarrings(headAccCtx)}</g>
                              </g>
                            </g>
                          )}
                        </g>
                      )}

                      {/* Sculpted head base + face details */}
                      <g transform={scFace}>
                        {!hidden.face && (
                          <g data-export-part="head_base">
                            <path
                              d={facePath}
                              fill={skin.base}
                              stroke={skin.ink}
                              strokeWidth={sw}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            {renderFaceShading()}
                          </g>
                        )}
                        {!hidden.age_detail && (
                          <g data-export-part="head_base">{renderAgeDetails()}</g>
                        )}
                        <g data-export-part="face_marks">
                          {!hidden.makeup && renderMakeup()}
                          {!hidden.face_mark && (
                            <g transform={buildAccessoryTransformAttr('faceMark', c)} {...accDirectProps('faceMark')}>
                              {renderFaceMarks()}
                            </g>
                          )}
                          {!hidden.face_detail && (
                            <g transform={buildAccessoryTransformAttr('faceDetail', c)} {...accDirectProps('faceDetail')}>
                              {renderFaceDetails()}
                            </g>
                          )}
                          {!hidden.hybrid_marks && renderHybridMarks(hybridCtx)}
                        </g>
                        {!hidden.face && sculptInteractive?.enabled && (
                          <g data-sculpt-ui="true">
                            {sculptInteractive.toolMode !== 'deform' && (
                              <path
                                data-sculpt-ui="true"
                                data-sculpt-part="face_right"
                                d={facePath}
                                fill="transparent"
                                stroke="none"
                                className={modeCursor}
                                onPointerEnter={() => sculptInteractive.onHoverPart('face_right')}
                                onPointerLeave={() => sculptInteractive.onHoverPart(null)}
                                onPointerDown={(e) => sculptInteractive.onLineartPointerDown('face_right', e)}
                              />
                            )}
                            {renderContourHit('face_top', faceGeo.segTop, 12)}
                            {renderContourHit('face_left', faceGeo.segLeft, 12)}
                            {renderContourHit('face_right', faceGeo.segRight, 12)}
                            {renderContourHit('face_chin', faceGeo.segChin, 12)}
                          </g>
                        )}
                      </g>

                      {/* Optional Front Hair BEHIND Eyes (when limbDepth.bangs === 'back') */}
                      {!hidden.hair_front && rigPose.limbDepth.bangs === 'back' && (
                        <g
                          id="rig-hair-front"
                          data-rig-bone="hair_front"
                          data-pivot-x="160"
                          data-pivot-y="82"
                          data-export-part="hair_front"
                          opacity={c.hairFrontOpacity ?? 1}
                          transform={scHair}
                        >
                          <g transform={xfHair}>
                            <g transform={scHairFront}>
                              <g transform={xfHairFront} {...hairLayerInteractiveProps('hair_front', c.hairFront !== 'nenhum')}>
                                <g transform={HEAD_SUBMODULE_XF}>{renderHairFront(hairCtx)}</g>
                              </g>
                            </g>
                          </g>
                        </g>
                      )}

                      {/* Independent Left & Right Eyes */}
                      {!hidden.eyes && (
                        <g id="rig-expression" data-rig-bone="expression" data-pivot-x="160" data-pivot-y="108" data-export-part="eyes" transform={scEyes}>
                          <g transform={xfEyes}>
                            <g transform={scEyeLeft}>
                              {renderEye('left')}
                              {(() => {
                                const rx = 10.5 * eyeScale;
                                const ry = 5.5 * eyeScale;
                                const dL = `M${eyeLx - rx},${eyeY} Q${eyeLx},${eyeY - ry * 1.4} ${eyeLx + rx},${eyeY} Q${eyeLx},${eyeY + ry} ${eyeLx - rx},${eyeY} Z`;
                                return renderContourHit('eye_left', dL, 9);
                              })()}
                            </g>
                            <g transform={scEyeRight}>
                              {renderEye('right')}
                              {(() => {
                                const rx = 10.5 * eyeScale;
                                const ry = 5.5 * eyeScale;
                                const dR = `M${eyeRx - rx},${eyeY} Q${eyeRx},${eyeY - ry * 1.4} ${eyeRx + rx},${eyeY} Q${eyeRx},${eyeY + ry} ${eyeRx - rx},${eyeY} Z`;
                                return renderContourHit('eye_right', dR, 9);
                              })()}
                            </g>
                          </g>
                        </g>
                      )}

                      {/* Independent Left & Right Eyebrows */}
                      {!hidden.eyebrows && (
                        <g data-export-part="eyebrows" transform={scBrows}>
                          <g transform={scBrowLeft}>
                            {renderEyebrows('left')}
                            {(() => {
                              const bw = 11 * browScale;
                              const dBL = `M${eyeLx - bw},${browY + 1} Q${eyeLx},${browY - 3.5} ${eyeLx + bw * 0.9},${browY + 0.5}`;
                              return renderContourHit('brow_left', dBL, 9);
                            })()}
                          </g>
                          <g transform={scBrowRight}>
                            {renderEyebrows('right')}
                            {(() => {
                              const bw = 11 * browScale;
                              const dBR = `M${eyeRx - bw * 0.9},${browY + 0.5} Q${eyeRx},${browY - 3.5} ${eyeRx + bw},${browY + 1}`;
                              return renderContourHit('brow_right', dBR, 9);
                            })()}
                          </g>
                        </g>
                      )}

                      {/* 3D-plane nose */}
                      {!hidden.nose && (
                        <g data-export-part="nose" transform={scNose}>
                          {renderNose()}
                          {(() => {
                            const nh = 9 * noseScale;
                            const nw = 5 * noseScale;
                            const dNose = `M${cx},${noseY - nh} L${cx},${noseY + 1} M${cx - nw},${noseY + 1.5} Q${cx},${noseY + 4} ${cx + nw},${noseY + 1.5}`;
                            return renderContourHit('nose', dNose, 9);
                          })()}
                        </g>
                      )}

                      {/* Facial hair */}
                      {!hidden.facial_hair && (
                        <g data-export-part="facial_hair" transform={scFace}>
                          {renderFacialHair()}
                        </g>
                      )}

                      {/* Sculpted lips, mouth & combinable hybrid fangs */}
                      <g data-export-part="mouth" transform={scMouth}>
                        <g transform={xfMouth}>
                          {!hidden.mouth && renderMouth()}
                          {!hidden.hybrid_fangs && renderHybridFangs(c, mouthY, mouthScale * 0.58, mouthTilt, lipLine)}
                        </g>
                        {!hidden.mouth && (() => {
                          const mw = 11.5 * mouthScale;
                          const dMouth = `M${cx - mw},${mouthY} Q${cx},${mouthY + 4.2 * mouthScale} ${cx + mw},${mouthY} Q${cx},${mouthY - 2.6 * mouthScale} ${cx - mw},${mouthY}`;
                          return renderContourHit('mouth', dMouth, 10);
                        })()}
                      </g>

                      {/* Face-framing side hair (Layer 2) */}
                      {!hidden.hair_side && (
                        <g data-export-part="hair_side" transform={scHair}>
                          <g transform={xfHair}>
                            <g transform={scHairSide}>
                              <g transform={xfHairSide} {...hairLayerInteractiveProps('hair_side', c.hairSide !== 'nenhum')}>
                                <g transform={HEAD_SUBMODULE_XF}>{renderHairSide(hairCtx)}</g>
                              </g>
                            </g>
                          </g>
                        </g>
                      )}

                      {/* Optional Side Ears IN FRONT OF Side Hair (when limbDepth.ears === 'front') */}
                      {rigPose.limbDepth.ears === 'front' && (
                        <g transform={scEars}>
                          {!hidden.ears && (
                            <g data-export-part="ears">
                              <g transform={scEarLeft}>{renderSideEars('left')}</g>
                              <g transform={scEarRight}>{renderSideEars('right')}</g>
                            </g>
                          )}
                          {!hidden.hybrid_ears && (
                            <g data-export-part="ears">{renderHybridExtraEars(hybridCtx)}</g>
                          )}
                          {!hidden.earrings && (
                            <g data-export-part="earrings" transform={fineAccXf}>
                              <g transform={xfAccessories}>
                                <g transform={buildAccessoryTransformAttr('earrings', c)} {...accDirectProps('earrings')}>
                                  <g transform={HEAD_SUBMODULE_XF}>{renderEarrings(headAccCtx)}</g>
                                </g>
                              </g>
                            </g>
                          )}
                        </g>
                      )}

                      {/* Glasses */}
                      {!hidden.glasses && (
                        <g data-export-part="glasses" transform={fineAccXf}>
                          <g transform={xfGlasses}>
                            <g transform={buildAccessoryTransformAttr('glasses', c)} {...accDirectProps('glasses')}>
                              <g transform={HEAD_SUBMODULE_XF}>{renderGlasses(headAccCtx)}</g>
                            </g>
                          </g>
                        </g>
                      )}

                      {/* Front hair (Layer 3 — default IN FRONT OF eyes, with optional translucency) */}
                      {!hidden.hair_front && rigPose.limbDepth.bangs !== 'back' && (
                        <g
                          id="rig-hair-front"
                          data-rig-bone="hair_front"
                          data-pivot-x="160"
                          data-pivot-y="82"
                          data-export-part="hair_front"
                          opacity={c.hairFrontOpacity ?? 1}
                          transform={scHair}
                        >
                          <g transform={xfHair}>
                            <g transform={scHairFront}>
                              <g transform={xfHairFront} {...hairLayerInteractiveProps('hair_front', c.hairFront !== 'nenhum')}>
                                <g transform={HEAD_SUBMODULE_XF}>{renderHairFront(hairCtx)}</g>
                              </g>
                            </g>
                          </g>
                        </g>
                      )}

                      {/* Layer 4: Top / Buns / Ahoge + Custom Front Extras & Drawn/Stamped Strands */}
                      {!hidden.hair_top && (
                        <g data-export-part="hair_top" transform={scHair}>
                          <g transform={xfHair}>
                            <g transform={scHairTop}>
                              <g
                                transform={xfHairTop}
                                {...hairLayerInteractiveProps(
                                  'hair_top',
                                  (c.hairTop || c.hairAhoge) !== 'nenhum'
                                )}
                              >
                                <g transform={HEAD_SUBMODULE_XF}>
                                  {renderHairAhoge(hairCtx)}
                                  {renderCustomHairExtras(hairCtx, 'front')}
                                  {renderCustomHairStrands(hairCtx, 'front')}
                                </g>
                              </g>
                            </g>
                          </g>
                        </g>
                      )}

                      {/* Crown-mounted animal ears */}
                      {!hidden.ears && (
                        <g data-export-part="ears" transform={scEars}>
                          <g transform={HEAD_SUBMODULE_XF}>{renderAnimalEars(hairCtx)}</g>
                        </g>
                      )}

                      {renderCustomPicrewLayer('rosto')}
                      {renderCustomPicrewLayer('cabelo')}

                      {/* Hybrid horns */}
                      {!hidden.hybrid_horns && (
                        <g data-export-part="hybrid_horns" transform={fineAccXf}>
                          <g transform={xfAccessories}>
                            <g transform={buildAccessoryTransformAttr('hybridHorns', c)} {...accDirectProps('hybridHorns')}>
                              {renderHybridHorns(hybridCtx)}
                            </g>
                          </g>
                        </g>
                      )}

                      {/* Headgear */}
                      {!hidden.headgear && (
                        <g data-export-part="headgear" transform={fineAccXf}>
                          <g transform={xfHeadgear}>
                            <g transform={buildAccessoryTransformAttr('headgear', c)} {...accDirectProps('headgear')}>
                              <g transform={HEAD_SUBMODULE_XF}>{renderHeadgear(headAccCtx)}</g>
                            </g>
                          </g>
                        </g>
                      )}

                      {renderCustomPicrewLayer('acessorios')}
                      {renderExtraParts('front')}
                      {renderAccessoryGizmoForBone('rig-head')}
                    </g>
                  </g>

                  {/* Front-depth articulated arms (over torso/shoulders) */}
                  {cropMode === 'full' && !hidden.body && rigPose.limbDepth.leftArm !== 'back' && renderArticulatedArm(fullBodyCtx, 'left')}
                  {cropMode === 'full' && !hidden.body && rigPose.limbDepth.rightArm !== 'back' && renderArticulatedArm(fullBodyCtx, 'right')}
                  {renderAccessoryGizmoForBone('rig-torso')}
                </g>
                {renderAccessoryGizmoForBone('rig-pelvis')}
              </g>
            </g>

            {/* Interactive Pose Mode Skeleton & Joint Pins (stripped automatically on export via data-sculpt-ui) */}
            {cropMode === 'full' && poseInteractive?.enabled && rigWorld && (
              <g data-sculpt-ui="true" className="select-none">
                {/* Crisp bone lines connecting joints */}
                {(
                  [
                    ['pelvis', 'torso'],
                    ['torso', 'neck'],
                    ['neck', 'head'],
                    ['torso', 'leftUpperArm'],
                    ['leftUpperArm', 'leftForearm'],
                    ['leftForearm', 'leftHand'],
                    ['torso', 'rightUpperArm'],
                    ['rightUpperArm', 'rightForearm'],
                    ['rightForearm', 'rightHand'],
                    ['pelvis', 'leftThigh'],
                    ['leftThigh', 'leftShin'],
                    ['leftShin', 'leftFoot'],
                    ['pelvis', 'rightThigh'],
                    ['rightThigh', 'rightShin'],
                    ['rightShin', 'rightFoot'],
                  ] as Array<[RigJointId, RigJointId]>
                ).map(([aId, bId]) => {
                  const A = rigWorld.nodes[aId];
                  const B = rigWorld.nodes[bId];
                  return (
                    <line
                      key={`${aId}-${bId}`}
                      x1={A.x}
                      y1={A.y}
                      x2={B.x}
                      y2={B.y}
                      stroke="#ffffff"
                      strokeWidth="2.4"
                      strokeOpacity="0.82"
                      strokeDasharray="4 3"
                      pointerEvents="none"
                    />
                  );
                })}

                {/* Draggable root (pelvis) move diamond */}
                <g
                  data-pose-handle="root"
                  transform={`translate(${rigWorld.rootCenter.x},${rigWorld.rootCenter.y})`}
                  className="cursor-move"
                  onPointerDown={(e) => poseInteractive.onRootPointerDown(e)}
                >
                  <polygon
                    points="0,-9 9,0 0,9 -9,0"
                    fill="#F59E0B"
                    stroke="#111827"
                    strokeWidth="2"
                  />
                  <circle cx="0" cy="0" r="2.2" fill="#ffffff" />
                </g>

                {/* Draggable FK / IK joint pins */}
                {(
                  [
                    'torso', 'neck', 'head',
                    'leftUpperArm', 'leftForearm', 'leftHand',
                    'rightUpperArm', 'rightForearm', 'rightHand',
                    'leftThigh', 'leftShin', 'leftFoot',
                    'rightThigh', 'rightShin', 'rightFoot',
                  ] as RigJointId[]
                ).map((jId) => {
                  const node = rigWorld.nodes[jId];
                  const isIkEnd =
                    poseInteractive.ikEnabled &&
                    (jId === 'leftHand' || jId === 'rightHand' || jId === 'leftFoot' || jId === 'rightFoot');
                  const isSel = poseInteractive.selectedJoint === jId;
                  return (
                    <g
                      key={jId}
                      data-pose-handle={jId}
                      transform={`translate(${node.x},${node.y})`}
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(e) => poseInteractive.onJointPointerDown(jId, e)}
                    >
                      <circle r="13" fill="transparent" />
                      <circle
                        r={isSel ? 7.2 : isIkEnd ? 6.6 : 5.4}
                        fill={isSel ? '#EF4444' : isIkEnd ? '#10B981' : '#38BDF8'}
                        stroke="#0F172A"
                        strokeWidth="1.9"
                      />
                      <circle r="2" fill="#ffffff" pointerEvents="none" />
                    </g>
                  );
                })}
              </g>
            )}
          </g>
        </g>

        {/* 3. Foreground atmospheric effects */}
        {!hidden.effect && (
          <g data-export-part="effect">{renderEffect(accCtx)}</g>
        )}
      </g>

      {/* 4. Frames, nameplate & speech bubble */}
      {!hidden.frame && (
        <g data-export-part="frame">{renderFrameAndText(accCtx)}</g>
      )}
    </svg>
  );
}
