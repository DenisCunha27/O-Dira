import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AccessibleTooltip } from '../../../shared/ui';
import type { MinigameId } from '../types';

export interface PixelIconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  danger?: boolean;
  size?: 'sm' | 'md';
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
  children: ReactNode;
}

export function PixelIconButton({
  label,
  active = false,
  danger = false,
  size = 'md',
  tooltipSide = 'bottom',
  className = '',
  children,
  ...rest
}: PixelIconButtonProps) {
  const sizeCls =
    size === 'sm'
      ? 'w-7 h-7 max-md:w-8 max-md:h-8'
      : 'w-8 h-8 max-md:w-9 max-md:h-9';
  const variantCls = danger
    ? 'quime-pixel-btn quime-pixel-btn-danger'
    : active
      ? 'quime-pixel-btn quime-pixel-btn-active'
      : 'quime-pixel-btn';

  return (
    <AccessibleTooltip content={label} side={tooltipSide}>
      <button
        type="button"
        aria-label={label}
        className={`${sizeCls} ${variantCls} inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${className}`}
        {...rest}
      >
        {children}
      </button>
    </AccessibleTooltip>
  );
}

/**
 * Ícones pixelados 16×16 nativos para os minigames e ferramentas visuais do Quimê.
 */
export function PixelMinigameIcon({
  gameId,
  className = 'w-4 h-4',
}: {
  gameId: MinigameId | 'none';
  className?: string;
}) {
  if (gameId === 'none') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" />
        <rect x="4" y="7" width="8" height="2" fill="currentColor" />
      </svg>
    );
  }

  if (gameId === 'snake') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="10" width="8" height="3" fill="#4ade80" />
        <rect x="8" y="6" width="3" height="5" fill="#4ade80" />
        <rect x="8" y="3" width="6" height="4" fill="#22c55e" />
        <rect x="12" y="4" width="1" height="1" fill="#090705" />
        <rect x="3" y="4" width="3" height="3" fill="#ef4444" />
      </svg>
    );
  }

  if (gameId === 'dino') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="7" y="2" width="6" height="5" fill="#a3e635" />
        <rect x="9" y="3" width="1" height="1" fill="#090705" />
        <rect x="5" y="6" width="5" height="5" fill="#84cc16" />
        <rect x="3" y="8" width="2" height="3" fill="#84cc16" />
        <rect x="5" y="11" width="2" height="3" fill="#65a30d" />
        <rect x="8" y="11" width="2" height="3" fill="#65a30d" />
      </svg>
    );
  }

  if (gameId === 'minesweeper') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="7" y="2" width="2" height="12" fill="#f87171" />
        <rect x="2" y="7" width="12" height="2" fill="#f87171" />
        <rect x="4" y="4" width="8" height="8" fill="#dc2626" />
        <rect x="6" y="6" width="2" height="2" fill="#fef2f2" />
      </svg>
    );
  }

  if (gameId === 'tictactoe') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="5" y="2" width="1" height="12" fill="#fbbf24" />
        <rect x="10" y="2" width="1" height="12" fill="#fbbf24" />
        <rect x="2" y="5" width="12" height="1" fill="#fbbf24" />
        <rect x="2" y="10" width="12" height="1" fill="#fbbf24" />
        <rect x="2" y="2" width="2" height="2" fill="#38bdf8" />
        <rect x="12" y="12" width="2" height="2" fill="#f43f5e" />
      </svg>
    );
  }

  if (gameId === 'memory') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="2" width="5" height="6" fill="#c084fc" />
        <rect x="9" y="2" width="5" height="6" fill="#38bdf8" />
        <rect x="2" y="9" width="5" height="5" fill="#38bdf8" />
        <rect x="9" y="9" width="5" height="5" fill="#c084fc" />
      </svg>
    );
  }

  // chess
  return (
    <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="7" y="1" width="2" height="3" fill="#fde68a" />
      <rect x="5" y="4" width="6" height="2" fill="#fcd34d" />
      <rect x="6" y="6" width="4" height="5" fill="#f59e0b" />
      <rect x="4" y="11" width="8" height="3" fill="#d97706" />
    </svg>
  );
}
