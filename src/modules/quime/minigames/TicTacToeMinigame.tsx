import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Flame,
  Globe,
  Grid2x2,
  Grid3x3,
  Infinity as InfinityIcon,
  Layers,
  LayoutGrid,
  RotateCcw,
  Timer,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PixelIconButton } from '../components/PixelUi';
import {
  isQuimeAudioMuted,
  playPixelSfx,
  toggleQuimeAudioMuted,
} from '../pixelAudio';
import { canActInTwoPlayerTurn } from './minigameMultiplayerService';
import { useMinigameStationContext } from './useMinigameStationSession';
import '../quime.css';

type PlayerMark = 'X' | 'O';
type CellValue = PlayerMark | null;
type SubBoardOutcome = PlayerMark | 'draw' | null;
type OpponentMode = 'ai' | 'local' | 'online';
type AiDifficulty = 'facil' | 'medio' | 'imbativel';
type GameVariant = 'classic3' | 'grid4' | 'ultimate' | 'gobblet';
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

interface UltimateCoord {
  subIdx: number;
  cellIdx: number;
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
  { id: 'ultimate', label: 'Ultimate 9×9', desc: 'Ultimate 9×9 · 3×3 macro' },
  { id: 'gobblet', label: 'Engole-Peça', desc: 'Gobblet P < M < G' },
];

function createInitialReserve(): GobbletReserve {
  return { 1: 3, 2: 3, 3: 2 };
}

function createEmptyUltimateBoards(): CellValue[][] {
  return Array.from({ length: 9 }, () => Array<CellValue>(9).fill(null));
}

function buildWinningLines(size: 3 | 4, winLen: WinLength): number[][] {
  const lines: number[][] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - winLen; c++) {
      const line: number[] = [];
      for (let k = 0; k < winLen; k++) line.push(r * size + (c + k));
      lines.push(line);
    }
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - winLen; r++) {
      const line: number[] = [];
      for (let k = 0; k < winLen; k++) line.push((r + k) * size + c);
      lines.push(line);
    }
  }
  for (let r = 0; r <= size - winLen; r++) {
    for (let c = 0; c <= size - winLen; c++) {
      const line: number[] = [];
      for (let k = 0; k < winLen; k++) line.push((r + k) * size + (c + k));
      lines.push(line);
    }
  }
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

function evaluateUltimateMacro(macro: readonly SubBoardOutcome[]): WinResult {
  const macroCells: CellValue[] = macro.map((m) => (m === 'X' || m === 'O' ? m : null));
  const res = evaluateBoard(macroCells, 3, 3, false);
  if (res.winner) return res;
  if (macro.every((m) => m !== null)) {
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
    return empty[Math.floor(Math.random() * empty.length)] ?? null;
  }

  for (const idx of empty) {
    const copy = board.slice();
    copy[idx] = aiMark;
    if (evaluateBoard(copy, 3, 3).winner === aiMark) return idx;
  }

  for (const idx of empty) {
    const copy = board.slice();
    copy[idx] = humanMark;
    if (evaluateBoard(copy, 3, 3).winner === humanMark) return idx;
  }

  if (difficulty === 'medio') {
    if (board[4] === null && Math.random() < 0.7) return 4;
    return empty[Math.floor(Math.random() * empty.length)] ?? null;
  }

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
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? empty[0] ?? null;
}

function applyBoltStep(
  board: readonly CellValue[],
  queueX: readonly number[],
  queueO: readonly number[],
  idx: number,
  mark: PlayerMark,
  maxMarks: 3 | 4,
): { board: CellValue[]; queueX: number[]; queueO: number[] } {
  const nextBoard = board.slice();
  const nextX = queueX.slice();
  const nextO = queueO.slice();
  const targetQ = mark === 'X' ? nextX : nextO;

  if (targetQ.length >= maxMarks) {
    const oldest = targetQ.shift();
    if (oldest !== undefined) {
      nextBoard[oldest] = null;
    }
  }
  nextBoard[idx] = mark;
  targetQ.push(idx);
  return { board: nextBoard, queueX: nextX, queueO: nextO };
}

function minimaxBolt3x3(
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
      const next = applyBoltStep(board, queueX, queueO, idx, currentMark, 3);
      const val = minimaxBolt3x3(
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
    const next = applyBoltStep(board, queueX, queueO, idx, currentMark, 3);
    const val = minimaxBolt3x3(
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

function pickBolt3x3AiMove(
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
    return empty[Math.floor(Math.random() * empty.length)] ?? null;
  }

  for (const idx of empty) {
    const next = applyBoltStep(board, queueX, queueO, idx, aiMark, 3);
    if (evaluateBoard(next.board, 3, 3, false).winner === aiMark) return idx;
  }

  const oppThreats = new Set<number>();
  for (const idx of empty) {
    const oppNext = applyBoltStep(board, queueX, queueO, idx, humanMark, 3);
    if (evaluateBoard(oppNext.board, 3, 3, false).winner === humanMark) {
      oppThreats.add(idx);
    }
  }
  if (oppThreats.size > 0 && (difficulty === 'imbativel' || Math.random() < 0.85)) {
    const safeBlocks = Array.from(oppThreats).filter((idx) => {
      const next = applyBoltStep(board, queueX, queueO, idx, aiMark, 3);
      return evaluateBoard(next.board, 3, 3, false).winner !== humanMark;
    });
    if (safeBlocks.length > 0) {
      return safeBlocks[Math.floor(Math.random() * safeBlocks.length)] ?? null;
    }
    return Array.from(oppThreats)[0] ?? null;
  }

  if (difficulty === 'medio') {
    if (board[4] === null && Math.random() < 0.65) return 4;
    return empty[Math.floor(Math.random() * empty.length)] ?? null;
  }

  let bestScore = -Infinity;
  let bestMoves: number[] = [];
  for (const idx of empty) {
    const next = applyBoltStep(board, queueX, queueO, idx, aiMark, 3);
    const score = minimaxBolt3x3(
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
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? empty[0] ?? null;
}

function pick4x4AiMove(
  board: readonly CellValue[],
  aiMark: PlayerMark,
  difficulty: AiDifficulty,
  winLen: WinLength,
  boltQueues?: { queueX: readonly number[]; queueO: readonly number[] },
): number | null {
  const empty = getEmptyIndices(board);
  if (empty.length === 0) return null;
  const oppMark: PlayerMark = aiMark === 'O' ? 'X' : 'O';
  const lines = getLines(4, winLen);
  const allowDraw = !boltQueues;

  if (difficulty === 'facil' && Math.random() < 0.6) {
    return empty[Math.floor(Math.random() * empty.length)] ?? null;
  }

  // 1. Immediate win (respecting Bolt 4-piece shift when active)
  for (const idx of empty) {
    const simBoard = boltQueues
      ? applyBoltStep(board, boltQueues.queueX, boltQueues.queueO, idx, aiMark, 4).board
      : (() => {
          const copy = board.slice();
          copy[idx] = aiMark;
          return copy;
        })();
    if (evaluateBoard(simBoard, 4, winLen, allowDraw).winner === aiMark) return idx;
  }

  // 2. Immediate block
  for (const idx of empty) {
    const simOpp = boltQueues
      ? applyBoltStep(board, boltQueues.queueX, boltQueues.queueO, idx, oppMark, 4).board
      : (() => {
          const copy = board.slice();
          copy[idx] = oppMark;
          return copy;
        })();
    if (evaluateBoard(simOpp, 4, winLen, allowDraw).winner === oppMark) return idx;
  }

  if (difficulty === 'medio' && Math.random() < 0.3) {
    return empty[Math.floor(Math.random() * empty.length)] ?? null;
  }

  const centerBonus = new Set([5, 6, 9, 10]);
  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of empty) {
    const projected = boltQueues
      ? applyBoltStep(board, boltQueues.queueX, boltQueues.queueO, idx, aiMark, 4)
      : null;
    const evalBoardRef = projected ? projected.board : board;

    let score = centerBonus.has(idx) ? 4 : 1;
    for (const line of lines) {
      if (!line.includes(idx)) continue;
      let aiCount = 0;
      let oppCount = 0;
      for (const cellIdx of line) {
        if (cellIdx === idx) continue;
        if (evalBoardRef[cellIdx] === aiMark) aiCount++;
        else if (evalBoardRef[cellIdx] === oppMark) oppCount++;
      }
      if (aiCount > 0 && oppCount > 0) continue;
      if (oppCount === 0) {
        score += (aiCount + 1) * (aiCount + 1) * 5;
      } else if (aiCount === 0) {
        score += oppCount * oppCount * 4;
      }
    }

    if (difficulty === 'imbativel') {
      const draft = projected ? projected.board.slice() : board.slice();
      draft[idx] = aiMark;
      let nextWinThreats = 0;
      for (const follow of empty) {
        if (follow === idx) continue;
        const followBoard = projected
          ? applyBoltStep(
              projected.board,
              projected.queueX,
              projected.queueO,
              follow,
              aiMark,
              4,
            ).board
          : (() => {
              const c = draft.slice();
              c[follow] = aiMark;
              return c;
            })();
        if (evaluateBoard(followBoard, 4, winLen, allowDraw).winner === aiMark) {
          nextWinThreats++;
        }
      }
      if (nextWinThreats >= 2) score += 35;

      const oppBase = boltQueues
        ? applyBoltStep(board, boltQueues.queueX, boltQueues.queueO, idx, oppMark, 4)
        : null;
      const oppDraft = oppBase ? oppBase.board.slice() : board.slice();
      oppDraft[idx] = oppMark;
      let oppWinThreats = 0;
      for (const follow of empty) {
        if (follow === idx) continue;
        const followOpp = oppBase
          ? applyBoltStep(oppBase.board, oppBase.queueX, oppBase.queueO, follow, oppMark, 4)
              .board
          : (() => {
              const c = oppDraft.slice();
              c[follow] = oppMark;
              return c;
            })();
        if (evaluateBoard(followOpp, 4, winLen, allowDraw).winner === oppMark) {
          oppWinThreats++;
        }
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

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? empty[0] ?? null;
}

function hasImmediateSubWin(subBoard: readonly CellValue[], mark: PlayerMark): boolean {
  for (let i = 0; i < 9; i++) {
    if (subBoard[i] !== null) continue;
    const copy = subBoard.slice();
    copy[i] = mark;
    if (evaluateBoard(copy, 3, 3, false).winner === mark) return true;
  }
  return false;
}

function pickUltimateAiMove(
  ultBoards: readonly (readonly CellValue[])[],
  ultMacro: readonly SubBoardOutcome[],
  activeSubBoard: number | null,
  aiMark: PlayerMark,
  difficulty: AiDifficulty,
): UltimateCoord | null {
  const humanMark: PlayerMark = aiMark === 'O' ? 'X' : 'O';
  const allowedSubs: number[] =
    activeSubBoard !== null && ultMacro[activeSubBoard] === null
      ? [activeSubBoard]
      : ultMacro
          .map((state, idx) => (state === null ? idx : -1))
          .filter((idx) => idx >= 0);

  const candidates: UltimateCoord[] = [];
  for (const subIdx of allowedSubs) {
    const sub = ultBoards[subIdx];
    if (!sub) continue;
    for (let cellIdx = 0; cellIdx < 9; cellIdx++) {
      if (sub[cellIdx] === null) {
        candidates.push({ subIdx, cellIdx });
      }
    }
  }
  if (candidates.length === 0) return null;

  if (difficulty === 'facil') {
    return candidates[Math.floor(Math.random() * candidates.length)] ?? null;
  }

  const corners = new Set([0, 2, 6, 8]);
  let bestScore = -Infinity;
  let bestMoves: UltimateCoord[] = [];

  for (const cand of candidates) {
    const { subIdx, cellIdx } = cand;
    const curSub = ultBoards[subIdx];
    if (!curSub) continue;

    const simSub = curSub.slice();
    simSub[cellIdx] = aiMark;
    const subEval = evaluateBoard(simSub, 3, 3, true);

    const simMacro = ultMacro.slice();
    if (subEval.winner !== null) {
      simMacro[subIdx] = subEval.winner;
    }

    const macroEval = evaluateUltimateMacro(simMacro);
    if (macroEval.winner === aiMark) {
      return cand;
    }

    let score = 0;

    // 1. Winning the current sub-board
    if (subEval.winner === aiMark) {
      score += 220;
      for (const line of LINES_3X3) {
        if (!line.includes(subIdx)) continue;
        let aiMacro = 0;
        let huMacro = 0;
        for (const mIdx of line) {
          if (simMacro[mIdx] === aiMark) aiMacro++;
          else if (simMacro[mIdx] === humanMark || simMacro[mIdx] === 'draw') huMacro++;
        }
        if (huMacro === 0) score += aiMacro * 55;
      }
    }

    // 2. Blocking opponent from winning this sub-board right now
    const oppTest = curSub.slice();
    oppTest[cellIdx] = humanMark;
    if (evaluateBoard(oppTest, 3, 3, false).winner === humanMark) {
      score += 145;
      const oppMacro = ultMacro.slice();
      oppMacro[subIdx] = humanMark;
      if (evaluateUltimateMacro(oppMacro).winner === humanMark) {
        score += 900;
      }
    }

    // 3. Local positional & 2-in-a-row potential inside sub-board
    if (cellIdx === 4) score += 10;
    else if (corners.has(cellIdx)) score += 5;

    if (subIdx === 4) score += 12;
    else if (corners.has(subIdx)) score += 6;

    for (const line of LINES_3X3) {
      if (!line.includes(cellIdx)) continue;
      let aiInLine = 0;
      let huInLine = 0;
      for (const c of line) {
        if (simSub[c] === aiMark) aiInLine++;
        else if (simSub[c] === humanMark) huInLine++;
      }
      if (huInLine === 0 && aiInLine === 2) score += 24;
    }

    // 4. Target routing awareness (where cellIdx sends the opponent next)
    const routingWeight = difficulty === 'imbativel' ? 1 : 0.4;
    const nextTarget = simMacro[cellIdx] === null ? cellIdx : null;

    if (nextTarget === null) {
      // Free choice handed to opponent
      let oppCanWinMacro = false;
      let oppCanWinAnySub = false;
      for (let s = 0; s < 9; s++) {
        if (simMacro[s] !== null) continue;
        const targetSubRef = s === subIdx ? simSub : ultBoards[s];
        if (targetSubRef && hasImmediateSubWin(targetSubRef, humanMark)) {
          oppCanWinAnySub = true;
          const mTest = simMacro.slice();
          mTest[s] = humanMark;
          if (evaluateUltimateMacro(mTest).winner === humanMark) {
            oppCanWinMacro = true;
            break;
          }
        }
      }
      if (oppCanWinMacro) score -= 8000 * routingWeight;
      else if (oppCanWinAnySub) score -= 170 * routingWeight;
      else score -= 70 * routingWeight;
    } else {
      const targetSubRef = nextTarget === subIdx ? simSub : ultBoards[nextTarget];
      if (targetSubRef) {
        if (hasImmediateSubWin(targetSubRef, humanMark)) {
          const mTest = simMacro.slice();
          mTest[nextTarget] = humanMark;
          if (evaluateUltimateMacro(mTest).winner === humanMark) {
            score -= 7500 * routingWeight;
          } else {
            score -= 155 * routingWeight;
          }
        } else {
          let aiPieces = 0;
          let huPieces = 0;
          for (const c of targetSubRef) {
            if (c === aiMark) aiPieces++;
            else if (c === humanMark) huPieces++;
          }
          score += (aiPieces - huPieces) * 10 * routingWeight;
        }
      }
    }

    if (difficulty === 'medio') {
      score += Math.random() * 42;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [cand];
    } else if (score === bestScore) {
      bestMoves.push(cand);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? candidates[0] ?? null;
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
        score += 120 - size * 2;
      }

      if (!cur) {
        const blockFlat: CellValue[] = gobbletBoard.map((p, i) =>
          i === idx ? 'X' : p ? p.owner : null,
        );
        if (evaluateBoard(blockFlat, 3, 3, false).winner === 'X') {
          score += 65 - size;
        }
      } else if (cur.owner === 'X') {
        for (const line of LINES_3X3) {
          if (!line.includes(idx)) continue;
          const xInLine = line.filter((c) => gobbletBoard[c]?.owner === 'X').length;
          if (xInLine >= 2) score += 50;
        }
      }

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
    return pool[Math.floor(Math.random() * pool.length)] ?? candidates[0] ?? null;
  }
  return candidates[0] ?? null;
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
  pop = false,
}: {
  className?: string;
  isWinning?: boolean;
  isFading?: boolean;
  pop?: boolean;
}) {
  const dark = '#0c4a6e';
  const mid = isWinning ? '#6ee7b7' : '#38bdf8';
  const hi = isWinning ? '#d1fae5' : '#bae6fd';
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`${className} pointer-events-none select-none ${
        isFading ? 'quime-pixel-blink' : pop ? 'quime-pixel-pop' : ''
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
  pop = false,
}: {
  className?: string;
  isWinning?: boolean;
  isFading?: boolean;
  pop?: boolean;
}) {
  const dark = '#7f1d1d';
  const mid = isWinning ? '#fde047' : '#fb7185';
  const hi = isWinning ? '#fef9c3' : '#fecdd3';
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`${className} pointer-events-none select-none ${
        isFading ? 'quime-pixel-blink' : pop ? 'quime-pixel-pop' : ''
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
    case 'ultimate':
      return <LayoutGrid className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />;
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

interface TicTacToeOnlineState {
  variant: GameVariant;
  boltMode: boolean;
  winLen4: WinLength;
  board: CellValue[];
  queueX: number[];
  queueO: number[];
  lastBoardIdx: number | null;
  ultBoards: CellValue[][];
  ultMacro: SubBoardOutcome[];
  activeSubBoard: number | null;
  lastUltMove: UltimateCoord | null;
  gobbletBoard: (GobbletPiece | null)[];
  reserveX: GobbletReserve;
  reserveO: GobbletReserve;
  lastGobbletIdx: number | null;
  turn: PlayerMark;
  starter: PlayerMark;
  scores: ScoreBoard;
}

export function TicTacToeMinigame() {
  const stationCtx = useMinigameStationContext();
  const [variant, setVariant] = useState<GameVariant>('classic3');
  const [boltMode, setBoltMode] = useState(false);
  const [winLen4, setWinLen4] = useState<WinLength>(4);
  const [opponentMode, setOpponentMode] = useState<OpponentMode>(() =>
    stationCtx.onlineActive ? 'online' : 'ai',
  );
  const [difficulty, setDifficulty] = useState<AiDifficulty>('imbativel');
  const [muted, setMuted] = useState<boolean>(() => isQuimeAudioMuted());

  const [board, setBoard] = useState<CellValue[]>(() => Array<CellValue>(9).fill(null));
  const [queueX, setQueueX] = useState<number[]>([]);
  const [queueO, setQueueO] = useState<number[]>([]);
  const [lastBoardIdx, setLastBoardIdx] = useState<number | null>(null);

  // Ultimate 9×9 state
  const [ultBoards, setUltBoards] = useState<CellValue[][]>(createEmptyUltimateBoards);
  const [ultMacro, setUltMacro] = useState<SubBoardOutcome[]>(() =>
    Array<SubBoardOutcome>(9).fill(null),
  );
  const [activeSubBoard, setActiveSubBoard] = useState<number | null>(null);
  const [lastUltMove, setLastUltMove] = useState<UltimateCoord | null>(null);

  // Engole-Peça (Gobblet) state
  const [gobbletBoard, setGobbletBoard] = useState<(GobbletPiece | null)[]>(() =>
    Array<GobbletPiece | null>(9).fill(null),
  );
  const [reserveX, setReserveX] = useState<GobbletReserve>(createInitialReserve);
  const [reserveO, setReserveO] = useState<GobbletReserve>(createInitialReserve);
  const [selectedSize, setSelectedSize] = useState<GobbletSize>(2);
  const [lastGobbletIdx, setLastGobbletIdx] = useState<number | null>(null);

  const [turn, setTurn] = useState<PlayerMark>('X');
  const [starter, setStarter] = useState<PlayerMark>('X');
  const [scores, setScores] = useState<ScoreBoard>({ X: 0, O: 0, draws: 0 });
  const [totalWins, setTotalWins] = useState(0);
  const [streak, setStreak] = useState(0);
  const [aiThinking, setAiThinking] = useState(false);

  const aiTimerRef = useRef<number | null>(null);
  const scoredRoundRef = useRef(false);
  const appliedRemoteSeqRef = useRef(0);

  const isOnline = opponentMode === 'online' && stationCtx.onlineActive;
  const myOnlineMark: PlayerMark | null =
    isOnline && stationCtx.mySeatIndex === 0
      ? 'X'
      : isOnline && stationCtx.mySeatIndex === 1
        ? 'O'
        : null;
  const bothOnlineSeated = isOnline && stationCtx.seats.length >= 2;
  const canIMoveOnline =
    isOnline &&
    canActInTwoPlayerTurn(
      stationCtx.mySeatIndex,
      turn === 'X' ? 0 : 1,
      bothOnlineSeated,
    );
  const xSeatName =
    stationCtx.seats.find((s) => s.seatIndex === 0)?.name ?? 'Jog. 1 (Aguardando)';
  const oSeatName =
    stationCtx.seats.find((s) => s.seatIndex === 1)?.name ?? 'Jog. 2 (Aguardando)';

  useEffect(() => {
    if (stationCtx.onlineActive && opponentMode !== 'online') {
      setOpponentMode('online');
    } else if (!stationCtx.onlineActive && opponentMode === 'online') {
      setOpponentMode('ai');
    }
  }, [opponentMode, stationCtx.onlineActive]);

  const isStandardGrid = variant === 'classic3' || variant === 'grid4';
  const isBoltActive = boltMode && isStandardGrid;
  const gridSize: 3 | 4 = variant === 'grid4' ? 4 : 3;
  const effectiveWinLen: WinLength = variant === 'grid4' ? winLen4 : 3;
  const maxBoltMarks: 3 | 4 = gridSize === 4 ? 4 : 3;

  const classicResult = useMemo(
    () => evaluateBoard(board, gridSize, effectiveWinLen, !isBoltActive),
    [board, effectiveWinLen, gridSize, isBoltActive],
  );

  const ultimateResult = useMemo(() => evaluateUltimateMacro(ultMacro), [ultMacro]);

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

  const result: WinResult =
    variant === 'ultimate'
      ? ultimateResult
      : variant === 'gobblet'
        ? gobbletResult
        : classicResult;
  const isRoundOver = result.winner !== null;

  const fadingIdx = useMemo(() => {
    if (!isBoltActive || isRoundOver) return null;
    const activeQ = turn === 'X' ? queueX : queueO;
    return activeQ.length >= maxBoltMarks ? (activeQ[0] ?? null) : null;
  }, [isBoltActive, isRoundOver, maxBoltMarks, queueO, queueX, turn]);

  const clearAiTimer = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAiTimer();
  }, [clearAiTimer]);

  // Score outcome & SFX once when round ends
  useEffect(() => {
    if (!isRoundOver || scoredRoundRef.current) return;
    scoredRoundRef.current = true;
    if (isOnline && !stationCtx.isHost) {
      playPixelSfx(result.winner === myOnlineMark ? 'win' : result.winner === 'draw' ? 'flip' : 'hit');
      return;
    }
    if (result.winner === 'X') {
      playPixelSfx('win');
      setScores((prev) => ({ ...prev, X: prev.X + 1 }));
      setTotalWins((w) => w + 1);
      setStreak((s) => s + 1);
    } else if (result.winner === 'O') {
      playPixelSfx(opponentMode === 'ai' ? 'hit' : 'win');
      setScores((prev) => ({ ...prev, O: prev.O + 1 }));
      setStreak(0);
    } else if (result.winner === 'draw') {
      playPixelSfx('flip');
      setScores((prev) => ({ ...prev, draws: prev.draws + 1 }));
    }
  }, [isOnline, isRoundOver, myOnlineMark, opponentMode, result.winner, stationCtx.isHost]);

  const commitStandardMove = useCallback(
    (idx: number, mark: PlayerMark) => {
      let nextBoard: CellValue[];
      if (isBoltActive) {
        const next = applyBoltStep(board, queueX, queueO, idx, mark, maxBoltMarks);
        nextBoard = next.board;
        setBoard(nextBoard);
        setQueueX(next.queueX);
        setQueueO(next.queueO);
      } else {
        nextBoard = board.slice();
        nextBoard[idx] = mark;
        setBoard(nextBoard);
      }
      setLastBoardIdx(idx);
      const nextEval = evaluateBoard(nextBoard, gridSize, effectiveWinLen, !isBoltActive);
      if (!nextEval.winner) {
        playPixelSfx('move');
      }
      setTurn(mark === 'X' ? 'O' : 'X');
    },
    [board, effectiveWinLen, gridSize, isBoltActive, maxBoltMarks, queueO, queueX],
  );

  const commitUltimateMove = useCallback(
    (subIdx: number, cellIdx: number, mark: PlayerMark) => {
      if (ultimateResult.winner) return;
      if (activeSubBoard !== null && activeSubBoard !== subIdx) return;
      const targetSub = ultBoards[subIdx];
      if (!targetSub || ultMacro[subIdx] !== null || targetSub[cellIdx] !== null) return;

      const nextBoards = ultBoards.map((sub, i) =>
        i === subIdx ? sub.map((c, j) => (j === cellIdx ? mark : c)) : sub,
      );
      const subEval = evaluateBoard(nextBoards[subIdx], 3, 3, true);
      const nextMacro = ultMacro.slice();
      if (subEval.winner !== null) {
        nextMacro[subIdx] = subEval.winner;
      }

      setUltBoards(nextBoards);
      setUltMacro(nextMacro);
      setLastUltMove({ subIdx, cellIdx });
      setActiveSubBoard(nextMacro[cellIdx] === null ? cellIdx : null);

      const macroEval = evaluateUltimateMacro(nextMacro);
      if (!macroEval.winner) {
        if (subEval.winner === 'X' || subEval.winner === 'O') {
          playPixelSfx('pickup');
        } else {
          playPixelSfx('move');
        }
      }
      setTurn(mark === 'X' ? 'O' : 'X');
    },
    [activeSubBoard, ultBoards, ultMacro, ultimateResult.winner],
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
      setLastGobbletIdx(idx);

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
        (opponentMode === 'local' || opponentMode === 'online') && nextTurn === 'O'
          ? nextReserveO
          : nextReserveX;
      if (targetReserveForPicker[selectedSize] <= 0) {
        const fallback = ([3, 2, 1] as GobbletSize[]).find(
          (s) => targetReserveForPicker[s] > 0,
        );
        if (fallback) setSelectedSize(fallback);
      }

      const flat: CellValue[] = nextBoard.map((p) => (p ? p.owner : null));
      const nextEval = evaluateBoard(flat, 3, 3, false);
      if (!nextEval.winner) {
        playPixelSfx(existing && existing.owner !== mark ? 'pickup' : 'move');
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

      if (variant === 'ultimate') {
        const pick = pickUltimateAiMove(
          ultBoards,
          ultMacro,
          activeSubBoard,
          'O',
          difficulty,
        );
        if (pick) {
          commitUltimateMove(pick.subIdx, pick.cellIdx, 'O');
        }
        return;
      }

      if (variant === 'gobblet') {
        const pick = pickGobbletAiMove(gobbletBoard, reserveO, difficulty);
        if (pick) {
          commitGobbletMove(pick.idx, 'O', pick.size);
        }
        return;
      }

      if (variant === 'grid4') {
        const move = pick4x4AiMove(
          board,
          'O',
          difficulty,
          winLen4,
          isBoltActive ? { queueX, queueO } : undefined,
        );
        if (move !== null && board[move] === null) {
          commitStandardMove(move, 'O');
        }
        return;
      }

      if (isBoltActive) {
        const move = pickBolt3x3AiMove(board, queueX, queueO, 'O', difficulty);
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
    activeSubBoard,
    board,
    clearAiTimer,
    commitGobbletMove,
    commitStandardMove,
    commitUltimateMove,
    difficulty,
    gobbletBoard,
    isBoltActive,
    isRoundOver,
    opponentMode,
    queueO,
    queueX,
    reserveO,
    turn,
    ultBoards,
    ultMacro,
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
      setLastBoardIdx(null);

      setUltBoards(createEmptyUltimateBoards());
      setUltMacro(Array<SubBoardOutcome>(9).fill(null));
      setActiveSubBoard(null);
      setLastUltMove(null);

      setGobbletBoard(Array<GobbletPiece | null>(9).fill(null));
      setReserveX(createInitialReserve());
      setReserveO(createInitialReserve());
      setSelectedSize(2);
      setLastGobbletIdx(null);
    },
    [clearAiTimer, starter, variant],
  );

  // Hydrate non-host from online station stateJson
  useEffect(() => {
    if (!isOnline || !stationCtx.station?.stateJson) return;
    if (stationCtx.isHost && appliedRemoteSeqRef.current > 0) return;
    if (stationCtx.station.stateSeq <= appliedRemoteSeqRef.current) return;
    try {
      const parsed = JSON.parse(stationCtx.station.stateJson) as TicTacToeOnlineState;
      if (!parsed || !Array.isArray(parsed.board)) return;
      appliedRemoteSeqRef.current = stationCtx.station.stateSeq;
      setVariant(parsed.variant);
      setBoltMode(Boolean(parsed.boltMode));
      setWinLen4(parsed.winLen4 === 3 ? 3 : 4);
      setBoard(parsed.board);
      setQueueX(parsed.queueX ?? []);
      setQueueO(parsed.queueO ?? []);
      setLastBoardIdx(parsed.lastBoardIdx ?? null);
      setUltBoards(parsed.ultBoards ?? createEmptyUltimateBoards());
      setUltMacro(parsed.ultMacro ?? Array<SubBoardOutcome>(9).fill(null));
      setActiveSubBoard(parsed.activeSubBoard ?? null);
      setLastUltMove(parsed.lastUltMove ?? null);
      setGobbletBoard(parsed.gobbletBoard ?? Array<GobbletPiece | null>(9).fill(null));
      setReserveX(parsed.reserveX ?? createInitialReserve());
      setReserveO(parsed.reserveO ?? createInitialReserve());
      setLastGobbletIdx(parsed.lastGobbletIdx ?? null);
      setTurn(parsed.turn);
      setStarter(parsed.starter);
      setScores(parsed.scores ?? { X: 0, O: 0, draws: 0 });
      scoredRoundRef.current = false;
    } catch {
      // ignore malformed remote state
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
    const payload: TicTacToeOnlineState = {
      variant,
      boltMode,
      winLen4,
      board,
      queueX,
      queueO,
      lastBoardIdx,
      ultBoards,
      ultMacro,
      activeSubBoard,
      lastUltMove,
      gobbletBoard,
      reserveX,
      reserveO,
      lastGobbletIdx,
      turn,
      starter,
      scores,
    };
    stationCtx.publishHostState(
      isRoundOver ? 'finished' : bothOnlineSeated ? 'playing' : 'waiting',
      payload,
    );
  }, [
    activeSubBoard,
    board,
    boltMode,
    bothOnlineSeated,
    gobbletBoard,
    isOnline,
    isRoundOver,
    lastBoardIdx,
    lastGobbletIdx,
    lastUltMove,
    queueO,
    queueX,
    reserveO,
    reserveX,
    scores,
    starter,
    stationCtx,
    turn,
    ultBoards,
    ultMacro,
    variant,
    winLen4,
  ]);

  const handleToggleMute = () => {
    const nextMuted = toggleQuimeAudioMuted();
    setMuted(nextMuted);
    if (!nextMuted) {
      playPixelSfx('click');
    }
  };

  const handleVariantChange = (nextVariant: GameVariant) => {
    if (nextVariant === variant) return;
    if (isOnline && !stationCtx.isHost) return;
    playPixelSfx('click');
    setVariant(nextVariant);
    resetRound(nextVariant, 'X');
  };

  const handleToggleBolt = () => {
    if (isOnline && !stationCtx.isHost) return;
    playPixelSfx('click');
    if (!isStandardGrid) {
      setVariant('classic3');
      setBoltMode(true);
      resetRound('classic3', 'X');
      return;
    }
    setBoltMode((prev) => !prev);
    resetRound(variant, 'X');
  };

  const handleOpponentSwitch = (nextMode: OpponentMode) => {
    if (nextMode === opponentMode) return;
    playPixelSfx('click');
    if (nextMode === 'online') {
      stationCtx.setOnlineActive(true);
    } else if (stationCtx.onlineActive) {
      stationCtx.setOnlineActive(false);
    }
    setOpponentMode(nextMode);
    setScores({ X: 0, O: 0, draws: 0 });
    setStreak(0);
    resetRound(variant, 'X');
  };

  const handleDifficultyChange = (nextDiff: AiDifficulty) => {
    if (nextDiff === difficulty) return;
    playPixelSfx('click');
    setDifficulty(nextDiff);
    resetRound(variant, 'X');
  };

  const handleWinLen4Change = (nextLen: WinLength) => {
    if (nextLen === winLen4) return;
    if (isOnline && !stationCtx.isHost) return;
    playPixelSfx('click');
    setWinLen4(nextLen);
    resetRound('grid4', 'X');
  };

  const handleStandardCellClick = (index: number) => {
    if (isRoundOver || aiThinking) return;
    if (opponentMode === 'ai' && turn === 'O') return;
    if (isOnline && !canIMoveOnline) return;
    if (board[index] !== null) return;
    if (isOnline && !stationCtx.isHost) {
      stationCtx.sendClientAction('ttt_standard', { index });
      return;
    }
    commitStandardMove(index, turn);
  };

  const handleUltimateCellClick = (subIdx: number, cellIdx: number) => {
    if (isRoundOver || aiThinking) return;
    if (opponentMode === 'ai' && turn === 'O') return;
    if (isOnline && !canIMoveOnline) return;
    if (isOnline && !stationCtx.isHost) {
      stationCtx.sendClientAction('ttt_ultimate', { subIdx, cellIdx });
      return;
    }
    commitUltimateMove(subIdx, cellIdx, turn);
  };

  const handleGobbletCellClick = (index: number) => {
    if (isRoundOver || aiThinking) return;
    if (opponentMode === 'ai' && turn === 'O') return;
    if (isOnline && !canIMoveOnline) return;
    if (isOnline && !stationCtx.isHost) {
      stationCtx.sendClientAction('ttt_gobblet', { index, size: selectedSize });
      return;
    }
    commitGobbletMove(index, turn, selectedSize);
  };

  // Host processes remote Player 2 actions & rematch requests
  useEffect(() => {
    if (!isOnline || !stationCtx.isHost) return;
    return stationCtx.onClientAction((inp) => {
      const seat = stationCtx.seats.find((s) => s.uid === inp.uid);
      if (!seat) return;
      const actorMark: PlayerMark | null =
        seat.seatIndex === 0 ? 'X' : seat.seatIndex === 1 ? 'O' : null;
      if (!actorMark) return;

      if (inp.actionKind === 'ttt_reset' && isRoundOver) {
        resetRound(variant);
        return;
      }

      if (isRoundOver || actorMark !== turn) return;

      try {
        if (inp.actionKind === 'ttt_standard' && isStandardGrid) {
          const data = JSON.parse(inp.payloadJson) as { index?: number };
          if (
            typeof data.index === 'number' &&
            data.index >= 0 &&
            data.index < board.length &&
            board[data.index] === null
          ) {
            commitStandardMove(data.index, actorMark);
          }
        } else if (inp.actionKind === 'ttt_ultimate' && variant === 'ultimate') {
          const data = JSON.parse(inp.payloadJson) as {
            subIdx?: number;
            cellIdx?: number;
          };
          if (
            typeof data.subIdx === 'number' &&
            typeof data.cellIdx === 'number'
          ) {
            commitUltimateMove(data.subIdx, data.cellIdx, actorMark);
          }
        } else if (inp.actionKind === 'ttt_gobblet' && variant === 'gobblet') {
          const data = JSON.parse(inp.payloadJson) as {
            index?: number;
            size?: GobbletSize;
          };
          if (
            typeof data.index === 'number' &&
            data.index >= 0 &&
            data.index < 9 &&
            (data.size === 1 || data.size === 2 || data.size === 3)
          ) {
            commitGobbletMove(data.index, actorMark, data.size);
          }
        }
      } catch {
        // ignore malformed remote input
      }
    });
  }, [
    board,
    commitGobbletMove,
    commitStandardMove,
    commitUltimateMove,
    isOnline,
    isRoundOver,
    isStandardGrid,
    resetRound,
    stationCtx,
    turn,
    variant,
  ]);

  const activeReserve =
    isOnline && myOnlineMark
      ? myOnlineMark === 'X'
        ? reserveX
        : reserveO
      : turn === 'X'
        ? reserveX
        : reserveO;
  const strikeCoords =
    isStandardGrid && result.line ? getLineSvgCoords(result.line, gridSize) : null;
  const ultimateMacroStrikeCoords =
    variant === 'ultimate' && ultimateResult.line
      ? getLineSvgCoords(ultimateResult.line, 3)
      : null;

  const ultConqueredX = ultMacro.filter((m) => m === 'X').length;
  const ultConqueredO = ultMacro.filter((m) => m === 'O').length;

  let statusText: string;
  if (result.winner === 'X') {
    statusText = isOnline
      ? `Vitória de ${xSeatName} (X)!`
      : opponentMode === 'ai'
        ? 'Você venceu a rodada!'
        : 'Vitória do Jogador 1 (X)!';
  } else if (result.winner === 'O') {
    statusText = isOnline
      ? `Vitória de ${oSeatName} (O)!`
      : opponentMode === 'ai'
        ? 'A IA do Asilo venceu!'
        : 'Vitória do Jogador 2 (O)!';
  } else if (result.winner === 'draw') {
    statusText = 'Empate na mesa!';
  } else if (isOnline && !bothOnlineSeated) {
    statusText = 'Aguardando 2º jogador sentar na mesa...';
  } else if (aiThinking) {
    statusText = 'IA calculando jogada...';
  } else if (isOnline) {
    statusText = stationCtx.isSpectator
      ? `Assistindo · Vez de ${turn === 'X' ? xSeatName : oSeatName} (${turn})`
      : canIMoveOnline
        ? `Sua vez (${myOnlineMark})`
        : `Vez de ${turn === 'X' ? xSeatName : oSeatName} (${turn})`;
  } else if (opponentMode === 'ai') {
    statusText = turn === 'X' ? 'Sua vez (X)' : 'Vez da IA (O)';
  } else {
    statusText = `Vez de ${turn}`;
  }

  let currentVariantDesc: string;
  if (variant === 'grid4') {
    currentVariantDesc = `Grade 4×4 · ${winLen4} em linha${isBoltActive ? ' · Infinito (máx. 4)' : ''}`;
  } else if (variant === 'classic3') {
    currentVariantDesc = isBoltActive
      ? 'Clássico 3×3 · Infinito (máx. 3 peças)'
      : 'Clássico 3×3';
  } else {
    currentVariantDesc = VARIANT_META.find((v) => v.id === variant)?.desc ?? '';
  }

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

          <PixelIconButton
            label={muted ? 'Ativar efeitos sonoros' : 'Silenciar efeitos sonoros'}
            active={!muted}
            size="sm"
            tooltipSide="bottom"
            onClick={handleToggleMute}
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5 pointer-events-none" strokeWidth={2} />
            ) : (
              <Volume2 className="w-3.5 h-3.5 pointer-events-none" strokeWidth={2} />
            )}
          </PixelIconButton>

          <PixelIconButton
            label="Reiniciar rodada"
            size="sm"
            tooltipSide="left"
            disabled={isOnline && stationCtx.isSpectator}
            onClick={() => {
              playPixelSfx('click');
              if (isOnline && !stationCtx.isHost) {
                stationCtx.sendClientAction('ttt_reset', {});
                return;
              }
              resetRound(variant, 'X');
            }}
          >
            <RotateCcw className="w-3.5 h-3.5 pointer-events-none" strokeWidth={2} />
          </PixelIconButton>
        </div>
      </header>

      {/* Variant Selector + Combinable Infinito (Bolt) Toggle */}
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
              disabled={isOnline && !stationCtx.isHost}
              onClick={() => handleVariantChange(item.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer disabled:opacity-45 ${
                active ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              <VariantIcon variant={item.id} />
              <span>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          disabled={isOnline && !stationCtx.isHost}
          onClick={handleToggleBolt}
          aria-pressed={isBoltActive}
          className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer disabled:opacity-45 ${
            isBoltActive ? 'quime-pixel-btn quime-pixel-btn-amber' : 'quime-pixel-btn'
          }`}
        >
          <InfinityIcon className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          <span>Infinito{isStandardGrid ? ` (${maxBoltMarks})` : ''}</span>
        </button>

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
          <button
            type="button"
            disabled={!stationCtx.isOnlineCapable}
            onClick={() => handleOpponentSwitch('online')}
            aria-pressed={isOnline}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isOnline ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
            }`}
          >
            <Globe className="w-3 h-3 pointer-events-none" strokeWidth={2} />
            <span>Online</span>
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
          <div className="text-[10px] uppercase font-bold text-sky-300 truncate">
            {isOnline
              ? `${xSeatName} (X)`
              : opponentMode === 'ai'
                ? 'Você (X)'
                : 'Jog. 1 (X)'}
          </div>
          <div className="text-sm font-bold tabular-nums text-amber-50">{scores.X}</div>
        </div>
        <div className="quime-pixel-slot px-2 py-1.5">
          <div className="text-[10px] uppercase font-bold text-amber-200/70">Empates</div>
          <div className="text-sm font-bold tabular-nums text-amber-100">{scores.draws}</div>
        </div>
        <div className="quime-pixel-slot px-2 py-1.5">
          <div className="text-[10px] uppercase font-bold text-rose-300 truncate">
            {isOnline
              ? `${oSeatName} (O)`
              : opponentMode === 'ai'
                ? 'IA (O)'
                : 'Jog. 2 (O)'}
          </div>
          <div className="text-sm font-bold tabular-nums text-amber-50">{scores.O}</div>
        </div>
      </div>

      {/* Bolt Vanishing Warning (3×3 and 4×4) */}
      {isBoltActive && fadingIdx !== null && !isRoundOver && (
        <div
          role="note"
          className="mt-2.5 quime-pixel-panel-dark px-2.5 py-1.5 flex items-center justify-center gap-1.5 text-[11px] font-bold text-amber-300 border-amber-400"
        >
          <Timer className="w-3.5 h-3.5 quime-pixel-blink pointer-events-none" strokeWidth={2} />
          <span>
            Peça {turn} destacada vai sumir (limite {maxBoltMarks} no {gridSize}×{gridSize})!
          </span>
        </div>
      )}

      {/* Ultimate 9×9 Guidance Strip */}
      {variant === 'ultimate' && !isRoundOver && (
        <div className="mt-2.5 quime-pixel-panel-dark px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] font-bold">
          <span className="text-amber-200">
            {activeSubBoard !== null && ultMacro[activeSubBoard] === null
              ? `Alvo ativo: Quadrante (${Math.floor(activeSubBoard / 3) + 1},${(activeSubBoard % 3) + 1})`
              : 'Alvo livre: jogue em qualquer quadrante aberto'}
          </span>
          <span className="tabular-nums text-amber-100/80">
            Macro X:{ultConqueredX} · O:{ultConqueredO}
          </span>
        </div>
      )}

      {/* Gobblet Stock Controls */}
      {variant === 'gobblet' && (
        <div className="mt-2.5 quime-pixel-panel-dark px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Selecionar tamanho da peça" className="flex items-center gap-1.5">
            {([1, 2, 3] as GobbletSize[]).map((size) => {
              const count = activeReserve[size];
              const active = selectedSize === size;
              const disabled =
                count <= 0 ||
                isRoundOver ||
                (opponentMode === 'ai' && turn === 'O') ||
                (isOnline && !canIMoveOnline);
              return (
                <button
                  key={size}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    playPixelSfx('click');
                    setSelectedSize(size);
                  }}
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

      {/* Board Area */}
      <div className="mt-3 flex justify-center">
        {variant === 'ultimate' ? (
          <div
            role="grid"
            aria-label="Tabuleiro Ultimate 9 por 9"
            className="quime-pixel-panel-dark relative grid grid-cols-3 gap-1.5 sm:gap-2 w-full max-w-[336px] sm:max-w-[364px] aspect-square p-2"
          >
            {ultBoards.map((sub, subIdx) => {
              const macroState = ultMacro[subIdx];
              const macroRow = Math.floor(subIdx / 3) + 1;
              const macroCol = (subIdx % 3) + 1;
              const isMacroWinSub = ultimateResult.line?.includes(subIdx) ?? false;
              const isPlayableSub =
                !isRoundOver &&
                macroState === null &&
                (activeSubBoard === null || activeSubBoard === subIdx);

              const subFrameClass = isMacroWinSub
                ? 'quime-pixel-slot-active'
                : macroState === 'X'
                  ? 'bg-[#0f2438] border-2 border-sky-400'
                  : macroState === 'O'
                    ? 'bg-[#36131c] border-2 border-rose-400'
                    : macroState === 'draw'
                      ? 'bg-[#1a1410] border-2 border-[#5c4738]'
                      : isPlayableSub
                        ? 'bg-[#251a12] border-2 border-amber-400 shadow-[2px_2px_0_0_#090705]'
                        : 'bg-[#110c09] border-2 border-[#3c2d21] opacity-65';

              return (
                <div
                  key={subIdx}
                  role="group"
                  aria-label={`Quadrante ${macroRow},${macroCol}${
                    macroState === 'X' || macroState === 'O'
                      ? ` conquistado por ${macroState}`
                      : macroState === 'draw'
                        ? ' empatado'
                        : isPlayableSub
                          ? ' ativo'
                          : ''
                  }`}
                  className={`relative p-1 grid grid-cols-3 gap-0.5 ${subFrameClass}`}
                >
                  {macroState !== null ? (
                    <div className="col-span-3 row-span-3 flex flex-col items-center justify-center">
                      {macroState === 'X' ? (
                        <PixelMarkX
                          className="w-10 h-10 sm:w-12 sm:h-12"
                          isWinning={isMacroWinSub}
                          pop
                        />
                      ) : macroState === 'O' ? (
                        <PixelMarkO
                          className="w-10 h-10 sm:w-12 sm:h-12"
                          isWinning={isMacroWinSub}
                          pop
                        />
                      ) : (
                        <span className="text-xs font-bold uppercase text-amber-200/70">
                          EMP
                        </span>
                      )}
                    </div>
                  ) : (
                    sub.map((cell, cellIdx) => {
                      const subRow = Math.floor(cellIdx / 3) + 1;
                      const subCol = (cellIdx % 3) + 1;
                      const isLast =
                        lastUltMove?.subIdx === subIdx && lastUltMove?.cellIdx === cellIdx;
                      const cellDisabled =
                        !isPlayableSub ||
                        cell !== null ||
                        aiThinking ||
                        (opponentMode === 'ai' && turn === 'O') ||
                        (isOnline && !canIMoveOnline);

                      return (
                        <button
                          key={cellIdx}
                          type="button"
                          disabled={cellDisabled}
                          onClick={() => handleUltimateCellClick(subIdx, cellIdx)}
                          aria-label={`Quadrante ${macroRow},${macroCol} casa ${subRow},${subCol}: ${
                            cell ?? 'vazio'
                          }`}
                          className={`aspect-square flex items-center justify-center focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-300 cursor-pointer disabled:cursor-default border ${
                            isLast
                              ? 'bg-[#34261a] border-amber-300'
                              : cell !== null
                                ? 'bg-[#17110d] border-[#3c2d21]'
                                : isPlayableSub
                                  ? 'bg-[#211812] hover:bg-[#33251b] border-[#523d2d]'
                                  : 'bg-[#140f0c] border-[#2c2119]'
                          }`}
                        >
                          {cell === 'X' ? (
                            <PixelMarkX
                              className="w-3.5 h-3.5 sm:w-4 sm:h-4"
                              pop={isLast}
                            />
                          ) : cell === 'O' ? (
                            <PixelMarkO
                              className="w-3.5 h-3.5 sm:w-4 sm:h-4"
                              pop={isLast}
                            />
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>
              );
            })}

            {ultimateMacroStrikeCoords && (
              <svg
                viewBox="0 0 300 300"
                shapeRendering="crispEdges"
                className="pointer-events-none absolute inset-0 w-full h-full z-10 p-2"
                aria-hidden="true"
              >
                <line
                  x1={ultimateMacroStrikeCoords[0]}
                  y1={ultimateMacroStrikeCoords[1]}
                  x2={ultimateMacroStrikeCoords[2]}
                  y2={ultimateMacroStrikeCoords[3]}
                  stroke="#fbbf24"
                  strokeWidth="8"
                />
              </svg>
            )}
          </div>
        ) : variant === 'gobblet' ? (
          <div
            role="grid"
            aria-label="Tabuleiro 3 por 3 Engole-Peça"
            className="quime-pixel-panel-dark relative grid grid-cols-3 gap-2 w-full max-w-[264px] sm:max-w-[280px] aspect-square p-2.5"
          >
            {gobbletBoard.map((piece, idx) => {
              const row = Math.floor(idx / 3) + 1;
              const col = (idx % 3) + 1;
              const isWinCell = result.line?.includes(idx) ?? false;
              const isLast = lastGobbletIdx === idx;
              const canPlace =
                !isRoundOver &&
                !aiThinking &&
                !(opponentMode === 'ai' && turn === 'O') &&
                !(isOnline && !canIMoveOnline) &&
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
                        <PixelMarkX
                          className={glyphSizeClass}
                          isWinning={isWinCell}
                          pop={isLast}
                        />
                      ) : (
                        <PixelMarkO
                          className={glyphSizeClass}
                          isWinning={isWinCell}
                          pop={isLast}
                        />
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
              const isLast = lastBoardIdx === index;
              const isDisabled =
                cell !== null ||
                isRoundOver ||
                aiThinking ||
                (opponentMode === 'ai' && turn === 'O') ||
                (isOnline && !canIMoveOnline);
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
                      pop={isLast && !isFading}
                    />
                  ) : cell === 'O' ? (
                    <PixelMarkO
                      className={glyphSizeClass}
                      isWinning={isWinCell}
                      isFading={isFading}
                      pop={isLast && !isFading}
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
          !isOnline || !stationCtx.isSpectator ? (
            <button
              type="button"
              onClick={() => {
                playPixelSfx('click');
                if (isOnline && !stationCtx.isHost) {
                  stationCtx.sendClientAction('ttt_reset', {});
                  return;
                }
                resetRound(variant);
              }}
              className="quime-pixel-btn quime-pixel-btn-active inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold uppercase cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3 pointer-events-none" strokeWidth={2} />
              <span>Nova rodada</span>
            </button>
          ) : null
        ) : (
          <span className="quime-pixel-text text-sm text-amber-200/70 tabular-nums shrink-0">
            {variant === 'ultimate'
              ? `${ultMacro.filter((m) => m !== null).length}/9 quadrantes`
              : variant === 'gobblet'
                ? `${gobbletBoard.filter((c) => c !== null).length}/9 casas`
                : `${board.filter((c) => c !== null).length}/${gridSize * gridSize} casas`}
          </span>
        )}
      </footer>
    </section>
  );
}
