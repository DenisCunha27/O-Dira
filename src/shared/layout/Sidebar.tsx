import { useMemo, useState, type CSSProperties, type DragEvent } from 'react';
import {
  BookOpen,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  FolderCheck,
  GripVertical,
  HardDrive,
  Home,
  Layers,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CALENDAR_SECTION_LABELS,
  type ActiveSection,
  type AppSettings,
  type ArtModuleId,
  type CalendarSection,
  type GalleryWorkspaceData,
  type LibraryWorkspaceData,
  type LiterarySubTool,
  type MusicSubTool,
  type MusicWorkspaceData,
  type Universe,
  type VisualSubTool,
} from '../../core/types/vault';
import {
  LITERARY_MODES,
  MUSIC_MODES,
  PONTUAL_MODES,
  VISUAL_MODES,
} from '../../core/registry/moduleModesRegistry';
import {
  ART_MODULES,
  getArtModuleMeta,
  getModuleAccentCss,
  getUniverseModules,
  resolveAutoSpaceIcon,
} from '../../core/registry/workspaceFormats';
import { getSectionLabel } from '../../core/data/settingsDefaults';
import type { LocalFolderStatus } from '../../core/store/localFolderDb';
import { DynamicIcon } from '../../core/registry/IconRegistry';
import { useContextMenu, type ContextMenuEntry } from '../ui/ContextMenu';
import { useCustomization } from '../../core/contexts/CustomizationProvider';
import { AccessibleTooltip, BaseModal, Button, Input } from '../ui';
import { playUiSound } from '../../services/uiSoundService';

interface SidebarProps {
  universes: Universe[];
  activeUniverse: Universe | null;
  activeSection: ActiveSection;
  activeArtModule: ArtModuleId;
  showingBase?: boolean;
  mobileOpen: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  settings: AppSettings;
  onCloseMobile: () => void;
  onGoHome: () => void;
  onSwitchUniverse: (id: string) => void;
  onOpenNewUniverse: () => void;
  onRenameUniverse?: (id: string, name: string) => void;
  onDuplicateUniverse?: (id: string) => void;
  onDeleteUniverse?: (id: string) => void;
  onSelectArtModule: (modId: ArtModuleId) => void;
  openModules?: ArtModuleId[];
  onCloseOpenModule?: (modId: ArtModuleId) => void;
  onToggleSpaceModule: (modId: ArtModuleId) => void;
  onNavigate: (section: ActiveSection) => void;
  onOpenSearch: () => void;
  onExportJson: () => void;
  onOpenSettings: () => void;
  onReorderUniverses?: (sourceId: string, targetId: string) => void;
  driveStatus?: {
    connected: boolean;
    hasPending: boolean;
    needsReauth: boolean;
    syncing: boolean;
  };
  onOpenDrive?: () => void;
  localFolderStatus: LocalFolderStatus;
  onPickLocalFolder: (forceNew?: boolean) => void;
  onOpenCrossSpace?: () => void;
  uiSoundOn?: boolean;
  onToggleUiSound?: () => void;
  // Sub-tools per module
  visualTool: VisualSubTool;
  onSelectVisualTool: (tool: VisualSubTool) => void;
  literaryTool: LiterarySubTool;
  onSelectLiteraryTool: (tool: LiterarySubTool) => void;
  libraryData?: LibraryWorkspaceData;
  activeBookId?: string | null;
  onSelectBook?: (id: string | null) => void;
  musicTool: MusicSubTool;
  onSelectMusicTool: (tool: MusicSubTool) => void;
  musicData?: MusicWorkspaceData;
  galleryData?: GalleryWorkspaceData;
  calendarSection?: CalendarSection;
  onNavigateCalendar?: (section: CalendarSection) => void;
}

const VISUAL_NAV = VISUAL_MODES;
const LITERARY_NAV = LITERARY_MODES;
const MUSIC_NAV = MUSIC_MODES;
const CALENDAR_NAV = PONTUAL_MODES;

export function Sidebar({
  universes,
  activeUniverse,
  activeSection,
  activeArtModule,
  showingBase = false,
  mobileOpen,
  collapsed = false,
  onToggleCollapse,
  settings,
  onCloseMobile,
  onGoHome,
  onSwitchUniverse,
  onOpenNewUniverse,
  onRenameUniverse,
  onDuplicateUniverse,
  onDeleteUniverse,
  onSelectArtModule,
  openModules = [],
  onCloseOpenModule,
  onToggleSpaceModule,
  onNavigate,
  onOpenSearch,
  onExportJson,
  onOpenSettings,
  onReorderUniverses,
  driveStatus,
  onOpenDrive,
  localFolderStatus,
  onPickLocalFolder,
  onOpenCrossSpace,
  uiSoundOn = true,
  onToggleUiSound,
  visualTool,
  onSelectVisualTool,
  literaryTool,
  onSelectLiteraryTool,
  libraryData,
  activeBookId,
  onSelectBook,
  musicTool,
  onSelectMusicTool,
  musicData,
  galleryData,
  calendarSection = 'cal_inicio',
  onNavigateCalendar,
}: SidebarProps) {
  const { openMenu } = useContextMenu();
  const customization = useCustomization();
  const [universeMenuOpen, setUniverseMenuOpen] = useState(false);
  const [dragUnivId, setDragUnivId] = useState<string | null>(null);
  const [dropUnivId, setDropUnivId] = useState<string | null>(null);
  const [renamingUniverse, setRenamingUniverse] = useState<Universe | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const isRightSide = settings.chrome.sidebarPosition === 'right';
  const sidebarWidth = Math.max(220, Math.min(340, settings.chrome.sidebarWidth || 256));
  const rawEnabledModules = useMemo(() => getUniverseModules(activeUniverse), [activeUniverse]);
  const enabledModules = useMemo(
    () =>
      customization
        ? customization.orderItems('sidebar_modules', rawEnabledModules, (m) => m)
        : rawEnabledModules,
    [customization, rawEnabledModules]
  );
  const activeSpaceIcon = activeUniverse
    ? activeUniverse.autoIcon || resolveAutoSpaceIcon(enabledModules)
    : 'compass';
  const activeModMeta = getArtModuleMeta(activeArtModule);
  const hasInicioModule = Boolean(activeUniverse && rawEnabledModules.includes('base'));
  const homeShortcutTooltip = hasInicioModule
    ? 'Ir para o Início deste espaço'
    : 'Ir para a Base (criar ou gerenciar espaços)';
  const isChatOpen = activeSection === 'chat';
  const isSettingsOpen = activeSection === 'configuracoes';

  const handleUnivDragStart = (e: DragEvent, id: string) => {
    e.stopPropagation();
    setDragUnivId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const openUniverseContextMenu = (e: React.MouseEvent, u: Universe, _iconName: string) => {
    if (e.shiftKey) return;
    const entries: ContextMenuEntry[] = [
      ...(onRenameUniverse
        ? [
            {
              id: `ctx_univ_rename_${u.id}`,
              label: 'Renomear',
              icon: <Pencil className="w-3.5 h-3.5" />,
              onSelect: () => {
                setRenamingUniverse(u);
                setRenameDraft(u.name);
              },
            } as ContextMenuEntry,
          ]
        : []),
      {
        id: `ctx_univ_dup_${u.id}`,
        label: 'Duplicar',
        icon: <Copy className="w-3.5 h-3.5" />,
        onSelect: () => {
          if (onDuplicateUniverse) {
            onDuplicateUniverse(u.id);
          } else {
            onOpenNewUniverse();
          }
        },
      },
      {
        id: `ctx_univ_custom_${u.id}`,
        label: 'Aparência & Temas',
        icon: <Sparkles className="w-3.5 h-3.5" />,
        onSelect: () => onOpenSettings(),
      },
    ];

    if (onDeleteUniverse && universes.length > 1) {
      entries.push(
        { type: 'divider', id: `ctx_univ_div_${u.id}` },
        {
          id: `ctx_univ_del_${u.id}`,
          label: 'Excluir espaço',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          danger: true,
          onSelect: () => onDeleteUniverse(u.id),
        }
      );
    }

    openMenu(e, entries, u.name);
  };

  const openShortcutContextMenu = (
    e: React.MouseEvent,
    opts: {
      customId: string;
      defaultLabel: string;
      defaultIcon: string;
      onDuplicate?: () => void;
      duplicateLabel?: string;
      onDelete?: () => void;
      deleteLabel?: string;
    }
  ) => {
    if (e.shiftKey) return;
    const entries: ContextMenuEntry[] = [
      ...(opts.onDuplicate
        ? [
            {
              id: `ctx_sc_dup_${opts.customId}`,
              label: opts.duplicateLabel || 'Duplicar',
              icon: <Copy className="w-3.5 h-3.5" />,
              onSelect: opts.onDuplicate,
            } as ContextMenuEntry,
          ]
        : []),
      {
        id: `ctx_sc_custom_${opts.customId}`,
        label: 'Aparência & Temas',
        icon: <Sparkles className="w-3.5 h-3.5" />,
        onSelect: () => onOpenSettings(),
      },
      ...(opts.onDelete
        ? [
            { type: 'divider', id: `ctx_sc_div_${opts.customId}` } as ContextMenuEntry,
            {
              id: `ctx_sc_del_${opts.customId}`,
              label: opts.deleteLabel || 'Excluir',
              icon: <Trash2 className="w-3.5 h-3.5" />,
              danger: true,
              onSelect: opts.onDelete,
            } as ContextMenuEntry,
          ]
        : []),
    ];

    openMenu(e, entries, opts.defaultLabel);
  };

  const openSidebarBgMenu = (e: React.MouseEvent) => {
    if (e.shiftKey) return;
    const entries: ContextMenuEntry[] = [
      {
        id: 'sb_new_univ',
        label: 'Novo espaço',
        icon: <Plus className="w-3.5 h-3.5" />,
        onSelect: onOpenNewUniverse,
      },
      {
        id: 'sb_chat',
        label: 'Abrir Chat Global',
        icon: <MessageCircle className="w-3.5 h-3.5" />,
        onSelect: () => onNavigate('chat'),
      },
      { type: 'divider', id: 'sb_div' },
      {
        id: 'sb_settings',
        label: 'Configurações',
        icon: <Settings className="w-3.5 h-3.5" />,
        onSelect: onOpenSettings,
      },
    ];
    openMenu(e, entries, settings.identity.brandName || 'O-Dirã');
  };

  const sidebarContent = (
    <aside
      onContextMenu={openSidebarBgMenu}
      style={{ width: `${sidebarWidth}px` }}
      className={`flex flex-col h-full bg-[var(--cg-sidebar)] text-[var(--text-primary)] ${
        isRightSide ? 'border-l' : 'border-r'
      } border-[var(--border-subtle)] select-none`}
    >
      {/* Topo: Busca rápida ao lado do botão de recolher a sidebar */}
      <div className="px-3 pt-3 pb-2.5 border-b border-[var(--border-subtle)] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <AccessibleTooltip
            content="Buscar em todos os espaços, módulos e comandos"
            shortcut={settings.interaction.enableKeyboardShortcuts ? 'Ctrl K' : undefined}
            side="right"
          >
            <button
              type="button"
              onClick={() => {
                onOpenSearch();
                onCloseMobile();
              }}
              data-custom-id="sb:search"
              data-custom-label="Buscar"
              data-custom-icon="search"
              className="flex-1 min-w-0 h-[34px] flex items-center justify-between gap-2 px-2.5 text-xs text-[var(--text-secondary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg hover:text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Buscar</span>
              </span>
              {settings.interaction.enableKeyboardShortcuts && (
                <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0">
                  Ctrl K
                </kbd>
              )}
            </button>
          </AccessibleTooltip>

          {onToggleCollapse && (
            <AccessibleTooltip content="Recolher barra lateral" shortcut="Ctrl+\" side="right">
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Recolher barra lateral"
                className="hidden md:inline-flex items-center justify-center w-[34px] h-[34px] shrink-0 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-lg active:scale-[0.97] transition-all cursor-pointer"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </AccessibleTooltip>
          )}
          <AccessibleTooltip content="Fechar menu lateral" side="left">
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Fechar menu lateral"
              className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>

        {/* Chat Global + Seletor de Espaço (no lugar onde ficava a search bar) */}
        <div className="flex items-center gap-1.5">
          {settings.modules.chat !== false && (
            <AccessibleTooltip
              title="Chat Global"
              content="Conversar em tempo real, compartilhar obras e convidar para jogos"
              side={isRightSide ? 'left' : 'right'}
            >
              <button
                type="button"
                onClick={() => {
                  onNavigate('chat');
                  onCloseMobile();
                }}
                aria-current={isChatOpen ? 'page' : undefined}
                aria-label="Chat Global"
                data-custom-id="sb:chat"
                data-custom-label="Chat Global"
                data-custom-icon="message-circle"
                className={`w-[34px] h-[34px] shrink-0 flex items-center justify-center rounded-lg border transition-colors cursor-pointer active:scale-[0.97] ${
                  isChatOpen
                    ? 'bg-[var(--cg-accent-soft)] border-[var(--accent-primary)]/50 text-[var(--cg-accent-text)] shadow-xs'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--hover-tint)] shadow-[var(--surface-top-highlight)]'
                }`}
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
              </button>
            </AccessibleTooltip>
          )}

          <div className="relative flex-1 min-w-0">
            {activeUniverse ? (
              <>
                <AccessibleTooltip
                  title={activeUniverse.name}
                  content="Trocar de espaço ou criar um novo espaço"
                  side={isRightSide ? 'left' : 'right'}
                >
                  <button
                    type="button"
                    onClick={() => setUniverseMenuOpen((v) => !v)}
                    onContextMenu={(e) =>
                      openUniverseContextMenu(e, activeUniverse, activeSpaceIcon)
                    }
                    aria-label={`Espaço ativo: ${activeUniverse.name}. Clique para trocar ou criar espaço`}
                    aria-expanded={universeMenuOpen}
                    className="w-full h-[34px] flex items-center justify-between gap-2 px-2.5 text-xs font-medium rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] shadow-[var(--surface-top-highlight)] hover:border-[var(--accent-primary)]/60 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <DynamicIcon
                        name={activeSpaceIcon}
                        className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0"
                      />
                      <span className="truncate">{activeUniverse.name}</span>
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                  </button>
                </AccessibleTooltip>

                {universeMenuOpen && (
                  <div className="absolute left-0 right-0 mt-1 z-30 bg-[var(--bg-surface-elevated)]/95 backdrop-blur-md border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-elevated)] py-1 odira-popover-enter">
                    {universes.map((u) => {
                      const mods = getUniverseModules(u);
                      const uIcon = u.autoIcon || resolveAutoSpaceIcon(mods);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          draggable={Boolean(onReorderUniverses)}
                          onDragStart={(e) => handleUnivDragStart(e, u.id)}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (dropUnivId !== u.id) setDropUnivId(u.id);
                          }}
                          onDragLeave={() => {
                            if (dropUnivId === u.id) setDropUnivId(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const src = dragUnivId || e.dataTransfer.getData('text/plain');
                            if (src && src !== u.id) onReorderUniverses?.(src, u.id);
                            setDragUnivId(null);
                            setDropUnivId(null);
                          }}
                          onDragEnd={() => {
                            setDragUnivId(null);
                            setDropUnivId(null);
                          }}
                          onClick={() => {
                            onSwitchUniverse(u.id);
                            setUniverseMenuOpen(false);
                            onCloseMobile();
                          }}
                          onContextMenu={(e) => openUniverseContextMenu(e, u, uIcon)}
                          className={`w-full flex items-center gap-2 text-left px-3 py-1.5 text-xs transition-colors border-t-2 ${
                            dropUnivId === u.id && dragUnivId !== u.id
                              ? 'border-[var(--cg-accent)]'
                              : 'border-transparent'
                          } ${
                            u.id === activeUniverse.id
                              ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                              : 'text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                          }`}
                        >
                          <DynamicIcon
                            name={uIcon}
                            className="w-3.5 h-3.5 opacity-80 shrink-0"
                          />
                          <span className="truncate flex-1">{u.name}</span>
                          {onReorderUniverses && universes.length > 1 && (
                            <GripVertical className="w-3 h-3 opacity-35 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                    <div className="my-1 border-t border-[var(--border-subtle)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setUniverseMenuOpen(false);
                        onOpenNewUniverse();
                      }}
                      className="w-full flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--cg-accent-text)] hover:bg-[var(--hover-tint)] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Novo espaço
                    </button>
                  </div>
                )}
              </>
            ) : (
              <AccessibleTooltip
                title="Criar espaço"
                content="Crie seu primeiro espaço de trabalho"
                side={isRightSide ? 'left' : 'right'}
              >
                <button
                  type="button"
                  onClick={() => {
                    onOpenNewUniverse();
                    onCloseMobile();
                  }}
                  aria-label="Criar primeiro espaço"
                  className="w-full h-[34px] flex items-center justify-between gap-2 px-2.5 text-xs font-medium rounded-lg bg-[var(--bg-surface)] border border-dashed border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--cg-accent-text)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
                >
                  <span className="truncate">Criar Espaço 1</span>
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                </button>
              </AccessibleTooltip>
            )}
          </div>
        </div>
      </div>

      {/* Conteúdo rolável: Acesso ao Início + Modos do módulo ativo */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-3 odira-scroll">
        {activeUniverse && (
          <>
            {/* Atalho limpo para o Início (central de módulos) */}
            {(() => {
              const baseColor = getModuleAccentCss('base');
              const isInicioActive =
                !isChatOpen && !isSettingsOpen && !showingBase && activeArtModule === 'base';
              return (
                <button
                  type="button"
                  onClick={() => {
                    onGoHome();
                    onCloseMobile();
                  }}
                  aria-current={isInicioActive ? 'page' : undefined}
                  style={
                    isInicioActive
                      ? {
                          backgroundColor: `color-mix(in srgb, ${baseColor} 14%, transparent)`,
                          borderColor: `color-mix(in srgb, ${baseColor} 45%, transparent)`,
                        }
                      : undefined
                  }
                  className={`relative w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-[13px] rounded-xl border transition-colors cursor-pointer ${
                    isInicioActive
                      ? 'text-[var(--text-primary)] font-semibold'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                  }`}
                >
                  {isInicioActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full"
                      style={{ backgroundColor: baseColor }}
                    />
                  )}
                  <Home
                    className="w-4 h-4 shrink-0"
                    strokeWidth={isInicioActive ? 2 : 1.75}
                    style={{ color: baseColor }}
                  />
                  <span className="truncate">Início</span>
                </button>
              );
            })()}

            {/* Módulos abertos como janelas (com botão X para fechar sem remover do espaço) */}
            {openModules.length > 0 && (
              <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
                {openModules.map((modId) => {
                    const modMeta = getArtModuleMeta(modId);
                    const ModIcon = modMeta.icon;
                    const modColor = getModuleAccentCss(modId);
                    const isModActive =
                      !isChatOpen && !isSettingsOpen && !showingBase && activeArtModule === modId;

                    const subTabBtnClass = (active: boolean) =>
                      `relative w-full flex items-center gap-2.5 px-3 py-2 min-h-[38px] text-[13px] rounded-xl border transition-all whitespace-nowrap cursor-pointer ${
                        active
                          ? 'text-[var(--text-primary)] font-semibold'
                          : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                      }`;

                    const subTabBtnStyle = (
                      active: boolean,
                      baseStyle?: CSSProperties
                    ): CSSProperties => ({
                      ...baseStyle,
                      ...(active
                        ? {
                            backgroundColor: `color-mix(in srgb, ${modColor} 14%, transparent)`,
                            borderColor: `color-mix(in srgb, ${modColor} 38%, transparent)`,
                          }
                        : {}),
                    });

                    return (
                      <div key={modId} className="space-y-1.5" data-testid={`sidebar-open-mod-${modId}`}>
                        <div
                          className={`group/win relative flex items-center gap-1 rounded-xl border transition-colors ${
                            isModActive
                              ? 'text-[var(--text-primary)] font-semibold'
                              : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                          }`}
                          style={
                            isModActive
                              ? {
                                  backgroundColor: `color-mix(in srgb, ${modColor} 12%, transparent)`,
                                  borderColor: `color-mix(in srgb, ${modColor} 38%, transparent)`,
                                }
                              : undefined
                          }
                        >
                          {isModActive && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full"
                              style={{ backgroundColor: modColor }}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onNavigate('inicio');
                              onSelectArtModule(modId);
                              onCloseMobile();
                            }}
                            aria-current={isModActive ? 'page' : undefined}
                            aria-label={`Abrir janela ${modMeta.label}`}
                            className="flex-1 min-w-0 flex items-center gap-2.5 pl-3 pr-1 py-2 min-h-[38px] text-[13px] text-left cursor-pointer"
                          >
                            <ModIcon
                              className="w-4 h-4 shrink-0"
                              strokeWidth={isModActive ? 2 : 1.75}
                              style={{ color: modColor }}
                            />
                            <span className="truncate">{modMeta.label}</span>
                          </button>

                          {onCloseOpenModule && (
                            <AccessibleTooltip content={`Fechar ${modMeta.label}`} side="right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playUiSound('click');
                                  onCloseOpenModule(modId);
                                }}
                                aria-label={`Fechar ${modMeta.label}`}
                                data-testid={`sidebar-close-mod-${modId}`}
                                className="mr-1.5 w-6 h-6 rounded-lg flex items-center justify-center text-[var(--text-secondary)]/75 hover:text-[var(--text-primary)] hover:bg-black/15 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </AccessibleTooltip>
                          )}
                        </div>

                        {isModActive && (
                          <div className="pl-2 space-y-1">
                            {(() => {
                              const activeModColor = modColor;
                              return (
                                <>
                {modId === 'visual' && (
                  <nav aria-label="Ferramentas de Visual" className="space-y-1">
                    {VISUAL_NAV.map(({ id, label, icon: Icon }) => {
                      const cMeta = customization?.getElementMeta(`sb_vis:${id}`, { label });
                      if (cMeta?.hidden) return null;
                      const active = !isChatOpen && !isSettingsOpen && visualTool === id;
                      const count = id === 'galeria' ? galleryData?.items.length || 0 : 0;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onNavigate('inicio');
                            onSelectVisualTool(id);
                            onCloseMobile();
                          }}
                          onContextMenu={(e) =>
                            openShortcutContextMenu(e, {
                              customId: `sb_vis:${id}`,
                              defaultLabel: label,
                              defaultIcon: 'palette',
                            })
                          }
                          aria-label={cMeta?.ariaTitle || label}
                          data-custom-id={`sb_vis:${id}`}
                          data-custom-label={label}
                          data-custom-icon="palette"
                          style={subTabBtnStyle(active, cMeta?.style)}
                          className={subTabBtnClass(active)}
                        >
                          {cMeta?.override?.icon ? (
                            <DynamicIcon
                              name={cMeta.override.icon}
                              className="w-[18px] h-[18px] shrink-0"
                              style={{ color: active ? activeModColor : undefined, opacity: active ? 1 : 0.8 }}
                            />
                          ) : (
                            <Icon
                              className="w-[18px] h-[18px] shrink-0"
                              strokeWidth={active ? 2 : 1.7}
                              style={{ color: active ? activeModColor : undefined, opacity: active ? 1 : 0.8 }}
                            />
                          )}
                          <span className="cg-legend truncate">{cMeta?.label || label}</span>
                          {count > 0 && (
                            <span className="ml-auto font-mono text-[11px] tabular-nums opacity-65">
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                )}

                {modId === 'literario' && (
                  <div className="space-y-2">
                    <nav aria-label="Ferramentas Literárias" className="space-y-1">
                      {LITERARY_NAV.map(({ id, label, icon: Icon }) => {
                        const cMeta = customization?.getElementMeta(`sb_lit:${id}`, { label });
                        if (cMeta?.hidden) return null;
                        const active = !isChatOpen && !isSettingsOpen && literaryTool === id;
                        const count = id === 'biblioteca' ? libraryData?.books.length || 0 : 0;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              onNavigate('inicio');
                              onSelectLiteraryTool(id);
                              if (id === 'biblioteca') onSelectBook?.(null);
                              onCloseMobile();
                            }}
                            onContextMenu={(e) =>
                              openShortcutContextMenu(e, {
                                customId: `sb_lit:${id}`,
                                defaultLabel: label,
                                defaultIcon: 'book-open',
                              })
                            }
                            aria-label={cMeta?.ariaTitle || label}
                            data-custom-id={`sb_lit:${id}`}
                            data-custom-label={label}
                            data-custom-icon="book-open"
                            style={subTabBtnStyle(active, cMeta?.style)}
                            className={subTabBtnClass(active)}
                          >
                            {cMeta?.override?.icon ? (
                              <DynamicIcon
                                name={cMeta.override.icon}
                                className="w-[18px] h-[18px] shrink-0"
                                style={{ color: active ? activeModColor : undefined, opacity: active ? 1 : 0.8 }}
                              />
                            ) : (
                              <Icon
                                className="w-[18px] h-[18px] shrink-0"
                                strokeWidth={active ? 2 : 1.7}
                                style={{ color: active ? activeModColor : undefined, opacity: active ? 1 : 0.8 }}
                              />
                            )}
                            <span className="cg-legend truncate">{cMeta?.label || label}</span>
                            {count > 0 && (
                              <span className="ml-auto font-mono text-[11px] tabular-nums opacity-70">
                                {count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </nav>

                    {literaryTool === 'biblioteca' && libraryData && libraryData.books.length > 0 && (
                      <div className="space-y-0.5 pt-1.5 border-t border-[var(--border-subtle)]/70">
                        <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Estante</div>
                        {libraryData.books.slice(0, 6).map((b) => (
                          <AccessibleTooltip key={b.id} content={b.title} side={isRightSide ? 'left' : 'right'}>
                            <button
                              type="button"
                              onClick={() => {
                                onNavigate('inicio');
                                onSelectLiteraryTool('biblioteca');
                                onSelectBook?.(b.id);
                                onCloseMobile();
                              }}
                              aria-label={b.title}
                              style={
                                activeBookId === b.id
                                  ? {
                                      backgroundColor: `color-mix(in srgb, ${activeModColor} 14%, transparent)`,
                                      color: activeModColor,
                                    }
                                  : undefined
                              }
                              className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg text-left cursor-pointer ${
                                activeBookId === b.id
                                  ? 'font-medium'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-65" />
                              <span className="truncate">{b.title}</span>
                            </button>
                          </AccessibleTooltip>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {modId === 'musico' && (
                  <nav aria-label="Ferramentas de Músico" className="space-y-1">
                    {MUSIC_NAV.map(({ id, label, icon: Icon }) => {
                      const cMeta = customization?.getElementMeta(`sb_mus:${id}`, { label });
                      if (cMeta?.hidden) return null;
                      const active =
                        !isChatOpen &&
                        !isSettingsOpen &&
                        (musicTool === id || (id === 'banco_sfx' && musicTool === 'sfx_pasta'));
                      const count =
                        id === 'albuns'
                          ? musicData?.albums.length || 0
                          : id === 'banco_sfx'
                          ? musicData?.sfxItems.length || 0
                          : 0;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onNavigate('inicio');
                            onSelectMusicTool(id);
                            onCloseMobile();
                          }}
                          onContextMenu={(e) =>
                            openShortcutContextMenu(e, {
                              customId: `sb_mus:${id}`,
                              defaultLabel: label,
                              defaultIcon: 'music',
                            })
                          }
                          aria-label={cMeta?.ariaTitle || label}
                          data-custom-id={`sb_mus:${id}`}
                          data-custom-label={label}
                          data-custom-icon="music"
                          style={subTabBtnStyle(active, cMeta?.style)}
                          className={subTabBtnClass(active)}
                        >
                          {cMeta?.override?.icon ? (
                            <DynamicIcon
                              name={cMeta.override.icon}
                              className="w-[18px] h-[18px] shrink-0"
                              style={{ color: active ? activeModColor : undefined, opacity: active ? 1 : 0.8 }}
                            />
                          ) : (
                            <Icon
                              className="w-[18px] h-[18px] shrink-0"
                              strokeWidth={active ? 2 : 1.7}
                              style={{ color: active ? activeModColor : undefined, opacity: active ? 1 : 0.8 }}
                            />
                          )}
                          <span className="cg-legend truncate">{cMeta?.label || label}</span>
                          {count > 0 && (
                            <span className="ml-auto font-mono text-[11px] tabular-nums opacity-70">
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                )}

                {modId === 'pontual' && (
                  <div className="space-y-2">
                    <nav aria-label="Seções de Pontual" className="space-y-1">
                      {CALENDAR_NAV.map(({ id, icon: Icon }) => {
                        const label = CALENDAR_SECTION_LABELS[id];
                        const cMeta = customization?.getElementMeta(`sb_cal:${id}`, { label });
                        if (cMeta?.hidden) return null;
                        const isEstudosMatch =
                          id === 'cal_estudos' &&
                          (calendarSection === 'cal_estudos' ||
                            calendarSection === 'cal_horarios' ||
                            calendarSection === 'cal_professores');
                        const active =
                          !isChatOpen &&
                          !isSettingsOpen &&
                          (calendarSection === id || isEstudosMatch);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              onNavigate('inicio');
                              onNavigateCalendar?.(id);
                              onCloseMobile();
                            }}
                            onContextMenu={(e) =>
                              openShortcutContextMenu(e, {
                                customId: `sb_cal:${id}`,
                                defaultLabel: label,
                                defaultIcon: 'calendar',
                              })
                            }
                            aria-label={cMeta?.ariaTitle || label}
                            data-custom-id={`sb_cal:${id}`}
                            data-custom-label={label}
                            data-custom-icon="calendar"
                            style={subTabBtnStyle(active, cMeta?.style)}
                            className={subTabBtnClass(active)}
                          >
                            {cMeta?.override?.icon ? (
                              <DynamicIcon
                                name={cMeta.override.icon}
                                className="w-[18px] h-[18px] shrink-0"
                                style={{ color: active ? activeModColor : undefined, opacity: active ? 1 : 0.8 }}
                              />
                            ) : (
                              <Icon
                                className="w-[18px] h-[18px] shrink-0"
                                strokeWidth={active ? 2 : 1.7}
                                style={{ color: active ? activeModColor : undefined, opacity: active ? 1 : 0.8 }}
                              />
                            )}
                            <span className="cg-legend truncate">{cMeta?.label || label}</span>
                          </button>
                        );
                      })}
                    </nav>
                  </div>
                )}
                                </>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
            )}
          </>
        )}

      </div>

      {/* Rodapé equilibrado em grade: Configurações, Ativos do cofre, Som, Nuvem, Pasta Local */}
      <div className="px-2 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/40">
        <div className="grid grid-flow-col auto-cols-fr gap-1 items-center">
          <AccessibleTooltip
            title={getSectionLabel(settings, 'configuracoes')}
            content="Temas, sincronização na nuvem e cautela"
            side="top"
          >
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onCloseMobile();
              }}
              aria-label={`Abrir ${getSectionLabel(settings, 'configuracoes')}`}
              className={`min-h-[38px] md:min-h-[34px] w-full flex items-center justify-center rounded-lg transition-all active:scale-[0.97] cursor-pointer ${
                isSettingsOpen
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <DynamicIcon
                name={settings.icons.sections.configuracoes || 'settings'}
                className="w-[17px] h-[17px]"
              />
            </button>
          </AccessibleTooltip>

          {activeUniverse && onOpenCrossSpace && (
            <AccessibleTooltip
              title="Ativos do Cofre"
              content="Abrir itens e obras de outros espaços"
              side="top"
            >
              <button
                type="button"
                onClick={() => {
                  onOpenCrossSpace();
                  onCloseMobile();
                }}
                aria-label="Abrir ativos de outros espaços"
                className="min-h-[38px] md:min-h-[34px] w-full flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer"
              >
                <Layers className="w-[17px] h-[17px]" strokeWidth={1.75} />
              </button>
            </AccessibleTooltip>
          )}

          {onToggleUiSound && (
            <AccessibleTooltip
              title="Sons da Interface"
              content={uiSoundOn ? 'Sons UI ativados (clique para silenciar)' : 'Sons UI silenciados'}
              side="top"
            >
              <button
                type="button"
                onClick={onToggleUiSound}
                aria-label={uiSoundOn ? 'Silenciar sons da interface' : 'Ativar sons da interface'}
                aria-pressed={uiSoundOn}
                className={`min-h-[38px] md:min-h-[34px] w-full flex items-center justify-center rounded-lg active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer ${
                  uiSoundOn
                    ? 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                    : 'text-[var(--text-secondary)]/55 hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                }`}
              >
                {uiSoundOn ? (
                  <Volume2 className="w-[17px] h-[17px]" strokeWidth={1.75} />
                ) : (
                  <VolumeX className="w-[17px] h-[17px]" strokeWidth={1.75} />
                )}
              </button>
            </AccessibleTooltip>
          )}

          <AccessibleTooltip
            title="Backup Rápido (.json)"
            content="Exportar cópia completa do cofre local"
            side="top"
          >
            <button
              type="button"
              onClick={() => {
                onExportJson();
                onCloseMobile();
              }}
              aria-label="Exportar backup JSON do cofre"
              className="min-h-[38px] md:min-h-[34px] w-full flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer"
            >
              <Download className="w-[17px] h-[17px]" strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>

          {onOpenDrive && (
            <AccessibleTooltip
              title="Sincronizar na Nuvem"
              content={
                driveStatus?.connected
                  ? driveStatus.syncing
                    ? 'Sincronizando alterações com o Google Drive...'
                    : 'Conectado ao Google Drive'
                  : driveStatus?.needsReauth
                    ? 'Reconectar permissão do Google Drive'
                    : 'Conectar conta Google para sincronizar na nuvem'
              }
              side="top"
            >
              <button
                type="button"
                onClick={() => {
                  onOpenDrive();
                  onCloseMobile();
                }}
                aria-label="Sincronizar na nuvem"
                className="relative min-h-[38px] md:min-h-[34px] w-full flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-all cursor-pointer"
              >
                <Cloud
                  className={`w-[17px] h-[17px] ${
                    driveStatus?.connected
                      ? 'text-emerald-500 dark:text-emerald-400'
                      : driveStatus?.needsReauth
                        ? 'text-amber-500 dark:text-amber-400'
                        : ''
                  }`}
                  strokeWidth={1.75}
                />
                {driveStatus?.hasPending && (
                  <span className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </button>
            </AccessibleTooltip>
          )}

          {localFolderStatus.supported && (
            <AccessibleTooltip
              title="Pasta local no PC"
              content={
                localFolderStatus.hasHandle
                  ? `Vinculada a: ${localFolderStatus.folderName || 'pasta selecionada'}`
                  : 'Vincular uma pasta local no computador para cópia automática'
              }
              side="top"
            >
              <button
                type="button"
                onClick={() => onPickLocalFolder(!localFolderStatus.hasHandle)}
                aria-label="Gerenciar pasta local no computador"
                className="min-h-[38px] md:min-h-[34px] w-full flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-all cursor-pointer"
              >
                {localFolderStatus.hasHandle && localFolderStatus.permission === 'granted' ? (
                  <FolderCheck className="w-[17px] h-[17px] text-emerald-500 dark:text-emerald-400" strokeWidth={1.75} />
                ) : (
                  <HardDrive className="w-[17px] h-[17px]" strokeWidth={1.75} />
                )}
              </button>
            </AccessibleTooltip>
          )}
        </div>
      </div>
    </aside>
  );

  const railPillClass = isRightSide
    ? 'absolute right-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-l-full bg-[var(--accent-primary)]'
    : 'absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-[var(--accent-primary)]';

  const collapsedSubTabs = useMemo(() => {
    if (!activeUniverse || showingBase || isChatOpen || isSettingsOpen || activeArtModule === 'base') {
      return [];
    }
    if (activeArtModule === 'visual') {
      return VISUAL_NAV.map((item) => {
        const cMeta = customization?.getElementMeta(`sb_vis:${item.id}`, { label: item.label });
        if (cMeta?.hidden) return null;
        return {
          id: `vis_${item.id}`,
          label: cMeta?.label || item.label,
          icon: item.icon,
          overrideIcon: cMeta?.override?.icon,
          active: visualTool === item.id,
          onClick: () => {
            onNavigate('inicio');
            onSelectVisualTool(item.id);
          },
        };
      }).filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    if (activeArtModule === 'literario') {
      return LITERARY_NAV.map((item) => {
        const cMeta = customization?.getElementMeta(`sb_lit:${item.id}`, { label: item.label });
        if (cMeta?.hidden) return null;
        return {
          id: `lit_${item.id}`,
          label: cMeta?.label || item.label,
          icon: item.icon,
          overrideIcon: cMeta?.override?.icon,
          active: literaryTool === item.id,
          onClick: () => {
            onNavigate('inicio');
            onSelectLiteraryTool(item.id);
            if (item.id === 'biblioteca') onSelectBook?.(null);
          },
        };
      }).filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    if (activeArtModule === 'musico') {
      return MUSIC_NAV.map((item) => {
        const cMeta = customization?.getElementMeta(`sb_mus:${item.id}`, { label: item.label });
        if (cMeta?.hidden) return null;
        return {
          id: `mus_${item.id}`,
          label: cMeta?.label || item.label,
          icon: item.icon,
          overrideIcon: cMeta?.override?.icon,
          active: musicTool === item.id,
          onClick: () => {
            onNavigate('inicio');
            onSelectMusicTool(item.id);
          },
        };
      }).filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    if (activeArtModule === 'pontual') {
      return CALENDAR_NAV.map((item) => {
        const label = CALENDAR_SECTION_LABELS[item.id];
        const cMeta = customization?.getElementMeta(`sb_cal:${item.id}`, { label });
        if (cMeta?.hidden) return null;
        const isEstudosMatch =
          item.id === 'cal_estudos' &&
          (calendarSection === 'cal_estudos' ||
            calendarSection === 'cal_horarios' ||
            calendarSection === 'cal_professores');
        return {
          id: `cal_${item.id}`,
          label: cMeta?.label || label,
          icon: item.icon,
          overrideIcon: cMeta?.override?.icon,
          active: calendarSection === item.id || isEstudosMatch,
          onClick: () => {
            onNavigate('inicio');
            onNavigateCalendar?.(item.id);
          },
        };
      }).filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    return [];
  }, [
    activeArtModule,
    activeUniverse,
    calendarSection,
    customization,
    isChatOpen,
    isSettingsOpen,
    literaryTool,
    musicTool,
    onNavigate,
    onNavigateCalendar,
    onSelectBook,
    onSelectLiteraryTool,
    onSelectMusicTool,
    onSelectVisualTool,
    showingBase,
    visualTool,
  ]);

  const activeModColorForRail = getModuleAccentCss(activeArtModule);

  const collapsedRailContent = (
    <aside
      onContextMenu={openSidebarBgMenu}
      className={`w-[68px] flex flex-col items-center h-full bg-[var(--cg-sidebar)] text-[var(--text-primary)] ${
        isRightSide ? 'border-l' : 'border-r'
      } border-[var(--border-subtle)] select-none py-3 gap-2`}
    >
      {/* Topo recolhido: Expandir + Busca */}
      <div className="flex flex-col items-center gap-1.5 pb-2 border-b border-[var(--border-subtle)] w-full px-1.5">
        {onToggleCollapse && (
          <AccessibleTooltip
            content="Expandir barra lateral"
            shortcut="Ctrl+\"
            side={isRightSide ? 'left' : 'right'}
            delayMs={200}
          >
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expandir barra lateral"
              className="w-10 h-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-all cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        )}

        <AccessibleTooltip
          content="Buscar em todos os espaços, módulos e comandos"
          shortcut={settings.interaction.enableKeyboardShortcuts ? 'Ctrl K' : undefined}
          side={isRightSide ? 'left' : 'right'}
          delayMs={200}
        >
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Abrir busca global"
            className="w-10 h-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </AccessibleTooltip>
      </div>

      {/* Chat + Ícone do Espaço Ativo */}
      <div className="pb-2 border-b border-[var(--border-subtle)] w-full flex flex-col items-center gap-1.5 px-1.5">
        {settings.modules.chat !== false && (
          <AccessibleTooltip
            title="Chat Global"
            content="Conversar em tempo real, compartilhar obras e convidar para jogos"
            side={isRightSide ? 'left' : 'right'}
            delayMs={200}
          >
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              aria-label="Chat Global"
              aria-current={isChatOpen ? 'page' : undefined}
              className={`w-10 h-9 rounded-lg flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer ${
                isChatOpen
                  ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--accent-primary)]/40'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <MessageCircle className="w-[17px] h-[17px]" strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>
        )}

        {activeUniverse && (
          <AccessibleTooltip
            content={`Espaço: ${activeUniverse.name} (clique para expandir)`}
            side={isRightSide ? 'left' : 'right'}
            delayMs={200}
          >
            <button
              type="button"
              onClick={() => {
                if (onToggleCollapse) onToggleCollapse();
                setUniverseMenuOpen(true);
              }}
              aria-label={`Espaço ativo: ${activeUniverse.name}`}
              className="w-10 h-10 rounded-xl flex items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)]/50 active:scale-[0.97] transition-all cursor-pointer"
            >
              <DynamicIcon name={activeSpaceIcon} className="w-[18px] h-[18px] text-[var(--text-primary)]" />
            </button>
          </AccessibleTooltip>
        )}
      </div>

      {/* Início + Modos do módulo ativo */}
      <div className="flex-1 min-h-0 overflow-y-auto w-full flex flex-col items-center gap-1.5 py-1 odira-scroll">
        {activeUniverse && (() => {
          const baseColor = getModuleAccentCss('base');
          const isInicioActive = activeSection === 'inicio' && !showingBase && activeArtModule === 'base';
          return (
            <div className="relative w-full flex justify-center shrink-0">
              {isInicioActive && (
                <span
                  aria-hidden="true"
                  className={railPillClass}
                  style={{ backgroundColor: baseColor }}
                />
              )}
              <AccessibleTooltip
                title="Início"
                content="Voltar à tela inicial de módulos"
                side={isRightSide ? 'left' : 'right'}
                delayMs={200}
              >
                <button
                  type="button"
                  onClick={onGoHome}
                  aria-label="Início"
                  aria-current={isInicioActive ? 'page' : undefined}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer border ${
                    isInicioActive
                      ? 'bg-[var(--bg-surface)] border-[var(--odira-mod-base-color)]/50 shadow-sm'
                      : 'border-transparent hover:bg-[var(--hover-tint)]'
                  }`}
                >
                  <Home className="w-5 h-5" style={{ color: baseColor }} strokeWidth={isInicioActive ? 2 : 1.75} />
                </button>
              </AccessibleTooltip>
            </div>
          );
        })()}

        {/* Janelas de módulos abertas na barra recolhida */}
        {activeUniverse && openModules.length > 0 && (
          <div className="w-full flex flex-col items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
            {openModules.map((modId) => {
              const meta = getArtModuleMeta(modId);
              const ModIcon = meta.icon;
              const modColor = getModuleAccentCss(modId);
              const active = activeSection === 'inicio' && !showingBase && activeArtModule === modId;
              return (
                <div key={modId} className="relative w-full flex justify-center shrink-0">
                  {active && (
                    <span
                      aria-hidden="true"
                      className={railPillClass}
                      style={{ backgroundColor: modColor }}
                    />
                  )}
                  <AccessibleTooltip
                    title={meta.label}
                    content={`Alternar para ${meta.label}`}
                    side={isRightSide ? 'left' : 'right'}
                    delayMs={180}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('inicio');
                        onSelectArtModule(modId);
                      }}
                      aria-label={meta.label}
                      aria-current={active ? 'page' : undefined}
                      style={
                        active
                          ? {
                              backgroundColor: `color-mix(in srgb, ${modColor} 16%, transparent)`,
                              borderColor: `color-mix(in srgb, ${modColor} 45%, transparent)`,
                            }
                          : undefined
                      }
                      className={`w-10 h-10 rounded-xl flex items-center justify-center border active:scale-[0.96] transition-all cursor-pointer ${
                        active
                          ? 'shadow-sm'
                          : 'border-transparent hover:bg-[var(--hover-tint)]'
                      }`}
                    >
                      <ModIcon
                        className="w-5 h-5"
                        style={{ color: modColor }}
                        strokeWidth={active ? 2 : 1.75}
                      />
                    </button>
                  </AccessibleTooltip>
                </div>
              );
            })}
          </div>
        )}

        {/* Ícones das abas do módulo ativo (visíveis mesmo com a barra recolhida) */}
        {collapsedSubTabs.length > 0 && (
          <>
            <div
              aria-hidden="true"
              className="w-8 my-1 border-t shrink-0"
              style={{ borderColor: `color-mix(in srgb, ${activeModColorForRail} 40%, var(--border-subtle))` }}
            />
            <nav
              aria-label={`Abas de ${activeModMeta.label}`}
              className="w-full flex flex-col items-center gap-1.5"
            >
              {collapsedSubTabs.map((sub) => {
                const SubIcon = sub.icon;
                return (
                  <div key={sub.id} className="relative w-full flex justify-center shrink-0">
                    {sub.active && (
                      <span
                        aria-hidden="true"
                        className={
                          isRightSide
                            ? 'absolute right-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-l-full'
                            : 'absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full'
                        }
                        style={{ backgroundColor: activeModColorForRail }}
                      />
                    )}
                    <AccessibleTooltip
                      content={sub.label}
                      side={isRightSide ? 'left' : 'right'}
                      delayMs={180}
                    >
                      <button
                        type="button"
                        onClick={sub.onClick}
                        aria-label={sub.label}
                        aria-current={sub.active ? 'page' : undefined}
                        style={
                          sub.active
                            ? {
                                backgroundColor: `color-mix(in srgb, ${activeModColorForRail} 16%, transparent)`,
                                borderColor: `color-mix(in srgb, ${activeModColorForRail} 45%, transparent)`,
                              }
                            : undefined
                        }
                        className={`w-10 h-10 rounded-xl flex items-center justify-center border active:scale-[0.96] transition-all cursor-pointer ${
                          sub.active
                            ? 'text-[var(--text-primary)] shadow-sm'
                            : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                        }`}
                      >
                        {sub.overrideIcon ? (
                          <DynamicIcon
                            name={sub.overrideIcon}
                            className="w-[18px] h-[18px]"
                            style={{ color: sub.active ? activeModColorForRail : undefined }}
                          />
                        ) : (
                          <SubIcon
                            className="w-[18px] h-[18px]"
                            strokeWidth={sub.active ? 2 : 1.7}
                            style={{ color: sub.active ? activeModColorForRail : undefined }}
                          />
                        )}
                      </button>
                    </AccessibleTooltip>
                  </div>
                );
              })}
            </nav>
          </>
        )}
      </div>

      {/* Rodapé: Ativos, Som, Nuvem e Configurações */}
      <div className="pt-2 border-t border-[var(--border-subtle)] w-full flex flex-col items-center gap-1">
        {activeUniverse && onOpenCrossSpace && (
          <AccessibleTooltip
            title="Ativos do Cofre"
            content="Abrir itens e obras de outros espaços"
            side={isRightSide ? 'left' : 'right'}
            delayMs={200}
          >
            <button
              type="button"
              onClick={onOpenCrossSpace}
              aria-label="Abrir ativos de outros espaços"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer"
            >
              <Layers className="w-[17px] h-[17px]" strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>
        )}

        {onToggleUiSound && (
          <AccessibleTooltip
            title="Sons da Interface"
            content={uiSoundOn ? 'Sons UI ativados' : 'Sons UI silenciados'}
            side={isRightSide ? 'left' : 'right'}
            delayMs={200}
          >
            <button
              type="button"
              onClick={onToggleUiSound}
              aria-label={uiSoundOn ? 'Silenciar sons da interface' : 'Ativar sons da interface'}
              aria-pressed={uiSoundOn}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer"
            >
              {uiSoundOn ? (
                <Volume2 className="w-[17px] h-[17px]" strokeWidth={1.75} />
              ) : (
                <VolumeX className="w-[17px] h-[17px] opacity-60" strokeWidth={1.75} />
              )}
            </button>
          </AccessibleTooltip>
        )}
        {onOpenDrive && (
          <AccessibleTooltip
            title="Sincronizar na Nuvem"
            content={
              driveStatus?.connected
                ? driveStatus.syncing
                  ? 'Sincronizando alterações com o Google Drive...'
                  : 'Conectado ao Google Drive'
                : driveStatus?.needsReauth
                  ? 'Reconectar permissão do Google Drive'
                  : 'Conectar conta Google para sincronizar na nuvem'
            }
            side={isRightSide ? 'left' : 'right'}
            delayMs={200}
          >
            <button
              type="button"
              onClick={onOpenDrive}
              aria-label="Sincronizar na nuvem"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-all relative cursor-pointer"
            >
              <Cloud
                className={`w-[17px] h-[17px] ${
                  driveStatus?.connected
                    ? 'text-emerald-500 dark:text-emerald-400'
                    : driveStatus?.needsReauth
                      ? 'text-amber-500 dark:text-amber-400'
                      : 'text-[var(--text-secondary)]'
                }`}
                strokeWidth={1.75}
              />
              {driveStatus?.hasPending && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
              )}
            </button>
          </AccessibleTooltip>
        )}

        <div className="relative w-full flex justify-center">
          {isSettingsOpen && <span aria-hidden="true" className={railPillClass} />}
          <AccessibleTooltip
            title={getSectionLabel(settings, 'configuracoes')}
            content="Temas, sincronização na nuvem e cautela"
            side={isRightSide ? 'left' : 'right'}
            delayMs={200}
          >
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={`Abrir ${getSectionLabel(settings, 'configuracoes')}`}
              className={`w-9 h-9 rounded-lg flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer ${
                isSettingsOpen
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <DynamicIcon
                name={settings.icons.sections.configuracoes || 'settings'}
                className="w-[17px] h-[17px]"
              />
            </button>
          </AccessibleTooltip>

          {activeUniverse && onOpenCrossSpace && (
            <AccessibleTooltip
              title="Ativos do Cofre"
              content="Abrir itens e obras de outros espaços"
              side="top"
            >
              <button
                type="button"
                onClick={() => {
                  onOpenCrossSpace();
                  onCloseMobile();
                }}
                aria-label="Abrir ativos de outros espaços"
                className="min-h-[38px] md:min-h-[34px] w-full flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer"
              >
                <Layers className="w-[17px] h-[17px]" strokeWidth={1.75} />
              </button>
            </AccessibleTooltip>
          )}

          {onToggleUiSound && (
            <AccessibleTooltip
              title="Sons da Interface"
              content={uiSoundOn ? 'Sons UI ativados (clique para silenciar)' : 'Sons UI silenciados'}
              side="top"
            >
              <button
                type="button"
                onClick={onToggleUiSound}
                aria-label={uiSoundOn ? 'Silenciar sons da interface' : 'Ativar sons da interface'}
                aria-pressed={uiSoundOn}
                className={`min-h-[38px] md:min-h-[34px] w-full flex items-center justify-center rounded-lg active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer ${
                  uiSoundOn
                    ? 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                    : 'text-[var(--text-secondary)]/55 hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                }`}
              >
                {uiSoundOn ? (
                  <Volume2 className="w-[17px] h-[17px]" strokeWidth={1.75} />
                ) : (
                  <VolumeX className="w-[17px] h-[17px]" strokeWidth={1.75} />
                )}
              </button>
            </AccessibleTooltip>
          )}

          <AccessibleTooltip
            title="Backup Rápido (.json)"
            content="Exportar cópia completa do cofre local"
            side="top"
          >
            <button
              type="button"
              onClick={() => {
                onExportJson();
                onCloseMobile();
              }}
              aria-label="Exportar backup JSON do cofre"
              className="min-h-[38px] md:min-h-[34px] w-full flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-[transform,background-color,color] cursor-pointer"
            >
              <Download className="w-[17px] h-[17px]" strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden md:block shrink-0 h-full transition-all duration-200">
        {collapsed ? collapsedRailContent : sidebarContent}
      </div>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex bg-black/55 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="h-full shadow-2xl max-w-[86vw]">{sidebarContent}</div>
        </div>
      )}

      <BaseModal
        open={Boolean(renamingUniverse)}
        title="Renomear espaço"
        onClose={() => setRenamingUniverse(null)}
        maxWidthClass="max-w-sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setRenamingUniverse(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!renameDraft.trim()}
              onClick={() => {
                if (renamingUniverse && renameDraft.trim() && onRenameUniverse) {
                  onRenameUniverse(renamingUniverse.id, renameDraft.trim());
                }
                setRenamingUniverse(null);
              }}
            >
              Salvar
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (renamingUniverse && renameDraft.trim() && onRenameUniverse) {
              onRenameUniverse(renamingUniverse.id, renameDraft.trim());
              setRenamingUniverse(null);
            }
          }}
        >
          <Input
            autoFocus
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            placeholder="Nome do espaço"
            aria-label="Novo nome do espaço"
          />
        </form>
      </BaseModal>
    </>
  );
}
