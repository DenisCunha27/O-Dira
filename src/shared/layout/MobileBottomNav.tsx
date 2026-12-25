import { MessageCircle, Settings } from 'lucide-react';
import type { ActiveSection, AppSettings, ArtModuleId, Universe } from '../../core/types/vault';
import { ART_MODULES, getModuleAccentCss } from '../../core/registry/workspaceFormats';
import { AccessibleTooltip } from '../ui';

export interface MobileBottomNavProps {
  activeUniverse: Universe | null;
  activeSection: ActiveSection;
  activeArtModule: ArtModuleId;
  showingBase: boolean;
  settings: AppSettings;
  onGoHome: () => void;
  onSelectArtModule: (modId: ArtModuleId) => void;
  onNavigate: (section: ActiveSection) => void;
  onOpenSettings: () => void;
}

export function MobileBottomNav({
  activeUniverse,
  activeSection,
  activeArtModule,
  showingBase,
  settings,
  onGoHome,
  onSelectArtModule,
  onNavigate,
  onOpenSettings,
}: MobileBottomNavProps) {
  const visibleModules = activeUniverse
    ? ART_MODULES
    : ART_MODULES.filter((m) => m.id === 'base');

  const isChatOpen = activeSection === 'chat';
  const isSettingsOpen = activeSection === 'configuracoes';

  return (
    <nav
      aria-label="Navegação principal mobile"
      data-testid="mobile-bottom-nav"
      className="md:hidden shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-1.5 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar z-30"
    >
      {visibleModules.map((mod) => {
        const Icon = mod.icon;
        const modColor = getModuleAccentCss(mod.id);
        const active =
          mod.id === 'base'
            ? !isChatOpen &&
              !isSettingsOpen &&
              (showingBase || activeArtModule === 'base')
            : !isChatOpen && !isSettingsOpen && !showingBase && activeArtModule === mod.id;

        return (
          <AccessibleTooltip key={mod.id} content={mod.label} side="top">
            <button
              type="button"
              onClick={() => {
                if (mod.id === 'base') {
                  onGoHome();
                } else {
                  onNavigate('inicio');
                  onSelectArtModule(mod.id);
                }
              }}
              aria-label={mod.label}
              aria-current={active ? 'page' : undefined}
              data-testid={`mobile-nav-${mod.id}`}
              style={
                active
                  ? {
                      backgroundColor: `color-mix(in srgb, ${modColor} 16%, transparent)`,
                      borderColor: `color-mix(in srgb, ${modColor} 45%, transparent)`,
                      color: modColor,
                    }
                  : undefined
              }
              className={`relative w-9 h-9 inline-flex items-center justify-center shrink-0 rounded-xl border transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.95] cursor-pointer ${
                active
                  ? 'shadow-xs'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-[2px] rounded-full"
                  style={{ backgroundColor: modColor }}
                />
              )}
            </button>
          </AccessibleTooltip>
        );
      })}

      {settings.modules.chat !== false && (
        <AccessibleTooltip content="Chat Global" side="top">
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            aria-label="Chat Global"
            aria-current={isChatOpen ? 'page' : undefined}
            data-testid="mobile-nav-chat"
            className={`relative w-9 h-9 inline-flex items-center justify-center shrink-0 rounded-xl border transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.95] cursor-pointer ${
              isChatOpen
                ? 'bg-[var(--cg-accent-soft)] border-[var(--accent-primary)]/45 text-[var(--cg-accent-text)] shadow-xs'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
            }`}
          >
            <MessageCircle className="w-[18px] h-[18px]" strokeWidth={1.75} />
          </button>
        </AccessibleTooltip>
      )}

      <AccessibleTooltip content="Configurações" side="top">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Configurações"
          aria-current={isSettingsOpen ? 'page' : undefined}
          data-testid="mobile-nav-settings"
          className={`relative w-9 h-9 inline-flex items-center justify-center shrink-0 rounded-xl border transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.95] cursor-pointer ${
            isSettingsOpen
              ? 'bg-[var(--accent-primary)] border-transparent text-[var(--accent-contrast)] shadow-xs'
              : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
          }`}
        >
          <Settings className="w-[18px] h-[18px]" strokeWidth={1.75} />
        </button>
      </AccessibleTooltip>
    </nav>
  );
}
