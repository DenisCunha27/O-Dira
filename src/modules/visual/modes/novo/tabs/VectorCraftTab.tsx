import { useTouchPinchPan } from '../../../../../core/hooks/useTouchPinchPan';
import { AccessibleTooltip, ChromaticTrianglePicker, CollapsibleInspectorPanel } from '../../../../../shared/ui';
import { ReferenceImagePopup } from '../../../shared/ReferenceImagePopup';
import { MobileCompactToggleButton } from '../../../shared/MobileCompactToggleButton';
import {
  InspectorSiblingTabsHeader,
  StudioAdjustmentsPanel,
  type StudioInspectorTab,
} from '../../../shared/StudioAdjustmentsPanel';
import {
  buildStudioAdjustFilterCss,
  buildStudioAdjustTransformCss,
  DEFAULT_STUDIO_ADJUST,
  hasActiveStudioAdjustments,
  mergeCssFilters,
  type StudioAdjustState,
} from '../../../../../shared/utils/visualToolsHelpers';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent,
} from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Grid3X3,
  Hand,
  Hexagon,
  History,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Minus,
  MousePointer2,
  PanelRightClose,
  PenLine,
  PenTool,
  PictureInPicture2,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Spline,
  Square,
  Star,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  adjustHexLightness,
  resolveKritaVectorShortcut,
} from '../../../../../shared/utils/kritaShortcuts';
import {
  cycleMobileVectorGuideMode,
  MOBILE_VECTOR_DRAW_TOOLS,
  MOBILE_VECTOR_NAV_TOOLS,
  MOBILE_VECTOR_SHAPE_TOOLS,
  stepMobileToolGroup,
  type MobileVectorDrawToolId,
  type MobileVectorNavToolId,
  type MobileVectorShapeToolId,
} from '../../../../../shared/utils/pixelStudioHelpers';
import type {
  GalleryMediaItem,
  StudioProject,
  StudioVectorKind,
  StudioVectorShape,
} from '../../../../../core/types/vault';
import {
  buildPolygonPoints,
  buildVectorPathD,
  getStrokeDashArray,
  serializeVectorShapesToSvg,
} from '../../../../../shared/utils/craftLogic';
import {
  computeAlignedDeltas,
  computeDistributeDeltas,
  computeSnapGuides,
  flipVectorShape,
  recomputePathBounds,
  reorderById,
  resizeVectorShape,
  simplifyPathPoints,
  translateVectorShape,
  type AlignMode,
  type ResizeHandle,
  type SnapGuide,
} from '../../../../../shared/utils/studioLogic';
import { computeArtboardFit, computePointerZoomPan } from '../../../../../shared/utils/visualLogic';
import { triggerFileDownload } from '../../../../../core/store/vaultDb';
import { downloadImageAsWebp } from '../../../../../shared/utils/mediaConvert';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { useContextMenu, type ContextMenuEntry } from '../../../../../shared/ui/ContextMenu';

interface VectorCraftTabProps {
  project: StudioProject;
  onUpdate: (patch: Partial<StudioProject>) => void;
  onNotify: (msg: string) => void;
  galleryItems?: GalleryMediaItem[];
  artboardFilterCss?: string;
  artboardStrokePx?: number;
  onHistoryControlsChange?: (
    ctrl: { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void } | null
  ) => void;
}

type VTool = 'select' | 'pan' | 'pen' | 'freehand' | Exclude<StudioVectorKind, 'path'>;

const HANDLES: Array<{ id: ResizeHandle; cursor: string; getPos: (s: StudioVectorShape) => { x: number; y: number } }> = [
  { id: 'nw', cursor: 'nwse-resize', getPos: (s) => ({ x: s.x, y: s.y }) },
  { id: 'n', cursor: 'ns-resize', getPos: (s) => ({ x: s.x + s.width / 2, y: s.y }) },
  { id: 'ne', cursor: 'nesw-resize', getPos: (s) => ({ x: s.x + s.width, y: s.y }) },
  { id: 'e', cursor: 'ew-resize', getPos: (s) => ({ x: s.x + s.width, y: s.y + s.height / 2 }) },
  { id: 'se', cursor: 'nwse-resize', getPos: (s) => ({ x: s.x + s.width, y: s.y + s.height }) },
  { id: 's', cursor: 'ns-resize', getPos: (s) => ({ x: s.x + s.width / 2, y: s.y + s.height }) },
  { id: 'sw', cursor: 'nesw-resize', getPos: (s) => ({ x: s.x, y: s.y + s.height }) },
  { id: 'w', cursor: 'ew-resize', getPos: (s) => ({ x: s.x, y: s.y + s.height / 2 }) },
];

const KIND_LABELS: Record<StudioVectorKind, string> = {
  rect: 'Retângulo',
  ellipse: 'Elipse',
  star: 'Estrela',
  polygon: 'Polígono',
  line: 'Linha',
  path: 'Caminho',
  text: 'Texto',
};

function drawShapeOn2dContext(ctx: CanvasRenderingContext2D, s: StudioVectorShape) {
  const cx = s.x + s.width / 2;
  const cy = s.y + s.height / 2;
  ctx.save();
  if (s.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((s.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  ctx.beginPath();
  if (s.kind === 'ellipse') {
    ctx.ellipse(cx, cy, Math.max(1, s.width / 2), Math.max(1, s.height / 2), 0, 0, Math.PI * 2);
  } else if (s.kind === 'star' || s.kind === 'polygon') {
    const ptsStr = buildPolygonPoints(
      cx,
      cy,
      s.width / 2,
      s.height / 2,
      s.sides || (s.kind === 'star' ? 5 : 6),
      s.kind === 'star',
      s.innerRadius ?? 0.45
    );
    const pairs = ptsStr.trim().split(/\s+/);
    pairs.forEach((pair, idx) => {
      const [px, py] = pair.split(',').map(Number);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
  } else if (s.kind === 'path' && s.points && s.points.length >= 2) {
    const d = buildVectorPathD(s.points, Boolean(s.smooth), true);
    const path2d = new Path2D(d);
    ctx.fill(path2d);
    ctx.restore();
    return;
  } else {
    const r = Math.min(s.radius || 0, s.width / 2, s.height / 2);
    if (r > 0 && typeof ctx.roundRect === 'function') {
      ctx.roundRect(s.x, s.y, s.width, s.height, r);
    } else {
      ctx.rect(s.x, s.y, s.width, s.height);
    }
  }
  ctx.fill();
  ctx.restore();
}

function traceOuterContour(
  alphaData: Uint8ClampedArray,
  gridW: number,
  gridH: number
): Array<{ x: number; y: number }> {
  const isSolid = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= gridW || y >= gridH) return false;
    return alphaData[(y * gridW + x) * 4 + 3] > 120;
  };

  // Find topmost-leftmost solid pixel
  let startX = -1;
  let startY = -1;
  for (let y = 0; y < gridH && startX < 0; y++) {
    for (let x = 0; x < gridW; x++) {
      if (isSolid(x, y)) {
        startX = x;
        startY = y;
        break;
      }
    }
  }
  if (startX < 0) return [];

  // Moore-Neighbor clockwise contour tracing
  const dirs: Array<[number, number]> = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ];

  const contour: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];
  let cx = startX;
  let cy = startY;
  let backDir = 4; // came from left (outside)
  const maxSteps = gridW * gridH * 2;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    for (let k = 1; k <= 8; k++) {
      const di = (backDir + k) % 8;
      const nx = cx + dirs[di][0];
      const ny = cy + dirs[di][1];
      if (isSolid(nx, ny)) {
        cx = nx;
        cy = ny;
        backDir = (di + 4) % 8;
        if (cx === startX && cy === startY && contour.length > 2) {
          return contour;
        }
        contour.push({ x: cx, y: cy });
        found = true;
        break;
      }
    }
    if (!found) break;
  }
  return contour;
}

function performBooleanOperation(
  targets: StudioVectorShape[],
  op: 'union' | 'subtract'
): StudioVectorShape | null {
  if (targets.length < 2) return null;
  const base = targets[0];
  const pad = 24;
  const minX = Math.min(...targets.map((s) => s.x)) - pad;
  const minY = Math.min(...targets.map((s) => s.y)) - pad;
  const maxX = Math.max(...targets.map((s) => s.x + Math.max(4, s.width))) + pad;
  const maxY = Math.max(...targets.map((s) => s.y + Math.max(4, s.height))) + pad;
  const spanW = Math.max(10, maxX - minX);
  const spanH = Math.max(10, maxY - minY);

  const gridMax = 180;
  const scale = gridMax / Math.max(spanW, spanH);
  const gridW = Math.max(24, Math.ceil(spanW * scale) + 4);
  const gridH = Math.max(24, Math.ceil(spanH * scale) + 4);

  const canvas = document.createElement('canvas');
  canvas.width = gridW;
  canvas.height = gridH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.save();
  ctx.translate(2, 2);
  ctx.scale(scale, scale);
  ctx.translate(-minX, -minY);

  ctx.fillStyle = '#FFFFFF';
  ctx.globalCompositeOperation = 'source-over';
  drawShapeOn2dContext(ctx, base);

  for (let i = 1; i < targets.length; i++) {
    ctx.globalCompositeOperation = op === 'union' ? 'source-over' : 'destination-out';
    drawShapeOn2dContext(ctx, targets[i]);
  }
  ctx.restore();

  const img = ctx.getImageData(0, 0, gridW, gridH);
  const rawContour = traceOuterContour(img.data, gridW, gridH);
  if (rawContour.length < 3) return null;

  const worldPts = rawContour.map((p) => ({
    x: minX + (p.x - 2) / scale,
    y: minY + (p.y - 2) / scale,
  }));
  const simplified = simplifyPathPoints(worldPts, Math.max(3.5, Math.max(spanW, spanH) * 0.014)).map(
    (p) => ({ x: Math.round(p.x), y: Math.round(p.y) })
  );
  if (simplified.length < 3) return null;

  const result: StudioVectorShape = {
    id: generateId('vec'),
    name: op === 'union' ? `${base.name} (União)` : `${base.name} (Subtração)`,
    kind: 'path',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    fill: base.fill !== 'none' ? base.fill : base.stroke,
    stroke: base.stroke,
    strokeWidth: base.strokeWidth,
    opacity: base.opacity,
    rotation: 0,
    visible: true,
    locked: false,
    closed: true,
    smooth: true,
    dash: base.dash || 'solid',
    points: simplified,
  };
  return recomputePathBounds(result, simplified);
}

export function VectorCraftTab({
  project,
  onUpdate,
  onNotify,
  galleryItems = [],
  artboardFilterCss,
  artboardStrokePx = 0,
  onHistoryControlsChange,
}: VectorCraftTabProps) {
  const { openMenu } = useContextMenu();
  const [tool, setTool] = useState<VTool>('select');
  const [lastMobileNavTool, setLastMobileNavTool] = useState<MobileVectorNavToolId>('select');
  const [lastMobileDrawTool, setLastMobileDrawTool] = useState<MobileVectorDrawToolId>('pen');
  const [lastMobileShapeTool, setLastMobileShapeTool] = useState<MobileVectorShapeToolId>('rect');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingPathId, setEditingPathId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [activeColor, setActiveColor] = useState(project.vectorSwatches[0] || '#3B82F6');
  const [liveFreehand, setLiveFreehand] = useState<Array<{ x: number; y: number }> | null>(null);
  const [penPoints, setPenPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [penCursor, setPenCursor] = useState<{ x: number; y: number } | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [showGrid, setShowGrid] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [symmetryX, setSymmetryX] = useState(false);
  const [refSpawnSignal, setRefSpawnSignal] = useState(0);
  const [refOpenCount, setRefOpenCount] = useState(0);
  const svgImportRef = useRef<HTMLInputElement>(null);
  const [alignRelativeTo, setAlignRelativeTo] = useState<'selection' | 'canvas'>('selection');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const { touchHandlers: pinchPanHandlers } = useTouchPinchPan({
    onPinchZoom: (ratio) => setZoom((z) => Math.max(0.25, Math.min(5, +(z * ratio).toFixed(3)))),
    onPan: (dx, dy) => setPan((p) => ({ x: p.x + dx, y: p.y + dy })),
  });
  const [spaceDown, setSpaceDown] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<StudioInspectorTab>('colors');
  const [studioAdjust, setStudioAdjust] = useState<StudioAdjustState>(() => ({ ...DEFAULT_STUDIO_ADJUST }));
  const [styleOpen, setStyleOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);
  const [dropLayerId, setDropLayerId] = useState<string | null>(null);

  const [history, setHistory] = useState<StudioVectorShape[][]>([]);
  const [future, setFuture] = useState<StudioVectorShape[][]>([]);
  const clipboardRef = useRef<StudioVectorShape[]>([]);

  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const artboardHostRef = useRef<HTMLDivElement>(null);
  const [hostSize, setHostSize] = useState<{ w: number; h: number }>({ w: 620, h: 560 });
  const shapesRef = useRef(project.vectorShapes);
  shapesRef.current = project.vectorShapes;

  useEffect(() => {
    const el = artboardHostRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setHostSize({ w: r.width, h: r.height });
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
  }, []);

  const fitSize = useMemo(() => {
    const fit = computeArtboardFit({
      viewportWidth: hostSize.w,
      viewportHeight: hostSize.h,
      artboardWidth: project.width,
      artboardHeight: project.height,
      fillRatio: 0.8,
    });
    return {
      w: fit.width,
      h: fit.height,
      scale: fit.scale,
    };
  }, [hostSize.w, hostSize.h, project.width, project.height]);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [project.id, project.width, project.height]);

  const dragRef = useRef<
    | {
        mode: 'move';
        startX: number;
        startY: number;
        origShapes: Record<string, StudioVectorShape>;
      }
    | {
        mode: 'resize';
        handle: ResizeHandle;
        startX: number;
        startY: number;
        orig: StudioVectorShape;
      }
    | {
        mode: 'rotate';
        cx: number;
        cy: number;
        startAngle: number;
        origRotation: number;
        id: string;
      }
    | {
        mode: 'draw';
        kind: Exclude<StudioVectorKind, 'path'>;
        startX: number;
        startY: number;
        id: string;
        moved: boolean;
      }
    | {
        mode: 'node';
        shapeId: string;
        pointIndex: number;
      }
    | {
        mode: 'marquee';
        startX: number;
        startY: number;
      }
    | {
        mode: 'pan';
        clientX: number;
        clientY: number;
        origPan: { x: number; y: number };
      }
    | null
  >(null);

  const shapes = project.vectorShapes;
  const primaryId = selectedIds[selectedIds.length - 1] || null;
  const selected = useMemo(
    () => shapes.find((s) => s.id === primaryId) || null,
    [shapes, primaryId]
  );
  const selectedShapes = useMemo(
    () => shapes.filter((s) => selectedIds.includes(s.id)),
    [shapes, selectedIds]
  );

  // Clean up stale selection & reset history when switching projects
  const prevProjectIdRef = useRef(project.id);
  useEffect(() => {
    if (prevProjectIdRef.current !== project.id) {
      prevProjectIdRef.current = project.id;
      setHistory([]);
      setFuture([]);
    }
    setSelectedIds((prev) => prev.filter((id) => shapes.some((s) => s.id === id)));
    if (editingPathId && !shapes.some((s) => s.id === editingPathId)) setEditingPathId(null);
    if (editingTextId && !shapes.some((s) => s.id === editingTextId)) setEditingTextId(null);
  }, [project.id, shapes, editingPathId, editingTextId]);

  const pushHistory = useCallback((snapshot: StudioVectorShape[]) => {
    setHistory((h) => [...h.slice(-39), snapshot]);
    setFuture([]);
  }, []);

  const commitShapes = useCallback(
    (next: StudioVectorShape[], record = true) => {
      if (record) pushHistory(shapesRef.current);
      onUpdate({ vectorShapes: next });
    },
    [onUpdate, pushHistory]
  );

  const updateShape = useCallback(
    (id: string, patch: Partial<StudioVectorShape>, record = false) => {
      if (record) pushHistory(shapesRef.current);
      onUpdate({
        vectorShapes: shapesRef.current.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      });
    },
    [onUpdate, pushHistory]
  );

  const undo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [shapesRef.current, ...f.slice(0, 39)]);
    onUpdate({ vectorShapes: prev });
  }, [history, onUpdate]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-39), shapesRef.current]);
    onUpdate({ vectorShapes: next });
  }, [future, onUpdate]);

  const undoRef = useRef(undo);
  undoRef.current = undo;
  const redoRef = useRef(redo);
  redoRef.current = redo;

  useEffect(() => {
    if (!onHistoryControlsChange) return;
    onHistoryControlsChange({
      canUndo: history.length > 0,
      canRedo: future.length > 0,
      undo: () => undoRef.current(),
      redo: () => redoRef.current(),
    });
  }, [onHistoryControlsChange, history.length, future.length]);

  useEffect(() => {
    return () => {
      onHistoryControlsChange?.(null);
    };
  }, [onHistoryControlsChange]);

  const prevSelectedCountRef = useRef(0);
  useEffect(() => {
    if (selectedIds.length > 0 && prevSelectedCountRef.current === 0) {
      setStyleOpen(true);
    }
    prevSelectedCountRef.current = selectedIds.length;
  }, [selectedIds.length]);

  const [historyOpen, setHistoryOpen] = useState(false);

  const jumpHistoryStep = useCallback(
    (targetIdx: number) => {
      const timeline = [...history, shapesRef.current, ...future];
      if (targetIdx < 0 || targetIdx >= timeline.length) return;
      const target = timeline[targetIdx];
      setHistory(timeline.slice(0, targetIdx));
      setFuture(timeline.slice(targetIdx + 1));
      onUpdate({ vectorShapes: target });
    },
    [future, history, onUpdate]
  );

  const toSvgPt = useCallback(
    (clientX: number, clientY: number) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) {
        return { x: project.width / 2, y: project.height / 2 };
      }
      return {
        x: ((clientX - rect.left) / rect.width) * project.width,
        y: ((clientY - rect.top) / rect.height) * project.height,
      };
    },
    [project.width, project.height]
  );

  const makeDefaultShape = useCallback(
    (kind: Exclude<StudioVectorKind, 'path'>, x: number, y: number, w?: number, h?: number): StudioVectorShape => {
      const def = Math.round(Math.min(project.width, project.height) * 0.22);
      const width = w ?? (kind === 'text' ? Math.round(def * 1.4) : def);
      const height = h ?? (kind === 'line' ? 0 : kind === 'text' ? Math.round(def * 0.34) : def);
      return {
        id: generateId('vec'),
        name: KIND_LABELS[kind],
        kind,
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
        fill: kind === 'line' ? 'none' : activeColor,
        stroke: kind === 'line' ? activeColor : '#FFFFFF',
        strokeWidth: kind === 'line' ? 8 : 0,
        radius: kind === 'rect' ? 16 : 0,
        opacity: 1,
        rotation: 0,
        visible: true,
        locked: false,
        dash: 'solid',
        sides: kind === 'star' ? 5 : kind === 'polygon' ? 6 : undefined,
        innerRadius: kind === 'star' ? 0.45 : undefined,
        text: kind === 'text' ? 'Vetor' : undefined,
        fontSize: kind === 'text' ? Math.max(24, Math.round(def * 0.32)) : undefined,
        fontWeight: kind === 'text' ? 700 : undefined,
      };
    },
    [activeColor, project.height, project.width]
  );

  const addQuickShape = useCallback(
    (kind: Exclude<StudioVectorKind, 'path'>, cx = project.width / 2, cy = project.height / 2) => {
      const def = Math.round(Math.min(project.width, project.height) * 0.22);
      const offset = (shapesRef.current.length % 5) * 18 - 36;
      const s = makeDefaultShape(kind, cx - def / 2 + offset, cy - def / 2 + offset);
      commitShapes([...shapesRef.current, s]);
      setSelectedIds([s.id]);
      setEditingPathId(null);
      setTool('select');
    },
    [commitShapes, makeDefaultShape, project.height, project.width]
  );

  const finishPenPath = useCallback(
    (closed = false) => {
      if (penPoints.length >= 2) {
        const base: StudioVectorShape = {
          id: generateId('vec'),
          name: closed ? 'Forma livre' : 'Caminho',
          kind: 'path',
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          fill: closed ? activeColor : 'none',
          stroke: activeColor,
          strokeWidth: closed ? 0 : 8,
          opacity: 1,
          rotation: 0,
          visible: true,
          locked: false,
          closed,
          smooth: true,
          dash: 'solid',
          points: penPoints,
        };
        const created = recomputePathBounds(base, penPoints);
        commitShapes([...shapesRef.current, created]);
        setSelectedIds([created.id]);
        setEditingPathId(null);
      }
      setPenPoints([]);
      setPenCursor(null);
      setTool('select');
    },
    [activeColor, commitShapes, penPoints]
  );

  const deleteSelected = useCallback(
    (ids?: string[]) => {
      const targets = new Set(ids ?? selectedIds);
      if (targets.size === 0) return;
      const next = shapesRef.current.filter((s) => !targets.has(s.id) || s.locked);
      if (next.length === shapesRef.current.length) return;
      commitShapes(next);
      setSelectedIds((prev) => prev.filter((id) => !targets.has(id)));
      if (editingPathId && targets.has(editingPathId)) setEditingPathId(null);
    },
    [commitShapes, editingPathId, selectedIds]
  );

  const duplicateIds = useCallback(
    (ids: string[]) => {
      const items = shapesRef.current.filter((s) => ids.includes(s.id));
      if (items.length === 0) return;
      const clones = items.map((s) =>
        translateVectorShape(
          {
            ...s,
            id: generateId('vec'),
            name: `${s.name} cópia`,
            locked: false,
            points: s.points ? s.points.map((p) => ({ ...p })) : undefined,
          },
          32,
          32
        )
      );
      commitShapes([...shapesRef.current, ...clones]);
      setSelectedIds(clones.map((c) => c.id));
    },
    [commitShapes]
  );

  const reorderStep = useCallback(
    (id: string, mode: 'up' | 'down' | 'top' | 'bottom') => {
      const list = [...shapesRef.current];
      const idx = list.findIndex((s) => s.id === id);
      if (idx < 0) return;
      const [item] = list.splice(idx, 1);
      if (mode === 'up') list.splice(Math.min(list.length, idx + 1), 0, item);
      else if (mode === 'down') list.splice(Math.max(0, idx - 1), 0, item);
      else if (mode === 'top') list.push(item);
      else list.unshift(item);
      commitShapes(list);
    },
    [commitShapes]
  );

  const applyAlign = useCallback(
    (mode: AlignMode) => {
      const movable = selectedShapes.filter((s) => !s.locked);
      if (movable.length === 0) return;
      const canvasRect = { x: 0, y: 0, width: project.width, height: project.height };
      const deltas: Record<string, { dx: number; dy: number }> = {};

      if (alignRelativeTo === 'canvas' || movable.length === 1) {
        for (const s of movable) {
          const single = computeAlignedDeltas(
            [{ id: s.id, x: s.x, y: s.y, width: s.width, height: s.height }],
            mode,
            canvasRect
          );
          if (single[s.id]) deltas[s.id] = single[s.id];
        }
      } else {
        Object.assign(
          deltas,
          computeAlignedDeltas(
            movable.map((s) => ({ id: s.id, x: s.x, y: s.y, width: s.width, height: s.height })),
            mode,
            canvasRect
          )
        );
      }

      commitShapes(
        shapesRef.current.map((s) => {
          const d = deltas[s.id];
          return d ? translateVectorShape(s, d.dx, d.dy) : s;
        })
      );
    },
    [alignRelativeTo, commitShapes, project.height, project.width, selectedShapes]
  );

  const applyBoolean = useCallback(
    (op: 'union' | 'subtract') => {
      const targets = selectedShapes.filter((s) => !s.locked && s.kind !== 'line' && s.kind !== 'text');
      if (targets.length < 2) {
        onNotify('Selecione 2 ou mais formas para operação booleana.');
        return;
      }
      const merged = performBooleanOperation(targets, op);
      if (!merged) {
        onNotify(
          op === 'subtract'
            ? 'A subtração removeu toda a área da forma base.'
            : 'Não foi possível unir as formas selecionadas.'
        );
        return;
      }
      const removeSet = new Set(targets.map((t) => t.id));
      const firstIdx = shapesRef.current.findIndex((s) => removeSet.has(s.id));
      const remaining = shapesRef.current.filter((s) => !removeSet.has(s.id));
      const insertAt = firstIdx >= 0 ? Math.min(firstIdx, remaining.length) : remaining.length;
      remaining.splice(insertAt, 0, merged);
      commitShapes(remaining);
      setSelectedIds([merged.id]);
      setEditingPathId(merged.id);
      onNotify(op === 'union' ? 'Formas unidas em caminho vetorial.' : 'Subtração booleana aplicada.');
    },
    [commitShapes, onNotify, selectedShapes]
  );

  const applyDistribute = useCallback(
    (axis: 'x' | 'y') => {
      const movable = selectedShapes.filter((s) => !s.locked);
      if (movable.length < 3) return;
      const deltas = computeDistributeDeltas(
        movable.map((s) => ({ id: s.id, x: s.x, y: s.y, width: s.width, height: s.height })),
        axis
      );
      commitShapes(
        shapesRef.current.map((s) => {
          const d = deltas[s.id];
          return d ? translateVectorShape(s, d.dx, d.dy) : s;
        })
      );
    },
    [commitShapes, selectedShapes]
  );

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onNativeWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const host = artboardHostRef.current ?? el;
      const rect = host.getBoundingClientRect();
      const curZoom = zoomRef.current;
      const curPan = panRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = Math.max(0.25, Math.min(5, Number((curZoom * factor).toFixed(3))));
      if (nextZoom === curZoom) return;
      const nextPan = computePointerZoomPan({
        offsetFromCenterX: e.clientX - (rect.left + rect.width / 2),
        offsetFromCenterY: e.clientY - (rect.top + rect.height / 2),
        currentZoom: curZoom,
        nextZoom,
        currentPan: curPan,
      });
      setZoom(nextZoom);
      setPan({ x: Math.round(nextPan.x), y: Math.round(nextPan.y) });
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  // Full keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpaceDown(true);
        return;
      }
      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === '0') {
        e.preventDefault();
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && key === 'a' && !e.shiftKey) {
        e.preventDefault();
        setSelectedIds(shapesRef.current.filter((s) => s.visible !== false && !s.locked).map((s) => s.id));
        return;
      }
      if (mod && key === 'c' && selectedIds.length > 0) {
        e.preventDefault();
        clipboardRef.current = shapesRef.current
          .filter((s) => selectedIds.includes(s.id))
          .map((s) => ({ ...s, points: s.points ? s.points.map((p) => ({ ...p })) : undefined }));
        onNotify(`${clipboardRef.current.length} forma(s) copiada(s).`);
        return;
      }
      if (mod && key === 'v' && clipboardRef.current.length > 0) {
        e.preventDefault();
        const pasted = clipboardRef.current.map((s) =>
          translateVectorShape(
            {
              ...s,
              id: generateId('vec'),
              locked: false,
              points: s.points ? s.points.map((p) => ({ ...p })) : undefined,
            },
            36,
            36
          )
        );
        clipboardRef.current = pasted;
        commitShapes([...shapesRef.current, ...pasted]);
        setSelectedIds(pasted.map((p) => p.id));
        return;
      }
      if (mod && key === 'd' && selectedIds.length > 0) {
        e.preventDefault();
        duplicateIds(selectedIds);
        return;
      }
      if (mod && e.key === ']' && primaryId) {
        e.preventDefault();
        reorderStep(primaryId, e.shiftKey ? 'top' : 'up');
        return;
      }
      if (mod && e.key === '[' && primaryId) {
        e.preventDefault();
        reorderStep(primaryId, e.shiftKey ? 'bottom' : 'down');
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0 && !editingTextId) {
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (e.key === 'Enter' && tool === 'pen' && penPoints.length >= 2) {
        e.preventDefault();
        finishPenPath(false);
        return;
      }
      if (e.key === 'Escape') {
        if (tool === 'pen' && penPoints.length >= 2) {
          finishPenPath(false);
        } else {
          setPenPoints([]);
          setPenCursor(null);
          setEditingPathId(null);
          setEditingTextId(null);
          setTool('select');
          if (tool === 'select') setSelectedIds([]);
        }
        return;
      }
      if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
        selectedIds.length > 0 &&
        !editingTextId
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 16 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        commitShapes(
          shapesRef.current.map((s) =>
            selectedIds.includes(s.id) && !s.locked ? translateVectorShape(s, dx, dy) : s
          )
        );
        return;
      }

      const kritaAction = resolveKritaVectorShortcut({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        targetTagName: tag,
        targetIsContentEditable: (e.target as HTMLElement)?.isContentEditable,
      });
      if (kritaAction) {
        e.preventDefault();
        switch (kritaAction.type) {
          case 'tool':
            setTool(kritaAction.tool);
            if (kritaAction.tool !== 'select') setEditingPathId(null);
            break;
          case 'toggleSymmetry':
            setSymmetryX((v) => !v);
            break;
          case 'toggleGrid':
            setShowGrid((v) => !v);
            break;
          case 'toggleRef':
            setRefSpawnSignal((n) => n + 1);
            break;
          case 'deselect':
            setSelectedIds([]);
            setEditingPathId(null);
            break;
          case 'colorValue':
            setActiveColor((c) => adjustHexLightness(c, kritaAction.delta));
            break;
          case 'zoom':
            if (kritaAction.mode === 'in') {
              setZoom((z) => Math.min(5, Number((z * 1.15).toFixed(3))));
            } else if (kritaAction.mode === 'out') {
              setZoom((z) => Math.max(0.25, Number((z / 1.15).toFixed(3))));
            } else if (kritaAction.mode === '100') {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            } else {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }
            break;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    commitShapes,
    deleteSelected,
    duplicateIds,
    editingTextId,
    finishPenPath,
    onNotify,
    penPoints.length,
    primaryId,
    redo,
    reorderStep,
    selectedIds,
    tool,
    undo,
  ]);

  const handleExportSvg = () => {
    const svg = serializeVectorShapesToSvg(shapes, project.width, project.height, project.bgColor);
    triggerFileDownload(`${project.name || 'vetor'}.svg`, svg, 'image/svg+xml;charset=utf-8');
    onNotify('SVG exportado.');
  };

  const handleExportPng = (transparent = false) => {
    const svg = serializeVectorShapesToSvg(
      shapes,
      project.width,
      project.height,
      transparent ? 'none' : project.bgColor
    );
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = async () => {
      try {
        const c = document.createElement('canvas');
        c.width = project.width;
        c.height = project.height;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0);
          await downloadImageAsWebp(
            `${project.name || 'vetor'}${transparent ? '-transparente' : ''}`,
            c
          );
          onNotify(transparent ? 'WebP transparente exportado.' : 'WebP exportado.');
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const openShapeMenu = (e: ReactMouseEvent, shape: StudioVectorShape) => {
    e.preventDefault();
    e.stopPropagation();
    const activeSet = selectedIds.includes(shape.id) ? selectedIds : [shape.id];
    if (!selectedIds.includes(shape.id)) setSelectedIds([shape.id]);

    const entries: ContextMenuEntry[] = [
      ...(shape.kind === 'path' && !shape.locked
        ? [
            {
              id: 'edit_nodes',
              label: editingPathId === shape.id ? 'Concluir nós' : 'Editar nós do caminho',
              icon: <Spline className="w-3.5 h-3.5" />,
              onSelect: () => setEditingPathId(editingPathId === shape.id ? null : shape.id),
            },
            { type: 'divider' as const, id: 'd_nodes' },
          ]
        : []),
      ...(shape.kind === 'text' && !shape.locked
        ? [
            {
              id: 'edit_txt',
              label: 'Editar texto',
              icon: <Type className="w-3.5 h-3.5" />,
              onSelect: () => setEditingTextId(shape.id),
            },
          ]
        : []),
      {
        id: 'dup',
        label: activeSet.length > 1 ? `Duplicar (${activeSet.length})` : 'Duplicar',
        icon: <Copy className="w-3.5 h-3.5" />,
        shortcut: 'Ctrl+D',
        onSelect: () => duplicateIds(activeSet),
      },
      {
        id: 'copy',
        label: 'Copiar',
        shortcut: 'Ctrl+C',
        onSelect: () => {
          clipboardRef.current = shapesRef.current
            .filter((s) => activeSet.includes(s.id))
            .map((s) => ({ ...s, points: s.points ? s.points.map((p) => ({ ...p })) : undefined }));
          onNotify('Copiado.');
        },
      },
      { type: 'divider', id: 'd_order' },
      {
        id: 'top',
        label: 'Trazer ao topo',
        icon: <ArrowUpToLine className="w-3.5 h-3.5" />,
        onSelect: () => reorderStep(shape.id, 'top'),
      },
      {
        id: 'up',
        label: 'Trazer para frente',
        icon: <ArrowUp className="w-3.5 h-3.5" />,
        shortcut: 'Ctrl+]',
        onSelect: () => reorderStep(shape.id, 'up'),
      },
      {
        id: 'down',
        label: 'Enviar para trás',
        icon: <ArrowDown className="w-3.5 h-3.5" />,
        shortcut: 'Ctrl+[',
        onSelect: () => reorderStep(shape.id, 'down'),
      },
      {
        id: 'bottom',
        label: 'Enviar ao fundo',
        icon: <ArrowDownToLine className="w-3.5 h-3.5" />,
        onSelect: () => reorderStep(shape.id, 'bottom'),
      },
      { type: 'divider', id: 'd_xf' },
      {
        id: 'flip_h',
        label: 'Inverter horizontal',
        icon: <FlipHorizontal2 className="w-3.5 h-3.5" />,
        onSelect: () =>
          commitShapes(
            shapesRef.current.map((s) => (s.id === shape.id ? flipVectorShape(s, 'h') : s))
          ),
      },
      {
        id: 'flip_v',
        label: 'Inverter vertical',
        icon: <FlipVertical2 className="w-3.5 h-3.5" />,
        onSelect: () =>
          commitShapes(
            shapesRef.current.map((s) => (s.id === shape.id ? flipVectorShape(s, 'v') : s))
          ),
      },
      {
        id: 'center_canvas',
        label: 'Centralizar na tela',
        icon: <AlignCenterHorizontal className="w-3.5 h-3.5" />,
        onSelect: () => {
          const dx = Math.round(project.width / 2 - (shape.x + shape.width / 2));
          const dy = Math.round(project.height / 2 - (shape.y + shape.height / 2));
          commitShapes(
            shapesRef.current.map((s) =>
              s.id === shape.id ? translateVectorShape(s, dx, dy) : s
            )
          );
        },
      },
      { type: 'divider', id: 'd_state' },
      {
        id: 'lock',
        label: shape.locked ? 'Destravar' : 'Travar',
        icon: shape.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />,
        onSelect: () => updateShape(shape.id, { locked: !shape.locked }, true),
      },
      {
        id: 'vis',
        label: shape.visible === false ? 'Mostrar' : 'Ocultar',
        icon: shape.visible === false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />,
        onSelect: () => updateShape(shape.id, { visible: shape.visible === false }, true),
      },
      { type: 'divider', id: 'd_del' },
      {
        id: 'del',
        label: activeSet.length > 1 ? `Excluir (${activeSet.length})` : 'Excluir',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        shortcut: 'Del',
        danger: true,
        onSelect: () => deleteSelected(activeSet),
      },
    ];
    openMenu(e, entries, shape.name);
  };

  const openCanvasMenu = (e: ReactMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const pt = toSvgPt(e.clientX, e.clientY);
    const entries: ContextMenuEntry[] = [
      ...(clipboardRef.current.length > 0
        ? [
            {
              id: 'paste',
              label: 'Colar',
              shortcut: 'Ctrl+V',
              onSelect: () => {
                const base = clipboardRef.current[0];
                const dx = Math.round(pt.x - (base.x + base.width / 2));
                const dy = Math.round(pt.y - (base.y + base.height / 2));
                const pasted = clipboardRef.current.map((s) =>
                  translateVectorShape(
                    {
                      ...s,
                      id: generateId('vec'),
                      locked: false,
                      points: s.points ? s.points.map((p) => ({ ...p })) : undefined,
                    },
                    dx,
                    dy
                  )
                );
                commitShapes([...shapesRef.current, ...pasted]);
                setSelectedIds(pasted.map((p) => p.id));
              },
            },
            { type: 'divider' as const, id: 'd_paste' },
          ]
        : []),
      { id: 'add_r', label: 'Retângulo', icon: <Square className="w-3.5 h-3.5" />, onSelect: () => addQuickShape('rect', pt.x, pt.y) },
      { id: 'add_o', label: 'Elipse', icon: <Circle className="w-3.5 h-3.5" />, onSelect: () => addQuickShape('ellipse', pt.x, pt.y) },
      { id: 'add_s', label: 'Estrela', icon: <Star className="w-3.5 h-3.5" />, onSelect: () => addQuickShape('star', pt.x, pt.y) },
      { id: 'add_t', label: 'Texto', icon: <Type className="w-3.5 h-3.5" />, onSelect: () => addQuickShape('text', pt.x, pt.y) },
      { type: 'divider', id: 'd_sel' },
      {
        id: 'sel_all',
        label: 'Selecionar tudo',
        shortcut: 'Ctrl+A',
        onSelect: () => setSelectedIds(shapes.filter((s) => s.visible !== false && !s.locked).map((s) => s.id)),
      },
      {
        id: 'grid',
        label: showGrid ? 'Ocultar grade' : 'Mostrar grade',
        icon: <Grid3X3 className="w-3.5 h-3.5" />,
        active: showGrid,
        onSelect: () => setShowGrid((v) => !v),
      },
      {
        id: 'reset_z',
        label: 'Ajustar zoom',
        shortcut: '0',
        icon: <RotateCcw className="w-3.5 h-3.5" />,
        onSelect: () => {
          setZoom(1);
          setPan({ x: 0, y: 0 });
        },
      },
      {
        id: 'undo_ctx',
        label: 'Desfazer',
        shortcut: 'Ctrl+Z',
        icon: <Undo2 className="w-3.5 h-3.5" />,
        disabled: history.length === 0,
        onSelect: () => undo(),
      },
      {
        id: 'clear_layer',
        label: 'Limpar Camada',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        danger: true,
        disabled: shapes.length === 0,
        onSelect: () => {
          if (selectedIds.length > 0) {
            const del = new Set(selectedIds);
            commitShapes(shapes.filter((s) => !del.has(s.id)));
            setSelectedIds([]);
          } else {
            commitShapes([]);
            setSelectedIds([]);
          }
        },
      },
      { type: 'divider', id: 'd_exp' },
      { id: 'exp_svg', label: 'Baixar SVG', icon: <Download className="w-3.5 h-3.5" />, onSelect: handleExportSvg },
      { id: 'exp_png', label: 'Baixar PNG', icon: <Download className="w-3.5 h-3.5" />, onSelect: () => handleExportPng(false) },
      { id: 'exp_png_t', label: 'Baixar PNG transparente', icon: <Download className="w-3.5 h-3.5" />, onSelect: () => handleExportPng(true) },
    ];
    openMenu(e, entries, 'Editor Vetorial');
  };

  const handleSvgPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button === 2) return;
    if (tool === 'pan' || spaceDown || e.button === 1) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        mode: 'pan',
        clientX: e.clientX,
        clientY: e.clientY,
        origPan: { ...pan },
      };
      return;
    }

    const pt = toSvgPt(e.clientX, e.clientY);

    if (tool === 'pen') {
      // Close if clicking near first point
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        if (Math.hypot(pt.x - first.x, pt.y - first.y) < Math.max(14, project.width * 0.02)) {
          finishPenPath(true);
          return;
        }
      }
      setPenPoints((prev) => [...prev, { x: Math.round(pt.x), y: Math.round(pt.y) }]);
      return;
    }

    if (tool === 'freehand') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setLiveFreehand([pt]);
      return;
    }

    if (tool !== 'select') {
      // Click-and-drag shape creation
      e.currentTarget.setPointerCapture(e.pointerId);
      const created = makeDefaultShape(tool, pt.x, pt.y, 4, 4);
      pushHistory(shapesRef.current);
      onUpdate({ vectorShapes: [...shapesRef.current, created] });
      setSelectedIds([created.id]);
      dragRef.current = {
        mode: 'draw',
        kind: tool,
        startX: pt.x,
        startY: pt.y,
        id: created.id,
        moved: false,
      };
      return;
    }

    // Empty artboard click -> start marquee box select
    if (e.target === e.currentTarget || (e.target as SVGElement).dataset?.bg === '1') {
      if (!e.shiftKey) setSelectedIds([]);
      setEditingPathId(null);
      setEditingTextId(null);
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { mode: 'marquee', startX: pt.x, startY: pt.y };
      setMarquee({ x: pt.x, y: pt.y, w: 0, h: 0 });
    }
  };

  const handleSvgPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const pt = toSvgPt(e.clientX, e.clientY);

    if (tool === 'pen') {
      setPenCursor(pt);
    }

    if (tool === 'freehand' && liveFreehand) {
      const last = liveFreehand[liveFreehand.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 3) {
        setLiveFreehand((prev) => (prev ? [...prev, pt] : null));
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;

    if (drag.mode === 'pan') {
      setPan({
        x: drag.origPan.x + (e.clientX - drag.clientX),
        y: drag.origPan.y + (e.clientY - drag.clientY),
      });
      return;
    }

    if (drag.mode === 'marquee') {
      const x = Math.min(drag.startX, pt.x);
      const y = Math.min(drag.startY, pt.y);
      const w = Math.abs(pt.x - drag.startX);
      const h = Math.abs(pt.y - drag.startY);
      setMarquee({ x, y, w, h });
      if (w > 6 || h > 6) {
        const hits = shapesRef.current
          .filter(
            (s) =>
              s.visible !== false &&
              !s.locked &&
              s.x + s.width >= x &&
              s.x <= x + w &&
              s.y + s.height >= y &&
              s.y <= y + h
          )
          .map((s) => s.id);
        setSelectedIds(hits);
      }
      return;
    }

    if (drag.mode === 'draw') {
      let dx = pt.x - drag.startX;
      let dy = pt.y - drag.startY;
      if (Math.hypot(dx, dy) > 8) drag.moved = true;
      if (e.shiftKey && drag.kind !== 'line') {
        const side = Math.max(Math.abs(dx), Math.abs(dy));
        dx = dx < 0 ? -side : side;
        dy = dy < 0 ? -side : side;
      }
      if (drag.kind === 'line') {
        updateShape(drag.id, { width: Math.round(dx), height: Math.round(dy) });
      } else {
        const nx = dx < 0 ? drag.startX + dx : drag.startX;
        const ny = dy < 0 ? drag.startY + dy : drag.startY;
        const nw = Math.max(8, Math.abs(dx));
        const nh = Math.max(8, Math.abs(dy));
        updateShape(drag.id, {
          x: Math.round(nx),
          y: Math.round(ny),
          width: Math.round(nw),
          height: Math.round(nh),
          ...(drag.kind === 'text' ? { fontSize: Math.max(16, Math.round(nh * 0.72)) } : {}),
        });
      }
      return;
    }

    if (drag.mode === 'move') {
      let dx = pt.x - drag.startX;
      let dy = pt.y - drag.startY;
      const movedIds = Object.keys(drag.origShapes);
      const movedOrig = Object.values(drag.origShapes);
      if (snapEnabled && !e.altKey && movedOrig.length > 0) {
        const minX = Math.min(...movedOrig.map((s) => s.x)) + dx;
        const minY = Math.min(...movedOrig.map((s) => s.y)) + dy;
        const maxX = Math.max(...movedOrig.map((s) => s.x + s.width)) + dx;
        const maxY = Math.max(...movedOrig.map((s) => s.y + s.height)) + dy;
        const targets = [
          { x: 0, y: 0, width: project.width, height: project.height },
          ...shapesRef.current
            .filter((s) => !movedIds.includes(s.id) && s.visible !== false)
            .map((s) => ({ x: s.x, y: s.y, width: s.width, height: s.height })),
        ];
        const snap = computeSnapGuides(
          { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
          targets,
          Math.max(8, project.width * 0.012)
        );
        dx += snap.x - minX;
        dy += snap.y - minY;
        setSnapGuides(snap.guides);
      } else {
        setSnapGuides([]);
      }
      onUpdate({
        vectorShapes: shapesRef.current.map((s) => {
          const orig = drag.origShapes[s.id];
          return orig ? translateVectorShape(orig, dx, dy) : s;
        }),
      });
      return;
    }

    if (drag.mode === 'resize') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      const resized = resizeVectorShape(drag.orig, drag.handle, dx, dy, e.shiftKey);
      onUpdate({
        vectorShapes: shapesRef.current.map((s) => (s.id === resized.id ? resized : s)),
      });
      return;
    }

    if (drag.mode === 'rotate') {
      const angle = (Math.atan2(pt.y - drag.cy, pt.x - drag.cx) * 180) / Math.PI;
      let nextRot = Math.round(drag.origRotation + (angle - drag.startAngle));
      if (e.shiftKey) nextRot = Math.round(nextRot / 15) * 15;
      while (nextRot > 180) nextRot -= 360;
      while (nextRot < -180) nextRot += 360;
      updateShape(drag.id, { rotation: nextRot });
      return;
    }

    if (drag.mode === 'node') {
      onUpdate({
        vectorShapes: shapesRef.current.map((s) => {
          if (s.id !== drag.shapeId || !s.points) return s;
          const nextPts = s.points.map((p, i) =>
            i === drag.pointIndex ? { x: Math.round(pt.x), y: Math.round(pt.y) } : p
          );
          return recomputePathBounds(s, nextPts);
        }),
      });
    }
  };

  const mirrorShapeAcrossCenter = useCallback(
    (s: StudioVectorShape): StudioVectorShape => {
      const mirroredBase: StudioVectorShape = {
        ...s,
        id: generateId('vec'),
        name: `${s.name} (Esp.)`,
        x: Math.round(project.width - (s.x + s.width)),
        rotation: s.rotation ? -s.rotation : 0,
        points: s.points
          ? s.points.map((p) => ({ x: Math.round(project.width - p.x), y: p.y }))
          : undefined,
      };
      if (mirroredBase.kind === 'path' && mirroredBase.points) {
        return recomputePathBounds(mirroredBase, mirroredBase.points);
      }
      if (mirroredBase.kind === 'line') {
        return {
          ...mirroredBase,
          x: Math.round(project.width - s.x),
          width: -s.width,
        };
      }
      return mirroredBase;
    },
    [project.width]
  );

  const handleImportSvgFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
        const root = doc.querySelector('svg');
        if (!root) {
          onNotify('SVG inválido.');
          return;
        }
        const vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
        const srcW = vb.length === 4 && vb[2] > 0 ? vb[2] : Number(root.getAttribute('width')) || project.width;
        const srcH = vb.length === 4 && vb[3] > 0 ? vb[3] : Number(root.getAttribute('height')) || project.height;
        const vbX = vb.length === 4 && Number.isFinite(vb[0]) ? vb[0] : 0;
        const vbY = vb.length === 4 && Number.isFinite(vb[1]) ? vb[1] : 0;
        const scale = Math.min((project.width * 0.85) / Math.max(1, srcW), (project.height * 0.85) / Math.max(1, srcH));
        const offX = (project.width - srcW * scale) / 2;
        const offY = (project.height - srcH * scale) / 2;
        const mapX = (v: number) => Math.round((v - vbX) * scale + offX);
        const mapY = (v: number) => Math.round((v - vbY) * scale + offY);

        const imported: StudioVectorShape[] = [];
        const nodes = root.querySelectorAll('rect, ellipse, circle, line, polygon, polyline, text');
        nodes.forEach((el, idx) => {
          const tag = el.tagName.toLowerCase();
          const fillAttr = el.getAttribute('fill') || '#3B82F6';
          const strokeAttr = el.getAttribute('stroke') || 'none';
          const sw = Math.max(0, Math.round((Number(el.getAttribute('stroke-width')) || (strokeAttr !== 'none' ? 2 : 0)) * scale));
          const op = Number(el.getAttribute('opacity') || 1);
          if (tag === 'rect') {
            const x = Number(el.getAttribute('x')) || 0;
            const y = Number(el.getAttribute('y')) || 0;
            const w = Number(el.getAttribute('width')) || 0;
            const h = Number(el.getAttribute('height')) || 0;
            if (w <= 0 || h <= 0) return;
            imported.push({
              id: generateId('vec'),
              name: `Retângulo ${idx + 1}`,
              kind: 'rect',
              x: mapX(x),
              y: mapY(y),
              width: Math.max(4, Math.round(w * scale)),
              height: Math.max(4, Math.round(h * scale)),
              radius: Math.round((Number(el.getAttribute('rx')) || 0) * scale),
              fill: fillAttr,
              stroke: strokeAttr === 'none' ? '#FFFFFF' : strokeAttr,
              strokeWidth: strokeAttr === 'none' ? 0 : sw,
              opacity: Number.isFinite(op) ? op : 1,
              rotation: 0,
              visible: true,
              locked: false,
              dash: 'solid',
            });
          } else if (tag === 'circle' || tag === 'ellipse') {
            const cx = Number(el.getAttribute('cx')) || 0;
            const cy = Number(el.getAttribute('cy')) || 0;
            const rx = tag === 'circle' ? Number(el.getAttribute('r')) || 0 : Number(el.getAttribute('rx')) || 0;
            const ry = tag === 'circle' ? rx : Number(el.getAttribute('ry')) || 0;
            if (rx <= 0 || ry <= 0) return;
            imported.push({
              id: generateId('vec'),
              name: `Elipse ${idx + 1}`,
              kind: 'ellipse',
              x: mapX(cx - rx),
              y: mapY(cy - ry),
              width: Math.max(4, Math.round(rx * 2 * scale)),
              height: Math.max(4, Math.round(ry * 2 * scale)),
              fill: fillAttr,
              stroke: strokeAttr === 'none' ? '#FFFFFF' : strokeAttr,
              strokeWidth: strokeAttr === 'none' ? 0 : sw,
              opacity: Number.isFinite(op) ? op : 1,
              rotation: 0,
              visible: true,
              locked: false,
              dash: 'solid',
            });
          } else if (tag === 'line') {
            const x1 = Number(el.getAttribute('x1')) || 0;
            const y1 = Number(el.getAttribute('y1')) || 0;
            const x2 = Number(el.getAttribute('x2')) || 0;
            const y2 = Number(el.getAttribute('y2')) || 0;
            imported.push({
              id: generateId('vec'),
              name: `Linha ${idx + 1}`,
              kind: 'line',
              x: mapX(x1),
              y: mapY(y1),
              width: Math.round((x2 - x1) * scale),
              height: Math.round((y2 - y1) * scale),
              fill: 'none',
              stroke: strokeAttr === 'none' ? '#FFFFFF' : strokeAttr,
              strokeWidth: Math.max(2, sw || 4),
              opacity: Number.isFinite(op) ? op : 1,
              rotation: 0,
              visible: true,
              locked: false,
              dash: 'solid',
            });
          } else if (tag === 'polygon' || tag === 'polyline') {
            const raw = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
            const pts: Array<{ x: number; y: number }> = [];
            for (let i = 0; i + 1 < raw.length; i += 2) {
              if (Number.isFinite(raw[i]) && Number.isFinite(raw[i + 1])) {
                pts.push({ x: mapX(raw[i]), y: mapY(raw[i + 1]) });
              }
            }
            if (pts.length >= 2) {
              const base: StudioVectorShape = {
                id: generateId('vec'),
                name: `Caminho ${idx + 1}`,
                kind: 'path',
                x: 0,
                y: 0,
                width: 10,
                height: 10,
                fill: tag === 'polygon' ? fillAttr : 'none',
                stroke: strokeAttr === 'none' ? '#FFFFFF' : strokeAttr,
                strokeWidth: strokeAttr === 'none' ? 0 : sw,
                opacity: Number.isFinite(op) ? op : 1,
                rotation: 0,
                visible: true,
                locked: false,
                smooth: false,
                closed: tag === 'polygon',
                dash: 'solid',
                points: pts,
              };
              imported.push(recomputePathBounds(base, pts));
            }
          } else if (tag === 'text') {
            const content = (el.textContent || '').trim();
            if (!content) return;
            const x = Number(el.getAttribute('x')) || 0;
            const y = Number(el.getAttribute('y')) || 0;
            const fs = Math.max(14, Math.round((Number(el.getAttribute('font-size')) || 32) * scale));
            imported.push({
              id: generateId('vec'),
              name: content.slice(0, 18),
              kind: 'text',
              text: content,
              fontSize: fs,
              fontWeight: 700,
              x: mapX(x),
              y: Math.max(0, mapY(y) - fs),
              width: Math.max(60, Math.round(content.length * fs * 0.6)),
              height: Math.round(fs * 1.2),
              fill: fillAttr === 'none' ? '#FFFFFF' : fillAttr,
              stroke: 'none',
              strokeWidth: 0,
              opacity: Number.isFinite(op) ? op : 1,
              rotation: 0,
              visible: true,
              locked: false,
              dash: 'solid',
            });
          }
        });

        if (imported.length === 0) {
          onNotify('Nenhuma forma geométrica compatível encontrada no SVG.');
          return;
        }
        commitShapes([...shapesRef.current, ...imported]);
        setSelectedIds(imported.map((s) => s.id));
        onNotify(`${imported.length} formas importadas do SVG.`);
      } catch {
        onNotify('Não foi possível ler o arquivo SVG.');
      }
    },
    [commitShapes, onNotify, project.height, project.width]
  );

  const handleSvgPointerUp = () => {
    if (tool === 'freehand' && liveFreehand && liveFreehand.length > 1) {
      const simplified = simplifyPathPoints(liveFreehand, Math.max(4, project.width * 0.005));
      const base: StudioVectorShape = {
        id: generateId('vec'),
        name: 'Traço',
        kind: 'path',
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        fill: 'none',
        stroke: activeColor,
        strokeWidth: 8,
        opacity: 1,
        rotation: 0,
        visible: true,
        locked: false,
        smooth: true,
        closed: false,
        dash: 'solid',
        points: simplified,
      };
      const created = recomputePathBounds(base, simplified);
      const nextAdded = symmetryX ? [created, mirrorShapeAcrossCenter(created)] : [created];
      commitShapes([...shapesRef.current, ...nextAdded]);
      setSelectedIds(nextAdded.map((s) => s.id));
    }
    setLiveFreehand(null);

    const drag = dragRef.current;
    if (drag?.mode === 'draw') {
      let finalShapes = shapesRef.current;
      // Single click without drag -> expand to clean default size!
      if (!drag.moved) {
        const def = Math.round(Math.min(project.width, project.height) * 0.22);
        const w = drag.kind === 'text' ? Math.round(def * 1.4) : def;
        const h = drag.kind === 'line' ? 0 : drag.kind === 'text' ? Math.round(def * 0.34) : def;
        const patch: Partial<StudioVectorShape> = {
          x: Math.round(drag.startX - w / 2),
          y: Math.round(drag.startY - h / 2),
          width: w,
          height: h,
          ...(drag.kind === 'text' ? { fontSize: Math.max(24, Math.round(def * 0.32)) } : {}),
        };
        finalShapes = finalShapes.map((s) => (s.id === drag.id ? { ...s, ...patch } : s));
        onUpdate({ vectorShapes: finalShapes });
      }
      if (symmetryX) {
        const createdShape = finalShapes.find((s) => s.id === drag.id);
        if (createdShape) {
          const mirrored = mirrorShapeAcrossCenter(createdShape);
          onUpdate({ vectorShapes: [...finalShapes, mirrored] });
        }
      }
      if (drag.kind === 'text') setEditingTextId(drag.id);
      setTool('select');
    }

    setMarquee(null);
    setSnapGuides([]);
    dragRef.current = null;
  };

  const handleLayerDrop = (e: DragEvent, targetId: string) => {
    e.preventDefault();
    if (!dragLayerId || dragLayerId === targetId) {
      setDragLayerId(null);
      setDropLayerId(null);
      return;
    }
    // Layers list is displayed reversed (topmost first)
    const rev = [...shapes].reverse();
    const reordered = reorderById(rev, dragLayerId, targetId, 'before').reverse();
    commitShapes(reordered);
    setDragLayerId(null);
    setDropLayerId(null);
  };

  const handleSize = Math.max(10, Math.round((project.width / 80) / Math.max(0.5, zoom)));
  const strokeUi = Math.max(2, Math.round((project.width / 420) / Math.max(0.5, zoom)));

  const TOOLS: Array<{ id: VTool; icon: typeof Square; title: string }> = [
    { id: 'select', icon: MousePointer2, title: 'Selecionar (V)' },
    { id: 'pan', icon: Hand, title: 'Mover tela (H / Espaço)' },
    { id: 'rect', icon: Square, title: 'Retângulo (R)' },
    { id: 'ellipse', icon: Circle, title: 'Elipse (O)' },
    { id: 'star', icon: Star, title: 'Estrela (S)' },
    { id: 'polygon', icon: Hexagon, title: 'Polígono (G)' },
    { id: 'line', icon: Minus, title: 'Linha (F)' },
    { id: 'pen', icon: PenTool, title: 'Caneta Bézier (P)' },
    { id: 'freehand', icon: PenLine, title: 'Mão livre (B)' },
    { id: 'text', icon: Type, title: 'Texto (T)' },
  ];

  const vectorAdjustFilterCss = useMemo(
    () => mergeCssFilters(artboardFilterCss, buildStudioAdjustFilterCss(studioAdjust)),
    [artboardFilterCss, studioAdjust]
  );
  const vectorAdjustTransformCss = useMemo(
    () => buildStudioAdjustTransformCss(studioAdjust),
    [studioAdjust]
  );

  const renderVectorLayersBlock = () => (
    <div
      data-testid="vector-section-layers"
      className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2"
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> Camadas
        </span>
        <span className="text-[10px] font-mono text-[var(--cg-ink-muted)]">
          {shapes.length} {shapes.length === 1 ? 'forma' : 'formas'}
        </span>
      </div>

      <div className="space-y-1.5 max-h-[34vh] overflow-y-auto pr-0.5">
        {shapes.length === 0 ? (
          <div className="py-4 text-center text-[11px] text-[var(--cg-ink-muted)] rounded-xl border border-dashed border-[var(--cg-border)]">
            Nenhuma forma criada ainda
          </div>
        ) : (
          [...shapes].reverse().map((s) => {
            const active = selectedIds.includes(s.id);
            const isDrop = dropLayerId === s.id && dragLayerId !== s.id;
            return (
              <div
                key={s.id}
                draggable
                onDragStart={() => setDragLayerId(s.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropLayerId(s.id);
                }}
                onDragLeave={() => setDropLayerId(null)}
                onDrop={(e) => handleLayerDrop(e, s.id)}
                onDragEnd={() => {
                  setDragLayerId(null);
                  setDropLayerId(null);
                }}
                onClick={(e) => {
                  if (e.shiftKey) {
                    setSelectedIds((prev) =>
                      prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                    );
                  } else {
                    setSelectedIds([s.id]);
                  }
                }}
                onDoubleClick={() => setRenamingLayerId(s.id)}
                onContextMenu={(e) => openShapeMenu(e, s)}
                className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl cursor-grab active:cursor-grabbing border transition-colors ${
                  isDrop
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)]/50'
                    : active
                    ? 'border-[var(--cg-accent)]/50 bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                    : 'border-[var(--cg-border)]/60 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04]'
                }`}
              >
                <span
                  className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                  style={{
                    backgroundColor: s.fill && s.fill !== 'none' ? s.fill : s.stroke,
                  }}
                />
                {renamingLayerId === s.id ? (
                  <input
                    autoFocus
                    type="text"
                    value={s.name}
                    onChange={(e) => updateShape(s.id, { name: e.target.value })}
                    onBlur={() => setRenamingLayerId(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') setRenamingLayerId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-0 bg-[#0E1116] px-1 rounded text-xs text-white focus:outline-none"
                  />
                ) : (
                  <span className={`truncate flex-1 ${s.visible === false ? 'opacity-40 line-through' : ''}`}>
                    {s.name}
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateShape(s.id, { visible: s.visible === false }, true);
                  }}
                  title={s.visible === false ? 'Mostrar' : 'Ocultar'}
                  aria-label={`Alternar visibilidade de ${s.name}`}
                  className={`p-0.5 hover:text-white cursor-pointer ${s.visible === false ? 'opacity-100' : 'opacity-60 group-hover:opacity-100'}`}
                >
                  {s.visible === false ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateShape(s.id, { locked: !s.locked }, true);
                  }}
                  title={s.locked ? 'Destravar' : 'Travar'}
                  aria-label={`Alternar trava de ${s.name}`}
                  className={`p-0.5 hover:text-white cursor-pointer ${s.locked ? 'opacity-100 text-[#FBBF24]' : 'opacity-60 group-hover:opacity-100'}`}
                >
                  {s.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const renderInspector = (onCollapse: () => void, isMobile: boolean) => (
    <div className="p-3 space-y-3 text-xs">
      <InspectorSiblingTabsHeader
        activeTab={inspectorTab}
        onSelectTab={setInspectorTab}
        onCollapse={onCollapse}
        isMobile={isMobile}
        hasActiveAdjustments={hasActiveStudioAdjustments(studioAdjust)}
        testIdPrefix="vector"
      />

      {inspectorTab === 'adjustments' ? (
        <StudioAdjustmentsPanel
          value={studioAdjust}
          onChange={setStudioAdjust}
          layersSlot={renderVectorLayersBlock()}
          testIdPrefix="vector"
        />
      ) : (
      <>
      {/* Cor & Paleta */}
      <div data-testid="vector-section-color" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--text-primary)] truncate">
            Cor &amp; Paleta
          </span>
          <span
            className="w-4 h-4 rounded-full border border-white/60 shadow shrink-0"
            style={{ backgroundColor: activeColor }}
            title={`Cor ativa: ${activeColor.toUpperCase()}`}
          />
        </div>

        <ChromaticTrianglePicker
          color={activeColor}
          size={212}
          onChange={(hex) => {
            setActiveColor(hex);
            if (selectedIds.length > 0) {
              onUpdate({
                vectorShapes: shapesRef.current.map((s) => {
                  if (!selectedIds.includes(s.id) || s.locked) return s;
                  return s.kind === 'line' || (s.kind === 'path' && !s.closed)
                    ? { ...s, stroke: hex }
                    : { ...s, fill: hex };
                }),
              });
            }
          }}
        />

        {project.vectorSwatches.length > 0 && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[10px] text-[var(--text-secondary)] shrink-0">Paleta</span>
            <div className="flex items-center gap-1 flex-wrap justify-end">
              {project.vectorSwatches.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    setActiveColor(hex);
                    if (selectedIds.length > 0) {
                      commitShapes(
                        shapesRef.current.map((s) => {
                          if (!selectedIds.includes(s.id) || s.locked) return s;
                          return s.kind === 'line' || (s.kind === 'path' && !s.closed)
                            ? { ...s, stroke: hex }
                            : { ...s, fill: hex };
                        })
                      );
                    }
                  }}
                  title={hex.toUpperCase()}
                  aria-label={`Cor ${hex}`}
                  className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                    activeColor.toLowerCase() === hex.toLowerCase()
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

      {/* Collapsible Estilo & Forma Section (mirrors Pixel Pincéis section) */}
      <div
        data-testid="vector-section-style"
        className="space-y-2 pt-2.5 border-t border-[var(--border-subtle)]"
      >
        <button
          type="button"
          onClick={() => setStyleOpen((v) => !v)}
          aria-expanded={styleOpen}
          className="w-full flex items-center justify-between gap-1 font-semibold text-[var(--cg-ink)] hover:text-[var(--cg-accent)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {styleOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" />
            )}
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0" />
            <span>Estilo</span>
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[10px] font-normal text-[var(--cg-ink-muted)] truncate max-w-[120px]">
            {selected
              ? selected.name
              : selectedShapes.length > 1
              ? `${selectedShapes.length} formas`
              : 'Nenhuma'}
          </span>
        </button>

        {styleOpen && (
          <div className="space-y-3 pt-1">
          {/* Alignment toolbar (relative to canvas or selection) when 1+ selected */}
          {selectedShapes.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] text-[var(--cg-ink-muted)]">
                <span className="font-semibold uppercase tracking-wider">Alinhar</span>
                {selectedShapes.length >= 2 ? (
                  <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#0E1116] border border-[var(--cg-border)]">
                    <button
                      type="button"
                      onClick={() => setAlignRelativeTo('selection')}
                      className={`px-1.5 py-0.5 rounded text-[10px] ${
                        alignRelativeTo === 'selection'
                          ? 'bg-[var(--cg-accent)] text-white'
                          : 'text-[var(--cg-ink-muted)] hover:text-white'
                      }`}
                    >
                      Seleção
                    </button>
                    <button
                      type="button"
                      onClick={() => setAlignRelativeTo('canvas')}
                      className={`px-1.5 py-0.5 rounded text-[10px] ${
                        alignRelativeTo === 'canvas'
                          ? 'bg-[var(--cg-accent)] text-white'
                          : 'text-[var(--cg-ink-muted)] hover:text-white'
                      }`}
                    >
                      Tela
                    </button>
                  </div>
                ) : (
                  <span className="text-[10px]">Tela</span>
                )}
              </div>
              <div className="flex items-center justify-between gap-0.5">
                {(
                  [
                    ['left', AlignStartVertical, 'Alinhar Esquerda'],
                    ['centerX', AlignCenterVertical, 'Centralizar Horizontal'],
                    ['right', AlignEndVertical, 'Alinhar Direita'],
                    ['top', AlignStartHorizontal, 'Alinhar Topo'],
                    ['centerY', AlignCenterHorizontal, 'Centralizar Vertical'],
                    ['bottom', AlignEndHorizontal, 'Alinhar Base'],
                  ] as Array<[AlignMode, typeof AlignStartVertical, string]>
                ).map(([m, Icon, lbl]) => (
                  <AccessibleTooltip key={m} content={lbl} side="top">
                    <button
                      type="button"
                      onClick={() => applyAlign(m)}
                      aria-label={lbl}
                      className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-white hover:bg-white/[0.06]"
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                ))}
                {selectedShapes.length >= 3 && (
                  <>
                    <AccessibleTooltip content="Distribuir horizontalmente" side="top">
                      <button
                        type="button"
                        onClick={() => applyDistribute('x')}
                        aria-label="Distribuir horizontal"
                        className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-white hover:bg-white/[0.06]"
                      >
                        <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Distribuir verticalmente" side="top">
                      <button
                        type="button"
                        onClick={() => applyDistribute('y')}
                        aria-label="Distribuir vertical"
                        className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-white hover:bg-white/[0.06]"
                      >
                        <AlignVerticalDistributeCenter className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  </>
                )}
              </div>

              {/* Boolean Operations (Unir / Subtrair) */}
              {selectedShapes.length >= 2 && (
                <div className="pt-2 border-t border-[var(--cg-border)]/70 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    Operações Booleanas ({selectedShapes.length} formas)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyBoolean('union')}
                      title="Unir formas selecionadas em um único caminho vetorial"
                      className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-[#0E1116] border border-[var(--cg-border)] hover:border-[var(--cg-accent)] text-[11px] text-[var(--cg-ink)]"
                    >
                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[var(--cg-accent-text)]" fill="currentColor">
                        <rect x="2" y="2" width="8" height="8" rx="1.5" />
                        <rect x="6" y="6" width="8" height="8" rx="1.5" />
                      </svg>
                      <span>Unir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyBoolean('subtract')}
                      title="Subtrair formas superiores da forma base"
                      className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-[#0E1116] border border-[var(--cg-border)] hover:border-[var(--cg-accent)] text-[11px] text-[var(--cg-ink)]"
                    >
                      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[#F472B6]" fill="none" stroke="currentColor" strokeWidth="1.4">
                        <rect x="2" y="2" width="8" height="8" rx="1.2" fill="currentColor" fillOpacity="0.35" />
                        <rect x="6" y="6" width="8" height="8" rx="1.2" strokeDasharray="2 1.5" />
                      </svg>
                      <span>Subtrair</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {selected ? (
            <div className="space-y-3 border-t border-[var(--cg-border)] pt-3">
              <div className="flex items-center justify-between gap-1">
                <input
                  type="text"
                  value={selected.name}
                  onChange={(e) => updateShape(selected.id, { name: e.target.value })}
                  aria-label="Nome da forma"
                  className="font-medium bg-transparent truncate min-w-0 flex-1 focus:outline-none focus:bg-[#0E1116] px-1 rounded"
                />
                <div className="flex items-center gap-0.5 shrink-0">
                  <AccessibleTooltip content="Trazer para frente (Ctrl+])" side="top">
                    <button
                      type="button"
                      onClick={() => reorderStep(selected.id, 'up')}
                      aria-label="Trazer para frente"
                      className="p-1 text-[var(--cg-ink-muted)] hover:text-white"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Enviar para trás (Ctrl+[)" side="top">
                    <button
                      type="button"
                      onClick={() => reorderStep(selected.id, 'down')}
                      aria-label="Enviar para trás"
                      className="p-1 text-[var(--cg-ink-muted)] hover:text-white"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Duplicar forma (Ctrl+D)" side="top">
                    <button
                      type="button"
                      onClick={() => duplicateIds(selectedIds)}
                      aria-label="Duplicar forma"
                      className="p-1 text-[var(--cg-ink-muted)] hover:text-white"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Excluir forma (Del)" side="top">
                    <button
                      type="button"
                      onClick={() => deleteSelected()}
                      aria-label="Excluir forma"
                      className="p-1 text-[var(--cg-ink-muted)] hover:text-[#FCA5A5]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                </div>
              </div>

              {selected.kind === 'text' && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={selected.text || ''}
                    onChange={(e) => updateShape(selected.id, { text: e.target.value })}
                    aria-label="Conteúdo do texto"
                    className="w-full px-2.5 py-1.5 rounded bg-[#0E1116] border border-[var(--cg-border)]"
                  />
                  <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                    <label className="flex items-center gap-1 px-2 py-1 rounded bg-[#0E1116] border border-[var(--cg-border)]">
                      <span className="text-[var(--cg-ink-muted)]">Tam</span>
                      <input
                        type="number"
                        min={10}
                        max={360}
                        value={selected.fontSize || 48}
                        onChange={(e) =>
                          updateShape(selected.id, { fontSize: Math.max(10, Number(e.target.value) || 24) })
                        }
                        className="w-full bg-transparent text-right focus:outline-none"
                      />
                    </label>
                    <select
                      value={selected.fontWeight || 700}
                      onChange={(e) => updateShape(selected.id, { fontWeight: Number(e.target.value) })}
                      aria-label="Peso da fonte"
                      className="px-2 py-1 rounded bg-[#0E1116] border border-[var(--cg-border)]"
                    >
                      <option value={400}>Regular</option>
                      <option value={600}>Semi</option>
                      <option value={700}>Negrito</option>
                      <option value={800}>Extra</option>
                    </select>
                  </div>
                </div>
              )}

              {/* X / Y / L / A */}
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                <label className="flex items-center gap-1 px-2 py-1 rounded bg-[#0E1116] border border-[var(--cg-border)]">
                  <span className="text-[var(--cg-ink-muted)]">X</span>
                  <input
                    type="number"
                    value={Math.round(selected.x)}
                    onChange={(e) => {
                      const nx = Number(e.target.value) || 0;
                      commitShapes(
                        shapes.map((s) =>
                          s.id === selected.id ? translateVectorShape(s, nx - s.x, 0) : s
                        ),
                        false
                      );
                    }}
                    className="w-full bg-transparent text-right focus:outline-none"
                  />
                </label>
                <label className="flex items-center gap-1 px-2 py-1 rounded bg-[#0E1116] border border-[var(--cg-border)]">
                  <span className="text-[var(--cg-ink-muted)]">Y</span>
                  <input
                    type="number"
                    value={Math.round(selected.y)}
                    onChange={(e) => {
                      const ny = Number(e.target.value) || 0;
                      commitShapes(
                        shapes.map((s) =>
                          s.id === selected.id ? translateVectorShape(s, 0, ny - s.y) : s
                        ),
                        false
                      );
                    }}
                    className="w-full bg-transparent text-right focus:outline-none"
                  />
                </label>
                <label className="flex items-center gap-1 px-2 py-1 rounded bg-[#0E1116] border border-[var(--cg-border)]">
                  <span className="text-[var(--cg-ink-muted)]">L</span>
                  <input
                    type="number"
                    value={Math.round(selected.width)}
                    onChange={(e) => {
                      const nw = Math.max(8, Number(e.target.value) || 8);
                      const resized = resizeVectorShape(selected, 'e', nw - selected.width, 0);
                      commitShapes(shapes.map((s) => (s.id === selected.id ? resized : s)), false);
                    }}
                    className="w-full bg-transparent text-right focus:outline-none"
                  />
                </label>
                <label className="flex items-center gap-1 px-2 py-1 rounded bg-[#0E1116] border border-[var(--cg-border)]">
                  <span className="text-[var(--cg-ink-muted)]">A</span>
                  <input
                    type="number"
                    value={Math.round(selected.height)}
                    onChange={(e) => {
                      const nh = Math.max(0, Number(e.target.value) || 0);
                      const resized = resizeVectorShape(selected, 's', 0, nh - selected.height);
                      commitShapes(shapes.map((s) => (s.id === selected.id ? resized : s)), false);
                    }}
                    className="w-full bg-transparent text-right focus:outline-none"
                  />
                </label>
              </div>

              {/* Fill (including transparent toggle!) */}
              {selected.kind !== 'line' && (selected.kind !== 'path' || selected.closed) && (
                <div className="flex items-center justify-between text-[11px] text-[var(--cg-ink-muted)]">
                  <span>Preenchimento</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateShape(
                          selected.id,
                          { fill: selected.fill === 'none' ? activeColor : 'none' },
                          true
                        )
                      }
                      title={selected.fill === 'none' ? 'Ativar preenchimento' : 'Sem preenchimento'}
                      className={`px-1.5 py-0.5 text-[10px] rounded border ${
                        selected.fill === 'none'
                          ? 'border-[var(--cg-accent)] text-[var(--cg-accent-text)]'
                          : 'border-[var(--cg-border)] hover:text-white'
                      }`}
                    >
                      {selected.fill === 'none' ? 'Vazio' : 'Cor'}
                    </button>
                    {selected.fill !== 'none' && (
                      <input
                        type="color"
                        value={selected.fill.startsWith('#') ? selected.fill : '#3B82F6'}
                        onChange={(e) => updateShape(selected.id, { fill: e.target.value })}
                        className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Stroke + width + dash */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--cg-ink-muted)]">
                  <span>Contorno</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={selected.stroke.startsWith('#') ? selected.stroke : '#FFFFFF'}
                      onChange={(e) => updateShape(selected.id, { stroke: e.target.value })}
                      className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                    />
                    <input
                      type="number"
                      min={0}
                      max={64}
                      value={selected.strokeWidth}
                      onChange={(e) =>
                        updateShape(selected.id, { strokeWidth: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-12 px-1.5 py-0.5 text-right font-mono rounded bg-[#0E1116] border border-[var(--cg-border)]"
                    />
                  </div>
                </div>
                {selected.strokeWidth > 0 && selected.kind !== 'text' && (
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['solid', 'Sólido'],
                        ['dashed', 'Traço'],
                        ['dotted', 'Ponto'],
                      ] as const
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateShape(selected.id, { dash: id }, true)}
                        className={`py-1 text-[10px] rounded border ${
                          (selected.dash || 'solid') === id
                            ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                            : 'border-[var(--cg-border)] bg-[#0E1116] text-[var(--cg-ink-muted)]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Corner radius for rect */}
              {selected.kind === 'rect' && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[var(--cg-ink-muted)]">Canto</span>
                    <span className="font-mono">{selected.radius || 0}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.round(Math.min(selected.width, selected.height) / 2)}
                    value={selected.radius || 0}
                    onChange={(e) => updateShape(selected.id, { radius: Number(e.target.value) })}
                    className="w-full accent-[var(--cg-accent)]"
                  />
                </label>
              )}

              {/* Path editing options */}
              {selected.kind === 'path' && (
                <div className="space-y-1.5 pt-1 border-t border-[var(--cg-border)]">
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPathId(editingPathId === selected.id ? null : selected.id)
                      }
                      className={`py-1 text-[10px] rounded border ${
                        editingPathId === selected.id
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent)] text-white'
                          : 'border-[var(--cg-border)] bg-[#0E1116] text-[var(--cg-ink-muted)] hover:text-white'
                      }`}
                    >
                      Nós ({selected.points?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => updateShape(selected.id, { smooth: !selected.smooth }, true)}
                      className={`py-1 text-[10px] rounded border ${
                        selected.smooth
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                          : 'border-[var(--cg-border)] bg-[#0E1116] text-[var(--cg-ink-muted)]'
                      }`}
                    >
                      Suave
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateShape(
                          selected.id,
                          {
                            closed: !selected.closed,
                            fill: !selected.closed && selected.fill === 'none' ? selected.stroke : selected.fill,
                          },
                          true
                        )
                      }
                      className={`py-1 text-[10px] rounded border ${
                        selected.closed
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                          : 'border-[var(--cg-border)] bg-[#0E1116] text-[var(--cg-ink-muted)]'
                      }`}
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              )}

              {(selected.kind === 'star' || selected.kind === 'polygon') && (
                <>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--cg-ink-muted)]">Pontas / Lados</span>
                      <span className="font-mono">{selected.sides || 5}</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={16}
                      value={selected.sides || 5}
                      onChange={(e) => updateShape(selected.id, { sides: Number(e.target.value) })}
                      className="w-full accent-[var(--cg-accent)]"
                    />
                  </label>
                  {selected.kind === 'star' && (
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--cg-ink-muted)]">Raio interno</span>
                        <span className="font-mono">{Math.round((selected.innerRadius ?? 0.45) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={85}
                        value={Math.round((selected.innerRadius ?? 0.45) * 100)}
                        onChange={(e) =>
                          updateShape(selected.id, { innerRadius: Number(e.target.value) / 100 })
                        }
                        className="w-full accent-[var(--cg-accent)]"
                      />
                    </label>
                  )}
                </>
              )}

              {/* Flip + Rotation + Opacity */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    commitShapes(
                      shapes.map((s) => (s.id === selected.id ? flipVectorShape(s, 'h') : s))
                    )
                  }
                  className="inline-flex items-center justify-center gap-1 py-1 text-[11px] rounded bg-[#0E1116] border border-[var(--cg-border)] hover:border-white/25"
                >
                  <FlipHorizontal2 className="w-3 h-3" />
                  <span>Espelhar H</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitShapes(
                      shapes.map((s) => (s.id === selected.id ? flipVectorShape(s, 'v') : s))
                    )
                  }
                  className="inline-flex items-center justify-center gap-1 py-1 text-[11px] rounded bg-[#0E1116] border border-[var(--cg-border)] hover:border-white/25"
                >
                  <FlipVertical2 className="w-3 h-3" />
                  <span>Espelhar V</span>
                </button>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Rotação</span>
                  <span className="font-mono">{selected.rotation}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={selected.rotation}
                  onChange={(e) => updateShape(selected.id, { rotation: Number(e.target.value) })}
                  className="w-full accent-[var(--cg-accent)]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Opacidade</span>
                  <span className="font-mono">{Math.round(selected.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={Math.round(selected.opacity * 100)}
                  onChange={(e) => updateShape(selected.id, { opacity: Number(e.target.value) / 100 })}
                  className="w-full accent-[var(--cg-accent)]"
                />
              </label>
            </div>
          ) : (
            <div className="py-2 text-center text-[11px] text-[var(--cg-ink-muted)]">
              Selecione uma forma para editar estilo
            </div>
          )}
          </div>
        )}
      </div>

      {/* Fundo da tela (mirrors Pixel background strip) */}
      <div className="pt-2.5 border-t border-[var(--border-subtle)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">Fundo da tela</span>
          <div className="flex items-center gap-1">
            {(
              [
                { label: 'Transp.', value: 'transparent' },
                { label: 'Branco', value: '#FFFFFF' },
                { label: 'Escuro', value: '#0F172A' },
              ] as const
            ).map((opt) => {
              const isCurrent =
                opt.value === 'transparent'
                  ? !project.bgColor || project.bgColor === 'transparent' || project.bgColor === 'none'
                  : project.bgColor.toLowerCase() === opt.value.toLowerCase();
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdate({ bgColor: opt.value })}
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
                !project.bgColor || project.bgColor === 'transparent' || project.bgColor === 'none'
                  ? {
                      backgroundColor: '#E2E8F0',
                      backgroundImage:
                        'linear-gradient(45deg, #CBD5E1 25%, transparent 25%), linear-gradient(-45deg, #CBD5E1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #CBD5E1 75%), linear-gradient(-45deg, transparent 75%, #CBD5E1 75%)',
                      backgroundSize: '10px 10px',
                      backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                    }
                  : { backgroundColor: project.bgColor }
              }
            >
              <input
                type="color"
                aria-label="Cor de fundo do artboard"
                value={
                  project.bgColor && project.bgColor !== 'transparent' && project.bgColor !== 'none'
                    ? project.bgColor
                    : '#FFFFFF'
                }
                onChange={(e) => onUpdate({ bgColor: e.target.value })}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Camadas directly visible on the right (mirrors Pixel Layers panel) */}
      {renderVectorLayersBlock()}

      {/* Export actions */}
      <div className="pt-2.5 pb-4 border-t border-[var(--border-subtle)] space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleExportSvg}
            title="Exportar vetor limpo .svg"
            className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[var(--cg-accent)] text-white font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>.SVG</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportPng(true)}
            title="Exportar WebP com fundo transparente"
            className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[#0E1116] border border-[var(--cg-accent)]/50 text-[var(--cg-accent-text)] hover:border-[var(--cg-accent)] font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>WebP Transp.</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => handleExportPng(false)}
          title="Exportar WebP com cor de fundo"
          className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-[#0E1116] border border-[var(--cg-border)] hover:border-[var(--cg-accent)] text-[11px] text-[var(--cg-ink-muted)] hover:text-white cursor-pointer"
        >
          <Download className="w-3 h-3" />
          <span>WebP com fundo</span>
        </button>
      </div>
      </>
      )}
    </div>
  );

  const cursorClass =
    tool === 'pan' || spaceDown
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'select'
      ? 'cursor-default'
      : 'cursor-crosshair';

  const selectVectorTool = (id: VTool) => {
    if ((MOBILE_VECTOR_NAV_TOOLS as readonly string[]).includes(id)) {
      setLastMobileNavTool(id as MobileVectorNavToolId);
    } else if ((MOBILE_VECTOR_DRAW_TOOLS as readonly string[]).includes(id)) {
      setLastMobileDrawTool(id as MobileVectorDrawToolId);
    } else if ((MOBILE_VECTOR_SHAPE_TOOLS as readonly string[]).includes(id)) {
      setLastMobileShapeTool(id as MobileVectorShapeToolId);
    }
    if (tool === 'pen' && penPoints.length >= 2 && id !== 'pen') {
      finishPenPath(false);
    }
    setTool(id);
    if (id !== 'select') setEditingPathId(null);
  };

  const handleMobileNavToggle = () => {
    selectVectorTool(stepMobileToolGroup(tool, lastMobileNavTool, MOBILE_VECTOR_NAV_TOOLS));
  };

  const handleMobileDrawToggle = () => {
    selectVectorTool(stepMobileToolGroup(tool, lastMobileDrawTool, MOBILE_VECTOR_DRAW_TOOLS));
  };

  const handleMobileShapeToggle = () => {
    selectVectorTool(stepMobileToolGroup(tool, lastMobileShapeTool, MOBILE_VECTOR_SHAPE_TOOLS));
  };

  const handleMobileVectorGuideToggle = () => {
    const next = cycleMobileVectorGuideMode({ symmetryX, showGrid, snapEnabled });
    setSymmetryX(next.symmetryX);
    setShowGrid(next.showGrid);
    setSnapEnabled(next.snapEnabled);
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden relative select-none">
      {/* Left Vertical Toolbar on Desktop / Compact Grouped Thumb Bar on Mobile (Pixel UI style) */}
      <aside
        data-testid="vector-tool-sidebar"
        className="order-2 md:order-none w-full md:w-14 shrink-0 border-t md:border-t-0 md:border-r border-[var(--cg-border)] bg-[var(--cg-surface)] px-2.5 py-1.5 md:p-2 flex flex-row md:flex-col items-center md:overflow-x-hidden md:overflow-y-auto no-scrollbar"
      >
        {/* Mobile-only compact bottom thumb bar (mirrors Pixel bottom bar) */}
        {(() => {
          const navActive = (MOBILE_VECTOR_NAV_TOOLS as readonly string[]).includes(tool);
          const activeNav: MobileVectorNavToolId = navActive
            ? (tool as MobileVectorNavToolId)
            : lastMobileNavTool;
          const NavIcon = activeNav === 'pan' ? Hand : MousePointer2;
          const navLabel = activeNav === 'pan' ? 'Mover tela' : 'Selecionar';

          const drawActive = (MOBILE_VECTOR_DRAW_TOOLS as readonly string[]).includes(tool);
          const activeDraw: MobileVectorDrawToolId = drawActive
            ? (tool as MobileVectorDrawToolId)
            : lastMobileDrawTool;
          const DrawIcon =
            activeDraw === 'pen' ? PenTool : activeDraw === 'freehand' ? PenLine : Type;
          const drawLabel =
            activeDraw === 'pen'
              ? 'Caneta Bézier'
              : activeDraw === 'freehand'
              ? 'Mão livre'
              : 'Texto';

          const shapeActive = (MOBILE_VECTOR_SHAPE_TOOLS as readonly string[]).includes(tool);
          const activeShape: MobileVectorShapeToolId = shapeActive
            ? (tool as MobileVectorShapeToolId)
            : lastMobileShapeTool;
          const ShapeIcon =
            activeShape === 'rect'
              ? Square
              : activeShape === 'ellipse'
              ? Circle
              : activeShape === 'star'
              ? Star
              : activeShape === 'polygon'
              ? Hexagon
              : Minus;
          const shapeLabel =
            activeShape === 'rect'
              ? 'Retângulo'
              : activeShape === 'ellipse'
              ? 'Elipse'
              : activeShape === 'star'
              ? 'Estrela'
              : activeShape === 'polygon'
              ? 'Polígono'
              : 'Linha';

          const guidesActive = symmetryX || showGrid || snapEnabled;
          const GuideIcon = symmetryX ? FlipHorizontal2 : showGrid ? Grid3X3 : Magnet;
          const guideLabel =
            symmetryX && showGrid
              ? 'Simetria + Grade'
              : symmetryX
              ? 'Simetria horizontal'
              : showGrid
              ? 'Grade + Alinhamento'
              : snapEnabled
              ? 'Alinhamento magnético'
              : 'Desativado';

          return (
            <div
              data-testid="mobile-vector-bottombar"
              className="flex md:hidden w-full items-center justify-between gap-1.5"
            >
              <div className="flex items-center gap-1 shrink-0">
                <MobileCompactToggleButton
                  testId="mobile-vector-nav-toggle"
                  ariaLabel={`Navegação vetorial (atual: ${navLabel}) — toque para alternar, segure para listar`}
                  title={navLabel}
                  active={navActive}
                  icon={NavIcon}
                  onTap={handleMobileNavToggle}
                  options={[
                    {
                      id: 'select',
                      label: 'Selecionar',
                      icon: MousePointer2,
                      active: tool === 'select',
                      onSelect: () => selectVectorTool('select'),
                    },
                    {
                      id: 'pan',
                      label: 'Mover tela',
                      icon: Hand,
                      active: tool === 'pan',
                      onSelect: () => selectVectorTool('pan'),
                    },
                  ]}
                />

                <MobileCompactToggleButton
                  testId="mobile-vector-draw-toggle"
                  ariaLabel={`Desenho vetorial (atual: ${drawLabel}) — toque para alternar, segure para listar`}
                  title={drawLabel}
                  active={drawActive}
                  icon={DrawIcon}
                  onTap={handleMobileDrawToggle}
                  options={[
                    {
                      id: 'pen',
                      label: 'Caneta Bézier',
                      icon: PenTool,
                      active: tool === 'pen',
                      onSelect: () => selectVectorTool('pen'),
                    },
                    {
                      id: 'freehand',
                      label: 'Mão livre',
                      icon: PenLine,
                      active: tool === 'freehand',
                      onSelect: () => selectVectorTool('freehand'),
                    },
                    {
                      id: 'text',
                      label: 'Texto',
                      icon: Type,
                      active: tool === 'text',
                      onSelect: () => selectVectorTool('text'),
                    },
                  ]}
                />

                <MobileCompactToggleButton
                  testId="mobile-vector-shape-toggle"
                  ariaLabel={`Formas vetoriais (atual: ${shapeLabel}) — toque para alternar, segure para listar`}
                  title={shapeLabel}
                  active={shapeActive}
                  icon={ShapeIcon}
                  onTap={handleMobileShapeToggle}
                  options={[
                    {
                      id: 'rect',
                      label: 'Retângulo',
                      icon: Square,
                      active: tool === 'rect',
                      onSelect: () => selectVectorTool('rect'),
                    },
                    {
                      id: 'ellipse',
                      label: 'Elipse',
                      icon: Circle,
                      active: tool === 'ellipse',
                      onSelect: () => selectVectorTool('ellipse'),
                    },
                    {
                      id: 'star',
                      label: 'Estrela',
                      icon: Star,
                      active: tool === 'star',
                      onSelect: () => selectVectorTool('star'),
                    },
                    {
                      id: 'polygon',
                      label: 'Polígono',
                      icon: Hexagon,
                      active: tool === 'polygon',
                      onSelect: () => selectVectorTool('polygon'),
                    },
                    {
                      id: 'line',
                      label: 'Linha',
                      icon: Minus,
                      active: tool === 'line',
                      onSelect: () => selectVectorTool('line'),
                    },
                  ]}
                />

                <div className="w-px h-5 bg-[var(--cg-border)] mx-0.5 shrink-0" />

                <MobileCompactToggleButton
                  testId="mobile-vector-guides-toggle"
                  ariaLabel={`Guias vetoriais (atual: ${guideLabel}) — toque para alternar, segure para listar`}
                  title={`Guias: ${guideLabel}`}
                  active={symmetryX || showGrid}
                  activeStyle="soft"
                  icon={GuideIcon}
                  iconClassName="w-[17px] h-[17px]"
                  onTap={handleMobileVectorGuideToggle}
                  options={[
                    {
                      id: 'snap',
                      label: 'Alinhamento',
                      icon: Magnet,
                      active: !symmetryX && !showGrid && snapEnabled,
                      onSelect: () => {
                        setSymmetryX(false);
                        setShowGrid(false);
                        setSnapEnabled(true);
                      },
                    },
                    {
                      id: 'grid',
                      label: 'Grade',
                      icon: Grid3X3,
                      active: !symmetryX && showGrid,
                      onSelect: () => {
                        setSymmetryX(false);
                        setShowGrid(true);
                        setSnapEnabled(true);
                      },
                    },
                    {
                      id: 'sym',
                      label: 'Simetria X',
                      icon: FlipHorizontal2,
                      active: symmetryX && !showGrid,
                      onSelect: () => {
                        setSymmetryX(true);
                        setShowGrid(false);
                        setSnapEnabled(true);
                      },
                    },
                    {
                      id: 'symGrid',
                      label: 'Simetria + Grade',
                      icon: FlipHorizontal2,
                      active: symmetryX && showGrid,
                      onSelect: () => {
                        setSymmetryX(true);
                        setShowGrid(true);
                        setSnapEnabled(true);
                      },
                    },
                    {
                      id: 'off',
                      label: 'Desativado',
                      icon: X,
                      active: !guidesActive,
                      onSelect: () => {
                        setSymmetryX(false);
                        setShowGrid(false);
                        setSnapEnabled(false);
                      },
                    },
                  ]}
                />

                <button
                  type="button"
                  onClick={() => setRefSpawnSignal((n) => n + 1)}
                  aria-label="Abrir imagem de referência"
                  aria-pressed={refOpenCount > 0}
                  title="Abrir imagem de referência (pode abrir várias)"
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

              {/* Highlighted Focal Action: Vector Inspector & Layers (Right-aligned for mobile thumb) */}
              <button
                type="button"
                data-testid="mobile-vector-inspector-btn"
                onClick={() => setDrawerOpen(true)}
                aria-label="Abrir Inspetor Vetorial e Camadas"
                title="Estilo, cores e camadas"
                className="inline-flex items-center justify-center gap-2 px-4 h-11 rounded-2xl bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white font-semibold text-xs shadow-lg shadow-[var(--cg-accent)]/35 ring-1 ring-white/25 transition active:scale-[0.97] cursor-pointer shrink-0"
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/80 shrink-0"
                  style={{ backgroundColor: activeColor }}
                />
              </button>
            </div>
          );
        })()}

        {/* Desktop-only full left vertical toolbar (mirrors Pixel left sidebar) */}
        <div className="hidden md:flex flex-col items-center gap-1 w-full flex-1">
          {TOOLS.map(({ id, icon: Icon, title }) => (
            <AccessibleTooltip key={id} content={title} side="right">
              <button
                type="button"
                aria-label={title}
                aria-pressed={tool === id}
                onClick={() => selectVectorTool(id)}
                onDoubleClick={() => {
                  if (id !== 'select' && id !== 'pan' && id !== 'pen' && id !== 'freehand') {
                    addQuickShape(id);
                  }
                }}
                className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${
                  tool === id
                    ? 'bg-[var(--cg-accent)] text-white'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            </AccessibleTooltip>
          ))}

          <div className="w-6 h-px bg-[var(--cg-border)] my-0.5 shrink-0" />

          <AccessibleTooltip content={symmetryX ? 'Simetria horizontal ativa (M)' : 'Ativar simetria horizontal (M)'} side="right">
            <button
              type="button"
              onClick={() => setSymmetryX((v) => !v)}
              aria-label="Simetria horizontal (M)"
              aria-pressed={symmetryX}
              className={`p-2 rounded-xl shrink-0 cursor-pointer ${
                symmetryX
                  ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <FlipHorizontal2 className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content={showGrid ? 'Ocultar grade (W)' : 'Exibir grade (W)'} side="right">
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              aria-label="Alternar grade (W)"
              aria-pressed={showGrid}
              className={`p-2 rounded-xl shrink-0 cursor-pointer ${
                showGrid
                  ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content={snapEnabled ? 'Alinhamento magnético ativo' : 'Ativar alinhamento magnético'} side="right">
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              aria-label="Alternar alinhamento magnético"
              aria-pressed={snapEnabled}
              className={`p-2 rounded-xl shrink-0 cursor-pointer ${
                snapEnabled
                  ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Magnet className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Importar arquivo .SVG" side="right">
            <button
              type="button"
              onClick={() => svgImportRef.current?.click()}
              aria-label="Importar SVG"
              className="p-2 rounded-xl text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Abrir imagem de referência (pode abrir várias)" side="right">
            <button
              type="button"
              onClick={() => setRefSpawnSignal((n) => n + 1)}
              aria-label="Imagem de referência da Galeria"
              aria-pressed={refOpenCount > 0}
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

          <AccessibleTooltip content="Desfazer (Ctrl+Z)" side="right">
            <button
              type="button"
              disabled={history.length === 0}
              onClick={undo}
              aria-label="Desfazer"
              className="p-2 rounded-xl text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-35 shrink-0 cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Refazer (Ctrl+Shift+Z)" side="right">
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
          <AccessibleTooltip content={`Histórico vetorial (${history.length + 1}/${history.length + future.length + 1})`} side="right">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label="Histórico vetorial"
              aria-pressed={historyOpen}
              className={`p-2 rounded-xl shrink-0 transition-colors cursor-pointer ${
                historyOpen
                  ? 'bg-[var(--cg-accent)] text-white'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
              }`}
            >
              <History className="w-4 h-4" />
            </button>
          </AccessibleTooltip>

          {/* Zoom Controls anchored at bottom of left sidebar (desktop only) */}
          <div
            data-testid="vector-sidebar-zoom-controls"
            className="mt-auto pt-2 border-t border-[var(--cg-border)] flex flex-col items-center gap-0.5 shrink-0"
          >
            <AccessibleTooltip content="Aumentar zoom" side="right">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(5, +(z * 1.15).toFixed(2)))}
                aria-label="Aumentar zoom"
                className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Ajustar à tela (Ctrl+0)" side="right">
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                aria-label="Porcentagem de zoom"
                className="px-1 py-0.5 rounded-md text-[10px] font-mono tabular-nums text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer leading-none"
              >
                {Math.round(fitSize.scale * zoom * 100)}%
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Diminuir zoom" side="right">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.25, +(z / 1.15).toFixed(2)))}
                aria-label="Diminuir zoom"
                className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Ajustar à tela (Ctrl+0)" side="right">
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                aria-label="Ajustar à tela"
                className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          </div>
        </div>

        <input
          ref={svgImportRef}
          type="file"
          accept=".svg,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportSvgFile(f);
            e.target.value = '';
          }}
        />
      </aside>

      {/* Center Interactive SVG Stage */}
      <div
        ref={stageRef}
        onContextMenu={openCanvasMenu}
        {...pinchPanHandlers}
        className="flex-1 flex flex-col items-center justify-center p-2 sm:p-4 bg-[#090C10] relative overflow-hidden min-w-0 min-h-0"
      >
        {/* Compact Visual History Popover */}
        {historyOpen && (
          <div className="absolute top-3 left-3 z-30 w-52 max-h-60 overflow-y-auto rounded-xl border border-[var(--cg-border)] bg-[#0F172A]/95 backdrop-blur-md shadow-2xl p-1.5 space-y-0.5">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] flex items-center justify-between">
              <span>Histórico Vetorial</span>
              <span className="font-mono">
                {history.length + 1}/{history.length + future.length + 1}
              </span>
            </div>
            {Array.from({ length: history.length + future.length + 1 }).map((_, idx) => {
              const isCurrent = idx === history.length;
              const isFuture = idx > history.length;
              const stepShapes =
                idx < history.length
                  ? history[idx]
                  : idx === history.length
                  ? shapes
                  : future[idx - history.length - 1];
              const label =
                idx === 0
                  ? `Inicial (${stepShapes.length})`
                  : isCurrent
                  ? `Passo ${idx} • atual (${stepShapes.length})`
                  : `Ação #${idx} (${stepShapes.length})`;
              return (
                <button
                  key={`vh-${idx}`}
                  type="button"
                  onClick={() => jumpHistoryStep(idx)}
                  className={`w-full text-left px-2 py-1 rounded-lg text-[11px] flex items-center gap-1.5 transition-colors ${
                    isCurrent
                      ? 'bg-[var(--cg-accent)]/25 text-white font-medium'
                      : isFuture
                      ? 'text-[#64748B] hover:bg-white/5'
                      : 'text-[#CBD5E1] hover:bg-white/10'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isCurrent
                        ? 'bg-[var(--cg-accent)]'
                        : isFuture
                        ? 'bg-[#334155]'
                        : 'bg-[#94A3B8]'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Pen tool mini action hint only while placing points */}
        {tool === 'pen' && penPoints.length > 0 && (
          <div className="z-10 mt-1.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161B22] border border-[var(--cg-border)] text-[11px]">
            <span className="font-mono text-[var(--cg-ink-muted)]">{penPoints.length} nós</span>
            <button
              type="button"
              onClick={() => finishPenPath(false)}
              className="px-2 py-0.5 rounded bg-[var(--cg-accent)] text-white"
            >
              Concluir
            </button>
            {penPoints.length >= 3 && (
              <button
                type="button"
                onClick={() => finishPenPath(true)}
                className="px-2 py-0.5 rounded bg-white/10 text-white"
              >
                Fechar
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPenPoints([]);
                setPenCursor(null);
              }}
              aria-label="Cancelar caminho"
              className="p-0.5 text-[var(--cg-ink-muted)] hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Zoomable Artboard Container */}
        <div
          ref={artboardHostRef}
          className="flex-1 w-full flex items-center justify-center overflow-hidden min-h-0 my-1"
        >
          <div
            data-testid="vector-artboard-frame"
            style={{
              width: `${fitSize.w}px`,
              height: `${fitSize.h}px`,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})${vectorAdjustTransformCss ? ` ${vectorAdjustTransformCss}` : ''}`,
              transformOrigin: 'center center',
              border:
                artboardStrokePx > 0
                  ? `${artboardStrokePx}px solid rgba(255, 255, 255, 0.85)`
                  : '1.5px solid rgba(255, 255, 255, 0.34)',
              boxShadow: '0 22px 60px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(15, 23, 42, 0.9)',
              filter: vectorAdjustFilterCss !== 'none' ? vectorAdjustFilterCss : undefined,
              ...(!project.bgColor || project.bgColor === 'transparent' || project.bgColor === 'none'
                ? {
                    backgroundColor: '#E2E8F0',
                    backgroundImage:
                      'linear-gradient(45deg, #CBD5E1 25%, transparent 25%), linear-gradient(-45deg, #CBD5E1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #CBD5E1 75%), linear-gradient(-45deg, transparent 75%, #CBD5E1 75%)',
                    backgroundSize: '20px 20px',
                    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                  }
                : { backgroundColor: project.bgColor }),
            }}
            className="relative shrink-0 rounded-md overflow-visible"
          >
            {studioAdjust.vignette > 0 && !studioAdjust.compareOriginal && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-md z-10"
                style={{
                  background: `radial-gradient(circle, rgba(0,0,0,0) 45%, rgba(0,0,0,${(studioAdjust.vignette / 100) * 0.82}) 100%)`,
                }}
              />
            )}
            <svg
              ref={svgRef}
              width={fitSize.w}
              height={fitSize.h}
              viewBox={`0 0 ${project.width} ${project.height}`}
              onPointerDown={handleSvgPointerDown}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onDoubleClick={() => {
                if (tool === 'pen' && penPoints.length >= 2) finishPenPath(false);
              }}
              className={`block w-full h-full touch-none overflow-visible ${cursorClass}`}
            >
              {/* Background grid pattern */}
              <defs>
                <pattern
                  id={`vec_grid_${project.id}`}
                  width={Math.round(project.width / 16)}
                  height={Math.round(project.width / 16)}
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d={`M ${Math.round(project.width / 16)} 0 L 0 0 0 ${Math.round(project.width / 16)}`}
                    fill="none"
                    stroke="rgba(148,163,184,0.14)"
                    strokeWidth={1.5}
                  />
                </pattern>
                <clipPath id={`vec_clip_${project.id}`}>
                  <rect x={0} y={0} width={project.width} height={project.height} />
                </clipPath>
              </defs>

              <rect
                data-bg="1"
                x={0}
                y={0}
                width={project.width}
                height={project.height}
                fill={!project.bgColor || project.bgColor === 'transparent' || project.bgColor === 'none' ? 'transparent' : project.bgColor}
              />
              {showGrid && (
                <rect
                  data-bg="1"
                  x={0}
                  y={0}
                  width={project.width}
                  height={project.height}
                  fill={`url(#vec_grid_${project.id})`}
                />
              )}
              {symmetryX && (
                <line
                  x1={project.width / 2}
                  y1={0}
                  x2={project.width / 2}
                  y2={project.height}
                  stroke="#38BDF8"
                  strokeWidth={strokeUi}
                  strokeDasharray={`${strokeUi * 5} ${strokeUi * 3}`}
                  opacity={0.75}
                  pointerEvents="none"
                />
              )}

              {/* Shapes layer clipped to artboard */}
              <g clipPath={`url(#vec_clip_${project.id})`}>
                {shapes.map((s) => {
                  if (s.visible === false) return null;
                  const cx = s.x + s.width / 2;
                  const cy = s.y + s.height / 2;
                  const transform = s.rotation ? `rotate(${s.rotation} ${cx} ${cy})` : undefined;
                  const dash = getStrokeDashArray(s.dash, s.strokeWidth);

                  const onShapeDown = (e: PointerEvent<SVGElement>) => {
                    if (e.button === 2 || tool !== 'select' || spaceDown) return;
                    e.stopPropagation();
                    let nextSel = selectedIds;
                    if (e.shiftKey) {
                      nextSel = selectedIds.includes(s.id)
                        ? selectedIds.filter((id) => id !== s.id)
                        : [...selectedIds, s.id];
                      setSelectedIds(nextSel);
                    } else if (!selectedIds.includes(s.id)) {
                      nextSel = [s.id];
                      setSelectedIds(nextSel);
                    }
                    if (s.locked) return;
                    svgRef.current?.setPointerCapture(e.pointerId);
                    const pt = toSvgPt(e.clientX, e.clientY);
                    const origShapes: Record<string, StudioVectorShape> = {};
                    for (const item of shapesRef.current) {
                      if (nextSel.includes(item.id) && !item.locked) {
                        origShapes[item.id] = {
                          ...item,
                          points: item.points ? item.points.map((p) => ({ ...p })) : undefined,
                        };
                      }
                    }
                    pushHistory(shapesRef.current);
                    dragRef.current = {
                      mode: 'move',
                      startX: pt.x,
                      startY: pt.y,
                      origShapes,
                    };
                  };

                  return (
                    <g
                      key={s.id}
                      opacity={s.opacity}
                      transform={transform}
                      onPointerDown={onShapeDown}
                      onContextMenu={(e) => openShapeMenu(e, s)}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        if (s.locked) return;
                        if (s.kind === 'text') setEditingTextId(s.id);
                        else if (s.kind === 'path') {
                          setSelectedIds([s.id]);
                          setEditingPathId(editingPathId === s.id ? null : s.id);
                        }
                      }}
                      className={tool === 'select' && !s.locked ? 'cursor-move' : undefined}
                    >
                      {s.kind === 'rect' && (
                        <rect
                          x={s.x}
                          y={s.y}
                          width={s.width}
                          height={s.height}
                          rx={s.radius || 0}
                          fill={s.fill}
                          stroke={s.stroke}
                          strokeWidth={s.strokeWidth}
                          strokeDasharray={dash}
                        />
                      )}
                      {s.kind === 'ellipse' && (
                        <ellipse
                          cx={cx}
                          cy={cy}
                          rx={s.width / 2}
                          ry={s.height / 2}
                          fill={s.fill}
                          stroke={s.stroke}
                          strokeWidth={s.strokeWidth}
                          strokeDasharray={dash}
                        />
                      )}
                      {s.kind === 'star' && (
                        <polygon
                          points={buildPolygonPoints(
                            cx,
                            cy,
                            s.width / 2,
                            s.height / 2,
                            s.sides || 5,
                            true,
                            s.innerRadius ?? 0.45
                          )}
                          fill={s.fill}
                          stroke={s.stroke}
                          strokeWidth={s.strokeWidth}
                          strokeLinejoin="round"
                          strokeDasharray={dash}
                        />
                      )}
                      {s.kind === 'polygon' && (
                        <polygon
                          points={buildPolygonPoints(cx, cy, s.width / 2, s.height / 2, s.sides || 6, false)}
                          fill={s.fill}
                          stroke={s.stroke}
                          strokeWidth={s.strokeWidth}
                          strokeLinejoin="round"
                          strokeDasharray={dash}
                        />
                      )}
                      {s.kind === 'line' && (
                        <>
                          {/* Generous invisible hit stroke */}
                          <line
                            x1={s.x}
                            y1={s.y}
                            x2={s.x + s.width}
                            y2={s.y + s.height}
                            stroke="transparent"
                            strokeWidth={Math.max(24, s.strokeWidth + 18)}
                            strokeLinecap="round"
                          />
                          <line
                            x1={s.x}
                            y1={s.y}
                            x2={s.x + s.width}
                            y2={s.y + s.height}
                            stroke={s.stroke}
                            strokeWidth={Math.max(2, s.strokeWidth)}
                            strokeLinecap="round"
                            strokeDasharray={dash}
                          />
                        </>
                      )}
                      {s.kind === 'path' && s.points && s.points.length > 1 && (
                        <>
                          <path
                            d={buildVectorPathD(s.points, Boolean(s.smooth), Boolean(s.closed))}
                            fill={s.closed ? 'transparent' : 'none'}
                            stroke="transparent"
                            strokeWidth={Math.max(24, s.strokeWidth + 18)}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d={buildVectorPathD(s.points, Boolean(s.smooth), Boolean(s.closed))}
                            fill={s.closed && s.fill && s.fill !== 'none' ? s.fill : 'none'}
                            stroke={s.stroke}
                            strokeWidth={Math.max(0, s.strokeWidth)}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeDasharray={dash}
                          />
                        </>
                      )}
                      {s.kind === 'text' && (
                        <text
                          x={s.x}
                          y={s.y + (s.fontSize || 48)}
                          fill={s.fill === 'none' ? '#FFFFFF' : s.fill}
                          fontSize={s.fontSize || 48}
                          fontWeight={s.fontWeight || 700}
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {s.text || 'Vetor'}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Smart Snap Guides */}
              {snapGuides.map((g, idx) =>
                g.axis === 'x' ? (
                  <line
                    key={`gx_${idx}`}
                    x1={g.pos}
                    y1={0}
                    x2={g.pos}
                    y2={project.height}
                    stroke={g.kind === 'center' ? '#F472B6' : '#38BDF8'}
                    strokeWidth={strokeUi}
                    strokeDasharray={`${strokeUi * 4} ${strokeUi * 3}`}
                    pointerEvents="none"
                  />
                ) : (
                  <line
                    key={`gy_${idx}`}
                    x1={0}
                    y1={g.pos}
                    x2={project.width}
                    y2={g.pos}
                    stroke={g.kind === 'center' ? '#F472B6' : '#38BDF8'}
                    strokeWidth={strokeUi}
                    strokeDasharray={`${strokeUi * 4} ${strokeUi * 3}`}
                    pointerEvents="none"
                  />
                )
              )}

              {/* Selection outlines + 8 Resize Handles + Rotation Knob */}
              {selectedShapes.map((s) => {
                if (s.visible === false) return null;
                const cx = s.x + s.width / 2;
                const cy = s.y + s.height / 2;
                const transform = s.rotation ? `rotate(${s.rotation} ${cx} ${cy})` : undefined;
                const single = selectedShapes.length === 1 && !s.locked;
                const isNodeEdit =
                  (editingPathId === s.id || single) &&
                  s.kind === 'path' &&
                  Boolean(s.points && s.points.length >= 2);

                if (isNodeEdit && s.points) {
                  const pts = s.points;
                  const n = pts.length;
                  return (
                    <g key={`nodes_${s.id}`} transform={transform}>
                      {/* Subtle bounding outline for context */}
                      <rect
                        x={s.x}
                        y={s.y}
                        width={Math.max(4, s.width)}
                        height={Math.max(4, s.height)}
                        fill="none"
                        stroke="rgba(96, 165, 250, 0.3)"
                        strokeWidth={strokeUi * 0.7}
                        strokeDasharray={`${strokeUi * 3} ${strokeUi * 3}`}
                        pointerEvents="none"
                      />
                      {/* Control polygon polyline */}
                      <path
                        d={buildVectorPathD(pts, false, Boolean(s.closed))}
                        fill="none"
                        stroke="#60A5FA"
                        strokeWidth={strokeUi * 0.8}
                        strokeDasharray={`${strokeUi * 3} ${strokeUi * 2}`}
                        pointerEvents="none"
                      />
                      {/* Visible Bezier tangent control arms & handles */}
                      {pts.map((p, i) => {
                        const prev = i > 0 ? pts[i - 1] : s.closed ? pts[n - 1] : null;
                        const next = i < n - 1 ? pts[i + 1] : s.closed ? pts[0] : null;
                        if (!prev && !next) return null;
                        const vx = ((next ? next.x : p.x) - (prev ? prev.x : p.x)) * 0.22;
                        const vy = ((next ? next.y : p.y) - (prev ? prev.y : p.y)) * 0.22;
                        const hInX = p.x - vx;
                        const hInY = p.y - vy;
                        const hOutX = p.x + vx;
                        const hOutY = p.y + vy;
                        return (
                          <g key={`bez_${i}`} pointerEvents="none">
                            {prev && (
                              <>
                                <line
                                  x1={p.x}
                                  y1={p.y}
                                  x2={hInX}
                                  y2={hInY}
                                  stroke="#38BDF8"
                                  strokeWidth={strokeUi * 0.65}
                                  opacity={0.75}
                                />
                                <circle
                                  cx={hInX}
                                  cy={hInY}
                                  r={handleSize * 0.26}
                                  fill="#38BDF8"
                                  stroke="#0E1116"
                                  strokeWidth={strokeUi * 0.5}
                                />
                              </>
                            )}
                            {next && (
                              <>
                                <line
                                  x1={p.x}
                                  y1={p.y}
                                  x2={hOutX}
                                  y2={hOutY}
                                  stroke="#38BDF8"
                                  strokeWidth={strokeUi * 0.65}
                                  opacity={0.75}
                                />
                                <circle
                                  cx={hOutX}
                                  cy={hOutY}
                                  r={handleSize * 0.26}
                                  fill="#38BDF8"
                                  stroke="#0E1116"
                                  strokeWidth={strokeUi * 0.5}
                                />
                              </>
                            )}
                          </g>
                        );
                      })}
                      {/* Midpoint insert handles */}
                      {pts.map((p, i) => {
                        const nextIdx = i + 1;
                        if (nextIdx >= n && !s.closed) return null;
                        const q = pts[nextIdx % n];
                        const mx = (p.x + q.x) / 2;
                        const my = (p.y + q.y) / 2;
                        return (
                          <circle
                            key={`mid_${i}`}
                            cx={mx}
                            cy={my}
                            r={handleSize * 0.34}
                            fill="#0E1116"
                            stroke="#93C5FD"
                            strokeWidth={strokeUi * 0.8}
                            className="cursor-pointer opacity-75 hover:opacity-100"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              const nextPts = [...pts];
                              nextPts.splice(i + 1, 0, { x: Math.round(mx), y: Math.round(my) });
                              commitShapes(
                                shapesRef.current.map((it) =>
                                  it.id === s.id ? recomputePathBounds(it, nextPts) : it
                                )
                              );
                            }}
                          />
                        );
                      })}
                      {/* Draggable Bezier anchor nodes */}
                      {pts.map((p, i) => (
                        <circle
                          key={`pt_${i}`}
                          cx={p.x}
                          cy={p.y}
                          r={handleSize * 0.56}
                          fill="#FFFFFF"
                          stroke="#2563EB"
                          strokeWidth={strokeUi}
                          className="cursor-move"
                          onPointerDown={(e) => {
                            if (e.button === 2) return;
                            e.stopPropagation();
                            svgRef.current?.setPointerCapture(e.pointerId);
                            pushHistory(shapesRef.current);
                            dragRef.current = { mode: 'node', shapeId: s.id, pointIndex: i };
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (pts.length <= 2) return;
                            openMenu(
                              e,
                              [
                                {
                                  id: 'rm_pt',
                                  label: 'Remover nó',
                                  icon: <Trash2 className="w-3.5 h-3.5" />,
                                  danger: true,
                                  onSelect: () => {
                                    const nextPts = pts.filter((_, idx) => idx !== i);
                                    commitShapes(
                                      shapesRef.current.map((it) =>
                                        it.id === s.id ? recomputePathBounds(it, nextPts) : it
                                      )
                                    );
                                  },
                                },
                              ],
                              `Nó ${i + 1}`
                            );
                          }}
                        />
                      ))}
                    </g>
                  );
                }

                if (s.kind === 'line') {
                  return (
                    <g key={`sel_${s.id}`} transform={transform}>
                      <line
                        x1={s.x}
                        y1={s.y}
                        x2={s.x + s.width}
                        y2={s.y + s.height}
                        stroke="#60A5FA"
                        strokeWidth={strokeUi}
                        pointerEvents="none"
                      />
                      {single && (
                        <>
                          <circle
                            cx={s.x}
                            cy={s.y}
                            r={handleSize * 0.55}
                            fill="#FFFFFF"
                            stroke="#3B82F6"
                            strokeWidth={strokeUi}
                            className="cursor-move"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              svgRef.current?.setPointerCapture(e.pointerId);
                              const pt = toSvgPt(e.clientX, e.clientY);
                              pushHistory(shapesRef.current);
                              dragRef.current = {
                                mode: 'resize',
                                handle: 'w',
                                startX: pt.x,
                                startY: pt.y,
                                orig: { ...s },
                              };
                            }}
                          />
                          <circle
                            cx={s.x + s.width}
                            cy={s.y + s.height}
                            r={handleSize * 0.55}
                            fill="#FFFFFF"
                            stroke="#3B82F6"
                            strokeWidth={strokeUi}
                            className="cursor-move"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              svgRef.current?.setPointerCapture(e.pointerId);
                              const pt = toSvgPt(e.clientX, e.clientY);
                              pushHistory(shapesRef.current);
                              dragRef.current = {
                                mode: 'resize',
                                handle: 'e',
                                startX: pt.x,
                                startY: pt.y,
                                orig: { ...s },
                              };
                            }}
                          />
                        </>
                      )}
                    </g>
                  );
                }

                const rotKnobY = s.y - handleSize * 2.8;
                return (
                  <g key={`sel_${s.id}`} transform={transform}>
                    <rect
                      x={s.x}
                      y={s.y}
                      width={Math.max(4, s.width)}
                      height={Math.max(4, s.height)}
                      fill="none"
                      stroke={s.locked ? '#FBBF24' : '#3B82F6'}
                      strokeWidth={strokeUi}
                      pointerEvents="none"
                    />
                    {single && (
                      <>
                        {/* Rotation stem & knob */}
                        <line
                          x1={cx}
                          y1={s.y}
                          x2={cx}
                          y2={rotKnobY}
                          stroke="#3B82F6"
                          strokeWidth={strokeUi}
                          pointerEvents="none"
                        />
                        <circle
                          cx={cx}
                          cy={rotKnobY}
                          r={handleSize * 0.52}
                          fill="#FFFFFF"
                          stroke="#3B82F6"
                          strokeWidth={strokeUi}
                          className="cursor-grab active:cursor-grabbing"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            svgRef.current?.setPointerCapture(e.pointerId);
                            const pt = toSvgPt(e.clientX, e.clientY);
                            pushHistory(shapesRef.current);
                            dragRef.current = {
                              mode: 'rotate',
                              cx,
                              cy,
                              startAngle: (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI,
                              origRotation: s.rotation,
                              id: s.id,
                            };
                          }}
                        />

                        {/* 8 Resize handles */}
                        {HANDLES.map((h) => {
                          const pos = h.getPos(s);
                          return (
                            <rect
                              key={h.id}
                              x={pos.x - handleSize / 2}
                              y={pos.y - handleSize / 2}
                              width={handleSize}
                              height={handleSize}
                              rx={handleSize * 0.18}
                              fill="#FFFFFF"
                              stroke="#3B82F6"
                              strokeWidth={strokeUi}
                              style={{ cursor: h.cursor }}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                svgRef.current?.setPointerCapture(e.pointerId);
                                const pt = toSvgPt(e.clientX, e.clientY);
                                pushHistory(shapesRef.current);
                                dragRef.current = {
                                  mode: 'resize',
                                  handle: h.id,
                                  startX: pt.x,
                                  startY: pt.y,
                                  orig: {
                                    ...s,
                                    points: s.points ? s.points.map((p) => ({ ...p })) : undefined,
                                  },
                                };
                              }}
                            />
                          );
                        })}
                      </>
                    )}
                  </g>
                );
              })}

              {/* Live freehand trail */}
              {liveFreehand && liveFreehand.length > 1 && (
                <path
                  d={buildVectorPathD(liveFreehand, true, false)}
                  fill="none"
                  stroke={activeColor}
                  strokeWidth={8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              )}

              {/* Live pen polyline preview */}
              {tool === 'pen' && penPoints.length > 0 && (
                <g pointerEvents="none">
                  <path
                    d={buildVectorPathD(
                      penCursor ? [...penPoints, penCursor] : penPoints,
                      false,
                      false
                    )}
                    fill="none"
                    stroke={activeColor}
                    strokeWidth={Math.max(3, strokeUi * 1.5)}
                    strokeDasharray={`${strokeUi * 4} ${strokeUi * 2}`}
                  />
                  {penPoints.map((p, i) => (
                    <circle
                      key={i}
                      cx={p.x}
                      cy={p.y}
                      r={handleSize * 0.5}
                      fill={i === 0 ? '#60A5FA' : '#FFFFFF'}
                      stroke="#1D4ED8"
                      strokeWidth={strokeUi}
                    />
                  ))}
                </g>
              )}

              {/* Marquee box select */}
              {marquee && (marquee.w > 2 || marquee.h > 2) && (
                <rect
                  x={marquee.x}
                  y={marquee.y}
                  width={marquee.w}
                  height={marquee.h}
                  fill="rgba(59,130,246,0.14)"
                  stroke="#60A5FA"
                  strokeWidth={strokeUi}
                  pointerEvents="none"
                />
              )}
            </svg>

            {/* Inline double-click text overlay input */}
            {editingTextId &&
              (() => {
                const tShape = shapes.find((s) => s.id === editingTextId && s.kind === 'text');
                if (!tShape) return null;
                return (
                  <input
                    autoFocus
                    type="text"
                    value={tShape.text || ''}
                    onChange={(e) => updateShape(tShape.id, { text: e.target.value })}
                    onBlur={() => setEditingTextId(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') setEditingTextId(null);
                    }}
                    style={{
                      left: `${(tShape.x / project.width) * 100}%`,
                      top: `${(tShape.y / project.height) * 100}%`,
                      minWidth: '120px',
                    }}
                    className="absolute z-20 px-2 py-1 text-sm font-bold rounded bg-[#0E1116]/95 border border-[var(--cg-accent)] text-white shadow-xl focus:outline-none"
                  />
                );
              })()}
          </div>
        </div>

      </div>

      {/* Right Inspector: Color & Palette first (with inline collapse button), then Estilo, Background, Camadas */}
      <CollapsibleInspectorPanel
        title="Painel vetorial"
        side="right"
        widthClass="w-76"
        storageKey="odira_panel_vector"
        hideMobileTrigger
        hideHeader
        mobileOpen={drawerOpen}
        onMobileOpenChange={setDrawerOpen}
      >
        {({ onCollapse, isMobile }) => renderInspector(onCollapse, isMobile)}
      </CollapsibleInspectorPanel>

      <ReferenceImagePopup
        spawnSignal={refSpawnSignal}
        onOpenCountChange={setRefOpenCount}
        galleryItems={galleryItems}
      />
    </div>
  );
}
