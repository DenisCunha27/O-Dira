import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { GitFork, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  TimelineCategory,
  TimelineEra,
  TimelineEvent,
} from '../../../../../core/types/vault';
import { TIMELINE_CATEGORY_LABELS } from '../../../../../core/types/vault';
import { AccessibleTooltip } from '../../../../../shared/ui';

export type RootsOrientation = 'horizontal' | 'vertical';

interface TimelineRootsCanvasProps {
  events: TimelineEvent[];
  eras: TimelineEra[];
  orientation: RootsOrientation;
  selectedEventId: string | null;
  categoryColors: Record<TimelineCategory, string>;
  showCategories: boolean;
  showImportance: boolean;
  onSelectEvent: (eventId: string) => void;
  onDoubleClickEvent: (event: TimelineEvent) => void;
  onContextMenuEvent: (e: ReactMouseEvent, event: TimelineEvent) => void;
  onContextMenuCanvas: (e: ReactMouseEvent) => void;
}

interface PositionedNode {
  event: TimelineEvent;
  /** Primary chronological coordinate (x in horizontal, y in vertical) */
  t: number;
  /** Cross-axis coordinate (y in horizontal, x in vertical) */
  c: number;
  /** Resolved 2D coordinates in base SVG space */
  x: number;
  y: number;
  trackName: string;
  era: TimelineEra | undefined;
  parentNode: PositionedNode | null;
  depth: number;
  seed: number;
}

interface RootPathSegment {
  id: string;
  d: string;
  color: string;
  strokeWidth: number;
  isMainTrunk: boolean;
  isBifurcation: boolean;
}

interface RootletSegment {
  id: string;
  d: string;
  color: string;
}

interface EraZone {
  era: TimelineEra;
  startT: number;
  endT: number;
  anchorC: number;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function buildOrganicCurve(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  orientation: RootsOrientation,
  wobble: number
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (orientation === 'horizontal') {
    const cp1x = x1 + dx * 0.48;
    const cp1y = y1 + wobble * 0.35;
    const cp2x = x2 - dx * 0.44;
    const cp2y = y2 - wobble * 0.25;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  const cp1x = x1 + wobble * 0.35;
  const cp1y = y1 + dy * 0.48;
  const cp2x = x2 - wobble * 0.25;
  const cp2y = y2 - dy * 0.44;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function computeRootsLayout(
  events: TimelineEvent[],
  eras: TimelineEra[],
  orientation: RootsOrientation
): {
  nodes: PositionedNode[];
  paths: RootPathSegment[];
  rootlets: RootletSegment[];
  eraZones: EraZone[];
  width: number;
  height: number;
  trunkCenterC: number;
} {
  if (events.length === 0) {
    return {
      nodes: [],
      paths: [],
      rootlets: [],
      eraZones: [],
      width: 600,
      height: 360,
      trunkCenterC: 180,
    };
  }

  const eraMap = new Map<string, TimelineEra>(eras.map((er) => [er.id, er]));
  const eventMap = new Map<string, TimelineEvent>(events.map((ev) => [ev.id, ev]));

  // Map distinct custom tracks to alternating lanes around 0
  const trackLaneMap = new Map<string, number>();
  trackLaneMap.set('Geral', 0);
  let nextLaneMagnitude = 1;
  let nextLaneSign = 1;
  for (const ev of events) {
    const tr = ev.track?.trim() || 'Geral';
    if (!trackLaneMap.has(tr)) {
      trackLaneMap.set(tr, nextLaneMagnitude * nextLaneSign);
      if (nextLaneSign === 1) {
        nextLaneSign = -1;
      } else {
        nextLaneSign = 1;
        nextLaneMagnitude += 1;
      }
    }
  }

  // Group children by parentEventId to fan out bifurcations deterministically
  const childrenByParent = new Map<string, TimelineEvent[]>();
  for (const ev of events) {
    if (ev.parentEventId && eventMap.has(ev.parentEventId) && ev.parentEventId !== ev.id) {
      const list = childrenByParent.get(ev.parentEventId) || [];
      list.push(ev);
      childrenByParent.set(ev.parentEventId, list);
    }
  }

  const STEP_T = orientation === 'horizontal' ? 164 : 126;
  const LANE_SPACING = orientation === 'horizontal' ? 112 : 176;
  const PAD_START = orientation === 'horizontal' ? 96 : 86;
  const PAD_END = orientation === 'horizontal' ? 170 : 120;
  const PAD_CROSS = orientation === 'horizontal' ? 110 : 150;

  // Depth calculation (guarded against cycles)
  const depthCache = new Map<string, number>();
  const getDepth = (ev: TimelineEvent, visited = new Set<string>()): number => {
    const cached = depthCache.get(ev.id);
    if (cached !== undefined) return cached;
    if (!ev.parentEventId || !eventMap.has(ev.parentEventId) || visited.has(ev.id)) {
      depthCache.set(ev.id, 0);
      return 0;
    }
    visited.add(ev.id);
    const parent = eventMap.get(ev.parentEventId);
    const d = parent ? getDepth(parent, visited) + 1 : 0;
    depthCache.set(ev.id, d);
    return d;
  };

  // First pass: assign chronological T and initial C
  const rawNodes = new Map<string, PositionedNode>();
  let currentT = PAD_START;

  events.forEach((ev, idx) => {
    const seed = hashString(ev.id);
    const tr = ev.track?.trim() || 'Geral';
    const baseLane = trackLaneMap.get(tr) ?? 0;

    if (idx > 0) {
      const prev = events[idx - 1];
      const yearDiff = Math.max(0, ev.year - prev.year);
      if (yearDiff === 0) {
        currentT += STEP_T * 0.62;
      } else {
        const logBonus = Math.min(58, Math.log10(yearDiff + 1) * 20);
        currentT += STEP_T * 0.86 + logBonus;
      }
    }

    const depth = getDepth(ev);
    const parentEv =
      ev.parentEventId && ev.parentEventId !== ev.id ? eventMap.get(ev.parentEventId) : undefined;
    const parentNode = parentEv ? rawNodes.get(parentEv.id) || null : null;

    // Ensure child appears chronologically after parent in root space if parent already placed
    let nodeT = currentT;
    if (parentNode && nodeT <= parentNode.t + 68) {
      nodeT = parentNode.t + 84;
      if (nodeT > currentT) currentT = nodeT;
    }

    let nodeC = baseLane * LANE_SPACING;
    if (parentNode) {
      const siblings = childrenByParent.get(parentNode.event.id) || [];
      const siblingIdx = siblings.findIndex((s) => s.id === ev.id);
      const parentTrack = parentNode.trackName;

      if (tr === parentTrack) {
        // Organic bifurcation fan-out from parent's cross position
        const fanSign = siblingIdx % 2 === 0 ? 1 : -1;
        const fanTier = Math.floor(siblingIdx / 2) + 1;
        const fanStep = orientation === 'horizontal' ? 76 : 118;
        nodeC = parentNode.c + fanSign * fanTier * fanStep;
      } else {
        // Blend slightly toward track lane
        nodeC = baseLane * LANE_SPACING;
      }
    }

    // Subtle organic wobble so roots feel natural
    const wobble = (seed - 0.5) * (orientation === 'horizontal' ? 22 : 26);
    nodeC += wobble;

    const node: PositionedNode = {
      event: ev,
      t: nodeT,
      c: nodeC,
      x: 0,
      y: 0,
      trackName: tr,
      era: eraMap.get(ev.eraId),
      parentNode,
      depth,
      seed,
    };
    rawNodes.set(ev.id, node);
  });

  // Second pass: resolve any post-order parent links (if parent had higher year)
  for (const node of rawNodes.values()) {
    if (!node.parentNode && node.event.parentEventId) {
      const p = rawNodes.get(node.event.parentEventId);
      if (p && p !== node) node.parentNode = p;
    }
  }

  // Collision avoidance pass along chronological order
  const orderedNodes = Array.from(rawNodes.values()).sort((a, b) => a.t - b.t);
  const minTDist = orientation === 'horizontal' ? 114 : 88;
  const minCDist = orientation === 'horizontal' ? 68 : 124;

  for (let i = 0; i < orderedNodes.length; i += 1) {
    const cur = orderedNodes[i];
    for (let j = 0; j < i; j += 1) {
      const prev = orderedNodes[j];
      if (Math.abs(cur.t - prev.t) < minTDist && Math.abs(cur.c - prev.c) < minCDist) {
        const pushDir = cur.c >= prev.c ? 1 : -1;
        cur.c = prev.c + pushDir * (minCDist + 8);
      }
    }
  }

  // Normalize cross-axis coordinates
  let minC = 0;
  let maxC = 0;
  let maxT = PAD_START;
  for (const n of orderedNodes) {
    if (n.c < minC) minC = n.c;
    if (n.c > maxC) maxC = n.c;
    if (n.t > maxT) maxT = n.t;
  }

  const cShift = -minC + PAD_CROSS;
  const trunkCenterC = cShift;

  for (const n of orderedNodes) {
    n.c += cShift;
    if (orientation === 'horizontal') {
      n.x = n.t;
      n.y = n.c;
    } else {
      n.x = n.c;
      n.y = n.t;
    }
  }

  const totalT = maxT + PAD_END;
  const totalC = maxC - minC + PAD_CROSS * 2;
  const width = orientation === 'horizontal' ? Math.max(720, totalT) : Math.max(540, totalC);
  const height = orientation === 'horizontal' ? Math.max(380, totalC) : Math.max(560, totalT);

  // Build Era Zones
  const eraZones: EraZone[] = [];
  const eraBounds = new Map<string, { minT: number; maxT: number }>();
  for (const n of orderedNodes) {
    const existing = eraBounds.get(n.event.eraId);
    if (!existing) {
      eraBounds.set(n.event.eraId, { minT: n.t, maxT: n.t });
    } else {
      existing.minT = Math.min(existing.minT, n.t);
      existing.maxT = Math.max(existing.maxT, n.t);
    }
  }
  for (const er of eras) {
    const bounds = eraBounds.get(er.id);
    if (bounds) {
      eraZones.push({
        era: er,
        startT: Math.max(24, bounds.minT - 48),
        endT: bounds.maxT + 48,
        anchorC: trunkCenterC,
      });
    }
  }

  // Build Root Paths
  const paths: RootPathSegment[] = [];
  const rootlets: RootletSegment[] = [];

  // 1) Main taproot spine through 'Geral' nodes without parentEventId (or synthetic spine)
  const mainSpineNodes = orderedNodes.filter(
    (n) => n.trackName === 'Geral' && !n.parentNode
  );

  if (mainSpineNodes.length > 0) {
    // Lead-in root from start
    const first = mainSpineNodes[0];
    const leadX = orientation === 'horizontal' ? 24 : trunkCenterC;
    const leadY = orientation === 'horizontal' ? trunkCenterC : 24;
    paths.push({
      id: 'trunk-lead',
      d: buildOrganicCurve(leadX, leadY, first.x, first.y, orientation, 10),
      color: first.era?.color || 'var(--accent-primary)',
      strokeWidth: 4.5,
      isMainTrunk: true,
      isBifurcation: false,
    });

    for (let i = 1; i < mainSpineNodes.length; i += 1) {
      const a = mainSpineNodes[i - 1];
      const b = mainSpineNodes[i];
      const wobble = (b.seed - 0.5) * 24;
      paths.push({
        id: `trunk-${a.event.id}-${b.event.id}`,
        d: buildOrganicCurve(a.x, a.y, b.x, b.y, orientation, wobble),
        color: b.era?.color || a.era?.color || 'var(--accent-primary)',
        strokeWidth: 4.2,
        isMainTrunk: true,
        isBifurcation: false,
      });
    }

    // Tapered tip at the end of main trunk
    const last = mainSpineNodes[mainSpineNodes.length - 1];
    const tipX = orientation === 'horizontal' ? last.x + 76 : last.x + (last.seed - 0.5) * 18;
    const tipY = orientation === 'horizontal' ? last.y + (last.seed - 0.5) * 18 : last.y + 76;
    paths.push({
      id: 'trunk-tip',
      d: buildOrganicCurve(last.x, last.y, tipX, tipY, orientation, 8),
      color: last.era?.color || 'var(--accent-primary)',
      strokeWidth: 2.2,
      isMainTrunk: true,
      isBifurcation: false,
    });
  } else {
    // Fallback central taproot spine if all events are on custom tracks
    const startX = orientation === 'horizontal' ? 28 : trunkCenterC;
    const startY = orientation === 'horizontal' ? trunkCenterC : 28;
    const endX = orientation === 'horizontal' ? width - 48 : trunkCenterC;
    const endY = orientation === 'horizontal' ? trunkCenterC : height - 48;
    paths.push({
      id: 'trunk-fallback',
      d: buildOrganicCurve(startX, startY, endX, endY, orientation, 14),
      color: 'var(--accent-primary)',
      strokeWidth: 3.6,
      isMainTrunk: true,
      isBifurcation: false,
    });
  }

  // 2) Branching tracks and parentEventId bifurcations
  const lastTrackNode = new Map<string, PositionedNode>();
  for (const node of orderedNodes) {
    const eraColor = node.era?.color || 'var(--accent-primary)';

    if (node.parentNode) {
      // Explicit bifurcation from parent node
      const p = node.parentNode;
      const wobble = (node.seed - 0.5) * 26;
      const widthByDepth = Math.max(1.6, 3.2 - node.depth * 0.45);
      paths.push({
        id: `fork-${p.event.id}-${node.event.id}`,
        d: buildOrganicCurve(p.x, p.y, node.x, node.y, orientation, wobble),
        color: eraColor,
        strokeWidth: widthByDepth,
        isMainTrunk: false,
        isBifurcation: true,
      });
    } else if (node.trackName !== 'Geral') {
      // Secondary track branch
      const prevOnTrack = lastTrackNode.get(node.trackName);
      if (prevOnTrack) {
        const wobble = (node.seed - 0.5) * 20;
        paths.push({
          id: `track-${node.trackName}-${prevOnTrack.event.id}-${node.event.id}`,
          d: buildOrganicCurve(
            prevOnTrack.x,
            prevOnTrack.y,
            node.x,
            node.y,
            orientation,
            wobble
          ),
          color: eraColor,
          strokeWidth: 2.6,
          isMainTrunk: false,
          isBifurcation: false,
        });
      } else {
        // Sprout from nearest taproot point before this node
        const anchorT = Math.max(36, node.t - 96);
        const anchorX = orientation === 'horizontal' ? anchorT : trunkCenterC;
        const anchorY = orientation === 'horizontal' ? trunkCenterC : anchorT;
        paths.push({
          id: `track-sprout-${node.event.id}`,
          d: buildOrganicCurve(anchorX, anchorY, node.x, node.y, orientation, 14),
          color: eraColor,
          strokeWidth: 2.8,
          isMainTrunk: false,
          isBifurcation: true,
        });
      }
      lastTrackNode.set(node.trackName, node);
    }

    // Procedural fine rootlet tendrils near each node
    const tendrilLen = 20 + node.seed * 18;
    const dir = node.seed > 0.5 ? 1 : -1;
    const tx =
      orientation === 'horizontal'
        ? node.x + tendrilLen * 0.85
        : node.x + dir * tendrilLen * 0.75;
    const ty =
      orientation === 'horizontal'
        ? node.y + dir * tendrilLen * 0.75
        : node.y + tendrilLen * 0.85;
    const cpx =
      orientation === 'horizontal'
        ? node.x + tendrilLen * 0.35
        : node.x + dir * tendrilLen * 0.2;
    const cpy =
      orientation === 'horizontal'
        ? node.y + dir * tendrilLen * 0.2
        : node.y + tendrilLen * 0.35;
    rootlets.push({
      id: `rootlet-${node.event.id}`,
      d: `M ${node.x.toFixed(1)} ${node.y.toFixed(1)} Q ${cpx.toFixed(1)} ${cpy.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`,
      color: eraColor,
    });
  }

  return {
    nodes: orderedNodes,
    paths,
    rootlets,
    eraZones,
    width,
    height,
    trunkCenterC,
  };
}

export function TimelineRootsCanvas({
  events,
  eras,
  orientation,
  selectedEventId,
  categoryColors,
  showCategories,
  showImportance,
  onSelectEvent,
  onDoubleClickEvent,
  onContextMenuEvent,
  onContextMenuCanvas,
}: TimelineRootsCanvasProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const panOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const layout = useMemo(
    () => computeRootsLayout(events, eras, orientation),
    [events, eras, orientation]
  );

  const hoveredNode = useMemo(
    () => (hoveredId ? layout.nodes.find((n) => n.event.id === hoveredId) || null : null),
    [hoveredId, layout.nodes]
  );

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))));
  }, []);

  const handleZoomReset = useCallback(() => {
    setZoom(1);
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    const el = scrollRef.current;
    if (!el) return;
    panOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
    setIsPanning(true);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const origin = panOriginRef.current;
    const el = scrollRef.current;
    if (!origin || !el) return;
    el.scrollLeft = origin.scrollLeft - (e.clientX - origin.pointerX);
    el.scrollTop = origin.scrollTop - (e.clientY - origin.pointerY);
  };

  const handlePointerUp = () => {
    panOriginRef.current = null;
    setIsPanning(false);
  };

  const scaledW = Math.round(layout.width * zoom);
  const scaledH = Math.round(layout.height * zoom);

  return (
    <div className="relative h-full w-full flex flex-col overflow-hidden select-none">
      {/* Zoom & Orientation HUD */}
      <div className="absolute bottom-4 right-4 z-20 flex items-center gap-1 p-1 rounded-2xl bg-[var(--bg-surface)]/92 backdrop-blur-md border border-[var(--wb-border-hairline)] shadow-[var(--shadow-elevated)]">
        <AccessibleTooltip content="Diminuir zoom" side="top">
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Diminuir zoom"
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
        <span className="px-1.5 text-[11px] font-mono tabular-nums text-[var(--text-secondary)] min-w-[42px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <AccessibleTooltip content="Aumentar zoom" side="top">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Aumentar zoom"
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
        {zoom !== 1 && (
          <AccessibleTooltip content="Redefinir zoom (100%)" side="top">
            <button
              type="button"
              onClick={handleZoomReset}
              aria-label="Redefinir zoom"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        )}
      </div>

      {/* Scrollable / Pannable Root Canvas */}
      <div
        ref={scrollRef}
        onContextMenu={onContextMenuCanvas}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            setZoom((z) => Math.min(1.6, Math.max(0.6, Number((z + delta).toFixed(2)))));
          }
        }}
        className={`flex-1 overflow-auto relative ${
          isPanning ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div
          className="relative mx-auto my-auto"
          style={{
            width: `${scaledW}px`,
            height: `${scaledH}px`,
            minWidth: '100%',
            minHeight: '100%',
          }}
        >
          {/* SVG Procedural Organic Roots Layer */}
          <svg
            width={scaledW}
            height={scaledH}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
          >
            {/* Era Zone Bands & Hairline Dividers */}
            {layout.eraZones.map((ez) => {
              const eraColor = ez.era.color || 'var(--accent-primary)';
              return orientation === 'horizontal' ? (
                <g key={`ez-${ez.era.id}`}>
                  <rect
                    x={ez.startT}
                    y={16}
                    width={Math.max(40, ez.endT - ez.startT)}
                    height={layout.height - 32}
                    rx={18}
                    fill={eraColor}
                    fillOpacity={0.035}
                  />
                  <line
                    x1={ez.startT}
                    y1={28}
                    x2={ez.startT}
                    y2={layout.height - 28}
                    stroke={eraColor}
                    strokeOpacity={0.22}
                    strokeWidth={1}
                    strokeDasharray="4 5"
                  />
                </g>
              ) : (
                <g key={`ez-${ez.era.id}`}>
                  <rect
                    x={16}
                    y={ez.startT}
                    width={layout.width - 32}
                    height={Math.max(40, ez.endT - ez.startT)}
                    rx={18}
                    fill={eraColor}
                    fillOpacity={0.035}
                  />
                  <line
                    x1={28}
                    y1={ez.startT}
                    x2={layout.width - 28}
                    y2={ez.startT}
                    stroke={eraColor}
                    strokeOpacity={0.22}
                    strokeWidth={1}
                    strokeDasharray="4 5"
                  />
                </g>
              );
            })}

            {/* Fine procedural rootlet tendrils */}
            {layout.rootlets.map((rl) => (
              <path
                key={rl.id}
                d={rl.d}
                fill="none"
                stroke={rl.color}
                strokeWidth={1}
                strokeOpacity={0.32}
                strokeLinecap="round"
              />
            ))}

            {/* Outer bark glow for organic depth */}
            {layout.paths.map((seg) => (
              <path
                key={`${seg.id}-glow`}
                d={seg.d}
                fill="none"
                stroke={seg.color}
                strokeWidth={seg.strokeWidth + 6}
                strokeOpacity={seg.isMainTrunk ? 0.14 : 0.1}
                strokeLinecap="round"
              />
            ))}

            {/* Core organic root curves */}
            {layout.paths.map((seg) => (
              <path
                key={seg.id}
                d={seg.d}
                fill="none"
                stroke={seg.color}
                strokeWidth={seg.strokeWidth}
                strokeOpacity={seg.isMainTrunk ? 0.82 : 0.65}
                strokeLinecap="round"
              />
            ))}
          </svg>

          {/* Era Zone Labels */}
          {layout.eraZones.map((ez) => {
            const eraColor = ez.era.color || 'var(--accent-primary)';
            const posStyle =
              orientation === 'horizontal'
                ? {
                    left: `${ez.startT * zoom + 12}px`,
                    top: '22px',
                  }
                : {
                    left: '24px',
                    top: `${ez.startT * zoom + 10}px`,
                  };
            return (
              <div
                key={`ez-label-${ez.era.id}`}
                style={posStyle}
                className="absolute z-10 pointer-events-none inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-surface)]/88 backdrop-blur-sm border border-[var(--wb-border-hairline)]"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: eraColor }}
                  aria-hidden="true"
                />
                <span className="font-editorial text-[11px] font-semibold text-[var(--text-primary)] whitespace-nowrap">
                  {ez.era.name}
                </span>
                <span className="text-[10px] font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                  {ez.era.startYear}–{ez.era.endYear} {ez.era.suffix}
                </span>
              </div>
            );
          })}

          {/* Interactive Root Nodes */}
          {layout.nodes.map((node) => {
            const ev = node.event;
            const isSelected = ev.id === selectedEventId;
            const isHovered = ev.id === hoveredId;
            const catColor = categoryColors[ev.category];
            const eraColor = node.era?.color || 'var(--accent-primary)';
            const nodeSize = Math.round((14 + ev.importance * 2.2) * Math.max(0.85, Math.min(1.15, zoom)));
            const nx = node.x * zoom;
            const ny = node.y * zoom;

            return (
              <div
                key={ev.id}
                style={{
                  left: `${nx}px`,
                  top: `${ny}px`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
              >
                <button
                  type="button"
                  onClick={() => onSelectEvent(ev.id)}
                  onDoubleClick={() => onDoubleClickEvent(ev)}
                  onContextMenu={(e) => onContextMenuEvent(e, ev)}
                  onMouseEnter={() => setHoveredId(ev.id)}
                  onMouseLeave={() => setHoveredId((cur) => (cur === ev.id ? null : cur))}
                  onFocus={() => setHoveredId(ev.id)}
                  onBlur={() => setHoveredId((cur) => (cur === ev.id ? null : cur))}
                  aria-label={`${ev.title} (${ev.dateLabel})`}
                  aria-pressed={isSelected}
                  className="group relative flex items-center justify-center w-11 h-11 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                >
                  {/* Outer halo */}
                  <span
                    aria-hidden="true"
                    className="absolute rounded-full transition-transform duration-150 motion-reduce:transition-none"
                    style={{
                      width: `${nodeSize + 12}px`,
                      height: `${nodeSize + 12}px`,
                      backgroundColor: isSelected ? catColor : eraColor,
                      opacity: isSelected ? 0.28 : isHovered ? 0.2 : 0.08,
                      transform: isSelected || isHovered ? 'scale(1.18)' : 'scale(1)',
                    }}
                  />
                  {/* Core organic knot */}
                  <span
                    aria-hidden="true"
                    className="relative rounded-full border-2 transition-transform duration-150 motion-reduce:transition-none shadow-sm"
                    style={{
                      width: `${nodeSize}px`,
                      height: `${nodeSize}px`,
                      backgroundColor: isSelected ? catColor : 'var(--bg-surface)',
                      borderColor: catColor,
                      boxShadow: isSelected ? `0 0 12px ${catColor}66` : undefined,
                      transform: isSelected ? 'scale(1.18)' : isHovered ? 'scale(1.12)' : 'scale(1)',
                    }}
                  >
                    <span
                      className="absolute inset-[3px] rounded-full"
                      style={{
                        backgroundColor: isSelected ? 'var(--bg-surface)' : catColor,
                        opacity: isSelected ? 0.9 : 0.85,
                      }}
                    />
                  </span>
                </button>

                {/* Compact Node Caption */}
                <div
                  className={`pointer-events-none absolute ${
                    orientation === 'horizontal'
                      ? 'left-1/2 -translate-x-1/2 top-full mt-0.5 items-center text-center'
                      : 'left-full top-1/2 -translate-y-1/2 ml-1.5 items-start text-left'
                  } flex flex-col max-w-[144px]`}
                >
                  <span className="px-1.5 py-0.5 rounded-md bg-[var(--bg-surface)]/85 backdrop-blur-xs border border-[var(--wb-border-hairline)] text-[10px] font-mono tabular-nums font-semibold text-[var(--accent-primary)] whitespace-nowrap leading-none">
                    {ev.dateLabel}
                  </span>
                  <span
                    className={`mt-1 text-[11px] font-editorial font-semibold leading-tight line-clamp-2 px-1 rounded ${
                      isSelected
                        ? 'text-[var(--accent-primary)] bg-[var(--bg-surface)]/90'
                        : 'text-[var(--text-primary)] bg-[var(--bg-app)]/70'
                    }`}
                  >
                    {ev.title}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Floating Hover Mini Preview */}
          {hoveredNode && (
            <div
              role="status"
              aria-live="polite"
              style={{
                left: `${Math.min(
                  Math.max(120, hoveredNode.x * zoom),
                  Math.max(120, scaledW - 120)
                )}px`,
                top: `${Math.max(16, hoveredNode.y * zoom - 28)}px`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full z-30 w-56 rounded-xl bg-[var(--bg-surface-elevated)]/96 backdrop-blur-md border border-[var(--wb-border-hairline)] shadow-[var(--shadow-elevated)] p-2.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold text-[var(--accent-primary)]">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: categoryColors[hoveredNode.event.category] }}
                    aria-hidden="true"
                  />
                  <span>{hoveredNode.event.dateLabel}</span>
                </span>
                <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                  Ano {hoveredNode.event.year}
                </span>
              </div>
              <div className="font-editorial text-xs font-semibold text-[var(--text-primary)] leading-snug line-clamp-2">
                {hoveredNode.event.title}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
                {showCategories && (
                  <span>{TIMELINE_CATEGORY_LABELS[hoveredNode.event.category]}</span>
                )}
                {hoveredNode.trackName !== 'Geral' && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-app)] border border-[var(--wb-border-hairline)]">
                    {hoveredNode.trackName}
                  </span>
                )}
                {hoveredNode.parentNode && (
                  <span className="inline-flex items-center gap-0.5 text-[var(--accent-primary)]">
                    <GitFork className="w-2.5 h-2.5" />
                    <span className="truncate max-w-[110px]">
                      {hoveredNode.parentNode.event.title}
                    </span>
                  </span>
                )}
                {showImportance && (
                  <span className="ml-auto font-mono tabular-nums">
                    {hoveredNode.event.importance}/5
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
