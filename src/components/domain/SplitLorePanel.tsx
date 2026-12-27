import { useMemo, useState } from 'react';
import { ArrowUpRight, Plus, X } from 'lucide-react';
import type { UniverseCustomCategory, WorldEntity } from '../../core/types/vault';
import { getAllCategories } from '../../core/entities/entityRegistry';
import { IconButton, SearchInput } from '../ui';
import { EntityCard } from './EntityCard';

export interface SplitLorePanelProps {
  open: boolean;
  entities: WorldEntity[];
  customCategories?: UniverseCustomCategory[];
  onClose: () => void;
  onOpenEntity: (entityId: string) => void;
  onInsertMention?: (entity: WorldEntity) => void;
  onQuickCreateEntity?: (name: string, type: string) => void;
}

export function SplitLorePanel({
  open,
  entities,
  customCategories,
  onClose,
  onOpenEntity,
  onInsertMention,
  onQuickCreateEntity,
}: SplitLorePanelProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const categories = useMemo(() => getAllCategories(customCategories), [customCategories]);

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

  const selectedEntity = useMemo(
    () => entities.find((e) => e.id === selectedId) || null,
    [entities, selectedId]
  );

  if (!open) return null;

  return (
    <aside
      aria-label="Painel Lateral de Fichas (Split View)"
      className="w-full md:w-[320px] lg:w-[350px] shrink-0 h-full border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col min-h-0"
    >
      <div className="shrink-0 h-11 px-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
          Split Lore · Fichas ({filtered.length})
        </span>
        <IconButton label="Fechar painel lateral" size="xs" variant="ghost" onClick={onClose}>
          <X className="w-3.5 h-3.5" />
        </IconButton>
      </div>

      <div className="shrink-0 p-2.5 border-b border-[var(--border-subtle)] space-y-2">
        <SearchInput
          uiSize="sm"
          value={query}
          onValueChange={setQuery}
          placeholder="Buscar ficha, apelido ou tag..."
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
            Todas
          </button>
          {categories.slice(0, 8).map((cat) => (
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
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2 odira-scroll">
        {selectedEntity ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                ← Voltar à lista
              </button>
              <div className="flex items-center gap-1">
                {onInsertMention && (
                  <button
                    type="button"
                    onClick={() => onInsertMention(selectedEntity)}
                    className="px-2 py-1 rounded-md text-[10px] font-semibold bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] hover:brightness-110 cursor-pointer"
                  >
                    +@Mencionar
                  </button>
                )}
                <IconButton
                  label="Abrir ficha completa"
                  size="xs"
                  variant="secondary"
                  onClick={() => onOpenEntity(selectedEntity.id)}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </IconButton>
              </div>
            </div>

            <EntityCard entity={selectedEntity} customCategories={customCategories} />

            {selectedEntity.blocks.map((blk) => (
              <div
                key={blk.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]/50 p-2.5 space-y-1.5"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {blk.title}
                </div>
                {blk.kind === 'text' || blk.kind === 'toggle' ? (
                  <p className="text-[11px] text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                    {blk.content || '—'}
                  </p>
                ) : blk.kind === 'attributes' ? (
                  <dl className="space-y-1">
                    {blk.items.map((it) => (
                      <div key={it.id} className="flex items-baseline justify-between gap-2 text-[11px]">
                        <dt className="text-[var(--text-secondary)]">{it.key}</dt>
                        <dd className="text-[var(--text-primary)] font-medium text-right">
                          {it.value || '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : blk.kind === 'gallery' ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    {blk.images.map((img) => (
                      <img
                        key={img.id}
                        src={img.url}
                        alt={img.caption || selectedEntity.name}
                        className="w-full h-16 object-cover rounded-md border border-[var(--border-subtle)]"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {blk.links.length} vínculo(s)
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <>
            {query.trim().length >= 2 &&
              onQuickCreateEntity &&
              !filtered.some((e) => e.name.toLowerCase() === query.trim().toLowerCase()) && (
                <button
                  type="button"
                  onClick={() => {
                    onQuickCreateEntity(
                      query.trim(),
                      typeFilter === 'all' ? 'personagem' : typeFilter
                    );
                    setQuery('');
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[var(--accent-primary)]/50 bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] text-xs font-semibold hover:brightness-110 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Quick-Capture: criar “{query.trim()}”</span>
                </button>
              )}

            {filtered.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
                Nenhuma ficha encontrada.
              </div>
            ) : (
              filtered.map((entity) => (
                <div key={entity.id} className="group relative">
                  <EntityCard
                    entity={entity}
                    customCategories={customCategories}
                    compact
                    onClick={() => setSelectedId(entity.id)}
                  />
                  {onInsertMention && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInsertMention(entity);
                      }}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity absolute right-2 bottom-2 px-1.5 py-0.5 rounded bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[10px] font-semibold cursor-pointer"
                    >
                      @Inserir
                    </button>
                  )}
                </div>
              ))
            )}
          </>
        )}
      </div>
    </aside>
  );
}
