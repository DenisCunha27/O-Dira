import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Link2, X } from 'lucide-react';
import type {
  TimelineEvent,
  VaultNote,
  WorldBibleEntry,
  WorldMap,
} from '../../../../core/types/vault';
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

interface PreviewMeta {
  badge: string;
  summary: string;
}

const KIND_LABELS: Record<WorldBuildingTargetKind, string> = {
  bible: 'Bíblia',
  character: 'Personagem',
  event: 'Cronologia',
  map: 'Mapa',
  note: 'Manuscrito',
};

function resolvePreviewMeta(
  kind: WorldBuildingTargetKind,
  id: string,
  sources: {
    bibleEntries?: WorldBibleEntry[];
    notes?: VaultNote[];
    events?: TimelineEvent[];
    maps?: WorldMap[];
  }
): PreviewMeta {
  if (kind === 'bible') {
    const entry = (sources.bibleEntries || []).find((e) => e.id === id);
    return {
      badge: entry?.category || KIND_LABELS.bible,
      summary: entry?.summary || entry?.subtitle || entry?.lore?.slice(0, 140) || 'Verbete da Bíblia do Mundo.',
    };
  }
  if (kind === 'character' || kind === 'note') {
    const note = (sources.notes || []).find((n) => n.id === id);
    return {
      badge:
        kind === 'character'
          ? note?.properties.papel || KIND_LABELS.character
          : KIND_LABELS.note,
      summary: note?.summary || 'Sem resumo registrado.',
    };
  }
  if (kind === 'event') {
    const ev = (sources.events || []).find((e) => e.id === id);
    return {
      badge: ev?.dateLabel || KIND_LABELS.event,
      summary: ev?.description || 'Evento na linha do tempo.',
    };
  }
  const map = (sources.maps || []).find((m) => m.id === id);
  return {
    badge: KIND_LABELS.map,
    summary: map?.subtitle || 'Mapa do universo.',
  };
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
  const [openKey, setOpenKey] = useState<string | null>(null);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!openKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenKey(null);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenKey(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [openKey]);

  const segments = parseWikiTextSegments(text, {
    bibleEntries,
    notes,
    events,
    maps,
  });

  if (segments.length === 0) return null;

  return (
    <span ref={rootRef} className={className}>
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

        const segKey = `${idx}:${resolved.kind}:${resolved.id}`;
        const isOpen = openKey === segKey;
        const preview = isOpen
          ? resolvePreviewMeta(resolved.kind, resolved.id, {
              bibleEntries,
              notes,
              events,
              maps,
            })
          : null;

        return (
          <span key={idx} className="relative inline-block align-baseline mx-0.5">
            <AccessibleTooltip content={`Pré-visualizar ${resolved.title}`}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-haspopup="dialog"
                onClick={() => setOpenKey((cur) => (cur === segKey ? null : segKey))}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-[var(--wb-accent-soft)] border border-[var(--wb-accent-ring)] text-[var(--accent-primary)] hover:brightness-110 font-medium text-[0.92em] transition cursor-pointer align-baseline"
              >
                <span>{displayLabel}</span>
                <ArrowUpRight className="w-3 h-3 shrink-0 opacity-80" />
              </button>
            </AccessibleTooltip>

            {isOpen && preview && (
              <span
                role="dialog"
                aria-label={`Prévia de ${resolved.title}`}
                className="absolute left-0 top-full mt-1.5 z-50 w-64 max-w-[82vw] rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)] shadow-[var(--shadow-elevated)] p-3 text-left block odira-popover-enter"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="inline-block px-1.5 py-0.5 rounded-md text-[9px] font-semibold uppercase tracking-[0.1em] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)]">
                      {preview.badge}
                    </span>
                    <span className="block mt-1 font-editorial text-sm font-semibold text-[var(--text-primary)] truncate">
                      {resolved.title}
                    </span>
                  </span>
                  <AccessibleTooltip content="Fechar prévia">
                    <button
                      type="button"
                      onClick={() => setOpenKey(null)}
                      aria-label="Fechar prévia"
                      className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                </span>
                <span className="block mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)] line-clamp-3">
                  {preview.summary}
                </span>
                <span className="mt-2.5 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenKey(null);
                      onNavigate(resolved.kind, resolved.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[11px] font-semibold hover:brightness-110 transition cursor-pointer"
                  >
                    <span>Abrir</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </span>
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
