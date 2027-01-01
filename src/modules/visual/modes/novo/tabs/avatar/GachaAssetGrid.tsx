import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Plus, Search, Tag, X } from 'lucide-react';
import type {
  GachaPartCategoryKey,
  GachaSlotColors,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import {
  getCachedEyePart,
  getCachedGlovesPart,
  getCachedHandsPart,
  getCachedStandardPart,
  useGachaNebulaAssets,
} from '../../../../../../shared/utils/gachaNebulaLoader';
import { useCustomization } from '../../../../../../core/contexts/CustomizationProvider';
import { AccessibleTooltip } from '../../../../../../shared/ui';
import { GachaPartPreviewSvg } from './GachaNebulaSvg';

export interface GachaAssetGridProps {
  category: GachaPartCategoryKey;
  label: string;
  totalCount: number;
  value: number; // 0 = none, 1..totalCount
  allowNone?: boolean;
  compactHeader?: boolean;
  colors: GachaSlotColors;
  onChange: (nextIndex: number) => void;
  onAddExtra?: (frameIndex: number) => void;
}

const PAGE_SIZE = 35;
const LARGE_CATALOG_THRESHOLD = 40;

/** Assets explicitly hidden from selection grids */
const HIDDEN_ASSET_INDICES: Partial<Record<GachaPartCategoryKey, ReadonlySet<number>>> = {
  headShape: new Set([21]),
  hands: new Set([38]),
};

function normalizeSearchText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function computePageForValue(value: number, totalPages: number): number {
  if (value <= 0) return 1;
  return Math.max(1, Math.min(totalPages, Math.floor((value - 1) / PAGE_SIZE) + 1));
}

function isCategoryLoaded(category: GachaPartCategoryKey): boolean {
  if (category === 'eyeLeft' || category === 'eyeRight') {
    return getCachedEyePart(category) !== null;
  }
  if (category === 'hands') {
    return getCachedHandsPart() !== null;
  }
  if (category === 'gloves') {
    return getCachedGlovesPart() !== null;
  }
  return getCachedStandardPart(category) !== null;
}

export function GachaAssetGrid({
  category,
  label,
  totalCount,
  value,
  allowNone = true,
  compactHeader = false,
  colors,
  onChange,
  onAddExtra,
}: GachaAssetGridProps) {
  const requiredParts = useMemo<readonly GachaPartCategoryKey[]>(() => {
    if (category === 'shirt') return ['shirt', 'shirtLower'];
    if (category === 'jacket') return ['jacket', 'jacketLower'];
    return [category];
  }, [category]);

  const custom = useCustomization();
  const allAssetTags = custom?.settings.visual?.gachaAssetTags;
  const setGachaAssetTags = custom?.setGachaAssetTags;

  const { version } = useGachaNebulaAssets(requiredParts);

  const safeTotal = Math.max(0, totalCount);
  const isLargeCatalog = safeTotal >= LARGE_CATALOG_THRESHOLD;

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [contextMenu, setContextMenu] = useState<{
    idx: number;
    x: number;
    y: number;
  } | null>(null);
  const [tagDraft, setTagDraft] = useState<string>('');
  const longPressTimerRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const categoryQuickTags = useMemo(() => {
    if (!allAssetTags) return [];
    const prefix = `${category}:`;
    const counts = new Map<string, number>();
    for (const [k, tags] of Object.entries(allAssetTags)) {
      if (!k.startsWith(prefix) || !Array.isArray(tags)) continue;
      for (const t of tags) {
        const clean = t.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag]) => tag);
  }, [allAssetTags, category]);

  const availableIndices = useMemo(() => {
    const hidden = HIDDEN_ASSET_INDICES[category];
    const list: number[] = [];
    for (let idx = 1; idx <= safeTotal; idx += 1) {
      if (hidden?.has(idx)) continue;
      list.push(idx);
    }
    return list;
  }, [category, safeTotal]);

  const filteredIndices = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    if (!q) return null;
    const numericOnly = q.replace(/^#/, '');
    const list: number[] = [];
    for (const idx of availableIndices) {
      if (numericOnly && String(idx).includes(numericOnly)) {
        list.push(idx);
        continue;
      }
      const tags = allAssetTags?.[`${category}:${idx}`];
      if (tags && tags.some((t) => normalizeSearchText(t).includes(q))) {
        list.push(idx);
      }
    }
    return list;
  }, [searchQuery, availableIndices, allAssetTags, category]);

  const effectiveTotal = filteredIndices ? filteredIndices.length : availableIndices.length;
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / PAGE_SIZE));

  const [page, setPage] = useState<number>(() => computePageForValue(value, totalPages));
  const [jumpDraft, setJumpDraft] = useState<string>('');

  // Auto-sync page to the active value whenever category changes
  useEffect(() => {
    setSearchQuery('');
    setContextMenu(null);
    setPage(computePageForValue(value, Math.max(1, Math.ceil(safeTotal / PAGE_SIZE))));
    setJumpDraft('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  // Reset to page 1 when search query changes
  useEffect(() => {
    if (searchQuery.trim()) setPage(1);
  }, [searchQuery]);

  // Clamp page if totalPages shrinks
  useEffect(() => {
    setPage((prev) => Math.max(1, Math.min(totalPages, prev)));
  }, [totalPages]);

  // Dismiss custom context menu on Escape or outside click
  useEffect(() => {
    if (!contextMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [contextMenu]);

  const loaded = useMemo(() => {
    void version;
    return isCategoryLoaded(category);
  }, [category, version]);

  const pageIndices = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    if (filteredIndices) {
      return filteredIndices.slice(start, start + PAGE_SIZE);
    }
    return availableIndices.slice(start, start + PAGE_SIZE);
  }, [page, availableIndices, filteredIndices]);

  const openContextMenuAt = (idx: number, clientX: number, clientY: number) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 400;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 600;
    const x = Math.max(8, Math.min(vw - 236, clientX));
    const y = Math.max(8, Math.min(vh - 170, clientY));
    setTagDraft('');
    setContextMenu({ idx, x, y });
  };

  const contextTags = contextMenu ? (allAssetTags?.[`${category}:${contextMenu.idx}`] ?? []) : [];

  const handleAddTagsSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!contextMenu || !setGachaAssetTags) return;
    const parts = tagDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setGachaAssetTags(`${category}:${contextMenu.idx}`, [...contextTags, ...parts]);
    setTagDraft('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    if (!contextMenu || !setGachaAssetTags) return;
    setGachaAssetTags(
      `${category}:${contextMenu.idx}`,
      contextTags.filter((t) => t !== tagToRemove)
    );
  };

  const handleJumpCommit = () => {
    const cleaned = jumpDraft.replace(/[^0-9]/g, '');
    if (!cleaned) {
      setJumpDraft('');
      return;
    }
    const parsed = parseInt(cleaned, 10);
    if (Number.isNaN(parsed)) {
      setJumpDraft('');
      return;
    }
    const minVal = allowNone ? 0 : 1;
    const clamped = Math.max(minVal, Math.min(safeTotal, parsed));
    onChange(clamped);
    setPage(computePageForValue(clamped, totalPages));
    setJumpDraft('');
  };

  const canPrev = page > 1;
  const canNext = page < totalPages;

  return (
    <div className="space-y-1.5">
      {/* Search bar for large catalogs (filters by item # or cross-platform custom tags) */}
      {isLargeCatalog && (
        <div className="space-y-1">
          <div className="relative flex items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2 w-3 h-3 text-[var(--cg-ink-muted)]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Buscar ${label.toLowerCase()} por # ou tag...`}
              aria-label={`Pesquisar ${label} por número ou tag`}
              className="w-full h-7 pl-7 pr-7 rounded-md bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/70 focus:outline-none focus:border-[var(--cg-accent)]"
            />
            {searchQuery ? (
              <AccessibleTooltip content="Limpar pesquisa" side="top">
                <button
                  type="button"
                  aria-label="Limpar pesquisa"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1 w-5 h-5 inline-flex items-center justify-center rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </AccessibleTooltip>
            ) : null}
          </div>

          {categoryQuickTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {categoryQuickTags.map((tag) => {
                const active = normalizeSearchText(searchQuery) === normalizeSearchText(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSearchQuery(active ? '' : tag)}
                    className="inline-flex items-center gap-0.5 px-1.5 h-5 rounded-md border text-[10px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                      borderColor: active ? 'var(--cg-accent)' : 'var(--cg-border)',
                      color: active ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                    }}
                  >
                    <Tag className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>{tag}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Compact header & pagination bar */}
      {(!compactHeader || totalPages > 1) && (
        <div className="flex flex-wrap items-center justify-between gap-1">
          {!compactHeader ? (
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-[var(--cg-ink)] truncate">{label}</span>
              <span className="px-1.5 py-0.5 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                {value > 0 ? `#${value}` : 'Nenhum'}
              </span>

              {allowNone && value > 0 && (
                <AccessibleTooltip content={`Remover ${label}`} side="top">
                  <button
                    type="button"
                    onClick={() => onChange(0)}
                    aria-label={`Limpar ${label}`}
                    className="inline-flex items-center justify-center w-6 h-6 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2.25} />
                  </button>
                </AccessibleTooltip>
              )}
            </div>
          ) : (
            <span className="text-[10px] text-[var(--cg-ink-muted)] tabular-nums">
              {availableIndices.length} opções
            </span>
          )}

          {totalPages > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1.5 text-[10px] font-mono text-[var(--cg-ink-muted)]"
                >
                  #
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={jumpDraft}
                  onChange={(e) => setJumpDraft(e.target.value.replace(/[^0-9]/g, ''))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleJumpCommit();
                      e.currentTarget.blur();
                    }
                  }}
                  onBlur={handleJumpCommit}
                  placeholder={String(value > 0 ? value : safeTotal)}
                  aria-label={`Ir para número de ${label} (1 a ${safeTotal})`}
                  className="w-11 h-6 pl-4 pr-1 rounded-md bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[10px] font-mono tabular-nums text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/60 focus:outline-none focus:border-[var(--cg-accent)]"
                />
              </div>

              <AccessibleTooltip content="Página anterior" side="top">
                <button
                  type="button"
                  disabled={!canPrev}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Página anterior"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              </AccessibleTooltip>

              <span className="px-0.5 text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)] whitespace-nowrap select-none">
                {page}/{totalPages}
              </span>

              <AccessibleTooltip content="Próxima página" side="top">
                <button
                  type="button"
                  disabled={!canNext}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Próxima página"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
                >
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              </AccessibleTooltip>
            </div>
          )}
        </div>
      )}

      {/* Dense Responsive Asset Grid */}
      {filteredIndices && filteredIndices.length === 0 ? (
        <div className="py-4 text-center text-[11px] text-[var(--cg-ink-muted)] rounded-md border border-dashed border-[var(--cg-border)]">
          Nenhum item encontrado para &ldquo;{searchQuery}&rdquo;. Clique direito em um item para criar tags.
        </div>
      ) : null}
      <div className="grid grid-cols-5 sm:grid-cols-6 xl:grid-cols-7 gap-1">
        {allowNone && page === 1 && !filteredIndices && (
          <AccessibleTooltip content={`Nenhum (${label})`} side="top">
            <button
              type="button"
              onClick={() => onChange(0)}
              aria-label={`Nenhum ${label}`}
              aria-pressed={value === 0}
              className={`relative aspect-square rounded-md border flex items-center justify-center cursor-pointer transition-[transform,opacity] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                value === 0
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] ring-1 ring-[var(--cg-accent)]/50'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:border-[var(--cg-accent)]/60 hover:text-[var(--cg-ink)]'
              }`}
            >
              <X className="w-6 h-6" strokeWidth={2.5} />
            </button>
          </AccessibleTooltip>
        )}

        {pageIndices.map((idx) => {
          const isActive = value === idx;
          const itemTags = allAssetTags?.[`${category}:${idx}`] ?? [];
          const tooltipText =
            itemTags.length > 0
              ? `${label} #${idx} • ${itemTags.join(', ')}`
              : `${label} #${idx} (botão direito: tag)`;
          return (
            <div
              key={idx}
              className="group relative aspect-square"
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openContextMenuAt(idx, e.clientX, e.clientY);
              }}
              onTouchStart={(e) => {
                const touch = e.touches[0];
                if (!touch) return;
                const cx = touch.clientX;
                const cy = touch.clientY;
                if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
                longPressTimerRef.current = window.setTimeout(() => {
                  openContextMenuAt(idx, cx, cy);
                }, 480);
              }}
              onTouchEnd={() => {
                if (longPressTimerRef.current) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onTouchMove={() => {
                if (longPressTimerRef.current) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
            >
              <AccessibleTooltip content={tooltipText} side="top">
                <button
                  type="button"
                  onClick={() => onChange(idx)}
                  aria-label={`${label} #${idx}`}
                  aria-pressed={isActive}
                  className={`w-full h-full rounded-md border p-0.5 overflow-hidden flex items-center justify-center cursor-pointer transition-[transform,opacity] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                    isActive
                      ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] ring-1 ring-[var(--cg-accent)]/60'
                      : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)]/60'
                  }`}
                >
                  {loaded ? (
                    <GachaPartPreviewSvg
                      category={category}
                      frameIndex={idx}
                      colors={colors}
                      className="w-full h-full pointer-events-none"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="w-5 h-5 rounded bg-[var(--cg-border)]/60 animate-pulse"
                    />
                  )}

                  {itemTags.length > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--cg-accent)] pointer-events-none"
                    />
                  )}

                  <span
                    className={`absolute bottom-0.5 right-0.5 px-1 rounded text-[8px] font-mono tabular-nums leading-tight pointer-events-none ${
                      isActive
                        ? 'bg-[var(--cg-accent)] text-[#ffffff] font-bold'
                        : 'bg-[var(--cg-bg)]/80 text-[var(--cg-ink-muted)]'
                    }`}
                  >
                    {idx}
                  </span>
                </button>
              </AccessibleTooltip>

              {onAddExtra && (
                <AccessibleTooltip content={`Adicionar ${label} #${idx} como peça extra`} side="top">
                  <button
                    type="button"
                    aria-label={`Adicionar ${label} #${idx} como peça extra`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddExtra(idx);
                    }}
                    className="absolute top-0.5 left-0.5 w-4 h-4 rounded flex items-center justify-center bg-[var(--cg-accent)] text-[#ffffff] opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer shadow"
                  >
                    <Plus className="w-2.5 h-2.5" strokeWidth={2.5} />
                  </button>
                </AccessibleTooltip>
              )}
            </div>
          );
        })}
      </div>

      {/* Custom Context Menu for cross-platform editable item tags */}
      {contextMenu && (
        <div
          ref={menuRef}
          role="dialog"
          aria-label={`Editar tags de ${label} #${contextMenu.idx}`}
          className="fixed z-[130] w-56 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] shadow-2xl p-2 space-y-2"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold truncate">
              <Tag className="w-3 h-3 text-[var(--cg-accent)] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {label} #{contextMenu.idx}
              </span>
            </span>
            <AccessibleTooltip content="Fechar menu" side="top">
              <button
                type="button"
                aria-label="Fechar menu de tags"
                onClick={() => setContextMenu(null)}
                className="w-5 h-5 inline-flex items-center justify-center rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </AccessibleTooltip>
          </div>

          {contextTags.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {contextTags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-[var(--cg-accent)]/40 bg-[var(--cg-accent-soft)] text-[10px] font-medium text-[var(--cg-accent-text)]"
                >
                  <span>{tag}</span>
                  <button
                    type="button"
                    aria-label={`Remover tag ${tag}`}
                    onClick={() => handleRemoveTag(tag)}
                    className="inline-flex items-center justify-center hover:text-red-400 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <div className="text-[10px] text-[var(--cg-ink-muted)]">
              Sem tags ainda. Adicione abaixo para pesquisar depois.
            </div>
          )}

          <form onSubmit={handleAddTagsSubmit} className="flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              placeholder="Ex: cacheado, longo..."
              aria-label="Nova tag para o item"
              className="flex-1 min-w-0 h-7 px-2 rounded-md bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/60 focus:outline-none focus:border-[var(--cg-accent)]"
            />
            <AccessibleTooltip content="Adicionar tag" side="top">
              <button
                type="submit"
                aria-label="Adicionar tag"
                className="w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-md bg-[var(--cg-accent)] text-[#ffffff] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          </form>

          {onAddExtra && (
            <button
              type="button"
              onClick={() => {
                onAddExtra(contextMenu.idx);
                setContextMenu(null);
              }}
              className="w-full h-7 px-2 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[11px] font-medium text-[var(--cg-ink)] hover:border-[var(--cg-accent)] inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Adicionar como peça extra</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
