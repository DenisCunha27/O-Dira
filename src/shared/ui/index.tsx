import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ChangeEvent,
  type CSSProperties,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import {
  ArrowLeft,
  ChevronDown,
  HelpCircle,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { AccessibleTooltip, type TooltipSide } from './AccessibleTooltip';
import { computeSliderPercent, stepSliderValue } from '../utils/uiHelpers';

export {
  AccessibleTooltip,
  computeTooltipCoords,
  mergeAriaDescribedBy,
  type AccessibleTooltipProps,
  type TooltipSide,
} from './AccessibleTooltip';
export {
  CollapsibleInspectorPanel,
  type CollapsibleInspectorPanelProps,
} from './CollapsibleInspectorPanel';
export {
  ChromaticTrianglePicker,
  type ChromaticTrianglePickerProps,
} from './ChromaticTrianglePicker';

export type UiSize = 'xs' | 'sm' | 'md';
export type UiButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent-soft';

const BUTTON_SIZES: Record<UiSize, string> = {
  xs: 'h-[26px] px-2 text-[11px] gap-1 rounded-lg',
  sm: 'h-[30px] px-2.5 text-xs gap-1.5 rounded-lg',
  md: 'h-[34px] px-3.5 text-xs gap-2 rounded-lg',
};

const ICON_BUTTON_SIZES: Record<UiSize, string> = {
  xs: 'h-[26px] w-[26px] rounded-lg',
  sm: 'h-[30px] w-[30px] rounded-lg',
  md: 'h-[34px] w-[34px] rounded-lg',
};

const BUTTON_VARIANTS: Record<UiButtonVariant, string> = {
  primary:
    'bg-[var(--accent-primary)] text-[var(--accent-contrast)] border border-transparent hover:brightness-110 active:scale-[0.97] shadow-sm',
  secondary:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-[var(--surface-top-highlight)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--bg-surface-elevated)] active:scale-[0.97]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] active:scale-[0.97]',
  danger:
    'bg-rose-500/14 text-rose-600 dark:text-rose-400 border border-rose-500/35 hover:bg-rose-500/22 active:scale-[0.97]',
  'accent-soft':
    'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--accent-primary)]/40 hover:brightness-110 active:scale-[0.97]',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: UiButtonVariant;
  size?: UiSize;
  active?: boolean;
}

export type UiButtonProps = ButtonProps;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'sm', active = false, className = '', type = 'button', ...rest },
  ref
) {
  const activeStyle = active
    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] border border-transparent shadow-sm active:scale-[0.97]'
    : BUTTON_VARIANTS[variant];
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap transition-[transform,opacity,background-color,border-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/70 disabled:opacity-45 disabled:pointer-events-none ${BUTTON_SIZES[size]} ${activeStyle} ${className}`}
      {...rest}
    />
  );
});

export const UiButton = Button;

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: UiButtonVariant;
  size?: UiSize;
  active?: boolean;
  label: string;
  tooltip?: string;
  shortcut?: string;
  tooltipSide?: TooltipSide;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    variant = 'ghost',
    size = 'sm',
    active = false,
    label,
    tooltip,
    shortcut,
    tooltipSide = 'top',
    className = '',
    type = 'button',
    children,
    ...rest
  },
  ref
) {
  const activeStyle = active
    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] border border-transparent shadow-sm active:scale-[0.97]'
    : BUTTON_VARIANTS[variant];

  const btn = (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      className={`inline-flex items-center justify-center shrink-0 transition-[transform,opacity,background-color,border-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/70 disabled:opacity-45 disabled:pointer-events-none ${ICON_BUTTON_SIZES[size]} ${activeStyle} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );

  return (
    <AccessibleTooltip content={tooltip ?? label} shortcut={shortcut} side={tooltipSide}>
      {btn}
    </AccessibleTooltip>
  );
});

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  uiSize?: UiSize;
  leadingIcon?: ReactNode;
  onClear?: () => void;
  containerClassName?: string;
}

export type UiInputProps = InputProps;

const INPUT_SIZES: Record<UiSize, string> = {
  xs: 'h-[26px] px-2 text-[11px] rounded-lg',
  sm: 'h-[30px] px-2.5 text-xs rounded-lg',
  md: 'h-[34px] px-3 text-xs rounded-lg',
};

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    uiSize = 'md',
    leadingIcon,
    onClear,
    containerClassName = '',
    className = '',
    value,
    ...rest
  },
  ref
) {
  const hasValue = value !== undefined && String(value).length > 0;
  const needsWrapper = Boolean(leadingIcon || onClear);

  if (!needsWrapper) {
    return (
      <input
        ref={ref}
        value={value}
        className={`w-full bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 border border-[var(--border-subtle)] focus:outline-none focus-visible:border-[var(--accent-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/35 transition-colors disabled:opacity-45 ${INPUT_SIZES[uiSize]} ${className}`}
        {...rest}
      />
    );
  }

  return (
    <div className={`relative flex items-center w-full ${containerClassName}`}>
      {leadingIcon && (
        <span className="pointer-events-none absolute left-2.5 text-[var(--text-secondary)] flex items-center">
          {leadingIcon}
        </span>
      )}
      <input
        ref={ref}
        value={value}
        className={`w-full bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 border border-[var(--border-subtle)] focus:outline-none focus-visible:border-[var(--accent-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/35 transition-colors disabled:opacity-45 ${INPUT_SIZES[uiSize]} ${
          leadingIcon ? 'pl-8' : ''
        } ${onClear && hasValue ? 'pr-7' : ''} ${className}`}
        {...rest}
      />
      {onClear && hasValue && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Limpar campo"
          className="absolute right-1.5 w-5 h-5 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" strokeWidth={2} />
        </button>
      )}
    </div>
  );
});

export const UiInput = Input;

export interface SearchInputProps extends Omit<InputProps, 'leadingIcon'> {
  onValueChange?: (next: string) => void;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value = '', onChange, onValueChange, onClear, placeholder = 'Buscar...', ...rest },
  ref
) {
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    onChange?.(e);
    onValueChange?.(e.target.value);
  };
  const handleClear = () => {
    onClear?.();
    onValueChange?.('');
  };
  return (
    <Input
      ref={ref}
      type="search"
      value={value}
      onChange={handleChange}
      onClear={handleClear}
      placeholder={placeholder}
      leadingIcon={<Search className="w-3.5 h-3.5" strokeWidth={1.75} />}
      {...rest}
    />
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  uiSize?: UiSize;
  wrapperClassName?: string;
}

export type UiSelectProps = SelectProps;

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { uiSize = 'md', className = '', wrapperClassName = '', ...rest },
  ref
) {
  return (
    <div className={`relative inline-flex items-center ${wrapperClassName}`}>
      <select
        ref={ref}
        className={`w-full appearance-none pr-7 bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] focus:outline-none focus-visible:border-[var(--accent-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/35 transition-colors cursor-pointer disabled:opacity-45 ${INPUT_SIZES[uiSize]} ${className}`}
        {...rest}
      />
      <ChevronDown
        className="pointer-events-none absolute right-2 w-3.5 h-3.5 text-[var(--text-secondary)]"
        strokeWidth={1.85}
      />
    </div>
  );
});

export const UiSelect = Select;

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  uiSize?: UiSize;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { uiSize = 'md', className = '', ...rest },
  ref
) {
  const pad = uiSize === 'xs' ? 'p-2 text-[11px]' : uiSize === 'sm' ? 'p-2.5 text-xs' : 'p-3 text-xs';
  return (
    <textarea
      ref={ref}
      className={`w-full rounded-lg bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 border border-[var(--border-subtle)] focus:outline-none focus-visible:border-[var(--accent-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/35 transition-colors disabled:opacity-45 odira-scroll ${pad} ${className}`}
      {...rest}
    />
  );
});

export interface RangeSliderProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onReset'> {
  label?: string;
  valueLabel?: string | number;
  containerClassName?: string;
  /** Default/reset value restored when user double-clicks the slider */
  resetValue?: number;
  /** Optional explicit callback invoked on double-click reset */
  onReset?: (value: number) => void;
}

export const RangeSlider = forwardRef<HTMLInputElement, RangeSliderProps>(function RangeSlider(
  {
    label,
    valueLabel,
    min = 0,
    max = 100,
    step = 1,
    value,
    defaultValue,
    resetValue,
    onReset,
    onChange,
    onKeyDown,
    onDoubleClick,
    style,
    className = '',
    containerClassName = '',
    ...rest
  },
  ref
) {
  const localRef = useRef<HTMLInputElement | null>(null);
  const setRefs = useCallback(
    (node: HTMLInputElement | null) => {
      localRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );

  const numMin = Number(min);
  const numMax = Number(max);
  const numStep = Number(step) || 1;
  const numVal = Number(value ?? defaultValue ?? numMin);
  const pct = computeSliderPercent(numVal, numMin, numMax);

  const resolvedReset =
    resetValue !== undefined
      ? resetValue
      : defaultValue !== undefined
        ? Number(defaultValue)
        : undefined;

  const dispatchNumericValue = useCallback(
    (nextVal: number) => {
      const inputEl = localRef.current;
      if (!inputEl) return;
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )?.set;
      nativeSetter?.call(inputEl, String(nextVal));
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      if (onChange) {
        const synthetic = {
          target: inputEl,
          currentTarget: inputEl,
        } as ChangeEvent<HTMLInputElement>;
        onChange(synthetic);
      }
    },
    [onChange]
  );

  const handleDoubleClick = (e: React.MouseEvent<HTMLInputElement>) => {
    onDoubleClick?.(e);
    if (resolvedReset === undefined) return;
    if (onReset) {
      onReset(resolvedReset);
    } else {
      dispatchNumericValue(resolvedReset);
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if (
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowRight' ||
      e.key === 'ArrowUp'
    ) {
      const dir: -1 | 1 = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1;
      const mult = e.shiftKey ? 5 : 1;
      const next = stepSliderValue(numVal, numMin, numMax, numStep, dir, mult);
      if (next !== numVal) {
        e.preventDefault();
        dispatchNumericValue(next);
      }
    }
  };

  const sliderStyle: CSSProperties = {
    ...style,
    ['--slider-progress' as string]: `${pct}%`,
  };

  return (
    <div className={`flex flex-col gap-1 w-full ${containerClassName}`}>
      {(label || valueLabel !== undefined) && (
        <div className="flex items-center justify-between gap-2 text-[11px]">
          {label &&
            (resolvedReset !== undefined ? (
              <AccessibleTooltip content="Duplo clique na barra para restaurar padrão" side="top">
                <span className="text-[var(--text-secondary)] truncate cursor-help">{label}</span>
              </AccessibleTooltip>
            ) : (
              <span className="text-[var(--text-secondary)] truncate">{label}</span>
            ))}
          {valueLabel !== undefined && (
            <span className="font-mono tabular-nums text-[var(--text-primary)] font-medium shrink-0">
              {valueLabel}
            </span>
          )}
        </div>
      )}
      <input
        ref={setRefs}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        defaultValue={defaultValue}
        onChange={onChange}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        style={sliderStyle}
        aria-label={rest['aria-label'] ?? label}
        className={`odira-range ${className}`}
        {...rest}
      />
    </div>
  );
});

export interface UiBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
}

const BADGE_TONES: Record<NonNullable<UiBadgeProps['tone']>, string> = {
  neutral:
    'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  accent:
    'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border-[var(--accent-primary)]/35',
  success:
    'bg-emerald-500/14 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  warning:
    'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  danger:
    'bg-rose-500/14 text-rose-700 dark:text-rose-400 border-rose-500/30',
};

export function UiBadge({ tone = 'neutral', className = '', ...rest }: UiBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 h-[22px] px-2 rounded-full border text-[11px] font-semibold tabular-nums tracking-tight whitespace-nowrap ${BADGE_TONES[tone]} ${className}`}
      {...rest}
    />
  );
}

export interface SurfaceCardProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  interactive?: boolean;
}

export function SurfaceCard({
  elevated = false,
  interactive = false,
  className = '',
  ...rest
}: SurfaceCardProps) {
  return (
    <div
      className={`rounded-xl border border-[var(--border-subtle)] shadow-[var(--surface-top-highlight)] ${
        elevated
          ? 'bg-[var(--bg-surface-elevated)] shadow-[var(--shadow-elevated)] backdrop-blur-md'
          : 'bg-[var(--bg-surface)]'
      } transition-[transform,opacity,border-color,background-color] duration-150 ${
        interactive ? 'hover:border-[var(--accent-primary)]/50 odira-card-interactive cursor-pointer' : ''
      } ${className}`}
      {...rest}
    />
  );
}

export const UiCard = SurfaceCard;

export interface InspectorAccordionProps {
  title: string;
  icon?: ReactNode;
  badge?: string | number;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}

export function InspectorAccordion({
  title,
  icon,
  badge,
  defaultOpen = true,
  className = '',
  children,
}: InspectorAccordionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`border-b border-[var(--border-subtle)] last:border-b-0 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="text-[var(--accent-primary)] shrink-0">{icon}</span>}
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {badge !== undefined && (
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
              {badge}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-[var(--text-secondary)] transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
            strokeWidth={1.85}
          />
        </div>
      </button>
      {open && <div className="px-3 pb-3 pt-0.5 odira-tab-enter">{children}</div>}
    </section>
  );
}

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  actionLabel,
  onAction,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 px-6 py-10 text-center ${className}`}
    >
      <div className="w-11 h-11 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] shadow-[var(--surface-top-highlight)] flex items-center justify-center text-[var(--text-secondary)]">
        {icon}
      </div>
      <p className="text-sm font-medium text-[var(--text-primary)]">{title}</p>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  tabs?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  icon,
  tabs,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <div
      className={`shrink-0 min-h-[48px] px-4 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--surface-top-highlight)] flex flex-wrap items-center justify-between gap-2.5 ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <span className="text-[var(--accent-primary)] shrink-0 flex items-center">{icon}</span>
        )}
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-[var(--text-primary)] truncate leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[11px] text-[var(--text-secondary)] truncate">{subtitle}</p>
          )}
        </div>
      </div>
      {tabs && <div className="flex items-center">{tabs}</div>}
      {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
    </div>
  );
}

export interface UiTabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  size = 'sm',
  className = '',
}: {
  items: UiTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  size?: UiSize;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measureIndicator = useCallback(() => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    setIndicator({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      ready: activeBtn.offsetWidth > 0,
    });
  }, [value]);

  useLayoutEffect(() => {
    measureIndicator();
  }, [measureIndicator, items.length]);

  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureIndicator());
    ro.observe(el);
    return () => ro.disconnect();
  }, [measureIndicator]);

  const height =
    size === 'xs'
      ? 'h-[26px] px-2.5 text-[11px]'
      : size === 'md'
        ? 'h-[34px] px-3.5 text-xs'
        : 'h-[28px] px-2.5 text-xs';

  return (
    <div
      ref={listRef}
      role="tablist"
      className={`relative inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] ${className}`}
    >
      {indicator.ready && (
        <span
          aria-hidden="true"
          style={{
            width: `${indicator.width}px`,
            transform: `translateX(${indicator.left - 2}px)`,
          }}
          className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-md bg-[var(--accent-primary)] shadow-sm transition-[transform,width] duration-150 ease-out"
        />
      )}
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative z-[1] inline-flex items-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/70 ${height} ${
              active
                ? indicator.ready
                  ? 'text-[var(--accent-contrast)]'
                  : 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono tabular-nums ${
                  active
                    ? 'bg-black/15 text-[var(--accent-contrast)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const UiTabs = SegmentedTabs;

export interface BaseModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  footer?: ReactNode;
  children: ReactNode;
}

export function BaseModal({
  open,
  title,
  subtitle,
  onClose,
  maxWidthClass = 'max-w-lg',
  footer,
  children,
}: BaseModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[88vh] flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-elevated)] overflow-hidden odira-popover-enter`}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold truncate">{title}</h3>
            {subtitle && (
              <p className="text-[11px] text-[var(--text-secondary)] truncate">{subtitle}</p>
            )}
          </div>
          <IconButton variant="ghost" size="xs" label="Fechar modal" onClick={onClose}>
            <X className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </IconButton>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-5 odira-scroll">{children}</div>
        {footer && (
          <div className="shrink-0 flex items-center justify-end gap-2 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export const UiModal = BaseModal;

export interface SlideDrawerProps {
  open: boolean;
  title: string;
  subtitle?: string;
  side?: 'left' | 'right';
  widthClass?: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}

export function SlideDrawer({
  open,
  title,
  subtitle,
  side = 'right',
  widthClass = 'w-full max-w-md',
  onClose,
  footer,
  children,
}: SlideDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 z-[100] flex ${
        side === 'right' ? 'justify-end' : 'justify-start'
      } bg-black/55 backdrop-blur-sm`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`${widthClass} h-full flex flex-col bg-[var(--bg-surface)] text-[var(--text-primary)] ${
          side === 'right' ? 'border-l' : 'border-r'
        } border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] odira-view-enter`}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold truncate">{title}</h3>
            {subtitle && (
              <p className="text-[11px] text-[var(--text-secondary)] truncate">{subtitle}</p>
            )}
          </div>
          <IconButton variant="ghost" size="xs" label="Fechar gaveta" onClick={onClose}>
            <X className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </IconButton>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-5 odira-scroll">{children}</div>
        {footer && (
          <div className="shrink-0 flex items-center justify-end gap-2 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export interface EditorHistoryControlsProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export function EditorHistoryControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: EditorHistoryControlsProps) {
  return (
    <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
      <IconButton
        size="xs"
        label="Desfazer"
        shortcut="Ctrl+Z"
        disabled={!canUndo}
        onClick={onUndo}
      >
        <Undo2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
      </IconButton>
      <IconButton
        size="xs"
        label="Refazer"
        shortcut="Ctrl+Y"
        disabled={!canRedo}
        onClick={onRedo}
      >
        <Redo2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
      </IconButton>
    </div>
  );
}

export interface EditorZoomControlsProps {
  zoomPercent: number;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
}

export function EditorZoomControls({
  zoomPercent,
  onZoomOut,
  onZoomIn,
  onFit,
}: EditorZoomControlsProps) {
  return (
    <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/95 backdrop-blur-md shadow-[var(--shadow-elevated)]">
      <IconButton size="xs" label="Diminuir zoom" onClick={onZoomOut} className="rounded-full">
        <Minus className="w-[14px] h-[14px]" strokeWidth={1.85} />
      </IconButton>
      <span className="px-1.5 text-[11px] font-mono tabular-nums font-medium text-[var(--text-primary)] select-none min-w-[44px] text-center">
        {Math.round(zoomPercent)}%
      </span>
      <IconButton size="xs" label="Aumentar zoom" onClick={onZoomIn} className="rounded-full">
        <Plus className="w-[14px] h-[14px]" strokeWidth={1.85} />
      </IconButton>
      <div className="w-px h-3.5 bg-[var(--border-subtle)] mx-0.5" />
      <IconButton size="xs" label="Ajustar à tela" onClick={onFit} className="rounded-full">
        <Maximize2 className="w-[13px] h-[13px]" strokeWidth={1.85} />
      </IconButton>
    </div>
  );
}

export interface GameStageHeaderProps {
  title: string;
  icon?: ReactNode;
  statusText?: string;
  controlsHint?: string;
  onInviteP2p?: () => void;
  onRestart?: () => void;
  onBack?: () => void;
  extraActions?: ReactNode;
}

export function GameStageHeader({
  title,
  icon,
  statusText,
  controlsHint,
  onInviteP2p,
  onRestart,
  onBack,
  extraActions,
}: GameStageHeaderProps) {
  return (
    <div className="shrink-0 h-12 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--surface-top-highlight)] flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {onBack && (
          <IconButton size="sm" variant="ghost" label="Voltar ao Lobby" onClick={onBack}>
            <ArrowLeft className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </IconButton>
        )}
        {icon && <span className="text-[var(--accent-primary)] shrink-0">{icon}</span>}
        <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">{title}</h2>
        {statusText && (
          <span className="ml-1 px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[11px] font-mono tabular-nums text-[var(--text-secondary)] truncate">
            {statusText}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {extraActions}
        {onInviteP2p && (
          <Button size="sm" variant="secondary" onClick={onInviteP2p}>
            <Users className="w-[15px] h-[15px]" strokeWidth={1.75} />
            <span className="hidden sm:inline">Convite P2P</span>
          </Button>
        )}
        {controlsHint && (
          <AccessibleTooltip content={controlsHint} side="bottom">
            <span
              tabIndex={0}
              aria-label="Controles do jogo"
              className="inline-flex items-center justify-center h-[30px] w-[30px] rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-help"
            >
              <HelpCircle className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </span>
          </AccessibleTooltip>
        )}
        {onRestart && (
          <IconButton size="sm" variant="secondary" label="Reiniciar partida" onClick={onRestart}>
            <RotateCcw className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </IconButton>
        )}
      </div>
    </div>
  );
}
