import { useState } from 'react';
import { ChevronDown, ChevronUp, Copy, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { CharacterAvatarConfig } from '../../../../../../core/types/vault';
import {
  DEFAULT_ACCESSORY_TRANSFORM,
  EDITABLE_ACCESSORY_SPECS,
  getAccessoryTransform,
  isAccessoryEquipped,
  type EditableAccessoryId,
} from '../../../../../../shared/utils/avatarAccessoryDirectEdit';
import { GachaInlineColorButton } from './GachaInlineColorButton';

export type FineTuneScope = 'cabelo' | 'rosto' | 'roupa' | 'acessorios';

interface AvatarFineTuneDrawerProps {
  scope: FineTuneScope;
  config: CharacterAvatarConfig;
  onPatchConfig: (patch: Partial<CharacterAvatarConfig>) => void;
  selectedAccessory?: EditableAccessoryId | null;
  onSelectAccessory?: (id: EditableAccessoryId | null) => void;
  defaultOpen?: boolean;
}

export function AvatarFineTuneDrawer({
  scope,
  config,
  onPatchConfig,
  selectedAccessory = null,
  onSelectAccessory,
  defaultOpen = false,
}: AvatarFineTuneDrawerProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [copiedColor, setCopiedColor] = useState<string | null>(null);

  const scopeLabels: Record<FineTuneScope, string> = {
    cabelo: 'Ajustes Finos — Cabelo & Ombré',
    rosto: 'Ajustes Finos — Rosto & Traço',
    roupa: 'Ajustes Finos — Roupas, Botas & Traço',
    acessorios: 'Ajustes Finos — Acessórios & Traço',
  };

  const resetScope = () => {
    if (scope === 'cabelo') {
      onPatchConfig({
        hairOffsetY: 0,
        hairFrontOpacity: 1,
        hairGradientStop: 0.55,
        hairUseGradient: false,
        hairColorMode: 'solido',
        hairShine: 0.45,
        layerTransforms: {
          ...config.layerTransforms,
          hair: { dx: 0, dy: 0, scale: 1, rotate: 0 },
        },
      });
    } else if (scope === 'rosto') {
      onPatchConfig({
        eyeOffsetY: 0,
        eyeSpacing: 0,
        eyeScale: 1,
        eyebrowOffsetY: 0,
        mouthOffsetY: 0,
        mouthScale: 1,
        noseScale: 1,
      });
    } else if (scope === 'roupa') {
      onPatchConfig({
        outlineWidth: 2.2,
        shadowIntensity: 0.42,
        outlineColor: '',
      });
    } else {
      onPatchConfig({
        accessoryScale: 1,
        accessoryOffsetY: 0,
        layerTransforms: {
          ...config.layerTransforms,
          accessories: { dx: 0, dy: 0, scale: 1, rotate: 0 },
        },
      });
    }
  };

  const handleCopyPrimaryColor = () => {
    const col =
      scope === 'cabelo'
        ? config.hairColor
        : scope === 'roupa'
          ? config.outfitColor
          : scope === 'acessorios'
            ? config.headgearColor || config.glassesColor
            : config.eyeColorLeft;
    setCopiedColor(col);
    try {
      navigator.clipboard?.writeText(col);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const hairXf = config.layerTransforms?.hair ?? { dx: 0, dy: 0, scale: 1, rotate: 0 };
  const accXf = config.layerTransforms?.accessories ?? { dx: 0, dy: 0, scale: 1, rotate: 0 };

  return (
    <div className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-semibold text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#EF4444]" />
          <span>{scopeLabels[scope]}</span>
        </span>
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {open && (
        <div className="px-3 pb-3 pt-2 border-t border-[var(--cg-border)]/60 space-y-3">
          {/* Quick Utility Row: Copy Color + Reset Piece */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={handleCopyPrimaryColor}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[#EF4444]/60 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>{copiedColor ? `Copiada (${copiedColor})` : 'Copiar Cor'}</span>
            </button>
            <button
              type="button"
              onClick={resetScope}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Resetar Peça</span>
            </button>
          </div>

          {/* HAIR FINE-TUNE (X/Y, Scale, Rotation, Opacity, Ombré/Gradient + Height) */}
          {scope === 'cabelo' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10px] text-[var(--cg-ink-muted)]">
                  Deslocamento X ({hairXf.dx ?? 0})
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    value={hairXf.dx ?? 0}
                    onChange={(e) =>
                      onPatchConfig({
                        layerTransforms: {
                          ...config.layerTransforms,
                          hair: { ...hairXf, dx: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full accent-[#EF4444]"
                  />
                </label>
                <label className="text-[10px] text-[var(--cg-ink-muted)]">
                  Deslocamento Y ({hairXf.dy ?? 0})
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    value={hairXf.dy ?? 0}
                    onChange={(e) =>
                      onPatchConfig({
                        layerTransforms: {
                          ...config.layerTransforms,
                          hair: { ...hairXf, dy: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full accent-[#EF4444]"
                  />
                </label>
                <label className="text-[10px] text-[var(--cg-ink-muted)]">
                  Escala ({Math.round((hairXf.scale ?? 1) * 100)}%)
                  <input
                    type="range"
                    min={0.8}
                    max={1.25}
                    step={0.02}
                    value={hairXf.scale ?? 1}
                    onChange={(e) =>
                      onPatchConfig({
                        layerTransforms: {
                          ...config.layerTransforms,
                          hair: { ...hairXf, scale: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full accent-[#EF4444]"
                  />
                </label>
                <label className="text-[10px] text-[var(--cg-ink-muted)]">
                  Rotação ({hairXf.rotate ?? 0}°)
                  <input
                    type="range"
                    min={-20}
                    max={20}
                    value={hairXf.rotate ?? 0}
                    onChange={(e) =>
                      onPatchConfig({
                        layerTransforms: {
                          ...config.layerTransforms,
                          hair: { ...hairXf, rotate: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full accent-[#EF4444]"
                  />
                </label>
              </div>

              {/* Opacity of front bangs */}
              <label className="block text-[10px] text-[var(--cg-ink-muted)]">
                Opacidade da Franja ({Math.round((config.hairFrontOpacity ?? 1) * 100)}%)
                <input
                  type="range"
                  min={0.35}
                  max={1}
                  step={0.05}
                  value={config.hairFrontOpacity ?? 1}
                  onChange={(e) => onPatchConfig({ hairFrontOpacity: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>

              {/* Ombré / Gradient toggle + Tip color + Stop height */}
              <div className="p-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]/70 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-medium text-[var(--cg-ink)]">Gradiente / Ombré nas Pontas</span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextOn = config.hairColorMode !== 'ombre';
                      onPatchConfig({
                        hairUseGradient: nextOn,
                        hairColorMode: nextOn ? 'ombre' : 'solido',
                        hairSecondaryColor: config.hairSecondaryColor || '#EC4899',
                      });
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer ${
                      config.hairColorMode === 'ombre'
                        ? 'bg-[#EF4444] text-white'
                        : 'bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                    }`}
                  >
                    {config.hairColorMode === 'ombre' ? 'Ativo' : 'Desligado'}
                  </button>
                </div>
                {config.hairColorMode === 'ombre' && (
                  <div className="flex items-center gap-2">
                    <div className="flex flex-col items-center gap-0.5 text-[10px] text-[var(--cg-ink-muted)]">
                      <span>Pontas</span>
                      <GachaInlineColorButton
                        value={config.hairSecondaryColor || config.hairTipColor || '#EC4899'}
                        onChange={(hex) =>
                          onPatchConfig({
                            hairSecondaryColor: hex,
                            hairTipColor: hex,
                          })
                        }
                        ariaLabel="Cor das pontas do cabelo"
                        size="md"
                      />
                    </div>
                    <label className="flex-1 text-[10px] text-[var(--cg-ink-muted)]">
                      Altura do Gradiente ({Math.round((config.hairGradientStop ?? 0.55) * 100)}%)
                      <input
                        type="range"
                        min={0.2}
                        max={0.8}
                        step={0.05}
                        value={config.hairGradientStop ?? 0.55}
                        onChange={(e) => onPatchConfig({ hairGradientStop: Number(e.target.value) })}
                        className="w-full accent-[#EF4444]"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* FACE FINE-TUNE */}
          {scope === 'rosto' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Altura Olhos ({config.eyeOffsetY ?? 0})
                <input
                  type="range"
                  min={-12}
                  max={12}
                  value={config.eyeOffsetY ?? 0}
                  onChange={(e) => onPatchConfig({ eyeOffsetY: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Escala Olhos ({Math.round((config.eyeScale ?? 1) * 100)}%)
                <input
                  type="range"
                  min={0.75}
                  max={1.3}
                  step={0.02}
                  value={config.eyeScale ?? 1}
                  onChange={(e) => onPatchConfig({ eyeScale: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Altura Boca ({config.mouthOffsetY ?? 0})
                <input
                  type="range"
                  min={-10}
                  max={10}
                  value={config.mouthOffsetY ?? 0}
                  onChange={(e) => onPatchConfig({ mouthOffsetY: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Escala Boca ({Math.round((config.mouthScale ?? 1) * 100)}%)
                <input
                  type="range"
                  min={0.75}
                  max={1.3}
                  step={0.02}
                  value={config.mouthScale ?? 1}
                  onChange={(e) => onPatchConfig({ mouthScale: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
            </div>
          )}

          {/* ACCESSORIES FINE-TUNE (synced 1:1 with direct canvas gizmo!) */}
          {scope === 'acessorios' && (() => {
            const equippedIds = (Object.keys(EDITABLE_ACCESSORY_SPECS) as EditableAccessoryId[]).filter((id) =>
              isAccessoryEquipped(config, id)
            );
            const activeId =
              selectedAccessory && isAccessoryEquipped(config, selectedAccessory)
                ? selectedAccessory
                : equippedIds[0] ?? null;
            const curXf = activeId ? getAccessoryTransform(config, activeId) : null;
            const patchActiveAcc = (partial: Partial<typeof DEFAULT_ACCESSORY_TRANSFORM>) => {
              if (!activeId || !curXf) return;
              onPatchConfig({
                accessoryTransforms: {
                  ...config.accessoryTransforms,
                  [activeId]: { ...curXf, ...partial },
                },
              });
            };
            return (
              <div className="space-y-2.5">
                {equippedIds.length > 0 && activeId && curXf ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[var(--cg-ink-muted)]">Peça selecionada no canvas</span>
                      <select
                        aria-label="Selecionar acessório para ajuste fino"
                        value={activeId}
                        onChange={(e) => onSelectAccessory?.(e.target.value as EditableAccessoryId)}
                        className="text-[10.5px] px-2 py-0.5 rounded-md bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                      >
                        {equippedIds.map((id) => (
                          <option key={id} value={id}>
                            {EDITABLE_ACCESSORY_SPECS[id].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] text-[var(--cg-ink-muted)]">
                        X ({curXf.dx})
                        <input
                          type="range"
                          min={-60}
                          max={60}
                          step={0.5}
                          value={curXf.dx}
                          onChange={(e) => patchActiveAcc({ dx: Number(e.target.value) })}
                          className="w-full accent-[#EF4444]"
                        />
                      </label>
                      <label className="text-[10px] text-[var(--cg-ink-muted)]">
                        Y ({curXf.dy})
                        <input
                          type="range"
                          min={-60}
                          max={60}
                          step={0.5}
                          value={curXf.dy}
                          onChange={(e) => patchActiveAcc({ dy: Number(e.target.value) })}
                          className="w-full accent-[#EF4444]"
                        />
                      </label>
                      <label className="text-[10px] text-[var(--cg-ink-muted)]">
                        Escala X ({Math.round(curXf.sx * 100)}%)
                        <input
                          type="range"
                          min={0.4}
                          max={2.2}
                          step={0.02}
                          value={curXf.sx}
                          onChange={(e) => patchActiveAcc({ sx: Number(e.target.value) })}
                          className="w-full accent-[#EF4444]"
                        />
                      </label>
                      <label className="text-[10px] text-[var(--cg-ink-muted)]">
                        Escala Y ({Math.round(curXf.sy * 100)}%)
                        <input
                          type="range"
                          min={0.4}
                          max={2.2}
                          step={0.02}
                          value={curXf.sy}
                          onChange={(e) => patchActiveAcc({ sy: Number(e.target.value) })}
                          className="w-full accent-[#EF4444]"
                        />
                      </label>
                      <label className="col-span-2 text-[10px] text-[var(--cg-ink-muted)]">
                        Rotação ({curXf.rot}°)
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={1}
                          value={curXf.rot}
                          onChange={(e) => patchActiveAcc({ rot: Number(e.target.value) })}
                          className="w-full accent-[#EF4444]"
                        />
                      </label>
                    </div>
                  </>
                ) : (
                  <p className="text-[10.5px] text-[var(--cg-ink-muted)]">
                    Equipe um acessório e clique nele no Modo Esculpir para mover, escalar ou girar diretamente no canvas.
                  </p>
                )}
              </div>
            );
          })()}

          {/* Global Lineart Thickness, Shadow Intensity & Outline Color (Auto vs Manual) */}
          <div className="pt-2 border-t border-[var(--cg-border)]/60 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Lineart ({(config.outlineWidth ?? 2.2).toFixed(1)}px)
                <input
                  type="range"
                  min={1.2}
                  max={3.6}
                  step={0.1}
                  value={config.outlineWidth ?? 2.2}
                  onChange={(e) => onPatchConfig({ outlineWidth: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
              <label className="text-[10px] text-[var(--cg-ink-muted)]">
                Sombra ({Math.round((config.shadowIntensity ?? 0.42) * 100)}%)
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={config.shadowIntensity ?? 0.42}
                  onChange={(e) => onPatchConfig({ shadowIntensity: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-[var(--cg-ink-muted)]">Cor do Contorno</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPatchConfig({ outlineColor: '' })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium cursor-pointer ${
                    !config.outlineColor
                      ? 'bg-[#EF4444] text-white'
                      : 'bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                  }`}
                >
                  Automático
                </button>
                <GachaInlineColorButton
                  value={config.outlineColor || '#2E1B16'}
                  onChange={(hex) => onPatchConfig({ outlineColor: hex })}
                  ariaLabel="Cor manual do contorno"
                  tooltip="Cor manual do contorno"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
