import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Flag, Pickaxe, Radar, RotateCcw, Shield, Sparkles, Swords, Trophy } from 'lucide-react';
import { PixelIconButton } from '../components/PixelUi';
import { PLAYER_SEAT_PALETTE } from './minigameMultiplayerService';
import { useMinigameStationContext } from './useMinigameStationSession';
import '../quime.css';

type PresetKey = 'iniciante' | 'medio' | 'mestre';
type GameStatus = 'idle' | 'playing' | 'won' | 'lost';
type CellMark = 'none' | 'flag' | 'question';
type DungeonLootKind = 'radar' | 'potion' | 'shield';

interface PresetConfig {
  key: PresetKey;
  label: string;
  size: number;
  mines: number;
}

interface CellState {
  isMine: boolean;
  isRevealed: boolean;
  mark: CellMark;
  markedBySeat?: number;
  adjacentMines: number;
  exploded: boolean;
  loot?: DungeonLootKind;
}

interface MinesweeperOnlineState {
  preset: PresetKey;
  dungeonMode: boolean;
  board: CellState[];
  status: GameStatus;
  elapsedSec: number;
  hearts: number;
  hasShield: boolean;
  radarCharges: number;
  dungeonLog: string;
  clearedBySeat: Record<number, number>;
}

type RecordsMap = Record<PresetKey, number | null>;

const PRESETS: Record<PresetKey, PresetConfig> = {
  iniciante: { key: 'iniciante', label: 'Iniciante 9×9', size: 9, mines: 10 },
  medio: { key: 'medio', label: 'Médio 12×12', size: 12, mines: 22 },
  mestre: { key: 'mestre', label: 'Mestre 16×16', size: 16, mines: 40 },
};

const PRESET_ORDER: ReadonlyArray<PresetKey> = ['iniciante', 'medio', 'mestre'];
const RECORDS_STORAGE_KEY = 'quime_minesweeper_records_v1';

const NUMBER_COLOR_CLASSES: Record<number, string> = {
  1: 'text-sky-300',
  2: 'text-emerald-400',
  3: 'text-rose-400',
  4: 'text-violet-300',
  5: 'text-amber-300',
  6: 'text-teal-300',
  7: 'text-fuchsia-300',
  8: 'text-stone-200',
};

function readStoredRecords(): RecordsMap {
  const empty: RecordsMap = { iniciante: null, medio: null, mestre: null };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<Record<PresetKey, unknown>>;
    const sanitize = (v: unknown): number | null =>
      typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null;
    return {
      iniciante: sanitize(parsed.iniciante),
      medio: sanitize(parsed.medio),
      mestre: sanitize(parsed.mestre),
    };
  } catch {
    return empty;
  }
}

function writeStoredRecords(records: RecordsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage errors in private contexts
  }
}

function createEmptyBoard(size: number): CellState[] {
  return Array.from({ length: size * size }, () => ({
    isMine: false,
    isRevealed: false,
    mark: 'none',
    adjacentMines: 0,
    exploded: false,
  }));
}

function getNeighborIndices(index: number, size: number): number[] {
  const row = Math.floor(index / size);
  const col = index % size;
  const neighbors: number[] = [];

  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        neighbors.push(nr * size + nc);
      }
    }
  }
  return neighbors;
}

function populateMinesSafely(
  baseBoard: readonly CellState[],
  size: number,
  minesCount: number,
  safeIndex: number,
): CellState[] {
  const next = baseBoard.map((cell) => ({ ...cell }));
  const protectedSet = new Set<number>([safeIndex, ...getNeighborIndices(safeIndex, size)]);

  const candidates: number[] = [];
  for (let i = 0; i < next.length; i++) {
    if (!protectedSet.has(i)) candidates.push(i);
  }

  if (candidates.length < minesCount) {
    candidates.length = 0;
    for (let i = 0; i < next.length; i++) {
      if (i !== safeIndex) candidates.push(i);
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  for (let m = 0; m < minesCount; m++) {
    const idx = candidates[m];
    if (idx !== undefined) {
      next[idx].isMine = true;
    }
  }

  for (let i = 0; i < next.length; i++) {
    if (next[i].isMine) continue;
    let count = 0;
    for (const nIdx of getNeighborIndices(i, size)) {
      if (next[nIdx].isMine) count++;
    }
    next[i].adjacentMines = count;
  }

  return next;
}

function floodReveal(board: CellState[], startIndex: number, size: number): void {
  const queue: number[] = [startIndex];
  const visited = new Set<number>([startIndex]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;

    const cell = board[current];
    if (!cell || cell.isRevealed || cell.mark === 'flag' || cell.isMine) continue;

    cell.isRevealed = true;
    cell.mark = 'none';

    if (cell.adjacentMines === 0) {
      for (const nIdx of getNeighborIndices(current, size)) {
        if (!visited.has(nIdx) && !board[nIdx].isRevealed && board[nIdx].mark !== 'flag') {
          visited.add(nIdx);
          queue.push(nIdx);
        }
      }
    }
  }
}

function PixelMineSvg({ blasted }: { blasted: boolean }) {
  const spike = blasted ? '#fb923c' : '#f87171';
  const body = blasted ? '#7f1d1d' : '#090705';
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-3.5 h-3.5 sm:w-4 sm:h-4 pointer-events-none select-none"
      aria-hidden="true"
    >
      <rect x="7" y="1" width="2" height="2" fill={spike} />
      <rect x="7" y="13" width="2" height="2" fill={spike} />
      <rect x="1" y="7" width="2" height="2" fill={spike} />
      <rect x="13" y="7" width="2" height="2" fill={spike} />
      <rect x="3" y="3" width="2" height="2" fill={spike} />
      <rect x="11" y="3" width="2" height="2" fill={spike} />
      <rect x="3" y="11" width="2" height="2" fill={spike} />
      <rect x="11" y="11" width="2" height="2" fill={spike} />
      <rect x="5" y="3" width="6" height="10" fill={spike} />
      <rect x="3" y="5" width="10" height="6" fill={spike} />
      <rect x="5" y="4" width="6" height="8" fill={body} />
      <rect x="4" y="5" width="8" height="6" fill={body} />
      <rect x="5" y="5" width="2" height="2" fill="#fef3c7" />
    </svg>
  );
}

function PixelFlagSvg() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-3.5 h-3.5 sm:w-4 sm:h-4 pointer-events-none select-none"
      aria-hidden="true"
    >
      <rect x="5" y="2" width="3" height="5" fill="#f43f5e" />
      <rect x="8" y="3" width="3" height="3" fill="#f43f5e" />
      <rect x="11" y="4" width="2" height="1" fill="#fda4af" />
      <rect x="5" y="2" width="2" height="1" fill="#fda4af" />
      <rect x="4" y="2" width="1" height="11" fill="#fef3c7" />
      <rect x="3" y="12" width="5" height="1" fill="#a8a29e" />
      <rect x="2" y="13" width="7" height="2" fill="#78716c" />
    </svg>
  );
}

function PixelSealSvg() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-3.5 h-3.5 sm:w-4 sm:h-4 pointer-events-none select-none"
      aria-hidden="true"
    >
      <rect x="7" y="2" width="2" height="2" fill="#e9d5ff" />
      <rect x="5" y="4" width="6" height="2" fill="#c084fc" />
      <rect x="3" y="6" width="10" height="4" fill="#a855f7" />
      <rect x="6" y="7" width="4" height="2" fill="#fef3c7" />
      <rect x="5" y="10" width="6" height="2" fill="#c084fc" />
      <rect x="7" y="12" width="2" height="2" fill="#7e22ce" />
    </svg>
  );
}

function PixelQuestionSvg() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-3.5 h-3.5 pointer-events-none select-none"
      aria-hidden="true"
    >
      <rect x="5" y="2" width="6" height="2" fill="#fbbf24" />
      <rect x="4" y="3" width="2" height="2" fill="#fbbf24" />
      <rect x="10" y="3" width="2" height="4" fill="#fbbf24" />
      <rect x="8" y="7" width="3" height="2" fill="#fbbf24" />
      <rect x="7" y="8" width="2" height="2" fill="#fbbf24" />
      <rect x="7" y="12" width="2" height="2" fill="#fbbf24" />
    </svg>
  );
}

function PixelSkullSvg() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-3.5 h-3.5 sm:w-4 sm:h-4 pointer-events-none select-none"
      aria-hidden="true"
    >
      <rect x="4" y="2" width="8" height="2" fill="#fda4af" />
      <rect x="3" y="4" width="10" height="6" fill="#fda4af" />
      <rect x="4" y="10" width="8" height="2" fill="#f43f5e" />
      <rect x="5" y="12" width="2" height="2" fill="#fda4af" />
      <rect x="9" y="12" width="2" height="2" fill="#fda4af" />
      <rect x="5" y="6" width="2" height="2" fill="#090705" />
      <rect x="9" y="6" width="2" height="2" fill="#090705" />
      <rect x="7" y="9" width="2" height="1" fill="#090705" />
    </svg>
  );
}

function PixelHeartSvg({ filled }: { filled: boolean }) {
  const outer = filled ? '#f43f5e' : '#3c2d21';
  const shine = filled ? '#fecdd3' : '#261c15';
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-3.5 h-3.5 pointer-events-none select-none"
      aria-hidden="true"
    >
      <rect x="2" y="4" width="5" height="3" fill={outer} />
      <rect x="9" y="4" width="5" height="3" fill={outer} />
      <rect x="3" y="3" width="3" height="1" fill={outer} />
      <rect x="10" y="3" width="3" height="1" fill={outer} />
      <rect x="2" y="7" width="12" height="3" fill={outer} />
      <rect x="4" y="10" width="8" height="2" fill={outer} />
      <rect x="6" y="12" width="4" height="2" fill={outer} />
      <rect x="7" y="14" width="2" height="1" fill={outer} />
      <rect x="3" y="5" width="2" height="2" fill={shine} />
    </svg>
  );
}

function PixelLootSvg({ kind }: { kind: DungeonLootKind }) {
  if (kind === 'radar') {
    return (
      <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-3 h-3 pointer-events-none" aria-hidden="true">
        <rect x="3" y="3" width="10" height="10" fill="#0c4a6e" />
        <rect x="5" y="5" width="6" height="6" fill="#38bdf8" />
        <rect x="7" y="7" width="2" height="2" fill="#fef3c7" />
      </svg>
    );
  }
  if (kind === 'potion') {
    return (
      <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-3 h-3 pointer-events-none" aria-hidden="true">
        <rect x="6" y="2" width="4" height="2" fill="#d6d3d1" />
        <rect x="7" y="4" width="2" height="2" fill="#fef3c7" />
        <rect x="4" y="6" width="8" height="7" fill="#f43f5e" />
        <rect x="5" y="7" width="2" height="3" fill="#fecdd3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-3 h-3 pointer-events-none" aria-hidden="true">
      <rect x="3" y="2" width="10" height="6" fill="#38bdf8" />
      <rect x="4" y="8" width="8" height="3" fill="#0284c7" />
      <rect x="6" y="11" width="4" height="3" fill="#0369a1" />
      <rect x="5" y="4" width="2" height="4" fill="#e0f2fe" />
    </svg>
  );
}

export function MinesweeperMinigame() {
  const stationCtx = useMinigameStationContext();
  const [preset, setPreset] = useState<PresetKey>('iniciante');
  const config = PRESETS[preset];

  const [board, setBoard] = useState<CellState[]>(() => createEmptyBoard(config.size));
  const [status, setStatus] = useState<GameStatus>('idle');
  const [flagMode, setFlagMode] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [records, setRecords] = useState<RecordsMap>(() => readStoredRecords());
  const [justSetRecord, setJustSetRecord] = useState(false);
  const [clearedBySeat, setClearedBySeat] = useState<Record<number, number>>({});

  // Dungeon Roguelike state
  const [dungeonMode, setDungeonMode] = useState(false);
  const [hearts, setHearts] = useState(3);
  const [hasShield, setHasShield] = useState(false);
  const [radarCharges, setRadarCharges] = useState(1);
  const [radarActive, setRadarActive] = useState(false);
  const [boardShaking, setBoardShaking] = useState(false);
  const [dungeonLog, setDungeonLog] = useState(
    'Masmorra ativa: 3 corações. Busque Radar, Poção e Escudo.',
  );

  const appliedRemoteSeqRef = useRef(0);
  const isOnline = stationCtx.onlineActive;
  const canActOnline = !isOnline || (stationCtx.mySeatIndex >= 0 && !stationCtx.isSpectator);

  const flagCount = board.reduce((acc, cell) => acc + (cell.mark === 'flag' ? 1 : 0), 0);
  const remainingMines = config.mines - flagCount;
  const revealedSafeCount = board.reduce(
    (acc, cell) => acc + (cell.isRevealed && !cell.isMine ? 1 : 0),
    0,
  );
  const totalSafeCells = config.size * config.size - config.mines;

  // Running timer while playing (Host authoritative when Online)
  useEffect(() => {
    if (status !== 'playing') return;
    if (isOnline && !stationCtx.isHost) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => Math.min(999, prev + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOnline, stationCtx.isHost, status]);

  // Hydrate non-host from online station state
  useEffect(() => {
    if (!isOnline || !stationCtx.station?.stateJson) return;
    if (stationCtx.isHost && appliedRemoteSeqRef.current > 0) return;
    if (stationCtx.station.stateSeq <= appliedRemoteSeqRef.current) return;
    try {
      const parsed = JSON.parse(stationCtx.station.stateJson) as MinesweeperOnlineState;
      if (!parsed || !Array.isArray(parsed.board)) return;
      appliedRemoteSeqRef.current = stationCtx.station.stateSeq;
      setPreset(parsed.preset);
      setDungeonMode(Boolean(parsed.dungeonMode));
      setBoard(parsed.board);
      setStatus(parsed.status);
      setElapsedSec(parsed.elapsedSec ?? 0);
      setHearts(parsed.hearts ?? 3);
      setHasShield(Boolean(parsed.hasShield));
      setRadarCharges(parsed.radarCharges ?? 1);
      setDungeonLog(parsed.dungeonLog ?? '');
      setClearedBySeat(parsed.clearedBySeat ?? {});
    } catch {
      // ignore malformed remote payload
    }
  }, [
    isOnline,
    stationCtx.isHost,
    stationCtx.station?.stateJson,
    stationCtx.station?.stateSeq,
  ]);

  // Host publishes authoritative state
  useEffect(() => {
    if (!isOnline || !stationCtx.isHost) return;
    const payload: MinesweeperOnlineState = {
      preset,
      dungeonMode,
      board,
      status,
      elapsedSec,
      hearts,
      hasShield,
      radarCharges,
      dungeonLog,
      clearedBySeat,
    };
    const st =
      status === 'won' || status === 'lost'
        ? 'finished'
        : status === 'playing' || stationCtx.seats.length >= 2
          ? 'playing'
          : 'waiting';
    stationCtx.publishHostState(st, payload);
  }, [
    board,
    clearedBySeat,
    dungeonLog,
    dungeonMode,
    elapsedSec,
    hasShield,
    hearts,
    isOnline,
    preset,
    radarCharges,
    stationCtx,
    status,
  ]);

  const recordWin = useCallback(
    (targetPreset: PresetKey, seconds: number) => {
      const finalSec = Math.max(1, seconds);
      setRecords((prev) => {
        const current = prev[targetPreset];
        if (current !== null && finalSec >= current) return prev;
        const updated: RecordsMap = { ...prev, [targetPreset]: finalSec };
        writeStoredRecords(updated);
        setJustSetRecord(true);
        return updated;
      });
    },
    [],
  );

  const resetGame = useCallback(
    (nextPreset?: PresetKey, nextDungeon?: boolean) => {
      const targetPreset = nextPreset ?? preset;
      const targetConfig = PRESETS[targetPreset];
      const targetDungeon = nextDungeon ?? dungeonMode;
      setPreset(targetPreset);
      setDungeonMode(targetDungeon);
      setBoard(createEmptyBoard(targetConfig.size));
      setStatus('idle');
      setFlagMode(false);
      setElapsedSec(0);
      setJustSetRecord(false);
      setHearts(3);
      setHasShield(false);
      setRadarCharges(1);
      setRadarActive(false);
      setBoardShaking(false);
      setClearedBySeat({});
      setDungeonLog('Masmorra ativa: 3 corações. Busque Radar, Poção e Escudo.');
    },
    [dungeonMode, preset],
  );

  const triggerShake = useCallback(() => {
    setBoardShaking(true);
    window.setTimeout(() => setBoardShaking(false), 320);
  }, []);

  const maybeGrantDungeonLoot = useCallback((targetCell: CellState) => {
    const roll = Math.random();
    if (roll < 0.08) {
      setRadarCharges((v) => v + 1);
      if (targetCell.adjacentMines === 0) targetCell.loot = 'radar';
      setDungeonLog('Loot: Radar 3×3 (+1 carga) encontrado!');
    } else if (roll < 0.14) {
      setHearts((h) => Math.min(3, h + 1));
      if (targetCell.adjacentMines === 0) targetCell.loot = 'potion';
      setDungeonLog('Loot: Poção de Vida (+1 coração)!');
    } else if (roll < 0.2) {
      setHasShield(true);
      if (targetCell.adjacentMines === 0) targetCell.loot = 'shield';
      setDungeonLog('Loot: Escudo Arcano ativado!');
    }
  }, []);

  const cycleMarkAtForSeat = useCallback(
    (index: number, seatIdx: number) => {
      if (status === 'won' || status === 'lost') return;
      setBoard((prev) => {
        const target = prev[index];
        if (!target || target.isRevealed) return prev;
        const next = prev.map((cell) => ({ ...cell }));
        const cur = next[index].mark;
        const nextMark: CellMark =
          cur === 'none' ? 'flag' : cur === 'flag' ? 'question' : 'none';
        next[index].mark = nextMark;
        next[index].markedBySeat = nextMark === 'none' ? undefined : seatIdx;
        return next;
      });
    },
    [status],
  );

  const cycleMarkAt = (index: number) => {
    if (!canActOnline) return;
    if (isOnline && !stationCtx.isHost) {
      stationCtx.sendClientAction('ms_mark', { index });
      return;
    }
    cycleMarkAtForSeat(index, Math.max(0, stationCtx.mySeatIndex));
  };

  const finalizeIfWon = useCallback(
    (workingBoard: CellState[]): boolean => {
      const safeRevealed = workingBoard.reduce(
        (acc, cell) => acc + (cell.isRevealed && !cell.isMine ? 1 : 0),
        0,
      );
      if (safeRevealed >= totalSafeCells) {
        for (const cell of workingBoard) {
          if (cell.isMine) cell.mark = 'flag';
        }
        setBoard(workingBoard);
        setStatus('won');
        recordWin(preset, elapsedSec);
        return true;
      }
      return false;
    },
    [elapsedSec, preset, recordWin, totalSafeCells],
  );

  const executeRadarAtForSeat = useCallback(
    (centerIndex: number, seatIdx: number) => {
      if (!dungeonMode || radarCharges <= 0 || status !== 'playing') return;

      const beforeRevealed = board.reduce(
        (acc, c) => acc + (c.isRevealed && !c.isMine ? 1 : 0),
        0,
      );
      const workingBoard = board.map((cell) => ({ ...cell }));
      const centerRow = Math.floor(centerIndex / config.size);
      const centerCol = centerIndex % config.size;
      let sealedCount = 0;

      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = centerRow + dr;
          const nc = centerCol + dc;
          if (nr < 0 || nr >= config.size || nc < 0 || nc >= config.size) continue;
          const idx = nr * config.size + nc;
          const cell = workingBoard[idx];
          if (!cell || cell.isRevealed) continue;
          if (cell.isMine) {
            if (cell.mark !== 'flag') {
              cell.mark = 'flag';
              cell.markedBySeat = seatIdx;
              sealedCount++;
            }
          } else {
            floodReveal(workingBoard, idx, config.size);
          }
        }
      }

      const afterRevealed = workingBoard.reduce(
        (acc, c) => acc + (c.isRevealed && !c.isMine ? 1 : 0),
        0,
      );
      if (afterRevealed > beforeRevealed) {
        setClearedBySeat((prev) => ({
          ...prev,
          [seatIdx]: (prev[seatIdx] ?? 0) + (afterRevealed - beforeRevealed),
        }));
      }

      setRadarActive(false);
      setRadarCharges((v) => Math.max(0, v - 1));
      setDungeonLog(`Radar 3×3: ${sealedCount} monstro(s) selado(s) na área!`);

      if (!finalizeIfWon(workingBoard)) {
        setBoard(workingBoard);
      }
    },
    [board, config.size, dungeonMode, finalizeIfWon, radarCharges, status],
  );

  const revealAtForSeat = useCallback(
    (index: number, seatIdx: number) => {
      if (status === 'won' || status === 'lost') return;

      const currentCell = board[index];
      if (!currentCell || currentCell.isRevealed || currentCell.mark === 'flag') return;

      const wasIdle = status === 'idle';
      const beforeRevealed = board.reduce(
        (acc, c) => acc + (c.isRevealed && !c.isMine ? 1 : 0),
        0,
      );
      const workingBoard = wasIdle
        ? populateMinesSafely(board, config.size, config.mines, index)
        : board.map((cell) => ({ ...cell }));

      const target = workingBoard[index];
      if (!target) return;

      if (target.isMine) {
        if (dungeonMode && !wasIdle) {
          if (hasShield) {
            setHasShield(false);
            target.mark = 'flag';
            target.markedBySeat = seatIdx;
            setBoard(workingBoard);
            setDungeonLog('Escudo Arcano bloqueou o monstro e selou a casa!');
            return;
          }
          if (hearts > 1) {
            const nextHearts = hearts - 1;
            setHearts(nextHearts);
            target.mark = 'flag';
            target.markedBySeat = seatIdx;
            setBoard(workingBoard);
            triggerShake();
            setDungeonLog(`Monstro! -1 coração (${nextHearts} restante(s)) · Casa selada.`);
            return;
          }
          setHearts(0);
        }

        target.exploded = true;
        for (const cell of workingBoard) {
          if (cell.isMine) cell.isRevealed = true;
        }
        setBoard(workingBoard);
        setStatus('lost');
        if (dungeonMode) {
          setDungeonLog('Sem corações! A masmorra desabou.');
        }
        return;
      }

      floodReveal(workingBoard, index, config.size);
      const afterRevealed = workingBoard.reduce(
        (acc, c) => acc + (c.isRevealed && !c.isMine ? 1 : 0),
        0,
      );
      if (afterRevealed > beforeRevealed) {
        setClearedBySeat((prev) => ({
          ...prev,
          [seatIdx]: (prev[seatIdx] ?? 0) + (afterRevealed - beforeRevealed),
        }));
      }

      if (finalizeIfWon(workingBoard)) return;

      if (dungeonMode && !wasIdle) {
        maybeGrantDungeonLoot(target);
      }

      setBoard(workingBoard);
      setStatus('playing');
    },
    [
      board,
      config.mines,
      config.size,
      dungeonMode,
      finalizeIfWon,
      hasShield,
      hearts,
      maybeGrantDungeonLoot,
      status,
      triggerShake,
    ],
  );

  const revealAt = (index: number) => {
    if (!canActOnline) return;
    if (dungeonMode && radarActive && radarCharges > 0 && status === 'playing') {
      if (isOnline && !stationCtx.isHost) {
        setRadarActive(false);
        stationCtx.sendClientAction('ms_radar', { index });
        return;
      }
      executeRadarAtForSeat(index, Math.max(0, stationCtx.mySeatIndex));
      return;
    }
    if (isOnline && !stationCtx.isHost) {
      stationCtx.sendClientAction('ms_reveal', { index });
      return;
    }
    revealAtForSeat(index, Math.max(0, stationCtx.mySeatIndex));
  };

  const chordAtForSeat = useCallback(
    (index: number, seatIdx: number) => {
      if (status !== 'playing') return;
      const cell = board[index];
      if (!cell || !cell.isRevealed || cell.adjacentMines <= 0) return;

      const neighbors = getNeighborIndices(index, config.size);
      const flaggedCount = neighbors.reduce(
        (acc, nIdx) => acc + (board[nIdx].mark === 'flag' ? 1 : 0),
        0,
      );
      if (flaggedCount !== cell.adjacentMines) return;

      const unflagged = neighbors.filter(
        (nIdx) => !board[nIdx].isRevealed && board[nIdx].mark !== 'flag',
      );
      if (unflagged.length === 0) return;

      const beforeRevealed = board.reduce(
        (acc, c) => acc + (c.isRevealed && !c.isMine ? 1 : 0),
        0,
      );
      const workingBoard = board.map((c) => ({ ...c }));
      let curHearts = hearts;
      let curShield = hasShield;
      let lost = false;

      for (const nIdx of unflagged) {
        const target = workingBoard[nIdx];
        if (!target || target.isRevealed || target.mark === 'flag') continue;

        if (target.isMine) {
          if (dungeonMode) {
            if (curShield) {
              curShield = false;
              target.mark = 'flag';
              target.markedBySeat = seatIdx;
              setDungeonLog('Escudo Arcano bloqueou o monstro durante chording!');
              continue;
            }
            if (curHearts > 1) {
              curHearts -= 1;
              target.mark = 'flag';
              target.markedBySeat = seatIdx;
              triggerShake();
              setDungeonLog(`Chording encontrou monstro! -1 coração (${curHearts} restante(s)).`);
              continue;
            }
            curHearts = 0;
          }
          target.exploded = true;
          lost = true;
          break;
        }

        floodReveal(workingBoard, nIdx, config.size);
      }

      if (dungeonMode) {
        setHearts(curHearts);
        setHasShield(curShield);
      }

      if (lost) {
        for (const c of workingBoard) {
          if (c.isMine) c.isRevealed = true;
        }
        setBoard(workingBoard);
        setStatus('lost');
        return;
      }

      const afterRevealed = workingBoard.reduce(
        (acc, c) => acc + (c.isRevealed && !c.isMine ? 1 : 0),
        0,
      );
      if (afterRevealed > beforeRevealed) {
        setClearedBySeat((prev) => ({
          ...prev,
          [seatIdx]: (prev[seatIdx] ?? 0) + (afterRevealed - beforeRevealed),
        }));
      }

      if (finalizeIfWon(workingBoard)) return;
      setBoard(workingBoard);
    },
    [board, config.size, dungeonMode, finalizeIfWon, hasShield, hearts, status, triggerShake],
  );

  const chordAt = (index: number) => {
    if (!canActOnline) return;
    if (isOnline && !stationCtx.isHost) {
      stationCtx.sendClientAction('ms_chord', { index });
      return;
    }
    chordAtForSeat(index, Math.max(0, stationCtx.mySeatIndex));
  };

  // Host processes simultaneous 2-4p Co-op reveals, flags, chords, radars, and resets!
  useEffect(() => {
    if (!isOnline || !stationCtx.isHost) return;
    return stationCtx.onClientAction((inp) => {
      const seat = stationCtx.seats.find((s) => s.uid === inp.uid);
      if (!seat) return;
      if (inp.actionKind === 'ms_reset' && (status === 'won' || status === 'lost')) {
        resetGame();
        return;
      }
      try {
        const data = JSON.parse(inp.payloadJson) as { index?: number };
        if (typeof data.index !== 'number' || data.index < 0 || data.index >= board.length) {
          return;
        }
        if (inp.actionKind === 'ms_reveal') {
          revealAtForSeat(data.index, seat.seatIndex);
        } else if (inp.actionKind === 'ms_mark') {
          cycleMarkAtForSeat(data.index, seat.seatIndex);
        } else if (inp.actionKind === 'ms_chord') {
          chordAtForSeat(data.index, seat.seatIndex);
        } else if (inp.actionKind === 'ms_radar') {
          executeRadarAtForSeat(data.index, seat.seatIndex);
        }
      } catch {
        // ignore malformed input
      }
    });
  }, [
    board.length,
    chordAtForSeat,
    cycleMarkAtForSeat,
    executeRadarAtForSeat,
    isOnline,
    resetGame,
    revealAtForSeat,
    stationCtx,
    status,
  ]);

  const handleCellClick = (index: number) => {
    if (flagMode && !(dungeonMode && radarActive)) {
      cycleMarkAt(index);
      return;
    }
    revealAt(index);
  };

  const handleContextMenu = (e: MouseEvent<HTMLButtonElement>, index: number) => {
    e.preventDefault();
    cycleMarkAt(index);
  };

  const cellTextClass =
    config.size === 9
      ? 'text-xs sm:text-sm'
      : config.size === 12
        ? 'text-[11px] sm:text-xs'
        : 'text-[10px]';

  const currentRecord = records[preset];

  return (
    <section
      aria-label="Campo Minado Tático"
      className="quime-pixel-root w-full quime-pixel-panel p-2.5 sm:p-3 text-amber-50 select-none"
    >
      {/* Header */}
      <header className="quime-pixel-panel-dark px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center quime-pixel-slot">
            {dungeonMode ? <PixelSkullSvg /> : <PixelMineSvg blasted={false} />}
          </span>
          <div className="min-w-0">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-200 truncate">
              {dungeonMode ? 'Masmorra Minada' : 'Campo Minado'}
            </h2>
            <p className="quime-pixel-text text-sm leading-none text-amber-200/75 tabular-nums">
              Recorde: {currentRecord !== null ? `${currentRecord}s` : '—'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={isOnline && !stationCtx.isHost}
            onClick={() => resetGame(preset, !dungeonMode)}
            aria-pressed={dungeonMode}
            aria-label={dungeonMode ? 'Desativar Modo Dungeon Roguelike' : 'Ativar Modo Dungeon Roguelike'}
            className={`px-2 h-7 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 ${
              dungeonMode ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
            }`}
          >
            <Swords className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
            <span>{isOnline ? 'Dungeon Co-op' : 'Dungeon'}</span>
          </button>

          <PixelIconButton
            label="Reiniciar campo minado"
            size="sm"
            disabled={isOnline && !stationCtx.isHost && status !== 'won' && status !== 'lost'}
            onClick={() => {
              if (isOnline && !stationCtx.isHost) {
                stationCtx.sendClientAction('ms_reset', {});
                return;
              }
              resetGame();
            }}
          >
            <RotateCcw className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          </PixelIconButton>
        </div>
      </header>

      {/* Online 2-4p Co-op Squad Contribution Strip */}
      {isOnline && (
        <div className="mt-2 quime-pixel-panel-dark px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="uppercase text-emerald-300">
            Esquadrão Co-op ({stationCtx.seats.length}/4)
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {stationCtx.seats.map((member) => (
              <span
                key={member.uid}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#120d0a] border border-[#3c2d21]"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                <span
                  className="w-2 h-2 border border-[#090705]"
                  style={{ backgroundColor: member.color }}
                />
                <span className="max-w-[72px] truncate">{member.name}</span>
                <span className="text-emerald-300">{clearedBySeat[member.seatIndex] ?? 0}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Preset Selector + Records */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
        <div role="group" aria-label="Dificuldade do tabuleiro" className="flex flex-wrap gap-1">
          {PRESET_ORDER.map((key) => {
            const active = preset === key;
            return (
              <button
                key={key}
                type="button"
                disabled={isOnline && !stationCtx.isHost}
                onClick={() => resetGame(key)}
                aria-pressed={active}
                className={`px-2 py-1 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-45 ${
                  active ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
                }`}
              >
                {PRESETS[key].label}
              </button>
            );
          })}
        </div>

        <div className="quime-pixel-slot px-2 py-1 flex items-center gap-1.5 text-[10px] text-amber-200/80 tabular-nums">
          <Trophy className="w-3 h-3 text-amber-300 pointer-events-none shrink-0" strokeWidth={1.75} />
          <span>9:{records.iniciante ?? '—'}s</span>
          <span aria-hidden="true">·</span>
          <span>12:{records.medio ?? '—'}s</span>
          <span aria-hidden="true">·</span>
          <span>16:{records.mestre ?? '—'}s</span>
        </div>
      </div>

      {/* Tactical LED HUD Strip */}
      <div className="mt-2 quime-pixel-panel-dark px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="quime-pixel-slot px-2 py-1 inline-flex items-center gap-1.5">
            {dungeonMode ? <PixelSkullSvg /> : <PixelMineSvg blasted={false} />}
            <span
              aria-label="Minas restantes"
              className="text-xs font-bold tabular-nums text-rose-300"
            >
              {String(remainingMines).padStart(2, '0')}
            </span>
          </div>

          <div className="quime-pixel-slot px-2 py-1 inline-flex items-center gap-1.5">
            <Pickaxe className="w-3.5 h-3.5 text-emerald-400 pointer-events-none" strokeWidth={1.75} />
            <span className="text-xs font-bold tabular-nums text-emerald-300">
              {revealedSafeCount}/{totalSafeCells}
            </span>
          </div>

          <div className="quime-pixel-slot px-2 py-1 inline-flex items-center gap-1">
            <span
              aria-label="Tempo decorrido"
              className="text-xs font-bold tabular-nums text-amber-300"
            >
              {String(elapsedSec).padStart(3, '0')}s
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setFlagMode((prev) => !prev)}
          aria-pressed={flagMode}
          aria-label={
            flagMode
              ? 'Modo Marcação ativado (cicla Bandeira e Dúvida)'
              : 'Ativar Modo Marcação para celular'
          }
          className={`px-2.5 py-1 text-[10px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer ${
            flagMode ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
          }`}
        >
          {dungeonMode ? (
            <Sparkles className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          ) : (
            <Flag className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          )}
          <span>{dungeonMode ? 'Selo / ?' : 'Bandeira / ?'}</span>
        </button>
      </div>

      {/* Dungeon Roguelike Strip */}
      {dungeonMode && (
        <div className="mt-2 quime-pixel-panel-dark px-2.5 py-2 space-y-1.5 border-violet-500/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="quime-pixel-slot px-2 py-1 inline-flex items-center gap-1" aria-label={`${hearts} de 3 corações`}>
                {Array.from({ length: 3 }, (_, idx) => (
                  <PixelHeartSvg key={idx} filled={idx < hearts} />
                ))}
              </div>

              {hasShield && (
                <div className="quime-pixel-slot-active px-2 py-1 inline-flex items-center gap-1 text-[10px] font-bold text-sky-300">
                  <Shield className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
                  <span>Escudo</span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={radarCharges <= 0 || status !== 'playing'}
              onClick={() => setRadarActive((v) => !v)}
              aria-pressed={radarActive}
              aria-label="Ativar Radar 3 por 3 para escanear e selar monstros"
              className={`px-2 py-1 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                radarActive ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              <Radar className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
              <span>Radar 3×3 ({radarCharges})</span>
            </button>
          </div>
          <p className="quime-pixel-text text-sm leading-tight text-violet-200">{dungeonLog}</p>
        </div>
      )}

      {/* Grid Viewport */}
      <div className="mt-2.5 flex justify-center">
        <div
          role="grid"
          aria-label={`Tabuleiro ${config.size} por ${config.size} de Campo Minado`}
          style={{
            gridTemplateColumns: `repeat(${config.size}, minmax(0, 1fr))`,
            transform: boardShaking ? 'translate(-2px, 1px)' : undefined,
          }}
          className={`grid ${config.size === 9 ? 'gap-[3px]' : 'gap-[2px]'} w-full max-w-[430px] aspect-square quime-pixel-slot p-1.5`}
        >
          {board.map((cell, index) => {
            const row = Math.floor(index / config.size) + 1;
            const col = (index % config.size) + 1;
            const isFinished = status === 'won' || status === 'lost';

            let cellAria = `Linha ${row}, coluna ${col}: `;
            if (cell.isRevealed) {
              if (cell.isMine) {
                cellAria += cell.exploded ? 'mina detonada' : 'mina';
              } else if (cell.adjacentMines > 0) {
                cellAria += `${cell.adjacentMines} minas vizinhas`;
              } else {
                cellAria += 'vazio';
              }
            } else if (cell.mark === 'flag') {
              cellAria += dungeonMode ? 'selo arcano' : 'bandeira';
            } else if (cell.mark === 'question') {
              cellAria += 'dúvida';
            } else {
              cellAria += 'oculto';
            }

            const numColor = NUMBER_COLOR_CLASSES[cell.adjacentMines] ?? 'text-amber-50';

            const cellToneClass = cell.exploded
              ? 'bg-[#5c1616] border-2 border-[#f87171]'
              : cell.isRevealed && cell.isMine
                ? 'bg-[#341616] border-2 border-[#991b1b]'
                : cell.isRevealed
                  ? 'bg-[#120d0a] border border-[#2a2018]'
                  : cell.mark === 'flag'
                    ? dungeonMode
                      ? 'bg-[#2a193b] border-2 border-t-[#a855f7] border-l-[#a855f7] border-b-[#090705] border-r-[#090705]'
                      : 'bg-[#36261b] border-2 border-t-[#856244] border-l-[#856244] border-b-[#090705] border-r-[#090705]'
                    : cell.mark === 'question'
                      ? 'bg-[#332717] border-2 border-t-[#b4832c] border-l-[#b4832c] border-b-[#090705] border-r-[#090705]'
                      : radarActive && status === 'playing'
                        ? 'bg-[#1b2d38] border-2 border-t-[#38bdf8] border-l-[#38bdf8] border-b-[#090705] border-r-[#090705] hover:bg-[#243d4d]'
                        : 'bg-[#2c2119] border-2 border-t-[#6b5039] border-l-[#6b5039] border-b-[#090705] border-r-[#090705] hover:bg-[#3a2b20]';

            return (
              <button
                key={index}
                type="button"
                onClick={() => handleCellClick(index)}
                onDoubleClick={() => chordAt(index)}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    chordAt(index);
                  }
                }}
                onContextMenu={(e) => handleContextMenu(e, index)}
                disabled={isFinished || !canActOnline}
                aria-label={cellAria}
                style={
                  isOnline && !cell.isRevealed && cell.mark === 'flag' && cell.markedBySeat !== undefined
                    ? {
                        borderColor:
                          PLAYER_SEAT_PALETTE[cell.markedBySeat] ??
                          PLAYER_SEAT_PALETTE[0],
                      }
                    : undefined
                }
                className={`relative flex items-center justify-center font-bold leading-none tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${cellTextClass} ${cellToneClass} ${
                  cell.isRevealed ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                {cell.isRevealed ? (
                  cell.isMine ? (
                    dungeonMode ? (
                      <PixelSkullSvg />
                    ) : (
                      <PixelMineSvg blasted={cell.exploded} />
                    )
                  ) : cell.adjacentMines > 0 ? (
                    <span className={numColor}>{cell.adjacentMines}</span>
                  ) : cell.loot ? (
                    <PixelLootSvg kind={cell.loot} />
                  ) : null
                ) : cell.mark === 'flag' ? (
                  dungeonMode ? (
                    <PixelSealSvg />
                  ) : (
                    <PixelFlagSvg />
                  )
                ) : cell.mark === 'question' ? (
                  <PixelQuestionSvg />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer Status */}
      <footer className="mt-2.5 quime-pixel-panel-dark px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-1.5 text-[11px] font-bold ${
            status === 'won'
              ? 'text-emerald-300'
              : status === 'lost'
                ? 'text-rose-300'
                : 'text-amber-100/85'
          }`}
        >
          {status === 'won' ? (
            <>
              <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0 pointer-events-none" strokeWidth={1.75} />
              <span>Vitória em {Math.max(1, elapsedSec)}s!</span>
              {justSetRecord && (
                <span className="px-1.5 py-0.5 bg-amber-400 text-[#090705] text-[9px] uppercase">
                  Novo Recorde
                </span>
              )}
            </>
          ) : status === 'lost' ? (
            <span>{dungeonMode ? 'Masmorra colapsou! Tente de novo.' : 'Mina detonada! Tente de novo.'}</span>
          ) : (
            <span className="quime-pixel-text text-sm leading-tight text-amber-200/80">
              1º clique seguro · Botão direito marca (Bandeira → ?) · 2× clique abre vizinhos
            </span>
          )}
        </div>

        {(status === 'won' || status === 'lost') && canActOnline && (
          <button
            type="button"
            onClick={() => {
              if (isOnline && !stationCtx.isHost) {
                stationCtx.sendClientAction('ms_reset', {});
                return;
              }
              resetGame();
            }}
            className="quime-pixel-btn-active px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer shrink-0"
          >
            Novo jogo
          </button>
        )}
      </footer>
    </section>
  );
}
