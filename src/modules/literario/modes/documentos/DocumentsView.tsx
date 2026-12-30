import { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileDown,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  GripVertical,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  ConlangDictionary,
  CrossModuleLink,
  EditorialStatus,
  GalleryMediaItem,
  LibraryBook,
  NoteBlock,
  NoteSnapshot,
  QuickNoteItem,
  TimelineEvent,
  Universe,
  VaultFolder,
  VaultNote,
  VisualBoardData,
  WorldBibleEntry,
  WorldEntity,
  WorldLocation,
  WorldMap,
} from '../../../../core/types/vault';
import { createQuickCaptureEntity } from '../../../../core/entities/entityRegistry';
import { blocksToEditorHtml } from '../../../../shared/utils/literaryLogic';
import { countNoteWords } from '../../literaryStudioHelpers';
import type { WorldBuildingTargetKind } from '../worldbuilding/worldBuildingWave1Utils';
import { TipTapManuscriptEditor } from './wordcraft/TipTapManuscriptEditor';
import { SnapshotDiffModal } from './SnapshotDiffModal';
import { ExportModal, SplitLorePanel } from '../../../../components/domain';
import { Button, EmptyState, IconButton, Input, Select, UiBadge } from '../../../../components/ui';

interface DocumentsViewProps {
  universe?: Universe;
  notes: VaultNote[];
  folders: VaultFolder[];
  activeNoteId: string | null;
  entities?: WorldEntity[];
  maps?: WorldMap[];
  visualBoard?: VisualBoardData;
  onSelectNote: (id: string) => void;
  onCreateDocument: (folderId?: string | null) => void;
  onCreateManuscriptItem?: (
    kind: 'parte' | 'capitulo' | 'cena',
    parentDocId?: string | null,
    folderId?: string | null
  ) => VaultNote;
  onReorderManuscript?: (draggedId: string, targetId: string) => void;
  onSaveEntity?: (entity: WorldEntity) => void;
  onOpenEntity?: (entityId: string) => void;
  onUpdateNote: (id: string, patch: Partial<VaultNote>) => void;
  onDeleteNote: (id: string) => void;
  onCreateFolder: (name: string, parentId?: string | null) => void;
  onDeleteFolder: (folderId: string) => void;
  onExportNoteMd: (id: string) => void;
  onNotify: (msg: string) => void;
  locations?: WorldLocation[];
  bibleEntries?: WorldBibleEntry[];
  events?: TimelineEvent[];
  quickNotes?: QuickNoteItem[];
  galleryItems?: GalleryMediaItem[];
  books?: LibraryBook[];
  crossLinks?: CrossModuleLink[];
  conlangDictionaries?: ConlangDictionary[];
  onNavigateTarget?: (kind: WorldBuildingTargetKind, id: string) => void;
}

const STATUS_META: Array<{ value: EditorialStatus; label: string; color: string }> = [
  { value: 'rascunho', label: 'Rascunho', color: '#F59E0B' },
  { value: 'revisao', label: 'Revisão', color: '#38BDF8' },
  { value: 'canonico', label: 'Canônico', color: '#10B981' },
  { value: 'arquivado', label: 'Arquivado', color: '#94A3B8' },
];

const ARC_COLORS = ['#3B82F6', '#F59E0B', '#10B981', '#EC4899', '#8B5CF6', '#EF4444'];

const KIND_LABELS: Record<'parte' | 'capitulo' | 'cena', string> = {
  parte: 'Obra',
  capitulo: 'Capítulo',
  cena: 'Cena',
};

export function DocumentsView({
  universe,
  notes,
  activeNoteId,
  entities = [],
  maps = [],
  visualBoard,
  onSelectNote,
  onCreateDocument,
  onCreateManuscriptItem,
  onReorderManuscript,
  onSaveEntity,
  onOpenEntity,
  onUpdateNote,
  onDeleteNote,
  onNotify,
  events = [],
  conlangDictionaries = [],
}: DocumentsViewProps) {
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'editor' | 'corkboard'>('editor');
  const [statusFilter, setStatusFilter] = useState<EditorialStatus | 'all'>('all');
  const [focusMode, setFocusMode] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [splitLoreOpen, setSplitLoreOpen] = useState(false);
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [draggedDocId, setDraggedDocId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState('');
  const [selectedObraId, setSelectedObraId] = useState<string | null>(null);
  const insertMentionRef = useRef<((entity: WorldEntity) => void) | null>(null);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startEditingTitle = (doc: VaultNote) => {
    setEditingTitleId(doc.id);
    setEditingTitleValue(doc.title || '');
  };

  const commitEditingTitle = (docId: string) => {
    const trimmed = editingTitleValue.trim();
    if (trimmed) {
      onUpdateNote(docId, { title: trimmed });
    }
    setEditingTitleId(null);
  };

  const docs = useMemo(
    () =>
      notes
        .filter((n) => n.type !== 'personagem' && n.noteStyle !== 'livre')
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.createdAt.localeCompare(b.createdAt)),
    [notes]
  );

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter((d) => {
      if (statusFilter !== 'all' && d.properties.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.summary.toLowerCase().includes(q) ||
        (d.arcName || '').toLowerCase().includes(q) ||
        d.blocks.some((b) => b.content.toLowerCase().includes(q))
      );
    });
  }, [docs, query, statusFilter]);

  const activeDoc = useMemo(() => {
    const candidate = docs.find((d) => d.id === activeNoteId);
    if (candidate && candidate.manuscriptKind !== 'parte') return candidate;
    return docs.find((d) => d.manuscriptKind !== 'parte') || null;
  }, [docs, activeNoteId]);

  const binderTree = useMemo(() => {
    const byId = new Map(docs.map((d) => [d.id, d]));
    const childrenMap = new Map<string, VaultNote[]>();
    const roots: VaultNote[] = [];

    for (const d of filteredDocs) {
      const pid = d.parentDocId;
      if (pid && byId.has(pid)) {
        const list = childrenMap.get(pid) || [];
        list.push(d);
        childrenMap.set(pid, list);
      } else {
        roots.push(d);
      }
    }
    return { roots, childrenMap };
  }, [docs, filteredDocs]);

  const handleCreateKind = (
    kind: 'parte' | 'capitulo' | 'cena',
    explicitParentId?: string | null
  ) => {
    if (onCreateManuscriptItem) {
      const selectedObra = selectedObraId
        ? docs.find((d) => d.id === selectedObraId && d.manuscriptKind === 'parte')
        : null;
      const parentId =
        explicitParentId !== undefined
          ? explicitParentId
          : kind === 'cena'
            ? activeDoc && (activeDoc.manuscriptKind || 'capitulo') === 'capitulo'
              ? activeDoc.id
              : activeDoc?.manuscriptKind === 'cena'
                ? activeDoc.parentDocId || null
                : null
            : kind === 'capitulo'
              ? selectedObra?.id ??
                (activeDoc?.manuscriptKind === 'capitulo' ? activeDoc.parentDocId || null : null)
              : null;
      const created = onCreateManuscriptItem(kind, parentId);
      if (kind === 'parte' && created.title.startsWith('Parte ')) {
        onUpdateNote(created.id, { title: created.title.replace(/^Parte\b/, 'Obra') });
      }
      if (parentId) {
        setCollapsedIds((prev) => {
          const next = new Set(prev);
          next.delete(parentId);
          return next;
        });
      }
      if (kind === 'parte') {
        setSelectedObraId(created.id);
      } else {
        onSelectNote(created.id);
      }
      onNotify(`${KIND_LABELS[kind]} criado no Binder.`);
    } else {
      onCreateDocument();
    }
  };

  const handleQuickCapture = (name: string, type = 'personagem'): WorldEntity => {
    const created = createQuickCaptureEntity(
      universe?.id || activeDoc?.universeId || 'local',
      name,
      type
    );
    onSaveEntity?.(created);
    onNotify(`Ficha "${created.name}" criada via Quick-Capture!`);
    return created;
  };

  const handleSaveSnapshot = (snap: NoteSnapshot) => {
    if (!activeDoc) return;
    onUpdateNote(activeDoc.id, { snapshots: [snap, ...(activeDoc.snapshots || [])] });
    onNotify(`Snapshot "${snap.label}" salvo.`);
  };

  const handleRestoreSnapshot = (snap: NoteSnapshot) => {
    if (!activeDoc) return;
    const restoredHtml = blocksToEditorHtml(snap.blocks);
    onUpdateNote(activeDoc.id, {
      title: snap.title,
      summary: snap.summary,
      blocks: snap.blocks,
      richHtml: restoredHtml,
    });
    onNotify(`Versão "${snap.label}" restaurada.`);
  };

  const handleDeleteSnapshot = (snapId: string) => {
    if (!activeDoc) return;
    onUpdateNote(activeDoc.id, {
      snapshots: (activeDoc.snapshots || []).filter((s) => s.id !== snapId),
    });
  };

  return (
    <div className="h-full w-full flex flex-col md:flex-row min-h-0 overflow-hidden bg-transparent">
      {/* Book Binder (Obra -> Capítulo -> Cena) with Drag-and-Drop and collapsible hierarchy */}
      {!focusMode && !sidebarCollapsed && (
        <aside
          aria-label="Árvore do Livro (Binder)"
          className="w-full md:w-[265px] lg:w-[290px] max-h-[38vh] md:max-h-none shrink-0 md:h-full border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col min-h-0"
        >
          <div className="shrink-0 p-2.5 border-b border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Binder ({docs.length})
              </span>
              <div className="flex items-center gap-0.5">
                <IconButton
                  label={viewMode === 'corkboard' ? 'Voltar ao Editor' : 'Corkboard de Cenas'}
                  size="xs"
                  active={viewMode === 'corkboard'}
                  onClick={() => setViewMode((m) => (m === 'editor' ? 'corkboard' : 'editor'))}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </IconButton>
                <IconButton
                  label="Recolher Binder"
                  size="xs"
                  onClick={() => setSidebarCollapsed(true)}
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                </IconButton>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1">
              <Button size="xs" variant="secondary" onClick={() => handleCreateKind('parte')}>
                <Plus className="w-3 h-3" />
                <span>Obra</span>
              </Button>
              <Button size="xs" variant="primary" onClick={() => handleCreateKind('capitulo')}>
                <Plus className="w-3 h-3" />
                <span>Cap.</span>
              </Button>
              <Button size="xs" variant="secondary" onClick={() => handleCreateKind('cena')}>
                <Plus className="w-3 h-3" />
                <span>Cena</span>
              </Button>
            </div>

            <Input
              uiSize="xs"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leadingIcon={<Search className="w-3 h-3" />}
              placeholder="Filtrar capítulos e cenas..."
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 odira-scroll">
            {filteredDocs.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
                Nenhum item no Binder.
              </div>
            ) : (
              (() => {
                const renderBinderNode = (doc: VaultNote, depth: number): React.ReactNode => {
                  const kind = doc.manuscriptKind || 'capitulo';
                  const isObra = kind === 'parte';
                  const children = binderTree.childrenMap.get(doc.id) || [];
                  const hasChildren = children.length > 0;
                  const isCollapsed = query.trim() ? false : collapsedIds.has(doc.id);
                  const selected = isObra ? selectedObraId === doc.id : activeDoc?.id === doc.id;
                  const words = countNoteWords(doc);
                  const isEditing = editingTitleId === doc.id;

                  return (
                    <div key={doc.id} className="space-y-0.5">
                      <div
                        draggable={!isEditing}
                        onDragStart={() => setDraggedDocId(doc.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggedDocId && draggedDocId !== doc.id) {
                            onReorderManuscript?.(draggedDocId, doc.id);
                          }
                          setDraggedDocId(null);
                        }}
                        onClick={() => {
                          if (isObra) {
                            setSelectedObraId(doc.id);
                            toggleCollapse(doc.id);
                          } else {
                            onSelectNote(doc.id);
                            setViewMode('editor');
                          }
                        }}
                        style={{ paddingLeft: `${6 + depth * 14}px` }}
                        className={`group flex items-center gap-1 pr-1.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[var(--cg-accent-soft)] border-[var(--accent-primary)]/45 text-[var(--text-primary)]'
                            : 'border-transparent hover:bg-[var(--hover-tint)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <GripVertical className="w-3 h-3 opacity-35 group-hover:opacity-75 shrink-0 cursor-grab" />
                        {hasChildren || isObra ? (
                          <button
                            type="button"
                            aria-label={isCollapsed ? `Expandir ${doc.title}` : `Recolher ${doc.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleCollapse(doc.id);
                            }}
                            className="p-0.5 rounded hover:bg-[var(--hover-tint)] shrink-0 cursor-pointer"
                          >
                            {isCollapsed ? (
                              <ChevronRight className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        ) : (
                          <span className="w-4 shrink-0" />
                        )}

                        {isObra ? (
                          isCollapsed ? (
                            <Folder className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                          ) : (
                            <FolderOpen className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                          )
                        ) : (
                          <span
                            className="w-1.5 h-4 rounded-full shrink-0"
                            style={{ backgroundColor: doc.arcColor || 'var(--accent-primary)' }}
                          />
                        )}

                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingTitleValue}
                              aria-label="Editar título no Binder"
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setEditingTitleValue(e.target.value)}
                              onBlur={() => commitEditingTitle(doc.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEditingTitle(doc.id);
                                if (e.key === 'Escape') setEditingTitleId(null);
                              }}
                              className="w-full px-1.5 py-0.5 rounded bg-[var(--bg-app)] border border-[var(--accent-primary)] text-xs text-[var(--text-primary)] focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              aria-label={`Editar título de ${doc.title || 'Sem título'}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isObra && !selected) {
                                  onSelectNote(doc.id);
                                  setViewMode('editor');
                                }
                                startEditingTitle(doc);
                              }}
                              className="block max-w-full text-left truncate font-medium hover:underline decoration-dotted underline-offset-2 cursor-text"
                            >
                              {doc.title || 'Sem título'}
                            </button>
                          )}
                          <div className="text-[10px] opacity-65 font-mono tabular-nums truncate">
                            {isObra
                              ? `Obra · ${children.length} ${children.length === 1 ? 'cap.' : 'caps.'}`
                              : kind === 'capitulo' && children.length > 0
                                ? `Capítulo · ${children.length} ${children.length === 1 ? 'cena' : 'cenas'} · ${words}p`
                                : `${KIND_LABELS[kind]} · ${words}p`}
                          </div>
                        </div>

                        {(isObra || kind === 'capitulo') && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCreateKind(isObra ? 'capitulo' : 'cena', doc.id);
                            }}
                            aria-label={
                              isObra
                                ? `Adicionar capítulo em ${doc.title}`
                                : `Adicionar cena em ${doc.title}`
                            }
                            className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 rounded hover:bg-[var(--hover-tint)] text-[var(--accent-primary)] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteNote(doc.id);
                          }}
                          aria-label={`Excluir ${doc.title}`}
                          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      {hasChildren && !isCollapsed && (
                        <div className="space-y-0.5">
                          {children.map((child) => renderBinderNode(child, depth + 1))}
                        </div>
                      )}
                    </div>
                  );
                };

                return binderTree.roots.map((root) => renderBinderNode(root, 0));
              })()
            )}
          </div>
        </aside>
      )}

      {/* Main Writing Area or Scene Corkboard */}
      <div className="flex-1 min-w-0 h-full flex flex-col min-h-0 overflow-hidden">
        {(sidebarCollapsed || focusMode) && (
          <div className="shrink-0 px-3 py-1 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2">
            {!focusMode && (
              <IconButton
                label="Expandir Binder"
                size="xs"
                onClick={() => setSidebarCollapsed(false)}
              >
                <PanelLeftOpen className="w-3.5 h-3.5" />
              </IconButton>
            )}
            <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
              {activeDoc?.title || 'Manuscrito'}
            </span>
          </div>
        )}

        {viewMode === 'corkboard' ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 odira-scroll">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-[var(--accent-primary)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Corkboard de Cenas & Capítulos
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Select
                  uiSize="xs"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as EditorialStatus | 'all')}
                  wrapperClassName="w-36"
                >
                  <option value="all">Todos os status</option>
                  {STATUS_META.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </Select>
                <Button size="xs" variant="primary" onClick={() => handleCreateKind('cena')}>
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Nova Cena</span>
                </Button>
                <Button size="xs" variant="secondary" onClick={() => setExportOpen(true)}>
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Exportar</span>
                </Button>
                <Button size="xs" variant="secondary" onClick={() => setViewMode('editor')}>
                  <FileText className="w-3.5 h-3.5" />
                  <span>Editor</span>
                </Button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredDocs.map((doc) => {
                const words = countNoteWords(doc);
                return (
                  <div
                    key={doc.id}
                    draggable
                    onDragStart={() => setDraggedDocId(doc.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedDocId && draggedDocId !== doc.id) {
                        onReorderManuscript?.(draggedDocId, doc.id);
                      }
                      setDraggedDocId(null);
                    }}
                    className="odira-card-surface rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex flex-col shadow-sm"
                  >
                    <div
                      className="h-1.5 w-full"
                      style={{ backgroundColor: doc.arcColor || '#3B82F6' }}
                    />
                    <div className="p-3 space-y-2 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectNote(doc.id);
                            setViewMode('editor');
                          }}
                          className="text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] text-left truncate cursor-pointer"
                        >
                          {doc.title || 'Sem título'}
                        </button>
                        <UiBadge className="text-[10px] h-[18px]">{words}p</UiBadge>
                      </div>

                      <textarea
                        rows={3}
                        value={doc.summary}
                        onChange={(e) => onUpdateNote(doc.id, { summary: e.target.value })}
                        placeholder="Sinopse curta da cena..."
                        className="w-full rounded-lg bg-[var(--bg-app)]/50 border border-[var(--border-subtle)] p-2 text-[11px] text-[var(--text-primary)] resize-none focus:outline-none focus:border-[var(--accent-primary)]"
                      />

                      <div className="flex items-center gap-1.5 pt-1">
                        <Select
                          uiSize="xs"
                          value={doc.properties.status}
                          onChange={(e) =>
                            onUpdateNote(doc.id, {
                              properties: {
                                ...doc.properties,
                                status: e.target.value as EditorialStatus,
                              },
                            })
                          }
                          wrapperClassName="flex-1"
                        >
                          {STATUS_META.map((st) => (
                            <option key={st.value} value={st.value}>
                              {st.label}
                            </option>
                          ))}
                        </Select>
                        <input
                          type="text"
                          value={doc.arcName || ''}
                          onChange={(e) => onUpdateNote(doc.id, { arcName: e.target.value })}
                          placeholder="Arco"
                          className="w-24 h-[26px] px-2 rounded-lg bg-[var(--bg-app)]/50 border border-[var(--border-subtle)] text-[10px] text-[var(--text-primary)]"
                        />
                      </div>

                      <div className="flex items-center gap-1 pt-1">
                        {ARC_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Cor do arco ${hex}`}
                            onClick={() => onUpdateNote(doc.id, { arcColor: hex })}
                            className={`w-4 h-4 rounded-full border cursor-pointer ${
                              doc.arcColor === hex ? 'border-white scale-110' : 'border-transparent opacity-70'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : activeDoc ? (
          <TipTapManuscriptEditor
            noteId={activeDoc.id}
            universeId={activeDoc.universeId}
            richHtml={activeDoc.richHtml}
            blocks={activeDoc.blocks}
            entities={entities}
            conlangDictionaries={conlangDictionaries}
            customCategories={universe?.customCategories}
            focusMode={focusMode}
            splitOpen={splitLoreOpen}
            snapshotCount={(activeDoc.snapshots || []).length}
            onCommitContent={(nextHtml: string, nextBlocks: NoteBlock[]) =>
              onUpdateNote(activeDoc.id, { richHtml: nextHtml, blocks: nextBlocks })
            }
            onQuickCaptureEntity={(name) => handleQuickCapture(name)}
            onOpenEntity={(entityId) => onOpenEntity?.(entityId)}
            onToggleFocus={() => setFocusMode((v) => !v)}
            onToggleSplit={() => setSplitLoreOpen((v) => !v)}
            onOpenSnapshots={() => setSnapshotsOpen(true)}
            onOpenExport={() => setExportOpen(true)}
            insertMentionRef={insertMentionRef}
          />
        ) : (
          <div className="h-full flex items-center justify-center p-6">
            <EmptyState
              icon={<BookOpen className="w-6 h-6" />}
              title="Comece seu primeiro capítulo"
              actionLabel="Criar Capítulo"
              onAction={() => handleCreateKind('capitulo')}
            />
          </div>
        )}
      </div>

      {/* Collapsible Side Lore Split View */}
      {!focusMode && (
        <SplitLorePanel
          open={splitLoreOpen}
          entities={entities}
          customCategories={universe?.customCategories}
          onClose={() => setSplitLoreOpen(false)}
          onOpenEntity={(id) => onOpenEntity?.(id)}
          onInsertMention={(ent) => insertMentionRef.current?.(ent)}
          onQuickCreateEntity={(name, type) => {
            const created = handleQuickCapture(name, type);
            insertMentionRef.current?.(created);
          }}
        />
      )}

      {/* Chapter Snapshots & Lightweight JS Diff */}
      <SnapshotDiffModal
        open={snapshotsOpen}
        note={activeDoc}
        onClose={() => setSnapshotsOpen(false)}
        onSaveSnapshot={handleSaveSnapshot}
        onRestoreSnapshot={handleRestoreSnapshot}
        onDeleteSnapshot={handleDeleteSnapshot}
      />

      {/* Brazilian Editorial Export Modal */}
      {universe && (
        <ExportModal
          open={exportOpen}
          mode="manuscrito"
          universe={universe}
          chapters={docs.filter((d) => d.manuscriptKind !== 'parte')}
          entities={entities}
          maps={maps}
          events={events}
          visualBoard={visualBoard}
          onClose={() => setExportOpen(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
