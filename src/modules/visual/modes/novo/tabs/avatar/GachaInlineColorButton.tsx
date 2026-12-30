import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AccessibleTooltip, ChromaticTrianglePicker } from '../../../../../../shared/ui';

export interface GachaInlineColorButtonProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel: string;
  tooltip?: string;
  size?: 'sm' | 'md';
}

export function GachaInlineColorButton({
  value,
  onChange,
  ariaLabel,
  tooltip,
  size = 'sm',
}: GachaInlineColorButtonProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const safeHex = /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : '#64748B';

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const dim = size === 'md' ? 'w-6 h-6' : 'w-5 h-5';

  return (
    <div ref={wrapRef} className="relative inline-flex items-center shrink-0">
      <AccessibleTooltip content={tooltip ?? ariaLabel} side="top">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={ariaLabel}
          aria-expanded={open}
          className={`${dim} rounded-full border border-[var(--cg-border)] cursor-pointer transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]`}
          style={{ backgroundColor: safeHex }}
        />
      </AccessibleTooltip>

      {open ? (
        <div
          className="absolute right-0 top-7 z-40 w-[236px] rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-2.5 shadow-2xl space-y-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono tabular-nums text-[var(--cg-ink)]">
              {safeHex}
            </span>
            <AccessibleTooltip content="Fechar seletor de cor" side="top">
              <button
                type="button"
                aria-label="Fechar seletor de cor"
                onClick={() => setOpen(false)}
                className="w-6 h-6 inline-flex items-center justify-center rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          </div>
          <div className="flex justify-center">
            <ChromaticTrianglePicker
              color={safeHex}
              onChange={(hex) => onChange(hex.toUpperCase())}
              size={172}
              compact
              hideNativePicker
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
