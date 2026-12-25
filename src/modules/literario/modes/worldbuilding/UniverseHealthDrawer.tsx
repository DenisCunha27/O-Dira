import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Map as MapIcon,
  Users,
  X,
} from 'lucide-react';
import type { TimelineEvent, VaultNote, WorldBibleEntry, WorldMap } from '../../../../core/types/vault';
import { AccessibleTooltip, IconButton } from '../../../../shared/ui';
import {
  analyzeUniverseHealth,
  type HealthIssueItem,
  type WorldBuildingTargetKind,
} from './worldBuildingWave1Utils';
import { shouldCloseOnEscape } from '../../literaryStudioHelpers';

interface UniverseHealthDrawerProps {
  open: boolean;
  onClose: () => void;
  universeName: string;
  bibleEntries: WorldBibleEntry[];
  notes: VaultNote[];
  events: TimelineEvent[];
  maps: WorldMap[];
  onNavigateTarget: (kind: WorldBuildingTargetKind, id: string) => void;
}

type HealthGroupKey =
  | 'missingSummaryBible'
  | 'orphanBible'
  | 'missingPortraitChars'
  | 'incompleteChars'
  | 'unassignedEvents'
  | 'emptyMaps';

const GROUP_META: Array<{
  key: HealthGroupKey;
  label: string;
  icon: typeof BookOpen;
}> = [
  { key: 'missingSummaryBible', label: 'Verbetes sem texto', icon: BookOpen },
  { key: 'orphanBible', label: 'Verbetes sem vínculos', icon: BookOpen },
  { key: 'missingPortraitChars', label: 'Personagens sem retrato', icon: Users },
  { key: 'incompleteChars', label: 'Fichas incompletas', icon: Users },
  { key: 'unassignedEvents', label: 'Eventos sem Era', icon: Clock },
  { key: 'emptyMaps', label: 'Mapas sem pinos', icon: MapIcon },
];

export function UniverseHealthDrawer({
  open,
  onClose,
  universeName,
  bibleEntries,
  notes,
  events,
  maps,
  onNavigateTarget,
}: UniverseHealthDrawerProps) {
  const [activeGroup, setActiveGroup] = useState<HealthGroupKey>('missingSummaryBible');

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (shouldCloseOnEscape(open, e.key, e.defaultPrevented)) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const report = useMemo(
    () => analyzeUniverseHealth({ bibleEntries, notes, events, maps }),
    [bibleEntries, notes, events, maps]
  );

  if (!open) return null;

  const currentItems: HealthIssueItem[] = report[activeGroup];
  const totalIssues =
    report.missingSummaryBible.length +
    report.orphanBible.length +
    report.missingPortraitChars.length +
    report.incompleteChars.length +
    report.unassignedEvents.length +
    report.emptyMaps.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Saúde do Universo"
    >
      <div
        className="wb-sheet-enter w-full sm:max-w-2xl max-h-[85vh] rounded-t-2xl sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--wb-border-hairline)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--wb-accent-soft)] border border-[var(--wb-accent-ring)] flex items-center justify-center text-[var(--accent-primary)] shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-editorial text-lg font-semibold text-[var(--text-primary)] truncate">
                Saúde de {universeName}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {report.healthyEntities} de {report.totalEntities} elementos completos ({report.score}%)
              </p>
            </div>
          </div>

          <IconButton label="Fechar painel de saúde" size="md" variant="ghost" onClick={onClose}>
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <div className="px-5 pt-4 pb-3 border-b border-[var(--wb-border-hairline)] space-y-3 shrink-0">
          <div className="w-full h-2 rounded-full bg-[var(--bg-app)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
              style={{ width: `${report.score}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {GROUP_META.map(({ key, label, icon: Icon }) => {
              const count = report[key].length;
              const active = activeGroup === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveGroup(key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-app)]/60 border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                  <span className="font-mono text-[10px] tabular-nums px-1.5 py-0.2 rounded-full bg-[var(--hover-tint)]">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-2">
          {totalIssues === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-10">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-3" />
              <p className="font-editorial text-lg font-semibold text-[var(--text-primary)]">
                Universo em excelente forma
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Todos os verbetes, personagens, eventos e mapas possuem base sólida.
              </p>
            </div>
          ) : currentItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-10 text-[var(--text-secondary)]">
              <CheckCircle2 className="w-8 h-8 text-emerald-400/80 mb-2" />
              <p className="text-xs font-medium text-[var(--text-primary)]">
                Nenhuma pendência nesta categoria
              </p>
            </div>
          ) : (
            currentItems.map((item) => (
              <div
                key={`${item.kind}-${item.id}`}
                className="wb-surface-card wb-surface-card-interactive rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <AccessibleTooltip content={`Abrir ${item.title}`}>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTarget(item.kind, item.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] hover:brightness-110 text-[11px] font-medium shrink-0 cursor-pointer"
                  >
                    <span>Abrir</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
