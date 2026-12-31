import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  MessageCircle,
  Moon,
  Sun,
  Sunset,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AccessibleTooltip } from '../../shared/ui';
import { DialogueBox } from './components/DialogueBox';
import { VILA_QUIME_MAP } from './data/vilaQuimeMap';
import { QuimeCanvas } from './QuimeCanvas';
import type {
  ActiveDialogueState,
  MapPortal,
  QuimeHudState,
  TimeOfDay,
  ZoomLevel,
} from './types';

const TIME_ORDER: ReadonlyArray<TimeOfDay> = ['manha', 'tarde', 'noite'];

const TIME_META: Record<TimeOfDay, { label: string }> = {
  manha: { label: 'Manhã' },
  tarde: { label: 'Fim de tarde' },
  noite: { label: 'Noite' },
};

function TimeIcon({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  if (timeOfDay === 'tarde') {
    return <Sunset className="w-[15px] h-[15px]" strokeWidth={1.75} />;
  }
  if (timeOfDay === 'noite') {
    return <Moon className="w-[15px] h-[15px]" strokeWidth={1.75} />;
  }
  return <Sun className="w-[15px] h-[15px]" strokeWidth={1.75} />;
}

export interface QuimeModuleViewProps {
  workspaceName?: string;
}

export function QuimeModuleView(_props: QuimeModuleViewProps) {
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('manha');
  const [showDebugHitboxes, setShowDebugHitboxes] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [interactSignal, setInteractSignal] = useState(0);
  const [fading, setFading] = useState(false);
  const [dialogue, setDialogue] = useState<ActiveDialogueState | null>(null);
  const [virtualDir, setVirtualDir] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [hud, setHud] = useState<QuimeHudState>({
    mapId: VILA_QUIME_MAP.id,
    mapName: VILA_QUIME_MAP.name,
    zoom: 1,
    timeOfDay: 'manha',
    playerTileX: Math.floor(VILA_QUIME_MAP.playerSpawn.tx),
    playerTileY: Math.floor(VILA_QUIME_MAP.playerSpawn.ty),
    fps: 60,
    showDebugHitboxes: false,
    prompt: null,
  });

  const handleCycleTime = useCallback(() => {
    setTimeOfDay((prev) => {
      const idx = TIME_ORDER.indexOf(prev);
      return TIME_ORDER[(idx + 1) % TIME_ORDER.length];
    });
  }, []);

  const handleToggleZoom = useCallback(() => {
    setZoom((prev) => (prev === 1 ? 2 : 1));
  }, []);

  const handleRecenter = useCallback(() => {
    setRecenterSignal((n) => n + 1);
  }, []);

  const handleToggleHitboxes = useCallback(() => {
    setShowDebugHitboxes((v) => !v);
  }, []);

  const handleAdvanceDialogue = useCallback(() => {
    setDialogue((prev) => {
      if (!prev) return null;
      if (prev.index + 1 >= prev.lines.length) return null;
      return { ...prev, index: prev.index + 1 };
    });
  }, []);

  const handlePortalTransition = useCallback(
    (_portal: MapPortal, applySwap: () => Promise<void>) => {
      setDialogue(null);
      setFading(true);
      window.setTimeout(() => {
        void applySwap().finally(() => {
          window.setTimeout(() => setFading(false), 120);
        });
      }, 180);
    },
    []
  );

  // Teclado para avançar/fechar diálogo aberto
  useEffect(() => {
    if (!dialogue) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        setDialogue(null);
      } else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        e.preventDefault();
        handleAdvanceDialogue();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialogue, handleAdvanceDialogue]);

  const iconBtnCls =
    'w-8 h-8 max-md:w-9 max-md:h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/85 hover:bg-[var(--hover-tint)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] backdrop-blur-md transition-[transform,background-color,color] active:scale-[0.95] cursor-pointer shrink-0';

  const padBtnCls =
    'w-9 h-9 inline-flex items-center justify-center rounded-xl border border-white/15 bg-black/45 text-white/90 active:bg-emerald-500/35 active:scale-[0.94] backdrop-blur-md touch-none';

  return (
    <section
      className="relative w-full h-full overflow-hidden flex flex-col bg-[#182419]"
      aria-label="Módulo Quimê"
      data-testid="quime-module"
    >
      <div className="relative flex-1 min-h-0">
        <QuimeCanvas
          initialMap={VILA_QUIME_MAP}
          playerCharacterPath="/assets/quime/characters/Actor1.png"
          playerCharacterIndex={0}
          zoom={zoom}
          timeOfDay={timeOfDay}
          showDebugHitboxes={showDebugHitboxes}
          dialogueOpen={Boolean(dialogue)}
          recenterSignal={recenterSignal}
          interactSignal={interactSignal}
          virtualDir={virtualDir}
          onHudUpdate={setHud}
          onOpenDialogue={setDialogue}
          onPortalTransition={handlePortalTransition}
        />

        {/* Smooth fade overlay for Exterior <-> Interior transitions */}
        <div
          className={`pointer-events-none absolute inset-0 z-40 bg-black transition-opacity duration-200 ${
            fading ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden="true"
        />

        {/* Compact top-left map tag + coords (tabular-nums) */}
        <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-center gap-2 px-2.5 h-8 rounded-lg border border-white/15 bg-black/45 backdrop-blur-md text-xs text-white/90">
          <span className="font-semibold tracking-tight">{hud.mapName}</span>
          <span
            className="text-[11px] text-white/65"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {hud.playerTileX},{hud.playerTileY}
          </span>
        </div>

        {/* Minimal icon-only toolbar */}
        <div
          className="absolute top-3 right-3 z-20 flex items-center gap-1.5"
          role="toolbar"
          aria-label="Controles de Quimê"
        >
          <AccessibleTooltip content={`Horário: ${TIME_META[timeOfDay].label}`} side="bottom">
            <button
              type="button"
              onClick={handleCycleTime}
              aria-label={`Alternar horário (atual: ${TIME_META[timeOfDay].label})`}
              data-testid="quime-time-toggle"
              className={iconBtnCls}
            >
              <TimeIcon timeOfDay={timeOfDay} />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content={zoom === 1 ? 'Zoom 2x' : 'Zoom 1x'} side="bottom">
            <button
              type="button"
              onClick={handleToggleZoom}
              aria-label={zoom === 1 ? 'Aumentar zoom para 2x' : 'Reduzir zoom para 1x'}
              data-testid="quime-zoom-toggle"
              className={iconBtnCls}
            >
              {zoom === 1 ? (
                <ZoomIn className="w-[15px] h-[15px]" strokeWidth={1.75} />
              ) : (
                <ZoomOut className="w-[15px] h-[15px]" strokeWidth={1.75} />
              )}
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Centralizar câmera" side="bottom">
            <button
              type="button"
              onClick={handleRecenter}
              aria-label="Centralizar câmera no personagem"
              className={iconBtnCls}
            >
              <Crosshair className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip
            content={showDebugHitboxes ? 'Ocultar colisões' : 'Ver colisões'}
            side="bottom"
          >
            <button
              type="button"
              onClick={handleToggleHitboxes}
              aria-label={showDebugHitboxes ? 'Ocultar colisões' : 'Exibir colisões'}
              className={iconBtnCls}
            >
              {showDebugHitboxes ? (
                <EyeOff className="w-[15px] h-[15px]" strokeWidth={1.75} />
              ) : (
                <Eye className="w-[15px] h-[15px]" strokeWidth={1.75} />
              )}
            </button>
          </AccessibleTooltip>
        </div>

        {/* Context-sensitive interaction pill (desktop + mobile) */}
        {!dialogue && hud.prompt && (
          <button
            type="button"
            onClick={() => setInteractSignal((n) => n + 1)}
            aria-label={hud.prompt.label}
            data-testid="quime-interact-btn"
            className="absolute bottom-14 md:bottom-4 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 px-3 h-8 rounded-full border border-emerald-300/35 bg-[#121c15]/88 hover:bg-[#19281d] text-xs font-medium text-emerald-100 backdrop-blur-md shadow-lg transition-[transform,background-color] active:scale-[0.96] cursor-pointer"
          >
            <span className="px-1.5 py-0.5 rounded bg-emerald-400/20 text-[10px] font-bold text-emerald-200">
              E
            </span>
            <span>{hud.prompt.label}</span>
          </button>
        )}

        {/* Active cozy dialogue box with real RPG Maker MZ faceset */}
        {dialogue && (
          <DialogueBox dialogue={dialogue} onAdvance={handleAdvanceDialogue} />
        )}

        {/* Compact touch D-pad & interact button (mobile only) */}
        {!dialogue && (
          <>
            <div
              className="md:hidden absolute bottom-3 left-3 z-20 grid grid-cols-3 gap-1"
              aria-label="Controles direcionais"
            >
              <div />
              <button
                type="button"
                aria-label="Mover para cima"
                className={padBtnCls}
                onPointerDown={() => setVirtualDir({ dx: 0, dy: -1 })}
                onPointerUp={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerCancel={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerLeave={() => setVirtualDir({ dx: 0, dy: 0 })}
              >
                <ChevronUp className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </button>
              <div />
              <button
                type="button"
                aria-label="Mover para a esquerda"
                className={padBtnCls}
                onPointerDown={() => setVirtualDir({ dx: -1, dy: 0 })}
                onPointerUp={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerCancel={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerLeave={() => setVirtualDir({ dx: 0, dy: 0 })}
              >
                <ChevronLeft className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                aria-label="Mover para baixo"
                className={padBtnCls}
                onPointerDown={() => setVirtualDir({ dx: 0, dy: 1 })}
                onPointerUp={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerCancel={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerLeave={() => setVirtualDir({ dx: 0, dy: 0 })}
              >
                <ChevronDown className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                aria-label="Mover para a direita"
                className={padBtnCls}
                onPointerDown={() => setVirtualDir({ dx: 1, dy: 0 })}
                onPointerUp={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerCancel={() => setVirtualDir({ dx: 0, dy: 0 })}
                onPointerLeave={() => setVirtualDir({ dx: 0, dy: 0 })}
              >
                <ChevronRight className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </button>
            </div>

            {hud.prompt && (
              <button
                type="button"
                aria-label={hud.prompt.label}
                onClick={() => setInteractSignal((n) => n + 1)}
                className="md:hidden absolute bottom-6 right-4 z-20 w-11 h-11 inline-flex items-center justify-center rounded-full border border-emerald-300/40 bg-emerald-500/25 text-emerald-100 backdrop-blur-md active:scale-[0.94]"
              >
                <MessageCircle className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </button>
            )}
          </>
        )}

        {/* Subtle bottom-left status badge (desktop) */}
        <div
          className="pointer-events-none hidden md:flex absolute bottom-3 left-3 z-20 px-2 h-6 rounded-md border border-white/10 bg-black/40 backdrop-blur-sm items-center text-[10px] font-medium text-white/75 tracking-wide"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          WASD / Setas · E interagir · {zoom}x · {hud.fps} FPS
        </div>
      </div>
    </section>
  );
}

export default QuimeModuleView;
