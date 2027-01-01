import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { AccessibleTooltip } from '../../../shared/ui';
import type { MinigameId, ObjectActionKind, WeatherKind } from '../types';

export interface PixelIconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  amber?: boolean;
  danger?: boolean;
  size?: 'sm' | 'md';
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
  children: ReactNode;
}

export function PixelIconButton({
  label,
  active = false,
  amber = false,
  danger = false,
  size = 'md',
  tooltipSide = 'bottom',
  className = '',
  title: _ignoredNativeTitle,
  children,
  ...rest
}: PixelIconButtonProps) {
  const sizeCls =
    size === 'sm'
      ? 'w-7 h-7 max-md:w-9 max-md:h-9'
      : 'w-8 h-8 max-md:w-9 max-md:h-9';
  const variantCls = danger
    ? 'quime-pixel-btn quime-pixel-btn-danger'
    : active
      ? 'quime-pixel-btn quime-pixel-btn-active'
      : amber
        ? 'quime-pixel-btn quime-pixel-btn-amber'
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

export function PixelPanel({
  dark = false,
  className = '',
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { dark?: boolean }) {
  return (
    <div
      className={`${dark ? 'quime-pixel-panel-dark' : 'quime-pixel-panel'} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export function PixelBadge({
  active = false,
  className = '',
  children,
}: {
  active?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold uppercase ${
        active ? 'quime-pixel-slot-active text-emerald-300' : 'quime-pixel-badge'
      } ${className}`}
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      {children}
    </span>
  );
}

/**
 * Ícones pixelados 16×16 nativos para os minigames do Quimê.
 */
export function PixelMinigameIcon({
  gameId,
  className = 'w-[15px] h-[15px]',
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

  return (
    <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="7" y="1" width="2" height="3" fill="#fde68a" />
      <rect x="5" y="4" width="6" height="2" fill="#fcd34d" />
      <rect x="6" y="6" width="4" height="5" fill="#f59e0b" />
      <rect x="4" y="11" width="8" height="3" fill="#d97706" />
    </svg>
  );
}

/**
 * Ícones pixelados 16×16 nativos para Ações Diegéticas em Objetos (`objectAction`).
 */
export function PixelObjectActionIcon({
  action,
  className = 'w-[15px] h-[15px]',
}: {
  action: ObjectActionKind;
  className?: string;
}) {
  if (action === 'wardrobe') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="3" y="2" width="10" height="12" fill="#92400e" />
        <rect x="4" y="3" width="3" height="10" fill="#b45309" />
        <rect x="9" y="3" width="3" height="10" fill="#b45309" />
        <rect x="6" y="7" width="1" height="2" fill="#fde68a" />
        <rect x="9" y="7" width="1" height="2" fill="#fde68a" />
      </svg>
    );
  }
  if (action === 'bed') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="5" width="2" height="8" fill="#78350f" />
        <rect x="12" y="7" width="2" height="6" fill="#78350f" />
        <rect x="4" y="7" width="8" height="4" fill="#c084fc" />
        <rect x="4" y="6" width="3" height="2" fill="#fef3c7" />
      </svg>
    );
  }
  if (action === 'minigame') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="5" width="12" height="6" fill="#34d399" />
        <rect x="4" y="7" width="3" height="1" fill="#090705" />
        <rect x="5" y="6" width="1" height="3" fill="#090705" />
        <rect x="10" y="6" width="1" height="1" fill="#090705" />
        <rect x="12" y="8" width="1" height="1" fill="#090705" />
      </svg>
    );
  }
  if (action === 'seat') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="4" y="3" width="2" height="7" fill="#d97706" />
        <rect x="4" y="9" width="8" height="2" fill="#f59e0b" />
        <rect x="4" y="11" width="2" height="3" fill="#92400e" />
        <rect x="10" y="11" width="2" height="3" fill="#92400e" />
      </svg>
    );
  }
  if (action === 'jukebox') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="5" y="3" width="7" height="2" fill="#38bdf8" />
        <rect x="5" y="5" width="2" height="6" fill="#38bdf8" />
        <rect x="10" y="5" width="2" height="5" fill="#38bdf8" />
        <rect x="3" y="10" width="4" height="3" fill="#7dd3fc" />
        <rect x="8" y="9" width="4" height="3" fill="#7dd3fc" />
      </svg>
    );
  }
  if (action === 'sign') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="3" width="12" height="7" fill="#d97706" />
        <rect x="4" y="5" width="8" height="1" fill="#fef3c7" />
        <rect x="4" y="7" width="6" height="1" fill="#fef3c7" />
        <rect x="7" y="10" width="2" height="4" fill="#78350f" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="3" y="3" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <rect x="5" y="7" width="6" height="2" fill="currentColor" />
    </svg>
  );
}

/**
 * Ícones pixelados 16×16 nativos para os 7 Climas do Quimê.
 */
export function PixelWeatherIcon({
  weather,
  className = 'w-[15px] h-[15px]',
}: {
  weather: WeatherKind;
  className?: string;
}) {
  if (weather === 'clear') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="5" y="5" width="6" height="6" fill="#fbbf24" />
        <rect x="7" y="2" width="2" height="2" fill="#fde68a" />
        <rect x="7" y="12" width="2" height="2" fill="#fde68a" />
        <rect x="2" y="7" width="2" height="2" fill="#fde68a" />
        <rect x="12" y="7" width="2" height="2" fill="#fde68a" />
      </svg>
    );
  }
  if (weather === 'cloudy') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="5" y="5" width="6" height="3" fill="#cbd5e1" />
        <rect x="3" y="7" width="10" height="4" fill="#94a3b8" />
      </svg>
    );
  }
  if (weather === 'rain') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="4" y="3" width="8" height="4" fill="#94a3b8" />
        <rect x="4" y="9" width="2" height="3" fill="#38bdf8" />
        <rect x="8" y="10" width="2" height="3" fill="#38bdf8" />
        <rect x="11" y="8" width="2" height="3" fill="#38bdf8" />
      </svg>
    );
  }
  if (weather === 'storm') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="3" y="3" width="10" height="4" fill="#64748b" />
        <rect x="7" y="7" width="3" height="2" fill="#fde047" />
        <rect x="6" y="9" width="3" height="2" fill="#facc15" />
        <rect x="8" y="11" width="2" height="3" fill="#fde047" />
      </svg>
    );
  }
  if (weather === 'petals') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="3" y="4" width="3" height="2" fill="#f472b6" />
        <rect x="4" y="6" width="2" height="2" fill="#fbcfe8" />
        <rect x="9" y="8" width="3" height="2" fill="#fb7185" />
        <rect x="10" y="10" width="2" height="2" fill="#fecdd3" />
      </svg>
    );
  }
  if (weather === 'fog') {
    return (
      <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="4" width="10" height="2" fill="#cbd5e1" />
        <rect x="4" y="8" width="10" height="2" fill="#94a3b8" />
        <rect x="2" y="12" width="9" height="2" fill="#cbd5e1" />
      </svg>
    );
  }
  // snow
  return (
    <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="4" y="3" width="2" height="2" fill="#f8fafc" />
      <rect x="10" y="5" width="2" height="2" fill="#e2e8f0" />
      <rect x="6" y="8" width="3" height="3" fill="#ffffff" />
      <rect x="3" y="11" width="2" height="2" fill="#e2e8f0" />
      <rect x="11" y="11" width="2" height="2" fill="#f8fafc" />
    </svg>
  );
}
