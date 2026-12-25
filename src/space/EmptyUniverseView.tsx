import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  FolderCheck,
  FolderOpen,
  HardDrive,
  LogOut,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { AppSettings, ArtModuleId, Universe } from '../core/types/vault';
import {
  ART_MODULES,
  DEFAULT_SPACE_ICON,
  getModuleAccentCss,
  nextDefaultSpaceName,
  SPACE_ICON_PRESETS,
} from '../core/registry/workspaceFormats';
import type { LocalFolderStatus } from '../core/store/localFolderDb';
import { DynamicIcon } from '../core/registry/IconRegistry';
import { GoogleDriveIcon, GoogleIcon } from '../shared/components/FirebaseCloudPanel';
import { AccessibleTooltip } from '../shared/ui';

export interface CreateWorkspacePayload {
  name: string;
  tagline?: string;
  autoIcon?: string;
  initialModule?: ArtModuleId;
}

interface EmptyUniverseViewProps {
  settings: AppSettings;
  existingUniverses: Universe[];
  driveConnected?: boolean;
  driveLoggingIn?: boolean;
  driveUserEmail?: string;
  localFolderStatus: LocalFolderStatus;
  onGoHome?: () => void;
  onConnectDrive?: () => void;
  onSignOutDrive?: () => void;
  onOpenDriveSettings?: () => void;
  onPickLocalFolder: (forceNew?: boolean) => void;
  onClearLocalFolder: () => void;
  onCreateUniverse: (data: CreateWorkspacePayload) => void;
  onImportVaultFile: (file: File) => void;
}

const STUDIO_SHORTCUTS = ART_MODULES.filter((m) => m.id !== 'base');

export function EmptyUniverseView({
  settings,
  existingUniverses,
  driveConnected = false,
  driveLoggingIn = false,
  driveUserEmail,
  localFolderStatus,
  onGoHome,
  onConnectDrive,
  onSignOutDrive,
  onOpenDriveSettings,
  onPickLocalFolder,
  onClearLocalFolder,
  onCreateUniverse,
  onImportVaultFile,
}: EmptyUniverseViewProps) {
  const defaultName = nextDefaultSpaceName(existingUniverses);
  const [nameDraft, setNameDraft] = useState(defaultName);
  const [taglineDraft, setTaglineDraft] = useState('');
  const [selectedIcon, setSelectedIcon] = useState<string>(DEFAULT_SPACE_ICON);
  const fileRef = useRef<HTMLInputElement>(null);
  const showCardDescriptions = Boolean(settings.chrome.showCardDescriptions);

  useEffect(() => {
    setNameDraft(defaultName);
  }, [defaultName]);

  const createSpace = (initialModule: ArtModuleId = 'base') => {
    onCreateUniverse({
      name: nameDraft.trim() || defaultName,
      tagline: taglineDraft.trim(),
      autoIcon: selectedIcon,
      initialModule,
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createSpace('base');
  };

  return (
    <div className="h-full overflow-y-auto bg-transparent flex items-start sm:items-center justify-center px-4 pt-10 pb-20 sm:py-8 odira-scroll">
      <div className="w-full max-w-3xl space-y-6 my-auto odira-view-enter">
        {/* Cabeçalho de boas-vindas */}
        <div className="text-center space-y-2">
          <h1 className="font-editorial tracking-tight leading-[1.02]">
            <span className="block text-2xl sm:text-3xl font-medium text-[var(--text-secondary)]">
              Bem Vinde ao
            </span>
            <span className="block mt-1.5">
              <AccessibleTooltip content="Voltar ao Início" side="bottom">
                <button
                  type="button"
                  onClick={onGoHome}
                  aria-label="O-DIRÃ — Ir para o Início"
                  className="text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-tight leading-[0.98] odira-brand-shimmer px-1 pb-1 rounded-xl cursor-pointer transition-transform duration-200 hover:scale-[1.015] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
                >
                  O-DIRÃ
                </button>
              </AccessibleTooltip>
            </span>
          </h1>

          {showCardDescriptions && settings.identity.brandSubtitle && (
            <p className="text-xs text-[var(--cg-ink-muted)] max-w-xl mx-auto">
              {settings.identity.brandSubtitle}
            </p>
          )}
        </div>

        {/* Painel principal de Criação de Espaço & Armazenamento */}
        <div className="rounded-2xl odira-surface-card bg-[var(--cg-surface)] border border-[var(--cg-border)] p-4 sm:p-6 space-y-5 shadow-xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--cg-ink)]">
                Novo Espaço
              </span>

              {/* Seletor visual de ícone do espaço */}
              <div
                role="radiogroup"
                aria-label="Ícone do espaço"
                className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]"
              >
                {SPACE_ICON_PRESETS.map((preset) => {
                  const active = selectedIcon === preset.id;
                  return (
                    <AccessibleTooltip key={preset.id} content={`Ícone: ${preset.label}`} side="top">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={`Ícone ${preset.label}`}
                        onClick={() => setSelectedIcon(preset.id)}
                        className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition-[transform,background-color,color] cursor-pointer active:scale-[0.95] ${
                          active
                            ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                        }`}
                      >
                        <DynamicIcon name={preset.id} className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  );
                })}
              </div>
            </div>

            {/* Linha principal: Ícone ativo + Nome + Subtítulo opcional + Botão Criar */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2.5 items-center">
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-3 text-[var(--accent-primary)] flex items-center">
                  <DynamicIcon name={selectedIcon} className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder={defaultName}
                  aria-label="Nome do novo espaço"
                  className="w-full h-10 pl-9 pr-3 text-sm font-medium rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)] focus:outline-none focus:border-[var(--cg-accent)]"
                />
              </div>

              <input
                type="text"
                value={taglineDraft}
                onChange={(e) => setTaglineDraft(e.target.value)}
                placeholder="Premissa ou tema (opcional)"
                aria-label="Premissa ou tema do espaço"
                className="w-full h-10 px-3 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)] focus:outline-none focus:border-[var(--cg-accent)]"
              />

              <button
                type="submit"
                data-testid="create-space-primary-btn"
                className="h-10 px-4 inline-flex items-center justify-center gap-2 rounded-xl text-xs font-semibold bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 active:scale-[0.98] transition-[transform,opacity] cursor-pointer whitespace-nowrap shadow-sm"
              >
                <Plus className="w-4 h-4" strokeWidth={2.2} />
                <span>Criar espaço</span>
              </button>
            </div>

            {/* Entrada direta opcional em qualquer um dos estúdios (todos sempre inclusos no espaço) */}
            <div className="pt-1 space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {STUDIO_SHORTCUTS.map((mod) => {
                  const Icon = mod.icon;
                  const modColor = getModuleAccentCss(mod.id);
                  return (
                    <AccessibleTooltip
                      key={mod.id}
                      title={`Criar e abrir ${mod.label}`}
                      content={mod.subtitle}
                      side="top"
                    >
                      <button
                        type="button"
                        onClick={() => createSpace(mod.id)}
                        aria-label={`Criar espaço e abrir ${mod.label}`}
                        className="group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:bg-[var(--bg-surface-elevated)] transition-[transform,border-color,background-color] duration-150 hover:-translate-y-0.5 cursor-pointer text-left"
                        style={{
                          borderColor: `color-mix(in srgb, ${modColor} 24%, var(--cg-border))`,
                        }}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${modColor} 15%, transparent)`,
                              borderColor: `color-mix(in srgb, ${modColor} 30%, transparent)`,
                              color: modColor,
                            }}
                          >
                            <Icon className="w-3.5 h-3.5" strokeWidth={1.8} />
                          </span>
                          <span className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                            {mod.label}
                          </span>
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] opacity-55 group-hover:opacity-100 group-hover:translate-x-0.5 transition-[transform,opacity] shrink-0" />
                      </button>
                    </AccessibleTooltip>
                  );
                })}
              </div>
            </div>
          </form>

          <div className="border-t border-[var(--cg-border)]" />

          {/* Seção 2: Armazenamento */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--cg-ink)]">
              Armazenamento
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-[1.55fr_1fr] gap-3 items-stretch">
              {/* Drive & Nuvem */}
              <div className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] p-3.5 flex flex-col justify-between gap-3">
                <AccessibleTooltip
                  title="Sincronizar na Nuvem"
                  content="Sincroniza seus espaços e mídias no Drive e ativa o Chat Global e convites."
                  side="top"
                >
                  <div
                    tabIndex={0}
                    className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] rounded-lg"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] flex items-center justify-center shrink-0">
                      <GoogleDriveIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--cg-ink)] flex items-center gap-1.5 truncate">
                        <GoogleIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Drive &amp; Nuvem</span>
                      </div>
                      {showCardDescriptions && (
                        <p className="text-[11px] text-[var(--cg-ink-muted)] truncate">
                          Drive · Chat Global · Convites
                        </p>
                      )}
                    </div>
                  </div>
                </AccessibleTooltip>

                {driveConnected ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--cg-border)]">
                    <span className="text-xs text-emerald-400 truncate">
                      {driveUserEmail || 'Conectado na nuvem'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onOpenDriveSettings && (
                        <button
                          type="button"
                          onClick={onOpenDriveSettings}
                          className="px-2.5 py-1 text-xs rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] whitespace-nowrap cursor-pointer"
                        >
                          Gerenciar
                        </button>
                      )}
                      {onSignOutDrive && (
                        <AccessibleTooltip content="Desconectar conta na nuvem" side="top">
                          <button
                            type="button"
                            onClick={onSignOutDrive}
                            aria-label="Desconectar conta na nuvem"
                            className="p-1.5 rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                      )}
                    </div>
                  </div>
                ) : (
                  onConnectDrive && (
                    <button
                      type="button"
                      onClick={onConnectDrive}
                      disabled={driveLoggingIn}
                      aria-label="Conectar com Google"
                      className="w-full h-9 px-3.5 inline-flex items-center justify-center gap-2 text-xs font-semibold text-[var(--accent-contrast)] bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <GoogleIcon className="w-4 h-4 shrink-0 bg-white rounded-full p-0.5" />
                      <span>{driveLoggingIn ? 'Entrando...' : 'Conectar conta'}</span>
                    </button>
                  )
                )}
              </div>

              {/* Save Local */}
              <div className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/70 p-3 flex flex-col justify-between gap-2">
                <AccessibleTooltip
                  title="Save Local"
                  content="Salve seus dados em uma pasta do dispositivo ou restaure um arquivo de backup (.json)."
                  side="top"
                >
                  <div
                    tabIndex={0}
                    className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] rounded-lg"
                  >
                    <div className="w-6 h-6 rounded-md bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                      {localFolderStatus.hasHandle && localFolderStatus.permission === 'granted' ? (
                        <FolderCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                      ) : (
                        <HardDrive className="w-3.5 h-3.5" strokeWidth={1.75} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                        Save Local
                      </div>
                      {localFolderStatus.hasHandle && (
                        <div className="text-[10px] text-emerald-400 truncate">
                          {localFolderStatus.folderName || 'Pasta vinculada'}
                        </div>
                      )}
                    </div>
                  </div>
                </AccessibleTooltip>

                <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[var(--cg-border)]/70">
                  {localFolderStatus.hasHandle ? (
                    <>
                      {localFolderStatus.permission !== 'granted' ? (
                        <button
                          type="button"
                          onClick={() => onPickLocalFolder(false)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg bg-[var(--cg-accent)] text-[var(--accent-contrast)] hover:bg-[var(--cg-accent-hover)] whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Reconectar</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPickLocalFolder(true)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] whitespace-nowrap cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3 text-emerald-400" />
                          <span>Pasta</span>
                        </button>
                      )}

                      <AccessibleTooltip content="Restaurar backup (.json)" side="top">
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          aria-label="Restaurar backup (.json)"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] whitespace-nowrap cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Restaurar</span>
                        </button>
                      </AccessibleTooltip>

                      <AccessibleTooltip content="Desvincular pasta local" side="top">
                        <button
                          type="button"
                          onClick={onClearLocalFolder}
                          aria-label="Desvincular pasta local"
                          className="p-1 rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                    </>
                  ) : (
                    <>
                      {localFolderStatus.supported && (
                        <button
                          type="button"
                          onClick={() => onPickLocalFolder(true)}
                          aria-label="Escolher pasta local no computador"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3 text-emerald-400" />
                          <span>Pasta local</span>
                        </button>
                      )}
                      <AccessibleTooltip content="Restaurar backup completo (.json)" side="top">
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          aria-label="Restaurar backup (.json)"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Restaurar .json</span>
                        </button>
                      </AccessibleTooltip>
                    </>
                  )}
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportVaultFile(f);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
