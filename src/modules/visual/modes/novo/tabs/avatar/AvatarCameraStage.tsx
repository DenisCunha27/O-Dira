import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Eye,
  Film,
  FlipHorizontal2,
  Layers,
  Lock,
  Move,
  PenTool,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AccessoryDirectTransform,
  CharacterAvatarConfig,
  CharacterExtraPart,
} from '../../../../../../core/types/vault';
import { computeAvatarAnatomy } from '../../../../../../shared/utils/avatarAnatomy';
import {
  clampAccessoryTransform,
  DEFAULT_ACCESSORY_TRANSFORM,
  EDITABLE_ACCESSORY_SPECS,
  getAccessoryTransform,
  isAccessoryEquipped,
  type AccessoryGizmoHandle,
  type EditableAccessoryId,
} from '../../../../../../shared/utils/avatarAccessoryDirectEdit';
import {
  clampRigJointAngle,
  computeRigWorldState,
  createNeutralRigPose,
  mirrorRigPose,
  normalizeRigPose,
  solveFkAimAngle,
  solveTwoBoneIK,
  type AvatarRigPose,
  type RigJointId,
} from '../../../../../../shared/utils/avatarPoseEngine';
import {
  AvatarSvg,
  type AvatarAccessoryInteractive,
  type AvatarExtraPartInteractive,
  type AvatarPoseInteractive,
  type AvatarSculptInteractive,
} from './AvatarSvg';
import { useCustomization } from '../../../../../../core/contexts/CustomizationProvider';

export type CameraFocusRegion = 'corpo' | 'cabeca' | 'torso' | 'maos' | 'pernas';
export type CanvasInteractionMode = 'visualizar' | 'esculpir' | 'posar';

interface ViewBoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const FOCUS_PRESETS: Record<CameraFocusRegion, { label: string; box: ViewBoxRect }> = {
  corpo: { label: 'Corpo Inteiro', box: { x: -16, y: -36, w: 352, h: 684 } },
  cabeca: { label: 'Cabeça', box: { x: 52, y: -26, w: 216, h: 224 } },
  torso: { label: 'Torso', box: { x: 40, y: 132, w: 240, h: 210 } },
  maos: { label: 'Mãos', box: { x: 24, y: 240, w: 272, h: 175 } },
  pernas: { label: 'Pernas/Pés', box: { x: 40, y: 296, w: 240, h: 336 } },
};

const UPWARD_BONES = new Set<RigJointId>(['pelvis', 'torso', 'neck', 'head']);

export interface AvatarHairDrawConfig {
  enabled: boolean;
  onCommitStroke: (headPoints: Array<{ x: number; y: number }>) => void;
}

export interface AvatarCameraStageProps {
  config: CharacterAvatarConfig;
  name?: string;
  transparent?: boolean;
  canvasMode: CanvasInteractionMode;
  onChangeCanvasMode: (mode: CanvasInteractionMode) => void;
  selectedJoint: RigJointId | null;
  onSelectJoint: (joint: RigJointId | null) => void;
  onChangeRigPose: (nextPose: AvatarRigPose) => void;
  svgRef?: React.Ref<SVGSVGElement>;
  sculptInteractive?: AvatarSculptInteractive;
  hairDrawConfig?: AvatarHairDrawConfig;
  selectedAccessory?: EditableAccessoryId | null;
  onSelectAccessory?: (id: EditableAccessoryId | null) => void;
  onChangeAccessoryTransform?: (
    id: EditableAccessoryId,
    next: Required<AccessoryDirectTransform>,
    commitHistory?: boolean
  ) => void;
  onRemoveAccessory?: (id: EditableAccessoryId) => void;
  selectedExtraPartId?: string | null;
  onSelectExtraPart?: (id: string | null) => void;
  onChangeExtraPart?: (
    id: string,
    patch: Partial<CharacterExtraPart>,
    commitHistory?: boolean
  ) => void;
  onSendToStudio?: (target: 'pixel_anim' | 'vector' | 'video' | 'rig_json') => void;
}

function clientToElementLocalPoint(
  el: SVGGraphicsElement,
  clientX: number,
  clientY: number
): { x: number; y: number } | null {
  const ctm = el.getScreenCTM();
  const svg = el instanceof SVGSVGElement ? el : el.ownerSVGElement;
  if (!ctm || !svg) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const inv = pt.matrixTransform(ctm.inverse());
  return { x: inv.x, y: inv.y };
}

function clientToSvgPoint(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } | null {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const inv = pt.matrixTransform(ctm.inverse());
  return { x: inv.x, y: inv.y };
}

export function AvatarCameraStage({
  config,
  name,
  transparent = false,
  canvasMode,
  onChangeCanvasMode,
  selectedJoint,
  onSelectJoint,
  onChangeRigPose,
  svgRef,
  sculptInteractive,
  hairDrawConfig,
  selectedAccessory = null,
  onSelectAccessory,
  onChangeAccessoryTransform,
  onRemoveAccessory,
  selectedExtraPartId = null,
  onSelectExtraPart,
  onChangeExtraPart,
  onSendToStudio,
}: AvatarCameraStageProps) {
  const [focus, setFocus] = useState<CameraFocusRegion>('corpo');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [ikEnabled, setIkEnabled] = useState(true);
  const [sendMenuOpen, setSendMenuOpen] = useState(false);
  const [liveHairStroke, setLiveHairStroke] = useState<Array<{ x: number; y: number }>>([]);

  const localSvgRef = useRef<SVGSVGElement | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const panDragRef = useRef<{ startX: number; startY: number; origPan: { x: number; y: number } } | null>(null);
  const hairDrawRef = useRef<Array<{ x: number; y: number }> | null>(null);
  const poseDragRef = useRef<
    | { kind: 'root'; startSvg: { x: number; y: number }; origOffset: { x: number; y: number } }
    | { kind: 'joint'; joint: RigJointId; startPose: AvatarRigPose }
    | null
  >(null);
  const accDragRef = useRef<{
    id: EditableAccessoryId;
    handle: AccessoryGizmoHandle;
    boneEl: SVGGraphicsElement;
    startLocal: { x: number; y: number };
    orig: Required<AccessoryDirectTransform>;
    lastApplied: Required<AccessoryDirectTransform>;
    moved: boolean;
  } | null>(null);
  const extraDragRef = useRef<{
    id: string;
    startSvg: { x: number; y: number };
    origDx: number;
    origDy: number;
    lastDx: number;
    lastDy: number;
    moved: boolean;
  } | null>(null);

  const setMergedSvgRef = useCallback(
    (el: SVGSVGElement | null) => {
      localSvgRef.current = el;
      if (typeof svgRef === 'function') {
        svgRef(el);
      } else if (svgRef && typeof svgRef === 'object' && 'current' in svgRef) {
        (svgRef as React.MutableRefObject<SVGSVGElement | null>).current = el;
      }
    },
    [svgRef]
  );

  const rigPose = normalizeRigPose(config.rigPose);

  const baseBox = FOCUS_PRESETS[focus].box;
  const effW = baseBox.w / zoom;
  const effH = baseBox.h / zoom;
  const vbX = baseBox.x + (baseBox.w - effW) / 2 - pan.x;
  const vbY = baseBox.y + (baseBox.h - effH) / 2 - pan.y;
  const viewBoxStr = `${vbX.toFixed(2)} ${vbY.toFixed(2)} ${effW.toFixed(2)} ${effH.toFixed(2)}`;

  const handleSelectFocus = useCallback((region: CameraFocusRegion) => {
    setFocus(region);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const custom = useCustomization();
  const avatarZoomSens = Math.max(0.5, Math.min(2.0, Number(custom?.settings.visual?.avatarZoomSensitivity ?? 1)));

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = 1 + 0.12 * avatarZoomSens;
      const factor = e.deltaY < 0 ? step : 1 / step;
      setZoom((z) => Math.max(0.65, Math.min(4.2, Number((z * factor).toFixed(3)))));
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [avatarZoomSens]);

  const handleRootPointerDown = useCallback(
    (e: ReactPointerEvent<SVGElement>) => {
      if (canvasMode !== 'posar' || !localSvgRef.current) return;
      e.stopPropagation();
      const pt = clientToSvgPoint(localSvgRef.current, e.clientX, e.clientY);
      if (!pt) return;
      onSelectJoint('pelvis');
      poseDragRef.current = {
        kind: 'root',
        startSvg: pt,
        origOffset: { ...rigPose.rootOffset },
      };
      stageRef.current?.setPointerCapture(e.pointerId);
    },
    [canvasMode, onSelectJoint, rigPose.rootOffset]
  );

  const handleJointPointerDown = useCallback(
    (joint: RigJointId, e: ReactPointerEvent<SVGElement>) => {
      if (canvasMode !== 'posar') return;
      e.stopPropagation();
      onSelectJoint(joint);
      poseDragRef.current = {
        kind: 'joint',
        joint,
        startPose: rigPose,
      };
      stageRef.current?.setPointerCapture(e.pointerId);
    },
    [canvasMode, onSelectJoint, rigPose]
  );

  const handleAccessoryPointerDown = useCallback(
    (id: EditableAccessoryId, handle: AccessoryGizmoHandle, e: ReactPointerEvent<SVGElement>) => {
      if (canvasMode !== 'esculpir' || !localSvgRef.current) return;
      e.stopPropagation();
      onSelectAccessory?.(id);
      const spec = EDITABLE_ACCESSORY_SPECS[id];
      const boneEl =
        (localSvgRef.current.querySelector(`#${spec.parentBoneSvgId}`) as SVGGraphicsElement | null) ||
        localSvgRef.current;
      const startLocal = clientToElementLocalPoint(boneEl, e.clientX, e.clientY);
      if (!startLocal) return;
      const orig = getAccessoryTransform(config, id);
      accDragRef.current = {
        id,
        handle,
        boneEl,
        startLocal,
        orig,
        lastApplied: orig,
        moved: false,
      };
      stageRef.current?.setPointerCapture(e.pointerId);
    },
    [canvasMode, config, onSelectAccessory]
  );

  const handleExtraPartPointerDown = useCallback(
    (id: string, e: ReactPointerEvent<SVGElement>) => {
      if (canvasMode !== 'esculpir' || !localSvgRef.current) return;
      e.stopPropagation();
      onSelectExtraPart?.(id);
      const part = (config.extraParts ?? []).find((p) => p.id === id);
      const startSvg = clientToSvgPoint(localSvgRef.current, e.clientX, e.clientY);
      if (!part || !startSvg) return;
      extraDragRef.current = {
        id,
        startSvg,
        origDx: part.dx,
        origDy: part.dy,
        lastDx: part.dx,
        lastDy: part.dy,
        moved: false,
      };
      stageRef.current?.setPointerCapture(e.pointerId);
    },
    [canvasMode, config.extraParts, onSelectExtraPart]
  );

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (hairDrawConfig?.enabled && e.button === 0 && localSvgRef.current) {
        const pt = clientToSvgPoint(localSvgRef.current, e.clientX, e.clientY);
        if (pt) {
          hairDrawRef.current = [pt];
          setLiveHairStroke([pt]);
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
      const targetEl = e.target as Element | null;
      if (canvasMode === 'esculpir' && e.button === 0 && (targetEl?.closest('[data-acc-gizmo]') || targetEl?.closest('[data-acc-id]'))) {
        return;
      }
      if (canvasMode === 'esculpir' && selectedAccessory && e.button === 0 && !targetEl?.closest('[data-acc-toolbar]')) {
        onSelectAccessory?.(null);
      }
      if (canvasMode === 'esculpir' && sculptInteractive?.enabled && e.button === 0 && targetEl?.closest('[data-sculpt-part]')) {
        return;
      }
      if (canvasMode === 'posar' && e.button === 0 && targetEl?.closest('[data-pose-handle]')) {
        return;
      }
      if (e.button !== 0 && e.button !== 1) return;
      panDragRef.current = { startX: e.clientX, startY: e.clientY, origPan: { ...pan } };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [canvasMode, hairDrawConfig?.enabled, onSelectAccessory, pan, sculptInteractive?.enabled, selectedAccessory]
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      // 0. Freehand Custom Hair Strand Drawing
      if (hairDrawRef.current && localSvgRef.current) {
        const pt = clientToSvgPoint(localSvgRef.current, e.clientX, e.clientY);
        if (pt) {
          const prev = hairDrawRef.current[hairDrawRef.current.length - 1];
          if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 3.5) {
            const next = [...hairDrawRef.current, pt];
            hairDrawRef.current = next;
            setLiveHairStroke(next);
          }
        }
        return;
      }

      if (extraDragRef.current && localSvgRef.current && onChangeExtraPart) {
        const drag = extraDragRef.current;
        const pt = clientToSvgPoint(localSvgRef.current, e.clientX, e.clientY);
        if (!pt) return;
        const dx = Math.round((drag.origDx + (pt.x - drag.startSvg.x)) * 10) / 10;
        const dy = Math.round((drag.origDy + (pt.y - drag.startSvg.y)) * 10) / 10;
        drag.lastDx = dx;
        drag.lastDy = dy;
        drag.moved = true;
        onChangeExtraPart(drag.id, { dx, dy }, false);
        return;
      }

      // 0.5 Direct Accessory Canvas Manipulation (in parent-bone local coordinates!)
      if (accDragRef.current && onChangeAccessoryTransform) {
        const drag = accDragRef.current;
        const pt = clientToElementLocalPoint(drag.boneEl, e.clientX, e.clientY);
        if (!pt) return;
        const spec = EDITABLE_ACCESSORY_SPECS[drag.id];
        const center = { x: spec.ax + drag.orig.dx, y: spec.ay + drag.orig.dy };
        let next = { ...drag.orig };

        if (drag.handle === 'move') {
          next.dx = drag.orig.dx + (pt.x - drag.startLocal.x);
          next.dy = drag.orig.dy + (pt.y - drag.startLocal.y);
        } else if (drag.handle === 'rotate') {
          const a0 = Math.atan2(drag.startLocal.y - center.y, drag.startLocal.x - center.x);
          const a1 = Math.atan2(pt.y - center.y, pt.x - center.x);
          let deg = drag.orig.rot + ((a1 - a0) * 180) / Math.PI;
          if (e.shiftKey) deg = Math.round(deg / 15) * 15;
          next.rot = deg;
        } else if (
          drag.handle === 'nw' ||
          drag.handle === 'ne' ||
          drag.handle === 'sw' ||
          drag.handle === 'se'
        ) {
          const d0 = Math.max(4, Math.hypot(drag.startLocal.x - center.x, drag.startLocal.y - center.y));
          const d1 = Math.max(4, Math.hypot(pt.x - center.x, pt.y - center.y));
          const ratio = d1 / d0;
          next.sx = drag.orig.sx * ratio;
          next.sy = drag.orig.sy * ratio;
        } else {
          // Independent X or Y stretch in the gizmo's unrotated local frame
          const rad = (-drag.orig.rot * Math.PI) / 180;
          const rx = (pt.x - center.x) * Math.cos(rad) - (pt.y - center.y) * Math.sin(rad);
          const ry = (pt.x - center.x) * Math.sin(rad) + (pt.y - center.y) * Math.cos(rad);
          if (drag.handle === 'w' || drag.handle === 'e') {
            next.sx = Math.max(0.35, Math.abs(rx) / Math.max(6, spec.boxW * 0.5));
          } else {
            next.sy = Math.max(0.35, Math.abs(ry) / Math.max(6, spec.boxH * 0.5));
          }
        }

        const clamped = clampAccessoryTransform(next);
        drag.lastApplied = clamped;
        drag.moved = true;
        onChangeAccessoryTransform(drag.id, clamped, false);
        return;
      }

      // 1. Pose Mode direct manipulation (Root drag, 2-Bone IK, or FK rotation)
      if (poseDragRef.current && localSvgRef.current) {
        const pt = clientToSvgPoint(localSvgRef.current, e.clientX, e.clientY);
        if (!pt) return;
        const drag = poseDragRef.current;

        if (drag.kind === 'root') {
          const nx = Math.max(-110, Math.min(110, Number((drag.origOffset.x + (pt.x - drag.startSvg.x)).toFixed(1))));
          const ny = Math.max(-110, Math.min(110, Number((drag.origOffset.y + (pt.y - drag.startSvg.y)).toFixed(1))));
          onChangeRigPose({
            ...rigPose,
            presetId: undefined,
            rootOffset: { x: nx, y: ny },
          });
          return;
        }

        const anatomy = computeAvatarAnatomy(config);
        const world = computeRigWorldState(anatomy, rigPose);
        const jId = drag.joint;
        const unlock = Boolean(rigPose.unlockLimits);

        // 2-Bone Analytical IK when dragging Hand or Foot with IK enabled
        if (ikEnabled && (jId === 'leftHand' || jId === 'rightHand' || jId === 'leftFoot' || jId === 'rightFoot')) {
          if (jId === 'leftHand') {
            const sh = world.nodes.leftUpperArm;
            const solved = solveTwoBoneIK(sh, pt, anatomy.upperArmLen, anatomy.forearmLen, sh.parentWorldDeg, -1);
            onChangeRigPose({
              ...rigPose,
              presetId: undefined,
              joints: {
                ...rigPose.joints,
                leftUpperArm: clampRigJointAngle('leftUpperArm', solved.upperDeg, unlock),
                leftForearm: clampRigJointAngle('leftForearm', solved.lowerDeg, unlock),
              },
            });
            return;
          }
          if (jId === 'rightHand') {
            const sh = world.nodes.rightUpperArm;
            const solved = solveTwoBoneIK(sh, pt, anatomy.upperArmLen, anatomy.forearmLen, sh.parentWorldDeg, 1);
            onChangeRigPose({
              ...rigPose,
              presetId: undefined,
              joints: {
                ...rigPose.joints,
                rightUpperArm: clampRigJointAngle('rightUpperArm', solved.upperDeg, unlock),
                rightForearm: clampRigJointAngle('rightForearm', solved.lowerDeg, unlock),
              },
            });
            return;
          }
          if (jId === 'leftFoot') {
            const hip = world.nodes.leftThigh;
            const solved = solveTwoBoneIK(hip, pt, anatomy.thighLen, anatomy.shinLen, hip.parentWorldDeg, -1);
            onChangeRigPose({
              ...rigPose,
              presetId: undefined,
              joints: {
                ...rigPose.joints,
                leftThigh: clampRigJointAngle('leftThigh', solved.upperDeg, unlock),
                leftShin: clampRigJointAngle('leftShin', solved.lowerDeg, unlock),
              },
            });
            return;
          }
          if (jId === 'rightFoot') {
            const hip = world.nodes.rightThigh;
            const solved = solveTwoBoneIK(hip, pt, anatomy.thighLen, anatomy.shinLen, hip.parentWorldDeg, 1);
            onChangeRigPose({
              ...rigPose,
              presetId: undefined,
              joints: {
                ...rigPose.joints,
                rightThigh: clampRigJointAngle('rightThigh', solved.upperDeg, unlock),
                rightShin: clampRigJointAngle('rightShin', solved.lowerDeg, unlock),
              },
            });
            return;
          }
        }

        // Direct FK Rotation around the selected joint's parent pivot (or the joint itself)
        const node = world.nodes[jId];
        const aimDeg = solveFkAimAngle(node, pt, node.parentWorldDeg, UPWARD_BONES.has(jId));
        onChangeRigPose({
          ...rigPose,
          presetId: undefined,
          joints: {
            ...rigPose.joints,
            [jId]: clampRigJointAngle(jId, aimDeg, unlock),
          },
        });
        return;
      }

      // 2. Canvas Pan
      if (!panDragRef.current || !stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const scaleX = effW / Math.max(1, rect.width);
      const scaleY = effH / Math.max(1, rect.height);
      const dx = (e.clientX - panDragRef.current.startX) * scaleX;
      const dy = (e.clientY - panDragRef.current.startY) * scaleY;
      setPan({
        x: Math.max(-180, Math.min(180, panDragRef.current.origPan.x + dx)),
        y: Math.max(-280, Math.min(280, panDragRef.current.origPan.y + dy)),
      });
    },
    [config, effH, effW, ikEnabled, onChangeAccessoryTransform, onChangeExtraPart, onChangeRigPose, rigPose]
  );

  const handlePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (extraDragRef.current) {
        const drag = extraDragRef.current;
        extraDragRef.current = null;
        if (drag.moved && onChangeExtraPart) {
          onChangeExtraPart(drag.id, { dx: drag.lastDx, dy: drag.lastDy }, true);
        }
      }
      if (accDragRef.current) {
        const drag = accDragRef.current;
        accDragRef.current = null;
        if (drag.moved && onChangeAccessoryTransform) {
          onChangeAccessoryTransform(drag.id, drag.lastApplied, true);
        }
      }
      if (hairDrawRef.current) {
        const pts = hairDrawRef.current;
        hairDrawRef.current = null;
        setLiveHairStroke([]);
        if (pts.length >= 2 && hairDrawConfig?.onCommitStroke) {
          // Map 320x640 world SVG space into 200-centered head hair submodule space:
          // inverse of translate(160,96) scale(0.61,0.625) translate(-200,-180)
          const headPts = pts.map((p) => ({
            x: Number((200 + (p.x - 160) / 0.61).toFixed(1)),
            y: Number((180 + (p.y - 96) / 0.625).toFixed(1)),
          }));
          hairDrawConfig.onCommitStroke(headPts);
        }
      }
      poseDragRef.current = null;
      if (panDragRef.current) {
        panDragRef.current = null;
      }
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    },
    [hairDrawConfig, onChangeAccessoryTransform, onChangeExtraPart]
  );

  useEffect(() => {
    if (!sendMenuOpen) return;
    const onDocClick = () => setSendMenuOpen(false);
    window.addEventListener('click', onDocClick);
    return () => window.removeEventListener('click', onDocClick);
  }, [sendMenuOpen]);

  const poseInteractive: AvatarPoseInteractive = {
    enabled: canvasMode === 'posar',
    ikEnabled,
    selectedJoint,
    onRootPointerDown: handleRootPointerDown,
    onJointPointerDown: handleJointPointerDown,
  };

  const effectiveSculpt =
    canvasMode === 'esculpir' && sculptInteractive
      ? sculptInteractive
      : undefined;

  const accessoryInteractive: AvatarAccessoryInteractive | undefined =
    canvasMode === 'esculpir' && onChangeAccessoryTransform
      ? {
          enabled: true,
          selectedId: selectedAccessory,
          onAccessoryPointerDown: handleAccessoryPointerDown,
        }
      : undefined;

  const extraPartInteractive: AvatarExtraPartInteractive | undefined =
    canvasMode === 'esculpir' && onChangeExtraPart
      ? {
          enabled: true,
          selectedId: selectedExtraPartId,
          onExtraPartPointerDown: handleExtraPartPointerDown,
        }
      : undefined;

  const activeAccSpec =
    canvasMode === 'esculpir' && selectedAccessory && isAccessoryEquipped(config, selectedAccessory)
      ? EDITABLE_ACCESSORY_SPECS[selectedAccessory]
      : null;
  const activeAccXf = activeAccSpec ? getAccessoryTransform(config, activeAccSpec.id) : null;

  return (
    <div className="relative flex flex-col w-full h-full min-h-[360px] select-none">
      {/* Top Clean 3-Mode Canvas Bar (Visualizar | Esculpir | Posar) & Studio Bridge */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-2 border-b border-[var(--cg-border)]/60 bg-[var(--cg-surface)]/80 backdrop-blur-xs">
        <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label="Modo de edição no canvas">
          {(
            [
              { id: 'visualizar' as const, label: 'Visualizar', icon: Eye },
              { id: 'esculpir' as const, label: 'Esculpir', icon: PenTool },
              { id: 'posar' as const, label: 'Posar', icon: Move },
            ]
          ).map((m) => {
            const Icon = m.icon;
            const isSel = canvasMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={isSel}
                onClick={() => onChangeCanvasMode(m.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  isSel
                    ? 'bg-[#EF4444] text-white shadow-xs'
                    : 'bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{m.label}</span>
              </button>
            );
          })}

          {/* Quick Pose Mode controls (FK/IK, Mirror, Reset, Limits) */}
          {canvasMode === 'posar' && (
            <div className="flex items-center gap-1 ml-1 pl-1.5 border-l border-[var(--cg-border)]/60">
              <button
                type="button"
                onClick={() => setIkEnabled((v) => !v)}
                title={ikEnabled ? 'IK 2-ossos ativo (arraste mãos/pés)' : 'FK direto ativo (gire cada junta)'}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition cursor-pointer ${
                  ikEnabled
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                }`}
              >
                {ikEnabled ? 'IK 2-Ossos' : 'FK Direto'}
              </button>
              <button
                type="button"
                onClick={() => onChangeRigPose(mirrorRigPose(rigPose))}
                title="Espelhar Pose (Esquerda <-> Direita)"
                className="p-1 rounded-lg bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] transition cursor-pointer"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeRigPose(createNeutralRigPose())}
                title="Resetar para Pose Neutra"
                className="p-1 rounded-lg bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeRigPose({ ...rigPose, unlockLimits: !rigPose.unlockLimits })}
                title={rigPose.unlockLimits ? 'Limites liberados (poses livres)' : 'Limites anatômicos ativos'}
                className={`p-1 rounded-lg transition cursor-pointer ${
                  rigPose.unlockLimits
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                {rigPose.unlockLimits ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
        </div>

        {onSendToStudio && (
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setSendMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[#EF4444]/60 transition cursor-pointer"
            >
              <Film className="w-3.5 h-3.5 text-[#EF4444]" />
              <span>Enviar para Estúdio</span>
            </button>
            {sendMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-52 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-xl p-1.5 z-40 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSendMenuOpen(false);
                    onSendToStudio('pixel_anim');
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#EF4444]" />
                  <span>Animação 2D (Timeline)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSendMenuOpen(false);
                    onSendToStudio('vector');
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5 text-sky-400" />
                  <span>Estúdio Vetorial (SVG)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSendMenuOpen(false);
                    onSendToStudio('video');
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5 text-pink-400" />
                  <span>Estúdio de Vídeo / VFX</span>
                </button>
                <div className="my-1 border-t border-[var(--cg-border)]/60" />
                <button
                  type="button"
                  onClick={() => {
                    setSendMenuOpen(false);
                    onSendToStudio('rig_json');
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] text-left text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition cursor-pointer"
                >
                  <span>Baixar Rig 2D (SVG + Pose JSON)</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interactive Zoom / Pan / Pose / Sculpt SVG Stage */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex-1 min-h-0 flex items-center justify-center overflow-hidden touch-none ${
          hairDrawConfig?.enabled
            ? 'cursor-crosshair'
            : 'cursor-grab active:cursor-grabbing'
        } bg-[radial-gradient(circle_at_50%_42%,rgba(255,255,255,0.03),transparent_72%)]`}
      >
        <AvatarSvg
          svgRef={setMergedSvgRef}
          config={config}
          name={name}
          transparent={transparent}
          cropMode="full"
          viewBoxOverride={viewBoxStr}
          sculptInteractive={effectiveSculpt}
          poseInteractive={poseInteractive}
          accessoryInteractive={accessoryInteractive}
          extraPartInteractive={extraPartInteractive}
          className="w-full h-full max-w-full max-h-full transition-[viewBox] duration-150"
        />

        {/* Compact floating mini-toolbar when an accessory is selected on canvas */}
        {activeAccSpec && activeAccXf && onChangeAccessoryTransform && (
          <div
            data-acc-toolbar="true"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1 rounded-xl bg-black/75 backdrop-blur-md border border-sky-400/40 shadow-lg text-white z-20"
          >
            <span className="text-[10px] font-medium text-sky-300 px-1.5 max-w-[130px] truncate">
              {activeAccSpec.label}
            </span>
            <button
              type="button"
              aria-label={activeAccXf.layerOrder === 'back' ? 'Trazer para frente' : 'Enviar para trás'}
              title={activeAccXf.layerOrder === 'back' ? 'Camada: Trás (clicar p/ Frente)' : 'Camada: Frente (clicar p/ Trás)'}
              onClick={() =>
                onChangeAccessoryTransform(
                  activeAccSpec.id,
                  { ...activeAccXf, layerOrder: activeAccXf.layerOrder === 'back' ? 'front' : 'back' },
                  true
                )
              }
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                activeAccXf.layerOrder === 'back' ? 'bg-sky-500/30 text-sky-200' : 'hover:bg-white/10 text-white/85'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Espelhar horizontalmente"
              title="Espelhar (Flip H)"
              onClick={() =>
                onChangeAccessoryTransform(
                  activeAccSpec.id,
                  { ...activeAccXf, flipX: !activeAccXf.flipX },
                  true
                )
              }
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                activeAccXf.flipX ? 'bg-sky-500/30 text-sky-200' : 'hover:bg-white/10 text-white/85'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Resetar posição, escala e rotação"
              title="Resetar posição/escala/rotação"
              onClick={() =>
                onChangeAccessoryTransform(activeAccSpec.id, { ...DEFAULT_ACCESSORY_TRANSFORM }, true)
              }
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/85 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            {onRemoveAccessory && (
              <button
                type="button"
                aria-label="Remover acessório"
                title="Remover acessório"
                onClick={() => onRemoveAccessory(activeAccSpec.id)}
                className="p-1.5 rounded-lg hover:bg-red-500/30 text-red-300 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Live stroke preview while drawing a custom hair strand */}
        {hairDrawConfig?.enabled && liveHairStroke.length >= 2 && (
          <svg
            viewBox={viewBoxStr}
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <path
              d={liveHairStroke.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              fill="none"
              stroke={config.hairColor || '#262426'}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.72"
            />
          </svg>
        )}

        {hairDrawConfig?.enabled && (
          <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#EF4444]/90 text-white text-[10.5px] font-semibold shadow-sm pointer-events-none">
            Modo Desenhar Mecha: clique e arraste na cabeça
          </div>
        )}

        {/* Subtle Zoom Indicator */}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-lg bg-black/45 backdrop-blur-xs border border-white/10 px-1.5 py-1 text-[10px] font-mono text-white/80">
          <button
            type="button"
            aria-label="Afastar câmera"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z * 0.85).toFixed(2))))}
            className="p-0.5 hover:text-white cursor-pointer"
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <span className="min-w-[34px] text-center">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label="Aproximar câmera"
            onClick={() => setZoom((z) => Math.min(4.2, Number((z * 1.15).toFixed(2))))}
            className="p-0.5 hover:text-white cursor-pointer"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Bottom Quick Region Focus Bar */}
      <div className="flex items-center justify-center gap-1 px-2 py-2 border-t border-[var(--cg-border)]/60 bg-[var(--cg-surface)]/80 backdrop-blur-xs flex-wrap">
        {(Object.keys(FOCUS_PRESETS) as CameraFocusRegion[]).map((region) => {
          const active = focus === region;
          return (
            <button
              key={region}
              type="button"
              onClick={() => handleSelectFocus(region)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--cg-ink)] text-[var(--cg-surface)]'
                  : 'bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              {FOCUS_PRESETS[region].label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
