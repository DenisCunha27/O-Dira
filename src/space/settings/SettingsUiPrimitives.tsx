import type { CSSProperties, ReactNode } from 'react';

export const SETTINGS_FIELD_CLS =
  'w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] transition-colors';

export const SETTINGS_BTN_PRIMARY_CLS =
  'inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--cg-accent-hover)] shadow-sm active:scale-[0.97] transition-all cursor-pointer disabled:opacity-45 disabled:pointer-events-none';

export const SETTINGS_BTN_SECONDARY_CLS =
  'inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--bg-surface-elevated)]/60 border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--hover-tint)] active:scale-[0.97] transition-all cursor-pointer disabled:opacity-45 disabled:pointer-events-none';

export function rangeProgressStyle(value: number, min: number, max: number): CSSProperties {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return { ['--slider-progress' as string]: `${pct}%` };
}

export function SettingsSectionCard({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="odira-surface-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3 shadow-sm">
      <div className="flex items-start gap-2.5 border-b border-[var(--border-subtle)]/60 pb-2.5">
        {icon && (
          <span className="mt-0.5 text-[var(--accent-primary)] shrink-0">{icon}</span>
        )}
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
          {description && (
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

export function SettingsToggleRow({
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
  return (
    <div className="flex items-center justify-between gap-4 py-2 border-b border-[var(--border-subtle)]/60 last:border-b-0">
      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">{label}</div>
        {hint && (
          <div className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">{hint}</div>
        )}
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
}

export function SettingsRangeRow({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  formatValue,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  formatValue?: (val: number) => string;
  onChange: (next: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="py-2 border-b border-[var(--border-subtle)]/60 last:border-b-0 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">{label}</div>
          {hint && <div className="text-[11px] text-[var(--text-secondary)]">{hint}</div>}
        </div>
        <span className="text-xs font-mono tabular-nums text-[var(--accent-primary)] font-semibold shrink-0">
          {formatValue ? formatValue(value) : value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={rangeProgressStyle(value, min, max)}
        className="odira-range w-full cursor-pointer disabled:opacity-40"
        aria-label={label}
      />
    </div>
  );
}

export function SettingsSelectRow<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 border-b border-[var(--border-subtle)]/60 last:border-b-0">
      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">{label}</div>
        {hint && <div className="text-[11px] text-[var(--text-secondary)]">{hint}</div>}
      </div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        aria-label={label}
        className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:border-[var(--accent-primary)] cursor-pointer shrink-0"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
