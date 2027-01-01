import type { ReactNode } from 'react';
import {
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  PanelRightClose,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEFAULT_STUDIO_ADJUST,
  hasActiveStudioAdjustments,
  STUDIO_ADJUST_PRESETS,
  type StudioAdjustState,
} from '../../../shared/utils/visualToolsHelpers';
import { AccessibleTooltip } from '../../../shared/ui';

export type StudioInspectorTab = 'colors' | 'adjustments';

interface InspectorSiblingTabsHeaderProps {
  activeTab: StudioInspectorTab;
  onSelectTab: (tab: StudioInspectorTab) => void;
  onCollapse: () => void;
  isMobile: boolean;
  hasActiveAdjustments?: boolean;
  testIdPrefix: 'pixel' | 'vector';
}

/**
 * Top header bar for Pixel & Vetor right-hand inspector:
 * Displays clickable sibling titles ("Pintura" | "Edição")
 * directly next to the panel collapse button.
 */
export function InspectorSiblingTabsHeader({
  activeTab,
  onSelectTab,
  onCollapse,
  isMobile,
  hasActiveAdjustments = false,
  testIdPrefix,
}: InspectorSiblingTabsHeaderProps) {
  return (
    <div
      data-testid={`${testIdPrefix}-inspector-header`}
      className="flex items-center justify-between gap-1.5 pb-2.5 mb-2.5 border-b border-[var(--border-subtle)]"
    >
      <div
        role="tablist"
        aria-label="Abas do inspetor"
        className="flex items-center gap-1 min-w-0 flex-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'colors'}
          data-testid={`${testIdPrefix}-tab-colors`}
          onClick={() => onSelectTab('colors')}
          className={`flex-1 min-w-0 px-1.5 py-1.5 rounded-lg text-[10.5px] font-semibold tracking-[-0.01em] whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'colors'
              ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/45'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] border border-transparent'
          }`}
        >
          Pintura
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'adjustments'}
          data-testid={`${testIdPrefix}-tab-adjustments`}
          onClick={() => onSelectTab('adjustments')}
          className={`relative flex-1 min-w-0 px-1.5 py-1.5 rounded-lg text-[10.5px] font-semibold tracking-[-0.01em] whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'adjustments'
              ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/45'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] border border-transparent'
          }`}
        >
          <span>Edição</span>
          {hasActiveAdjustments && activeTab !== 'adjustments' && (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--cg-accent)]"
            />
          )}
        </button>
      </div>

      <AccessibleTooltip
        content={isMobile ? 'Fechar painel' : 'Recolher painel'}
        side={isMobile ? 'bottom' : 'left'}
      >
        <button
          type="button"
          data-testid={`${testIdPrefix}-inspector-collapse-btn`}
          onClick={onCollapse}
          aria-label={isMobile ? 'Fechar painel' : 'Recolher painel'}
          className="w-7 h-7 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-all cursor-pointer shrink-0"
        >
          {isMobile ? (
            <X className="w-[15px] h-[15px]" strokeWidth={1.75} />
          ) : (
            <PanelRightClose className="w-[15px] h-[15px]" strokeWidth={1.75} />
          )}
        </button>
      </AccessibleTooltip>
    </div>
  );
}

interface StudioAdjustmentsPanelProps {
  value: StudioAdjustState;
  onChange: (updater: (prev: StudioAdjustState) => StudioAdjustState) => void;
  /** Optional layers section reused from Pixel or Vetor so Adjustments + Layers stay unified */
  layersSlot?: ReactNode;
  /** Optional extra controls (e.g. Vector SVG editing tools moved from the header) */
  extraControlsSlot?: ReactNode;
  /** Optional callback to import a raster image file directly onto the canvas */
  onImportImageFile?: (file: File) => void;
  testIdPrefix: 'pixel' | 'vector';
}

const SLIDER_FIELDS: Array<{
  key: 'brightness' | 'contrast' | 'saturate' | 'hue' | 'blur' | 'sepia' | 'grayscale' | 'vignette';
  label: string;
  min: number;
  max: number;
  unit: string;
  group: 'bc' | 'hs' | 'fx';
}> = [
  { key: 'brightness', label: 'Brilho', min: 30, max: 180, unit: '%', group: 'bc' },
  { key: 'contrast', label: 'Contraste', min: 40, max: 200, unit: '%', group: 'bc' },
  { key: 'saturate', label: 'Saturação', min: 0, max: 200, unit: '%', group: 'hs' },
  { key: 'hue', label: 'Matiz', min: -180, max: 180, unit: '°', group: 'hs' },
  { key: 'blur', label: 'Desfoque', min: 0, max: 12, unit: 'px', group: 'fx' },
  { key: 'sepia', label: 'Sépia', min: 0, max: 100, unit: '%', group: 'fx' },
  { key: 'grayscale', label: 'Preto e Branco', min: 0, max: 100, unit: '%', group: 'fx' },
  { key: 'vignette', label: 'Vinheta', min: 0, max: 100, unit: '%', group: 'fx' },
];

export function StudioAdjustmentsPanel({
  value,
  onChange,
  layersSlot,
  extraControlsSlot,
  onImportImageFile,
  testIdPrefix,
}: StudioAdjustmentsPanelProps) {
  const dirty = hasActiveStudioAdjustments(value);

  const patch = (partial: Partial<StudioAdjustState>) => {
    onChange((prev) => ({ ...prev, ...partial }));
  };

  return (
    <div data-testid={`${testIdPrefix}-adjustments-panel`} className="space-y-3 text-xs">
      {/* Quick Presets */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>Filtros Rápidos</span>
          </span>
          <div className="flex items-center gap-1">
            <AccessibleTooltip content="Segurar ou alternar para comparar com o original" side="top">
              <button
                type="button"
                onClick={() => patch({ compareOriginal: !value.compareOriginal })}
                aria-pressed={value.compareOriginal}
                className={`px-1.5 py-0.5 rounded-md text-[10px] border transition-colors cursor-pointer ${
                  value.compareOriginal
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Original
              </button>
            </AccessibleTooltip>
            {dirty && (
              <button
                type="button"
                onClick={() => onChange(() => ({ ...DEFAULT_STUDIO_ADJUST }))}
                aria-label="Resetar ajustes"
                className="px-1.5 py-0.5 rounded-md text-[10px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Resetar
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {STUDIO_ADJUST_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => patch({ ...preset.patch, compareOriginal: false })}
              className="px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 hover:border-[var(--accent-primary)]/50 text-[11px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer truncate"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Transforms (exclusive from old Edição) */}
      <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
        <span className="text-[11px] font-medium text-[var(--text-secondary)] block">
          Orientação da tela
        </span>
        <div className="grid grid-cols-4 gap-1">
          <AccessibleTooltip content="Girar 90° anti-horário" side="top">
            <button
              type="button"
              onClick={() => patch({ rotate: (value.rotate + 270) % 360 })}
              aria-label="Girar 90 graus anti-horário"
              className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/50 hover:border-[var(--accent-primary)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="text-[9px]">-90°</span>
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Girar 90° sentido horário" side="top">
            <button
              type="button"
              onClick={() => patch({ rotate: (value.rotate + 90) % 360 })}
              aria-label="Girar 90 graus horário"
              className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/50 hover:border-[var(--accent-primary)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span className="text-[9px]">+90°</span>
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Espelhar horizontal" side="top">
            <button
              type="button"
              onClick={() => patch({ flipH: !value.flipH })}
              aria-label="Espelhar tela horizontal"
              aria-pressed={value.flipH}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                value.flipH
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span className="text-[9px]">Esp. H</span>
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Espelhar vertical" side="top">
            <button
              type="button"
              onClick={() => patch({ flipV: !value.flipV })}
              aria-label="Espelhar tela vertical"
              aria-pressed={value.flipV}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                value.flipV
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
              <span className="text-[9px]">Esp. V</span>
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Non-destructive Adjustment Layers */}
      <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
        <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          <span>Camadas de Ajuste</span>
        </span>

        {/* Toggle rows for adjustment groups */}
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => patch({ brightnessContrastEnabled: !value.brightnessContrastEnabled })}
            aria-pressed={value.brightnessContrastEnabled}
            className={`flex items-center justify-between gap-1 px-2 py-1 rounded-lg border text-[10px] font-medium transition-colors cursor-pointer ${
              value.brightnessContrastEnabled
                ? 'border-[var(--cg-accent)]/40 bg-[var(--cg-accent-soft)]/60 text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] opacity-60'
            }`}
          >
            <span className="truncate">Brilho / Contraste</span>
            {value.brightnessContrastEnabled ? (
              <Eye className="w-3 h-3 shrink-0" />
            ) : (
              <EyeOff className="w-3 h-3 shrink-0" />
            )}
          </button>
          <button
            type="button"
            onClick={() => patch({ hueSatEnabled: !value.hueSatEnabled })}
            aria-pressed={value.hueSatEnabled}
            className={`flex items-center justify-between gap-1 px-2 py-1 rounded-lg border text-[10px] font-medium transition-colors cursor-pointer ${
              value.hueSatEnabled
                ? 'border-[var(--cg-accent)]/40 bg-[var(--cg-accent-soft)]/60 text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] opacity-60'
            }`}
          >
            <span className="truncate">Matiz / Saturação</span>
            {value.hueSatEnabled ? (
              <Eye className="w-3 h-3 shrink-0" />
            ) : (
              <EyeOff className="w-3 h-3 shrink-0" />
            )}
          </button>
        </div>

        {/* Sliders */}
        <div className="space-y-2">
          {SLIDER_FIELDS.map((field) => {
            const disabled =
              (field.group === 'bc' && !value.brightnessContrastEnabled) ||
              (field.group === 'hs' && !value.hueSatEnabled);
            const val = value[field.key];
            const pct = Math.round(((val - field.min) / (field.max - field.min)) * 100);
            return (
              <label
                key={field.key}
                className={`block space-y-1 ${disabled ? 'opacity-45' : ''}`}
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--text-secondary)]">{field.label}</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {val}
                    {field.unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={field.min}
                  max={field.max}
                  value={val}
                  disabled={disabled}
                  onChange={(e) =>
                    patch({ [field.key]: Number(e.target.value), compareOriginal: false } as Partial<StudioAdjustState>)
                  }
                  style={{ ['--slider-progress' as string]: `${pct}%` }}
                  className="odira-range odira-range-compact w-full"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* Optional Raster Image Import */}
      {onImportImageFile && (
        <div className="pt-2.5 border-t border-[var(--border-subtle)]">
          <label className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-dashed border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/60 bg-[var(--bg-surface-elevated)]/40 text-[11px] font-medium text-[var(--text-primary)] cursor-pointer transition-colors">
            <ImagePlus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>Importar foto para editar</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportImageFile(file);
                e.currentTarget.value = '';
              }}
            />
          </label>
        </div>
      )}

      {/* Optional extra controls (e.g. Vector SVG editing tools) */}
      {extraControlsSlot}

      {/* Document Layers Slot (shared with Pintura) */}
      {layersSlot}
    </div>
  );
}
