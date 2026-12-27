import {
  BookOpen,
  CalendarClock,
  Flame,
  Gem,
  MapPin,
  Orbit,
  Shield,
  Skull,
  Sparkles,
  User,
} from 'lucide-react';
import type { UniverseCustomCategory, WorldEntity } from '../../core/types/vault';
import { getCategoryMeta } from '../../core/entities/entityRegistry';
import { SurfaceCard, UiBadge } from '../ui';

export function EntityCategoryIcon({
  type,
  className = 'w-4 h-4',
}: {
  type: string;
  className?: string;
}) {
  switch (type) {
    case 'personagem':
      return <User className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'entidade':
      return <Orbit className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'local':
      return <MapPin className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'faccao':
      return <Shield className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'item':
      return <Gem className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'regra':
      return <Flame className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'criatura':
      return <Skull className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'cultura':
      return <BookOpen className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'evento':
      return <CalendarClock className={className} strokeWidth={1.75} aria-hidden="true" />;
    default:
      return <Sparkles className={className} strokeWidth={1.75} aria-hidden="true" />;
  }
}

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
  const isCosmic = entity.type === 'entidade';

  return (
    <SurfaceCard
      interactive={Boolean(onClick)}
      onClick={onClick}
      className={`odira-card-surface relative overflow-hidden ${compact ? 'p-2' : 'p-3.5'} ${
        selected ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40' : ''
      }`}
    >
      {isCosmic && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1"
          style={{ backgroundColor: cat.accent }}
        />
      )}

      <div className={`flex items-center gap-2.5 min-w-0 ${isCosmic ? 'pl-1' : ''}`}>
        {entity.portrait ? (
          <img
            src={entity.portrait}
            alt={entity.name}
            className={`${
              compact ? 'w-9 h-9' : 'w-11 h-11'
            } rounded-lg object-cover shrink-0 border`}
            style={{ borderColor: `color-mix(in srgb, ${cat.accent} 45%, var(--border-subtle))` }}
          />
        ) : (
          <div
            className={`${
              compact ? 'w-9 h-9' : 'w-11 h-11'
            } rounded-lg shrink-0 flex items-center justify-center border`}
            style={{
              background: isCosmic
                ? `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${cat.accent} 32%, transparent), color-mix(in srgb, ${cat.accent} 12%, var(--bg-surface)))`
                : `color-mix(in srgb, ${cat.accent} 16%, var(--bg-surface))`,
              borderColor: `color-mix(in srgb, ${cat.accent} 42%, transparent)`,
              color: cat.accent,
            }}
          >
            <EntityCategoryIcon type={entity.type} className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-0.5">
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

          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
            <span
              className="inline-flex items-center gap-1 font-medium shrink-0"
              style={{ color: cat.accent }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: cat.accent }}
              />
              {cat.label}
            </span>
            {entity.aliases.length > 0 && (
              <span className="truncate opacity-80">· {entity.aliases[0]}</span>
            )}
            {typeof backlinkCount === 'number' && backlinkCount > 0 && (
              <span className="font-mono tabular-nums opacity-80 shrink-0">
                · {backlinkCount}
              </span>
            )}
          </div>

          {!compact && entity.summary && (
            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed pt-0.5">
              {entity.summary}
            </p>
          )}
        </div>
      </div>
    </SurfaceCard>
  );
}
