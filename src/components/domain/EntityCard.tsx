import type { UniverseCustomCategory, WorldEntity } from '../../core/types/vault';
import { getCategoryMeta } from '../../core/entities/entityRegistry';
import { SurfaceCard, UiBadge } from '../ui';

export interface EntityCardProps {
  entity: WorldEntity;
  customCategories?: UniverseCustomCategory[];
  selected?: boolean;
  compact?: boolean;
  backlinkCount?: number;
  onClick?: () => void;
}

export function EntityCard({
  entity,
  customCategories,
  selected = false,
  compact = false,
  backlinkCount,
  onClick,
}: EntityCardProps) {
  const cat = getCategoryMeta(entity.type, customCategories);
  const initials = (entity.name || '?').trim().slice(0, 2).toUpperCase();

  return (
    <SurfaceCard
      interactive={Boolean(onClick)}
      onClick={onClick}
      className={`odira-card-surface ${compact ? 'p-2.5' : 'p-3.5'} ${
        selected ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40' : ''
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {entity.portrait ? (
          <img
            src={entity.portrait}
            alt={entity.name}
            className={`${
              compact ? 'w-9 h-9' : 'w-11 h-11'
            } rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]`}
          />
        ) : (
          <div
            className={`${
              compact ? 'w-9 h-9 text-[11px]' : 'w-11 h-11 text-xs'
            } rounded-lg shrink-0 flex items-center justify-center font-bold border`}
            style={{
              backgroundColor: `color-mix(in srgb, ${cat.accent} 16%, var(--bg-surface))`,
              borderColor: `color-mix(in srgb, ${cat.accent} 40%, transparent)`,
              color: cat.accent,
            }}
          >
            {initials}
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <h4 className="text-xs font-semibold text-[var(--text-primary)] truncate">
              {entity.name}
            </h4>
            {entity.status && (
              <UiBadge tone="neutral" className="text-[10px] h-[18px] px-1.5">
                {entity.status}
              </UiBadge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
            <span
              className="inline-flex items-center gap-1 font-medium"
              style={{ color: cat.accent }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: cat.accent }}
              />
              {cat.label}
            </span>
            {entity.aliases.length > 0 && (
              <span className="truncate opacity-80">· {entity.aliases.slice(0, 2).join(', ')}</span>
            )}
            {typeof backlinkCount === 'number' && backlinkCount > 0 && (
              <span className="font-mono tabular-nums opacity-80">
                · {backlinkCount} {backlinkCount === 1 ? 'menção' : 'menções'}
              </span>
            )}
          </div>

          {!compact && entity.summary && (
            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
              {entity.summary}
            </p>
          )}
        </div>
      </div>
    </SurfaceCard>
  );
}
