import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Battery,
  Building2,
  Camera,
  Dices,
  DoorClosed,
  Eye,
  Gamepad2,
  Lightbulb,
  Music,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  ALL_ANIMATRONIC_IDS,
  ANIMATRONIC_ROSTER,
  buildRoomsFromCustomPizzeria,
  calculatePizzeriaStats,
  computeAiTotal,
  computePowerUsageBars,
  computeUcnPointValue,
  createDefaultCustomPizzeria,
  createInitialFnafState,
  createZeroAiLevels,
  FNAF_NIGHT_PRESETS,
  FNAF_UCN_ROOMS,
  formatFnafHour,
  loadFnafProgression,
  normalizeAiLevels,
  PIZZERIA_THEMES,
  recordFnafNightCompletion,
  stepFnafShift,
  windMusicBox,
  type AnimatronicId,
  type CustomPizzeriaConfig,
  type FnafAiLevels,
  type FnafProgressionState,
  type FnafRoomId,
  type FnafRoomMeta,
  type FnafShiftState,
  type FnafSoundCue,
} from '../../../../shared/utils/fnafLogic';
import { FnafAnimatronicPortrait, FnafCameraFeedScene } from './FnafAnimatronicArt';
import { FnafPizzeriaBuilder } from './FnafPizzeriaBuilder';
import { AccessibleTooltip } from '../../../../shared/ui';
import { QUIME_PALETTE, QUIME_PIXEL_FONT_STACK, parseHexColor, setupCrispContext } from '../../quime/quimePixelSystem';
import { PixelBadge, PixelButton, PixelPanel, PixelProgressBar } from '../../quime/QuimePixelUi';

const CUSTOM_PIZZERIA_STORAGE_KEY = 'odira_fnaf_custom_pizzeria_v1';
const UCN_BEST_POINTS_STORAGE_KEY = 'odira_fnaf_ucn_best_points_v1';
const ATARI_LORE_FRAGMENTS = [
  'REGISTRO #1987: "As câmeras da cozinha nunca falharam... alguém desligou o vídeo de propósito."',
  'REGISTRO #1993: "A caixa de música não acalma a Marionete — ela lembra quem a construiu."',
  'REGISTRO #2026: "Cinco chaves douradas escondidas sob o palco principal. Nunca abra o alçapão às 3 AM."',
];

function AtariLoreMinigame({ onClose }: { onClose: () => void }) {
  const [player, setPlayer] = useState({ x: 1, y: 4 });
  const [shadow, setShadow] = useState({ x: 10, y: 4, dir: -1 });
  const [orbs, setOrbs] = useState<Array<{ x: number; y: number; collected: boolean }>>([
    { x: 4, y: 1, collected: false },
    { x: 8, y: 6, collected: false },
    { x: 11, y: 2, collected: false },
  ]);
  const [loreText, setLoreText] = useState<string | null>(null);
  const [caught, setCaught] = useState(false);

  const movePlayer = useCallback(
    (dx: number, dy: number) => {
      if (caught) return;
      setPlayer((prev) => {
        const nx = Math.max(0, Math.min(12, prev.x + dx));
        const ny = Math.max(0, Math.min(7, prev.y + dy));
        setOrbs((curOrbs) =>
          curOrbs.map((o, i) => {
            if (!o.collected && o.x === nx && o.y === ny) {
              setLoreText(ATARI_LORE_FRAGMENTS[i % ATARI_LORE_FRAGMENTS.length]);
              return { ...o, collected: true };
            }
            return o;
          })
        );
        return { x: nx, y: ny };
      });
    },
    [caught]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); movePlayer(0, -1); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); movePlayer(0, 1); }
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); movePlayer(-1, 0); }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); movePlayer(1, 0); }
      else if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [movePlayer, onClose]);

  useEffect(() => {
    if (caught) return;
    const t = window.setInterval(() => {
      setShadow((s) => {
        const nx = s.x + s.dir;
        const nextDir = nx <= 2 || nx >= 11 ? -s.dir : s.dir;
        return { x: Math.max(1, Math.min(11, nx)), y: s.y, dir: nextDir };
      });
    }, 420);
    return () => window.clearInterval(t);
  }, [caught]);

  useEffect(() => {
    if (player.x === shadow.x && player.y === shadow.y) {
      setCaught(true);
    }
  }, [player, shadow]);

  const collectedCount = orbs.filter((o) => o.collected).length;

  return (
    <div className="quime-pixel-ui quime-pixel-shell fixed inset-0 z-[70] flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(18, 15, 36, 0.92)', fontFamily: QUIME_PIXEL_FONT_STACK }}>
      <PixelPanel tone="violet" elevated className="w-full max-w-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold tracking-wider uppercase" style={{ color: QUIME_PALETTE.uiViolet }}>
            MINIGAME 8-BITS · FRAGMENTOS ({collectedCount}/3)
          </div>
          <PixelButton tone="rose" size="xs" onClick={onClose} aria-label="Fechar minigame">
            <X className="w-3.5 h-3.5" />
          </PixelButton>
        </div>

        <div
          className="grid gap-0.5 p-2 border-2"
          style={{
            backgroundColor: QUIME_PALETTE.inkDeep,
            borderColor: QUIME_PALETTE.uiViolet,
            gridTemplateColumns: 'repeat(13, minmax(0, 1fr))',
            imageRendering: 'pixelated',
          }}
        >
          {Array.from({ length: 8 * 13 }, (_, idx) => {
            const r = Math.floor(idx / 13);
            const c = idx % 13;
            const isPlayer = player.x === c && player.y === r;
            const isShadow = shadow.x === c && shadow.y === r;
            const hasOrb = orbs.some((o) => !o.collected && o.x === c && o.y === r);
            return (
              <div
                key={idx}
                className={`aspect-square flex items-center justify-center text-[10px] font-bold ${isShadow ? 'animate-pulse' : ''}`}
                style={{
                  backgroundColor: isPlayer
                    ? QUIME_PALETTE.uiGold
                    : isShadow
                      ? QUIME_PALETTE.uiViolet
                      : hasOrb
                        ? '#133126'
                        : (r + c) % 2 === 0
                          ? QUIME_PALETTE.night[0]
                          : QUIME_PALETTE.inkDeep,
                  color: isPlayer
                    ? QUIME_PALETTE.inkDeep
                    : isShadow
                      ? QUIME_PALETTE.uiCream
                      : QUIME_PALETTE.uiEmerald,
                  border: hasOrb && !isPlayer && !isShadow ? `1px solid ${QUIME_PALETTE.uiEmerald}` : 'none',
                }}
              >
                {isPlayer ? 'P' : isShadow ? 'X' : hasOrb ? '◆' : ''}
              </div>
            );
          })}
        </div>

        {loreText && (
          <div
            className="p-2.5 border-2 text-[10px] leading-relaxed"
            style={{
              backgroundColor: QUIME_PALETTE.uiBg,
              borderColor: QUIME_PALETTE.uiViolet,
              color: QUIME_PALETTE.uiGold,
            }}
          >
            {loreText}
          </div>
        )}

        {caught && (
          <div className="text-xs font-bold text-center uppercase" style={{ color: QUIME_PALETTE.uiRose }}>
            SINAL PERDIDO... A SOMBRA ALCANÇOU VOCÊ.
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1">
            <PixelButton tone="default" size="xs" onClick={() => movePlayer(-1, 0)}>◀</PixelButton>
            <PixelButton tone="default" size="xs" onClick={() => movePlayer(0, -1)}>▲</PixelButton>
            <PixelButton tone="default" size="xs" onClick={() => movePlayer(0, 1)}>▼</PixelButton>
            <PixelButton tone="default" size="xs" onClick={() => movePlayer(1, 0)}>▶</PixelButton>
          </div>
          <span className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>WASD / Setas · Colete ◆</span>
        </div>
      </PixelPanel>
    </div>
  );
}

interface FnafGameProps {
  nightsCleared: number;
  bestCustomTotal: number;
  onShiftVictory: (nightNumber: number, aiTotal: number) => void;
  onExit?: () => void;
}

function loadSavedUcnBestPoints(fallbackTotal: number): number {
  const propPoints = Math.max(0, fallbackTotal * 100);
  try {
    const raw = localStorage.getItem(UCN_BEST_POINTS_STORAGE_KEY);
    if (!raw) return propPoints;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return propPoints;
    return Math.max(propPoints, Math.floor(parsed));
  } catch {
    return propPoints;
  }
}

function CctvStaticCanvas({ intense }: { intense: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 120;
    const H = 72;
    const imageData = ctx.createImageData(W, H);
    const data = imageData.data;
    const hiRgb = parseHexColor(QUIME_PALETTE.uiCream) ?? { r: 244, g: 236, b: 216 };
    const loRgb = parseHexColor(QUIME_PALETTE.night[0]) ?? { r: 18, g: 15, b: 36 };
    let rafId = 0;
    let lastDraw = 0;

    const render = (now: number) => {
      if (now - lastDraw >= 65) {
        setupCrispContext(ctx);
        lastDraw = now;
        const alpha = intense ? 92 : 34;
        for (let i = 0; i < data.length; i += 4) {
          const isLight = Math.random() > 0.5;
          const col = isLight ? hiRgb : loRgb;
          data[i] = col.r;
          data[i + 1] = col.g;
          data[i + 2] = col.b;
          data[i + 3] = Math.random() < (intense ? 0.55 : 0.24) ? alpha : 0;
        }
        ctx.putImageData(imageData, 0, 0);

        if (intense || Math.random() < 0.22) {
          const bandY = Math.floor(Math.random() * H);
          const bandH = 2 + Math.floor(Math.random() * (intense ? 8 : 3));
          ctx.fillStyle = intense ? 'rgba(244,236,216,0.28)' : 'rgba(244,236,216,0.12)';
          ctx.fillRect(0, bandY, W, bandH);
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [intense]);

  return (
    <canvas
      ref={canvasRef}
      width={120}
      height={72}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-10 mix-blend-screen opacity-80"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

function loadSavedPizzeria(): CustomPizzeriaConfig {
  try {
    const raw = localStorage.getItem(CUSTOM_PIZZERIA_STORAGE_KEY);
    if (!raw) return createDefaultCustomPizzeria();
    const parsed = JSON.parse(raw) as CustomPizzeriaConfig;
    if (!parsed || !Array.isArray(parsed.cells) || parsed.cells.length !== 24) {
      return createDefaultCustomPizzeria();
    }
    return parsed;
  } catch {
    return createDefaultCustomPizzeria();
  }
}

function playUiBlip(ctx: AudioContext, kind: 'cam' | 'door' | 'light', trackedNodes?: Set<AudioNode>) {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  trackedNodes?.add(osc);
  trackedNodes?.add(gain);

  if (kind === 'door') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.start(now);
    osc.stop(now + 0.16);
  } else if (kind === 'light') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.08);
  } else {
    osc.type = 'square';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.05);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
    trackedNodes?.delete(osc);
    trackedNodes?.delete(gain);
  };
}

function playFnafSynthCue(ctx: AudioContext, cue: FnafSoundCue, trackedNodes?: Set<AudioNode>) {
  const now = ctx.currentTime;

  if (cue === 'music_box') {
    // Toreador March motif
    const notes = [349.23, 392.0, 440.0, 349.23, 440.0, 392.0, 329.63, 349.23];
    notes.forEach((freq, idx) => {
      const note = ctx.createOscillator();
      const noteGain = ctx.createGain();
      note.type = 'sine';
      note.frequency.setValueAtTime(freq, now + idx * 0.24);
      noteGain.gain.setValueAtTime(0.09, now + idx * 0.24);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.24 + 0.22);
      note.connect(noteGain);
      noteGain.connect(ctx.destination);
      trackedNodes?.add(note);
      trackedNodes?.add(noteGain);
      note.start(now + idx * 0.24);
      note.stop(now + idx * 0.24 + 0.22);
      note.onended = () => {
        note.disconnect();
        noteGain.disconnect();
        trackedNodes?.delete(note);
        trackedNodes?.delete(noteGain);
      };
    });
    return;
  }

  if (cue === 'chime_6am') {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const note = ctx.createOscillator();
      const noteGain = ctx.createGain();
      note.type = 'triangle';
      note.frequency.setValueAtTime(freq, now + idx * 0.22);
      noteGain.gain.setValueAtTime(0.14, now + idx * 0.22);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.55);
      note.connect(noteGain);
      noteGain.connect(ctx.destination);
      trackedNodes?.add(note);
      trackedNodes?.add(noteGain);
      note.start(now + idx * 0.22);
      note.stop(now + idx * 0.22 + 0.55);
      note.onended = () => {
        note.disconnect();
        noteGain.disconnect();
        trackedNodes?.delete(note);
        trackedNodes?.delete(noteGain);
      };
    });
    return;
  }

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  trackedNodes?.add(osc);
  trackedNodes?.add(gain);

  if ((cue === 'footstep_left' || cue === 'footstep_right') && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(cue === 'footstep_left' ? -0.75 : 0.75, now);
    osc.connect(gain);
    gain.connect(panner);
    panner.connect(ctx.destination);
    trackedNodes?.add(panner);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.start(now);
    osc.stop(now + 0.12);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      panner.disconnect();
      trackedNodes?.delete(osc);
      trackedNodes?.delete(gain);
      trackedNodes?.delete(panner);
    };
    return;
  }

  osc.connect(gain);
  gain.connect(ctx.destination);

  if (cue === 'jumpscare') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.58);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.start(now);
    osc.stop(now + 0.62);
  } else if (cue === 'kitchen_pots') {
    osc.type = 'square';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.setValueAtTime(620, now + 0.06);
    osc.frequency.setValueAtTime(340, now + 0.13);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.22);
  } else if (cue === 'door_bang' || cue === 'vent_thud') {
    osc.type = 'square';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.start(now);
    osc.stop(now + 0.2);
  } else if (cue === 'freddy_laugh' || cue === 'nightmare_laugh' || cue === 'bb_laugh') {
    osc.type = cue === 'bb_laugh' ? 'sine' : 'triangle';
    const base = cue === 'bb_laugh' ? 540 : cue === 'nightmare_laugh' ? 95 : 145;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.setValueAtTime(base * 0.85, now + 0.11);
    osc.frequency.setValueAtTime(base * 0.72, now + 0.22);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.start(now);
    osc.stop(now + 0.35);
  } else {
    osc.type = cue === 'static_burst' || cue === 'golden_appear' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(cue === 'golden_appear' ? 88 : 220, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
    trackedNodes?.delete(osc);
    trackedNodes?.delete(gain);
  };
}

export const FnafGame: React.FC<FnafGameProps> = ({
  nightsCleared,
  bestCustomTotal,
  onShiftVictory,
  onExit,
}) => {
  const [menuTab, setMenuTab] = useState<'ucn' | 'builder'>('ucn');
  const [mapMode, setMapMode] = useState<'classic' | 'custom'>('classic');
  const [customPizzeria, setCustomPizzeria] = useState<CustomPizzeriaConfig>(loadSavedPizzeria);
  const [ai, setAi] = useState<FnafAiLevels>(() => FNAF_NIGHT_PRESETS[0].ai);
  const [selectedNight, setSelectedNight] = useState<number>(1);
  const [secondsPerHour, setSecondsPerHour] = useState<number>(30);
  const [hoveredAnimatronic, setHoveredAnimatronic] = useState<AnimatronicId | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [shift, setShift] = useState<FnafShiftState | null>(null);
  const [camStaticBurst, setCamStaticBurst] = useState<number>(0);
  const [introNightLabel, setIntroNightLabel] = useState<string | null>(null);
  const [officePanPx, setOfficePanPx] = useState<number>(0);
  const [progression, setProgression] = useState<FnafProgressionState>(() =>
    loadFnafProgression(nightsCleared, bestCustomTotal)
  );
  const [bestUcnPoints, setBestUcnPoints] = useState<number>(() =>
    Math.max(loadSavedUcnBestPoints(bestCustomTotal), loadFnafProgression(nightsCleared, bestCustomTotal).bestCustomPoints)
  );
  const [newRecordAchieved, setNewRecordAchieved] = useState<boolean>(false);
  const [showAtariMinigame, setShowAtariMinigame] = useState<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioNodesRef = useRef<Set<AudioNode>>(new Set());
  const ambientHumRef = useRef<{ osc: OscillatorNode; gain: GainNode } | null>(null);
  const intervalIdsRef = useRef<Set<number>>(new Set());
  const timeoutIdsRef = useRef<Set<number>>(new Set());
  const rafIdsRef = useRef<Set<number>>(new Set());
  const keydownHandlerRef = useRef<((e: KeyboardEvent) => void) | null>(null);
  const victoryReportedRef = useRef<boolean>(false);

  const stopAmbientHum = useCallback(() => {
    const hum = ambientHumRef.current;
    if (!hum) return;
    try {
      hum.osc.stop();
    } catch {
      // already stopped
    }
    try {
      hum.osc.disconnect();
      hum.gain.disconnect();
    } catch {
      // already disconnected
    }
    audioNodesRef.current.delete(hum.osc);
    audioNodesRef.current.delete(hum.gain);
    ambientHumRef.current = null;
  }, []);

  const cleanupAllResources = useCallback(() => {
    intervalIdsRef.current.forEach((id) => window.clearInterval(id));
    intervalIdsRef.current.clear();

    timeoutIdsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutIdsRef.current.clear();

    rafIdsRef.current.forEach((id) => window.cancelAnimationFrame(id));
    rafIdsRef.current.clear();

    if (keydownHandlerRef.current) {
      window.removeEventListener('keydown', keydownHandlerRef.current);
      keydownHandlerRef.current = null;
    }

    stopAmbientHum();

    audioNodesRef.current.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
      } catch {
        // ignore already stopped
      }
      try {
        node.disconnect();
      } catch {
        // ignore already disconnected
      }
    });
    audioNodesRef.current.clear();

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, [stopAmbientHum]);

  const handleExit = useCallback(() => {
    cleanupAllResources();
    onExit?.();
  }, [cleanupAllResources, onExit]);

  useEffect(() => {
    setBestUcnPoints((prev) => Math.max(prev, bestCustomTotal * 100));
  }, [bestCustomTotal]);

  // Deterministic cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupAllResources();
    };
  }, [cleanupAllResources]);

  // Decay CCTV static burst after camera switch
  useEffect(() => {
    if (camStaticBurst <= 0) return;
    const t = window.setTimeout(() => {
      timeoutIdsRef.current.delete(t);
      setCamStaticBurst(0);
    }, 220);
    timeoutIdsRef.current.add(t);
    return () => {
      window.clearTimeout(t);
      timeoutIdsRef.current.delete(t);
    };
  }, [camStaticBurst]);

  const handleSavePizzeria = useCallback((next: CustomPizzeriaConfig) => {
    setCustomPizzeria(next);
    try {
      localStorage.setItem(CUSTOM_PIZZERIA_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const activeRooms: FnafRoomMeta[] = useMemo(() => {
    if (mapMode === 'custom') {
      return buildRoomsFromCustomPizzeria(customPizzeria);
    }
    return FNAF_UCN_ROOMS;
  }, [mapMode, customPizzeria]);

  const ucnPoints = useMemo(() => computeUcnPointValue(ai), [ai]);
  const activeCount = useMemo(
    () => ALL_ANIMATRONIC_IDS.filter((id) => ai[id] > 0).length,
    [ai]
  );

  const ensureAudio = useCallback(() => {
    if (!soundEnabled || typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, [soundEnabled]);

  const launchShift = useCallback(
    (forceMode?: 'classic' | 'custom', overrideNight?: number, overrideAi?: FnafAiLevels) => {
      const mode = forceMode ?? mapMode;
      if (forceMode) setMapMode(forceMode);
      const nightToLaunch = overrideNight ?? selectedNight;
      const candidateAi = overrideAi ?? ai;
      const stats = calculatePizzeriaStats(customPizzeria);
      const rooms = mode === 'custom' ? buildRoomsFromCustomPizzeria(customPizzeria) : FNAF_UCN_ROOMS;
      const nextAi =
        computeAiTotal(candidateAi) > 0
          ? candidateAi
          : normalizeAiLevels({ freddy: 4, bonnie: 5, chica: 4, foxy: 3, puppet: 4 });

      if (computeAiTotal(candidateAi) === 0) {
        setAi(nextAi);
      }

      victoryReportedRef.current = false;
      setNewRecordAchieved(false);
      setOfficePanPx(0);
      const initial = createInitialFnafState(nextAi, nightToLaunch, secondsPerHour, {
        pizzeriaName: mode === 'custom' ? customPizzeria.name : "Freddy Fazbear's UCN",
        pizzeriaTheme: mode === 'custom' ? customPizzeria.theme : 'classic_87',
        powerBonus: mode === 'custom' ? stats.powerBonus : 0,
      });
      initial.activeCam = rooms[0]?.id ?? 'CAM_1A';
      setShift(initial);

      const label = nightToLaunch <= 6 ? `Noite ${nightToLaunch}` : nightToLaunch === 7 ? 'Custom Night' : 'UCN 12/20';
      setIntroNightLabel(label);
      const introTimer = window.setTimeout(() => {
        timeoutIdsRef.current.delete(introTimer);
        setIntroNightLabel(null);
      }, 1600);
      timeoutIdsRef.current.add(introTimer);
    },
    [ai, customPizzeria, mapMode, secondsPerHour, selectedNight]
  );

  // Ambient office fan hum while shift is playing and audio is enabled
  useEffect(() => {
    if (!soundEnabled || shift?.phase !== 'playing') {
      stopAmbientHum();
      return;
    }
    const ctx = ensureAudio();
    if (!ctx || ambientHumRef.current) return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(58, ctx.currentTime);
      gain.gain.setValueAtTime(0.022, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      audioNodesRef.current.add(osc);
      audioNodesRef.current.add(gain);
      ambientHumRef.current = { osc, gain };
    } catch {
      // ignore audio init restrictions
    }

    return () => {
      stopAmbientHum();
    };
  }, [soundEnabled, shift?.phase, ensureAudio, stopAmbientHum]);

  // Simulation loop while shift is active
  useEffect(() => {
    if (!shift || (shift.phase !== 'playing' && shift.phase !== 'power_outage')) return;

    const interval = window.setInterval(() => {
      setShift((prev) => {
        if (!prev || (prev.phase !== 'playing' && prev.phase !== 'power_outage')) return prev;
        const next = stepFnafShift(prev, 0.25);
        if (next.lastEvents.length > 0 && soundEnabled) {
          const ctx = ensureAudio();
          if (ctx) {
            next.lastEvents.forEach((cue) => playFnafSynthCue(ctx, cue, audioNodesRef.current));
          }
        }
        return next;
      });
    }, 250);
    intervalIdsRef.current.add(interval);

    return () => {
      window.clearInterval(interval);
      intervalIdsRef.current.delete(interval);
    };
  }, [shift?.phase, soundEnabled, ensureAudio]);

  // Report 6 AM Victory once & persist progression + UCN high score
  useEffect(() => {
    if (shift?.phase === 'victory' && !victoryReportedRef.current) {
      victoryReportedRef.current = true;
      onShiftVictory(shift.nightNumber, computeAiTotal(shift.ai));
      setProgression((prev) => recordFnafNightCompletion(prev, shift.nightNumber, shift.ucnPoints));
      if (shift.ucnPoints > bestUcnPoints) {
        setBestUcnPoints(shift.ucnPoints);
        setNewRecordAchieved(true);
        try {
          localStorage.setItem(UCN_BEST_POINTS_STORAGE_KEY, String(shift.ucnPoints));
        } catch {
          // ignore quota errors
        }
      }
    }
  }, [bestUcnPoints, shift, onShiftVictory]);

  // Keyboard shortcuts during live shift
  useEffect(() => {
    if (!shift || shift.phase !== 'playing') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (e.code === 'ArrowLeft') {
        setOfficePanPx((p) => Math.max(-28, p - 14));
      } else if (e.code === 'ArrowRight') {
        setOfficePanPx((p) => Math.min(28, p + 14));
      } else if (key === 'a') {
        if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'door', audioNodesRef.current); }
        setShift((s) =>
          s && s.phase === 'playing'
            ? { ...s, leftDoorClosed: !s.leftDoorClosed, usageBars: computePowerUsageBars({ ...s, leftDoorClosed: !s.leftDoorClosed }) }
            : s
        );
      } else if (key === 'd') {
        if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'door', audioNodesRef.current); }
        setShift((s) =>
          s && s.phase === 'playing'
            ? { ...s, rightDoorClosed: !s.rightDoorClosed, usageBars: computePowerUsageBars({ ...s, rightDoorClosed: !s.rightDoorClosed }) }
            : s
        );
      } else if (key === 'w') {
        if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'door', audioNodesRef.current); }
        setShift((s) =>
          s && s.phase === 'playing'
            ? { ...s, ventClosed: !s.ventClosed, usageBars: computePowerUsageBars({ ...s, ventClosed: !s.ventClosed }) }
            : s
        );
      } else if (key === 'f' || key === 'm') {
        setShift((s) =>
          s && s.phase === 'playing'
            ? { ...s, maskOn: !s.maskOn, monitorOpen: false }
            : s
        );
      } else if (key === 'q') {
        if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'light', audioNodesRef.current); }
        setShift((s) =>
          s && s.phase === 'playing' && s.lightsDisabledSec <= 0
            ? { ...s, leftLightOn: !s.leftLightOn, rightLightOn: false }
            : s
        );
      } else if (key === 'e') {
        if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'light', audioNodesRef.current); }
        setShift((s) =>
          s && s.phase === 'playing' && s.lightsDisabledSec <= 0
            ? { ...s, rightLightOn: !s.rightLightOn, leftLightOn: false }
            : s
        );
      } else if (key === ' ') {
        e.preventDefault();
        if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'cam', audioNodesRef.current); }
        setShift((s) =>
          s && s.phase === 'playing'
            ? { ...s, monitorOpen: !s.monitorOpen, maskOn: false, leftLightOn: false, rightLightOn: false }
            : s
        );
      }
    };

    keydownHandlerRef.current = onKeyDown;
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (keydownHandlerRef.current === onKeyDown) {
        keydownHandlerRef.current = null;
      }
    };
  }, [shift?.phase, soundEnabled, ensureAudio]);

  const adjustAi = (id: AnimatronicId, delta: number) => {
    setAi((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.min(20, prev[id] + delta)),
    }));
  };

  const cycleAiQuick = (id: AnimatronicId) => {
    setAi((prev) => {
      const cur = prev[id];
      const nextVal = cur === 0 ? 10 : cur < 20 ? 20 : 0;
      return { ...prev, [id]: nextVal };
    });
  };

  const applyRandomAi = () => {
    const next = createZeroAiLevels();
    for (const id of ALL_ANIMATRONIC_IDS) {
      next[id] = Math.random() < 0.68 ? Math.floor(Math.random() * 16) + 3 : 0;
    }
    setAi(next);
    setSelectedNight(9);
  };

  // Compute which animatronics appear on a given camera room
  const getAnimatronicsInRoom = (s: FnafShiftState, room: FnafRoomMeta): AnimatronicId[] => {
    const list: AnimatronicId[] = [];
    if (s.ai.freddy > 0 && s.freddyLoc === room.id) list.push('freddy');
    if (s.ai.bonnie > 0 && s.bonnieLoc === room.id) list.push('bonnie');
    if (s.ai.chica > 0 && s.chicaLoc === room.id) list.push('chica');
    if (s.ai.baby > 0 && s.babyLoc === room.id) list.push('baby');
    if (s.ai.foxy > 0 && (room.id === 'CAM_1C' || room.tileType === 'pirate_cove') && s.foxyStage >= 1 && s.foxyStage <= 2) {
      list.push('foxy');
    }
    if (s.ai.puppet > 0 && room.hasMusicBox && s.musicBoxPercent < 45) {
      list.push('puppet');
    }
    if (room.isVent) {
      if (s.ai.springtrap > 0 && s.springtrapStage >= 1) list.push('springtrap');
      if (s.ai.mangle > 0 && s.mangleStage >= 1) list.push('mangle');
      if (s.ai.balloon_boy > 0 && s.balloonBoyStage >= 1) list.push('balloon_boy');
    }
    return list;
  };

  // ======================== MENU & BUILDER VIEW ========================
  if (!shift) {
    const hoveredMeta = hoveredAnimatronic
      ? ANIMATRONIC_ROSTER.find((a) => a.id === hoveredAnimatronic)
      : null;

    return (
      <div
        className="quime-pixel-ui quime-pixel-shell w-full max-w-6xl mx-auto p-3 sm:p-5 space-y-4"
        style={{ fontFamily: QUIME_PIXEL_FONT_STACK, color: QUIME_PALETTE.uiCream }}
      >
        {/* Clean Unified Top Bar */}
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-[3px] pb-3"
          style={{ borderColor: QUIME_PALETTE.uiBorderMid }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 border-2 flex items-center justify-center"
              style={{
                backgroundColor: '#3B2814',
                borderColor: QUIME_PALETTE.uiGold,
                color: QUIME_PALETTE.uiGold,
              }}
            >
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiGold }}>
                PHP Extreme
              </h2>
              <p className="text-[11px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                Ultimate Custom Night • 12 Animatrônicos &amp; Criador de Pizzaria
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex border-2 p-1 gap-1" style={{ backgroundColor: QUIME_PALETTE.uiBg, borderColor: QUIME_PALETTE.uiBorderMid }}>
              <PixelButton
                tone="gold"
                active={menuTab === 'ucn'}
                size="xs"
                onClick={() => setMenuTab('ucn')}
              >
                UCN
              </PixelButton>
              <PixelButton
                tone="gold"
                active={menuTab === 'builder'}
                size="xs"
                onClick={() => setMenuTab('builder')}
              >
                <Building2 className="w-3.5 h-3.5" />
                Criar Pizzaria
              </PixelButton>
            </div>

            <div className="hidden md:flex items-center gap-2 pl-1 text-[11px]">
              <PixelBadge tone="default">
                <Trophy className="w-3 h-3" style={{ color: QUIME_PALETTE.uiGold }} />
                {Math.max(nightsCleared, progression.completedNights.length)}
              </PixelBadge>
              <PixelBadge tone="gold">
                Rec: {bestUcnPoints.toLocaleString('pt-BR')} pts
              </PixelBadge>
            </div>

            <PixelButton
              tone="default"
              size="xs"
              onClick={() => setSoundEnabled((v) => !v)}
              aria-label={soundEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
              className="h-8 w-8 px-0"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </PixelButton>

            {onExit && (
              <PixelButton tone="rose" size="xs" onClick={handleExit}>
                <X className="w-3.5 h-3.5" />
                Sair
              </PixelButton>
            )}
          </div>
        </div>

        {menuTab === 'builder' ? (
          <FnafPizzeriaBuilder
            config={customPizzeria}
            onChange={handleSavePizzeria}
            onPlayCustomPizzeria={() => launchShift('custom')}
          />
        ) : (
          <div className="space-y-4">
            {/* Compact Shift Control Bar */}
            <PixelPanel tone="default" className="p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider mr-1" style={{ color: QUIME_PALETTE.uiMuted }}>
                  Local:
                </span>
                <PixelButton
                  tone="gold"
                  active={mapMode === 'classic'}
                  size="xs"
                  onClick={() => setMapMode('classic')}
                >
                  Fazbear Clássica
                </PixelButton>
                <PixelButton
                  tone="gold"
                  active={mapMode === 'custom'}
                  size="xs"
                  onClick={() => setMapMode('custom')}
                >
                  {customPizzeria.name || 'Minha Pizzaria'}
                </PixelButton>

                <span className="text-[10px] font-bold uppercase tracking-wider ml-2" style={{ color: QUIME_PALETTE.uiMuted }}>
                  Hora:
                </span>
                {[20, 30, 45].map((sec) => (
                  <PixelButton
                    key={sec}
                    tone="default"
                    active={secondsPerHour === sec}
                    size="xs"
                    onClick={() => setSecondsPerHour(sec)}
                  >
                    {sec}s
                  </PixelButton>
                ))}
              </div>

              <div className="flex items-center gap-3 ml-auto">
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider font-bold" style={{ color: QUIME_PALETTE.uiMuted }}>
                    UCN ({activeCount}/12)
                  </div>
                  <div className="text-sm font-bold" style={{ color: QUIME_PALETTE.uiGold }}>
                    {ucnPoints.toLocaleString('pt-BR')} PTS
                  </div>
                </div>
                <PixelButton tone="gold" size="md" onClick={() => launchShift()}>
                  <Play className="w-4 h-4 fill-current" />
                  Iniciar Turno
                </PixelButton>
              </div>
            </PixelPanel>

            {/* Quick Presets Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {FNAF_NIGHT_PRESETS.map((preset) => {
                const isSelected = selectedNight === preset.night;
                const isCompleted = progression.completedNights.includes(preset.night);
                const isUnlocked = preset.night <= progression.unlockedNight || preset.night >= 6;
                return (
                  <PixelButton
                    key={preset.id}
                    tone="gold"
                    active={isSelected}
                    size="xs"
                    onClick={() => {
                      setAi(preset.ai);
                      setSelectedNight(preset.night);
                    }}
                    title={`${preset.description}${isCompleted ? ' • Concluída' : !isUnlocked ? ' • Modo Livre' : ''}`}
                  >
                    <span>{preset.label}</span>
                    {isCompleted && <span className="text-[10px]">★</span>}
                  </PixelButton>
                );
              })}
              <PixelButton tone="violet" size="xs" onClick={applyRandomAi}>
                <Dices className="w-3.5 h-3.5" />
                Aleatório
              </PixelButton>
              <PixelButton tone="rose" size="xs" onClick={() => setAi(createZeroAiLevels())}>
                <RotateCcw className="w-3.5 h-3.5" />
                Zerar
              </PixelButton>
              <AccessibleTooltip content="Jogar minigame retrô 8-bits estilo Atari com fragmentos secretos de lore">
                <PixelButton tone="violet" size="xs" onClick={() => setShowAtariMinigame(true)}>
                  <Gamepad2 className="w-3.5 h-3.5" />
                  Minigame 8-Bits
                </PixelButton>
              </AccessibleTooltip>
            </div>
            {showAtariMinigame && (
              <AtariLoreMinigame onClose={() => setShowAtariMinigame(false)} />
            )}

            {/* 12-Animatronic UCN Roster Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {ANIMATRONIC_ROSTER.map((anim) => {
                const level = ai[anim.id];
                const isActive = level > 0;
                return (
                  <PixelPanel
                    key={anim.id}
                    tone={isActive ? 'gold' : 'default'}
                    elevated={isActive}
                    noPadding
                    onMouseEnter={() => setHoveredAnimatronic(anim.id)}
                    onMouseLeave={() => setHoveredAnimatronic((cur) => (cur === anim.id ? null : cur))}
                    className="overflow-hidden flex flex-col"
                    style={{ opacity: isActive ? 1 : 0.85 }}
                  >
                    <button
                      type="button"
                      onClick={() => cycleAiQuick(anim.id)}
                      aria-label={`Alternar nível de ${anim.name} (atual ${level})`}
                      className="relative aspect-square w-full overflow-hidden cursor-pointer group"
                      style={{ backgroundColor: QUIME_PALETTE.inkDeep }}
                    >
                      <FnafAnimatronicPortrait
                        id={anim.id}
                        className={`w-full h-full ${isActive ? '' : 'grayscale opacity-65'}`}
                      />
                      <span
                        className="absolute top-1.5 right-1.5 px-1.5 py-0.5 border-2 text-[10px] font-bold tabular-nums"
                        style={{
                          backgroundColor:
                            level === 20
                              ? QUIME_PALETTE.uiRose
                              : isActive
                                ? QUIME_PALETTE.uiGold
                                : QUIME_PALETTE.uiSurface,
                          borderColor: QUIME_PALETTE.inkDeep,
                          color: isActive && level !== 20 ? QUIME_PALETTE.inkDeep : QUIME_PALETTE.uiCream,
                        }}
                      >
                        {level}
                      </span>
                    </button>

                    <div className="p-2 flex flex-col gap-1.5">
                      <div className="truncate text-[11px] font-bold" style={{ color: QUIME_PALETTE.uiCream }}>
                        {anim.shortName}
                      </div>
                      <div className="truncate text-[9px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                        {anim.counterShort}
                      </div>
                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <PixelButton
                          tone="default"
                          size="xs"
                          onClick={() => adjustAi(anim.id, -1)}
                          aria-label={`Diminuir IA de ${anim.name}`}
                          className="w-6 h-6 px-0"
                        >
                          -
                        </PixelButton>
                        <button
                          type="button"
                          onClick={() => adjustAi(anim.id, level === 20 ? -20 : 20 - level)}
                          aria-label={`Definir ${anim.name} no máximo ou zero`}
                          className="flex-1 h-6 border-2 text-[9px] font-bold cursor-pointer"
                          style={{
                            backgroundColor: QUIME_PALETTE.uiBg,
                            borderColor: QUIME_PALETTE.uiBorderMid,
                            color: QUIME_PALETTE.uiCream,
                          }}
                        >
                          {level === 20 ? 'MAX' : `AI ${level}`}
                        </button>
                        <PixelButton
                          tone="default"
                          size="xs"
                          onClick={() => adjustAi(anim.id, 1)}
                          aria-label={`Aumentar IA de ${anim.name}`}
                          className="w-6 h-6 px-0"
                        >
                          +
                        </PixelButton>
                      </div>
                    </div>
                  </PixelPanel>
                );
              })}
            </div>

            {/* Single Clean Contextual Tip Line */}
            <PixelPanel tone="default" className="px-3.5 py-2.5 text-[11px] flex items-center justify-between gap-3">
              <span style={{ color: QUIME_PALETTE.uiMuted }}>
                {hoveredMeta ? (
                  <>
                    <strong style={{ color: QUIME_PALETTE.uiGold }}>{hoveredMeta.name}:</strong>{' '}
                    {hoveredMeta.mechanicTip}
                  </>
                ) : (
                  'Clique no retrato para alternar (0 → 10 → 20) ou passe o mouse para ver a defesa.'
                )}
              </span>
              <span className="hidden sm:inline text-[10px] shrink-0" style={{ color: QUIME_PALETTE.uiMuted }}>
                Teclas: A/D Portas • W Duto • F Máscara • Espaço Câmeras
              </span>
            </PixelPanel>
          </div>
        )}
      </div>
    );
  }

  // ======================== ACTIVE SHIFT VIEW ========================
  const activeTheme =
    PIZZERIA_THEMES.find((t) => t.id === shift.pizzeriaTheme) ?? PIZZERIA_THEMES[0];
  const currentCamMeta =
    activeRooms.find((r) => r.id === shift.activeCam) ?? activeRooms[0];
  const camPresent = currentCamMeta ? getAnimatronicsInRoom(shift, currentCamMeta) : [];
  const ventThreatClose =
    (shift.ai.springtrap > 0 && shift.springtrapStage >= 2) ||
    (shift.ai.mangle > 0 && shift.mangleStage >= 2) ||
    (shift.ai.balloon_boy > 0 && shift.balloonBoyStage >= 2);

  const leftDoorAnimatronic: AnimatronicId | null =
    shift.nightmareSide === 'left'
      ? 'nightmare_fredbear'
      : shift.ai.bonnie > 0 && shift.bonnieLoc === 'LEFT_DOOR'
        ? 'bonnie'
        : null;

  const rightDoorAnimatronic: AnimatronicId | null =
    shift.nightmareSide === 'right'
      ? 'nightmare_fredbear'
      : shift.ai.chica > 0 && shift.chicaLoc === 'RIGHT_DOOR'
        ? 'chica'
        : shift.ai.baby > 0 && shift.babyLoc === 'RIGHT_DOOR'
          ? 'baby'
          : shift.ai.freddy > 0 && shift.freddyLoc === 'RIGHT_DOOR'
            ? 'freddy'
            : null;

  const killerMeta = shift.jumpscareBy
    ? ANIMATRONIC_ROSTER.find((a) => a.id === shift.jumpscareBy)
    : null;

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell w-full max-w-6xl mx-auto p-3 sm:p-4 space-y-3 select-none"
      style={{ fontFamily: QUIME_PIXEL_FONT_STACK, color: QUIME_PALETTE.uiCream }}
      data-state={shift.phase}
    >
      {/* Shift Top HUD */}
      <PixelPanel tone="default" className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div className="flex items-center gap-2.5">
          <span
            className="w-2.5 h-2.5 border"
            style={{ backgroundColor: activeTheme.accent, borderColor: QUIME_PALETTE.inkDeep }}
          />
          <span className="text-xs font-bold uppercase" style={{ color: QUIME_PALETTE.uiCream }}>
            {shift.pizzeriaName}
          </span>
          <PixelBadge tone="gold">{shift.ucnPoints.toLocaleString('pt-BR')} PTS</PixelBadge>
          {bestUcnPoints > 0 && (
            <PixelBadge tone="default" className="hidden md:inline-flex">
              <Trophy className="w-3 h-3" style={{ color: QUIME_PALETTE.uiGold }} />
              Rec: {bestUcnPoints.toLocaleString('pt-BR')}
            </PixelBadge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:flex items-center gap-1 text-[10px]">
            <PixelBadge tone={shift.leftDoorClosed || shift.rightDoorClosed ? 'rose' : 'default'}>
              PORTAS:{(shift.leftDoorClosed ? 1 : 0) + (shift.rightDoorClosed ? 1 : 0)}
            </PixelBadge>
            <PixelBadge tone={shift.ventClosed ? 'gold' : 'default'}>
              DUTO:{shift.ventClosed ? 'ON' : 'OFF'}
            </PixelBadge>
            <PixelBadge tone={shift.monitorOpen ? 'sky' : 'default'}>
              CAM:{shift.monitorOpen ? 'ON' : 'OFF'}
            </PixelBadge>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <Battery
              className={`w-4 h-4 ${shift.powerPercent < 20 ? 'animate-pulse' : ''}`}
              style={{ color: shift.powerPercent < 20 ? QUIME_PALETTE.uiRose : QUIME_PALETTE.uiEmerald }}
            />
            <span className="font-bold" style={{ color: QUIME_PALETTE.uiCream }}>
              {Math.ceil(shift.powerPercent)}%
            </span>
            <div className="flex items-center gap-0.5 ml-1" aria-label={`Uso de energia ${shift.usageBars} de 5`}>
              {[1, 2, 3, 4, 5].map((bar) => (
                <span
                  key={bar}
                  className="w-1.5 h-3.5 border"
                  style={{
                    borderColor: QUIME_PALETTE.inkDeep,
                    backgroundColor:
                      bar <= shift.usageBars
                        ? bar >= 4
                          ? QUIME_PALETTE.uiRose
                          : bar === 3
                            ? QUIME_PALETTE.uiGold
                            : QUIME_PALETTE.uiEmerald
                        : QUIME_PALETTE.uiBg,
                  }}
                />
              ))}
            </div>
          </div>

          <PixelBadge tone="gold">{formatFnafHour(shift.hour)}</PixelBadge>

          <PixelButton
            tone="default"
            size="xs"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label={soundEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
            className="h-7 w-7 px-0"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </PixelButton>

          <PixelButton tone="default" size="xs" onClick={() => setShift(null)} aria-label="Voltar ao menu">
            Menu
          </PixelButton>

          {onExit && (
            <PixelButton tone="rose" size="xs" onClick={handleExit} aria-label="Sair do jogo" className="h-7 w-7 px-0">
              <X className="w-3.5 h-3.5" />
            </PixelButton>
          )}
        </div>
      </PixelPanel>

      {/* Main Office Viewport */}
      <div
        onMouseMove={(e) => {
          if (shift.phase !== 'playing' || shift.monitorOpen) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const norm = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
          setOfficePanPx(Math.round(norm * -52));
        }}
        onMouseLeave={() => setOfficePanPx(0)}
        className="relative border-[3px] overflow-hidden h-[470px] sm:h-[520px] flex flex-col justify-between"
        style={{
          borderColor: QUIME_PALETTE.uiBorderMid,
          backgroundColor: shift.phase === 'power_outage' ? QUIME_PALETTE.inkDeep : activeTheme.wallBg,
          boxShadow: `inset 0 0 0 4px ${QUIME_PALETTE.inkDeep}`,
        }}
      >
        {/* Pixelated CRT Scanlines & Stepped Overhead Lamp Light */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[7]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(244,236,216,0.03) 0px, rgba(244,236,216,0.03) 2px, transparent 2px, transparent 4px)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5]"
          style={{
            boxShadow:
              shift.phase === 'power_outage'
                ? `inset 0 0 0 40px rgba(18, 15, 36, 0.85)`
                : `inset 0 0 0 18px rgba(18, 15, 36, 0.45)`,
          }}
        />
        {(shift.powerPercent < 20 || ventThreatClose) && shift.phase === 'playing' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[6] animate-pulse"
            style={{
              backgroundColor: 'rgba(232, 74, 99, 0.14)',
              border: `4px solid ${QUIME_PALETTE.uiRose}`,
            }}
          />
        )}
        {shift.phase === 'playing' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-0 w-72 h-40 z-[4]"
            style={{
              backgroundColor: 'rgba(247, 198, 72, 0.08)',
              borderLeft: '24px solid transparent',
              borderRight: '24px solid transparent',
            }}
          />
        )}

        {/* Top Vent Duct */}
        <div className="relative z-10 flex justify-center pt-3 px-4">
          <div
            className={`w-64 sm:w-80 h-14 border-x-[3px] border-b-[3px] flex items-center justify-between px-3 ${
              ventThreatClose && !shift.ventClosed ? 'animate-pulse' : ''
            }`}
            style={{
              backgroundColor: shift.ventClosed
                ? QUIME_PALETTE.stone[1]
                : ventThreatClose
                  ? '#3D1523'
                  : QUIME_PALETTE.uiBg,
              borderColor: shift.ventClosed
                ? QUIME_PALETTE.uiEmerald
                : ventThreatClose
                  ? QUIME_PALETTE.uiRose
                  : QUIME_PALETTE.uiBorderMid,
              color: shift.ventClosed
                ? QUIME_PALETTE.uiEmerald
                : ventThreatClose
                  ? QUIME_PALETTE.uiRose
                  : QUIME_PALETTE.uiMuted,
            }}
          >
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase">
              <Wind className="w-4 h-4" />
              {shift.ventClosed
                ? 'DUTO TRAVADO'
                : ventThreatClose
                  ? 'PERIGO NO DUTO!'
                  : 'DUTO SUPERIOR'}
            </div>
            {!shift.ventClosed && ventThreatClose && (
              <PixelBadge tone="rose">FECHE [W]</PixelBadge>
            )}
          </div>
        </div>

        {/* Center Office Interior: Left Door | Desk & Threats | Right Door */}
        <div
          className="relative z-10 flex-1 grid grid-cols-12 items-stretch px-3 sm:px-5 py-2 gap-3"
          style={{ transform: `translateX(${officePanPx}px)` }}
        >
          {/* Left Doorway & Controls */}
          <div className="col-span-3 flex items-center gap-2">
            <div className="flex flex-col gap-2 shrink-0">
              <PixelButton
                tone={shift.leftDoorClosed ? 'rose' : 'default'}
                active={shift.leftDoorClosed}
                size="xs"
                disabled={shift.phase !== 'playing'}
                onClick={() => {
                  if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'door', audioNodesRef.current); }
                  setShift((s) =>
                    s && s.phase === 'playing'
                      ? {
                          ...s,
                          leftDoorClosed: !s.leftDoorClosed,
                          usageBars: computePowerUsageBars({ ...s, leftDoorClosed: !s.leftDoorClosed }),
                        }
                      : s
                  );
                }}
                className="flex-col py-2 px-2"
              >
                <DoorClosed className="w-4 h-4" />
                Porta E
              </PixelButton>
              <PixelButton
                tone={shift.leftLightOn ? 'gold' : 'default'}
                active={shift.leftLightOn}
                size="xs"
                disabled={shift.phase !== 'playing' || shift.lightsDisabledSec > 0}
                onClick={() =>
                  setShift((s) =>
                    s && s.phase === 'playing' && s.lightsDisabledSec <= 0
                      ? { ...s, leftLightOn: !s.leftLightOn, rightLightOn: false }
                      : s
                  )
                }
                className="flex-col py-2 px-2"
              >
                <Lightbulb className="w-4 h-4" />
                Luz E
              </PixelButton>
            </div>

            {/* Left Door Frame */}
            <div
              className="relative flex-1 h-full max-h-[290px] my-auto border-[3px] overflow-hidden flex items-center justify-center"
              style={{
                backgroundColor: QUIME_PALETTE.inkDeep,
                borderColor: QUIME_PALETTE.uiBorderMid,
              }}
            >
              {shift.leftLightOn && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ backgroundColor: 'rgba(247, 198, 72, 0.24)' }}
                />
              )}
              {shift.phase === 'power_outage' && shift.outageTimerSec >= 1.5 && (
                <div className="w-24 h-24 opacity-90 animate-pulse">
                  <FnafAnimatronicPortrait id="freddy" />
                </div>
              )}
              {(shift.leftLightOn || shift.nightmareSide === 'left') && leftDoorAnimatronic && !shift.leftDoorClosed && (
                <div className="w-28 h-28 sm:w-32 sm:h-32 animate-pulse">
                  <FnafAnimatronicPortrait id={leftDoorAnimatronic} />
                </div>
              )}
              <div
                className="absolute inset-x-0 top-0 border-b-4 flex items-end justify-center pb-3"
                style={{
                  height: shift.leftDoorClosed ? '100%' : '0%',
                  borderColor: QUIME_PALETTE.uiGold,
                  backgroundImage:
                    `repeating-linear-gradient(180deg, ${QUIME_PALETTE.stone[2]} 0px, ${QUIME_PALETTE.stone[2]} 12px, ${QUIME_PALETTE.stone[1]} 12px, ${QUIME_PALETTE.stone[1]} 16px)`,
                }}
              >
                {shift.leftDoorClosed && (
                  <PixelBadge tone="gold">TRAVADA</PixelBadge>
                )}
              </div>
            </div>
          </div>

          {/* Center Office Space & Manifestation Zone */}
          <div className="col-span-6 relative flex flex-col items-center justify-between py-2">
            <div className="flex flex-wrap items-center justify-center gap-2 min-h-[28px]">
              {shift.ai.puppet > 0 && shift.musicBoxPercent < 40 && (
                <PixelBadge tone="violet" className="animate-pulse">
                  <Music className="w-3.5 h-3.5" />
                  Caixa: {Math.round(shift.musicBoxPercent)}%
                </PixelBadge>
              )}
              {shift.lightsDisabledSec > 0 && (
                <PixelBadge tone="sky">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Luzes travadas ({Math.ceil(shift.lightsDisabledSec)}s)
                </PixelBadge>
              )}
              {shift.ai.foxy > 0 && shift.foxyStage >= 3 && (
                <PixelBadge tone="rose" className="animate-bounce">
                  FOXY CORRENDO NO CORREDOR E!
                </PixelBadge>
              )}
            </div>

            <div className="relative flex-1 w-full flex items-center justify-center">
              {shift.goldenThreatSec > 0 && (
                <div className="flex flex-col items-center gap-2 animate-pulse">
                  <div className="w-36 h-36 overflow-hidden border-[3px]" style={{ borderColor: QUIME_PALETTE.uiGold }}>
                    <FnafAnimatronicPortrait id="golden_freddy" />
                  </div>
                  <PixelBadge tone="gold">GOLDEN FREDDY! MÁSCARA [F] OU MONITOR!</PixelBadge>
                </div>
              )}

              {shift.toyBonnieThreatSec > 0 && shift.goldenThreatSec <= 0 && (
                <div className="flex flex-col items-center gap-2 animate-pulse">
                  <div className="w-36 h-36 overflow-hidden border-[3px]" style={{ borderColor: QUIME_PALETTE.uiSky }}>
                    <FnafAnimatronicPortrait id="toy_bonnie" />
                  </div>
                  <PixelBadge tone="sky">TOY BONNIE! COLOQUE A MÁSCARA [F]!</PixelBadge>
                </div>
              )}

              {shift.phase === 'power_outage' && (
                <div className="flex flex-col items-center gap-2">
                  <div className="w-32 h-32 opacity-75 animate-pulse">
                    <FnafAnimatronicPortrait id="freddy" />
                  </div>
                  <span className="text-xs tracking-widest uppercase" style={{ color: QUIME_PALETTE.uiMuted }}>
                    ENERGIA ESGOTADA...
                  </span>
                </div>
              )}
            </div>

            {/* Office Desk Silhouette with Pixel Fan */}
            <div
              className="w-full max-w-md h-12 border-t-[3px] border-x-[3px] flex items-center justify-between px-4 text-[10px] font-bold uppercase"
              style={{
                backgroundColor: QUIME_PALETTE.uiSurface,
                borderColor: QUIME_PALETTE.uiBorderMid,
                color: QUIME_PALETTE.uiMuted,
              }}
            >
              <span>CELEBRATE!</span>
              <span style={{ color: QUIME_PALETTE.uiCream }}>{activeTheme.name}</span>
              <span className="inline-flex items-center gap-1.5" style={{ color: QUIME_PALETTE.uiCream }}>
                <svg
                  viewBox="0 0 16 16"
                  shapeRendering="crispEdges"
                  className={`w-4 h-4 ${shift.phase === 'playing' ? 'animate-spin' : ''}`}
                  style={{ animationDuration: '0.45s', color: QUIME_PALETTE.uiMuted }}
                  aria-hidden="true"
                >
                  <rect x="7" y="7" width="2" height="2" fill="currentColor" />
                  <rect x="7" y="2" width="2" height="4" fill="currentColor" />
                  <rect x="7" y="10" width="2" height="4" fill="currentColor" />
                  <rect x="2" y="7" width="4" height="2" fill="currentColor" />
                  <rect x="10" y="7" width="4" height="2" fill="currentColor" />
                </svg>
                FAN: {shift.phase === 'playing' ? 'ON' : 'OFF'}
              </span>
            </div>
          </div>

          {/* Right Doorway & Controls */}
          <div className="col-span-3 flex items-center gap-2">
            <div
              className="relative flex-1 h-full max-h-[290px] my-auto border-[3px] overflow-hidden flex items-center justify-center"
              style={{
                backgroundColor: QUIME_PALETTE.inkDeep,
                borderColor: QUIME_PALETTE.uiBorderMid,
              }}
            >
              {shift.rightLightOn && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ backgroundColor: 'rgba(247, 198, 72, 0.24)' }}
                />
              )}
              {(shift.rightLightOn || shift.nightmareSide === 'right') && rightDoorAnimatronic && !shift.rightDoorClosed && (
                <div className="w-28 h-28 sm:w-32 sm:h-32 animate-pulse">
                  <FnafAnimatronicPortrait id={rightDoorAnimatronic} />
                </div>
              )}
              <div
                className="absolute inset-x-0 top-0 border-b-4 flex items-end justify-center pb-3"
                style={{
                  height: shift.rightDoorClosed ? '100%' : '0%',
                  borderColor: QUIME_PALETTE.uiGold,
                  backgroundImage:
                    `repeating-linear-gradient(180deg, ${QUIME_PALETTE.stone[2]} 0px, ${QUIME_PALETTE.stone[2]} 12px, ${QUIME_PALETTE.stone[1]} 12px, ${QUIME_PALETTE.stone[1]} 16px)`,
                }}
              >
                {shift.rightDoorClosed && (
                  <PixelBadge tone="gold">TRAVADA</PixelBadge>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 shrink-0">
              <PixelButton
                tone={shift.rightDoorClosed ? 'rose' : 'default'}
                active={shift.rightDoorClosed}
                size="xs"
                disabled={shift.phase !== 'playing'}
                onClick={() => {
                  if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'door', audioNodesRef.current); }
                  setShift((s) =>
                    s && s.phase === 'playing'
                      ? {
                          ...s,
                          rightDoorClosed: !s.rightDoorClosed,
                          usageBars: computePowerUsageBars({ ...s, rightDoorClosed: !s.rightDoorClosed }),
                        }
                      : s
                  );
                }}
                className="flex-col py-2 px-2"
              >
                <DoorClosed className="w-4 h-4" />
                Porta D
              </PixelButton>
              <PixelButton
                tone={shift.rightLightOn ? 'gold' : 'default'}
                active={shift.rightLightOn}
                size="xs"
                disabled={shift.phase !== 'playing' || shift.lightsDisabledSec > 0}
                onClick={() =>
                  setShift((s) =>
                    s && s.phase === 'playing' && s.lightsDisabledSec <= 0
                      ? { ...s, rightLightOn: !s.rightLightOn, leftLightOn: false }
                      : s
                  )
                }
                className="flex-col py-2 px-2"
              >
                <Lightbulb className="w-4 h-4" />
                Luz D
              </PixelButton>
            </div>
          </div>
        </div>

        {/* Freddy Mask First-Person Pixel Visor Overlay */}
        {shift.maskOn && shift.phase === 'playing' && (
          <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center">
            <svg viewBox="0 0 160 90" shapeRendering="crispEdges" className="w-full h-full" preserveAspectRatio="none">
              <rect x="0" y="0" width="160" height="22" fill={QUIME_PALETTE.dirt[0]} fillOpacity="0.93" />
              <rect x="0" y="68" width="160" height="22" fill={QUIME_PALETTE.dirt[0]} fillOpacity="0.93" />
              <rect x="0" y="22" width="24" height="46" fill={QUIME_PALETTE.dirt[0]} fillOpacity="0.93" />
              <rect x="136" y="22" width="24" height="46" fill={QUIME_PALETTE.dirt[0]} fillOpacity="0.93" />
              <rect x="72" y="22" width="16" height="46" fill={QUIME_PALETTE.dirt[0]} fillOpacity="0.95" />
              <rect x="24" y="22" width="48" height="3" fill={QUIME_PALETTE.inkDeep} />
              <rect x="88" y="22" width="48" height="3" fill={QUIME_PALETTE.inkDeep} />
              <rect x="24" y="65" width="48" height="3" fill={QUIME_PALETTE.inkDeep} />
              <rect x="88" y="65" width="48" height="3" fill={QUIME_PALETTE.inkDeep} />
            </svg>
            <div className="absolute top-14">
              <PixelBadge tone="gold">MÁSCARA ATIVA — [F] RETIRAR</PixelBadge>
            </div>
          </div>
        )}

        {/* CCTV Security Camera Monitor Overlay */}
        {shift.monitorOpen && shift.phase === 'playing' && currentCamMeta && (
          <div
            className="absolute inset-0 z-30 p-3 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3"
            style={{ backgroundColor: 'rgba(18, 15, 36, 0.96)' }}
          >
            {/* Camera Feed */}
            <div
              className="md:col-span-8 relative border-[3px] overflow-hidden flex flex-col"
              style={{ borderColor: QUIME_PALETTE.uiBorderMid, backgroundColor: QUIME_PALETTE.inkDeep }}
            >
              <div
                className="absolute top-2.5 left-3 z-20 flex items-center gap-2 text-[11px] px-2.5 py-1 border-2"
                style={{
                  backgroundColor: QUIME_PALETTE.uiSurface,
                  borderColor: QUIME_PALETTE.uiBorderMid,
                  color: QUIME_PALETTE.uiCream,
                }}
              >
                <span className="w-2 h-2 animate-pulse" style={{ backgroundColor: QUIME_PALETTE.uiRose }} />
                <span className="font-bold">
                  CAM {currentCamMeta.code} — {currentCamMeta.name}
                </span>
              </div>
              <div className="absolute top-2.5 right-3 z-20">
                <PixelBadge tone="rose">REC ● CCTV-0{Math.max(1, shift.nightNumber)}</PixelBadge>
              </div>

              <CctvStaticCanvas intense={camStaticBurst > 0 || shift.camInterferenceSec > 0} />
              <div
                className="pointer-events-none absolute inset-0 z-10"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, rgba(244,236,216,0.06) 0px, rgba(244,236,216,0.06) 2px, transparent 2px, transparent 4px)',
                }}
                aria-hidden="true"
              />
              {(camStaticBurst > 0 || shift.camInterferenceSec > 0) && (
                <div
                  className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                  style={{ backgroundColor: 'rgba(159, 166, 201, 0.2)' }}
                  aria-hidden="true"
                >
                  <PixelBadge tone="gold">
                    {shift.camInterferenceSec > 0 ? 'SINAL INSTÁVEL' : 'SINCRONIZANDO...'}
                  </PixelBadge>
                </div>
              )}

              <div className="flex-1">
                <FnafCameraFeedScene
                  roomName={currentCamMeta.name}
                  tileType={currentCamMeta.tileType}
                  themeId={shift.pizzeriaTheme}
                  audioOnly={currentCamMeta.audioOnly}
                  presentAnimatronics={camPresent}
                  foxyStage={shift.foxyStage}
                  musicBoxPercent={shift.musicBoxPercent}
                  hasMusicBox={currentCamMeta.hasMusicBox}
                  isVent={currentCamMeta.isVent}
                  ventClosed={shift.ventClosed}
                />
              </div>

              {(currentCamMeta.hasMusicBox || shift.ai.puppet > 0) && (
                <div
                  className="p-2.5 border-t-[3px] flex items-center justify-between gap-3 relative z-20"
                  style={{ backgroundColor: QUIME_PALETTE.uiSurface, borderColor: QUIME_PALETTE.uiBorderMid }}
                >
                  <div className="flex items-center gap-2.5 flex-1">
                    <Music className="w-4 h-4 shrink-0" style={{ color: QUIME_PALETTE.uiViolet }} />
                    <div className="flex-1">
                      <div className="flex justify-between text-[10px] mb-1">
                        <span style={{ color: QUIME_PALETTE.uiViolet }}>Caixa de Música (Puppet)</span>
                        <span className="font-bold" style={{ color: QUIME_PALETTE.uiCream }}>
                          {Math.round(shift.musicBoxPercent)}%
                        </span>
                      </div>
                      <PixelProgressBar
                        value={shift.musicBoxPercent}
                        max={100}
                        tone={shift.musicBoxPercent < 30 ? 'rose' : 'violet'}
                        segments={14}
                        height={10}
                      />
                    </div>
                  </div>
                  <PixelButton tone="violet" size="xs" onClick={() => setShift((s) => (s ? windMusicBox(s, 22) : s))}>
                    Dar Corda
                  </PixelButton>
                </div>
              )}
            </div>

            {/* Interactive Floorplan Map */}
            <PixelPanel tone="default" className="md:col-span-4 p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiMuted }}>
                  Mapa • {shift.pizzeriaName}
                </span>
                <PixelButton tone="gold" size="xs" onClick={() => setShift((s) => (s ? { ...s, monitorOpen: false } : s))}>
                  Fechar
                </PixelButton>
              </div>

              <div
                className="relative flex-1 min-h-[210px] border-2 overflow-hidden"
                style={{ backgroundColor: QUIME_PALETTE.uiBg, borderColor: QUIME_PALETTE.uiBorderMid }}
              >
                {activeRooms.map((room) => {
                  const selected = shift.activeCam === room.id;
                  const occupied = getAnimatronicsInRoom(shift, room).length > 0;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => {
                        if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'cam', audioNodesRef.current); }
                        setCamStaticBurst((n) => n + 1);
                        setShift((s) => (s ? { ...s, activeCam: room.id as FnafRoomId } : s));
                      }}
                      style={{
                        left: `${room.mapX}%`,
                        top: `${room.mapY}%`,
                        transform: 'translate(-50%, -50%)',
                        backgroundColor: selected
                          ? QUIME_PALETTE.uiEmerald
                          : occupied
                            ? '#3B2814'
                            : QUIME_PALETTE.uiSurface,
                        borderColor: selected
                          ? QUIME_PALETTE.uiCream
                          : occupied
                            ? QUIME_PALETTE.uiGold
                            : QUIME_PALETTE.uiBorderMid,
                        color: selected ? QUIME_PALETTE.inkDeep : occupied ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiCream,
                      }}
                      title={room.name}
                      className={`absolute px-1.5 py-1 border-2 text-[9px] font-bold cursor-pointer ${selected ? 'z-10' : ''}`}
                    >
                      {room.code}
                    </button>
                  );
                })}

                <div
                  className="absolute left-1/2 bottom-2 -translate-x-1/2 px-2 py-0.5 border-2 text-[9px] font-bold"
                  style={{
                    backgroundColor: QUIME_PALETTE.uiSurfaceElevated,
                    borderColor: QUIME_PALETTE.uiBorderMid,
                    color: QUIME_PALETTE.uiCream,
                  }}
                >
                  VOCÊ
                </div>
              </div>

              <div className="pt-2 text-[10px] flex items-center justify-between" style={{ color: QUIME_PALETTE.uiMuted }}>
                <span>
                  Duto:{' '}
                  <strong style={{ color: shift.ventClosed ? QUIME_PALETTE.uiEmerald : QUIME_PALETTE.uiGold }}>
                    {shift.ventClosed ? 'Fechado' : 'Aberto'}
                  </strong>
                </span>
                <PixelButton
                  tone={shift.ventClosed ? 'emerald' : 'default'}
                  size="xs"
                  onClick={() =>
                    setShift((s) =>
                      s ? { ...s, ventClosed: !s.ventClosed, usageBars: computePowerUsageBars({ ...s, ventClosed: !s.ventClosed }) } : s
                    )
                  }
                >
                  {shift.ventClosed ? 'Abrir Duto' : 'Fechar Duto'}
                </PixelButton>
              </div>
            </PixelPanel>
          </div>
        )}

        {/* Bottom 3-Button Office Dock */}
        <div className="relative z-40 px-4 pb-3 flex items-center justify-center gap-2.5">
          <PixelButton
            tone={shift.ventClosed ? 'emerald' : 'default'}
            active={shift.ventClosed}
            size="sm"
            disabled={shift.phase !== 'playing'}
            onClick={() => {
              if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'door', audioNodesRef.current); }
              setShift((s) =>
                s && s.phase === 'playing'
                  ? {
                      ...s,
                      ventClosed: !s.ventClosed,
                      usageBars: computePowerUsageBars({ ...s, ventClosed: !s.ventClosed }),
                    }
                  : s
              );
            }}
          >
            <Wind className="w-4 h-4" />
            Duto [W]
          </PixelButton>

          <PixelButton
            tone={shift.maskOn ? 'gold' : 'default'}
            active={shift.maskOn}
            size="sm"
            disabled={shift.phase !== 'playing'}
            onClick={() =>
              setShift((s) =>
                s && s.phase === 'playing'
                  ? { ...s, maskOn: !s.maskOn, monitorOpen: false }
                  : s
              )
            }
          >
            <Shield className="w-4 h-4" />
            Máscara [F]
          </PixelButton>

          <PixelButton
            tone={shift.monitorOpen ? 'sky' : 'default'}
            active={shift.monitorOpen}
            size="sm"
            disabled={shift.phase !== 'playing'}
            onClick={() => {
              if (soundEnabled) { const ctx = ensureAudio(); if (ctx) playUiBlip(ctx, 'cam', audioNodesRef.current); }
              setShift((s) =>
                s && s.phase === 'playing'
                  ? {
                      ...s,
                      monitorOpen: !s.monitorOpen,
                      maskOn: false,
                      leftLightOn: false,
                      rightLightOn: false,
                      usageBars: computePowerUsageBars({ ...s, monitorOpen: !s.monitorOpen, leftLightOn: false, rightLightOn: false }),
                    }
                  : s
              );
            }}
          >
            <Eye className="w-4 h-4" />
            {shift.monitorOpen ? 'Fechar Monitor' : 'Monitor [Espaço]'}
          </PixelButton>
        </div>

        {/* Night Intro Card (12:00 AM - Noite X) */}
        {introNightLabel && shift.phase === 'playing' && (
          <button
            type="button"
            onClick={() => setIntroNightLabel(null)}
            className="absolute inset-0 z-50 flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
            style={{ backgroundColor: 'rgba(18, 15, 36, 0.96)' }}
          >
            <span className="text-3xl sm:text-4xl font-bold tracking-[0.2em]" style={{ color: QUIME_PALETTE.uiCream }}>
              12:00 AM
            </span>
            <span className="text-base sm:text-lg font-bold tracking-widest uppercase" style={{ color: QUIME_PALETTE.uiGold }}>
              {introNightLabel}
            </span>
            <span className="text-[11px] mt-3" style={{ color: QUIME_PALETTE.uiMuted }}>
              {shift.pizzeriaName} • Clique para pular
            </span>
          </button>
        )}

        {/* Jumpscare Overlay */}
        {shift.phase === 'jumpscare' && shift.jumpscareBy && (
          <div
            className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 text-center gap-4 overflow-hidden"
            style={{ backgroundColor: 'rgba(18, 15, 36, 0.96)' }}
          >
            <CctvStaticCanvas intense />
            <div className="relative z-20 w-44 h-44 sm:w-52 sm:h-52 border-[3px] overflow-hidden animate-bounce" style={{ borderColor: QUIME_PALETTE.uiRose }}>
              <FnafAnimatronicPortrait id={shift.jumpscareBy} scare />
            </div>
            <div className="relative z-20">
              <div className="inline-flex items-center gap-2 font-bold text-lg uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiRose }}>
                <Skull className="w-5 h-5" />
                GAME OVER — {killerMeta?.name ?? shift.jumpscareBy}
              </div>
              {killerMeta && (
                <p className="text-xs max-w-md mx-auto mt-1.5" style={{ color: QUIME_PALETTE.uiCream }}>
                  Dica: {killerMeta.mechanicTip}
                </p>
              )}
            </div>
            <div className="relative z-20 flex flex-wrap items-center justify-center gap-2.5">
              <PixelButton tone="rose" size="md" onClick={() => launchShift()}>
                Tentar Novamente
              </PixelButton>
              <PixelButton tone="violet" size="sm" onClick={() => setShowAtariMinigame(true)}>
                <Gamepad2 className="w-4 h-4" />
                Minigame 8-Bits
              </PixelButton>
              <PixelButton tone="default" size="sm" onClick={() => setShift(null)}>
                Menu UCN
              </PixelButton>
              {onExit && (
                <PixelButton tone="rose" size="sm" onClick={handleExit}>
                  Sair
                </PixelButton>
              )}
            </div>
          </div>
        )}

        {/* 6 AM Victory Overlay */}
        {shift.phase === 'victory' && (
          <div
            className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 text-center gap-4"
            style={{ backgroundColor: 'rgba(18, 15, 36, 0.96)' }}
          >
            <Trophy className="w-12 h-12" style={{ color: QUIME_PALETTE.uiGold }} />
            <div className="text-3xl font-bold tracking-widest" style={{ color: QUIME_PALETTE.uiGold }}>
              6:00 AM
            </div>
            <div className="text-xs" style={{ color: QUIME_PALETTE.uiCream }}>
              Você sobreviveu ao turno em <strong>{shift.pizzeriaName}</strong>!
            </div>
            <PixelBadge tone="gold">+{shift.ucnPoints.toLocaleString('pt-BR')} PTS UCN</PixelBadge>
            {newRecordAchieved && (
              <PixelBadge tone="emerald" className="animate-bounce">
                ★ NOVO RECORDE UCN! ★
              </PixelBadge>
            )}
            <div className="text-[11px]" style={{ color: QUIME_PALETTE.uiMuted }}>
              Recorde Atual: <strong style={{ color: QUIME_PALETTE.uiGold }}>{bestUcnPoints.toLocaleString('pt-BR')} PTS</strong>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
              {shift.nightNumber < 7 && (() => {
                const nextPreset = FNAF_NIGHT_PRESETS.find((p) => p.night === shift.nightNumber + 1);
                if (!nextPreset) return null;
                return (
                  <PixelButton
                    tone="emerald"
                    size="sm"
                    onClick={() => {
                      setSelectedNight(nextPreset.night);
                      setAi(nextPreset.ai);
                      launchShift(undefined, nextPreset.night, nextPreset.ai);
                    }}
                  >
                    Próxima ({nextPreset.label})
                  </PixelButton>
                );
              })()}
              <PixelButton tone="gold" size="sm" onClick={() => launchShift()}>
                Jogar Outro Turno
              </PixelButton>
              <PixelButton tone="violet" size="sm" onClick={() => setShowAtariMinigame(true)}>
                <Gamepad2 className="w-4 h-4" />
                Minigame 8-Bits
              </PixelButton>
              <PixelButton tone="default" size="sm" onClick={() => setShift(null)}>
                Menu
              </PixelButton>
              {onExit && (
                <PixelButton tone="rose" size="sm" onClick={handleExit}>
                  Sair
                </PixelButton>
              )}
            </div>
          </div>
        )}

        {showAtariMinigame && (
          <AtariLoreMinigame onClose={() => setShowAtariMinigame(false)} />
        )}
      </div>
    </div>
  );
};
