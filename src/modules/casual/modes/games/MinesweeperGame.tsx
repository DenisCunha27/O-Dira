import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  Bomb,
  Flag,
  Heart,
  LogOut,
  Radar,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  chordCell,
  clampCustomMinesweeperConfig,
  createEmptyMinesweeperBoard,
  cycleCellMark,
  MINESWEEPER_PRESETS,
  revealCell,
  type MinesweeperBoardState,
  type MinesweeperPresetId,
} from '../../../../shared/utils/minesweeperLogic';
import { AccessibleTooltip } from '../../../../shared/ui';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  hexWithAlpha,
} from '../../quime/quimePixelSystem';
import { PixelBadge, PixelButton, PixelPanel } from '../../quime/QuimePixelUi';

type DungeonItemType = 'radar' | 'potion' | 'shield';

type DifficultyRecordKey = 'iniciante' | 'intermediario' | 'experiente';

interface MinesweeperRecords {
  iniciante: number | null;
  intermediario: number | null;
  experiente: number | null;
}

interface MinesweeperGameProps {
  records: MinesweeperRecords;
  onNewRecord: (preset: DifficultyRecordKey, seconds: number) => void;
  onWin?: (preset: DifficultyRecordKey, seconds: number) => void;
  onExit?: () => void;
}

const MINESWEEPER_RECORDS_STORAGE_KEY = 'odira_minesweeper_records_v1';

const NUMBER_COLORS: Record<number, string> = {
  1: QUIME_PALETTE.uiSky,
  2: QUIME_PALETTE.uiEmerald,
  3: QUIME_PALETTE.uiRose,
  4: QUIME_PALETTE.uiViolet,
  5: QUIME_PALETTE.uiGold,
  6: QUIME_PALETTE.water[4],
  7: QUIME_PALETTE.neon[3],
  8: QUIME_PALETTE.uiCream,
};

// ========================
// Crisp 16x16 Pixel-Art Bunker Tático Sprites
// ========================
function PixelMineSvg({ blasted }: { blasted: boolean }) {
  const spike = blasted ? QUIME_PALETTE.fire[4] : QUIME_PALETTE.uiRose;
  const body = blasted ? QUIME_PALETTE.inkWine : QUIME_PALETTE.inkDeep;
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-4 h-4 pointer-events-none select-none"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      {/* Cardinal & diagonal spikes */}
      <rect x="7" y="1" width="2" height="2" fill={spike} />
      <rect x="7" y="13" width="2" height="2" fill={spike} />
      <rect x="1" y="7" width="2" height="2" fill={spike} />
      <rect x="13" y="7" width="2" height="2" fill={spike} />
      <rect x="3" y="3" width="2" height="2" fill={spike} />
      <rect x="11" y="3" width="2" height="2" fill={spike} />
      <rect x="3" y="11" width="2" height="2" fill={spike} />
      <rect x="11" y="11" width="2" height="2" fill={spike} />
      {/* Spherical pixel hull */}
      <rect x="5" y="3" width="6" height="10" fill={spike} />
      <rect x="3" y="5" width="10" height="6" fill={spike} />
      <rect x="5" y="4" width="6" height="8" fill={body} />
      <rect x="4" y="5" width="8" height="6" fill={body} />
      {/* Specular pixel glint */}
      <rect x="5" y="5" width="2" height="2" fill={QUIME_PALETTE.uiCream} />
      <rect x="8" y="8" width="2" height="2" fill={blasted ? QUIME_PALETTE.fire[3] : QUIME_PALETTE.stone[2]} />
    </svg>
  );
}

function PixelFlagSvg() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-4 h-4 pointer-events-none select-none"
      style={{
        imageRendering: 'pixelated',
        filter: `drop-shadow(1px 1px 0 ${QUIME_PALETTE.inkDeep})`,
      }}
      aria-hidden="true"
    >
      {/* Pennant */}
      <rect x="5" y="2" width="3" height="5" fill={QUIME_PALETTE.uiRose} />
      <rect x="8" y="3" width="3" height="3" fill={QUIME_PALETTE.uiRose} />
      <rect x="11" y="4" width="2" height="1" fill={QUIME_PALETTE.neon[3]} />
      <rect x="5" y="2" width="2" height="1" fill={QUIME_PALETTE.neon[3]} />
      {/* Steel pole */}
      <rect x="4" y="2" width="1" height="11" fill={QUIME_PALETTE.uiCream} />
      {/* Base */}
      <rect x="3" y="12" width="5" height="1" fill={QUIME_PALETTE.stone[3]} />
      <rect x="2" y="13" width="7" height="2" fill={QUIME_PALETTE.stone[2]} />
    </svg>
  );
}

function PixelQuestionSvg() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-3.5 h-3.5 pointer-events-none select-none"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      <rect x="5" y="2" width="6" height="2" fill={QUIME_PALETTE.uiGold} />
      <rect x="4" y="3" width="2" height="2" fill={QUIME_PALETTE.uiGold} />
      <rect x="10" y="3" width="2" height="4" fill={QUIME_PALETTE.uiGold} />
      <rect x="8" y="7" width="3" height="2" fill={QUIME_PALETTE.uiGold} />
      <rect x="7" y="8" width="2" height="2" fill={QUIME_PALETTE.uiGold} />
      <rect x="7" y="12" width="2" height="2" fill={QUIME_PALETTE.uiGold} />
    </svg>
  );
}

function PixelSkullSvg() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-4 h-4 pointer-events-none select-none"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      <rect x="4" y="2" width="8" height="2" fill={QUIME_PALETTE.neon[3]} />
      <rect x="3" y="4" width="10" height="6" fill={QUIME_PALETTE.neon[3]} />
      <rect x="4" y="10" width="8" height="2" fill={QUIME_PALETTE.uiRose} />
      <rect x="5" y="12" width="2" height="2" fill={QUIME_PALETTE.neon[3]} />
      <rect x="9" y="12" width="2" height="2" fill={QUIME_PALETTE.neon[3]} />
      {/* Eyes & nose */}
      <rect x="5" y="6" width="2" height="2" fill={QUIME_PALETTE.inkDeep} />
      <rect x="9" y="6" width="2" height="2" fill={QUIME_PALETTE.inkDeep} />
      <rect x="7" y="9" width="2" height="1" fill={QUIME_PALETTE.inkDeep} />
    </svg>
  );
}

function mergeRecords(propRecs: MinesweeperRecords, stored: Partial<MinesweeperRecords>): MinesweeperRecords {
  const bestOf = (a: number | null | undefined, b: number | null | undefined): number | null => {
    const validA = typeof a === 'number' && Number.isFinite(a) && a > 0 ? a : null;
    const validB = typeof b === 'number' && Number.isFinite(b) && b > 0 ? b : null;
    if (validA === null) return validB;
    if (validB === null) return validA;
    return Math.min(validA, validB);
  };
  return {
    iniciante: bestOf(propRecs.iniciante, stored.iniciante),
    intermediario: bestOf(propRecs.intermediario, stored.intermediario),
    experiente: bestOf(propRecs.experiente, stored.experiente),
  };
}

function loadLocalRecords(propRecs: MinesweeperRecords): MinesweeperRecords {
  try {
    const raw = localStorage.getItem(MINESWEEPER_RECORDS_STORAGE_KEY);
    if (!raw) return propRecs;
    const parsed = JSON.parse(raw) as Partial<MinesweeperRecords>;
    return mergeRecords(propRecs, parsed);
  } catch {
    return propRecs;
  }
}

export function MinesweeperGame({ records, onNewRecord, onWin, onExit }: MinesweeperGameProps) {
  const [preset, setPreset] = useState<MinesweeperPresetId>('iniciante');
  const [customRows, setCustomRows] = useState(12);
  const [customCols, setCustomCols] = useState(14);
  const [customMines, setCustomMines] = useState(25);
  const [flagMode, setFlagMode] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [localRecords, setLocalRecords] = useState<MinesweeperRecords>(() =>
    loadLocalRecords(records)
  );
  const [justSetRecord, setJustSetRecord] = useState(false);
  const [chainDetonated, setChainDetonated] = useState<Set<string>>(() => new Set());
  const [boardShaking, setBoardShaking] = useState(false);

  // Modo Dungeon Roguelike state
  const [dungeonMode, setDungeonMode] = useState(false);
  const [hearts, setHearts] = useState(3);
  const [hasShield, setHasShield] = useState(false);
  const [radarCharges, setRadarCharges] = useState(1);
  const [radarActive, setRadarActive] = useState(false);
  const [dungeonLog, setDungeonLog] = useState('Explore a masmorra! Monstros ocultos causam 1 coração de dano.');
  const [discoveredItems, setDiscoveredItems] = useState<Record<string, DungeonItemType>>({});

  const [board, setBoard] = useState<MinesweeperBoardState>(() =>
    createEmptyMinesweeperBoard(9, 9, 10)
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const chainTimersRef = useRef<number[]>([]);

  const clearChainTimers = useCallback(() => {
    for (const id of chainTimersRef.current) {
      window.clearTimeout(id);
    }
    chainTimersRef.current = [];
  }, []);

  // Cleanup AudioContext & pending chain timers on unmount
  useEffect(() => {
    return () => {
      clearChainTimers();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [clearChainTimers]);

  // Keep local records synced with incoming prop records
  useEffect(() => {
    setLocalRecords((prev) => mergeRecords(records, prev));
  }, [records]);

  const effectiveRecords = useMemo(
    () => mergeRecords(records, localRecords),
    [localRecords, records]
  );

  const playMineAudio = useCallback((kind: 'open' | 'flag' | 'win' | 'boom' | 'pop') => {
    try {
      if (typeof window === 'undefined') return;
      if (!audioCtxRef.current) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      const now = ctx.currentTime;
      if (kind === 'open') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(700, now + 0.05);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (kind === 'flag') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(560, now + 0.06);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.start(now);
        osc.stop(now + 0.07);
      } else if (kind === 'win') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.1);
        osc.frequency.setValueAtTime(784, now + 0.2);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.45);
      } else if (kind === 'pop') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.11);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.35);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.start(now);
        osc.stop(now + 0.38);
      }
    } catch {
      // Audio optional
    }
  }, []);

  const triggerChainExplosion = useCallback(
    (nextBoard: MinesweeperBoardState) => {
      clearChainTimers();
      let originR = Math.floor(nextBoard.rows / 2);
      let originC = Math.floor(nextBoard.cols / 2);
      const mineCoords: Array<{ r: number; c: number; key: string }> = [];

      for (let r = 0; r < nextBoard.rows; r++) {
        for (let c = 0; c < nextBoard.cols; c++) {
          const cell = nextBoard.cells[r][c];
          if (cell.exploded) {
            originR = r;
            originC = c;
          }
          if (cell.isMine) {
            mineCoords.push({ r, c, key: `${r}-${c}` });
          }
        }
      }

      const initialSet = new Set<string>([`${originR}-${originC}`]);
      setChainDetonated(initialSet);
      setBoardShaking(true);
      const shakeTimer = window.setTimeout(() => setBoardShaking(false), 380);
      chainTimersRef.current.push(shakeTimer);

      // Stagger radial chain detonations by distance from origin
      const sorted = mineCoords
        .map((m) => ({
          ...m,
          dist: Math.hypot(m.r - originR, m.c - originC),
        }))
        .sort((a, b) => a.dist - b.dist);

      let popCount = 0;
      for (const m of sorted) {
        if (m.r === originR && m.c === originC) continue;
        const delayMs = Math.min(950, Math.round(70 + m.dist * 58));
        const shouldSound = popCount < 7;
        popCount += 1;
        const tid = window.setTimeout(() => {
          setChainDetonated((prev) => {
            const next = new Set(prev);
            next.add(m.key);
            return next;
          });
          if (shouldSound) playMineAudio('pop');
        }, delayMs);
        chainTimersRef.current.push(tid);
      }
    },
    [clearChainTimers, playMineAudio]
  );

  const startPreset = useCallback(
    (nextPreset: MinesweeperPresetId, rows?: number, cols?: number, mines?: number) => {
      clearChainTimers();
      setChainDetonated(new Set());
      setBoardShaking(false);
      setJustSetRecord(false);
      setPreset(nextPreset);
      setElapsedSec(0);
      setHearts(3);
      setHasShield(false);
      setRadarCharges(1);
      setRadarActive(false);
      setDiscoveredItems({});
      setDungeonLog('Explore a masmorra! Monstros ocultos causam 1 coração de dano.');
      if (nextPreset === 'personalizado') {
        const cfg = clampCustomMinesweeperConfig(
          rows ?? customRows,
          cols ?? customCols,
          mines ?? customMines
        );
        setBoard(createEmptyMinesweeperBoard(cfg.rows, cfg.cols, cfg.mines));
      } else {
        const meta = MINESWEEPER_PRESETS.find((p) => p.id === nextPreset) || MINESWEEPER_PRESETS[0];
        setBoard(createEmptyMinesweeperBoard(meta.rows, meta.cols, meta.mines));
      }
    },
    [clearChainTimers, customRows, customCols, customMines]
  );

  // Running timer while actively playing
  useEffect(() => {
    if (board.status !== 'playing') return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => Math.min(999, s + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [board.status]);

  // Trigger record callback, local persistence & chain explosion upon transition
  const handleStatusTransition = useCallback(
    (prevStatus: MinesweeperBoardState['status'], next: MinesweeperBoardState) => {
      if (prevStatus !== 'won' && next.status === 'won') {
        playMineAudio('win');
        if (preset !== 'personalizado') {
          const finalSec = Math.max(1, elapsedSec);
          onWin?.(preset, finalSec);
          const cur = effectiveRecords[preset];
          if (cur === null || finalSec < cur) {
            setJustSetRecord(true);
            setLocalRecords((prev) => {
              const updated = { ...prev, [preset]: finalSec };
              try {
                localStorage.setItem(MINESWEEPER_RECORDS_STORAGE_KEY, JSON.stringify(updated));
              } catch {
                // ignore storage errors
              }
              return updated;
            });
            onNewRecord(preset, finalSec);
          }
        }
      } else if (prevStatus !== 'lost' && next.status === 'lost') {
        playMineAudio('boom');
        triggerChainExplosion(next);
      }
    },
    [effectiveRecords, elapsedSec, onNewRecord, onWin, playMineAudio, preset, triggerChainExplosion]
  );

  const maybeGrantDungeonLoot = useCallback((r: number, c: number) => {
    const key = `${r}-${c}`;
    const roll = Math.random();
    if (roll < 0.08) {
      setRadarCharges((v) => v + 1);
      setDiscoveredItems((prev) => ({ ...prev, [key]: 'radar' }));
      setDungeonLog('📡 Você encontrou um Radar 3×3! Ative na barra para escanear.');
    } else if (roll < 0.14) {
      setHearts((h) => Math.min(3, h + 1));
      setDiscoveredItems((prev) => ({ ...prev, [key]: 'potion' }));
      setDungeonLog('🧪 Poção de Vida encontrada! +1 coração restaurado.');
    } else if (roll < 0.2) {
      setHasShield(true);
      setDiscoveredItems((prev) => ({ ...prev, [key]: 'shield' }));
      setDungeonLog('🛡️ Escudo Arcano encontrado! Absorve o próximo ataque de monstro.');
    }
  }, []);

  const handleCellClick = (r: number, c: number) => {
    if (dungeonMode && radarActive && radarCharges > 0 && board.status === 'playing') {
      setRadarActive(false);
      setRadarCharges((v) => Math.max(0, v - 1));
      setBoard((prev) => {
        let cur = prev;
        let sealed = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= cur.rows || nc < 0 || nc >= cur.cols) continue;
            const cell = cur.cells[nr][nc];
            if (cell.revealed) continue;
            if (cell.isMine) {
              if (cell.mark !== 'flag') {
                cur = cycleCellMark(cur, nr, nc);
                sealed++;
              }
            } else {
              cur = revealCell(cur, nr, nc);
            }
          }
        }
        playMineAudio('win');
        setDungeonLog(`📡 Radar 3×3 concluído! ${sealed} monstro(s) selado(s) na área.`);
        handleStatusTransition(prev.status, cur);
        return cur;
      });
      return;
    }

    if (flagMode) {
      setBoard((prev) => {
        playMineAudio('flag');
        return cycleCellMark(prev, r, c);
      });
      return;
    }
    setBoard((prev) => {
      const target = prev.cells[r]?.[c];
      if (
        dungeonMode &&
        prev.status === 'playing' &&
        target &&
        !target.revealed &&
        target.mark !== 'flag' &&
        target.isMine
      ) {
        if (hasShield) {
          setHasShield(false);
          playMineAudio('flag');
          setDungeonLog('🛡️ Seu Escudo Arcano bloqueou o monstro e o selou!');
          return cycleCellMark(prev, r, c);
        }
        if (hearts > 1) {
          setHearts((h) => h - 1);
          setBoardShaking(true);
          window.setTimeout(() => setBoardShaking(false), 320);
          playMineAudio('pop');
          setDungeonLog(`👹 Monstro emboscou você! -1 coração (${hearts - 1} restante(s)). Monstro selado.`);
          return cycleCellMark(prev, r, c);
        }
        setHearts(0);
      }

      const next = revealCell(prev, r, c);
      if (next !== prev) {
        if (next.status === 'playing') {
          playMineAudio('open');
          if (dungeonMode) maybeGrantDungeonLoot(r, c);
        }
        handleStatusTransition(prev.status, next);
      }
      return next;
    });
  };

  const handleCellContextMenu = (e: MouseEvent, r: number, c: number) => {
    e.preventDefault();
    setBoard((prev) => {
      playMineAudio('flag');
      return cycleCellMark(prev, r, c);
    });
  };

  const handleCellChord = (r: number, c: number) => {
    setBoard((prev) => {
      const next = chordCell(prev, r, c);
      if (next !== prev) {
        if (next.status === 'playing') playMineAudio('open');
        handleStatusTransition(prev.status, next);
      }
      return next;
    });
  };

  const remainingMines = Math.max(-99, board.mineCount - board.flagsPlaced);
  const cellSizeClass =
    board.cols >= 24 ? 'w-6 h-6 text-[11px]' : board.cols >= 15 ? 'w-7 h-7 text-xs' : 'w-9 h-9 text-sm';

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell h-full overflow-y-auto px-4 py-5 flex flex-col items-center gap-3.5"
      style={{
        imageRendering: 'pixelated',
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiBg,
        color: QUIME_PALETTE.uiCream,
      }}
    >
      <style>{`
        @keyframes mine-flag-plant {
          0% { transform: translateY(-6px) scale(0.65); opacity: 0; }
          65% { transform: translateY(0) scale(1.12); opacity: 1; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        @keyframes mine-flag-wave {
          0%, 100% { transform: translateX(0); }
          50% { transform: translateX(1px); }
        }
        @keyframes mine-chain-blast {
          0% { transform: scale(0.75); box-shadow: 0 0 0 0 ${hexWithAlpha(QUIME_PALETTE.fire[3], 0.95)}; }
          45% { transform: scale(1.14); box-shadow: 0 0 0 3px ${hexWithAlpha(QUIME_PALETTE.uiRose, 0.9)}; }
          100% { transform: scale(1); box-shadow: 0 0 0 1px ${hexWithAlpha(QUIME_PALETTE.uiRose, 0.6)}; }
        }
        @keyframes mine-board-shake {
          0%, 100% { transform: translate(0, 0); }
          20% { transform: translate(-4px, 2px); }
          40% { transform: translate(4px, -3px); }
          60% { transform: translate(-3px, -2px); }
          80% { transform: translate(3px, 2px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .mine-anim-reduce { animation: none !important; transition: none !important; }
        }
      `}</style>

      {/* Bunker Tático Header & Presets */}
      <PixelPanel tone="wood" className="w-full max-w-4xl space-y-2.5">
        <div
          className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2"
          style={{ borderColor: QUIME_PALETTE.dirt[1] }}
        >
          <div className="flex items-center gap-2">
            <PixelBadge tone="gold">BUNKER</PixelBadge>
            <h3
              className="text-xs sm:text-sm font-bold uppercase tracking-wider"
              style={{ color: QUIME_PALETTE.uiGold }}
            >
              Bunker Tático · Menção Honrosa
            </h3>
          </div>
          <div
            className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums"
            style={{ color: QUIME_PALETTE.uiCream }}
          >
            <Trophy className="w-3.5 h-3.5" style={{ color: QUIME_PALETTE.uiGold }} />
            <span>Inic: {effectiveRecords.iniciante ? `${effectiveRecords.iniciante}s` : '—'}</span>
            <span aria-hidden="true">·</span>
            <span>Inter: {effectiveRecords.intermediario ? `${effectiveRecords.intermediario}s` : '—'}</span>
            <span aria-hidden="true">·</span>
            <span>Exp: {effectiveRecords.experiente ? `${effectiveRecords.experiente}s` : '—'}</span>
            {onExit && (
              <PixelButton
                tone="rose"
                size="xs"
                onClick={onExit}
                title="Voltar"
                className="ml-1"
              >
                <LogOut className="w-3 h-3" />
                Sair
              </PixelButton>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {MINESWEEPER_PRESETS.map((p) => (
            <PixelButton
              key={p.id}
              tone="gold"
              size="xs"
              active={preset === p.id}
              onClick={() => startPreset(p.id)}
              className="whitespace-nowrap"
            >
              {p.label}
            </PixelButton>
          ))}
          <PixelButton
            tone="gold"
            size="xs"
            active={preset === 'personalizado'}
            onClick={() => startPreset('personalizado')}
            className="whitespace-nowrap"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Personalizado</span>
          </PixelButton>

          <AccessibleTooltip content="Modo Dungeon Roguelike: 3 corações, monstros, Selos Arcanos e itens ocultos (Radar 3×3, Poção, Escudo)">
            <PixelButton
              tone="violet"
              size="xs"
              active={dungeonMode}
              onClick={() => {
                setDungeonMode((v) => !v);
                startPreset(preset);
              }}
              className="whitespace-nowrap"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Dungeon</span>
            </PixelButton>
          </AccessibleTooltip>
        </div>
      </PixelPanel>

      {/* Dungeon Roguelike Status Strip */}
      {dungeonMode && (
        <PixelPanel
          tone="violet"
          noPadding
          className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 font-bold" style={{ color: QUIME_PALETTE.uiRose }}>
              {Array.from({ length: 3 }, (_, i) => (
                <Heart
                  key={i}
                  className="w-3.5 h-3.5"
                  style={{
                    color: i < hearts ? QUIME_PALETTE.uiRose : QUIME_PALETTE.stone[1],
                    fill: i < hearts ? QUIME_PALETTE.uiRose : 'transparent',
                  }}
                />
              ))}
            </span>
            {hasShield && (
              <PixelBadge tone="sky">
                <Shield className="w-3 h-3" /> Escudo Ativo
              </PixelBadge>
            )}
            <AccessibleTooltip content="Ative e clique em qualquer célula para revelar seguros e selar monstros numa área 3×3">
              <PixelButton
                tone="sky"
                size="xs"
                active={radarActive}
                disabled={radarCharges <= 0 || board.status !== 'playing'}
                onClick={() => setRadarActive((v) => !v)}
              >
                <Radar className="w-3.5 h-3.5" />
                Radar 3×3 ({radarCharges})
              </PixelButton>
            </AccessibleTooltip>
          </div>
          <span className="text-[11px] font-bold" style={{ color: QUIME_PALETTE.uiCream }}>
            {dungeonLog}
          </span>
        </PixelPanel>
      )}

      {/* Custom grid controls */}
      {preset === 'personalizado' && (
        <PixelPanel
          tone="default"
          noPadding
          className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-xs"
        >
          <label className="flex items-center gap-1.5">
            <span style={{ color: QUIME_PALETTE.uiMuted }}>Linhas</span>
            <input
              type="number"
              min={5}
              max={24}
              value={customRows}
              onChange={(e) => setCustomRows(Number(e.target.value))}
              className="w-14 px-2 py-1 rounded-none border-2 tabular-nums"
              style={{
                backgroundColor: QUIME_PALETTE.inkDeep,
                borderColor: QUIME_PALETTE.uiBorderMid,
                color: QUIME_PALETTE.uiCream,
              }}
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span style={{ color: QUIME_PALETTE.uiMuted }}>Colunas</span>
            <input
              type="number"
              min={5}
              max={32}
              value={customCols}
              onChange={(e) => setCustomCols(Number(e.target.value))}
              className="w-14 px-2 py-1 rounded-none border-2 tabular-nums"
              style={{
                backgroundColor: QUIME_PALETTE.inkDeep,
                borderColor: QUIME_PALETTE.uiBorderMid,
                color: QUIME_PALETTE.uiCream,
              }}
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span style={{ color: QUIME_PALETTE.uiMuted }}>Minas</span>
            <input
              type="number"
              min={1}
              max={300}
              value={customMines}
              onChange={(e) => setCustomMines(Number(e.target.value))}
              className="w-16 px-2 py-1 rounded-none border-2 tabular-nums"
              style={{
                backgroundColor: QUIME_PALETTE.inkDeep,
                borderColor: QUIME_PALETTE.uiBorderMid,
                color: QUIME_PALETTE.uiCream,
              }}
            />
          </label>
          <PixelButton
            tone="gold"
            active
            size="xs"
            onClick={() => startPreset('personalizado', customRows, customCols, customMines)}
          >
            Aplicar grade
          </PixelButton>
        </PixelPanel>
      )}

      {/* Tactical Radar LED HUD Strip */}
      <PixelPanel
        tone="wood"
        noPadding
        className="flex flex-wrap items-center justify-center gap-3 px-4 py-2.5"
      >
        <div
          className="flex items-center gap-2 px-3 py-1 rounded-none border-2 tabular-nums text-base font-bold"
          style={{
            backgroundColor: QUIME_PALETTE.inkDeep,
            borderColor: QUIME_PALETTE.stone[1],
            color: QUIME_PALETTE.uiRose,
            boxShadow: `inset 2px 2px 0 ${QUIME_PALETTE.uiBorderDark}`,
          }}
        >
          <Bomb className="w-4 h-4" style={{ color: QUIME_PALETTE.uiRose }} />
          <span aria-label="Minas restantes">{String(remainingMines).padStart(3, '0')}</span>
        </div>

        <PixelButton
          tone="default"
          size="sm"
          onClick={() => startPreset(preset)}
          aria-label="Reiniciar Menção Honrosa"
          title="Nova partida"
        >
          <RotateCcw className="w-3.5 h-3.5" style={{ color: QUIME_PALETTE.uiGold }} />
          <span>
            {board.status === 'won'
              ? 'Vitória!'
              : board.status === 'lost'
                ? 'Explodiu'
                : 'Reiniciar'}
          </span>
        </PixelButton>

        <PixelButton
          tone={dungeonMode ? 'violet' : 'amber'}
          size="sm"
          active={flagMode}
          onClick={() => setFlagMode((v) => !v)}
          aria-pressed={flagMode}
          title="Alternar modo Bandeira / Abrir célula (ou use botão direito)"
        >
          {dungeonMode ? <Sparkles className="w-3.5 h-3.5" /> : <Flag className="w-3.5 h-3.5" />}
          <span>{dungeonMode ? 'Selo Arcano' : 'Bandeira'}</span>
        </PixelButton>

        <div
          className="flex items-center gap-1.5 px-3 py-1 rounded-none border-2 tabular-nums text-base font-bold"
          style={{
            backgroundColor: QUIME_PALETTE.inkDeep,
            borderColor: QUIME_PALETTE.stone[1],
            color: QUIME_PALETTE.uiEmerald,
            boxShadow: `inset 2px 2px 0 ${QUIME_PALETTE.uiBorderDark}`,
          }}
        >
          <span className="w-2 h-2 animate-pulse" style={{ backgroundColor: QUIME_PALETTE.uiEmerald }} aria-hidden="true" />
          <span aria-label="Tempo decorrido">{String(elapsedSec).padStart(3, '0')}s</span>
        </div>

        {board.status === 'ready' && (
          <PixelBadge tone="emerald">
            <ShieldCheck className="w-3.5 h-3.5" />
            Zero Guess inicial
          </PixelBadge>
        )}
      </PixelPanel>

      {/* Victory / New Record Banner */}
      {board.status === 'won' && (
        <PixelPanel tone="emerald" noPadding className="px-4 py-2 text-xs font-bold flex items-center gap-2">
          <Trophy className="w-4 h-4" style={{ color: QUIME_PALETTE.uiGold }} />
          <span>Campo limpo em {elapsedSec}s!</span>
          {justSetRecord && <PixelBadge tone="gold">Novo Recorde!</PixelBadge>}
        </PixelPanel>
      )}

      {/* Pixel-Art Bunker Tático Beveled Board Viewport */}
      <div className="max-w-full overflow-x-auto pb-2">
        <div
          role="grid"
          aria-label="Tabuleiro de Menção Honrosa"
          className="mine-anim-reduce relative inline-grid gap-0.5 p-3 rounded-none border-[3px] select-none"
          style={{
            gridTemplateColumns: `repeat(${board.cols}, minmax(0, 1fr))`,
            backgroundColor: QUIME_PALETTE.uiBg,
            borderColor: QUIME_PALETTE.dirt[2],
            boxShadow: `inset 2px 2px 0 ${QUIME_PALETTE.dirt[3]}44, 6px 6px 0 ${QUIME_PALETTE.inkDeep}`,
            animation: boardShaking ? 'mine-board-shake 340ms steps(4)' : undefined,
          }}
        >
          {/* Bunker corner bolts */}
          <span className="pointer-events-none absolute top-1 left-1 w-1.5 h-1.5" style={{ backgroundColor: QUIME_PALETTE.uiGold }} />
          <span className="pointer-events-none absolute top-1 right-1 w-1.5 h-1.5" style={{ backgroundColor: QUIME_PALETTE.uiGold }} />
          <span className="pointer-events-none absolute bottom-1 left-1 w-1.5 h-1.5" style={{ backgroundColor: QUIME_PALETTE.uiGold }} />
          <span className="pointer-events-none absolute bottom-1 right-1 w-1.5 h-1.5" style={{ backgroundColor: QUIME_PALETTE.uiGold }} />

          {board.cells.map((row, rIdx) =>
            row.map((cell, cIdx) => {
              const key = `${rIdx}-${cIdx}`;
              const isChainBlasted = cell.isMine && chainDetonated.has(key);
              const cellStyle = cell.exploded
                ? {
                    backgroundColor: QUIME_PALETTE.fire[1],
                    color: QUIME_PALETTE.uiCream,
                    borderColor: QUIME_PALETTE.fire[4],
                    boxShadow: `inset 0 0 0 2px ${QUIME_PALETTE.fire[3]}`,
                  }
                : isChainBlasted
                  ? {
                      backgroundColor: QUIME_PALETTE.inkWine,
                      color: QUIME_PALETTE.uiCream,
                      borderColor: QUIME_PALETTE.uiRose,
                    }
                  : cell.revealed
                    ? {
                        backgroundColor: QUIME_PALETTE.inkDeep,
                        borderColor: QUIME_PALETTE.stone[0],
                      }
                    : {
                        backgroundColor: QUIME_PALETTE.stone[1],
                        borderTopColor: QUIME_PALETTE.stone[3],
                        borderLeftColor: QUIME_PALETTE.stone[3],
                        borderBottomColor: QUIME_PALETTE.inkDeep,
                        borderRightColor: QUIME_PALETTE.stone[0],
                      };

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleCellClick(rIdx, cIdx)}
                  onDoubleClick={() => handleCellChord(rIdx, cIdx)}
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      handleCellChord(rIdx, cIdx);
                    }
                  }}
                  onContextMenu={(e) => handleCellContextMenu(e, rIdx, cIdx)}
                  style={{
                    ...cellStyle,
                    ...(isChainBlasted ? { animation: 'mine-chain-blast 320ms steps(4) forwards' } : {}),
                  }}
                  aria-label={`Linha ${rIdx + 1} Coluna ${cIdx + 1}${
                    cell.revealed
                      ? cell.isMine
                        ? ' Mina'
                        : cell.adjacentMines > 0
                          ? ` ${cell.adjacentMines} minas vizinhas`
                          : ' Vazia'
                      : cell.mark === 'flag'
                        ? ' Bandeira'
                        : cell.mark === 'question'
                          ? ' Interrogação'
                          : ' Fechada'
                  }`}
                  className={`${cellSizeClass} rounded-none border-2 flex items-center justify-center font-bold tabular-nums transition-colors ${
                    !cell.revealed ? 'cursor-pointer hover:brightness-110 active:brightness-90' : ''
                  }`}
                >
                  {cell.revealed ? (
                    cell.isMine ? (
                      dungeonMode ? (
                        <PixelSkullSvg />
                      ) : (
                        <PixelMineSvg blasted={Boolean(cell.exploded || isChainBlasted)} />
                      )
                    ) : cell.adjacentMines > 0 ? (
                      <span
                        style={{
                          color: NUMBER_COLORS[cell.adjacentMines] || QUIME_PALETTE.uiCream,
                          textShadow: `1px 1px 0 ${QUIME_PALETTE.inkDeep}`,
                        }}
                      >
                        {cell.adjacentMines}
                      </span>
                    ) : dungeonMode && discoveredItems[key] ? (
                      <span className="text-[11px]" aria-hidden="true">
                        {discoveredItems[key] === 'radar'
                          ? '📡'
                          : discoveredItems[key] === 'potion'
                            ? '🧪'
                            : '🛡️'}
                      </span>
                    ) : null
                  ) : cell.mark === 'flag' ? (
                    dungeonMode ? (
                      <Sparkles className="w-3.5 h-3.5" style={{ color: QUIME_PALETTE.uiViolet }} />
                    ) : (
                      <span
                        className="mine-anim-reduce inline-flex items-center justify-center"
                        style={{
                          animation:
                            'mine-flag-plant 200ms steps(4) forwards, mine-flag-wave 1.4s 220ms steps(2) infinite',
                          transformOrigin: '30% 85%',
                        }}
                      >
                        <PixelFlagSvg />
                      </span>
                    )
                  ) : cell.mark === 'question' ? (
                    <PixelQuestionSvg />
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </div>

      <p className="text-[10px] text-center" style={{ color: QUIME_PALETTE.uiMuted }}>
        Clique esquerdo abre · Botão direito marca bandeira ou dúvida (?) · Duplo clique no número faz abertura rápida (Chording) · 1º clique sempre seguro (Zero Guess)
      </p>
    </div>
  );
}
