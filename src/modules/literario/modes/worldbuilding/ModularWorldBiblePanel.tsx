import { useMemo, useState } from 'react';
import { BookOpen, FolderPlus, Plus, Sparkles } from 'lucide-react';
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
  createEntityFromTemplate,
  GENRE_TEMPLATES,
  getAllCategories,
  type UnifiedBacklink,
  type WorldGenreId,
} from '../../../../core/entities/entityRegistry';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { Button, EmptyState, Input, Modal, SearchInput } from '../../../../components/ui';
import { EntityCard, EntityForm } from '../../../../components/domain';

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
  onNotify,
}: ModularWorldBiblePanelProps) {
  const [internalId, setInternalId] = useState<string | null>(entities[0]?.id || null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [selectedGenre, setSelectedGenre] = useState<WorldGenreId>('fantasia');
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatColor, setNewCatColor] = useState('#8B5CF6');

  const categories = useMemo(() => getAllCategories(customCategories), [customCategories]);

  const activeId = selectedEntityId ?? internalId;
  const setActiveId = (id: string | null) => {
    setInternalId(id);
    onSelectEntityId?.(id);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entities.filter((e) => {
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.aliases.some((a) => a.toLowerCase().includes(q)) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [entities, query, typeFilter]);

  const activeEntity = useMemo(
    () => entities.find((e) => e.id === activeId) || filtered[0] || null,
    [entities, activeId, filtered]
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

  const handleCreateBlank = (type = typeFilter === 'all' ? 'personagem' : typeFilter) => {
    const now = new Date().toISOString();
    const created: WorldEntity = {
      id: generateId('ent'),
      universeId,
      type,
      name: 'Nova Ficha',
      aliases: [],
      status: 'Ativo',
      summary: '',
      tags: [],
      blocks: [{ id: generateId('blk'), kind: 'text', title: 'Notas', content: '' }],
      states: [],
      createdAt: now,
      updatedAt: now,
    };
    onSaveEntity(created);
    setActiveId(created.id);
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
    onNotify?.(`Categoria "${clean}" adicionada ao universo!`);
  };

  return (
    <div className="h-full flex flex-col md:flex-row min-h-0 overflow-hidden">
      {/* Left rail: unified filter + entities list */}
      <aside className="w-full md:w-[300px] lg:w-[330px] shrink-0 border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col max-h-[38vh] md:max-h-none min-h-0">
        <div className="p-3 border-b border-[var(--border-subtle)] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-1.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Entidades do Universo ({entities.length})
            </h2>
            <div className="flex items-center gap-1">
              <Button size="xs" variant="ghost" onClick={() => setCategoryModalOpen(true)}>
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Categoria</span>
              </Button>
              <Button size="xs" variant="secondary" onClick={() => setTemplateModalOpen(true)}>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Template</span>
              </Button>
              <Button size="xs" variant="primary" onClick={() => handleCreateBlank()}>
                <Plus className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          <SearchInput
            uiSize="sm"
            value={query}
            onValueChange={setQuery}
            placeholder="Buscar nome, apelido ou #tag..."
          />

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                typeFilter === 'all'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                  : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Todas ({entities.length})
            </button>
            {categories.map((cat) => {
              const count = entities.filter((e) => e.type === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setTypeFilter(cat.id)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                    typeFilter === cat.id
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                      : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat.label} {count > 0 ? `(${count})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2 odira-scroll">
          {filtered.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-5 h-5" />}
              title="Nenhuma ficha aqui"
              actionLabel="Criar ficha"
              onAction={() => handleCreateBlank()}
            />
          ) : (
            filtered.map((ent) => (
              <EntityCard
                key={ent.id}
                entity={ent}
                customCategories={customCategories}
                selected={activeEntity?.id === ent.id}
                compact
                onClick={() => setActiveId(ent.id)}
              />
            ))
          )}
        </div>
      </aside>

      {/* Right pane: modular block builder */}
      <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 odira-scroll">
        {activeEntity ? (
          <div className="max-w-4xl mx-auto">
            <EntityForm
              entity={activeEntity}
              allEntities={entities}
              customCategories={customCategories}
              eras={eras}
              events={events}
              chapters={chapters}
              backlinks={activeBacklinks}
              onChange={onSaveEntity}
              onDelete={(id) => {
                onDeleteEntity(id);
                setActiveId(null);
                onNotify?.('Ficha removida.');
              }}
              onNavigateBacklink={onNavigateBacklink}
              onSelectEntity={(id) => setActiveId(id)}
              onNotify={onNotify}
            />
          </div>
        ) : (
          <div className="h-full flex items-center justify-center">
            <EmptyState
              icon={<BookOpen className="w-6 h-6" />}
              title="Selecione ou crie uma ficha modular"
              actionLabel="Nova Ficha"
              onAction={() => handleCreateBlank()}
            />
          </div>
        )}
      </main>

      {/* Genre Templates Modal */}
      <Modal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title="Templates Opcionais por Gênero"
        subtitle="Comece enxuto e adicione blocos apenas quando precisar"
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
            {GENRE_TEMPLATES.filter((t) => t.genre === selectedGenre).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  const created = createEntityFromTemplate(universeId, tpl);
                  onSaveEntity(created);
                  setActiveId(created.id);
                  setTemplateModalOpen(false);
                  onNotify?.(`Ficha criada a partir de "${tpl.label}"!`);
                }}
                className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/50 hover:border-[var(--accent-primary)] text-left space-y-1 transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-[var(--text-primary)]">{tpl.label}</div>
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
        title="Nova Categoria de Worldbuilding"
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
              placeholder="Ex.: Naves, Guildas, Feitiços, Receitas..."
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs">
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
