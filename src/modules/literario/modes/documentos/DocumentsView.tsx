import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Link2,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CrossModuleLink,
  DocComment,
  EditorialStatus,
  GalleryMediaItem,
  LibraryBook,
  NoteBlock,
  QuickNoteItem,
  TimelineEvent,
  VaultFolder,
  VaultNote,
  WorldBibleEntry,
  WorldLocation,
} from '../../../../core/types/vault';
import {
  buildCrossModuleAssetList,
  findBacklinksForTarget,
  type BacklinkMatch,
} from '../../../../services/crossModuleService';
import { getFolderChildren } from '../../../../shared/utils/folderLogic';
import { WordCraftEditor } from './wordcraft/WordCraftEditor';
import { DocumentsCompilerModal } from './wordcraft/DocumentsCompilerModal';
import { AccessibleTooltip } from '../../../../shared/ui';
import {
  buildCodexItems,
  countNoteWords,
  filterCodexItems,
  type CodexEntryItem,
  type CodexItemKind,
} from '../../literaryStudioHelpers';
import type { WorldBuildingTargetKind } from '../worldbuilding/worldBuildingWave1Utils';

interface DocumentsViewProps {
  notes: VaultNote[];
  folders: VaultFolder[];
  activeNoteId: string | null;
  onSelectNote: (id: string) => void;
  onCreateDocument: (folderId?: string | null) => void;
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
  onNavigateTarget?: (kind: WorldBuildingTargetKind, id: string) => void;
}

const EDITORIAL_STATUS_OPTIONS: Array<{
  value: EditorialStatus;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 'rascunho',
    label: 'Rascunho',
    badgeClass: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
  },
  {
    value: 'revisao',
    label: 'Revisão',
    badgeClass: 'bg-sky-500/12 text-sky-300 border-sky-500/30',
  },
  {
    value: 'canonico',
    label: 'Canônico',
    badgeClass: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
  },
  {
    value: 'arquivado',
    label: 'Arquivado',
    badgeClass: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
  },
];

const CODEX_FILTERS: Array<{ id: CodexItemKind | 'all'; label: string }> = [
  { id: 'all', label: 'Tudo' },
  { id: 'bible', label: 'Bíblia' },
  { id: 'character', label: 'Personagens' },
  { id: 'event', label: 'Cronologia' },
  { id: 'quicknote', label: 'Ideias' },
];

export function DocumentsView({
  notes,
  folders,
  activeNoteId,
  onSelectNote,
  onCreateDocument,
  onUpdateNote,
  onDeleteNote,
  onCreateFolder,
  onDeleteFolder,
  onExportNoteMd,
  onNotify,
  locations = [],
  bibleEntries = [],
  events = [],
  quickNotes = [],
  galleryItems = [],
  books = [],
  crossLinks = [],
  onNavigateTarget,
}: DocumentsViewProps) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [creatingFolderParent, setCreatingFolderParent] = useState<string | null | undefined>(
    undefined
  );
  const [folderDraft, setFolderDraft] = useState('');
  const [backlinksOpen, setBacklinksOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [viewMode, setViewMode] = useState<'editor' | 'corkboard'>('editor');
  const [statusFilter, setStatusFilter] = useState<EditorialStatus | 'all'>('all');
  const [codexOpen, setCodexOpen] = useState(false);
  const [codexQuery, setCodexQuery] = useState('');
  const [codexKind, setCodexKind] = useState<CodexItemKind | 'all'>('all');
  const [compilerOpen, setCompilerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const docs = useMemo(
    () =>
      notes
        .filter((n) => n.type !== 'personagem' && n.noteStyle !== 'livre')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [notes]
  );

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.summary.toLowerCase().includes(q) ||
        d.blocks.some((b) => b.content.toLowerCase().includes(q))
    );
  }, [docs, query]);

  const corkboardDocs = useMemo(() => {
    if (statusFilter === 'all') return filteredDocs;
    return filteredDocs.filter((d) => d.properties.status === statusFilter);
  }, [filteredDocs, statusFilter]);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeNoteId) || docs[0] || null,
    [docs, activeNoteId]
  );

  const activeDocWords = useMemo(
    () => (activeDoc ? countNoteWords(activeDoc) : 0),
    [activeDoc]
  );
  const activeReadingMins = Math.max(1, Math.ceil(activeDocWords / 220));

  const wikiAssets = useMemo(
    () =>
      buildCrossModuleAssetList({
        notes,
        locations,
        bibleEntries,
        galleryItems,
        books,
      }),
    [notes, locations, bibleEntries, galleryItems, books]
  );

  const allCodexItems = useMemo(
    () => buildCodexItems({ bibleEntries, notes, events, quickNotes }),
    [bibleEntries, notes, events, quickNotes]
  );

  const filteredCodexItems = useMemo(
    () => filterCodexItems(allCodexItems, codexQuery, codexKind),
    [allCodexItems, codexQuery, codexKind]
  );

  const backlinks = useMemo<BacklinkMatch[]>(() => {
    if (!activeDoc) return [];
    const base = findBacklinksForTarget(notes, activeDoc.title, activeDoc.id, crossLinks);
    const seen = new Set(base.map((m) => m.noteId));
    const extras: BacklinkMatch[] = [];
    for (const link of crossLinks) {
      const otherId =
        link.toId === activeDoc.id
          ? link.fromId
          : link.fromId === activeDoc.id
          ? link.toId
          : null;
      if (!otherId || seen.has(otherId)) continue;
      const otherNote = notes.find((n) => n.id === otherId);
      if (otherNote) {
        extras.push({
          noteId: otherNote.id,
          noteTitle: otherNote.title,
          noteType: otherNote.type,
          snippet: link.relation || 'Conexão intermodular',
          matchKind: 'crosslink',
        });
        seen.add(otherId);
      }
    }
    return [...base, ...extras];
  }, [activeDoc, notes, crossLinks]);

  const sortedFolders = useMemo(
    () => [...folders].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pt-BR')),
    [folders]
  );

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of sortedFolders) map.set(f.id, f.name);
    return map;
  }, [sortedFolders]);

  const validFolderIds = useMemo(() => new Set(sortedFolders.map((f) => f.id)), [sortedFolders]);

  const submitFolder = () => {
    const name = folderDraft.trim();
    if (name) {
      const parentId = creatingFolderParent ?? null;
      onCreateFolder(name, parentId);
      if (parentId) setExpanded((p) => ({ ...p, [parentId]: true }));
    }
    setFolderDraft('');
    setCreatingFolderParent(undefined);
  };

  const handleInsertCodexMention = (item: CodexEntryItem) => {
    const token = item.wikiLinkLabel ? `[[${item.wikiLinkLabel}]]` : item.summary;
    if (activeDoc && viewMode === 'editor') {
      const currentBlocks: NoteBlock[] =
        activeDoc.blocks.length > 0
          ? [...activeDoc.blocks]
          : [{ id: `blk_${activeDoc.id}`, type: 'paragraph', content: '', indent: 0 }];
      const lastIdx = currentBlocks.length - 1;
      const last = currentBlocks[lastIdx];
      const sep = last.content.trim().length > 0 ? ' ' : '';
      currentBlocks[lastIdx] = {
        ...last,
        content: `${last.content}${sep}${token}`,
      };
      onUpdateNote(activeDoc.id, { blocks: currentBlocks });
      onNotify(`"${token}" inserido no documento.`);
      return;
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(token);
      onNotify(`"${token}" copiado para a área de transferência.`);
    }
  };

  const handleOpenCodexItem = (item: CodexEntryItem) => {
    if (item.kind === 'quicknote') {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(item.summary);
        onNotify('Texto da ideia copiado.');
      }
      return;
    }
    if (onNavigateTarget) {
      onNavigateTarget(item.kind, item.id);
    }
  };

  const renderFolderTree = (parentId: string | null, depth: number) => {
    const children = getFolderChildren(sortedFolders, parentId);
    return children.map((folder) => {
      const isOpen = expanded[folder.id] ?? true;
      const folderDocs = filteredDocs.filter((d) => d.folderId === folder.id);
      const subFolders = getFolderChildren(sortedFolders, folder.id);
      const isSelectedFolder = selectedFolderId === folder.id;

      return (
        <div key={folder.id}>
          <div
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className={`group flex items-center gap-1 pr-1.5 py-1 rounded-md text-xs transition-colors ${
              isSelectedFolder
                ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-ink)]'
                : 'text-[var(--cg-ink-muted)] hover:bg-white/[0.04] hover:text-[var(--cg-ink)]'
            }`}
          >
            <button
              type="button"
              onClick={() => setExpanded((p) => ({ ...p, [folder.id]: !isOpen }))}
              className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
              aria-label={isOpen ? 'Recolher pasta' : 'Expandir pasta'}
            >
              {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={() => setSelectedFolderId(isSelectedFolder ? null : folder.id)}
              className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
            >
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color || '#F59E0B' }} />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color || '#F59E0B' }} />
              )}
              <span className="truncate font-medium">{folder.name}</span>
              <span className="ml-auto font-mono text-[10px] tabular-nums opacity-60">{folderDocs.length}</span>
            </button>
            <AccessibleTooltip content="Nova subpasta" side="top">
              <button
                type="button"
                onClick={() => {
                  setCreatingFolderParent(folder.id);
                  setExpanded((p) => ({ ...p, [folder.id]: true }));
                }}
                aria-label="Nova subpasta"
                className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-0.5 hover:text-[var(--cg-accent-text)] cursor-pointer"
              >
                <FolderPlus className="w-3 h-3" />
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Novo documento nesta pasta" side="top">
              <button
                type="button"
                onClick={() => onCreateDocument(folder.id)}
                aria-label="Novo documento nesta pasta"
                className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-0.5 hover:text-[var(--cg-accent-text)] cursor-pointer"
              >
                <FilePlus2 className="w-3 h-3" />
              </button>
            </AccessibleTooltip>
            {confirmDeleteId === `fld:${folder.id}` ? (
              <AccessibleTooltip content="Confirmar exclusão da pasta" side="top">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteFolder(folder.id);
                    setConfirmDeleteId(null);
                  }}
                  aria-label="Confirmar exclusão da pasta"
                  className="p-0.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                </button>
              </AccessibleTooltip>
            ) : (
              <AccessibleTooltip content="Excluir pasta" side="top">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(`fld:${folder.id}`)}
                  aria-label="Excluir pasta"
                  className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-0.5 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </AccessibleTooltip>
            )}
          </div>

          {creatingFolderParent === folder.id && (
            <div style={{ paddingLeft: `${22 + depth * 12}px` }} className="pr-2 py-1">
              <input
                type="text"
                autoFocus
                value={folderDraft}
                onChange={(e) => setFolderDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitFolder();
                  if (e.key === 'Escape') setCreatingFolderParent(undefined);
                }}
                onBlur={submitFolder}
                placeholder="Nome da subpasta..."
                className="w-full px-2 py-1 text-xs rounded bg-[var(--cg-bg)] border border-[var(--cg-accent)] text-[var(--cg-ink)] focus:outline-none"
              />
            </div>
          )}

          {isOpen && (
            <div>
              {subFolders.length > 0 && renderFolderTree(folder.id, depth + 1)}
              {folderDocs.map((doc) => {
                const isActive = activeDoc?.id === doc.id;
                const words = countNoteWords(doc);
                return (
                  <div
                    key={doc.id}
                    style={{ paddingLeft: `${22 + depth * 12}px` }}
                    className={`group flex items-center gap-1.5 pr-1.5 py-1 rounded-md text-xs transition-colors ${
                      isActive
                        ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                        : 'text-[var(--cg-ink-muted)] hover:bg-white/[0.03] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNote(doc.id);
                        setViewMode('editor');
                        setMobileDrawerOpen(false);
                      }}
                      className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      <span className="truncate">{doc.title || 'Sem título'}</span>
                    </button>
                    {words > 0 && (
                      <span className="font-mono text-[10px] tabular-nums opacity-55 shrink-0">
                        {words}
                      </span>
                    )}
                    {confirmDeleteId === doc.id ? (
                      <AccessibleTooltip content="Confirmar exclusão do documento" side="top">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteNote(doc.id);
                            setConfirmDeleteId(null);
                          }}
                          aria-label="Confirmar exclusão do documento"
                          className="p-0.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                    ) : (
                      <AccessibleTooltip content="Excluir documento" side="top">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          aria-label="Excluir documento"
                          className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-0.5 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    });
  };

  const rootDocs = filteredDocs.filter((d) => !d.folderId || !validFolderIds.has(d.folderId));

  const codexPanelBody = (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-3 border-b border-[var(--cg-border)] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--cg-ink)] truncate">
              Codex do Universo
            </span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)]">
              {filteredCodexItems.length}
            </span>
          </div>
          <AccessibleTooltip content="Fechar Codex" side="left">
            <button
              type="button"
              onClick={() => setCodexOpen(false)}
              aria-label="Fechar painel Codex"
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)]" />
          <input
            type="text"
            value={codexQuery}
            onChange={(e) => setCodexQuery(e.target.value)}
            placeholder="Consultar Bíblia, elenco, fatos..."
            aria-label="Buscar no Codex"
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto odira-scroll pb-0.5">
          {CODEX_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setCodexKind(f.id)}
              className={`px-2 py-1 rounded-lg text-[10px] font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                codexKind === f.id
                  ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border-[var(--wb-accent-ring)]'
                  : 'bg-transparent border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto odira-scroll p-2.5 space-y-2 pb-20">
        {filteredCodexItems.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-[var(--cg-ink-muted)]">
            Nenhum item encontrado no Codex.
          </div>
        ) : (
          filteredCodexItems.map((item) => (
            <div
              key={`${item.kind}:${item.id}`}
              className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80 hover:border-[var(--wb-accent-ring)] transition-colors space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-[0.08em] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]">
                    {item.badge}
                  </span>
                  <div className="mt-1 text-xs font-semibold text-[var(--cg-ink)] truncate">
                    {item.title}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <AccessibleTooltip
                    content={
                      item.wikiLinkLabel
                        ? `Inserir [[${item.wikiLinkLabel}]] no texto`
                        : 'Inserir trecho no texto'
                    }
                    side="top"
                  >
                    <button
                      type="button"
                      onClick={() => handleInsertCodexMention(item)}
                      aria-label={`Inserir referência de ${item.title}`}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--wb-accent-soft)] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                  {item.kind !== 'quicknote' && onNavigateTarget && (
                    <AccessibleTooltip content={`Abrir ${item.title}`} side="top">
                      <button
                        type="button"
                        onClick={() => handleOpenCodexItem(item)}
                        aria-label={`Abrir ${item.title}`}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06] cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  )}
                </div>
              </div>
              {item.summary && (
                <p className="text-[11px] text-[var(--cg-ink-muted)] line-clamp-2 leading-relaxed">
                  {item.summary}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="relative flex h-full min-h-0 bg-transparent">
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left folder & document tree (hidden cleanly in Focus Mode) */}
      {!focusMode && (
        <aside
          className={`fixed inset-y-0 left-0 z-40 md:static shrink-0 border-r border-[var(--cg-border)] bg-[var(--cg-sidebar)] flex flex-col min-h-0 transition-all duration-200 ${
            mobileDrawerOpen ? 'translate-x-0 w-64 shadow-2xl' : '-translate-x-full md:translate-x-0'
          } ${sidebarCollapsed ? 'md:w-11' : 'md:w-64'}`}
        >
          {sidebarCollapsed ? (
            <div className="hidden md:flex flex-col items-center py-2.5 gap-2">
              <AccessibleTooltip content="Expandir painel de documentos" side="right">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(false)}
                  aria-label="Expandir painel de documentos"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06] cursor-pointer"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
            </div>
          ) : null}
          <div className={`p-3 border-b border-[var(--cg-border)] space-y-2 ${sidebarCollapsed ? 'md:hidden' : ''}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-[var(--cg-ink)]">Manuscrito</span>
              <div className="flex items-center gap-1">
                <AccessibleTooltip content="Nova pasta / subpasta" side="bottom">
                  <button
                    type="button"
                    onClick={() => setCreatingFolderParent(selectedFolderId)}
                    aria-label="Nova pasta ou subpasta"
                    className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.05] cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Novo documento" side="bottom">
                  <button
                    type="button"
                    onClick={() => onCreateDocument(selectedFolderId)}
                    aria-label="Novo documento"
                    className="w-7 h-7 inline-flex items-center justify-center rounded-md bg-[var(--cg-accent)] text-[var(--accent-contrast)] hover:bg-[var(--cg-accent-hover)] cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Recolher barra" side="bottom">
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(true)}
                    aria-label="Recolher barra de documentos"
                    className="hidden md:inline-flex w-7 h-7 items-center justify-center rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.05] cursor-pointer"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Fechar painel" side="left">
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Fechar painel de documentos"
                    className="md:hidden w-8 h-8 inline-flex items-center justify-center rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </AccessibleTooltip>
              </div>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar capítulos e cenas..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
            </div>
          </div>

          <div className={`flex-1 overflow-y-auto odira-scroll p-2 space-y-0.5 ${sidebarCollapsed ? 'md:hidden' : ''}`}>
            {creatingFolderParent === null && (
              <div className="px-1 py-1">
                <input
                  type="text"
                  autoFocus
                  value={folderDraft}
                  onChange={(e) => setFolderDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitFolder();
                    if (e.key === 'Escape') setCreatingFolderParent(undefined);
                  }}
                  onBlur={submitFolder}
                  placeholder="Nome da pasta..."
                  className="w-full px-2 py-1 text-xs rounded bg-[var(--cg-bg)] border border-[var(--cg-accent)] text-[var(--cg-ink)] focus:outline-none"
                />
              </div>
            )}

            {renderFolderTree(null, 0)}

            {rootDocs.length > 0 && (
              <div className="pt-1 space-y-0.5">
                {sortedFolders.length > 0 && (
                  <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-[var(--cg-ink-muted)] opacity-70">
                    Raiz
                  </div>
                )}
                {rootDocs.map((doc) => {
                  const isActive = activeDoc?.id === doc.id;
                  const words = countNoteWords(doc);
                  return (
                    <div
                      key={doc.id}
                      className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs transition-colors ${
                        isActive
                          ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                          : 'text-[var(--cg-ink-muted)] hover:bg-white/[0.03] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectNote(doc.id);
                          setViewMode('editor');
                          setMobileDrawerOpen(false);
                        }}
                        className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        <span className="truncate">{doc.title || 'Sem título'}</span>
                      </button>
                      {words > 0 && (
                        <span className="font-mono text-[10px] tabular-nums opacity-55 shrink-0">
                          {words}
                        </span>
                      )}
                      {confirmDeleteId === doc.id ? (
                        <AccessibleTooltip content="Confirmar exclusão do documento" side="top">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteNote(doc.id);
                              setConfirmDeleteId(null);
                            }}
                            aria-label="Confirmar exclusão do documento"
                            className="p-0.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                      ) : (
                        <AccessibleTooltip content="Excluir documento" side="top">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(doc.id)}
                            aria-label="Excluir documento"
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-0.5 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {docs.length === 0 && sortedFolders.length === 0 && (
              <div className="px-3 py-8 text-center text-xs text-[var(--cg-ink-muted)] space-y-2">
                <p>Nenhum documento em prosa ainda.</p>
                <button
                  type="button"
                  onClick={() => onCreateDocument(null)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--cg-accent)] text-[var(--accent-contrast)] text-xs font-medium cursor-pointer"
                >
                  Criar primeiro documento
                </button>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Main Manuscript Stage */}
      <div className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
        {/* Compact single-line 44px studio bar */}
        <div className="h-11 px-3 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {!focusMode && (
              <AccessibleTooltip content="Abrir árvore de documentos" side="bottom">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  aria-label="Abrir árvore de documentos"
                  className="md:hidden w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] shrink-0 cursor-pointer"
                >
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            )}

            {viewMode === 'editor' && activeDoc && sortedFolders.length > 0 && !focusMode ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <Folder className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] shrink-0" />
                <select
                  aria-label="Pasta do documento"
                  value={activeDoc.folderId && validFolderIds.has(activeDoc.folderId) ? activeDoc.folderId : ''}
                  onChange={(e) =>
                    onUpdateNote(activeDoc.id, { folderId: e.target.value || undefined })
                  }
                  className="bg-transparent text-xs text-[var(--cg-ink)] focus:outline-none cursor-pointer truncate max-w-[150px]"
                >
                  <option value="" className="bg-[var(--bg-surface)]">Sem pasta (Raiz)</option>
                  {sortedFolders.map((f) => (
                    <option key={f.id} value={f.id} className="bg-[var(--bg-surface)]">
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="text-xs font-medium text-[var(--cg-ink-muted)] truncate">
                {viewMode === 'corkboard'
                  ? `Quadro de Cenas · ${corkboardDocs.length}`
                  : activeDoc?.title || 'Manuscrito'}
              </span>
            )}

            {activeDoc && viewMode === 'editor' && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                <span>{activeDocWords.toLocaleString('pt-BR')} palavras</span>
                <span className="opacity-40">·</span>
                <span>~{activeReadingMins} min</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Segmented View Toggle: Editor / Corkboard */}
            <div
              role="tablist"
              aria-label="Modo do manuscrito"
              className="flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)]"
            >
              <AccessibleTooltip content="Editor de Prosa" side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'editor'}
                  aria-label="Editor de Prosa"
                  onClick={() => setViewMode('editor')}
                  className={`w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    viewMode === 'editor'
                      ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Quadro de Cenas (Corkboard)" side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'corkboard'}
                  aria-label="Quadro de Cenas"
                  onClick={() => setViewMode('corkboard')}
                  className={`w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    viewMode === 'corkboard'
                      ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>

            {!focusMode && (
              <AccessibleTooltip
                content={codexOpen ? 'Ocultar Codex do Universo' : 'Abrir Codex do Universo ao lado'}
                side="bottom"
              >
                <button
                  type="button"
                  onClick={() => setCodexOpen((v) => !v)}
                  aria-label="Alternar painel Codex do Universo"
                  aria-pressed={codexOpen}
                  className={`h-8 px-2 inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    codexOpen
                      ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)]'
                      : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline font-mono text-[10px] tabular-nums">
                    {allCodexItems.length}
                  </span>
                </button>
              </AccessibleTooltip>
            )}

            <AccessibleTooltip
              content={focusMode ? 'Sair do Modo Foco' : 'Modo Foco / Composição'}
              side="bottom"
            >
              <button
                type="button"
                onClick={() => {
                  setFocusMode((v) => {
                    const next = !v;
                    if (next) setCodexOpen(false);
                    return next;
                  });
                }}
                aria-label={focusMode ? 'Sair do Modo Foco' : 'Ativar Modo Foco'}
                aria-pressed={focusMode}
                className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  focusMode
                    ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)]'
                    : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04]'
                }`}
              >
                {focusMode ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            </AccessibleTooltip>
          </div>
        </div>

        {/* Corkboard OR Prose Editor */}
        {viewMode === 'corkboard' ? (
          <div className="flex-1 overflow-y-auto odira-scroll p-4 sm:p-6 pb-24">
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto odira-scroll">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      statusFilter === 'all'
                        ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border-[var(--wb-accent-ring)]'
                        : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    Todos ({filteredDocs.length})
                  </button>
                  {EDITORIAL_STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStatusFilter(opt.value)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        statusFilter === opt.value
                          ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border-[var(--wb-accent-ring)]'
                          : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onCreateDocument(selectedFolderId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cg-accent)] text-[var(--accent-contrast)] text-xs font-semibold hover:brightness-110 transition cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Nova cena</span>
                </button>
              </div>

              {corkboardDocs.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--cg-ink-muted)]">
                  Nenhum documento corresponde a este filtro.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {corkboardDocs.map((doc) => {
                    const words = countNoteWords(doc);
                    const readMins = Math.max(1, Math.ceil(words / 220));
                    const folderLabel = doc.folderId ? folderNameById.get(doc.folderId) : null;
                    const statusMeta =
                      EDITORIAL_STATUS_OPTIONS.find((s) => s.value === doc.properties.status) ||
                      EDITORIAL_STATUS_OPTIONS[0];
                    return (
                      <article
                        key={doc.id}
                        className="rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/90 hover:border-[var(--wb-accent-ring)] p-3.5 flex flex-col gap-2.5 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            {folderLabel && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-[var(--cg-ink-muted)] mb-0.5">
                                <Folder className="w-3 h-3 opacity-70" />
                                <span className="truncate">{folderLabel}</span>
                              </span>
                            )}
                            <h3 className="font-editorial text-sm font-semibold text-[var(--cg-ink)] truncate">
                              {doc.title || 'Sem título'}
                            </h3>
                          </div>
                          <select
                            aria-label={`Estado editorial de ${doc.title || 'documento'}`}
                            value={doc.properties.status}
                            onChange={(e) =>
                              onUpdateNote(doc.id, {
                                properties: {
                                  ...doc.properties,
                                  status: e.target.value as EditorialStatus,
                                },
                              })
                            }
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer focus:outline-none ${statusMeta.badgeClass}`}
                          >
                            {EDITORIAL_STATUS_OPTIONS.map((opt) => (
                              <option
                                key={opt.value}
                                value={opt.value}
                                className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
                              >
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <textarea
                          value={doc.summary}
                          onChange={(e) => onUpdateNote(doc.id, { summary: e.target.value })}
                          placeholder="Sinopse ou objetivo desta cena..."
                          rows={3}
                          aria-label={`Resumo da cena ${doc.title || 'documento'}`}
                          className="w-full resize-none rounded-xl bg-[var(--cg-bg)]/80 border border-[var(--cg-border)] px-2.5 py-2 text-xs text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/70 focus:outline-none focus:border-[var(--cg-accent)] leading-relaxed"
                        />

                        <div className="mt-auto pt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--cg-ink-muted)]">
                          <span className="font-mono tabular-nums">
                            {words.toLocaleString('pt-BR')} palavras · ~{readMins}m
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectNote(doc.id);
                              setViewMode('editor');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)] text-[11px] font-semibold hover:brightness-110 transition cursor-pointer"
                          >
                            <span>Abrir</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : activeDoc ? (
          <>
            <div className="flex-1 min-h-0 flex flex-col">
              <WordCraftEditor
                noteId={activeDoc.id}
                title={activeDoc.title}
                subtitle={activeDoc.summary}
                blocks={
                  activeDoc.blocks.length > 0
                    ? activeDoc.blocks
                    : [{ id: `blk_${activeDoc.id}`, type: 'paragraph', content: '', indent: 0 }]
                }
                comments={activeDoc.docComments || []}
                onChangeTitle={(nextTitle) => onUpdateNote(activeDoc.id, { title: nextTitle })}
                onChangeBlocks={(nextBlocks: NoteBlock[]) =>
                  onUpdateNote(activeDoc.id, { blocks: nextBlocks })
                }
                onChangeComments={(nextComments: DocComment[]) =>
                  onUpdateNote(activeDoc.id, { docComments: nextComments })
                }
                onExportMd={() => onExportNoteMd(activeDoc.id)}
                onOpenCompiler={() => setCompilerOpen(true)}
                onNotify={onNotify}
                wikiAssets={wikiAssets}
                onFocusModeChange={setFocusMode}
              />
            </div>

            {/* Obsidian-style Backlinks Footer Panel */}
            {!focusMode && (
              <div className="border-t border-[var(--cg-border)] bg-[var(--cg-surface)] shrink-0">
                <button
                  type="button"
                  onClick={() => setBacklinksOpen((v) => !v)}
                  aria-expanded={backlinksOpen}
                  className="w-full px-4 py-1.5 flex items-center justify-between text-xs hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[var(--cg-ink)]">
                    {backlinksOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--cg-ink-muted)]" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--cg-ink-muted)]" />
                    )}
                    <Link2 className="w-3.5 h-3.5 text-[var(--cg-accent-text)]" />
                    <span>Backlinks</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] font-mono text-[10px] tabular-nums text-[var(--cg-ink-muted)]">
                      {backlinks.length}
                    </span>
                  </span>
                  <span className="text-[11px] text-[var(--cg-ink-muted)]">
                    {backlinks.length === 0
                      ? 'Nenhuma menção recebida'
                      : backlinksOpen
                      ? 'Ocultar menções'
                      : 'Ver notas que citam este documento'}
                  </span>
                </button>

                {backlinksOpen && (
                  <div className="max-h-48 overflow-y-auto px-4 pb-3 pt-1 border-t border-[var(--cg-border)]/60">
                    {backlinks.length === 0 ? (
                      <p className="text-xs text-[var(--cg-ink-muted)] py-2">
                        Nenhuma outra nota faz referência a{' '}
                        <span className="font-mono text-[var(--cg-ink)]">
                          [[{activeDoc.title || 'Sem título'}]]
                        </span>{' '}
                        ainda.
                      </p>
                    ) : (
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1.5">
                        {backlinks.map((match) => (
                          <button
                            key={`${match.noteId}_${match.matchKind}`}
                            type="button"
                            onClick={() => onSelectNote(match.noteId)}
                            className="group text-left p-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] hover:border-[var(--cg-accent)] transition-colors space-y-1 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-[var(--cg-ink)] group-hover:text-[var(--cg-accent-text)] truncate">
                                {match.noteTitle || 'Sem título'}
                              </span>
                              <span className="inline-flex items-center gap-1 shrink-0">
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)]">
                                  {match.matchKind === 'wikilink'
                                    ? '[[Link]]'
                                    : match.matchKind === 'crosslink'
                                    ? 'Módulo'
                                    : 'Menção'}
                                </span>
                                <ArrowUpRight className="w-3 h-3 text-[var(--cg-ink-muted)] group-hover:text-[var(--cg-accent-text)]" />
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--cg-ink-muted)] line-clamp-2 leading-relaxed">
                              {match.snippet}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-5 text-center space-y-2.5">
            <FileText className="w-8 h-8 text-[var(--cg-ink-muted)] opacity-40" />
            <div className="text-sm font-medium text-[var(--cg-ink)]">Manuscrito</div>
            <AccessibleTooltip
              content="Escreva capítulos, contos e registros em prosa organizados em pastas e subpastas."
              side="bottom"
            >
              <button
                type="button"
                onClick={() => onCreateDocument(null)}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-[var(--accent-contrast)] text-xs font-medium cursor-pointer"
              >
                + Novo documento
              </button>
            </AccessibleTooltip>
          </div>
        )}
      </div>

      {/* Right Codex Split-Drawer (side panel on md+, overlay sheet on mobile) */}
      {codexOpen && !focusMode && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/50 md:hidden"
            onClick={() => setCodexOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 right-0 z-40 w-[86vw] max-w-xs md:static md:w-72 shrink-0 border-l border-[var(--cg-border)] bg-[var(--cg-sidebar)] shadow-2xl md:shadow-none min-h-0">
            {codexPanelBody}
          </aside>
        </>
      )}

      <DocumentsCompilerModal
        open={compilerOpen}
        docs={docs}
        defaultTitle={activeDoc?.title || 'Obra Compilada'}
        onClose={() => setCompilerOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
