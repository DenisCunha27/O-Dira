/**
 * GachaNebulaStage — Interactive 3-mode canvas viewport (Visualizar | Editar | Posar)
 * for Gacha Nebula characters:
 * - Visualizar: pan, wheel zoom, camera focus presets
 * - Editar: direct click+drag on any character part (move, rotate, scale gizmo, Shift-mirror, keyboard arrows)
 * - Posar: interactive 19-pin 2D rig dragging (rotate/move limbs over any of the 631 poses, Shift-mirror)
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal2,
  Footprints,
  Grid,
  Layers,
  Move,
  PenTool,
  Play,
  RotateCcw,
  Shirt,
  Smile,
  Sparkles,
  Trash2,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CharacterAvatarConfig } from '../../../../../../core/types/vault';
import {
  deriveDarkOutline,
  deriveLightTint,
  normalizeGachaNebulaConfig,
  type GachaAdjustableSlotId,
  type GachaExtraItem,
  type GachaKeyframe,
  type GachaLoopAnimation,
  type GachaNebulaConfig,
  type GachaPartAdjustment,
  type GachaRigBoneOverride,
  type GachaRigPartName,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import {
  createBlankLoopAnimation,
  createDefaultLoopAnimation,
  deleteSavedAnimation,
  loadSavedAnimations,
  removeKeyframe,
  sampleGachaAnimation,
  saveSavedAnimations,
  upsertKeyframe,
  upsertSavedAnimation,
} from '../../../../../../shared/utils/gachaKeyframes';
import { GachaKeyframeBar } from './GachaKeyframeBar';
import {
  applyAnchoredSideScale,
  applyRigBoneMoveDrag,
  applyRigBoneRotateDrag,
  applySlotArrowNudge,
  applySlotMoveDrag,
  applySlotRotateDrag,
  applySlotScaleDrag,
  GACHA_RIG_PART_LABELS,
  GACHA_SLOT_LABELS,
  getRigBoneOverride,
  getSlotAdjustment,
  type GachaCanvasMode,
  type GachaGizmoHandle,
} from '../../../../../../shared/utils/gachaDirectEdit';
import { AccessibleTooltip } from '../../../../../../shared/ui';
import { useCustomization } from '../../../../../../core/contexts/CustomizationProvider';
import { AvatarSvg } from './AvatarSvg';
import type { GachaEditInteractive, GachaPoseInteractive } from './GachaNebulaSvg';
import { GachaInlineColorButton } from './GachaInlineColorButton';

export type GachaCameraFocus = 'corpo' | 'cabeca' | 'torso' | 'pernas';

const CAMERA_FOCUS_ORDER: readonly GachaCameraFocus[] = ['corpo', 'cabeca', 'torso', 'pernas'];

function renderCameraFocusIcon(focus: GachaCameraFocus) {
  switch (focus) {
    case 'corpo':
      return <User className="w-3.5 h-3.5" />;
    case 'cabeca':
      return <Smile className="w-3.5 h-3.5" />;
    case 'torso':
      return <Shirt className="w-3.5 h-3.5" />;
    case 'pernas':
      return <Footprints className="w-3.5 h-3.5" />;
  }
}

interface ViewRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const CAMERA_PRESETS: Record<GachaCameraFocus, { label: string; box: ViewRect }> = {
  corpo: { label: 'Corpo', box: { x: -24, y: -14, w: 368, h: 642 } },
  cabeca: { label: 'Rosto', box: { x: 40, y: 36, w: 240, h: 248 } },
  torso: { label: 'Torso', box: { x: 35, y: 210, w: 250, h: 245 } },
  pernas: { label: 'Pernas', box: { x: 40, y: 365, w: 240, h: 255 } },
};

export interface GachaNebulaStageProps {
  config: CharacterAvatarConfig;
  name?: string;
  transparent: boolean;
  canvasMode: GachaCanvasMode;
  selectedSlot: GachaAdjustableSlotId | null;
  selectedExtraId: string | null;
  selectedRigPart: GachaRigPartName | null;
  onChangeCanvasMode: (mode: GachaCanvasMode) => void;
  onSelectSlot: (slot: GachaAdjustableSlotId | null) => void;
  onSelectExtra: (id: string | null) => void;
  onSelectRigPart: (part: GachaRigPartName | null) => void;
  onPatchGacha: (patch: Partial<GachaNebulaConfig>, commitHistory?: boolean) => void;
  onToggleTransparent: () => void;
  onToggleFlipX: () => void;
  svgRef?: React.Ref<SVGSVGElement>;
  onSendToStudio?: (target: 'pixel_anim' | 'vector' | 'video' | 'rig_json') => void;
}

function clientToSvgPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number
): { x: number; y: number } | null {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const inv = pt.matrixTransform(ctm.inverse());
  return { x: inv.x, y: inv.y };
}

type ActiveDragState =
  | {
      kind: 'pan';
      pointerId: number;
      startX: number;
      startY: number;
      panX: number;
      panY: number;
      moved: boolean;
    }
  | {
      kind: 'slot';
      pointerId: number;
      slot: GachaAdjustableSlotId;
      action:
        | 'move'
        | 'rotate'
        | 'scale'
        | 'scaleX'
        | 'scaleY'
        | 'scaleLeft'
        | 'scaleRight'
        | 'scaleTop'
        | 'scaleBottom';
      localBBox?: { x: number; y: number; w: number; h: number } | null;
      startClientX: number;
      startClientY: number;
      startSvg: { x: number; y: number };
      origAdj: GachaPartAdjustment;
      baseAdjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>;
      latestAdjustments: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>;
      moved: boolean;
    }
  | {
      kind: 'extra';
      pointerId: number;
      id: string;
      action:
        | 'move'
        | 'rotate'
        | 'scale'
        | 'scaleX'
        | 'scaleY'
        | 'scaleLeft'
        | 'scaleRight'
        | 'scaleTop'
        | 'scaleBottom';
      localBBox?: { x: number; y: number; w: number; h: number } | null;
      startClientX: number;
      startClientY: number;
      startSvg: { x: number; y: number };
      origItem: GachaExtraItem;
      baseItems: GachaExtraItem[];
      latestItems: GachaExtraItem[];
      moved: boolean;
    }
  | {
      kind: 'rig';
      pointerId: number;
      part: GachaRigPartName;
      action: 'move' | 'rotate';
      startClientX: number;
      startClientY: number;
      startSvg: { x: number; y: number };
      origOv: GachaRigBoneOverride;
      baseOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>;
      latestOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>;
      animTarget?: {
        animation: GachaLoopAnimation;
        baseKeyframe: GachaKeyframe;
        latestAnimation: GachaLoopAnimation;
      };
      moved: boolean;
    };

export function GachaNebulaStage({
  config,
  name,
  transparent,
  canvasMode,
  selectedSlot,
  selectedExtraId,
  selectedRigPart,
  onChangeCanvasMode,
  onSelectSlot,
  onSelectExtra,
  onSelectRigPart,
  onPatchGacha,
  onToggleTransparent,
  onToggleFlipX,
  svgRef,
  onSendToStudio,
}: GachaNebulaStageProps) {
  const custom = useCustomization();
  const zoomSensitivity = Math.max(
    0.5,
    Math.min(2.0, Number(custom?.settings.visual?.avatarZoomSensitivity ?? 1))
  );

  const gacha = useMemo(() => normalizeGachaNebulaConfig(config.gachaNebula), [config.gachaNebula]);

  const [focus, setFocus] = useState<GachaCameraFocus>('corpo');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [sendMenuOpen, setSendMenuOpen] = useState(false);
  const [editorBackdrop, setEditorBackdrop] = useState<'dark' | 'light' | 'checker'>('dark');

  const cycleEditorBackdrop = () => {
    setEditorBackdrop((cur) => (cur === 'dark' ? 'light' : cur === 'light' ? 'checker' : 'dark'));
  };

  const editorBackdropLabel =
    editorBackdrop === 'dark'
      ? 'Fundo do editor: Escuro'
      : editorBackdrop === 'light'
        ? 'Fundo do editor: Claro'
        : 'Fundo do editor: Quadriculado';
  const [hoveredSlot, setHoveredSlot] = useState<GachaAdjustableSlotId | null>(null);
  const [hoveredExtraId, setHoveredExtraId] = useState<string | null>(null);
  const [hoveredRigPart, setHoveredRigPart] = useState<GachaRigPartName | null>(null);

  // Simple looping keyframe animation state for 'animar' mode
  const [animPlaying, setAnimPlaying] = useState(true);
  const [playhead, setPlayhead] = useState(0);
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [savedAnimations, setSavedAnimations] = useState<GachaLoopAnimation[]>(() =>
    loadSavedAnimations()
  );

  const activeAnimation: GachaLoopAnimation = useMemo(
    () => gacha.loopAnimation ?? createDefaultLoopAnimation(),
    [gacha.loopAnimation]
  );

  // Smooth 60fps requestAnimationFrame loop in 'animar' mode (respects prefers-reduced-motion)
  useEffect(() => {
    if (canvasMode !== 'animar' || !animPlaying) return;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    let lastTs = performance.now();
    const duration = Math.max(400, activeAnimation.durationMs || 2000);

    const tick = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;
      setPlayhead((p) => (p + dt / duration) % 1);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [canvasMode, animPlaying, activeAnimation.durationMs]);

  const sampledAnimFrame = useMemo(() => {
    if (canvasMode !== 'animar') return null;
    return sampleGachaAnimation(activeAnimation, playhead);
  }, [canvasMode, activeAnimation, playhead]);

  const commitAnimation = useCallback(
    (nextAnim: GachaLoopAnimation) => {
      onPatchGacha({ loopAnimation: nextAnim }, true);
    },
    [onPatchGacha]
  );

  const handleCaptureKeyframe = useCallback(() => {
    const t = Math.round(playhead * 100) / 100;
    const id = `kf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const baseSample = sampleGachaAnimation(activeAnimation, t);
    const rigCopy: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = {};
    const mergedSource = { ...baseSample.rigOverrides, ...(gacha.rigOverrides ?? {}) };
    for (const [k, v] of Object.entries(mergedSource)) {
      if (v) rigCopy[k as GachaRigPartName] = { ...v };
    }
    const newKf: GachaKeyframe = {
      id,
      time: t,
      rigOverrides: rigCopy,
      rootDy: baseSample.rootDy,
      breatheScale: baseSample.breatheScale,
      blink: baseSample.blink > 0.5 ? 1 : 0,
      eyeGazeX: baseSample.eyeGazeX ?? 0,
      eyeGazeY: baseSample.eyeGazeY ?? 0,
    };
    commitAnimation(upsertKeyframe(activeAnimation, newKf));
    setSelectedKeyframeId(id);
    setAnimPlaying(false);
  }, [playhead, activeAnimation, gacha.rigOverrides, commitAnimation]);

  const handleUpdateKeyframe = useCallback(
    (id: string, patch: Partial<GachaKeyframe>) => {
      const existing = activeAnimation.keyframes.find((k) => k.id === id);
      if (!existing) return;
      commitAnimation(upsertKeyframe(activeAnimation, { ...existing, ...patch }));
    },
    [activeAnimation, commitAnimation]
  );

  const handleDeleteKeyframe = useCallback(
    (id: string) => {
      if (activeAnimation.keyframes.length <= 1) return;
      commitAnimation(removeKeyframe(activeAnimation, id));
      if (selectedKeyframeId === id) setSelectedKeyframeId(null);
    },
    [activeAnimation, selectedKeyframeId, commitAnimation]
  );

  const handleCreateNewAnimation = useCallback(() => {
    const blank = createBlankLoopAnimation(
      `Animação #${savedAnimations.length + 1}`,
      gacha.rigOverrides
    );
    commitAnimation(blank);
    setSelectedKeyframeId(blank.keyframes[0]?.id ?? null);
    setPlayhead(0);
    setAnimPlaying(false);
  }, [savedAnimations.length, gacha.rigOverrides, commitAnimation]);

  const handleSaveAnimation = useCallback(() => {
    const { saved, list } = upsertSavedAnimation(savedAnimations, activeAnimation);
    setSavedAnimations(list);
    saveSavedAnimations(list);
    commitAnimation(saved);
  }, [savedAnimations, activeAnimation, commitAnimation]);

  const handleDeleteSavedAnimation = useCallback(
    (id: string) => {
      const nextList = deleteSavedAnimation(savedAnimations, id);
      setSavedAnimations(nextList);
      saveSavedAnimations(nextList);
    },
    [savedAnimations]
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const localSvgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<ActiveDragState | null>(null);

  const setMergedSvgRef = useCallback(
    (el: SVGSVGElement | null) => {
      localSvgRef.current = el;
      if (typeof svgRef === 'function') {
        svgRef(el);
      } else if (svgRef && 'current' in svgRef) {
        (svgRef as React.MutableRefObject<SVGSVGElement | null>).current = el;
      }
    },
    [svgRef]
  );

  const baseBox = CAMERA_PRESETS[focus].box;
  const viewW = baseBox.w / zoom;
  const viewH = baseBox.h / zoom;
  const viewX = baseBox.x + (baseBox.w - viewW) / 2 - pan.x;
  const viewY = baseBox.y + (baseBox.h - viewH) / 2 - pan.y;
  const viewBoxStr = `${viewX.toFixed(1)} ${viewY.toFixed(1)} ${viewW.toFixed(1)} ${viewH.toFixed(1)}`;

  const handleResetView = useCallback(() => {
    setFocus('corpo');
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleFocusChange = useCallback((next: GachaCameraFocus) => {
    setFocus(next);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // Non-passive wheel zoom
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1 + 0.1 * zoomSensitivity : 1 / (1 + 0.1 * zoomSensitivity);
      setZoom((z) => Math.max(0.55, Math.min(4.5, Number((z * factor).toFixed(3)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomSensitivity]);

  // Keyboard arrow nudging & Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        setSendMenuOpen(false);
        onSelectSlot(null);
        onSelectExtra(null);
        onSelectRigPart(null);
        return;
      }

      if (
        e.key !== 'ArrowUp' &&
        e.key !== 'ArrowDown' &&
        e.key !== 'ArrowLeft' &&
        e.key !== 'ArrowRight'
      ) {
        return;
      }

      if (canvasMode === 'editar' && selectedSlot) {
        e.preventDefault();
        const step = e.altKey ? 6 : 1.5;
        const nextAdj = applySlotArrowNudge(gacha.adjustments, selectedSlot, e.key, step, e.shiftKey);
        onPatchGacha({ adjustments: nextAdj }, true);
      } else if (canvasMode === 'posar' && selectedRigPart) {
        e.preventDefault();
        const orig = getRigBoneOverride(gacha.rigOverrides, selectedRigPart);
        if (!e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          const deg = (e.key === 'ArrowRight' ? 1 : -1) * 3;
          const nextOv = applyRigBoneRotateDrag(
            gacha.rigOverrides,
            selectedRigPart,
            orig,
            deg,
            e.shiftKey
          );
          onPatchGacha({ rigOverrides: nextOv }, true);
        } else {
          const step = e.altKey ? 4 : 2;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          const nextOv = applyRigBoneMoveDrag(
            gacha.rigOverrides,
            selectedRigPart,
            orig,
            dx,
            dy,
            e.shiftKey
          );
          onPatchGacha({ rigOverrides: nextOv }, true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canvasMode,
    selectedSlot,
    selectedRigPart,
    gacha.adjustments,
    gacha.rigOverrides,
    onPatchGacha,
    onSelectSlot,
    onSelectExtra,
    onSelectRigPart,
  ]);

  const handleSlotPointerDown = useCallback(
    (
      slot: GachaAdjustableSlotId,
      handle: GachaGizmoHandle,
      e: ReactPointerEvent<SVGElement>,
      localBBox?: { x: number; y: number; w: number; h: number } | null
    ) => {
      if (e.button !== 0 || dragRef.current) return;
      const svg = localSvgRef.current;
      const stage = stageRef.current;
      if (!svg || !stage) return;
      const svgPt = clientToSvgPoint(svg, e.clientX, e.clientY);
      if (!svgPt) return;

      onSelectExtra(null);
      onSelectSlot(slot);
      stage.setPointerCapture(e.pointerId);

      const action = handle === 'body' ? 'move' : handle;

      const origAdj = getSlotAdjustment(gacha.adjustments, slot);
      dragRef.current = {
        kind: 'slot',
        pointerId: e.pointerId,
        slot,
        action,
        localBBox: localBBox ?? null,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startSvg: svgPt,
        origAdj,
        baseAdjustments: gacha.adjustments,
        latestAdjustments: gacha.adjustments,
        moved: false,
      };
    },
    [gacha.adjustments, onSelectExtra, onSelectSlot]
  );

  const handleExtraPointerDown = useCallback(
    (
      id: string,
      handle: GachaGizmoHandle,
      e: ReactPointerEvent<SVGElement>,
      localBBox?: { x: number; y: number; w: number; h: number } | null
    ) => {
      if (e.button !== 0 || dragRef.current) return;
      const svg = localSvgRef.current;
      const stage = stageRef.current;
      if (!svg || !stage) return;
      const svgPt = clientToSvgPoint(svg, e.clientX, e.clientY);
      if (!svgPt) return;
      const items = gacha.extraItems ?? [];
      const found = items.find((it) => it.id === id);
      if (!found) return;

      onSelectSlot(null);
      onSelectExtra(id);
      stage.setPointerCapture(e.pointerId);

      const action = handle === 'body' ? 'move' : handle;

      dragRef.current = {
        kind: 'extra',
        pointerId: e.pointerId,
        id,
        action,
        localBBox: localBBox ?? null,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startSvg: svgPt,
        origItem: { ...found },
        baseItems: items,
        latestItems: items,
        moved: false,
      };
    },
    [gacha.extraItems, onSelectExtra, onSelectSlot]
  );

  const handleRigPartPointerDown = useCallback(
    (part: GachaRigPartName, mode: 'move' | 'rotate', e: ReactPointerEvent<SVGElement>) => {
      if (e.button !== 0 || dragRef.current) return;
      const svg = localSvgRef.current;
      const stage = stageRef.current;
      if (!svg || !stage) return;
      const svgPt = clientToSvgPoint(svg, e.clientX, e.clientY);
      if (!svgPt) return;

      onSelectRigPart(part);
      stage.setPointerCapture(e.pointerId);

      if (canvasMode === 'animar') {
        setAnimPlaying(false);
        const selectedKf = selectedKeyframeId
          ? activeAnimation.keyframes.find((k) => k.id === selectedKeyframeId) ?? null
          : null;
        const nearKf =
          selectedKf ??
          activeAnimation.keyframes.find((k) => Math.abs(k.time - playhead) <= 0.035) ??
          null;

        let targetKf: GachaKeyframe;
        let workingAnim = activeAnimation;
        if (nearKf) {
          targetKf = nearKf;
          setSelectedKeyframeId(nearKf.id);
          setPlayhead(nearKf.time);
        } else {
          const t = Math.round(playhead * 100) / 100;
          const sampled = sampleGachaAnimation(activeAnimation, t);
          const id = `kf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          targetKf = {
            id,
            time: t,
            rigOverrides: { ...(gacha.rigOverrides ?? {}), ...sampled.rigOverrides },
            rootDy: sampled.rootDy,
            breatheScale: sampled.breatheScale,
            blink: sampled.blink > 0.5 ? 1 : 0,
            eyeGazeX: sampled.eyeGazeX,
            eyeGazeY: sampled.eyeGazeY,
          };
          workingAnim = upsertKeyframe(activeAnimation, targetKf);
          setSelectedKeyframeId(id);
        }

        const baseOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = {
          ...(gacha.rigOverrides ?? {}),
          ...targetKf.rigOverrides,
        };
        const origOv = getRigBoneOverride(baseOverrides, part);
        dragRef.current = {
          kind: 'rig',
          pointerId: e.pointerId,
          part,
          action: e.altKey ? 'move' : mode,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startSvg: svgPt,
          origOv,
          baseOverrides,
          latestOverrides: baseOverrides,
          animTarget: {
            animation: workingAnim,
            baseKeyframe: targetKf,
            latestAnimation: workingAnim,
          },
          moved: false,
        };
        return;
      }

      const origOv = getRigBoneOverride(gacha.rigOverrides, part);
      const baseOverrides = gacha.rigOverrides ?? {};
      dragRef.current = {
        kind: 'rig',
        pointerId: e.pointerId,
        part,
        action: e.altKey ? 'move' : mode,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startSvg: svgPt,
        origOv,
        baseOverrides,
        latestOverrides: baseOverrides,
        moved: false,
      };
    },
    [canvasMode, selectedKeyframeId, activeAnimation, playhead, gacha.rigOverrides, onSelectRigPart]
  );

  const handleStagePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || dragRef.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        kind: 'pan',
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        panX: pan.x,
        panY: pan.y,
        moved: false,
      };
    },
    [pan.x, pan.y]
  );

  const handleStagePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      const el = stageRef.current;
      const svg = localSvgRef.current;
      if (!drag || !el || drag.pointerId !== e.pointerId) return;

      if (drag.kind === 'pan') {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
        if (dist > 3) drag.moved = true;
        const dx = ((e.clientX - drag.startX) / rect.width) * viewW;
        const dy = ((e.clientY - drag.startY) / rect.height) * viewH;
        setPan({ x: drag.panX + dx, y: drag.panY + dy });
        return;
      }

      if (!svg) return;
      const svgPt = clientToSvgPoint(svg, e.clientX, e.clientY);
      if (!svgPt) return;

      const rootScale = Math.max(0.5, 1.92 * (gacha.bodyScale || 1));
      const flipMul = gacha.flipX || config.flipX ? -1 : 1;
      const flashDx = ((svgPt.x - drag.startSvg.x) / rootScale) * flipMul;
      const flashDy = (svgPt.y - drag.startSvg.y) / rootScale;
      const screenDx = e.clientX - drag.startClientX;
      const screenDy = e.clientY - drag.startClientY;
      if (Math.hypot(screenDx, screenDy) > 2) drag.moved = true;

      if (drag.kind === 'slot') {
        let nextAdj: Partial<Record<GachaAdjustableSlotId, GachaPartAdjustment>>;
        if (drag.action === 'move') {
          nextAdj = applySlotMoveDrag(
            drag.baseAdjustments,
            drag.slot,
            drag.origAdj,
            flashDx,
            flashDy,
            e.shiftKey
          );
        } else if (drag.action === 'rotate') {
          const deltaDeg = screenDx * 0.9 * flipMul;
          nextAdj = applySlotRotateDrag(
            drag.baseAdjustments,
            drag.slot,
            drag.origAdj,
            deltaDeg,
            e.shiftKey
          );
        } else if (
          drag.action === 'scaleLeft' ||
          drag.action === 'scaleRight' ||
          drag.action === 'scaleTop' ||
          drag.action === 'scaleBottom'
        ) {
          const side =
            drag.action === 'scaleLeft'
              ? 'left'
              : drag.action === 'scaleRight'
                ? 'right'
                : drag.action === 'scaleTop'
                  ? 'top'
                  : 'bottom';
          const rotRad = (drag.origAdj.rot * Math.PI) / 180;
          const cos = Math.cos(rotRad);
          const sin = Math.sin(rotRad);
          const axisFlip = drag.origAdj.flipX ? -1 : 1;
          // Project Flash delta onto the piece's own rotated local axis
          const deltaLocal =
            side === 'left' || side === 'right'
              ? (flashDx * cos + flashDy * sin) * axisFlip
              : -flashDx * sin + flashDy * cos;
          const scaled = applyAnchoredSideScale(
            drag.origAdj,
            side,
            deltaLocal,
            drag.localBBox ?? null,
            e.shiftKey
          );
          nextAdj = {
            ...drag.baseAdjustments,
            [drag.slot]: {
              ...drag.origAdj,
              dx: scaled.dx,
              dy: scaled.dy,
              sx: scaled.sx,
              sy: scaled.sy,
            },
          };
        } else if (drag.action === 'scaleX') {
          const axisFlip = flipMul * (drag.origAdj.flipX ? -1 : 1);
          nextAdj = applySlotScaleDrag(
            drag.baseAdjustments,
            drag.slot,
            drag.origAdj,
            screenDx * 0.65 * axisFlip,
            0,
            false,
            e.shiftKey,
            'x'
          );
        } else if (drag.action === 'scaleY') {
          nextAdj = applySlotScaleDrag(
            drag.baseAdjustments,
            drag.slot,
            drag.origAdj,
            0,
            screenDy * 0.65,
            false,
            e.shiftKey,
            'y'
          );
        } else {
          const axisFlip = flipMul * (drag.origAdj.flipX ? -1 : 1);
          const diagDelta = e.altKey ? screenDx * 0.65 * axisFlip : (screenDx * axisFlip + screenDy) * 0.45;
          nextAdj = applySlotScaleDrag(
            drag.baseAdjustments,
            drag.slot,
            drag.origAdj,
            diagDelta,
            screenDy * 0.65,
            !e.altKey,
            e.shiftKey,
            'both'
          );
        }
        drag.latestAdjustments = nextAdj;
        onPatchGacha({ adjustments: nextAdj }, false);
        return;
      }

      if (drag.kind === 'extra') {
        const nextItems = drag.baseItems.map((it) => {
          if (it.id !== drag.id) return it;
          if (drag.action === 'move') {
            return {
              ...drag.origItem,
              dx: Math.round((drag.origItem.dx + flashDx) * 10) / 10,
              dy: Math.round((drag.origItem.dy + flashDy) * 10) / 10,
            };
          }
          if (drag.action === 'rotate') {
            const rot = Math.max(-180, Math.min(180, Math.round(drag.origItem.rot + screenDx * 0.9 * flipMul)));
            return { ...drag.origItem, rot };
          }
          if (
            drag.action === 'scaleLeft' ||
            drag.action === 'scaleRight' ||
            drag.action === 'scaleTop' ||
            drag.action === 'scaleBottom'
          ) {
            const side =
              drag.action === 'scaleLeft'
                ? 'left'
                : drag.action === 'scaleRight'
                  ? 'right'
                  : drag.action === 'scaleTop'
                    ? 'top'
                    : 'bottom';
            const rotRad = (drag.origItem.rot * Math.PI) / 180;
            const cos = Math.cos(rotRad);
            const sin = Math.sin(rotRad);
            const axisFlip = drag.origItem.flipX ? -1 : 1;
            const deltaLocal =
              side === 'left' || side === 'right'
                ? (flashDx * cos + flashDy * sin) * axisFlip
                : -flashDx * sin + flashDy * cos;
            const scaled = applyAnchoredSideScale(
              drag.origItem,
              side,
              deltaLocal,
              drag.localBBox ?? null,
              e.shiftKey
            );
            return {
              ...drag.origItem,
              dx: scaled.dx,
              dy: scaled.dy,
              sx: scaled.sx,
              sy: scaled.sy,
            };
          }
          if (drag.action === 'scaleX') {
            const axisFlip = flipMul * (drag.origItem.flipX ? -1 : 1);
            const sx = Math.max(
              0.25,
              Math.min(2.5, Math.round((drag.origItem.sx + screenDx * 0.008 * axisFlip) * 100) / 100)
            );
            return { ...drag.origItem, sx };
          }
          if (drag.action === 'scaleY') {
            const sy = Math.max(
              0.25,
              Math.min(2.5, Math.round((drag.origItem.sy + screenDy * 0.008) * 100) / 100)
            );
            return { ...drag.origItem, sy };
          }
          const sx = Math.max(0.25, Math.min(2.5, Math.round((drag.origItem.sx + screenDx * 0.008) * 100) / 100));
          const sy = e.altKey
            ? Math.max(0.25, Math.min(2.5, Math.round((drag.origItem.sy + screenDy * 0.008) * 100) / 100))
            : sx;
          return { ...drag.origItem, sx, sy };
        });
        drag.latestItems = nextItems;
        onPatchGacha({ extraItems: nextItems }, false);
        return;
      }

      if (drag.kind === 'rig') {
        const nextOv =
          drag.action === 'rotate'
            ? applyRigBoneRotateDrag(
                drag.baseOverrides,
                drag.part,
                drag.origOv,
                screenDx * 0.85 * flipMul,
                e.shiftKey
              )
            : applyRigBoneMoveDrag(
                drag.baseOverrides,
                drag.part,
                drag.origOv,
                flashDx,
                flashDy,
                e.shiftKey
              );
        drag.latestOverrides = nextOv;
        if (drag.animTarget) {
          const nextAnim = upsertKeyframe(drag.animTarget.animation, {
            ...drag.animTarget.baseKeyframe,
            rigOverrides: nextOv,
          });
          drag.animTarget.latestAnimation = nextAnim;
          onPatchGacha({ loopAnimation: nextAnim }, false);
        } else {
          onPatchGacha({ rigOverrides: nextOv }, false);
        }
      }
    },
    [viewW, viewH, gacha.bodyScale, gacha.flipX, config.flipX, onPatchGacha]
  );

  const handleStagePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }

      if (drag.kind === 'pan' && !drag.moved) {
        if (canvasMode === 'editar') {
          onSelectSlot(null);
          onSelectExtra(null);
        }
        if (canvasMode === 'posar') onSelectRigPart(null);
      } else if (drag.kind === 'slot' && drag.moved) {
        onPatchGacha({ adjustments: drag.latestAdjustments }, true);
      } else if (drag.kind === 'extra' && drag.moved) {
        onPatchGacha({ extraItems: drag.latestItems }, true);
      } else if (drag.kind === 'rig' && drag.moved) {
        if (drag.animTarget) {
          onPatchGacha({ loopAnimation: drag.animTarget.latestAnimation }, true);
        } else {
          onPatchGacha({ rigOverrides: drag.latestOverrides }, true);
        }
      }
    },
    [canvasMode, onPatchGacha, onSelectExtra, onSelectSlot, onSelectRigPart]
  );

  const editInteractive: GachaEditInteractive | undefined = useMemo(() => {
    if (canvasMode !== 'editar') return undefined;
    return {
      enabled: true,
      selectedSlot,
      selectedExtraId,
      hoveredSlot,
      hoveredExtraId,
      onHoverSlot: setHoveredSlot,
      onHoverExtra: setHoveredExtraId,
      onSlotPointerDown: handleSlotPointerDown,
      onExtraPointerDown: handleExtraPointerDown,
    };
  }, [
    canvasMode,
    selectedSlot,
    selectedExtraId,
    hoveredSlot,
    hoveredExtraId,
    handleSlotPointerDown,
    handleExtraPointerDown,
  ]);

  const poseInteractive: GachaPoseInteractive | undefined = useMemo(() => {
    if (canvasMode !== 'posar' && canvasMode !== 'animar') return undefined;
    return {
      enabled: true,
      selectedRigPart,
      hoveredRigPart,
      onHoverRigPart: setHoveredRigPart,
      onRigPartPointerDown: handleRigPartPointerDown,
    };
  }, [canvasMode, selectedRigPart, hoveredRigPart, handleRigPartPointerDown]);

  const hasAnyRigOverrides = useMemo(
    () =>
      Object.values(gacha.rigOverrides ?? {}).some(
        (ov) => ov && (ov.dx !== 0 || ov.dy !== 0 || ov.rot !== 0)
      ),
    [gacha.rigOverrides]
  );

  const selectedSlotAdj = selectedSlot ? getSlotAdjustment(gacha.adjustments, selectedSlot) : null;
  const selectedSlotHidden = selectedSlot ? Boolean(gacha.hiddenSlots?.[selectedSlot]) : false;
  const selectedExtra = selectedExtraId
    ? (gacha.extraItems ?? []).find((it) => it.id === selectedExtraId) ?? null
    : null;

  return (
    <div
      className="relative flex flex-col w-full h-full min-h-[300px] lg:min-h-0 overflow-hidden select-none"
      style={{ backgroundColor: 'var(--cg-bg)' }}
    >
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Top floating stack: Mode + Camera + contextual selection pill (never overlaps on mobile) */}
      <div className="absolute top-2 left-2 right-2 z-10 flex flex-col gap-1.5 pointer-events-none">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {/* 4-Mode Switcher: Ver | Arrastar | Posar | Animar */}
          <div
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg border pointer-events-auto"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--cg-surface) 92%, transparent)',
              borderColor: 'var(--cg-border)',
            }}
            role="tablist"
            aria-label="Modo de interação do palco"
          >
            {(
              [
                { id: 'visualizar', label: 'Ver', icon: <Eye className="w-3.5 h-3.5" /> },
                { id: 'editar', label: 'Arrastar', icon: <PenTool className="w-3.5 h-3.5" /> },
                { id: 'posar', label: 'Posar', icon: <Move className="w-3.5 h-3.5" /> },
                { id: 'animar', label: 'Animar', icon: <Play className="w-3.5 h-3.5" /> },
              ] as const
            ).map((m) => {
              const active = canvasMode === m.id;
              return (
                <AccessibleTooltip key={m.id} content={m.label} side="bottom">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={m.label}
                    onClick={() => onChangeCanvasMode(m.id)}
                    className="w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--cg-accent)' : 'transparent',
                      color: active ? '#ffffff' : 'var(--cg-ink-muted)',
                    }}
                  >
                    {m.icon}
                  </button>
                </AccessibleTooltip>
              );
            })}
          </div>

          {/* Camera Focus: Mobile compact single toggle icon button; Desktop icon strip */}
          <div className="sm:hidden pointer-events-auto">
            <AccessibleTooltip
              content={`Foco da câmera: ${CAMERA_PRESETS[focus].label} (toque para alternar)`}
              side="bottom"
            >
              <button
                type="button"
                aria-label={`Foco da câmera: ${CAMERA_PRESETS[focus].label}`}
                onClick={() => {
                  const idx = CAMERA_FOCUS_ORDER.indexOf(focus);
                  const next = CAMERA_FOCUS_ORDER[(idx + 1) % CAMERA_FOCUS_ORDER.length];
                  handleFocusChange(next);
                }}
                className="w-8 h-8 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--cg-surface) 92%, transparent)',
                  borderColor: 'var(--cg-accent)',
                  color: 'var(--cg-accent-text)',
                }}
              >
                {renderCameraFocusIcon(focus)}
              </button>
            </AccessibleTooltip>
          </div>

          <div
            className="hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-lg border pointer-events-auto"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--cg-surface) 92%, transparent)',
              borderColor: 'var(--cg-border)',
            }}
            role="tablist"
            aria-label="Enquadramento da câmera"
          >
            {CAMERA_FOCUS_ORDER.map((key) => {
              const active = focus === key;
              return (
                <AccessibleTooltip key={key} content={`Foco: ${CAMERA_PRESETS[key].label}`} side="bottom">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Foco ${CAMERA_PRESETS[key].label}`}
                    onClick={() => handleFocusChange(key)}
                    className="w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--cg-accent-soft)' : 'transparent',
                      color: active ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                    }}
                  >
                    {renderCameraFocusIcon(key)}
                  </button>
                </AccessibleTooltip>
              );
            })}
          </div>
        </div>

        {/* Contextual selection bar for Editar mode (unified gizmo — no tool-mode switcher) */}
        {canvasMode === 'editar' && (selectedExtra || (selectedSlot && selectedSlotAdj)) ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedExtra ? (
              <div
                className="inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-lg border pointer-events-auto max-w-full"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--cg-surface) 94%, transparent)',
                  borderColor: 'var(--cg-accent)',
                }}
              >
                <span className="text-[11px] font-medium text-[var(--cg-ink)] truncate max-w-[120px]">
                  {selectedExtra.label}
                </span>
                <AccessibleTooltip content="Enviar para trás (-1)">
                  <button
                    type="button"
                    aria-label="Enviar peça extra para trás"
                    onClick={() =>
                      onPatchGacha(
                        {
                          extraItems: (gacha.extraItems ?? []).map((it) =>
                            it.id === selectedExtra.id
                              ? { ...it, z: Math.max(-20, (it.z ?? 0) - 1) }
                              : it
                          ),
                        },
                        true
                      )
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <span
                  className="text-[10px] font-mono text-[var(--cg-ink-muted)]"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  Z{(selectedExtra.z ?? 0) > 0 ? `+${selectedExtra.z}` : (selectedExtra.z ?? 0)}
                </span>
                <AccessibleTooltip content="Trazer para frente (+1)">
                  <button
                    type="button"
                    aria-label="Trazer peça extra para frente"
                    onClick={() =>
                      onPatchGacha(
                        {
                          extraItems: (gacha.extraItems ?? []).map((it) =>
                            it.id === selectedExtra.id
                              ? { ...it, z: Math.min(20, (it.z ?? 0) + 1) }
                              : it
                          ),
                        },
                        true
                      )
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content={selectedExtra.layerOrder === 'front' ? 'Enviar para trás do corpo' : 'Trazer para frente do corpo'}>
                  <button
                    type="button"
                    aria-label="Alternar camada frente ou trás"
                    onClick={() =>
                      onPatchGacha(
                        {
                          extraItems: (gacha.extraItems ?? []).map((it) =>
                            it.id === selectedExtra.id
                              ? { ...it, layerOrder: it.layerOrder === 'front' ? 'back' : 'front' }
                              : it
                          ),
                        },
                        true
                      )
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <Layers className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Espelhar peça extra">
                  <button
                    type="button"
                    aria-label="Espelhar peça extra"
                    onClick={() =>
                      onPatchGacha(
                        {
                          extraItems: (gacha.extraItems ?? []).map((it) =>
                            it.id === selectedExtra.id ? { ...it, flipX: !it.flipX } : it
                          ),
                        },
                        true
                      )
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{
                      color: selectedExtra.flipX ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                    }}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Remover peça extra">
                  <button
                    type="button"
                    aria-label="Remover peça extra"
                    onClick={() => {
                      onPatchGacha(
                        {
                          extraItems: (gacha.extraItems ?? []).filter((it) => it.id !== selectedExtra.id),
                        },
                        true
                      );
                      onSelectExtra(null);
                    }}
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Desselecionar">
                  <button
                    type="button"
                    aria-label="Desselecionar"
                    onClick={() => onSelectExtra(null)}
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            ) : null}

            {selectedSlot && selectedSlotAdj ? (
              <div
                className="inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-lg border pointer-events-auto max-w-full"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--cg-surface) 94%, transparent)',
                  borderColor: 'var(--cg-accent)',
                }}
              >
                <span className="text-[11px] font-medium text-[var(--cg-ink)] truncate max-w-[120px]">
                  {GACHA_SLOT_LABELS[selectedSlot]}
                </span>
                <AccessibleTooltip content="Enviar peça para trás (-1)">
                  <button
                    type="button"
                    aria-label="Enviar peça para trás"
                    onClick={() =>
                      onPatchGacha(
                        {
                          adjustments: {
                            ...gacha.adjustments,
                            [selectedSlot]: {
                              ...selectedSlotAdj,
                              z: Math.max(-20, (selectedSlotAdj.z ?? 0) - 1),
                            },
                          },
                        },
                        true
                      )
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <span
                  className="text-[10px] font-mono text-[var(--cg-ink-muted)]"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  Z{(selectedSlotAdj.z ?? 0) > 0 ? `+${selectedSlotAdj.z}` : (selectedSlotAdj.z ?? 0)}
                </span>
                <AccessibleTooltip content="Trazer peça para frente (+1)">
                  <button
                    type="button"
                    aria-label="Trazer peça para frente"
                    onClick={() =>
                      onPatchGacha(
                        {
                          adjustments: {
                            ...gacha.adjustments,
                            [selectedSlot]: {
                              ...selectedSlotAdj,
                              z: Math.min(20, (selectedSlotAdj.z ?? 0) + 1),
                            },
                          },
                        },
                        true
                      )
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Espelhar peça">
                  <button
                    type="button"
                    aria-label="Espelhar peça"
                    onClick={() =>
                      onPatchGacha(
                        {
                          adjustments: {
                            ...gacha.adjustments,
                            [selectedSlot]: { ...selectedSlotAdj, flipX: !selectedSlotAdj.flipX },
                          },
                        },
                        true
                      )
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{
                      color: selectedSlotAdj.flipX ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                    }}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content={selectedSlotHidden ? 'Mostrar peça' : 'Ocultar peça'}>
                  <button
                    type="button"
                    aria-label={selectedSlotHidden ? 'Mostrar peça' : 'Ocultar peça'}
                    onClick={() =>
                      onPatchGacha(
                        {
                          hiddenSlots: {
                            ...(gacha.hiddenSlots ?? {}),
                            [selectedSlot]: !selectedSlotHidden,
                          },
                        },
                        true
                      )
                    }
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    {selectedSlotHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </AccessibleTooltip>
                <GachaInlineColorButton
                  value={gacha.slotColorOverrides?.[selectedSlot]?.c1 ?? gacha.skinColor}
                  onChange={(hex) =>
                    onPatchGacha(
                      {
                        slotColorOverrides: {
                          ...(gacha.slotColorOverrides ?? {}),
                          [selectedSlot]: {
                            c1: hex,
                            c2: deriveDarkOutline(hex, 0.42),
                            c3: deriveLightTint(hex, 0.35),
                          },
                        },
                      },
                      true
                    )
                  }
                  ariaLabel={`Cor individual de ${GACHA_SLOT_LABELS[selectedSlot]}`}
                  tooltip={`Cor individual de ${GACHA_SLOT_LABELS[selectedSlot]}`}
                />
                {gacha.slotColorOverrides?.[selectedSlot] ? (
                  <AccessibleTooltip content="Remover cor individual (usar cor padrão)">
                    <button
                      type="button"
                      aria-label="Remover cor individual"
                      onClick={() => {
                        const nextColors = { ...(gacha.slotColorOverrides ?? {}) };
                        delete nextColors[selectedSlot];
                        onPatchGacha({ slotColorOverrides: nextColors }, true);
                      }}
                      className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer text-amber-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </AccessibleTooltip>
                ) : null}
                <AccessibleTooltip content="Resetar ajustes da peça">
                  <button
                    type="button"
                    aria-label="Resetar ajustes da peça"
                    onClick={() => {
                      const nextAdj = { ...gacha.adjustments };
                      delete nextAdj[selectedSlot];
                      onPatchGacha({ adjustments: nextAdj }, true);
                    }}
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Desselecionar">
                  <button
                    type="button"
                    aria-label="Desselecionar"
                    onClick={() => onSelectSlot(null)}
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Contextual bar for Posar mode (unified gizmo: body/top rotates, green pivot moves) */}
        {canvasMode === 'posar' && (selectedRigPart || hasAnyRigOverrides) ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedRigPart ? (
              <div
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border pointer-events-auto"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--cg-surface) 94%, transparent)',
                  borderColor: 'var(--cg-accent)',
                }}
              >
                <span className="text-[11px] font-medium text-[var(--cg-ink)]">
                  {GACHA_RIG_PART_LABELS[selectedRigPart]}
                </span>
                <span
                  className="text-[10px] text-[var(--cg-ink-muted)]"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {getRigBoneOverride(gacha.rigOverrides, selectedRigPart).rot}°
                </span>
                <AccessibleTooltip content="Resetar esta junta">
                  <button
                    type="button"
                    aria-label="Resetar esta junta"
                    onClick={() => {
                      const nextOv = { ...(gacha.rigOverrides ?? {}) };
                      delete nextOv[selectedRigPart];
                      onPatchGacha({ rigOverrides: nextOv }, true);
                    }}
                    className="w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            ) : null}

            {hasAnyRigOverrides ? (
              <div
                className="inline-flex items-center p-0.5 rounded-lg border pointer-events-auto"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--cg-surface) 92%, transparent)',
                  borderColor: 'var(--cg-border)',
                }}
              >
                <AccessibleTooltip content="Limpar ajustes manuais da pose">
                  <button
                    type="button"
                    aria-label="Limpar ajustes manuais da pose"
                    onClick={() => onPatchGacha({ rigOverrides: {} }, true)}
                    className="w-6 h-6 inline-flex items-center justify-center rounded-md cursor-pointer"
                    style={{ color: 'var(--cg-ink-muted)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Bottom-left camera utility controls */}
      <div
        className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-0.5 p-0.5 rounded-lg border"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--cg-surface) 92%, transparent)',
          borderColor: 'var(--cg-border)',
        }}
      >
        <AccessibleTooltip content="Espelhar personagem">
          <button
            type="button"
            aria-label="Espelhar personagem"
            onClick={onToggleFlipX}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{
              backgroundColor: gacha.flipX ? 'var(--cg-accent-soft)' : 'transparent',
              color: gacha.flipX ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
            }}
          >
            <FlipHorizontal2 className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>

        <AccessibleTooltip content={editorBackdropLabel}>
          <button
            type="button"
            aria-label={editorBackdropLabel}
            onClick={cycleEditorBackdrop}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{
              backgroundColor: editorBackdrop !== 'dark' ? 'var(--cg-accent-soft)' : 'transparent',
              color: editorBackdrop !== 'dark' ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
            }}
          >
            <Grid className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>

        <AccessibleTooltip content="Diminuir zoom">
          <button
            type="button"
            aria-label="Diminuir zoom"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z / 1.18).toFixed(2))))}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{ color: 'var(--cg-ink-muted)' }}
          >
            <ZoomOut className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>

        <span
          className="hidden sm:inline text-[11px] px-1 min-w-[36px] text-center"
          style={{ color: 'var(--cg-ink-muted)', fontVariantNumeric: 'tabular-nums' }}
        >
          {Math.round(zoom * 100)}%
        </span>

        <AccessibleTooltip content="Aumentar zoom">
          <button
            type="button"
            aria-label="Aumentar zoom"
            onClick={() => setZoom((z) => Math.min(4.5, Number((z * 1.18).toFixed(2))))}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{ color: 'var(--cg-ink-muted)' }}
          >
            <ZoomIn className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>

        <AccessibleTooltip content="Resetar câmera">
          <button
            type="button"
            aria-label="Resetar câmera"
            onClick={handleResetView}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{ color: 'var(--cg-ink-muted)' }}
          >
            <RotateCcw className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>
      </div>

      {/* Main interactive SVG viewport */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        data-testid="char-preview-box"
        className="flex-1 min-h-0 w-full flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
        style={
          editorBackdrop === 'checker'
            ? {
                backgroundImage:
                  'linear-gradient(45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.14) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.14) 75%)',
                backgroundSize: '18px 18px',
                backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
              }
            : editorBackdrop === 'light'
              ? { backgroundColor: '#e9e5dc' }
              : { backgroundColor: 'var(--cg-bg)' }
        }
      >
        <AvatarSvg
          svgRef={setMergedSvgRef}
          config={config}
          name={name}
          transparent
          cropMode="full"
          viewBoxOverride={viewBoxStr}
          gachaEditInteractive={editInteractive}
          gachaPoseInteractive={poseInteractive}
          gachaAnimFrame={sampledAnimFrame}
          className="w-full h-full"
        />
      </div>

      {/* Bottom-right Send to Studio quick launcher */}
      {onSendToStudio ? (
        <div className="absolute bottom-2 right-2 z-10">
          <div className="relative">
            <AccessibleTooltip content="Enviar para Estúdio">
              <button
                type="button"
                aria-label="Enviar para Estúdio"
                aria-expanded={sendMenuOpen}
                onClick={() => setSendMenuOpen((v) => !v)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer"
                style={{
                  backgroundColor: sendMenuOpen ? 'var(--cg-accent)' : 'var(--cg-surface)',
                  borderColor: 'var(--cg-border)',
                  color: sendMenuOpen ? '#ffffff' : 'var(--cg-ink)',
                }}
              >
                <Sparkles className="w-[15px] h-[15px]" />
              </button>
            </AccessibleTooltip>
            {sendMenuOpen ? (
              <div
                className="absolute bottom-10 right-0 w-44 rounded-lg border p-1 shadow-xl flex flex-col gap-0.5"
                style={{
                  backgroundColor: 'var(--cg-surface)',
                  borderColor: 'var(--cg-border)',
                }}
              >
                {(
                  [
                    { id: 'vector', label: 'VectorCraft (SVG)', icon: <PenTool className="w-3.5 h-3.5" /> },
                    { id: 'pixel_anim', label: 'Pixel / Animação', icon: <Layers className="w-3.5 h-3.5" /> },
                    { id: 'video', label: 'Vídeo / Cena', icon: <Film className="w-3.5 h-3.5" /> },
                    { id: 'rig_json', label: 'Exportar Rig 2D', icon: <Sparkles className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSendMenuOpen(false);
                      onSendToStudio(item.id);
                    }}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors cursor-pointer hover:opacity-90"
                    style={{ color: 'var(--cg-ink)' }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      </div>

      {/* Simple Loop Keyframe Bar docked cleanly below viewport in 'animar' mode */}
      {canvasMode === 'animar' ? (
        <div
          className="shrink-0 border-t p-2 z-20"
          style={{
            backgroundColor: 'var(--cg-surface)',
            borderColor: 'var(--cg-border)',
          }}
        >
          <GachaKeyframeBar
            animation={activeAnimation}
            savedAnimations={savedAnimations}
            playing={animPlaying}
            playhead={playhead}
            selectedKeyframeId={selectedKeyframeId}
            onTogglePlay={() => setAnimPlaying((p) => !p)}
            onSeek={(t) => {
              setAnimPlaying(false);
              setPlayhead(t);
            }}
            onSelectPreset={(preset) => {
              const cloned: GachaLoopAnimation = {
                ...preset,
                keyframes: preset.keyframes.map((k) => ({
                  ...k,
                  rigOverrides: { ...k.rigOverrides },
                })),
              };
              commitAnimation(cloned);
              setSelectedKeyframeId(null);
              setPlayhead(0);
              setAnimPlaying(true);
            }}
            onSelectSavedAnimation={(saved) => {
              commitAnimation({
                ...saved,
                keyframes: saved.keyframes.map((k) => ({
                  ...k,
                  rigOverrides: { ...k.rigOverrides },
                })),
              });
              setSelectedKeyframeId(null);
              setPlayhead(0);
              setAnimPlaying(true);
            }}
            onDeleteSavedAnimation={handleDeleteSavedAnimation}
            onCreateNewAnimation={handleCreateNewAnimation}
            onSaveAnimation={handleSaveAnimation}
            onRenameAnimation={(nextName) => commitAnimation({ ...activeAnimation, name: nextName })}
            onSelectKeyframe={(id) => {
              setSelectedKeyframeId(id);
              if (id) {
                const kf = activeAnimation.keyframes.find((k) => k.id === id);
                if (kf) {
                  setAnimPlaying(false);
                  setPlayhead(kf.time);
                }
              }
            }}
            onCaptureKeyframe={handleCaptureKeyframe}
            onUpdateKeyframe={handleUpdateKeyframe}
            onDeleteKeyframe={handleDeleteKeyframe}
            onChangeDuration={(durationMs) => commitAnimation({ ...activeAnimation, durationMs })}
            onToggleEasing={() =>
              commitAnimation({
                ...activeAnimation,
                easing: activeAnimation.easing === 'ease' ? 'linear' : 'ease',
              })
            }
          />
        </div>
      ) : null}
    </div>
  );
}
