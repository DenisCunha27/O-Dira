import type {
  ActiveSection,
  AppSettings,
  EditorialStatus,
  EntityType,
  ThemePresetId,
  VaultDatabase,
} from '../types/vault';
import {
  ENTITY_TYPE_LABELS,
  ENTITY_TYPE_PLURALS,
  STATUS_LABELS,
} from '../types/vault';
import { DEFAULT_BACKGROUND_CONFIG } from '../../shared/utils/customizationLogic';

export interface ThemePresetMeta {
  id: ThemePresetId;
  name: string;
  mood: string;
  dark: boolean;
  bg: string;
  sidebar: string;
  surface: string;
  surfaceSoft: string;
  border: string;
  ink: string;
  inkMuted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentText: string;
}

export const THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'carmesim',
    name: 'Carmesim',
    mood: 'Obsidiana e rubi editorial',
    dark: true,
    bg: '#130C0E',
    sidebar: '#1A1013',
    surface: '#211418',
    surfaceSoft: '#2A1A1F',
    border: '#3C252C',
    ink: '#FAF0F2',
    inkMuted: '#B89AA2',
    accent: '#E11D48',
    accentHover: '#BE123C',
    accentSoft: '#3B1520',
    accentText: '#FDA4AF',
  },
  {
    id: 'ouro',
    name: 'Jarona',
    mood: 'Âmbar escuro e laranja vivo',
    dark: true,
    bg: '#140E0A',
    sidebar: '#1B130E',
    surface: '#221811',
    surfaceSoft: '#2B1E15',
    border: '#3D2B1E',
    ink: '#FBF2EB',
    inkMuted: '#B8A08E',
    accent: '#F97316',
    accentHover: '#EA580C',
    accentSoft: '#382010',
    accentText: '#FDBA74',
  },
  {
    id: 'floresta',
    name: 'Bosque',
    mood: 'Pinho profundo e musgo',
    dark: true,
    bg: '#0D1411',
    sidebar: '#121C17',
    surface: '#16231D',
    surfaceSoft: '#1C2C24',
    border: '#263930',
    ink: '#E6F2EC',
    inkMuted: '#8FA89B',
    accent: '#10B981',
    accentHover: '#059669',
    accentSoft: '#163126',
    accentText: '#6EE7B7',
  },
  {
    id: 'marinho',
    name: 'Glub-Glub',
    mood: 'Petróleo profundo e turquesa calma',
    dark: true,
    bg: '#0B1319',
    sidebar: '#101B23',
    surface: '#14222C',
    surfaceSoft: '#1A2C38',
    border: '#243B4A',
    ink: '#E6F1F7',
    inkMuted: '#8BA6B8',
    accent: '#14B8A6',
    accentHover: '#0D9488',
    accentSoft: '#133136',
    accentText: '#5EEAD4',
  },
  {
    id: 'cyber',
    name: 'Panks',
    mood: 'Ardósia elétrica e ciano vivo',
    dark: true,
    bg: '#080D14',
    sidebar: '#0C131D',
    surface: '#101927',
    surfaceSoft: '#162234',
    border: '#1F324B',
    ink: '#E6F7FF',
    inkMuted: '#7FA5C2',
    accent: '#06B6D4',
    accentHover: '#0891B2',
    accentSoft: '#0E2E3A',
    accentText: '#67E8F9',
  },
  {
    id: 'noturna',
    name: 'Noite',
    mood: 'Azul carvão equilibrado',
    dark: true,
    bg: '#0E1116',
    sidebar: '#141820',
    surface: '#161B22',
    surfaceSoft: '#1B212C',
    border: '#242A35',
    ink: '#EDF2F7',
    inkMuted: '#94A3B8',
    accent: '#3B82F6',
    accentHover: '#2563EB',
    accentSoft: '#1E293B',
    accentText: '#93C5FD',
  },
  {
    id: 'ameixa',
    name: 'Fotocópia',
    mood: 'Índigo escuro e violeta suave',
    dark: true,
    bg: '#121018',
    sidebar: '#181521',
    surface: '#1D1928',
    surfaceSoft: '#242032',
    border: '#312B42',
    ink: '#EFEAF8',
    inkMuted: '#A49BB8',
    accent: '#8B5CF6',
    accentHover: '#7C3AED',
    accentSoft: '#2A2142',
    accentText: '#C4B5FD',
  },
  {
    id: 'ardosia',
    name: 'Clássico',
    mood: 'Cinza profundo neutro',
    dark: true,
    bg: '#111113',
    sidebar: '#17171A',
    surface: '#1C1C20',
    surfaceSoft: '#232328',
    border: '#2E2E35',
    ink: '#F0F0F3',
    inkMuted: '#9B9BA6',
    accent: '#6366F1',
    accentHover: '#4F46E5',
    accentSoft: '#23243B',
    accentText: '#A5B4FC',
  },
  {
    id: 'oled',
    name: 'Destaque',
    mood: 'Preto absoluto de alto contraste',
    dark: true,
    bg: '#000000',
    sidebar: '#06070A',
    surface: '#0B0D12',
    surfaceSoft: '#12151D',
    border: '#1E2330',
    ink: '#F8FAFC',
    inkMuted: '#8A94A6',
    accent: '#3B82F6',
    accentHover: '#2563EB',
    accentSoft: '#101D35',
    accentText: '#93C5FD',
  },
];

const LEGACY_THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'obsidiana',
    name: 'Café & Âmbar',
    mood: 'Carvão quente e dourado',
    dark: true,
    bg: '#14110F',
    sidebar: '#1B1613',
    surface: '#211B17',
    surfaceSoft: '#29221D',
    border: '#362D26',
    ink: '#F5EDE4',
    inkMuted: '#B3A192',
    accent: '#D97706',
    accentHover: '#B45309',
    accentSoft: '#352616',
    accentText: '#FCD34D',
  },
];

export interface CuratedThemeBundle {
  id: string;
  name: string;
  description: string;
  badge: string;
  preview: {
    bg: string;
    sidebar: string;
    surface: string;
    accent: string;
    accentSecondary?: string;
    ink: string;
    gradient?: string;
  };
  themePatch: Partial<AppSettings['theme']>;
  background: NonNullable<AppSettings['background']>;
  chromePatch: Partial<AppSettings['chrome']>;
}

export const CURATED_THEMES: CuratedThemeBundle[] = [
  {
    id: 'obsidian-padrao',
    name: 'Clássico',
    description: 'Escuro limpo com destaque índigo e violeta equilibrado',
    badge: 'Escuro',
    preview: {
      bg: '#111113',
      sidebar: '#17171A',
      surface: '#1C1C20',
      accent: '#7C3AED',
      accentSecondary: '#6366F1',
      ink: '#F0F0F3',
    },
    themePatch: {
      preset: 'ardosia',
      accentColor: '#7C3AED',
      useCustomAccent: true,
      fontPairing: 'editorial',
      headingFont: 'fraunces',
      bodyFont: 'jakarta',
      cornerStyle: 'arredondado',
      spacingScale: 'normal',
      glassBlurPx: 8,
    },
    background: {
      ...DEFAULT_BACKGROUND_CONFIG,
      mode: 'preset',
    },
    chromePatch: {
      surfaceOpacity: 92,
      backdropBlurPx: 8,
      reducedTransparency: false,
    },
  },
  {
    id: 'cosmos-roxo',
    name: 'Denicos',
    description: 'Gradiente espacial escuro, roxo vibrante e vidro fosco',
    badge: 'Glass',
    preview: {
      bg: '#0E091E',
      sidebar: '#17102E',
      surface: '#1F163B',
      accent: '#A855F7',
      accentSecondary: '#6366F1',
      ink: '#F3EEFF',
      gradient: 'radial-gradient(circle at 25% 20%, #2E1065, #120B29, #060410)',
    },
    themePatch: {
      preset: 'ameixa',
      accentColor: '#A855F7',
      useCustomAccent: true,
      fontPairing: 'editorial',
      headingFont: 'fraunces',
      bodyFont: 'jakarta',
      cornerStyle: 'acolhedor',
      spacingScale: 'comfortable',
      glassBlurPx: 16,
    },
    background: {
      ...DEFAULT_BACKGROUND_CONFIG,
      mode: 'gradient',
      gradientType: 'radial',
      gradientAngle: 135,
      gradientStops: ['#2E1065', '#120B29', '#060410'],
      dimPercent: 18,
    },
    chromePatch: {
      surfaceOpacity: 74,
      backdropBlurPx: 16,
      reducedTransparency: false,
    },
  },
  {
    id: 'pergaminho-quente',
    name: 'Quente',
    description: 'Claro sépia editorial em pergaminho com âmbar dourado',
    badge: 'Claro',
    preview: {
      bg: '#F5EFE2',
      sidebar: '#EDE4D1',
      surface: '#FBF8F1',
      accent: '#D97706',
      ink: '#2B2118',
    },
    themePatch: {
      preset: 'obsidiana',
      accentColor: '#D97706',
      useCustomAccent: true,
      fontPairing: 'literario',
      headingFont: 'fraunces',
      bodyFont: 'georgia',
      cornerStyle: 'suave',
      spacingScale: 'comfortable',
      glassBlurPx: 6,
    },
    background: {
      ...DEFAULT_BACKGROUND_CONFIG,
      mode: 'solid',
      solidColor: '#F5EFE2',
    },
    chromePatch: {
      surfaceOpacity: 92,
      backdropBlurPx: 6,
      reducedTransparency: false,
    },
  },
  {
    id: 'cyber-neon',
    name: 'TikTok',
    description: 'Escuro profundo com ciano elétrico, magenta neon e brilho',
    badge: 'Neon',
    preview: {
      bg: '#060913',
      sidebar: '#0A1020',
      surface: '#0E162B',
      accent: '#06B6D4',
      accentSecondary: '#EC4899',
      ink: '#E6F7FF',
      gradient: 'linear-gradient(135deg, #061826, #140826, #060913)',
    },
    themePatch: {
      preset: 'cyber',
      accentColor: '#EC4899',
      useCustomAccent: true,
      fontPairing: 'tecnico',
      headingFont: 'mono',
      bodyFont: 'jakarta',
      cornerStyle: 'nitido',
      spacingScale: 'compact',
      glassBlurPx: 14,
    },
    background: {
      ...DEFAULT_BACKGROUND_CONFIG,
      mode: 'gradient',
      gradientType: 'linear',
      gradientAngle: 135,
      gradientStops: ['#061826', '#140826', '#060913'],
      dimPercent: 22,
    },
    chromePatch: {
      surfaceOpacity: 78,
      backdropBlurPx: 14,
      reducedTransparency: false,
    },
  },
  {
    id: 'viscera',
    name: 'Víscera',
    description: 'Escuro vermelho sangue opaco, denso e sem transparências',
    badge: 'Opaco',
    preview: {
      bg: '#130708',
      sidebar: '#1B0A0C',
      surface: '#230D10',
      accent: '#DC2626',
      accentSecondary: '#991B1B',
      ink: '#FBECEE',
    },
    themePatch: {
      preset: 'carmesim',
      accentColor: '#DC2626',
      useCustomAccent: true,
      fontPairing: 'editorial',
      headingFont: 'fraunces',
      bodyFont: 'jakarta',
      cornerStyle: 'suave',
      spacingScale: 'normal',
      glassBlurPx: 0,
    },
    background: {
      ...DEFAULT_BACKGROUND_CONFIG,
      mode: 'solid',
      solidColor: '#130708',
    },
    chromePatch: {
      surfaceOpacity: 100,
      backdropBlurPx: 0,
      reducedTransparency: true,
    },
  },
  {
    id: 'alto-contraste',
    name: 'Alto Contraste',
    description: 'Preto absoluto, texto branco nítido e destaque âmbar',
    badge: 'Acessível',
    preview: {
      bg: '#000000',
      sidebar: '#050505',
      surface: '#0A0A0A',
      accent: '#F59E0B',
      ink: '#FFFFFF',
    },
    themePatch: {
      preset: 'oled',
      accentColor: '#F59E0B',
      useCustomAccent: true,
      fontPairing: 'moderno',
      headingFont: 'system',
      bodyFont: 'system',
      cornerStyle: 'nitido',
      spacingScale: 'comfortable',
      glassBlurPx: 0,
    },
    background: {
      ...DEFAULT_BACKGROUND_CONFIG,
      mode: 'solid',
      solidColor: '#000000',
    },
    chromePatch: {
      surfaceOpacity: 100,
      backdropBlurPx: 0,
      reducedTransparency: true,
    },
  },
];

export interface FontOption {
  id: string;
  label: string;
  cssValue: string;
}

export const FONT_FAMILY_OPTIONS: FontOption[] = [
  { id: '', label: 'Padrão do tema', cssValue: '' },
  { id: 'fraunces', label: 'Fraunces (Editorial Serif)', cssValue: '"Fraunces", Georgia, Cambria, serif' },
  {
    id: 'jakarta',
    label: 'Plus Jakarta Sans (Moderna)',
    cssValue: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  {
    id: 'mono',
    label: 'IBM Plex Mono (Técnica)',
    cssValue: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  { id: 'georgia', label: 'Georgia (Clássica Serif)', cssValue: 'Georgia, "Times New Roman", serif' },
  {
    id: 'system',
    label: 'Sistema (UI Nativa)',
    cssValue: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
];

export function resolveFontStack(fontId?: string): string | null {
  if (!fontId) return null;
  const found = FONT_FAMILY_OPTIONS.find((f) => f.id === fontId);
  if (found && found.cssValue) return found.cssValue;
  return null;
}

export function applyCuratedTheme(prev: AppSettings, curatedId: string): AppSettings {
  const bundle = CURATED_THEMES.find((t) => t.id === curatedId);
  if (!bundle) return prev;
  return {
    ...prev,
    theme: {
      ...prev.theme,
      accentMode: 'solid',
      ...bundle.themePatch,
    },
    background: {
      ...DEFAULT_BACKGROUND_CONFIG,
      ...bundle.background,
    },
    chrome: {
      ...prev.chrome,
      ...bundle.chromePatch,
    },
  };
}

export const ACCENT_SWATCHES: Array<{ name: string; color: string; hover: string }> = [
  { name: 'Carmim', color: '#B91C1C', hover: '#991B1B' },
  { name: 'Rubi', color: '#DC2626', hover: '#B91C1C' },
  { name: 'Terracota', color: '#C2410C', hover: '#9A3412' },
  { name: 'Laranja', color: '#EA580C', hover: '#C2410C' },
  { name: 'Mel', color: '#B45309', hover: '#92400E' },
  { name: 'Âmbar', color: '#D97706', hover: '#B45309' },
  { name: 'Dourado', color: '#CA8A04', hover: '#A16207' },
  { name: 'Oliva', color: '#65A30D', hover: '#4D7C0F' },
  { name: 'Musgo', color: '#15803D', hover: '#166534' },
  { name: 'Esmeralda', color: '#059669', hover: '#047857' },
  { name: 'Turquesa', color: '#0F766E', hover: '#115E59' },
  { name: 'Ciano', color: '#0891B2', hover: '#0E7490' },
  { name: 'Oceano', color: '#0369A1', hover: '#075985' },
  { name: 'Cobalto', color: '#1D4ED8', hover: '#1E40AF' },
  { name: 'Índigo', color: '#4338CA', hover: '#3730A3' },
  { name: 'Íris', color: '#6D28D9', hover: '#5B21B6' },
  { name: 'Violeta', color: '#7C3AED', hover: '#6D28D9' },
  { name: 'Ameixa', color: '#86198F', hover: '#701A75' },
  { name: 'Rosa antigo', color: '#BE123C', hover: '#9F1239' },
  { name: 'Ardósia', color: '#475569', hover: '#334155' },
];

export const DEFAULT_SECTION_LABELS: Record<ActiveSection, string> = {
  inicio: 'Início',
  documentos: 'Documentos',
  notas: 'Notas',
  quadro: 'Canvas',
  worldbuilding: 'WorldBuilding',
  personagens: 'Personagens',
  bases: 'Catálogo',
  avatar: 'Personagens',
  cronologia: 'Cronologia',
  mapas: 'Mapas',
  genealogia: 'Genealogia',
  diario: 'Diário e Tarefas',
  chat: 'Chat',
  configuracoes: 'Configurações',
};

export const DEFAULT_SETTINGS: AppSettings = {
  identity: {
    brandName: 'O-Dirã',
    brandSubtitle: '',
    brandIcon: 'compass',
    welcomeNote: '',
    customDisplayName: '',
  },
  theme: {
    preset: 'ameixa',
    accentColor: '#A855F7',
    useCustomAccent: true,
    accentMode: 'solid',
    fontPairing: 'editorial',
    baseFontSize: 15,
    cornerStyle: 'acolhedor',
    density: 'equilibrado',
    canvasPattern: 'pontos',
    editorWidth: 'media',
    lineHeight: 'confortavel',
    animations: true,
    tabularNumbers: true,
    headingFont: 'fraunces',
    bodyFont: 'jakarta',
    spacingScale: 'comfortable',
    glassBlurPx: 16,
  },
  icons: {
    sections: {
      inicio: 'layout-grid',
      documentos: 'file-text',
      notas: 'book-open',
      quadro: 'pen-tool',
      worldbuilding: 'globe',
      personagens: 'user',
      bases: 'table',
      avatar: 'user',
      cronologia: 'clock',
      mapas: 'map',
      genealogia: 'git-fork',
      diario: 'calendar',
      chat: 'message-circle',
      configuracoes: 'settings',
    },
    entities: {
      mundo: 'globe',
      personagem: 'user',
      historia: 'feather',
      lugar: 'map-pin',
      faccao: 'flag',
      artefato: 'sparkles',
      diario: 'sun',
      nota: 'file-text',
    },
    entityColors: {
      mundo: '#1D4ED8',
      personagem: '#0F766E',
      historia: '#B45309',
      lugar: '#4338CA',
      faccao: '#9F1239',
      artefato: '#6D28D9',
      diario: '#475569',
      nota: '#64748B',
    },
  },
  labels: {
    sections: {},
    entitiesSingular: {},
    entitiesPlural: {},
    statuses: {},
  },
  modules: {
    inicio: true,
    documentos: true,
    notas: true,
    quadro: true,
    worldbuilding: true,
    personagens: true,
    bases: true,
    avatar: true,
    cronologia: true,
    mapas: true,
    genealogia: true,
    diario: true,
    chat: true,
  },
  chrome: {
    sidebarWidth: 256,
    sidebarPosition: 'left',
    compactSidebar: false,
    reducedTransparency: false,
    showElementLegends: true,
    showCardDescriptions: false,
    defaultWorkspaceKind: 'visual',
    showArchiveTree: true,
    showEntityCounts: true,
    showEntityIconsInTree: true,
    showSearchButton: true,
    showQuickCapture: false,
    showThemeToggle: false,
    showBackupButton: true,
    showBreadcrumb: true,
    showHeaderNewNote: true,
    surfaceOpacity: 74,
    backdropBlurPx: 16,
  },
  home: {
    showTagline: true,
    showStats: true,
    showPinned: true,
    showRecent: true,
    showStudios: false,
    showInbox: true,
    showTasks: true,
  },
  editor: {
    defaultMode: 'documento',
    defaultInspectorOpen: false,
    showTabs: true,
    showProperties: true,
    showAliases: true,
    showSupertags: true,
    showWordCount: true,
    showCoverButton: true,
    showSplitButton: true,
    showFocusButton: true,
    showExportButton: true,
    showDuplicateButton: true,
    showBacklinks: true,
    showUnlinkedMentions: true,
    showOutlineTab: true,
    showHistoryTab: true,
    enableSlashCommands: true,
    enableWikilinkAutocomplete: true,
    enableHoverPreview: true,
    autoCreateWikilinks: true,
    spellCheck: true,
  },
  databases: {
    enableTable: true,
    enableKanban: true,
    enableGallery: true,
    enableFormulas: true,
    showColumnSummaries: true,
  },
  timeline: {
    defaultView: 'trilhas',
    showImportance: true,
    showCategories: true,
  },
  maps: {
    defaultShowGrid: true,
    defaultShowRoutes: true,
    defaultShowLabels: true,
    showCompass: true,
    showScaleBar: true,
    showCoordinates: true,
    enableVisualCreator: true,
    defaultScaleUnit: 'Km',
  },
  genealogy: {
    defaultHighlightLineage: true,
    showDates: true,
    showEpithet: true,
    showPortraits: true,
    showLegend: true,
  },
  whiteboard: {
    dragGroupMovesChildren: true,
    snapToGrid: false,
    gridSize: 20,
    showFloatingDock: true,
    showCounts: true,
    enableFreehand: true,
    enableConnectorLabels: true,
  },
  interaction: {
    enableContextMenus: true,
    enableKeyboardShortcuts: true,
    showToasts: true,
    confirmDeletes: true,
    defaultCalendarName: 'Era Comum',
    autoSaveMs: 120,
    focusDimOpacity: 85,
  },
  cloud: {
    autoSyncMajorChanges: true,
    autoSyncContinuous: true,
    autoSyncDelaySec: 8,
    syncBinaryAssets: true,
    confirmBeforeSync: false,
  },
  library: {
    defaultPdfViewMode: 'single',
    autoUploadBooksToDrive: true,
  },
  audio: {
    masterVolume: 0.85,
    muted: false,
    uiSoundsEnabled: true,
    uiSoundsVolume: 0.7,
  },
  ai: {
    npcAiEnabled: true,
    gemmaMinCooldownMs: 4500,
    gemmaMaxCallsPerMinute: 10,
  },
  accessibility: {
    highContrast: false,
  },
  literary: {
    bibleDefaultSort: 'alfabetica',
    dictionaryDefaultView: 'tabela',
    dictionaryPageSize: 6,
  },
  visual: {
    threeDQuality: 'equilibrado',
    threeDShadows: true,
    threeDClothPhysics: true,
    moodboardZoomSensitivity: 1.0,
    avatarZoomSensitivity: 1.0,
  },
  music: {
    continuePlaybackAcrossTabs: true,
    showGlobalMiniPlayer: true,
    defaultBpm: 120,
    metronomeDefaultOn: true,
    vinylCrackleDefault: false,
  },
  casual: {
    gameAudioVolume: 0.8,
    gameAudioMuted: false,
    movementScheme: 'both',
    quimeGraphicsQuality: 'alto',
  },
  background: { ...DEFAULT_BACKGROUND_CONFIG },
  perWorkspaceBackgrounds: {},
  customElements: {},
  elementOrder: {},
};

const ALL_KNOWN_THEME_PRESETS: ThemePresetMeta[] = [...THEME_PRESETS, ...LEGACY_THEME_PRESETS];

export function mergeSettings(partial?: Partial<AppSettings> | null): AppSettings {
  if (!partial || typeof partial !== 'object') {
    return structuredClone(DEFAULT_SETTINGS);
  }
  const rawPreset = partial.theme?.preset;
  const safePreset: ThemePresetId =
    rawPreset && ALL_KNOWN_THEME_PRESETS.some((t) => t.id === rawPreset) ? rawPreset : 'noturna';
  const mergedIdentity = { ...DEFAULT_SETTINGS.identity, ...(partial.identity || {}) };
  if (mergedIdentity.brandName === 'Cosmógrafo' || mergedIdentity.brandName === "Tugu'ra O-Dirã") {
    mergedIdentity.brandName = 'O-Dirã';
  }
  const mergedSectionIcons = {
    ...DEFAULT_SETTINGS.icons.sections,
    ...(partial.icons?.sections || {}),
  };
  if (mergedSectionIcons.configuracoes === 'sliders') {
    mergedSectionIcons.configuracoes = 'settings';
  }
  const mergedCloud = { ...DEFAULT_SETTINGS.cloud!, ...(partial.cloud || {}) };
  try {
    if (
      typeof window !== 'undefined' &&
      !window.localStorage.getItem('odira_autosync_default_on_v1')
    ) {
      mergedCloud.autoSyncContinuous = true;
      window.localStorage.setItem('odira_autosync_default_on_v1', '1');
    }
  } catch {
    // ignore storage errors
  }
  return {
    identity: mergedIdentity,
    theme: { ...DEFAULT_SETTINGS.theme, ...(partial.theme || {}), preset: safePreset },
    icons: {
      sections: mergedSectionIcons,
      entities: { ...DEFAULT_SETTINGS.icons.entities, ...(partial.icons?.entities || {}) },
      entityColors: {
        ...DEFAULT_SETTINGS.icons.entityColors,
        ...(partial.icons?.entityColors || {}),
      },
    },
    labels: {
      sections: { ...(partial.labels?.sections || {}) },
      entitiesSingular: { ...(partial.labels?.entitiesSingular || {}) },
      entitiesPlural: { ...(partial.labels?.entitiesPlural || {}) },
      statuses: { ...(partial.labels?.statuses || {}) },
    },
    modules: { ...DEFAULT_SETTINGS.modules, ...(partial.modules || {}) },
    chrome: { ...DEFAULT_SETTINGS.chrome, ...(partial.chrome || {}) },
    home: { ...DEFAULT_SETTINGS.home, ...(partial.home || {}) },
    editor: { ...DEFAULT_SETTINGS.editor, ...(partial.editor || {}) },
    databases: { ...DEFAULT_SETTINGS.databases, ...(partial.databases || {}) },
    timeline: { ...DEFAULT_SETTINGS.timeline, ...(partial.timeline || {}) },
    maps: { ...DEFAULT_SETTINGS.maps, ...(partial.maps || {}) },
    genealogy: { ...DEFAULT_SETTINGS.genealogy, ...(partial.genealogy || {}) },
    whiteboard: { ...DEFAULT_SETTINGS.whiteboard, ...(partial.whiteboard || {}) },
    interaction: { ...DEFAULT_SETTINGS.interaction, ...(partial.interaction || {}) },
    cloud: mergedCloud,
    library: { ...DEFAULT_SETTINGS.library!, ...(partial.library || {}) },
    audio: { ...DEFAULT_SETTINGS.audio!, ...(partial.audio || {}) },
    ai: { ...DEFAULT_SETTINGS.ai!, ...(partial.ai || {}) },
    accessibility: { ...DEFAULT_SETTINGS.accessibility!, ...(partial.accessibility || {}) },
    literary: { ...DEFAULT_SETTINGS.literary!, ...(partial.literary || {}) },
    visual: { ...DEFAULT_SETTINGS.visual!, ...(partial.visual || {}) },
    music: { ...DEFAULT_SETTINGS.music!, ...(partial.music || {}) },
    casual: { ...DEFAULT_SETTINGS.casual!, ...(partial.casual || {}) },
    background: { ...DEFAULT_BACKGROUND_CONFIG, ...(partial.background || {}) },
    perWorkspaceBackgrounds: { ...(partial.perWorkspaceBackgrounds || {}) },
    customElements: { ...(partial.customElements || {}) },
    elementOrder: { ...(partial.elementOrder || {}) },
    ...(typeof partial.updatedAt === 'string' && partial.updatedAt
      ? { updatedAt: partial.updatedAt }
      : {}),
  };
}

export function createEmptyVault(settings?: AppSettings): VaultDatabase {
  return {
    version: 4,
    activeUniverseId: '',
    universes: [],
    folders: [],
    locations: [],
    worldBibleEntries: [],
    conlangDictionaries: [],
    characterAvatars: [],
    notes: [],
    timelineEvents: [],
    maps: [],
    genealogyTrees: [],
    whiteboards: [],
    standaloneTasks: [],
    inboxItems: [],
    quickNotes: [],
    visualData: {},
    musicData: {},
    casualData: {},
    calendarData: {},
    libraryData: {},
    studioData: {},
    galleryData: {},
    arkanyamonData: {},
    settings: mergeSettings(settings),
  };
}

export function getThemePreset(id: ThemePresetId): ThemePresetMeta {
  return ALL_KNOWN_THEME_PRESETS.find((t) => t.id === id) || THEME_PRESETS[0];
}

function darkenHex(hex: string, amount = 0.16): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.round(((num >> 16) & 0xff) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 0xff) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 0xff) * (1 - amount)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(29, 78, 216, ${alpha})`;
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getHexLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const normalized =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return 0;
  const num = parseInt(normalized, 16);
  const toLinear = (channel: number): number => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const r = toLinear((num >> 16) & 0xff);
  const g = toLinear((num >> 8) & 0xff);
  const b = toLinear(num & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes perceptually crisp foreground contrast color (#FFFFFF vs #0F172A)
 * for any hex accent color: medium blues/indigos/reds receive crisp #FFFFFF
 * while high-luminance yellows/ambers/cyans/limes switch to #0F172A.
 */
export function computeContrastColor(hex: string): '#FFFFFF' | '#0F172A' {
  const lum = getHexLuminance(hex);
  return lum > 0.36 ? '#0F172A' : '#FFFFFF';
}

export function applySettingsToDocument(settings: AppSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const preset = getThemePreset(settings.theme.preset);
  const accent = settings.theme.useCustomAccent ? settings.theme.accentColor : preset.accent;

  const solidBg =
    settings.background?.mode === 'solid' && settings.background.solidColor
      ? settings.background.solidColor.trim().toLowerCase()
      : '';
  const isLightTheme = solidBg.startsWith('#') && getHexLuminance(solidBg) > 0.48;
  const isWarmParchment = solidBg === '#f5efe2';
  const isViscera = !isLightTheme && solidBg === '#130708';
  const isHighContrast =
    !isLightTheme &&
    preset.id === 'oled' &&
    settings.theme.useCustomAccent &&
    (accent.toLowerCase() === '#f59e0b' || accent.toLowerCase() === '#facc15');

  const resolvedPalette = isLightTheme
    ? isWarmParchment
      ? {
          dark: false,
          bg: '#F5EFE2',
          sidebar: '#EDE4D1',
          surface: '#FBF8F1',
          surfaceSoft: '#EFE7D6',
          border: '#DDD2BC',
          ink: '#2B2118',
          inkMuted: '#635342',
        }
      : {
          dark: false,
          bg: solidBg,
          sidebar: '#EEF1F6',
          surface: '#FFFFFF',
          surfaceSoft: '#F3F5F9',
          border: '#D8DEE8',
          ink: '#0F172A',
          inkMuted: '#4E5C70',
        }
    : isViscera
      ? {
          dark: true,
          bg: '#130708',
          sidebar: '#1B0A0C',
          surface: '#230D10',
          surfaceSoft: '#2E1115',
          border: '#471B20',
          ink: '#FBECEE',
          inkMuted: '#C59A9F',
        }
      : isHighContrast
        ? {
            dark: true,
            bg: '#000000',
            sidebar: '#050505',
            surface: '#0A0A0A',
            surfaceSoft: '#161618',
            border: '#3F3F46',
            ink: '#FFFFFF',
            inkMuted: '#D4D4D8',
          }
        : {
            dark: preset.dark,
            bg: preset.bg,
            sidebar: preset.sidebar,
            surface: preset.surface,
            surfaceSoft: preset.surfaceSoft,
            border: preset.border,
            ink: preset.ink,
            inkMuted: preset.inkMuted,
          };

  const accentHover = settings.theme.useCustomAccent
    ? darkenHex(accent, 0.14)
    : preset.accentHover;
  const accentSoft = settings.theme.useCustomAccent
    ? hexToRgba(accent, resolvedPalette.dark ? 0.2 : 0.14)
    : preset.accentSoft;
  const accentLum = getHexLuminance(accent);
  const accentText = settings.theme.useCustomAccent
    ? isHighContrast
      ? '#FBBF24'
      : !resolvedPalette.dark && accentLum > 0.35
        ? darkenHex(accent, 0.35)
        : accent
    : preset.accentText;
  const isIridescentAccent = settings.theme.accentMode === 'iridescent';
  const accentContrast = isIridescentAccent ? '#FFFFFF' : computeContrastColor(accent);

  root.classList.toggle('dark', resolvedPalette.dark);
  root.style.colorScheme = resolvedPalette.dark ? 'dark' : 'light';
  root.dataset.cgTheme = preset.id;
  root.dataset.cgCustomAccent = settings.theme.useCustomAccent ? '1' : '0';
  root.dataset.cgIridescentAccent = isIridescentAccent ? '1' : '0';
  root.dataset.cgRadius = settings.theme.cornerStyle;
  root.dataset.cgDensity = settings.theme.density;
  root.dataset.cgPattern = settings.theme.canvasPattern;
  root.dataset.cgFont = settings.theme.fontPairing;
  root.dataset.cgMotion = settings.theme.animations ? 'on' : 'off';
  root.classList.toggle('odira-reduced-motion', !settings.theme.animations);
  root.dataset.cgHighContrast = settings.accessibility?.highContrast ? 'on' : 'off';
  root.dataset.cgTabular = settings.theme.tabularNumbers ? 'on' : 'off';
  root.dataset.cgLegends = settings.chrome.showElementLegends === false ? 'off' : 'on';
  root.dataset.reducedTransparency = settings.chrome.reducedTransparency ? 'true' : 'false';

  const spacingScale = settings.theme.spacingScale || 'normal';
  root.dataset.cgSpacing = spacingScale;
  const spacingMultiplier =
    spacingScale === 'compact' ? '0.85' : spacingScale === 'comfortable' ? '1.15' : '1';
  root.style.setProperty('--cg-spacing-scale', spacingMultiplier);

  const headingStack = resolveFontStack(settings.theme.headingFont);
  if (headingStack) {
    root.style.setProperty('--cg-font-heading', headingStack);
    root.style.setProperty('--cg-font-display', headingStack);
  } else {
    root.style.removeProperty('--cg-font-heading');
    root.style.removeProperty('--cg-font-display');
  }

  const bodyStack = resolveFontStack(settings.theme.bodyFont);
  if (bodyStack) {
    root.style.setProperty('--cg-font-body', bodyStack);
  } else {
    root.style.removeProperty('--cg-font-body');
  }

  const hasAnyCustomBg =
    (settings.background && settings.background.mode !== 'preset') ||
    Object.values(settings.perWorkspaceBackgrounds || {}).some((b) => b && b.mode !== 'preset');
  root.dataset.cgHasCustomBg = hasAnyCustomBg ? '1' : '0';

  const surfaceOpacity = Math.max(
    20,
    Math.min(100, Number(settings.chrome.surfaceOpacity ?? 88))
  );
  const rawBlur =
    typeof settings.theme.glassBlurPx === 'number'
      ? settings.theme.glassBlurPx
      : Number(settings.chrome.backdropBlurPx ?? 8);
  const backdropBlurPx = settings.chrome.reducedTransparency
    ? 0
    : Math.max(0, Math.min(24, rawBlur));

  root.style.setProperty('--cg-surface-alpha', `${surfaceOpacity}%`);
  root.style.setProperty('--cg-surface-blur', `${backdropBlurPx}px`);

  root.style.setProperty('--cg-bg', resolvedPalette.bg);
  root.style.setProperty('--cg-sidebar', resolvedPalette.sidebar);
  root.style.setProperty('--cg-surface', resolvedPalette.surface);
  root.style.setProperty('--cg-surface-soft', resolvedPalette.surfaceSoft);
  root.style.setProperty('--cg-border', resolvedPalette.border);
  root.style.setProperty('--cg-ink', resolvedPalette.ink);
  root.style.setProperty('--cg-ink-muted', resolvedPalette.inkMuted);
  if (isIridescentAccent) {
    root.style.setProperty('--cg-accent', 'var(--odira-iridescent-accent)');
    root.style.setProperty(
      '--cg-accent-hover',
      'color-mix(in srgb, var(--odira-iridescent-accent) 84%, #000000)'
    );
    root.style.setProperty(
      '--cg-accent-soft',
      `color-mix(in srgb, var(--odira-iridescent-accent) ${resolvedPalette.dark ? '20%' : '14%'}, transparent)`
    );
    root.style.setProperty('--cg-accent-text', 'var(--odira-iridescent-accent)');
  } else {
    root.style.setProperty('--cg-accent', accent);
    root.style.setProperty('--cg-accent-hover', accentHover);
    root.style.setProperty('--cg-accent-soft', accentSoft);
    root.style.setProperty('--cg-accent-text', accentText);
  }
  root.style.setProperty('--accent-contrast', accentContrast);
  root.style.setProperty(
    '--surface-top-highlight',
    resolvedPalette.dark
      ? 'inset 0 1px 0 rgba(255, 255, 255, 0.04)'
      : 'inset 0 1px 0 rgba(255, 255, 255, 0.75)'
  );
  root.style.setProperty(
    '--shadow-elevated',
    resolvedPalette.dark
      ? '0 16px 36px -12px rgba(0, 0, 0, 0.6), 0 4px 12px -4px rgba(0, 0, 0, 0.4)'
      : '0 16px 34px -12px rgba(15, 23, 42, 0.16), 0 4px 12px -4px rgba(15, 23, 42, 0.08)'
  );
  root.style.setProperty(
    '--hover-tint',
    resolvedPalette.dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.055)'
  );
  root.style.setProperty('--cg-base-size', `${settings.theme.baseFontSize}px`);
  root.style.fontSize = `${Math.round((settings.theme.baseFontSize / 15) * 16)}px`;
}

export function getSectionLabel(settings: AppSettings, section: ActiveSection): string {
  const custom = settings.labels.sections[section]?.trim();
  return custom || DEFAULT_SECTION_LABELS[section];
}

export function getEntitySingular(settings: AppSettings, type: EntityType): string {
  const custom = settings.labels.entitiesSingular[type]?.trim();
  return custom || ENTITY_TYPE_LABELS[type];
}

export function getEntityPlural(settings: AppSettings, type: EntityType): string {
  const custom = settings.labels.entitiesPlural[type]?.trim();
  return custom || ENTITY_TYPE_PLURALS[type];
}

export function getStatusLabel(settings: AppSettings, status: EditorialStatus): string {
  const custom = settings.labels.statuses[status]?.trim();
  return custom || STATUS_LABELS[status];
}
