import type { CSSProperties } from 'react';
import type { UniverseThemeJson, UniverseThemePresetId } from '../types/vault';

export interface UniverseThemePresetMeta {
  id: Exclude<UniverseThemePresetId, 'custom'>;
  label: string;
  description: string;
  theme: UniverseThemeJson;
}

export const UNIVERSE_FONT_CHOICES: Array<{ id: string; label: string; css: string }> = [
  { id: 'fraunces', label: 'Fraunces (Editorial)', css: '"Fraunces", Georgia, Cambria, serif' },
  { id: 'georgia', label: 'Georgia (Clássica)', css: 'Georgia, "Times New Roman", serif' },
  { id: 'jakarta', label: 'Plus Jakarta Sans', css: '"Plus Jakarta Sans", -apple-system, sans-serif' },
  { id: 'mono', label: 'IBM Plex Mono', css: '"IBM Plex Mono", ui-monospace, monospace' },
];

export const UNIVERSE_THEME_PRESETS: UniverseThemePresetMeta[] = [
  {
    id: 'escuro',
    label: 'Escuro',
    description: 'Obsidiana equilibrada para escrita noturna',
    theme: {
      preset: 'escuro',
      bg: '#0E1116',
      sidebar: '#141820',
      surface: '#161B22',
      surfaceSoft: '#1B212C',
      border: '#242A35',
      ink: '#EDF2F7',
      inkMuted: '#94A3B8',
      accent: '#3B82F6',
      accentContrast: '#FFFFFF',
      headingFont: '"Fraunces", Georgia, Cambria, serif',
      bodyFont: '"Plus Jakarta Sans", -apple-system, sans-serif',
      cardOpacity: 0.96,
      backgroundDim: 0.25,
    },
  },
  {
    id: 'claro',
    label: 'Claro',
    description: 'Papel editorial limpo de alto contraste',
    theme: {
      preset: 'claro',
      bg: '#F6F7F9',
      sidebar: '#ECEFF4',
      surface: '#FFFFFF',
      surfaceSoft: '#F1F3F6',
      border: '#D8DEE8',
      ink: '#111827',
      inkMuted: '#4B5563',
      accent: '#1D4ED8',
      accentContrast: '#FFFFFF',
      headingFont: '"Fraunces", Georgia, Cambria, serif',
      bodyFont: '"Plus Jakarta Sans", -apple-system, sans-serif',
      cardOpacity: 0.98,
      backgroundDim: 0.08,
    },
  },
  {
    id: 'sepia',
    label: 'Sépia',
    description: 'Tom quente suave para longas sessões de leitura',
    theme: {
      preset: 'sepia',
      bg: '#F2E7D5',
      sidebar: '#E8DAC2',
      surface: '#FBF5EA',
      surfaceSoft: '#EFE3CE',
      border: '#D6C3A5',
      ink: '#2C2117',
      inkMuted: '#6B5744',
      accent: '#B45309',
      accentContrast: '#FFFFFF',
      headingFont: '"Fraunces", Georgia, Cambria, serif',
      bodyFont: 'Georgia, "Times New Roman", serif',
      cardOpacity: 0.95,
      backgroundDim: 0.12,
    },
  },
  {
    id: 'pergaminho',
    label: 'Pergaminho',
    description: 'Crônica medieval com ouro envelhecido',
    theme: {
      preset: 'pergaminho',
      bg: '#EAE0C8',
      sidebar: '#DFD2B4',
      surface: '#F4ECD8',
      surfaceSoft: '#E5D9BD',
      border: '#C7B590',
      ink: '#231A10',
      inkMuted: '#5C4A33',
      accent: '#92400E',
      accentContrast: '#FEF3C7',
      headingFont: '"Fraunces", Georgia, Cambria, serif',
      bodyFont: 'Georgia, "Times New Roman", serif',
      cardOpacity: 0.94,
      backgroundDim: 0.15,
    },
  },
  {
    id: 'noir',
    label: 'Noir',
    description: 'Preto cinematográfico com carmesim contido',
    theme: {
      preset: 'noir',
      bg: '#08080A',
      sidebar: '#101014',
      surface: '#141419',
      surfaceSoft: '#1C1C23',
      border: '#2B2B35',
      ink: '#F4F4F6',
      inkMuted: '#9898A6',
      accent: '#E11D48',
      accentContrast: '#FFFFFF',
      headingFont: '"Fraunces", Georgia, Cambria, serif',
      bodyFont: '"Plus Jakarta Sans", -apple-system, sans-serif',
      cardOpacity: 0.94,
      backgroundDim: 0.35,
    },
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    description: 'Ardósia elétrica com ciano neon e fonte técnica',
    theme: {
      preset: 'cyberpunk',
      bg: '#060913',
      sidebar: '#0A1020',
      surface: '#0E162B',
      surfaceSoft: '#15203B',
      border: '#1F3254',
      ink: '#E6F7FF',
      inkMuted: '#7FA5C2',
      accent: '#06B6D4',
      accentContrast: '#03131A',
      headingFont: '"IBM Plex Mono", ui-monospace, monospace',
      bodyFont: '"Plus Jakarta Sans", -apple-system, sans-serif',
      cardOpacity: 0.9,
      backgroundDim: 0.4,
    },
  },
  {
    id: 'rosa',
    label: 'Rosa',
    description: 'Tema rosado do módulo Músico com alto contraste escuro',
    theme: {
      preset: 'rosa',
      bg: '#130B10',
      sidebar: '#1B0F16',
      surface: '#22131C',
      surfaceSoft: '#2C1824',
      border: '#3F2334',
      ink: '#FDF2F8',
      inkMuted: '#C49BB2',
      accent: '#F472B6',
      accentContrast: '#130B10',
      headingFont: '"Fraunces", Georgia, Cambria, serif',
      bodyFont: '"Plus Jakarta Sans", -apple-system, sans-serif',
      cardOpacity: 0.94,
      backgroundDim: 0.3,
    },
  },
];

const SAFE_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const SAFE_FONT_RE = /^[a-zA-Z0-9\s,"'-]+$/;

function safeColor(value: string | undefined, fallback: string): string {
  return value && SAFE_COLOR_RE.test(value.trim()) ? value.trim() : fallback;
}

function safeFont(value: string | undefined, fallback: string): string {
  return value && SAFE_FONT_RE.test(value.trim()) ? value.trim() : fallback;
}

export function isSafeBackgroundUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed) || /^https:\/\//i.test(trimmed);
}

export function getPresetTheme(presetId: Exclude<UniverseThemePresetId, 'custom'>): UniverseThemeJson {
  return (
    UNIVERSE_THEME_PRESETS.find((p) => p.id === presetId)?.theme ||
    UNIVERSE_THEME_PRESETS[0].theme
  );
}

/**
 * Converts a Universe's `theme_json` exclusively into safe CSS Custom Properties (XSS-safe).
 */
export function universeThemeToCssVars(theme?: UniverseThemeJson | null): CSSProperties | undefined {
  if (!theme) return undefined;
  const fallback = UNIVERSE_THEME_PRESETS[0].theme;
  const bg = safeColor(theme.bg, fallback.bg);
  const sidebar = safeColor(theme.sidebar, fallback.sidebar);
  const surface = safeColor(theme.surface, fallback.surface);
  const surfaceSoft = safeColor(theme.surfaceSoft, fallback.surfaceSoft);
  const border = safeColor(theme.border, fallback.border);
  const ink = safeColor(theme.ink, fallback.ink);
  const inkMuted = safeColor(theme.inkMuted, fallback.inkMuted);
  const accent = safeColor(theme.accent, fallback.accent);
  const accentContrast = safeColor(theme.accentContrast, fallback.accentContrast);
  const headingFont = safeFont(theme.headingFont, fallback.headingFont);
  const bodyFont = safeFont(theme.bodyFont, fallback.bodyFont);
  const cardOpacity = Math.min(1, Math.max(0.45, Number(theme.cardOpacity ?? 0.96)));

  const vars: Record<string, string> = {
    '--bg-app': bg,
    '--cg-bg': bg,
    '--cg-sidebar': sidebar,
    '--bg-surface': surface,
    '--cg-surface': surface,
    '--bg-surface-elevated': surfaceSoft,
    '--cg-surface-soft': surfaceSoft,
    '--border-subtle': border,
    '--cg-border': border,
    '--text-primary': ink,
    '--cg-ink': ink,
    '--text-secondary': inkMuted,
    '--cg-ink-muted': inkMuted,
    '--accent-primary': accent,
    '--cg-accent': accent,
    '--cg-accent-hover': accent,
    '--cg-accent-text': accent,
    '--cg-accent-soft': `color-mix(in srgb, ${accent} 16%, ${surface})`,
    '--accent-contrast': accentContrast,
    '--cg-font-display': headingFont,
    '--cg-font-body': bodyFont,
    '--odira-card-opacity': String(cardOpacity),
    '--odira-surface-alpha': `color-mix(in srgb, ${surface} ${Math.round(cardOpacity * 100)}%, transparent)`,
    '--wb-accent-soft': `color-mix(in srgb, ${accent} 14%, transparent)`,
    '--wb-accent-ring': `color-mix(in srgb, ${accent} 38%, transparent)`,
  };

  return vars as CSSProperties;
}
