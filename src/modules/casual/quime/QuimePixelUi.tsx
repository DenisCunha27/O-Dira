import React from 'react';
import { QUIME_PALETTE, QUIME_PIXEL_FONT_STACK } from './quimePixelSystem';

export type PixelTone = 'default' | 'gold' | 'emerald' | 'sky' | 'rose' | 'violet' | 'amber' | 'wood';

const TONE_MAP: Record<
  PixelTone,
  { bg: string; bgAlt: string; border: string; highlight: string; text: string }
> = {
  default: {
    bg: QUIME_PALETTE.uiSurface,
    bgAlt: QUIME_PALETTE.uiSurfaceElevated,
    border: QUIME_PALETTE.uiBorderMid,
    highlight: QUIME_PALETTE.uiBorderLight,
    text: QUIME_PALETTE.uiCream,
  },
  gold: {
    bg: '#3B2814',
    bgAlt: '#523819',
    border: QUIME_PALETTE.uiAmber,
    highlight: QUIME_PALETTE.uiGold,
    text: '#FFF2C2',
  },
  emerald: {
    bg: '#133126',
    bgAlt: '#1B4737',
    border: '#2E8B5B',
    highlight: QUIME_PALETTE.uiEmerald,
    text: '#DDFBE7',
  },
  sky: {
    bg: '#162742',
    bgAlt: '#1F3961',
    border: '#3579A8',
    highlight: QUIME_PALETTE.uiSky,
    text: '#DCF4FF',
  },
  rose: {
    bg: '#3D1523',
    bgAlt: '#591E32',
    border: '#B8334E',
    highlight: QUIME_PALETTE.uiRose,
    text: '#FFE0E6',
  },
  violet: {
    bg: '#26183D',
    bgAlt: '#362259',
    border: '#7246B8',
    highlight: QUIME_PALETTE.uiViolet,
    text: '#EFE3FF',
  },
  amber: {
    bg: '#332014',
    bgAlt: '#4A2E1A',
    border: '#B86425',
    highlight: QUIME_PALETTE.uiAmber,
    text: '#FFEBCD',
  },
  wood: {
    bg: QUIME_PALETTE.dirt[0],
    bgAlt: QUIME_PALETTE.dirt[1],
    border: QUIME_PALETTE.dirt[2],
    highlight: QUIME_PALETTE.dirt[3],
    text: QUIME_PALETTE.uiCream,
  },
};

export interface PixelPanelProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: PixelTone;
  elevated?: boolean;
  noPadding?: boolean;
}

/**
 * Painel 9-slice com bordas escalonadas pixeladas (sem border-radius moderno nem blur).
 */
export const PixelPanel: React.FC<PixelPanelProps> = ({
  tone = 'default',
  elevated = false,
  noPadding = false,
  className = '',
  style,
  children,
  ...rest
}) => {
  const pal = TONE_MAP[tone];
  return (
    <div
      className={`quime-pixel-ui quime-pixel-panel ${noPadding ? '' : 'p-3 sm:p-4'} ${className}`}
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: elevated ? pal.bgAlt : pal.bg,
        color: pal.text,
        borderColor: pal.border,
        boxShadow: `inset 2px 2px 0 ${pal.highlight}26, inset -2px -2px 0 ${QUIME_PALETTE.inkDeep}, 4px 4px 0 ${QUIME_PALETTE.inkDeep}`,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
};

export interface PixelButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: PixelTone;
  active?: boolean;
  size?: 'xs' | 'sm' | 'md';
}

export const PixelButton: React.FC<PixelButtonProps> = ({
  tone = 'default',
  active = false,
  size = 'sm',
  className = '',
  style,
  disabled,
  children,
  ...rest
}) => {
  const pal = TONE_MAP[active ? (tone === 'default' ? 'gold' : tone) : tone];
  const sizeClass =
    size === 'xs'
      ? 'px-2 py-1 text-[10px] gap-1'
      : size === 'md'
        ? 'px-4 py-2 text-xs gap-2'
        : 'px-3 py-1.5 text-[11px] gap-1.5';

  return (
    <button
      type="button"
      disabled={disabled}
      className={`quime-pixel-ui quime-pixel-btn inline-flex items-center justify-center font-bold uppercase tracking-wider select-none ${sizeClass} ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: active ? pal.border : pal.bgAlt,
        color: active ? QUIME_PALETTE.inkDeep : pal.text,
        borderColor: active ? pal.highlight : pal.border,
        boxShadow: active
          ? `inset 2px 2px 0 ${pal.highlight}, 2px 2px 0 ${QUIME_PALETTE.inkDeep}`
          : `inset 2px 2px 0 ${pal.highlight}35, inset -2px -2px 0 ${QUIME_PALETTE.inkDeep}, 3px 3px 0 ${QUIME_PALETTE.inkDeep}`,
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  );
};

export interface PixelBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: PixelTone;
}

export const PixelBadge: React.FC<PixelBadgeProps> = ({
  tone = 'default',
  className = '',
  style,
  children,
  ...rest
}) => {
  const pal = TONE_MAP[tone];
  return (
    <span
      className={`quime-pixel-ui inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border-2 rounded-none ${className}`}
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: pal.bg,
        borderColor: pal.border,
        color: pal.highlight,
        boxShadow: `2px 2px 0 ${QUIME_PALETTE.inkDeep}`,
        ...style,
      }}
      {...rest}
    >
      {children}
    </span>
  );
};

export interface PixelProgressBarProps {
  value: number;
  max?: number;
  tone?: 'emerald' | 'gold' | 'rose' | 'sky' | 'violet';
  segments?: number;
  height?: number;
  className?: string;
}

export const PixelProgressBar: React.FC<PixelProgressBarProps> = ({
  value,
  max = 100,
  tone = 'emerald',
  segments = 12,
  height = 10,
  className = '',
}) => {
  const ratio = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const fill =
    tone === 'rose'
      ? QUIME_PALETTE.uiRose
      : tone === 'gold'
        ? QUIME_PALETTE.uiGold
        : tone === 'sky'
          ? QUIME_PALETTE.uiSky
          : tone === 'violet'
            ? QUIME_PALETTE.uiViolet
            : QUIME_PALETTE.uiEmerald;
  const activeSegments = Math.round(ratio * segments);

  return (
    <div
      className={`quime-pixel-ui w-full flex gap-[2px] p-[2px] border-2 rounded-none ${className}`}
      style={{
        height,
        backgroundColor: QUIME_PALETTE.inkDeep,
        borderColor: QUIME_PALETTE.uiBorderMid,
      }}
    >
      {Array.from({ length: segments }, (_, i) => (
        <div
          key={i}
          className="flex-1 h-full"
          style={{
            backgroundColor: i < activeSegments ? fill : QUIME_PALETTE.uiBg,
          }}
        />
      ))}
    </div>
  );
};

export interface PixelModalProps {
  open?: boolean;
  onClose?: () => void;
  title: string;
  subtitle?: string;
  tone?: PixelTone;
  maxWidthClass?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export const PixelModal: React.FC<PixelModalProps> = ({
  open = true,
  onClose,
  title,
  subtitle,
  tone = 'default',
  maxWidthClass = 'max-w-3xl',
  headerRight,
  children,
}) => {
  if (!open) return null;
  const pal = TONE_MAP[tone];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="quime-pixel-ui fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      style={{ backgroundColor: 'rgba(18, 15, 32, 0.86)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[92vh] flex flex-col border-[3px] rounded-none overflow-hidden`}
        style={{
          fontFamily: QUIME_PIXEL_FONT_STACK,
          backgroundColor: pal.bg,
          borderColor: pal.highlight,
          color: pal.text,
          boxShadow: `0 0 0 3px ${QUIME_PALETTE.inkDeep}, 8px 8px 0 ${QUIME_PALETTE.inkDeep}`,
        }}
      >
        <div
          className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-b-[3px]"
          style={{
            backgroundColor: pal.bgAlt,
            borderColor: pal.border,
          }}
        >
          <div className="min-w-0">
            <h2
              className="text-xs sm:text-sm font-bold uppercase tracking-wider truncate"
              style={{ color: pal.highlight }}
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-[10px] truncate mt-0.5" style={{ color: QUIME_PALETTE.uiMuted }}>
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerRight}
            {onClose && (
              <PixelButton tone="rose" size="xs" onClick={onClose} aria-label="Fechar janela">
                X
              </PixelButton>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto quime-pixel-scroll">{children}</div>
      </div>
    </div>
  );
};
