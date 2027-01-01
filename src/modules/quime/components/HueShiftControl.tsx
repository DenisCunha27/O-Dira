import { Palette, RotateCcw } from 'lucide-react';
import { AccessibleTooltip } from '../../../shared/ui';
import { normalizeHue, normalizeSaturation } from '../hueCache';

export interface HueShiftControlProps {
  hue?: number;
  saturation?: number;
  showSaturation?: boolean;
  onChange: (next: { hue: number; saturation: number }) => void;
}

export function HueShiftControl({
  hue,
  saturation,
  showSaturation = false,
  onChange,
}: HueShiftControlProps) {
  const normHue = normalizeHue(hue);
  const normSat = normalizeSaturation(saturation);
  const isModified = normHue !== 0 || normSat !== 100;

  return (
    <div className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          <Palette className="w-[14px] h-[14px] text-emerald-300" strokeWidth={1.75} />
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{normHue}°</span>
          {showSaturation && normSat !== 100 && (
            <span className="text-[9px] text-white/55" style={{ fontVariantNumeric: 'tabular-nums' }}>
              · {normSat}%
            </span>
          )}
        </div>

        <AccessibleTooltip content="Resetar matiz (0°)" side="left">
          <button
            type="button"
            disabled={!isModified}
            aria-label="Resetar matiz para 0 graus"
            onClick={() => onChange({ hue: 0, saturation: 100 })}
            className="w-6 h-6 inline-flex items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
          >
            <RotateCcw className="w-[12px] h-[12px]" strokeWidth={1.75} />
          </button>
        </AccessibleTooltip>
      </div>

      <input
        type="range"
        min={0}
        max={355}
        step={5}
        value={normHue}
        aria-label="Matiz (Hue Shift de 0 a 360 graus)"
        onChange={(e) =>
          onChange({ hue: Number(e.target.value), saturation: normSat })
        }
        className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-emerald-400"
        style={{
          background:
            'linear-gradient(to right, #ef4444, #f59e0b, #84cc16, #10b981, #06b6d4, #6366f1, #d946ef, #ef4444)',
        }}
      />

      {showSaturation && (
        <input
          type="range"
          min={60}
          max={145}
          step={5}
          value={normSat}
          aria-label="Saturação do sprite"
          onChange={(e) =>
            onChange({ hue: normHue, saturation: Number(e.target.value) })
          }
          className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-white/15 accent-amber-300"
        />
      )}
    </div>
  );
}
