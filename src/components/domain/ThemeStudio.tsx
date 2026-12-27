import { useRef, type ChangeEvent } from 'react';
import { ImagePlus, Palette, RotateCcw, Trash2 } from 'lucide-react';
import type { UniverseThemeJson } from '../../core/types/vault';
import {
  getPresetTheme,
  UNIVERSE_FONT_CHOICES,
  UNIVERSE_THEME_PRESETS,
} from '../../core/theme/universeTheme';
import { Button, Modal, RangeSlider, Select } from '../ui';

export interface ThemeStudioProps {
  open: boolean;
  universeName: string;
  theme?: UniverseThemeJson;
  onChange: (next: UniverseThemeJson | undefined) => void;
  onClose: () => void;
}

export function ThemeStudio({
  open,
  universeName,
  theme,
  onChange,
  onClose,
}: ThemeStudioProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const current: UniverseThemeJson = theme || getPresetTheme('escuro');

  const update = (patch: Partial<UniverseThemeJson>) => {
    onChange({
      ...current,
      ...patch,
      preset: patch.preset ?? 'custom',
    });
  };

  const handleBgUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        update({ backgroundImage: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Estúdio de Temas — ${universeName}`}
      subtitle="Personalização visual No-Code salva em theme_json via CSS Custom Properties"
      maxWidthClass="max-w-2xl"
      footer={
        <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange(undefined)}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Usar tema global</span>
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            Concluir
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Presets prontos */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <Palette className="w-3.5 h-3.5" />
            <span>Presets do Universo</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {UNIVERSE_THEME_PRESETS.map((preset) => {
              const active = theme?.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...preset.theme,
                      backgroundImage: current.backgroundImage,
                    })
                  }
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40'
                      : 'border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                  }`}
                  style={{ backgroundColor: preset.theme.surface, color: preset.theme.ink }}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-1.5">
                    <span className="text-xs font-semibold">{preset.label}</span>
                    <span className="flex items-center gap-1">
                      <span
                        className="w-3 h-3 rounded-full border border-white/20"
                        style={{ backgroundColor: preset.theme.bg }}
                      />
                      <span
                        className="w-3 h-3 rounded-full border border-white/20"
                        style={{ backgroundColor: preset.theme.accent }}
                      />
                    </span>
                  </div>
                  <p className="text-[10px] leading-snug" style={{ color: preset.theme.inkMuted }}>
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Paleta visual */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Paleta de Cores
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                ['bg', 'Fundo'],
                ['surface', 'Cartões'],
                ['ink', 'Texto'],
                ['accent', 'Destaque'],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]/50 text-xs cursor-pointer"
              >
                <span className="text-[var(--text-secondary)]">{label}</span>
                <input
                  type="color"
                  value={current[field]}
                  onChange={(e) => update({ [field]: e.target.value })}
                  className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Tipografia */}
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Fonte dos Títulos
            </span>
            <Select
              uiSize="sm"
              value={current.headingFont}
              onChange={(e) => update({ headingFont: e.target.value })}
            >
              {UNIVERSE_FONT_CHOICES.map((f) => (
                <option key={f.id} value={f.css}>
                  {f.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Fonte do Corpo
            </span>
            <Select
              uiSize="sm"
              value={current.bodyFont}
              onChange={(e) => update({ bodyFont: e.target.value })}
            >
              {UNIVERSE_FONT_CHOICES.map((f) => (
                <option key={f.id} value={f.css}>
                  {f.label}
                </option>
              ))}
            </Select>
          </label>
        </div>

        {/* Imagem de fundo & Opacidade dos cartões */}
        <div className="space-y-3 pt-1 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Fundo & Translucidez dos Cartões
            </span>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleBgUpload}
              />
              <Button size="xs" variant="secondary" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Imagem de fundo</span>
              </Button>
              {current.backgroundImage && (
                <Button
                  size="xs"
                  variant="danger"
                  onClick={() => update({ backgroundImage: undefined })}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover</span>
                </Button>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <RangeSlider
              label="Opacidade dos cartões"
              min={55}
              max={100}
              step={1}
              value={Math.round((current.cardOpacity ?? 0.96) * 100)}
              valueLabel={`${Math.round((current.cardOpacity ?? 0.96) * 100)}%`}
              onChange={(e) => update({ cardOpacity: Number(e.target.value) / 100 })}
            />
            <RangeSlider
              label="Escurecimento do fundo"
              min={0}
              max={85}
              step={5}
              value={Math.round((current.backgroundDim ?? 0.25) * 100)}
              valueLabel={`${Math.round((current.backgroundDim ?? 0.25) * 100)}%`}
              onChange={(e) => update({ backgroundDim: Number(e.target.value) / 100 })}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
