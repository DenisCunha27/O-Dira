import { useTouchPinchPan } from '../../../../core/hooks/useTouchPinchPan';
import { useCustomization } from '../../../../core/contexts/CustomizationProvider';
import { AccessibleTooltip } from '../../../../shared/ui';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent,
} from 'react';
import { sanitizeAssetUrl } from '../../../../services/storageService';
import { CollaborativeCursorsOverlay } from '../../../../shared/components/P2pCoopWidgets';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpToLine,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  Eraser,
  ExternalLink,
  FolderKanban,
  Frame,
  GitFork,
  GripVertical,
  Group,
  Heading2,
  Highlighter,
  History,
  ImagePlus,
  LayoutGrid,
  Maximize2,
  MousePointer2,
  Palette,
  PenTool,
  Plus,
  StickyNote,
  Tag,
  Trash2,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MobileCompactToggleButton } from '../../shared/MobileCompactToggleButton';
import { cloneMoodCardWithFreshIds } from '../../shared/visualModuleHelpers';
import { TreeNoteBlock, countVisibleTreeNodes } from './TreeNoteBlock';
import type {
  ArtModuleId,
  GalleryMediaItem,
  MoodBoard,
  MoodBoardSection,
  MoodCard,
  MoodCardKind,
  MoodCardSide,
  MoodConnector,
} from '../../../../core/types/vault';
import { ART_MODULES } from '../../../../core/registry/workspaceFormats';
import { findMoodBoardPath, hexToRgba } from '../../../../shared/utils/visualLogic';
import { BOARD_CREATE_OPTION_VALUE, isCreateBoardOption } from '../../../../shared/utils/literaryLogic';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { parseExternalMoodPaste } from '../../../../shared/utils/moodboardPaste';
import {
  COLOR_NOTE_PRESETS,
  doesPointHitStroke,
  getContrastInkForHex,
  MOODBOARD_DRAW_SWATCHES,
  normalizeHexColor,
} from '../../../../shared/utils/visualToolsHelpers';
import { MediaImportModal } from '../../../../shared/components/MediaImportModal';
import { useContextMenu, type ContextMenuEntry } from '../../../../shared/ui/ContextMenu';

interface MoodBoardViewProps {
  boards: MoodBoard[];
  activeBoardId: string;
  galleryItems: GalleryMediaItem[];
  onSelectBoard: (id: string) => void;
  onCreateBoard: (name: string, parentBoardId?: string | null) => string;
  onUpdateBoard: (boardId: string, updater: (b: MoodBoard) => MoodBoard) => void;
  onDeleteBoard: (boardId: string) => void;
  onJumpToModule?: (mod: ArtModuleId) => void;
  onNotify: (msg: string) => void;
  boardTitle?: string;
  boardIdPrefix?: string;
  inspectorStorageKey?: string;
}

const CARD_TONES = [
  { id: '#1A202C', label: 'Obsidiana' },
  { id: '#2B2518', label: 'Creme Escuro' },
  { id: '#162B24', label: 'Bosque' },
  { id: '#1A263D', label: 'Cobalto' },
  { id: '#331C24', label: 'Rosa Sombrio' },
  { id: '#2A1E3B', label: 'Ameixa' },
  { id: '#3B82F6', label: 'Azul Vivo' },
  { id: '#10B981', label: 'Esmeralda' },
  { id: '#F59E0B', label: 'Âmbar' },
];

const FRAME_TONES = [
  { id: '#3B82F6', label: 'Azul' },
  { id: '#10B981', label: 'Esmeralda' },
  { id: '#F59E0B', label: 'Âmbar' },
  { id: '#EC4899', label: 'Rosa' },
  { id: '#8B5CF6', label: 'Violeta' },
  { id: '#64748B', label: 'Ardósia' },
];

const SIDES: MoodCardSide[] = ['top', 'right', 'bottom', 'left'];

type ToolMode = 'select' | 'draw' | 'eraser';

interface SnapGuideLine {
  axis: 'x' | 'y';
  pos: number;
}

interface MoodHistoryEntry {
  id: string;
  label: string;
  timestamp: string;
  cards: MoodCard[];
  frames: MoodBoardSection[];
  connectors: MoodConnector[];
  strokes: MoodBoard['strokes'];
}

function estimateCardHeight(card: MoodCard): number {
  if (card.collapsed) return 38;
  if (card.height) return card.height;
  if (card.kind === 'heading') return 46;
  if (card.kind === 'color') return 172;
  if (card.kind === 'image') return 220;
  if (card.kind === 'todo') return 110 + (card.todos?.length || 0) * 26;
  if (card.kind === 'tree') {
    const visibleCount = countVisibleTreeNodes(card.treeData?.nodes ?? []);
    return Math.max(150, 88 + visibleCount * 28);
  }
  if (card.tableData) return Math.max(150, 72 + (card.tableData.rows.length + 1) * 30);
  if (card.kind === 'column') return 320;
  return 150;
}

function getCardSidePoint(card: MoodCard, side: MoodCardSide): { x: number; y: number } {
  const h = estimateCardHeight(card);
  switch (side) {
    case 'top':
      return { x: card.x + card.width / 2, y: card.y };
    case 'right':
      return { x: card.x + card.width, y: card.y + h / 2 };
    case 'bottom':
      return { x: card.x + card.width / 2, y: card.y + h };
    case 'left':
      return { x: card.x, y: card.y + h / 2 };
  }
}

function pickNearestSide(card: MoodCard, targetX: number, targetY: number): MoodCardSide {
  let best: MoodCardSide = 'left';
  let bestDist = Infinity;
  for (const s of SIDES) {
    const pt = getCardSidePoint(card, s);
    const d = Math.hypot(pt.x - targetX, pt.y - targetY);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

function resolveConnectorEndpoints(from: MoodCard, to: MoodCard, conn: MoodConnector) {
  const fromCenter = { x: from.x + from.width / 2, y: from.y + estimateCardHeight(from) / 2 };
  const toCenter = { x: to.x + to.width / 2, y: to.y + estimateCardHeight(to) / 2 };
  const fromSide = conn.fromSide || pickNearestSide(from, toCenter.x, toCenter.y);
  const toSide = conn.toSide || pickNearestSide(to, fromCenter.x, fromCenter.y);
  const p1 = getCardSidePoint(from, fromSide);
  const p2 = getCardSidePoint(to, toSide);
  return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
}

const SNAP_THRESHOLD = 8;

export function MoodBoardView({
  boards,
  activeBoardId,
  galleryItems,
  onSelectBoard,
  onCreateBoard,
  onUpdateBoard,
  onDeleteBoard,
  onJumpToModule,
  onNotify,
  boardTitle = 'MoodBoard',
  boardIdPrefix = 'moodboard',
}: MoodBoardViewProps) {
  const { openMenu } = useContextMenu();
  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) || boards[0],
    [boards, activeBoardId]
  );

  const breadcrumbs = useMemo(
    () => (activeBoard ? findMoodBoardPath(boards, activeBoard.id) : []),
    [boards, activeBoard]
  );

  const [tool, setTool] = useState<ToolMode>('select');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const { touchHandlers: pinchPanHandlers, isMultiTouch } = useTouchPinchPan({
    onPinchZoom: (ratio, centerX, centerY) => {
      const curZoom = zoomRef.current;
      const curPan = panRef.current;
      const nextZoom = Math.max(0.25, Math.min(3, Number((curZoom * ratio).toFixed(4))));
      if (nextZoom === curZoom) return;
      const rect = stageRef.current?.getBoundingClientRect();
      if (rect) {
        const localX = centerX - rect.left;
        const localY = centerY - rect.top;
        const worldX = (localX - curPan.x) / curZoom;
        const worldY = (localY - curPan.y) / curZoom;
        const nextPan = {
          x: Math.round(localX - worldX * nextZoom),
          y: Math.round(localY - worldY * nextZoom),
        };
        zoomRef.current = nextZoom;
        panRef.current = nextPan;
        setZoom(nextZoom);
        setPan(nextPan);
      } else {
        zoomRef.current = nextZoom;
        setZoom(nextZoom);
      }
    },
    onPan: (dx, dy) => {
      const nextPan = {
        x: panRef.current.x + dx,
        y: panRef.current.y + dy,
      };
      panRef.current = nextPan;
      setPan(nextPan);
    },
  });
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [editingConnectorId, setEditingConnectorId] = useState<string | null>(null);
  const [editingHeadingId, setEditingHeadingId] = useState<string | null>(null);
  const [editingTitleCardId, setEditingTitleCardId] = useState<string | null>(null);
  const [editingBodyCardId, setEditingBodyCardId] = useState<string | null>(null);
  const lastDragMovedRef = useRef(false);
  const [colorPickerTarget, setColorPickerTarget] = useState<
    { kind: 'card'; id: string } | { kind: 'frame'; id: string } | null
  >(null);

  // Side-dot connector state (click-to-connect OR drag-to-connect)
  const [pendingConnect, setPendingConnect] = useState<{
    fromId: string;
    fromSide: MoodCardSide;
  } | null>(null);
  const [liveConnector, setLiveConnector] = useState<{
    fromId: string;
    fromSide: MoodCardSide;
    toX: number;
    toY: number;
  } | null>(null);

  const [mediaOpen, setMediaOpen] = useState(false);
  const [galleryPickerOpen, setGalleryPickerOpen] = useState(false);
  const [drawColor, setDrawColor] = useState('#38BDF8');
  const [drawStyle, setDrawStyle] = useState<'pen' | 'marker'>('pen');
  const [drawSwatchesOpen, setDrawSwatchesOpen] = useState(false);
  const erasingSessionRef = useRef<{ active: boolean; erasedAny: boolean }>({
    active: false,
    erasedAny: false,
  });
  const [liveStroke, setLiveStroke] = useState<Array<{ x: number; y: number }> | null>(null);
  const [createBoardModalOpen, setCreateBoardModalOpen] = useState(false);
  const [createBoardDraftName, setCreateBoardDraftName] = useState('');
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null
  );
  const [spaceDown, setSpaceDown] = useState(false);
  const [stageSize, setStageSize] = useState({ w: 960, h: 640 });
  const [historyEntries, setHistoryEntries] = useState<MoodHistoryEntry[]>([]);
  const [historyCursor, setHistoryCursor] = useState<number>(-1);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [pendingInsertCoords, setPendingInsertCoords] = useState<{ x: number; y: number } | null>(
    null
  );
  const [coopOpen, setCoopOpen] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const moodboardRootRef = useRef<HTMLDivElement | null>(null);
  const copiedCardsRef = useRef<{ signature: string; cards: MoodCard[] } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const activeBoardRef = useRef(activeBoard);
  activeBoardRef.current = activeBoard;
  const historyCursorRef = useRef(historyCursor);
  historyCursorRef.current = historyCursor;
  const editHistoryDirtyRef = useRef(false);
  const editHistoryTimerRef = useRef<number | null>(null);
  const editHistoryLabelRef = useRef('Editar conteúdo');
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;

  const dragRef = useRef<
    | { kind: 'pan'; startX: number; startY: number; origX: number; origY: number }
    | {
        kind: 'cards';
        anchorCardId: string;
        startX: number;
        startY: number;
        moved: boolean;
        origPositions: Record<string, { x: number; y: number }>;
      }
    | {
        kind: 'card_resize';
        cardId: string;
        startX: number;
        startY: number;
        origW: number;
        origH: number;
      }
    | {
        kind: 'marquee';
        startCanvasX: number;
        startCanvasY: number;
        additive: boolean;
        baseSelection: string[];
      }
    | {
        kind: 'frame_move';
        frameId: string;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        containedCards: Record<string, { x: number; y: number }>;
      }
    | {
        kind: 'frame_resize';
        frameId: string;
        startX: number;
        startY: number;
        origW: number;
        origH: number;
      }
    | {
        kind: 'connect_drag';
        fromId: string;
        fromSide: MoodCardSide;
        startClientX: number;
        startClientY: number;
        dragged: boolean;
      }
    | null
  >(null);

  // Initialize / reset compact action history when switching boards
  useEffect(() => {
    if (!activeBoard) return;
    if (editHistoryTimerRef.current !== null) {
      window.clearTimeout(editHistoryTimerRef.current);
      editHistoryTimerRef.current = null;
    }
    editHistoryDirtyRef.current = false;
    const initial: MoodHistoryEntry = {
      id: generateId('mh'),
      label: 'Estado inicial',
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      cards: activeBoard.cards,
      frames: activeBoard.frames || [],
      connectors: activeBoard.connectors,
      strokes: activeBoard.strokes,
    };
    setHistoryEntries([initial]);
    setHistoryCursor(0);
    historyCursorRef.current = 0;
    setColorPickerTarget(null);
    setPendingConnect(null);
    setLiveConnector(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoard?.id]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      if (editHistoryTimerRef.current !== null) {
        window.clearTimeout(editHistoryTimerRef.current);
        editHistoryTimerRef.current = null;
      }
    };
  }, []);

  const pushHistoryEntry = useCallback((label: string, board: MoodBoard) => {
    const entry: MoodHistoryEntry = {
      id: generateId('mh'),
      label,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      cards: board.cards,
      frames: board.frames || [],
      connectors: board.connectors,
      strokes: board.strokes,
    };
    const cursor = historyCursorRef.current;
    const nextCursor = Math.min(29, Math.max(0, cursor + 1));
    historyCursorRef.current = nextCursor;
    setHistoryEntries((prev) => {
      const sliced = prev.slice(0, Math.max(0, cursor + 1));
      return [...sliced.slice(-29), entry];
    });
    setHistoryCursor(nextCursor);
  }, []);

  const flushPendingEditHistory = useCallback(() => {
    if (editHistoryTimerRef.current !== null) {
      window.clearTimeout(editHistoryTimerRef.current);
      editHistoryTimerRef.current = null;
    }
    if (!editHistoryDirtyRef.current) return;
    editHistoryDirtyRef.current = false;
    const cur = activeBoardRef.current;
    if (cur) {
      pushHistoryEntry(editHistoryLabelRef.current, cur);
    }
  }, [pushHistoryEntry]);

  const scheduleEditHistoryCommit = useCallback(
    (label = 'Editar conteúdo') => {
      editHistoryDirtyRef.current = true;
      editHistoryLabelRef.current = label;
      if (editHistoryTimerRef.current !== null) {
        window.clearTimeout(editHistoryTimerRef.current);
      }
      editHistoryTimerRef.current = window.setTimeout(() => {
        editHistoryTimerRef.current = null;
        if (!editHistoryDirtyRef.current) return;
        editHistoryDirtyRef.current = false;
        const cur = activeBoardRef.current;
        if (cur) pushHistoryEntry(editHistoryLabelRef.current, cur);
      }, 450);
    },
    [pushHistoryEntry]
  );

  const applyBoardMutation = useCallback(
    (label: string, updater: (b: MoodBoard) => MoodBoard) => {
      const cur = activeBoardRef.current;
      if (!cur) return;
      flushPendingEditHistory();
      let computedNext: MoodBoard | null = null;
      onUpdateBoard(cur.id, (prev) => {
        const next = updater(prev);
        computedNext = next;
        return next;
      });
      const snapshot = computedNext ?? updater(cur);
      activeBoardRef.current = snapshot;
      pushHistoryEntry(label, snapshot);
    },
    [flushPendingEditHistory, onUpdateBoard, pushHistoryEntry]
  );

  const jumpHistory = useCallback(
    (targetIdx: number) => {
      const cur = activeBoardRef.current;
      if (!cur) return;
      if (targetIdx < 0 || targetIdx >= historyEntries.length) return;
      const target = historyEntries[targetIdx];
      onUpdateBoard(cur.id, (b) => ({
        ...b,
        cards: target.cards,
        frames: target.frames,
        connectors: target.connectors,
        strokes: target.strokes,
        updatedAt: new Date().toISOString(),
      }));
      historyCursorRef.current = targetIdx;
      setHistoryCursor(targetIdx);
      setSelectedCardIds([]);
      setSelectedFrameId(null);
      setSelectedConnectorId(null);
    },
    [historyEntries, onUpdateBoard]
  );

  const undoBoard = useCallback(() => {
    if (editHistoryDirtyRef.current) {
      // Save current text edits into history first, then step back to the previous snapshot
      const cur = activeBoardRef.current;
      if (editHistoryTimerRef.current !== null) {
        window.clearTimeout(editHistoryTimerRef.current);
        editHistoryTimerRef.current = null;
      }
      editHistoryDirtyRef.current = false;
      if (cur && historyCursor >= 0 && historyCursor < historyEntries.length) {
        const prevEntry = historyEntries[historyCursor];
        const editedEntry: MoodHistoryEntry = {
          id: generateId('mh'),
          label: editHistoryLabelRef.current,
          timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          cards: cur.cards,
          frames: cur.frames || [],
          connectors: cur.connectors,
          strokes: cur.strokes,
        };
        setHistoryEntries((prev) => [...prev.slice(0, historyCursor + 1), editedEntry]);
        onUpdateBoard(cur.id, (b) => ({
          ...b,
          cards: prevEntry.cards,
          frames: prevEntry.frames,
          connectors: prevEntry.connectors,
          strokes: prevEntry.strokes,
          updatedAt: new Date().toISOString(),
        }));
        setSelectedCardIds([]);
        setSelectedFrameId(null);
        setSelectedConnectorId(null);
        return;
      }
    }
    if (historyCursor > 0) jumpHistory(historyCursor - 1);
  }, [historyCursor, historyEntries, jumpHistory, onUpdateBoard]);

  const redoBoard = useCallback(() => {
    if (historyCursor < historyEntries.length - 1) jumpHistory(historyCursor + 1);
  }, [historyCursor, historyEntries.length, jumpHistory]);

  const getViewportCenterCoords = useCallback(
    (offsetIdx = 0) => {
      const stagger = (offsetIdx % 5) * 24;
      return {
        x: Math.round((stageSize.w / 2 - pan.x) / zoom - 120 + stagger),
        y: Math.round((stageSize.h / 2 - pan.y) / zoom - 70 + stagger),
      };
    },
    [pan.x, pan.y, stageSize.h, stageSize.w, zoom]
  );

  const addCard = useCallback(
    (kind: MoodCardKind, extra?: Partial<MoodCard>) => {
      if (!activeBoard) return;
      const count = activeBoard.cards.length;
      const center = getViewportCenterCoords(count);
      const baseX = center.x;
      const baseY = center.y;

      let nestedBoardId: string | undefined;
      if (kind === 'board') {
        nestedBoardId = onCreateBoard(extra?.title || 'Sub-quadro', activeBoard.id);
      }

      const defaultColorHex = extra?.color ?? (kind === 'color' ? '#EF4444' : '#1A202C');
      const card: MoodCard = {
        id: generateId('mc'),
        kind,
        x: extra?.x ?? baseX,
        y: extra?.y ?? baseY,
        width:
          extra?.width ??
          (extra?.tableData
            ? Math.min(540, Math.max(280, extra.tableData.headers.length * 110))
            : kind === 'heading'
            ? 300
            : kind === 'color'
            ? 216
            : kind === 'tree'
            ? 340
            : 250),
        height: extra?.height,
        title:
          extra?.title ??
          (kind === 'note'
            ? 'Nova nota'
            : kind === 'color'
            ? 'Cor'
            : kind === 'image'
            ? 'Referência visual'
            : kind === 'todo'
            ? 'Checklist'
            : kind === 'board'
            ? 'Sub-quadro'
            : kind === 'tree'
            ? 'Árvore'
            : 'Título'),
        content:
          extra?.content ??
          (kind === 'color'
            ? normalizeHexColor(defaultColorHex)
            : kind === 'note' && !extra?.tableData
            ? 'Escreva ideias, listas ou notas...'
            : ''),
        color: kind === 'color' ? normalizeHexColor(defaultColorHex) : defaultColorHex,
        imageUrl: extra?.imageUrl,
        linkUrl: extra?.linkUrl,
        tableData: extra?.tableData,
        todos:
          extra?.todos ??
          (kind === 'todo'
            ? [
                { id: generateId('td'), text: 'Explorar silhuetas', done: false },
                { id: generateId('td'), text: 'Definir iluminação', done: false },
              ]
            : undefined),
        treeData:
          extra?.treeData ??
          (kind === 'tree'
            ? {
                nodes: [{ id: generateId('tn'), parentId: null, label: 'Raiz', order: 0 }],
              }
            : undefined),
        nestedBoardId,
        order: count,
      };

      applyBoardMutation(`Adicionar ${card.title}`, (b) => ({
        ...b,
        cards: [...b.cards, card],
        updatedAt: new Date().toISOString(),
      }));
      setSelectedCardIds([card.id]);
      setSelectedFrameId(null);
      setSelectedConnectorId(null);
      setQuickCreateOpen(false);
    },
    [activeBoard, applyBoardMutation, getViewportCenterCoords, onCreateBoard]
  );

  // Measure stage dimensions
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setStageSize({ w: r.width, h: r.height });
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const copySelectedCards = useCallback(() => {
    if (!activeBoard || selectedCardIds.length === 0) return;
    const targets = activeBoard.cards.filter((c) => selectedCardIds.includes(c.id));
    if (targets.length === 0) return;
    const plain = targets
      .map((c) =>
        c.kind === 'image' && c.imageUrl
          ? c.imageUrl
          : c.tableData
          ? [c.tableData.headers.join('\t'), ...c.tableData.rows.map((r) => r.join('\t'))].join('\n')
          : [c.title, c.content, ...(c.todos || []).map((t) => `- [${t.done ? 'x' : ' '}] ${t.text}`)]
              .filter(Boolean)
              .join('\n')
      )
      .join('\n\n');
    copiedCardsRef.current = {
      signature: plain,
      cards: targets.map((c) => cloneMoodCardWithFreshIds(c, generateId)),
    };
    void navigator.clipboard?.writeText(plain).catch(() => {});
    onNotify(
      targets.length === 1 ? 'Cartão copiado (Ctrl+V para colar).' : `${targets.length} cartões copiados.`
    );
  }, [activeBoard, onNotify, selectedCardIds]);

  const pasteCopiedCards = useCallback(() => {
    if (!activeBoard || !copiedCardsRef.current || copiedCardsRef.current.cards.length === 0) {
      return false;
    }
    const baseLen = activeBoard.cards.length;
    const clones: MoodCard[] = copiedCardsRef.current.cards.map((c, idx) =>
      cloneMoodCardWithFreshIds(c, generateId, {
        dx: 32,
        dy: 32,
        order: baseLen + idx,
      })
    );
    // Offset ref positions for repeated pastes
    copiedCardsRef.current = {
      signature: copiedCardsRef.current.signature,
      cards: clones,
    };
    applyBoardMutation(
      clones.length === 1 ? `Colar ${clones[0].title || 'cartão'}` : `Colar ${clones.length} cartões`,
      (b) => ({
        ...b,
        cards: [...b.cards, ...clones],
        updatedAt: new Date().toISOString(),
      })
    );
    setSelectedCardIds(clones.map((c) => c.id));
    setSelectedFrameId(null);
    setSelectedConnectorId(null);
    onNotify(clones.length === 1 ? 'Cartão colado.' : `${clones.length} cartões colados.`);
    return true;
  }, [activeBoard, applyBoardMutation, onNotify]);

  // Global keyboard shortcuts: Ctrl+C, Ctrl+V (fallback), Ctrl+Z/Y, Ctrl+D, Delete, Escape, Space
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoBoard();
        else undoBoard();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        redoBoard();
        return;
      }
      if (mod && key === 'c' && selectedCardIds.length > 0) {
        e.preventDefault();
        copySelectedCards();
        return;
      }
      if (mod && key === 'd' && activeBoard && selectedCardIds.length === 1) {
        e.preventDefault();
        const target = activeBoard.cards.find((c) => c.id === selectedCardIds[0]);
        if (target) {
          const copy = cloneMoodCardWithFreshIds(target, generateId, {
            dx: 28,
            dy: 28,
            titleSuffix: ' (cópia)',
            order: activeBoard.cards.length,
          });
          applyBoardMutation(`Duplicar ${target.title || 'cartão'}`, (b) => ({
            ...b,
            cards: [...b.cards, copy],
            updatedAt: new Date().toISOString(),
          }));
          setSelectedCardIds([copy.id]);
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && activeBoard) {
        if (selectedCardIds.length > 0) {
          e.preventDefault();
          const delSet = new Set(selectedCardIds);
          applyBoardMutation(`Excluir ${selectedCardIds.length} cartões`, (b) => ({
            ...b,
            cards: b.cards.filter((c) => !delSet.has(c.id)),
            connectors: b.connectors.filter(
              (cn) => !delSet.has(cn.fromId) && !delSet.has(cn.toId)
            ),
            updatedAt: new Date().toISOString(),
          }));
          setSelectedCardIds([]);
          return;
        }
        if (selectedConnectorId) {
          e.preventDefault();
          applyBoardMutation('Excluir conector', (b) => ({
            ...b,
            connectors: b.connectors.filter((cn) => cn.id !== selectedConnectorId),
            updatedAt: new Date().toISOString(),
          }));
          setSelectedConnectorId(null);
          setEditingConnectorId(null);
          return;
        }
        if (selectedFrameId) {
          e.preventDefault();
          applyBoardMutation('Remover grupo', (b) => ({
            ...b,
            frames: (b.frames || []).filter((f) => f.id !== selectedFrameId),
            updatedAt: new Date().toISOString(),
          }));
          setSelectedFrameId(null);
          return;
        }
      }
      if (e.key === 'Escape') {
        setQuickCreateOpen(false);
        setPendingConnect(null);
        setLiveConnector(null);
        setColorPickerTarget(null);
        setEditingHeadingId(null);
        setEditingTitleCardId(null);
        setEditingBodyCardId(null);
        setTool('select');
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpaceDown(true);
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
    activeBoard,
    applyBoardMutation,
    copySelectedCards,
    redoBoard,
    selectedCardIds,
    selectedConnectorId,
    selectedFrameId,
    undoBoard,
  ]);

  // Global Paste handler: internal copied cards, images, or external tables/checklists/notes!
  useEffect(() => {
    const onWindowPaste = (e: ClipboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) {
        return;
      }
      const dt = e.clipboardData;
      if (!dt) return;

      // 1. Check pasted images first
      const imgItems = Array.from(dt.items || []).filter((it) => it.type.startsWith('image/'));
      if (imgItems.length > 0) {
        e.preventDefault();
        imgItems.forEach((it) => {
          const file = it.getAsFile();
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            addCard('image', {
              title: file.name || 'Imagem colada',
              imageUrl: String(reader.result || ''),
            });
            onNotify(`Imagem colada no ${boardTitle}.`);
          };
          reader.readAsDataURL(file);
        });
        return;
      }

      const plain = dt.getData('text/plain') || '';
      const html = dt.getData('text/html') || '';

      // 2. If clipboard matches internally copied cards, duplicate them cleanly
      if (
        copiedCardsRef.current &&
        copiedCardsRef.current.cards.length > 0 &&
        (!plain.trim() || plain === copiedCardsRef.current.signature)
      ) {
        e.preventDefault();
        pasteCopiedCards();
        return;
      }

      // 3. Parse external tables, checklists, or multi-line notes
      const parsed = parseExternalMoodPaste({ html, plainText: plain });
      if (!parsed) return;
      e.preventDefault();

      if (parsed.kind === 'table' && parsed.tableData && parsed.tableData.length > 0) {
        const headers = parsed.tableData[0] || [];
        const rows = parsed.tableData.slice(1);
        addCard('note', {
          title: parsed.title,
          content: '',
          tableData: { headers, rows },
        });
        onNotify(`Tabela colada (${rows.length} linhas).`);
      } else if (parsed.kind === 'todo' && parsed.todos && parsed.todos.length > 0) {
        addCard('todo', {
          title: parsed.title,
          todos: parsed.todos.map((t) => ({ id: generateId('td'), text: t.text, done: t.done })),
        });
        onNotify(`Checklist colada (${parsed.todos.length} itens).`);
      } else {
        addCard('note', {
          title: parsed.title,
          content: parsed.content,
        });
        onNotify('Nota colada no quadro.');
      }
    };

    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [addCard, boardTitle, onNotify, pasteCopiedCards]);

  if (!activeBoard) return null;

  const frames = activeBoard.frames || [];
  const selectedConnector = selectedConnectorId
    ? activeBoard.connectors.find((cn) => cn.id === selectedConnectorId) || null
    : null;

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 100, y: 100 };
    return {
      x: Math.round((clientX - rect.left - pan.x) / zoom),
      y: Math.round((clientY - rect.top - pan.y) / zoom),
    };
  };

  const fitBoardView = () => {
    if (activeBoard.cards.length === 0 && frames.length === 0) {
      setZoom(1);
      setPan({ x: 40, y: 40 });
      return;
    }
    const xs = [
      ...activeBoard.cards.flatMap((c) => [c.x, c.x + c.width]),
      ...frames.flatMap((f) => [f.x, f.x + f.width]),
    ];
    const ys = [
      ...activeBoard.cards.flatMap((c) => [c.y, c.y + estimateCardHeight(c)]),
      ...frames.flatMap((f) => [f.y, f.y + f.height]),
    ];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const contentW = Math.max(240, maxX - minX + 120);
    const contentH = Math.max(200, maxY - minY + 120);
    const nextZoom = Math.max(
      0.35,
      Math.min(1.15, Number(Math.min(stageSize.w / contentW, stageSize.h / contentH).toFixed(2)))
    );
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setZoom(nextZoom);
    setPan({
      x: Math.round(stageSize.w / 2 - cx * nextZoom),
      y: Math.round(stageSize.h / 2 - cy * nextZoom),
    });
  };

  const addFrame = (custom?: Partial<MoodBoardSection>) => {
    const count = frames.length;
    const center = getViewportCenterCoords(count);
    const frame: MoodBoardSection = {
      id: generateId('mfrm'),
      title: custom?.title ?? `Grupo ${count + 1}`,
      x: custom?.x ?? center.x - 100,
      y: custom?.y ?? center.y - 80,
      width: custom?.width ?? 520,
      height: custom?.height ?? 360,
      color: custom?.color ?? FRAME_TONES[count % FRAME_TONES.length].id,
    };
    applyBoardMutation(`Criar grupo ${frame.title}`, (b) => ({
      ...b,
      frames: [...(b.frames || []), frame],
      updatedAt: new Date().toISOString(),
    }));
    setSelectedFrameId(frame.id);
    setSelectedCardIds([]);
    setSelectedConnectorId(null);
    setQuickCreateOpen(false);
  };

  const groupSelectionIntoFrame = (overrideCards?: MoodCard[]) => {
    const selCards =
      overrideCards && overrideCards.length > 0
        ? overrideCards
        : activeBoard.cards.filter((c) => selectedCardIds.includes(c.id));
    if (selCards.length === 0) return;
    const pad = 28;
    const topPad = 48;
    const minX = Math.min(...selCards.map((c) => c.x)) - pad;
    const minY = Math.min(...selCards.map((c) => c.y)) - topPad;
    const maxX = Math.max(...selCards.map((c) => c.x + c.width)) + pad;
    const maxY = Math.max(...selCards.map((c) => c.y + estimateCardHeight(c))) + pad;
    addFrame({
      title: `Grupo (${selCards.length})`,
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.max(260, Math.round(maxX - minX)),
      height: Math.max(200, Math.round(maxY - minY)),
    });
    onNotify(`Grupo criado com ${selCards.length} ${selCards.length === 1 ? 'cartão' : 'cartões'}.`);
  };

  const updateFrame = (frameId: string, updater: (f: MoodBoardSection) => MoodBoardSection) => {
    onUpdateBoard(activeBoard.id, (b) => ({
      ...b,
      frames: (b.frames || []).map((f) => (f.id === frameId ? updater(f) : f)),
      updatedAt: new Date().toISOString(),
    }));
    scheduleEditHistoryCommit('Editar grupo');
  };

  const removeFrame = (frameId: string) => {
    applyBoardMutation('Remover grupo', (b) => ({
      ...b,
      frames: (b.frames || []).filter((f) => f.id !== frameId),
      updatedAt: new Date().toISOString(),
    }));
    if (selectedFrameId === frameId) setSelectedFrameId(null);
  };

  const updateCard = (cardId: string, updater: (c: MoodCard) => MoodCard) => {
    onUpdateBoard(activeBoard.id, (b) => ({
      ...b,
      cards: b.cards.map((c) => (c.id === cardId ? updater(c) : c)),
      updatedAt: new Date().toISOString(),
    }));
    scheduleEditHistoryCommit('Editar cartão');
  };

  const removeCard = (cardId: string) => {
    applyBoardMutation('Excluir cartão', (b) => ({
      ...b,
      cards: b.cards.filter((c) => c.id !== cardId),
      connectors: b.connectors.filter((cn) => cn.fromId !== cardId && cn.toId !== cardId),
      updatedAt: new Date().toISOString(),
    }));
    setSelectedCardIds((prev) => prev.filter((id) => id !== cardId));
  };

  const duplicateCard = (card: MoodCard) => {
    const copy = cloneMoodCardWithFreshIds(card, generateId, {
      dx: 28,
      dy: 28,
      titleSuffix: ' (cópia)',
      order: activeBoard.cards.length,
    });
    applyBoardMutation(`Duplicar ${card.title || 'cartão'}`, (b) => ({
      ...b,
      cards: [...b.cards, copy],
      updatedAt: new Date().toISOString(),
    }));
    setSelectedCardIds([copy.id]);
    onNotify('Cartão duplicado.');
  };

  const createConnectorBetween = (
    fromId: string,
    toId: string,
    fromSide?: MoodCardSide,
    toSide?: MoodCardSide
  ) => {
    if (fromId === toId) return;
    const conn: MoodConnector = {
      id: generateId('mconn'),
      fromId,
      toId,
      fromSide,
      toSide,
      color: '#60A5FA',
      label: '',
      curve: 'curved',
    };
    applyBoardMutation('Conectar cartões', (b) => ({
      ...b,
      connectors: [...b.connectors, conn],
      updatedAt: new Date().toISOString(),
    }));
    setSelectedConnectorId(conn.id);
    setSelectedCardIds([]);
  };

  const bringCardToFront = (cardId: string) => {
    applyBoardMutation('Trazer para frente', (b) => {
      const target = b.cards.find((c) => c.id === cardId);
      if (!target) return b;
      const ordered = [...b.cards.filter((c) => c.id !== cardId), target].map((c, idx) => ({
        ...c,
        order: idx,
      }));
      return { ...b, cards: ordered, updatedAt: new Date().toISOString() };
    });
  };

  const sendCardToBack = (cardId: string) => {
    applyBoardMutation('Enviar para trás', (b) => {
      const target = b.cards.find((c) => c.id === cardId);
      if (!target) return b;
      const ordered = [target, ...b.cards.filter((c) => c.id !== cardId)].map((c, idx) => ({
        ...c,
        order: idx,
      }));
      return { ...b, cards: ordered, updatedAt: new Date().toISOString() };
    });
  };

  const copyCardPayload = async (card: MoodCard) => {
    const text =
      card.kind === 'image' && card.imageUrl
        ? card.imageUrl
        : [card.title, card.content, card.linkUrl].filter(Boolean).join('\n');
    copiedCardsRef.current = { signature: text, cards: [{ ...card }] };
    try {
      await navigator.clipboard.writeText(text);
      onNotify(
        card.kind === 'image' && card.imageUrl
          ? 'Referência da imagem copiada.'
          : 'Cartão copiado.'
      );
    } catch {
      onNotify('Cartão copiado para colar no quadro.');
    }
  };

  const custom = useCustomization();
  const moodboardZoomSens = Math.max(0.5, Math.min(2.0, Number(custom?.settings.visual?.moodboardZoomSensitivity ?? 1)));
  const snapToGridEnabled = Boolean(custom?.settings.whiteboard.snapToGrid);
  const gridStepPx = Math.max(10, Math.min(64, Number(custom?.settings.whiteboard.gridSize ?? 20)));

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onNativeWheel = (e: globalThis.WheelEvent) => {
      const rect = el.getBoundingClientRect();
      e.preventDefault();
      const curZoom = zoomRef.current;
      const curPan = panRef.current;
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const step = 1 + 0.1 * moodboardZoomSens;
      const factor = e.deltaY < 0 ? step : 1 / step;
      const nextZoom = Math.max(0.25, Math.min(3, Number((curZoom * factor).toFixed(3))));
      if (nextZoom === curZoom) return;
      const worldX = (mouseX - curPan.x) / curZoom;
      const worldY = (mouseY - curPan.y) / curZoom;
      setZoom(nextZoom);
      setPan({
        x: Math.round(mouseX - worldX * nextZoom),
        y: Math.round(mouseY - worldY * nextZoom),
      });
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [moodboardZoomSens]);

  const removeSelectedCards = () => {
    if (selectedCardIds.length === 0) return;
    const delSet = new Set(selectedCardIds);
    applyBoardMutation(`Excluir ${selectedCardIds.length} cartões`, (b) => ({
      ...b,
      cards: b.cards.filter((c) => !delSet.has(c.id)),
      connectors: b.connectors.filter((cn) => !delSet.has(cn.fromId) && !delSet.has(cn.toId)),
      updatedAt: new Date().toISOString(),
    }));
    setSelectedCardIds([]);
  };

  const handleCardContextMenu = (e: ReactMouseEvent<HTMLDivElement>, card: MoodCard) => {
    const groupTargets =
      selectedCardIds.length >= 2 && selectedCardIds.includes(card.id)
        ? activeBoard.cards.filter((c) => selectedCardIds.includes(c.id))
        : [card];
    const entries: ContextMenuEntry[] = [
      {
        id: 'copy-card',
        label: card.kind === 'image' ? 'Copiar Imagem' : 'Copiar Cartão',
        icon: <Copy className="w-3.5 h-3.5" />,
        onSelect: () => {
          void copyCardPayload(card);
        },
      },
      {
        id: 'group-items',
        label:
          groupTargets.length > 1
            ? `Agrupar Itens (${groupTargets.length})`
            : 'Agrupar em Grupo',
        icon: <Group className="w-3.5 h-3.5" />,
        onSelect: () => groupSelectionIntoFrame(groupTargets),
      },
      { type: 'divider', id: 'div-order' },
      {
        id: 'bring-front',
        label: 'Trazer para Frente',
        icon: <ArrowUpToLine className="w-3.5 h-3.5" />,
        onSelect: () => bringCardToFront(card.id),
      },
      {
        id: 'send-back',
        label: 'Enviar para Trás',
        icon: <ArrowDownToLine className="w-3.5 h-3.5" />,
        onSelect: () => sendCardToBack(card.id),
      },
      { type: 'divider', id: 'div-edit' },
      {
        id: 'duplicate-card',
        label: 'Duplicar',
        icon: <Copy className="w-3.5 h-3.5" />,
        onSelect: () => duplicateCard(card),
      },
      {
        id: 'delete-card',
        label:
          selectedCardIds.length > 1 && selectedCardIds.includes(card.id)
            ? `Excluir Selecionados (${selectedCardIds.length})`
            : 'Excluir',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        danger: true,
        onSelect: () => {
          if (selectedCardIds.length > 1 && selectedCardIds.includes(card.id)) {
            removeSelectedCards();
          } else {
            removeCard(card.id);
          }
        },
      },
    ];
    openMenu(e, entries, card.title || 'Cartão');
  };

  const updateConnector = (connId: string, updater: (cn: MoodConnector) => MoodConnector) => {
    onUpdateBoard(activeBoard.id, (b) => ({
      ...b,
      connectors: b.connectors.map((cn) => (cn.id === connId ? updater(cn) : cn)),
      updatedAt: new Date().toISOString(),
    }));
    scheduleEditHistoryCommit('Editar conector');
  };

  const removeConnector = (connId: string) => {
    applyBoardMutation('Excluir conector', (b) => ({
      ...b,
      connectors: b.connectors.filter((cn) => cn.id !== connId),
      updatedAt: new Date().toISOString(),
    }));
    if (selectedConnectorId === connId) setSelectedConnectorId(null);
    if (editingConnectorId === connId) setEditingConnectorId(null);
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  const buildCanvasCreationEntries = (coords: { x: number; y: number }): ContextMenuEntry[] => [
    { type: 'label', id: 'ctx-lbl-add', text: `Criar em (${coords.x}, ${coords.y})` },
    {
      id: 'ctx-add-note',
      label: 'Nota',
      icon: <StickyNote className="w-3.5 h-3.5" />,
      onSelect: () => addCard('note', { x: coords.x, y: coords.y }),
    },
    {
      id: 'ctx-add-color',
      label: 'Cor (#HEX)',
      icon: <Palette className="w-3.5 h-3.5" />,
      onSelect: () => addCard('color', { x: coords.x, y: coords.y }),
    },
    {
      id: 'ctx-add-todo',
      label: 'Checklist',
      icon: <CheckSquare className="w-3.5 h-3.5" />,
      onSelect: () => addCard('todo', { x: coords.x, y: coords.y }),
    },
    {
      id: 'ctx-add-heading',
      label: 'Título',
      icon: <Heading2 className="w-3.5 h-3.5" />,
      onSelect: () => addCard('heading', { x: coords.x, y: coords.y }),
    },
    {
      id: 'ctx-add-tree',
      label: 'Árvore',
      icon: <GitFork className="w-3.5 h-3.5" />,
      onSelect: () => addCard('tree', { x: coords.x, y: coords.y }),
    },
    {
      id: 'ctx-add-board',
      label: 'Sub-quadro',
      icon: <FolderKanban className="w-3.5 h-3.5" />,
      onSelect: () => addCard('board', { x: coords.x, y: coords.y }),
    },
    {
      id: 'ctx-add-frame',
      label: 'Grupo',
      icon: <Frame className="w-3.5 h-3.5" />,
      onSelect: () => addFrame({ x: coords.x, y: coords.y }),
    },
    { type: 'divider', id: 'ctx-div-media' },
    {
      id: 'ctx-add-gallery',
      label: 'Imagem da Galeria',
      icon: <ImagePlus className="w-3.5 h-3.5" />,
      onSelect: () => {
        setPendingInsertCoords(coords);
        setGalleryPickerOpen(true);
      },
    },
    {
      id: 'ctx-add-upload',
      label: 'Importar Imagem / Fotos',
      icon: <ImagePlus className="w-3.5 h-3.5" />,
      onSelect: () => {
        setPendingInsertCoords(coords);
        setMediaOpen(true);
      },
    },
    { type: 'divider', id: 'ctx-div-view' },
    {
      id: 'ctx-fit-view',
      label: 'Centralizar visão no quadro',
      icon: <Maximize2 className="w-3.5 h-3.5" />,
      onSelect: fitBoardView,
    },
  ];

  const handleStageContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.shiftKey) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-mood-card]')) return;
    if (target.closest('[data-quick-add-ui]')) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    setQuickCreateOpen(false);
    openMenu(e, buildCanvasCreationEntries(pt), `Criar no ${boardTitle}`);
  };

  const handleSideDotPointerDown = (
    e: PointerEvent<HTMLButtonElement>,
    card: MoodCard,
    side: MoodCardSide
  ) => {
    e.stopPropagation();
    e.preventDefault();

    // If user already clicked a dot on another card, clicking this dot completes the connection!
    if (pendingConnect && pendingConnect.fromId !== card.id) {
      createConnectorBetween(pendingConnect.fromId, card.id, pendingConnect.fromSide, side);
      setPendingConnect(null);
      setLiveConnector(null);
      return;
    }

    const pt = getCardSidePoint(card, side);
    dragRef.current = {
      kind: 'connect_drag',
      fromId: card.id,
      fromSide: side,
      startClientX: e.clientX,
      startClientY: e.clientY,
      dragged: false,
    };
    setLiveConnector({ fromId: card.id, fromSide: side, toX: pt.x, toY: pt.y });
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  const handleStagePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && isMultiTouch()) {
      clearLongPressTimer();
      dragRef.current = null;
      setMarquee(null);
      setLiveStroke(null);
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest('[data-quick-add-ui]')) return;
    if (target.closest('[data-color-popover]')) return;
    if (target.closest('[data-mood-connector]')) return;
    if (target.closest('[data-mood-card]') && !spaceDown && tool === 'select') return;
    if (target.closest('[data-mood-frame-handle]') && !spaceDown && tool === 'select') return;

    setEditingConnectorId(null);
    setEditingHeadingId(null);
    setQuickCreateOpen(false);
    setColorPickerTarget(null);

    // Long-press (~480ms) on mobile touch opens element creation context menu
    if (e.pointerType === 'touch' && tool === 'select') {
      clearLongPressTimer();
      const touchClientX = e.clientX;
      const touchClientY = e.clientY;
      longPressOriginRef.current = { x: touchClientX, y: touchClientY, pointerId: e.pointerId };
      longPressTimerRef.current = window.setTimeout(() => {
        dragRef.current = null;
        const pt = toCanvasCoords(touchClientX, touchClientY);
        const syntheticEvt = {
          clientX: touchClientX,
          clientY: touchClientY,
          shiftKey: false,
          preventDefault: () => {},
          stopPropagation: () => {},
        } as unknown as ReactMouseEvent<HTMLDivElement>;
        openMenu(syntheticEvt, buildCanvasCreationEntries(pt), `Criar no ${boardTitle}`);
        clearLongPressTimer();
      }, 480);
    }

    if (tool === 'draw') {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      setLiveStroke([pt]);
      setDrawSwatchesOpen(false);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'eraser') {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      const radius = 16 / Math.max(0.25, zoom);
      const hitIds = activeBoard.strokes
        .filter((st) => doesPointHitStroke(st.points, pt, radius))
        .map((st) => st.id);
      erasingSessionRef.current = { active: true, erasedAny: hitIds.length > 0 };
      if (hitIds.length > 0) {
        const hitSet = new Set(hitIds);
        onUpdateBoard(activeBoard.id, (b) => ({
          ...b,
          strokes: b.strokes.filter((st) => !hitSet.has(st.id)),
          updatedAt: new Date().toISOString(),
        }));
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (spaceDown || e.button === 1 || e.altKey) {
      setPendingConnect(null);
      dragRef.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Normal mode on empty background: drag pans smoothly; Shift+drag does marquee multi-select
    const additive = e.shiftKey;
    if (!additive) {
      setSelectedCardIds([]);
      setSelectedFrameId(null);
      setSelectedConnectorId(null);
      setPendingConnect(null);
      dragRef.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const pt = toCanvasCoords(e.clientX, e.clientY);
    const baseSelection = [...selectedCardIds];
    setSelectedFrameId(null);
    setSelectedConnectorId(null);
    setPendingConnect(null);
    setMarquee({ x: pt.x, y: pt.y, w: 0, h: 0 });
    dragRef.current = {
      kind: 'marquee',
      startCanvasX: pt.x,
      startCanvasY: pt.y,
      additive,
      baseSelection,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && isMultiTouch()) {
      clearLongPressTimer();
      dragRef.current = null;
      setMarquee(null);
      setLiveStroke(null);
      return;
    }
    if (longPressOriginRef.current) {
      const dist = Math.hypot(
        e.clientX - longPressOriginRef.current.x,
        e.clientY - longPressOriginRef.current.y
      );
      if (dist > 8) clearLongPressTimer();
    }

    if (tool === 'draw' && liveStroke) {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      if (e.shiftKey) {
        setLiveStroke((prev) => (prev && prev.length > 0 ? [prev[0], pt] : [pt]));
      } else {
        setLiveStroke((prev) => (prev ? [...prev, pt] : [pt]));
      }
      return;
    }

    if (tool === 'eraser' && erasingSessionRef.current.active) {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      const radius = 16 / Math.max(0.25, zoom);
      const hitIds = activeBoard.strokes
        .filter((st) => doesPointHitStroke(st.points, pt, radius))
        .map((st) => st.id);
      if (hitIds.length > 0) {
        erasingSessionRef.current.erasedAny = true;
        const hitSet = new Set(hitIds);
        onUpdateBoard(activeBoard.id, (b) => ({
          ...b,
          strokes: b.strokes.filter((st) => !hitSet.has(st.id)),
          updatedAt: new Date().toISOString(),
        }));
      }
      return;
    }

    // If user clicked a side dot (pendingConnect), show live arrow following mouse
    if (pendingConnect && !dragRef.current) {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      setLiveConnector({
        fromId: pendingConnect.fromId,
        fromSide: pendingConnect.fromSide,
        toX: pt.x,
        toY: pt.y,
      });
    }

    const dr = dragRef.current;
    if (!dr) return;

    if (dr.kind === 'connect_drag') {
      const dist = Math.hypot(e.clientX - dr.startClientX, e.clientY - dr.startClientY);
      if (dist > 6) dr.dragged = true;
      const pt = toCanvasCoords(e.clientX, e.clientY);
      setLiveConnector({
        fromId: dr.fromId,
        fromSide: dr.fromSide,
        toX: pt.x,
        toY: pt.y,
      });
      return;
    }

    if (dr.kind === 'pan') {
      setPan({
        x: dr.origX + (e.clientX - dr.startX),
        y: dr.origY + (e.clientY - dr.startY),
      });
      return;
    }

    if (dr.kind === 'marquee') {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      const x = Math.min(dr.startCanvasX, pt.x);
      const y = Math.min(dr.startCanvasY, pt.y);
      const w = Math.abs(pt.x - dr.startCanvasX);
      const h = Math.abs(pt.y - dr.startCanvasY);
      setMarquee({ x, y, w, h });
      if (w > 4 || h > 4) {
        const hits = activeBoard.cards
          .filter((c) => {
            const ch = estimateCardHeight(c);
            return c.x + c.width >= x && c.x <= x + w && c.y + ch >= y && c.y <= y + h;
          })
          .map((c) => c.id);
        const merged = dr.additive
          ? Array.from(new Set([...dr.baseSelection, ...hits]))
          : hits;
        setSelectedCardIds(merged);
      }
      return;
    }

    if (dr.kind === 'cards') {
      let dx = Math.round((e.clientX - dr.startX) / zoom);
      let dy = Math.round((e.clientY - dr.startY) / zoom);
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        dr.moved = true;
        lastDragMovedRef.current = true;
      }

      const anchorCard = activeBoard.cards.find((c) => c.id === dr.anchorCardId);
      const anchorOrig = dr.origPositions[dr.anchorCardId];
      const movingSet = new Set(Object.keys(dr.origPositions));
      const guides: SnapGuideLine[] = [];

      if (anchorCard && anchorOrig && !e.altKey) {
        const aw = anchorCard.width;
        const ah = estimateCardHeight(anchorCard);
        const candX = anchorOrig.x + dx;
        const candY = anchorOrig.y + dy;

        const candXPoints = [
          { val: candX },
          { val: candX + aw / 2 },
          { val: candX + aw },
        ];
        const candYPoints = [
          { val: candY },
          { val: candY + ah / 2 },
          { val: candY + ah },
        ];

        let bestDxDiff = SNAP_THRESHOLD + 1;
        let snapXLine: number | null = null;
        let snapXAdjust = 0;

        let bestDyDiff = SNAP_THRESHOLD + 1;
        let snapYLine: number | null = null;
        let snapYAdjust = 0;

        for (const other of activeBoard.cards) {
          if (movingSet.has(other.id)) continue;
          const oh = estimateCardHeight(other);
          const otherXs = [other.x, other.x + other.width / 2, other.x + other.width];
          const otherYs = [other.y, other.y + oh / 2, other.y + oh];

          for (const cx of candXPoints) {
            for (const ox of otherXs) {
              const diff = Math.abs(cx.val - ox);
              if (diff <= SNAP_THRESHOLD && diff < bestDxDiff) {
                bestDxDiff = diff;
                snapXLine = ox;
                snapXAdjust = ox - cx.val;
              }
            }
          }
          for (const cy of candYPoints) {
            for (const oy of otherYs) {
              const diff = Math.abs(cy.val - oy);
              if (diff <= SNAP_THRESHOLD && diff < bestDyDiff) {
                bestDyDiff = diff;
                snapYLine = oy;
                snapYAdjust = oy - cy.val;
              }
            }
          }
        }

        if (snapXLine !== null) {
          dx += Math.round(snapXAdjust);
          guides.push({ axis: 'x', pos: snapXLine });
        }
        if (snapYLine !== null) {
          dy += Math.round(snapYAdjust);
          guides.push({ axis: 'y', pos: snapYLine });
        }
        if (snapToGridEnabled) {
          if (snapXLine === null) {
            const snappedX = Math.round((anchorOrig.x + dx) / gridStepPx) * gridStepPx;
            dx = snappedX - anchorOrig.x;
          }
          if (snapYLine === null) {
            const snappedY = Math.round((anchorOrig.y + dy) / gridStepPx) * gridStepPx;
            dy = snappedY - anchorOrig.y;
          }
        }
      }

      setSnapGuides(guides);
      onUpdateBoard(activeBoard.id, (b) => ({
        ...b,
        cards: b.cards.map((c) => {
          const orig = dr.origPositions[c.id];
          return orig ? { ...c, x: orig.x + dx, y: orig.y + dy } : c;
        }),
        updatedAt: new Date().toISOString(),
      }));
      return;
    }

    if (dr.kind === 'frame_move') {
      const dx = Math.round((e.clientX - dr.startX) / zoom);
      const dy = Math.round((e.clientY - dr.startY) / zoom);
      onUpdateBoard(activeBoard.id, (b) => ({
        ...b,
        frames: (b.frames || []).map((f) =>
          f.id === dr.frameId ? { ...f, x: dr.origX + dx, y: dr.origY + dy } : f
        ),
        cards: b.cards.map((c) => {
          const orig = dr.containedCards[c.id];
          return orig ? { ...c, x: orig.x + dx, y: orig.y + dy } : c;
        }),
        updatedAt: new Date().toISOString(),
      }));
      return;
    }

    if (dr.kind === 'card_resize') {
      const dx = Math.round((e.clientX - dr.startX) / zoom);
      const dy = Math.round((e.clientY - dr.startY) / zoom);
      updateCard(dr.cardId, (c) => ({
        ...c,
        width: Math.max(160, Math.min(760, dr.origW + dx)),
        height: Math.max(84, Math.min(760, dr.origH + dy)),
      }));
      return;
    }

    if (dr.kind === 'frame_resize') {
      const dx = Math.round((e.clientX - dr.startX) / zoom);
      const dy = Math.round((e.clientY - dr.startY) / zoom);
      updateFrame(dr.frameId, (f) => ({
        ...f,
        width: Math.max(220, dr.origW + dx),
        height: Math.max(160, dr.origH + dy),
      }));
    }
  };

  const handleStagePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    clearLongPressTimer();
    const dr = dragRef.current;

    if (dr?.kind === 'connect_drag') {
      if (dr.dragged) {
        const pt = toCanvasCoords(e.clientX, e.clientY);
        // Find card under drop coordinates
        const targetCard = activeBoard.cards.find((c) => {
          if (c.id === dr.fromId) return false;
          const ch = estimateCardHeight(c);
          return pt.x >= c.x - 14 && pt.x <= c.x + c.width + 14 && pt.y >= c.y - 14 && pt.y <= c.y + ch + 14;
        });
        if (targetCard) {
          const toSide = pickNearestSide(targetCard, pt.x, pt.y);
          createConnectorBetween(dr.fromId, targetCard.id, dr.fromSide, toSide);
        }
        setPendingConnect(null);
        setLiveConnector(null);
      } else {
        // Short click on side dot -> arm click-to-connect mode!
        setPendingConnect({ fromId: dr.fromId, fromSide: dr.fromSide });
      }
      dragRef.current = null;
      return;
    }

    if (tool === 'eraser' && erasingSessionRef.current.active) {
      const didErase = erasingSessionRef.current.erasedAny;
      erasingSessionRef.current = { active: false, erasedAny: false };
      if (didErase) {
        const entry: MoodHistoryEntry = {
          id: generateId('mh'),
          label: 'Apagar traço',
          timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          cards: activeBoard.cards,
          frames: activeBoard.frames || [],
          connectors: activeBoard.connectors,
          strokes: activeBoard.strokes,
        };
        setHistoryEntries((prev) => {
          const sliced = prev.slice(0, Math.max(0, historyCursor + 1));
          return [...sliced.slice(-29), entry];
        });
        setHistoryCursor((prev) => Math.min(29, Math.max(0, prev + 1)));
      }
    } else if (tool === 'draw' && liveStroke && liveStroke.length >= 2) {
      const endPt = toCanvasCoords(e.clientX, e.clientY);
      const finalPoints = e.shiftKey ? [liveStroke[0], endPt] : liveStroke;
      const stroke = {
        id: generateId('st'),
        color: drawStyle === 'marker' ? hexToRgba(drawColor, 0.36) : drawColor,
        width: drawStyle === 'marker' ? 14 : 3,
        points: finalPoints,
      };
      applyBoardMutation(drawStyle === 'marker' ? 'Traço marcador' : 'Traço livre', (b) => ({
        ...b,
        strokes: [...b.strokes, stroke],
        updatedAt: new Date().toISOString(),
      }));
    } else if (
      dr &&
      ((dr.kind === 'cards' && dr.moved) ||
        dr.kind === 'card_resize' ||
        dr.kind === 'frame_move' ||
        dr.kind === 'frame_resize')
    ) {
      const label =
        dr.kind === 'cards'
          ? 'Mover cartão'
          : dr.kind === 'card_resize'
          ? 'Redimensionar cartão'
          : dr.kind === 'frame_move'
          ? 'Mover grupo'
          : 'Redimensionar grupo';
      const entry: MoodHistoryEntry = {
        id: generateId('mh'),
        label,
        timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        cards: activeBoard.cards,
        frames: activeBoard.frames || [],
        connectors: activeBoard.connectors,
        strokes: activeBoard.strokes,
      };
      setHistoryEntries((prev) => {
        const sliced = prev.slice(0, Math.max(0, historyCursor + 1));
        return [...sliced.slice(-29), entry];
      });
      setHistoryCursor((prev) => Math.min(29, Math.max(0, prev + 1)));
    }

    setLiveStroke(null);
    setMarquee(null);
    setSnapGuides([]);
    dragRef.current = null;
  };

  const handleCardResizeDown = (e: PointerEvent<HTMLDivElement>, card: MoodCard) => {
    e.stopPropagation();
    setSelectedCardIds([card.id]);
    setSelectedFrameId(null);
    setSelectedConnectorId(null);
    dragRef.current = {
      kind: 'card_resize',
      cardId: card.id,
      startX: e.clientX,
      startY: e.clientY,
      origW: card.width,
      origH: estimateCardHeight(card),
    };
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  const handleCardSelect = (e: PointerEvent<HTMLDivElement>, card: MoodCard) => {
    const targetEl = e.target as HTMLElement;
    if (
      targetEl.closest('[data-color-popover]') ||
      targetEl.closest('[data-side-dot]') ||
      targetEl.closest('[data-drag-handle]')
    ) {
      return;
    }
    if (spaceDown || tool === 'draw' || tool === 'eraser') return;
    e.stopPropagation();

    // If click-to-connect is armed, clicking another card immediately finishes the arrow
    if (pendingConnect && pendingConnect.fromId !== card.id) {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      const toSide = pickNearestSide(card, pt.x, pt.y);
      createConnectorBetween(pendingConnect.fromId, card.id, pendingConnect.fromSide, toSide);
      setPendingConnect(null);
      setLiveConnector(null);
      return;
    }

    setColorPickerTarget(null);
    setSelectedFrameId(null);
    setSelectedConnectorId(null);
    setEditingConnectorId(null);

    if (e.shiftKey) {
      setSelectedCardIds((prev) =>
        prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]
      );
    } else if (!selectedCardIds.includes(card.id)) {
      setSelectedCardIds([card.id]);
    }
  };

  const handleCardPointerDown = (e: PointerEvent<HTMLElement>, card: MoodCard) => {
    if (spaceDown || tool === 'draw' || tool === 'eraser') return;
    e.stopPropagation();
    e.preventDefault();

    setColorPickerTarget(null);
    setSelectedFrameId(null);
    setSelectedConnectorId(null);
    setEditingConnectorId(null);

    let nextSelected: string[];
    if (e.shiftKey) {
      nextSelected = selectedCardIds.includes(card.id)
        ? selectedCardIds.filter((id) => id !== card.id)
        : [...selectedCardIds, card.id];
      setSelectedCardIds(nextSelected);
    } else if (selectedCardIds.includes(card.id)) {
      nextSelected = selectedCardIds;
    } else {
      nextSelected = [card.id];
      setSelectedCardIds(nextSelected);
    }

    const origPositions: Record<string, { x: number; y: number }> = {};
    for (const c of activeBoard.cards) {
      if (nextSelected.includes(c.id)) {
        origPositions[c.id] = { x: c.x, y: c.y };
      }
    }

    lastDragMovedRef.current = false;
    dragRef.current = {
      kind: 'cards',
      anchorCardId: card.id,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      origPositions,
    };
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  const handleFrameHeaderDown = (e: PointerEvent<HTMLDivElement>, frame: MoodBoardSection) => {
    const targetEl = e.target as HTMLElement;
    if (targetEl.closest('[data-color-popover]')) return;
    const tag = targetEl.tagName;
    if (tag === 'INPUT' || tag === 'BUTTON') return;
    if (spaceDown || tool === 'draw' || tool === 'eraser') return;
    e.stopPropagation();

    setColorPickerTarget(null);
    setSelectedFrameId(frame.id);
    setSelectedCardIds([]);
    setSelectedConnectorId(null);

    const containedCards: Record<string, { x: number; y: number }> = {};
    for (const c of activeBoard.cards) {
      const cx = c.x + c.width / 2;
      const cy = c.y + estimateCardHeight(c) / 2;
      if (
        cx >= frame.x &&
        cx <= frame.x + frame.width &&
        cy >= frame.y &&
        cy <= frame.y + frame.height
      ) {
        containedCards[c.id] = { x: c.x, y: c.y };
      }
    }

    dragRef.current = {
      kind: 'frame_move',
      frameId: frame.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: frame.x,
      origY: frame.y,
      containedCards,
    };
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  const handleFrameResizeDown = (e: PointerEvent<HTMLDivElement>, frame: MoodBoardSection) => {
    e.stopPropagation();
    setSelectedFrameId(frame.id);
    setSelectedCardIds([]);
    setSelectedConnectorId(null);
    dragRef.current = {
      kind: 'frame_resize',
      frameId: frame.id,
      startX: e.clientX,
      startY: e.clientY,
      origW: frame.width,
      origH: frame.height,
    };
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  return (
    <div ref={moodboardRootRef} className="h-full flex flex-col overflow-hidden bg-transparent relative">
      <CollaborativeCursorsOverlay
        boardId={`${boardIdPrefix}_${activeBoard?.id || 'main'}`}
        displayName={boardTitle}
        containerRef={moodboardRootRef}
        showBar={coopOpen}
      />

      {/* Mobile Compact Single-Line Top Bar */}
      <div
        data-testid="mobile-moodboard-topbar"
        className="md:hidden px-2.5 py-1.5 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between gap-1.5 shrink-0"
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {breadcrumbs.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectBoard(breadcrumbs[breadcrumbs.length - 2].id)}
              aria-label="Voltar ao quadro anterior"
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          <label className="relative flex-1 min-w-0 max-w-[205px] h-9 inline-flex items-center gap-1.5 px-2.5 rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink)] cursor-pointer">
            <LayoutGrid className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] shrink-0" />
            <span className="truncate font-medium flex-1">{activeBoard.name}</span>
            <ChevronDown className="w-3 h-3 text-[var(--cg-ink-muted)] shrink-0" />
            <select
              value={activeBoard.id}
              onChange={(e) => {
                if (isCreateBoardOption(e.target.value)) {
                  setCreateBoardDraftName('');
                  setCreateBoardModalOpen(true);
                  return;
                }
                onSelectBoard(e.target.value);
              }}
              aria-label={boardTitle === 'Mapa Mental' ? 'Selecionar mapa mental' : 'Selecionar quadro'}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            >
              {boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
              <option value={BOARD_CREATE_OPTION_VALUE}>
                {boardTitle === 'Mapa Mental' ? '+ Novo mapa...' : '+ Novo quadro...'}
              </option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={undoBoard}
            disabled={historyCursor <= 0}
            aria-label="Voltar última ação"
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-35 shrink-0"
          >
            <History className="w-4 h-4" />
          </button>

          {tool === 'draw' && (
            <div className="relative shrink-0" data-color-popover>
              <button
                type="button"
                data-testid="mobile-draw-color-btn"
                onClick={() => setDrawSwatchesOpen((v) => !v)}
                aria-label="Escolher cor do traço"
                className="w-8 h-8 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <span
                  className="w-4 h-4 rounded-full ring-1 ring-white/40"
                  style={{ backgroundColor: drawColor }}
                />
              </button>
              {drawSwatchesOpen && (
                <div
                  data-testid="mobile-draw-color-swatches"
                  className="absolute right-0 top-full mt-1.5 z-50 p-2 rounded-xl bg-[#111622] border border-white/15 shadow-2xl space-y-2"
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDrawStyle('pen')}
                      aria-label="Caneta"
                      aria-pressed={drawStyle === 'pen'}
                      className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium border cursor-pointer ${
                        drawStyle === 'pen'
                          ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                          : 'border-white/15 text-white/70'
                      }`}
                    >
                      <PenTool className="w-3 h-3" />
                      <span>Caneta</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawStyle('marker')}
                      aria-label="Marcador"
                      aria-pressed={drawStyle === 'marker'}
                      className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium border cursor-pointer ${
                        drawStyle === 'marker'
                          ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                          : 'border-white/15 text-white/70'
                      }`}
                    >
                      <Highlighter className="w-3 h-3" />
                      <span>Marcador</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MOODBOARD_DRAW_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.label}
                        aria-label={`Cor ${sw.label}`}
                        onClick={() => {
                          setDrawColor(sw.hex);
                          setDrawSwatchesOpen(false);
                        }}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                          drawColor.toUpperCase() === sw.hex
                            ? 'border-white scale-110'
                            : 'border-white/25'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <MobileCompactToggleButton
            testId="mobile-moodboard-tools-toggle"
            ariaLabel="Ferramentas do quadro (toque alterna Normal/Desenho/Borracha · segure ações)"
            title={tool === 'draw' ? 'Desenho' : tool === 'eraser' ? 'Borracha' : 'Normal'}
            active={tool === 'draw' || tool === 'eraser' || coopOpen}
            activeStyle={tool === 'draw' || tool === 'eraser' ? 'solid' : 'outline'}
            widthClass="w-9"
            heightClass="h-9"
            iconClassName="w-4 h-4"
            icon={tool === 'draw' ? PenTool : tool === 'eraser' ? Eraser : MousePointer2}
            onTap={() => {
              setTool((prev) =>
                prev === 'select' ? 'draw' : prev === 'draw' ? 'eraser' : 'select'
              );
              setPendingConnect(null);
              setLiveConnector(null);
              setDrawSwatchesOpen(false);
            }}
            options={[
              {
                id: 'select',
                label: 'Modo Normal',
                icon: MousePointer2,
                active: tool === 'select',
                onSelect: () => {
                  setTool('select');
                  setPendingConnect(null);
                  setLiveConnector(null);
                  setDrawSwatchesOpen(false);
                },
              },
              {
                id: 'draw',
                label: 'Traço livre',
                icon: PenTool,
                active: tool === 'draw',
                onSelect: () => {
                  setTool('draw');
                  setPendingConnect(null);
                  setLiveConnector(null);
                },
              },
              {
                id: 'eraser',
                label: 'Borracha',
                icon: Eraser,
                active: tool === 'eraser',
                onSelect: () => {
                  setTool('eraser');
                  setPendingConnect(null);
                  setLiveConnector(null);
                  setDrawSwatchesOpen(false);
                },
              },
              {
                id: 'fit',
                label: 'Ajustar visão',
                icon: Maximize2,
                active: false,
                onSelect: fitBoardView,
              },
              {
                id: 'coop',
                label: coopOpen ? 'Ocultar Co-op' : 'Sala Co-op P2P',
                icon: Users,
                active: coopOpen,
                onSelect: () => setCoopOpen((v) => !v),
              },
              ...(activeBoard.strokes.length > 0
                ? [
                    {
                      id: 'clear-strokes',
                      label: 'Limpar traços',
                      icon: Trash2,
                      active: false,
                      onSelect: () =>
                        applyBoardMutation('Limpar traços', (b) => ({
                          ...b,
                          strokes: [],
                          updatedAt: new Date().toISOString(),
                        })),
                    },
                  ]
                : []),
              ...(boards.length > 1
                ? [
                    {
                      id: 'delete-board',
                      label: 'Excluir quadro',
                      icon: Trash2,
                      active: false,
                      onSelect: () => onDeleteBoard(activeBoard.id),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </div>

      {/* Mobile Contextual Strip for Multi-Selection or Selected Connector */}
      {(selectedCardIds.length >= 2 || selectedConnector) && (
        <div className="md:hidden px-2.5 py-1.5 border-b border-[var(--cg-border)] bg-[var(--cg-surface-soft)] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar shrink-0 text-xs">
          {selectedCardIds.length >= 2 ? (
            <>
              <span className="font-medium text-[var(--cg-accent-text)] whitespace-nowrap">
                {selectedCardIds.length} selecionados
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => groupSelectionIntoFrame()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--cg-accent)] text-white text-[11px]"
                >
                  <Group className="w-3 h-3" />
                  <span>Agrupar</span>
                </button>
                <button
                  type="button"
                  onClick={removeSelectedCards}
                  aria-label="Excluir selecionados"
                  className="p-1 text-[#FCA5A5] hover:text-white"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : selectedConnector ? (
            <>
              <input
                type="text"
                value={selectedConnector.label || ''}
                onChange={(e) =>
                  updateConnector(selectedConnector.id, (cn) => ({ ...cn, label: e.target.value }))
                }
                placeholder="Rótulo da seta..."
                aria-label="Rótulo do conector"
                className="flex-1 min-w-[90px] bg-transparent text-xs text-[var(--cg-ink)] outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  updateConnector(selectedConnector.id, (cn) => ({
                    ...cn,
                    curve: cn.curve === 'curved' ? 'straight' : 'curved',
                  }))
                }
                className="px-2 py-0.5 rounded border border-[var(--cg-border)] text-[10px] text-[var(--cg-ink)] shrink-0"
              >
                {selectedConnector.curve === 'curved' ? 'Curva' : 'Reta'}
              </button>
              <button
                type="button"
                onClick={() => removeConnector(selectedConnector.id)}
                aria-label="Excluir conector"
                className="p-1 text-[#FCA5A5] shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          ) : null}
        </div>
      )}

      {/* Desktop Top Bar */}
      <div className="hidden md:flex px-4 py-1.5 min-h-[3rem] border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 max-w-full">
          {breadcrumbs.length > 1 && (
            <AccessibleTooltip content="Voltar ao quadro anterior" side="bottom">
              <button
                type="button"
                onClick={() => onSelectBoard(breadcrumbs[breadcrumbs.length - 2].id)}
                aria-label="Voltar ao quadro anterior"
                className="p-1.5 rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          )}

          <select
            value={activeBoard.id}
            onChange={(e) => {
              if (isCreateBoardOption(e.target.value)) {
                setCreateBoardDraftName('');
                setCreateBoardModalOpen(true);
                return;
              }
              onSelectBoard(e.target.value);
            }}
            aria-label={boardTitle === 'Mapa Mental' ? 'Selecionar mapa mental' : 'Selecionar quadro'}
            data-testid="board-selector"
            className="px-2.5 py-1.5 text-xs font-medium rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] max-w-[240px] truncate cursor-pointer focus:outline-none focus:border-[var(--cg-accent)]"
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
            <option value={BOARD_CREATE_OPTION_VALUE}>
              {boardTitle === 'Mapa Mental' ? '+ Novo mapa...' : '+ Novo quadro...'}
            </option>
          </select>

          {boards.length > 1 && (
            <AccessibleTooltip content="Excluir quadro atual" side="bottom">
              <button
                type="button"
                onClick={() => onDeleteBoard(activeBoard.id)}
                aria-label="Excluir quadro atual"
                className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[#FCA5A5]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          )}
        </div>

        {/* Inline quick edit for selected connector */}
        {selectedConnector && (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-accent)]/50 text-xs">
            <Tag className="w-3 h-3 text-[var(--cg-accent-text)]" />
            <input
              type="text"
              value={selectedConnector.label || ''}
              onChange={(e) =>
                updateConnector(selectedConnector.id, (cn) => ({ ...cn, label: e.target.value }))
              }
              placeholder="Rótulo da seta..."
              aria-label="Rótulo do conector"
              className="w-28 bg-transparent text-xs text-[var(--cg-ink)] outline-none"
            />
            <div className="flex items-center gap-1">
              {FRAME_TONES.slice(0, 5).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-label={`Cor da seta ${t.label}`}
                  onClick={() =>
                    updateConnector(selectedConnector.id, (cn) => ({ ...cn, color: t.id }))
                  }
                  className={`w-3.5 h-3.5 rounded-full border ${
                    (selectedConnector.color || '#60A5FA') === t.id
                      ? 'border-white scale-110'
                      : 'border-white/25'
                  }`}
                  style={{ backgroundColor: t.id }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                updateConnector(selectedConnector.id, (cn) => ({
                  ...cn,
                  curve: cn.curve === 'curved' ? 'straight' : 'curved',
                }))
              }
              className={`px-1.5 py-0.5 rounded text-[10px] border ${
                selectedConnector.curve === 'curved'
                  ? 'border-[var(--cg-accent)] text-[var(--cg-accent-text)]'
                  : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
              }`}
            >
              Curva
            </button>
            <button
              type="button"
              onClick={() =>
                updateConnector(selectedConnector.id, (cn) => ({ ...cn, dashed: !cn.dashed }))
              }
              className={`px-1.5 py-0.5 rounded text-[10px] border ${
                selectedConnector.dashed
                  ? 'border-[var(--cg-accent)] text-[var(--cg-accent-text)]'
                  : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
              }`}
            >
              Tracejado
            </button>
            <AccessibleTooltip content="Excluir conector" side="bottom">
              <button
                type="button"
                onClick={() => removeConnector(selectedConnector.id)}
                aria-label="Excluir conector"
                className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[#FCA5A5]"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </AccessibleTooltip>
          </div>
        )}

        {selectedCardIds.length >= 2 && (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--cg-accent-soft)] border border-[var(--cg-accent)]/40 text-xs">
            <span className="font-medium text-[var(--cg-accent-text)]">
              {selectedCardIds.length} selecionados
            </span>
            <button
              type="button"
              onClick={() => groupSelectionIntoFrame()}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--cg-accent)] text-white text-[11px]"
            >
              <Group className="w-3 h-3" />
              <span>Agrupar</span>
            </button>
            <AccessibleTooltip content="Excluir cartões selecionados (Delete)" side="bottom">
              <button
                type="button"
                onClick={removeSelectedCards}
                aria-label="Excluir selecionados"
                className="p-0.5 text-[#FCA5A5] hover:text-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          </div>
        )}

        {/* Right Controls: 1-click Undo, Normal/Draw Toggle, Zoom, Co-op */}
        <div className="flex items-center gap-1.5 flex-wrap max-w-full">
          {/* 1-click Undo button (no separate undo/redo arrows) */}
          <AccessibleTooltip
            content={
              historyCursor > 0
                ? 'Voltar 1 ação (Ctrl+Z · Ctrl+Y refaz)'
                : 'Nenhuma ação para voltar'
            }
            side="bottom"
          >
            <button
              type="button"
              onClick={undoBoard}
              disabled={historyCursor <= 0}
              aria-label="Voltar última ação"
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)]/50 disabled:opacity-40 transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              <span className="font-mono text-[10px] tabular-nums">
                {Math.max(0, historyCursor)}
              </span>
            </button>
          </AccessibleTooltip>

          {/* Tool Mode: Normal / Desenho / Borracha */}
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]">
            <AccessibleTooltip content="Modo Normal (selecionar e mover)" side="bottom">
              <button
                type="button"
                onClick={() => {
                  setTool('select');
                  setPendingConnect(null);
                  setLiveConnector(null);
                }}
                aria-label="Modo normal"
                aria-pressed={tool === 'select'}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  tool === 'select'
                    ? 'bg-[var(--cg-accent)] text-white shadow-sm'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Normal</span>
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Desenhar traço livre" side="bottom">
              <button
                type="button"
                data-testid="moodboard-draw-btn"
                onClick={() => {
                  setTool((prev) => (prev === 'draw' ? 'select' : 'draw'));
                  setPendingConnect(null);
                  setLiveConnector(null);
                }}
                aria-label="Modo desenho"
                aria-pressed={tool === 'draw'}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  tool === 'draw'
                    ? 'bg-[var(--cg-accent)] text-white shadow-sm'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Desenho</span>
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Borracha de traços livres" side="bottom">
              <button
                type="button"
                data-testid="moodboard-eraser-btn"
                onClick={() => {
                  setTool((prev) => (prev === 'eraser' ? 'select' : 'eraser'));
                  setPendingConnect(null);
                  setLiveConnector(null);
                }}
                aria-label="Borracha de traços"
                aria-pressed={tool === 'eraser'}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  tool === 'eraser'
                    ? 'bg-[var(--cg-accent)] text-white shadow-sm'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Borracha</span>
              </button>
            </AccessibleTooltip>
          </div>

          {tool === 'draw' && (
            <div
              data-testid="moodboard-draw-swatches"
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]"
              role="group"
              aria-label="Ferramentas e cores do traço"
            >
              <AccessibleTooltip content="Caneta (traço sólido · segure Shift para linha reta)" side="bottom">
                <button
                  type="button"
                  data-testid="moodboard-pen-btn"
                  aria-label="Caneta"
                  aria-pressed={drawStyle === 'pen'}
                  onClick={() => setDrawStyle('pen')}
                  className={`p-1 rounded transition-colors cursor-pointer ${
                    drawStyle === 'pen'
                      ? 'bg-[var(--cg-accent)] text-white'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Marcador (menor opacidade · segure Shift para linha reta)" side="bottom">
                <button
                  type="button"
                  data-testid="moodboard-marker-btn"
                  aria-label="Marcador"
                  aria-pressed={drawStyle === 'marker'}
                  onClick={() => setDrawStyle('marker')}
                  className={`p-1 rounded transition-colors cursor-pointer ${
                    drawStyle === 'marker'
                      ? 'bg-[var(--cg-accent)] text-white'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <span className="w-px h-3.5 bg-[var(--cg-border)]" aria-hidden="true" />
              <div className="inline-flex items-center gap-1" role="radiogroup" aria-label="Seleção de cores do traço">
                {MOODBOARD_DRAW_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.label}
                    aria-label={`Cor ${sw.label}`}
                    aria-checked={drawColor.toUpperCase() === sw.hex}
                    role="radio"
                    onClick={() => setDrawColor(sw.hex)}
                    className={`w-4 h-4 rounded-full border-2 transition-transform cursor-pointer ${
                      drawColor.toUpperCase() === sw.hex
                        ? 'border-white scale-115 shadow-sm'
                        : 'border-white/20 hover:scale-110'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>
          )}

          {activeBoard.strokes.length > 0 && (
            <AccessibleTooltip content="Apagar todos os traços livres" side="bottom">
              <button
                type="button"
                onClick={() =>
                  applyBoardMutation('Limpar traços', (b) => ({
                    ...b,
                    strokes: [],
                    updatedAt: new Date().toISOString(),
                  }))
                }
                aria-label="Limpar traços livres"
                className="px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] whitespace-nowrap"
              >
                Limpar traços
              </button>
            </AccessibleTooltip>
          )}

          <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs">
            <AccessibleTooltip content="Reduzir zoom" side="bottom">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.15).toFixed(2))))}
                aria-label="Reduzir zoom"
              >
                <ZoomOut className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]" />
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Centralizar e ajustar visão ao conteúdo" side="bottom">
              <button
                type="button"
                onClick={fitBoardView}
                className="font-mono tabular-nums w-11 text-center text-[var(--cg-ink)] hover:text-[var(--cg-accent-text)]"
              >
                {Math.round(zoom * 100)}%
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Aumentar zoom" side="bottom">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                aria-label="Aumentar zoom"
              >
                <ZoomIn className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]" />
              </button>
            </AccessibleTooltip>
          </div>

          <AccessibleTooltip content={coopOpen ? 'Ocultar sala Co-op P2P' : 'Abrir sala Co-op P2P'} side="bottom">
            <button
              type="button"
              onClick={() => setCoopOpen((v) => !v)}
              aria-label="Alternar menu Co-op P2P"
              className={`p-1.5 rounded-lg border transition-colors shrink-0 ${
                coopOpen
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Main Infinite Canvas Stage (Inspector Removed) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div
          ref={stageRef}
          {...pinchPanHandlers}
          onContextMenu={handleStageContextMenu}
          onDoubleClick={(e) => {
            const target = e.target as HTMLElement;
            if (
              target.closest('[data-mood-card]') ||
              target.closest('[data-mood-frame-handle]') ||
              target.closest('[data-mood-connector]') ||
              target.closest('[data-quick-add-ui]')
            ) {
              return;
            }
            const pt = toCanvasCoords(e.clientX, e.clientY);
            addCard('note', { x: pt.x - 125, y: pt.y - 50 });
          }}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          className={`flex-1 relative overflow-hidden select-none bg-[#0D1117] ${
            spaceDown
              ? 'cursor-grab'
              : tool === 'draw' || tool === 'eraser'
              ? 'cursor-crosshair'
              : 'cursor-default'
          }`}
          style={{
            touchAction: 'none',
            backgroundImage: 'radial-gradient(rgba(148,163,184,0.16) 1px, transparent 1px)',
            backgroundSize: `${gridStepPx * zoom}px ${gridStepPx * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
        >
          {/* Bottom-Right Quick Create + Button (zero overlap with Co-op pill at top-left) */}
          <div data-quick-add-ui className="absolute bottom-4 right-4 z-30 flex flex-col-reverse items-end gap-2">
            <AccessibleTooltip content={`Adicionar elemento ao ${boardTitle}`} side="left">
              <button
                type="button"
                data-testid="board-quick-add-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setQuickCreateOpen((v) => !v);
                }}
                aria-expanded={quickCreateOpen}
                aria-label={`Adicionar elemento ao ${boardTitle}`}
                className="w-11 h-11 rounded-2xl bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white shadow-2xl border border-white/15 flex items-center justify-center transition-transform active:scale-95"
              >
                <Plus className={`w-5 h-5 transition-transform ${quickCreateOpen ? 'rotate-45' : ''}`} />
              </button>
            </AccessibleTooltip>

            {quickCreateOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-52 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/95 backdrop-blur-xl shadow-2xl p-1.5 space-y-0.5"
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Criar no {boardTitle}
                </div>
                {[
                  { kind: 'note' as const, icon: StickyNote, label: 'Nota' },
                  { kind: 'color' as const, icon: Palette, label: 'Cor (#HEX)' },
                  { kind: 'todo' as const, icon: CheckSquare, label: 'Checklist' },
                  { kind: 'heading' as const, icon: Heading2, label: 'Título' },
                  { kind: 'tree' as const, icon: GitFork, label: 'Árvore' },
                  { kind: 'board' as const, icon: FolderKanban, label: 'Sub-quadro' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => addCard(item.kind)}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs text-[var(--cg-ink)] hover:bg-[var(--cg-accent-soft)] transition-colors text-left"
                    >
                      <Icon className="w-3.5 h-3.5 text-[var(--cg-accent-text)] shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => addFrame()}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs text-[var(--cg-ink)] hover:bg-[var(--cg-accent-soft)] transition-colors text-left"
                >
                  <Frame className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                  <span>Grupo</span>
                </button>
                <div className="my-1 border-t border-[var(--cg-border)]" />
                <button
                  type="button"
                  onClick={() => {
                    setPendingInsertCoords(null);
                    setQuickCreateOpen(false);
                    setGalleryPickerOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs text-[var(--cg-ink)] hover:bg-[var(--cg-accent-soft)] transition-colors text-left"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                  <span>Imagem da Galeria</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingInsertCoords(null);
                    setQuickCreateOpen(false);
                    setMediaOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs text-[var(--cg-ink)] hover:bg-[var(--cg-accent-soft)] transition-colors text-left"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#FB7185] shrink-0" />
                  <span>Importar Imagem</span>
                </button>
              </div>
            )}
          </div>

          {pendingConnect && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-[var(--cg-accent)] text-white text-xs shadow-lg flex items-center gap-2">
              <span>Clique em outro cartão para conectar</span>
              <button
                type="button"
                onClick={() => {
                  setPendingConnect(null);
                  setLiveConnector(null);
                }}
                className="underline text-[11px] opacity-90 hover:opacity-100"
              >
                Esc
              </button>
            </div>
          )}

          <div
            className="absolute inset-0 origin-top-left"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
          >
            {/* Resizable Grupos (behind cards) */}
            {frames.map((frame) => {
              const isSelected = selectedFrameId === frame.id;
              const isColorOpen =
                colorPickerTarget?.kind === 'frame' && colorPickerTarget.id === frame.id;
              return (
                <div
                  key={frame.id}
                  style={{
                    left: frame.x,
                    top: frame.y,
                    width: frame.width,
                    height: frame.height,
                    borderColor: isSelected ? '#60A5FA' : `${frame.color}88`,
                    backgroundColor: `${frame.color}14`,
                  }}
                  className={`absolute rounded-2xl border-2 transition-shadow ${
                    isSelected ? 'ring-2 ring-[#60A5FA]/35 shadow-xl' : 'border-dashed'
                  }`}
                >
                  {/* Draggable Grupo Header */}
                  <div
                    data-mood-frame-handle
                    onPointerDown={(e) => handleFrameHeaderDown(e, frame)}
                    style={{ backgroundColor: `${frame.color}28` }}
                    className="relative flex items-center justify-between gap-2 px-3 py-1.5 rounded-t-[14px] border-b border-white/10 cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <AccessibleTooltip content="Mudar cor do grupo" side="top">
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setColorPickerTarget(
                              isColorOpen ? null : { kind: 'frame', id: frame.id }
                            );
                          }}
                          aria-label="Cor do grupo"
                          className="w-3 h-3 rounded-full shrink-0 ring-1 ring-white/40 hover:scale-125 transition-transform"
                          style={{ backgroundColor: frame.color }}
                        />
                      </AccessibleTooltip>
                      <input
                        type="text"
                        value={frame.title}
                        onChange={(e) =>
                          updateFrame(frame.id, (f) => ({ ...f, title: e.target.value }))
                        }
                        aria-label="Título do grupo"
                        className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-white/95 outline-none"
                      />
                    </div>
                    <AccessibleTooltip content="Remover grupo" side="top">
                      <button
                        type="button"
                        onClick={() => removeFrame(frame.id)}
                        aria-label="Remover grupo"
                        className="text-white/50 hover:text-[#FCA5A5] p-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </AccessibleTooltip>

                    {isColorOpen && (
                      <div
                        data-color-popover
                        onPointerDown={(e) => e.stopPropagation()}
                        className="absolute left-2 top-full mt-1.5 z-40 p-2 rounded-xl bg-[#111622] border border-white/15 shadow-2xl flex items-center gap-1.5"
                      >
                        {FRAME_TONES.map((tone) => (
                          <button
                            key={tone.id}
                            type="button"
                            title={tone.label}
                            aria-label={`Cor do grupo: ${tone.label}`}
                            onClick={() => {
                              updateFrame(frame.id, (f) => ({ ...f, color: tone.id }));
                              setColorPickerTarget(null);
                            }}
                            className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                              frame.color === tone.id ? 'border-white scale-110' : 'border-white/20'
                            }`}
                            style={{ backgroundColor: tone.id }}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Bottom-right corner resize handle */}
                  <div
                    data-mood-frame-handle
                    onPointerDown={(e) => handleFrameResizeDown(e, frame)}
                    title="Arraste para redimensionar grupo"
                    className="absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize flex items-end justify-end p-1"
                  >
                    <span
                      className="block w-2.5 h-2.5 rounded-br-sm border-r-2 border-b-2"
                      style={{ borderColor: frame.color }}
                    />
                  </div>
                </div>
              );
            })}

            {/* SVG Layer for Connectors, Snap Guides, Freehand Strokes & Marquee */}
            <svg className="overflow-visible absolute top-0 left-0 w-1 h-1 pointer-events-none">
              <defs>
                {Array.from(
                  new Set([
                    '#60A5FA',
                    '#FBBF24',
                    ...FRAME_TONES.map((t) => t.id),
                    ...activeBoard.connectors.map((cn) => cn.color || '#60A5FA'),
                  ])
                ).map((hex) => (
                  <marker
                    key={hex}
                    id={`mood-arrow-${hex.replace('#', '')}`}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={hex} />
                  </marker>
                ))}
              </defs>

              {/* Magnetic Snap Guides */}
              {snapGuides.map((g, idx) =>
                g.axis === 'x' ? (
                  <line
                    key={`snap-x-${idx}`}
                    x1={g.pos}
                    y1={-4000}
                    x2={g.pos}
                    y2={4000}
                    stroke="#38BDF8"
                    strokeWidth={1.5 / zoom}
                    strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                  />
                ) : (
                  <line
                    key={`snap-y-${idx}`}
                    x1={-4000}
                    y1={g.pos}
                    x2={4000}
                    y2={g.pos}
                    stroke="#38BDF8"
                    strokeWidth={1.5 / zoom}
                    strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                  />
                )
              )}

              {/* Connector Arrows */}
              {activeBoard.connectors.map((conn) => {
                const from = activeBoard.cards.find((c) => c.id === conn.fromId);
                const to = activeBoard.cards.find((c) => c.id === conn.toId);
                if (!from || !to) return null;
                const { x1, y1, x2, y2 } = resolveConnectorEndpoints(from, to, conn);
                const col = conn.color || '#60A5FA';
                const isSel = selectedConnectorId === conn.id;
                const activeColor = isSel ? '#FBBF24' : col;
                const markerId = `url(#mood-arrow-${activeColor.replace('#', '')})`;
                const showEndArrow = conn.arrowEnd !== false;
                const showStartArrow = Boolean(conn.arrowBoth);

                const dx = x2 - x1;
                const dy = y2 - y1;
                const len = Math.hypot(dx, dy) || 1;
                const cx = (x1 + x2) / 2 - (dy / len) * 28;
                const cy = (y1 + y2) / 2 + (dx / len) * 28;
                const pathD =
                  conn.curve === 'curved'
                    ? `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`
                    : `M ${x1} ${y1} L ${x2} ${y2}`;

                return (
                  <g
                    key={conn.id}
                    data-mood-connector
                    className="pointer-events-auto cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedConnectorId(conn.id);
                      setSelectedCardIds([]);
                      setSelectedFrameId(null);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setSelectedConnectorId(conn.id);
                      setEditingConnectorId(conn.id);
                    }}
                  >
                    <path d={pathD} fill="none" stroke="transparent" strokeWidth={16} />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={activeColor}
                      strokeWidth={isSel ? 3 : 2}
                      strokeDasharray={conn.dashed ? '6 4' : undefined}
                      markerStart={showStartArrow ? markerId : undefined}
                      markerEnd={showEndArrow ? markerId : undefined}
                    />
                    <circle cx={x1} cy={y1} r={3.5} fill={activeColor} />
                  </g>
                );
              })}

              {/* Live Preview Arrow while dragging/clicking from a side dot */}
              {liveConnector && (() => {
                const from = activeBoard.cards.find((c) => c.id === liveConnector.fromId);
                if (!from) return null;
                const start = getCardSidePoint(from, liveConnector.fromSide);
                return (
                  <line
                    x1={start.x}
                    y1={start.y}
                    x2={liveConnector.toX}
                    y2={liveConnector.toY}
                    stroke="#60A5FA"
                    strokeWidth={2.2}
                    strokeDasharray="6 4"
                    markerEnd="url(#mood-arrow-60A5FA)"
                  />
                );
              })()}

              {/* Marquee Multi-Selection Drag Box */}
              {marquee && (marquee.w > 2 || marquee.h > 2) && (
                <rect
                  x={marquee.x}
                  y={marquee.y}
                  width={marquee.w}
                  height={marquee.h}
                  fill="rgba(59, 130, 246, 0.14)"
                  stroke="#60A5FA"
                  strokeWidth={1.5 / zoom}
                  strokeDasharray={`${5 / zoom} ${3 / zoom}`}
                />
              )}
            </svg>

            {/* Connector Inline Editable Labels */}
            {activeBoard.connectors.map((conn) => {
              const from = activeBoard.cards.find((c) => c.id === conn.fromId);
              const to = activeBoard.cards.find((c) => c.id === conn.toId);
              if (!from || !to) return null;
              const { x1, y1, x2, y2 } = resolveConnectorEndpoints(from, to, conn);
              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy) || 1;
              const cx = (x1 + x2) / 2 - (dy / len) * 28;
              const cy = (y1 + y2) / 2 + (dx / len) * 28;
              const mx = conn.curve === 'curved' ? 0.25 * x1 + 0.5 * cx + 0.25 * x2 : (x1 + x2) / 2;
              const my = conn.curve === 'curved' ? 0.25 * y1 + 0.5 * cy + 0.25 * y2 : (y1 + y2) / 2;
              const isEditing = editingConnectorId === conn.id;
              const isSel = selectedConnectorId === conn.id;
              if (!isEditing && !isSel && !conn.label) return null;
              return (
                <div
                  key={`lbl-${conn.id}`}
                  data-mood-connector
                  style={{ left: mx, top: my }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedConnectorId(conn.id);
                    setSelectedCardIds([]);
                    setSelectedFrameId(null);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingConnectorId(conn.id);
                  }}
                >
                  {isEditing ? (
                    <input
                      autoFocus
                      type="text"
                      value={conn.label || ''}
                      onChange={(e) =>
                        updateConnector(conn.id, (cn) => ({ ...cn, label: e.target.value }))
                      }
                      onBlur={() => setEditingConnectorId(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') setEditingConnectorId(null);
                      }}
                      placeholder="Rótulo..."
                      className="px-2 py-0.5 text-[11px] rounded-full bg-[#0F172A] border border-[#60A5FA] text-white outline-none shadow-lg text-center min-w-[90px]"
                    />
                  ) : (
                    <button
                      type="button"
                      onDoubleClick={() => setEditingConnectorId(conn.id)}
                      title="Duplo clique para editar rótulo"
                      className={`px-2 py-0.5 rounded-full text-[11px] border shadow-md whitespace-nowrap ${
                        isSel
                          ? 'bg-[#1E293B] border-[#FBBF24] text-white'
                          : 'bg-[#0F172A]/90 border-white/15 text-white/90 hover:border-[#60A5FA]'
                      }`}
                    >
                      {conn.label || '+ rótulo'}
                    </button>
                  )}
                </div>
              );
            })}

            {/* Cards */}
            {activeBoard.cards.map((card) => {
              const isSelected = selectedCardIds.includes(card.id);
              const isConnectSource = pendingConnect?.fromId === card.id;
              const isColorOpen =
                colorPickerTarget?.kind === 'card' && colorPickerTarget.id === card.id;
              const isEditingHeading = editingHeadingId === card.id;

              return (
                <div
                  key={card.id}
                  data-mood-card
                  data-card-id={card.id}
                  onPointerDown={(e) => handleCardSelect(e, card)}
                  onContextMenu={(e) => handleCardContextMenu(e, card)}
                  style={{
                    left: card.x,
                    top: card.y,
                    width: card.width,
                    minHeight: card.collapsed ? undefined : card.height,
                  }}
                  className={`absolute rounded-xl transition-shadow ${
                    tool === 'draw' || tool === 'eraser' ? 'pointer-events-none' : ''
                  } ${
                    card.kind === 'heading'
                      ? 'px-2.5 py-1.5 bg-transparent'
                      : 'border bg-[#121620]/95 backdrop-blur-md shadow-xl flex flex-col'
                  } ${
                    isConnectSource
                      ? 'border-[#F59E0B] ring-2 ring-[#F59E0B]/45'
                      : isSelected
                      ? 'border-[var(--cg-accent)] ring-2 ring-[var(--cg-accent)]/40'
                      : card.kind === 'heading'
                      ? 'border border-transparent hover:border-white/15 hover:bg-white/[0.03]'
                      : 'border-white/12 hover:border-white/25'
                  }`}
                >
                  {/* 4 Side Connection Dots when Selected */}
                  {isSelected &&
                    SIDES.map((side) => {
                      const posClass =
                        side === 'top'
                          ? '-top-2 left-1/2 -translate-x-1/2'
                          : side === 'right'
                          ? 'top-1/2 -right-2 -translate-y-1/2'
                          : side === 'bottom'
                          ? '-bottom-2 left-1/2 -translate-x-1/2'
                          : 'top-1/2 -left-2 -translate-y-1/2';
                      return (
                        <button
                          key={side}
                          type="button"
                          data-side-dot={side}
                          onPointerDown={(e) => handleSideDotPointerDown(e, card, side)}
                          title="Clique ou arraste para puxar seta"
                          aria-label={`Conectar pelo lado ${side}`}
                          className={`absolute ${posClass} z-30 w-3.5 h-3.5 rounded-full bg-[var(--cg-accent)] border-2 border-[#0D1117] shadow-md cursor-crosshair hover:scale-125 transition-transform`}
                        />
                      );
                    })}

                  {card.kind === 'heading' ? (
                    <div className="flex items-center gap-1.5 group/hd">
                      <button
                        type="button"
                        data-drag-handle="true"
                        aria-label="Arrastar título"
                        title="Arraste para mover"
                        onPointerDown={(e) => handleCardPointerDown(e, card)}
                        className="p-0.5 rounded text-white/35 hover:text-white/80 shrink-0 cursor-grab active:cursor-grabbing touch-none"
                      >
                        <GripVertical className="w-4 h-4 pointer-events-none" />
                      </button>
                      {isEditingHeading ? (
                        <input
                          autoFocus
                          type="text"
                          value={card.title}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            updateCard(card.id, (c) => ({ ...c, title: e.target.value }))
                          }
                          onBlur={() => setEditingHeadingId(null)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === 'Escape') setEditingHeadingId(null);
                          }}
                          className="flex-1 min-w-0 bg-black/35 px-1.5 py-0.5 rounded text-xl font-editorial font-semibold text-white outline-none border border-[var(--cg-accent)] cursor-text select-text"
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingHeadingId(card.id);
                          }}
                          title="Clique para editar · Arraste pelos 6 pontinhos para mover"
                          className="flex-1 min-w-0 text-xl font-editorial font-semibold text-white truncate cursor-text select-text"
                        >
                          {card.title || 'Título'}
                        </span>
                      )}
                      {isSelected && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeCard(card.id);
                          }}
                          aria-label="Remover título"
                          className="p-1 rounded text-white/40 hover:text-[#FCA5A5]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Card Header: drag ONLY on top-left 6-dots handle */}
                      <div
                        className="relative px-3 py-2.5 border-b border-white/10 rounded-t-xl flex items-center justify-between gap-2 shrink-0"
                        style={{
                          backgroundColor: card.color ? `${card.color}48` : 'rgba(255,255,255,0.05)',
                        }}
                      >
                        <button
                          type="button"
                          data-drag-handle="true"
                          aria-label="Arrastar nota"
                          title="Arraste para mover"
                          onPointerDown={(e) => handleCardPointerDown(e, card)}
                          className="p-0.5 -ml-1 rounded text-white/45 hover:text-white/90 shrink-0 cursor-grab active:cursor-grabbing touch-none"
                        >
                          <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
                        </button>
                        <AccessibleTooltip content="Alterar cor do cartão" side="top">
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setColorPickerTarget(
                                isColorOpen ? null : { kind: 'card', id: card.id }
                              );
                            }}
                            aria-label="Escolher cor do cartão"
                            className="w-3 h-3 rounded-full shrink-0 ring-1 ring-white/40 hover:scale-125 transition-transform"
                            style={{ backgroundColor: card.color || 'var(--cg-accent)' }}
                          />
                        </AccessibleTooltip>

                        {isColorOpen && (
                          <div
                            data-color-popover
                            onPointerDown={(e) => e.stopPropagation()}
                            className="absolute left-2 top-full mt-1.5 z-40 p-2 rounded-xl bg-[#111622] border border-white/15 shadow-2xl flex flex-wrap items-center gap-1.5 w-44"
                          >
                            {CARD_TONES.map((tone) => (
                              <button
                                key={tone.id}
                                type="button"
                                title={tone.label}
                                aria-label={`Cor do cartão: ${tone.label}`}
                                onClick={() => {
                                  updateCard(card.id, (c) => ({ ...c, color: tone.id }));
                                  setColorPickerTarget(null);
                                }}
                                className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                                  card.color === tone.id
                                    ? 'border-white scale-110'
                                    : 'border-white/20'
                                }`}
                                style={{ backgroundColor: tone.id }}
                              />
                            ))}
                          </div>
                        )}

                        {editingTitleCardId === card.id ? (
                          <input
                            type="text"
                            autoFocus
                            value={card.title}
                            onPointerDown={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              updateCard(card.id, (c) => ({ ...c, title: e.target.value }))
                            }
                            onBlur={() => setEditingTitleCardId(null)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                setEditingTitleCardId(null);
                              }
                            }}
                            className="flex-1 min-w-0 bg-black/30 rounded px-1.5 py-0.5 text-xs font-semibold text-white outline-none ring-1 ring-white/25 cursor-text select-text"
                          />
                        ) : (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingTitleCardId(card.id);
                            }}
                            title="Clique para renomear · Arraste pelos 6 pontinhos para mover"
                            className="flex-1 min-w-0 truncate text-xs font-semibold text-white cursor-text select-text"
                          >
                            {card.title || 'Nota'}
                          </span>
                        )}
                        <AccessibleTooltip content={card.collapsed ? 'Expandir' : 'Recolher'} side="top">
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() =>
                              updateCard(card.id, (c) => ({ ...c, collapsed: !c.collapsed }))
                            }
                            aria-label={card.collapsed ? 'Expandir cartão' : 'Recolher cartão'}
                            className="text-white/40 hover:text-white"
                          >
                            {card.collapsed ? (
                              <ChevronRight className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </AccessibleTooltip>
                        <AccessibleTooltip content="Remover cartão" side="top">
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => removeCard(card.id)}
                            aria-label="Remover cartão"
                            className="text-white/40 hover:text-[#FCA5A5]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                      </div>

                      {!card.collapsed && (
                        <div className="p-3 flex-1 flex flex-col min-h-0">
                          {card.kind === 'color' && (() => {
                            const swatchHex = normalizeHexColor(card.color || card.content || '#EF4444');
                            const ink = getContrastInkForHex(swatchHex);
                            return (
                              <div
                                data-testid="mood-color-note-body"
                                className="space-y-2"
                                onPointerDown={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(swatchHex);
                                    onNotify(`Código ${swatchHex} copiado!`);
                                  }}
                                  title="Clique para copiar o código HEX"
                                  className="w-full h-20 rounded-lg border border-white/15 flex items-end justify-between p-2 transition hover:brightness-105 cursor-pointer"
                                  style={{ backgroundColor: swatchHex, color: ink }}
                                >
                                  <span className="font-mono text-xs font-bold tracking-wider uppercase">
                                    {swatchHex}
                                  </span>
                                  <Copy className="w-3.5 h-3.5 opacity-80" />
                                </button>

                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={card.content || swatchHex}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      const cleaned = raw.trim().replace(/^#/, '');
                                      const validHex =
                                        /^[0-9a-fA-F]{3}$/.test(cleaned) ||
                                        /^[0-9a-fA-F]{6}$/.test(cleaned);
                                      updateCard(card.id, (c) => ({
                                        ...c,
                                        content: raw,
                                        color: validHex ? normalizeHexColor(raw, c.color) : c.color,
                                      }));
                                    }}
                                    onBlur={() => {
                                      const norm = normalizeHexColor(card.content || card.color || '#EF4444');
                                      updateCard(card.id, (c) => ({
                                        ...c,
                                        content: norm,
                                        color: norm,
                                      }));
                                    }}
                                    aria-label="Código hexadecimal da cor"
                                    placeholder="#EF4444"
                                    className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-black/30 border border-white/10 font-mono text-[11px] uppercase text-white outline-none focus:border-[var(--cg-accent)]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard?.writeText(swatchHex);
                                      onNotify(`Código ${swatchHex} copiado!`);
                                    }}
                                    aria-label="Copiar código da cor"
                                    className="px-2 py-1 rounded-lg bg-black/30 border border-white/10 text-[11px] text-white/80 hover:text-white cursor-pointer"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                </div>

                                <div className="flex items-center justify-between gap-1 pt-0.5">
                                  {COLOR_NOTE_PRESETS.map((hex) => (
                                    <button
                                      key={hex}
                                      type="button"
                                      title={hex}
                                      aria-label={`Selecionar cor ${hex}`}
                                      onClick={() =>
                                        updateCard(card.id, (c) => ({
                                          ...c,
                                          color: hex,
                                          content: hex,
                                        }))
                                      }
                                      className={`w-4 h-4 rounded-full border cursor-pointer transition-transform ${
                                        swatchHex === hex
                                          ? 'border-white scale-115'
                                          : 'border-white/25 hover:scale-110'
                                      }`}
                                      style={{ backgroundColor: hex }}
                                    />
                                  ))}
                                </div>
                              </div>
                            );
                          })()}

                          {card.kind === 'image' && card.imageUrl && sanitizeAssetUrl(card.imageUrl) && (
                            <img
                              src={sanitizeAssetUrl(card.imageUrl)}
                              alt={card.title}
                              draggable={false}
                              className="w-full max-h-60 object-cover rounded-lg mb-2"
                            />
                          )}

                          {card.kind === 'board' && card.nestedBoardId && (
                            <button
                              type="button"
                              onClick={() => onSelectBoard(card.nestedBoardId!)}
                              className="w-full py-2 px-3 rounded-lg bg-black/30 hover:bg-black/50 border border-white/10 text-xs text-[var(--cg-accent-text)] flex items-center justify-between"
                            >
                              <span>Abrir sub-quadro</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {card.kind === 'todo' && (
                            <div className="space-y-1.5">
                              {(card.todos || []).map((td) => (
                                <div key={td.id} className="group/td flex items-center gap-2 text-xs text-white/90">
                                  <input
                                    type="checkbox"
                                    checked={td.done}
                                    onChange={(e) =>
                                      updateCard(card.id, (c) => ({
                                        ...c,
                                        todos: (c.todos || []).map((item) =>
                                          item.id === td.id ? { ...item, done: e.target.checked } : item
                                        ),
                                      }))
                                    }
                                  />
                                  <input
                                    type="text"
                                    value={td.text}
                                    onChange={(e) =>
                                      updateCard(card.id, (c) => ({
                                        ...c,
                                        todos: (c.todos || []).map((item) =>
                                          item.id === td.id ? { ...item, text: e.target.value } : item
                                        ),
                                      }))
                                    }
                                    className={`flex-1 min-w-0 bg-transparent outline-none ${
                                      td.done ? 'line-through opacity-50' : ''
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateCard(card.id, (c) => ({
                                        ...c,
                                        todos: (c.todos || []).filter((item) => item.id !== td.id),
                                      }))
                                    }
                                    aria-label="Remover item"
                                    className="opacity-100 md:opacity-0 md:group-hover/td:opacity-100 text-white/40 hover:text-rose-400"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                              <button
                                type="button"
                                onClick={() =>
                                  updateCard(card.id, (c) => ({
                                    ...c,
                                    todos: [
                                      ...(c.todos || []),
                                      { id: generateId('td'), text: 'Nova tarefa', done: false },
                                    ],
                                  }))
                                }
                                className="text-[11px] text-[var(--cg-accent-text)] hover:underline"
                              >
                                + Adicionar item
                              </button>
                            </div>
                          )}

                          {card.kind === 'tree' && (
                            <TreeNoteBlock
                              nodes={card.treeData?.nodes || []}
                              onChangeNodes={(nodes) =>
                                updateCard(card.id, (c) => ({
                                  ...c,
                                  treeData: {
                                    ...c.treeData,
                                    nodes,
                                  },
                                }))
                              }
                            />
                          )}

                          {/* Legacy link card support (no longer in creation menus) */}
                          {card.kind === 'link' && (
                            <div className="space-y-2">
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={card.linkUrl || ''}
                                  onChange={(e) =>
                                    updateCard(card.id, (c) => ({ ...c, linkUrl: e.target.value }))
                                  }
                                  placeholder="https://..."
                                  className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded bg-black/30 border border-white/10 text-white/90"
                                />
                                {card.linkUrl && sanitizeAssetUrl(card.linkUrl) && (
                                  <a
                                    href={sanitizeAssetUrl(card.linkUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Abrir endereço externo"
                                    className="p-1 rounded bg-black/30 border border-white/10 text-[var(--cg-accent-text)]"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                              {card.linkedModule && onJumpToModule && (
                                <button
                                  type="button"
                                  onClick={() => onJumpToModule(card.linkedModule!)}
                                  className="w-full py-1 text-[11px] rounded bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]"
                                >
                                  Abrir {ART_MODULES.find((m) => m.id === card.linkedModule)?.label || 'módulo'}
                                </button>
                              )}
                            </div>
                          )}

                          {/* Pasted / Structured Table inside Note */}
                          {card.tableData && (
                            <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/25 mb-2">
                              <table className="w-full text-[11px] border-collapse">
                                <thead>
                                  <tr className="bg-white/5 border-b border-white/10">
                                    {card.tableData.headers.map((h, ci) => (
                                      <th key={ci} className="px-2 py-1 text-left font-semibold text-white/90">
                                        <input
                                          type="text"
                                          value={h}
                                          onChange={(e) =>
                                            updateCard(card.id, (c) => {
                                              if (!c.tableData) return c;
                                              const headers = [...c.tableData.headers];
                                              headers[ci] = e.target.value;
                                              return { ...c, tableData: { ...c.tableData, headers } };
                                            })
                                          }
                                          className="w-full min-w-[60px] bg-transparent outline-none"
                                        />
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {card.tableData.rows.map((row, ri) => (
                                    <tr key={ri} className="border-b border-white/5 last:border-0">
                                      {row.map((cell, ci) => (
                                        <td key={ci} className="px-2 py-1 text-white/80">
                                          <input
                                            type="text"
                                            value={cell}
                                            onChange={(e) =>
                                              updateCard(card.id, (c) => {
                                                if (!c.tableData) return c;
                                                const rows = c.tableData.rows.map((r, rIdx) =>
                                                  rIdx === ri
                                                    ? r.map((v, cIdx) => (cIdx === ci ? e.target.value : v))
                                                    : r
                                                );
                                                return { ...c, tableData: { ...c.tableData, rows } };
                                              })
                                            }
                                            className="w-full min-w-[60px] bg-transparent outline-none"
                                          />
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {/* Notes (including legacy columns) & Image captions — click/type freely without dragging */}
                          {(card.kind === 'note' || card.kind === 'column' || card.kind === 'image') &&
                            !card.tableData && (
                              editingBodyCardId === card.id ? (
                                <textarea
                                  autoFocus
                                  rows={card.kind === 'image' ? 2 : 5}
                                  value={card.content}
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onBlur={() => setEditingBodyCardId(null)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') setEditingBodyCardId(null);
                                  }}
                                  onChange={(e) =>
                                    updateCard(card.id, (c) => ({ ...c, content: e.target.value }))
                                  }
                                  placeholder="Escreva ideias, listas ou cole tabelas aqui..."
                                  className="w-full flex-1 bg-black/30 rounded-lg p-2.5 text-xs text-white/90 outline-none ring-1 ring-white/25 resize-y cursor-text select-text"
                                />
                              ) : (
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingBodyCardId(card.id);
                                  }}
                                  title="Clique para escrever"
                                  className={`w-full flex-1 bg-black/20 hover:bg-black/25 rounded-lg p-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words cursor-text select-text transition-colors ${
                                    card.kind === 'image' ? 'min-h-[44px]' : 'min-h-[92px]'
                                  } ${card.content ? 'text-white/85' : 'text-white/40 italic'}`}
                                >
                                  {card.content || 'Clique para escrever...'}
                                </div>
                              )
                            )}
                          <div className="pt-2 flex items-center justify-center">
                            <button
                              type="button"
                              data-drag-handle="true"
                              aria-label="Arrastar nota"
                              title="Arraste para mover"
                              onPointerDown={(e) => handleCardPointerDown(e, card)}
                              className="px-4 py-1 -my-1 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none opacity-45 hover:opacity-90 transition-opacity"
                            >
                              <span className="w-10 h-1.5 rounded-full bg-white/55 pointer-events-none" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Direct Card Corner Resize Handle */}
                      <div
                        onPointerDown={(e) => handleCardResizeDown(e, card)}
                        title="Arraste para redimensionar"
                        className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5 opacity-40 hover:opacity-100"
                      >
                        <span className="block w-2 h-2 rounded-br-sm border-r-2 border-b-2 border-white/50" />
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            {/* Upper SVG Drawing Layer — ALWAYS hierarchically above notes, pointer-events-none */}
            <svg
              data-testid="moodboard-draw-layer"
              className="overflow-visible absolute top-0 left-0 w-1 h-1 pointer-events-none z-20"
            >
              {activeBoard.strokes.map((st) => {
                const d = st.points
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                  .join(' ');
                return (
                  <path
                    key={st.id}
                    d={d}
                    fill="none"
                    stroke={st.color}
                    strokeWidth={st.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}

              {liveStroke && liveStroke.length >= 2 && (
                <path
                  d={liveStroke.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')}
                  fill="none"
                  stroke={drawStyle === 'marker' ? hexToRgba(drawColor, 0.36) : drawColor}
                  strokeWidth={drawStyle === 'marker' ? 14 : 3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          </div>
        </div>
      </div>

      {/* Gallery Image Picker Modal */}
      {galleryPickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setGalleryPickerOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[80vh] flex flex-col rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--cg-border)] flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--cg-ink)]">
                Escolher imagem da Galeria
              </span>
              <button
                type="button"
                onClick={() => setGalleryPickerOpen(false)}
                className="text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
              >
                Fechar
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {galleryItems.filter((i) => i.kind === 'image' && i.thumbDataUrl).length === 0 ? (
                <div className="col-span-full py-12 text-center text-xs text-[var(--cg-ink-muted)]">
                  Nenhuma imagem na galeria ainda.
                </div>
              ) : (
                galleryItems
                  .filter((i) => i.kind === 'image' && i.thumbDataUrl)
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        addCard('image', {
                          title: item.name,
                          imageUrl: item.thumbDataUrl,
                          x: pendingInsertCoords?.x,
                          y: pendingInsertCoords?.y,
                        });
                        setPendingInsertCoords(null);
                        setGalleryPickerOpen(false);
                      }}
                      className="aspect-square rounded-xl overflow-hidden border border-[var(--cg-border)] hover:border-[var(--cg-accent)] bg-black/20"
                    >
                      <img
                        src={item.thumbDataUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {createBoardModalOpen && (
        <div
          data-testid="create-board-modal"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCreateBoardModalOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const isMindMap = boardTitle === 'Mapa Mental';
              const fallback = isMindMap
                ? `Mapa Mental ${boards.length + 1}`
                : `Quadro ${boards.length + 1}`;
              const clean = createBoardDraftName.trim() || fallback;
              const id = onCreateBoard(clean, null);
              onSelectBoard(id);
              setCreateBoardModalOpen(false);
              setCreateBoardDraftName('');
              onNotify(`${isMindMap ? 'Novo mapa mental' : 'Novo quadro'} "${clean}" criado.`);
            }}
            className="w-full max-w-sm rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[var(--cg-border)] flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--cg-ink)]">
                {boardTitle === 'Mapa Mental' ? 'Novo Mapa Mental' : 'Novo Quadro'}
              </span>
              <button
                type="button"
                onClick={() => setCreateBoardModalOpen(false)}
                aria-label="Fechar"
                className="p-1 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs text-[var(--cg-ink-muted)]">
                  {boardTitle === 'Mapa Mental' ? 'Nome do mapa mental' : 'Nome do quadro'}
                </span>
                <input
                  type="text"
                  autoFocus
                  value={createBoardDraftName}
                  onChange={(e) => setCreateBoardDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setCreateBoardModalOpen(false);
                  }}
                  placeholder={
                    boardTitle === 'Mapa Mental' ? 'Ex.: Núcleo de Conflitos' : 'Ex.: Paleta & Clima'
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                />
              </label>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateBoardModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl border border-[var(--cg-border)] text-xs font-medium text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] whitespace-nowrap shrink-0"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white text-xs font-medium whitespace-nowrap shrink-0"
                >
                  Criar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <MediaImportModal
        open={mediaOpen}
        onClose={() => {
          setPendingInsertCoords(null);
          setMediaOpen(false);
        }}
        multiple
        title={`Adicionar imagens ao ${boardTitle}`}
        onImport={(items) => {
          const base = pendingInsertCoords;
          items.forEach((it, idx) => {
            addCard('image', {
              title: it.name,
              imageUrl: it.dataUrl,
              x: base ? base.x + idx * 36 : undefined,
              y: base ? base.y + idx * 24 : undefined,
            });
          });
          setPendingInsertCoords(null);
        }}
      />
    </div>
  );
}
