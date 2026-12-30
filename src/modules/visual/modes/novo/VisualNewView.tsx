import { AccessibleTooltip, ChromaticTrianglePicker, CollapsibleInspectorPanel } from '../../../../shared/ui';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Bone,
  Brush,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Folder,
  FolderOpen,
  FolderPlus,
  Frame,
  Grid2x2,
  Grid3X3,
  Hand,
  Lasso,
  Layers,
  Lock,
  Maximize2,
  Move,
  PaintBucket,
  Palette,
  PanelRightClose,
  Pause,
  PenTool,
  PictureInPicture2,
  Pipette,
  Play,
  Plus,
  Redo2,
  Repeat,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  WandSparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ArtRigBone,
  CharacterAvatar,
  GalleryMediaItem,
  KritaBrushPresetId,
  StudioProject,
  VaultNote,
  VisualPaintLayer,
  VisualPaintProject,
} from '../../../../core/types/vault';
import { createStudioProject, serializeVectorShapesToSvg } from '../../../../shared/utils/craftLogic';
import {
  buildNonDestructiveFilterCss,
  buildStudioAdjustFilterCss,
  buildStudioAdjustTransformCss,
  computeKritaBrushPreviewPx,
  DEFAULT_STUDIO_ADJUST,
  hasActiveStudioAdjustments,
  type StudioAdjustState,
} from '../../../../shared/utils/visualToolsHelpers';
import { parseSvgToVectorShapes } from '../../shared/svgVectorImporter';
import { getBlob, saveBlob, triggerBlobDownload } from '../../../../core/store/blobDb';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { downloadImageAsWebp } from '../../../../shared/utils/mediaConvert';
import {
  computeArtboardFit,
  computePointerZoomPan,
  KRITA_BRUSH_PRESETS,
  smoothStrokePoints,
  stabilizePoint,
} from '../../../../shared/utils/visualLogic';
import {
  adjustHexLightness,
  resolveKritaPixelShortcut,
  stepBrushOpacity,
  stepBrushSize,
} from '../../../../shared/utils/kritaShortcuts';
import {
  applyTransformToSelection,
  applyTransformToStrokes,
  computeHandleTransformDrag,
  computeTransformBounds,
  createInitialTransformState,
  getTransformOverlayGeometry,
  hitTestTransformHandle,
  isTransformIdentity,
  normalizeAngleDeg,
  partitionTransformStrokes,
  type PixelTransformState,
  type TransformHandleId,
} from '../../../../shared/utils/pixelTransform';
import {
  cycleMobileGuideMode,
  isNearPolygonStart,
  MOBILE_PAINT_TOOLS,
  MOBILE_SELECT_TOOLS,
  popPolygonalLassoVertex,
  pushRecentColor,
  stepMobileToolGroup,
  stepPolygonalLasso,
  type MobilePaintToolId,
  type MobileSelectToolId,
} from '../../../../shared/utils/pixelStudioHelpers';
import {
  computeColorizeMaskFill,
  type ColorizeGuideStroke,
} from '../../../../shared/utils/colorizeMask';
import {
  bakeArtRigRestPositions,
  createHumanoidRigBones,
  deformPixelLayersWithRig,
  hasActiveRigPose,
} from '../../../../shared/utils/artRigLogic';
import { VectorCraftTab } from './tabs/VectorCraftTab';
import { ReferenceImagePopup } from '../../shared/ReferenceImagePopup';
import { MobileCompactToggleButton } from '../../shared/MobileCompactToggleButton';
import {
  SimpleArtRigCanvasSvg,
  SimpleArtRigToolbar,
  type RigInteractionMode,
} from '../../shared/SimpleArtRigOverlay';
import {
  buildSinglePassVideoSamples,
  interpolateFrameLayers,
  RiggedCharacterCanvasLayers,
  RiggedCharacterMiniToolbar,
} from '../../shared/RiggedCharacterLayerOverlay';
import { cloneSvgWithInlinedImages } from './tabs/avatar/gachaSvgExportHelper';
import {
  normalizeGachaNebulaConfig,
  type GachaRigPartName,
} from '../../../../shared/utils/gachaNebulaTypes';
import {
  InspectorSiblingTabsHeader,
  StudioAdjustmentsPanel,
  type StudioInspectorTab,
} from '../../shared/StudioAdjustmentsPanel';

type NewCreationMode = 'pixel' | 'vector';
type PixelTool =
  | 'brush'
  | 'eraser'
  | 'pipette'
  | 'fill'
  | 'colorize'
  | 'lasso'
  | 'wand'
  | 'transform'
  | 'pan';
type PixelGridMode = 'off' | 'ruler' | 'pixel';
type SymmetryMode = 'none' | 'mirrorX' | 'mirrorXY' | 'radial6';
type AssistantMode = 'none' | 'persp1' | 'persp2' | 'parallel' | 'ellipse';

type PixelSelection =
  | { kind: 'polygon'; points: Array<{ x: number; y: number }> }
  | { kind: 'rect'; x: number; y: number; w: number; h: number };

interface AnimFrameItem {
  id: string;
  layers: VisualPaintLayer[];
  hold: number;
}

interface CustomBrushPreset {
  id: string;
  label: string;
  hardness: number;
  flow: number;
}

interface VisualNewViewProps {
  universeId: string;
  paintProjects: VisualPaintProject[];
  activePaintProjectId: string;
  avatars: CharacterAvatar[];
  characterNotes: VaultNote[];
  galleryItems?: GalleryMediaItem[];
  initialVectorGalleryItem?: GalleryMediaItem | null;
  onConsumedVectorGalleryItem?: () => void;
  initialPixelGalleryItem?: GalleryMediaItem | null;
  onConsumedPixelGalleryItem?: () => void;
  onUpdatePaintProject: (id: string, updater: (p: VisualPaintProject) => VisualPaintProject) => void;
  onCreatePaintProject: (mode: 'pixel' | 'vector', width: number, height: number, name: string) => string;
  onSelectPaintProject: (id: string) => void;
  onDeletePaintProject?: (id: string) => void;
  onSaveAvatar: (avatar: CharacterAvatar, isNew: boolean) => void;
  onDeleteAvatar: (id: string) => void;
  onApplyToCharacterNote: (noteId: string, previewDataUrl: string, avatarId?: string) => void;
  onSaveImageToGallery: (payload: {
    name: string;
    blob: Blob;
    mimeType: string;
    width?: number;
    height?: number;
    categories?: string[];
    thumbDataUrl?: string;
  }) => Promise<void>;
  onSendCharacterToVideo?: (payload: { name: string; pngBlob: Blob }) => Promise<void> | void;
  onNotify: (msg: string) => void;
}

const KRITA_PALETTE = [
  '#FFFFFF', '#CBD5E1', '#64748B', '#0F172A',
  '#EF4444', '#F97316', '#F59E0B', '#22C55E',
  '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899',
];

const CANVAS_PRESETS = [
  { label: 'Pixel Art 16×16', w: 16, h: 16 },
  { label: 'Pixel Art 32×32', w: 32, h: 32 },
  { label: 'Pixel Art 64×64', w: 64, h: 64 },
  { label: 'Pixel Art 128×128', w: 128, h: 128 },
  { label: 'Paisagem 1200×900', w: 1200, h: 900 },
  { label: 'Quadrado 1080×1080', w: 1080, h: 1080 },
  { label: 'A4 Ilustração 1240×1754', w: 1240, h: 1754 },
  { label: 'Widescreen 1280×720', w: 1280, h: 720 },
  { label: 'Retrato 800×1120', w: 800, h: 1120 },
];

const CHECKERBOARD_STYLE = {
  backgroundColor: '#E2E8F0',
  backgroundImage:
    'linear-gradient(45deg, #CBD5E1 25%, transparent 25%), linear-gradient(-45deg, #CBD5E1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #CBD5E1 75%), linear-gradient(-45deg, transparent 75%, #CBD5E1 75%)',
  backgroundSize: '20px 20px',
  backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
};

function buildSymmetryPointSets(
  points: Array<{ x: number; y: number }>,
  width: number,
  height: number,
  symmetryMode: SymmetryMode
): Array<{ suffix: string; points: Array<{ x: number; y: number }> }> {
  const sets: Array<{ suffix: string; points: Array<{ x: number; y: number }> }> = [
    { suffix: '', points },
  ];
  if (symmetryMode === 'mirrorX' || symmetryMode === 'mirrorXY') {
    sets.push({
      suffix: 'mx',
      points: points.map((p) => ({ x: width - p.x, y: p.y })),
    });
  }
  if (symmetryMode === 'mirrorXY') {
    sets.push(
      {
        suffix: 'my',
        points: points.map((p) => ({ x: p.x, y: height - p.y })),
      },
      {
        suffix: 'mxy',
        points: points.map((p) => ({ x: width - p.x, y: height - p.y })),
      }
    );
  }
  if (symmetryMode === 'radial6') {
    const cx = width / 2;
    const cy = height / 2;
    for (let k = 1; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      sets.push({
        suffix: `r${k}`,
        points: points.map((p) => {
          const dx = p.x - cx;
          const dy = p.y - cy;
          return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
        }),
      });
    }
  }
  return sets;
}

function pointInPolygon(pt: { x: number; y: number }, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInSelection(pt: { x: number; y: number }, sel: PixelSelection): boolean {
  if (sel.kind === 'rect') {
    return pt.x >= sel.x && pt.x <= sel.x + sel.w && pt.y >= sel.y && pt.y <= sel.y + sel.h;
  }
  return sel.points.length >= 3 && pointInPolygon(pt, sel.points);
}

function applySelectionClip(ctx: CanvasRenderingContext2D, sel: PixelSelection) {
  ctx.beginPath();
  if (sel.kind === 'rect') {
    ctx.rect(sel.x, sel.y, sel.w, sel.h);
  } else if (sel.points.length >= 3) {
    ctx.moveTo(sel.points[0].x, sel.points[0].y);
    for (let i = 1; i < sel.points.length; i++) {
      ctx.lineTo(sel.points[i].x, sel.points[i].y);
    }
    ctx.closePath();
  }
  ctx.clip();
}

function drawTransformedFillLayer(
  targetCtx: CanvasRenderingContext2D,
  sourceData: ImageData,
  state: PixelTransformState,
  selection: PixelSelection | null
) {
  const { width, height } = sourceData;
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = width;
  srcCanvas.height = height;
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) return;
  sctx.putImageData(sourceData, 0, 0);

  const cx = state.originBounds.x + state.originBounds.w / 2;
  const cy = state.originBounds.y + state.originBounds.h / 2;
  const rad = (state.rotationDeg * Math.PI) / 180;

  if (selection) {
    // Draw untouched fill outside the selection
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = width;
    baseCanvas.height = height;
    const bctx = baseCanvas.getContext('2d');
    if (bctx) {
      bctx.drawImage(srcCanvas, 0, 0);
      bctx.save();
      applySelectionClip(bctx, selection);
      bctx.clearRect(0, 0, width, height);
      bctx.restore();
      targetCtx.drawImage(baseCanvas, 0, 0);
    }

    // Isolate moving piece inside the selection
    const pieceCanvas = document.createElement('canvas');
    pieceCanvas.width = width;
    pieceCanvas.height = height;
    const pctx = pieceCanvas.getContext('2d');
    if (pctx) {
      pctx.save();
      applySelectionClip(pctx, selection);
      pctx.drawImage(srcCanvas, 0, 0);
      pctx.restore();

      targetCtx.save();
      targetCtx.translate(cx + state.tx, cy + state.ty);
      targetCtx.rotate(rad);
      targetCtx.scale(state.scaleX, state.scaleY);
      targetCtx.translate(-cx, -cy);
      targetCtx.drawImage(pieceCanvas, 0, 0);
      targetCtx.restore();
    }
    return;
  }

  targetCtx.save();
  targetCtx.translate(cx + state.tx, cy + state.ty);
  targetCtx.rotate(rad);
  targetCtx.scale(state.scaleX, state.scaleY);
  targetCtx.translate(-cx, -cy);
  targetCtx.drawImage(srcCanvas, 0, 0);
  targetCtx.restore();
}

function getTransformCursor(handle: TransformHandleId | null): string {
  if (!handle) return 'default';
  if (handle === 'move') return 'move';
  if (handle === 'rotate') return 'grab';
  if (handle === 'nw' || handle === 'se') return 'nwse-resize';
  if (handle === 'ne' || handle === 'sw') return 'nesw-resize';
  if (handle === 'n' || handle === 's') return 'ns-resize';
  return 'ew-resize';
}

function FrameThumb({
  layers,
  width,
  height,
  bgColor,
}: {
  layers: VisualPaintLayer[];
  width: number;
  height: number;
  bgColor: string;
}) {
  const thumbRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = thumbRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    c.width = 64;
    c.height = 44;
    ctx.clearRect(0, 0, c.width, c.height);
    if (bgColor && bgColor !== 'transparent' && bgColor !== 'none') {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    const sx = c.width / Math.max(1, width);
    const sy = c.height / Math.max(1, height);
    ctx.save();
    ctx.scale(sx, sy);
    for (const layer of layers) {
      if (layer.isGroup || !layer.visible) continue;
      ctx.globalAlpha = layer.opacity;
      for (const st of layer.strokes) {
        if (st.points.length < 1) continue;
        ctx.strokeStyle = st.tool === 'eraser' ? '#FFFFFF' : st.color;
        ctx.lineWidth = Math.max(2 / Math.min(sx, sy), st.size);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(st.points[0].x, st.points[0].y);
        for (let i = 1; i < st.points.length; i++) {
          ctx.lineTo(st.points[i].x, st.points[i].y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }, [bgColor, height, layers, width]);

  return (
    <canvas
      ref={thumbRef}
      style={CHECKERBOARD_STYLE}
      className="w-16 h-11 rounded border border-white/10 block"
    />
  );
}

export function VisualNewView({
  paintProjects,
  activePaintProjectId,
  galleryItems = [],
  initialVectorGalleryItem = null,
  onConsumedVectorGalleryItem,
  initialPixelGalleryItem = null,
  onConsumedPixelGalleryItem,
  onUpdatePaintProject,
  onCreatePaintProject,
  onSelectPaintProject,
  onDeletePaintProject,
  onSaveImageToGallery,
  onNotify,
}: VisualNewViewProps) {
  const activeProj = useMemo(
    () => paintProjects.find((p) => p.id === activePaintProjectId) || paintProjects[0],
    [paintProjects, activePaintProjectId]
  );

  const [mode, setMode] = useState<NewCreationMode>(
    activeProj?.mode === 'vector' ? 'vector' : 'pixel'
  );
  const [pixelGridMode, setPixelGridMode] = useState<PixelGridMode>('off');
  const [colorizeGuides, setColorizeGuides] = useState<ColorizeGuideStroke[]>([]);
  const [colorizeGapClose, setColorizeGapClose] = useState(1);
  const [colorizeTransparentMode, setColorizeTransparentMode] = useState(false);
  const [rigOpen, setRigOpen] = useState(false);
  const [rigMode, setRigMode] = useState<RigInteractionMode>('pose');
  const [selectedBoneId, setSelectedBoneId] = useState<string | null>(null);
  const [selectedCharRigPart, setSelectedCharRigPart] = useState<GachaRigPartName | null>(null);
  const [confirmDeleteProj, setConfirmDeleteProj] = useState(false);

  useEffect(() => {
    setConfirmDeleteProj(false);
    setColorizeGuides([]);
    if (activeProj?.mode) {
      setMode(activeProj.mode);
    }
  }, [activeProj?.id, activeProj?.mode]);

  useEffect(() => {
    if (!confirmDeleteProj) return;
    const t = window.setTimeout(() => setConfirmDeleteProj(false), 3500);
    return () => window.clearTimeout(t);
  }, [confirmDeleteProj]);
  const [pixelTool, setPixelTool] = useState<PixelTool>('brush');
  const [lastMobilePaintTool, setLastMobilePaintTool] = useState<MobilePaintToolId>('brush');
  const [lastMobileSelectTool, setLastMobileSelectTool] = useState<MobileSelectToolId>('lasso');
  const [kritaPresetId, setKritaPresetId] = useState<KritaBrushPresetId>('hard_round');
  const [brushesOpen, setBrushesOpen] = useState(false); // Collapsible, collapsed by default!
  const [refSpawnSignal, setRefSpawnSignal] = useState(0);
  const [refOpenCount, setRefOpenCount] = useState(0);

  const [color, setColor] = useState('#3B82F6');
  const [secondaryColor, setSecondaryColor] = useState('#FFFFFF');
  const prevPresetIdRef = useRef<KritaBrushPresetId>('airbrush_soft');
  const [brushSize, setBrushSize] = useState(8);
  const [brushOpacity, setBrushOpacity] = useState(1);
  const [brushFlow, setBrushFlow] = useState(100);
  const [stabilizerPercent, setStabilizerPercent] = useState(25);
  const [smoothingEnabled, setSmoothingEnabled] = useState(true);
  const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
  const [assistantMode, setAssistantMode] = useState<AssistantMode>('none');
  const [recentColors, setRecentColors] = useState<string[]>(() => KRITA_PALETTE.slice(0, 6));
  const [customBrushes, setCustomBrushes] = useState<CustomBrushPreset[]>([]);
  const [popupPalette, setPopupPalette] = useState<{ x: number; y: number } | null>(null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [pixelInspectorTab, setPixelInspectorTab] = useState<StudioInspectorTab>('colors');
  const [pixelStudioAdjust, setPixelStudioAdjust] = useState<StudioAdjustState>(() => ({
    ...DEFAULT_STUDIO_ADJUST,
  }));
  const brushPreviewRef = useRef<HTMLDivElement>(null);
  const [vectorHistoryCtrl, setVectorHistoryCtrl] = useState<{
    canUndo: boolean;
    canRedo: boolean;
    undo: () => void;
    redo: () => void;
  } | null>(null);

  // Transferred Vector Editing Tools (Abrir SVG, Filtros não-destrutivos, Exportação multi-formato)
  const [vecToolsOpen, setVecToolsOpen] = useState(false);
  const [vecGalleryPickerOpen, setVecGalleryPickerOpen] = useState(false);
  const [vecAdjContrast, setVecAdjContrast] = useState(100);
  const [vecAdjHue, setVecAdjHue] = useState(0);
  const [vecAdjSaturate, setVecAdjSaturate] = useState(100);
  const [vecAdjSepia, setVecAdjSepia] = useState(0);
  const [vecLayerShadow, setVecLayerShadow] = useState(0);
  const [vecLayerStroke, setVecLayerStroke] = useState(0);
  const [vecExportFmt, setVecExportFmt] = useState<'svg' | 'webp' | 'png' | 'jpeg' | 'json' | 'pdf'>('svg');
  const vecSvgFileRef = useRef<HTMLInputElement>(null);

  const vecFilterCss = useMemo(
    () =>
      buildNonDestructiveFilterCss({
        contrast: vecAdjContrast,
        hue: vecAdjHue,
        saturate: vecAdjSaturate,
        sepia: vecAdjSepia,
        shadow: vecLayerShadow,
      }),
    [vecAdjContrast, vecAdjHue, vecAdjSaturate, vecAdjSepia, vecLayerShadow]
  );
  const vecHasFilters = vecFilterCss !== 'none' || vecLayerStroke > 0;

  // Selection state (Polygonal Lasso / Magic Wand)
  const [selection, setSelection] = useState<PixelSelection | null>(null);
  const [liveSelectionDraft, setLiveSelectionDraft] = useState<PixelSelection | null>(null);
  const [lassoHoverPt, setLassoHoverPt] = useState<{ x: number; y: number } | null>(null);

  // Transform tool state (Move, Scale, Rotate, Flip)
  const [transformState, setTransformState] = useState<PixelTransformState | null>(null);
  const [transformTargetIds, setTransformTargetIds] = useState<Set<string> | null>(null);
  const [hoveredTransformHandle, setHoveredTransformHandle] = useState<TransformHandleId | null>(null);
  const transformDragRef = useRef<{
    handle: TransformHandleId;
    startPointer: { x: number; y: number };
    startState: PixelTransformState;
  } | null>(null);

interface PersistedPixelAnimState {
  animFrames: AnimFrameItem[];
  animFps: number;
  animLoopMode: 'loop' | 'pingpong';
  animSmoothMode: boolean;
  activeFrameIdx: number;
  timelineOpen?: boolean;
  savedAt: number;
}

function getPixelAnimStorageKey(projId: string): string {
  return `odira_pixel_anim_v1_${projId}`;
}

function loadPersistedPixelAnim(proj: VisualPaintProject | undefined): PersistedPixelAnimState {
  if (!proj) {
    return {
      animFrames: [],
      animFps: 12,
      animLoopMode: 'loop',
      animSmoothMode: true,
      activeFrameIdx: 0,
      savedAt: 0,
    };
  }

  let lsState: PersistedPixelAnimState | null = null;
  try {
    const raw = window.localStorage.getItem(getPixelAnimStorageKey(proj.id));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedPixelAnimState>;
      if (Array.isArray(parsed.animFrames) && parsed.animFrames.length > 0) {
        lsState = {
          animFrames: parsed.animFrames,
          animFps: typeof parsed.animFps === 'number' ? Math.max(1, Math.min(60, parsed.animFps)) : 12,
          animLoopMode: parsed.animLoopMode === 'pingpong' ? 'pingpong' : 'loop',
          animSmoothMode: typeof parsed.animSmoothMode === 'boolean' ? parsed.animSmoothMode : true,
          activeFrameIdx: typeof parsed.activeFrameIdx === 'number' ? parsed.activeFrameIdx : 0,
          timelineOpen: typeof parsed.timelineOpen === 'boolean' ? parsed.timelineOpen : undefined,
          savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
        };
      }
    }
  } catch {
    // ignore storage parse error
  }

  const vaultFrames =
    Array.isArray(proj.animFrames) && proj.animFrames.length > 0 ? proj.animFrames : null;
  const projUpdatedMs = proj.updatedAt ? Date.parse(proj.updatedAt) || 0 : 0;

  let chosen: PersistedPixelAnimState;
  if (lsState && (!vaultFrames || lsState.savedAt >= projUpdatedMs - 2000)) {
    chosen = lsState;
  } else if (vaultFrames) {
    chosen = {
      animFrames: structuredClone(vaultFrames),
      animFps: typeof proj.animFps === 'number' ? Math.max(1, Math.min(60, proj.animFps)) : 12,
      animLoopMode: proj.animLoopMode === 'pingpong' ? 'pingpong' : 'loop',
      animSmoothMode: typeof proj.animSmoothMode === 'boolean' ? proj.animSmoothMode : true,
      activeFrameIdx: typeof proj.activeFrameIdx === 'number' ? proj.activeFrameIdx : 0,
      savedAt: projUpdatedMs,
    };
  } else {
    chosen = {
      animFrames: [{ id: generateId('fr'), layers: structuredClone(proj.layers), hold: 1 }],
      animFps: typeof proj.animFps === 'number' ? Math.max(1, Math.min(60, proj.animFps)) : 12,
      animLoopMode: proj.animLoopMode === 'pingpong' ? 'pingpong' : 'loop',
      animSmoothMode: typeof proj.animSmoothMode === 'boolean' ? proj.animSmoothMode : true,
      activeFrameIdx: 0,
      savedAt: projUpdatedMs,
    };
  }

  const safeIdx = Math.max(0, Math.min(chosen.animFrames.length - 1, chosen.activeFrameIdx));
  // Ensure any newly exported/added layer in proj.layers (e.g. from Character Studio) is present in active frame
  const activeFrameLayers = chosen.animFrames[safeIdx]?.layers ?? [];
  const existingIds = new Set(activeFrameLayers.map((l) => l.id));
  const missingFromFrame = proj.layers.filter((l) => !existingIds.has(l.id));
  if (missingFromFrame.length > 0) {
    chosen = {
      ...chosen,
      animFrames: chosen.animFrames.map((fr, idx) =>
        idx === safeIdx
          ? { ...fr, layers: [...fr.layers, ...structuredClone(missingFromFrame)] }
          : fr
      ),
    };
  }

  return { ...chosen, activeFrameIdx: safeIdx };
}

  // Enhanced 2D Animation Timeline + Onion Skin (persisted in vault + localStorage)
  const initialAnimState = useMemo(() => loadPersistedPixelAnim(activeProj), []);
  const [timelineOpen, setTimelineOpen] = useState(
    () => initialAnimState.timelineOpen ?? initialAnimState.animFrames.length > 1
  );
  const [animFrames, setAnimFrames] = useState<AnimFrameItem[]>(() => initialAnimState.animFrames);
  const [activeFrameIdx, setActiveFrameIdx] = useState(() => initialAnimState.activeFrameIdx);
  const [onionSkin, setOnionSkin] = useState(true);
  const [onionOpacity, setOnionOpacity] = useState(28);
  const [animPlaying, setAnimPlaying] = useState(false);
  const [animExportingVideo, setAnimExportingVideo] = useState(false);
  const [animLoopMode, setAnimLoopMode] = useState<'loop' | 'pingpong'>(() => initialAnimState.animLoopMode);
  const [animSmoothMode, setAnimSmoothMode] = useState(() => initialAnimState.animSmoothMode);
  const [smoothRenderLayers, setSmoothRenderLayers] = useState<VisualPaintLayer[] | null>(null);
  const [animFps, setAnimFps] = useState<number>(() => initialAnimState.animFps);

  const [activeLayerId, setActiveLayerId] = useState<string>(
    activeProj?.layers.find((l) => !l.isGroup)?.id || activeProj?.layers[0]?.id || 'layer_1'
  );
  const [livePoints, setLivePoints] = useState<Array<{ x: number; y: number }> | null>(null);
  const [fillLayers, setFillLayers] = useState<Record<string, ImageData>>({});
  const [history, setHistory] = useState<VisualPaintLayer[][]>([]);
  const [future, setFuture] = useState<VisualPaintLayer[][]>([]);

  // New canvas modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newMode, setNewMode] = useState<'pixel' | 'vector'>('pixel');
  const [newName, setNewName] = useState('Nova Arte');
  const [presetIdx, setPresetIdx] = useState<number>(0);
  const [customCanvasW, setCustomCanvasW] = useState<number>(CANVAS_PRESETS[0].w);
  const [customCanvasH, setCustomCanvasH] = useState<number>(CANVAS_PRESETS[0].h);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pixelStageRef = useRef<HTMLDivElement>(null);
  const brushImportRef = useRef<HTMLInputElement>(null);

  const [pixelHostSize, setPixelHostSize] = useState<{ w: number; h: number }>({ w: 820, h: 620 });
  const [pixelZoom, setPixelZoom] = useState(1);
  const [pixelPan, setPixelPan] = useState({ x: 0, y: 0 });
  const pixelZoomRef = useRef(pixelZoom);
  pixelZoomRef.current = pixelZoom;
  const pixelPanRef = useRef(pixelPan);
  pixelPanRef.current = pixelPan;
  const [spaceDown, setSpaceDown] = useState(false);
  const pixelPanDragRef = useRef<{
    clientX: number;
    clientY: number;
    origPan: { x: number; y: number };
  } | null>(null);
  const scrollbarDragRef = useRef<{
    axis: 'x' | 'y';
    startClient: number;
    origPan: number;
    maxPan: number;
    trackSpan: number;
  } | null>(null);
  const touchPinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    origPan: { x: number; y: number };
  } | null>(null);

  const activeBrushMeta = useMemo(
    () => KRITA_BRUSH_PRESETS.find((p) => p.id === kritaPresetId) || KRITA_BRUSH_PRESETS[0],
    [kritaPresetId]
  );

  useEffect(() => {
    if (mode !== 'pixel') return;
    const el = pixelStageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setPixelHostSize({ w: r.width, h: r.height });
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  useEffect(() => {
    if (mode !== 'pixel') return;
    const el = pixelStageRef.current;
    if (!el) return;
    const onNativeWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const curZoom = pixelZoomRef.current;
      const curPan = pixelPanRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = Math.max(0.2, Math.min(6, Number((curZoom * factor).toFixed(3))));
      if (nextZoom === curZoom) return;
      const nextPan = computePointerZoomPan({
        offsetFromCenterX: e.clientX - (rect.left + rect.width / 2),
        offsetFromCenterY: e.clientY - (rect.top + rect.height / 2),
        currentZoom: curZoom,
        nextZoom,
        currentPan: curPan,
      });
      setPixelZoom(nextZoom);
      setPixelPan({ x: Math.round(nextPan.x), y: Math.round(nextPan.y) });
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [mode]);

  const pixelFit = useMemo(
    () =>
      computeArtboardFit({
        viewportWidth: pixelHostSize.w,
        viewportHeight: pixelHostSize.h,
        artboardWidth: activeProj?.width ?? 1200,
        artboardHeight: activeProj?.height ?? 900,
        fillRatio: pixelHostSize.w < 540 ? 0.94 : 0.84,
      }),
    [pixelHostSize.w, pixelHostSize.h, activeProj?.width, activeProj?.height]
  );

  const pixelAdjustFilterCss = useMemo(
    () => buildStudioAdjustFilterCss(pixelStudioAdjust),
    [pixelStudioAdjust]
  );
  const pixelAdjustTransformCss = useMemo(
    () => buildStudioAdjustTransformCss(pixelStudioAdjust),
    [pixelStudioAdjust]
  );
  const isPanActive = spaceDown || pixelTool === 'pan';
  const showKritaBrushPreview =
    mode === 'pixel' &&
    (pixelTool === 'brush' || pixelTool === 'eraser') &&
    !isPanActive &&
    !popupPalette;
  const brushPreviewPx = useMemo(
    () =>
      computeKritaBrushPreviewPx({
        brushSize,
        displayWidth: pixelFit.width,
        canvasWidth: activeProj?.width ?? 1200,
        zoom: pixelZoom,
      }),
    [brushSize, pixelFit.width, activeProj?.width, pixelZoom]
  );

  const updateBrushPreviewPos = useCallback((clientX: number, clientY: number, visible: boolean) => {
    const el = brushPreviewRef.current;
    const stage = pixelStageRef.current;
    if (!el || !stage) return;
    if (!visible) {
      el.style.opacity = '0';
      el.setAttribute('data-visible', 'false');
      return;
    }
    const rect = stage.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    el.style.opacity = '1';
    el.setAttribute('data-visible', 'true');
  }, []);

  const resetPixelViewport = useCallback(() => {
    setPixelZoom(1);
    setPixelPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    resetPixelViewport();
    setSelection(null);
    setLiveSelectionDraft(null);
    setLassoHoverPt(null);
    setTransformState(null);
    setTransformTargetIds(null);
    setHoveredTransformHandle(null);
    transformDragRef.current = null;
  }, [activeProj?.id, activeProj?.width, activeProj?.height, resetPixelViewport]);

  const startTransformSession = useCallback(
    (layerIdOverride?: string) => {
      if (!activeProj) return;
      const targetLayerId = layerIdOverride ?? activeLayerId;
      const curLayer = activeProj.layers.find((l) => l.id === targetLayerId);
      if (!curLayer || curLayer.isGroup || curLayer.locked) {
        onNotify('Selecione uma camada desbloqueada para transformar.');
        setTransformState(null);
        setTransformTargetIds(null);
        return;
      }
      const fillData = fillLayers[curLayer.id];
      const bounds = computeTransformBounds({
        strokes: curLayer.strokes,
        selection,
        fillImageData: fillData,
        canvasWidth: activeProj.width,
        canvasHeight: activeProj.height,
      });
      if (!bounds) {
        setTransformState(null);
        setTransformTargetIds(null);
        return;
      }
      const { targetIds } = partitionTransformStrokes(curLayer.strokes, selection);
      setTransformTargetIds(targetIds);
      setTransformState(createInitialTransformState(bounds, false));
      setHoveredTransformHandle(null);
      transformDragRef.current = null;
    },
    [activeLayerId, activeProj, fillLayers, onNotify, selection]
  );

  const commitTransform = useCallback(
    (nextTool?: PixelTool, silent = false) => {
      if (transformState && activeProj && !isTransformIdentity(transformState)) {
        setHistory((h) => [...h.slice(-24), structuredClone(activeProj.layers)]);
        setFuture([]);
        const snapshotState = transformState;
        const snapshotIds = transformTargetIds ?? undefined;
        onUpdatePaintProject(activeProj.id, (p) => ({
          ...p,
          layers: p.layers.map((l) =>
            l.id === activeLayerId && !l.isGroup
              ? { ...l, strokes: applyTransformToStrokes(l.strokes, snapshotState, snapshotIds) }
              : l
          ),
          updatedAt: new Date().toISOString(),
        }));

        const existingFill = fillLayers[activeLayerId];
        if (existingFill) {
          const outCanvas = document.createElement('canvas');
          outCanvas.width = existingFill.width;
          outCanvas.height = existingFill.height;
          const outCtx = outCanvas.getContext('2d');
          if (outCtx) {
            drawTransformedFillLayer(outCtx, existingFill, snapshotState, selection);
            const nextFill = outCtx.getImageData(0, 0, existingFill.width, existingFill.height);
            setFillLayers((prev) => ({ ...prev, [activeLayerId]: nextFill }));
          }
        }

        if (selection) {
          setSelection(applyTransformToSelection(selection, snapshotState));
        }
        if (!silent) {
          onNotify('Transformação aplicada.');
        }
      }
      setTransformState(null);
      setTransformTargetIds(null);
      setHoveredTransformHandle(null);
      transformDragRef.current = null;
      if (nextTool) {
        setPixelTool(nextTool);
      }
    },
    [
      activeLayerId,
      activeProj,
      fillLayers,
      onNotify,
      onUpdatePaintProject,
      selection,
      transformState,
      transformTargetIds,
    ]
  );

  const cancelTransform = useCallback((nextTool: PixelTool = 'brush') => {
    setTransformState(null);
    setTransformTargetIds(null);
    setHoveredTransformHandle(null);
    transformDragRef.current = null;
    setPixelTool(nextTool);
  }, []);

  const selectPixelTool = useCallback(
    (nextTool: PixelTool) => {
      if ((MOBILE_PAINT_TOOLS as readonly string[]).includes(nextTool)) {
        setLastMobilePaintTool(nextTool as MobilePaintToolId);
      } else if ((MOBILE_SELECT_TOOLS as readonly string[]).includes(nextTool)) {
        setLastMobileSelectTool(nextTool as MobileSelectToolId);
      }
      if (nextTool !== 'lasso') {
        setLiveSelectionDraft(null);
        setLassoHoverPt(null);
      }
      if (nextTool === 'transform') {
        setPixelTool('transform');
        startTransformSession();
        return;
      }
      if (pixelTool === 'transform') {
        commitTransform(nextTool, true);
        return;
      }
      setPixelTool(nextTool);
    },
    [commitTransform, pixelTool, startTransformSession]
  );

  const handleMobilePaintToggle = useCallback(() => {
    const next = stepMobileToolGroup(pixelTool, lastMobilePaintTool, MOBILE_PAINT_TOOLS);
    selectPixelTool(next);
  }, [lastMobilePaintTool, pixelTool, selectPixelTool]);

  const handleMobileSelectToggle = useCallback(() => {
    const next = stepMobileToolGroup(pixelTool, lastMobileSelectTool, MOBILE_SELECT_TOOLS);
    selectPixelTool(next);
  }, [lastMobileSelectTool, pixelTool, selectPixelTool]);

  const handleMobileGuideToggle = useCallback(() => {
    const next = cycleMobileGuideMode({ symmetry: symmetryMode, assistant: assistantMode });
    setSymmetryMode(next.symmetry);
    setAssistantMode(next.assistant);
  }, [assistantMode, symmetryMode]);

  const clearInsideSelection = useCallback(() => {
    if (!activeProj || !selection) return;
    setHistory((h) => [...h.slice(-24), structuredClone(activeProj.layers)]);
    setFuture([]);
    onUpdatePaintProject(activeProj.id, (p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== activeLayerId || l.isGroup) return l;
        return {
          ...l,
          strokes: l.strokes.filter((st) => !st.points.some((pt) => pointInSelection(pt, selection))),
        };
      }),
      updatedAt: new Date().toISOString(),
    }));
    onNotify('Traços dentro da seleção removidos.');
  }, [activeLayerId, activeProj, onNotify, onUpdatePaintProject, selection]);

  const selectBrushPreset = useCallback(
    (nextId: KritaBrushPresetId) => {
      if (nextId !== kritaPresetId) {
        prevPresetIdRef.current = kritaPresetId;
      }
      const preset = KRITA_BRUSH_PRESETS.find((p) => p.id === nextId);
      setKritaPresetId(nextId);
      if (preset) setBrushFlow(preset.flow);
      selectPixelTool('brush');
      if (nextId === 'airbrush_soft' || nextId === 'scatter_stars') {
        setBrushSize(24);
      } else if (nextId === 'ink_pen' || nextId === 'pixel_crisp') {
        setBrushSize(4);
      }
    },
    [kritaPresetId, selectPixelTool]
  );

  // Re-initialize transform bounds if the user switches layers while Transform tool is active
  const prevTransformLayerRef = useRef(activeLayerId);
  useEffect(() => {
    if (prevTransformLayerRef.current !== activeLayerId) {
      prevTransformLayerRef.current = activeLayerId;
      if (pixelTool === 'transform') {
        startTransformSession(activeLayerId);
      }
    }
  }, [activeLayerId, pixelTool, startTransformSession]);

  const commitRecentColor = useCallback((hex: string) => {
    setRecentColors((prev) => pushRecentColor(prev, hex, 8));
  }, []);

  const selectColorWithHistory = useCallback((hex: string) => {
    setColor(hex);
    setRecentColors((prev) => pushRecentColor(prev, hex, 8));
  }, []);

  useEffect(() => {
    if (activeProj && !activeProj.layers.some((l) => l.id === activeLayerId && !l.isGroup)) {
      const firstDrawable = activeProj.layers.find((l) => !l.isGroup);
      if (firstDrawable) setActiveLayerId(firstDrawable.id);
    }
  }, [activeProj, activeLayerId]);

  const lastProjIdRef = useRef<string>(activeProj?.id || '');
  const animFramesRef = useRef<AnimFrameItem[]>(animFrames);
  animFramesRef.current = animFrames;
  const activeFrameIdxRef = useRef<number>(activeFrameIdx);
  activeFrameIdxRef.current = activeFrameIdx;
  const skipNextLayerSyncRef = useRef<boolean>(true);
  const animPlayingRef = useRef(animPlaying);
  animPlayingRef.current = animPlaying;
  const hydratedRasterKeyRef = useRef<Record<string, string>>({});

  // On initial mount, align activeProj.layers with the restored activeFrameIdx (never overwrite the restored frame!)
  useEffect(() => {
    if (!activeProj) return;
    const restoredFrame = animFramesRef.current[activeFrameIdxRef.current];
    if (restoredFrame?.layers) {
      skipNextLayerSyncRef.current = true;
      onUpdatePaintProjectRef.current(activeProj.id, (p) => ({
        ...p,
        layers: structuredClone(restoredFrame.layers),
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset per-project ephemeral state (undo/redo, animation frames, raster cache, selection) when switching projects
  useEffect(() => {
    const nextId = activeProj?.id || '';
    if (nextId === lastProjIdRef.current) return;
    lastProjIdRef.current = nextId;
    setAnimPlaying(false);
    setHistory([]);
    setFuture([]);
    setSelection(null);
    setLiveSelectionDraft(null);
    setTransformState(null);
    setTransformTargetIds(null);
    setFillLayers({});
    hydratedRasterKeyRef.current = {};
    const restored = loadPersistedPixelAnim(activeProj);
    skipNextLayerSyncRef.current = true;
    setActiveFrameIdx(restored.activeFrameIdx);
    setAnimFrames(restored.animFrames);
    setAnimFps(restored.animFps);
    setAnimLoopMode(restored.animLoopMode);
    setAnimSmoothMode(restored.animSmoothMode);
    if (typeof restored.timelineOpen === 'boolean') {
      setTimelineOpen(restored.timelineOpen);
    } else if (restored.animFrames.length > 1) {
      setTimelineOpen(true);
    }
    const restoredLayers = restored.animFrames[restored.activeFrameIdx]?.layers;
    if (activeProj && restoredLayers) {
      onUpdatePaintProjectRef.current(activeProj.id, (p) => ({
        ...p,
        layers: structuredClone(restoredLayers),
      }));
    }
    const firstDrawable = (restoredLayers ?? activeProj?.layers)?.find((l) => !l.isGroup);
    if (firstDrawable) setActiveLayerId(firstDrawable.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProj?.id]);

  // Hydrate persisted rasterBlobId layers into fillLayers (and clear layers whose rasterBlobId was undone/removed)
  const rasterSig = useMemo(
    () =>
      (activeProj?.layers || [])
        .map((l) => `${l.id}:${l.rasterBlobId || ''}`)
        .join('|'),
    [activeProj?.layers]
  );

  useEffect(() => {
    if (!activeProj) return;
    let cancelled = false;
    const layers = activeProj.layers;
    const width = activeProj.width;
    const height = activeProj.height;

    // Clear fillLayers entries for layers whose rasterBlobId disappeared (e.g. via Undo)
    const activeBlobByLayer = new Map<string, string>();
    for (const l of layers) {
      if (l.rasterBlobId) activeBlobByLayer.set(l.id, l.rasterBlobId);
    }
    setFillLayers((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const lid of Object.keys(hydratedRasterKeyRef.current)) {
        if (!activeBlobByLayer.has(lid)) {
          delete hydratedRasterKeyRef.current[lid];
          if (lid in next) {
            delete next[lid];
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });

    (async () => {
      for (const layer of layers) {
        const blobId = layer.rasterBlobId;
        if (!blobId) continue;
        if (hydratedRasterKeyRef.current[layer.id] === blobId) continue;
        const blob = await getBlob(blobId);
        if (cancelled || !blob) continue;
        const url = URL.createObjectURL(blob);
        try {
          const img = await new Promise<HTMLImageElement>((res, rej) => {
            const el = new Image();
            el.onload = () => res(el);
            el.onerror = rej;
            el.src = url;
          });
          if (cancelled) continue;
          const off = document.createElement('canvas');
          off.width = width;
          off.height = height;
          const ctx = off.getContext('2d');
          if (!ctx) continue;
          const scale = Math.min(
            width / Math.max(1, img.naturalWidth),
            height / Math.max(1, img.naturalHeight)
          );
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
          const imgData = ctx.getImageData(0, 0, width, height);
          hydratedRasterKeyRef.current[layer.id] = blobId;
          setFillLayers((prev) => ({ ...prev, [layer.id]: imgData }));
        } catch {
          // ignore broken raster blob
        } finally {
          URL.revokeObjectURL(url);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeProj, rasterSig]);

  // Keep active frame synced with project layers ONLY on actual user edits (never on mount or frame switch!)
  useEffect(() => {
    if (!activeProj || animPlayingRef.current || activeProj.id !== lastProjIdRef.current) return;
    if (skipNextLayerSyncRef.current) {
      skipNextLayerSyncRef.current = false;
      return;
    }
    const clonedLayers = structuredClone(activeProj.layers);
    setAnimFrames((prev) => {
      if (prev.length === 0) {
        return [{ id: generateId('fr'), layers: clonedLayers, hold: 1 }];
      }
      const idx = Math.min(activeFrameIdxRef.current, prev.length - 1);
      const next = [...prev];
      next[idx] = { ...next[idx], layers: clonedLayers };
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProj?.layers]);

  // Persist animation frames & timeline settings synchronously (localStorage) and into the vault project
  const onUpdatePaintProjectRef = useRef(onUpdatePaintProject);
  onUpdatePaintProjectRef.current = onUpdatePaintProject;
  const lastPersistedAnimSigRef = useRef<string>('');
  useEffect(() => {
    if (!activeProj || animPlayingRef.current || activeProj.id !== lastProjIdRef.current) return;
    const payload: PersistedPixelAnimState = {
      animFrames,
      animFps,
      animLoopMode,
      animSmoothMode,
      activeFrameIdx,
      timelineOpen,
      savedAt: Date.now(),
    };
    try {
      window.localStorage.setItem(getPixelAnimStorageKey(activeProj.id), JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
    const sig = JSON.stringify({
      id: activeProj.id,
      animFrames,
      animFps,
      animLoopMode,
      animSmoothMode,
      activeFrameIdx,
    });
    if (sig === lastPersistedAnimSigRef.current) return;
    lastPersistedAnimSigRef.current = sig;
    onUpdatePaintProjectRef.current(activeProj.id, (p) => ({
      ...p,
      animFrames,
      animFps,
      animLoopMode,
      animSmoothMode,
      activeFrameIdx,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProj?.id, animFrames, animFps, animLoopMode, animSmoothMode, activeFrameIdx, timelineOpen]);

  // Expanded playback sequence honoring per-frame hold counts & loop/pingpong
  const playbackSequence = useMemo(() => {
    const seq: number[] = [];
    animFrames.forEach((fr, idx) => {
      const repeat = Math.max(1, Math.min(8, fr.hold || 1));
      for (let r = 0; r < repeat; r++) seq.push(idx);
    });
    if (animLoopMode === 'pingpong' && animFrames.length > 2) {
      for (let idx = animFrames.length - 2; idx >= 1; idx--) {
        const repeat = Math.max(1, Math.min(8, animFrames[idx].hold || 1));
        for (let r = 0; r < repeat; r++) seq.push(idx);
      }
    }
    return seq.length > 0 ? seq : [0];
  }, [animFrames, animLoopMode]);

  const playbackStepRef = useRef(0);
  const playbackSeqRef = useRef(playbackSequence);
  playbackSeqRef.current = playbackSequence;

  // Playback timer for 2D Animation (reads refs so interval never restarts on every frame tick)
  const animFrameCount = animFrames.length;
  const activeProjId = activeProj?.id || '';

  useEffect(() => {
    if (!animPlaying || animFrameCount <= 1 || !activeProjId) {
      setSmoothRenderLayers(null);
      return;
    }

    if (animSmoothMode) {
      let rafId = 0;
      let startTime: number | null = null;
      let lastKeyIdx = -1;

      const tick = (now: number) => {
        const seq = playbackSeqRef.current;
        const frames = animFramesRef.current;
        if (frames.length <= 1 || seq.length === 0) return;

        if (startTime === null) startTime = now;
        const elapsedSec = Math.max(0, (now - startTime) / 1000);
        const totalSteps = seq.length;
        const floatStep = (elapsedSec * animFps) % totalSteps;
        const stepA = Math.floor(floatStep) % totalSteps;
        const stepB = (stepA + 1) % totalSteps;
        const frac = floatStep - Math.floor(floatStep);

        const idxA = seq[stepA] ?? 0;
        const idxB = seq[stepB] ?? 0;
        const layersA = frames[idxA]?.layers;
        const layersB = frames[idxB]?.layers;

        if (idxA !== lastKeyIdx) {
          lastKeyIdx = idxA;
          playbackStepRef.current = stepA;
          setActiveFrameIdx(idxA);
          if (layersA) {
            onUpdatePaintProjectRef.current(activeProjId, (p) => ({ ...p, layers: layersA }));
          }
        }

        if (layersA && layersB) {
          setSmoothRenderLayers(interpolateFrameLayers(layersA, layersB, frac));
        }

        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
      return () => {
        window.cancelAnimationFrame(rafId);
        setSmoothRenderLayers(null);
      };
    }

    setSmoothRenderLayers(null);
    const id = window.setInterval(() => {
      const seq = playbackSeqRef.current;
      const frames = animFramesRef.current;
      if (frames.length <= 1 || seq.length === 0) return;
      playbackStepRef.current = (playbackStepRef.current + 1) % seq.length;
      const nextIdx = seq[playbackStepRef.current] ?? 0;
      setActiveFrameIdx(nextIdx);
      const nextLayers = frames[nextIdx]?.layers;
      if (nextLayers) {
        onUpdatePaintProjectRef.current(activeProjId, (p) => ({ ...p, layers: nextLayers }));
      }
    }, Math.round(1000 / animFps));
    return () => window.clearInterval(id);
  }, [animPlaying, animSmoothMode, animFrameCount, animFps, activeProjId]);

  const switchToFrame = (idx: number) => {
    if (!activeProj || idx < 0 || idx >= animFrames.length) return;
    skipNextLayerSyncRef.current = true;
    activeFrameIdxRef.current = idx;
    setActiveFrameIdx(idx);
    const targetLayers = animFrames[idx]?.layers;
    if (targetLayers) {
      onUpdatePaintProject(activeProj.id, (p) => ({ ...p, layers: structuredClone(targetLayers) }));
    }
  };

  const addAnimFrame = (duplicate = false) => {
    if (!activeProj) return;
    const newFrameLayers: VisualPaintLayer[] = duplicate
      ? structuredClone(activeProj.layers)
      : [
          {
            id: generateId('lyr'),
            name: 'Camada 1',
            visible: true,
            opacity: 1,
            blendMode: 'source-over',
            strokes: [],
          },
        ];
    const nextFrames: AnimFrameItem[] = [
      ...animFrames.slice(0, activeFrameIdx + 1),
      { id: generateId('fr'), layers: structuredClone(newFrameLayers), hold: 1 },
      ...animFrames.slice(activeFrameIdx + 1),
    ];
    const nextIdx = activeFrameIdx + 1;
    skipNextLayerSyncRef.current = true;
    activeFrameIdxRef.current = nextIdx;
    setAnimFrames(nextFrames);
    setActiveFrameIdx(nextIdx);
    onUpdatePaintProject(activeProj.id, (p) => ({ ...p, layers: structuredClone(newFrameLayers) }));
    setActiveLayerId(newFrameLayers[0]?.id || 'layer_1');
  };

  const moveAnimFrame = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= animFrames.length) return;
    const copy = [...animFrames];
    const temp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = temp;
    setAnimFrames(copy);
    if (activeFrameIdx === idx) setActiveFrameIdx(target);
  };

  const deleteAnimFrame = () => {
    if (!activeProj || animFrames.length <= 1) return;
    const nextFrames = animFrames.filter((_, i) => i !== activeFrameIdx);
    const nextIdx = Math.max(0, Math.min(activeFrameIdx, nextFrames.length - 1));
    skipNextLayerSyncRef.current = true;
    activeFrameIdxRef.current = nextIdx;
    setAnimFrames(nextFrames);
    setActiveFrameIdx(nextIdx);
    onUpdatePaintProject(activeProj.id, (p) => ({
      ...p,
      layers: structuredClone(nextFrames[nextIdx].layers),
    }));
  };

  const drawLayerStack = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      layers: VisualPaintLayer[],
      width: number,
      height: number,
      options?: {
        includeLive?: boolean;
        tintColor?: string;
        alphaScale?: number;
      }
    ) => {
      const groupById = new Map<string, VisualPaintLayer>();
      for (const l of layers) {
        if (l.isGroup) groupById.set(l.id, l);
      }

      // Paint bottom-to-top or top-to-bottom consistently
      for (const layer of layers) {
        if (layer.isGroup) continue;
        if (!layer.visible) continue;
        const parentGroup = layer.groupId ? groupById.get(layer.groupId) : undefined;
        if (parentGroup && !parentGroup.visible) continue;

        const off = document.createElement('canvas');
        off.width = width;
        off.height = height;
        const octx = off.getContext('2d');
        if (!octx) continue;

        const isLiveTransformingLayer = Boolean(
          options?.includeLive &&
            pixelTool === 'transform' &&
            transformState &&
            layer.id === activeLayerId
        );

        if (!options?.tintColor) {
          const filled = fillLayers[layer.id];
          if (filled) {
            if (isLiveTransformingLayer && transformState) {
              drawTransformedFillLayer(octx, filled, transformState, selection);
            } else {
              octx.putImageData(filled, 0, 0);
            }
          }
        }

        const effectiveOpacity = brushOpacity * (brushFlow / 100);
        // Zero-lag live symmetry or live transform preview
        let strokes =
          isLiveTransformingLayer && transformState
            ? applyTransformToStrokes(layer.strokes, transformState, transformTargetIds ?? undefined)
            : layer.strokes;
        if (
          options?.includeLive &&
          layer.id === activeLayerId &&
          livePoints &&
          livePoints.length >= 1 &&
          (pixelTool === 'brush' || pixelTool === 'eraser')
        ) {
          const symSets = buildSymmetryPointSets(livePoints, width, height, symmetryMode);
          const liveStrokes = symSets.map((s) => ({
            id: `live_${s.suffix}`,
            tool: pixelTool,
            brushPreset: kritaPresetId,
            color,
            size: brushSize,
            opacity: effectiveOpacity,
            alphaLocked: Boolean(layer.alphaLocked),
            points: s.points,
          }));
          strokes = [...layer.strokes, ...liveStrokes];
        }

        const renderFreehandBrush = (
          targetCtx: CanvasRenderingContext2D,
          pts: Array<{ x: number; y: number }>,
          strokeColor: string,
          size: number,
          presetId?: KritaBrushPresetId,
          isEraser = false,
          preserveComposite = false
        ) => {
          const p0 = pts[0];
          const pLast = pts[pts.length - 1];

          if (presetId === 'pixel_crisp' && !isEraser) {
            const pxSize = Math.max(1, Math.round(size));
            const snap = (v: number) => Math.floor(v / pxSize) * pxSize;
            for (let i = 0; i < pts.length; i++) {
              const a = pts[i];
              const b = pts[Math.min(pts.length - 1, i + 1)];
              const dist = Math.hypot(b.x - a.x, b.y - a.y);
              const steps = Math.max(1, Math.ceil(dist / Math.max(1, pxSize * 0.5)));
              for (let s = 0; s <= steps; s++) {
                const frac = s / steps;
                const x = snap(a.x + (b.x - a.x) * frac);
                const y = snap(a.y + (b.y - a.y) * frac);
                targetCtx.fillRect(x, y, pxSize, pxSize);
              }
            }
            return;
          }

          if (pts.length === 1) {
            targetCtx.beginPath();
            targetCtx.arc(p0.x, p0.y, Math.max(1, size / 2), 0, Math.PI * 2);
            targetCtx.fill();
            return;
          }

          if (isEraser || !presetId || presetId === 'hard_round') {
            targetCtx.beginPath();
            targetCtx.moveTo(p0.x, p0.y);
            if (pts.length === 2) {
              targetCtx.lineTo(pLast.x, pLast.y);
            } else {
              for (let i = 1; i < pts.length - 1; i++) {
                const xc = (pts[i].x + pts[i + 1].x) / 2;
                const yc = (pts[i].y + pts[i + 1].y) / 2;
                targetCtx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
              }
              targetCtx.lineTo(pLast.x, pLast.y);
            }
            targetCtx.stroke();
            return;
          }

          const step = Math.max(
            1.4,
            size * (presetId === 'airbrush_soft' || presetId === 'glow_fx' ? 0.22 : 0.16)
          );
          const samples: Array<{ x: number; y: number; t: number; ang: number }> = [];
          const totalSegs = Math.max(1, pts.length - 1);
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i];
            const b = pts[i + 1];
            const dist = Math.hypot(b.x - a.x, b.y - a.y);
            const ang = Math.atan2(b.y - a.y, b.x - a.x);
            const steps = Math.max(1, Math.ceil(dist / step));
            for (let s = 0; s < steps; s++) {
              const frac = s / steps;
              samples.push({
                x: a.x + (b.x - a.x) * frac,
                y: a.y + (b.y - a.y) * frac,
                t: (i + frac) / totalSegs,
                ang,
              });
            }
          }
          samples.push({ x: pLast.x, y: pLast.y, t: 1, ang: samples[samples.length - 1]?.ang ?? 0 });

          if (presetId === 'ink_pen') {
            for (let i = 1; i < samples.length; i++) {
              const prev = samples[i - 1];
              const cur = samples[i];
              const taper = Math.sin(Math.min(1, Math.max(0.05, cur.t)) * Math.PI);
              const w = Math.max(1, size * (0.24 + 0.92 * Math.pow(taper, 0.5)));
              targetCtx.lineWidth = w;
              targetCtx.beginPath();
              targetCtx.moveTo(prev.x, prev.y);
              targetCtx.lineTo(cur.x, cur.y);
              targetCtx.stroke();
            }
            return;
          }

          if (presetId === 'airbrush_soft' || presetId === 'glow_fx' || presetId === 'smudge') {
            if (presetId === 'glow_fx' && !preserveComposite) {
              targetCtx.globalCompositeOperation = 'lighter';
            }
            const r = Math.max(2, size * (presetId === 'glow_fx' ? 1.2 : 0.96));
            const baseAlpha = targetCtx.globalAlpha;
            for (const sp of samples) {
              const grad = targetCtx.createRadialGradient(sp.x, sp.y, r * 0.06, sp.x, sp.y, r);
              grad.addColorStop(0, strokeColor);
              grad.addColorStop(1, 'rgba(0,0,0,0)');
              targetCtx.fillStyle = grad;
              targetCtx.globalAlpha = baseAlpha * (presetId === 'glow_fx' ? 0.34 : 0.26);
              targetCtx.beginPath();
              targetCtx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
              targetCtx.fill();
            }
            return;
          }

          if (presetId === 'watercolor_wet') {
            const baseAlpha = targetCtx.globalAlpha;
            targetCtx.globalAlpha = baseAlpha * 0.22;
            targetCtx.lineWidth = size * 1.32;
            targetCtx.beginPath();
            targetCtx.moveTo(p0.x, p0.y);
            for (let i = 1; i < pts.length; i++) targetCtx.lineTo(pts[i].x, pts[i].y);
            targetCtx.stroke();
            targetCtx.globalAlpha = baseAlpha * 0.42;
            targetCtx.lineWidth = Math.max(1, size * 0.74);
            targetCtx.stroke();
            return;
          }

          if (presetId === 'marker_flat') {
            const halfW = Math.max(2, size * 0.74);
            const halfH = Math.max(1.2, size * 0.22);
            targetCtx.globalAlpha *= 0.44;
            for (const sp of samples) {
              targetCtx.save();
              targetCtx.translate(sp.x, sp.y);
              targetCtx.rotate(-0.62);
              targetCtx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);
              targetCtx.restore();
            }
            return;
          }

          if (presetId === 'calligraphy_nib') {
            const halfW = Math.max(2, size * 0.72);
            const halfH = Math.max(1, size * 0.16);
            for (const sp of samples) {
              targetCtx.save();
              targetCtx.translate(sp.x, sp.y);
              targetCtx.rotate(-0.75);
              targetCtx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);
              targetCtx.restore();
            }
            return;
          }

          if (presetId === 'oil_impasto') {
            const baseAlpha = targetCtx.globalAlpha;
            const bristles = 6;
            for (let b = 0; b < bristles; b++) {
              const offsetFrac = (b / (bristles - 1) - 0.5) * size * 0.85;
              targetCtx.globalAlpha = baseAlpha * (0.45 + (b % 2) * 0.25);
              targetCtx.lineWidth = Math.max(1, size * 0.22);
              targetCtx.beginPath();
              samples.forEach((sp, sIdx) => {
                const nx = -Math.sin(sp.ang) * offsetFrac;
                const ny = Math.cos(sp.ang) * offsetFrac;
                if (sIdx === 0) targetCtx.moveTo(sp.x + nx, sp.y + ny);
                else targetCtx.lineTo(sp.x + nx, sp.y + ny);
              });
              targetCtx.stroke();
            }
            return;
          }

          if (presetId === 'scatter_stars') {
            const baseAlpha = targetCtx.globalAlpha;
            const r = Math.max(4, size * 1.35);
            for (let idx = 0; idx < samples.length; idx++) {
              const sp = samples[idx];
              for (let g = 0; g < 7; g++) {
                const h = Math.sin((idx * 29 + g * 43) * 12.9898) * 43758.5453;
                const f1 = h - Math.floor(h);
                const h2 = Math.cos((idx * 37 + g * 17) * 78.233) * 19134.123;
                const f2 = h2 - Math.floor(h2);
                const ang = f1 * Math.PI * 2;
                const rad = Math.pow(f2, 0.7) * r;
                targetCtx.globalAlpha = baseAlpha * (0.25 + f1 * 0.55);
                const dot = Math.max(1.2, size * 0.14);
                targetCtx.fillRect(sp.x + Math.cos(ang) * rad, sp.y + Math.sin(ang) * rad, dot, dot);
              }
            }
            return;
          }

          // Textured grain engines: pencil_grain, charcoal_rough, pastel_chalk
          const baseAlpha = targetCtx.globalAlpha;
          const spread = presetId === 'charcoal_rough' ? 0.72 : presetId === 'pastel_chalk' ? 0.65 : 0.5;
          const density = presetId === 'charcoal_rough' ? 7 : presetId === 'pastel_chalk' ? 6 : 4;
          const r = Math.max(1.2, size * spread);
          for (let idx = 0; idx < samples.length; idx++) {
            const sp = samples[idx];
            for (let g = 0; g < density; g++) {
              const h = Math.sin((idx * 17 + g * 31) * 12.9898) * 43758.5453;
              const frac1 = h - Math.floor(h);
              const h2 = Math.cos((idx * 23 + g * 19) * 78.233) * 19134.123;
              const frac2 = h2 - Math.floor(h2);
              const ang = frac1 * Math.PI * 2;
              const rad = Math.sqrt(frac2) * r;
              targetCtx.globalAlpha = baseAlpha * (0.28 + frac1 * 0.52);
              const grainSize = Math.max(1.1, size * (presetId === 'pastel_chalk' ? 0.24 : 0.17));
              targetCtx.fillRect(
                sp.x + Math.cos(ang) * rad,
                sp.y + Math.sin(ang) * rad,
                grainSize,
                grainSize
              );
            }
          }
        };

        for (const st of strokes) {
          if (st.points.length < 1) continue;
          octx.save();
          if (options?.includeLive && st.id.startsWith('live_') && selection) {
            applySelectionClip(octx, selection);
          }
          octx.globalAlpha = st.opacity;
          octx.lineCap = 'round';
          octx.lineJoin = 'round';
          octx.lineWidth = st.size;
          const isEraser = st.tool === 'eraser';
          const isAlphaLocked = !isEraser && Boolean(st.alphaLocked);
          const strokeColor = isEraser ? 'rgba(0,0,0,1)' : options?.tintColor || st.color;
          if (isEraser) {
            octx.globalCompositeOperation = 'destination-out';
          } else if (isAlphaLocked) {
            octx.globalCompositeOperation = 'source-atop';
          }
          octx.strokeStyle = strokeColor;
          octx.fillStyle = strokeColor;

          // Legacy saved shapes remain readable
          const p0 = st.points[0];
          const pLast = st.points[st.points.length - 1];
          if (st.tool === 'line') {
            octx.beginPath();
            octx.moveTo(p0.x, p0.y);
            octx.lineTo(pLast.x, pLast.y);
            octx.stroke();
          } else if (st.tool === 'rect') {
            octx.strokeRect(p0.x, p0.y, pLast.x - p0.x, pLast.y - p0.y);
          } else if (st.tool === 'circle') {
            const rx = Math.abs(pLast.x - p0.x) / 2;
            const ry = Math.abs(pLast.y - p0.y) / 2;
            octx.beginPath();
            octx.ellipse(
              (p0.x + pLast.x) / 2,
              (p0.y + pLast.y) / 2,
              Math.max(1, rx),
              Math.max(1, ry),
              0,
              0,
              Math.PI * 2
            );
            octx.stroke();
          } else {
            renderFreehandBrush(
              octx,
              st.points,
              strokeColor,
              st.size,
              options?.tintColor ? 'hard_round' : st.brushPreset,
              isEraser,
              isAlphaLocked
            );
          }
          octx.restore();
        }

        ctx.save();
        const groupOpacity = parentGroup ? parentGroup.opacity : 1;
        ctx.globalAlpha = layer.opacity * groupOpacity * (options?.alphaScale ?? 1);
        if (layer.blendMode && !options?.tintColor) {
          ctx.globalCompositeOperation = layer.blendMode;
        }
        ctx.drawImage(off, 0, 0);
        ctx.restore();
      }
    },
    [
      activeLayerId,
      brushFlow,
      brushOpacity,
      brushSize,
      color,
      fillLayers,
      kritaPresetId,
      livePoints,
      pixelTool,
      selection,
      symmetryMode,
      transformState,
      transformTargetIds,
    ]
  );

  const renderPixelCanvas = useCallback(
    (skipGuides = false) => {
      const canvas = canvasRef.current;
      if (!canvas || !activeProj) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.width = activeProj.width;
      canvas.height = activeProj.height;

      const isTransparentBg =
        !activeProj.bgColor || activeProj.bgColor === 'transparent' || activeProj.bgColor === 'none';
      if (isTransparentBg) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = activeProj.bgColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      // Onion Skin (Prev frame red, Next frame cyan)
      if (!skipGuides && timelineOpen && onionSkin && !animPlaying && animFrames.length > 1) {
        const osAlpha = onionOpacity / 100;
        if (activeFrameIdx > 0 && animFrames[activeFrameIdx - 1]) {
          drawLayerStack(ctx, animFrames[activeFrameIdx - 1].layers, canvas.width, canvas.height, {
            tintColor: '#EF4444',
            alphaScale: osAlpha,
          });
        }
        if (activeFrameIdx < animFrames.length - 1 && animFrames[activeFrameIdx + 1]) {
          drawLayerStack(ctx, animFrames[activeFrameIdx + 1].layers, canvas.width, canvas.height, {
            tintColor: '#06B6D4',
            alphaScale: osAlpha,
          });
        }
      }

      const effectiveLayers =
        !skipGuides && rigOpen && activeProj.rigBones && hasActiveRigPose(activeProj.rigBones)
          ? deformPixelLayersWithRig(activeProj.layers, activeProj.rigBones)
          : activeProj.layers;

      drawLayerStack(ctx, effectiveLayers, canvas.width, canvas.height, {
        includeLive: !skipGuides && pixelTool !== 'colorize',
      });

      if (skipGuides) return;

      // Colorize Mask ("Preencher Line art") guide strokes overlay
      if (pixelTool === 'colorize' || colorizeGuides.length > 0) {
        const viewScale = Math.max(0.05, pixelFit.scale * pixelZoom);
        const inv = 1 / viewScale;
        ctx.save();
        const drawGuide = (g: {
          color: string;
          isTransparent?: boolean;
          size: number;
          points: Array<{ x: number; y: number }>;
        }) => {
          if (g.points.length === 0) return;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.lineWidth = Math.max(2 * inv, g.size);
          ctx.strokeStyle = g.isTransparent ? 'rgba(148, 163, 184, 0.85)' : g.color;
          ctx.globalAlpha = 0.78;
          ctx.setLineDash(g.isTransparent ? [4 * inv, 4 * inv] : []);
          ctx.beginPath();
          if (g.points.length === 1) {
            ctx.arc(g.points[0].x, g.points[0].y, Math.max(1.5 * inv, g.size / 2), 0, Math.PI * 2);
            ctx.fillStyle = g.isTransparent ? 'rgba(148, 163, 184, 0.85)' : g.color;
            ctx.fill();
          } else {
            ctx.moveTo(g.points[0].x, g.points[0].y);
            for (let i = 1; i < g.points.length; i++) {
              ctx.lineTo(g.points[i].x, g.points[i].y);
            }
            ctx.stroke();
          }
          ctx.setLineDash([]);
        };
        for (const g of colorizeGuides) drawGuide(g);
        if (pixelTool === 'colorize' && livePoints && livePoints.length > 0) {
          drawGuide({
            color,
            isTransparent: colorizeTransparentMode,
            size: Math.max(2, brushSize),
            points: livePoints,
          });
        }
        ctx.restore();
      }

      // Active Selection or Polygonal Lasso Draft Overlay
      const activeSel = liveSelectionDraft || selection;
      if (activeSel && !(pixelTool === 'transform' && transformState)) {
        const viewScale = Math.max(0.05, pixelFit.scale * pixelZoom);
        const inv = 1 / viewScale;
        ctx.save();
        if (liveSelectionDraft && liveSelectionDraft.kind === 'polygon') {
          const pts = liveSelectionDraft.points;
          const closeR = 14 * inv;
          const snappingStart = Boolean(
            lassoHoverPt && isNearPolygonStart(pts, lassoHoverPt, closeR)
          );
          if (pts.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) {
              ctx.lineTo(pts[i].x, pts[i].y);
            }
            ctx.lineWidth = 2 * inv;
            ctx.strokeStyle = '#FFFFFF';
            ctx.stroke();
            ctx.lineWidth = 1.25 * inv;
            ctx.strokeStyle = '#3B82F6';
            ctx.stroke();
          }
          // Rubber-band segment to cursor
          if (pts.length >= 1 && lassoHoverPt) {
            const last = pts[pts.length - 1];
            const target = snappingStart ? pts[0] : lassoHoverPt;
            ctx.beginPath();
            ctx.moveTo(last.x, last.y);
            ctx.lineTo(target.x, target.y);
            ctx.lineWidth = 1.6 * inv;
            ctx.setLineDash([5 * inv, 4 * inv]);
            ctx.strokeStyle = snappingStart ? '#10B981' : '#FFFFFF';
            ctx.stroke();
            ctx.setLineDash([]);
          }
          // Vertex dots
          pts.forEach((p, idx) => {
            const isFirst = idx === 0;
            const r = (isFirst && snappingStart ? 6.5 : isFirst ? 4.8 : 3.4) * inv;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fillStyle = isFirst && snappingStart ? '#10B981' : '#FFFFFF';
            ctx.fill();
            ctx.lineWidth = 1.5 * inv;
            ctx.strokeStyle = isFirst ? '#10B981' : '#2563EB';
            ctx.stroke();
          });
        } else {
          ctx.beginPath();
          if (activeSel.kind === 'rect') {
            ctx.rect(activeSel.x, activeSel.y, activeSel.w, activeSel.h);
          } else if (activeSel.points.length >= 2) {
            ctx.moveTo(activeSel.points[0].x, activeSel.points[0].y);
            for (let i = 1; i < activeSel.points.length; i++) {
              ctx.lineTo(activeSel.points[i].x, activeSel.points[i].y);
            }
            ctx.closePath();
          }
          ctx.fillStyle = 'rgba(59, 130, 246, 0.12)';
          ctx.fill();
          ctx.lineWidth = Math.max(1.2, 1.5 * inv);
          ctx.strokeStyle = '#FFFFFF';
          ctx.setLineDash([6 * inv, 4 * inv]);
          ctx.stroke();
          ctx.strokeStyle = '#3B82F6';
          ctx.lineDashOffset = 5 * inv;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Interactive Transform Tool Overlay (Oriented Bounding Box + 8 Scale Handles + Rotate Handle)
      if (pixelTool === 'transform' && transformState) {
        const viewScale = Math.max(0.05, pixelFit.scale * pixelZoom);
        const inv = 1 / viewScale;
        const rotateOffset = 28 * inv;
        const geom = getTransformOverlayGeometry(transformState, rotateOffset);
        const { nw, ne, se, sw } = geom.corners;

        ctx.save();
        // Oriented bounding box with crisp dual-contrast stroke
        ctx.beginPath();
        ctx.moveTo(nw.x, nw.y);
        ctx.lineTo(ne.x, ne.y);
        ctx.lineTo(se.x, se.y);
        ctx.lineTo(sw.x, sw.y);
        ctx.closePath();
        ctx.lineWidth = 2.2 * inv;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.stroke();
        ctx.lineWidth = 1.25 * inv;
        ctx.strokeStyle = '#2563EB';
        ctx.stroke();

        // Subtle pivot center crosshair
        const crossR = 5 * inv;
        ctx.beginPath();
        ctx.moveTo(geom.center.x - crossR, geom.center.y);
        ctx.lineTo(geom.center.x + crossR, geom.center.y);
        ctx.moveTo(geom.center.x, geom.center.y - crossR);
        ctx.lineTo(geom.center.x, geom.center.y + crossR);
        ctx.lineWidth = 1.4 * inv;
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.85)';
        ctx.stroke();

        // Rotate stem & handle
        ctx.beginPath();
        ctx.moveTo(geom.rotateStemStart.x, geom.rotateStemStart.y);
        ctx.lineTo(geom.handles.rotate.x, geom.handles.rotate.y);
        ctx.lineWidth = 1.5 * inv;
        ctx.strokeStyle = '#2563EB';
        ctx.stroke();

        const rotR = 5.5 * inv;
        ctx.beginPath();
        ctx.arc(geom.handles.rotate.x, geom.handles.rotate.y, rotR, 0, Math.PI * 2);
        ctx.fillStyle = hoveredTransformHandle === 'rotate' ? '#2563EB' : '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 1.6 * inv;
        ctx.strokeStyle = '#2563EB';
        ctx.stroke();

        // 8 square resize handles
        const hSize = 8.5 * inv;
        const halfH = hSize / 2;
        const boxHandles: Array<Exclude<TransformHandleId, 'move' | 'rotate'>> = [
          'nw',
          'n',
          'ne',
          'e',
          'se',
          's',
          'sw',
          'w',
        ];
        for (const hid of boxHandles) {
          const hp = geom.handles[hid];
          const isHot = hoveredTransformHandle === hid;
          ctx.fillStyle = isHot ? '#2563EB' : '#FFFFFF';
          ctx.strokeStyle = '#2563EB';
          ctx.lineWidth = 1.5 * inv;
          ctx.fillRect(hp.x - halfH, hp.y - halfH, hSize, hSize);
          ctx.strokeRect(hp.x - halfH, hp.y - halfH, hSize, hSize);
        }
        ctx.restore();
      }

      if (assistantMode !== 'none') {
        ctx.save();
        ctx.strokeStyle = 'rgba(14, 165, 233, 0.42)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([5, 5]);
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        if (assistantMode === 'persp1') {
          for (let a = 0; a < 16; a++) {
            const ang = (a / 16) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(
              cx + Math.cos(ang) * canvas.width * 1.2,
              cy + Math.sin(ang) * canvas.height * 1.2
            );
            ctx.stroke();
          }
        } else if (assistantMode === 'persp2') {
          ctx.beginPath();
          ctx.moveTo(0, cy);
          ctx.lineTo(canvas.width, cy);
          ctx.stroke();
          for (const vx of [canvas.width * 0.06, canvas.width * 0.94]) {
            for (let i = -5; i <= 5; i++) {
              ctx.beginPath();
              ctx.moveTo(vx, cy);
              ctx.lineTo(
                vx === canvas.width * 0.06 ? canvas.width : 0,
                cy + i * (canvas.height * 0.14)
              );
              ctx.stroke();
            }
          }
        } else if (assistantMode === 'parallel') {
          const step = Math.max(36, Math.round(canvas.height / 14));
          for (let y = step; y < canvas.height; y += step) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
          }
        } else if (assistantMode === 'ellipse') {
          for (const f of [0.18, 0.34, 0.46]) {
            ctx.beginPath();
            ctx.ellipse(cx, cy, canvas.width * f, canvas.height * f * 0.72, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      if (symmetryMode !== 'none') {
        ctx.save();
        ctx.strokeStyle = 'rgba(59,130,246,0.52)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 1.75;
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        if (symmetryMode === 'mirrorX' || symmetryMode === 'mirrorXY') {
          ctx.beginPath();
          ctx.moveTo(cx, 0);
          ctx.lineTo(cx, canvas.height);
          ctx.stroke();
        }
        if (symmetryMode === 'mirrorXY') {
          ctx.beginPath();
          ctx.moveTo(0, cy);
          ctx.lineTo(canvas.width, cy);
          ctx.stroke();
        }
        if (symmetryMode === 'radial6') {
          for (let k = 0; k < 6; k++) {
            const ang = (k / 6) * Math.PI;
            ctx.beginPath();
            ctx.moveTo(cx - Math.cos(ang) * canvas.width, cy - Math.sin(ang) * canvas.height);
            ctx.lineTo(cx + Math.cos(ang) * canvas.width, cy + Math.sin(ang) * canvas.height);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    },
    [
      activeFrameIdx,
      activeProj,
      animFrames,
      animPlaying,
      assistantMode,
      brushSize,
      color,
      colorizeGuides,
      colorizeTransparentMode,
      drawLayerStack,
      hoveredTransformHandle,
      lassoHoverPt,
      livePoints,
      liveSelectionDraft,
      onionOpacity,
      onionSkin,
      pixelFit.scale,
      pixelTool,
      pixelZoom,
      rigOpen,
      selection,
      symmetryMode,
      timelineOpen,
      transformState,
    ]
  );

  const applyColorizeMaskFill = useCallback(async () => {
    if (!activeProj || colorizeGuides.length === 0) {
      onNotify('Pinte ao menos um traço de cor guia antes de aplicar.');
      return;
    }
    const { width, height } = activeProj;
    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const octx = off.getContext('2d');
    if (!octx) return;

    const existingColorizeLayer = activeProj.layers.find((l) => l.name === 'Cor (Line Art)');
    const lineArtLayers = activeProj.layers.filter((l) => l.id !== existingColorizeLayer?.id);
    drawLayerStack(octx, lineArtLayers, width, height, { includeLive: false });
    const lineImg = octx.getImageData(0, 0, width, height);

    // Detect if the rendered line art is an opaque raster (e.g. imported JPG/PNG with white bg)
    const sampleCornerAlpha =
      (lineImg.data[3] +
        lineImg.data[(width - 1) * 4 + 3] +
        lineImg.data[(height - 1) * width * 4 + 3] +
        lineImg.data[(width * height - 1) * 4 + 3]) /
      4;
    const opaqueBackground = sampleCornerAlpha > 200;

    const filledRgba = computeColorizeMaskFill({
      width,
      height,
      lineArtData: lineImg.data,
      guideStrokes: colorizeGuides,
      gapClosePx: colorizeGapClose,
      opaqueBackground,
    });
    const outImgData = new ImageData(new Uint8ClampedArray(filledRgba), width, height);

    // Persist fill as PNG raster blob on a dedicated layer below line art
    const fillCanvas = document.createElement('canvas');
    fillCanvas.width = width;
    fillCanvas.height = height;
    const fctx = fillCanvas.getContext('2d');
    if (!fctx) return;
    fctx.putImageData(outImgData, 0, 0);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      fillCanvas.toBlob((b) => resolve(b), 'image/png')
    );

    const targetLayerId = existingColorizeLayer?.id ?? generateId('lyr');
    let rasterBlobId: string | undefined;
    if (pngBlob) {
      rasterBlobId = `pxr_col_${activeProj.id}_${Date.now().toString(36)}`;
      try {
        await saveBlob(rasterBlobId, pngBlob, {
          name: `${activeProj.name}_colorize.png`,
          type: 'image/png',
        });
      } catch {
        rasterBlobId = undefined;
      }
    }

    setHistory((h) => [...h.slice(-24), structuredClone(activeProj.layers)]);
    setFuture([]);
    setFillLayers((prev) => ({ ...prev, [targetLayerId]: outImgData }));

    onUpdatePaintProject(activeProj.id, (p) => {
      const hasExisting = p.layers.some((l) => l.id === targetLayerId);
      if (hasExisting) {
        return {
          ...p,
          layers: p.layers.map((l) =>
            l.id === targetLayerId ? { ...l, visible: true, rasterBlobId } : l
          ),
          updatedAt: new Date().toISOString(),
        };
      }
      const colorLayer: VisualPaintLayer = {
        id: targetLayerId,
        name: 'Cor (Line Art)',
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'source-over',
        rasterBlobId,
        strokes: [],
      };
      // Insert below the line-art layers (index 0 renders underneath subsequent layers)
      return {
        ...p,
        layers: [colorLayer, ...p.layers],
        updatedAt: new Date().toISOString(),
      };
    });

    onNotify('Preenchimento de Line art aplicado abaixo do traço!');
  }, [activeProj, colorizeGapClose, colorizeGuides, drawLayerStack, onNotify, onUpdatePaintProject]);

  const handleUpdateRigBones = useCallback(
    (nextBones: ArtRigBone[]) => {
      if (!activeProj) return;
      onUpdatePaintProject(activeProj.id, (p) => ({
        ...p,
        rigBones: nextBones,
        updatedAt: new Date().toISOString(),
      }));
    },
    [activeProj, onUpdatePaintProject]
  );

  const togglePixelRig = useCallback(() => {
    if (!activeProj) return;
    setRigOpen((prev) => {
      const next = !prev;
      const existing = activeProj.rigBones ?? [];
      if (next && existing.length === 0) {
        const preset = createHumanoidRigBones(activeProj.width, activeProj.height);
        handleUpdateRigBones(preset);
        setSelectedBoneId(preset[0]?.id ?? null);
      } else if (next && !selectedBoneId && existing.length > 0) {
        setSelectedBoneId(existing[0].id);
      }
      return next;
    });
  }, [activeProj, handleUpdateRigBones, selectedBoneId]);

  const handleBakePixelRig = useCallback(() => {
    if (!activeProj || !activeProj.rigBones || !hasActiveRigPose(activeProj.rigBones)) return;
    const bonesSnapshot = activeProj.rigBones;
    setHistory((h) => [...h.slice(-24), structuredClone(activeProj.layers)]);
    setFuture([]);
    onUpdatePaintProject(activeProj.id, (p) => ({
      ...p,
      layers: deformPixelLayersWithRig(p.layers, bonesSnapshot),
      rigBones: bakeArtRigRestPositions(bonesSnapshot),
      updatedAt: new Date().toISOString(),
    }));
    onNotify('Pose do Rig aplicada definitivamente no desenho!');
  }, [activeProj, onNotify, onUpdatePaintProject]);

  useEffect(() => {
    if (mode === 'pixel') renderPixelCanvas();
  }, [mode, renderPixelCanvas]);

  const toCanvasPt = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * canvas.width),
      y: Math.round(((e.clientY - rect.top) / rect.height) * canvas.height),
    };
  };

  const toCanvasPtFloat = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const pushHistory = () => {
    if (!activeProj) return;
    setHistory((h) => [...h.slice(-24), structuredClone(activeProj.layers)]);
    setFuture([]);
  };

  const undo = () => {
    if (!activeProj || history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [structuredClone(activeProj.layers), ...f.slice(0, 24)]);
    onUpdatePaintProject(activeProj.id, (p) => ({ ...p, layers: prev }));
  };

  const redo = () => {
    if (!activeProj || future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-24), structuredClone(activeProj.layers)]);
    onUpdatePaintProject(activeProj.id, (p) => ({ ...p, layers: next }));
  };

  const handleCanvasPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!activeProj) return;
    if (isPanActive || e.button === 1) {
      e.preventDefault();
      pixelPanDragRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        origPan: { ...pixelPan },
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const pt = toCanvasPt(e);

    // Transform Tool: hit-test handles or interior to move/scale/rotate
    if (pixelTool === 'transform') {
      if (!transformState) return;
      const ptFloat = toCanvasPtFloat(e);
      const viewScale = Math.max(0.05, pixelFit.scale * pixelZoom);
      const hit = hitTestTransformHandle(ptFloat, transformState, 14 / viewScale, 28 / viewScale);
      if (hit) {
        transformDragRef.current = {
          handle: hit,
          startPointer: ptFloat,
          startState: { ...transformState },
        };
        setHoveredTransformHandle(hit);
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }

    // Selection Tools: Polygonal Lasso & Magic Wand
    if (pixelTool === 'lasso') {
      const viewScale = Math.max(0.05, pixelFit.scale * pixelZoom);
      const closeR = 14 / viewScale;
      if (liveSelectionDraft && liveSelectionDraft.kind === 'polygon') {
        const res = stepPolygonalLasso(liveSelectionDraft.points, pt, closeR);
        if (res.closed) {
          setSelection({ kind: 'polygon', points: res.points });
          setLiveSelectionDraft(null);
          setLassoHoverPt(null);
        } else {
          setLiveSelectionDraft({ kind: 'polygon', points: res.points });
          setLassoHoverPt(pt);
        }
      } else {
        setSelection(null);
        setLiveSelectionDraft({ kind: 'polygon', points: [pt] });
        setLassoHoverPt(pt);
      }
      return;
    }
    if (pixelTool === 'wand') {
      const canvas = canvasRef.current;
      if (!canvas) return;
      renderPixelCanvas(true);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { data, width, height } = imgData;
      const sx = Math.max(0, Math.min(width - 1, pt.x));
      const sy = Math.max(0, Math.min(height - 1, pt.y));
      const sIdx = (sy * width + sx) * 4;
      const sr = data[sIdx];
      const sg = data[sIdx + 1];
      const sb = data[sIdx + 2];
      const visited = new Uint8Array(width * height);
      const stack = [sx, sy];
      let minX = sx;
      let maxX = sx;
      let minY = sy;
      let maxY = sy;
      const tol = 34;
      while (stack.length > 0) {
        const cy = stack.pop()!;
        const cx = stack.pop()!;
        if (cx < 0 || cy < 0 || cx >= width || cy >= height) continue;
        const pos = cy * width + cx;
        if (visited[pos]) continue;
        const i = pos * 4;
        if (
          Math.abs(data[i] - sr) <= tol &&
          Math.abs(data[i + 1] - sg) <= tol &&
          Math.abs(data[i + 2] - sb) <= tol
        ) {
          visited[pos] = 1;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          stack.push(cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1);
        }
      }
      setSelection({
        kind: 'rect',
        x: minX,
        y: minY,
        w: Math.max(4, maxX - minX + 1),
        h: Math.max(4, maxY - minY + 1),
      });
      renderPixelCanvas(false);
      onNotify('Área selecionada pela Varinha Mágica.');
      return;
    }

    const curLayer = activeProj.layers.find((l) => l.id === activeLayerId);
    if (!curLayer || curLayer.isGroup || curLayer.locked) {
      onNotify('Selecione uma camada desbloqueada para pintar.');
      return;
    }

    if (pixelTool === 'pipette' || e.altKey) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const px = ctx.getImageData(
        Math.max(0, Math.min(canvas.width - 1, pt.x)),
        Math.max(0, Math.min(canvas.height - 1, pt.y)),
        1,
        1
      ).data;
      const hex = `#${((1 << 24) + (px[0] << 16) + (px[1] << 8) + px[2]).toString(16).slice(1).toUpperCase()}`;
      selectColorWithHistory(hex);
      onNotify(`Cor capturada: ${hex}`);
      if (pixelTool === 'pipette') setPixelTool('brush');
      return;
    }

    if (pixelTool === 'fill') {
      const canvas = canvasRef.current;
      if (!canvas) return;
      renderPixelCanvas(true);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { data, width, height } = imgData;

      // If active layer is alpha-locked, build an alpha mask from the active layer only
      let layerAlphaData: Uint8ClampedArray | null = null;
      if (curLayer.alphaLocked) {
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = width;
        maskCanvas.height = height;
        const mctx = maskCanvas.getContext('2d');
        if (mctx) {
          drawLayerStack(mctx, [curLayer], width, height, { includeLive: false });
          layerAlphaData = mctx.getImageData(0, 0, width, height).data;
        }
      }

      const sx = Math.max(0, Math.min(width - 1, pt.x));
      const sy = Math.max(0, Math.min(height - 1, pt.y));
      const startIdx = (sy * width + sx) * 4;
      if (layerAlphaData && layerAlphaData[startIdx + 3] === 0) {
        renderPixelCanvas(false);
        return;
      }

      const sr = data[startIdx];
      const sg = data[startIdx + 1];
      const sb = data[startIdx + 2];
      const hex = color.replace('#', '');
      const tr = parseInt(hex.slice(0, 2), 16) || 0;
      const tg = parseInt(hex.slice(2, 4), 16) || 0;
      const tb = parseInt(hex.slice(4, 6), 16) || 0;
      if (Math.abs(sr - tr) < 6 && Math.abs(sg - tg) < 6 && Math.abs(sb - tb) < 6) return;

      const tolerance = 28;
      const visited = new Uint8Array(width * height);
      const stack = [sx, sy];
      const existingFill = fillLayers[activeLayerId];
      const outData = existingFill
        ? new ImageData(new Uint8ClampedArray(existingFill.data), width, height)
        : new ImageData(width, height);
      const out = outData.data;

      while (stack.length > 0) {
        const cy = stack.pop()!;
        const cx = stack.pop()!;
        if (cx < 0 || cy < 0 || cx >= width || cy >= height) continue;
        if (selection && !pointInSelection({ x: cx, y: cy }, selection)) continue;
        const pos = cy * width + cx;
        if (visited[pos]) continue;
        const i = pos * 4;
        if (layerAlphaData && layerAlphaData[i + 3] === 0) continue;
        if (
          Math.abs(data[i] - sr) <= tolerance &&
          Math.abs(data[i + 1] - sg) <= tolerance &&
          Math.abs(data[i + 2] - sb) <= tolerance
        ) {
          visited[pos] = 1;
          out[i] = tr;
          out[i + 1] = tg;
          out[i + 2] = tb;
          out[i + 3] = Math.round(brushOpacity * 255);
          stack.push(cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1);
        }
      }
      setFillLayers((prev) => ({ ...prev, [activeLayerId]: outData }));
      onNotify('Área preenchida.');
      return;
    }

    if (e.button === 2) return;
    setPopupPalette(null);
    setLivePoints([pt]);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (pixelPanDragRef.current) {
      setPixelPan({
        x: pixelPanDragRef.current.origPan.x + (e.clientX - pixelPanDragRef.current.clientX),
        y: pixelPanDragRef.current.origPan.y + (e.clientY - pixelPanDragRef.current.clientY),
      });
      return;
    }
    if (transformDragRef.current) {
      const ptFloat = toCanvasPtFloat(e);
      const drag = transformDragRef.current;
      const next = computeHandleTransformDrag({
        startState: drag.startState,
        handle: drag.handle,
        startPointer: drag.startPointer,
        currentPointer: ptFloat,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
      });
      setTransformState(next);
      return;
    }
    if (pixelTool === 'transform' && transformState) {
      const ptFloat = toCanvasPtFloat(e);
      const viewScale = Math.max(0.05, pixelFit.scale * pixelZoom);
      const hit = hitTestTransformHandle(ptFloat, transformState, 14 / viewScale, 28 / viewScale);
      if (hit !== hoveredTransformHandle) {
        setHoveredTransformHandle(hit);
      }
      return;
    }
    if (pixelTool === 'lasso' && liveSelectionDraft?.kind === 'polygon') {
      setLassoHoverPt(toCanvasPt(e));
      return;
    }
    if (!livePoints || livePoints.length === 0) return;
    const rawPt = toCanvasPt(e);
    const lastPt = livePoints[livePoints.length - 1];
    const nextPt =
      pixelTool === 'brush' && stabilizerPercent > 0
        ? stabilizePoint(lastPt, rawPt, stabilizerPercent)
        : rawPt;
    setLivePoints((prev) => (prev ? [...prev, nextPt] : [nextPt]));
  };

  const handleCanvasPointerUp = () => {
    if (pixelPanDragRef.current) {
      pixelPanDragRef.current = null;
      return;
    }
    if (transformDragRef.current) {
      transformDragRef.current = null;
      return;
    }
    if (pixelTool === 'lasso' && liveSelectionDraft?.kind === 'polygon') {
      return;
    }
    if (!activeProj || !livePoints || livePoints.length === 0) {
      setLivePoints(null);
      return;
    }
    if (pixelTool === 'colorize') {
      const guideStroke: ColorizeGuideStroke = {
        id: generateId('cgz'),
        color,
        isTransparent: colorizeTransparentMode,
        size: Math.max(2, brushSize),
        points: livePoints,
      };
      setColorizeGuides((prev) => [...prev, guideStroke]);
      setLivePoints(null);
      return;
    }

    pushHistory();
    const curLayer = activeProj.layers.find((l) => l.id === activeLayerId);
    const stTool: 'brush' | 'eraser' = pixelTool === 'eraser' ? 'eraser' : 'brush';
    const rawFinal =
      smoothingEnabled && stTool === 'brush' && livePoints.length > 2
        ? smoothStrokePoints(livePoints, 1)
        : livePoints;

    const finalPoints = selection
      ? rawFinal.filter((p) => pointInSelection(p, selection))
      : rawFinal;

    if (finalPoints.length === 0) {
      setLivePoints(null);
      return;
    }

    const effectiveOpacity = brushOpacity * (brushFlow / 100);
    const symSets = buildSymmetryPointSets(finalPoints, activeProj.width, activeProj.height, symmetryMode);
    const newStrokes = symSets.map((s) => ({
      id: generateId(`pxs${s.suffix}`),
      tool: stTool,
      brushPreset: kritaPresetId,
      color,
      size: brushSize,
      opacity: effectiveOpacity,
      alphaLocked: stTool === 'brush' ? Boolean(curLayer?.alphaLocked) : false,
      points: s.points,
    }));

    onUpdatePaintProject(activeProj.id, (p) => ({
      ...p,
      layers: p.layers.map((l) =>
        l.id === activeLayerId ? { ...l, strokes: [...l.strokes, ...newStrokes] } : l
      ),
      updatedAt: new Date().toISOString(),
    }));
    setLivePoints(null);
  };

  const compositeRiggedDomLayers = async (
    targetCtx: CanvasRenderingContext2D,
    targetW: number,
    targetH: number
  ) => {
    const root = document.querySelector('[data-rigged-layers-root="true"]');
    if (!root) return;
    const wrappers = Array.from(root.querySelectorAll<HTMLElement>('[data-rigged-layer-id]'));
    for (const wrap of wrappers) {
      const svg = wrap.querySelector('svg');
      if (!svg) continue;
      const leftPct = Number(wrap.dataset.riggedLeft ?? 50);
      const topPct = Number(wrap.dataset.riggedTop ?? 50);
      const widthPct = Number(wrap.dataset.riggedWidth ?? 50);
      const heightPct = Number(wrap.dataset.riggedHeight ?? 85);
      const opacity = Number(wrap.dataset.riggedOpacity ?? 1);

      const drawW = Math.max(1, (widthPct / 100) * targetW);
      const drawH = Math.max(1, (heightPct / 100) * targetH);
      const drawX = (leftPct / 100) * targetW - drawW / 2;
      const drawY = (topPct / 100) * targetH - drawH / 2;

      // Expand viewBox with bleed margin so wings, tails, hair and raised/posed limbs (overflow-visible) are never clipped
      const bleedX = 240;
      const bleedY = 160;
      const vbW = 320 + bleedX * 2;
      const vbH = 640 + bleedY * 2;
      const scaleX = drawW / 320;
      const scaleY = drawH / 640;
      const paddedW = vbW * scaleX;
      const paddedH = vbH * scaleY;
      const paddedX = drawX - bleedX * scaleX;
      const paddedY = drawY - bleedY * scaleY;

      try {
        const inlined = await cloneSvgWithInlinedImages(svg);
        inlined.querySelectorAll('[data-sculpt-ui="true"]').forEach((n) => n.remove());
        inlined.setAttribute('viewBox', `${-bleedX} ${-bleedY} ${vbW} ${vbH}`);
        inlined.setAttribute('width', String(Math.max(1, Math.round(paddedW))));
        inlined.setAttribute('height', String(Math.max(1, Math.round(paddedH))));
        inlined.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        const xml = new XMLSerializer().serializeToString(inlined);
        const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Falha ao desenhar personagem'));
            el.src = url;
          });
          targetCtx.save();
          targetCtx.globalAlpha = Math.max(0, Math.min(1, opacity));
          targetCtx.drawImage(img, paddedX, paddedY, paddedW, paddedH);
          targetCtx.restore();
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch {
        // skip broken layer
      }
    }
  };

  const handleExportPixelToGallery = async (downloadToo = false) => {
    const canvas = canvasRef.current;
    if (!canvas || !activeProj) return;
    renderPixelCanvas(true);

    const composite = document.createElement('canvas');
    composite.width = canvas.width;
    composite.height = canvas.height;
    const cctx = composite.getContext('2d');
    if (cctx) {
      cctx.drawImage(canvas, 0, 0);
      await compositeRiggedDomLayers(cctx, composite.width, composite.height);
    }

    let exportCanvas: HTMLCanvasElement = cctx ? composite : canvas;
    if (hasActiveStudioAdjustments(pixelStudioAdjust) && !pixelStudioAdjust.compareOriginal) {
      const rot = ((pixelStudioAdjust.rotate % 360) + 360) % 360;
      const swap = rot === 90 || rot === 270;
      const out = document.createElement('canvas');
      out.width = swap ? exportCanvas.height : exportCanvas.width;
      out.height = swap ? exportCanvas.width : exportCanvas.height;
      const octx = out.getContext('2d');
      if (octx) {
        octx.save();
        if (pixelAdjustFilterCss !== 'none') octx.filter = pixelAdjustFilterCss;
        octx.translate(out.width / 2, out.height / 2);
        if (rot !== 0) octx.rotate((rot * Math.PI) / 180);
        octx.scale(pixelStudioAdjust.flipH ? -1 : 1, pixelStudioAdjust.flipV ? -1 : 1);
        octx.drawImage(exportCanvas, -exportCanvas.width / 2, -exportCanvas.height / 2);
        octx.restore();
        if (pixelStudioAdjust.vignette > 0) {
          const rad = Math.max(out.width, out.height) * 0.72;
          const grad = octx.createRadialGradient(
            out.width / 2,
            out.height / 2,
            rad * 0.35,
            out.width / 2,
            out.height / 2,
            rad
          );
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(1, `rgba(0,0,0,${(pixelStudioAdjust.vignette / 100) * 0.82})`);
          octx.fillStyle = grad;
          octx.fillRect(0, 0, out.width, out.height);
        }
        exportCanvas = out;
      }
    }

    const blob = await new Promise<Blob | null>((res) => exportCanvas.toBlob(res, 'image/png'));
    renderPixelCanvas(false);
    if (!blob) return;
    if (downloadToo) {
      await downloadImageAsWebp(activeProj.name, exportCanvas);
      onNotify('Imagem exportada em WebP!');
      return;
    }
    await onSaveImageToGallery({
      name: `${activeProj.name}.png`,
      blob,
      mimeType: 'image/png',
      width: exportCanvas.width,
      height: exportCanvas.height,
      categories: ['Pintura Pixel'],
    });
  };

  const handleExportAnimationVideo = async (destination: 'download' | 'gallery') => {
    if (!activeProj || animFrames.length === 0 || animExportingVideo) return;
    if (typeof MediaRecorder === 'undefined') {
      onNotify('Seu navegador não suporta gravação de vídeo (MediaRecorder).');
      return;
    }

    const wasPlaying = animPlaying;
    setAnimPlaying(false);
    setAnimExportingVideo(true);

    try {
      const { captureFps, samples } = buildSinglePassVideoSamples(
        animFrames.map((fr) => fr.hold),
        animFps,
        animSmoothMode
      );

      // Phase 1: Pre-render every frame completely offscreen BEFORE starting MediaRecorder (zero flicker)
      const renderedFrames: HTMLCanvasElement[] = [];
      let posterThumbDataUrl: string | undefined;

      for (let f = 0; f < samples.length; f++) {
        const sample = samples[f];
        const layersA = animFrames[sample.idxA]?.layers ?? activeProj.layers;
        const layersB = animFrames[sample.idxB]?.layers ?? layersA;
        const renderLayers =
          animSmoothMode && sample.frac > 0 && layersA !== layersB
            ? interpolateFrameLayers(layersA, layersB, sample.frac)
            : layersA;

        const hasRigged = renderLayers.some((l) => l.visible && Boolean(l.riggedCharacter));
        if (hasRigged) {
          setSmoothRenderLayers(renderLayers);
          await new Promise<void>((res) =>
            window.requestAnimationFrame(() => window.requestAnimationFrame(() => res()))
          );
        }

        const frameCanvas = document.createElement('canvas');
        frameCanvas.width = activeProj.width;
        frameCanvas.height = activeProj.height;
        const fctx = frameCanvas.getContext('2d');
        if (!fctx) continue;

        if (activeProj.bgColor && activeProj.bgColor !== 'transparent' && activeProj.bgColor !== 'none') {
          fctx.fillStyle = activeProj.bgColor;
          fctx.fillRect(0, 0, frameCanvas.width, frameCanvas.height);
        } else {
          fctx.fillStyle = '#0B0E16';
          fctx.fillRect(0, 0, frameCanvas.width, frameCanvas.height);
        }
        drawLayerStack(fctx, renderLayers, frameCanvas.width, frameCanvas.height);
        if (hasRigged) {
          await compositeRiggedDomLayers(fctx, frameCanvas.width, frameCanvas.height);
        }

        if (f === 0) {
          const thumbCanvas = document.createElement('canvas');
          const scale = Math.min(1, 320 / Math.max(frameCanvas.width, frameCanvas.height));
          thumbCanvas.width = Math.max(1, Math.round(frameCanvas.width * scale));
          thumbCanvas.height = Math.max(1, Math.round(frameCanvas.height * scale));
          const thCtx = thumbCanvas.getContext('2d');
          if (thCtx) {
            thCtx.drawImage(frameCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
            posterThumbDataUrl = thumbCanvas.toDataURL('image/webp', 0.8);
          }
        }

        renderedFrames.push(frameCanvas);
      }

      setSmoothRenderLayers(null);
      if (renderedFrames.length === 0) {
        throw new Error('Nenhum quadro renderizado');
      }

      // Phase 2: Record pre-rendered frames ONCE synchronously at exact wall-clock timing (no flicker, single loop)
      const recCanvas = document.createElement('canvas');
      recCanvas.width = activeProj.width;
      recCanvas.height = activeProj.height;
      const rctx = recCanvas.getContext('2d');
      if (!rctx) throw new Error('Canvas indisponível');

      // Blit frame 0 before starting MediaRecorder so the first frame is never blank
      rctx.drawImage(renderedFrames[0], 0, 0);

      const preferredMimes = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4',
      ];
      const mimeType =
        preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';

      const stream = recCanvas.captureStream(captureFps);
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 4_500_000,
      });
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const stoppedPromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      recorder.start();

      await new Promise<void>((resolvePlayback) => {
        let t0: number | null = null;
        let lastIdx = 0;
        const step = (now: number) => {
          if (t0 === null) t0 = now;
          const elapsedSec = Math.max(0, (now - t0) / 1000);
          const idx = Math.max(0, Math.floor(elapsedSec * captureFps));
          if (idx >= renderedFrames.length) {
            const finalFrame = renderedFrames[renderedFrames.length - 1];
            if (finalFrame) rctx.drawImage(finalFrame, 0, 0);
            resolvePlayback();
            return;
          }
          if (idx !== lastIdx) {
            lastIdx = idx;
            const frame = renderedFrames[idx];
            if (frame) rctx.drawImage(frame, 0, 0);
          }
          window.requestAnimationFrame(step);
        };
        window.requestAnimationFrame(step);
      });

      recorder.stop();
      const videoBlob = await stoppedPromise;
      stream.getTracks().forEach((tr) => tr.stop());

      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const safeName = (activeProj.name || 'animacao').trim().replace(/[^\w\s-]/g, '') || 'animacao';

      if (destination === 'download') {
        const url = URL.createObjectURL(videoBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeName}.${ext}`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        onNotify(`Vídeo ${ext.toUpperCase()} (1 loop · ${animFrames.length} quadros) baixado!`);
      } else {
        await onSaveImageToGallery({
          name: `${safeName}.${ext}`,
          blob: videoBlob,
          mimeType,
          width: recCanvas.width,
          height: recCanvas.height,
          categories: ['Animação 2D'],
          thumbDataUrl: posterThumbDataUrl,
        });
        onNotify(`Vídeo "${safeName}.${ext}" salvo na Galeria!`);
      }
    } catch {
      onNotify('Falha ao exportar vídeo da animação.');
    } finally {
      setSmoothRenderLayers(null);
      setAnimExportingVideo(false);
      if (wasPlaying) setAnimPlaying(true);
    }
  };

  const vectorProjectAdapter: StudioProject | null = useMemo(() => {
    if (!activeProj) return null;
    const base = createStudioProject(activeProj.id, activeProj.name, '1:1');
    return {
      ...base,
      width: activeProj.width,
      height: activeProj.height,
      bgColor: activeProj.bgColor,
      activeTab: 'vector',
      vectorShapes: activeProj.vectorShapes,
    };
  }, [activeProj]);

  const handleSaveVectorToGallery = async () => {
    if (!activeProj) return;
    const svg = serializeVectorShapesToSvg(
      activeProj.vectorShapes,
      activeProj.width,
      activeProj.height,
      activeProj.bgColor
    );
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    await onSaveImageToGallery({
      name: `${activeProj.name}.svg`,
      blob,
      mimeType: 'image/svg+xml',
      width: activeProj.width,
      height: activeProj.height,
      categories: ['Vetor SVG'],
    });
  };

  const applyParsedSvgToVector = useCallback(
    (title: string, svgText: string) => {
      if (!activeProj) return;
      const parsed = parseSvgToVectorShapes(svgText, {
        width: activeProj.width || 1080,
        height: activeProj.height || 1080,
        fitRatio: 0.88,
      });
      const cleanName = title.replace(/\.svg$/i, '') || activeProj.name;
      if (parsed.shapes.length === 0) {
        onNotify('Nenhuma forma vetorial compatível encontrada no SVG.');
        return;
      }
      onUpdatePaintProject(activeProj.id, (p) => ({
        ...p,
        name: cleanName,
        mode: 'vector',
        width: parsed.width,
        height: parsed.height,
        bgColor: parsed.bgColor,
        vectorShapes: parsed.shapes,
        updatedAt: new Date().toISOString(),
      }));
      setMode('vector');
      onNotify(`SVG "${title}" carregado no Vetor (${parsed.shapes.length} forma(s)).`);
    },
    [activeProj, onNotify, onUpdatePaintProject]
  );

  const handleVectorOpenSvgFile = async (file: File) => {
    const text = await file.text();
    applyParsedSvgToVector(file.name, text);
    setVecToolsOpen(false);
  };

  const handleVectorOpenGalleryItem = useCallback(
    async (item: GalleryMediaItem) => {
      const blob = await getBlob(item.blobId);
      if (!blob) {
        onNotify('Não foi possível ler o arquivo SVG da Galeria.');
        return;
      }
      const text = await blob.text();
      applyParsedSvgToVector(item.name, text);
      setVecGalleryPickerOpen(false);
      setVecToolsOpen(false);
    },
    [applyParsedSvgToVector, onNotify]
  );

  const handleImportRasterToPixel = useCallback(
    async (blob: Blob, title: string) => {
      if (!activeProj) return;
      const url = URL.createObjectURL(blob);
      try {
        const img = await new Promise<HTMLImageElement>((res, rej) => {
          const el = new Image();
          el.onload = () => res(el);
          el.onerror = rej;
          el.src = url;
        });
        const targetLayer =
          activeProj.layers.find((l) => l.id === activeLayerId && !l.isGroup) ||
          activeProj.layers.find((l) => !l.isGroup);
        if (!targetLayer) return;
        const off = document.createElement('canvas');
        off.width = activeProj.width;
        off.height = activeProj.height;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        const existing = fillLayers[targetLayer.id];
        if (existing && existing.width === activeProj.width && existing.height === activeProj.height) {
          ctx.putImageData(existing, 0, 0);
        }
        const scale = Math.min(
          activeProj.width / Math.max(1, img.naturalWidth),
          activeProj.height / Math.max(1, img.naturalHeight)
        );
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        const dx = (activeProj.width - dw) / 2;
        const dy = (activeProj.height - dh) / 2;
        ctx.drawImage(img, dx, dy, dw, dh);
        const nextData = ctx.getImageData(0, 0, activeProj.width, activeProj.height);
        const rasterBlobId = `pxr_${activeProj.id}_${targetLayer.id}_${Date.now().toString(36)}`;
        const pngBlob = await new Promise<Blob | null>((res) => off.toBlob(res, 'image/png'));
        if (pngBlob) {
          try {
            await saveBlob(rasterBlobId, pngBlob, { name: `${title}.png`, type: 'image/png' });
            hydratedRasterKeyRef.current[targetLayer.id] = rasterBlobId;
            setHistory((h) => [...h.slice(-24), structuredClone(activeProj.layers)]);
            setFuture([]);
            onUpdatePaintProject(activeProj.id, (p) => ({
              ...p,
              layers: p.layers.map((l) =>
                l.id === targetLayer.id ? { ...l, rasterBlobId } : l
              ),
              updatedAt: new Date().toISOString(),
            }));
          } catch {
            // Fall back to in-memory ImageData if storage is unavailable
          }
        }
        setFillLayers((prev) => ({ ...prev, [targetLayer.id]: nextData }));
        setMode('pixel');
        setPixelInspectorTab('adjustments');
        onNotify(`"${title}" carregado no estúdio Pixel!`);
      } catch {
        onNotify('Não foi possível importar esta imagem.');
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [activeLayerId, activeProj, fillLayers, onNotify, onUpdatePaintProject]
  );

  useEffect(() => {
    if (!initialVectorGalleryItem) return;
    void handleVectorOpenGalleryItem(initialVectorGalleryItem).finally(() => {
      onConsumedVectorGalleryItem?.();
    });
  }, [initialVectorGalleryItem, handleVectorOpenGalleryItem, onConsumedVectorGalleryItem]);

  useEffect(() => {
    if (!initialPixelGalleryItem) return;
    void (async () => {
      const blob = await getBlob(initialPixelGalleryItem.blobId);
      if (blob) {
        await handleImportRasterToPixel(blob, initialPixelGalleryItem.name);
      } else {
        onNotify('Não foi possível abrir a imagem da Galeria.');
      }
    })().finally(() => {
      onConsumedPixelGalleryItem?.();
    });
  }, [initialPixelGalleryItem, handleImportRasterToPixel, onConsumedPixelGalleryItem, onNotify]);

  useEffect(() => {
    if (mode !== 'vector') setVecToolsOpen(false);
  }, [mode]);

  useEffect(() => {
    if (!vecToolsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVecToolsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [vecToolsOpen]);

  const handleVectorMultiFormatExport = async (fmtOverride?: typeof vecExportFmt) => {
    if (!activeProj) return;
    const activeFmt = fmtOverride ?? vecExportFmt;
    const baseName = (activeProj.name || 'vetor-odira').replace(/\.[^.]+$/, '');
    const svg = serializeVectorShapesToSvg(
      activeProj.vectorShapes,
      activeProj.width,
      activeProj.height,
      activeProj.bgColor
    );

    if (activeFmt === 'svg') {
      triggerBlobDownload(`${baseName}.svg`, new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      onNotify('Vetor exportado em SVG.');
      return;
    }
    if (activeFmt === 'json') {
      const blob = new Blob(
        [
          JSON.stringify(
            {
              project: activeProj,
              adjustments: {
                vecAdjContrast,
                vecAdjHue,
                vecAdjSaturate,
                vecAdjSepia,
                vecLayerShadow,
                vecLayerStroke,
              },
            },
            null,
            2
          ),
        ],
        { type: 'application/json' }
      );
      triggerBlobDownload(`${baseName}.json`, blob);
      onNotify('Projeto vetorial exportado em JSON.');
      return;
    }
    if (activeFmt === 'pdf') {
      window.print();
      onNotify('Janela de impressão/PDF aberta.');
      return;
    }

    // Rasterize SVG -> Canvas applying non-destructive filters & border
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const el = new Image();
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = url;
      });
      const out = document.createElement('canvas');
      out.width = Math.max(1, activeProj.width);
      out.height = Math.max(1, activeProj.height);
      const ctx = out.getContext('2d');
      if (!ctx) return;
      ctx.filter = vecFilterCss;
      ctx.drawImage(img, 0, 0, out.width, out.height);
      if (vecLayerStroke > 0) {
        ctx.filter = 'none';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = vecLayerStroke * 2;
        ctx.strokeRect(0, 0, out.width, out.height);
      }
      const mime = activeFmt === 'jpeg' ? 'image/jpeg' : activeFmt === 'webp' ? 'image/webp' : 'image/png';
      const blob = await new Promise<Blob | null>((r) => out.toBlob(r, mime, 0.92));
      if (blob) {
        triggerBlobDownload(`${baseName}.${activeFmt}`, blob);
        onNotify(`Vetor exportado em ${activeFmt.toUpperCase()}.`);
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const layerGroups = useMemo(
    () => (activeProj?.layers || []).filter((l) => l.isGroup),
    [activeProj?.layers]
  );

  const addNewPaintLayer = () => {
    if (!activeProj) return;
    const nl: VisualPaintLayer = {
      id: generateId('lyr'),
      name: `Camada ${activeProj.layers.filter((l) => !l.isGroup).length + 1}`,
      visible: true,
      opacity: 1,
      blendMode: 'source-over',
      strokes: [],
    };
    onUpdatePaintProject(activeProj.id, (p) => ({
      ...p,
      layers: [nl, ...p.layers],
    }));
    setActiveLayerId(nl.id);
  };

  const addNewLayerGroup = () => {
    if (!activeProj) return;
    const grp: VisualPaintLayer = {
      id: generateId('grp'),
      name: `Grupo ${layerGroups.length + 1}`,
      visible: true,
      opacity: 1,
      blendMode: 'source-over',
      strokes: [],
      isGroup: true,
      collapsed: false,
    };
    onUpdatePaintProject(activeProj.id, (p) => ({
      ...p,
      layers: [grp, ...p.layers],
    }));
  };

  const duplicateActiveLayer = () => {
    if (!activeProj) return;
    const target = activeProj.layers.find((l) => l.id === activeLayerId && !l.isGroup);
    if (!target) return;
    const copy: VisualPaintLayer = {
      ...structuredClone(target),
      id: generateId('lyr'),
      name: `${target.name} (cópia)`,
    };
    const idx = activeProj.layers.findIndex((l) => l.id === target.id);
    onUpdatePaintProject(activeProj.id, (p) => {
      const next = [...p.layers];
      next.splice(Math.max(0, idx), 0, copy);
      return { ...p, layers: next };
    });
    setActiveLayerId(copy.id);
  };

  const stepActiveLayer = (delta: -1 | 1) => {
    if (!activeProj) return;
    const drawables = activeProj.layers.filter((l) => !l.isGroup);
    if (drawables.length <= 1) return;
    const idx = drawables.findIndex((l) => l.id === activeLayerId);
    const nextIdx = Math.max(0, Math.min(drawables.length - 1, (idx < 0 ? 0 : idx) + delta));
    setActiveLayerId(drawables[nextIdx].id);
  };

  const setZoomTo100 = () => {
    const targetZoom = Math.max(0.2, Math.min(6, +(1 / Math.max(0.1, pixelFit.scale)).toFixed(3)));
    setPixelZoom(targetZoom);
    setPixelPan({ x: 0, y: 0 });
  };

  // Authentic Krita keyboard shortcuts in Pixel mode (fresh ref avoids stale closures)
  const kritaHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  kritaHandlerRef.current = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (e.code === 'Space' && !e.repeat) {
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      e.preventDefault();
      setSpaceDown(true);
      return;
    }

    if (pixelTool === 'transform') {
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'Enter' && transformState) {
        e.preventDefault();
        commitTransform('brush');
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelTransform('brush');
        return;
      }
      if (
        transformState &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        setTransformState((prev) => (prev ? { ...prev, tx: prev.tx + dx, ty: prev.ty + dy } : prev));
        return;
      }
    }

    if (liveSelectionDraft && liveSelectionDraft.kind === 'polygon') {
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'Enter' && liveSelectionDraft.points.length >= 3) {
        e.preventDefault();
        setSelection(liveSelectionDraft);
        setLiveSelectionDraft(null);
        setLassoHoverPt(null);
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        const nextPts = popPolygonalLassoVertex(liveSelectionDraft.points);
        if (nextPts.length === 0) {
          setLiveSelectionDraft(null);
          setLassoHoverPt(null);
        } else {
          setLiveSelectionDraft({ kind: 'polygon', points: nextPts });
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setLiveSelectionDraft(null);
        setLassoHoverPt(null);
        return;
      }
    }

    const action = resolveKritaPixelShortcut({
      key: e.key,
      code: e.code,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      repeat: e.repeat,
      targetTagName: target?.tagName,
      targetIsContentEditable: target?.isContentEditable,
    });
    if (!action) return;

    if (action.type === 'clearSelection' && !selection) return;
    if (action.type === 'deselect' && !selection && !popupPalette) return;

    e.preventDefault();

    switch (action.type) {
      case 'tool':
        selectPixelTool(action.tool);
        break;
      case 'toggleEraser':
        selectPixelTool(pixelTool === 'eraser' ? 'brush' : 'eraser');
        break;
      case 'brushSize':
        setBrushSize((s) => stepBrushSize(s, action.direction));
        break;
      case 'brushOpacity':
        setBrushOpacity((op) => stepBrushOpacity(op, action.delta));
        break;
      case 'colorValue':
        selectColorWithHistory(adjustHexLightness(color, action.delta));
        break;
      case 'swapColor': {
        const prevPrimary = color;
        selectColorWithHistory(secondaryColor);
        setSecondaryColor(prevPrimary);
        break;
      }
      case 'resetColor':
        selectColorWithHistory('#000000');
        setSecondaryColor('#FFFFFF');
        break;
      case 'prevPreset':
        selectBrushPreset(prevPresetIdRef.current);
        break;
      case 'cycleSymmetry':
        setSymmetryMode((v) =>
          v === 'none'
            ? 'mirrorX'
            : v === 'mirrorX'
            ? 'mirrorXY'
            : v === 'mirrorXY'
            ? 'radial6'
            : 'none'
        );
        break;
      case 'cycleAssistant':
        setAssistantMode((v) =>
          v === 'none'
            ? 'persp1'
            : v === 'persp1'
            ? 'persp2'
            : v === 'persp2'
            ? 'parallel'
            : v === 'parallel'
            ? 'ellipse'
            : 'none'
        );
        break;
      case 'toggleTimeline':
        setTimelineOpen((v) => !v);
        break;
      case 'toggleRef':
        setRefSpawnSignal((n) => n + 1);
        break;
      case 'undo':
        undo();
        break;
      case 'redo':
        redo();
        break;
      case 'zoom':
        if (action.mode === 'in') setPixelZoom((z) => Math.min(6, +(z * 1.15).toFixed(2)));
        else if (action.mode === 'out') setPixelZoom((z) => Math.max(0.2, +(z / 1.15).toFixed(2)));
        else if (action.mode === '100') setZoomTo100();
        else resetPixelViewport();
        break;
      case 'deselect':
        setSelection(null);
        setPopupPalette(null);
        break;
      case 'clearSelection':
        clearInsideSelection();
        break;
      case 'newLayer':
        addNewPaintLayer();
        break;
      case 'newGroup':
        addNewLayerGroup();
        break;
      case 'duplicateLayer':
        duplicateActiveLayer();
        break;
      case 'stepLayer':
        stepActiveLayer(action.delta);
        break;
      case 'stepFrame':
        if (animFrames.length > 1) {
          switchToFrame(Math.max(0, Math.min(animFrames.length - 1, activeFrameIdx + action.delta)));
        }
        break;
    }
  };

  useEffect(() => {
    if (mode !== 'pixel') return;
    const onKeyDown = (e: KeyboardEvent) => kritaHandlerRef.current(e);
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [mode]);

  return (
    <div className="h-full flex flex-col overflow-hidden bg-transparent">
      {/* Unified Mode & Project Bar */}
      <div
        data-testid="visual-new-topbar"
        className="px-2 sm:px-3.5 py-1.5 sm:py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex flex-nowrap sm:flex-wrap items-center justify-between gap-1.5 sm:gap-2 shrink-0"
      >
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Mobile: Single always-selected icon button that toggles Pixel <-> Vetor */}
          <AccessibleTooltip
            content={`Modo: ${mode === 'pixel' ? 'Pixel' : 'Vetor'} — toque para alternar`}
            side="bottom"
          >
            <button
              type="button"
              data-testid="mobile-mode-toggle"
              onClick={() => setMode((prev) => (prev === 'pixel' ? 'vector' : 'pixel'))}
              aria-label={`Alternar modo de desenho (atual: ${mode === 'pixel' ? 'Pixel' : 'Vetor'})`}
              aria-pressed={true}
              className={`sm:hidden w-8 h-8 inline-flex items-center justify-center rounded-lg border transition cursor-pointer shrink-0 ${
                mode === 'pixel'
                  ? 'bg-[#EF4444]/18 text-[#EF4444] border-[#EF4444]/45'
                  : 'bg-[#10B981]/18 text-[#10B981] border-[#10B981]/45'
              }`}
            >
              {mode === 'pixel' ? <Brush className="w-4 h-4" /> : <PenTool className="w-4 h-4" />}
            </button>
          </AccessibleTooltip>

          {/* Desktop / Tablet: Full segmented mode switcher (Pixel | Vetor) */}
          <div className="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]">
            <AccessibleTooltip content="Pintura digital, Colorize Mask e animação quadro a quadro" side="bottom">
              <button
                type="button"
                onClick={() => setMode('pixel')}
                aria-label="Quadro em Pixel"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mode === 'pixel'
                    ? 'bg-[#EF4444]/18 text-[#EF4444] border border-[#EF4444]/40'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] border border-transparent'
                }`}
              >
                <Brush className="w-3.5 h-3.5" />
                <span className="cg-legend">Pixel</span>
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Desenho vetorial preciso em SVG" side="bottom">
              <button
                type="button"
                onClick={() => setMode('vector')}
                aria-label="Quadro em Vetor"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mode === 'vector'
                    ? 'bg-[#10B981]/18 text-[#10B981] border border-[#10B981]/40'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] border border-transparent'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span className="cg-legend">Vetor</span>
              </button>
            </AccessibleTooltip>
          </div>

          {/* Mobile only: Undo / Redo moved from bottom toolbar to top bar (Pixel & Vetor) */}
          {(mode === 'pixel' || mode === 'vector') && activeProj && (
            <div className="md:hidden flex items-center gap-0.5 pl-1 ml-0.5 border-l border-[var(--cg-border)] shrink-0">
              <button
                type="button"
                data-testid="mobile-undo-btn"
                disabled={mode === 'pixel' ? history.length === 0 : !vectorHistoryCtrl?.canUndo}
                onClick={() => {
                  if (mode === 'pixel') undo();
                  else vectorHistoryCtrl?.undo();
                }}
                aria-label="Desfazer"
                title="Desfazer"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-35 transition cursor-pointer shrink-0"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="mobile-redo-btn"
                disabled={mode === 'pixel' ? future.length === 0 : !vectorHistoryCtrl?.canRedo}
                onClick={() => {
                  if (mode === 'pixel') redo();
                  else vectorHistoryCtrl?.redo();
                }}
                aria-label="Refazer"
                title="Refazer"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-35 transition cursor-pointer shrink-0"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {activeProj && (
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            {/* Mobile: Compact canvas-icon select trigger */}
            <label
              data-testid="mobile-canvas-select-wrap"
              title={`Tela: ${activeProj.name} (${activeProj.width}×${activeProj.height})`}
              className="sm:hidden relative inline-flex items-center gap-0.5 px-2 h-8 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer shrink-0"
            >
              <Frame className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] shrink-0" />
              <ChevronDown className="w-3 h-3 text-[var(--cg-ink-muted)] shrink-0" />
              <select
                value={activeProj.id}
                onChange={(e) => onSelectPaintProject(e.target.value)}
                aria-label="Selecionar tela"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                {paintProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.width}×{p.height})
                  </option>
                ))}
              </select>
            </label>

            {/* Desktop / Tablet: Full project select */}
            <select
              value={activeProj.id}
              onChange={(e) => onSelectPaintProject(e.target.value)}
              aria-label="Projeto de desenho"
              className="hidden sm:block px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] max-w-[210px] truncate"
            >
              {paintProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.width}×{p.height})
                </option>
              ))}
            </select>

            <AccessibleTooltip content="Criar novo quadro de arte" side="bottom">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                aria-label="Criar novo quadro"
                className="w-8 h-8 sm:w-auto sm:h-auto sm:p-1.5 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>

            {paintProjects.length > 1 && onDeletePaintProject && (
              <AccessibleTooltip
                content={confirmDeleteProj ? 'Clique novamente para confirmar exclusão' : 'Excluir tela atual'}
                side="bottom"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmDeleteProj) {
                      setConfirmDeleteProj(true);
                      return;
                    }
                    onDeletePaintProject(activeProj.id);
                    setConfirmDeleteProj(false);
                  }}
                  aria-label={confirmDeleteProj ? 'Confirmar exclusão da tela atual' : 'Excluir tela atual'}
                  className={`h-8 sm:h-auto inline-flex items-center justify-center gap-1 rounded-lg border transition cursor-pointer shrink-0 ${
                    confirmDeleteProj
                      ? 'px-2 sm:py-1 bg-rose-600 border-rose-500 text-white text-[11px] font-semibold'
                      : 'w-8 sm:w-auto sm:p-1.5 border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-rose-400 hover:border-rose-500/60'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {confirmDeleteProj && <span>Excluir?</span>}
                </button>
              </AccessibleTooltip>
            )}

            {mode === 'pixel' ? (
              <>
                <AccessibleTooltip content="Baixar imagem em WebP" side="bottom">
                  <button
                    type="button"
                    onClick={() => void handleExportPixelToGallery(true)}
                    aria-label="Baixar imagem WebP"
                    className="w-8 h-8 sm:w-auto sm:h-auto sm:p-1.5 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Salvar arte na Galeria" side="bottom">
                  <button
                    type="button"
                    onClick={() => void handleExportPixelToGallery(false)}
                    aria-label="Salvar na Galeria"
                    className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 text-xs font-medium rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white cursor-pointer shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span className="cg-legend hidden sm:inline">Salvar</span>
                  </button>
                </AccessibleTooltip>
              </>
            ) : (
              <>
                <input
                  ref={vecSvgFileRef}
                  type="file"
                  accept=".svg,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleVectorOpenSvgFile(f);
                    e.target.value = '';
                  }}
                />
                <AccessibleTooltip
                  content="Ferramentas de Edição SVG (abrir, filtros e exportação)"
                  side="bottom"
                >
                  <button
                    type="button"
                    data-testid="vector-edit-tools-btn"
                    onClick={() => setVecToolsOpen((v) => !v)}
                    aria-label="Ferramentas de edição vetorial"
                    aria-expanded={vecToolsOpen}
                    className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer shrink-0 ${
                      vecToolsOpen || vecHasFilters
                        ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                        : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="cg-legend hidden sm:inline">Edição SVG</span>
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Salvar vetor SVG na Galeria" side="bottom">
                  <button
                    type="button"
                    onClick={() => void handleSaveVectorToGallery()}
                    aria-label="Salvar SVG na Galeria"
                    className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 text-xs font-medium rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white cursor-pointer shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span className="cg-legend hidden sm:inline">Salvar SVG</span>
                  </button>
                </AccessibleTooltip>
              </>
            )}
          </div>
        )}
      </div>

      {/* Pixel Mode */}
      {mode === 'pixel' && activeProj && (
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Left Tools on Desktop / Compact Grouped Thumb Bar on Mobile */}
          <aside
            data-testid="pixel-tool-sidebar"
            className="order-2 md:order-none w-full md:w-14 shrink-0 border-t md:border-t-0 md:border-r border-[var(--cg-border)] bg-[var(--cg-surface)] px-2.5 py-1.5 md:p-2 flex flex-row md:flex-col items-center md:overflow-x-hidden md:overflow-y-auto no-scrollbar"
          >
            {/* Mobile-only compact bottom thumb bar */}
            {(() => {
              const paintGroupActive = (MOBILE_PAINT_TOOLS as readonly string[]).includes(pixelTool);
              const activePaintTool: MobilePaintToolId = paintGroupActive
                ? (pixelTool as MobilePaintToolId)
                : lastMobilePaintTool;
              const PaintIcon =
                activePaintTool === 'brush'
                  ? Brush
                  : activePaintTool === 'eraser'
                  ? Eraser
                  : activePaintTool === 'pipette'
                  ? Pipette
                  : PaintBucket;
              const paintLabel =
                activePaintTool === 'brush'
                  ? 'Lápis / Pincel'
                  : activePaintTool === 'eraser'
                  ? 'Borracha'
                  : activePaintTool === 'pipette'
                  ? 'Conta-gotas'
                  : 'Balde de tinta';

              const selectGroupActive = (MOBILE_SELECT_TOOLS as readonly string[]).includes(pixelTool);
              const activeSelectTool: MobileSelectToolId = selectGroupActive
                ? (pixelTool as MobileSelectToolId)
                : lastMobileSelectTool;
              const SelectIcon =
                activeSelectTool === 'lasso'
                  ? Lasso
                  : activeSelectTool === 'wand'
                  ? WandSparkles
                  : Move;
              const selectLabel =
                activeSelectTool === 'lasso'
                  ? 'Laço Poligonal'
                  : activeSelectTool === 'wand'
                  ? 'Varinha Mágica'
                  : 'Transformar';

              const guidesActive = symmetryMode !== 'none' || assistantMode !== 'none';
              const GuideIcon = symmetryMode !== 'none' ? FlipHorizontal2 : Compass;
              const guideLabel =
                symmetryMode === 'mirrorX'
                  ? 'Espelho X'
                  : symmetryMode === 'mirrorXY'
                  ? 'Espelho X+Y'
                  : symmetryMode === 'radial6'
                  ? 'Mandala 6 eixos'
                  : assistantMode === 'persp1'
                  ? 'Perspectiva 1 ponto'
                  : assistantMode === 'persp2'
                  ? 'Perspectiva 2 pontos'
                  : assistantMode === 'parallel'
                  ? 'Régua paralela'
                  : assistantMode === 'ellipse'
                  ? 'Assistente Elipse'
                  : 'Desativado';

              return (
                <div
                  data-testid="mobile-pixel-bottombar"
                  className="flex md:hidden w-full items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-1 shrink-0">
                    {/* Toggle 1: Lápis + Borracha + Conta-gotas + Balde (toque alterna, segure abre menu) */}
                    <MobileCompactToggleButton
                      testId="mobile-paint-toggle"
                      ariaLabel={`Ferramentas de pintura (atual: ${paintLabel}) — toque para alternar, segure para listar`}
                      title={paintLabel}
                      active={paintGroupActive}
                      icon={PaintIcon}
                      onTap={handleMobilePaintToggle}
                      options={[
                        {
                          id: 'brush',
                          label: 'Lápis / Pincel',
                          icon: Brush,
                          active: pixelTool === 'brush',
                          onSelect: () => selectPixelTool('brush'),
                        },
                        {
                          id: 'eraser',
                          label: 'Borracha',
                          icon: Eraser,
                          active: pixelTool === 'eraser',
                          onSelect: () => selectPixelTool('eraser'),
                        },
                        {
                          id: 'pipette',
                          label: 'Conta-gotas',
                          icon: Pipette,
                          active: pixelTool === 'pipette',
                          onSelect: () => selectPixelTool('pipette'),
                        },
                        {
                          id: 'fill',
                          label: 'Balde de tinta',
                          icon: PaintBucket,
                          active: pixelTool === 'fill',
                          onSelect: () => selectPixelTool('fill'),
                        },
                        {
                          id: 'colorize',
                          label: 'Preencher Line art',
                          icon: Palette,
                          active: pixelTool === 'colorize',
                          onSelect: () => selectPixelTool('colorize'),
                        },
                      ]}
                    />

                    {/* Toggle 2: Laço + Varinha + Transformar (toque alterna, segure abre menu) */}
                    <MobileCompactToggleButton
                      testId="mobile-select-toggle"
                      ariaLabel={`Seleção e transformar (atual: ${selectLabel}) — toque para alternar, segure para listar`}
                      title={selectLabel}
                      active={selectGroupActive}
                      icon={SelectIcon}
                      onTap={handleMobileSelectToggle}
                      options={[
                        {
                          id: 'lasso',
                          label: 'Laço Poligonal',
                          icon: Lasso,
                          active: pixelTool === 'lasso',
                          onSelect: () => selectPixelTool('lasso'),
                        },
                        {
                          id: 'wand',
                          label: 'Varinha Mágica',
                          icon: WandSparkles,
                          active: pixelTool === 'wand',
                          onSelect: () => selectPixelTool('wand'),
                        },
                        {
                          id: 'transform',
                          label: 'Transformar',
                          icon: Move,
                          active: pixelTool === 'transform',
                          onSelect: () => selectPixelTool('transform'),
                        },
                      ]}
                    />

                    {/* Pan / Mover tela (1 toque para arrastar a tela com zoom no mobile) */}
                    <button
                      type="button"
                      data-testid="mobile-pan-btn"
                      aria-label="Mover tela (Pan)"
                      aria-pressed={pixelTool === 'pan'}
                      title="Mover tela (Pan)"
                      onClick={() => selectPixelTool(pixelTool === 'pan' ? 'brush' : 'pan')}
                      className={`w-9 h-10 inline-flex items-center justify-center rounded-xl transition-colors shrink-0 cursor-pointer ${
                        pixelTool === 'pan'
                          ? 'bg-[var(--cg-accent)] text-white'
                          : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      <Hand className="w-[18px] h-[18px]" />
                    </button>

                    <div className="w-px h-5 bg-[var(--cg-border)] mx-0.5 shrink-0" />

                    {/* Toggle 3: Réguas (Simetria) + Assistentes unificados (toque alterna, segure abre menu) */}
                    <MobileCompactToggleButton
                      testId="mobile-guides-toggle"
                      ariaLabel={`Réguas e assistentes (atual: ${guideLabel}) — toque para alternar, segure para listar`}
                      title={`Réguas e assistentes: ${guideLabel}`}
                      active={guidesActive}
                      activeStyle="soft"
                      icon={GuideIcon}
                      onTap={handleMobileGuideToggle}
                      options={[
                        {
                          id: 'none',
                          label: 'Desativado',
                          icon: X,
                          active: symmetryMode === 'none' && assistantMode === 'none',
                          onSelect: () => {
                            setSymmetryMode('none');
                            setAssistantMode('none');
                          },
                        },
                        {
                          id: 'mirrorX',
                          label: 'Espelho X',
                          icon: FlipHorizontal2,
                          active: symmetryMode === 'mirrorX',
                          onSelect: () => {
                            setSymmetryMode('mirrorX');
                            setAssistantMode('none');
                          },
                        },
                        {
                          id: 'mirrorXY',
                          label: 'Espelho X+Y',
                          icon: FlipHorizontal2,
                          active: symmetryMode === 'mirrorXY',
                          onSelect: () => {
                            setSymmetryMode('mirrorXY');
                            setAssistantMode('none');
                          },
                        },
                        {
                          id: 'radial6',
                          label: 'Mandala 6 eixos',
                          icon: FlipHorizontal2,
                          active: symmetryMode === 'radial6',
                          onSelect: () => {
                            setSymmetryMode('radial6');
                            setAssistantMode('none');
                          },
                        },
                        {
                          id: 'persp1',
                          label: 'Perspectiva 1pt',
                          icon: Compass,
                          active: assistantMode === 'persp1',
                          onSelect: () => {
                            setSymmetryMode('none');
                            setAssistantMode('persp1');
                          },
                        },
                        {
                          id: 'persp2',
                          label: 'Perspectiva 2pts',
                          icon: Compass,
                          active: assistantMode === 'persp2',
                          onSelect: () => {
                            setSymmetryMode('none');
                            setAssistantMode('persp2');
                          },
                        },
                        {
                          id: 'parallel',
                          label: 'Régua paralela',
                          icon: Compass,
                          active: assistantMode === 'parallel',
                          onSelect: () => {
                            setSymmetryMode('none');
                            setAssistantMode('parallel');
                          },
                        },
                        {
                          id: 'ellipse',
                          label: 'Elipse',
                          icon: Compass,
                          active: assistantMode === 'ellipse',
                          onSelect: () => {
                            setSymmetryMode('none');
                            setAssistantMode('ellipse');
                          },
                        },
                      ]}
                    />

                    <AccessibleTooltip
                      content={
                        pixelGridMode === 'off'
                          ? 'Grade: Desligada (toque para Régua / Pixels)'
                          : pixelGridMode === 'ruler'
                          ? 'Grade Régua ativa (toque para Grade de Pixels)'
                          : 'Grade de Pixels ativa (toque para desligar)'
                      }
                      side="top"
                    >
                      <button
                        type="button"
                        data-testid="mobile-pixel-grid-btn"
                        aria-label={`Alternar grade (atual: ${
                          pixelGridMode === 'off'
                            ? 'Desligada'
                            : pixelGridMode === 'ruler'
                            ? 'Régua'
                            : 'Pixels'
                        })`}
                        aria-pressed={pixelGridMode !== 'off'}
                        onClick={() =>
                          setPixelGridMode((m) =>
                            m === 'off' ? 'ruler' : m === 'ruler' ? 'pixel' : 'off'
                          )
                        }
                        className={`w-9 h-10 inline-flex items-center justify-center rounded-xl transition-colors shrink-0 cursor-pointer ${
                          pixelGridMode !== 'off'
                            ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                            : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                        }`}
                      >
                        {pixelGridMode === 'ruler' ? (
                          <Ruler className="w-[18px] h-[18px]" />
                        ) : (
                          <Grid3X3 className="w-[18px] h-[18px]" />
                        )}
                      </button>
                    </AccessibleTooltip>

                    <AccessibleTooltip content="Rig com ossos simples (igual ao Estúdio de Personagens)" side="top">
                      <button
                        type="button"
                        data-testid="mobile-pixel-rig-btn"
                        aria-label="Rig de ossos simples"
                        aria-pressed={rigOpen}
                        onClick={togglePixelRig}
                        className={`w-9 h-10 inline-flex items-center justify-center rounded-xl transition-colors shrink-0 cursor-pointer ${
                          rigOpen
                            ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                            : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                        }`}
                      >
                        <Bone className="w-[18px] h-[18px]" />
                      </button>
                    </AccessibleTooltip>

                    <button
                      type="button"
                      aria-label="Animação por quadros"
                      aria-pressed={timelineOpen}
                      title="Animação por quadros"
                      onClick={() => setTimelineOpen((v) => !v)}
                      className={`w-9 h-10 inline-flex items-center justify-center rounded-xl transition-colors shrink-0 cursor-pointer ${
                        timelineOpen
                          ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                          : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      <Film className="w-[18px] h-[18px]" />
                    </button>

                    <button
                      type="button"
                      aria-label="Abrir imagem de referência"
                      aria-pressed={refOpenCount > 0}
                      title="Abrir imagem de referência (pode abrir várias)"
                      onClick={() => setRefSpawnSignal((n) => n + 1)}
                      className={`relative w-9 h-10 inline-flex items-center justify-center rounded-xl transition-colors shrink-0 cursor-pointer ${
                        refOpenCount > 0
                          ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                          : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      <PictureInPicture2 className="w-[18px] h-[18px]" />
                      {refOpenCount > 1 && (
                        <span className="absolute top-1 right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--cg-accent)] text-white text-[9px] font-bold flex items-center justify-center leading-none">
                          {refOpenCount}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Highlighted Focal Action: Camadas / Inspector Drawer (Right-aligned for mobile thumb) */}
                  <button
                    type="button"
                    data-testid="mobile-layers-btn"
                    onClick={() => setMobileInspectorOpen(true)}
                    aria-label="Abrir Camadas e Pincéis"
                    title="Camadas, cores e pincéis"
                    className="inline-flex items-center justify-center gap-2 px-4 h-11 rounded-2xl bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white font-semibold text-xs shadow-lg shadow-[var(--cg-accent)]/35 ring-1 ring-white/25 transition active:scale-[0.97] cursor-pointer shrink-0"
                  >
                    <Layers className="w-4 h-4 shrink-0" />
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/80 shrink-0"
                      style={{ backgroundColor: color }}
                    />
                  </button>
                </div>
              );
            })()}

            {/* Desktop-only full left vertical toolbar (untouched) */}
            <div className="hidden md:flex flex-col items-center gap-1.5 w-full flex-1">
              {[
                { id: 'brush' as const, icon: Brush, label: 'Pincel (B)' },
                { id: 'eraser' as const, icon: Eraser, label: 'Borracha (E)' },
                { id: 'pipette' as const, icon: Pipette, label: 'Conta-gotas (P / Alt+Clique)' },
                { id: 'fill' as const, icon: PaintBucket, label: 'Balde de tinta (F)' },
                { id: 'colorize' as const, icon: Palette, label: 'Preencher Line art (Colorize Mask)' },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <AccessibleTooltip key={t.id} content={t.label} side="right">
                    <button
                      type="button"
                      aria-label={t.label}
                      aria-pressed={pixelTool === t.id}
                      onClick={() => selectPixelTool(t.id)}
                      className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${
                        pixelTool === t.id
                          ? 'bg-[var(--cg-accent)] text-white'
                          : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  </AccessibleTooltip>
                );
              })}

              <div className="w-6 h-px bg-[var(--cg-border)] my-0.5 shrink-0" />

              {/* Selection, Transform & Pan Tools */}
              {[
                { id: 'lasso' as const, icon: Lasso, label: 'Laço Poligonal (S)' },
                { id: 'wand' as const, icon: WandSparkles, label: 'Varinha Mágica (Q)' },
                { id: 'transform' as const, icon: Move, label: 'Transformar (V / Ctrl+T)' },
                { id: 'pan' as const, icon: Hand, label: 'Mover tela / Pan (segurar Espaço)' },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <AccessibleTooltip key={t.id} content={t.label} side="right">
                    <button
                      type="button"
                      aria-label={t.label}
                      aria-pressed={pixelTool === t.id}
                      onClick={() => selectPixelTool(t.id)}
                      className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${
                        pixelTool === t.id
                          ? 'bg-[var(--cg-accent)] text-white'
                          : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  </AccessibleTooltip>
                );
              })}

              <div className="w-6 h-px bg-[var(--cg-border)] my-0.5 shrink-0" />

              <AccessibleTooltip
                content={`Simetria instantânea (M): ${
                  symmetryMode === 'none'
                    ? 'Desativada'
                    : symmetryMode === 'mirrorX'
                    ? 'Espelho X'
                    : symmetryMode === 'mirrorXY'
                    ? 'Espelho X+Y'
                    : 'Mandala 6 eixos'
                }`}
                side="right"
              >
                <button
                  type="button"
                  aria-label="Alternar simetria (M)"
                  aria-pressed={symmetryMode !== 'none'}
                  onClick={() =>
                    setSymmetryMode((v) =>
                      v === 'none'
                        ? 'mirrorX'
                        : v === 'mirrorX'
                        ? 'mirrorXY'
                        : v === 'mirrorXY'
                        ? 'radial6'
                        : 'none'
                    )
                  }
                  className={`p-2 rounded-xl shrink-0 cursor-pointer ${
                    symmetryMode !== 'none'
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <FlipHorizontal2 className="w-4 h-4" />
                </button>
              </AccessibleTooltip>

              <AccessibleTooltip
                content={`Assistentes e Réguas (H): ${assistantMode === 'none' ? 'Desativado' : assistantMode}`}
                side="right"
              >
                <button
                  type="button"
                  aria-label="Alternar assistente de perspectiva e réguas (H)"
                  aria-pressed={assistantMode !== 'none'}
                  onClick={() =>
                    setAssistantMode((v) =>
                      v === 'none'
                        ? 'persp1'
                        : v === 'persp1'
                        ? 'persp2'
                        : v === 'persp2'
                        ? 'parallel'
                        : v === 'parallel'
                        ? 'ellipse'
                        : 'none'
                    )
                  }
                  className={`p-2 rounded-xl shrink-0 cursor-pointer ${
                    assistantMode !== 'none'
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <Compass className="w-4 h-4" />
                </button>
              </AccessibleTooltip>

              <AccessibleTooltip
                content={
                  pixelGridMode === 'off'
                    ? 'Grade: Desligada (clique para Régua ou Grade de Pixels)'
                    : pixelGridMode === 'ruler'
                    ? 'Grade Régua ativa (clique para Grade de Pixels)'
                    : 'Grade de Pixels ativa (clique para desligar)'
                }
                side="right"
              >
                <button
                  type="button"
                  data-testid="desktop-pixel-grid-btn"
                  aria-label={`Alternar grade (atual: ${
                    pixelGridMode === 'off'
                      ? 'Desligada'
                      : pixelGridMode === 'ruler'
                      ? 'Régua'
                      : 'Pixels'
                  })`}
                  aria-pressed={pixelGridMode !== 'off'}
                  onClick={() =>
                    setPixelGridMode((m) =>
                      m === 'off' ? 'ruler' : m === 'ruler' ? 'pixel' : 'off'
                    )
                  }
                  className={`p-2 rounded-xl shrink-0 cursor-pointer ${
                    pixelGridMode !== 'off'
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  {pixelGridMode === 'ruler' ? (
                    <Ruler className="w-4 h-4" />
                  ) : (
                    <Grid3X3 className="w-4 h-4" />
                  )}
                </button>
              </AccessibleTooltip>

              <AccessibleTooltip content="Rig com ossos simples (igual ao Estúdio de Personagens)" side="right">
                <button
                  type="button"
                  data-testid="desktop-pixel-rig-btn"
                  aria-label="Rig de ossos simples"
                  aria-pressed={rigOpen}
                  onClick={togglePixelRig}
                  className={`p-2 rounded-xl shrink-0 cursor-pointer ${
                    rigOpen
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <Bone className="w-4 h-4" />
                </button>
              </AccessibleTooltip>

              <AccessibleTooltip content="Linha do tempo de animação por quadros (T)" side="right">
                <button
                  type="button"
                  aria-label="Animação por quadros (T)"
                  aria-pressed={timelineOpen}
                  onClick={() => setTimelineOpen((v) => !v)}
                  className={`p-2 rounded-xl shrink-0 cursor-pointer ${
                    timelineOpen
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <Film className="w-4 h-4" />
                </button>
              </AccessibleTooltip>

              {/* Multi-window Reference Image Pop-up Trigger */}
              <AccessibleTooltip content="Abrir imagem de referência (R · pode abrir várias)" side="right">
                <button
                  type="button"
                  aria-label="Imagens de referência (R)"
                  aria-pressed={refOpenCount > 0}
                  onClick={() => setRefSpawnSignal((n) => n + 1)}
                  className={`relative p-2 rounded-xl shrink-0 cursor-pointer ${
                    refOpenCount > 0
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <PictureInPicture2 className="w-4 h-4" />
                  {refOpenCount > 1 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--cg-accent)] text-white text-[9px] font-bold flex items-center justify-center leading-none">
                      {refOpenCount}
                    </span>
                  )}
                </button>
              </AccessibleTooltip>

              <div className="w-6 h-px bg-[var(--cg-border)] my-0.5 shrink-0" />

              <AccessibleTooltip content="Desfazer traço (Ctrl+Z)" side="right">
                <button
                  type="button"
                  disabled={history.length === 0}
                  onClick={undo}
                  aria-label="Desfazer (Ctrl+Z)"
                  className="p-2 rounded-xl text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-35 shrink-0 cursor-pointer"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Refazer traço (Ctrl+Shift+Z)" side="right">
                <button
                  type="button"
                  disabled={future.length === 0}
                  onClick={redo}
                  aria-label="Refazer (Ctrl+Shift+Z)"
                  className="p-2 rounded-xl text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-35 shrink-0 cursor-pointer"
                >
                  <Redo2 className="w-4 h-4" />
                </button>
              </AccessibleTooltip>

              {/* Zoom Controls anchored at bottom of left sidebar (desktop only) */}
              <div
                data-testid="sidebar-zoom-controls"
                className="mt-auto pt-2 border-t border-[var(--cg-border)] flex flex-col items-center gap-0.5 shrink-0"
              >
                <AccessibleTooltip content="Aumentar zoom (+)" side="right">
                  <button
                    type="button"
                    onClick={() => setPixelZoom((z) => Math.min(6, +(z * 1.15).toFixed(2)))}
                    aria-label="Aumentar zoom (+)"
                    className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Zoom 100% (1)" side="right">
                  <button
                    type="button"
                    onClick={setZoomTo100}
                    aria-label="Zoom 100% (1)"
                    className="px-1 py-0.5 rounded-md text-[10px] font-mono tabular-nums text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer leading-none"
                  >
                    {Math.round(pixelFit.scale * pixelZoom * 100)}%
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Diminuir zoom (-)" side="right">
                  <button
                    type="button"
                    onClick={() => setPixelZoom((z) => Math.max(0.2, +(z / 1.15).toFixed(2)))}
                    aria-label="Diminuir zoom (-)"
                    className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Ajustar à tela (2 / Ctrl+0)" side="right">
                  <button
                    type="button"
                    onClick={resetPixelViewport}
                    aria-label="Ajustar à tela (2)"
                    className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            </div>
          </aside>

          {/* Canvas Center + Enhanced Frame Animation Dock */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[#0A0E14] relative">
            <ReferenceImagePopup
              spawnSignal={refSpawnSignal}
              onOpenCountChange={setRefOpenCount}
              galleryItems={galleryItems}
            />

            {/* Floating Transform Control Bar (contextual, only while Transform tool is active) */}
            {pixelTool === 'transform' && (
              <div
                data-testid="pixel-transform-bar"
                className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--cg-surface)]/95 border border-[var(--cg-accent)]/50 shadow-xl text-[11px] max-w-[95%] overflow-x-auto no-scrollbar"
              >
                {transformState ? (
                  <>
                    <span className="font-mono tabular-nums text-[var(--cg-ink)] whitespace-nowrap px-1">
                      {Math.round(transformState.originBounds.w * Math.abs(transformState.scaleX))}×
                      {Math.round(transformState.originBounds.h * Math.abs(transformState.scaleY))}
                      {' · '}
                      {Math.round(normalizeAngleDeg(transformState.rotationDeg))}°
                    </span>
                    <div className="w-px h-3.5 bg-[var(--cg-border)] shrink-0" />
                    <AccessibleTooltip
                      content={transformState.lockAspect ? 'Proporção travada' : 'Travar proporção (Shift)'}
                      side="bottom"
                    >
                      <button
                        type="button"
                        aria-label="Travar proporção"
                        aria-pressed={transformState.lockAspect}
                        onClick={() =>
                          setTransformState((prev) =>
                            prev ? { ...prev, lockAspect: !prev.lockAspect } : prev
                          )
                        }
                        className={`p-1 rounded-md transition-colors cursor-pointer ${
                          transformState.lockAspect
                            ? 'bg-[var(--cg-accent)]/20 text-[var(--cg-accent)]'
                            : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/10'
                        }`}
                      >
                        {transformState.lockAspect ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Espelhar horizontal" side="bottom">
                      <button
                        type="button"
                        aria-label="Espelhar horizontal"
                        onClick={() =>
                          setTransformState((prev) =>
                            prev ? { ...prev, scaleX: -prev.scaleX } : prev
                          )
                        }
                        className="p-1 rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/10 cursor-pointer"
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Espelhar vertical" side="bottom">
                      <button
                        type="button"
                        aria-label="Espelhar vertical"
                        onClick={() =>
                          setTransformState((prev) =>
                            prev ? { ...prev, scaleY: -prev.scaleY } : prev
                          )
                        }
                        className="p-1 rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/10 cursor-pointer"
                      >
                        <FlipVertical2 className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Girar 90° sentido horário" side="bottom">
                      <button
                        type="button"
                        aria-label="Girar 90 graus"
                        onClick={() =>
                          setTransformState((prev) =>
                            prev
                              ? { ...prev, rotationDeg: normalizeAngleDeg(prev.rotationDeg + 90) }
                              : prev
                          )
                        }
                        className="p-1 rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/10 cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Resetar transformação" side="bottom">
                      <button
                        type="button"
                        aria-label="Resetar transformação"
                        onClick={() =>
                          setTransformState((prev) =>
                            prev
                              ? createInitialTransformState(prev.originBounds, prev.lockAspect)
                              : prev
                          )
                        }
                        className="p-1 rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/10 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                    <div className="w-px h-3.5 bg-[var(--cg-border)] shrink-0" />
                    <button
                      type="button"
                      onClick={() => cancelTransform('brush')}
                      className="px-2 py-0.5 rounded-md bg-white/10 text-[var(--cg-ink)] hover:bg-white/20 whitespace-nowrap cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => commitTransform('brush')}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[var(--cg-accent)] text-white hover:brightness-110 font-medium whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Aplicar</span>
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-[var(--cg-ink-muted)] whitespace-nowrap">
                      Camada vazia — desenhe algo primeiro para transformar
                    </span>
                    <button
                      type="button"
                      onClick={() => cancelTransform('brush')}
                      className="px-2 py-0.5 rounded-md bg-white/10 text-[var(--cg-ink)] hover:bg-white/20 whitespace-nowrap cursor-pointer"
                    >
                      Voltar ao Pincel
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Floating Polygonal Lasso Draft Bar */}
            {liveSelectionDraft && liveSelectionDraft.kind === 'polygon' && pixelTool === 'lasso' && (
              <div
                data-testid="pixel-lasso-draft-bar"
                className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--cg-surface)]/95 border border-[var(--cg-accent)]/50 shadow-xl text-[11px] max-w-[95%] overflow-x-auto no-scrollbar"
              >
                <span className="text-[var(--cg-ink)] font-medium whitespace-nowrap">
                  Laço Poligonal · {liveSelectionDraft.points.length} pt
                </span>
                {liveSelectionDraft.points.length >= 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelection(liveSelectionDraft);
                      setLiveSelectionDraft(null);
                      setLassoHoverPt(null);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--cg-accent)] text-white hover:brightness-110 font-medium whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    <span>Fechar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const nextPts = popPolygonalLassoVertex(liveSelectionDraft.points);
                    if (nextPts.length === 0) {
                      setLiveSelectionDraft(null);
                      setLassoHoverPt(null);
                    } else {
                      setLiveSelectionDraft({ kind: 'polygon', points: nextPts });
                    }
                  }}
                  className="px-2 py-0.5 rounded bg-white/10 text-[var(--cg-ink)] hover:bg-white/20 whitespace-nowrap cursor-pointer"
                >
                  Voltar ponto
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLiveSelectionDraft(null);
                    setLassoHoverPt(null);
                  }}
                  className="px-2 py-0.5 rounded bg-white/10 text-[var(--cg-ink-muted)] hover:text-white whitespace-nowrap cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}

            {/* Floating Active Selection Action Bar */}
            {selection && !liveSelectionDraft && pixelTool !== 'transform' && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--cg-surface)]/95 border border-[var(--cg-accent)]/50 shadow-xl text-[11px] max-w-[95%] overflow-x-auto no-scrollbar">
                <span className="text-[var(--cg-accent-text)] font-semibold whitespace-nowrap">Seleção ativa</span>
                <button
                  type="button"
                  onClick={() => selectPixelTool('transform')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--cg-accent)]/18 text-[var(--cg-accent)] hover:bg-[var(--cg-accent)]/28 font-medium whitespace-nowrap cursor-pointer"
                >
                  <Move className="w-3 h-3" />
                  <span>Transformar</span>
                </button>
                <button
                  type="button"
                  onClick={clearInsideSelection}
                  className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 font-medium whitespace-nowrap cursor-pointer"
                >
                  Limpar área
                </button>
                <button
                  type="button"
                  onClick={() => setSelection(null)}
                  className="px-2 py-0.5 rounded bg-white/10 text-[var(--cg-ink)] hover:bg-white/20 whitespace-nowrap cursor-pointer"
                >
                  Desmarcar
                </button>
              </div>
            )}

            <div
              ref={pixelStageRef}
              onTouchStart={(e) => {
                if (e.touches.length === 2) {
                  const [t0, t1] = [e.touches[0], e.touches[1]];
                  touchPinchRef.current = {
                    startDist: Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY)),
                    startZoom: pixelZoom,
                    startMidX: (t0.clientX + t1.clientX) / 2,
                    startMidY: (t0.clientY + t1.clientY) / 2,
                    origPan: { ...pixelPan },
                  };
                  setLivePoints(null);
                }
              }}
              onTouchMove={(e) => {
                if (e.touches.length === 2 && touchPinchRef.current) {
                  const [t0, t1] = [e.touches[0], e.touches[1]];
                  const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
                  const midX = (t0.clientX + t1.clientX) / 2;
                  const midY = (t0.clientY + t1.clientY) / 2;
                  const pinch = touchPinchRef.current;
                  const nextZoom = Math.max(
                    0.2,
                    Math.min(6, Number((pinch.startZoom * (dist / pinch.startDist)).toFixed(3)))
                  );
                  setPixelZoom(nextZoom);
                  setPixelPan({
                    x: Math.round(pinch.origPan.x + (midX - pinch.startMidX)),
                    y: Math.round(pinch.origPan.y + (midY - pinch.startMidY)),
                  });
                }
              }}
              onTouchEnd={(e) => {
                if (e.touches.length < 2) {
                  touchPinchRef.current = null;
                }
              }}
              onPointerDown={(e) => {
                if ((isPanActive || e.button === 1) && e.target === e.currentTarget) {
                  e.preventDefault();
                  pixelPanDragRef.current = {
                    clientX: e.clientX,
                    clientY: e.clientY,
                    origPan: { ...pixelPan },
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
              }}
              onPointerMove={(e) => {
                if (pixelPanDragRef.current) {
                  setPixelPan({
                    x: pixelPanDragRef.current.origPan.x + (e.clientX - pixelPanDragRef.current.clientX),
                    y: pixelPanDragRef.current.origPan.y + (e.clientY - pixelPanDragRef.current.clientY),
                  });
                }
              }}
              onPointerUp={() => {
                pixelPanDragRef.current = null;
              }}
              onPointerCancel={() => {
                pixelPanDragRef.current = null;
              }}
              onPointerLeave={() => {
                updateBrushPreviewPos(0, 0, false);
              }}
              className={`flex-1 flex items-center justify-center overflow-hidden relative select-none touch-none ${
                isPanActive ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              {/* Floating Colorize Mask ("Preencher Line art") Control Pill */}
              {pixelTool === 'colorize' && !rigOpen && (
                <div
                  data-testid="colorize-mask-toolbar"
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--cg-surface)]/95 border border-[var(--cg-border)] backdrop-blur-md shadow-xl text-xs max-w-[94vw] overflow-x-auto no-scrollbar"
                >
                  <Palette className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" />
                  <span className="hidden sm:inline font-medium text-[var(--cg-ink)] whitespace-nowrap">
                    Preencher Line art
                  </span>
                  <AccessibleTooltip content="Pintar traço guia transparente (delimita fundo vazio)" side="bottom">
                    <button
                      type="button"
                      aria-label="Traço guia transparente"
                      aria-pressed={colorizeTransparentMode}
                      onClick={() => setColorizeTransparentMode((v) => !v)}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-medium shrink-0 cursor-pointer ${
                        colorizeTransparentMode
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                          : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      Fundo
                    </button>
                  </AccessibleTooltip>
                  <label className="inline-flex items-center gap-1 text-[11px] text-[var(--cg-ink-muted)] shrink-0">
                    <span>Fechar vãos</span>
                    <select
                      value={colorizeGapClose}
                      onChange={(e) => setColorizeGapClose(Number(e.target.value))}
                      aria-label="Fechamento de vãos da line art"
                      className="px-1.5 py-0.5 rounded bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                    >
                      {[0, 1, 2, 3].map((px) => (
                        <option key={px} value={px}>
                          {px}px
                        </option>
                      ))}
                    </select>
                  </label>
                  <AccessibleTooltip content="Preencher regiões respeitando a line art (cria camada abaixo)" side="bottom">
                    <button
                      type="button"
                      data-testid="colorize-apply-btn"
                      aria-label="Aplicar Preenchimento de Line art"
                      disabled={colorizeGuides.length === 0}
                      onClick={() => void applyColorizeMaskFill()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--cg-accent)] text-white font-semibold disabled:opacity-40 shrink-0 cursor-pointer hover:brightness-110"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Aplicar</span>
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Limpar traços guia" side="bottom">
                    <button
                      type="button"
                      aria-label="Limpar traços guia"
                      disabled={colorizeGuides.length === 0}
                      onClick={() => setColorizeGuides([])}
                      className="p-1 rounded-lg text-[var(--cg-ink-muted)] hover:text-rose-400 disabled:opacity-35 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Voltar para Pincel" side="bottom">
                    <button
                      type="button"
                      aria-label="Fechar Preencher Line art"
                      onClick={() => selectPixelTool('brush')}
                      className="p-1 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                </div>
              )}

              {/* Rigged Character Floating Toolbar (Bone Pose + Pupil Gaze only) */}
              {(() => {
                const activeRigLayer = activeProj.layers.find(
                  (l) => l.id === activeLayerId && Boolean(l.riggedCharacter)
                );
                if (!activeRigLayer) return null;
                return (
                  <RiggedCharacterMiniToolbar
                    layer={activeRigLayer}
                    selectedRigPart={selectedCharRigPart}
                    onUpdateRiggedLayer={(updater) =>
                      onUpdatePaintProject(activeProj.id, (p) => ({
                        ...p,
                        layers: p.layers.map((l) =>
                          l.id === activeRigLayer.id && l.riggedCharacter
                            ? { ...l, riggedCharacter: updater(l.riggedCharacter) }
                            : l
                        ),
                      }))
                    }
                    onResetPose={() => {
                      setSelectedCharRigPart(null);
                      onUpdatePaintProject(activeProj.id, (p) => ({
                        ...p,
                        layers: p.layers.map((l) => {
                          if (l.id !== activeRigLayer.id || !l.riggedCharacter) return l;
                          const g = normalizeGachaNebulaConfig(l.riggedCharacter.config.gachaNebula);
                          return {
                            ...l,
                            riggedCharacter: {
                              ...l.riggedCharacter,
                              config: {
                                ...l.riggedCharacter.config,
                                gachaNebula: {
                                  ...g,
                                  rigOverrides: {},
                                  eyeGazeX: 0,
                                  eyeGazeY: 0,
                                },
                              },
                            },
                          };
                        }),
                      }));
                    }}
                  />
                );
              })()}

              {/* Simple Bone Rig Floating Toolbar */}
              {rigOpen && (
                <SimpleArtRigToolbar
                  width={activeProj.width}
                  height={activeProj.height}
                  bones={activeProj.rigBones ?? []}
                  rigMode={rigMode}
                  selectedBoneId={selectedBoneId}
                  onChangeRigMode={setRigMode}
                  onSelectBone={setSelectedBoneId}
                  onChangeBones={handleUpdateRigBones}
                  onBakePose={handleBakePixelRig}
                  onClose={() => setRigOpen(false)}
                />
              )}

              <div
                data-testid="pixel-canvas-stage-frame"
                style={{
                  width: `${pixelFit.width}px`,
                  height: `${pixelFit.height}px`,
                  transform: `translate(${pixelPan.x}px, ${pixelPan.y}px) scale(${pixelZoom})${pixelAdjustTransformCss ? ` ${pixelAdjustTransformCss}` : ''}`,
                  transformOrigin: 'center center',
                  border: '1.5px solid rgba(255, 255, 255, 0.34)',
                  boxShadow: '0 22px 60px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(15, 23, 42, 0.9)',
                  filter: pixelAdjustFilterCss !== 'none' ? pixelAdjustFilterCss : undefined,
                  ...(!activeProj.bgColor ||
                  activeProj.bgColor === 'transparent' ||
                  activeProj.bgColor === 'none'
                    ? CHECKERBOARD_STYLE
                    : { backgroundColor: activeProj.bgColor }),
                }}
                className={`relative shrink-0 rounded-md ${rigOpen ? 'overflow-visible' : 'overflow-hidden'}`}
              >
                <canvas
                  ref={canvasRef}
                  data-testid="pixel-paint-canvas"
                  data-pixel-tool={pixelTool}
                  data-transform-active={pixelTool === 'transform' && transformState ? 'true' : 'false'}
                  data-transform-angle={transformState ? Math.round(normalizeAngleDeg(transformState.rotationDeg)) : 0}
                  data-transform-tx={transformState ? Math.round(transformState.tx) : 0}
                  data-transform-ty={transformState ? Math.round(transformState.ty) : 0}
                  onPointerEnter={(e) => {
                    if (showKritaBrushPreview && e.pointerType !== 'touch') {
                      updateBrushPreviewPos(e.clientX, e.clientY, true);
                    }
                  }}
                  onPointerDown={(e) => {
                    if (showKritaBrushPreview && e.pointerType !== 'touch') {
                      updateBrushPreviewPos(e.clientX, e.clientY, true);
                    }
                    handleCanvasPointerDown(e);
                  }}
                  onPointerMove={(e) => {
                    if (showKritaBrushPreview && e.pointerType !== 'touch') {
                      updateBrushPreviewPos(e.clientX, e.clientY, true);
                    } else {
                      updateBrushPreviewPos(0, 0, false);
                    }
                    handleCanvasPointerMove(e);
                  }}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  onPointerLeave={() => {
                    updateBrushPreviewPos(0, 0, false);
                  }}
                  onDoubleClick={() => {
                    if (
                      pixelTool === 'lasso' &&
                      liveSelectionDraft?.kind === 'polygon' &&
                      liveSelectionDraft.points.length >= 3
                    ) {
                      setSelection(liveSelectionDraft);
                      setLiveSelectionDraft(null);
                      setLassoHoverPt(null);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    updateBrushPreviewPos(0, 0, false);
                    const rect = pixelStageRef.current?.getBoundingClientRect();
                    const rx = rect ? e.clientX - rect.left : e.clientX;
                    const ry = rect ? e.clientY - rect.top : e.clientY;
                    setPopupPalette({ x: Math.max(16, rx), y: Math.max(16, ry) });
                  }}
                  style={{
                    width: '100%',
                    height: '100%',
                    imageRendering: activeProj.width <= 128 ? 'pixelated' : 'auto',
                    cursor: isPanActive
                      ? undefined
                      : pixelTool === 'transform'
                      ? getTransformCursor(hoveredTransformHandle)
                      : showKritaBrushPreview
                      ? 'none'
                      : 'crosshair',
                  }}
                  className={`block touch-none ${
                    isPanActive ? 'cursor-grab active:cursor-grabbing' : ''
                  }`}
                />
                {pixelGridMode !== 'off' && (() => {
                  const w = activeProj.width;
                  const h = activeProj.height;
                  const cellScreenPx = (pixelFit.width * pixelZoom) / Math.max(1, w);
                  if (pixelGridMode === 'pixel') {
                    const canRenderPixelCells = (w <= 256 && h <= 256) || cellScreenPx >= 4;
                    if (!canRenderPixelCells) {
                      return (
                        <div
                          data-testid="pixel-grid-zoom-hint"
                          className="pointer-events-none absolute top-2 right-2 z-10 px-2 py-0.5 rounded bg-[var(--cg-surface)]/90 border border-[var(--cg-border)] text-[10px] text-[var(--cg-ink-muted)]"
                        >
                          Aproxime o zoom para ver a grade de pixels
                        </div>
                      );
                    }
                    return (
                      <svg
                        data-testid="pixel-grid-overlay"
                        data-grid-mode="pixel"
                        viewBox={`0 0 ${w} ${h}`}
                        preserveAspectRatio="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 w-full h-full z-10"
                      >
                        <defs>
                          <pattern
                            id={`px_cell_grid_${activeProj.id}`}
                            width="1"
                            height="1"
                            patternUnits="userSpaceOnUse"
                          >
                            <path
                              d="M 1 0 L 0 0 0 1"
                              fill="none"
                              stroke="rgba(148,163,184,0.48)"
                              strokeWidth="0.9"
                              vectorEffect="non-scaling-stroke"
                            />
                          </pattern>
                        </defs>
                        <rect
                          x={0}
                          y={0}
                          width={w}
                          height={h}
                          fill={`url(#px_cell_grid_${activeProj.id})`}
                        />
                      </svg>
                    );
                  }

                  // Grid Régua mode: major/minor grid + pixel coordinate ticks
                  const step =
                    Math.max(w, h) <= 32
                      ? 4
                      : Math.max(w, h) <= 64
                      ? 8
                      : Math.max(w, h) <= 160
                      ? 16
                      : Math.max(w, h) <= 512
                      ? 32
                      : 100;
                  const majorEvery = step * 2;
                  const xTicks: number[] = [];
                  for (let x = 0; x <= w; x += step) xTicks.push(x);
                  const yTicks: number[] = [];
                  for (let y = 0; y <= h; y += step) yTicks.push(y);
                  const labelFont = Math.max(2.2, Math.min(w, h) * 0.018);

                  return (
                    <svg
                      data-testid="pixel-grid-overlay"
                      data-grid-mode="ruler"
                      viewBox={`0 0 ${w} ${h}`}
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 w-full h-full z-10"
                    >
                      {xTicks.map((x) => {
                        const isMajor = x % majorEvery === 0;
                        return (
                          <g key={`rx-${x}`}>
                            <line
                              x1={x}
                              y1={0}
                              x2={x}
                              y2={h}
                              stroke={isMajor ? 'rgba(56,189,248,0.42)' : 'rgba(148,163,184,0.22)'}
                              strokeWidth={isMajor ? 1.1 : 0.7}
                              vectorEffect="non-scaling-stroke"
                            />
                            {isMajor && x > 0 && x < w && (
                              <text
                                x={x + labelFont * 0.25}
                                y={labelFont * 1.1}
                                fill="rgba(56,189,248,0.9)"
                                fontSize={labelFont}
                                fontFamily="monospace"
                              >
                                {x}
                              </text>
                            )}
                          </g>
                        );
                      })}
                      {yTicks.map((y) => {
                        const isMajor = y % majorEvery === 0;
                        return (
                          <g key={`ry-${y}`}>
                            <line
                              x1={0}
                              y1={y}
                              x2={w}
                              y2={y}
                              stroke={isMajor ? 'rgba(56,189,248,0.42)' : 'rgba(148,163,184,0.22)'}
                              strokeWidth={isMajor ? 1.1 : 0.7}
                              vectorEffect="non-scaling-stroke"
                            />
                            {isMajor && y > 0 && y < h && (
                              <text
                                x={labelFont * 0.25}
                                y={y - labelFont * 0.25}
                                fill="rgba(56,189,248,0.9)"
                                fontSize={labelFont}
                                fontFamily="monospace"
                              >
                                {y}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}

                <RiggedCharacterCanvasLayers
                  layers={smoothRenderLayers ?? activeProj.layers}
                  activeLayerId={activeLayerId}
                  canvasWidth={activeProj.width}
                  canvasHeight={activeProj.height}
                  selectedRigPart={selectedCharRigPart}
                  onSelectRigPart={setSelectedCharRigPart}
                  onSelectLayer={setActiveLayerId}
                  onUpdateRiggedLayer={(layerId, updater) =>
                    onUpdatePaintProject(activeProj.id, (p) => ({
                      ...p,
                      layers: p.layers.map((l) =>
                        l.id === layerId && l.riggedCharacter
                          ? { ...l, riggedCharacter: updater(l.riggedCharacter) }
                          : l
                      ),
                    }))
                  }
                />

                {rigOpen && (
                  <SimpleArtRigCanvasSvg
                    width={activeProj.width}
                    height={activeProj.height}
                    bones={activeProj.rigBones ?? []}
                    rigMode={rigMode}
                    selectedBoneId={selectedBoneId}
                    onSelectBone={setSelectedBoneId}
                    onChangeBones={handleUpdateRigBones}
                  />
                )}

                {pixelStudioAdjust.vignette > 0 && !pixelStudioAdjust.compareOriginal && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-md"
                    style={{
                      background: `radial-gradient(circle, rgba(0,0,0,0) 45%, rgba(0,0,0,${(pixelStudioAdjust.vignette / 100) * 0.82}) 100%)`,
                    }}
                  />
                )}
              </div>

              {/* Krita-style Live Brush Thickness Outline Preview */}
              <div
                ref={brushPreviewRef}
                data-testid="pixel-brush-preview"
                data-visible="false"
                data-diameter={brushPreviewPx}
                data-shape={kritaPresetId === 'pixel_crisp' && pixelTool === 'brush' ? 'square' : 'circle'}
                aria-hidden="true"
                className={`pointer-events-none absolute left-0 top-0 z-30 flex items-center justify-center ${
                  kritaPresetId === 'pixel_crisp' && pixelTool === 'brush'
                    ? 'rounded-[1px]'
                    : 'rounded-full'
                }`}
                style={{
                  width: `${brushPreviewPx}px`,
                  height: `${brushPreviewPx}px`,
                  opacity: 0,
                  border:
                    pixelTool === 'eraser'
                      ? '1px dashed rgba(255, 255, 255, 0.95)'
                      : '1px solid rgba(255, 255, 255, 0.92)',
                  boxShadow:
                    '0 0 0 1px rgba(0, 0, 0, 0.72), inset 0 0 0 1px rgba(0, 0, 0, 0.52)',
                  willChange: 'transform',
                }}
              >
                <span
                  className="w-[3px] h-[3px] rounded-full bg-white"
                  style={{ boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.8)' }}
                />
              </div>

              {/* Floating Right-Click Pop-up Palette */}
              {popupPalette && (
                <div
                  style={{ left: popupPalette.x, top: popupPalette.y }}
                  className="absolute z-30 -translate-x-1/2 -translate-y-1/2 w-56 rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/95 backdrop-blur-md shadow-2xl p-3 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--cg-ink)]">Paleta Rápida</span>
                    <button
                      type="button"
                      onClick={() => setPopupPalette(null)}
                      className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                      aria-label="Fechar paleta rápida"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {KRITA_PALETTE.map((hex) => (
                      <button
                        key={`pop-${hex}`}
                        type="button"
                        onClick={() => {
                          selectColorWithHistory(hex);
                          setPopupPalette(null);
                        }}
                        className="h-5 rounded border border-white/20"
                        style={{ backgroundColor: hex }}
                        aria-label={`Cor ${hex}`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-[var(--cg-border)]">
                    {KRITA_BRUSH_PRESETS.slice(0, 6).map((p) => (
                      <button
                        key={`fav-${p.id}`}
                        type="button"
                        onClick={() => {
                          setKritaPresetId(p.id);
                          setBrushFlow(p.flow);
                          selectPixelTool('brush');
                          setPopupPalette(null);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] border ${
                          kritaPresetId === p.id
                            ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                            : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                        }`}
                      >
                        {p.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Horizontal & Vertical Scrollbars (visible when zoomed or panned) */}
              {(() => {
                const scaledW = pixelFit.width * pixelZoom;
                const scaledH = pixelFit.height * pixelZoom;
                const showX = scaledW > pixelHostSize.w + 2 || Math.abs(pixelPan.x) > 1;
                const showY = scaledH > pixelHostSize.h + 2 || Math.abs(pixelPan.y) > 1;
                if (!showX && !showY) return null;

                const padEnd = showX && showY ? 18 : 6;
                const maxPanX = Math.max(
                  1,
                  Math.round(Math.max(scaledW - pixelHostSize.w, pixelHostSize.w * 0.4) / 2 + Math.abs(pixelPan.x))
                );
                const maxPanY = Math.max(
                  1,
                  Math.round(Math.max(scaledH - pixelHostSize.h, pixelHostSize.h * 0.4) / 2 + Math.abs(pixelPan.y))
                );

                const clampedX = Math.max(-maxPanX, Math.min(maxPanX, -pixelPan.x));
                const clampedY = Math.max(-maxPanY, Math.min(maxPanY, -pixelPan.y));
                const ratioX = Math.min(0.85, Math.max(0.14, pixelHostSize.w / Math.max(pixelHostSize.w, scaledW)));
                const ratioY = Math.min(0.85, Math.max(0.14, pixelHostSize.h / Math.max(pixelHostSize.h, scaledH)));
                const pctX = (clampedX + maxPanX) / (maxPanX * 2);
                const pctY = (clampedY + maxPanY) / (maxPanY * 2);

                const startBarDrag = (axis: 'x' | 'y', e: PointerEvent<HTMLDivElement>) => {
                  e.stopPropagation();
                  e.preventDefault();
                  const trackRect = e.currentTarget.parentElement?.getBoundingClientRect();
                  const trackSpan = Math.max(
                    40,
                    (axis === 'x' ? trackRect?.width ?? 200 : trackRect?.height ?? 200) *
                      (1 - (axis === 'x' ? ratioX : ratioY))
                  );
                  scrollbarDragRef.current = {
                    axis,
                    startClient: axis === 'x' ? e.clientX : e.clientY,
                    origPan: axis === 'x' ? pixelPan.x : pixelPan.y,
                    maxPan: axis === 'x' ? maxPanX : maxPanY,
                    trackSpan,
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                };

                const moveBarDrag = (e: PointerEvent<HTMLDivElement>) => {
                  const drag = scrollbarDragRef.current;
                  if (!drag) return;
                  e.stopPropagation();
                  const deltaPx = (drag.axis === 'x' ? e.clientX : e.clientY) - drag.startClient;
                  const deltaPan = -(deltaPx / drag.trackSpan) * (drag.maxPan * 2);
                  const nextVal = Math.round(
                    Math.max(-drag.maxPan, Math.min(drag.maxPan, drag.origPan + deltaPan))
                  );
                  setPixelPan((prev) =>
                    drag.axis === 'x' ? { ...prev, x: nextVal } : { ...prev, y: nextVal }
                  );
                };

                const endBarDrag = (e: PointerEvent<HTMLDivElement>) => {
                  if (!scrollbarDragRef.current) return;
                  e.stopPropagation();
                  scrollbarDragRef.current = null;
                };

                const jumpTrack = (axis: 'x' | 'y', e: PointerEvent<HTMLDivElement>) => {
                  if (e.target !== e.currentTarget) return;
                  e.stopPropagation();
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos =
                    axis === 'x'
                      ? (e.clientX - rect.left) / Math.max(1, rect.width)
                      : (e.clientY - rect.top) / Math.max(1, rect.height);
                  const maxPan = axis === 'x' ? maxPanX : maxPanY;
                  const targetPan = Math.round((0.5 - Math.max(0, Math.min(1, pos))) * maxPan * 2);
                  setPixelPan((prev) =>
                    axis === 'x' ? { ...prev, x: targetPan } : { ...prev, y: targetPan }
                  );
                };

                return (
                  <>
                    {showX && (
                      <div
                        data-testid="pixel-scrollbar-x"
                        role="scrollbar"
                        aria-orientation="horizontal"
                        aria-label="Rolar tela horizontalmente"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(pctX * 100)}
                        style={{ right: `${padEnd}px` }}
                        onPointerDown={(e) => jumpTrack('x', e)}
                        onTouchStart={(e) => e.stopPropagation()}
                        onTouchMove={(e) => e.stopPropagation()}
                        onWheel={(e) => e.stopPropagation()}
                        className="absolute bottom-1.5 left-1.5 h-3 z-20 rounded-full bg-black/45 border border-white/10 backdrop-blur-sm touch-none cursor-pointer"
                      >
                        <div
                          onPointerDown={(e) => startBarDrag('x', e)}
                          onPointerMove={moveBarDrag}
                          onPointerUp={endBarDrag}
                          onPointerCancel={endBarDrag}
                          style={{
                            width: `${ratioX * 100}%`,
                            left: `${pctX * (1 - ratioX) * 100}%`,
                          }}
                          className="absolute top-0.5 bottom-0.5 rounded-full bg-white/45 hover:bg-white/70 active:bg-[var(--cg-accent)] transition-colors cursor-grab active:cursor-grabbing"
                        />
                      </div>
                    )}
                    {showY && (
                      <div
                        data-testid="pixel-scrollbar-y"
                        role="scrollbar"
                        aria-orientation="vertical"
                        aria-label="Rolar tela verticalmente"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(pctY * 100)}
                        style={{ bottom: `${padEnd}px` }}
                        onPointerDown={(e) => jumpTrack('y', e)}
                        onTouchStart={(e) => e.stopPropagation()}
                        onTouchMove={(e) => e.stopPropagation()}
                        onWheel={(e) => e.stopPropagation()}
                        className="absolute top-1.5 right-1.5 w-3 z-20 rounded-full bg-black/45 border border-white/10 backdrop-blur-sm touch-none cursor-pointer"
                      >
                        <div
                          onPointerDown={(e) => startBarDrag('y', e)}
                          onPointerMove={moveBarDrag}
                          onPointerUp={endBarDrag}
                          onPointerCancel={endBarDrag}
                          style={{
                            height: `${ratioY * 100}%`,
                            top: `${pctY * (1 - ratioY) * 100}%`,
                          }}
                          className="absolute left-0.5 right-0.5 rounded-full bg-white/45 hover:bg-white/70 active:bg-[var(--cg-accent)] transition-colors cursor-grab active:cursor-grabbing"
                        />
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Enhanced Frame-by-Frame 2D Animation Timeline Dock */}
            {timelineOpen && (
              <div className="shrink-0 border-t border-[var(--cg-border)] bg-[var(--cg-surface)] px-3 py-2 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <AccessibleTooltip content={animPlaying ? 'Pausar animação' : 'Reproduzir animação'} side="top">
                      <button
                        type="button"
                        onClick={() => setAnimPlaying((v) => !v)}
                        aria-label={animPlaying ? 'Pausar' : 'Reproduzir'}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--cg-accent)] text-white font-medium"
                      >
                        {animPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{animPlaying ? 'Pausar' : 'Play'}</span>
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip
                      content={animLoopMode === 'loop' ? 'Loop contínuo · Clique para Ping-Pong' : 'Ping-Pong (vai e volta) · Clique para Loop'}
                      side="top"
                    >
                      <button
                        type="button"
                        onClick={() => setAnimLoopMode((m) => (m === 'loop' ? 'pingpong' : 'loop'))}
                        aria-label="Alternar modo de repetição"
                        className="p-1.5 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
                      >
                        {animLoopMode === 'loop' ? (
                          <Repeat className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                        )}
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip
                      content={
                        animSmoothMode
                          ? 'Modo Suave ligado: conecta e interpola poses/pupilas entre os quadros'
                          : 'Modo Quadro-a-Quadro: sem interpolação entre quadros'
                      }
                      side="top"
                    >
                      <button
                        type="button"
                        onClick={() => setAnimSmoothMode((v) => !v)}
                        aria-pressed={animSmoothMode}
                        aria-label="Alternar modo suave entre quadros"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: animSmoothMode
                            ? 'var(--cg-accent-soft)'
                            : 'var(--cg-surface-soft)',
                          borderColor: animSmoothMode
                            ? 'var(--cg-accent)'
                            : 'var(--cg-border)',
                          color: animSmoothMode
                            ? 'var(--cg-accent-text)'
                            : 'var(--cg-ink-muted)',
                        }}
                      >
                        <span>Suave</span>
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Adicionar quadro em branco" side="top">
                      <button
                        type="button"
                        onClick={() => addAnimFrame(false)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
                      >
                        <Plus className="w-3 h-3" /> Quadro
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Duplicar quadro atual" side="top">
                      <button
                        type="button"
                        onClick={() => addAnimFrame(true)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
                      >
                        <Copy className="w-3 h-3" /> Duplicar
                      </button>
                    </AccessibleTooltip>
                    {animFrames.length > 1 && (
                      <AccessibleTooltip content="Remover quadro atual" side="top">
                        <button
                          type="button"
                          onClick={deleteAnimFrame}
                          aria-label="Remover quadro atual"
                          className="p-1.5 rounded-md border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[#FCA5A5]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                    )}
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cg-ink-muted)] ml-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onionSkin}
                        onChange={(e) => setOnionSkin(e.target.checked)}
                        className="accent-[var(--cg-accent)]"
                      />
                      <span>Onion Skin</span>
                    </label>
                    {onionSkin && (
                      <input
                        type="range"
                        min={10}
                        max={70}
                        value={onionOpacity}
                        onChange={(e) => setOnionOpacity(Number(e.target.value))}
                        aria-label="Opacidade do Onion Skin"
                        className="w-16 accent-[var(--cg-accent)]"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <select
                      value={[4, 6, 8, 12, 16, 24].includes(animFps) ? String(animFps) : 'custom'}
                      onChange={(e) => {
                        if (e.target.value !== 'custom') {
                          setAnimFps(Number(e.target.value));
                        }
                      }}
                      aria-label="FPS predefinido da animação"
                      className="px-2 py-1 rounded-md bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] tabular-nums"
                    >
                      {[4, 6, 8, 12, 16, 24].map((fps) => (
                        <option key={fps} value={fps}>
                          {fps} FPS
                        </option>
                      ))}
                      {![4, 6, 8, 12, 16, 24].includes(animFps) && (
                        <option value="custom">Custom ({animFps} FPS)</option>
                      )}
                    </select>
                    <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink-muted)]">
                      <input
                        type="number"
                        data-testid="custom-fps-input"
                        min={1}
                        max={60}
                        value={animFps}
                        onChange={(e) => {
                          const v = Math.max(1, Math.min(60, Math.round(Number(e.target.value) || 1)));
                          setAnimFps(v);
                        }}
                        aria-label="FPS personalizado"
                        className="w-11 bg-transparent text-[var(--cg-ink)] font-mono tabular-nums text-center focus:outline-none"
                      />
                      <span className="text-[10px]">fps</span>
                    </label>
                    <AccessibleTooltip content="Baixar animação como vídeo (.webm)" side="top">
                      <button
                        type="button"
                        disabled={animExportingVideo}
                        onClick={() => void handleExportAnimationVideo('download')}
                        aria-label="Exportar animação como vídeo"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] disabled:opacity-50 cursor-pointer"
                      >
                        <Film className="w-3 h-3" /> {animExportingVideo ? 'Gravando...' : 'Vídeo'}
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Salvar vídeo da animação direto na Galeria" side="top">
                      <button
                        type="button"
                        disabled={animExportingVideo}
                        onClick={() => void handleExportAnimationVideo('gallery')}
                        aria-label="Salvar vídeo na Galeria"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="w-3 h-3" /> Galeria
                      </button>
                    </AccessibleTooltip>
                  </div>
                </div>

                {/* Visual Frame Strip with Live Thumbnails, Reorder & Hold */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {animFrames.map((fr, idx) => {
                    const isCurrent = idx === activeFrameIdx;
                    return (
                      <div
                        key={fr.id}
                        onClick={() => switchToFrame(idx)}
                        className={`shrink-0 p-1.5 rounded-lg border cursor-pointer transition-all space-y-1 ${
                          isCurrent
                            ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] shadow-sm'
                            : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)]/40'
                        }`}
                      >
                        <FrameThumb
                          layers={fr.layers}
                          width={activeProj.width}
                          height={activeProj.height}
                          bgColor={activeProj.bgColor}
                        />
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="font-mono font-semibold text-[var(--cg-ink)]">#{idx + 1}</span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAnimFrames((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, hold: (item.hold % 4) + 1 } : item
                                  )
                                );
                              }}
                              title="Duração do quadro (clique para alternar 1x a 4x)"
                              className="px-1 rounded bg-black/25 text-[var(--cg-ink-muted)] hover:text-white font-mono"
                            >
                              {fr.hold}x
                            </button>
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveAnimFrame(idx, -1);
                                }}
                                aria-label="Mover quadro para esquerda"
                                className="p-0.5 text-[var(--cg-ink-muted)] hover:text-white"
                              >
                                <ArrowLeft className="w-2.5 h-2.5" />
                              </button>
                            )}
                            {idx < animFrames.length - 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveAnimFrame(idx, 1);
                                }}
                                aria-label="Mover quadro para direita"
                                className="p-0.5 text-[var(--cg-ink-muted)] hover:text-white"
                              >
                                <ArrowRight className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Inspector: Color & Palette first (with inline collapse button), then Pincéis, Background, Layers */}
          <CollapsibleInspectorPanel
            title="Painel de desenho"
            side="right"
            widthClass="w-76"
            storageKey="odira_panel_pixel"
            hideMobileTrigger
            hideHeader
            mobileOpen={mobileInspectorOpen}
            onMobileOpenChange={setMobileInspectorOpen}
          >
            {({ onCollapse, isMobile }) => {
              const pixelLayersNode = (
                <div
                  data-testid="pixel-section-layers"
                  className="pt-2.5 pb-6 border-t border-[var(--border-subtle)] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> Camadas
                    </span>
                    <div className="flex items-center gap-1">
                      <AccessibleTooltip content="Criar grupo de camadas (Ctrl+G)" side="top">
                        <button
                          type="button"
                          onClick={addNewLayerGroup}
                          aria-label="Criar grupo de camadas (Ctrl+G)"
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] cursor-pointer"
                        >
                          <FolderPlus className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                      <AccessibleTooltip content="Adicionar nova camada (Insert)" side="top">
                        <button
                          type="button"
                          onClick={addNewPaintLayer}
                          aria-label="Adicionar nova camada (Insert)"
                          className="w-7 h-7 flex items-center justify-center rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {activeProj.layers.map((layer) => {
                      const isActive = layer.id === activeLayerId;
                      if (layer.isGroup) {
                        return (
                          <div
                            key={`adj-grp-${layer.id}`}
                            className="p-2 rounded-xl border border-[var(--cg-accent)]/35 bg-[var(--cg-accent-soft)]/50 flex items-center justify-between gap-1.5"
                          >
                            <span className="truncate text-[11px] font-semibold text-[var(--cg-ink)]">
                              {layer.name}
                            </span>
                            <button
                              type="button"
                              aria-label={layer.visible ? 'Ocultar grupo' : 'Mostrar grupo'}
                              onClick={() =>
                                onUpdatePaintProject(activeProj.id, (p) => ({
                                  ...p,
                                  layers: p.layers.map((l) =>
                                    l.id === layer.id ? { ...l, visible: !l.visible } : l
                                  ),
                                }))
                              }
                              className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                            >
                              {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-45" />}
                            </button>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={`adj-lyr-${layer.id}`}
                          onClick={() => setActiveLayerId(layer.id)}
                          className={`p-2 rounded-xl border cursor-pointer space-y-1.5 transition-all ${
                            layer.groupId ? 'ml-4' : ''
                          } ${
                            isActive
                              ? 'border-[var(--accent-primary)] bg-[var(--cg-accent-soft)] shadow-sm'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 hover:border-[var(--accent-primary)]/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate font-medium text-[var(--text-primary)] text-[11px]">
                              {layer.name}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="font-mono text-[10px] text-[var(--cg-ink-muted)]">
                                {Math.round(layer.opacity * 100)}%
                              </span>
                              <button
                                type="button"
                                aria-label={layer.visible ? 'Ocultar camada' : 'Mostrar camada'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdatePaintProject(activeProj.id, (p) => ({
                                    ...p,
                                    layers: p.layers.map((l) =>
                                      l.id === layer.id ? { ...l, visible: !l.visible } : l
                                    ),
                                  }));
                                }}
                                className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                              >
                                {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-45" />}
                              </button>
                            </div>
                          </div>
                          {isActive && (
                            <div className="space-y-1.5 pt-1 border-t border-[var(--cg-border)] text-[10px]">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[var(--cg-ink-muted)]">Mescla</span>
                                <select
                                  value={layer.blendMode || 'source-over'}
                                  onChange={(e) => {
                                    const bMode = e.target.value as GlobalCompositeOperation;
                                    onUpdatePaintProject(activeProj.id, (p) => ({
                                      ...p,
                                      layers: p.layers.map((l) =>
                                        l.id === layer.id ? { ...l, blendMode: bMode } : l
                                      ),
                                    }));
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)] text-[10px]"
                                >
                                  <option value="source-over">Normal</option>
                                  <option value="multiply">Multiplicar</option>
                                  <option value="screen">Tela</option>
                                  <option value="overlay">Sobrepor</option>
                                  <option value="lighter">Mais Claro</option>
                                  <option value="darken">Escurecer</option>
                                </select>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--cg-ink-muted)] shrink-0">Opacidade</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={Math.round(layer.opacity * 100)}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) / 100;
                                    onUpdatePaintProject(activeProj.id, (p) => ({
                                      ...p,
                                      layers: p.layers.map((l) =>
                                        l.id === layer.id ? { ...l, opacity: val } : l
                                      ),
                                    }));
                                  }}
                                  style={{
                                    ['--slider-progress' as string]: `${Math.round(layer.opacity * 100)}%`,
                                  }}
                                  aria-label={`Opacidade de ${layer.name}`}
                                  className="odira-range odira-range-compact flex-1"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );

              return (
            <div className="p-3 space-y-3 text-xs">
              <InspectorSiblingTabsHeader
                activeTab={pixelInspectorTab}
                onSelectTab={setPixelInspectorTab}
                onCollapse={onCollapse}
                isMobile={isMobile}
                hasActiveAdjustments={hasActiveStudioAdjustments(pixelStudioAdjust)}
                testIdPrefix="pixel"
              />

              {pixelInspectorTab === 'adjustments' ? (
                <StudioAdjustmentsPanel
                  value={pixelStudioAdjust}
                  onChange={setPixelStudioAdjust}
                  layersSlot={pixelLayersNode}
                  onImportImageFile={(file) => void handleImportRasterToPixel(file, file.name)}
                  testIdPrefix="pixel"
                />
              ) : (
              <>
              {/* Streamlined Color & Palette Section */}
              <div data-testid="pixel-section-color" className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)] truncate">
                    Cor &amp; Paleta
                  </span>
                  <AccessibleTooltip content="Trocar cor primária e secundária (X) · Resetar (D)" side="top">
                    <button
                      type="button"
                      aria-label="Trocar cor primária e secundária (X)"
                      onClick={() => {
                        const prev = color;
                        selectColorWithHistory(secondaryColor);
                        setSecondaryColor(prev);
                      }}
                      className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-md border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50 bg-[var(--bg-surface-elevated)]/60 cursor-pointer transition-colors shrink-0"
                    >
                      <span className="relative w-5 h-3.5 block">
                        <span
                          className="absolute right-0 bottom-0 w-2.5 h-2.5 rounded-full border border-white/30"
                          style={{ backgroundColor: secondaryColor }}
                        />
                        <span
                          className="absolute left-0 top-0 w-3 h-3 rounded-full border border-white shadow"
                          style={{ backgroundColor: color }}
                        />
                      </span>
                      <ArrowLeftRight className="w-2.5 h-2.5 text-[var(--text-secondary)]" />
                    </button>
                  </AccessibleTooltip>
                </div>

                <ChromaticTrianglePicker
                  color={color}
                  onChange={setColor}
                  onCommit={commitRecentColor}
                  size={212}
                />

                {recentColors.length > 0 && (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] text-[var(--text-secondary)] shrink-0">Recentes</span>
                    <div className="flex items-center gap-1 flex-wrap justify-end">
                      {recentColors.map((hex) => (
                        <button
                          key={`rec-sw-${hex}`}
                          type="button"
                          aria-label={`Cor recente ${hex}`}
                          title={hex}
                          onClick={() => selectColorWithHistory(hex)}
                          className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                            color.toLowerCase() === hex.toLowerCase()
                              ? 'ring-1 ring-[var(--cg-accent)] scale-110 border-white'
                              : 'border-white/20 hover:scale-110'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Collapsible Brushes Section & Compact 2x2 Sliders (below Cor & Paleta) */}
              <div
                data-testid="pixel-section-brushes"
                className="space-y-2 pt-2.5 border-t border-[var(--border-subtle)]"
              >
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => setBrushesOpen((v) => !v)}
                    aria-expanded={brushesOpen}
                    className="flex items-center gap-1.5 font-semibold text-[var(--cg-ink)] hover:text-[var(--cg-accent)] transition-colors"
                  >
                    {brushesOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                    )}
                    <Brush className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
                    <span>Pincéis</span>
                    <span className="ml-1 px-1.5 py-0.5 rounded bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[10px] font-normal text-[var(--cg-ink-muted)] truncate max-w-[110px]">
                      {activeBrushMeta.label}
                    </span>
                  </button>
                  <AccessibleTooltip content="Importar pacote de pincéis .abr ou .bundle" side="left">
                    <button
                      type="button"
                      onClick={() => brushImportRef.current?.click()}
                      aria-label="Importar pincéis"
                      className="p-1 rounded border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                    >
                      <Upload className="w-3 h-3" />
                    </button>
                  </AccessibleTooltip>
                  <input
                    ref={brushImportRef}
                    type="file"
                    accept=".abr,.bundle,.kpp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const cleanName = f.name.replace(/\.[^.]+$/, '');
                        setCustomBrushes((prev) => [
                          ...prev,
                          { id: generateId('cbr'), label: cleanName, hardness: 75, flow: 85 },
                        ]);
                        onNotify(`Pacote de pincel "${cleanName}" importado.`);
                      }
                      e.target.value = '';
                    }}
                  />
                </div>

                {brushesOpen && (
                  <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                    {KRITA_BRUSH_PRESETS.map((p) => {
                      const isSelected = p.id === kritaPresetId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => selectBrushPreset(p.id)}
                          className={`px-2 py-1.5 rounded-lg border text-left transition-all flex flex-col gap-0.5 ${
                            isSelected
                              ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent)] font-semibold'
                              : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                          }`}
                        >
                          <span className="truncate text-[11px]">{p.label}</span>
                          <span className="text-[9px] text-[var(--cg-ink-muted)] opacity-75">
                            Dureza {p.hardness}% · Fluxo {p.flow}%
                          </span>
                        </button>
                      );
                    })}
                    {customBrushes.map((cb) => (
                      <button
                        key={cb.id}
                        type="button"
                        onClick={() => {
                          setBrushFlow(cb.flow);
                          setPixelTool('brush');
                          onNotify(`Pincel importado "${cb.label}" selecionado.`);
                        }}
                        className="px-2 py-1.5 rounded-lg border border-dashed border-[var(--cg-accent)]/60 bg-[var(--cg-surface-soft)] text-left flex flex-col gap-0.5"
                      >
                        <span className="truncate text-[11px] text-[var(--cg-ink)]">{cb.label}</span>
                        <span className="text-[9px] text-[var(--cg-ink-muted)]">
                          Importado · Fluxo {cb.flow}%
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Compact Unified Sliders (2x2 Grid) */}
                <div data-testid="pixel-brush-sliders" className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-x-2.5 gap-y-2">
                    <div className="space-y-0.5">
                      <label className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>Espessura</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">{brushSize}px</span>
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={96}
                        value={brushSize}
                        onChange={(e) => setBrushSize(Number(e.target.value))}
                        onDoubleClick={() => setBrushSize(8)}
                        style={{ ['--slider-progress' as string]: `${((brushSize - 1) / 95) * 100}%` }}
                        aria-label="Espessura do pincel"
                        className="odira-range odira-range-compact"
                      />
                    </div>

                    <div className="space-y-0.5">
                      <label className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>Fluxo</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">{brushFlow}%</span>
                      </label>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        value={brushFlow}
                        onChange={(e) => setBrushFlow(Number(e.target.value))}
                        onDoubleClick={() => setBrushFlow(100)}
                        style={{ ['--slider-progress' as string]: `${((brushFlow - 5) / 95) * 100}%` }}
                        aria-label="Fluxo de tinta"
                        className="odira-range odira-range-compact"
                      />
                    </div>

                    <div className="space-y-0.5">
                      <label className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>Opacidade</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          {Math.round(brushOpacity * 100)}%
                        </span>
                      </label>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={Math.round(brushOpacity * 100)}
                        onChange={(e) => setBrushOpacity(Number(e.target.value) / 100)}
                        onDoubleClick={() => setBrushOpacity(1)}
                        style={{
                          ['--slider-progress' as string]: `${((Math.round(brushOpacity * 100) - 10) / 90) * 100}%`,
                        }}
                        aria-label="Opacidade do traço"
                        className="odira-range odira-range-compact"
                      />
                    </div>

                    <div className="space-y-0.5">
                      <label className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>Estabilizador</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          {stabilizerPercent}%
                        </span>
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={85}
                        value={stabilizerPercent}
                        onChange={(e) => setStabilizerPercent(Number(e.target.value))}
                        onDoubleClick={() => setStabilizerPercent(25)}
                        style={{ ['--slider-progress' as string]: `${(stabilizerPercent / 85) * 100}%` }}
                        aria-label="Estabilizador"
                        className="odira-range odira-range-compact"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 pt-0.5 cursor-pointer text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={smoothingEnabled}
                      onChange={(e) => setSmoothingEnabled(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-[var(--border-subtle)] accent-[var(--accent-primary)]"
                    />
                    <span>Suavização inteligente</span>
                  </label>
                </div>
              </div>

              {/* Clean Canvas Background Section */}
              <div className="pt-2.5 border-t border-[var(--border-subtle)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] shrink-0">
                    Fundo
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { label: 'Transp.', value: 'transparent' },
                        { label: 'Claro', value: '#FFFFFF' },
                        { label: 'Escuro', value: '#18202C' },
                      ] as const
                    ).map((opt) => {
                      const isCurrent =
                        opt.value === 'transparent'
                          ? !activeProj.bgColor || activeProj.bgColor === 'transparent' || activeProj.bgColor === 'none'
                          : activeProj.bgColor?.toUpperCase() === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            onUpdatePaintProject(activeProj.id, (p) => ({ ...p, bgColor: opt.value }))
                          }
                          className={`px-1.5 py-0.5 rounded-md text-[10px] border transition-colors cursor-pointer ${
                            isCurrent
                              ? 'border-[var(--accent-primary)] bg-[var(--cg-accent-soft)] text-[var(--text-primary)] font-medium'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                    <label
                      title="Cor personalizada do fundo"
                      className="relative w-5 h-5 rounded-md border border-[var(--border-subtle)] cursor-pointer overflow-hidden shrink-0"
                      style={
                        !activeProj.bgColor || activeProj.bgColor === 'transparent' || activeProj.bgColor === 'none'
                          ? CHECKERBOARD_STYLE
                          : { backgroundColor: activeProj.bgColor }
                      }
                    >
                      <input
                        type="color"
                        aria-label="Cor de fundo da tela"
                        value={/^#[0-9a-f]{6}$/i.test(activeProj.bgColor) ? activeProj.bgColor : '#FFFFFF'}
                        onChange={(e) =>
                          onUpdatePaintProject(activeProj.id, (p) => ({ ...p, bgColor: e.target.value }))
                        }
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Layers & Layer Groups Panel */}
              <div className="pt-2.5 pb-6 border-t border-[var(--border-subtle)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> Camadas
                  </span>
                  <div className="flex items-center gap-1">
                    <AccessibleTooltip content="Criar grupo de camadas (Ctrl+G)" side="top">
                      <button
                        type="button"
                        onClick={addNewLayerGroup}
                        aria-label="Criar grupo de camadas (Ctrl+G)"
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Adicionar nova camada (Insert)" side="top">
                      <button
                        type="button"
                        onClick={addNewPaintLayer}
                        aria-label="Adicionar nova camada (Insert)"
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {activeProj.layers.map((layer, idx) => {
                    const parentGroup = layer.groupId
                      ? activeProj.layers.find((g) => g.id === layer.groupId && g.isGroup)
                      : undefined;
                    if (parentGroup?.collapsed) return null;

                    const isActive = layer.id === activeLayerId;

                    if (layer.isGroup) {
                      const childCount = activeProj.layers.filter((c) => c.groupId === layer.id).length;
                      return (
                        <div
                          key={layer.id}
                          className="p-2 rounded-xl border border-[var(--cg-accent)]/35 bg-[var(--cg-accent-soft)]/50 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdatePaintProject(activeProj.id, (p) => ({
                                  ...p,
                                  layers: p.layers.map((l) =>
                                    l.id === layer.id ? { ...l, collapsed: !l.collapsed } : l
                                  ),
                                }))
                              }
                              className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                            >
                              {layer.collapsed ? (
                                <Folder className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" />
                              ) : (
                                <FolderOpen className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" />
                              )}
                              <span className="truncate text-[11px] font-semibold text-[var(--cg-ink)]">
                                {layer.name}
                              </span>
                              <span className="text-[10px] text-[var(--cg-ink-muted)] font-mono">
                                ({childCount})
                              </span>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <AccessibleTooltip content={layer.visible ? 'Ocultar grupo' : 'Mostrar grupo'} side="top">
                                <button
                                  type="button"
                                  aria-label="Alternar visibilidade do grupo"
                                  onClick={() =>
                                    onUpdatePaintProject(activeProj.id, (p) => ({
                                      ...p,
                                      layers: p.layers.map((l) =>
                                        l.id === layer.id ? { ...l, visible: !l.visible } : l
                                      ),
                                    }))
                                  }
                                  className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                                >
                                  {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-40" />}
                                </button>
                              </AccessibleTooltip>
                              <AccessibleTooltip content="Remover grupo (mantém camadas)" side="top">
                                <button
                                  type="button"
                                  aria-label="Remover grupo"
                                  onClick={() =>
                                    onUpdatePaintProject(activeProj.id, (p) => ({
                                      ...p,
                                      layers: p.layers
                                        .filter((l) => l.id !== layer.id)
                                        .map((l) =>
                                          l.groupId === layer.id ? { ...l, groupId: undefined } : l
                                        ),
                                    }))
                                  }
                                  className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[#FCA5A5]"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </AccessibleTooltip>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={layer.id}
                        onClick={() => setActiveLayerId(layer.id)}
                        className={`p-2 rounded-xl border cursor-pointer space-y-1.5 transition-all ${
                          layer.groupId ? 'ml-4' : ''
                        } ${
                          isActive
                            ? 'border-[var(--accent-primary)] bg-[var(--cg-accent-soft)] shadow-sm'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 hover:border-[var(--accent-primary)]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-6 h-6 rounded-md border border-[var(--border-subtle)] shrink-0 flex items-center justify-center text-[9px] font-mono tabular-nums text-[var(--text-secondary)]"
                              style={CHECKERBOARD_STYLE}
                              title={`${layer.strokes.length} traço(s)`}
                            >
                              {layer.strokes.length > 0 ? (
                                <span className="px-1 rounded bg-black/60 text-white font-semibold">
                                  {layer.strokes.length}
                                </span>
                              ) : (
                                <span className="opacity-45">—</span>
                              )}
                            </span>
                            <span className="truncate font-medium text-[var(--text-primary)] text-[11px]">
                              {layer.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {idx > 0 && (
                              <AccessibleTooltip content="Subir camada" side="top">
                                <button
                                  type="button"
                                  aria-label="Subir camada"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onUpdatePaintProject(activeProj.id, (p) => {
                                      const copy = [...p.layers];
                                      const temp = copy[idx - 1];
                                      copy[idx - 1] = copy[idx];
                                      copy[idx] = temp;
                                      return { ...p, layers: copy };
                                    });
                                  }}
                                  className="text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] p-0.5"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                              </AccessibleTooltip>
                            )}
                            {idx < activeProj.layers.length - 1 && (
                              <AccessibleTooltip content="Descer camada" side="top">
                                <button
                                  type="button"
                                  aria-label="Descer camada"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onUpdatePaintProject(activeProj.id, (p) => {
                                      const copy = [...p.layers];
                                      const temp = copy[idx + 1];
                                      copy[idx + 1] = copy[idx];
                                      copy[idx] = temp;
                                      return { ...p, layers: copy };
                                    });
                                  }}
                                  className="text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] p-0.5"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </AccessibleTooltip>
                            )}
                            <AccessibleTooltip content="Duplicar camada" side="top">
                              <button
                                type="button"
                                aria-label="Duplicar camada"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const dup: VisualPaintLayer = {
                                    ...structuredClone(layer),
                                    id: generateId('lyr'),
                                    name: `${layer.name} cópia`,
                                  };
                                  onUpdatePaintProject(activeProj.id, (p) => ({
                                    ...p,
                                    layers: [
                                      ...p.layers.slice(0, idx + 1),
                                      dup,
                                      ...p.layers.slice(idx + 1),
                                    ],
                                  }));
                                }}
                                className="text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] p-0.5"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </AccessibleTooltip>
                            <AccessibleTooltip
                              content={layer.alphaLocked ? 'Alpha bloqueado (pinta apenas nos pixels existentes)' : 'Bloquear alpha'}
                              side="top"
                            >
                              <button
                                type="button"
                                aria-label={layer.alphaLocked ? 'Desbloquear alpha da camada' : 'Bloquear alpha da camada'}
                                aria-pressed={Boolean(layer.alphaLocked)}
                                data-testid={`layer-alpha-lock-${layer.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdatePaintProject(activeProj.id, (p) => ({
                                    ...p,
                                    layers: p.layers.map((l) =>
                                      l.id === layer.id ? { ...l, alphaLocked: !l.alphaLocked } : l
                                    ),
                                  }));
                                }}
                                className={`p-0.5 rounded transition-colors cursor-pointer ${
                                  layer.alphaLocked
                                    ? 'text-[var(--cg-accent)] bg-[var(--cg-accent)]/15'
                                    : 'text-[var(--cg-ink-muted)] opacity-55 hover:opacity-100 hover:text-[var(--cg-ink)]'
                                }`}
                              >
                                <Grid2x2 className="w-3 h-3" />
                              </button>
                            </AccessibleTooltip>
                            <AccessibleTooltip content={layer.locked ? 'Desbloquear' : 'Bloquear'} side="top">
                              <button
                                type="button"
                                aria-label={layer.locked ? 'Desbloquear camada' : 'Bloquear camada'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdatePaintProject(activeProj.id, (p) => ({
                                    ...p,
                                    layers: p.layers.map((l) =>
                                      l.id === layer.id ? { ...l, locked: !l.locked } : l
                                    ),
                                  }));
                                }}
                                className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                              >
                                {layer.locked ? (
                                  <Lock className="w-3 h-3 text-amber-500" />
                                ) : (
                                  <Unlock className="w-3 h-3 opacity-40 hover:opacity-100" />
                                )}
                              </button>
                            </AccessibleTooltip>
                            <AccessibleTooltip content={layer.visible ? 'Ocultar camada' : 'Mostrar camada'} side="top">
                              <button
                                type="button"
                                aria-label={layer.visible ? 'Ocultar camada' : 'Mostrar camada'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdatePaintProject(activeProj.id, (p) => ({
                                    ...p,
                                    layers: p.layers.map((l) =>
                                      l.id === layer.id ? { ...l, visible: !l.visible } : l
                                    ),
                                  }));
                                }}
                                className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                              >
                                {layer.visible ? (
                                  <Eye className="w-3 h-3" />
                                ) : (
                                  <EyeOff className="w-3 h-3 opacity-40" />
                                )}
                              </button>
                            </AccessibleTooltip>
                            {activeProj.layers.filter((l) => !l.isGroup).length > 1 && (
                              <AccessibleTooltip content="Remover camada" side="top">
                                <button
                                  type="button"
                                  aria-label="Remover camada"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onUpdatePaintProject(activeProj.id, (p) => ({
                                      ...p,
                                      layers: p.layers.filter((l) => l.id !== layer.id),
                                    }));
                                  }}
                                  className="text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] p-0.5"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </AccessibleTooltip>
                            )}
                          </div>
                        </div>

                        {isActive && (
                          <div className="space-y-1.5 pt-1.5 border-t border-[var(--cg-border)] text-[10px]">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[var(--cg-ink-muted)]">Mescla</span>
                              <select
                                value={layer.blendMode || 'source-over'}
                                onChange={(e) => {
                                  const bMode = e.target.value as GlobalCompositeOperation;
                                  onUpdatePaintProject(activeProj.id, (p) => ({
                                    ...p,
                                    layers: p.layers.map((l) =>
                                      l.id === layer.id ? { ...l, blendMode: bMode } : l
                                    ),
                                  }));
                                }}
                                className="px-1.5 py-0.5 rounded bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)] text-[10px]"
                              >
                                <option value="source-over">Normal</option>
                                <option value="multiply">Multiplicar</option>
                                <option value="screen">Tela</option>
                                <option value="overlay">Sobrepor</option>
                                <option value="lighter">Mais Claro</option>
                                <option value="darken">Escurecer</option>
                              </select>
                            </div>
                            {layerGroups.length > 0 && (
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[var(--cg-ink-muted)]">Grupo</span>
                                <select
                                  value={layer.groupId || ''}
                                  onChange={(e) => {
                                    const gId = e.target.value || undefined;
                                    onUpdatePaintProject(activeProj.id, (p) => ({
                                      ...p,
                                      layers: p.layers.map((l) =>
                                        l.id === layer.id ? { ...l, groupId: gId } : l
                                      ),
                                    }));
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)] text-[10px]"
                                >
                                  <option value="">Sem grupo</option>
                                  {layerGroups.map((g) => (
                                    <option key={g.id} value={g.id}>
                                      {g.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--cg-ink-muted)] shrink-0">Opacidade</span>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={Math.round(layer.opacity * 100)}
                                onChange={(e) => {
                                  const val = Number(e.target.value) / 100;
                                  onUpdatePaintProject(activeProj.id, (p) => ({
                                    ...p,
                                    layers: p.layers.map((l) =>
                                      l.id === layer.id ? { ...l, opacity: val } : l
                                    ),
                                  }));
                                }}
                                style={{
                                  ['--slider-progress' as string]: `${Math.round(layer.opacity * 100)}%`,
                                }}
                                aria-label={`Opacidade de ${layer.name}`}
                                className="odira-range odira-range-compact flex-1"
                              />
                              <span className="font-mono tabular-nums text-[10px] w-7 text-right">
                                {Math.round(layer.opacity * 100)}%
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              </>
              )}
            </div>
              );
            }}
          </CollapsibleInspectorPanel>
        </div>
      )}

      {mode === 'vector' && vectorProjectAdapter && activeProj && (
        <div className="flex-1 min-h-0 flex flex-col">
          <VectorCraftTab
            key={activeProj.id}
            project={vectorProjectAdapter}
            rigBones={activeProj.rigBones ?? []}
            onUpdateRigBones={handleUpdateRigBones}
            galleryItems={galleryItems}
            artboardFilterCss={vecFilterCss}
            artboardStrokePx={vecLayerStroke}
            onUpdate={(patch) => {
              onUpdatePaintProject(activeProj.id, (p) => ({
                ...p,
                vectorShapes: patch.vectorShapes ?? p.vectorShapes,
                bgColor: patch.bgColor ?? p.bgColor,
                updatedAt: new Date().toISOString(),
              }));
            }}
            onNotify={onNotify}
            onHistoryControlsChange={setVectorHistoryCtrl}
          />
        </div>
      )}

      {/* Compiled Vector Editing Tools Popover (Abrir SVG, Filtros, Exportação multi-formato) */}
      {vecToolsOpen &&
        mode === 'vector' &&
        activeProj &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9980]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setVecToolsOpen(false);
            }}
          >
            <div
              data-testid="vector-edit-tools-popover"
              role="dialog"
              aria-label="Ferramentas de edição vetorial"
              className="fixed right-3 top-14 sm:right-5 sm:top-16 w-[min(320px,calc(100vw-24px))] rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl p-3.5 space-y-3.5 text-xs z-[9981] max-h-[82dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--cg-border)]">
                <span className="font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--cg-accent-text)]" />
                  Edição SVG
                </span>
                <button
                  type="button"
                  onClick={() => setVecToolsOpen(false)}
                  aria-label="Fechar ferramentas de edição SVG"
                  className="p-1 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 1. Abrir SVG */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Abrir vetor
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => vecSvgFileRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] transition cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>Arquivo .SVG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVecToolsOpen(false);
                      setVecGalleryPickerOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] transition cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>Da Galeria</span>
                  </button>
                </div>
              </div>

              {/* 2. Filtros não-destrutivos */}
              <div className="space-y-2 pt-2 border-t border-[var(--cg-border)]">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    Filtros não-destrutivos
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setVecAdjContrast(100);
                      setVecAdjHue(0);
                      setVecAdjSaturate(100);
                      setVecAdjSepia(0);
                      setVecLayerShadow(0);
                      setVecLayerStroke(0);
                    }}
                    aria-label="Zerar filtros vetoriais"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] text-[var(--cg-accent-text)] hover:bg-white/10 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Zerar
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] text-[var(--cg-ink-muted)]">
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>Contraste</span>
                      <span className="font-mono">{vecAdjContrast}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={180}
                      value={vecAdjContrast}
                      onChange={(e) => setVecAdjContrast(Number(e.target.value))}
                      className="w-full accent-[var(--cg-accent)]"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>Matiz</span>
                      <span className="font-mono">{vecAdjHue}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={vecAdjHue}
                      onChange={(e) => setVecAdjHue(Number(e.target.value))}
                      className="w-full accent-[var(--cg-accent)]"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>Saturação</span>
                      <span className="font-mono">{vecAdjSaturate}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={200}
                      value={vecAdjSaturate}
                      onChange={(e) => setVecAdjSaturate(Number(e.target.value))}
                      className="w-full accent-[var(--cg-accent)]"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>Sépia</span>
                      <span className="font-mono">{vecAdjSepia}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={vecAdjSepia}
                      onChange={(e) => setVecAdjSepia(Number(e.target.value))}
                      className="w-full accent-[var(--cg-accent)]"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>Sombra</span>
                      <span className="font-mono">{vecLayerShadow}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={vecLayerShadow}
                      onChange={(e) => setVecLayerShadow(Number(e.target.value))}
                      className="w-full accent-[var(--cg-accent)]"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>Borda</span>
                      <span className="font-mono">{vecLayerStroke}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      value={vecLayerStroke}
                      onChange={(e) => setVecLayerStroke(Number(e.target.value))}
                      className="w-full accent-[var(--cg-accent)]"
                    />
                  </label>
                </div>
              </div>

              {/* 3. Exportação multi-formato */}
              <div className="space-y-1.5 pt-2 border-t border-[var(--cg-border)]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Exportar vetor
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    value={vecExportFmt}
                    onChange={(e) => setVecExportFmt(e.target.value as typeof vecExportFmt)}
                    aria-label="Formato de exportação vetorial"
                    className="flex-1 px-2.5 py-2 text-[11px] font-mono rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] uppercase focus:outline-none focus:border-[var(--cg-accent)]"
                  >
                    <option value="svg">SVG</option>
                    <option value="webp">WebP</option>
                    <option value="png">PNG</option>
                    <option value="jpeg">JPEG</option>
                    <option value="json">JSON</option>
                    <option value="pdf">PDF</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleVectorMultiFormatExport()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white font-semibold cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* SVG Gallery Picker Modal for Novo -> Vetor */}
      {vecGalleryPickerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9985] bg-black/75 flex items-center justify-center p-4"
            onClick={() => setVecGalleryPickerOpen(false)}
          >
            <div
              className="w-full max-w-xl max-h-[80vh] flex flex-col rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-[var(--cg-border)] flex items-center justify-between">
                <span className="text-sm font-semibold text-[var(--cg-ink)]">
                  Abrir SVG da Galeria
                </span>
                <button
                  type="button"
                  onClick={() => setVecGalleryPickerOpen(false)}
                  className="text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                >
                  Fechar
                </button>
              </div>
              <div className="p-4 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {(() => {
                  const svgItems = galleryItems.filter(
                    (i) => i.mimeType?.includes('svg') || /\.svg$/i.test(i.name)
                  );
                  if (svgItems.length === 0) {
                    return (
                      <div className="col-span-full py-10 text-center text-xs text-[var(--cg-ink-muted)]">
                        Nenhum arquivo .SVG encontrado na Galeria ainda.
                      </div>
                    );
                  }
                  return svgItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleVectorOpenGalleryItem(item)}
                      className="group relative aspect-square rounded-xl overflow-hidden border border-[var(--cg-border)] hover:border-[var(--cg-accent)] bg-black/20 cursor-pointer"
                    >
                      {item.thumbDataUrl ? (
                        <img
                          src={item.thumbDataUrl}
                          alt={item.name}
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)] px-1 text-center">
                          {item.name}
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-black/75 px-2 py-1 text-[10px] text-white truncate">
                        {item.name}
                      </div>
                    </button>
                  ));
                })()}
              </div>
            </div>
          </div>,
          document.body
        )}

      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const finalW = Math.max(8, Math.min(4096, Math.round(customCanvasW) || 64));
              const finalH = Math.max(8, Math.min(4096, Math.round(customCanvasH) || 64));
              const id = onCreatePaintProject(
                newMode,
                finalW,
                finalH,
                newName.trim() || 'Nova Arte'
              );
              onSelectPaintProject(id);
              setMode(newMode);
              setCreateOpen(false);
            }}
            className="w-full max-w-sm rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] p-5 space-y-4 text-xs"
          >
            <h3 className="text-sm font-semibold text-[var(--cg-ink)]">Novo Quadro de Arte</h3>
            <div className="space-y-1">
              <label className="text-[var(--cg-ink-muted)] block">Nome</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewMode('pixel')}
                className={`py-2 rounded-lg border font-medium cursor-pointer ${
                  newMode === 'pixel'
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                    : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                }`}
              >
                Pixel
              </button>
              <button
                type="button"
                onClick={() => setNewMode('vector')}
                className={`py-2 rounded-lg border font-medium cursor-pointer ${
                  newMode === 'vector'
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                    : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                }`}
              >
                Vetor SVG
              </button>
            </div>
            <div className="space-y-2">
              <label className="text-[var(--cg-ink-muted)] block">Dimensões</label>
              <select
                value={presetIdx}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  setPresetIdx(idx);
                  if (idx >= 0 && CANVAS_PRESETS[idx]) {
                    setCustomCanvasW(CANVAS_PRESETS[idx].w);
                    setCustomCanvasH(CANVAS_PRESETS[idx].h);
                  }
                }}
                aria-label="Preset de dimensões"
                className="w-full px-3 py-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              >
                {CANVAS_PRESETS.map((p, i) => (
                  <option key={p.label} value={i}>
                    {p.label}
                  </option>
                ))}
                <option value={-1}>Personalizado ({customCanvasW}×{customCanvasH})</option>
              </select>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--cg-ink-muted)] block">Largura (px)</span>
                  <input
                    type="number"
                    data-testid="custom-canvas-width"
                    min={8}
                    max={4096}
                    value={customCanvasW}
                    onChange={(e) => {
                      const w = Number(e.target.value);
                      setCustomCanvasW(w);
                      const matchIdx = CANVAS_PRESETS.findIndex((p) => p.w === w && p.h === customCanvasH);
                      setPresetIdx(matchIdx);
                    }}
                    aria-label="Largura personalizada em pixels"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--cg-ink-muted)] block">Altura (px)</span>
                  <input
                    type="number"
                    data-testid="custom-canvas-height"
                    min={8}
                    max={4096}
                    value={customCanvasH}
                    onChange={(e) => {
                      const h = Number(e.target.value);
                      setCustomCanvasH(h);
                      const matchIdx = CANVAS_PRESETS.findIndex((p) => p.w === customCanvasW && p.h === h);
                      setPresetIdx(matchIdx);
                    }}
                    aria-label="Altura personalizada em pixels"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] font-mono tabular-nums"
                  />
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3 py-1.5 rounded-lg text-[var(--cg-ink-muted)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--cg-accent)] text-white font-medium cursor-pointer"
              >
                Criar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
