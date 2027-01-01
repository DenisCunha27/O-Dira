import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  GitFork,
  Plus,
  Trash2,
} from 'lucide-react';
import type { MoodTreeNode } from '../../../../core/types/vault';
import { generateId } from '../../../../shared/utils/vaultLogic';

interface TreeNoteBlockProps {
  nodes: MoodTreeNode[];
  onChangeNodes: (nodes: MoodTreeNode[]) => void;
}

interface TreeRow {
  node: MoodTreeNode;
  depth: number;
  hasChildren: boolean;
  hiddenDescendantCount: number;
  isLastSibling: boolean;
}

function buildChildrenMap(nodes: MoodTreeNode[]): Map<string | null, MoodTreeNode[]> {
  const map = new Map<string | null, MoodTreeNode[]>();
  const validIds = new Set(nodes.map((n) => n.id));

  for (const node of nodes) {
    const key = node.parentId && validIds.has(node.parentId) ? node.parentId : null;
    const list = map.get(key) ?? [];
    list.push(node);
    map.set(key, list);
  }

  for (const [, list] of map) {
    list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  return map;
}

function countDescendants(
  nodeId: string,
  childrenMap: Map<string | null, MoodTreeNode[]>,
  visited = new Set<string>()
): number {
  if (visited.has(nodeId)) return 0;
  visited.add(nodeId);
  const children = childrenMap.get(nodeId) ?? [];
  let total = children.length;
  for (const child of children) {
    total += countDescendants(child.id, childrenMap, visited);
  }
  return total;
}

function flattenVisibleTree(nodes: MoodTreeNode[]): TreeRow[] {
  const childrenMap = buildChildrenMap(nodes);
  const rows: TreeRow[] = [];
  const visited = new Set<string>();

  const walk = (parentId: string | null, depth: number) => {
    const siblings = childrenMap.get(parentId) ?? [];
    siblings.forEach((node, idx) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      const children = childrenMap.get(node.id) ?? [];
      const hasChildren = children.length > 0;
      const hiddenDescendantCount = node.collapsed
        ? countDescendants(node.id, childrenMap)
        : 0;

      rows.push({
        node,
        depth,
        hasChildren,
        hiddenDescendantCount,
        isLastSibling: idx === siblings.length - 1,
      });

      if (hasChildren && !node.collapsed) {
        walk(node.id, depth + 1);
      }
    });
  };

  walk(null, 0);
  return rows;
}

/**
 * Counts currently visible (non-collapsed) nodes in a tree card for layout height estimation.
 */
export function countVisibleTreeNodes(nodes: MoodTreeNode[]): number {
  return flattenVisibleTree(nodes).length;
}

const stopPointer = (e: React.PointerEvent) => {
  e.stopPropagation();
};

export function TreeNoteBlock({ nodes, onChangeNodes }: TreeNoteBlockProps) {
  const [editingSubtitleId, setEditingSubtitleId] = useState<string | null>(null);

  const visibleRows = useMemo(() => flattenVisibleTree(nodes), [nodes]);

  const handleAddNode = (parentId: string | null) => {
    const nextOrder = nodes.reduce((max, n) => Math.max(max, n.order ?? 0), -1) + 1;
    const newNode: MoodTreeNode = {
      id: generateId('tn'),
      parentId,
      label: parentId ? 'Novo ramo' : 'Raiz',
      order: nextOrder,
    };

    const updated = nodes.map((n) =>
      parentId && n.id === parentId && n.collapsed ? { ...n, collapsed: false } : n
    );
    onChangeNodes([...updated, newNode]);
  };

  const handleUpdateNode = (id: string, patch: Partial<MoodTreeNode>) => {
    onChangeNodes(nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  const handleRemoveNode = (id: string) => {
    const target = nodes.find((n) => n.id === id);
    if (!target) return;
    const promotedParentId = target.parentId ?? null;
    onChangeNodes(
      nodes
        .filter((n) => n.id !== id)
        .map((n) => (n.parentId === id ? { ...n, parentId: promotedParentId } : n))
    );
  };

  if (nodes.length === 0) {
    return (
      <div className="py-3 px-2 flex flex-col items-center justify-center gap-2 text-center">
        <GitFork className="w-5 h-5 text-white/30" />
        <p className="text-[11px] text-white/50">Árvore vazia</p>
        <button
          type="button"
          onPointerDown={stopPointer}
          onClick={() => handleAddNode(null)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium text-[var(--cg-accent-text)] transition-colors cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Adicionar raiz</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between pb-1">
        <span className="text-[10px] font-mono text-white/45 tabular-nums">
          {nodes.length} {nodes.length === 1 ? 'nó' : 'nós'}
        </span>
        <button
          type="button"
          onPointerDown={stopPointer}
          onClick={() => handleAddNode(null)}
          title="Adicionar nó raiz"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/8 hover:bg-white/15 text-[10px] font-medium text-[var(--cg-accent-text)] transition-colors cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>Raiz</span>
        </button>
      </div>

      <div className="space-y-0.5">
        {visibleRows.map(({ node, depth, hasChildren, hiddenDescendantCount }) => {
          const showSubtitleInput =
            editingSubtitleId === node.id || Boolean(node.subtitle && node.subtitle.length > 0);

          return (
            <div
              key={node.id}
              style={{ paddingLeft: `${depth * 14}px` }}
              className="group/tn relative flex items-start gap-1 py-0.5 rounded-md hover:bg-white/[0.04] transition-colors"
            >
              {/* Subtle hierarchical connector guide */}
              {depth > 0 && (
                <span
                  aria-hidden="true"
                  style={{ left: `${(depth - 1) * 14 + 6}px` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/12"
                />
              )}
              {depth > 0 && (
                <span
                  aria-hidden="true"
                  style={{ left: `${(depth - 1) * 14 + 6}px` }}
                  className="pointer-events-none absolute top-3 w-2 h-px bg-white/15"
                />
              )}

              {/* Expand / collapse toggle or leaf dot */}
              {hasChildren ? (
                <button
                  type="button"
                  onPointerDown={stopPointer}
                  onClick={() => handleUpdateNode(node.id, { collapsed: !node.collapsed })}
                  aria-label={node.collapsed ? 'Expandir ramo' : 'Recolher ramo'}
                  className="mt-0.5 w-4 h-4 shrink-0 inline-flex items-center justify-center rounded text-white/55 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  {node.collapsed ? (
                    <ChevronRight className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              ) : (
                <span
                  aria-hidden="true"
                  className="mt-2 w-4 h-1.5 shrink-0 flex items-center justify-center"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: node.color || 'rgba(255,255,255,0.35)' }}
                  />
                </span>
              )}

              {/* Node label + optional subtitle */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={node.label}
                    onPointerDown={stopPointer}
                    onChange={(e) => handleUpdateNode(node.id, { label: e.target.value })}
                    placeholder="Nome do nó..."
                    aria-label="Nome do nó"
                    className="flex-1 min-w-0 bg-transparent text-xs font-medium text-white/90 placeholder:text-white/30 outline-none focus:bg-black/25 focus:px-1 rounded transition-colors cursor-text select-text"
                  />
                  {node.collapsed && hiddenDescendantCount > 0 && (
                    <span
                      title={`${hiddenDescendantCount} descendente(s) oculto(s)`}
                      className="px-1.5 py-0.2 rounded-full bg-white/10 text-[9px] font-mono text-white/70 tabular-nums shrink-0"
                    >
                      +{hiddenDescendantCount}
                    </span>
                  )}
                </div>

                {showSubtitleInput && (
                  <input
                    type="text"
                    value={node.subtitle ?? ''}
                    autoFocus={editingSubtitleId === node.id}
                    onPointerDown={stopPointer}
                    onChange={(e) =>
                      handleUpdateNode(node.id, { subtitle: e.target.value })
                    }
                    onBlur={() => {
                      if (editingSubtitleId === node.id) setEditingSubtitleId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') {
                        setEditingSubtitleId(null);
                        (e.currentTarget as HTMLInputElement).blur();
                      }
                    }}
                    placeholder="Papel, datas ou detalhe..."
                    aria-label="Subtítulo do nó"
                    className="w-full bg-transparent text-[10px] text-white/55 placeholder:text-white/25 outline-none focus:bg-black/25 focus:px-1 rounded mt-0.5 cursor-text select-text"
                  />
                )}
              </div>

              {/* Row actions */}
              <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover/tn:opacity-100 md:focus-within:opacity-100 transition-opacity shrink-0">
                {!showSubtitleInput && (
                  <button
                    type="button"
                    onPointerDown={stopPointer}
                    onClick={() => setEditingSubtitleId(node.id)}
                    title="Adicionar subtítulo"
                    aria-label="Adicionar subtítulo"
                    className="px-1 h-5 rounded text-[9px] text-white/45 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    sub
                  </button>
                )}
                <button
                  type="button"
                  onPointerDown={stopPointer}
                  onClick={() => handleAddNode(node.id)}
                  title="Adicionar filho"
                  aria-label="Adicionar filho"
                  className="w-5 h-5 inline-flex items-center justify-center rounded text-white/55 hover:text-[var(--cg-accent-text)] hover:bg-white/10 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onPointerDown={stopPointer}
                  onClick={() => handleRemoveNode(node.id)}
                  title="Remover nó"
                  aria-label="Remover nó"
                  className="w-5 h-5 inline-flex items-center justify-center rounded text-white/40 hover:text-rose-400 hover:bg-white/10 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
