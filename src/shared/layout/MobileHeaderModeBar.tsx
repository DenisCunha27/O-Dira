import { Home } from 'lucide-react';
import {
  CALENDAR_SECTION_LABELS,
  type ArtModuleId,
  type CalendarSection,
  type LibrarySubTool,
  type LiterarySubTool,
  type MusicSubTool,
  type VisualSubTool,
} from '../../core/types/vault';
import { getModuleAccentCss } from '../../core/registry/workspaceFormats';
import {
  LIBRARY_MODES,
  LITERARY_MODES,
  MUSIC_MODES,
  PONTUAL_MODES,
  VISUAL_MODES,
} from '../../core/registry/moduleModesRegistry';
import { AccessibleTooltip } from '../ui';

interface ModeShortcut {
  id: string;
  label: string;
  icon: typeof Home;
  active: boolean;
  onClick: () => void;
}

export interface MobileHeaderModeBarProps {
  activeArtModule: ArtModuleId;
  visualTool: VisualSubTool;
  onSelectVisualTool: (tool: VisualSubTool) => void;
  literaryTool: LiterarySubTool;
  onSelectLiteraryTool: (tool: LiterarySubTool) => void;
  libraryTool?: LibrarySubTool;
  onSelectLibraryTool?: (tool: LibrarySubTool) => void;
  onClearActiveBook: () => void;
  musicTool: MusicSubTool;
  onSelectMusicTool: (tool: MusicSubTool) => void;
  calendarSection: CalendarSection;
  onNavigateCalendar: (sec: CalendarSection) => void;
}

export function MobileHeaderModeBar({
  activeArtModule,
  visualTool,
  onSelectVisualTool,
  literaryTool,
  onSelectLiteraryTool,
  libraryTool = 'inicio',
  onSelectLibraryTool,
  onClearActiveBook,
  musicTool,
  onSelectMusicTool,
  calendarSection,
  onNavigateCalendar,
}: MobileHeaderModeBarProps) {
  if (activeArtModule === 'base') return null;

  const accent = getModuleAccentCss(activeArtModule);
  let items: ModeShortcut[] = [];

  if (activeArtModule === 'visual') {
    const cur = visualTool === 'edicao' ? 'novo' : visualTool || 'inicio';
    items = VISUAL_MODES.map(({ id, label, shortLabel, icon }) => ({
      id: `vis_${id}`,
      label: shortLabel || label,
      icon,
      active: cur === id,
      onClick: () => onSelectVisualTool(id),
    }));
  } else if (activeArtModule === 'literario') {
    const activeLit =
      literaryTool === 'notas_rapidas' || literaryTool === 'mapa_mental'
        ? 'ideias'
        : literaryTool;
    items = LITERARY_MODES.map(({ id, label, shortLabel, icon }) => ({
      id: `lit_${id}`,
      label: shortLabel || label,
      icon,
      active: activeLit === id,
      onClick: () => onSelectLiteraryTool(id),
    }));
  } else if (activeArtModule === 'biblioteca') {
    items = LIBRARY_MODES.map(({ id, label, shortLabel, icon }) => ({
      id: `bib_${id}`,
      label: shortLabel || label,
      icon,
      active: libraryTool === id,
      onClick: () => {
        onSelectLibraryTool?.(id);
        if (id === 'estante') onClearActiveBook();
      },
    }));
  } else if (activeArtModule === 'musico') {
    items = MUSIC_MODES.map(({ id, label, shortLabel, icon }) => ({
      id: `mus_${id}`,
      label: shortLabel || label,
      icon,
      active: musicTool === id || (id === 'banco_sfx' && musicTool === 'sfx_pasta'),
      onClick: () => onSelectMusicTool(id),
    }));
  } else if (activeArtModule === 'pontual') {
    items = PONTUAL_MODES.map(({ id, icon }) => {
      const isEstudosMatch =
        id === 'cal_estudos' &&
        (calendarSection === 'cal_estudos' ||
          calendarSection === 'cal_horarios' ||
          calendarSection === 'cal_professores');
      return {
        id: `cal_${id}`,
        label: CALENDAR_SECTION_LABELS[id],
        icon,
        active: calendarSection === id || isEstudosMatch,
        onClick: () => onNavigateCalendar(id),
      };
    });
  }

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Atalhos de modos"
      data-testid="mobile-mode-shortcuts"
      className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar px-0.5"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <AccessibleTooltip key={item.id} content={item.label} side="bottom">
            <button
              type="button"
              onClick={item.onClick}
              aria-label={item.label}
              aria-current={item.active ? 'page' : undefined}
              data-testid={`mobile-mode-btn-${item.id}`}
              style={
                item.active
                  ? {
                      backgroundColor: `color-mix(in srgb, ${accent} 18%, transparent)`,
                      borderColor: `color-mix(in srgb, ${accent} 45%, transparent)`,
                      color: accent,
                    }
                  : undefined
              }
              className={`w-9 h-9 inline-flex items-center justify-center rounded-xl border transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.95] shrink-0 cursor-pointer ${
                item.active
                  ? 'shadow-xs'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>
        );
      })}
    </nav>
  );
}
