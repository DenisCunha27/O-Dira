import { Home } from 'lucide-react';
import {
  CALENDAR_SECTION_LABELS,
  type ArtModuleId,
  type CalendarSection,
  type LiterarySubTool,
  type MusicSubTool,
  type VisualSubTool,
} from '../../core/types/vault';
import { getModuleAccentCss } from '../../core/registry/workspaceFormats';
import {
  LITERARY_MODES,
  MUSIC_MODES,
  PONTUAL_MODES,
  VISUAL_MODES,
} from '../../core/registry/moduleModesRegistry';
import { playUiSound } from '../../services/uiSoundService';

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
      onClick: () => {
        playUiSound('switch');
        onSelectVisualTool(id);
      },
    }));
  } else if (activeArtModule === 'literario') {
    items = LITERARY_MODES.map(({ id, label, icon }) => ({
      id: `lit_${id}`,
      label,
      icon,
      active: literaryTool === id,
      onClick: () => {
        playUiSound('switch');
        onSelectLiteraryTool(id);
        if (id === 'biblioteca') onClearActiveBook();
      },
    }));
  } else if (activeArtModule === 'musico') {
    items = MUSIC_MODES.map(({ id, label, shortLabel, icon }) => ({
      id: `mus_${id}`,
      label: shortLabel || label,
      icon,
      active: musicTool === id || (id === 'banco_sfx' && musicTool === 'sfx_pasta'),
      onClick: () => {
        playUiSound('switch');
        onSelectMusicTool(id);
      },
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
        onClick: () => {
          playUiSound('switch');
          onNavigateCalendar(id);
        },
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
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            title={item.label}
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
            className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border transition-all active:scale-[0.95] shrink-0 cursor-pointer ${
              item.active
                ? 'shadow-xs'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
            }`}
          >
            <Icon className="w-[17px] h-[17px]" strokeWidth={item.active ? 2.1 : 1.75} />
          </button>
        );
      })}
    </nav>
  );
}
