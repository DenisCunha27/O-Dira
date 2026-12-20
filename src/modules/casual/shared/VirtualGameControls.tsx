import { useCallback, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Gamepad2,
} from 'lucide-react';
import { AccessibleTooltip } from '../../../shared/ui';
import { QUIME_PALETTE, QUIME_PIXEL_FONT_STACK } from '../quime/quimePixelSystem';

export type VirtualControlLayout = 'dpad' | 'dpad_action' | 'jump' | 'dual' | 'rhythm';

export interface VirtualGameControlsProps {
  layout: VirtualControlLayout;
}

function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

function dispatchKey(type: 'keydown' | 'keyup', key: string, code: string) {
  window.dispatchEvent(
    new KeyboardEvent(type, {
      key,
      code,
      bubbles: true,
      cancelable: true,
    })
  );
}

interface TouchKeyButtonProps {
  label: string;
  keyName: string;
  code: string;
  className?: string;
  children: React.ReactNode;
}

function TouchKeyButton({
  label,
  keyName,
  code,
  className = '',
  children,
}: TouchKeyButtonProps) {
  const press = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      dispatchKey('keydown', keyName, code);
    },
    [keyName, code]
  );

  const release = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      dispatchKey('keyup', keyName, code);
    },
    [keyName, code]
  );

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      className={`quime-pixel-ui quime-pixel-btn select-none touch-none flex items-center justify-center rounded-none border-2 active:translate-y-[1px] ${className}`}
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiSurfaceElevated,
        borderColor: QUIME_PALETTE.uiBorderMid,
        color: QUIME_PALETTE.uiCream,
        boxShadow: `inset 2px 2px 0 ${QUIME_PALETTE.uiBorderLight}30, 2px 2px 0 ${QUIME_PALETTE.inkDeep}`,
      }}
    >
      {children}
    </button>
  );
}

/**
 * On-screen tactile virtual controls for keyboard-driven Casual games.
 * Auto-enables on touch devices and provides a compact toggle button on all viewports.
 */
export function VirtualGameControls({ layout }: VirtualGameControlsProps) {
  const [visible, setVisible] = useState<boolean>(() => isTouchDevice());

  return (
    <div
      className="quime-pixel-ui shrink-0 border-t-2 px-3 py-1.5 select-none"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiBg,
        borderColor: QUIME_PALETTE.uiBorderMid,
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--cg-ink-muted)]">
          Controles Touch
        </span>
        <AccessibleTooltip
          content={visible ? 'Ocultar controles virtuais' : 'Mostrar controles virtuais'}
          side="top"
        >
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border transition-colors ${
              visible
                ? 'border-[var(--cg-accent)]/50 bg-[var(--cg-accent)]/15 text-[var(--cg-accent-text)]'
                : 'border-[var(--cg-border)] bg-white/[0.03] text-[var(--cg-ink-muted)] hover:text-white'
            }`}
          >
            <Gamepad2 className="w-3 h-3" />
            <span>{visible ? 'Ocultar' : 'Controles Touch'}</span>
          </button>
        </AccessibleTooltip>
      </div>

      {visible && (
        <div className="mt-1.5 pb-0.5 flex items-center justify-between gap-2 sm:gap-3 max-w-xl mx-auto">
          {layout === 'rhythm' && (
            <div className="w-full grid grid-cols-4 gap-1.5 sm:gap-2">
              <TouchKeyButton label="Esquerda" keyName="ArrowLeft" code="ArrowLeft" className="h-10 sm:h-14">
                <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6 text-rose-400" />
              </TouchKeyButton>
              <TouchKeyButton label="Baixo" keyName="ArrowDown" code="ArrowDown" className="h-10 sm:h-14">
                <ArrowDown className="w-5 h-5 sm:w-6 sm:h-6 text-sky-400" />
              </TouchKeyButton>
              <TouchKeyButton label="Cima" keyName="ArrowUp" code="ArrowUp" className="h-10 sm:h-14">
                <ArrowUp className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-400" />
              </TouchKeyButton>
              <TouchKeyButton label="Direita" keyName="ArrowRight" code="ArrowRight" className="h-10 sm:h-14">
                <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400" />
              </TouchKeyButton>
            </div>
          )}

          {layout === 'jump' && (
            <div className="w-full grid grid-cols-2 gap-2 sm:gap-3">
              <TouchKeyButton label="Abaixar" keyName="ArrowDown" code="ArrowDown" className="h-10 sm:h-14 gap-1.5 text-xs font-semibold">
                <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>Abaixar</span>
              </TouchKeyButton>
              <TouchKeyButton label="Pular" keyName=" " code="Space" className="h-10 sm:h-14 gap-1.5 text-xs font-semibold">
                <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>Pular</span>
              </TouchKeyButton>
            </div>
          )}

          {layout === 'dual' && (
            <>
              <div className="flex flex-col items-center gap-0.5 sm:gap-1">
                <span className="text-[9px] text-sky-400 font-semibold">Água (WASD)</span>
                <TouchKeyButton label="Água Pular" keyName="w" code="KeyW" className="w-10 h-9 sm:w-11 sm:h-10">
                  <ArrowUp className="w-4 h-4" />
                </TouchKeyButton>
                <div className="flex gap-1">
                  <TouchKeyButton label="Água Esquerda" keyName="a" code="KeyA" className="w-10 h-9 sm:w-11 sm:h-10">
                    <ArrowLeft className="w-4 h-4" />
                  </TouchKeyButton>
                  <TouchKeyButton label="Água Direita" keyName="d" code="KeyD" className="w-10 h-9 sm:w-11 sm:h-10">
                    <ArrowRight className="w-4 h-4" />
                  </TouchKeyButton>
                </div>
              </div>
              <div className="flex flex-col items-center gap-0.5 sm:gap-1">
                <span className="text-[9px] text-orange-400 font-semibold">Fogo (Setas)</span>
                <TouchKeyButton label="Fogo Pular" keyName="ArrowUp" code="ArrowUp" className="w-10 h-9 sm:w-11 sm:h-10">
                  <ArrowUp className="w-4 h-4" />
                </TouchKeyButton>
                <div className="flex gap-1">
                  <TouchKeyButton label="Fogo Esquerda" keyName="ArrowLeft" code="ArrowLeft" className="w-10 h-9 sm:w-11 sm:h-10">
                    <ArrowLeft className="w-4 h-4" />
                  </TouchKeyButton>
                  <TouchKeyButton label="Fogo Direita" keyName="ArrowRight" code="ArrowRight" className="w-10 h-9 sm:w-11 sm:h-10">
                    <ArrowRight className="w-4 h-4" />
                  </TouchKeyButton>
                </div>
              </div>
            </>
          )}

          {(layout === 'dpad' || layout === 'dpad_action') && (
            <>
              <div className="grid grid-cols-3 gap-1 w-36">
                <div />
                <TouchKeyButton label="Cima" keyName="ArrowUp" code="ArrowUp" className="h-11">
                  <ArrowUp className="w-5 h-5" />
                </TouchKeyButton>
                <div />
                <TouchKeyButton label="Esquerda" keyName="ArrowLeft" code="ArrowLeft" className="h-11">
                  <ArrowLeft className="w-5 h-5" />
                </TouchKeyButton>
                <TouchKeyButton label="Baixo" keyName="ArrowDown" code="ArrowDown" className="h-11">
                  <ArrowDown className="w-5 h-5" />
                </TouchKeyButton>
                <TouchKeyButton label="Direita" keyName="ArrowRight" code="ArrowRight" className="h-11">
                  <ArrowRight className="w-5 h-5" />
                </TouchKeyButton>
              </div>

              {layout === 'dpad_action' && (
                <div className="flex items-center gap-2">
                  <TouchKeyButton
                    label="Ação / Pular"
                    keyName=" "
                    code="Space"
                    className="w-14 h-14 rounded-none text-xs font-bold"
                  >
                    A
                  </TouchKeyButton>
                  <TouchKeyButton
                    label="Confirmar"
                    keyName="Enter"
                    code="Enter"
                    className="w-12 h-12 rounded-none text-xs font-bold"
                  >
                    B
                  </TouchKeyButton>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
