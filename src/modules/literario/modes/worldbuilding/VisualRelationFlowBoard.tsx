import { useCallback, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  addEdge,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowUpRight, ImagePlus, StickyNote, Trash2, UserPlus } from 'lucide-react';
import type {
  UniverseCustomCategory,
  VisualBoardData,
  VisualBoardEdgeData,
  VisualBoardNodeData,
  WorldEntity,
} from '../../../../core/types/vault';
import { getCategoryMeta } from '../../../../core/entities/entityRegistry';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { Button, Input, Modal, Select } from '../../../../components/ui';

type FlowNodeData = {
  kind: 'entity' | 'note' | 'image';
  entity?: WorldEntity;
  categoryLabel?: string;
  categoryAccent?: string;
  title?: string;
  content?: string;
  imageUrl?: string;
  onOpenEntity?: (id: string) => void;
  onChangeNoteText?: (nodeId: string, nextTitle: string, nextContent: string) => void;
  onDeleteNode?: (nodeId: string) => void;
};

type CustomFlowNode = Node<FlowNodeData>;

function EntityFlowNode({ id, data }: NodeProps<CustomFlowNode>) {
  const ent = data.entity;
  const accent = data.categoryAccent || '#3B82F6';
  return (
    <div className="min-w-[190px] max-w-[240px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-2.5 text-[var(--text-primary)]">
      <Handle type="target" position={Position.Top} className="!w-2.5 !h-2.5 !bg-[var(--accent-primary)]" />
      <div className="flex items-start gap-2">
        {ent?.portrait ? (
          <img
            src={ent.portrait}
            alt={ent.name}
            className="w-10 h-10 rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]"
          />
        ) : (
          <div
            className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center text-xs font-bold border"
            style={{
              backgroundColor: `color-mix(in srgb, ${accent} 18%, var(--bg-surface))`,
              borderColor: `color-mix(in srgb, ${accent} 40%, transparent)`,
              color: accent,
            }}
          >
            {(ent?.name || '?').slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold truncate">{ent?.name || 'Entidade removida'}</div>
          <div className="text-[10px] truncate" style={{ color: accent }}>
            {data.categoryLabel || 'Ficha'}
            {ent?.status ? ` · ${ent.status}` : ''}
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {ent && data.onOpenEntity && (
            <button
              type="button"
              onClick={() => data.onOpenEntity?.(ent.id)}
              aria-label="Abrir ficha"
              className="p-1 rounded hover:bg-[var(--hover-tint)] cursor-pointer"
            >
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => data.onDeleteNode?.(id)}
            aria-label="Remover nó"
            className="p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!w-2.5 !h-2.5 !bg-[var(--accent-primary)]" />
    </div>
  );
}

function FreeNoteFlowNode({ id, data }: NodeProps<CustomFlowNode>) {
  return (
    <div className="w-[210px] rounded-xl border border-amber-500/40 bg-[var(--bg-surface-elevated)] shadow-lg p-2.5 space-y-1.5 text-[var(--text-primary)]">
      <Handle type="target" position={Position.Top} className="!w-2.5 !h-2.5 !bg-amber-400" />
      <div className="flex items-center justify-between gap-1">
        <input
          type="text"
          value={data.title || ''}
          onChange={(e) => data.onChangeNoteText?.(id, e.target.value, data.content || '')}
          placeholder="Nota livre..."
          className="bg-transparent text-xs font-semibold focus:outline-none w-full"
        />
        <button
          type="button"
          onClick={() => data.onDeleteNode?.(id)}
          aria-label="Remover nota"
          className="p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
      <textarea
        rows={3}
        value={data.content || ''}
        onChange={(e) => data.onChangeNoteText?.(id, data.title || '', e.target.value)}
        placeholder="Ideia, arco, genealogia..."
        className="w-full bg-transparent text-[11px] text-[var(--text-secondary)] focus:outline-none resize-none"
      />
      <Handle type="source" position={Position.Bottom} className="!w-2.5 !h-2.5 !bg-amber-400" />
    </div>
  );
}

function ImageFlowNode({ id, data }: NodeProps<CustomFlowNode>) {
  return (
    <div className="w-[200px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg overflow-hidden">
      <Handle type="target" position={Position.Top} className="!w-2.5 !h-2.5 !bg-[var(--accent-primary)]" />
      <div className="relative">
        {data.imageUrl && (
          <img
            src={data.imageUrl}
            alt={data.title || 'Referência'}
            className="w-full h-32 object-cover block"
          />
        )}
        <button
          type="button"
          onClick={() => data.onDeleteNode?.(id)}
          aria-label="Remover imagem"
          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
      {data.title && (
        <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] truncate">
          {data.title}
        </div>
      )}
      <Handle type="source" position={Position.Bottom} className="!w-2.5 !h-2.5 !bg-[var(--accent-primary)]" />
    </div>
  );
}

const NODE_TYPES = {
  entity: EntityFlowNode,
  note: FreeNoteFlowNode,
  image: ImageFlowNode,
};

export interface VisualRelationFlowBoardProps {
  open: boolean;
  universeName: string;
  entities: WorldEntity[];
  customCategories?: UniverseCustomCategory[];
  board?: VisualBoardData;
  onSaveBoard: (next: VisualBoardData) => void;
  onOpenEntity: (entityId: string) => void;
  onClose: () => void;
}

export function VisualRelationFlowBoard({
  open,
  universeName,
  entities,
  customCategories,
  board,
  onSaveBoard,
  onOpenEntity,
  onClose,
}: VisualRelationFlowBoardProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [selectedEntityToAdd, setSelectedEntityToAdd] = useState<string>(entities[0]?.id || '');
  const [edgeLabelDraft, setEdgeLabelDraft] = useState('aliado');

  const entitiesById = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);

  const persistGraph = useCallback(
    (nextNodes: CustomFlowNode[], nextEdges: Edge[]) => {
      const serializedNodes: VisualBoardNodeData[] = nextNodes.map((n) => ({
        id: n.id,
        kind: n.data.kind,
        x: Math.round(n.position.x),
        y: Math.round(n.position.y),
        entityId: n.data.entity?.id,
        title: n.data.title,
        content: n.data.content,
        imageUrl: n.data.imageUrl,
      }));
      const serializedEdges: VisualBoardEdgeData[] = nextEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: typeof e.label === 'string' ? e.label : '',
      }));
      onSaveBoard({
        nodes: serializedNodes,
        edges: serializedEdges,
        updatedAt: new Date().toISOString(),
      });
    },
    [onSaveBoard]
  );

  // Build initial nodes (seeding automatically with up to 12 entities on first open if board is empty)
  const initialNodes = useMemo<CustomFlowNode[]>(() => {
    const sourceNodes: VisualBoardNodeData[] =
      board && board.nodes.length > 0
        ? board.nodes
        : entities.slice(0, 12).map((ent, idx) => ({
            id: `node_${ent.id}`,
            kind: 'entity',
            entityId: ent.id,
            x: 80 + (idx % 4) * 250,
            y: 60 + Math.floor(idx / 4) * 140,
          }));

    return sourceNodes.map((n) => {
      const ent = n.entityId ? entitiesById.get(n.entityId) : undefined;
      const cat = ent ? getCategoryMeta(ent.type, customCategories) : undefined;
      return {
        id: n.id,
        type: n.kind,
        position: { x: n.x, y: n.y },
        data: {
          kind: n.kind,
          entity: ent,
          categoryLabel: cat?.label,
          categoryAccent: cat?.accent,
          title: n.title,
          content: n.content,
          imageUrl: n.imageUrl,
        },
      };
    });
  }, [board, entities, entitiesById, customCategories]);

  const initialEdges = useMemo<Edge[]>(() => {
    return (board?.edges || []).map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      animated: false,
      style: { stroke: 'var(--accent-primary)', strokeWidth: 2 },
    }));
  }, [board]);

  const [nodes, setNodes, onNodesChange] = useNodesState<CustomFlowNode>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      setNodes((prev) => {
        const nextNodes = prev.filter((n) => n.id !== nodeId);
        setEdges((prevEdges) => {
          const nextEdges = prevEdges.filter(
            (e) => e.source !== nodeId && e.target !== nodeId
          );
          persistGraph(nextNodes, nextEdges);
          return nextEdges;
        });
        return nextNodes;
      });
    },
    [setNodes, setEdges, persistGraph]
  );

  const handleNoteTextChange = useCallback(
    (nodeId: string, nextTitle: string, nextContent: string) => {
      setNodes((prev) => {
        const next = prev.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, title: nextTitle, content: nextContent } }
            : n
        );
        persistGraph(next, edges);
        return next;
      });
    },
    [edges, persistGraph, setNodes]
  );

  // Hydrate live entity data & callbacks into rendered nodes
  const hydratedNodes = useMemo<CustomFlowNode[]>(
    () =>
      nodes.map((n) => {
        const liveEnt = n.data.entity?.id ? entitiesById.get(n.data.entity.id) : n.data.entity;
        const cat = liveEnt ? getCategoryMeta(liveEnt.type, customCategories) : undefined;
        return {
          ...n,
          data: {
            ...n.data,
            entity: liveEnt,
            categoryLabel: cat?.label,
            categoryAccent: cat?.accent,
            onOpenEntity: (id: string) => {
              onOpenEntity(id);
              onClose();
            },
            onChangeNoteText: handleNoteTextChange,
            onDeleteNode: handleDeleteNode,
          },
        };
      }),
    [nodes, entitiesById, customCategories, onOpenEntity, onClose, handleNoteTextChange, handleDeleteNode]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      const nextEdge: Edge = {
        ...connection,
        id: generateId('edge'),
        label: edgeLabelDraft.trim() || 'vínculo',
        style: { stroke: 'var(--accent-primary)', strokeWidth: 2 },
      };
      setEdges((eds) => {
        const updated = addEdge(nextEdge, eds);
        persistGraph(nodes, updated);
        return updated;
      });
    },
    [edgeLabelDraft, nodes, persistGraph, setEdges]
  );

  const addEntityNode = () => {
    const ent = entitiesById.get(selectedEntityToAdd) || entities[0];
    if (!ent) return;
    const cat = getCategoryMeta(ent.type, customCategories);
    const created: CustomFlowNode = {
      id: generateId('fn'),
      type: 'entity',
      position: { x: 100 + (nodes.length % 5) * 220, y: 80 + Math.floor(nodes.length / 5) * 140 },
      data: {
        kind: 'entity',
        entity: ent,
        categoryLabel: cat.label,
        categoryAccent: cat.accent,
      },
    };
    const next = [...nodes, created];
    setNodes(next);
    persistGraph(next, edges);
  };

  const addFreeNoteNode = () => {
    const created: CustomFlowNode = {
      id: generateId('fn'),
      type: 'note',
      position: { x: 140 + (nodes.length % 4) * 230, y: 120 + Math.floor(nodes.length / 4) * 140 },
      data: { kind: 'note', title: 'Nota livre', content: '' },
    };
    const next = [...nodes, created];
    setNodes(next);
    persistGraph(next, edges);
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const created: CustomFlowNode = {
          id: generateId('fn'),
          type: 'image',
          position: { x: 160, y: 120 },
          data: { kind: 'image', title: file.name, imageUrl: reader.result },
        };
        const next = [...nodes, created];
        setNodes(next);
        persistGraph(next, edges);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Quadro Visual, Genealogia & Moodboard — ${universeName}`}
      subtitle="Arraste conectores entre nós para criar arestas rotuladas. Sem limites de cards."
      maxWidthClass="max-w-6xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            uiSize="xs"
            value={selectedEntityToAdd}
            onChange={(e) => setSelectedEntityToAdd(e.target.value)}
            wrapperClassName="w-48"
          >
            {entities.map((ent) => (
              <option key={ent.id} value={ent.id}>
                {ent.name}
              </option>
            ))}
          </Select>
          <Button size="xs" variant="primary" onClick={addEntityNode} disabled={entities.length === 0}>
            <UserPlus className="w-3.5 h-3.5" />
            <span>Adicionar Ficha</span>
          </Button>
          <Button size="xs" variant="secondary" onClick={addFreeNoteNode}>
            <StickyNote className="w-3.5 h-3.5" />
            <span>Nota Livre</span>
          </Button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImageUpload}
          />
          <Button size="xs" variant="secondary" onClick={() => imageInputRef.current?.click()}>
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Imagem</span>
          </Button>
          <div className="ml-auto flex items-center gap-1.5 text-xs">
            <span className="text-[11px] text-[var(--text-secondary)]">Rótulo da próxima conexão:</span>
            <Input
              uiSize="xs"
              value={edgeLabelDraft}
              onChange={(e) => setEdgeLabelDraft(e.target.value)}
              placeholder="aliado, pai/mãe, rival..."
              className="w-36"
            />
          </div>
        </div>

        <div className="h-[62vh] min-h-[380px] rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-app)]">
          <ReactFlow
            nodes={hydratedNodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStop={() => persistGraph(nodes, edges)}
            onConnect={onConnect}
            fitView
          >
            <Background gap={20} size={1} />
            <Controls />
            <MiniMap zoomable pannable />
          </ReactFlow>
        </div>
      </div>
    </Modal>
  );
}
