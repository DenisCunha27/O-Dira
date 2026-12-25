import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Clock,
  Map as MapIcon,
  Network,
  Users,
  X,
} from 'lucide-react';
import type {
  TimelineEvent,
  VaultNote,
  WorldBibleEntry,
  WorldMap,
} from '../../../../core/types/vault';
import { AccessibleTooltip, IconButton } from '../../../../shared/ui';
import {
  parseWikiTextSegments,
  type WorldBuildingTargetKind,
} from './worldBuildingWave1Utils';
import { shouldCloseOnEscape } from '../../literaryStudioHelpers';

interface GraphNode {
  id: string;
  entityId: string;
  kind: Exclude<WorldBuildingTargetKind, 'note'>;
  label: string;
  x: number;
  y: number;
}

interface GraphEdge {
  from: string;
  to: string;
}

const KIND_META: Record<
  GraphNode['kind'],
  { label: string; color: string; icon: typeof BookOpen }
> = {
  bible: { label: 'Bíblia', color: '#F59E0B', icon: BookOpen },
  character: { label: 'Personagens', color: '#38BDF8', icon: Users },
  event: { label: 'Cronologia', color: '#A855F7', icon: Clock },
  map: { label: 'Mapas', color: '#10B981', icon: MapIcon },
};

interface UniverseGraphModalProps {
  open: boolean;
  onClose: () => void;
  universeName: string;
  bibleEntries: WorldBibleEntry[];
  notes: VaultNote[];
  events: TimelineEvent[];
  maps: WorldMap[];
  onNavigateTarget: (kind: WorldBuildingTargetKind, id: string) => void;
}

export function UniverseGraphModal({
  open,
  onClose,
  universeName,
  bibleEntries,
  notes,
  events,
  maps,
  onNavigateTarget,
}: UniverseGraphModalProps) {
  const [kindFilter, setKindFilter] = useState<'all' | GraphNode['kind']>('all');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (shouldCloseOnEscape(open, e.key, e.defaultPrevented)) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const { nodes, edges } = useMemo(() => {
    const characters = notes.filter((n) => n.type === 'personagem');
    const rawNodes: Array<Omit<GraphNode, 'x' | 'y'>> = [];

    bibleEntries.slice(0, 36).forEach((e) =>
      rawNodes.push({ id: `bible:${e.id}`, entityId: e.id, kind: 'bible', label: e.title })
    );
    characters.slice(0, 30).forEach((c) =>
      rawNodes.push({ id: `character:${c.id}`, entityId: c.id, kind: 'character', label: c.title })
    );
    events.slice(0, 24).forEach((ev) =>
      rawNodes.push({ id: `event:${ev.id}`, entityId: ev.id, kind: 'event', label: ev.title })
    );
    maps.slice(0, 12).forEach((m) =>
      rawNodes.push({ id: `map:${m.id}`, entityId: m.id, kind: 'map', label: m.name })
    );

    const visibleRaw =
      kindFilter === 'all' ? rawNodes : rawNodes.filter((n) => n.kind === kindFilter);
    const idSet = new Set(visibleRaw.map((n) => n.id));

    // Radial concentric layout grouped by kind
    const cx = 460;
    const cy = 270;
    const grouped: Record<GraphNode['kind'], Array<Omit<GraphNode, 'x' | 'y'>>> = {
      character: [],
      bible: [],
      event: [],
      map: [],
    };
    visibleRaw.forEach((n) => grouped[n.kind].push(n));

    const placed: GraphNode[] = [];
    const ringOrder: Array<{ kind: GraphNode['kind']; rx: number; ry: number; phase: number }> = [
      { kind: 'character', rx: 145, ry: 105, phase: 0 },
      { kind: 'bible', rx: 270, ry: 175, phase: 0.4 },
      { kind: 'event', rx: 365, ry: 220, phase: 0.9 },
      { kind: 'map', rx: 410, ry: 235, phase: 1.4 },
    ];

    for (const ring of ringOrder) {
      const list = grouped[ring.kind];
      if (list.length === 0) continue;
      list.forEach((item, idx) => {
        const angle = ring.phase + (idx / Math.max(list.length, 1)) * Math.PI * 2;
        placed.push({
          ...item,
          x: Math.round(cx + Math.cos(angle) * ring.rx),
          y: Math.round(cy + Math.sin(angle) * ring.ry),
        });
      });
    }

    const edgeSet = new Set<string>();
    const builtEdges: GraphEdge[] = [];
    const addEdge = (a: string, b: string) => {
      if (a === b || !idSet.has(a) || !idSet.has(b)) return;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        builtEdges.push({ from: a, to: b });
      }
    };

    const wikiCtx = { bibleEntries, notes, events, maps };

    for (const entry of bibleEntries) {
      const src = `bible:${entry.id}`;
      (entry.linkedEntryIds || []).forEach((tid) => addEdge(src, `bible:${tid}`));
      (entry.linkedNoteIds || []).forEach((nid) => addEdge(src, `character:${nid}`));
      if (entry.locationMeta?.linkedMapId) addEdge(src, `map:${entry.locationMeta.linkedMapId}`);
      parseWikiTextSegments(`${entry.summary} ${entry.lore}`, wikiCtx).forEach((s) => {
        if (s.type === 'link' && s.link?.resolved && s.link.resolved.kind !== 'note') {
          addEdge(src, `${s.link.resolved.kind}:${s.link.resolved.id}`);
        }
      });
    }

    for (const ch of characters) {
      const src = `character:${ch.id}`;
      (ch.characterProfile?.relations || []).forEach((r) => {
        if (r.targetNoteId) addEdge(src, `character:${r.targetNoteId}`);
      });
    }

    for (const ev of events) {
      const src = `event:${ev.id}`;
      (ev.linkedNoteIds || []).forEach((nid) => addEdge(src, `character:${nid}`));
      parseWikiTextSegments(ev.description || '', wikiCtx).forEach((s) => {
        if (s.type === 'link' && s.link?.resolved && s.link.resolved.kind !== 'note') {
          addEdge(src, `${s.link.resolved.kind}:${s.link.resolved.id}`);
        }
      });
    }

    for (const m of maps) {
      const src = `map:${m.id}`;
      (m.pins || []).forEach((pin) => {
        if (pin.linkedBibleEntryId) addEdge(src, `bible:${pin.linkedBibleEntryId}`);
        if (pin.linkedNoteId) addEdge(src, `character:${pin.linkedNoteId}`);
      });
    }

    return { nodes: placed, edges: builtEdges };
  }, [bibleEntries, notes, events, maps, kindFilter]);

  if (!open) return null;

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const focusId = hoveredNodeId || selectedNodeId;
  const connectedIds = new Set<string>();
  if (focusId) {
    connectedIds.add(focusId);
    edges.forEach((e) => {
      if (e.from === focusId) connectedIds.add(e.to);
      if (e.to === focusId) connectedIds.add(e.from);
    });
  }

  const selectedNode = selectedNodeId ? nodeById.get(selectedNodeId) || null : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-2 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Teia Geral do Universo"
    >
      <div
        className="wb-sheet-enter w-full max-w-5xl h-[86vh] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--wb-border-hairline)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--wb-accent-soft)] border border-[var(--wb-accent-ring)] flex items-center justify-center text-[var(--accent-primary)] shrink-0">
              <Network className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-editorial text-base sm:text-lg font-semibold text-[var(--text-primary)] truncate">
                Teia de {universeName}
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {nodes.length} nós · {edges.length} conexões mapeadas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(['all', 'bible', 'character', 'event', 'map'] as const).map((k) => {
              const active = kindFilter === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-app)]/60 border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {k === 'all' ? 'Todos' : KIND_META[k].label}
                </button>
              );
            })}
            <IconButton label="Fechar teia do universo" size="sm" variant="ghost" onClick={onClose}>
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        </div>

        {/* SVG Graph Stage */}
        <div
          className="relative flex-1 min-h-0 overflow-auto bg-[var(--bg-app)] flex items-center justify-center"
          style={{
            backgroundImage:
              'radial-gradient(color-mix(in srgb, var(--text-secondary) 16%, transparent) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          {nodes.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Adicione verbetes, personagens, eventos ou mapas para visualizar a teia do universo.
            </p>
          ) : (
            <svg viewBox="0 0 920 540" className="w-full h-full min-w-[680px] min-h-[420px]">
              {edges.map((e, i) => {
                const a = nodeById.get(e.from);
                const b = nodeById.get(e.to);
                if (!a || !b) return null;
                const highlighted =
                  !focusId || (connectedIds.has(e.from) && connectedIds.has(e.to));
                return (
                  <line
                    key={i}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={highlighted ? 'var(--accent-primary)' : 'var(--border-subtle)'}
                    strokeOpacity={highlighted ? 0.55 : 0.14}
                    strokeWidth={highlighted && focusId ? 1.8 : 1.1}
                  />
                );
              })}

              {nodes.map((node) => {
                const meta = KIND_META[node.kind];
                const dimmed = Boolean(focusId && !connectedIds.has(node.id));
                const isSelected = selectedNodeId === node.id;
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                    onClick={() => setSelectedNodeId(node.id)}
                    onDoubleClick={() => {
                      onNavigateTarget(node.kind, node.entityId);
                      onClose();
                    }}
                    className="cursor-pointer transition-opacity duration-150"
                    style={{ opacity: dimmed ? 0.22 : 1 }}
                  >
                    <circle
                      r={isSelected ? 11 : 8}
                      fill={meta.color}
                      stroke="var(--bg-app)"
                      strokeWidth={2}
                    />
                    <text
                      y={20}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10.5"
                      fontWeight={isSelected ? 600 : 500}
                    >
                      {node.label.length > 18 ? `${node.label.slice(0, 16)}…` : node.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}

          {/* Selected Node Floating Bar */}
          {selectedNode && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 wb-surface-card rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-[var(--shadow-elevated)] backdrop-blur-md">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: KIND_META[selectedNode.kind].color }}
              />
              <div className="min-w-0">
                <div className="font-editorial text-sm font-semibold text-[var(--text-primary)] truncate max-w-[200px]">
                  {selectedNode.label}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">
                  {KIND_META[selectedNode.kind].label} · {Math.max(0, connectedIds.size - 1)} conexões
                </div>
              </div>
              <AccessibleTooltip content={`Abrir ${selectedNode.label}`}>
                <button
                  type="button"
                  onClick={() => {
                    onNavigateTarget(selectedNode.kind, selectedNode.entityId);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-medium hover:brightness-110 cursor-pointer shrink-0"
                >
                  <span>Abrir</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
