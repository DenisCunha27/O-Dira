import { ArrowUpRight, Link2 } from 'lucide-react';
import type { TimelineEvent, VaultNote, WorldBibleEntry, WorldMap } from '../../../../core/types/vault';
import { AccessibleTooltip } from '../../../../shared/ui';
import {
  parseWikiTextSegments,
  type WorldBuildingTargetKind,
} from './worldBuildingWave1Utils';

export interface WikiLinkTextProps {
  text: string;
  bibleEntries?: WorldBibleEntry[];
  notes?: VaultNote[];
  events?: TimelineEvent[];
  maps?: WorldMap[];
  onNavigate?: (kind: WorldBuildingTargetKind, id: string) => void;
  className?: string;
}

export function WikiLinkText({
  text,
  bibleEntries,
  notes,
  events,
  maps,
  onNavigate,
  className = '',
}: WikiLinkTextProps) {
  const segments = parseWikiTextSegments(text, {
    bibleEntries,
    notes,
    events,
    maps,
  });

  if (segments.length === 0) return null;

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text' || !seg.link) {
          return <span key={idx}>{seg.text}</span>;
        }
        const { resolved, displayLabel, targetName } = seg.link;
        if (!resolved || !onNavigate) {
          return (
            <AccessibleTooltip
              key={idx}
              content={`Referência sem ficha correspondente: ${targetName}`}
            >
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md border border-dashed border-[var(--wb-border-hairline)] text-[var(--text-secondary)] text-[0.92em] mx-0.5">
                <Link2 className="w-3 h-3 opacity-60 shrink-0" />
                <span>{displayLabel}</span>
              </span>
            </AccessibleTooltip>
          );
        }

        return (
          <AccessibleTooltip key={idx} content={`Abrir ${resolved.title}`}>
            <button
              type="button"
              onClick={() => onNavigate(resolved.kind, resolved.id)}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-[var(--wb-accent-soft)] border border-[var(--wb-accent-ring)] text-[var(--accent-primary)] hover:brightness-110 font-medium text-[0.92em] mx-0.5 transition cursor-pointer align-baseline"
            >
              <span>{displayLabel}</span>
              <ArrowUpRight className="w-3 h-3 shrink-0 opacity-80" />
            </button>
          </AccessibleTooltip>
        );
      })}
    </span>
  );
}
