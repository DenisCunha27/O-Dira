import { useEffect } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import type { UniverseCustomCategory, WorldEntity } from '../../core/types/vault';
import { getCategoryMeta } from '../../core/entities/entityRegistry';
import { Button, IconButton, UiBadge } from '../ui';

export interface MentionPopoverProps {
  entity: WorldEntity | null;
  anchorRect: { top: number; left: number; bottom: number; right: number } | null;
  customCategories?: UniverseCustomCategory[];
  onClose: () => void;
  onOpenEntity: (entityId: string) => void;
}

export function MentionPopover({
  entity,
  anchorRect,
  customCategories,
  onClose,
  onOpenEntity,
}: MentionPopoverProps) {
  useEffect(() => {
    if (!entity) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entity, onClose]);

  if (!entity || !anchorRect) return null;

  const cat = getCategoryMeta(entity.type, customCategories);
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const cardWidth = 288;
  const left = Math.max(12, Math.min(anchorRect.left, vw - cardWidth - 12));
  const showAbove = anchorRect.bottom + 180 > vh && anchorRect.top > 180;
  const top = showAbove ? Math.max(12, anchorRect.top - 172) : anchorRect.bottom + 8;

  return (
    <div
      role="dialog"
      aria-label={`Prévia de ${entity.name}`}
      style={{ top, left, width: cardWidth }}
      className="fixed z-[110] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-[var(--shadow-elevated)] p-3 space-y-2.5 odira-popover-enter"
      onMouseLeave={onClose}
    >
      <div className="flex items-start gap-2.5">
        {entity.portrait ? (
          <img
            src={entity.portrait}
            alt={entity.name}
            className="w-11 h-11 rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]"
          />
        ) : (
          <div
            className="w-11 h-11 rounded-lg shrink-0 flex items-center justify-center text-xs font-bold border"
            style={{
              backgroundColor: `color-mix(in srgb, ${cat.accent} 16%, var(--bg-surface))`,
              borderColor: `color-mix(in srgb, ${cat.accent} 40%, transparent)`,
              color: cat.accent,
            }}
          >
            {(entity.name || '?').slice(0, 2).toUpperCase()}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <h4 className="text-xs font-semibold text-[var(--text-primary)] truncate">
              {entity.name}
            </h4>
            <IconButton label="Fechar prévia" size="xs" variant="ghost" onClick={onClose}>
              <X className="w-3.5 h-3.5" />
            </IconButton>
          </div>
          <div className="flex flex-wrap items-center gap-1 mt-0.5">
            <span
              className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md"
              style={{
                backgroundColor: `color-mix(in srgb, ${cat.accent} 16%, transparent)`,
                color: cat.accent,
              }}
            >
              {cat.label}
            </span>
            {entity.status && <UiBadge className="h-[18px] text-[10px]">{entity.status}</UiBadge>}
          </div>
        </div>
      </div>

      {entity.aliases.length > 0 && (
        <div className="text-[10px] text-[var(--text-secondary)] truncate">
          Apelidos: {entity.aliases.join(', ')}
        </div>
      )}

      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed line-clamp-3">
        {entity.summary || 'Sem resumo preenchido ainda.'}
      </p>

      <div className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
        <span className="text-[10px] text-[var(--text-secondary)] font-mono tabular-nums">
          {entity.blocks.length} bloco(s) · {entity.states.length} marco(s)
        </span>
        <Button
          size="xs"
          variant="accent-soft"
          onClick={() => {
            onOpenEntity(entity.id);
            onClose();
          }}
        >
          <span>Abrir ficha</span>
          <ArrowUpRight className="w-3 h-3" />
        </Button>
      </div>
    </div>
  );
}
