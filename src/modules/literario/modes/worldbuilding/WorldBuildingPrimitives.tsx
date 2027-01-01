import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { AccessibleTooltip, IconButton } from '../../../../shared/ui';

/**
 * Minimalist editorial empty state for WorldBuilding tabs.
 * Pure SVG emblem + short Fraunces title + up to 1 primary action (or compact quick pills).
 */
export interface WbEmptyStateProps {
  icon: ReactNode;
  title: string;
  action?: ReactNode;
  secondary?: ReactNode;
  className?: string;
}

export function WbEmptyState({
  icon,
  title,
  action,
  secondary,
  className = '',
}: WbEmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center px-6 py-12 select-none ${className}`}
    >
      <div className="relative mb-4 flex items-center justify-center">
        <svg
          width="76"
          height="76"
          viewBox="0 0 76 76"
          fill="none"
          aria-hidden="true"
          className="text-[var(--accent-primary)] opacity-25"
        >
          <circle
            cx="38"
            cy="38"
            r="35"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
          <circle cx="38" cy="38" r="24" stroke="currentColor" strokeWidth="0.9" opacity="0.7" />
          <path
            d="M38 2V10M38 66V74M2 38H10M66 38H74"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-[var(--accent-primary)]">
          {icon}
        </div>
      </div>

      <h3 className="font-editorial text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-primary)]">
        {title}
      </h3>

      {action && <div className="mt-4 flex items-center justify-center gap-2">{action}</div>}
      {secondary && <div className="mt-4 max-w-md">{secondary}</div>}
    </div>
  );
}

/**
 * Editorial section eyebrow — clean visual hierarchy without noisy borders.
 */
export interface WbSectionHeaderProps {
  icon?: ReactNode;
  title: string;
  count?: number;
  trailing?: ReactNode;
  className?: string;
}

export function WbSectionHeader({
  icon,
  title,
  count,
  trailing,
  className = '',
}: WbSectionHeaderProps) {
  return (
    <div className={`flex items-center justify-between gap-2 ${className}`}>
      <div className="flex items-center gap-2 min-w-0">
        {icon && (
          <span className="text-[var(--accent-primary)] shrink-0 flex items-center">{icon}</span>
        )}
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] truncate">
          {title}
        </span>
        {typeof count === 'number' && count > 0 && (
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]">
            {count}
          </span>
        )}
      </div>
      {trailing && <div className="flex items-center gap-1 shrink-0">{trailing}</div>}
    </div>
  );
}

/**
 * Layered studio surface card — reduces border noise and supports optional collapse.
 */
export interface WbSectionCardProps {
  title?: string;
  icon?: ReactNode;
  count?: number;
  trailing?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function WbSectionCard({
  title,
  icon,
  count,
  trailing,
  collapsible = false,
  defaultOpen = true,
  open: controlledOpen,
  onOpenChange,
  children,
  className = '',
  bodyClassName = '',
}: WbSectionCardProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const toggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <section className={`wb-surface-card rounded-2xl overflow-hidden ${className}`}>
      {title && (
        <div
          className={`flex items-center justify-between gap-2 px-4 py-3 ${
            isOpen ? 'border-b border-[var(--wb-border-hairline)]' : ''
          }`}
        >
          {collapsible ? (
            <button
              type="button"
              onClick={toggle}
              aria-expanded={isOpen}
              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60 rounded-lg"
            >
              <span className="text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors">
                {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </span>
              {icon && (
                <span className="text-[var(--accent-primary)] shrink-0 flex items-center">
                  {icon}
                </span>
              )}
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors truncate">
                {title}
              </span>
              {typeof count === 'number' && count > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]">
                  {count}
                </span>
              )}
            </button>
          ) : (
            <WbSectionHeader icon={icon} title={title} count={count} className="flex-1 min-w-0" />
          )}
          {trailing && <div className="flex items-center gap-1 shrink-0">{trailing}</div>}
        </div>
      )}
      {isOpen && <div className={`p-4 ${bodyClassName}`}>{children}</div>}
    </section>
  );
}

/**
 * Dismissible mobile bottom sheet (< lg or < md) for inspectors and secondary drawers.
 * Closes on backdrop click or Escape key.
 */
export interface WbBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  children: ReactNode;
  maxHeightClass?: string;
}

export function WbBottomSheet({
  open,
  onClose,
  title,
  subtitle,
  trailing,
  children,
  maxHeightClass = 'max-h-[78vh]',
}: WbBottomSheetProps) {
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`wb-sheet-enter w-full ${maxHeightClass} rounded-t-2xl bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)]" />
        </div>
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--wb-border-hairline)] shrink-0">
          <div className="min-w-0">
            <h3 className="font-editorial text-base font-semibold text-[var(--text-primary)] truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[11px] text-[var(--text-secondary)] truncate">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {trailing}
            <IconButton
              label="Fechar painel"
              size="md"
              variant="ghost"
              onClick={onClose}
              className="w-9 h-9"
            >
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/**
 * Centered editorial pop-up modal matching O-Dirã studio surfaces.
 * Closes on backdrop click or Escape key.
 */
export interface WbModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
}

export function WbModal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  trailing,
  footer,
  maxWidthClass = 'max-w-4xl',
  children,
}: WbModalProps) {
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-[3px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90vh] rounded-2xl bg-[var(--bg-surface)] border border-[var(--wb-border-hairline)] shadow-[var(--shadow-elevated)] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)]/60 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && (
              <span className="w-8 h-8 rounded-xl bg-[var(--wb-accent-soft)] border border-[var(--wb-accent-ring)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <h3 className="font-editorial text-base sm:text-lg font-semibold text-[var(--text-primary)] truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {trailing}
            <IconButton
              label="Fechar janela"
              size="md"
              variant="ghost"
              onClick={onClose}
              className="w-8 h-8"
            >
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">{children}</div>
        {footer && (
          <div className="px-4 sm:px-6 py-3 border-t border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/60 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Subtle editorial rule divider with small centered diamond ornament.
 */
export function WbEditorialRule({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 my-4 ${className}`} aria-hidden="true">
      <div className="h-px flex-1 bg-[var(--wb-border-hairline)]" />
      <svg
        width="10"
        height="10"
        viewBox="0 0 10 10"
        fill="none"
        className="text-[var(--accent-primary)] opacity-60 shrink-0"
      >
        <path d="M5 0.5L9.5 5L5 9.5L0.5 5L5 0.5Z" stroke="currentColor" strokeWidth="1" />
      </svg>
      <div className="h-px flex-1 bg-[var(--wb-border-hairline)]" />
    </div>
  );
}

/**
 * Icon-first compact action button with mandatory AccessibleTooltip and mobile touch sizing.
 */
export interface WbToolbarIconBtnProps {
  label: string;
  shortcut?: string;
  active?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent-soft';
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}

export function WbToolbarIconBtn({
  label,
  shortcut,
  active = false,
  variant = 'ghost',
  onClick,
  disabled = false,
  children,
  className = '',
}: WbToolbarIconBtnProps) {
  return (
    <AccessibleTooltip content={label} shortcut={shortcut}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active || undefined}
        disabled={disabled}
        onClick={onClick}
        className={`inline-flex items-center justify-center shrink-0 w-9 h-9 sm:w-8 sm:h-8 rounded-xl transition-[transform,background-color,border-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/70 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.96] ${
          active
            ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)]'
            : variant === 'primary'
            ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] border border-transparent hover:brightness-110 shadow-sm'
            : variant === 'danger'
            ? 'text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 border border-transparent'
            : variant === 'secondary'
            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--wb-border-hairline)] hover:border-[var(--wb-accent-ring)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] border border-transparent'
        } ${className}`}
      >
        {children}
      </button>
    </AccessibleTooltip>
  );
}
