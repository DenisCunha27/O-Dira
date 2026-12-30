import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Compass,
  Crosshair,
  Crown,
  GitBranch,
  Heart,
  Link2,
  List,
  Network,
  Plus,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  User,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CharacterAvatar,
  CharacterRelationIconKind,
  CharacterRelationItem,
  GenealogyMember,
  GenealogyRelation,
  VaultNote,
} from '../../../../../core/types/vault';
import { computeAutoFamilyTreeLayout } from '../../../../../shared/utils/familyTreeLayout';
import { AvatarSvg } from '../../../../visual/modes/novo/tabs/avatar/AvatarSvg';
import { AccessibleTooltip, Button } from '../../../../../shared/ui';
import { WbEmptyState, WbToolbarIconBtn } from '../WorldBuildingPrimitives';

const RELATION_KINDS: Array<{ label: string; color: string }> = [
  { label: 'Aliado', color: '#10B981' },
  { label: 'Família', color: '#06B6D4' },
  { label: 'Romance', color: '#EC4899' },
  { label: 'Mentor', color: '#8B5CF6' },
  { label: 'Colega', color: '#3B82F6' },
  { label: 'Rival', color: '#F59E0B' },
  { label: 'Inimigo', color: '#EF4444' },
];

export const RELATION_ICON_OPTIONS: Array<{
  id: CharacterRelationIconKind;
  label: string;
  Icon: typeof Heart;
}> = [
  { id: 'heart', label: 'Afeto', Icon: Heart },
  { id: 'swords', label: 'Conflito', Icon: Swords },
  { id: 'shield', label: 'Proteção', Icon: Shield },
  { id: 'users', label: 'Aliança', Icon: Users },
  { id: 'sparkles', label: 'Vínculo Mágico', Icon: Sparkles },
  { id: 'crown', label: 'Lealdade', Icon: Crown },
  { id: 'skull', label: 'Inimizade', Icon: Skull },
  { id: 'link', label: 'Conexão', Icon: Link2 },
];

export const RELATION_COLOR_SWATCHES = [
  '#10B981',
  '#06B6D4',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#F59E0B',
  '#EF4444',
];

export function renderRelationIcon(
  icon?: CharacterRelationIconKind,
  className = 'w-3.5 h-3.5'
) {
  const found = RELATION_ICON_OPTIONS.find((opt) => opt.id === icon);
  const IconComp = found ? found.Icon : Heart;
  return <IconComp className={className} aria-hidden="true" />;
}

export function getRelationColor(rel: Pick<CharacterRelationItem, 'kind' | 'affinity' | 'color'>): string {
  if (rel.color && rel.color.trim()) return rel.color;
  return getRelationKindColor(rel.kind, rel.affinity);
}

export function getRelationKindColor(kind: string, affinity = 0): string {
  const match = RELATION_KINDS.find(
    (k) => k.label.toLowerCase() === (kind || '').trim().toLowerCase()
  );
  if (match) return match.color;
  if (affinity >= 35) return '#10B981';
  if (affinity <= -35) return '#EF4444';
  return '#F59E0B';
}

interface BoardNode {
  key: string;
  char?: VaultNote;
  name: string;
  subtitle?: string;
  x: number;
  y: number;
  isCenter?: boolean;
  relation?: CharacterRelationItem;
}

interface BoardEdge {
  id: string;
  sourceKey: string;
  targetKey: string;
  sourceCharId: string;
  relation: CharacterRelationItem;
}

export function CharacterRelationsBoard({
  active,
  characters,
  avatars,
  onAddRelation,
  onUpdateRelation,
  onRemoveRelation,
  onSyncReciprocal,
  onSelectCharacter,
}: {
  active: VaultNote;
  characters: VaultNote[];
  avatars: CharacterAvatar[];
  onAddRelation: () => CharacterRelationItem | void;
  onUpdateRelation: (id: string, patch: Partial<CharacterRelationItem>) => void;
  onRemoveRelation: (id: string) => void;
  onSyncReciprocal?: (rel: CharacterRelationItem) => void;
  onSelectCharacter: (charId: string) => void;
}) {
  const [viewMode, setViewMode] = useState<'board' | 'tree' | 'list'>('board');
  const [selectedRelId, setSelectedRelId] = useState<string | null>(
    active.characterProfile?.relations?.[0]?.id || null
  );
  const [perspectiveCharId, setPerspectiveCharId] = useState<string>(active.id);
  useEffect(() => {
    setPerspectiveCharId(active.id);
  }, [active.id]);
  const [zoom, setZoom] = useState(1);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<{
    kind: 'focus_rel';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const relations = active.characterProfile?.relations || [];

  const centerCameraOnActive = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const targetX = 430 * zoom - el.clientWidth / 2;
    const targetY = 235 * zoom - el.clientHeight / 2;
    el.scrollTo({
      left: Math.max(0, targetX),
      top: Math.max(0, targetY),
      behavior: 'smooth',
    });
  }, [zoom]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    el.scrollLeft = Math.max(0, 430 * zoom - el.clientWidth / 2);
    el.scrollTop = Math.max(0, 235 * zoom - el.clientHeight / 2);
  }, [active.id, viewMode, zoom]);

  const resolveThumb = (ch?: VaultNote) => {
    if (!ch) return { url: undefined, av: undefined };
    const av =
      avatars.find((a) => ch.avatarId && a.id === ch.avatarId) ||
      avatars.find((a) => a.linkedNoteId === ch.id);
    return {
      url: ch.customAvatarUrl || ch.coverImage || av?.previewDataUrl,
      av,
    };
  };

  // Compute singular focus nodes & unified single-cord edges centered on the selected character
  const { nodes, edges } = useMemo<{ nodes: BoardNode[]; edges: BoardEdge[] }>(() => {
    const centerX = 430;
    const centerY = 235;

    const list: BoardNode[] = [
      {
        key: `char_${active.id}`,
        char: active,
        name: active.title || 'Personagem',
        subtitle: active.properties.papel || 'Centro',
        x: centerX,
        y: centerY,
        isCenter: true,
      },
    ];
    const edg: BoardEdge[] = [];

    // Include outgoing relations from active, plus any incoming-only relations so we render ONE unified cord per pair
    const outgoingTargetIds = new Set(
      relations.map((r) => r.targetNoteId).filter(Boolean)
    );
    const incomingOnly: Array<{ sourceChar: VaultNote; rel: CharacterRelationItem }> = [];
    characters.forEach((other) => {
      if (other.id === active.id) return;
      if (outgoingTargetIds.has(other.id)) return;
      const inc = (other.characterProfile?.relations || []).find(
        (r) => r.targetNoteId === active.id
      );
      if (inc) {
        incomingOnly.push({ sourceChar: other, rel: inc });
      }
    });

    const totalItems = relations.length + incomingOnly.length;
    const count = Math.max(1, totalItems);

    relations.forEach((rel, idx) => {
      const targetChar = characters.find((c) => c.id === rel.targetNoteId);
      const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
      const radiusX = count <= 4 ? 235 : 270;
      const radiusY = count <= 4 ? 155 : 175;
      const defaultX = Math.round(centerX + Math.cos(angle) * radiusX);
      const defaultY = Math.round(centerY + Math.sin(angle) * radiusY);
      const nx = typeof rel.boardX === 'number' ? rel.boardX : defaultX;
      const ny = typeof rel.boardY === 'number' ? rel.boardY : defaultY;
      const nodeKey = `rel_${rel.id}`;

      list.push({
        key: nodeKey,
        char: targetChar,
        name: targetChar?.title || rel.targetName || 'Personagem',
        subtitle: targetChar?.properties.papel || rel.kind,
        x: nx,
        y: ny,
        relation: rel,
      });
      edg.push({
        id: rel.id,
        sourceKey: `char_${active.id}`,
        targetKey: nodeKey,
        sourceCharId: active.id,
        relation: rel,
      });
    });

    incomingOnly.forEach(({ sourceChar, rel }, offsetIdx) => {
      const idx = relations.length + offsetIdx;
      const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
      const radiusX = count <= 4 ? 235 : 270;
      const radiusY = count <= 4 ? 155 : 175;
      const nx = Math.round(centerX + Math.cos(angle) * radiusX);
      const ny = Math.round(centerY + Math.sin(angle) * radiusY);
      const nodeKey = `inc_${sourceChar.id}`;

      list.push({
        key: nodeKey,
        char: sourceChar,
        name: sourceChar.title || 'Personagem',
        subtitle: sourceChar.properties.papel || rel.kind,
        x: nx,
        y: ny,
        relation: rel,
      });
      edg.push({
        id: `inc_${sourceChar.id}_${rel.id}`,
        sourceKey: `char_${active.id}`,
        targetKey: nodeKey,
        sourceCharId: sourceChar.id,
        relation: rel,
      });
    });

    return { nodes: list, edges: edg };
  }, [active, characters, relations]);

  const nodeLookup = useMemo(() => new Map(nodes.map((n) => [n.key, n])), [nodes]);

  const selectedRelation = useMemo(
    () => relations.find((r) => r.id === selectedRelId) || null,
    [relations, selectedRelId]
  );

  const handleAutoOrganize = () => {
    const count = Math.max(1, relations.length);
    relations.forEach((rel, idx) => {
      const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
      const radiusX = count <= 4 ? 235 : 275;
      const radiusY = count <= 4 ? 155 : 175;
      onUpdateRelation(rel.id, {
        boardX: Math.round(430 + Math.cos(angle) * radiusX),
        boardY: Math.round(235 + Math.sin(angle) * radiusY),
      });
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startX) / zoom;
    const dy = (e.clientY - drag.startY) / zoom;
    const nx = Math.max(70, Math.min(820, Math.round(drag.origX + dx)));
    const ny = Math.max(55, Math.min(430, Math.round(drag.origY + dy)));
    if (drag.kind === 'focus_rel') {
      onUpdateRelation(drag.id, { boardX: nx, boardY: ny });
    }
  };

  const renderAvatar = (ch?: VaultNote, fallbackName = '?') => {
    const { url, av } = resolveThumb(ch);
    if (url) {
      return <img src={url} alt={fallbackName} className="w-full h-full object-cover" />;
    }
    if (av) {
      return <AvatarSvg config={av.config} name={fallbackName} className="w-full h-full" />;
    }
    return (
      <span className="text-xs font-bold text-[var(--text-secondary)]">
        {(fallbackName || '?').slice(0, 2).toUpperCase()}
      </span>
    );
  };

  return (
    <div className="space-y-3">
      {/* Header Toolbar */}
      <div className="wb-surface-card rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="inline-flex items-center rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'board'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Quadro Visual</span>
              <span className="sm:hidden">Quadro</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Linhagens</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Lista ({relations.length})</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {viewMode === 'board' && (
            <>
              <WbToolbarIconBtn
                label="Centralizar câmera na personagem"
                variant="secondary"
                onClick={centerCameraOnActive}
              >
                <Crosshair className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              <WbToolbarIconBtn
                label="Reorganizar nós em círculo"
                variant="secondary"
                onClick={handleAutoOrganize}
              >
                <Compass className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              <div className="inline-flex items-center rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] p-0.5">
                <AccessibleTooltip content="Reduzir zoom">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
                    aria-label="Reduzir zoom"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <span className="px-1.5 text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
                  {Math.round(zoom * 100)}%
                </span>
                <AccessibleTooltip content="Aumentar zoom">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                    aria-label="Aumentar zoom"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            </>
          )}

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              const created = onAddRelation();
              if (created && typeof created === 'object' && 'id' in created) {
                setSelectedRelId(created.id);
              }
            }}
            className="h-9 sm:h-8"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Nova Relação</span>
            <span className="sm:hidden">Nova</span>
          </Button>
        </div>
      </div>

      {/* BOARD MODE */}
      {viewMode === 'board' && (
        <div className="space-y-3">
          <div
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerUp={() => {
              draggingRef.current = null;
            }}
            onPointerLeave={() => {
              draggingRef.current = null;
            }}
            className="relative w-full h-[460px] rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] overflow-auto odira-scroll select-none"
            style={{
              backgroundImage:
                'radial-gradient(circle, color-mix(in srgb, var(--text-secondary) 16%, transparent) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          >
            <div
              className="relative origin-top-left"
              style={{
                width: 880,
                height: 460,
                transform: `scale(${zoom})`,
              }}
            >
              {/* SVG Edges */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 880 460"
              >
                <defs>
                  {RELATION_KINDS.map((k) => (
                    <marker
                      key={k.label}
                      id={`arrow-${k.label}`}
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0,0 L0,6 L7,3 z" fill={k.color} opacity="0.85" />
                    </marker>
                  ))}
                </defs>

                {edges.map((edge) => {
                  const src = nodeLookup.get(edge.sourceKey);
                  const dst = nodeLookup.get(edge.targetKey);
                  if (!src || !dst) return null;

                  // Single unified cord: switches color dynamically depending on which of the two characters is selected
                  const targetChar = dst.char;
                  const reciprocalRel =
                    targetChar && perspectiveCharId === targetChar.id
                      ? (targetChar.characterProfile?.relations || []).find(
                          (r) => r.targetNoteId === active.id
                        )
                      : undefined;
                  const activeEdgeRel = reciprocalRel || edge.relation;
                  const color = getRelationColor(activeEdgeRel);
                  const isSelected = edge.id === selectedRelId;
                  const dx = dst.x - src.x;
                  const dy = dst.y - src.y;
                  const len = Math.hypot(dx, dy) || 1;
                  const trim = 34;
                  const sx = src.x + (dx / len) * trim;
                  const sy = src.y + (dy / len) * trim;
                  const ex = dst.x - (dx / len) * trim;
                  const ey = dst.y - (dy / len) * trim;

                  const strokeWidth = isSelected
                    ? 3.4
                    : Math.max(1.8, 1.6 + Math.abs(activeEdgeRel.affinity) / 65);

                  return (
                    <g key={`${edge.sourceCharId}_${edge.id}`}>
                      <line
                        x1={sx}
                        y1={sy}
                        x2={ex}
                        y2={ey}
                        stroke={color}
                        strokeWidth={strokeWidth}
                        strokeOpacity={isSelected ? 0.96 : 0.72}
                        strokeDasharray={activeEdgeRel.affinity < -25 ? '6 4' : undefined}
                      />
                      <circle cx={reciprocalRel ? sx : ex} cy={reciprocalRel ? sy : ey} r={3.5} fill={color} />
                    </g>
                  );
                })}
              </svg>

              {/* Edge Clickable Pills */}
              {edges.map((edge) => {
                const src = nodeLookup.get(edge.sourceKey);
                const dst = nodeLookup.get(edge.targetKey);
                if (!src || !dst) return null;
                const midX = (src.x + dst.x) / 2;
                const midY = (src.y + dst.y) / 2;
                const targetChar = dst.char;
                const reciprocalRel =
                  targetChar && perspectiveCharId === targetChar.id
                    ? (targetChar.characterProfile?.relations || []).find(
                        (r) => r.targetNoteId === active.id
                      )
                    : undefined;
                const activeEdgeRel = reciprocalRel || edge.relation;
                const color = getRelationColor(activeEdgeRel);
                const isSelected = edge.id === selectedRelId;

                return (
                  <button
                    key={`pill_${edge.sourceCharId}_${edge.id}`}
                    type="button"
                    onClick={() => {
                      if (edge.sourceCharId !== active.id) {
                        onSelectCharacter(edge.sourceCharId);
                      } else {
                        setSelectedRelId(edge.id);
                      }
                    }}
                    style={{
                      left: midX,
                      top: midY,
                      borderColor: isSelected ? color : undefined,
                    }}
                    className={`-translate-x-1/2 -translate-y-1/2 absolute px-2.5 py-0.5 rounded-full text-[10px] font-medium border bg-[var(--bg-surface)] shadow-md flex items-center gap-1 whitespace-nowrap transition-transform hover:scale-105 cursor-pointer ${
                      isSelected
                        ? 'text-[var(--text-primary)] ring-1 ring-[var(--wb-accent-ring)] z-20'
                        : 'border-[var(--wb-border-hairline)] text-[var(--text-secondary)] z-10'
                    }`}
                  >
                    <span style={{ color }}>{renderRelationIcon(activeEdgeRel.icon, 'w-3 h-3')}</span>
                    <span>{activeEdgeRel.kind}</span>
                    <span className="font-mono tabular-nums" style={{ color }}>
                      {activeEdgeRel.affinity > 0
                        ? `+${activeEdgeRel.affinity}`
                        : activeEdgeRel.affinity}
                    </span>
                  </button>
                );
              })}

              {/* Character Portrait Nodes */}
              {nodes.map((node) => {
                const rel = node.relation;
                const isPerspectiveNode =
                  (node.isCenter && perspectiveCharId === active.id) ||
                  (node.char && perspectiveCharId === node.char.id);
                const color = rel
                  ? getRelationColor(rel)
                  : node.isCenter
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)';
                const isSelected = rel?.id === selectedRelId || Boolean(isPerspectiveNode);

                return (
                  <div
                    key={node.key}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (node.isCenter) {
                        setPerspectiveCharId(active.id);
                      } else if (node.char) {
                        setPerspectiveCharId((prev) =>
                          prev === node.char?.id ? active.id : node.char?.id || active.id
                        );
                      }
                      if (rel && node.key.startsWith('rel_')) setSelectedRelId(rel.id);
                      if (rel && node.key.startsWith('rel_')) {
                        draggingRef.current = {
                          kind: 'focus_rel',
                          id: rel.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: node.x,
                          origY: node.y,
                        };
                      }
                    }}
                    onDoubleClick={() => {
                      if (node.char && node.char.id !== active.id) {
                        onSelectCharacter(node.char.id);
                      }
                    }}
                    style={{ left: node.x, top: node.y }}
                    className={`-translate-x-1/2 -translate-y-1/2 absolute flex flex-col items-center cursor-grab active:cursor-grabbing touch-none group ${
                      node.isCenter || isSelected ? 'z-20' : 'z-10'
                    }`}
                  >
                    <div
                      style={{ borderColor: color }}
                      className={`rounded-2xl overflow-hidden bg-[var(--bg-surface)] border-2 shadow-lg flex items-center justify-center transition-transform group-hover:scale-105 ${
                        node.isCenter ? 'w-16 h-16' : 'w-13 h-13'
                      } ${isSelected ? 'ring-2 ring-[var(--wb-accent-ring)]' : ''}`}
                    >
                      {node.char ? (
                        renderAvatar(node.char, node.name)
                      ) : (
                        <User className="w-5 h-5 text-[var(--text-secondary)]" />
                      )}
                    </div>
                    <div className="mt-1.5 px-2.5 py-0.5 rounded-lg bg-[var(--bg-surface)]/95 border border-[var(--wb-border-hairline)] text-center max-w-[134px] shadow-sm">
                      <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                        {node.name}
                      </div>
                      {node.subtitle && (
                        <div className="text-[9px] text-[var(--text-secondary)] truncate">
                          {node.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {edges.length === 0 && (
                <div className="absolute bottom-6 inset-x-0 flex justify-center pointer-events-none">
                  <span className="px-3.5 py-1.5 rounded-full bg-[var(--bg-surface)]/95 border border-[var(--wb-border-hairline)] text-xs text-[var(--text-secondary)] shadow-sm">
                    Clique em &ldquo;+ Nova Relação&rdquo; para conectar este personagem.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Selected Edge Inspector */}
          {selectedRelation && (
            <div className="wb-surface-card rounded-2xl p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--wb-border-hairline)]">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                  <span
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${getRelationColor(selectedRelation)}1F`,
                      color: getRelationColor(selectedRelation),
                    }}
                  >
                    {renderRelationIcon(selectedRelation.icon, 'w-4 h-4')}
                  </span>
                  <select
                    aria-label="Personagem relacionado"
                    value={selectedRelation.targetNoteId}
                    onChange={(e) => {
                      const picked = characters.find((c) => c.id === e.target.value);
                      onUpdateRelation(selectedRelation.id, {
                        targetNoteId: e.target.value,
                        targetName: picked?.title || selectedRelation.targetName,
                      });
                    }}
                    className="wb-input-tonal px-3 py-1.5 text-xs font-medium rounded-xl"
                  >
                    <option value="">Nome personalizado...</option>
                    {characters
                      .filter((c) => c.id !== active.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                  </select>

                  {!selectedRelation.targetNoteId && (
                    <input
                      type="text"
                      value={selectedRelation.targetName}
                      onChange={(e) =>
                        onUpdateRelation(selectedRelation.id, { targetName: e.target.value })
                      }
                      placeholder="Nome do vínculo..."
                      className="wb-input-tonal w-44 px-3 py-1.5 text-xs rounded-xl"
                    />
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {selectedRelation.targetNoteId && onSyncReciprocal && (
                    <WbToolbarIconBtn
                      label="Espelhar vínculo na outra ficha"
                      variant="secondary"
                      onClick={() => onSyncReciprocal(selectedRelation)}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    </WbToolbarIconBtn>
                  )}
                  {selectedRelation.targetNoteId && (
                    <WbToolbarIconBtn
                      label="Abrir ficha relacionada"
                      variant="secondary"
                      onClick={() => onSelectCharacter(selectedRelation.targetNoteId)}
                    >
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    </WbToolbarIconBtn>
                  )}
                  <WbToolbarIconBtn
                    label="Remover relação selecionada"
                    variant="danger"
                    onClick={() => {
                      onRemoveRelation(selectedRelation.id);
                      setSelectedRelId(null);
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </WbToolbarIconBtn>
                </div>
              </div>

              {/* Kind Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {RELATION_KINDS.map((k) => {
                  const isAct =
                    selectedRelation.kind.toLowerCase() === k.label.toLowerCase();
                  return (
                    <button
                      key={k.label}
                      type="button"
                      onClick={() =>
                        onUpdateRelation(selectedRelation.id, { kind: k.label })
                      }
                      style={{
                        borderColor: isAct ? k.color : undefined,
                      }}
                      className={`inline-flex items-center gap-1.5 min-h-[30px] px-2.5 py-1 rounded-full border text-[11px] transition-colors cursor-pointer ${
                        isAct
                          ? 'bg-[var(--wb-surface-elevated)] text-[var(--text-primary)] font-semibold shadow-sm'
                          : 'border-[var(--wb-border-hairline)] bg-[var(--wb-input-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: k.color }}
                      />
                      <span>{k.label}</span>
                    </button>
                  );
                })}
                <input
                  type="text"
                  value={selectedRelation.kind}
                  onChange={(e) =>
                    onUpdateRelation(selectedRelation.id, { kind: e.target.value })
                  }
                  placeholder="Personalizado..."
                  aria-label="Tipo de relação personalizado"
                  className="wb-input-tonal w-32 px-2.5 py-1 text-[11px] rounded-full"
                />
              </div>

              {/* Icon & Color Customization */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
                    Ícone:
                  </span>
                  {RELATION_ICON_OPTIONS.map(({ id, label, Icon }) => {
                    const activeIcon = (selectedRelation.icon || 'heart') === id;
                    return (
                      <AccessibleTooltip key={id} content={label} side="top">
                        <button
                          type="button"
                          aria-label={`Ícone da relação: ${label}`}
                          onClick={() => onUpdateRelation(selectedRelation.id, { icon: id })}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                            activeIcon
                              ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)]'
                              : 'border-[var(--wb-border-hairline)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Cor:
                  </span>
                  {RELATION_COLOR_SWATCHES.map((swatch) => {
                    const activeColor = getRelationColor(selectedRelation) === swatch;
                    return (
                      <button
                        key={swatch}
                        type="button"
                        aria-label={`Cor ${swatch}`}
                        onClick={() => onUpdateRelation(selectedRelation.id, { color: swatch })}
                        style={{ backgroundColor: swatch }}
                        className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                          activeColor ? 'scale-110 ring-2 ring-[var(--text-primary)] border-white' : 'border-transparent opacity-80 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                  <input
                    type="color"
                    aria-label="Cor personalizada da relação"
                    value={getRelationColor(selectedRelation)}
                    onChange={(e) =>
                      onUpdateRelation(selectedRelation.id, { color: e.target.value })
                    }
                    className="w-6 h-6 rounded-md border border-[var(--wb-border-hairline)] bg-transparent cursor-pointer"
                  />
                </div>
              </div>

              {/* Affinity & Full History Block */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[var(--wb-input-bg)]">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] shrink-0">
                    Afinidade
                  </span>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={selectedRelation.affinity}
                    onChange={(e) =>
                      onUpdateRelation(selectedRelation.id, {
                        affinity: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-[var(--accent-primary)] cursor-pointer"
                  />
                  <span
                    className="w-10 text-right font-mono text-xs font-bold tabular-nums"
                    style={{
                      color: getRelationColor(selectedRelation),
                    }}
                  >
                    {selectedRelation.affinity > 0
                      ? `+${selectedRelation.affinity}`
                      : selectedRelation.affinity}
                  </span>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Histórico & Dinâmica da Relação
                  </span>
                  <textarea
                    rows={4}
                    value={selectedRelation.notes}
                    onChange={(e) =>
                      onUpdateRelation(selectedRelation.id, { notes: e.target.value })
                    }
                    placeholder="Histórico completo, pontos de virada, tensões, acordos, segredos..."
                    className="wb-input-tonal w-full px-3 py-2.5 text-xs leading-relaxed rounded-xl resize-y"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}

      {/* FAMILY TREE / LINEAGES MODE */}
      {viewMode === 'tree' && (() => {
        const familyRels: GenealogyRelation[] = [];
        const includedIds = new Set<string>([active.id]);
        const activeHouse = (active.properties.linhagem || '').trim().toLowerCase();

        characters.forEach((c) => {
          if (activeHouse && (c.properties.linhagem || '').trim().toLowerCase() === activeHouse) {
            includedIds.add(c.id);
          }
          (c.characterProfile?.relations || []).forEach((r) => {
            if (!r.targetNoteId) return;
            const k = (r.kind || '').toLowerCase();
            const isFam = k.includes('fam') || k.includes('pai') || k.includes('mãe') || k.includes('filh') || k.includes('irm');
            const isUnion = k.includes('rom') || k.includes('cônjug') || k.includes('espos') || k.includes('uni');
            if (isFam || isUnion) {
              includedIds.add(c.id);
              includedIds.add(r.targetNoteId);
              familyRels.push({
                id: `${c.id}-${r.id}`,
                fromId: c.id,
                toId: r.targetNoteId,
                kind: isUnion ? 'uniao' : 'filiacao',
                label: r.kind,
              });
            }
          });
        });

        const treePeople: GenealogyMember[] = characters
          .filter((c) => includedIds.has(c.id))
          .map((c) => ({
            id: c.id,
            name: c.title,
            epithet: c.properties.papel || '',
            house: c.properties.linhagem || '',
            birthYear: '',
            deathYear: '',
            status: 'vivo',
            generation: 0,
            x: 0,
            y: 0,
            color: '#F59E0B',
            notes: c.summary || '',
            linkedNoteId: c.id,
          }));

        const layout = computeAutoFamilyTreeLayout(treePeople, familyRels);

        return (
          <div className="space-y-3">
            <div className="wb-surface-card rounded-2xl overflow-auto p-4 min-h-[340px]">
              {layout.nodes.length <= 1 && familyRels.length === 0 ? (
                <WbEmptyState
                  icon={<GitBranch className="w-6 h-6" />}
                  title="Sem vínculos familiares ainda"
                  secondary={
                    <p className="text-xs text-[var(--text-secondary)]">
                      Adicione relações do tipo <strong>Família</strong> ou <strong>Romance</strong> (ou preencha o campo <strong>Linhagem</strong>) para montar a árvore automaticamente.
                    </p>
                  }
                />
              ) : (
                <svg
                  viewBox={`0 0 ${Math.max(layout.width, 720)} ${Math.max(layout.height, 360)}`}
                  className="w-full h-auto min-w-[640px]"
                >
                  {layout.generations.map((band) => (
                    <g key={band.generation}>
                      <line
                        x1={16}
                        y1={band.y}
                        x2={Math.max(layout.width, 720) - 16}
                        y2={band.y}
                        stroke="var(--border-subtle)"
                        strokeDasharray="4 4"
                        strokeOpacity={0.45}
                      />
                      <text
                        x={20}
                        y={band.y + 16}
                        fill="var(--text-secondary)"
                        fontSize="10"
                        fontWeight={600}
                      >
                        {band.label}
                      </text>
                    </g>
                  ))}
                  {layout.edges.map((edge) => (
                    <path
                      key={edge.id}
                      d={edge.pathD}
                      fill="none"
                      stroke={edge.kind === 'uniao' ? '#EC4899' : 'var(--accent-primary)'}
                      strokeWidth={1.8}
                      strokeOpacity={0.75}
                    />
                  ))}
                  {layout.nodes.map((node) => {
                    const ch = characters.find((c) => c.id === node.member.id);
                    const isSelf = node.member.id === active.id;
                    return (
                      <g
                        key={node.member.id}
                        transform={`translate(${node.x}, ${node.y})`}
                        onClick={() => ch && onSelectCharacter(ch.id)}
                        className="cursor-pointer"
                      >
                        <rect
                          width={node.width}
                          height={node.height}
                          rx={14}
                          fill="var(--bg-surface)"
                          stroke={isSelf ? 'var(--accent-primary)' : 'var(--border-subtle)'}
                          strokeWidth={isSelf ? 2 : 1}
                        />
                        <text
                          x={14}
                          y={30}
                          fill="var(--text-primary)"
                          fontSize="12.5"
                          fontWeight={600}
                        >
                          {node.member.name.length > 20
                            ? `${node.member.name.slice(0, 18)}…`
                            : node.member.name}
                        </text>
                        <text x={14} y={48} fill="var(--text-secondary)" fontSize="10">
                          {node.member.house || node.member.epithet || 'Sem linhagem'}
                        </text>
                        {isSelf && (
                          <text x={14} y={66} fill="var(--accent-primary)" fontSize="9.5" fontWeight={600}>
                            Ficha atual
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          </div>
        );
      })()}

      {/* LIST MODE */}
      {viewMode === 'list' && (
        <div className="space-y-2.5">
          {relations.length === 0 ? (
            <WbEmptyState
              icon={<Sparkles className="w-6 h-6" />}
              title="Nenhuma relação registrada nesta ficha"
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const created = onAddRelation();
                    if (created && typeof created === 'object' && 'id' in created) {
                      setSelectedRelId(created.id);
                    }
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Relação</span>
                </Button>
              }
            />
          ) : (
            relations.map((rel) => {
              const targetChar = characters.find((c) => c.id === rel.targetNoteId);
              const color = getRelationColor(rel);
              const affPct = Math.round(((rel.affinity + 100) / 200) * 100);
              return (
                <div
                  key={rel.id}
                  className="wb-surface-card wb-surface-card-interactive rounded-2xl p-3.5 flex flex-col sm:flex-row gap-3 items-start sm:items-center"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl overflow-hidden border-2 bg-[var(--bg-app)] shrink-0 flex items-center justify-center"
                      style={{ borderColor: color }}
                    >
                      {targetChar ? (
                        renderAvatar(targetChar, targetChar.title)
                      ) : (
                        <User className="w-4 h-4 text-[var(--text-secondary)]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span style={{ color }}>{renderRelationIcon(rel.icon, 'w-3.5 h-3.5')}</span>
                        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {targetChar?.title || rel.targetName}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                          style={{ backgroundColor: `${color}22`, color }}
                        >
                          {rel.kind}
                        </span>
                      </div>
                      {rel.notes && (
                        <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                          {rel.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="flex-1 sm:w-28 h-1.5 rounded-full bg-[var(--bg-app)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${affPct}%`, backgroundColor: color }}
                      />
                    </div>
                    <span
                      className="font-mono text-[11px] font-bold tabular-nums w-9 text-right"
                      style={{ color }}
                    >
                      {rel.affinity > 0 ? `+${rel.affinity}` : rel.affinity}
                    </span>
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setSelectedRelId(rel.id);
                        setViewMode('board');
                      }}
                    >
                      Editar
                    </Button>
                    {targetChar && (
                      <WbToolbarIconBtn
                        label="Abrir ficha relacionada"
                        variant="ghost"
                        onClick={() => onSelectCharacter(targetChar.id)}
                      >
                        <ArrowUpRight className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      </WbToolbarIconBtn>
                    )}
                    <WbToolbarIconBtn
                      label="Remover relação"
                      variant="danger"
                      onClick={() => onRemoveRelation(rel.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </WbToolbarIconBtn>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
