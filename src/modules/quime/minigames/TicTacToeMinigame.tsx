import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Flame,
  Grid2x2,
  Grid3x3,
  Infinity as InfinityIcon,
  Layers,
  RotateCcw,
  Timer,
  Trophy,
  Users,
} from 'lucide-react';
import { AccessibleTooltip } from '../../../shared/ui';
import '../quime.css';

type PlayerMark = 'X' | 'O';
type CellValue = PlayerMark | null;
type OpponentMode = 'ai' | 'local';
type AiDifficulty = 'facil' | 'medio' | 'imbativel';
type GameVariant = 'classic3' | 'grid4' | 'bolt' | 'gobblet';
type WinLength = 3 | 4;
type GobbletSize = 1 | 2 | 3;

interface GobbletPiece {
  owner: PlayerMark;
  size: GobbletSize;
}

type GobbletReserve = Record<GobbletSize, number>;

interface WinResult {
  winner: PlayerMark | 'draw' | null;
  line: number[] | null;
}

interface ScoreBoard {
  X: number;
  O: number;
  draws: number;
}

const GOBBLET_LABELS: Record<GobbletSize, string> = {
  1: 'P',
  2: 'M',
  3: 'G',
};

const DIFFICULTY_META: ReadonlyArray<{ id: AiDifficulty; label: string }> = [
  { id: 'facil', label: 'Fácil' },
  { id: 'medio', label: 'Médio' },
  { id: 'imbativel', label: 'Imbatível' },
];

const VARIANT_META: ReadonlyArray<{
  id: GameVariant;
  label: string;
  desc: string;
}> = [
  { id: 'classic3', label: '3×3', desc: 'Clássico 3×3' },
  { id: 'grid4', label: '4×4', desc: 'Grade 4×4' },
  { id: 'bolt', label: 'Infinito', desc: 'Bolt · máx. 3 peças' },
  { id: 'gobblet', label: 'Engole-Peça', desc: 'Gobblet P < M < G' },
];

function createInitialReserve(): GobbletReserve {
  return { 1: 3, 2: 3, 3: 2 };
}

function buildWinningLines(size: 3 | 4, winLen: WinLength): number[][] {
  const lines: number[][] = [];
  // Rows
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - winLen; c++) {
      const line: number[] = [];
      for (let k = 0; k < winLen; k++) line.push(r * size + (c + k));
      lines.push(line);
    }
  }
  // Columns
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - winLen; r++) {
      const line: number[] = [];
      for (let k = 0; k < winLen; k++) line.push((r + k) * size + c);
      lines.push(line);
    }
  }
  // Diagonal TL -> BR
  for (let r = 0; r <= size - winLen; r++) {
    for (let c = 0; c <= size - winLen; c++) {
      const line: number[] = [];
      for (let k = 0; k < winLen; k++) line.push((r + k) * size + (c + k));
      lines.push(line);
    }
  }
  // Diagonal TR -> BL
  for (let r = 0; r <= size - winLen; r++) {
    for (let c = winLen - 1; c < size; c++) {
      const line: number[] = [];
      for (let k = 0; k < winLen; k++) line.push((r + k) * size + (c - k));
      lines.push(line);
    }
  }
  return lines;
}

const LINES_3X3 = buildWinningLines(3, 3);
const LINES_4X4_WIN3 = buildWinningLines(4, 3);
const LINES_4X4_WIN4 = buildWinningLines(4, 4);

function getLines(size: 3 | 4, winLen: WinLength): number[][] {
  if (size === 3) return LINES_3X3;
  return winLen === 3 ? LINES_4X4_WIN3 : LINES_4X4_WIN4;
}

function evaluateBoard(
  board: readonly CellValue[],
  size: 3 | 4,
  winLen: WinLength,
  allowDraw = true,
): WinResult {
  const lines = getLines(size, winLen);
  for (const line of lines) {
    const first = board[line[0]];
    if (first && line.every((idx) => board[idx] === first)) {
      return { winner: first, line };
    }
  }
  if (allowDraw && board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: null };
  }
  return { winner: null, line: null };
}

function getEmptyIndices(board: readonly CellValue[]): number[] {
  const empty: number[] = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) empty.push(i);
  }
  return empty;
}

function minimax3x3(
  board: CellValue[],
  depth: number,
  isMax: boolean,
  aiMark: PlayerMark,
  humanMark: PlayerMark,
): number {
  const res = evaluateBoard(board, 3, 3);
  if (res.winner === aiMark) return 10 - depth;
  if (res.winner === humanMark) return depth - 10;
  if (res.winner === 'draw') return 0;

  const empty = getEmptyIndices(board);
  if (isMax) {
    let best = -Infinity;
    for (const idx of empty) {
      board[idx] = aiMark;
      best = Math.max(best, minimax3x3(board, depth + 1, false, aiMark, humanMark));
      board[idx] = null;
    }
    return best;
  }

  let best = Infinity;
  for (const idx of empty) {
    board[idx] = humanMark;
    best = Math.min(best, minimax3x3(board, depth + 1, true, aiMark, humanMark));
    board[idx] = null;
  }
  return best;
}

function pickClassic3x3AiMove(
  board: readonly CellValue[],
  aiMark: PlayerMark,
  difficulty: AiDifficulty,
): number | null {
  const empty = getEmptyIndices(board);
  if (empty.length === 0) return null;
  const humanMark: PlayerMark = aiMark === 'O' ? 'X' : 'O';

  if (difficulty === 'facil') {
    return empty[Math.floor(Math.random() * empty.length)];
  }

  // Immediate win
  for (const idx of empty) {
    const copy = board.slice();
    copy[idx] = aiMark;
    if (evaluateBoard(copy, 3, 3).winner === aiMark) return idx;
  }

  // Immediate block
  for (const idx of empty) {
    const copy = board.slice();
    copy[idx] = humanMark;
    if (evaluateBoard(copy, 3, 3).winner === humanMark) return idx;
  }

  if (difficulty === 'medio') {
    if (board[4] === null && Math.random() < 0.7) return 4;
    return empty[Math.floor(Math.random() * empty.length)];
  }

  // Imbatível Minimax with random tie-break
  const draft = board.slice();
  let bestScore = -Infinity;
  let bestMoves: number[] = [];
  for (const idx of empty) {
    draft[idx] = aiMark;
    const score = minimax3x3(draft, 0, false, aiMark, humanMark);
    draft[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? empty[0];
}

function applyBoltStep(
  board: readonly CellValue[],
  queueX: readonly number[],
  queueO: readonly number[],
  idx: number,
  mark: PlayerMark,
): { board: CellValue[]; queueX: number[]; queueO: number[] } {
  const nextBoard = board.slice();
  const nextX = queueX.slice();
  const nextO = queueO.slice();
  const targetQ = mark === 'X' ? nextX : nextO;

  if (targetQ.length >= 3) {
    const oldest = targetQ.shift();
    if (oldest !== undefined) {
      nextBoard[oldest] = null;
    }
  }
  nextBoard[idx] = mark;
  targetQ.push(idx);
  return { board: nextBoard, queueX: nextX, queueO: nextO };
}

function minimaxBolt(
  board: CellValue[],
  queueX: number[],
  queueO: number[],
  depth: number,
  maxDepth: number,
  isMax: boolean,
  aiMark: PlayerMark,
  humanMark: PlayerMark,
  alpha: number,
  beta: number,
): number {
  const res = evaluateBoard(board, 3, 3, false);
  if (res.winner === aiMark) return 100 - depth;
  if (res.winner === humanMark) return depth - 100;
  if (depth >= maxDepth) {
    let score = 0;
    for (const line of LINES_3X3) {
      let aiCount = 0;
      let huCount = 0;
      for (const cellIdx of line) {
        if (board[cellIdx] === aiMark) aiCount++;
        else if (board[cellIdx] === humanMark) huCount++;
      }
      if (aiCount > 0 && huCount === 0) score += aiCount * 3;
      else if (huCount > 0 && aiCount === 0) score -= huCount * 3;
    }
    return score;
  }

  const empty = getEmptyIndices(board);
  const currentMark = isMax ? aiMark : humanMark;

  if (isMax) {
    let best = -Infinity;
    for (const idx of empty) {
      const next = applyBoltStep(board, queueX, queueO, idx, currentMark);
      const val = minimaxBolt(
        next.board,
        next.queueX,
        next.queueO,
        depth + 1,
        maxDepth,
        false,
        aiMark,
        humanMark,
        alpha,
        beta,
      );
      best = Math.max(best, val);
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const idx of empty) {
    const next = applyBoltStep(board, queueX, queueO, idx, currentMark);
    const val = minimaxBolt(
      next.board,
      next.queueX,
      next.queueO,
      depth + 1,
      maxDepth,
      true,
      aiMark,
      humanMark,
      alpha,
      beta,
    );
    best = Math.min(best, val);
    beta = Math.min(beta, best);
    if (beta <= alpha) break;
  }
  return best;
}

function pickBoltAiMove(
  board: readonly CellValue[],
  queueX: readonly number[],
  queueO: readonly number[],
  aiMark: PlayerMark,
  difficulty: AiDifficulty,
): number | null {
  const empty = getEmptyIndices(board);
  if (empty.length === 0) return null;
  const humanMark: PlayerMark = aiMark === 'O' ? 'X' : 'O';

  if (difficulty === 'facil') {
    return empty[Math.floor(Math.random() * empty.length)];
  }

  // Immediate win after Bolt shift
  for (const idx of empty) {
    const next = applyBoltStep(board, queueX, queueO, idx, aiMark);
    if (evaluateBoard(next.board, 3, 3, false).winner === aiMark) return idx;
  }

  // Immediate block against opponent's next Bolt move
  const oppThreats = new Set<number>();
  for (const idx of empty) {
    const oppNext = applyBoltStep(board, queueX, queueO, idx, humanMark);
    if (evaluateBoard(oppNext.board, 3, 3, false).winner === humanMark) {
      oppThreats.add(idx);
    }
  }
  if (oppThreats.size > 0 && (difficulty === 'imbativel' || Math.random() < 0.85)) {
    const safeBlocks = Array.from(oppThreats).filter((idx) => {
      // Avoid picking a move whose own vanished mark would still leave the threat open if possible
      const next = applyBoltStep(board, queueX, queueO, idx, aiMark);
      return evaluateBoard(next.board, 3, 3, false).winner !== humanMark;
    });
    if (safeBlocks.length > 0) {
      return safeBlocks[Math.floor(Math.random() * safeBlocks.length)];
    }
    return Array.from(oppThreats)[0] ?? null;
  }

  if (difficulty === 'medio') {
    if (board[4] === null && Math.random() < 0.65) return 4;
    return empty[Math.floor(Math.random() * empty.length)];
  }

  let bestScore = -Infinity;
  let bestMoves: number[] = [];
  for (const idx of empty) {
    const next = applyBoltStep(board, queueX, queueO, idx, aiMark);
    const score = minimaxBolt(
      next.board,
      next.queueX,
      next.queueO,
      0,
      5,
      false,
      aiMark,
      humanMark,
      -Infinity,
      Infinity,
    );
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? empty[0];
}

function pick4x4AiMove(
  board: readonly CellValue[],
  aiMark: PlayerMark,
  difficulty: AiDifficulty,
  winLen: WinLength,
): number | null {
  const empty = getEmptyIndices(board);
  if (empty.length === 0) return null;
  const oppMark: PlayerMark = aiMark === 'O' ? 'X' : 'O';
  const lines = getLines(4, winLen);

  if (difficulty === 'facil' && Math.random() < 0.55) {
    return empty[Math.floor(Math.random() * empty.length)];
  }

  // 1. Immediate win
  for (const idx of empty) {
    const test = board.slice();
    test[idx] = aiMark;
    if (evaluateBoard(test, 4, winLen).winner === aiMark) return idx;
  }

  // 2. Immediate block
  for (const idx of empty) {
    const test = board.slice();
    test[idx] = oppMark;
    if (evaluateBoard(test, 4, winLen).winner === oppMark) return idx;
  }

  if (difficulty === 'medio' && Math.random() < 0.3) {
    return empty[Math.floor(Math.random() * empty.length)];
  }

  // 3. Heuristic + fork detection for Imbatível
  const centerBonus = new Set([5, 6, 9, 10]);
  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of empty) {
    let score = centerBonus.has(idx) ? 4 : 1;
    for (const line of lines) {
      if (!line.includes(idx)) continue;
      let aiCount = 0;
      let oppCount = 0;
      for (const cellIdx of line) {
        if (board[cellIdx] === aiMark) aiCount++;
        else if (board[cellIdx] === oppMark) oppCount++;
      }
      if (aiCount > 0 && oppCount > 0) continue;
      if (oppCount === 0) {
        score += (aiCount + 1) * (aiCount + 1) * 5;
      } else if (aiCount === 0) {
        score += oppCount * oppCount * 4;
      }
    }

    if (difficulty === 'imbativel') {
      // Bonus for creating multiple win threats (fork)
      const draft = board.slice();
      draft[idx] = aiMark;
      let nextWinThreats = 0;
      for (const follow of empty) {
        if (follow === idx) continue;
        draft[follow] = aiMark;
        if (evaluateBoard(draft, 4, winLen).winner === aiMark) nextWinThreats++;
        draft[follow] = null;
      }
      if (nextWinThreats >= 2) score += 35;

      // Bonus for blocking opponent forks
      const oppDraft = board.slice();
      oppDraft[idx] = oppMark;
      let oppWinThreats = 0;
      for (const follow of empty) {
        if (follow === idx) continue;
        oppDraft[follow] = oppMark;
        if (evaluateBoard(oppDraft, 4, winLen).winner === oppMark) oppWinThreats++;
        oppDraft[follow] = null;
      }
      if (oppWinThreats >= 2) score += 25;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? empty[0];
}

function pickGobbletAiMove(
  gobbletBoard: readonly (GobbletPiece | null)[],
  reserveO: GobbletReserve,
  difficulty: AiDifficulty,
): { idx: number; size: GobbletSize } | null {
  const candidates: Array<{ idx: number; size: GobbletSize; score: number }> = [];
  const sizes: GobbletSize[] = [1, 2, 3];

  for (const size of sizes) {
    if (reserveO[size] <= 0) continue;
    for (let idx = 0; idx < 9; idx++) {
      const cur = gobbletBoard[idx];
      if (cur && cur.size >= size) continue;

      const testFlat: CellValue[] = gobbletBoard.map((p, i) =>
        i === idx ? 'O' : p ? p.owner : null,
      );
      let score = idx === 4 ? 5 : 1;

      if (cur && cur.owner === 'X') score += 7;
      if (cur && cur.owner === 'O') score -= 4;

      if (evaluateBoard(testFlat, 3, 3, false).winner === 'O') {
        score += 120 - size * 2; // Prefer saving larger pieces if a smaller wins
      }

      // Check if X would win on this cell or if X already occupies part of a threat
      if (!cur) {
        const blockFlat: CellValue[] = gobbletBoard.map((p, i) =>
          i === idx ? 'X' : p ? p.owner : null,
        );
        if (evaluateBoard(blockFlat, 3, 3, false).winner === 'X') {
          score += 65 - size;
        }
      } else if (cur.owner === 'X') {
        // Check if covering this X piece disrupts an X line of 2
        for (const line of LINES_3X3) {
          if (!line.includes(idx)) continue;
          const xInLine = line.filter((c) => gobbletBoard[c]?.owner === 'X').length;
          if (xInLine >= 2) score += 50;
        }
      }

      // Slightly conserve G pieces early
      if (size === 3 && !cur) score -= 2;

      candidates.push({ idx, size, score: score + Math.random() * 1.5 });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);

  if (difficulty === 'facil') {
    return candidates[Math.floor(Math.random() * candidates.length)] ?? null;
  }
  if (difficulty === 'medio' && candidates.length > 2 && Math.random() < 0.3) {
    const pool = candidates.slice(0, Math.min(4, candidates.length));
    return pool[Math.floor(Math.random() * pool.length)] ?? candidates[0];
  }
  return candidates[0];
}

function getLineSvgCoords(line: readonly number[], size: 3 | 4): [number, number, number, number] {
  const first = line[0];
  const last = line[line.length - 1];
  const cellSpan = 300 / size;
  const r1 = Math.floor(first / size);
  const c1 = first % size;
  const r2 = Math.floor(last / size);
  const c2 = last % size;
  return [
    c1 * cellSpan + cellSpan / 2,
    r1 * cellSpan + cellSpan / 2,
    c2 * cellSpan + cellSpan / 2,
    r2 * cellSpan + cellSpan / 2,
  ];
}

function PixelMarkX({
  className = 'w-9 h-9',
  isWinning = false,
  isFading = false,
}: {
  className?: string;
  isWinning?: boolean;
  isFading?: boolean;
}) {
  const dark = '#0c4a6e';
  const mid = isWinning ? '#6ee7b7' : '#38bdf8';
  const hi = isWinning ? '#d1fae5' : '#bae6fd';
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`${className} pointer-events-none select-none ${
        isFading ? 'opacity-55 animate-pulse' : ''
      } ${isWinning ? 'scale-110' : ''}`}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="3" height="3" fill={dark} />
      <rect x="11" y="2" width="3" height="3" fill={dark} />
      <rect x="4" y="4" width="3" height="3" fill={dark} />
      <rect x="9" y="4" width="3" height="3" fill={dark} />
      <rect x="6" y="6" width="4" height="4" fill={dark} />
      <rect x="4" y="9" width="3" height="3" fill={dark} />
      <rect x="9" y="9" width="3" height="3" fill={dark} />
      <rect x="2" y="11" width="3" height="3" fill={dark} />
      <rect x="11" y="11" width="3" height="3" fill={dark} />

      <rect x="2" y="2" width="2" height="2" fill={mid} />
      <rect x="12" y="2" width="2" height="2" fill={mid} />
      <rect x="4" y="4" width="2" height="2" fill={mid} />
      <rect x="10" y="4" width="2" height="2" fill={mid} />
      <rect x="6" y="6" width="4" height="4" fill={mid} />
      <rect x="4" y="10" width="2" height="2" fill={mid} />
      <rect x="10" y="10" width="2" height="2" fill={mid} />
      <rect x="2" y="12" width="2" height="2" fill={mid} />
      <rect x="12" y="12" width="2" height="2" fill={mid} />

      <rect x="2" y="2" width="1" height="1" fill={hi} />
      <rect x="4" y="4" width="1" height="1" fill={hi} />
      <rect x="7" y="6" width="2" height="1" fill={hi} />
      <rect x="12" y="2" width="1" height="1" fill={hi} />
    </svg>
  );
}

function PixelMarkO({
  className = 'w-9 h-9',
  isWinning = false,
  isFading = false,
}: {
  className?: string;
  isWinning?: boolean;
  isFading?: boolean;
}) {
  const dark = '#7f1d1d';
  const mid = isWinning ? '#fde047' : '#fb7185';
  const hi = isWinning ? '#fef9c3' : '#fecdd3';
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`${className} pointer-events-none select-none ${
        isFading ? 'opacity-55 animate-pulse' : ''
      } ${isWinning ? 'scale-110' : ''}`}
      aria-hidden="true"
    >
      <rect x="5" y="2" width="6" height="3" fill={dark} />
      <rect x="3" y="3" width="3" height="3" fill={dark} />
      <rect x="10" y="3" width="3" height="3" fill={dark} />
      <rect x="2" y="5" width="3" height="6" fill={dark} />
      <rect x="11" y="5" width="3" height="6" fill={dark} />
      <rect x="3" y="10" width="3" height="3" fill={dark} />
      <rect x="10" y="10" width="3" height="3" fill={dark} />
      <rect x="5" y="11" width="6" height="3" fill={dark} />

      <rect x="5" y="2" width="6" height="2" fill={mid} />
      <rect x="3" y="4" width="2" height="2" fill={mid} />
      <rect x="11" y="4" width="2" height="2" fill={mid} />
      <rect x="2" y="5" width="2" height="6" fill={mid} />
      <rect x="12" y="5" width="2" height="6" fill={mid} />
      <rect x="3" y="10" width="2" height="2" fill={mid} />
      <rect x="11" y="10" width="2" height="2" fill={mid} />
      <rect x="5" y="12" width="6" height="2" fill={mid} />

      <rect x="5" y="2" width="4" height="1" fill={hi} />
      <rect x="3" y="4" width="1" height="1" fill={hi} />
      <rect x="2" y="6" width="1" height="3" fill={hi} />
    </svg>
  );
}

function VariantIcon({ variant }: { variant: GameVariant }) {
  switch (variant) {
    case 'classic3':
      return <Grid3x3 className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />;
    case 'grid4':
      return <Grid2x2 className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />;
    case 'bolt':
      return <InfinityIcon className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />;
    case 'gobblet':
      return <Layers className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />;
  }
}

function canPlayerMoveGobblet(
  board: readonly (GobbletPiece | null)[],
  reserve: GobbletReserve,
): boolean {
  const sizes: GobbletSize[] = [1, 2, 3];
  return sizes.some(
    (size) => reserve[size] > 0 && board.some((cell) => !cell || cell.size < size),
  );
}

export function TicTacToeMinigame() {
  const [variant, setVariant] = useState<GameVariant>('classic3');
  const [winLen4, setWinLen4] = useState<WinLength>(4);
  const [opponentMode, setOpponentMode] = useState<OpponentMode>('ai');
  const [difficulty, setDifficulty] = useState<AiDifficulty>('imbativel');

  const [board, setBoard] = useState<CellValue[]>(() => Array<CellValue>(9).fill(null));
  const [queueX, setQueueX] = useState<number[]>([]);
  const [queueO, setQueueO] = useState<number[]>([]);

  const [gobbletBoard, setGobbletBoard] = useState<(GobbletPiece | null)[]>(() =>
    Array<GobbletPiece | null>(9).fill(null),
  );
  const [reserveX, setReserveX] = useState<GobbletReserve>(createInitialReserve);
  const [reserveO, setReserveO] = useState<GobbletReserve>(createInitialReserve);
  const [selectedSize, setSelectedSize] = useState<GobbletSize>(2);

  const [turn, setTurn] = useState<PlayerMark>('X');
  const [starter, setStarter] = useState<PlayerMark>('X');
  const [scores, setScores] = useState<ScoreBoard>({ X: 0, O: 0, draws: 0 });
  const [totalWins, setTotalWins] = useState(0);
  const [streak, setStreak] = useState(0);
  const [aiThinking, setAiThinking] = useState(false);

  const aiTimerRef = useRef<number | null>(null);
  const scoredRoundRef = useRef(false);

  const gridSize: 3 | 4 = variant === 'grid4' ? 4 : 3;
  const effectiveWinLen: WinLength = variant === 'grid4' ? winLen4 : 3;

  const classicResult = useMemo(
    () => evaluateBoard(board, gridSize, effectiveWinLen, variant !== 'bolt'),
    [board, effectiveWinLen, gridSize, variant],
  );

  const gobbletResult = useMemo<WinResult>(() => {
    const flat: CellValue[] = gobbletBoard.map((p) => (p ? p.owner : null));
    const res = evaluateBoard(flat, 3, 3, false);
    if (res.winner) return res;
    const xCan = canPlayerMoveGobblet(gobbletBoard, reserveX);
    const oCan = canPlayerMoveGobblet(gobbletBoard, reserveO);
    if ((!xCan && turn === 'X') || (!oCan && turn === 'O') || (!xCan && !oCan)) {
      return { winner: 'draw', line: null };
    }
    return { winner: null, line: null };
  }, [gobbletBoard, reserveO, reserveX, turn]);

  const result: WinResult = variant === 'gobblet' ? gobbletResult : classicResult;
  const isRoundOver = result.winner !== null;

  const fadingIdx = useMemo(() => {
    if (variant !== 'bolt' || isRoundOver) return null;
    const activeQ = turn === 'X' ? queueX : queueO;
    return activeQ.length >= 3 ? activeQ[0] : null;
  }, [isRoundOver, queueO, queueX, turn, variant]);

  const clearAiTimer = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAiTimer();
  }, [clearAiTimer]);

  // Score outcome once when round ends
  useEffect(() => {
    if (!isRoundOver || scoredRoundRef.current) return;
    scoredRoundRef.current = true;
    if (result.winner === 'X') {
      setScores((prev) => ({ ...prev, X: prev.X + 1 }));
      setTotalWins((w) => w + 1);
      setStreak((s) => s + 1);
    } else if (result.winner === 'O') {
      setScores((prev) => ({ ...prev, O: prev.O + 1 }));
      setStreak(0);
    } else if (result.winner === 'draw') {
      setScores((prev) => ({ ...prev, draws: prev.draws + 1 }));
    }
  }, [isRoundOver, result.winner]);

  const commitStandardMove = useCallback(
    (idx: number, mark: PlayerMark) => {
      if (variant === 'bolt') {
        const next = applyBoltStep(board, queueX, queueO, idx, mark);
        setBoard(next.board);
        setQueueX(next.queueX);
        setQueueO(next.queueO);
      } else {
        const next = board.slice();
        next[idx] = mark;
        setBoard(next);
      }
      setTurn(mark === 'X' ? 'O' : 'X');
    },
    [board, queueO, queueX, variant],
  );

  const commitGobbletMove = useCallback(
    (idx: number, mark: PlayerMark, size: GobbletSize) => {
      const activeReserve = mark === 'X' ? reserveX : reserveO;
      if (activeReserve[size] <= 0) return;
      const existing = gobbletBoard[idx];
      if (existing && existing.size >= size) return;

      const nextBoard = gobbletBoard.slice();
      nextBoard[idx] = { owner: mark, size };
      setGobbletBoard(nextBoard);

      const nextReserveX: GobbletReserve =
        mark === 'X' ? { ...reserveX, [size]: reserveX[size] - 1 } : reserveX;
      const nextReserveO: GobbletReserve =
        mark === 'O' ? { ...reserveO, [size]: reserveO[size] - 1 } : reserveO;

      if (mark === 'X') {
        setReserveX(nextReserveX);
      } else {
        setReserveO(nextReserveO);
      }

      const nextTurn: PlayerMark = mark === 'X' ? 'O' : 'X';
      const targetReserveForPicker =
        opponentMode === 'local' && nextTurn === 'O' ? nextReserveO : nextReserveX;
      if (targetReserveForPicker[selectedSize] <= 0) {
        const fallback = ([3, 2, 1] as GobbletSize[]).find(
          (s) => targetReserveForPicker[s] > 0,
        );
        if (fallback) setSelectedSize(fallback);
      }
      setTurn(nextTurn);
    },
    [gobbletBoard, opponentMode, reserveO, reserveX, selectedSize],
  );

  // Trigger AI turn
  useEffect(() => {
    if (opponentMode !== 'ai' || turn !== 'O' || isRoundOver) {
      setAiThinking(false);
      return;
    }

    setAiThinking(true);
    clearAiTimer();

    aiTimerRef.current = window.setTimeout(() => {
      aiTimerRef.current = null;
      setAiThinking(false);

      if (variant === 'gobblet') {
        const pick = pickGobbletAiMove(gobbletBoard, reserveO, difficulty);
        if (pick) {
          commitGobbletMove(pick.idx, 'O', pick.size);
        }
        return;
      }

      if (variant === 'bolt') {
        const move = pickBoltAiMove(board, queueX, queueO, 'O', difficulty);
        if (move !== null && board[move] === null) {
          commitStandardMove(move, 'O');
        }
        return;
      }

      if (variant === 'grid4') {
        const move = pick4x4AiMove(board, 'O', difficulty, winLen4);
        if (move !== null && board[move] === null) {
          commitStandardMove(move, 'O');
        }
        return;
      }

      const move = pickClassic3x3AiMove(board, 'O', difficulty);
      if (move !== null && board[move] === null) {
        commitStandardMove(move, 'O');
      }
    }, 300);

    return () => clearAiTimer();
  }, [
    board,
    clearAiTimer,
    commitGobbletMove,
    commitStandardMove,
    difficulty,
    gobbletBoard,
    isRoundOver,
    opponentMode,
    queueO,
    queueX,
    reserveO,
    turn,
    variant,
    winLen4,
  ]);

  const resetRound = useCallback(
    (nextVariant: GameVariant = variant, nextStarter?: PlayerMark) => {
      clearAiTimer();
      scoredRoundRef.current = false;
      setAiThinking(false);

      const effectiveSize: 3 | 4 = nextVariant === 'grid4' ? 4 : 3;
      const effectiveStarter = nextStarter ?? (starter === 'X' ? 'O' : 'X');
      setStarter(effectiveStarter);
      setTurn(effectiveStarter);
      setBoard(Array<CellValue>(effectiveSize * effectiveSize).fill(null));
      setQueueX([]);
      setQueueO([]);
      setGobbletBoard(Array<GobbletPiece | null>(9).fill(null));
      setReserveX(createInitialReserve());
      setReserveO(createInitialReserve());
      setSelectedSize(2);
    },
    [clearAiTimer, starter, variant],
  );

  const handleVariantChange = (nextVariant: GameVariant) => {
    if (nextVariant === variant) return;
    setVariant(nextVariant);
    resetRound(nextVariant, 'X');
  };

  const handleOpponentSwitch = (nextMode: OpponentMode) => {
    if (nextMode === opponentMode) return;
    setOpponentMode(nextMode);
    setScores({ X: 0, O: 0, draws: 0 });
    setStreak(0);
    resetRound(variant, 'X');
  };

  const handleDifficultyChange = (nextDiff: AiDifficulty) => {
    if (nextDiff === difficulty) return;
    setDifficulty(nextDiff);
    resetRound(variant, 'X');
  };

  const handleWinLen4Change = (nextLen: WinLength) => {
    if (nextLen === winLen4) return;
    setWinLen4(nextLen);
    resetRound('grid4', 'X');
  };

  const handleStandardCellClick = (index: number) => {
    if (isRoundOver || aiThinking) return;
    if (opponentMode === 'ai' && turn === 'O') return;
    if (board[index] !== null) return;
    commitStandardMove(index, turn);
  };

  const handleGobbletCellClick = (index: number) => {
    if (isRoundOver || aiThinking) return;
    if (opponentMode === 'ai' && turn === 'O') return;
    commitGobbletMove(index, turn, selectedSize);
  };

  const activeReserve = turn === 'X' ? reserveX : reserveO;
  const strikeCoords =
    variant !== 'gobblet' && result.line ? getLineSvgCoords(result.line, gridSize) : null;

  let statusText: string;
  if (result.winner === 'X') {
    statusText = opponentMode === 'ai' ? 'Você venceu a rodada!' : 'Vitória do Jogador 1 (X)!';
  } else if (result.winner === 'O') {
    statusText = opponentMode === 'ai' ? 'A IA do Asilo venceu!' : 'Vitória do Jogador 2 (O)!';
  } else if (result.winner === 'draw') {
    statusText = 'Empate na mesa!';
  } else if (aiThinking) {
    statusText = 'IA calculando jogada...';
  } else if (opponentMode === 'ai') {
    statusText = turn === 'X' ? 'Sua vez (X)' : 'Vez da IA (O)';
  } else {
    statusText = `Vez de ${turn}`;
  }

  const currentVariantDesc =
    variant === 'grid4'
      ? `Grade 4×4 · ${winLen4} em linha`
      : VARIANT_META.find((v) => v.id === variant)?.desc ?? '';

  return (
    <section
      aria-label="Asilo · Jogo da Velha"
      className="quime-pixel-root quime-pixel-panel w-full p-3 sm:p-4 text-amber-50 select-none"
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 border-[#3c2d21]">
        <div className="min-w-0">
          <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-200 truncate">
            Asilo · Jogo da Velha
          </h2>
          <p className="quime-pixel-text text-sm leading-none text-amber-100/75 mt-0.5 truncate">
            {currentVariantDesc}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            aria-label="Vitórias e sequência"
            className="quime-pixel-slot px-2 py-1 inline-flex items-center gap-2 text-[11px] font-bold tabular-nums"
          >
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Trophy className="w-3 h-3 pointer-events-none" strokeWidth={2} />
              <span>{totalWins}</span>
            </span>
            <span className="text-[#4a3728]">|</span>
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Flame className="w-3 h-3 pointer-events-none" strokeWidth={2} />
              <span>{streak}</span>
            </span>
          </div>

          <AccessibleTooltip content="Reiniciar rodada" side="left">
            <button
              type="button"
              onClick={() => resetRound(variant, 'X')}
              aria-label="Reiniciar rodada"
              className="quime-pixel-btn h-7 w-7 inline-flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 pointer-events-none" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
        </div>
      </header>

      {/* Variant Selector */}
      <div
        role="group"
        aria-label="Modo do tabuleiro"
        className="mt-2.5 flex flex-wrap items-center gap-1.5"
      >
        {VARIANT_META.map((item) => {
          const active = variant === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleVariantChange(item.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer ${
                active ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              <VariantIcon variant={item.id} />
              <span>{item.label}</span>
            </button>
          );
        })}

        {variant === 'grid4' && (
          <div
            role="group"
            aria-label="Comprimento da linha no modo 4 por 4"
            className="inline-flex items-center gap-1 ml-auto"
          >
            {([3, 4] as WinLength[]).map((len) => {
              const active = winLen4 === len;
              return (
                <button
                  key={len}
                  type="button"
                  onClick={() => handleWinLen4Change(len)}
                  aria-pressed={active}
                  className={`px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                    active ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
                  }`}
                >
                  {len} em linha
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Opponent & Difficulty Controls */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
        <div role="group" aria-label="Tipo de oponente" className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleOpponentSwitch('ai')}
            aria-pressed={opponentMode === 'ai'}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
              opponentMode === 'ai' ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
            }`}
          >
            <Bot className="w-3 h-3 pointer-events-none" strokeWidth={2} />
            <span>1P vs IA</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpponentSwitch('local')}
            aria-pressed={opponentMode === 'local'}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
              opponentMode === 'local' ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
            }`}
          >
            <Users className="w-3 h-3 pointer-events-none" strokeWidth={2} />
            <span>2P Local</span>
          </button>
        </div>

        {opponentMode === 'ai' && (
          <div role="group" aria-label="Dificuldade da IA" className="inline-flex items-center gap-1">
            {DIFFICULTY_META.map((item) => {
              const active = difficulty === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleDifficultyChange(item.id)}
                  aria-pressed={active}
                  className={`px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                    active ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pixel Scoreboard */}
      <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
        <div className="quime-pixel-slot px-2 py-1.5">
          <div className="text-[10px] uppercase font-bold text-sky-300">
            {opponentMode === 'ai' ? 'Você (X)' : 'Jog. 1 (X)'}
          </div>
          <div className="text-sm font-bold tabular-nums text-amber-50">{scores.X}</div>
        </div>
        <div className="quime-pixel-slot px-2 py-1.5">
          <div className="text-[10px] uppercase font-bold text-amber-200/70">Empates</div>
          <div className="text-sm font-bold tabular-nums text-amber-100">{scores.draws}</div>
        </div>
        <div className="quime-pixel-slot px-2 py-1.5">
          <div className="text-[10px] uppercase font-bold text-rose-300">
            {opponentMode === 'ai' ? 'IA (O)' : 'Jog. 2 (O)'}
          </div>
          <div className="text-sm font-bold tabular-nums text-amber-50">{scores.O}</div>
        </div>
      </div>

      {/* Bolt Vanishing Warning */}
      {variant === 'bolt' && fadingIdx !== null && !isRoundOver && (
        <div
          role="note"
          className="mt-2.5 quime-pixel-panel-dark px-2.5 py-1.5 flex items-center justify-center gap-1.5 text-[11px] font-bold text-amber-300 border-amber-400"
        >
          <Timer className="w-3.5 h-3.5 animate-pulse pointer-events-none" strokeWidth={2} />
          <span>Peça {turn} destacada vai sumir nesta jogada!</span>
        </div>
      )}

      {/* Gobblet Stock Controls */}
      {variant === 'gobblet' && (
        <div className="mt-2.5 quime-pixel-panel-dark px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Selecionar tamanho da peça" className="flex items-center gap-1.5">
            {([1, 2, 3] as GobbletSize[]).map((size) => {
              const count = activeReserve[size];
              const active = selectedSize === size;
              const disabled = count <= 0 || isRoundOver || (opponentMode === 'ai' && turn === 'O');
              return (
                <button
                  key={size}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedSize(size)}
                  aria-pressed={active}
                  aria-label={`Peça tamanho ${GOBBLET_LABELS[size]} (${count} restantes)`}
                  className={`px-2 py-1 text-[11px] font-bold tabular-nums cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    active ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
                  }`}
                >
                  {GOBBLET_LABELS[size]}×{count}
                </button>
              );
            })}
          </div>

          <div className="quime-pixel-text text-sm text-amber-100/80 tabular-nums">
            {opponentMode === 'ai'
              ? `IA: P×${reserveO[1]} M×${reserveO[2]} G×${reserveO[3]}`
              : `Turno: ${turn}`}
          </div>
        </div>
      )}

      {/* Board */}
      <div className="mt-3 flex justify-center">
        {variant === 'gobblet' ? (
          <div
            role="grid"
            aria-label="Tabuleiro 3 por 3 Engole-Peça"
            className="quime-pixel-panel-dark relative grid grid-cols-3 gap-2 w-full max-w-[264px] sm:max-w-[280px] aspect-square p-2.5"
          >
            {gobbletBoard.map((piece, idx) => {
              const row = Math.floor(idx / 3) + 1;
              const col = (idx % 3) + 1;
              const isWinCell = result.line?.includes(idx) ?? false;
              const canPlace =
                !isRoundOver &&
                !aiThinking &&
                !(opponentMode === 'ai' && turn === 'O') &&
                activeReserve[selectedSize] > 0 &&
                (!piece || piece.size < selectedSize);

              const glyphSizeClass =
                piece?.size === 3
                  ? 'w-11 h-11 sm:w-12 sm:h-12'
                  : piece?.size === 2
                    ? 'w-8 h-8 sm:w-9 sm:h-9'
                    : 'w-5 h-5 sm:w-6 sm:h-6';

              const ariaText = piece
                ? `Linha ${row}, coluna ${col}: ${piece.owner} tamanho ${GOBBLET_LABELS[piece.size]}`
                : `Linha ${row}, coluna ${col}: vazio`;

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!canPlace}
                  onClick={() => handleGobbletCellClick(idx)}
                  aria-label={ariaText}
                  className={`relative flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer disabled:cursor-default ${
                    isWinCell
                      ? 'quime-pixel-slot-active'
                      : canPlace
                        ? 'quime-pixel-btn'
                        : 'quime-pixel-slot'
                  }`}
                >
                  {piece ? (
                    <>
                      {piece.owner === 'X' ? (
                        <PixelMarkX className={glyphSizeClass} isWinning={isWinCell} />
                      ) : (
                        <PixelMarkO className={glyphSizeClass} isWinning={isWinCell} />
                      )}
                      <span
                        className={`absolute bottom-0.5 right-0.5 px-1 text-[9px] font-bold leading-tight border border-[#090705] ${
                          piece.owner === 'X'
                            ? 'bg-sky-950 text-sky-200'
                            : 'bg-rose-950 text-rose-200'
                        }`}
                      >
                        {GOBBLET_LABELS[piece.size]}
                      </span>
                    </>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <div
            role="grid"
            aria-label={`Tabuleiro ${gridSize} por ${gridSize} do Jogo da Velha`}
            className={`quime-pixel-panel-dark relative grid ${
              gridSize === 4 ? 'grid-cols-4 gap-1.5' : 'grid-cols-3 gap-2'
            } w-full max-w-[264px] sm:max-w-[280px] aspect-square p-2.5`}
          >
            {board.map((cell, index) => {
              const row = Math.floor(index / gridSize) + 1;
              const col = (index % gridSize) + 1;
              const isWinCell = result.line?.includes(index) ?? false;
              const isFading = fadingIdx === index;
              const isDisabled =
                cell !== null || isRoundOver || aiThinking || (opponentMode === 'ai' && turn === 'O');
              const glyphSizeClass =
                gridSize === 4 ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-10 h-10 sm:w-11 sm:h-11';

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => handleStandardCellClick(index)}
                  disabled={isDisabled}
                  aria-label={`Linha ${row}, coluna ${col}: ${cell ?? 'vazio'}${
                    isFading ? ' (vai sumir)' : ''
                  }`}
                  className={`relative flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer disabled:cursor-default ${
                    isWinCell
                      ? 'quime-pixel-slot-active'
                      : isFading
                        ? 'quime-pixel-slot border-dashed border-amber-400 bg-[#2b1f10]'
                        : cell !== null
                          ? 'quime-pixel-slot'
                          : 'quime-pixel-btn'
                  }`}
                >
                  {cell === 'X' ? (
                    <PixelMarkX
                      className={glyphSizeClass}
                      isWinning={isWinCell}
                      isFading={isFading}
                    />
                  ) : cell === 'O' ? (
                    <PixelMarkO
                      className={glyphSizeClass}
                      isWinning={isWinCell}
                      isFading={isFading}
                    />
                  ) : null}

                  {isFading && (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1 bg-amber-400 text-[#090705] border border-[#090705] text-[8px] font-bold uppercase whitespace-nowrap">
                      SUMIRÁ
                    </span>
                  )}
                </button>
              );
            })}

            {strikeCoords && (
              <svg
                viewBox="0 0 300 300"
                shapeRendering="crispEdges"
                className="pointer-events-none absolute inset-0 w-full h-full z-10 p-2.5"
                aria-hidden="true"
              >
                <line
                  x1={strikeCoords[0]}
                  y1={strikeCoords[1]}
                  x2={strikeCoords[2]}
                  y2={strikeCoords[3]}
                  stroke="#fbbf24"
                  strokeWidth="8"
                />
              </svg>
            )}
          </div>
        )}
      </div>

      {/* Footer Status */}
      <footer className="mt-3 quime-pixel-panel-dark px-3 py-2 flex items-center justify-between gap-2">
        <p
          role="status"
          aria-live="polite"
          className={`text-[11px] sm:text-xs font-bold ${
            result.winner === 'X'
              ? 'text-emerald-300'
              : result.winner === 'O'
                ? 'text-rose-300'
                : result.winner === 'draw'
                  ? 'text-amber-300'
                  : 'text-amber-100'
          }`}
        >
          {statusText}
        </p>

        {isRoundOver ? (
          <button
            type="button"
            onClick={() => resetRound(variant)}
            className="quime-pixel-btn quime-pixel-btn-active inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold uppercase cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3 pointer-events-none" strokeWidth={2} />
            <span>Nova rodada</span>
          </button>
        ) : (
          <span className="quime-pixel-text text-sm text-amber-200/70 tabular-nums shrink-0">
            {variant === 'gobblet'
              ? `${gobbletBoard.filter((c) => c !== null).length}/9 casas`
              : `${board.filter((c) => c !== null).length}/${gridSize * gridSize} casas`}
          </span>
        )}
      </footer>
    </section>
  );
}
