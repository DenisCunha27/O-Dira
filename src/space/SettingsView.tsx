import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react';
import {
  Accessibility,
  AlignLeft,
  BookOpen,
  Check,
  Cloud,
  Database,
  Download,
  Grid2x2,
  Heading,
  Image as ImageIcon,
  Maximize2,
  Music,
  Palette,
  RotateCcw,
  Rows3,
  Search,
  Settings,
  Square,
  Trash2,
  Type,
  Upload,
  User,
  X,
} from 'lucide-react';
import { VaultStoragePersistenceCard } from '../shared/components/VaultStoragePersistenceCard';
import { GoogleDriveIcon } from '../shared/components/FirebaseCloudPanel';
import { VaultRecoverySection } from './settings/VaultRecoverySection';
import { CreatedSpacesSection } from './settings/CreatedSpacesSection';
import { ShortcutsAccessibilitySection } from './settings/ShortcutsAccessibilitySection';
import {
  LiterarySettingsSection,
  MusicSettingsSection,
  VisualSettingsSection,
} from './settings/ModuleSettingsSections';
import type {
  AppSettings,
  CanvasPatternId,
  CornerStyleId,
  DensityId,
  EditorWidthId,
  FontPairingId,
  Universe,
  UniverseThemeJson,
  VaultMergeRecoveryItem,
} from '../core/types/vault';
import { ThemeStudio } from '../components/domain/ThemeStudio';
import { UNIVERSE_THEME_PRESETS } from '../core/theme/universeTheme';
import {
  ACCENT_SWATCHES,
  CURATED_THEMES,
  DEFAULT_SECTION_LABELS,
  FONT_FAMILY_OPTIONS,
  THEME_PRESETS,
  applyCuratedTheme,
  mergeSettings,
} from '../core/data/settingsDefaults';
import { triggerFileDownload } from '../core/store/vaultDb';
import { getBlobStorageStats, saveBlob } from '../core/store/blobDb';
import { uploadVisualMediaToDrive } from '../services/driveService';
import { formatBytesPt } from '../shared/utils/formatters';
import {
  BACKGROUND_GRADIENT_PRESETS,
  DEFAULT_BACKGROUND_CONFIG,
  KNOWN_WORKSPACE_TARGETS,
  buildThemeExportPayload,
  parseImportedThemePayload,
  type BackgroundConfig,
} from '../shared/utils/customizationLogic';
import { AccessibleTooltip } from '../shared/ui';

export type SettingsTab =
  | 'aparencia'
  | 'acessibilidade'
  | 'drive'
  | 'cofre'
  | 'literario'
  | 'visual'
  | 'musico';

const VALID_SETTINGS_TABS: ReadonlySet<SettingsTab> = new Set<SettingsTab>([
  'aparencia',
  'acessibilidade',
  'drive',
  'cofre',
  'literario',
  'visual',
  'musico',
]);

function normalizeSettingsTab(tab?: SettingsTab): SettingsTab {
  return tab && VALID_SETTINGS_TABS.has(tab) ? tab : 'aparencia';
}

interface SettingsViewProps {
  settings: AppSettings;
  universes: Universe[];
  activeUniverseId: string;
  initialTab?: SettingsTab;
  accountDisplayName?: string | null;
  driveConnected?: boolean;
  firebaseUid?: string | null;
  drivePanel?: ReactNode;
  driveStatusCard?: ReactNode;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onResetSettings: () => void;
  onOpenNewUniverse: () => void;
  onSwitchUniverse: (id: string) => void;
  onRenameUniverse: (id: string, name: string) => void;
  onChangeUniverseIcon: (id: string, icon: string) => void;
  onDuplicateUniverse: (id: string) => void;
  onDeleteUniverse: (id: string) => void;
  onUpdateUniverseTheme?: (theme: UniverseThemeJson | undefined) => void;
  onExportVaultJson: () => void;
  onImportVaultJson: (file: File) => void;
  onClearEntireVault: () => void;
  onPruneOrphanBlobs?: () => Promise<{ removed: number; freedBytes: number }>;
  onRestoreMergeRecoveryItem?: (item: VaultMergeRecoveryItem) => void;
  onNotify: (msg: string) => void;
}

const FIELD_CLS =
  'w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] transition-colors';

const BTN_PRIMARY_CLS =
  'inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--cg-accent-hover)] shadow-sm active:scale-[0.97] transition-all cursor-pointer disabled:opacity-45 disabled:pointer-events-none';

const BTN_SECONDARY_CLS =
  'inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--bg-surface-elevated)]/60 border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-all cursor-pointer disabled:opacity-45 disabled:pointer-events-none';

const FONT_PAIRING_CARDS: Array<{
  id: FontPairingId;
  label: string;
  sampleCaption: string;
  headingFamily: string;
  bodyFamily: string;
}> = [
  {
    id: 'editorial',
    label: 'Editorial',
    sampleCaption: 'Fraunces + Sans',
    headingFamily: "'Fraunces', Georgia, serif",
    bodyFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    id: 'literario',
    label: 'Literário',
    sampleCaption: 'Serif + Serif',
    headingFamily: "'Fraunces', Georgia, serif",
    bodyFamily: "Georgia, 'Times New Roman', serif",
  },
  {
    id: 'moderno',
    label: 'Moderno',
    sampleCaption: 'Sans limpa',
    headingFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    id: 'tecnico',
    label: 'Técnico',
    sampleCaption: 'Mono + Sans',
    headingFamily: "'JetBrains Mono', ui-monospace, monospace",
    bodyFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
];

const CORNER_STYLE_CARDS: Array<{
  id: CornerStyleId;
  label: string;
  previewRadius: string;
}> = [
  { id: 'nitido', label: 'Nítido', previewRadius: '2px' },
  { id: 'suave', label: 'Suave', previewRadius: '6px' },
  { id: 'arredondado', label: 'Arredondado', previewRadius: '11px' },
  { id: 'acolhedor', label: 'Acolhedor', previewRadius: '16px' },
];

const CANVAS_PATTERN_CARDS: Array<{
  id: CanvasPatternId;
  label: string;
  previewStyle: CSSProperties;
}> = [
  {
    id: 'pontos',
    label: 'Pontilhado',
    previewStyle: {
      backgroundImage: 'radial-gradient(var(--text-secondary) 1px, transparent 1px)',
      backgroundSize: '8px 8px',
    },
  },
  {
    id: 'grade',
    label: 'Quadriculado',
    previewStyle: {
      backgroundImage:
        'linear-gradient(to right, var(--border-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--border-subtle) 1px, transparent 1px)',
      backgroundSize: '9px 9px',
    },
  },
  {
    id: 'linhas',
    label: 'Pautado',
    previewStyle: {
      backgroundImage: 'linear-gradient(to bottom, var(--border-subtle) 1px, transparent 1px)',
      backgroundSize: '100% 7px',
    },
  },
  {
    id: 'liso',
    label: 'Liso',
    previewStyle: {},
  },
];

const EDITOR_WIDTH_CARDS: Array<{
  id: EditorWidthId;
  label: string;
  barWidthClass: string;
}> = [
  { id: 'estreita', label: 'Estreita', barWidthClass: 'w-[46%]' },
  { id: 'media', label: 'Média', barWidthClass: 'w-[66%]' },
  { id: 'larga', label: 'Larga', barWidthClass: 'w-[84%]' },
  { id: 'cheia', label: 'Total', barWidthClass: 'w-full' },
];

function rangeProgressStyle(value: number, min: number, max: number): CSSProperties {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return { ['--slider-progress' as string]: `${pct}%` };
}

function SweetToggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const row = (
    <div className="flex items-center justify-between gap-4 py-2 border-b border-[var(--border-subtle)]/70 last:border-b-0">
      <div className="min-w-0 text-xs sm:text-sm font-medium text-[var(--text-primary)] truncate">
        {label}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-1 disabled:opacity-40 ${
          checked ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-subtle)]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  return hint ? (
    <AccessibleTooltip content={hint} side="top">
      {row}
    </AccessibleTooltip>
  ) : (
    row
  );
}

function SectionCard({
  title,
  subtitle,
  children,
}: {
  title: ReactNode;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section
      style={{ padding: 'var(--odira-pad, 1rem)' }}
      className="odira-surface-card bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl space-y-2.5"
    >
      {subtitle ? (
        <AccessibleTooltip content={subtitle} side="right">
          <h3
            tabIndex={0}
            className="font-editorial text-sm sm:text-base font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded"
          >
            {title}
          </h3>
        </AccessibleTooltip>
      ) : (
        <h3 className="font-editorial text-sm sm:text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
          {title}
        </h3>
      )}
      <div>{children}</div>
    </section>
  );
}

export function SettingsView({
  settings,
  universes,
  activeUniverseId,
  initialTab,
  accountDisplayName,
  driveConnected,
  firebaseUid,
  drivePanel,
  driveStatusCard,
  onUpdateSettings,
  onResetSettings,
  onOpenNewUniverse,
  onRenameUniverse,
  onChangeUniverseIcon,
  onDeleteUniverse,
  onUpdateUniverseTheme,
  onExportVaultJson,
  onImportVaultJson,
  onClearEntireVault,
  onPruneOrphanBlobs,
  onRestoreMergeRecoveryItem,
  onNotify,
}: SettingsViewProps) {
  const [tab, setTab] = useState<SettingsTab>(() => normalizeSettingsTab(initialTab));
  useEffect(() => {
    if (initialTab) setTab(normalizeSettingsTab(initialTab));
  }, [initialTab]);

  const [blobStats, setBlobStats] = useState<{ count: number; totalBytes: number } | null>(null);
  const [pruningBlobs, setPruningBlobs] = useState(false);
  useEffect(() => {
    if (tab !== 'cofre') return;
    let alive = true;
    void getBlobStorageStats().then((st) => {
      if (alive) setBlobStats(st);
    });
    return () => {
      alive = false;
    };
  }, [tab]);

  const [search, setSearch] = useState('');
  const [confirmResetPrefs, setConfirmResetPrefs] = useState(false);
  const [confirmClearVault, setConfirmClearVault] = useState(false);

  const importPrefsRef = useRef<HTMLInputElement>(null);
  const importThemeRef = useRef<HTMLInputElement>(null);
  const importVaultRef = useRef<HTMLInputElement>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  const [bgTargetId, setBgTargetId] = useState<string>('global');

  const workspaceBgOptions = [
    ...KNOWN_WORKSPACE_TARGETS,
    ...universes.map((u) => ({
      id: u.id,
      label: `Espaço: ${u.name}`,
      category: 'espaco' as const,
    })),
  ];

  const hasPerTargetOverride =
    bgTargetId !== 'global' && Boolean(settings.perWorkspaceBackgrounds?.[bgTargetId]);

  const bgConfig: BackgroundConfig =
    bgTargetId === 'global'
      ? { ...DEFAULT_BACKGROUND_CONFIG, ...(settings.background || {}) }
      : {
          ...DEFAULT_BACKGROUND_CONFIG,
          ...(settings.perWorkspaceBackgrounds?.[bgTargetId] || settings.background || {}),
        };

  const updateTargetBg = (updater: (prev: BackgroundConfig) => BackgroundConfig) => {
    onUpdateSettings((p) => {
      if (bgTargetId === 'global') {
        const cur = { ...DEFAULT_BACKGROUND_CONFIG, ...(p.background || {}) };
        return { ...p, background: updater(cur) };
      }
      const cur = {
        ...DEFAULT_BACKGROUND_CONFIG,
        ...(p.perWorkspaceBackgrounds?.[bgTargetId] || p.background || {}),
      };
      return {
        ...p,
        perWorkspaceBackgrounds: {
          ...(p.perWorkspaceBackgrounds || {}),
          [bgTargetId]: updater(cur),
        },
      };
    });
  };

  const clearTargetBgOverride = () => {
    if (bgTargetId === 'global') {
      onUpdateSettings((p) => ({ ...p, background: { ...DEFAULT_BACKGROUND_CONFIG } }));
      return;
    }
    onUpdateSettings((p) => {
      const next = { ...(p.perWorkspaceBackgrounds || {}) };
      delete next[bgTargetId];
      return { ...p, perWorkspaceBackgrounds: next };
    });
    onNotify('Esta área voltou a seguir o plano de fundo global.');
  };

  const handleUploadBgImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetId = bgTargetId;
    const blobId = `bg_${Date.now()}`;
    await saveBlob(blobId, file, { name: file.name, type: file.type });
    updateTargetBg((cur) => ({
      ...cur,
      mode: 'image',
      imageBlobId: blobId,
      imageDriveFileId: undefined,
      imageUrl: '',
    }));
    onNotify('Imagem de fundo aplicada e salva!');
    e.target.value = '';

    if (driveConnected) {
      void uploadVisualMediaToDrive({
        fileName: `bg_${targetId}_${file.name}`,
        blob: file,
        blobId,
        userKey: firebaseUid || undefined,
      })
        .then((res) => {
          if (!res?.driveFileId) return;
          const driveFileId = res.driveFileId;
          onUpdateSettings((p) => {
            if (targetId === 'global') {
              if (p.background?.imageBlobId !== blobId) return p;
              return {
                ...p,
                background: {
                  ...DEFAULT_BACKGROUND_CONFIG,
                  ...p.background,
                  imageDriveFileId: driveFileId,
                },
              };
            }
            const existing = p.perWorkspaceBackgrounds?.[targetId];
            if (!existing || existing.imageBlobId !== blobId) return p;
            return {
              ...p,
              perWorkspaceBackgrounds: {
                ...(p.perWorkspaceBackgrounds || {}),
                [targetId]: {
                  ...existing,
                  imageDriveFileId: driveFileId,
                },
              },
            };
          });
        })
        .catch(() => {
          // Local IndexedDB copy remains available; Drive sync can be retried later
        });
    }
  };

  const navTabs: Array<{
    id: SettingsTab;
    label: string;
    desc: string;
    group: 'global' | 'modulos';
    icon: typeof Palette;
  }> = [
    { id: 'aparencia', label: 'Aparência & Temas', desc: 'Cores, fontes e plano de fundo', group: 'global', icon: Palette },
    { id: 'acessibilidade', label: 'Acessibilidade & Atalhos', desc: 'Contraste, movimento e produtividade', group: 'global', icon: Accessibility },
    { id: 'drive', label: 'Nuvem & Drive', desc: 'Conta Google e sincronização automática', group: 'global', icon: Cloud },
    { id: 'cofre', label: 'Cofre & Recuperação', desc: 'Backups, conflitos e armazenamento', group: 'global', icon: Database },
    { id: 'literario', label: 'Literário', desc: 'Mapas, Bíblia, Dicionário e Editor', group: 'modulos', icon: BookOpen },
    { id: 'visual', label: 'Visual', desc: '3D, Moodboard e Criador de Personagem', group: 'modulos', icon: ImageIcon },
    { id: 'musico', label: 'Músico', desc: 'Reprodução entre abas, Mini-Player e BPM', group: 'modulos', icon: Music },
  ];

  const [themeStudioOpen, setThemeStudioOpen] = useState(false);
  const activeUniverseObj = universes.find((u) => u.id === activeUniverseId) || universes[0];
  const handleExportPrefs = () => {
    triggerFileDownload(
      'odira-preferencias.json',
      JSON.stringify(settings, null, 2),
      'application/json;charset=utf-8'
    );
    onNotify('Suas preferências foram salvas em JSON.');
  };

  const handleImportPrefs = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as Partial<AppSettings>;
        const merged = mergeSettings(parsed);
        onUpdateSettings(() => merged);
        onNotify('Preferências importadas com carinho!');
      } catch {
        onNotify('Não foi possível ler o arquivo de preferências.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportThemeJson = () => {
    const payload = buildThemeExportPayload(settings);
    triggerFileDownload(
      'o-dira-tema.json',
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    onNotify('Tema exportado em JSON com sucesso!');
  };

  const handleImportThemeJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw: unknown = JSON.parse(String(reader.result || '{}'));
        const parsed = parseImportedThemePayload(raw);
        if (!parsed) {
          onNotify('Arquivo JSON não contém dados de tema válidos.');
          return;
        }
        onUpdateSettings((prev) =>
          mergeSettings({
            ...prev,
            theme: parsed.theme ? { ...prev.theme, ...parsed.theme } : prev.theme,
            background: parsed.background
              ? { ...DEFAULT_BACKGROUND_CONFIG, ...parsed.background }
              : prev.background,
            perWorkspaceBackgrounds:
              parsed.perWorkspaceBackgrounds ?? prev.perWorkspaceBackgrounds,
            chrome: parsed.chrome ? { ...prev.chrome, ...parsed.chrome } : prev.chrome,
            customElements: parsed.customElements ?? prev.customElements,
          })
        );
        onNotify('Tema importado e aplicado com sucesso!');
      } catch {
        onNotify('Não foi possível ler o arquivo de tema (.json).');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const q = search.trim().toLowerCase();

  // Quick searchable flat catalog so user can type anything and jump or toggle immediately
  const quickToggleCatalog: Array<{
    key: string;
    label: string;
    group: string;
    hint: string;
    checked: boolean;
    toggle: (v: boolean) => void;
  }> = [
    {
      key: 'ctx',
      label: 'Menus rápidos de botão direito',
      group: 'Interação',
      hint: 'Menu próprio em cada parte do programa ao clicar com o botão direito.',
      checked: settings.interaction.enableContextMenus,
      toggle: (v) => onUpdateSettings((p) => ({ ...p, interaction: { ...p.interaction, enableContextMenus: v } })),
    },
    {
      key: 'keys',
      label: 'Atalhos de teclado (Ctrl+K, Ctrl+Shift+N)',
      group: 'Interação',
      hint: 'Busca rápida e captura instantânea em qualquer tela.',
      checked: settings.interaction.enableKeyboardShortcuts,
      toggle: (v) => onUpdateSettings((p) => ({ ...p, interaction: { ...p.interaction, enableKeyboardShortcuts: v } })),
    },
    {
      key: 'toasts',
      label: 'Avisos gentis ao salvar ações',
      group: 'Interação',
      hint: 'Pequenas mensagens discretas no canto inferior direito.',
      checked: settings.interaction.showToasts,
      toggle: (v) => onUpdateSettings((p) => ({ ...p, interaction: { ...p.interaction, showToasts: v } })),
    },
    {
      key: 'anim',
      label: 'Transições e animações suaves',
      group: 'Aparência',
      hint: 'Desative se preferir respostas totalmente instantâneas.',
      checked: settings.theme.animations,
      toggle: (v) => onUpdateSettings((p) => ({ ...p, theme: { ...p.theme, animations: v } })),
    },
    {
      key: 'snap',
      label: 'Encaixar cartões na grade do quadro',
      group: 'Quadro Branco',
      hint: 'Alinha automaticamente ao soltar ou arrastar.',
      checked: settings.whiteboard.snapToGrid,
      toggle: (v) => onUpdateSettings((p) => ({ ...p, whiteboard: { ...p.whiteboard, snapToGrid: v } })),
    },
    {
      key: 'mapdraw',
      label: 'Criador visual de mapas (sem imagem)',
      group: 'Mapas',
      hint: 'Desenhe ilhas, rios, estradas, carimbos e rótulos direto na tela.',
      checked: settings.maps.enableVisualCreator,
      toggle: (v) => onUpdateSettings((p) => ({ ...p, maps: { ...p.maps, enableVisualCreator: v } })),
    },
    {
      key: 'mapgrid',
      label: 'Grade cartográfica nos mapas por padrão',
      group: 'Mapas',
      hint: 'Linhas de latitude, longitude e rumo.',
      checked: settings.maps.defaultShowGrid,
      toggle: (v) => onUpdateSettings((p) => ({ ...p, maps: { ...p.maps, defaultShowGrid: v } })),
    },
    {
      key: 'slash',
      label: 'Comandos com barra (/) no editor',
      group: 'Editor',
      hint: 'Digite / para transformar ou inserir blocos.',
      checked: settings.editor.enableSlashCommands,
      toggle: (v) => onUpdateSettings((p) => ({ ...p, editor: { ...p.editor, enableSlashCommands: v } })),
    },
    {
      key: 'wikilink',
      label: 'Autocompletar [[links internos]]',
      group: 'Editor',
      hint: 'Sugere notas existentes enquanto você digita [[.',
      checked: settings.editor.enableWikilinkAutocomplete,
      toggle: (v) => onUpdateSettings((p) => ({ ...p, editor: { ...p.editor, enableWikilinkAutocomplete: v } })),
    },
    {
      key: 'cloud_major',
      label: 'Salvar mudanças grandes automaticamente',
      group: 'Nuvem & Drive',
      hint: 'Sincroniza automaticamente na nuvem ao criar ou excluir espaços, notas, livros e mídias.',
      checked: settings.cloud?.autoSyncMajorChanges !== false,
      toggle: (v) =>
        onUpdateSettings((p) => ({
          ...p,
          cloud: {
            autoSyncMajorChanges: v,
            autoSyncContinuous: p.cloud?.autoSyncContinuous ?? true,
            autoSyncDelaySec: p.cloud?.autoSyncDelaySec ?? 8,
            syncBinaryAssets: p.cloud?.syncBinaryAssets ?? true,
            confirmBeforeSync: p.cloud?.confirmBeforeSync ?? false,
          },
        })),
    },
    {
      key: 'cloud_auto',
      label: 'Salvamento automático',
      group: 'Nuvem & Drive',
      hint: 'Envia suas edições automaticamente para a nuvem após o atraso de save.',
      checked: settings.cloud?.autoSyncContinuous !== false,
      toggle: (v) =>
        onUpdateSettings((p) => ({
          ...p,
          cloud: {
            autoSyncMajorChanges: p.cloud?.autoSyncMajorChanges ?? true,
            autoSyncContinuous: v,
            autoSyncDelaySec: p.cloud?.autoSyncDelaySec ?? 8,
            syncBinaryAssets: p.cloud?.syncBinaryAssets ?? true,
            confirmBeforeSync: p.cloud?.confirmBeforeSync ?? false,
          },
        })),
    },
    {
      key: 'cloud_confirm',
      label: 'Pedir confirmação antes da sincronização manual',
      group: 'Nuvem & Drive',
      hint: 'Exibe um aviso antes de iniciar uma sincronização manual; restaurações sempre pedem confirmação.',
      checked: Boolean(settings.cloud?.confirmBeforeSync),
      toggle: (v) =>
        onUpdateSettings((p) => ({
          ...p,
          cloud: {
            autoSyncMajorChanges: p.cloud?.autoSyncMajorChanges ?? true,
            autoSyncContinuous: p.cloud?.autoSyncContinuous ?? true,
            autoSyncDelaySec: p.cloud?.autoSyncDelaySec ?? 8,
            syncBinaryAssets: p.cloud?.syncBinaryAssets ?? true,
            confirmBeforeSync: v,
          },
        })),
    },
    {
      key: 'sb_compact',
      label: 'Barra lateral compacta',
      group: 'Barra lateral',
      hint: 'Reduz o espaçamento vertical dos itens no menu lateral.',
      checked: Boolean(settings.chrome.compactSidebar),
      toggle: (v) => onUpdateSettings((p) => ({ ...p, chrome: { ...p.chrome, compactSidebar: v } })),
    },
    {
      key: 'reduced_alpha',
      label: 'Reduzir transparências e desfoque',
      group: 'Aparência',
      hint: 'Superfícies sólidas para maior contraste e desempenho.',
      checked: Boolean(settings.chrome.reducedTransparency),
      toggle: (v) =>
        onUpdateSettings((p) => ({ ...p, chrome: { ...p.chrome, reducedTransparency: v } })),
    },
    {
      key: 'legends',
      label: 'Exibir legendas dos elementos (desative para modo só ícones)',
      group: 'Barra lateral',
      hint: 'Ao desativar, os textos de botões e barra superior ficam ocultos e aparecem ao passar o mouse.',
      checked: settings.chrome.showElementLegends !== false,
      toggle: (v) =>
        onUpdateSettings((p) => ({ ...p, chrome: { ...p.chrome, showElementLegends: v } })),
    },
    {
      key: 'mod_chat',
      label: `Módulo: ${DEFAULT_SECTION_LABELS.chat}`,
      group: 'Seções',
      hint: 'Mostrar ou ocultar a aba de Chat na barra lateral.',
      checked: settings.modules.chat,
      toggle: (v: boolean) =>
        onUpdateSettings((p) => ({ ...p, modules: { ...p.modules, chat: v } })),
    },
    {
      key: 'lit_wordcount',
      label: 'Contador de palavras e tempo de leitura',
      group: 'Literário',
      hint: 'Exibe estatísticas discretas no editor de documentos.',
      checked: settings.editor.showWordCount,
      toggle: (v: boolean) =>
        onUpdateSettings((p) => ({ ...p, editor: { ...p.editor, showWordCount: v } })),
    },
    {
      key: 'lit_spell',
      label: 'Verificação ortográfica nativa no editor',
      group: 'Literário',
      hint: 'Sublinha erros de ortografia no editor.',
      checked: settings.editor.spellCheck,
      toggle: (v: boolean) =>
        onUpdateSettings((p) => ({ ...p, editor: { ...p.editor, spellCheck: v } })),
    },
    {
      key: 'vis_3d_shadows',
      label: 'Sombras em tempo real no 3D',
      group: 'Visual',
      hint: 'Ativa sombras projetadas no estúdio 3D.',
      checked: settings.visual?.threeDShadows !== false,
      toggle: (v: boolean) =>
        onUpdateSettings((p) => ({
          ...p,
          visual: {
            threeDQuality: p.visual?.threeDQuality ?? 'equilibrado',
            threeDShadows: v,
            moodboardZoomSensitivity: p.visual?.moodboardZoomSensitivity ?? 1,
            avatarZoomSensitivity: p.visual?.avatarZoomSensitivity ?? 1,
          },
        })),
    },
    {
      key: 'mus_continue',
      label: 'Continuar reprodução ao trocar de módulo',
      group: 'Músico',
      hint: 'Mantém a Vitrola tocando ao navegar por outros módulos.',
      checked: settings.music?.continuePlaybackAcrossTabs !== false,
      toggle: (v: boolean) =>
        onUpdateSettings((p) => ({
          ...p,
          music: {
            continuePlaybackAcrossTabs: v,
            showGlobalMiniPlayer: p.music?.showGlobalMiniPlayer ?? true,
            defaultBpm: p.music?.defaultBpm ?? 120,
            metronomeDefaultOn: p.music?.metronomeDefaultOn ?? true,
            vinylCrackleDefault: p.music?.vinylCrackleDefault ?? false,
          },
        })),
    },
    {
      key: 'mus_miniplayer',
      label: 'Exibir Mini-Player flutuante global',
      group: 'Músico',
      hint: 'Mostra o controle flutuante da Vitrola fora do módulo Músico.',
      checked: settings.music?.showGlobalMiniPlayer !== false,
      toggle: (v: boolean) =>
        onUpdateSettings((p) => ({
          ...p,
          music: {
            continuePlaybackAcrossTabs: p.music?.continuePlaybackAcrossTabs ?? true,
            showGlobalMiniPlayer: v,
            defaultBpm: p.music?.defaultBpm ?? 120,
            metronomeDefaultOn: p.music?.metronomeDefaultOn ?? true,
            vinylCrackleDefault: p.music?.vinylCrackleDefault ?? false,
          },
        })),
    },
  ];

  const matchingQuickToggles = q
    ? quickToggleCatalog.filter((item) =>
        `${item.label} ${item.group} ${item.hint}`.toLowerCase().includes(q)
      )
    : [];

  const compactNav = Boolean(settings.chrome.compactSidebar);
  const showNavLegends = settings.chrome.showElementLegends !== false;
  const isRightNav = settings.chrome.sidebarPosition === 'right';
  const currentOpacity = settings.chrome.surfaceOpacity ?? 88;
  const currentBlur = settings.theme.glassBlurPx ?? settings.chrome.backdropBlurPx ?? 8;

  return (
    <div className="h-full overflow-y-auto bg-transparent odira-scroll">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
            <h1 className="font-editorial text-xl font-semibold text-[var(--text-primary)] tracking-tight">
              Configurações
            </h1>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-64 h-[34px] px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--surface-top-highlight)] hover:border-[var(--accent-primary)]/50 focus-within:border-[var(--accent-primary)] transition-colors shrink-0">
            <Search className="w-4 h-4 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar..."
              aria-label="Buscar configuração"
              className="flex-1 min-w-0 bg-transparent border-0 outline-none text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
            />
            {search && (
              <AccessibleTooltip content="Limpar busca" side="bottom">
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpar busca"
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            )}
          </div>
        </div>

        {/* Instant Search Results */}
        {q && (
          <SectionCard
            title={`Resultados para “${search}”`}
            subtitle={
              matchingQuickToggles.length
                ? 'Ajuste direto por aqui ou limpe a busca para explorar todas as abas.'
                : 'Nenhum atalho rápido bateu com esse termo — experimente navegar pelas abas abaixo.'
            }
          >
            {matchingQuickToggles.map((item) => (
              <SweetToggle
                key={item.key}
                label={`${item.label}`}
                hint={`${item.group} · ${item.hint}`}
                checked={item.checked}
                onChange={item.toggle}
              />
            ))}
          </SectionCard>
        )}

        {/* Two-Column Friendly Layout mirroring app Sidebar */}
        <div
          className={`grid gap-4 items-start ${
            isRightNav
              ? showNavLegends
                ? 'md:grid-cols-[1fr_224px]'
                : 'md:grid-cols-[1fr_56px]'
              : showNavLegends
                ? 'md:grid-cols-[224px_1fr]'
                : 'md:grid-cols-[56px_1fr]'
          }`}
        >
          {/* Sub-navigation matching app Sidebar */}
          <nav
            aria-label="Categorias de configurações"
            className={`odira-glass-nav flex md:flex-col gap-1 overflow-x-auto no-scrollbar p-1.5 rounded-2xl bg-[var(--cg-sidebar)] border border-[var(--border-subtle)] shadow-[var(--surface-top-highlight)] md:sticky md:top-4 select-none odira-scroll ${
              isRightNav ? 'md:order-2' : ''
            }`}
          >
            {navTabs.map((item, idx) => {
              const Icon = item.icon;
              const active = tab === item.id;
              const showGroupHeader =
                showNavLegends && (idx === 0 || navTabs[idx - 1].group !== item.group);
              return (
                <div key={item.id} className="contents md:block">
                  {showGroupHeader && (
                    <div className="hidden md:block px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      {item.group === 'global' ? 'Global' : 'Módulos'}
                    </div>
                  )}
                <AccessibleTooltip
                  title={showNavLegends ? undefined : item.label}
                  content={item.desc}
                  side={isRightNav ? 'left' : 'right'}
                >
                  <button
                    type="button"
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setTab(item.id)}
                    className={`relative flex items-center ${
                      showNavLegends ? 'gap-2.5 px-2.5' : 'justify-center px-2'
                    } ${
                      compactNav ? 'py-1.5 md:py-1 min-h-[36px] md:min-h-[30px]' : 'py-1.5 min-h-[36px] md:min-h-[34px]'
                    } rounded-lg text-left transition-colors shrink-0 md:w-full border cursor-pointer active:scale-[0.98] ${
                      active
                        ? 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold shadow-[var(--surface-top-highlight)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="hidden md:block absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-[var(--accent-primary)]"
                      />
                    )}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="md:hidden absolute bottom-0 left-1/2 -translate-x-1/2 h-[2.5px] w-6 rounded-full bg-[var(--accent-primary)]"
                      />
                    )}
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[var(--accent-primary)]' : 'opacity-80'
                      }`}
                    />
                    <span className="cg-legend text-[13px] whitespace-nowrap truncate">
                      {item.label}
                    </span>
                  </button>
                </AccessibleTooltip>
                </div>
              );
            })}
          </nav>

          {/* Active Category Panel */}
          <div key={tab} className={`space-y-4 min-w-0 odira-tab-enter ${isRightNav ? 'md:order-1' : ''}`}>
            {tab === 'aparencia' && (
              <>
                {/* Box 0: Perfil & Nome de exibição */}
                <SectionCard
                  title="Nome de exibição"
                  subtitle="Defina como você prefere ser chamado no Início e no perfil (substitui o nome da conta Google)."
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <div className="relative flex-1 min-w-0">
                      <User className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={settings.identity.customDisplayName || ''}
                        onChange={(e) =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            identity: {
                              ...prev.identity,
                              customDisplayName: e.target.value,
                            },
                          }))
                        }
                        placeholder={
                          accountDisplayName
                            ? `Padrão da conta: ${accountDisplayName}`
                            : 'Digite seu nome ou apelido...'
                        }
                        aria-label="Nome de exibição personalizado"
                        className={`${FIELD_CLS} pl-8`}
                      />
                    </div>
                    {Boolean(settings.identity.customDisplayName?.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateSettings((prev) => ({
                            ...prev,
                            identity: {
                              ...prev.identity,
                              customDisplayName: '',
                            },
                          }));
                          onNotify('Nome restaurado para o padrão da conta.');
                        }}
                        className={`${BTN_SECONDARY_CLS} whitespace-nowrap shrink-0`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Usar nome da conta
                      </button>
                    )}
                  </div>
                </SectionCard>

                {/* Box 0: Oficina de Temas por Universo (No-Code) */}
                {activeUniverseObj && onUpdateUniverseTheme && (
                  <SectionCard
                    title={`Oficina de Temas do Espaço — ${activeUniverseObj.name}`}
                    subtitle="Personalize paleta, fontes, fundo e opacidade dos cartões deste universo sem escrever CSS."
                  >
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                        {UNIVERSE_THEME_PRESETS.map((preset) => {
                          const selected = activeUniverseObj.theme_json?.preset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                onUpdateUniverseTheme({
                                  ...preset.theme,
                                  backgroundImage: activeUniverseObj.theme_json?.backgroundImage,
                                });
                                onNotify(`Tema "${preset.label}" aplicado ao espaço!`);
                              }}
                              className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                                selected
                                  ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]'
                                  : 'border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/60'
                              }`}
                              style={{ backgroundColor: preset.theme.surface, color: preset.theme.ink }}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-semibold truncate">{preset.label}</span>
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                                  style={{ backgroundColor: preset.theme.accent }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setThemeStudioOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-semibold hover:brightness-110 cursor-pointer"
                        >
                          <Palette className="w-3.5 h-3.5" />
                          <span>Abrir Editor Visual do Universo</span>
                        </button>
                        {activeUniverseObj.theme_json && (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateUniverseTheme(undefined);
                              onNotify('Espaço restaurado para o tema global.');
                            }}
                            className={`${BTN_SECONDARY_CLS} text-xs`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Usar tema global</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </SectionCard>
                )}

                {/* Box 1: Temas Prontos */}
                <SectionCard
                  title="Temas Prontos"
                  subtitle="Aplique paletas completas com fundo, tipografia e transparência em 1 clique."
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {CURATED_THEMES.map((curated) => {
                      const isMatch =
                        settings.theme.accentMode !== 'iridescent' &&
                        settings.theme.preset === curated.themePatch.preset &&
                        settings.theme.accentColor.toLowerCase() ===
                          (curated.themePatch.accentColor || '').toLowerCase() &&
                        (settings.background?.mode || 'preset') === curated.background.mode;
                      return (
                        <AccessibleTooltip
                          key={curated.id}
                          title={`${curated.name} (${curated.badge})`}
                          content={curated.description}
                          side="top"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateSettings((prev) => applyCuratedTheme(prev, curated.id));
                              onNotify(`Tema "${curated.name}" aplicado!`);
                            }}
                            className={`group text-left p-2 rounded-xl border transition-all flex flex-col gap-1.5 cursor-pointer ${
                              isMatch
                                ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--cg-accent-soft)]/35'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 hover:border-[var(--accent-primary)]/60 hover:bg-[var(--hover-tint)]'
                            }`}
                          >
                            <div
                              style={{
                                background: curated.preview.gradient || curated.preview.bg,
                              }}
                              className="w-full h-10 rounded-lg border border-white/10 overflow-hidden flex shadow-xs"
                            >
                              <div
                                style={{ backgroundColor: curated.preview.sidebar }}
                                className="w-5 h-full border-r border-white/10 p-1 flex flex-col gap-1"
                              >
                                <span
                                  style={{ backgroundColor: curated.preview.accent }}
                                  className="w-2.5 h-1 rounded-full block"
                                />
                                <span
                                  style={{ backgroundColor: curated.preview.ink, opacity: 0.35 }}
                                  className="w-2 h-1 rounded-full block"
                                />
                              </div>
                              <div className="flex-1 p-1.5 flex items-end justify-between gap-1">
                                <div
                                  style={{ backgroundColor: curated.preview.surface }}
                                  className="h-3.5 w-9 rounded-sm border border-white/10"
                                />
                                <div className="flex items-center gap-1">
                                  {curated.preview.accentSecondary && (
                                    <span
                                      style={{ backgroundColor: curated.preview.accentSecondary }}
                                      className="w-2 h-2 rounded-full block"
                                    />
                                  )}
                                  <span
                                    style={{ backgroundColor: curated.preview.accent }}
                                    className="w-2 h-2 rounded-full block"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                  {curated.name}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--hover-tint)] text-[var(--text-secondary)] shrink-0">
                                  {curated.badge}
                                </span>
                              </div>
                              {settings.chrome.showCardDescriptions && (
                                <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-snug mt-0.5">
                                  {curated.description}
                                </p>
                              )}
                            </div>
                          </button>
                        </AccessibleTooltip>
                      );
                    })}
                  </div>
                </SectionCard>

                {/* Box 2: Cor de destaque (paleta unificada em ordem cromática + Furta-Cor + cor livre proporcional) */}
                <SectionCard
                  title="Cor de destaque"
                  subtitle="Pinte botões, links, abas ativas e pequenos detalhes com a sua cor favorita ou em furta-cor animado."
                >
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/55 p-3 flex flex-col sm:flex-row sm:items-stretch gap-3">
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 flex-1">
                      {ACCENT_SWATCHES.map((sw) => {
                        const active =
                          settings.theme.accentMode !== 'iridescent' &&
                          settings.theme.useCustomAccent &&
                          settings.theme.accentColor.toLowerCase() === sw.color.toLowerCase();
                        return (
                          <AccessibleTooltip key={sw.color} content={sw.name} side="top">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSettings((prev) => ({
                                  ...prev,
                                  theme: {
                                    ...prev.theme,
                                    useCustomAccent: true,
                                    accentMode: 'solid',
                                    accentColor: sw.color,
                                  },
                                }))
                              }
                              aria-label={`Cor de destaque ${sw.name}`}
                              aria-pressed={active}
                              style={{ backgroundColor: sw.color }}
                              className={`h-7 w-full rounded-lg transition-transform cursor-pointer flex items-center justify-center border border-black/15 ${
                                active
                                  ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-[var(--text-primary)] scale-[1.06]'
                                  : 'hover:scale-105'
                              }`}
                            >
                              {active && (
                                <Check className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" />
                              )}
                            </button>
                          </AccessibleTooltip>
                        );
                      })}
                    </div>

                    <div
                      aria-hidden="true"
                      className="h-px w-full sm:h-auto sm:w-px bg-[var(--border-subtle)]/80 shrink-0"
                    />

                    <div className="flex flex-row sm:flex-col gap-2 shrink-0 sm:min-w-[144px]">
                      <AccessibleTooltip
                        title="Furta-Cor"
                        content="Anima botões, links e destaques continuamente nas cores dos módulos."
                        side="top"
                      >
                        <button
                          type="button"
                          aria-label="Cor de destaque Furta-Cor animada"
                          aria-pressed={settings.theme.accentMode === 'iridescent'}
                          onClick={() =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              theme: {
                                ...prev.theme,
                                useCustomAccent: true,
                                accentMode: 'iridescent',
                              },
                            }))
                          }
                          className={`flex-1 flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                            settings.theme.accentMode === 'iridescent'
                              ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--cg-accent-soft)]/50'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-[var(--accent-primary)] hover:bg-[var(--hover-tint)]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="w-6 h-6 rounded-md border border-white/25 shrink-0 flex items-center justify-center odira-iridescent-swatch"
                          >
                            {settings.theme.accentMode === 'iridescent' && (
                              <Check className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]" />
                            )}
                          </span>
                          <div className="min-w-0 leading-tight">
                            <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                              Furta-Cor
                            </div>
                            <div className="text-[10px] text-[var(--text-secondary)] truncate">
                              Animado
                            </div>
                          </div>
                        </button>
                      </AccessibleTooltip>

                      <AccessibleTooltip
                        title="Cor livre"
                        content="Escolha qualquer cor personalizada no seletor do sistema."
                        side="top"
                      >
                        <label className="flex-1 relative flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-[var(--accent-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer">
                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: settings.theme.accentColor }}
                            className="w-6 h-6 rounded-md border border-white/20 shadow-xs shrink-0"
                          />
                          <div className="min-w-0 leading-tight">
                            <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                              Cor livre
                            </div>
                            <div className="text-[10px] font-mono uppercase text-[var(--text-secondary)] truncate">
                              {settings.theme.accentColor}
                            </div>
                          </div>
                          <input
                            type="color"
                            aria-label="Escolher cor de destaque personalizada"
                            value={settings.theme.accentColor}
                            onChange={(e) =>
                              onUpdateSettings((prev) => ({
                                ...prev,
                                theme: {
                                  ...prev.theme,
                                  useCustomAccent: true,
                                  accentMode: 'solid',
                                  accentColor: e.target.value,
                                },
                              }))
                            }
                            className="sr-only"
                          />
                        </label>
                      </AccessibleTooltip>
                    </div>
                  </div>
                </SectionCard>

                {/* Box 3: Temas (9 opções organizadas por cor) */}
                <SectionCard title="Temas">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {THEME_PRESETS.map((preset) => {
                      const active = settings.theme.preset === preset.id;
                      return (
                        <AccessibleTooltip key={preset.id} content={preset.mood} side="top">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSettings((prev) => ({
                                ...prev,
                                theme: {
                                  ...prev.theme,
                                  preset: preset.id,
                                  useCustomAccent: false,
                                  accentMode: 'solid',
                                  accentColor: preset.accent,
                                },
                              }))
                            }
                            className={`group text-left p-2 rounded-xl border transition-all flex items-center gap-2.5 cursor-pointer ${
                              active
                                ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--cg-accent-soft)]/35'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 hover:border-[var(--accent-primary)]/50 hover:bg-[var(--hover-tint)]'
                            }`}
                          >
                            <div
                              style={{ backgroundColor: preset.bg, borderColor: preset.border }}
                              className="w-11 h-8 rounded-md border shrink-0 overflow-hidden flex shadow-2xs"
                            >
                              <div
                                style={{ backgroundColor: preset.sidebar, borderColor: preset.border }}
                                className="w-3 h-full border-r p-0.5 flex flex-col gap-0.5"
                              >
                                <span
                                  style={{ backgroundColor: preset.accent }}
                                  className="w-1.5 h-1 rounded-full block"
                                />
                              </div>
                              <div className="flex-1 p-1 flex items-end justify-end">
                                <span
                                  style={{ backgroundColor: preset.accent }}
                                  className="w-2 h-2 rounded-full block"
                                />
                              </div>
                            </div>

                            <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                                {preset.name}
                              </span>
                              {active && (
                                <Check className="w-3.5 h-3.5 text-[var(--cg-accent-text)] shrink-0" />
                              )}
                            </div>
                          </button>
                        </AccessibleTooltip>
                      );
                    })}
                  </div>
                </SectionCard>

                {/* Box 4: Plano de fundo */}
                <SectionCard
                  title="Plano de fundo"
                  subtitle="Defina um fundo global ou personalize cada área com imagem, gradiente, furta-cor ou cor sólida."
                >
                  <div className="space-y-6">
                    {/* Part 1: Área de trabalho */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="text-xs font-medium text-[var(--text-secondary)]" htmlFor="bg-workspace-target">
                        Área de trabalho:
                      </label>
                      <select
                        id="bg-workspace-target"
                        value={bgTargetId}
                        onChange={(e) => setBgTargetId(e.target.value)}
                        className={`flex-1 min-w-[210px] ${FIELD_CLS}`}
                      >
                        {workspaceBgOptions.map((opt) => {
                          const hasCustom =
                            opt.id !== 'global' && Boolean(settings.perWorkspaceBackgrounds?.[opt.id]);
                          return (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}{hasCustom ? ' • personalizado' : ''}
                            </option>
                          );
                        })}
                      </select>
                      {hasPerTargetOverride && (
                        <AccessibleTooltip
                          title="Herdar plano de fundo global"
                          content="Remove o fundo exclusivo desta área e volta a usar o plano de fundo global."
                          side="top"
                        >
                          <button
                            type="button"
                            aria-label="Herdar plano de fundo global"
                            onClick={clearTargetBgOverride}
                            className={`${BTN_SECONDARY_CLS} px-2.5 py-1.5`}
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Herdar global</span>
                          </button>
                        </AccessibleTooltip>
                      )}
                    </div>

                    {/* Part 2: Tipo de fundo e configurações */}
                    <div className="pt-5 border-t border-[var(--border-subtle)]/70 space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {(
                          [
                            { id: 'preset', label: 'Tema padrão' },
                            { id: 'solid', label: 'Cor sólida' },
                            { id: 'gradient', label: 'Gradiente' },
                            { id: 'iridescent', label: 'Furta-Cor' },
                            { id: 'image', label: 'Imagem' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateTargetBg((cur) => ({ ...cur, mode: opt.id }))}
                            className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                              bgConfig.mode === opt.id
                                ? 'border-[var(--accent-primary)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {bgConfig.mode === 'iridescent' && (
                        <div className="space-y-3 pt-1">
                          <div className="h-10 w-full rounded-xl border border-[var(--border-subtle)] overflow-hidden relative">
                            <div className="absolute inset-0 odira-bg-iridescent" />
                            {(bgConfig.dimPercent ?? 20) > 0 && (
                              <div
                                className="absolute inset-0 bg-black"
                                style={{ opacity: (bgConfig.dimPercent ?? 20) / 100 }}
                              />
                            )}
                          </div>
                          <div className="space-y-1">
                            <span className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                              <span>Escurecimento</span>
                              <span className="tabular-nums">{bgConfig.dimPercent ?? 20}%</span>
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={85}
                              aria-label="Escurecimento do fundo furta-cor"
                              value={bgConfig.dimPercent ?? 20}
                              onChange={(e) =>
                                updateTargetBg((cur) => ({
                                  ...cur,
                                  mode: 'iridescent',
                                  dimPercent: Number(e.target.value),
                                }))
                              }
                              style={rangeProgressStyle(bgConfig.dimPercent ?? 20, 0, 85)}
                              className="odira-range"
                            />
                          </div>
                        </div>
                      )}

                      {bgConfig.mode === 'solid' && (
                        <div className="flex items-center gap-3 pt-1">
                          <input
                            type="color"
                            aria-label="Cor sólida de fundo"
                            value={bgConfig.solidColor || '#0E1116'}
                            onChange={(e) =>
                              updateTargetBg((cur) => ({
                                ...cur,
                                mode: 'solid',
                                solidColor: e.target.value,
                              }))
                            }
                            className="w-10 h-9 rounded-lg border border-[var(--border-subtle)] bg-transparent cursor-pointer"
                          />
                          <span className="text-xs font-mono text-[var(--text-secondary)]">
                            {bgConfig.solidColor || '#0E1116'}
                          </span>
                        </div>
                      )}

                      {bgConfig.mode === 'gradient' && (
                        <div className="space-y-3 pt-1">
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {BACKGROUND_GRADIENT_PRESETS.map((gp) => (
                              <button
                                key={gp.id}
                                type="button"
                                onClick={() =>
                                  updateTargetBg((cur) => ({
                                    ...cur,
                                    mode: 'gradient',
                                    gradientType: gp.type,
                                    gradientAngle: gp.angle,
                                    gradientStops: [...gp.stops],
                                  }))
                                }
                                className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 hover:border-[var(--accent-primary)] hover:bg-[var(--hover-tint)] text-left space-y-1.5 transition-colors cursor-pointer"
                              >
                                <div
                                  className="h-6 rounded-md w-full"
                                  style={{
                                    backgroundImage:
                                      gp.type === 'radial'
                                        ? `radial-gradient(circle at 28% 22%, ${gp.stops.join(', ')})`
                                        : `linear-gradient(${gp.angle}deg, ${gp.stops.join(', ')})`,
                                  }}
                                />
                                <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">{gp.name}</div>
                              </button>
                            ))}
                          </div>

                          <div className="grid sm:grid-cols-4 gap-3 pt-1 items-end">
                            <div className="space-y-1">
                              <span className="block text-[11px] text-[var(--text-secondary)]">Tipo</span>
                              <select
                                value={bgConfig.gradientType || 'linear'}
                                onChange={(e) =>
                                  updateTargetBg((cur) => ({
                                    ...cur,
                                    mode: 'gradient',
                                    gradientType: e.target.value as 'linear' | 'radial',
                                  }))
                                }
                                className={FIELD_CLS}
                              >
                                <option value="linear">Linear</option>
                                <option value="radial">Radial</option>
                              </select>
                            </div>

                            <div className="space-y-1">
                              <span className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                                <span>Ângulo</span>
                                <span className="tabular-nums">{bgConfig.gradientAngle ?? 135}°</span>
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={360}
                                value={bgConfig.gradientAngle ?? 135}
                                onChange={(e) =>
                                  updateTargetBg((cur) => ({
                                    ...cur,
                                    mode: 'gradient',
                                    gradientAngle: Number(e.target.value),
                                  }))
                                }
                                style={rangeProgressStyle(bgConfig.gradientAngle ?? 135, 0, 360)}
                                className="odira-range"
                              />
                            </div>

                            <div className="space-y-1">
                              <span className="block text-[11px] text-[var(--text-secondary)]">Cor inicial</span>
                              <input
                                type="color"
                                aria-label="Cor inicial do gradiente"
                                value={bgConfig.gradientStops?.[0] || '#0F172A'}
                                onChange={(e) =>
                                  updateTargetBg((cur) => {
                                    const prevStops = [...(cur.gradientStops || ['#0F172A', '#311042'])];
                                    prevStops[0] = e.target.value;
                                    return { ...cur, mode: 'gradient', gradientStops: prevStops };
                                  })
                                }
                                className="w-full h-8 rounded-lg border border-[var(--border-subtle)] bg-transparent cursor-pointer"
                              />
                            </div>

                            <div className="space-y-1">
                              <span className="block text-[11px] text-[var(--text-secondary)]">Cor final</span>
                              <input
                                type="color"
                                aria-label="Cor final do gradiente"
                                value={bgConfig.gradientStops?.[bgConfig.gradientStops.length - 1] || '#311042'}
                                onChange={(e) =>
                                  updateTargetBg((cur) => {
                                    const prevStops = [...(cur.gradientStops || ['#0F172A', '#311042'])];
                                    prevStops[prevStops.length - 1] = e.target.value;
                                    return { ...cur, mode: 'gradient', gradientStops: prevStops };
                                  })
                                }
                                className="w-full h-8 rounded-lg border border-[var(--border-subtle)] bg-transparent cursor-pointer"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {bgConfig.mode === 'image' && (
                        <div className="space-y-3 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => bgFileInputRef.current?.click()}
                              className={BTN_PRIMARY_CLS}
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>Escolher imagem do PC</span>
                            </button>
                            <input
                              ref={bgFileInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={handleUploadBgImage}
                            />
                            <input
                              type="url"
                              value={bgConfig.imageUrl || ''}
                              onChange={(e) =>
                                updateTargetBg((cur) => ({
                                  ...cur,
                                  mode: 'image',
                                  imageBlobId: undefined,
                                  imageUrl: e.target.value,
                                }))
                              }
                              placeholder="Ou cole uma URL de imagem (https://...)"
                              aria-label="URL da imagem de fundo"
                              className={`flex-1 min-w-[200px] ${FIELD_CLS} py-2`}
                            />
                          </div>

                          <div className="grid sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <span className="block text-[11px] text-[var(--text-secondary)]">Enquadramento</span>
                              <select
                                value={bgConfig.sizeMode || 'cover'}
                                onChange={(e) =>
                                  updateTargetBg((cur) => ({
                                    ...cur,
                                    mode: 'image',
                                    sizeMode: e.target.value as 'cover' | 'contain' | 'repeat',
                                  }))
                                }
                                className={FIELD_CLS}
                              >
                                <option value="cover">Preencher tela (Cover)</option>
                                <option value="contain">Ajustar inteira (Contain)</option>
                                <option value="repeat">Ladrilho (Repetir)</option>
                              </select>
                            </div>

                            <div className="space-y-1">
                              <span className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                                <span>Desfoque</span>
                                <span className="tabular-nums">{bgConfig.blurPx ?? 0}px</span>
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={24}
                                value={bgConfig.blurPx ?? 0}
                                onChange={(e) =>
                                  updateTargetBg((cur) => ({
                                    ...cur,
                                    mode: 'image',
                                    blurPx: Number(e.target.value),
                                  }))
                                }
                                style={rangeProgressStyle(bgConfig.blurPx ?? 0, 0, 24)}
                                className="odira-range"
                              />
                            </div>

                            <div className="space-y-1">
                              <span className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                                <span>Escurecimento</span>
                                <span className="tabular-nums">{bgConfig.dimPercent ?? 35}%</span>
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={85}
                                value={bgConfig.dimPercent ?? 35}
                                onChange={(e) =>
                                  updateTargetBg((cur) => ({
                                    ...cur,
                                    mode: 'image',
                                    dimPercent: Number(e.target.value),
                                  }))
                                }
                                style={rangeProgressStyle(bgConfig.dimPercent ?? 35, 0, 85)}
                                className="odira-range"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Part 3: Opacidade do painel & Desfoque do painel (divididos na horizontal) */}
                    <div className="pt-5 border-t border-[var(--border-subtle)]/70 divide-y divide-[var(--border-subtle)]/60">
                      <div className="pb-4 grid sm:grid-cols-[150px_1fr_48px] items-center gap-2 sm:gap-4">
                        <label htmlFor="panel-opacity" className="text-xs font-medium text-[var(--text-primary)]">
                          Opacidade do painel
                        </label>
                        <input
                          id="panel-opacity"
                          type="range"
                          min={20}
                          max={100}
                          value={currentOpacity}
                          onChange={(e) =>
                            onUpdateSettings((p) => ({
                              ...p,
                              chrome: { ...p.chrome, surfaceOpacity: Number(e.target.value) },
                            }))
                          }
                          aria-label="Opacidade do painel"
                          style={rangeProgressStyle(currentOpacity, 20, 100)}
                          className="odira-range"
                        />
                        <span className="tabular-nums font-mono text-xs text-[var(--text-secondary)] sm:text-right">
                          {currentOpacity}%
                        </span>
                      </div>

                      <div className="pt-4 grid sm:grid-cols-[150px_1fr_48px] items-center gap-2 sm:gap-4">
                        <label htmlFor="panel-blur" className="text-xs font-medium text-[var(--text-primary)]">
                          Desfoque do painel
                        </label>
                        <input
                          id="panel-blur"
                          type="range"
                          min={0}
                          max={24}
                          value={currentBlur}
                          onChange={(e) => {
                            const blur = Number(e.target.value);
                            onUpdateSettings((p) => ({
                              ...p,
                              theme: { ...p.theme, glassBlurPx: blur },
                              chrome: { ...p.chrome, backdropBlurPx: blur },
                            }));
                          }}
                          aria-label="Desfoque do painel"
                          style={rangeProgressStyle(currentBlur, 0, 24)}
                          className="odira-range"
                        />
                        <span className="tabular-nums font-mono text-xs text-[var(--text-secondary)] sm:text-right">
                          {currentBlur}px
                        </span>
                      </div>
                    </div>
                  </div>
                </SectionCard>

                {/* Box 5: Tipografia, cantos e textura (reajuste visual com ícones e exemplos) */}
                <SectionCard
                  title="Tipografia, cantos e textura"
                  subtitle="Ajuste fontes, cantos, textura do papel e ritmo visual com pré-visualização imediata."
                >
                  <div className="space-y-6">
                    {/* Combinação de fontes — cartões com amostra Aa */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                        <Type className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                        <span>Combinação de fontes</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {FONT_PAIRING_CARDS.map((card) => {
                          const active =
                            settings.theme.fontPairing === card.id &&
                            !settings.theme.headingFont &&
                            !settings.theme.bodyFont;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              onClick={() =>
                                onUpdateSettings((p) => ({
                                  ...p,
                                  theme: {
                                    ...p.theme,
                                    fontPairing: card.id,
                                    headingFont: '',
                                    bodyFont: '',
                                  },
                                }))
                              }
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                                active
                                  ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--cg-accent-soft)]/35'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 hover:border-[var(--accent-primary)]/50 hover:bg-[var(--hover-tint)]'
                              }`}
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <span
                                  style={{ fontFamily: card.headingFamily }}
                                  className="text-xl font-semibold text-[var(--text-primary)] leading-none"
                                >
                                  Aa
                                </span>
                                {active && (
                                  <Check className="w-3.5 h-3.5 text-[var(--cg-accent-text)] shrink-0" />
                                )}
                              </div>
                              <span className="text-xs font-medium text-[var(--text-primary)]">
                                {card.label}
                              </span>
                              <span
                                style={{ fontFamily: card.bodyFamily }}
                                className="text-[10px] text-[var(--text-secondary)] truncate"
                              >
                                {card.sampleCaption}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Tamanho do texto + amostra viva & fontes separadas */}
                    <div className="pt-5 border-t border-[var(--border-subtle)]/70 space-y-4">
                      <div className="space-y-2">
                        <label
                          htmlFor="set-fsize"
                          className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Type className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                            Tamanho do texto
                          </span>
                          <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                            {settings.theme.baseFontSize}px
                          </span>
                        </label>
                        <input
                          id="set-fsize"
                          type="range"
                          min={13}
                          max={18}
                          step={1}
                          value={settings.theme.baseFontSize}
                          onChange={(e) =>
                            onUpdateSettings((p) => ({
                              ...p,
                              theme: { ...p.theme, baseFontSize: Number(e.target.value) },
                            }))
                          }
                          style={rangeProgressStyle(settings.theme.baseFontSize, 13, 18)}
                          className="odira-range"
                        />
                        <div
                          style={{ fontSize: `${settings.theme.baseFontSize}px` }}
                          className="px-3 py-2 rounded-lg border border-[var(--border-subtle)]/80 bg-[var(--bg-surface-elevated)]/40 text-[var(--text-secondary)] truncate"
                        >
                          A escrita ganha ritmo quando o espaço respira.
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="set-heading-font"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]"
                          >
                            <Heading className="w-3.5 h-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                            Fonte para títulos
                          </label>
                          <select
                            id="set-heading-font"
                            value={settings.theme.headingFont || ''}
                            onChange={(e) =>
                              onUpdateSettings((p) => ({
                                ...p,
                                theme: { ...p.theme, headingFont: e.target.value },
                              }))
                            }
                            className={`${FIELD_CLS} py-2`}
                          >
                            {FONT_FAMILY_OPTIONS.map((opt) => (
                              <option key={`h-${opt.id || 'default'}`} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="set-body-font"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]"
                          >
                            <AlignLeft className="w-3.5 h-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                            Fonte para texto
                          </label>
                          <select
                            id="set-body-font"
                            value={settings.theme.bodyFont || ''}
                            onChange={(e) =>
                              onUpdateSettings((p) => ({
                                ...p,
                                theme: { ...p.theme, bodyFont: e.target.value },
                              }))
                            }
                            className={`${FIELD_CLS} py-2`}
                          >
                            {FONT_FAMILY_OPTIONS.map((opt) => (
                              <option key={`b-${opt.id || 'default'}`} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Formato dos cantos & Papel do quadro */}
                    <div className="pt-5 border-t border-[var(--border-subtle)]/70 grid md:grid-cols-2 gap-5">
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                          <Square className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                          <span>Formato dos cantos</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 gap-2">
                          {CORNER_STYLE_CARDS.map((card) => {
                            const active = settings.theme.cornerStyle === card.id;
                            return (
                              <button
                                key={card.id}
                                type="button"
                                onClick={() =>
                                  onUpdateSettings((p) => ({
                                    ...p,
                                    theme: { ...p.theme, cornerStyle: card.id },
                                  }))
                                }
                                className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                                  active
                                    ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--cg-accent-soft)]/35'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 hover:border-[var(--accent-primary)]/50 hover:bg-[var(--hover-tint)]'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  style={{ borderRadius: card.previewRadius }}
                                  className="w-7 h-7 shrink-0 border-2 border-[var(--accent-primary)]/75 bg-[var(--bg-surface)]"
                                />
                                <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                                  {card.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                          <Grid2x2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                          <span>Papel do quadro e genealogia</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 gap-2">
                          {CANVAS_PATTERN_CARDS.map((card) => {
                            const active = settings.theme.canvasPattern === card.id;
                            return (
                              <button
                                key={card.id}
                                type="button"
                                onClick={() =>
                                  onUpdateSettings((p) => ({
                                    ...p,
                                    theme: { ...p.theme, canvasPattern: card.id },
                                  }))
                                }
                                className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                                  active
                                    ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--cg-accent-soft)]/35'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 hover:border-[var(--accent-primary)]/50 hover:bg-[var(--hover-tint)]'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  style={card.previewStyle}
                                  className="w-7 h-7 shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                                />
                                <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                                  {card.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Largura da folha de escrita */}
                    <div className="pt-5 border-t border-[var(--border-subtle)]/70 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                        <Maximize2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                        <span>Largura da folha de escrita</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {EDITOR_WIDTH_CARDS.map((card) => {
                          const active = settings.theme.editorWidth === card.id;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              onClick={() =>
                                onUpdateSettings((p) => ({
                                  ...p,
                                  theme: { ...p.theme, editorWidth: card.id },
                                }))
                              }
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                                active
                                  ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--cg-accent-soft)]/35'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 hover:border-[var(--accent-primary)]/50 hover:bg-[var(--hover-tint)]'
                              }`}
                            >
                              <div className="w-full h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 flex flex-col items-center justify-center gap-1">
                                <span className={`h-1 rounded-full bg-[var(--accent-primary)]/75 ${card.barWidthClass}`} />
                                <span className={`h-1 rounded-full bg-[var(--text-secondary)]/45 ${card.barWidthClass}`} />
                              </div>
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-medium text-[var(--text-primary)]">
                                  {card.label}
                                </span>
                                {active && (
                                  <Check className="w-3 h-3 text-[var(--cg-accent-text)] shrink-0" />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Escala de espaçamento & Densidade visual */}
                    <div className="pt-5 border-t border-[var(--border-subtle)]/70 grid sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                          <Rows3 className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                          <span>Escala de espaçamento</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'compact', label: 'Compacto', gapClass: 'gap-0.5' },
                              { id: 'normal', label: 'Padrão', gapClass: 'gap-1' },
                              { id: 'comfortable', label: 'Confortável', gapClass: 'gap-1.5' },
                            ] as const
                          ).map((opt) => {
                            const active = (settings.theme.spacingScale || 'normal') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  onUpdateSettings((p) => ({
                                    ...p,
                                    theme: { ...p.theme, spacingScale: opt.id },
                                  }))
                                }
                                className={`p-2 rounded-xl border text-center transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                                  active
                                    ? 'border-[var(--accent-primary)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                                }`}
                              >
                                <span aria-hidden="true" className={`w-6 h-5 flex flex-col justify-center ${opt.gapClass}`}>
                                  <span className="h-[2px] w-full rounded-full bg-current opacity-80" />
                                  <span className="h-[2px] w-full rounded-full bg-current opacity-55" />
                                  <span className="h-[2px] w-4 rounded-full bg-current opacity-55" />
                                </span>
                                <span className="text-[11px] font-medium">{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                          <Rows3 className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                          <span>Respiro visual</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'compacto' as DensityId, label: 'Compacto', padClass: 'p-0.5' },
                              { id: 'equilibrado' as DensityId, label: 'Equilibrado', padClass: 'p-1' },
                              { id: 'arejado' as DensityId, label: 'Arejado', padClass: 'p-1.5' },
                            ] as const
                          ).map((opt) => {
                            const active = settings.theme.density === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  onUpdateSettings((p) => ({
                                    ...p,
                                    theme: { ...p.theme, density: opt.id },
                                  }))
                                }
                                className={`p-2 rounded-xl border text-center transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                                  active
                                    ? 'border-[var(--accent-primary)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`w-7 h-5 rounded border border-current/45 flex items-center justify-center ${opt.padClass}`}
                                >
                                  <span className="w-full h-full rounded-[2px] bg-current/35" />
                                </span>
                                <span className="text-[11px] font-medium">{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Movimento e números */}
                    <div className="pt-4 border-t border-[var(--border-subtle)]/70">
                      <SweetToggle
                        label="Animações e transições suaves"
                        hint="Desative se preferir tudo instantâneo e silencioso."
                        checked={settings.theme.animations}
                        onChange={(v) =>
                          onUpdateSettings((p) => ({ ...p, theme: { ...p.theme, animations: v } }))
                        }
                      />
                      <SweetToggle
                        label="Números alinhados em coluna (tabular)"
                        hint="Mantém datas, contagens e tabelas bem alinhadas."
                        checked={settings.theme.tabularNumbers}
                        onChange={(v) =>
                          onUpdateSettings((p) => ({
                            ...p,
                            theme: { ...p.theme, tabularNumbers: v },
                          }))
                        }
                      />
                    </div>
                  </div>
                </SectionCard>

                {/* Box 6: Compartilhar e Salvar Tema */}
                <SectionCard
                  title="Compartilhar e Salvar Tema"
                  subtitle="Salve ou carregue seu tema em JSON com paleta, fundo, transparência e estilo visual."
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <AccessibleTooltip
                      title="Exportar tema (.json)"
                      content="Baixa um arquivo JSON com seu tema atual, cor de destaque, plano de fundo e estilo visual."
                      side="top"
                    >
                      <button
                        type="button"
                        aria-label="Exportar tema atual em arquivo JSON"
                        onClick={handleExportThemeJson}
                        className={BTN_PRIMARY_CLS}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tema (.json)</span>
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip
                      title="Importar tema (.json)"
                      content="Carrega e aplica um tema salvo anteriormente em arquivo JSON sem alterar seus dados."
                      side="top"
                    >
                      <button
                        type="button"
                        aria-label="Importar tema a partir de arquivo JSON"
                        onClick={() => importThemeRef.current?.click()}
                        className={BTN_SECONDARY_CLS}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Tema (.json)</span>
                      </button>
                    </AccessibleTooltip>
                    <input
                      ref={importThemeRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={handleImportThemeJson}
                    />
                  </div>
                </SectionCard>
              </>
            )}

            {tab === 'cofre' && (
              <>
                <SectionCard
                  title="Armazenamento Local & Persistência"
                  subtitle="Proteja seu cofre contra limpeza automática do navegador e acompanhe a cota estimada."
                >
                  <div className="space-y-3">
                    <VaultStoragePersistenceCard />

                    <div className="pt-3 border-t border-[var(--border-subtle)]/70 space-y-1.5">
                      <AccessibleTooltip
                        content="Livros, fotos, vídeos e áudios guardados no banco interno do navegador."
                        side="right"
                      >
                        <h4
                          tabIndex={0}
                          className="text-xs font-semibold text-[var(--text-primary)] inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded"
                        >
                          Arquivos no banco interno
                        </h4>
                      </AccessibleTooltip>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                          {blobStats
                            ? `${blobStats.count} arquivo(s) · ${blobStats.totalBytes > 0 ? formatBytesPt(blobStats.totalBytes) : '0 B'}`
                            : 'Calculando...'}
                        </div>
                        {onPruneOrphanBlobs && (
                          <AccessibleTooltip
                            title="Limpar arquivos órfãos"
                            content="Remove arquivos locais antigos que não pertencem mais a nenhum espaço ou livro."
                            side="top"
                          >
                            <button
                              type="button"
                              disabled={pruningBlobs}
                              aria-label="Limpar arquivos órfãos do armazenamento local"
                              onClick={async () => {
                                setPruningBlobs(true);
                                try {
                                  const res = await onPruneOrphanBlobs();
                                  const nextStats = await getBlobStorageStats();
                                  setBlobStats(nextStats);
                                  onNotify(
                                    res.removed > 0
                                      ? `${res.removed} arquivo(s) órfão(s) removido(s) (${formatBytesPt(res.freedBytes)}).`
                                      : 'Nenhum arquivo órfão encontrado.'
                                  );
                                } finally {
                                  setPruningBlobs(false);
                                }
                              }}
                              className={`${BTN_SECONDARY_CLS} px-3 py-1.5`}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              {pruningBlobs ? 'Limpando...' : 'Limpar arquivos órfãos'}
                            </button>
                          </AccessibleTooltip>
                        )}
                      </div>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Cópias de segurança e preferências"
                  subtitle="Seus dados ficam 100% locais no seu dispositivo. Exporte quando quiser guardar uma cópia."
                >
                  <div className="flex flex-wrap gap-2.5">
                    <AccessibleTooltip
                      title="Exportar cofre (.json)"
                      content="Baixa uma cópia completa de todos os seus espaços, dados e configurações em JSON."
                      side="top"
                    >
                      <button
                        type="button"
                        aria-label="Exportar cofre completo em JSON"
                        onClick={onExportVaultJson}
                        className={BTN_SECONDARY_CLS}
                      >
                        <Download className="w-3.5 h-3.5" />
                        Exportar cofre
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip
                      title="Importar cofre (.json)"
                      content="Restaura seus espaços, dados e configurações a partir de um arquivo de backup JSON."
                      side="top"
                    >
                      <button
                        type="button"
                        aria-label="Importar cofre a partir de arquivo JSON"
                        onClick={() => importVaultRef.current?.click()}
                        className={BTN_SECONDARY_CLS}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Importar cofre
                      </button>
                    </AccessibleTooltip>
                    <input
                      ref={importVaultRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onImportVaultJson(f);
                        e.target.value = '';
                      }}
                    />
                    <AccessibleTooltip
                      title="Exportar preferências"
                      content="Salva apenas suas configurações de aparência, temas e módulos em JSON."
                      side="top"
                    >
                      <button
                        type="button"
                        aria-label="Exportar somente as preferências em JSON"
                        onClick={handleExportPrefs}
                        className={BTN_SECONDARY_CLS}
                      >
                        <Download className="w-3.5 h-3.5" />
                        Exportar preferências
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip
                      title="Importar preferências"
                      content="Aplica configurações de aparência, temas e módulos de um JSON sem alterar seus espaços."
                      side="top"
                    >
                      <button
                        type="button"
                        aria-label="Importar preferências a partir de arquivo JSON"
                        onClick={() => importPrefsRef.current?.click()}
                        className={BTN_SECONDARY_CLS}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Importar preferências
                      </button>
                    </AccessibleTooltip>
                    <input
                      ref={importPrefsRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={handleImportPrefs}
                    />
                  </div>
                </SectionCard>

                <VaultRecoverySection
                  onRestoreItem={onRestoreMergeRecoveryItem}
                  onNotify={onNotify}
                />

                <CreatedSpacesSection
                  universes={universes}
                  activeUniverseId={activeUniverseId}
                  onOpenNewUniverse={onOpenNewUniverse}
                  onRenameUniverse={onRenameUniverse}
                  onChangeUniverseIcon={onChangeUniverseIcon}
                  onDeleteUniverse={onDeleteUniverse}
                />

                <SectionCard
                  title="Recomeçar com calma"
                  subtitle="Restaure apenas as aparências/ajustes ou zere todo o cofre local."
                >
                  <div className="flex flex-wrap items-center gap-3">
                    {!confirmResetPrefs ? (
                      <AccessibleTooltip
                        title="Restaurar preferências padrão"
                        content="Volta temas, fontes e ajustes visuais ao padrão inicial sem apagar seus espaços."
                        side="top"
                      >
                        <button
                          type="button"
                          aria-label="Restaurar preferências padrão"
                          onClick={() => setConfirmResetPrefs(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-700 dark:text-amber-300 rounded-lg border border-amber-400/70 dark:border-amber-600/60 hover:bg-amber-500/10 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restaurar preferências padrão
                        </button>
                      </AccessibleTooltip>
                    ) : (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-200 text-xs">
                        <span>Voltar tudo ao padrão?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onResetSettings();
                            setConfirmResetPrefs(false);
                          }}
                          className="font-semibold underline cursor-pointer"
                        >
                          Sim, restaurar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetPrefs(false)}
                          className="opacity-75 hover:opacity-100 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}

                    {!confirmClearVault ? (
                      <AccessibleTooltip
                        title="Apagar todos os espaços"
                        content="Remove permanentemente todos os espaços e dados locais deste navegador."
                        side="top"
                      >
                        <button
                          type="button"
                          aria-label="Apagar todos os espaços locais"
                          onClick={() => setConfirmClearVault(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 rounded-lg border border-rose-400/70 dark:border-rose-600/60 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Apagar todos os espaços
                        </button>
                      </AccessibleTooltip>
                    ) : (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/12 text-rose-800 dark:text-rose-200 text-xs">
                        <span>Apagar tudo mesmo?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onClearEntireVault();
                            setConfirmClearVault(false);
                          }}
                          className="font-semibold underline cursor-pointer"
                        >
                          Sim, limpar cofre
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearVault(false)}
                          className="opacity-80 hover:opacity-100 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                </SectionCard>
              </>
            )}

            {tab === 'acessibilidade' && (
              <ShortcutsAccessibilitySection
                settings={settings}
                onUpdateSettings={onUpdateSettings}
              />
            )}

            {tab === 'literario' && (
              <LiterarySettingsSection
                settings={settings}
                onUpdateSettings={onUpdateSettings}
              />
            )}

            {tab === 'visual' && (
              <VisualSettingsSection
                settings={settings}
                onUpdateSettings={onUpdateSettings}
              />
            )}

            {tab === 'musico' && (
              <MusicSettingsSection
                settings={settings}
                onUpdateSettings={onUpdateSettings}
              />
            )}

            {tab === 'drive' && (
              <div className="space-y-5">
                {driveStatusCard}
                {drivePanel}
                <SectionCard
                  title={
                    <span className="inline-flex items-center gap-2">
                      <span>Preferências de sincronização</span>
                      <GoogleDriveIcon className="w-4 h-4 shrink-0" />
                    </span>
                  }
                  subtitle="Controla quando suas alterações são enviadas automaticamente para a nuvem no Google Drive."
                >
                  <SweetToggle
                    label="Salvar mudanças grandes automaticamente"
                    hint="Envia automaticamente quando você cria ou exclui espaços, notas, livros, mídias e álbuns."
                    checked={settings.cloud?.autoSyncMajorChanges !== false}
                    onChange={(v) =>
                      onUpdateSettings((p) => ({
                        ...p,
                        cloud: {
                          autoSyncMajorChanges: v,
                          autoSyncContinuous: p.cloud?.autoSyncContinuous ?? true,
                          autoSyncDelaySec: p.cloud?.autoSyncDelaySec ?? 8,
                          syncBinaryAssets: p.cloud?.syncBinaryAssets ?? true,
                          confirmBeforeSync: p.cloud?.confirmBeforeSync ?? false,
                        },
                      }))
                    }
                  />
                  <SweetToggle
                    label="Salvamento automático"
                    hint="Mantém suas edições sincronizadas automaticamente na nuvem sempre que houver mudança real."
                    checked={settings.cloud?.autoSyncContinuous !== false}
                    onChange={(v) =>
                      onUpdateSettings((p) => ({
                        ...p,
                        cloud: {
                          autoSyncMajorChanges: p.cloud?.autoSyncMajorChanges ?? true,
                          autoSyncContinuous: v,
                          autoSyncDelaySec: p.cloud?.autoSyncDelaySec ?? 8,
                          syncBinaryAssets: p.cloud?.syncBinaryAssets ?? true,
                          confirmBeforeSync: p.cloud?.confirmBeforeSync ?? false,
                        },
                      }))
                    }
                  />
                  <SweetToggle
                    label="Pedir confirmação antes da sincronização manual"
                    hint="Solicita confirmação ao clicar em Sincronizar; exclusões e restaurações sempre pedem confirmação."
                    checked={Boolean(settings.cloud?.confirmBeforeSync)}
                    onChange={(v) =>
                      onUpdateSettings((p) => ({
                        ...p,
                        cloud: {
                          autoSyncMajorChanges: p.cloud?.autoSyncMajorChanges ?? true,
                          autoSyncContinuous: p.cloud?.autoSyncContinuous ?? true,
                          autoSyncDelaySec: p.cloud?.autoSyncDelaySec ?? 8,
                          syncBinaryAssets: p.cloud?.syncBinaryAssets ?? true,
                          confirmBeforeSync: v,
                        },
                      }))
                    }
                  />
                  <div className="pt-3">
                    <AccessibleTooltip
                      title="Atraso de save"
                      content="Tempo de espera após a última edição antes de enviar suas mudanças automaticamente para a nuvem."
                      side="top"
                    >
                      <div className="space-y-1.5">
                        <label
                          htmlFor="cloud-delay"
                          className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]"
                        >
                          <span>Atraso de save</span>
                          <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                            {settings.cloud?.autoSyncDelaySec ?? 8}s
                          </span>
                        </label>
                        <input
                          id="cloud-delay"
                          type="range"
                          min={3}
                          max={20}
                          step={1}
                          aria-label="Atraso de save em segundos"
                          value={settings.cloud?.autoSyncDelaySec ?? 8}
                          onChange={(e) =>
                            onUpdateSettings((p) => ({
                              ...p,
                              cloud: {
                                autoSyncMajorChanges: p.cloud?.autoSyncMajorChanges ?? true,
                                autoSyncContinuous: p.cloud?.autoSyncContinuous ?? true,
                                autoSyncDelaySec: Number(e.target.value),
                                syncBinaryAssets: p.cloud?.syncBinaryAssets ?? true,
                                confirmBeforeSync: p.cloud?.confirmBeforeSync ?? false,
                              },
                            }))
                          }
                          style={rangeProgressStyle(settings.cloud?.autoSyncDelaySec ?? 8, 3, 20)}
                          className="odira-range sm:max-w-64"
                        />
                      </div>
                    </AccessibleTooltip>
                  </div>
                </SectionCard>
              </div>
            )}
          </div>
        </div>
      </div>
      {activeUniverseObj && onUpdateUniverseTheme && (
        <ThemeStudio
          open={themeStudioOpen}
          universeName={activeUniverseObj.name}
          theme={activeUniverseObj.theme_json}
          onChange={onUpdateUniverseTheme}
          onClose={() => setThemeStudioOpen(false)}
        />
      )}
    </div>
  );
}
