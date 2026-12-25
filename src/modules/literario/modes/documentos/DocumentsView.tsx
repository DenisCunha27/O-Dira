import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Link2,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CrossModuleLink,
  DocComment,
  GalleryMediaItem,
  LibraryBook,
  NoteBlock,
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
  galleryItems?: GalleryMediaItem[];
  books?: LibraryBook[];
  crossLinks?: CrossModuleLink[];
}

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
  galleryItems = [],
  books = [],
  crossLinks = [],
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
  const [compilerOpen, setCompilerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const countDocWords = (doc: VaultNote): number => {
    const raw = doc.blocks
      .map((b) => b.content || '')
      .join(' ')
      .replace(/<[^>]+>/g, ' ')
      .trim();
    return raw ? raw.split(/\s+/).length : 0;
  };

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

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeNoteId) || docs[0] || null,
    [docs, activeNoteId]
  );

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
              className="p-0.5 opacity-70 hover:opacity-100"
              aria-label={isOpen ? 'Recolher pasta' : 'Expandir pasta'}
            >
              {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={() => setSelectedFolderId(isSelectedFolder ? null : folder.id)}
              className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
            >
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color || '#F59E0B' }} />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color || '#F59E0B' }} />
              )}
              <span className="truncate font-medium">{folder.name}</span>
              <span className="ml-auto font-mono text-[10px] opacity-60">{folderDocs.length}</span>
            </button>
            <AccessibleTooltip content="Nova subpasta" side="top">
              <button
                type="button"
                onClick={() => {
                  setCreatingFolderParent(folder.id);
                  setExpanded((p) => ({ ...p, [folder.id]: true }));
                }}
                aria-label="Nova subpasta"
                className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-0.5 hover:text-[var(--cg-accent-text)]"
              >
                <FolderPlus className="w-3 h-3" />
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Novo documento nesta pasta" side="top">
              <button
                type="button"
                onClick={() => onCreateDocument(folder.id)}
                aria-label="Novo documento nesta pasta"
                className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-0.5 hover:text-[var(--cg-accent-text)]"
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
                const words = countDocWords(doc);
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

  return (
    <div className="relative flex h-full min-h-0 bg-transparent">
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left folder & document tree (collapsible desktop rail + mobile drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 md:static shrink-0 border-r border-[var(--cg-border)] bg-[var(--cg-sidebar)] flex flex-col min-h-0 transition-all duration-200 ${
          mobileDrawerOpen ? 'translate-x-0 w-64 shadow-2xl' : '-translate-x-full md:translate-x-0'
        } ${sidebarCollapsed ? 'md:w-11' : 'md:w-64'} ${
          focusMode ? 'opacity-20 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'
        }`}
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
            <span className="text-xs font-semibold text-[var(--cg-ink)]">Documentos</span>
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
              placeholder="Filtrar documentos..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
            />
          </div>
        </div>

        <div className={`flex-1 overflow-y-auto p-2 space-y-0.5 ${sidebarCollapsed ? 'md:hidden' : ''}`}>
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
                const words = countDocWords(doc);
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
                className="px-3 py-1.5 rounded-lg bg-[var(--cg-accent)] text-white text-xs font-medium"
              >
                Criar primeiro documento
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Google Docs-like prose editor */}
      <div className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
        <div className="md:hidden px-3 h-11 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs font-medium text-[var(--cg-ink)]"
          >
            <PanelLeftOpen className="w-3.5 h-3.5" />
            <span>Documentos</span>
          </button>
          <span className="text-xs text-[var(--cg-ink-muted)] truncate">
            {activeDoc?.title || 'Sem documento'}
          </span>
        </div>
        {activeDoc ? (
          <>
            {sortedFolders.length > 0 && (
              <div
                className={`px-4 py-1.5 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between text-xs text-[var(--cg-ink-muted)] transition-opacity duration-200 ${
                  focusMode ? 'opacity-25 hover:opacity-100' : 'opacity-100'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Folder className="w-3.5 h-3.5 opacity-70" />
                  <select
                    aria-label="Pasta do documento"
                    value={activeDoc.folderId && validFolderIds.has(activeDoc.folderId) ? activeDoc.folderId : ''}
                    onChange={(e) =>
                      onUpdateNote(activeDoc.id, { folderId: e.target.value || undefined })
                    }
                    className="bg-transparent text-xs text-[var(--cg-ink)] focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#161B22]">Sem pasta (Raiz)</option>
                    {sortedFolders.map((f) => (
                      <option key={f.id} value={f.id} className="bg-[#161B22]">
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="text-[11px] opacity-70">Prosa · Modo Documento</span>
              </div>
            )}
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
            <div
              className={`border-t border-[var(--cg-border)] bg-[var(--cg-surface)] shrink-0 transition-opacity duration-200 ${
                focusMode ? 'opacity-25 hover:opacity-100' : 'opacity-100'
              }`}
            >
              <button
                type="button"
                onClick={() => setBacklinksOpen((v) => !v)}
                aria-expanded={backlinksOpen}
                className="w-full px-4 py-1.5 flex items-center justify-between text-xs hover:bg-white/[0.03] transition-colors"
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
                          className="group text-left p-2.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] hover:border-[var(--cg-accent)] transition-colors space-y-1"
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
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-5 text-center space-y-2.5">
            <FileText className="w-8 h-8 text-[var(--cg-ink-muted)] opacity-40" />
            <div className="text-sm font-medium text-[var(--cg-ink)]">
              Documentos
            </div>
            <AccessibleTooltip
              content="Escreva capítulos, contos e registros em prosa organizados em pastas e subpastas."
              side="bottom"
            >
              <button
                type="button"
                onClick={() => onCreateDocument(null)}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white text-xs font-medium"
              >
                + Novo documento
              </button>
            </AccessibleTooltip>
          </div>
        )}
      </div>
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
