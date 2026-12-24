import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

export interface AccessibleTooltipProps {
  content?: ReactNode;
  title?: ReactNode;
  shortcut?: string;
  side?: TooltipSide;
  delayMs?: number;
  disabled?: boolean;
  children: ReactElement<Record<string, unknown>>;
}

export function mergeAriaDescribedBy(
  existing: unknown,
  tooltipId: string | undefined
): string | undefined {
  const base = typeof existing === 'string' ? existing.trim() : '';
  const tokens = base ? base.split(/\s+/).filter(Boolean) : [];
  if (tooltipId && !tokens.includes(tooltipId)) {
    tokens.push(tooltipId);
  }
  return tokens.length > 0 ? tokens.join(' ') : undefined;
}

export function computeTooltipCoords(
  triggerRect: { top: number; bottom: number; left: number; right: number; width: number; height: number },
  tipSize: { width: number; height: number },
  viewport: { width: number; height: number },
  preferredSide: TooltipSide = 'top',
  offset = 8,
  margin = 8
): { top: number; left: number; actualSide: TooltipSide } {
  let side: TooltipSide = preferredSide;
  const centerX = triggerRect.left + triggerRect.width / 2;
  const centerY = triggerRect.top + triggerRect.height / 2;

  if (side === 'top' && triggerRect.top - offset - tipSize.height < margin) {
    if (triggerRect.bottom + offset + tipSize.height <= viewport.height - margin) {
      side = 'bottom';
    }
  } else if (side === 'bottom' && triggerRect.bottom + offset + tipSize.height > viewport.height - margin) {
    if (triggerRect.top - offset - tipSize.height >= margin) {
      side = 'top';
    }
  } else if (side === 'left' && triggerRect.left - offset - tipSize.width < margin) {
    if (triggerRect.right + offset + tipSize.width <= viewport.width - margin) {
      side = 'right';
    }
  } else if (side === 'right' && triggerRect.right + offset + tipSize.width > viewport.width - margin) {
    if (triggerRect.left - offset - tipSize.width >= margin) {
      side = 'left';
    }
  }

  let left = centerX - tipSize.width / 2;
  let top = triggerRect.top - offset - tipSize.height;

  if (side === 'bottom') {
    top = triggerRect.bottom + offset;
  } else if (side === 'left') {
    left = triggerRect.left - offset - tipSize.width;
    top = centerY - tipSize.height / 2;
  } else if (side === 'right') {
    left = triggerRect.right + offset;
    top = centerY - tipSize.height / 2;
  }

  left = Math.max(margin, Math.min(viewport.width - tipSize.width - margin, left));
  top = Math.max(margin, Math.min(viewport.height - tipSize.height - margin, top));

  return { top, left, actualSide: side };
}

function isFocusVisibleTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  try {
    return el.matches(':focus-visible') || Boolean(el.querySelector(':focus-visible'));
  } catch {
    return false;
  }
}

const TOUCH_LONG_PRESS_MS = 420;
const TOUCH_AUTO_DISMISS_MS = 2200;

export function AccessibleTooltip({
  content,
  title,
  shortcut,
  side = 'top',
  delayMs = 200,
  disabled = false,
  children,
}: AccessibleTooltipProps) {
  const reactId = useId();
  const tooltipId = `cg-tip-${reactId.replace(/:/g, '')}`;
  const hasPayload = Boolean(content || title || shortcut);

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: -9999, left: -9999 });
  const triggerElRef = useRef<HTMLElement | null>(null);
  const tooltipElRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const touchTimerRef = useRef<number | null>(null);
  const touchAutoHideRef = useRef<number | null>(null);
  const openedByTouchRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    if (touchAutoHideRef.current !== null) {
      window.clearTimeout(touchAutoHideRef.current);
      touchAutoHideRef.current = null;
    }
  }, []);

  const closeTooltip = useCallback(() => {
    clearTimers();
    openedByTouchRef.current = false;
    setOpen(false);
  }, [clearTimers]);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerElRef.current;
    const tipEl = tooltipElRef.current;
    if (!triggerEl || !tipEl) return;
    const tr = triggerEl.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const next = computeTooltipCoords(
      tr,
      { width: tipRect.width || tipEl.offsetWidth || 180, height: tipRect.height || tipEl.offsetHeight || 36 },
      { width: window.innerWidth, height: window.innerHeight },
      side
    );
    setCoords({ top: Math.round(next.top), left: Math.round(next.left) });
  }, [side]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, content, title, shortcut, updatePosition]);

  useEffect(() => {
    const onOtherTooltipOpen = (event: Event) => {
      const otherId = (event as CustomEvent<string>).detail;
      if (otherId !== tooltipId) {
        closeTooltip();
      }
    };
    window.addEventListener('odira-tooltip-open', onOtherTooltipOpen);
    return () => window.removeEventListener('odira-tooltip-open', onOtherTooltipOpen);
  }, [tooltipId, closeTooltip]);

  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent('odira-tooltip-open', { detail: tooltipId }));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTooltip();
    };
    const onViewportChange = () => closeTooltip();
    const onOutsidePointerDown = (e: globalThis.PointerEvent) => {
      const target = e.target as Node | null;
      if (triggerElRef.current && target && !triggerElRef.current.contains(target)) {
        closeTooltip();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('pointerdown', onOutsidePointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('pointerdown', onOutsidePointerDown, true);
    };
  }, [open, tooltipId, closeTooltip]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  if (!isValidElement(children) || disabled || !hasPayload) {
    return children;
  }

  const childProps = children.props as Record<string, unknown>;
  const origMouseEnter = childProps.onMouseEnter as ((e: MouseEvent<HTMLElement>) => void) | undefined;
  const origMouseLeave = childProps.onMouseLeave as ((e: MouseEvent<HTMLElement>) => void) | undefined;
  const origMouseDown = childProps.onMouseDown as ((e: MouseEvent<HTMLElement>) => void) | undefined;
  const origPointerDown = childProps.onPointerDown as ((e: PointerEvent<HTMLElement>) => void) | undefined;
  const origPointerUp = childProps.onPointerUp as ((e: PointerEvent<HTMLElement>) => void) | undefined;
  const origPointerCancel = childProps.onPointerCancel as ((e: PointerEvent<HTMLElement>) => void) | undefined;
  const origFocus = childProps.onFocus as ((e: FocusEvent<HTMLElement>) => void) | undefined;
  const origBlur = childProps.onBlur as ((e: FocusEvent<HTMLElement>) => void) | undefined;

  const cloned = cloneElement(children, {
    'aria-describedby': mergeAriaDescribedBy(childProps['aria-describedby'], open ? tooltipId : undefined),
    onMouseEnter: (e: MouseEvent<HTMLElement>) => {
      origMouseEnter?.(e);
      if (openedByTouchRef.current) return;
      triggerElRef.current = e.currentTarget;
      clearTimers();
      hoverTimerRef.current = window.setTimeout(() => {
        setOpen(true);
      }, delayMs);
    },
    onMouseLeave: (e: MouseEvent<HTMLElement>) => {
      origMouseLeave?.(e);
      if (!openedByTouchRef.current) {
        closeTooltip();
      }
    },
    onMouseDown: (e: MouseEvent<HTMLElement>) => {
      origMouseDown?.(e);
      if (!openedByTouchRef.current) {
        closeTooltip();
      }
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      origPointerDown?.(e);
      if (e.pointerType === 'touch') {
        triggerElRef.current = e.currentTarget;
        clearTimers();
        touchTimerRef.current = window.setTimeout(() => {
          openedByTouchRef.current = true;
          setOpen(true);
          touchAutoHideRef.current = window.setTimeout(() => {
            closeTooltip();
          }, TOUCH_AUTO_DISMISS_MS);
        }, TOUCH_LONG_PRESS_MS);
      }
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      origPointerUp?.(e);
      if (touchTimerRef.current !== null) {
        window.clearTimeout(touchTimerRef.current);
        touchTimerRef.current = null;
      }
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => {
      origPointerCancel?.(e);
      closeTooltip();
    },
    onFocus: (e: FocusEvent<HTMLElement>) => {
      origFocus?.(e);
      triggerElRef.current = e.currentTarget;
      if (isFocusVisibleTarget(e.currentTarget)) {
        clearTimers();
        setOpen(true);
      }
    },
    onBlur: (e: FocusEvent<HTMLElement>) => {
      origBlur?.(e);
      closeTooltip();
    },
  });

  return (
    <>
      {cloned}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipElRef}
            id={tooltipId}
            role="tooltip"
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="fixed z-[240] pointer-events-none max-w-[280px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/95 backdrop-blur-md px-2.5 py-2 text-[11px] leading-snug text-[var(--text-primary)] shadow-[var(--shadow-elevated)] odira-popover-enter"
          >
            {(title || shortcut) && (
              <div className="flex items-center justify-between gap-2 mb-0.5">
                {title ? (
                  <span className="font-semibold text-[var(--text-primary)]">{title}</span>
                ) : (
                  <span />
                )}
                {shortcut && (
                  <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono text-[10px] text-[var(--text-secondary)] shrink-0">
                    {shortcut}
                  </kbd>
                )}
              </div>
            )}
            {content && <div className="text-[var(--text-secondary)]">{content}</div>}
          </div>,
          document.body
        )}
    </>
  );
}
