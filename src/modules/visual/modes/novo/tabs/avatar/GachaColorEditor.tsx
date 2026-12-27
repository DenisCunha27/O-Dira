import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy, Sparkles, X } from 'lucide-react';
import {
  deriveDarkOutline,
  type GachaColorLayerKey,
  type GachaSlotColors,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import { AccessibleTooltip, ChromaticTrianglePicker } from '../../../../../../shared/ui';

export interface GachaColorEditorProps {
  label: string;
  colors: GachaSlotColors;
  layers?: ReadonlyArray<{ key: GachaColorLayerKey; label: string }>;
  palette?: readonly string[];
  onChange: (next: GachaSlotColors) => void;
  onAutoOutline?: () => void;
  extraControl?: ReactNode;
}

const DEFAULT_LAYERS: ReadonlyArray<{ key: GachaColorLayerKey; label: string }> = [
  { key: 'c1', label: 'Base' },
  { key: 'c2', label: 'Contorno' },
  { key: 'c3', label: 'Detalhe' },
];

const DEFAULT_PALETTE: readonly string[] = [
  '#F8FAFC',
  '#CBD5E1',
  '#64748B',
  '#334155',
  '#1E293B',
  '#0F172A',
  '#FCA5A5',
  '#EF4444',
  '#991B1B',
  '#FDBA74',
  '#F59E0B',
  '#92400E',
  '#86EFAC',
  '#10B981',
  '#065F46',
  '#67E8F9',
  '#06B6D4',
  '#155E75',
  '#93C5FD',
  '#3B82F6',
  '#1E3A8A',
  '#C4B5FD',
  '#8B5CF6',
  '#4C1D95',
  '#F9A8D4',
  '#EC4899',
  '#831843',
  '#FCE0D1',
  '#DDA480',
  '#8D583B',
];

function getLayerColor(colors: GachaSlotColors, key: GachaColorLayerKey): string {
  switch (key) {
    case 'c1':
      return colors.c1;
    case 'c2':
      return colors.c2;
    case 'c3':
      return colors.c3;
    case 'c4':
      return colors.c4 ?? colors.c3 ?? colors.c1;
    case 'c5':
      return colors.c5 ?? colors.c3 ?? colors.c1;
  }
}

function setLayerColor(
  colors: GachaSlotColors,
  key: GachaColorLayerKey,
  hex: string
): GachaSlotColors {
  return {
    ...colors,
    [key]: hex,
  };
}

function normalizeHexInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^#?[0-9a-fA-F]{6}$/.test(trimmed)) return null;
  return (trimmed.startsWith('#') ? trimmed : `#${trimmed}`).toUpperCase();
}

export function GachaColorEditor({
  label,
  colors,
  layers = DEFAULT_LAYERS,
  palette = DEFAULT_PALETTE,
  onChange,
  onAutoOutline,
  extraControl,
}: GachaColorEditorProps) {
  const [activeLayer, setActiveLayer] = useState<GachaColorLayerKey | null>(null);
  const [copied, setCopied] = useState(false);

  const activeLayerMeta = activeLayer
    ? layers.find((layer) => layer.key === activeLayer) ?? null
    : null;
  const activeColor = activeLayer ? getLayerColor(colors, activeLayer) : colors.c1;

  const [hexDraft, setHexDraft] = useState<string>(activeColor.toUpperCase());

  useEffect(() => {
    setHexDraft(activeColor.toUpperCase());
  }, [activeColor, activeLayer]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleToggleLayer = (key: GachaColorLayerKey) => {
    setActiveLayer((prev) => (prev === key ? null : key));
  };

  const handleApplyColor = (hex: string) => {
    if (!activeLayer) return;
    onChange(setLayerColor(colors, activeLayer, hex.toUpperCase()));
  };

  const handleAutoOutline = () => {
    if (onAutoOutline) {
      onAutoOutline();
      return;
    }
    onChange({
      ...colors,
      c2: deriveDarkOutline(colors.c1),
    });
  };

  const handleCopyHex = () => {
    const value = activeColor.toUpperCase();
    setCopied(true);
    try {
      void navigator.clipboard?.writeText(value);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const handleCommitHex = () => {
    const normalized = normalizeHexInput(hexDraft);
    if (normalized) {
      handleApplyColor(normalized);
      setHexDraft(normalized);
    } else {
      setHexDraft(activeColor.toUpperCase());
    }
  };

  return (
    <div className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden">
      {/* Compact single-bar layer selector */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5">
        <span className="text-[11px] font-semibold tracking-tight text-[var(--cg-ink-muted)] truncate">
          {label}
        </span>

        <div className="flex items-center flex-wrap gap-1">
          {layers.map((layer) => {
            const swatchHex = getLayerColor(colors, layer.key);
            const selected = activeLayer === layer.key;
            return (
              <AccessibleTooltip
                key={layer.key}
                content={`${layer.label}: ${swatchHex.toUpperCase()}`}
                side="top"
              >
                <button
                  type="button"
                  onClick={() => handleToggleLayer(layer.key)}
                  aria-pressed={selected}
                  aria-label={`Editar cor ${layer.label} de ${label} (${swatchHex.toUpperCase()})`}
                  className={`inline-flex items-center gap-1.5 h-7 px-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-[transform,opacity] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                    selected
                      ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                      : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:opacity-90'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-full border border-[var(--cg-border)] shrink-0 shadow-inner"
                    style={{ backgroundColor: swatchHex }}
                  />
                  <span className="leading-none">{layer.label}</span>
                </button>
              </AccessibleTooltip>
            );
          })}

          <AccessibleTooltip content="Gerar contorno automático a partir da cor base" side="top">
            <button
              type="button"
              onClick={handleAutoOutline}
              aria-label={`Gerar contorno automático para ${label}`}
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-accent-text)] hover:border-[var(--cg-accent)] cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
            >
              <Sparkles className="w-3.5 h-3.5" strokeWidth={1.85} />
            </button>
          </AccessibleTooltip>

          {extraControl}
        </div>
      </div>

      {/* Collapsible inline picker */}
      {activeLayer && activeLayerMeta && (
        <div className="border-t border-[var(--cg-border)] bg-[var(--cg-bg)]/55 px-2.5 py-2.5 space-y-2.5">
          {/* Active layer header + hex input + Copy + Auto-Contorno + Close */}
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-5 h-5 rounded-md border border-[var(--cg-border)] shrink-0"
              style={{ backgroundColor: activeColor }}
            />
            <span className="text-[11px] font-semibold text-[var(--cg-ink)] shrink-0">
              {activeLayerMeta.label}
            </span>

            <input
              type="text"
              value={hexDraft}
              onChange={(e) => {
                const next = e.target.value.toUpperCase();
                setHexDraft(next);
                const normalized = normalizeHexInput(next);
                if (normalized) {
                  handleApplyColor(normalized);
                }
              }}
              onBlur={handleCommitHex}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleCommitHex();
                  e.currentTarget.blur();
                }
              }}
              aria-label={`Código hexadecimal de ${activeLayerMeta.label}`}
              className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[11px] font-mono tabular-nums text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
            />

            <AccessibleTooltip content={copied ? 'Hex copiado!' : 'Copiar código hex'} side="top">
              <button
                type="button"
                onClick={handleCopyHex}
                aria-label="Copiar código hexadecimal"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[var(--cg-accent-text)]" strokeWidth={2.2} />
                ) : (
                  <Copy className="w-3.5 h-3.5" strokeWidth={1.8} />
                )}
              </button>
            </AccessibleTooltip>

            <AccessibleTooltip content="Auto-Contorno (escurecer cor base)" side="top">
              <button
                type="button"
                onClick={handleAutoOutline}
                aria-label="Aplicar auto-contorno a partir da base"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-accent-text)] cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              >
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.85} />
              </button>
            </AccessibleTooltip>

            <AccessibleTooltip content="Recolher seletor" side="top">
              <button
                type="button"
                onClick={() => setActiveLayer(null)}
                aria-label="Recolher seletor de cor"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-transparent text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              >
                <X className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            </AccessibleTooltip>
          </div>

          {/* Harmonic Swatches + Chromatic Triangle */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-3">
            <div className="shrink-0">
              <ChromaticTrianglePicker
                color={activeColor}
                onChange={handleApplyColor}
                size={156}
                compact
                hideNativePicker
              />
            </div>

            <div className="flex-1 w-full min-w-0 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                <span>Paleta</span>
                <span className="font-mono tabular-nums">{palette.length}</span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {palette.map((swatchHex) => {
                  const isSelected = swatchHex.toLowerCase() === activeColor.toLowerCase();
                  return (
                    <AccessibleTooltip key={swatchHex} content={swatchHex.toUpperCase()} side="top">
                      <button
                        type="button"
                        onClick={() => handleApplyColor(swatchHex)}
                        aria-label={`Selecionar cor ${swatchHex.toUpperCase()}`}
                        aria-pressed={isSelected}
                        style={{ backgroundColor: swatchHex }}
                        className={`h-6 w-full rounded-md border cursor-pointer transition-[transform,opacity] duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                          isSelected
                            ? 'border-[var(--cg-accent)] ring-2 ring-[var(--cg-accent)]/60 scale-105'
                            : 'border-[var(--cg-border)]'
                        }`}
                      />
                    </AccessibleTooltip>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
