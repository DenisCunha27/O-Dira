import type { CSSProperties } from 'react';
import type { AppSettings } from '../../core/types/vault';
import { sanitizeAssetUrl } from './assetUrlSanitizer';

export type BackgroundConfig = NonNullable<AppSettings['background']>;
export type CustomElementOverride = NonNullable<AppSettings['customElements']>[string];

export interface GradientPreset {
  id: string;
  name: string;
  type: 'linear' | 'radial';
  angle: number;
  stops: string[];
}

export const BACKGROUND_GRADIENT_PRESETS: GradientPreset[] = [
  { id: 'crepusculo', name: 'Crepúsculo Índigo', type: 'linear', angle: 135, stops: ['#0F172A', '#1E1B4B', '#311042'] },
  { id: 'esmeralda', name: 'Musgo Profundo', type: 'linear', angle: 145, stops: ['#071310', '#0D2920', '#163B30'] },
  { id: 'ambar', name: 'Brasa & Âmbar', type: 'linear', angle: 120, stops: ['#170E0C', '#2D1610', '#4A2210'] },
  { id: 'aurora', name: 'Aurora Glacial', type: 'radial', angle: 0, stops: ['#0C1D2E', '#0A1320', '#070A10'] },
  { id: 'sakura', name: 'Meia-Noite Rubi', type: 'linear', angle: 160, stops: ['#160B14', '#2A1024', '#120D1D'] },
  { id: 'grafite', name: 'Estúdio Grafite', type: 'linear', angle: 180, stops: ['#101216', '#181B22', '#0D0F14'] },
];

export const DEFAULT_BACKGROUND_CONFIG: BackgroundConfig = {
  mode: 'gradient',
  solidColor: '#0E1116',
  gradientType: 'radial',
  gradientAngle: 135,
  gradientStops: ['#2E1065', '#120B29', '#060410'],
  imageBlobId: undefined,
  imageUrl: '',
  blurPx: 0,
  dimPercent: 18,
  sizeMode: 'cover',
};

export function sanitizeHexColor(input: string | undefined, fallback = '#0E1116'): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function buildGradientCss(bg?: Partial<BackgroundConfig>): string {
  const stops = Array.isArray(bg?.gradientStops) && bg.gradientStops.length >= 2
    ? bg.gradientStops.map((c) => sanitizeHexColor(c, '#0E1116'))
    : DEFAULT_BACKGROUND_CONFIG.gradientStops!;
  const type = bg?.gradientType === 'radial' ? 'radial' : 'linear';
  const angle = Number.isFinite(bg?.gradientAngle) ? Math.round(Number(bg?.gradientAngle)) : 135;
  if (type === 'radial') {
    return `radial-gradient(circle at 28% 22%, ${stops.join(', ')})`;
  }
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`;
}

export interface ResolvedBackgroundResult {
  mode: 'preset' | 'solid' | 'gradient' | 'image' | 'iridescent';
  hasCustomLayer: boolean;
  layerStyle: CSSProperties;
  scrimOpacity: number;
  blurPx: number;
  solidColor?: string;
  gradientType?: 'linear' | 'radial';
  gradientAngle?: number;
  gradientStops?: string[];
}

export function resolveBackgroundStyles(
  bg?: Partial<BackgroundConfig> | null,
  resolvedBlobUrl?: string | null
): ResolvedBackgroundResult {
  if (!bg || bg.mode === 'preset') {
    return {
      mode: 'preset',
      hasCustomLayer: false,
      layerStyle: {},
      scrimOpacity: 0,
      blurPx: 0,
    };
  }

  const dimPercent = Math.min(90, Math.max(0, Number(bg.dimPercent ?? 35)));
  const blurPx = Math.min(28, Math.max(0, Number(bg.blurPx ?? 0)));

  if (bg.mode === 'solid') {
    const solidColor = sanitizeHexColor(bg.solidColor, '#0E1116');
    return {
      mode: 'solid',
      hasCustomLayer: true,
      layerStyle: { backgroundColor: solidColor },
      scrimOpacity: 0,
      blurPx: 0,
      solidColor,
    };
  }

  if (bg.mode === 'gradient') {
    const stops =
      Array.isArray(bg.gradientStops) && bg.gradientStops.length >= 2
        ? bg.gradientStops.map((c) => sanitizeHexColor(c, '#0E1116'))
        : DEFAULT_BACKGROUND_CONFIG.gradientStops!;
    const gradientType = bg.gradientType === 'radial' ? 'radial' : 'linear';
    const gradientAngle = Number.isFinite(bg.gradientAngle)
      ? Math.round(Number(bg.gradientAngle))
      : 135;
    return {
      mode: 'gradient',
      hasCustomLayer: true,
      layerStyle: { backgroundImage: buildGradientCss(bg) },
      scrimOpacity: dimPercent / 100,
      blurPx: 0,
      gradientType,
      gradientAngle,
      gradientStops: stops,
    };
  }

  if (bg.mode === 'iridescent') {
    return {
      mode: 'iridescent',
      hasCustomLayer: true,
      layerStyle: {},
      scrimOpacity: dimPercent / 100,
      blurPx: 0,
    };
  }

  // Image mode — kept intentionally static (never animated)
  const src = sanitizeAssetUrl(resolvedBlobUrl || (bg.imageUrl ? bg.imageUrl.trim() : ''));
  if (!src) {
    return {
      mode: 'preset',
      hasCustomLayer: false,
      layerStyle: {},
      scrimOpacity: 0,
      blurPx: 0,
    };
  }

  const sizeMode = bg.sizeMode || 'cover';
  const safeSrc = src.replace(/["\\]/g, '');
  const layerStyle: CSSProperties = {
    backgroundImage: `url("${safeSrc}")`,
    backgroundPosition: 'center center',
    backgroundRepeat: sizeMode === 'repeat' ? 'repeat' : 'no-repeat',
    backgroundSize: sizeMode === 'repeat' ? 'auto' : sizeMode === 'contain' ? 'contain' : 'cover',
  };

  return {
    mode: 'image',
    hasCustomLayer: true,
    layerStyle,
    scrimOpacity: dimPercent / 100,
    blurPx,
  };
}

export function reorderIdList(ids: string[], sourceId: string, targetId: string): string[] {
  if (sourceId === targetId) return [...ids];
  const fromIdx = ids.indexOf(sourceId);
  const toIdx = ids.indexOf(targetId);
  if (fromIdx === -1 || toIdx === -1) return [...ids];
  const next = [...ids];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function applyCustomElementOrder<T>(
  items: T[],
  getId: (item: T) => string,
  savedOrder?: string[] | null
): T[] {
  if (!Array.isArray(savedOrder) || savedOrder.length === 0) return items;
  const orderMap = new Map<string, number>();
  savedOrder.forEach((id, idx) => orderMap.set(id, idx));
  return [...items].sort((a, b) => {
    const idxA = orderMap.get(getId(a));
    const idxB = orderMap.get(getId(b));
    if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
    if (idxA !== undefined) return -1;
    if (idxB !== undefined) return 1;
    return 0;
  });
}

export function buildElementBoxShadow(
  boxShadow?: CustomElementOverride['boxShadow'],
  borderGlow?: string
): string | undefined {
  const shadows: string[] = [];
  if (boxShadow === 'soft') {
    shadows.push('0 4px 14px rgba(0,0,0,0.22)');
  } else if (boxShadow === 'glow') {
    shadows.push('0 0 16px rgba(59,130,246,0.5)');
  } else if (boxShadow === 'deep') {
    shadows.push('0 12px 28px rgba(0,0,0,0.55)');
  }

  const trimmedGlow = borderGlow?.trim();
  if (trimmedGlow) {
    const safeGlow = sanitizeHexColor(trimmedGlow, '');
    if (safeGlow) {
      shadows.push(`0 0 12px ${safeGlow}`, `0 0 4px ${safeGlow}`);
    }
  }

  if (shadows.length > 0) return shadows.join(', ');
  if (boxShadow === 'none') return 'none';
  return undefined;
}

export function resolveElementMeta(
  id: string,
  defaults: { label: string; icon?: string; description?: string },
  customElements?: AppSettings['customElements'] | null
): {
  label: string;
  icon?: string;
  ariaTitle: string;
  hidden: boolean;
  style: CSSProperties;
  override?: CustomElementOverride;
} {
  const override = customElements?.[id];
  const label = override?.label?.trim() || defaults.label;
  const icon = override?.icon?.trim() || defaults.icon;
  const ariaTitle = defaults.description ? `${label} — ${defaults.description}` : label;
  const style: CSSProperties = {};

  if (override?.bgColor) style.backgroundColor = override.bgColor;
  if (override?.textColor) style.color = override.textColor;
  if (override?.borderColor) {
    style.borderColor = override.borderColor;
  } else if (override?.accentColor) {
    style.borderColor = override.accentColor;
  }

  if (override?.borderWidth && override.borderWidth !== 'none') {
    style.borderWidth = override.borderWidth;
    style.borderStyle = override.borderStyle || 'solid';
  } else if (override?.borderStyle) {
    style.borderStyle = override.borderStyle;
  }

  if (override?.borderRadius && override.borderRadius !== 'none') {
    style.borderRadius = override.borderRadius;
  }

  if (typeof override?.opacity === 'number' && Number.isFinite(override.opacity)) {
    style.opacity = Math.max(0.05, Math.min(1, override.opacity));
  }

  if (override?.backdropBlur && override.backdropBlur !== 'none') {
    style.backdropFilter = `blur(${override.backdropBlur})`;
    style.WebkitBackdropFilter = `blur(${override.backdropBlur})`;
  }

  const computedShadow = buildElementBoxShadow(override?.boxShadow, override?.borderGlow);
  if (computedShadow) {
    style.boxShadow = computedShadow;
  }

  if (override?.fontSize) {
    style.fontSize = override.fontSize;
  }

  if (override?.fontWeight) {
    style.fontWeight = override.fontWeight;
  }

  if (override?.paddingScale) {
    if (override.paddingScale === 'compact') {
      style.padding = '0.35rem 0.65rem';
    } else if (override.paddingScale === 'spacious') {
      style.padding = '0.85rem 1.4rem';
    }
  }

  return {
    label,
    icon,
    ariaTitle,
    hidden: Boolean(override?.hidden),
    style,
    override,
  };
}

export interface ThemeExportPayload {
  version: 1;
  exportedAt: string;
  theme: AppSettings['theme'];
  background?: AppSettings['background'];
  perWorkspaceBackgrounds?: AppSettings['perWorkspaceBackgrounds'];
  chrome?: Partial<AppSettings['chrome']>;
  customElements?: AppSettings['customElements'];
}

export function buildThemeExportPayload(settings: AppSettings): ThemeExportPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    theme: structuredClone(settings.theme),
    background: settings.background ? structuredClone(settings.background) : undefined,
    perWorkspaceBackgrounds: settings.perWorkspaceBackgrounds
      ? structuredClone(settings.perWorkspaceBackgrounds)
      : {},
    chrome: structuredClone(settings.chrome),
    customElements: settings.customElements ? structuredClone(settings.customElements) : {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseImportedThemePayload(raw: unknown): Partial<
  Pick<
    AppSettings,
    'theme' | 'background' | 'perWorkspaceBackgrounds' | 'chrome' | 'customElements'
  >
> | null {
  if (!isRecord(raw)) return null;
  const hasAnyKey =
    'theme' in raw ||
    'background' in raw ||
    'perWorkspaceBackgrounds' in raw ||
    'chrome' in raw ||
    'customElements' in raw;
  if (!hasAnyKey) return null;

  const result: Partial<
    Pick<
      AppSettings,
      'theme' | 'background' | 'perWorkspaceBackgrounds' | 'chrome' | 'customElements'
    >
  > = {};

  if (isRecord(raw.theme)) {
    result.theme = raw.theme as AppSettings['theme'];
  }
  if (isRecord(raw.background)) {
    result.background = raw.background as AppSettings['background'];
  }
  if (isRecord(raw.perWorkspaceBackgrounds)) {
    result.perWorkspaceBackgrounds =
      raw.perWorkspaceBackgrounds as AppSettings['perWorkspaceBackgrounds'];
  }
  if (isRecord(raw.chrome)) {
    result.chrome = raw.chrome as AppSettings['chrome'];
  }
  if (isRecord(raw.customElements)) {
    result.customElements = raw.customElements as AppSettings['customElements'];
  }

  return result;
}

export interface WorkspaceBackgroundTarget {
  id: string;
  label: string;
  category: 'global' | 'espaco' | 'modulo';
}

export const KNOWN_WORKSPACE_TARGETS: WorkspaceBackgroundTarget[] = [
  { id: 'global', label: 'Global', category: 'global' },
  { id: 'base', label: 'Base / Início', category: 'modulo' },
  { id: 'visual', label: 'Visual', category: 'modulo' },
  { id: 'literario', label: 'Literário', category: 'modulo' },
  { id: 'musico', label: 'Músico', category: 'modulo' },
  { id: 'pontual', label: 'Pontual', category: 'modulo' },
  { id: 'chat', label: 'Chat Global', category: 'modulo' },
  { id: 'configuracoes', label: 'Configurações', category: 'modulo' },
];

export function resolveWorkspaceBackground(
  settings?: AppSettings | null,
  activeWorkspaceId?: string | null,
  activeSection?: string | null
): BackgroundConfig {
  if (!settings) return DEFAULT_BACKGROUND_CONFIG;
  const perWorkspace = settings.perWorkspaceBackgrounds;
  if (perWorkspace) {
    if (activeWorkspaceId && perWorkspace[activeWorkspaceId]) {
      return perWorkspace[activeWorkspaceId];
    }
    if (activeSection && perWorkspace[activeSection]) {
      return perWorkspace[activeSection];
    }
    if (activeSection === 'base' && perWorkspace['home']) {
      return perWorkspace['home'];
    }
    if ((!activeWorkspaceId || activeSection === 'home') && (perWorkspace['home'] || perWorkspace['base'])) {
      return perWorkspace['home'] || perWorkspace['base'];
    }
  }
  return settings.background || DEFAULT_BACKGROUND_CONFIG;
}
