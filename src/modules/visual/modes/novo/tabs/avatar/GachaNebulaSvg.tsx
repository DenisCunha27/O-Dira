/**
 * GachaNebulaSvg — Authentic Flash-matrix SVG renderer for extracted Gacha Nebula assets.
 * Renders all 19 articulated pose rig parts, 630 poses, vector shapes + gradients + cropped WebP
 * alpha-mask bitmaps with live GPU-accelerated <feColorMatrix> c1-c5 tinting.
 * Also exports <GachaPartPreviewSvg> for live-colored asset thumbnails in picker grids.
 */

import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import type { CharacterAvatarConfig } from '../../../../../../core/types/vault';
import {
  normalizeGachaInclusiveConfig,
  normalizeGachaNebulaConfig,
  type GachaAdjustableSlotId,
  type GachaColorLayerKey,
  type GachaExtraItem,
  type GachaNebulaConfig,
  type GachaPartAdjustment,
  type GachaPartCategoryKey,
  type GachaRigBoneOverride,
  type GachaRigPartName,
  type GachaSlotColors,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import {
  computeHierarchicalPoseTransforms,
  getSlotAdjustment,
  type GachaGizmoHandle,
} from '../../../../../../shared/utils/gachaDirectEdit';
import { resolveCalibratedBlush } from '../../../../../../shared/utils/gachaBodyRig';
import type { SampledGachaAnimFrame } from '../../../../../../shared/utils/gachaKeyframes';
import {
  BodyDiversityOverlay,
  HandRingsOverlay,
  HearingAidVector,
  MobilityAidLayer,
  MouthExtrasOverlay,
  ProsthesisLimbVector,
  VitiligoBodyOverlay,
  VitiligoHeadOverlay,
  WheelchairBackLayer,
  WheelchairFrontLayer,
} from './GachaInclusiveVectors';
import {
  getCachedEyePart,
  getCachedGlovesPart,
  getCachedHandsPart,
  getCachedStandardPart,
  getGachaBitmapUrl,
  useGachaNebulaAssets,
  type GachaEyeFrame,
  type GachaGradientSpec,
  type GachaPrim,
  type Matrix6,
} from '../../../../../../shared/utils/gachaNebulaLoader';

// ==================== MATRIX & COLOR HELPERS ====================

function matAttr(m: Matrix6): string {
  return `matrix(${m[0]} ${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]})`;
}

function adjTransform(adj?: GachaPartAdjustment): string | undefined {
  if (!adj) return undefined;
  const { dx, dy, sx, sy, rot, flipX } = adj;
  const fx = flipX ? -1 : 1;
  if (dx === 0 && dy === 0 && sx === 1 && sy === 1 && rot === 0 && fx === 1) {
    return undefined;
  }
  const parts: string[] = [];
  if (dx !== 0 || dy !== 0) parts.push(`translate(${dx} ${dy})`);
  if (rot !== 0) parts.push(`rotate(${rot})`);
  if (sx !== 1 || sy !== 1 || fx !== 1) parts.push(`scale(${sx * fx} ${sy})`);
  return parts.join(' ');
}

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : 'ffffff';
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function sanitizeHexKey(hex: string): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1).toLowerCase() : 'ffffff';
}

function resolveLayerColor(
  layer: GachaColorLayerKey | undefined,
  colors: GachaSlotColors,
  fallback?: string
): string | undefined {
  if (!layer) return fallback;
  if (layer === 'c1') return colors.c1;
  if (layer === 'c2') return colors.c2;
  if (layer === 'c3') return colors.c3;
  if (layer === 'c4') return colors.c4 ?? colors.c3 ?? colors.c1;
  if (layer === 'c5') return colors.c5 ?? colors.c3 ?? colors.c1;
  return fallback;
}

interface RenderCollector {
  uid: string;
  tintHexes: Set<string>;
  gradients: Array<{
    id: string;
    spec: GachaGradientSpec;
    overrideColor?: string;
  }>;
  clipPaths: Array<{
    id: string;
    shapes: Array<{ d: string; m?: Matrix6 }>;
  }>;
  gradCounter: number;
}

function renderPrimitives(
  prims: readonly GachaPrim[] | undefined,
  colors: GachaSlotColors,
  ctx: RenderCollector,
  keyPrefix: string,
  extraOpacity?: number,
  c5Opacity?: number
): ReactNode {
  if (!prims || prims.length === 0) return null;

  return prims.map((prim, idx) => {
    const key = `${keyPrefix}-${idx}`;
    const layerOp =
      (prim.a ?? 1) *
      (extraOpacity ?? 1) *
      (prim.l === 'c5' && c5Opacity !== undefined ? c5Opacity : 1);

    if (layerOp <= 0.005) return null;

    if (prim.k === 'b') {
      const targetHex = resolveLayerColor(prim.l, colors);
      let filterAttr: string | undefined;
      if (targetHex) {
        const hk = sanitizeHexKey(targetHex);
        ctx.tintHexes.add(hk);
        filterAttr = `url(#${ctx.uid}-t-${hk})`;
      }
      return (
        <image
          key={key}
          href={getGachaBitmapUrl(prim.i)}
          width={prim.w}
          height={prim.h}
          transform={matAttr(prim.m)}
          filter={filterAttr}
          opacity={layerOp < 0.995 ? layerOp : undefined}
          preserveAspectRatio="none"
        />
      );
    }

    if (prim.k === 'p') {
      const targetHex = resolveLayerColor(prim.l, colors, prim.f);
      let fillAttr = targetHex ?? '#ffffff';
      if (prim.g) {
        const gid = `${ctx.uid}-g-${++ctx.gradCounter}`;
        ctx.gradients.push({
          id: gid,
          spec: prim.g,
          overrideColor: prim.l ? targetHex : undefined,
        });
        fillAttr = `url(#${gid})`;
      }
      return (
        <path
          key={key}
          d={prim.d}
          fill={fillAttr}
          fillRule="evenodd"
          transform={prim.m ? matAttr(prim.m) : undefined}
          opacity={layerOp < 0.995 ? layerOp : undefined}
        />
      );
    }

    // Stroke primitive
    const strokeHex = resolveLayerColor(prim.l, colors, prim.c) ?? '#111111';
    return (
      <path
        key={key}
        d={prim.d}
        fill="none"
        stroke={strokeHex}
        strokeWidth={prim.w}
        strokeLinecap="round"
        strokeLinejoin="round"
        transform={prim.m ? matAttr(prim.m) : undefined}
        opacity={layerOp < 0.995 ? layerOp : undefined}
      />
    );
  });
}

function renderGradientDef(entry: RenderCollector['gradients'][number]): ReactNode {
  const { id, spec, overrideColor } = entry;
  // Flash gradient space is [-819.2..819.2] in shape coordinates; transform maps to local shape coords
  const gt = matAttr(spec.m);
  if (spec.t === 'r') {
    return (
      <radialGradient
        key={id}
        id={id}
        gradientUnits="userSpaceOnUse"
        cx="0"
        cy="0"
        r="819.2"
        gradientTransform={gt}
      >
        {spec.s.map(([offset, color, alpha], i) => (
          <stop
            key={i}
            offset={`${Math.round(offset * 1000) / 10}%`}
            stopColor={overrideColor ?? color}
            stopOpacity={alpha}
          />
        ))}
      </radialGradient>
    );
  }
  return (
    <linearGradient
      key={id}
      id={id}
      gradientUnits="userSpaceOnUse"
      x1="-819.2"
      y1="0"
      x2="819.2"
      y2="0"
      gradientTransform={gt}
    >
      {spec.s.map(([offset, color, alpha], i) => (
        <stop
          key={i}
          offset={`${Math.round(offset * 1000) / 10}%`}
          stopColor={overrideColor ?? color}
          stopOpacity={alpha}
        />
      ))}
    </linearGradient>
  );
}

// ==================== REQUIRED CATEGORY COMPUTATION ====================

function computeRequiredCategories(g: GachaNebulaConfig): GachaPartCategoryKey[] {
  const set = new Set<GachaPartCategoryKey>(['headShape', 'hands']);
  if (g.frontHair > 0) set.add('frontHair');
  if (g.rearHair > 0) set.add('rearHair');
  if (g.backHair > 0) set.add('backHair');
  if (g.ponytail > 0 || g.ponytail2 > 0) set.add('ponytail');
  if (g.sideHairLeft > 0 || g.sideHairRight > 0) set.add('sideHair');
  if (g.ahoge > 0) set.add('ahoge');
  if (g.eyeLeft > 0) set.add('eyeLeft');
  if (g.eyeRight > 0) set.add('eyeRight');
  if (g.pupilLeft > 0 || g.pupilRight > 0) set.add('pupils');
  if (g.eyeHighlight > 0) set.add('eyeHighlight');
  if (g.eyebrowLeft > 0 || g.eyebrowRight > 0) set.add('eyebrows');
  if (g.mouth > 0) set.add('mouth');
  if (g.nose > 0) set.add('nose');
  if (g.blush > 0) set.add('blush');
  if (g.faceShadow > 0) set.add('faceShadow');
  if (g.earLeft > 0 || g.earRight > 0) set.add('ears');
  if (g.hat > 0) set.add('hat');
  if (g.glasses > 0) set.add('glasses');
  if (g.headAcc1 > 0 || g.headAcc2 > 0) set.add('headAcc');
  if (g.faceAcc1 > 0 || g.faceAcc2 > 0) set.add('faceAcc');
  if (g.shirt > 0) {
    set.add('shirt');
    set.add('shirtLower');
  }
  if (g.shirtExtra > 0) set.add('shirtExtra');
  if (g.jacket > 0) {
    set.add('jacket');
    set.add('jacketLower');
  }
  if (g.shirtLogo > 0) set.add('shirtLogo');
  if (g.scarf > 0) set.add('scarf');
  if (g.belt > 0) set.add('belt');
  if (g.sleeves > 0) {
    set.add('sleevesUpper');
    set.add('sleevesLower');
  }
  if (g.shoulder > 0) set.add('shoulder');
  if (g.wrist > 0) set.add('wrist');
  if (g.gloves > 0) set.add('gloves');
  if (g.pants > 0) {
    set.add('pantsPelvis');
    set.add('pantsThigh');
    set.add('pantsLeg');
  }
  if (g.socks > 0) {
    set.add('socksThigh');
    set.add('socksLeg');
  }
  if (g.thighAcc > 0) set.add('thighAcc');
  if (g.knee > 0) set.add('knee');
  if (g.shoes > 0) set.add('shoes');
  if (g.cape > 0) set.add('cape');
  if (g.wings > 0) set.add('wings');
  if (g.tail > 0) set.add('tail');
  if (g.weaponRight > 0 || g.weaponLeft > 0) set.add('weapon');
  if (g.shield > 0) set.add('shield');
  if (g.fx > 0) set.add('fx');
  if (g.emote > 0) set.add('emote');
  if (g.shadow > 0) set.add('shadow');
  if (g.pet > 0) set.add('pet');
  if (g.extraItems && g.extraItems.length > 0) {
    for (const ex of g.extraItems) {
      set.add(ex.category);
      if (ex.category === 'shirt') set.add('shirtLower');
      if (ex.category === 'jacket') set.add('jacketLower');
      if (ex.limbKind === 'arm') set.add('hands');
      if (ex.limbKind === 'eye') {
        set.add('eyeLeft');
        set.add('pupils');
        if (g.eyeHighlight > 0) set.add('eyeHighlight');
      }
      if (ex.limbKind === 'wing') set.add('wings');
    }
  }
  return Array.from(set).sort();
}

function getFrame(key: GachaPartCategoryKey, index1: number): readonly GachaPrim[] | undefined {
  if (index1 <= 0) return undefined;
  const bank = getCachedStandardPart(key);
  if (!bank || bank.length === 0) return undefined;
  return bank[Math.min(index1 - 1, bank.length - 1)];
}

function getEyeFrame(key: 'eyeLeft' | 'eyeRight', index1: number): GachaEyeFrame | undefined {
  if (index1 <= 0) return undefined;
  const bank = getCachedEyePart(key);
  if (!bank || bank.length === 0) return undefined;
  return bank[Math.min(index1 - 1, bank.length - 1)];
}

// ==================== RIG BONE EXPORT MAPPING ====================

const POSE_PART_RIG_ATTRS: Record<string, { id: string; bone: string; exportPart: string }> = {
  backhair: { id: 'rig-hair-back', bone: 'hair_back', exportPart: 'hair_back' },
  cape: { id: 'rig-cape', bone: 'cape', exportPart: 'back_accessory' },
  tail: { id: 'rig-tail', bone: 'tail', exportPart: 'hybrid_tail' },
  wings: { id: 'rig-wings', bone: 'wings', exportPart: 'back_accessory' },
  backshoulder: { id: 'rig-arm-upper-r', bone: 'arm_upper_r', exportPart: 'arm_r' },
  backhand: { id: 'rig-hand-r', bone: 'hand_r', exportPart: 'hand_r' },
  backweapon: { id: 'rig-weapon-r', bone: 'weapon_r', exportPart: 'hand_prop' },
  backthigh: { id: 'rig-thigh-r', bone: 'thigh_r', exportPart: 'leg_r' },
  backfoot: { id: 'rig-foot-r', bone: 'foot_r', exportPart: 'foot_r' },
  body: { id: 'rig-torso', bone: 'torso', exportPart: 'outfit' },
  thigh: { id: 'rig-thigh-l', bone: 'thigh_l', exportPart: 'leg_l' },
  foot: { id: 'rig-foot-l', bone: 'foot_l', exportPart: 'foot_l' },
  belt: { id: 'rig-pelvis', bone: 'pelvis', exportPart: 'outfit' },
  shield: { id: 'rig-shield', bone: 'shield', exportPart: 'hand_prop' },
  weapon: { id: 'rig-weapon-l', bone: 'weapon_l', exportPart: 'hand_prop' },
  shoulder: { id: 'rig-arm-upper-l', bone: 'arm_upper_l', exportPart: 'arm_l' },
  handx: { id: 'rig-hand-l', bone: 'hand_l', exportPart: 'hand_l' },
  scarf: { id: 'rig-scarf', bone: 'neck', exportPart: 'collar' },
  head: { id: 'rig-head', bone: 'head', exportPart: 'head' },
};

// ==================== MAIN COMPONENT ====================

export interface GachaEditInteractive {
  enabled: boolean;
  selectedSlot: GachaAdjustableSlotId | null;
  selectedExtraId?: string | null;
  hoveredSlot: GachaAdjustableSlotId | null;
  hoveredExtraId?: string | null;
  onHoverSlot: (slot: GachaAdjustableSlotId | null) => void;
  onHoverExtra?: (id: string | null) => void;
  onSlotPointerDown: (
    slot: GachaAdjustableSlotId,
    handle: GachaGizmoHandle,
    e: ReactPointerEvent<SVGElement>,
    localBBox?: { x: number; y: number; w: number; h: number } | null
  ) => void;
  onExtraPointerDown?: (
    id: string,
    handle: GachaGizmoHandle,
    e: ReactPointerEvent<SVGElement>,
    localBBox?: { x: number; y: number; w: number; h: number } | null
  ) => void;
}

/**
 * Top-level transform gizmo overlay: always rendered as the LAST child of <svg> so it
 * sits hierarchically IN FRONT of every character part (even pieces behind hair/body).
 * Features 4 green edge-scale handles (left/right/top/bottom) that anchor the opposite side
 * (or scale symmetrically when Shift is held), plus top rotation stem & corner proportional scale.
 */
function TightAssetGizmo({
  svgRef,
  geomRef,
  depKey,
  showScaleHandle = true,
  allowBodyMove = true,
  clipBounds,
  showRigMoveHandle = false,
  onRigMoveDown,
  onHandleDown,
}: {
  svgRef: React.RefObject<SVGSVGElement | null>;
  geomRef: React.RefObject<SVGGElement | null>;
  depKey: string;
  scaleX?: number;
  scaleY?: number;
  showScaleHandle?: boolean;
  allowBodyMove?: boolean;
  clipBounds?: { minY?: number; maxY?: number };
  showRigMoveHandle?: boolean;
  onRigMoveDown?: (e: ReactPointerEvent<SVGElement>) => void;
  onHandleDown: (
    handle: GachaGizmoHandle,
    e: ReactPointerEvent<SVGElement>,
    localBBox?: { x: number; y: number; w: number; h: number } | null
  ) => void;
}) {
  const [geom, setGeom] = useState<{
    box: { x: number; y: number; w: number; h: number };
    mat: [number, number, number, number, number, number] | null;
  } | null>(null);

  useLayoutEffect(() => {
    const el = geomRef.current;
    if (!el || typeof el.getBBox !== 'function') {
      setGeom(null);
      return;
    }
    try {
      const b = el.getBBox();
      let y0 = b.y;
      let y1 = b.y + b.height;
      if (clipBounds?.minY !== undefined) y0 = Math.max(y0, clipBounds.minY);
      if (clipBounds?.maxY !== undefined) y1 = Math.min(y1, clipBounds.maxY);
      const clippedH = y1 - y0;
      if (b.width > 0.5 && clippedH > 0.5) {
        let mat: [number, number, number, number, number, number] | null = null;
        const svg = el.ownerSVGElement ?? svgRef.current;
        if (svg && typeof svg.getScreenCTM === 'function' && typeof el.getScreenCTM === 'function') {
          const svgCtm = svg.getScreenCTM();
          const elCtm = el.getScreenCTM();
          if (svgCtm && elCtm) {
            const rel = svgCtm.inverse().multiply(elCtm);
            const vals: [number, number, number, number, number, number] = [
              rel.a,
              rel.b,
              rel.c,
              rel.d,
              rel.e,
              rel.f,
            ];
            if (vals.every((v) => Number.isFinite(v))) {
              mat = vals;
            }
          }
        }
        setGeom({
          box: { x: b.x, y: y0, w: b.width, h: clippedH },
          mat,
        });
      } else {
        setGeom(null);
      }
    } catch {
      setGeom(null);
    }
  }, [svgRef, geomRef, depKey, clipBounds?.minY, clipBounds?.maxY]);

  if (!geom) return null;
  const { box, mat } = geom;

  const isCoarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  const magX = mat ? Math.max(0.2, Math.hypot(mat[0], mat[1])) : 1;
  const magY = mat ? Math.max(0.2, Math.hypot(mat[2], mat[3])) : 1;
  const invX = 1 / magX;
  const invY = 1 / magY;
  const visScale = isCoarse ? 1.25 : 1.05;
  const hitR = isCoarse ? 16 : 11;

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const padX = 2.5 * invX;
  const padY = 2.5 * invY;
  const rx = box.x - padX;
  const ry = box.y - padY;
  const rw = box.w + padX * 2;
  const rh = box.h + padY * 2;

  const rotY = ry - (isCoarse ? 22 : 18) * invY;
  const handleScaleAttr = `scale(${(invX * visScale).toFixed(4)} ${(invY * visScale).toFixed(4)})`;
  const matStr = mat
    ? `matrix(${mat[0].toFixed(4)} ${mat[1].toFixed(4)} ${mat[2].toFixed(4)} ${mat[3].toFixed(4)} ${mat[4].toFixed(4)} ${mat[5].toFixed(4)})`
    : undefined;

  return (
    <g
      data-sculpt-ui="true"
      data-acc-gizmo="true"
      data-gizmo-overlay="true"
      transform={matStr}
      style={{ touchAction: 'none' }}
    >
      {/* Dashed bounding box — interior acts as move target */}
      <rect
        x={rx}
        y={ry}
        width={rw}
        height={rh}
        rx={2 * Math.min(invX, invY)}
        fill="transparent"
        stroke="#3B82F6"
        strokeWidth="1.25"
        strokeDasharray="3.5 2.5"
        vectorEffect="non-scaling-stroke"
        pointerEvents={allowBodyMove ? 'all' : 'none'}
        style={allowBodyMove ? { cursor: 'move', touchAction: 'none' } : undefined}
        onPointerDown={
          allowBodyMove
            ? (e) => {
                e.stopPropagation();
                onHandleDown('body', e, box);
              }
            : undefined
        }
      />

      {/* Top Rotation Stem + Handle */}
      <line
        x1={cx}
        y1={ry}
        x2={cx}
        y2={rotY}
        stroke="#3B82F6"
        strokeWidth="1.2"
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
      <g
        transform={`translate(${cx} ${rotY}) ${handleScaleAttr}`}
        data-gizmo-handle="rotate"
        style={{ cursor: 'grab', touchAction: 'none' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onHandleDown('rotate', e, box);
        }}
      >
        <circle cx="0" cy="0" r={hitR} fill="transparent" />
        <circle cx="0" cy="0" r="5" fill="#3B82F6" stroke="#ffffff" strokeWidth="1.3" />
      </g>

      {/* Rig Pose Move Handle (green center dot) */}
      {showRigMoveHandle && onRigMoveDown ? (
        <g
          transform={`translate(0 0) ${handleScaleAttr}`}
          data-gizmo-handle="move"
          style={{ cursor: 'move', touchAction: 'none' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            onRigMoveDown(e);
          }}
        >
          <circle cx="0" cy="0" r={hitR} fill="transparent" />
          <circle cx="0" cy="0" r="4.5" fill="#10B981" stroke="#ffffff" strokeWidth="1.3" />
        </g>
      ) : null}

      {/* 4 Green Side Scale Handles (anchor opposite side; Shift = symmetric) + Corner Proportional */}
      {showScaleHandle ? (
        <>
          {/* Left edge (anchors right edge) */}
          <g
            transform={`translate(${rx} ${cy}) ${handleScaleAttr}`}
            data-gizmo-handle="scaleLeft"
            style={{ cursor: 'ew-resize', touchAction: 'none' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onHandleDown('scaleLeft', e, box);
            }}
          >
            <circle cx="0" cy="0" r={hitR} fill="transparent" />
            <rect x="-2.8" y="-6.5" width="5.6" height="13" rx="2.4" fill="#10B981" stroke="#ffffff" strokeWidth="1.2" />
          </g>

          {/* Right edge (anchors left edge) */}
          <g
            transform={`translate(${rx + rw} ${cy}) ${handleScaleAttr}`}
            data-gizmo-handle="scaleRight"
            style={{ cursor: 'ew-resize', touchAction: 'none' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onHandleDown('scaleRight', e, box);
            }}
          >
            <circle cx="0" cy="0" r={hitR} fill="transparent" />
            <rect x="-2.8" y="-6.5" width="5.6" height="13" rx="2.4" fill="#10B981" stroke="#ffffff" strokeWidth="1.2" />
          </g>

          {/* Top edge (anchors bottom edge) */}
          <g
            transform={`translate(${cx} ${ry}) ${handleScaleAttr}`}
            data-gizmo-handle="scaleTop"
            style={{ cursor: 'ns-resize', touchAction: 'none' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onHandleDown('scaleTop', e, box);
            }}
          >
            <circle cx="0" cy="0" r={hitR} fill="transparent" />
            <rect x="-6.5" y="-2.8" width="13" height="5.6" rx="2.4" fill="#10B981" stroke="#ffffff" strokeWidth="1.2" />
          </g>

          {/* Bottom edge (anchors top edge) */}
          <g
            transform={`translate(${cx} ${ry + rh}) ${handleScaleAttr}`}
            data-gizmo-handle="scaleBottom"
            style={{ cursor: 'ns-resize', touchAction: 'none' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onHandleDown('scaleBottom', e, box);
            }}
          >
            <circle cx="0" cy="0" r={hitR} fill="transparent" />
            <rect x="-6.5" y="-2.8" width="13" height="5.6" rx="2.4" fill="#10B981" stroke="#ffffff" strokeWidth="1.2" />
          </g>

          {/* Bottom-right Proportional Scale Corner */}
          <g
            transform={`translate(${rx + rw} ${ry + rh}) ${handleScaleAttr}`}
            data-gizmo-handle="scale"
            style={{ cursor: 'nwse-resize', touchAction: 'none' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onHandleDown('scale', e, box);
            }}
          >
            <circle cx="0" cy="0" r={hitR} fill="transparent" />
            <rect x="-4.5" y="-4.5" width="9" height="9" rx="2" fill="#F59E0B" stroke="#ffffff" strokeWidth="1.3" />
          </g>
        </>
      ) : null}
    </g>
  );
}

const HOVER_SILHOUETTE_FILTER =
  'drop-shadow(0 0 1px #60A5FA) drop-shadow(0 0 1px #60A5FA)';
const SELECT_SILHOUETTE_FILTER =
  'drop-shadow(0 0 1.4px #3B82F6) drop-shadow(0 0 1.2px #3B82F6)';

export interface GachaPoseInteractive {
  enabled: boolean;
  selectedRigPart: GachaRigPartName | null;
  hoveredRigPart?: GachaRigPartName | null;
  onHoverRigPart?: (part: GachaRigPartName | null) => void;
  onRigPartPointerDown: (
    part: GachaRigPartName,
    mode: 'move' | 'rotate',
    e: ReactPointerEvent<SVGElement>
  ) => void;
}

export interface GachaNebulaSvgProps {
  config: CharacterAvatarConfig;
  name?: string;
  transparent?: boolean;
  className?: string;
  style?: CSSProperties;
  svgRef?: React.Ref<SVGSVGElement>;
  cropMode?: 'bust' | 'full';
  viewBoxOverride?: string;
  editInteractive?: GachaEditInteractive;
  poseInteractive?: GachaPoseInteractive;
  animFrame?: SampledGachaAnimFrame | null;
}

export const GachaNebulaSvg = memo(function GachaNebulaSvg({
  config,
  name,
  transparent = false,
  className = '',
  style,
  svgRef,
  cropMode = 'bust',
  viewBoxOverride,
  editInteractive,
  poseInteractive,
  animFrame,
}: GachaNebulaSvgProps) {
  const uid = useId().replace(/:/g, '');
  const g = useMemo(() => normalizeGachaNebulaConfig(config.gachaNebula), [config.gachaNebula]);
  const inc = useMemo(() => normalizeGachaInclusiveConfig(g.inclusive), [g.inclusive]);
  const requiredParts = useMemo(() => computeRequiredCategories(g), [g]);
  const { manifest, poses, version: assetVersion } = useGachaNebulaAssets(requiredParts);
  const localSvgRef = useRef<SVGSVGElement | null>(null);
  const selectedGeomRef = useRef<SVGGElement | null>(null);
  const selectedRigGeomRef = useRef<SVGGElement | null>(null);

  const setMergedSvgRef = (el: SVGSVGElement | null) => {
    localSvgRef.current = el;
    if (typeof svgRef === 'function') {
      svgRef(el);
    } else if (svgRef && 'current' in svgRef) {
      (svgRef as React.MutableRefObject<SVGSVGElement | null>).current = el;
    }
  };

  const topGizmoOverlay: {
    current: {
      geomRef: React.RefObject<SVGGElement | null>;
      depKey: string;
      showScaleHandle: boolean;
      allowBodyMove: boolean;
      clipBounds?: { minY?: number; maxY?: number };
      showRigMoveHandle?: boolean;
      onRigMoveDown?: (e: ReactPointerEvent<SVGElement>) => void;
      onHandleDown: (
        handle: GachaGizmoHandle,
        e: ReactPointerEvent<SVGElement>,
        localBBox?: { x: number; y: number; w: number; h: number } | null
      ) => void;
    } | null;
  } = { current: null };

  const viewBox =
    viewBoxOverride ?? (cropMode === 'full' ? '0 0 320 640' : '44 52 232 232');

  const skinColors: GachaSlotColors = { c1: g.skinColor, c2: g.skinOutline, c3: g.skinColor };
  const hidden = g.hiddenSlots ?? {};
  const isHidden = (slot: GachaAdjustableSlotId) => Boolean(hidden[slot]);
  const adjOf = (slot: GachaAdjustableSlotId) => adjTransform(getSlotAdjustment(g.adjustments, slot));

  // Build render collector for defs (deduplicated tint filters + gradients + eye clipPaths)
  const collector: RenderCollector = {
    uid,
    tintHexes: new Set<string>(),
    gradients: [],
    clipPaths: [],
    gradCounter: 0,
  };

  const editCursor = 'move';

  const gizmoDepKey = `${editInteractive?.selectedSlot ?? ''}:${editInteractive?.selectedExtraId ?? ''}:${assetVersion}:${JSON.stringify(
    editInteractive?.selectedSlot ? getSlotAdjustment(g.adjustments, editInteractive.selectedSlot) : null
  )}`;

  const renderSlot = (
    slotId: GachaAdjustableSlotId,
    baseTransform: string | undefined,
    content: ReactNode,
    clipBounds?: { minY?: number; maxY?: number }
  ): ReactNode => {
    if (!content || isHidden(slotId)) return null;
    const effAdj = getSlotAdjustment(g.adjustments, slotId);
    const adj = adjTransform(effAdj);
    const interactive = Boolean(editInteractive?.enabled);
    const isSelected = interactive && editInteractive?.selectedSlot === slotId && !editInteractive?.selectedExtraId;
    const isHovered = interactive && editInteractive?.hoveredSlot === slotId && !isSelected;

    const slotStyle: CSSProperties | undefined = interactive
      ? {
          cursor: editCursor,
          touchAction: 'none',
          filter: isSelected
            ? SELECT_SILHOUETTE_FILTER
            : isHovered
              ? HOVER_SILHOUETTE_FILTER
              : undefined,
        }
      : undefined;

    if (isSelected && editInteractive) {
      topGizmoOverlay.current = {
        geomRef: selectedGeomRef,
        depKey: gizmoDepKey,
        showScaleHandle: true,
        allowBodyMove: true,
        clipBounds,
        onHandleDown: (h, e, box) => editInteractive.onSlotPointerDown(slotId, h, e, box),
      };
    }

    const inner = (
      <g
        data-gacha-slot={slotId}
        transform={adj}
        onPointerEnter={
          interactive ? (e) => { e.stopPropagation(); editInteractive?.onHoverSlot(slotId); } : undefined
        }
        onPointerLeave={
          interactive ? () => editInteractive?.onHoverSlot(null) : undefined
        }
        onPointerDown={
          interactive
            ? (e) => {
                e.stopPropagation();
                editInteractive?.onSlotPointerDown(slotId, 'body', e);
              }
            : undefined
        }
      >
        <g ref={isSelected ? selectedGeomRef : undefined} style={slotStyle}>
          {content}
        </g>
      </g>
    );

    return baseTransform ? <g transform={baseTransform}>{inner}</g> : inner;
  };

  const slotCol = (slot: GachaAdjustableSlotId, fallback: GachaSlotColors): GachaSlotColors =>
    g.slotColorOverrides?.[slot] ?? fallback;

  const gazeX = (g.eyeGazeX ?? 0) + (animFrame?.eyeGazeX ?? 0);
  const gazeY = (g.eyeGazeY ?? 0) + (animFrame?.eyeGazeY ?? 0);
  const blinkAmount = Math.max(0, Math.min(1, animFrame?.blink ?? 0));
  const blinkScaleY = Math.max(0.07, 1 - blinkAmount * 0.93);

  const renderEyeContents = (
    eye: GachaEyeFrame,
    eyeColors: GachaSlotColors,
    pupilIdx: number,
    pupilColors: GachaSlotColors,
    pupilSlot: 'pupilLeft' | 'pupilRight' | null,
    gx: number,
    gy: number,
    pupilScale: number,
    sideKey: string
  ): ReactNode => {
    const pupilNode =
      pupilIdx > 0 && (!pupilSlot || !isHidden(pupilSlot)) ? (
        <g transform={eye.pm ? matAttr(eye.pm) : undefined}>
          <g transform={pupilSlot ? adjOf(pupilSlot) : undefined}>
            {renderPrimitives(getFrame('pupils', pupilIdx), pupilColors, collector, `pupil${sideKey}`)}
          </g>
        </g>
      ) : null;

    const hiInteractive = Boolean(editInteractive?.enabled) && sideKey === 'L';
    const hiSelected =
      hiInteractive &&
      editInteractive?.selectedSlot === 'eyeHighlight' &&
      !editInteractive?.selectedExtraId;
    const hiHovered =
      hiInteractive &&
      editInteractive?.hoveredSlot === 'eyeHighlight' &&
      !hiSelected;
    const hiAdj = adjOf('eyeHighlight');
    if (hiSelected && editInteractive && g.eyeHighlight > 0 && !isHidden('eyeHighlight')) {
      topGizmoOverlay.current = {
        geomRef: selectedGeomRef,
        depKey: `eyeHighlight:${assetVersion}:${JSON.stringify(getSlotAdjustment(g.adjustments, 'eyeHighlight'))}`,
        showScaleHandle: true,
        allowBodyMove: true,
        onHandleDown: (h, e, box) => editInteractive.onSlotPointerDown('eyeHighlight', h, e, box),
      };
    }

    const highlightNode =
      g.eyeHighlight > 0 && !isHidden('eyeHighlight') ? (
        <g transform={eye.hm ? matAttr(eye.hm) : undefined}>
          <g
            data-gacha-slot="eyeHighlight"
            transform={hiAdj}
            style={
              editInteractive?.enabled
                ? {
                    cursor: editCursor,
                    touchAction: 'none',
                    filter: hiSelected
                      ? SELECT_SILHOUETTE_FILTER
                      : hiHovered
                        ? HOVER_SILHOUETTE_FILTER
                        : undefined,
                  }
                : undefined
            }
            onPointerEnter={
              editInteractive?.enabled
                ? (e) => {
                    e.stopPropagation();
                    editInteractive.onHoverSlot('eyeHighlight');
                  }
                : undefined
            }
            onPointerLeave={
              editInteractive?.enabled
                ? () => editInteractive.onHoverSlot(null)
                : undefined
            }
            onPointerDown={
              editInteractive?.enabled
                ? (e) => {
                    e.stopPropagation();
                    editInteractive.onSlotPointerDown('eyeHighlight', 'body', e);
                  }
                : undefined
            }
          >
            <g ref={hiSelected ? selectedGeomRef : undefined}>
              {renderPrimitives(
                getFrame('eyeHighlight', g.eyeHighlight),
                { c1: '#ffffff', c2: '#ffffff', c3: '#ffffff' },
                collector,
                `eyeHi${sideKey}`,
                g.eyeHighlightOpacity
              )}
            </g>
          </g>
        </g>
      ) : null;

    const wrapBlink = (inner: ReactNode) =>
      blinkAmount > 0.01 ? (
        <g transform={`translate(0 1) scale(1 ${blinkScaleY.toFixed(3)}) translate(0 -1)`}>
          {inner}
        </g>
      ) : (
        inner
      );

    const needsSplit = gx !== 0 || gy !== 0 || Math.abs(pupilScale - 1) > 0.005;
    if (!needsSplit) {
      return wrapBlink(
        <g data-export-part="eyes">
          {renderPrimitives(eye.p, eyeColors, collector, `eye${sideKey}`)}
          {pupilNode}
          {highlightNode}
        </g>
      );
    }

    const firstIrisIdx = eye.p.findIndex((pr) => pr.l === 'c1' || pr.l === 'c2');
    const bgPrims: GachaPrim[] = [];
    const irisPrims: GachaPrim[] = [];
    const fgPrims: GachaPrim[] = [];
    const scleraShapes: Array<{ d: string; m?: Matrix6 }> = [];

    eye.p.forEach((pr, idx) => {
      if (pr.k === 'p' && pr.l === 'c4') {
        scleraShapes.push({ d: pr.d, m: pr.m });
      }
      if (pr.l === 'c1' || pr.l === 'c2') {
        irisPrims.push(pr);
      } else if (firstIrisIdx === -1 || idx < firstIrisIdx) {
        bgPrims.push(pr);
      } else {
        fgPrims.push(pr);
      }
    });

    let clipId: string | undefined;
    if (scleraShapes.length > 0) {
      clipId = `${uid}-eyeclip-${sideKey}`;
      collector.clipPaths.push({ id: clipId, shapes: scleraShapes });
    }

    const px = eye.pm ? eye.pm[4] : 0;
    const py = eye.pm ? eye.pm[5] : 0;
    const dilationTransform =
      Math.abs(pupilScale - 1) > 0.005
        ? `translate(${px} ${py}) scale(${pupilScale.toFixed(3)}) translate(${-px} ${-py})`
        : undefined;

    return wrapBlink(
      <g data-export-part="eyes">
        {renderPrimitives(bgPrims, eyeColors, collector, `eye${sideKey}bg`)}
        <g clipPath={clipId ? `url(#${clipId})` : undefined}>
          <g transform={gx !== 0 || gy !== 0 ? `translate(${gx} ${gy})` : undefined}>
            <g transform={dilationTransform}>
              {renderPrimitives(irisPrims, eyeColors, collector, `eye${sideKey}iris`)}
              {pupilNode}
            </g>
            {highlightNode}
          </g>
        </g>
        {renderPrimitives(fgPrims, eyeColors, collector, `eye${sideKey}fg`)}
      </g>
    );
  };

  interface SubLayerSpec {
    key: string;
    slotId?: GachaAdjustableSlotId;
    baseOrder: number;
    node: ReactNode;
  }

  const promotedSceneLayers: Array<{ key: string; order: number; node: ReactNode }> = [];

  const renderHead = (poseMat?: Matrix6, poseBaseOrder = 180): ReactNode => {
    const eyeL = getEyeFrame('eyeLeft', g.eyeLeft);
    const eyeR = getEyeFrame('eyeRight', g.linkEyes ? g.eyeLeft : g.eyeRight);
    const eyeLColors = slotCol('eyeLeft', g.eyeLeftColors);
    const eyeRColors = slotCol('eyeRight', g.linkEyes ? g.eyeLeftColors : g.eyeRightColors);
    const pupilRIdx = g.linkEyes ? g.pupilLeft : g.pupilRight;
    const pupilLColors = slotCol('pupilLeft', g.pupilLeftColors);
    const pupilRColors = slotCol('pupilRight', g.linkEyes ? g.pupilLeftColors : g.pupilRightColors);
    const blushResolved = resolveCalibratedBlush(g.blushColor, g.blushOpacity, inc.blushCalibration);

    const headTransform = `translate(1.6 -2.8) scale(${g.headScale})`;
    const zOf = (slot?: GachaAdjustableSlotId) => (slot ? (g.adjustments[slot]?.z ?? 0) * 25 : 0);

    const headLayers: Array<SubLayerSpec & { order: number }> = [
      {
        key: 'earRight',
        slotId: 'earRight',
        baseOrder: 10,
        order: 10 + zOf('earRight'),
        node: renderSlot(
          'earRight',
          'matrix(-0.75 0 0 1 44.8 -21.1)',
          <g data-export-part="ears">
            {renderPrimitives(getFrame('ears', g.earRight), slotCol('earRight', g.earColors), collector, 'earR')}
          </g>
        ),
      },
      {
        key: 'hearingAidRight',
        slotId: 'hearingAidRight',
        baseOrder: 12,
        order: 12 + zOf('hearingAidRight'),
        node:
          inc.hearingAid === 'dir' || inc.hearingAid === 'ambos'
            ? renderSlot(
                'hearingAidRight',
                undefined,
                <HearingAidVector side="right" color={slotCol('hearingAidRight', { c1: inc.hearingAidColor, c2: inc.hearingAidColor, c3: inc.hearingAidColor }).c1} />
              )
            : null,
      },
      {
        key: 'sideHairRight',
        slotId: 'sideHairRight',
        baseOrder: 20,
        order: 20 + zOf('sideHairRight'),
        node: renderSlot(
          'sideHairRight',
          'matrix(-1 0 0 1 49.8 0)',
          <g data-export-part="hair_side">
            {renderPrimitives(
              getFrame('sideHair', g.sideHairRight),
              slotCol('sideHairRight', g.hairColors),
              collector,
              'sideR',
              1,
              g.hairFadeOpacity
            )}
          </g>
        ),
      },
      {
        key: 'headSkin',
        slotId: 'headSkin',
        baseOrder: 30,
        order: 30 + zOf('headSkin'),
        node: renderSlot(
          'headSkin',
          'matrix(0.785 0 0 0.808 -2.5 -47.2)',
          <g data-export-part="face">
            {renderPrimitives(getFrame('headShape', g.headShape), slotCol('headSkin', skinColors), collector, 'headSkin')}
          </g>
        ),
      },
      {
        key: 'vitiligoHead',
        slotId: 'vitiligoHead',
        baseOrder: 32,
        order: 32 + zOf('vitiligoHead'),
        node:
          inc.vitiligo === 'rosto' ||
          inc.vitiligo === 'rosto_e_corpo' ||
          inc.vitiligo === 'assimetrico'
            ? renderSlot(
                'vitiligoHead',
                'matrix(0.785 0 0 0.808 -2.5 -47.2)',
                <VitiligoHeadOverlay
                  pattern={inc.vitiligo}
                  color={inc.vitiligoColor}
                  opacity={inc.vitiligoOpacity}
                />
              )
            : null,
      },
      {
        key: 'blush',
        slotId: 'blush',
        baseOrder: 40,
        order: 40 + zOf('blush'),
        node: renderSlot(
          'blush',
          'matrix(0.785 0 0 0.808 13 -21)',
          <g
            data-export-part="face_marks"
            style={
              blushResolved.mixBlendMode && blushResolved.mixBlendMode !== 'normal'
                ? { mixBlendMode: blushResolved.mixBlendMode }
                : undefined
            }
          >
            {renderPrimitives(
              getFrame('blush', g.blush),
              { c1: blushResolved.color, c2: blushResolved.color, c3: blushResolved.color },
              collector,
              'blush',
              blushResolved.opacity
            )}
          </g>
        ),
      },
      {
        key: 'mouth',
        slotId: 'mouth',
        baseOrder: 50,
        order: 50 + zOf('mouth'),
        node: renderSlot(
          'mouth',
          'matrix(1.124 0 0 1.157 13 -7)',
          <g data-export-part="mouth">
            {renderPrimitives(getFrame('mouth', g.mouth), slotCol('mouth', g.mouthColors), collector, 'mouth')}
          </g>
        ),
      },
      {
        key: 'braces',
        slotId: 'braces',
        baseOrder: 52,
        order: 52 + zOf('braces'),
        node: inc.braces
          ? renderSlot(
              'braces',
              'matrix(1.124 0 0 1.157 13 -7)',
              <MouthExtrasOverlay braces={true} bracesColor={inc.bracesColor} fangs="nenhum" />
            )
          : null,
      },
      {
        key: 'fangs',
        slotId: 'fangs',
        baseOrder: 54,
        order: 54 + zOf('fangs'),
        node:
          inc.fangs !== 'nenhum'
            ? renderSlot(
                'fangs',
                'matrix(1.124 0 0 1.157 13 -7)',
                <MouthExtrasOverlay braces={false} bracesColor={inc.bracesColor} fangs={inc.fangs} />
              )
            : null,
      },
      {
        key: 'eyeRight',
        slotId: 'eyeRight',
        baseOrder: 60,
        order: 60 + zOf('eyeRight'),
        node: renderSlot(
          'eyeRight',
          'translate(33.5 -32.5)',
          eyeR
            ? renderEyeContents(
                eyeR,
                eyeRColors,
                pupilRIdx,
                pupilRColors,
                'pupilRight',
                Math.round(gazeX * 0.72 * 10) / 10,
                gazeY,
                inc.pupilScaleRight,
                'R'
              )
            : null
        ),
      },
      {
        key: 'nose',
        slotId: 'nose',
        baseOrder: 70,
        order: 70 + zOf('nose'),
        node: renderSlot(
          'nose',
          'translate(19 -17)',
          <g data-export-part="nose">
            {renderPrimitives(getFrame('nose', g.nose), slotCol('nose', g.noseColors), collector, 'nose')}
          </g>
        ),
      },
      {
        key: 'eyeLeft',
        slotId: 'eyeLeft',
        baseOrder: 80,
        order: 80 + zOf('eyeLeft'),
        node: renderSlot(
          'eyeLeft',
          'translate(-7.5 -32.5)',
          eyeL
            ? renderEyeContents(
                eyeL,
                eyeLColors,
                g.pupilLeft,
                pupilLColors,
                'pupilLeft',
                gazeX,
                gazeY,
                inc.pupilScaleLeft,
                'L'
              )
            : null
        ),
      },
      {
        key: 'faceShadow',
        slotId: 'faceShadow',
        baseOrder: 90,
        order: 90 + zOf('faceShadow'),
        node: renderSlot(
          'faceShadow',
          'matrix(1.011 0 0 1.011 -2.4 -47.4)',
          g.faceShadow > 0
            ? renderPrimitives(
                getFrame('faceShadow', g.faceShadow),
                { c1: '#1a1530', c2: '#1a1530', c3: '#1a1530' },
                collector,
                'fshad',
                g.faceShadowOpacity
              )
            : null
        ),
      },
      {
        key: 'rearHair',
        slotId: 'rearHair',
        baseOrder: 100,
        order: 100 + zOf('rearHair'),
        node: renderSlot(
          'rearHair',
          'matrix(0.785 0 0 0.808 -2.8 -58.7)',
          <g data-export-part="hair_side">
            {renderPrimitives(
              getFrame('rearHair', g.rearHair),
              slotCol('rearHair', g.hairColors),
              collector,
              'rearHair',
              1,
              g.hairFadeOpacity
            )}
          </g>
        ),
      },
      {
        key: 'faceAcc2',
        slotId: 'faceAcc2',
        baseOrder: 110,
        order: 110 + zOf('faceAcc2'),
        node: renderSlot(
          'faceAcc2',
          'matrix(0.785 0 0 0.808 -12 -13)',
          <g data-export-part="face_marks">
            {renderPrimitives(getFrame('faceAcc', g.faceAcc2), slotCol('faceAcc2', g.faceAcc2Colors), collector, 'facc2')}
          </g>
        ),
      },
      {
        key: 'faceAcc1',
        slotId: 'faceAcc1',
        baseOrder: 120,
        order: 120 + zOf('faceAcc1'),
        node: renderSlot(
          'faceAcc1',
          'matrix(0.785 0 0 0.808 -12 -13)',
          <g data-export-part="face_marks">
            {renderPrimitives(getFrame('faceAcc', g.faceAcc1), slotCol('faceAcc1', g.faceAcc1Colors), collector, 'facc1')}
          </g>
        ),
      },
      {
        key: 'glasses',
        slotId: 'glasses',
        baseOrder: 130,
        order: 130 + zOf('glasses'),
        node: renderSlot(
          'glasses',
          'matrix(0.785 0 0 0.808 10 -25)',
          <g data-export-part="glasses">
            {renderPrimitives(getFrame('glasses', g.glasses), slotCol('glasses', g.glassesColors), collector, 'glasses')}
          </g>
        ),
      },
      {
        key: 'earLeft',
        slotId: 'earLeft',
        baseOrder: 140,
        order: 140 + zOf('earLeft'),
        node: renderSlot(
          'earLeft',
          'translate(-45 -21.1)',
          <g data-export-part="ears">
            {renderPrimitives(getFrame('ears', g.earLeft), slotCol('earLeft', g.earColors), collector, 'earL')}
          </g>
        ),
      },
      {
        key: 'hearingAidLeft',
        slotId: 'hearingAidLeft',
        baseOrder: 142,
        order: 142 + zOf('hearingAidLeft'),
        node:
          inc.hearingAid === 'esq' || inc.hearingAid === 'ambos'
            ? renderSlot(
                'hearingAidLeft',
                undefined,
                <HearingAidVector side="left" color={slotCol('hearingAidLeft', { c1: inc.hearingAidColor, c2: inc.hearingAidColor, c3: inc.hearingAidColor }).c1} />
              )
            : null,
      },
      {
        key: 'sideHairLeft',
        slotId: 'sideHairLeft',
        baseOrder: 150,
        order: 150 + zOf('sideHairLeft'),
        node: renderSlot(
          'sideHairLeft',
          'translate(-40 0)',
          <g data-export-part="hair_side">
            {renderPrimitives(
              getFrame('sideHair', g.sideHairLeft),
              slotCol('sideHairLeft', g.hairColors),
              collector,
              'sideL',
              1,
              g.hairFadeOpacity
            )}
          </g>
        ),
      },
      {
        key: 'frontHair',
        slotId: 'frontHair',
        baseOrder: 160,
        order: 160 + zOf('frontHair'),
        node: renderSlot(
          'frontHair',
          'translate(8 -81) matrix(0.785 0 0 0.808 -5.6 15.8)',
          <g id="rig-hair-front" data-export-part="hair_front">
            {renderPrimitives(
              getFrame('frontHair', g.frontHair),
              slotCol('frontHair', g.hairColors),
              collector,
              'frontHair',
              1,
              g.hairFadeOpacity
            )}
          </g>
        ),
      },
      {
        key: 'eyebrowLeft',
        slotId: 'eyebrowLeft',
        baseOrder: 170,
        order: 170 + zOf('eyebrowLeft'),
        node: renderSlot(
          'eyebrowLeft',
          'translate(-12.2 -59.5) matrix(0.901 0 0 0.927 0.7 0.6)',
          <g data-export-part="eyebrows">
            {renderPrimitives(getFrame('eyebrows', g.eyebrowLeft), slotCol('eyebrowLeft', g.eyebrowColors), collector, 'browL')}
          </g>
        ),
      },
      {
        key: 'eyebrowRight',
        slotId: 'eyebrowRight',
        baseOrder: 175,
        order: 175 + zOf('eyebrowRight'),
        node: renderSlot(
          'eyebrowRight',
          'translate(34 -59) matrix(-0.591 0 0 0.927 -0.5 0.6)',
          <g data-export-part="eyebrows">
            {renderPrimitives(getFrame('eyebrows', g.eyebrowRight), slotCol('eyebrowRight', g.eyebrowColors), collector, 'browR')}
          </g>
        ),
      },
      {
        key: 'headAcc2',
        slotId: 'headAcc2',
        baseOrder: 185,
        order: 185 + zOf('headAcc2'),
        node: renderSlot(
          'headAcc2',
          'matrix(0.785 0 0 0.808 3 -62)',
          <g data-export-part="headgear">
            {renderPrimitives(getFrame('headAcc', g.headAcc2), slotCol('headAcc2', g.headAcc2Colors), collector, 'hacc2')}
          </g>
        ),
      },
      {
        key: 'ahoge',
        slotId: 'ahoge',
        baseOrder: 195,
        order: 195 + zOf('ahoge'),
        node: renderSlot(
          'ahoge',
          'translate(-12.8 -92.9) matrix(0.785 0 0 0.808 -0.7 -0.1)',
          <g data-export-part="hair_top">
            {renderPrimitives(
              getFrame('ahoge', g.ahoge),
              slotCol('ahoge', g.hairColors),
              collector,
              'ahoge',
              1,
              g.hairFadeOpacity
            )}
          </g>
        ),
      },
      {
        key: 'hat',
        slotId: 'hat',
        baseOrder: 205,
        order: 205 + zOf('hat'),
        node: renderSlot(
          'hat',
          'matrix(0.785 0 0 0.808 4 -62)',
          <g data-export-part="headgear">
            {renderPrimitives(getFrame('hat', g.hat), slotCol('hat', g.hatColors), collector, 'hat')}
          </g>
        ),
      },
      {
        key: 'headAcc1',
        slotId: 'headAcc1',
        baseOrder: 215,
        order: 215 + zOf('headAcc1'),
        node: renderSlot(
          'headAcc1',
          'matrix(0.785 0 0 0.808 3 -62)',
          <g data-export-part="headgear">
            {renderPrimitives(getFrame('headAcc', g.headAcc1), slotCol('headAcc1', g.headAcc1Colors), collector, 'hacc1')}
          </g>
        ),
      },
    ];

    const headZ = g.adjustments.head?.z ?? 0;
    const localHeadLayers: typeof headLayers = [];
    for (const layer of headLayers) {
      if (!layer.node) continue;
      const slotZ = layer.slotId ? (g.adjustments[layer.slotId]?.z ?? 0) : 0;
      // If a head child has strong negative Z (<= -5) or strong positive Z (>= 5) and poseMat is available,
      // promote it to unifiedSceneLayers so it can weave behind/in front of body/hands/scarf too!
      if (poseMat && layer.slotId && Math.abs(slotZ) >= 5) {
        promotedSceneLayers.push({
          key: `promoted-head-${layer.key}`,
          order: poseBaseOrder + headZ * 25 + layer.baseOrder * 0.01 + slotZ * 25,
          node: (
            <g key={`promoted-head-${layer.key}`} transform={matAttr(poseMat)}>
              <g transform={headTransform}>
                <g transform={adjOf('head')}>{layer.node}</g>
              </g>
            </g>
          ),
        });
      } else {
        localHeadLayers.push(layer);
      }
    }

    localHeadLayers.sort((a, b) => a.order - b.order);

    return (
      <g transform={headTransform}>
        <g transform={adjOf('head')}>
          {localHeadLayers.map((l) => (l.node ? <g key={l.key}>{l.node}</g> : null))}
        </g>
      </g>
    );
  };

  const renderHand = (isBack: boolean, poseMat?: Matrix6, poseBaseOrder = 100): ReactNode => {
    const hands = getCachedHandsPart();
    const glovesBank = getCachedGlovesPart();
    const handRaw = isBack ? g.handRight : g.handLeft;
    const handFrame =
      handRaw > 0 && hands && hands.length > 0
        ? hands[Math.min(Math.max(0, handRaw - 1), hands.length - 1)]
        : undefined;
    const prefix = isBack ? 'handR' : 'handL';
    const wrapperTransform = isBack ? 'matrix(-1 0 0 1 -0.8 1)' : 'translate(0.3 0)';

    const forearmSlot: GachaAdjustableSlotId = isBack ? 'forearmRight' : 'forearmLeft';
    const handSlot: GachaAdjustableSlotId = isBack ? 'handRight' : 'handLeft';
    const ringSlot: GachaAdjustableSlotId = isBack ? 'ringsRight' : 'ringsLeft';
    const gloveSlot: GachaAdjustableSlotId = isBack ? 'glovesRight' : 'glovesLeft';
    const wristSlot: GachaAdjustableSlotId = isBack ? 'wristRight' : 'wristLeft';
    const slvSlot: GachaAdjustableSlotId = isBack ? 'sleevesLowerRight' : 'sleevesLowerLeft';
    const zOf = (s: GachaAdjustableSlotId) => (g.adjustments[s]?.z ?? 0) * 25;

    let glovePrims: readonly GachaPrim[] | undefined;
    if (g.gloves > 0 && handFrame?.gs && glovesBank) {
      const bank = glovesBank[String(handFrame.gs)];
      if (bank && bank.length > 0) {
        glovePrims = bank[Math.min(g.gloves - 1, bank.length - 1)];
      }
    }

    const armProsthesis = isBack ? inc.prosthesis.armRight : inc.prosthesis.armLeft;
    const defaultHandSkin =
      armProsthesis !== 'nenhum'
        ? { c1: inc.prosthesis.color, c2: '#0F172A', c3: inc.prosthesis.accent }
        : skinColors;
    const forearmSkinColors = slotCol(forearmSlot, defaultHandSkin);
    const handSkinColors = slotCol(handSlot, defaultHandSkin);
    const showRing =
      inc.rings === 'ambos' || (isBack ? inc.rings === 'dir' : inc.rings === 'esq');
    const ringColor = isBack
      ? slotCol(ringSlot, { c1: inc.ringsRightColor ?? inc.ringsColor, c2: inc.ringsRightColor ?? inc.ringsColor, c3: inc.ringsRightColor ?? inc.ringsColor }).c1
      : slotCol(ringSlot, { c1: inc.ringsColor, c2: inc.ringsColor, c3: inc.ringsColor }).c1;

    const parts: Array<SubLayerSpec & { order: number }> = [
      {
        key: 'forearm',
        slotId: forearmSlot,
        baseOrder: 8,
        order: 8 + zOf(forearmSlot),
        node: handFrame
          ? renderSlot(
              forearmSlot,
              undefined,
              <g clipPath={`url(#${uid}-clip-forearm)`}>
                {renderPrimitives(handFrame.p, forearmSkinColors, collector, `${prefix}-forearm`)}
              </g>,
              { maxY: 2.4 }
            )
          : null,
      },
      {
        key: 'skin',
        slotId: handSlot,
        baseOrder: 10,
        order: 10 + zOf(handSlot),
        node: handFrame
          ? renderSlot(
              handSlot,
              undefined,
              <g clipPath={`url(#${uid}-clip-hand-palm)`}>
                {renderPrimitives(handFrame.p, handSkinColors, collector, `${prefix}-skin`)}
              </g>,
              { minY: 1.8 }
            )
          : null,
      },
      {
        key: 'rings',
        slotId: ringSlot,
        baseOrder: 15,
        order: 15 + zOf(ringSlot),
        node: showRing
          ? renderSlot(ringSlot, undefined, <HandRingsOverlay color={ringColor} />)
          : null,
      },
      {
        key: 'glove',
        slotId: gloveSlot,
        baseOrder: 20,
        order: 20 + zOf(gloveSlot),
        node: glovePrims
          ? renderSlot(
              gloveSlot,
              handFrame?.gm ? matAttr(handFrame.gm) : undefined,
              renderPrimitives(glovePrims, slotCol(gloveSlot, g.glovesColors), collector, `${prefix}-glove`)
            )
          : null,
      },
      {
        key: 'wrist',
        slotId: wristSlot,
        baseOrder: 30,
        order: 30 + zOf(wristSlot),
        node:
          g.wrist > 0 ? (
            <g transform={handFrame?.sm ? matAttr(handFrame.sm) : undefined}>
              {renderSlot(
                wristSlot,
                'translate(-3 9)',
                renderPrimitives(getFrame('wrist', g.wrist), slotCol(wristSlot, g.wristColors), collector, `${prefix}-wrist`)
              )}
            </g>
          ) : null,
      },
      {
        key: 'slv',
        slotId: slvSlot,
        baseOrder: 40,
        order: 40 + zOf(slvSlot),
        node:
          g.sleeves > 0 ? (
            <g transform={handFrame?.sm ? matAttr(handFrame.sm) : undefined}>
              {renderSlot(
                slvSlot,
                'translate(1.2 -6.4)',
                renderPrimitives(
                  getFrame('sleevesLower', g.sleeves),
                  slotCol(slvSlot, g.sleevesColors),
                  collector,
                  `${prefix}-slv`
                )
              )}
            </g>
          ) : null,
      },
    ];

    const localParts: typeof parts = [];
    for (const p of parts) {
      if (!p.node) continue;
      const slotZ = p.slotId ? (g.adjustments[p.slotId]?.z ?? 0) : 0;
      if (poseMat && p.slotId && p.slotId !== handSlot && slotZ !== 0) {
        promotedSceneLayers.push({
          key: `promoted-${prefix}-${p.key}`,
          order: poseBaseOrder + p.baseOrder * 0.01 + slotZ * 25,
          node: (
            <g key={`promoted-${prefix}-${p.key}`} transform={matAttr(poseMat)}>
              <g transform={wrapperTransform}>{p.node}</g>
            </g>
          ),
        });
      } else {
        localParts.push(p);
      }
    }
    localParts.sort((a, b) => a.order - b.order);

    return (
      <g transform={wrapperTransform}>
        {localParts.map((p) => (p.node ? <g key={p.key}>{p.node}</g> : null))}
      </g>
    );
  };

  const emitOrKeepSubLayers = (
    partKey: string,
    primarySlot: GachaAdjustableSlotId | undefined,
    parts: Array<SubLayerSpec & { order: number }>,
    poseMat?: Matrix6,
    poseBaseOrder = 100
  ): ReactNode => {
    const localParts: typeof parts = [];
    for (const p of parts) {
      if (!p.node) continue;
      const slotZ = p.slotId ? (g.adjustments[p.slotId]?.z ?? 0) : 0;
      if (poseMat && p.slotId && p.slotId !== primarySlot && slotZ !== 0) {
        promotedSceneLayers.push({
          key: `promoted-${partKey}-${p.key}`,
          order: poseBaseOrder + p.baseOrder * 0.01 + slotZ * 25,
          node: (
            <g key={`promoted-${partKey}-${p.key}`} transform={matAttr(poseMat)}>
              {p.node}
            </g>
          ),
        });
      } else {
        localParts.push(p);
      }
    }
    localParts.sort((a, b) => a.order - b.order);
    return <>{localParts.map((p) => (p.node ? <g key={p.key}>{p.node}</g> : null))}</>;
  };

  const renderPosePart = (partName: string, poseMat?: Matrix6, poseBaseOrder = 100): ReactNode => {
    const baseSkin = manifest?.baseSkin;

    switch (partName) {
      case 'backhair': {
        const zOf = (s: GachaAdjustableSlotId) => (g.adjustments[s]?.z ?? 0) * 25;
        const parts: Array<SubLayerSpec & { order: number }> = [
          {
            key: 'ponytail2',
            slotId: 'ponytail2',
            baseOrder: 10,
            order: 10 + zOf('ponytail2'),
            node: (
              <g transform="translate(0.3 -13.8) translate(-35.8 -43)">
                {renderSlot(
                  'ponytail2',
                  'matrix(-0.735 0 0 0.816 56.2 -43)',
                  renderPrimitives(
                    getFrame('ponytail', g.ponytail2),
                    slotCol('ponytail2', g.hairColors),
                    collector,
                    'pony2',
                    1,
                    g.hairFadeOpacity
                  )
                )}
              </g>
            ),
          },
          {
            key: 'ponytail',
            slotId: 'ponytail',
            baseOrder: 20,
            order: 20 + zOf('ponytail'),
            node: (
              <g transform="translate(0.3 -13.8) translate(-35.8 -43)">
                {renderSlot(
                  'ponytail',
                  'matrix(0.816 0 0 0.816 21 -43)',
                  renderPrimitives(
                    getFrame('ponytail', g.ponytail),
                    slotCol('ponytail', g.hairColors),
                    collector,
                    'pony1',
                    1,
                    g.hairFadeOpacity
                  )
                )}
              </g>
            ),
          },
          {
            key: 'backHair',
            slotId: 'backHair',
            baseOrder: 30,
            order: 30 + zOf('backHair'),
            node: (
              <g transform="translate(0.3 -13.8) translate(2.1 0)">
                {renderSlot(
                  'backHair',
                  'matrix(0.816 0 0 0.816 0 0)',
                  renderPrimitives(
                    getFrame('backHair', g.backHair),
                    slotCol('backHair', g.hairColors),
                    collector,
                    'backHair',
                    1,
                    g.hairFadeOpacity
                  )
                )}
              </g>
            ),
          },
        ];
        return emitOrKeepSubLayers('backhair', 'backHair', parts, poseMat, poseBaseOrder);
      }

      case 'cape': {
        const capeNode = renderPrimitives(
          getFrame('cape', g.cape),
          slotCol('cape', g.capeColors),
          collector,
          'cape'
        );
        return renderSlot('cape', 'translate(-0.4 -0.4)', capeNode);
      }

      case 'tail': {
        const tailNode = renderPrimitives(
          getFrame('tail', g.tail),
          slotCol('tail', g.tailColors),
          collector,
          'tail'
        );
        return renderSlot('tail', 'translate(-0.7 -0.1)', tailNode);
      }

      case 'wings': {
        const wingPrims = getFrame('wings', g.wings);
        if (!wingPrims) return null;
        const zOf = (s: GachaAdjustableSlotId) => (g.adjustments[s]?.z ?? 0) * 25;
        const wingParts: Array<SubLayerSpec & { order: number }> = [
          {
            key: 'wingsRight',
            slotId: 'wingsRight',
            baseOrder: 10,
            order: 10 + zOf('wingsRight'),
            node: renderSlot(
              'wingsRight',
              'matrix(-0.769 0.055 0 1 6.5 1) translate(0.5 -0.1)',
              renderPrimitives(wingPrims, slotCol('wingsRight', g.wingsColors), collector, 'wingR')
            ),
          },
          {
            key: 'wingsLeft',
            slotId: 'wingsLeft',
            baseOrder: 20,
            order: 20 + zOf('wingsLeft'),
            node: renderSlot(
              'wingsLeft',
              'translate(-11.9 0.6) translate(0.5 -0.1)',
              renderPrimitives(wingPrims, slotCol('wingsLeft', g.wingsColors), collector, 'wingL')
            ),
          },
        ];
        return emitOrKeepSubLayers('wings', 'wings', wingParts, poseMat, poseBaseOrder);
      }

      case 'backshoulder':
      case 'shoulder': {
        const isBack = partName === 'backshoulder';
        const pfx = isBack ? 'shR' : 'shL';
        const skinSlot: GachaAdjustableSlotId = isBack ? 'armRightSkin' : 'armLeftSkin';
        const slvSlot: GachaAdjustableSlotId = isBack ? 'sleevesRight' : 'sleevesLeft';
        const padSlot: GachaAdjustableSlotId = isBack ? 'shoulderRight' : 'shoulderLeft';
        const armProsthesis = isBack ? inc.prosthesis.armRight : inc.prosthesis.armLeft;
        const zOf = (s: GachaAdjustableSlotId) => (g.adjustments[s]?.z ?? 0) * 25;
        const parts: Array<SubLayerSpec & { order: number }> = [
          {
            key: 'skin',
            slotId: skinSlot,
            baseOrder: 10,
            order: 10 + zOf(skinSlot),
            node: renderSlot(
              skinSlot,
              'translate(0.1 0.2)',
              armProsthesis !== 'nenhum' ? (
                <ProsthesisLimbVector
                  limb="arm"
                  style={armProsthesis}
                  color={inc.prosthesis.color}
                  accent={inc.prosthesis.accent}
                />
              ) : (
                <>
                  {renderPrimitives(baseSkin?.shoulder, slotCol(skinSlot, skinColors), collector, `${pfx}-skin`)}
                  <VitiligoBodyOverlay
                    pattern={inc.vitiligo}
                    color={inc.vitiligoColor}
                    opacity={inc.vitiligoOpacity}
                    target="arm"
                  />
                </>
              )
            ),
          },
          {
            key: 'slv',
            slotId: slvSlot,
            baseOrder: 20,
            order: 20 + zOf(slvSlot),
            node:
              g.sleeves > 0
                ? renderSlot(slvSlot, 'translate(0.1 -0.1)', renderPrimitives(getFrame('sleevesUpper', g.sleeves), slotCol(slvSlot, g.sleevesColors), collector, `${pfx}-slv`))
                : null,
          },
          {
            key: 'pad',
            slotId: padSlot,
            baseOrder: 30,
            order: 30 + zOf(padSlot),
            node:
              g.shoulder > 0
                ? renderSlot(padSlot, 'translate(2.5 -12.9)', renderPrimitives(getFrame('shoulder', g.shoulder), slotCol(padSlot, g.shoulderColors), collector, `${pfx}-pad`))
                : null,
          },
        ];
        return emitOrKeepSubLayers(pfx, skinSlot, parts, poseMat, poseBaseOrder);
      }

      case 'backhand':
        return renderHand(true, poseMat, poseBaseOrder);

      case 'handx':
        return renderHand(false, poseMat, poseBaseOrder);

      case 'backweapon':
        return renderSlot(
          'weaponLeft',
          undefined,
          renderPrimitives(getFrame('weapon', g.weaponLeft), slotCol('weaponLeft', g.weaponLeftColors), collector, 'wpnL')
        );

      case 'weapon':
        return renderSlot(
          'weaponRight',
          undefined,
          renderPrimitives(getFrame('weapon', g.weaponRight), slotCol('weaponRight', g.weaponRightColors), collector, 'wpnR')
        );

      case 'backthigh':
      case 'thigh': {
        const isBack = partName === 'backthigh';
        const pfx = isBack ? 'thR' : 'thL';
        const skinSlot: GachaAdjustableSlotId = isBack ? 'thighRightSkin' : 'thighLeftSkin';
        const sockSlot: GachaAdjustableSlotId = isBack ? 'socksThighRight' : 'socksThighLeft';
        const pantSlot: GachaAdjustableSlotId = isBack ? 'pantsThighRight' : 'pantsThighLeft';
        const accSlot: GachaAdjustableSlotId = isBack ? 'thighAccRight' : 'thighAccLeft';
        const legProsthesis = isBack ? inc.prosthesis.legRight : inc.prosthesis.legLeft;
        const zOf = (s: GachaAdjustableSlotId) => (g.adjustments[s]?.z ?? 0) * 25;
        const parts: Array<SubLayerSpec & { order: number }> = [
          {
            key: 'skin',
            slotId: skinSlot,
            baseOrder: 10,
            order: 10 + zOf(skinSlot),
            node: renderSlot(
              skinSlot,
              'translate(-1 1.6)',
              legProsthesis !== 'nenhum' ? (
                <ProsthesisLimbVector
                  limb="leg"
                  style={legProsthesis}
                  color={inc.prosthesis.color}
                  accent={inc.prosthesis.accent}
                />
              ) : (
                <>
                  {renderPrimitives(baseSkin?.thigh, slotCol(skinSlot, skinColors), collector, `${pfx}-skin`)}
                  <VitiligoBodyOverlay
                    pattern={inc.vitiligo}
                    color={inc.vitiligoColor}
                    opacity={inc.vitiligoOpacity}
                    target="thigh"
                  />
                </>
              )
            ),
          },
          {
            key: 'sock',
            slotId: sockSlot,
            baseOrder: 20,
            order: 20 + zOf(sockSlot),
            node:
              g.socks > 0
                ? renderSlot(sockSlot, 'translate(-0.9 2)', renderPrimitives(getFrame('socksThigh', g.socks), slotCol(sockSlot, g.socksColors), collector, `${pfx}-sock`))
                : null,
          },
          {
            key: 'pant',
            slotId: pantSlot,
            baseOrder: 30,
            order: 30 + zOf(pantSlot),
            node:
              g.pants > 0
                ? renderSlot(pantSlot, 'translate(0 -0.1)', renderPrimitives(getFrame('pantsThigh', g.pants), slotCol(pantSlot, g.pantsColors), collector, `${pfx}-pant`))
                : null,
          },
          {
            key: 'acc',
            slotId: accSlot,
            baseOrder: 40,
            order: 40 + zOf(accSlot),
            node:
              g.thighAcc > 0
                ? renderSlot(accSlot, undefined, renderPrimitives(getFrame('thighAcc', g.thighAcc), slotCol(accSlot, g.thighAccColors), collector, `${pfx}-acc`))
                : null,
          },
        ];
        return emitOrKeepSubLayers(pfx, skinSlot, parts, poseMat, poseBaseOrder);
      }

      case 'backfoot':
      case 'foot': {
        const isBack = partName === 'backfoot';
        const pfx = isBack ? 'ftR' : 'ftL';
        const skinSlot: GachaAdjustableSlotId = isBack ? 'footRightSkin' : 'footLeftSkin';
        const sockSlot: GachaAdjustableSlotId = isBack ? 'socksLegRight' : 'socksLegLeft';
        const pantSlot: GachaAdjustableSlotId = isBack ? 'pantsLegRight' : 'pantsLegLeft';
        const shoeSlot: GachaAdjustableSlotId = isBack ? 'shoeRight' : 'shoeLeft';
        const kneeSlot: GachaAdjustableSlotId = isBack ? 'kneeRight' : 'kneeLeft';
        const legProsthesis = isBack ? inc.prosthesis.legRight : inc.prosthesis.legLeft;
        const zOf = (s: GachaAdjustableSlotId) => (g.adjustments[s]?.z ?? 0) * 25;
        const parts: Array<SubLayerSpec & { order: number }> = [
          {
            key: 'skin',
            slotId: skinSlot,
            baseOrder: 10,
            order: 10 + zOf(skinSlot),
            node: renderSlot(
              skinSlot,
              'translate(-0.4 1.6)',
              legProsthesis !== 'nenhum' ? (
                <ProsthesisLimbVector
                  limb="foot"
                  style={legProsthesis}
                  color={inc.prosthesis.color}
                  accent={inc.prosthesis.accent}
                />
              ) : (
                <>
                  {renderPrimitives(baseSkin?.foot, slotCol(skinSlot, skinColors), collector, `${pfx}-skin`)}
                  <VitiligoBodyOverlay
                    pattern={inc.vitiligo}
                    color={inc.vitiligoColor}
                    opacity={inc.vitiligoOpacity}
                    target="foot"
                  />
                </>
              )
            ),
          },
          {
            key: 'sock',
            slotId: sockSlot,
            baseOrder: 20,
            order: 20 + zOf(sockSlot),
            node:
              g.socks > 0 && legProsthesis === 'nenhum'
                ? renderSlot(sockSlot, 'translate(-0.9 -13.2)', renderPrimitives(getFrame('socksLeg', g.socks), slotCol(sockSlot, g.socksColors), collector, `${pfx}-sock`))
                : null,
          },
          {
            key: 'pant',
            slotId: pantSlot,
            baseOrder: 30,
            order: 30 + zOf(pantSlot),
            node:
              g.pants > 0 && legProsthesis === 'nenhum'
                ? renderSlot(pantSlot, 'translate(-0.9 -13.2)', renderPrimitives(getFrame('pantsLeg', g.pants), slotCol(pantSlot, g.pantsColors), collector, `${pfx}-pant`))
                : null,
          },
          {
            key: 'shoe',
            slotId: shoeSlot,
            baseOrder: 40,
            order: 40 + zOf(shoeSlot),
            node:
              g.shoes > 0 && legProsthesis !== 'esportiva_lamina'
                ? renderSlot(shoeSlot, 'translate(-1.8 17.8)', renderPrimitives(getFrame('shoes', g.shoes), slotCol(shoeSlot, g.shoesColors), collector, `${pfx}-shoe`))
                : null,
          },
          {
            key: 'knee',
            slotId: kneeSlot,
            baseOrder: 50,
            order: 50 + zOf(kneeSlot),
            node:
              g.knee > 0
                ? renderSlot(kneeSlot, 'translate(0.4 -18.1)', renderPrimitives(getFrame('knee', g.knee), slotCol(kneeSlot, g.kneeColors), collector, `${pfx}-knee`))
                : null,
          },
        ];
        return emitOrKeepSubLayers(pfx, skinSlot, parts, poseMat, poseBaseOrder);
      }

      case 'body': {
        const zOf = (s: GachaAdjustableSlotId) => (g.adjustments[s]?.z ?? 0) * 25;
        const hasTorsoVitiligo =
          inc.vitiligo === 'corpo' ||
          inc.vitiligo === 'rosto_e_corpo' ||
          inc.vitiligo === 'assimetrico';
        const hasBustOverlay = inc.bustContour !== 'nenhum';
        const parts: Array<SubLayerSpec & { order: number }> = [
          {
            key: 'skinLower',
            slotId: 'torsoLowerSkin',
            baseOrder: 9,
            order: 9 + zOf('torsoLowerSkin'),
            node: renderSlot(
              'torsoLowerSkin',
              'translate(0.6 0)',
              <g clipPath={`url(#${uid}-clip-torso-lo)`}>
                {renderPrimitives(baseSkin?.body, slotCol('torsoLowerSkin', skinColors), collector, 'body-skin-lo')}
              </g>,
              { minY: 3.8 }
            ),
          },
          {
            key: 'skin',
            slotId: 'torsoSkin',
            baseOrder: 10,
            order: 10 + zOf('torsoSkin'),
            node: renderSlot(
              'torsoSkin',
              'translate(0.6 0)',
              <g clipPath={`url(#${uid}-clip-torso-up)`}>
                {renderPrimitives(baseSkin?.body, slotCol('torsoSkin', skinColors), collector, 'body-skin-up')}
              </g>,
              { maxY: 4.4 }
            ),
          },
          {
            key: 'vitiligoBody',
            slotId: 'vitiligoBody',
            baseOrder: 15,
            order: 15 + zOf('vitiligoBody'),
            node: hasTorsoVitiligo
              ? renderSlot(
                  'vitiligoBody',
                  'translate(0.6 0)',
                  <VitiligoBodyOverlay
                    pattern={inc.vitiligo}
                    color={inc.vitiligoColor}
                    opacity={inc.vitiligoOpacity}
                    target="torso"
                  />
                )
              : null,
          },
          {
            key: 'pant',
            slotId: 'pantsPelvis',
            baseOrder: 20,
            order: 20 + zOf('pantsPelvis'),
            node:
              g.pants > 0
                ? renderSlot('pantsPelvis', 'translate(0.5 29.6)', renderPrimitives(getFrame('pantsPelvis', g.pants), slotCol('pantsPelvis', g.pantsColors), collector, 'body-pant'))
                : null,
          },
          {
            key: 'shirt',
            slotId: 'shirt',
            baseOrder: 30,
            order: 30 + zOf('shirt'),
            node:
              g.shirt > 0
                ? renderSlot('shirt', 'translate(-0.1 -0.1)', renderPrimitives(getFrame('shirt', g.shirt), slotCol('shirt', g.shirtColors), collector, 'body-shirt'))
                : null,
          },
          {
            key: 'shirt2',
            slotId: 'shirtExtra',
            baseOrder: 40,
            order: 40 + zOf('shirtExtra'),
            node:
              g.shirtExtra > 0
                ? renderSlot('shirtExtra', 'translate(-0.1 -0.1)', renderPrimitives(getFrame('shirtExtra', g.shirtExtra), slotCol('shirtExtra', g.shirtExtraColors), collector, 'body-shirt2'))
                : null,
          },
          {
            key: 'bustOverlay',
            slotId: 'bustContour',
            baseOrder: 45,
            order: 45 + zOf('bustContour'),
            node: hasBustOverlay
              ? renderSlot(
                  'bustContour',
                  undefined,
                  <BodyDiversityOverlay
                    bustContour={inc.bustContour}
                    skinColor={g.skinColor}
                    skinOutline={g.skinOutline}
                    hasShirt={g.shirt > 0}
                    shirtColor={g.shirt > 0 ? g.shirtColors.c1 : undefined}
                    shirtOutline={g.shirt > 0 ? g.shirtColors.c2 : undefined}
                  />
                )
              : null,
          },
        ];
        return emitOrKeepSubLayers('body', 'torsoSkin', parts, poseMat, poseBaseOrder);
      }

      case 'belt': {
        const zOf = (s: GachaAdjustableSlotId) => (g.adjustments[s]?.z ?? 0) * 25;
        const parts: Array<SubLayerSpec & { order: number }> = [
          {
            key: 'shirtLower',
            slotId: 'shirtLower',
            baseOrder: 10,
            order: 10 + zOf('shirtLower'),
            node:
              g.shirt > 0
                ? renderSlot('shirtLower', 'translate(-0.4 1.6)', renderPrimitives(getFrame('shirtLower', g.shirt), slotCol('shirtLower', g.shirtColors), collector, 'belt-shirt'))
                : null,
          },
          {
            key: 'belt',
            slotId: 'belt',
            baseOrder: 20,
            order: 20 + zOf('belt'),
            node: renderSlot('belt', 'translate(0.5 -4.6)', renderPrimitives(getFrame('belt', g.belt), slotCol('belt', g.beltColors), collector, 'belt1')),
          },
          {
            key: 'logo',
            slotId: 'shirtLogo',
            baseOrder: 30,
            order: 30 + zOf('shirtLogo'),
            node:
              g.shirtLogo > 0
                ? renderSlot('shirtLogo', 'translate(3.3 -33.4)', renderPrimitives(getFrame('shirtLogo', g.shirtLogo), slotCol('shirtLogo', g.shirtLogoColors), collector, 'logo'))
                : null,
          },
          {
            key: 'jacket',
            slotId: 'jacket',
            baseOrder: 40,
            order: 40 + zOf('jacket'),
            node:
              g.jacket > 0
                ? renderSlot(
                    'jacket',
                    undefined,
                    <>
                      <g transform="translate(0.5 -29.5)">
                        {renderPrimitives(getFrame('jacket', g.jacket), slotCol('jacket', g.jacketColors), collector, 'jacket1')}
                      </g>
                      <g transform="translate(-0.7 -1.8)">
                        {renderPrimitives(getFrame('jacketLower', g.jacket), slotCol('jacket', g.jacketColors), collector, 'jacket2')}
                      </g>
                    </>
                  )
                : null,
          },
          {
            key: 'shield',
            slotId: 'shield',
            baseOrder: 50,
            order: 50 + zOf('shield'),
            node: renderSlot('shield', undefined, renderPrimitives(getFrame('shield', g.shield), slotCol('shield', g.shieldColors), collector, 'shield')),
          },
        ];
        return emitOrKeepSubLayers('belt', 'belt', parts, poseMat, poseBaseOrder);
      }

      case 'scarf':
        return renderSlot(
          'scarf',
          'translate(0 -0.1)',
          renderPrimitives(getFrame('scarf', g.scarf), slotCol('scarf', g.scarfColors), collector, 'scarf')
        );

      case 'head':
        return renderHead(poseMat, poseBaseOrder);

      default:
        return null;
    }
  };

  const activePose =
    poses && poses.length > 0
      ? poses[Math.max(0, Math.min(g.poseIndex, poses.length - 1))]
      : null;

  const rootScale = 1.92 * (g.bodyScale || 1);
  const flipMul = g.flipX || config.flipX ? -1 : 1;
  const rootTransform = `translate(160 562) scale(${rootScale * flipMul} ${rootScale})`;

  const effectiveRigOverrides = useMemo(() => {
    const base = g.rigOverrides ?? {};
    if (!animFrame || !animFrame.rigOverrides) return base;
    const merged: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = { ...base };
    for (const [k, v] of Object.entries(animFrame.rigOverrides)) {
      if (v) merged[k as GachaRigPartName] = v;
    }
    return merged;
  }, [g.rigOverrides, animFrame]);

  const solvedRig = useMemo(
    () => (activePose ? computeHierarchicalPoseTransforms(activePose, effectiveRigOverrides) : null),
    [activePose, effectiveRigOverrides]
  );

  const POSE_PART_Z_SLOT: Partial<Record<string, GachaAdjustableSlotId>> = {
    backhair: 'backHair',
    cape: 'cape',
    tail: 'tail',
    wings: 'wings',
    backshoulder: 'armRightSkin',
    backhand: 'handRight',
    backweapon: 'weaponLeft',
    backthigh: 'thighRightSkin',
    backfoot: 'footRightSkin',
    body: 'torsoSkin',
    thigh: 'thighLeftSkin',
    foot: 'footLeftSkin',
    belt: 'belt',
    shield: 'shield',
    weapon: 'weaponRight',
    shoulder: 'armLeftSkin',
    handx: 'handLeft',
    scarf: 'scarf',
    head: 'head',
  };

  const poseDepKey = `${poseInteractive?.selectedRigPart ?? ''}:${assetVersion}:${JSON.stringify(effectiveRigOverrides)}`;

  const buildPosePartEntries = (): Array<{ key: string; order: number; node: ReactNode }> => {
    if (!activePose || !solvedRig) return [];
    const entries: Array<{ key: string; order: number; node: ReactNode }> = [];
    activePose.forEach(([partName, mat], idx) => {
      const rp = partName as GachaRigPartName;
      const finalMat = solvedRig.partMatrices.get(rp) ?? mat;
      const zSlot = POSE_PART_Z_SLOT[partName];
      const zOffset = zSlot ? (g.adjustments[zSlot]?.z ?? 0) * 25 : 0;
      const order = idx * 10 + zOffset;
      const content = renderPosePart(partName, finalMat, idx * 10);
      if (!content) return;
      const attrs = POSE_PART_RIG_ATTRS[partName];
      const poseOn = Boolean(poseInteractive?.enabled);
      const isRigSelected = poseOn && poseInteractive?.selectedRigPart === rp;
      const isRigHovered = poseOn && poseInteractive?.hoveredRigPart === rp && !isRigSelected;

      const poseStyle: CSSProperties | undefined = poseOn
        ? {
            cursor: 'grab',
            touchAction: 'none',
            filter: isRigSelected
              ? SELECT_SILHOUETTE_FILTER
              : isRigHovered
                ? HOVER_SILHOUETTE_FILTER
                : undefined,
          }
        : undefined;

      if (isRigSelected && poseInteractive) {
        topGizmoOverlay.current = {
          geomRef: selectedRigGeomRef,
          depKey: poseDepKey,
          showScaleHandle: false,
          allowBodyMove: false,
          showRigMoveHandle: true,
          onRigMoveDown: (e) => poseInteractive.onRigPartPointerDown(rp, 'move', e),
          onHandleDown: (_, e) => poseInteractive.onRigPartPointerDown(rp, 'rotate', e),
        };
      }

      entries.push({
        key: `pose-${partName}-${idx}`,
        order,
        node: (
          <g
            key={`pose-${partName}-${idx}`}
            id={attrs?.id}
            data-rig-bone={attrs?.bone}
            data-export-part={attrs?.exportPart}
            data-pose-handle={poseOn ? rp : undefined}
            transform={matAttr(finalMat)}
            onPointerEnter={
              poseOn
                ? (e) => {
                    e.stopPropagation();
                    poseInteractive?.onHoverRigPart?.(rp);
                  }
                : undefined
            }
            onPointerLeave={
              poseOn ? () => poseInteractive?.onHoverRigPart?.(null) : undefined
            }
            onPointerDown={
              poseOn
                ? (e) => {
                    e.stopPropagation();
                    poseInteractive?.onRigPartPointerDown(rp, 'rotate', e);
                  }
                : undefined
            }
          >
            <g ref={isRigSelected ? selectedRigGeomRef : undefined} style={poseStyle}>
              {content}
            </g>
          </g>
        ),
      });
    });
    return entries;
  };

  const buildExtraItemEntries = (): Array<{ key: string; order: number; node: ReactNode }> => {
    const items = g.extraItems ?? [];
    if (items.length === 0) return [];
    const interactive = Boolean(editInteractive?.enabled);
    const entries: Array<{ key: string; order: number; node: ReactNode }> = [];
    const baseSkin = manifest?.baseSkin;

    items.forEach((item: GachaExtraItem, idx: number) => {
      const anchorBone: GachaRigPartName =
        item.rigPart ?? (item.anchor === 'head' ? 'head' : item.anchor === 'back' ? 'body' : 'body');
      const anchorMat = solvedRig?.partMatrices.get(anchorBone);
      const localOffset =
        item.limbKind === 'eye'
          ? 'translate(1.6 -2.8) scale(' + g.headScale + ') translate(8 -44)'
          : item.anchor === 'head'
            ? 'translate(0 -48)'
            : 'translate(0 0)';
      const fx = item.flipX ? -1 : 1;
      const itemTransform = `translate(${item.dx} ${item.dy}) rotate(${item.rot}) scale(${item.sx * fx} ${item.sy})`;
      const isSelected = interactive && editInteractive?.selectedExtraId === item.id;
      const isHovered = interactive && editInteractive?.hoveredExtraId === item.id && !isSelected;

      let contentNode: ReactNode = null;

      if (item.customSvg) {
        contentNode = (
          <svg
            viewBox={item.customViewBox || '0 0 120 120'}
            x="-45"
            y="-45"
            width="90"
            height="90"
            opacity={item.opacity ?? 1}
            dangerouslySetInnerHTML={{ __html: item.customSvg }}
          />
        );
      } else if (item.limbKind === 'eye') {
        const eyeFrame = getEyeFrame('eyeLeft', item.frameIndex || g.eyeLeft);
        if (eyeFrame) {
          const exGazeX = item.independentPupil ? (item.pupilDx ?? 0) : gazeX;
          const exGazeY = item.independentPupil ? (item.pupilDy ?? 0) : gazeY;
          const exPupilIdx = item.pupilFrameIndex ?? g.pupilLeft;
          const exPupilColors = item.limbSecondaryColors ?? g.pupilLeftColors;
          contentNode = renderEyeContents(
            eyeFrame,
            item.colors,
            exPupilIdx,
            exPupilColors,
            null,
            exGazeX,
            exGazeY,
            item.pupilScale ?? 1,
            `ex-${item.id}`
          );
        }
      } else if (item.limbKind === 'arm') {
        const hands = getCachedHandsPart();
        const handFrame = hands && hands.length > 0 ? hands[Math.min(Math.max(0, (item.frameIndex || g.handLeft) - 1), hands.length - 1)] : undefined;
        const sleeveCols = item.limbSecondaryColors ?? g.sleevesColors;
        contentNode = (
          <g>
            {renderPrimitives(baseSkin?.shoulder, item.colors, collector, `ex-arm-sh-${item.id}`, item.opacity ?? 1)}
            {g.sleeves > 0 ? renderPrimitives(getFrame('sleevesUpper', g.sleeves), sleeveCols, collector, `ex-arm-slv-${item.id}`, item.opacity ?? 1) : null}
            {handFrame ? (
              <g transform="translate(-4 30)">
                {renderPrimitives(handFrame.p, item.colors, collector, `ex-arm-hand-${item.id}`, item.opacity ?? 1)}
              </g>
            ) : null}
          </g>
        );
      } else if (item.limbKind === 'leg') {
        const clothCols = item.limbSecondaryColors ?? g.pantsColors;
        contentNode = (
          <g>
            {renderPrimitives(baseSkin?.thigh, item.colors, collector, `ex-leg-th-${item.id}`, item.opacity ?? 1)}
            {g.pants > 0 ? renderPrimitives(getFrame('pantsThigh', g.pants), clothCols, collector, `ex-leg-pt-${item.id}`, item.opacity ?? 1) : null}
            <g transform="translate(0 32)">
              {renderPrimitives(baseSkin?.foot, item.colors, collector, `ex-leg-ft-${item.id}`, item.opacity ?? 1)}
              {g.shoes > 0 ? (
                <g transform="translate(-1.8 17.8)">
                  {renderPrimitives(getFrame('shoes', g.shoes), g.shoesColors, collector, `ex-leg-shoe-${item.id}`, item.opacity ?? 1)}
                </g>
              ) : null}
            </g>
          </g>
        );
      } else if (item.limbKind === 'wing') {
        const wingPrims = getFrame('wings', item.frameIndex || Math.max(1, g.wings));
        if (wingPrims) {
          contentNode = renderPrimitives(
            wingPrims,
            item.colors,
            collector,
            `ex-wing-${item.id}`,
            item.opacity ?? 1
          );
        }
      } else {
        let prims: readonly GachaPrim[] | undefined;
        if (item.category === 'eyeLeft' || item.category === 'eyeRight') {
          prims = getEyeFrame(item.category, item.frameIndex)?.p;
        } else if (item.category === 'hands') {
          prims = getCachedHandsPart()?.[item.frameIndex - 1]?.p;
        } else {
          prims = getFrame(item.category, item.frameIndex);
        }
        if (prims && prims.length > 0) {
          contentNode = renderPrimitives(prims, item.colors, collector, `ex-${item.id}`, item.opacity ?? 1);
        }
      }

      if (!contentNode) return;

      const styleObj: CSSProperties | undefined = interactive
        ? {
            cursor: editCursor,
            touchAction: 'none',
            filter: isSelected
              ? SELECT_SILHOUETTE_FILTER
              : isHovered
                ? HOVER_SILHOUETTE_FILTER
                : undefined,
          }
        : undefined;

      // Unified depth order: back extras start behind all pose parts (-10), front extras start in front (190),
      // and adjusting Z (-20..+20) weaves them seamlessly between any body part and any other extra item.
      const baseOrder = item.layerOrder === 'back' ? -10 : 190;
      const order = baseOrder + (item.z ?? 0) * 25 + idx * 0.01;

      if (isSelected && editInteractive?.onExtraPointerDown) {
        topGizmoOverlay.current = {
          geomRef: selectedGeomRef,
          depKey: `${item.id}:${item.dx}:${item.dy}:${item.sx}:${item.sy}:${item.rot}:${assetVersion}`,
          showScaleHandle: true,
          allowBodyMove: true,
          onHandleDown: (h, e, box) => editInteractive.onExtraPointerDown?.(item.id, h, e, box),
        };
      }

      entries.push({
        key: `extra-${item.id}`,
        order,
        node: (
          <g key={`extra-${item.id}`} transform={anchorMat ? matAttr(anchorMat) : undefined}>
            <g transform={localOffset}>
              <g
                data-gacha-extra={item.id}
                data-export-part={`extra_${item.category}`}
                transform={itemTransform}
                onPointerEnter={
                  interactive
                    ? (e) => {
                        e.stopPropagation();
                        editInteractive?.onHoverExtra?.(item.id);
                      }
                    : undefined
                }
                onPointerLeave={
                  interactive ? () => editInteractive?.onHoverExtra?.(null) : undefined
                }
                onPointerDown={
                  interactive
                    ? (e) => {
                        e.stopPropagation();
                        editInteractive?.onExtraPointerDown?.(item.id, 'body', e);
                      }
                    : undefined
                }
              >
                <g ref={isSelected ? selectedGeomRef : undefined} style={styleObj}>
                  {contentNode}
                </g>
              </g>
            </g>
          </g>
        ),
      });
    });

    return entries;
  };

  const poseEntries = buildPosePartEntries();
  const extraEntries = buildExtraItemEntries();
  const unifiedSceneLayers = [...poseEntries, ...promotedSceneLayers, ...extraEntries].sort(
    (a, b) => a.order - b.order
  );

  const shadowNode =
    g.shadow > 0
      ? renderPrimitives(
          getFrame('shadow', g.shadow),
          { c1: '#000000', c2: '#000000', c3: '#000000' },
          collector,
          'groundShadow',
          g.shadowOpacity
        )
      : null;

  const fxNode =
    g.fx > 0
      ? renderSlot(
          'fx',
          'translate(0 -110)',
          renderPrimitives(getFrame('fx', g.fx), g.fxColors, collector, 'fx')
        )
      : null;

  const emoteNode =
    g.emote > 0
      ? renderSlot(
          'emote',
          'translate(58 -238)',
          renderPrimitives(
            getFrame('emote', g.emote),
            { c1: '#ffffff', c2: '#111111', c3: '#ffffff' },
            collector,
            'emote'
          )
        )
      : null;

  const petNode =
    g.pet > 0
      ? renderSlot(
          'pet',
          'translate(82 -42) scale(0.72)',
          renderPrimitives(getFrame('pet', g.pet), g.petColors, collector, 'pet')
        )
      : null;

  return (
    <svg
      ref={setMergedSvgRef}
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={name ? `Personagem ${name}` : 'Personagem Gacha Nebula'}
      className={className}
      style={style}
    >
      <defs>
        {Array.from(collector.tintHexes).map((hk) => {
          const [r, gr, b] = hexToRgbNorm(`#${hk}`);
          return (
            <filter
              key={hk}
              id={`${uid}-t-${hk}`}
              colorInterpolationFilters="sRGB"
              x="-5%"
              y="-5%"
              width="110%"
              height="110%"
            >
              <feColorMatrix
                type="matrix"
                values={`0 0 0 0 ${r.toFixed(4)} 0 0 0 0 ${gr.toFixed(4)} 0 0 0 0 ${b.toFixed(4)} 0 0 0 1 0`}
              />
            </filter>
          );
        })}
        {collector.gradients.map((entry) => renderGradientDef(entry))}
        {collector.clipPaths.map((cp) => (
          <clipPath key={cp.id} id={cp.id}>
            {cp.shapes.map((sh, i) => (
              <path key={i} d={sh.d} transform={sh.m ? matAttr(sh.m) : undefined} />
            ))}
          </clipPath>
        ))}
        {/* Split-body & split-hand clip regions for independent upper/lower torso & forearm/palm editing */}
        <clipPath id={`${uid}-clip-torso-up`}>
          <rect x="-60" y="-80" width="120" height="84.4" />
        </clipPath>
        <clipPath id={`${uid}-clip-torso-lo`}>
          <rect x="-60" y="3.8" width="120" height="80" />
        </clipPath>
        <clipPath id={`${uid}-clip-forearm`}>
          <rect x="-40" y="-45" width="80" height="47.4" />
        </clipPath>
        <clipPath id={`${uid}-clip-hand-palm`}>
          <rect x="-40" y="1.8" width="80" height="45" />
        </clipPath>
      </defs>

      <g transform={rootTransform}>
        {shadowNode ? (
          <g
            transform={`translate(0 6) scale(${Math.max(0.6, 1 + (animFrame?.rootDy ?? 0) * 0.008).toFixed(3)})`}
          >
            {shadowNode}
          </g>
        ) : null}
        <g
          transform={
            animFrame && ((animFrame.rootDy ?? 0) !== 0 || Math.abs((animFrame.breatheScale ?? 1) - 1) > 0.001)
              ? `translate(0 ${(animFrame.rootDy ?? 0).toFixed(2)}) scale(1 ${(animFrame.breatheScale ?? 1).toFixed(4)})`
              : undefined
          }
        >
          {inc.wheelchair !== 'nenhum' && !isHidden('wheelchair') ? (
            <g transform={adjOf('wheelchair')}>
              <WheelchairBackLayer style={inc.wheelchair} color={inc.wheelchairColor} />
            </g>
          ) : null}
          {petNode}
          {unifiedSceneLayers.map((layer) => layer.node)}
          {inc.wheelchair !== 'nenhum'
            ? renderSlot(
                'wheelchair',
                undefined,
                <WheelchairFrontLayer style={inc.wheelchair} color={inc.wheelchairColor} />
              )
            : null}
          {inc.mobilityAid !== 'nenhum'
            ? renderSlot(
                'mobilityAid',
                undefined,
                <MobilityAidLayer style={inc.mobilityAid} color={inc.mobilityAidColor} />
              )
            : null}
          {fxNode}
          {emoteNode}
        </g>
      </g>

      {!activePose ? (
        <g data-sculpt-ui="true" opacity="0.5">
          <circle cx="160" cy="210" r="34" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="10 8" />
        </g>
      ) : null}

      {/* Top-level gizmo overlay — always rendered LAST so it sits IN FRONT of everything */}
      {topGizmoOverlay.current ? (
        <TightAssetGizmo
          svgRef={localSvgRef}
          geomRef={topGizmoOverlay.current.geomRef}
          depKey={topGizmoOverlay.current.depKey}
          showScaleHandle={topGizmoOverlay.current.showScaleHandle}
          allowBodyMove={topGizmoOverlay.current.allowBodyMove}
          clipBounds={topGizmoOverlay.current.clipBounds}
          showRigMoveHandle={topGizmoOverlay.current.showRigMoveHandle}
          onRigMoveDown={topGizmoOverlay.current.onRigMoveDown}
          onHandleDown={topGizmoOverlay.current.onHandleDown}
        />
      ) : null}
    </svg>
  );
});

// ==================== LIGHTWEIGHT SINGLE-PART THUMBNAIL ====================

const PREVIEW_VIEWBOX: Partial<Record<GachaPartCategoryKey, string>> = {
  frontHair: '-70 -55 145 125',
  rearHair: '-85 -65 170 165',
  backHair: '-80 -30 160 175',
  ponytail: '-90 -40 160 155',
  sideHair: '-70 -50 140 165',
  ahoge: '-60 -70 120 110',
  headShape: '-75 -75 150 150',
  eyeLeft: '-40 -40 80 80',
  eyeRight: '-40 -40 80 80',
  pupils: '-25 -25 50 50',
  eyeHighlight: '-25 -25 50 50',
  eyebrows: '-38 -25 76 50',
  mouth: '-30 -25 60 50',
  nose: '-20 -20 40 40',
  blush: '-55 -30 110 60',
  faceShadow: '-65 -65 130 130',
  ears: '-45 -50 90 100',
  hat: '-95 -95 190 165',
  glasses: '-70 -45 140 90',
  headAcc: '-90 -85 180 165',
  faceAcc: '-75 -65 150 130',
  shirt: '-45 -35 90 90',
  shirtExtra: '-45 -35 90 90',
  jacket: '-50 -35 100 95',
  shirtLogo: '-30 -30 60 60',
  scarf: '-55 -35 110 95',
  belt: '-55 -35 110 95',
  sleevesUpper: '-35 -35 70 75',
  shoulder: '-45 -45 90 90',
  wrist: '-30 -30 60 60',
  hands: '-32 -32 64 64',
  gloves: '-32 -32 64 64',
  pantsThigh: '-35 -35 70 80',
  socksLeg: '-35 -45 70 90',
  thighAcc: '-35 -35 70 70',
  knee: '-30 -30 60 60',
  shoes: '-45 -45 90 85',
  cape: '-95 -30 190 175',
  wings: '-115 -85 145 165',
  tail: '-95 -65 140 140',
  weapon: '-90 -95 180 190',
  shield: '-65 -65 130 130',
  fx: '-110 -110 220 220',
  emote: '-45 -45 90 90',
  shadow: '-65 -35 130 70',
  pet: '-65 -75 130 140',
};

export interface GachaPartPreviewSvgProps {
  category: GachaPartCategoryKey;
  frameIndex: number; // 1-based
  colors: GachaSlotColors;
  className?: string;
}

export const GachaPartPreviewSvg = memo(function GachaPartPreviewSvg({
  category,
  frameIndex,
  colors,
  className = 'w-full h-full',
}: GachaPartPreviewSvgProps) {
  const uid = useId().replace(/:/g, '');
  const collector: RenderCollector = {
    uid,
    tintHexes: new Set<string>(),
    gradients: [],
    clipPaths: [],
    gradCounter: 0,
  };

  let prims: readonly GachaPrim[] | undefined;
  let extraPrims: readonly GachaPrim[] | undefined;
  let extraTransform: string | undefined;

  if (category === 'eyeLeft' || category === 'eyeRight') {
    prims = getEyeFrame(category, frameIndex)?.p;
  } else if (category === 'hands') {
    const hands = getCachedHandsPart();
    prims = hands?.[frameIndex - 1]?.p;
  } else if (category === 'gloves') {
    const glovesBank = getCachedGlovesPart();
    const firstBank = glovesBank ? glovesBank['7519'] ?? Object.values(glovesBank)[0] : undefined;
    prims = firstBank?.[frameIndex - 1];
  } else {
    prims = getFrame(category, frameIndex);
    if (category === 'shirt') {
      extraPrims = getFrame('shirtLower', frameIndex);
      extraTransform = 'translate(0 30)';
    } else if (category === 'jacket') {
      extraPrims = getFrame('jacketLower', frameIndex);
      extraTransform = 'translate(-1 28)';
    }
  }

  const mainNode = renderPrimitives(prims, colors, collector, 'p');
  const subNode = extraPrims ? (
    <g transform={extraTransform}>{renderPrimitives(extraPrims, colors, collector, 'p2')}</g>
  ) : null;

  const vb = PREVIEW_VIEWBOX[category] ?? '-80 -80 160 160';

  return (
    <svg viewBox={vb} xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        {Array.from(collector.tintHexes).map((hk) => {
          const [r, gr, b] = hexToRgbNorm(`#${hk}`);
          return (
            <filter key={hk} id={`${uid}-t-${hk}`} colorInterpolationFilters="sRGB">
              <feColorMatrix
                type="matrix"
                values={`0 0 0 0 ${r.toFixed(4)} 0 0 0 0 ${gr.toFixed(4)} 0 0 0 0 ${b.toFixed(4)} 0 0 0 1 0`}
              />
            </filter>
          );
        })}
        {collector.gradients.map((entry) => renderGradientDef(entry))}
        {collector.clipPaths.map((cp) => (
          <clipPath key={cp.id} id={cp.id}>
            {cp.shapes.map((sh, i) => (
              <path key={i} d={sh.d} transform={sh.m ? matAttr(sh.m) : undefined} />
            ))}
          </clipPath>
        ))}
        {/* Split-body & split-hand clip regions for independent upper/lower torso & forearm/palm editing */}
        <clipPath id={`${uid}-clip-torso-up`}>
          <rect x="-60" y="-80" width="120" height="84.4" />
        </clipPath>
        <clipPath id={`${uid}-clip-torso-lo`}>
          <rect x="-60" y="3.8" width="120" height="80" />
        </clipPath>
        <clipPath id={`${uid}-clip-forearm`}>
          <rect x="-40" y="-45" width="80" height="47.4" />
        </clipPath>
        <clipPath id={`${uid}-clip-hand-palm`}>
          <rect x="-40" y="1.8" width="80" height="45" />
        </clipPath>
      </defs>
      {mainNode}
      {subNode}
    </svg>
  );
});
