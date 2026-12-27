import { useState, type CSSProperties } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Eye,
  EyeOff,
  FlipHorizontal2,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  DEFAULT_PART_ADJUSTMENT,
  type GachaAdjustableSlotId,
  type GachaPartAdjustment,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import { AccessibleTooltip } from '../../../../../../shared/ui';

export interface GachaAdjustPanelProps {
  slotId: GachaAdjustableSlotId;
  slotLabel: string;
  adjustment?: GachaPartAdjustment;
  hidden?: boolean;
  onChange: (next: GachaPartAdjustment) => void;
  onToggleHidden?: () => void;
  onReset: () => void;
}

interface SliderRowProps {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  ariaLabel: string;
  onChange: (next: number) => void;
}

function AdjustSliderRow({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  defaultValue,
  ariaLabel,
  onChange,
}: SliderRowProps) {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  const sliderStyle: CSSProperties = {
    ['--slider-progress' as string]: `${pct}%`,
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[var(--cg-ink-muted)] truncate">{label}</span>
        <AccessibleTooltip content="Duplo clique para restaurar padrão" side="top">
          <button
            type="button"
            onDoubleClick={() => onChange(defaultValue)}
            aria-label={`Restaurar ${label} para padrão com duplo clique`}
            className="font-mono tabular-nums text-[var(--cg-ink)] font-medium hover:text-[var(--cg-accent-text)] cursor-pointer transition-opacity duration-150"
          >
            {valueLabel}
          </button>
        </AccessibleTooltip>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(defaultValue)}
        style={sliderStyle}
        aria-label={ariaLabel}
        className="odira-range w-full"
      />
    </div>
  );
}

export function GachaAdjustPanel({
  slotId,
  slotLabel,
  adjustment,
  hidden = false,
  onChange,
  onToggleHidden,
  onReset,
}: GachaAdjustPanelProps) {
  const [open, setOpen] = useState(false);

  const current: GachaPartAdjustment = {
    dx: adjustment?.dx ?? DEFAULT_PART_ADJUSTMENT.dx,
    dy: adjustment?.dy ?? DEFAULT_PART_ADJUSTMENT.dy,
    sx: adjustment?.sx ?? DEFAULT_PART_ADJUSTMENT.sx,
    sy: adjustment?.sy ?? DEFAULT_PART_ADJUSTMENT.sy,
    rot: adjustment?.rot ?? DEFAULT_PART_ADJUSTMENT.rot,
    flipX: adjustment?.flipX ?? DEFAULT_PART_ADJUSTMENT.flipX,
    z: adjustment?.z ?? 0,
  };

  const isModified =
    current.dx !== 0 ||
    current.dy !== 0 ||
    Math.abs(current.sx - 1) > 0.001 ||
    Math.abs(current.sy - 1) > 0.001 ||
    current.rot !== 0 ||
    (current.z ?? 0) !== 0 ||
    Boolean(current.flipX);

  const patch = (partial: Partial<GachaPartAdjustment>) => {
    onChange({ ...current, ...partial });
  };

  return (
    <div
      data-slot-id={slotId}
      className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden"
    >
      {/* Compact collapsible bar */}
      <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="flex-1 min-w-0 flex items-center gap-1.5 h-7 text-left cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
        >
          <SlidersHorizontal
            className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0"
            strokeWidth={1.9}
          />
          <span className="text-[11px] font-semibold text-[var(--cg-ink)] truncate">
            Ajustar: {slotLabel}
          </span>
          {isModified && (
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-[var(--cg-accent)] shrink-0"
            />
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-[var(--cg-ink-muted)] shrink-0 ml-auto transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
            strokeWidth={2}
          />
        </button>

        {/* Quick icon actions */}
        <div className="flex items-center gap-1 shrink-0">
          <AccessibleTooltip content="Espelhar horizontalmente (Flip X)" side="top">
            <button
              type="button"
              onClick={() => patch({ flipX: !current.flipX })}
              aria-label={`Espelhar ${slotLabel} horizontalmente`}
              aria-pressed={Boolean(current.flipX)}
              className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                current.flipX
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" strokeWidth={1.85} />
            </button>
          </AccessibleTooltip>

          {onToggleHidden && (
            <AccessibleTooltip
              content={hidden ? `Mostrar ${slotLabel}` : `Ocultar ${slotLabel}`}
              side="top"
            >
              <button
                type="button"
                onClick={onToggleHidden}
                aria-label={hidden ? `Mostrar ${slotLabel}` : `Ocultar ${slotLabel}`}
                aria-pressed={hidden}
                className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                  hidden
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                {hidden ? (
                  <EyeOff className="w-3.5 h-3.5" strokeWidth={1.85} />
                ) : (
                  <Eye className="w-3.5 h-3.5" strokeWidth={1.85} />
                )}
              </button>
            </AccessibleTooltip>
          )}

          <AccessibleTooltip content={`Resetar ajustes de ${slotLabel}`} side="top">
            <button
              type="button"
              onClick={onReset}
              disabled={!isModified}
              aria-label={`Resetar ajustes de ${slotLabel}`}
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.85} />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Expanded sliders */}
      {open && (
        <div className="border-t border-[var(--cg-border)] bg-[var(--cg-bg)]/50 px-3 py-2.5 space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <AdjustSliderRow
              label="Posição X"
              valueLabel={`${current.dx > 0 ? '+' : ''}${Math.round(current.dx)}px`}
              value={current.dx}
              min={-80}
              max={80}
              step={1}
              defaultValue={0}
              ariaLabel={`Posição horizontal de ${slotLabel}`}
              onChange={(dx) => patch({ dx })}
            />

            <AdjustSliderRow
              label="Posição Y"
              valueLabel={`${current.dy > 0 ? '+' : ''}${Math.round(current.dy)}px`}
              value={current.dy}
              min={-80}
              max={80}
              step={1}
              defaultValue={0}
              ariaLabel={`Posição vertical de ${slotLabel}`}
              onChange={(dy) => patch({ dy })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <AdjustSliderRow
              label="Escala X"
              valueLabel={`${Math.round(current.sx * 100)}%`}
              value={current.sx}
              min={0.3}
              max={2.0}
              step={0.05}
              defaultValue={1}
              ariaLabel={`Escala horizontal de ${slotLabel}`}
              onChange={(sx) => patch({ sx })}
            />

            <AdjustSliderRow
              label="Escala Y"
              valueLabel={`${Math.round(current.sy * 100)}%`}
              value={current.sy}
              min={0.3}
              max={2.0}
              step={0.05}
              defaultValue={1}
              ariaLabel={`Escala vertical de ${slotLabel}`}
              onChange={(sy) => patch({ sy })}
            />
          </div>

          <AdjustSliderRow
            label="Rotação"
            valueLabel={`${current.rot > 0 ? '+' : ''}${Math.round(current.rot)}°`}
            value={current.rot}
            min={-180}
            max={180}
            step={1}
            defaultValue={0}
            ariaLabel={`Rotação de ${slotLabel}`}
            onChange={(rot) => patch({ rot })}
          />

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[var(--cg-ink-muted)]">Hierarquia (Camada Z)</span>
              <div className="inline-flex items-center gap-1">
                <AccessibleTooltip content="Enviar para trás (-1)" side="top">
                  <button
                    type="button"
                    aria-label={`Enviar ${slotLabel} para trás`}
                    onClick={() => patch({ z: Math.max(-20, (current.z ?? 0) - 1) })}
                    className="w-6 h-6 inline-flex items-center justify-center rounded border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </AccessibleTooltip>
                <span className="min-w-[28px] text-center font-mono tabular-nums text-[var(--cg-ink)]">
                  {(current.z ?? 0) > 0 ? `+${current.z}` : (current.z ?? 0)}
                </span>
                <AccessibleTooltip content="Trazer para frente (+1)" side="top">
                  <button
                    type="button"
                    aria-label={`Trazer ${slotLabel} para frente`}
                    onClick={() => patch({ z: Math.min(20, (current.z ?? 0) + 1) })}
                    className="w-6 h-6 inline-flex items-center justify-center rounded border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                </AccessibleTooltip>
              </div>
            </div>
            <input
              type="range"
              min={-20}
              max={20}
              step={1}
              value={current.z ?? 0}
              onChange={(e) => patch({ z: Number(e.target.value) })}
              onDoubleClick={() => patch({ z: 0 })}
              aria-label={`Hierarquia de camada de ${slotLabel}`}
              className="odira-range w-full"
            />
          </div>
        </div>
      )}
    </div>
  );
}
