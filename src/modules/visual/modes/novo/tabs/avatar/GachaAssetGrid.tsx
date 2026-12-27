import { useEffect, useMemo, useState } from 'react';
import { Ban, ChevronLeft, ChevronRight } from 'lucide-react';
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
import { AccessibleTooltip } from '../../../../../../shared/ui';
import { GachaPartPreviewSvg } from './GachaNebulaSvg';

export interface GachaAssetGridProps {
  category: GachaPartCategoryKey;
  label: string;
  totalCount: number;
  value: number; // 0 = none, 1..totalCount
  allowNone?: boolean;
  colors: GachaSlotColors;
  onChange: (nextIndex: number) => void;
}

const PAGE_SIZE = 30;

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
  colors,
  onChange,
}: GachaAssetGridProps) {
  const requiredParts = useMemo<readonly GachaPartCategoryKey[]>(() => {
    if (category === 'shirt') return ['shirt', 'shirtLower'];
    if (category === 'jacket') return ['jacket', 'jacketLower'];
    return [category];
  }, [category]);

  const { version } = useGachaNebulaAssets(requiredParts);

  const safeTotal = Math.max(0, totalCount);
  const totalPages = Math.max(1, Math.ceil(safeTotal / PAGE_SIZE));

  const [page, setPage] = useState<number>(() => computePageForValue(value, totalPages));
  const [jumpDraft, setJumpDraft] = useState<string>('');

  // Auto-sync page to the active value whenever category changes
  useEffect(() => {
    setPage(computePageForValue(value, totalPages));
    setJumpDraft('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  // Clamp page if totalPages shrinks
  useEffect(() => {
    setPage((prev) => Math.max(1, Math.min(totalPages, prev)));
  }, [totalPages]);

  const loaded = useMemo(() => {
    void version;
    return isCategoryLoaded(category);
  }, [category, version]);

  const pageIndices = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE + 1;
    const end = Math.min(safeTotal, page * PAGE_SIZE);
    const list: number[] = [];
    for (let idx = start; idx <= end; idx += 1) {
      list.push(idx);
    }
    return list;
  }, [page, safeTotal]);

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
    <div className="space-y-2">
      {/* Compact header & pagination bar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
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
                <Ban className="w-3 h-3" strokeWidth={2} />
              </button>
            </AccessibleTooltip>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Quick # jump input */}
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
              className="w-12 h-7 pl-4 pr-1 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[11px] font-mono tabular-nums text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/60 focus:outline-none focus:border-[var(--cg-accent)]"
            />
          </div>

          <AccessibleTooltip content="Página anterior" side="top">
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Página anterior"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
            >
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </AccessibleTooltip>

          <span className="px-1 text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)] whitespace-nowrap select-none">
            pág {page}/{totalPages}
          </span>

          <AccessibleTooltip content="Próxima página" side="top">
            <button
              type="button"
              disabled={!canNext}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Próxima página"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
            >
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Responsive Asset Grid */}
      <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
        {allowNone && page === 1 && (
          <AccessibleTooltip content={`Nenhum (${label})`} side="top">
            <button
              type="button"
              onClick={() => onChange(0)}
              aria-label={`Nenhum ${label}`}
              aria-pressed={value === 0}
              className={`relative aspect-square rounded-lg border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-[transform,opacity] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                value === 0
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] ring-1 ring-[var(--cg-accent)]/50'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:border-[var(--cg-accent)]/60 hover:text-[var(--cg-ink)]'
              }`}
            >
              <Ban className="w-4 h-4" strokeWidth={1.75} />
              <span className="text-[9px] font-medium leading-none">Nenhum</span>
            </button>
          </AccessibleTooltip>
        )}

        {pageIndices.map((idx) => {
          const isActive = value === idx;
          return (
            <AccessibleTooltip key={idx} content={`${label} #${idx}`} side="top">
              <button
                type="button"
                onClick={() => onChange(idx)}
                aria-label={`${label} #${idx}`}
                aria-pressed={isActive}
                className={`relative aspect-square rounded-lg border p-1 overflow-hidden flex items-center justify-center cursor-pointer transition-[transform,opacity] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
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
                    className="w-7 h-7 rounded-md bg-[var(--cg-border)]/60 animate-pulse"
                  />
                )}

                <span
                  className={`absolute bottom-0.5 right-0.5 px-1 py-px rounded text-[9px] font-mono tabular-nums leading-tight pointer-events-none ${
                    isActive
                      ? 'bg-[var(--cg-accent)] text-[var(--cg-bg)] font-bold'
                      : 'bg-[var(--cg-bg)]/80 text-[var(--cg-ink-muted)]'
                  }`}
                >
                  #{idx}
                </span>
              </button>
            </AccessibleTooltip>
          );
        })}
      </div>
    </div>
  );
}
