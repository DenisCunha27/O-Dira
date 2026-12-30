import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BookText,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FolderPlus,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
} from 'lucide-react';
import type {
  TimelineEra,
  TimelineEvent,
  UniverseCustomCategory,
  VaultNote,
  VisualBoardData,
  WorldEntity,
  WorldMap,
} from '../../../../core/types/vault';
import {
  collectUnifiedBacklinks,
  createEntityByType,
  createEntityFromTemplate,
  GENRE_TEMPLATES,
  getAllCategories,
  getCategoryMeta,
  type UnifiedBacklink,
  type WorldGenreId,
} from '../../../../core/entities/entityRegistry';
import { generateId } from '../../../../shared/utils/vaultLogic';
import {
  AccessibleTooltip,
  Button,
  IconButton,
  Input,
  Modal,
  SearchInput,
} from '../../../../components/ui';
import { EntityCard, EntityDossierView, EntityForm } from '../../../../components/domain';
import { EntityCategoryIcon } from '../../../../components/domain/EntityCard';
import { WbEmptyState } from './WorldBuildingPrimitives';

export interface ModularWorldBiblePanelProps {
  universeId: string;
  entities: WorldEntity[];
  customCategories?: UniverseCustomCategory[];
  notes: VaultNote[];
  eras: TimelineEra[];
  events: TimelineEvent[];
  maps: WorldMap[];
  visualBoard?: VisualBoardData;
  selectedEntityId?: string | null;
  onSelectEntityId?: (id: string | null) => void;
  onSaveEntity: (entity: WorldEntity) => void;
  onDeleteEntity: (entityId: string) => void;
  onAddCustomCategory: (category: UniverseCustomCategory) => void;
  onNavigateBacklink: (link: UnifiedBacklink) => void;
  onOpenCharacter?: (characterId: string) => void;
  onOpenExport?: () => void;
  onNotify?: (msg: string) => void;
}

const GENRE_FILTERS: Array<{ id: WorldGenreId; label: string }> = [
  { id: 'fantasia', label: 'Fantasia' },
  { id: 'scifi', label: 'Ficção Científica' },
  { id: 'contemporaneo', label: 'Contemporâneo' },
  { id: 'misterio', label: 'Mistério' },
];

export function ModularWorldBiblePanel({
  universeId,
  entities,
  customCategories = [],
  notes,
  eras,
  events,
  maps,
  visualBoard,
  selectedEntityId,
  onSelectEntityId,
  onSaveEntity,
  onDeleteEntity,
  onAddCustomCategory,
  onNavigateBacklink,
  onOpenCharacter,
  onOpenExport,
  onNotify,
}: ModularWorldBiblePanelProps) {
  const bibleEntities = useMemo(
    () => entities.filter((e) => e.type !== 'personagem'),
    [entities]
  );
  const [internalId, setInternalId] = useState<string | null>(bibleEntities[0]?.id || null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'editor' | 'dossier' | 'gallery' | 'book'>('editor');
  const [bookPageIndex, setBookPageIndex] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [selectedGenre, setSelectedGenre] = useState<WorldGenreId>('fantasia');
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatColor, setNewCatColor] = useState('#C084FC');

  const categories = useMemo(
    () => getAllCategories(customCategories).filter((c) => c.id !== 'personagem'),
    [customCategories]
  );

  const activeId = selectedEntityId ?? internalId;
  const setActiveId = (id: string | null) => {
    setInternalId(id);
    onSelectEntityId?.(id);
  };

  const handleSelectLinkedEntity = (id: string) => {
    const target = entities.find((e) => e.id === id);
    if (target?.type === 'personagem') {
      onOpenCharacter?.(id);
      return;
    }
    setActiveId(id);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bibleEntities.filter((e) => {
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.aliases.some((a) => a.toLowerCase().includes(q)) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [bibleEntities, query, typeFilter]);

  const bookSortedEntities = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const catA = getCategoryMeta(a.type, customCategories).label;
      const catB = getCategoryMeta(b.type, customCategories).label;
      const byCat = catA.localeCompare(catB, 'pt-BR');
      if (byCat !== 0) return byCat;
      return (a.name || '').localeCompare(b.name || '', 'pt-BR');
    });
  }, [filtered, customCategories]);

  const safeBookPageIndex =
    bookSortedEntities.length > 0
      ? Math.max(0, Math.min(bookPageIndex, bookSortedEntities.length - 1))
      : 0;
  const bookCurrentEntity = bookSortedEntities[safeBookPageIndex] || null;
  const bookCurrentBacklinks = useMemo(() => {
    if (!bookCurrentEntity) return [];
    return collectUnifiedBacklinks(bookCurrentEntity, {
      notes,
      events,
      maps,
      entities,
      visualBoard,
    });
  }, [bookCurrentEntity, notes, events, maps, entities, visualBoard]);

  const bookCategoryIndex = useMemo(() => {
    const out: Array<{ type: string; label: string; accent: string; firstIndex: number; count: number }> = [];
    const seen = new Map<string, number>();
    bookSortedEntities.forEach((ent, idx) => {
      const existingIdx = seen.get(ent.type);
      if (existingIdx !== undefined) {
        out[existingIdx].count += 1;
      } else {
        const meta = getCategoryMeta(ent.type, customCategories);
        seen.set(ent.type, out.length);
        out.push({
          type: ent.type,
          label: meta.label,
          accent: meta.accent,
          firstIndex: idx,
          count: 1,
        });
      }
    });
    return out;
  }, [bookSortedEntities, customCategories]);

  useEffect(() => {
    if (viewMode !== 'book' || bookSortedEntities.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        setBookPageIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setBookPageIndex((i) => Math.min(bookSortedEntities.length - 1, i + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, bookSortedEntities.length]);

  const activeEntity = useMemo(
    () => bibleEntities.find((e) => e.id === activeId) || filtered[0] || null,
    [bibleEntities, activeId, filtered]
  );

  const activeBacklinks = useMemo(() => {
    if (!activeEntity) return [];
    return collectUnifiedBacklinks(activeEntity, {
      notes,
      events,
      maps,
      entities,
      visualBoard,
    });
  }, [activeEntity, notes, events, maps, entities, visualBoard]);

  const chapters = useMemo(
    () => notes.filter((n) => n.type !== 'personagem' && n.noteStyle !== 'livre'),
    [notes]
  );

  const handleCreateBlank = (type = typeFilter === 'all' ? 'local' : typeFilter) => {
    const safeType = type === 'personagem' ? 'local' : type;
    const created = createEntityByType(universeId, safeType);
    onSaveEntity(created);
    setActiveId(created.id);
    setViewMode('editor');
  };

  const handleCreateCategory = () => {
    const clean = newCatLabel.trim();
    if (!clean) return;
    const id = clean
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    onAddCustomCategory({ id: id || generateId('cat'), label: clean, accent: newCatColor });
    setNewCatLabel('');
    setCategoryModalOpen(false);
    onNotify?.(`Categoria "${clean}" adicionada!`);
  };

  return (
    <div className="wb-studio h-full flex flex-col md:flex-row min-h-0 overflow-hidden bg-transparent">
      {/* Simplified Icon-First Sidebar (collapsible on desktop, zero redundant title) */}
      <aside
        aria-label="Lista de fichas do universo"
        className={`shrink-0 border-b md:border-b-0 md:border-r border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] flex flex-col min-h-0 transition-[width] duration-150 ${
          sidebarCollapsed
            ? 'w-full md:w-12 max-h-12 md:max-h-none'
            : 'w-full md:w-[290px] lg:w-[315px] max-h-[38vh] md:max-h-none'
        }`}
      >
        {sidebarCollapsed ? (
          <div className="flex md:flex-col items-center justify-center gap-1.5 p-2">
            <IconButton
              label="Expandir barra lateral"
              size="sm"
              variant="ghost"
              onClick={() => setSidebarCollapsed(false)}
            >
              <PanelLeftOpen className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </IconButton>
            <IconButton
              label="Nova ficha"
              size="sm"
              variant="primary"
              onClick={() => handleCreateBlank()}
            >
              <Plus className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </IconButton>
          </div>
        ) : (
          <>
            <div className="p-2.5 border-b border-[var(--wb-border-hairline)] space-y-2 shrink-0">
              {/* Compact search + icon-only controls with ARIA tooltips */}
              <div className="flex items-center gap-1">
                <SearchInput
                  uiSize="sm"
                  value={query}
                  onValueChange={setQuery}
                  placeholder="Buscar..."
                  containerClassName="flex-1 min-w-0"
                />
                <IconButton
                  label="Nova categoria"
                  size="sm"
                  variant="ghost"
                  onClick={() => setCategoryModalOpen(true)}
                >
                  <FolderPlus className="w-[15px] h-[15px]" strokeWidth={1.75} />
                </IconButton>
                <IconButton
                  label="Criar de template"
                  size="sm"
                  variant="ghost"
                  onClick={() => setTemplateModalOpen(true)}
                >
                  <Sparkles className="w-[15px] h-[15px]" strokeWidth={1.75} />
                </IconButton>
                <IconButton
                  label={viewMode === 'gallery' ? 'Voltar ao editor' : 'Modo Galeria visual'}
                  size="sm"
                  variant="ghost"
                  active={viewMode === 'gallery'}
                  onClick={() => setViewMode((m) => (m === 'gallery' ? 'editor' : 'gallery'))}
                >
                  <LayoutGrid className="w-[15px] h-[15px]" strokeWidth={1.75} />
                </IconButton>
                <IconButton
                  label={viewMode === 'book' ? 'Voltar ao editor' : 'Modo Livro (Dossiê por categoria)'}
                  size="sm"
                  variant="ghost"
                  active={viewMode === 'book'}
                  onClick={() => {
                    setBookPageIndex(0);
                    setViewMode((m) => (m === 'book' ? 'editor' : 'book'));
                  }}
                >
                  <BookText className="w-[15px] h-[15px]" strokeWidth={1.75} />
                </IconButton>
                {onOpenExport && (
                  <IconButton
                    label="Exportar Bíblia do Mundo"
                    size="sm"
                    variant="ghost"
                    onClick={onOpenExport}
                  >
                    <FileDown className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </IconButton>
                )}
                <IconButton
                  label={typeFilter === 'entidade' ? 'Nova Entidade Cósmica' : 'Nova ficha'}
                  size="sm"
                  variant="primary"
                  onClick={() => handleCreateBlank()}
                >
                  <Plus className="w-[15px] h-[15px]" strokeWidth={1.75} />
                </IconButton>
                <IconButton
                  label="Recolher barra lateral"
                  size="sm"
                  variant="ghost"
                  className="hidden md:inline-flex"
                  onClick={() => setSidebarCollapsed(true)}
                >
                  <PanelLeftClose className="w-[15px] h-[15px]" strokeWidth={1.75} />
                </IconButton>
              </div>

              {/* Icon-first category filter bar with ARIA labels & tabular counts */}
              <div
                role="tablist"
                aria-label="Filtrar por tipo de ficha"
                className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5"
              >
                <AccessibleTooltip content={`Todas (${bibleEntities.length})`} side="bottom">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={typeFilter === 'all'}
                    aria-label={`Todas as fichas (${bibleEntities.length})`}
                    onClick={() => setTypeFilter('all')}
                    className={`h-8 px-2 rounded-lg inline-flex items-center justify-center gap-1 text-[11px] font-mono tabular-nums shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/70 ${
                      typeFilter === 'all'
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] font-semibold'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <LayoutGrid className="w-[15px] h-[15px]" strokeWidth={1.75} aria-hidden="true" />
                    <span>{bibleEntities.length}</span>
                  </button>
                </AccessibleTooltip>

                {categories.map((cat) => {
                  const count = bibleEntities.filter((e) => e.type === cat.id).length;
                  const active = typeFilter === cat.id;
                  return (
                    <AccessibleTooltip
                      key={cat.id}
                      content={`${cat.label}${count > 0 ? ` (${count})` : ''}`}
                      side="bottom"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={`${cat.label} (${count})`}
                        onClick={() => setTypeFilter(cat.id)}
                        style={
                          active
                            ? {
                                backgroundColor: cat.accent,
                                color: '#0B0E14',
                              }
                            : undefined
                        }
                        className={`h-8 min-w-[32px] px-1.5 rounded-lg inline-flex items-center justify-center gap-1 text-[10px] font-mono tabular-nums shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/70 ${
                          active
                            ? 'font-bold shadow-sm'
                            : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span style={!active ? { color: cat.accent } : undefined}>
                          <EntityCategoryIcon type={cat.id} className="w-[15px] h-[15px]" />
                        </span>
                        {count > 0 && <span>{count}</span>}
                      </button>
                    </AccessibleTooltip>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5 odira-scroll">
              {filtered.length === 0 ? (
                <WbEmptyState
                  icon={<BookOpen className="w-6 h-6" />}
                  title="Sem fichas"
                  action={
                    <IconButton
                      label="Criar ficha"
                      size="md"
                      variant="primary"
                      onClick={() => handleCreateBlank()}
                    >
                      <Plus className="w-4 h-4" />
                    </IconButton>
                  }
                />
              ) : (
                filtered.map((ent) => (
                  <EntityCard
                    key={ent.id}
                    entity={ent}
                    customCategories={customCategories}
                    selected={activeEntity?.id === ent.id}
                    compact
                    onClick={() => {
                      setActiveId(ent.id);
                      if (viewMode === 'gallery') setViewMode('editor');
                    }}
                  />
                ))
              )}
            </div>
          </>
        )}
      </aside>

      {/* Main Content: Book Mode, Gallery Grid, Official Dossier Reader, or Modular Editor */}
      <main className="flex-1 min-h-0 overflow-hidden bg-transparent">
        {viewMode === 'book' ? (
          <div className="h-full flex flex-col min-h-0">
            <div className="shrink-0 px-4 py-2 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)]/95 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BookText className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    Livro da Bíblia · Ordem Alfabética por Categoria
                  </span>
                </div>
                {bookSortedEntities.length > 0 && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <IconButton
                      label="Página anterior do livro"
                      size="xs"
                      variant="secondary"
                      disabled={safeBookPageIndex <= 0}
                      onClick={() => setBookPageIndex((i) => Math.max(0, i - 1))}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </IconButton>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] px-1.5">
                      Pág. {safeBookPageIndex + 1} / {bookSortedEntities.length}
                    </span>
                    <IconButton
                      label="Próxima página do livro"
                      size="xs"
                      variant="secondary"
                      disabled={safeBookPageIndex >= bookSortedEntities.length - 1}
                      onClick={() =>
                        setBookPageIndex((i) => Math.min(bookSortedEntities.length - 1, i + 1))
                      }
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </IconButton>
                  </div>
                )}
              </div>
              {bookCategoryIndex.length > 0 && (
                <div
                  role="navigation"
                  aria-label="Índice alfabético de categorias do livro"
                  className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5"
                >
                  {bookCategoryIndex.map((sec) => {
                    const isCurrentCat = bookCurrentEntity?.type === sec.type;
                    return (
                      <button
                        key={sec.type}
                        type="button"
                        onClick={() => setBookPageIndex(sec.firstIndex)}
                        style={
                          isCurrentCat
                            ? { backgroundColor: sec.accent, color: '#0B0E14' }
                            : undefined
                        }
                        className={`h-6 px-2 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                          isCurrentCat
                            ? 'shadow-sm'
                            : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span>{sec.label}</span>
                        <span className="font-mono opacity-75">({sec.count})</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-hidden">
              {bookCurrentEntity ? (
                <EntityDossierView
                  entity={bookCurrentEntity}
                  allEntities={entities}
                  customCategories={customCategories}
                  eras={eras}
                  events={events}
                  chapters={chapters}
                  backlinks={bookCurrentBacklinks}
                  onExitDossier={() => {
                    setActiveId(bookCurrentEntity.id);
                    setViewMode('editor');
                  }}
                  onSelectEntity={(targetId) => {
                    const idx = bookSortedEntities.findIndex((e) => e.id === targetId);
                    if (idx >= 0) {
                      setBookPageIndex(idx);
                    } else {
                      handleSelectLinkedEntity(targetId);
                    }
                  }}
                  onNavigateBacklink={onNavigateBacklink}
                />
              ) : (
                <div className="h-full flex items-center justify-center">
                  <WbEmptyState
                    icon={<BookOpen className="w-7 h-7" />}
                    title="Nenhum verbete no livro"
                    action={
                      <Button variant="primary" size="sm" onClick={() => handleCreateBlank()}>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Criar Ficha</span>
                      </Button>
                    }
                  />
                </div>
              )}
            </div>
          </div>
        ) : viewMode === 'gallery' ? (
          <div className="h-full overflow-y-auto p-4 sm:p-6 odira-scroll">
            {filtered.length === 0 ? (
              <WbEmptyState
                icon={<BookOpen className="w-7 h-7" />}
                title="Nenhuma ficha na galeria"
                action={
                  <Button variant="primary" size="sm" onClick={() => handleCreateBlank()}>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Criar Ficha</span>
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 max-w-6xl mx-auto">
                {filtered.map((ent) => {
                  const cat = getCategoryMeta(ent.type, customCategories);
                  const isCosmic = ent.type === 'entidade';
                  return (
                    <article
                      key={ent.id}
                      onClick={() => {
                        setActiveId(ent.id);
                        setViewMode('dossier');
                      }}
                      className="wb-surface-card rounded-2xl overflow-hidden border border-[var(--wb-border-hairline)] hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer group flex flex-col"
                    >
                      <div
                        className="h-32 relative overflow-hidden flex items-center justify-center"
                        style={{
                          background: isCosmic
                            ? `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${cat.accent} 34%, transparent), var(--bg-app))`
                            : `linear-gradient(135deg, color-mix(in srgb, ${cat.accent} 18%, var(--bg-app)), var(--bg-surface))`,
                          color: cat.accent,
                        }}
                      >
                        {ent.portrait ? (
                          <img
                            src={ent.portrait}
                            alt={ent.name}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                          />
                        ) : (
                          <EntityCategoryIcon type={ent.type} className="w-10 h-10 opacity-75" />
                        )}
                        <div className="absolute inset-0" style={{ background: 'var(--wb-scrim)' }} />
                        <span
                          className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur-md border"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${cat.accent} 22%, rgba(0,0,0,0.45))`,
                            borderColor: `color-mix(in srgb, ${cat.accent} 50%, transparent)`,
                            color: '#FFFFFF',
                          }}
                        >
                          {cat.label}
                        </span>
                      </div>
                      <div className="p-3.5 space-y-1 flex-1">
                        <h3 className="font-editorial text-base font-semibold text-[var(--text-primary)] truncate">
                          {ent.name}
                        </h3>
                        {ent.summary && (
                          <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                            {ent.summary}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeEntity ? (
          viewMode === 'dossier' ? (
            <EntityDossierView
              entity={activeEntity}
              allEntities={entities}
              customCategories={customCategories}
              eras={eras}
              events={events}
              chapters={chapters}
              backlinks={activeBacklinks}
              onExitDossier={() => setViewMode('editor')}
              onSelectEntity={handleSelectLinkedEntity}
              onNavigateBacklink={onNavigateBacklink}
            />
          ) : (
            <div className="h-full overflow-y-auto p-4 sm:p-6 odira-scroll">
              <div className="max-w-4xl mx-auto">
                <EntityForm
                  entity={activeEntity}
                  allEntities={entities}
                  customCategories={customCategories}
                  excludedTypes={['personagem']}
                  eras={eras}
                  events={events}
                  chapters={chapters}
                  backlinks={activeBacklinks}
                  onChange={onSaveEntity}
                  onOpenDossier={() => setViewMode('dossier')}
                  onDelete={(id) => {
                    onDeleteEntity(id);
                    setActiveId(null);
                    onNotify?.('Ficha removida.');
                  }}
                  onNavigateBacklink={onNavigateBacklink}
                  onSelectEntity={handleSelectLinkedEntity}
                  onNotify={onNotify}
                />
              </div>
            </div>
          )
        ) : (
          <div className="h-full flex items-center justify-center">
            <WbEmptyState
              icon={<BookOpen className="w-7 h-7" />}
              title="Crie sua primeira ficha"
              action={
                <Button variant="primary" size="sm" onClick={() => handleCreateBlank()}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Ficha</span>
                </Button>
              }
            />
          </div>
        )}
      </main>

      {/* Genre Templates Modal */}
      <Modal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title="Templates por Gênero"
        subtitle="Inclui Deuses / Entidades Cósmicas, Personagens, Facções e Sistemas"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {GENRE_FILTERS.map((g) => (
              <Button
                key={g.id}
                size="xs"
                variant={selectedGenre === g.id ? 'primary' : 'secondary'}
                onClick={() => setSelectedGenre(g.id)}
              >
                {g.label}
              </Button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            {GENRE_TEMPLATES.filter((t) => t.genre === selectedGenre && t.type !== 'personagem').map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  const created = createEntityFromTemplate(universeId, tpl);
                  onSaveEntity(created);
                  setActiveId(created.id);
                  setViewMode('editor');
                  setTemplateModalOpen(false);
                  onNotify?.(`Ficha criada a partir de "${tpl.label}"!`);
                }}
                className="wb-surface-card p-3 rounded-xl border border-[var(--wb-border-hairline)] hover:border-[var(--wb-accent-ring)] text-left space-y-1 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <EntityCategoryIcon type={tpl.type} className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{tpl.label}</span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">{tpl.summary}</p>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Custom Category Modal */}
      <Modal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        title="Nova Categoria"
        maxWidthClass="max-w-sm"
        footer={
          <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setCategoryModalOpen(false)}>
              Cancelar
            </Button>
            <Button size="sm" variant="primary" onClick={handleCreateCategory}>
              Criar
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--text-secondary)]">Nome da categoria</span>
            <Input
              value={newCatLabel}
              onChange={(e) => setNewCatLabel(e.target.value)}
              placeholder="Ex.: Naves, Guildas, Feitiços..."
            />
          </label>
          <label className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Cor de destaque</span>
            <input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="w-8 h-8 rounded bg-transparent cursor-pointer"
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
