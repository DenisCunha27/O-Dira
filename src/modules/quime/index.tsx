import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Sparkles,
  Sun,
  Sunset,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { VaultNote } from '../../core/types/vault';
import { AccessibleTooltip } from '../../shared/ui';
import { DialogueBox, type DialogueBoxHandle } from './components/DialogueBox';
import { VILA_QUIME_MAP } from './data/vilaQuimeMap';
import { QuimeCanvas } from './QuimeCanvas';
import type {
  ActiveDialogueState,
  LiteraryCharacterSummary,
  MapPortal,
  NpcEmoteKind,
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

const PILOT_NPC_SLOTS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'npc-mira', label: 'Mira (Pracinha)' },
  { id: 'npc-bento', label: 'Bento (Feirinha)' },
  { id: 'npc-lina', label: 'Lina (Cabana)' },
];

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
  /** Somente leitura: fichas de personagem já salvas no módulo Literário. */
  characterNotes?: VaultNote[];
}

export function QuimeModuleView({ characterNotes = [] }: QuimeModuleViewProps) {
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('manha');
  const [showDebugHitboxes, setShowDebugHitboxes] = useState(false);
  const [gemmaEnabled, setGemmaEnabled] = useState(false);
  const [npcPanelOpen, setNpcPanelOpen] = useState(false);
  const [npcAssignments, setNpcAssignments] = useState<Record<string, string>>({});
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [interactSignal, setInteractSignal] = useState(0);
  const [fading, setFading] = useState(false);
  const [dialogue, setDialogue] = useState<ActiveDialogueState | null>(null);
  const [emoteTrigger, setEmoteTrigger] = useState<{ npcId: string; kind: NpcEmoteKind; seq: number } | null>(null);
  const [virtualDir, setVirtualDir] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const dialogueBoxRef = useRef<DialogueBoxHandle | null>(null);
  const emoteSeqRef = useRef(0);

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

  const literaryCharacters = useMemo<LiteraryCharacterSummary[]>(
    () =>
      characterNotes.map((note) => ({
        id: note.id,
        name: note.title || 'Sem nome',
        summary: note.summary || '',
        avatarUrl: note.coverImage,
      })),
    [characterNotes]
  );

  const characterLinks = useMemo<Record<string, LiteraryCharacterSummary | undefined>>(() => {
    const byId = new Map(literaryCharacters.map((c) => [c.id, c]));
    const mapped: Record<string, LiteraryCharacterSummary | undefined> = {};
    for (const slot of PILOT_NPC_SLOTS) {
      const charId = npcAssignments[slot.id];
      if (charId) mapped[slot.id] = byId.get(charId);
    }
    return mapped;
  }, [literaryCharacters, npcAssignments]);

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
      const nextIndex = prev.index + 1;
      if (nextIndex >= prev.lines.length) return null;
      const nextEmote = prev.lines[nextIndex]?.emote;
      if (nextEmote && prev.npcId) {
        emoteSeqRef.current += 1;
        setEmoteTrigger({ npcId: prev.npcId, kind: nextEmote, seq: emoteSeqRef.current });
      }
      return { ...prev, index: nextIndex };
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

  useEffect(() => {
    if (!dialogue && !npcPanelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (dialogue) setDialogue(null);
        else setNpcPanelOpen(false);
        return;
      }
      if (dialogue && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE')) {
        e.preventDefault();
        const shouldAdvance = dialogueBoxRef.current?.completeOrShouldAdvance() ?? true;
        if (shouldAdvance) handleAdvanceDialogue();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialogue, npcPanelOpen, handleAdvanceDialogue]);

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
          gemmaEnabled={gemmaEnabled}
          characterLinks={characterLinks}
          emoteTrigger={emoteTrigger}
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

        {/* Compact top-left map tag + coords */}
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

          <AccessibleTooltip content="Vincular fichas Literárias" side="bottom">
            <button
              type="button"
              onClick={() => setNpcPanelOpen((v) => !v)}
              aria-label="Vincular fichas de personagem do Literário aos NPCs"
              data-testid="quime-npcs-toggle"
              className={`${iconBtnCls} ${npcPanelOpen ? 'text-emerald-300 border-emerald-400/40' : ''}`}
            >
              <Users className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip
            content={gemmaEnabled ? 'Gemma local ativo (fallback fixo)' : 'Ativar falas via Gemma local'}
            side="bottom"
          >
            <button
              type="button"
              onClick={() => setGemmaEnabled((v) => !v)}
              aria-label={gemmaEnabled ? 'Desativar falas via Gemma local' : 'Ativar falas via Gemma local'}
              data-testid="quime-gemma-toggle"
              className={`${iconBtnCls} ${gemmaEnabled ? 'text-emerald-300 border-emerald-400/45 bg-emerald-500/15' : ''}`}
            >
              <Sparkles className="w-[15px] h-[15px]" strokeWidth={1.75} />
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

        {/* Compact read-only Literary character binding popover */}
        {npcPanelOpen && (
          <div
            className="absolute top-13 right-3 z-30 w-[264px] p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/95 backdrop-blur-md shadow-[var(--shadow-elevated)] text-xs"
            role="dialog"
            aria-label="Vínculo de NPCs com o Literário"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-[var(--text-primary)]">NPCs da Vila</span>
              <AccessibleTooltip content="Fechar" side="left">
                <button
                  type="button"
                  onClick={() => setNpcPanelOpen(false)}
                  aria-label="Fechar painel de NPCs"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                >
                  <X className="w-[15px] h-[15px]" strokeWidth={1.75} />
                </button>
              </AccessibleTooltip>
            </div>

            {literaryCharacters.length === 0 ? (
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                Nenhuma ficha no Literário. Usando NPCs locais padrão.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {PILOT_NPC_SLOTS.map((slot) => (
                  <label key={slot.id} className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--text-secondary)]">{slot.label}</span>
                    <select
                      value={npcAssignments[slot.id] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNpcAssignments((prev) => ({ ...prev, [slot.id]: val }));
                      }}
                      className="h-8 px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-emerald-400"
                    >
                      <option value="">Padrão local</option>
                      {literaryCharacters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Context-sensitive interaction pill */}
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

        {/* Active cozy dialogue box with typewriter & real RPG Maker MZ facesets */}
        {dialogue && (
          <DialogueBox
            ref={dialogueBoxRef}
            dialogue={dialogue}
            onAdvance={handleAdvanceDialogue}
          />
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
