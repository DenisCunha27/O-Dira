import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Clock,
  Crown,
  EyeOff,
  Flame,
  Globe,
  RotateCcw,
  Shield,
  Snowflake,
  Sparkles,
  Undo2,
  Users,
  Zap,
} from 'lucide-react';
import { PixelIconButton } from '../components/PixelUi';
import { canActInTwoPlayerTurn } from './minigameMultiplayerService';
import { useMinigameStationContext } from './useMinigameStationSession';
import '../quime.css';

type PieceColor = 'w' | 'b';
type PieceKind = 'P' | 'R' | 'N' | 'B' | 'Q' | 'K';
type OpponentMode = 'ai' | 'local' | 'online';
type ChessDifficulty = 'facil' | 'medio' | 'mestre';
type ClockMode = 'livre' | 'blitz5' | 'rapido10';
type ChaosCardId = 'freeze_piece' | 'royal_shield' | 'double_advance';
type GameResult =
  | 'ongoing'
  | 'white_win'
  | 'black_win'
  | 'draw'
  | 'white_timeout'
  | 'black_timeout';

interface Piece {
  color: PieceColor;
  kind: PieceKind;
}

interface SquarePos {
  r: number;
  c: number;
}

interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

interface ChessMove {
  from: SquarePos;
  to: SquarePos;
  captured: Piece | null;
  promotion?: PieceKind;
}

type BoardState = (Piece | null)[][];

interface ChessSnapshot {
  board: BoardState;
  turn: PieceColor;
  castling: CastlingRights;
  lastMove: ChessMove | null;
  notation: string[];
  capturedByWhite: Piece[];
  capturedByBlack: Piece[];
  whiteClock: number;
  blackClock: number;
  whiteCards: ChaosCardId[];
  blackCards: ChaosCardId[];
  whiteMoveCount: number;
  blackMoveCount: number;
  frozenSq: SquarePos | null;
  royalShieldColor: PieceColor | null;
  chaosNotice: string | null;
}

interface ChaosCardMeta {
  id: ChaosCardId;
  label: string;
  desc: string;
}

const CHAOS_CARDS: ReadonlyArray<ChaosCardMeta> = [
  { id: 'freeze_piece', label: 'Congelar Peça', desc: 'Congela uma peça inimiga (não-Rei) por 1 turno.' },
  { id: 'royal_shield', label: 'Escudo Real', desc: 'Protege sua peça mais valiosa contra captura no próximo turno.' },
  { id: 'double_advance', label: 'Avanço Duplo', desc: 'Avança um peão seu até 2 casas à frente se o caminho estiver livre.' },
];

const CLOCK_OPTIONS: ReadonlyArray<{ id: ClockMode; label: string; seconds: number | null }> = [
  { id: 'livre', label: 'Livre', seconds: null },
  { id: 'blitz5', label: 'Blitz 5m', seconds: 300 },
  { id: 'rapido10', label: 'Rápido 10m', seconds: 600 },
];

const DIFFICULTIES: ReadonlyArray<{ id: ChessDifficulty; label: string }> = [
  { id: 'facil', label: 'Fácil' },
  { id: 'medio', label: 'Médio' },
  { id: 'mestre', label: 'Mestre' },
];

const PIECE_VALUE: Record<PieceKind, number> = {
  P: 100,
  N: 320,
  B: 330,
  R: 500,
  Q: 900,
  K: 20000,
};

const MATERIAL_POINTS: Record<PieceKind, number> = {
  P: 1,
  N: 3,
  B: 3,
  R: 5,
  Q: 9,
  K: 0,
};

const PIECE_LABELS_PT: Record<PieceKind, string> = {
  P: 'Peão',
  R: 'Torre',
  N: 'Cavalo',
  B: 'Bispo',
  Q: 'Dama',
  K: 'Rei',
};

const NOTATION_PREFIX: Record<PieceKind, string> = {
  P: '',
  N: 'C',
  B: 'B',
  R: 'T',
  Q: 'D',
  K: 'R',
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

const PAWN_PST: ReadonlyArray<ReadonlyArray<number>> = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST: ReadonlyArray<ReadonlyArray<number>> = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 12, 16, 16, 12, 0, -30],
  [-30, 5, 16, 22, 22, 16, 5, -30],
  [-30, 0, 16, 22, 22, 16, 0, -30],
  [-30, 5, 12, 16, 16, 12, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST: ReadonlyArray<ReadonlyArray<number>> = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 8, 12, 12, 8, 0, -10],
  [-10, 6, 8, 12, 12, 8, 6, -10],
  [-10, 0, 12, 12, 12, 12, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 6, 0, 0, 0, 0, 6, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

function createInitialCastling(): CastlingRights {
  return { wK: true, wQ: true, bK: true, bQ: true };
}

function createInitialBoard(): BoardState {
  const backRank: PieceKind[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  const board: BoardState = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null),
  );

  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', kind: backRank[c] };
    board[1][c] = { color: 'b', kind: 'P' };
    board[6][c] = { color: 'w', kind: 'P' };
    board[7][c] = { color: 'w', kind: backRank[c] };
  }
  return board;
}

function cloneBoard(board: BoardState): BoardState {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function formatCoord(pos: SquarePos): string {
  return `${FILES[pos.c]}${8 - pos.r}`;
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getPseudoMovesForSquare(board: BoardState, r: number, c: number): ChessMove[] {
  const piece = board[r][c];
  if (!piece) return [];

  const moves: ChessMove[] = [];
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';

  const pushMove = (tr: number, tc: number, promo?: PieceKind) => {
    moves.push({
      from: { r, c },
      to: { r: tr, c: tc },
      captured: board[tr][tc],
      promotion: promo,
    });
  };

  if (piece.kind === 'P') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    const promoRow = piece.color === 'w' ? 0 : 7;

    const oneAhead = r + dir;
    if (inBounds(oneAhead, c) && !board[oneAhead][c]) {
      pushMove(oneAhead, c, oneAhead === promoRow ? 'Q' : undefined);

      const twoAhead = r + dir * 2;
      if (r === startRow && inBounds(twoAhead, c) && !board[twoAhead][c]) {
        pushMove(twoAhead, c);
      }
    }

    for (const dc of [-1, 1]) {
      const tc = c + dc;
      if (inBounds(oneAhead, tc)) {
        const target = board[oneAhead][tc];
        if (target && target.color === enemy) {
          pushMove(oneAhead, tc, oneAhead === promoRow ? 'Q' : undefined);
        }
      }
    }
    return moves;
  }

  if (piece.kind === 'N') {
    const jumps: ReadonlyArray<readonly [number, number]> = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, dc] of jumps) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inBounds(tr, tc)) continue;
      const target = board[tr][tc];
      if (!target || target.color === enemy) {
        pushMove(tr, tc);
      }
    }
    return moves;
  }

  if (piece.kind === 'K') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const tr = r + dr;
        const tc = c + dc;
        if (!inBounds(tr, tc)) continue;
        const target = board[tr][tc];
        if (!target || target.color === enemy) {
          pushMove(tr, tc);
        }
      }
    }
    return moves;
  }

  const dirs: [number, number][] = [];
  if (piece.kind === 'R' || piece.kind === 'Q') {
    dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  }
  if (piece.kind === 'B' || piece.kind === 'Q') {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }

  for (const [dr, dc] of dirs) {
    let tr = r + dr;
    let tc = c + dc;
    while (inBounds(tr, tc)) {
      const target = board[tr][tc];
      if (!target) {
        pushMove(tr, tc);
      } else {
        if (target.color === enemy) {
          pushMove(tr, tc);
        }
        break;
      }
      tr += dr;
      tc += dc;
    }
  }

  return moves;
}

function findKing(board: BoardState, color: PieceColor): SquarePos | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.color === color && cell.kind === 'K') {
        return { r, c };
      }
    }
  }
  return null;
}

function isSquareAttackedBy(
  board: BoardState,
  targetR: number,
  targetC: number,
  attackerColor: PieceColor,
): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell || cell.color !== attackerColor) continue;

      if (cell.kind === 'P') {
        const dir = attackerColor === 'w' ? -1 : 1;
        if (r + dir === targetR && Math.abs(c - targetC) === 1) {
          return true;
        }
        continue;
      }

      const moves = getPseudoMovesForSquare(board, r, c);
      if (moves.some((m) => m.to.r === targetR && m.to.c === targetC)) {
        return true;
      }
    }
  }
  return false;
}

function isKingInCheck(board: BoardState, color: PieceColor): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  const attacker: PieceColor = color === 'w' ? 'b' : 'w';
  return isSquareAttackedBy(board, king.r, king.c, attacker);
}

function applyMove(board: BoardState, move: ChessMove): BoardState {
  const next = cloneBoard(board);
  const moving = next[move.from.r][move.from.c];
  next[move.from.r][move.from.c] = null;
  if (!moving) return next;

  // Castling rook slide
  if (moving.kind === 'K' && move.from.r === move.to.r && Math.abs(move.to.c - move.from.c) === 2) {
    const row = move.from.r;
    if (move.to.c === 6 && next[row][7]?.kind === 'R') {
      next[row][5] = next[row][7];
      next[row][7] = null;
    } else if (move.to.c === 2 && next[row][0]?.kind === 'R') {
      next[row][3] = next[row][0];
      next[row][0] = null;
    }
  }

  const promoRow = moving.color === 'w' ? 0 : 7;
  const finalKind: PieceKind =
    moving.kind === 'P' && move.to.r === promoRow ? move.promotion ?? 'Q' : moving.kind;

  next[move.to.r][move.to.c] = { color: moving.color, kind: finalKind };
  return next;
}

function updateCastlingRights(
  rights: CastlingRights,
  move: ChessMove,
  movingPiece: Piece | null,
): CastlingRights {
  const next: CastlingRights = { ...rights };
  if (!movingPiece) return next;
  const { r: fr, c: fc } = move.from;
  const { r: tr, c: tc } = move.to;

  if (movingPiece.kind === 'K') {
    if (movingPiece.color === 'w') {
      next.wK = false;
      next.wQ = false;
    } else {
      next.bK = false;
      next.bQ = false;
    }
  }

  if ((fr === 7 && fc === 7) || (tr === 7 && tc === 7)) next.wK = false;
  if ((fr === 7 && fc === 0) || (tr === 7 && tc === 0)) next.wQ = false;
  if ((fr === 0 && fc === 7) || (tr === 0 && tc === 7)) next.bK = false;
  if ((fr === 0 && fc === 0) || (tr === 0 && tc === 0)) next.bQ = false;

  return next;
}

function findRoyalShieldTarget(board: BoardState, color: PieceColor): SquarePos | null {
  let bestPos: SquarePos | null = null;
  let bestVal = -1;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color || p.kind === 'K') continue;
      const val = PIECE_VALUE[p.kind];
      if (val > bestVal) {
        bestVal = val;
        bestPos = { r, c };
      }
    }
  }
  return bestPos;
}

function getLegalMovesForSquare(
  board: BoardState,
  r: number,
  c: number,
  castling: CastlingRights,
  frozenSq?: SquarePos | null,
  royalShieldColor?: PieceColor | null,
): ChessMove[] {
  const piece = board[r][c];
  if (!piece) return [];
  if (frozenSq && frozenSq.r === r && frozenSq.c === c) return [];

  const shieldedPos =
    royalShieldColor && royalShieldColor !== piece.color
      ? findRoyalShieldTarget(board, royalShieldColor)
      : null;

  const legal: ChessMove[] = [];
  for (const move of getPseudoMovesForSquare(board, r, c)) {
    if (shieldedPos && move.to.r === shieldedPos.r && move.to.c === shieldedPos.c) {
      continue;
    }
    const nextBoard = applyMove(board, move);
    if (!isKingInCheck(nextBoard, piece.color)) {
      legal.push(move);
    }
  }

  // Castling (O-O and O-O-O)
  if (piece.kind === 'K') {
    const homeRow = piece.color === 'w' ? 7 : 0;
    const opp: PieceColor = piece.color === 'w' ? 'b' : 'w';
    if (r === homeRow && c === 4 && !isKingInCheck(board, piece.color)) {
      const canK = piece.color === 'w' ? castling.wK : castling.bK;
      const canQ = piece.color === 'w' ? castling.wQ : castling.bQ;

      if (
        canK &&
        board[homeRow][7]?.kind === 'R' &&
        board[homeRow][7]?.color === piece.color &&
        !board[homeRow][5] &&
        !board[homeRow][6] &&
        !isSquareAttackedBy(board, homeRow, 5, opp) &&
        !isSquareAttackedBy(board, homeRow, 6, opp)
      ) {
        legal.push({ from: { r, c }, to: { r: homeRow, c: 6 }, captured: null });
      }

      if (
        canQ &&
        board[homeRow][0]?.kind === 'R' &&
        board[homeRow][0]?.color === piece.color &&
        !board[homeRow][1] &&
        !board[homeRow][2] &&
        !board[homeRow][3] &&
        !isSquareAttackedBy(board, homeRow, 3, opp) &&
        !isSquareAttackedBy(board, homeRow, 2, opp)
      ) {
        legal.push({ from: { r, c }, to: { r: homeRow, c: 2 }, captured: null });
      }
    }
  }

  return legal;
}

function getAllLegalMoves(
  board: BoardState,
  color: PieceColor,
  castling: CastlingRights,
  frozenSq?: SquarePos | null,
  royalShieldColor?: PieceColor | null,
): ChessMove[] {
  const legal: ChessMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.color !== color) continue;
      legal.push(
        ...getLegalMovesForSquare(board, r, c, castling, frozenSq, royalShieldColor),
      );
    }
  }
  return legal;
}

function getPstBonus(kind: PieceKind, color: PieceColor, r: number, c: number): number {
  const row = color === 'w' ? r : 7 - r;
  if (kind === 'P') return PAWN_PST[row][c];
  if (kind === 'N') return KNIGHT_PST[row][c];
  if (kind === 'B') return BISHOP_PST[row][c];
  if (kind === 'Q' || kind === 'R') {
    const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - c);
    return Math.round((7 - centerDist) * 2.5);
  }
  return 0;
}

function evaluateBoard(board: BoardState, perspective: PieceColor): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      const val = PIECE_VALUE[cell.kind] + getPstBonus(cell.kind, cell.color, r, c);
      score += cell.color === perspective ? val : -val;
    }
  }
  return score;
}

function alphaBeta(
  board: BoardState,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  turn: PieceColor,
  rootColor: PieceColor,
  castling: CastlingRights,
): number {
  const moves = getAllLegalMoves(board, turn, castling);
  if (moves.length === 0) {
    if (isKingInCheck(board, turn)) {
      return turn === rootColor ? -99999 - depth : 99999 + depth;
    }
    return 0;
  }
  if (depth === 0) {
    return evaluateBoard(board, rootColor);
  }

  moves.sort((a, b) => {
    const capA = a.captured ? PIECE_VALUE[a.captured.kind] : 0;
    const capB = b.captured ? PIECE_VALUE[b.captured.kind] : 0;
    return capB - capA;
  });

  const nextTurn: PieceColor = turn === 'w' ? 'b' : 'w';
  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      const nextBoard = applyMove(board, move);
      const nextCast = updateCastlingRights(castling, move, board[move.from.r][move.from.c]);
      const val = alphaBeta(nextBoard, depth - 1, alpha, beta, false, nextTurn, rootColor, nextCast);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const move of moves) {
    const nextBoard = applyMove(board, move);
    const nextCast = updateCastlingRights(castling, move, board[move.from.r][move.from.c]);
    const val = alphaBeta(nextBoard, depth - 1, alpha, beta, true, nextTurn, rootColor, nextCast);
    if (val < best) best = val;
    if (best < beta) beta = best;
    if (beta <= alpha) break;
  }
  return best;
}

function chooseBotMove(
  board: BoardState,
  botColor: PieceColor,
  difficulty: ChessDifficulty,
  castling: CastlingRights,
  frozenSq: SquarePos | null,
  royalShieldColor: PieceColor | null,
): ChessMove | null {
  const moves = getAllLegalMoves(board, botColor, castling, frozenSq, royalShieldColor);
  if (moves.length === 0) return null;

  if (difficulty === 'facil') {
    const captures = moves.filter((m) => m.captured !== null);
    if (captures.length > 0 && Math.random() < 0.65) {
      return captures[Math.floor(Math.random() * captures.length)];
    }
    return moves[Math.floor(Math.random() * moves.length)];
  }

  const opp: PieceColor = botColor === 'w' ? 'b' : 'w';
  let bestScore = -Infinity;
  let bestMoves: ChessMove[] = [];

  for (const move of moves) {
    const nextBoard = applyMove(board, move);
    const nextCast = updateCastlingRights(castling, move, board[move.from.r][move.from.c]);
    let score =
      difficulty === 'mestre'
        ? alphaBeta(nextBoard, 1, -Infinity, Infinity, false, opp, botColor, nextCast)
        : evaluateBoard(nextBoard, botColor) + (isKingInCheck(nextBoard, opp) ? 35 : 0);

    if (difficulty === 'medio') {
      score += Math.random() * 6;
    }

    if (score > bestScore + 0.5) {
      bestScore = score;
      bestMoves = [move];
    } else if (Math.abs(score - bestScore) <= 0.5) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? moves[0];
}

function formatMoveNotation(
  boardBefore: BoardState,
  move: ChessMove,
  boardAfter: BoardState,
  nextCastling: CastlingRights,
): string {
  const piece = boardBefore[move.from.r][move.from.c];
  if (!piece) return '';
  if (piece.kind === 'K' && Math.abs(move.to.c - move.from.c) === 2) {
    return move.to.c === 6 ? 'O-O' : 'O-O-O';
  }
  const captured = boardBefore[move.to.r][move.to.c] !== null;
  const opp: PieceColor = piece.color === 'w' ? 'b' : 'w';
  const inCheck = isKingInCheck(boardAfter, opp);
  const noMoves = getAllLegalMoves(boardAfter, opp, nextCastling).length === 0;
  const suffix = inCheck ? (noMoves ? '#' : '+') : '';
  const promo = move.promotion ? `=${NOTATION_PREFIX[move.promotion]}` : '';
  const prefix =
    piece.kind === 'P' ? (captured ? FILES[move.from.c] : '') : NOTATION_PREFIX[piece.kind];
  return `${prefix}${captured ? 'x' : ''}${formatCoord(move.to)}${promo}${suffix}`;
}

function PixelChessPieceSvg({ piece, compact = false }: { piece: Piece; compact?: boolean }) {
  const isW = piece.color === 'w';
  const fill = isW ? '#fef3c7' : '#261b16';
  const stroke = isW ? '#291c14' : '#f59e0b';
  const shade = isW ? '#d4c09e' : '#4a3326';

  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={
        compact
          ? 'w-4 h-4 pointer-events-none select-none'
          : 'w-[82%] h-[82%] pointer-events-none select-none'
      }
      aria-hidden="true"
    >
      {piece.kind === 'P' && (
        <g>
          <rect x="6" y="3" width="4" height="1" fill={stroke} />
          <rect x="5" y="4" width="6" height="3" fill={stroke} />
          <rect x="6" y="7" width="4" height="1" fill={stroke} />
          <rect x="5" y="8" width="6" height="3" fill={stroke} />
          <rect x="4" y="11" width="8" height="1" fill={stroke} />
          <rect x="3" y="12" width="10" height="3" fill={stroke} />
          <rect x="6" y="4" width="4" height="3" fill={fill} />
          <rect x="7" y="7" width="2" height="1" fill={shade} />
          <rect x="6" y="8" width="4" height="3" fill={fill} />
          <rect x="8" y="8" width="2" height="3" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
          <rect x="5" y="12" width="6" height="1" fill={shade} />
        </g>
      )}
      {piece.kind === 'R' && (
        <g>
          <rect x="3" y="2" width="3" height="3" fill={stroke} />
          <rect x="6" y="3" width="4" height="2" fill={stroke} />
          <rect x="10" y="2" width="3" height="3" fill={stroke} />
          <rect x="3" y="5" width="10" height="2" fill={stroke} />
          <rect x="4" y="7" width="8" height="4" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="4" y="3" width="1" height="2" fill={fill} />
          <rect x="7" y="4" width="2" height="1" fill={fill} />
          <rect x="11" y="3" width="1" height="2" fill={fill} />
          <rect x="4" y="5" width="8" height="1" fill={fill} />
          <rect x="5" y="6" width="6" height="5" fill={fill} />
          <rect x="9" y="6" width="2" height="5" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
          <rect x="4" y="11" width="8" height="1" fill={shade} />
        </g>
      )}
      {piece.kind === 'N' && (
        <g>
          <rect x="7" y="2" width="3" height="1" fill={stroke} />
          <rect x="5" y="3" width="6" height="2" fill={stroke} />
          <rect x="3" y="5" width="9" height="3" fill={stroke} />
          <rect x="3" y="8" width="4" height="1" fill={stroke} />
          <rect x="6" y="8" width="6" height="3" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="8" y="3" width="2" height="1" fill={fill} />
          <rect x="6" y="4" width="4" height="2" fill={fill} />
          <rect x="4" y="6" width="7" height="1" fill={fill} />
          <rect x="4" y="7" width="2" height="1" fill={fill} />
          <rect x="7" y="7" width="4" height="4" fill={fill} />
          <rect x="9" y="5" width="2" height="6" fill={shade} />
          <rect x="6" y="5" width="1" height="1" fill={stroke} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
          <rect x="5" y="11" width="6" height="1" fill={shade} />
        </g>
      )}
      {piece.kind === 'B' && (
        <g>
          <rect x="7" y="1" width="2" height="2" fill={stroke} />
          <rect x="6" y="3" width="4" height="2" fill={stroke} />
          <rect x="4" y="5" width="8" height="4" fill={stroke} />
          <rect x="5" y="9" width="6" height="2" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="7" y="2" width="2" height="1" fill={shade} />
          <rect x="7" y="4" width="2" height="1" fill={fill} />
          <rect x="5" y="5" width="6" height="4" fill={fill} />
          <rect x="9" y="5" width="2" height="4" fill={shade} />
          <rect x="7" y="6" width="2" height="2" fill={stroke} />
          <rect x="6" y="10" width="4" height="1" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
        </g>
      )}
      {piece.kind === 'Q' && (
        <g>
          <rect x="2" y="3" width="2" height="2" fill={stroke} />
          <rect x="5" y="2" width="2" height="2" fill={stroke} />
          <rect x="9" y="2" width="2" height="2" fill={stroke} />
          <rect x="12" y="3" width="2" height="2" fill={stroke} />
          <rect x="3" y="4" width="10" height="5" fill={stroke} />
          <rect x="4" y="9" width="8" height="2" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="3" y="4" width="1" height="2" fill={fill} />
          <rect x="6" y="3" width="1" height="3" fill={fill} />
          <rect x="9" y="3" width="1" height="3" fill={fill} />
          <rect x="12" y="4" width="1" height="2" fill={fill} />
          <rect x="4" y="6" width="8" height="3" fill={fill} />
          <rect x="9" y="6" width="3" height="3" fill={shade} />
          <rect x="5" y="9" width="6" height="2" fill={fill} />
          <rect x="5" y="10" width="6" height="1" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
        </g>
      )}
      {piece.kind === 'K' && (
        <g>
          <rect x="7" y="1" width="2" height="4" fill={stroke} />
          <rect x="5" y="2" width="6" height="2" fill={stroke} />
          <rect x="3" y="5" width="10" height="4" fill={stroke} />
          <rect x="4" y="9" width="8" height="2" fill={stroke} />
          <rect x="3" y="11" width="10" height="4" fill={stroke} />
          <rect x="7" y="2" width="2" height="2" fill={shade} />
          <rect x="4" y="6" width="8" height="3" fill={fill} />
          <rect x="9" y="6" width="3" height="3" fill={shade} />
          <rect x="5" y="9" width="6" height="2" fill={fill} />
          <rect x="5" y="10" width="6" height="1" fill={shade} />
          <rect x="4" y="12" width="8" height="2" fill={fill} />
        </g>
      )}
    </svg>
  );
}

interface ChessOnlineState {
  board: BoardState;
  turn: PieceColor;
  castling: CastlingRights;
  clockMode: ClockMode;
  whiteClock: number;
  blackClock: number;
  lastMove: ChessMove | null;
  notation: string[];
  capturedByWhite: Piece[];
  capturedByBlack: Piece[];
  result: GameResult;
  fogOfWar: boolean;
  chaosMode: boolean;
  whiteCards: ChaosCardId[];
  blackCards: ChaosCardId[];
  whiteMoveCount: number;
  blackMoveCount: number;
  frozenSq: SquarePos | null;
  royalShieldColor: PieceColor | null;
  chaosNotice: string | null;
}

export const ChessMinigame: React.FC = () => {
  const stationCtx = useMinigameStationContext();
  const [board, setBoard] = useState<BoardState>(createInitialBoard);
  const [turn, setTurn] = useState<PieceColor>('w');
  const [castling, setCastling] = useState<CastlingRights>(createInitialCastling);
  const [opponentMode, setOpponentMode] = useState<OpponentMode>(() =>
    stationCtx.onlineActive ? 'online' : 'ai',
  );
  const [difficulty, setDifficulty] = useState<ChessDifficulty>('medio');
  const [clockMode, setClockMode] = useState<ClockMode>('livre');
  const [whiteClock, setWhiteClock] = useState<number>(300);
  const [blackClock, setBlackClock] = useState<number>(300);
  const [selected, setSelected] = useState<SquarePos | null>(null);
  const [lastMove, setLastMove] = useState<ChessMove | null>(null);
  const [history, setHistory] = useState<ChessSnapshot[]>([]);
  const [notation, setNotation] = useState<string[]>([]);
  const [capturedByWhite, setCapturedByWhite] = useState<Piece[]>([]);
  const [capturedByBlack, setCapturedByBlack] = useState<Piece[]>([]);
  const [pendingPromo, setPendingPromo] = useState<{ from: SquarePos; to: SquarePos } | null>(null);
  const [result, setResult] = useState<GameResult>('ongoing');

  // Modo Névoa de Guerra & Modo Caótico
  const [fogOfWar, setFogOfWar] = useState(false);
  const [chaosMode, setChaosMode] = useState(false);
  const [whiteCards, setWhiteCards] = useState<ChaosCardId[]>([]);
  const [blackCards, setBlackCards] = useState<ChaosCardId[]>([]);
  const [whiteMoveCount, setWhiteMoveCount] = useState(0);
  const [blackMoveCount, setBlackMoveCount] = useState(0);
  const [frozenSq, setFrozenSq] = useState<SquarePos | null>(null);
  const [royalShieldColor, setRoyalShieldColor] = useState<PieceColor | null>(null);
  const [chaosNotice, setChaosNotice] = useState<string | null>(null);
  const appliedRemoteSeqRef = useRef<number>(0);

  const isOnline = opponentMode === 'online' && stationCtx.onlineActive;
  const myOnlineColor: PieceColor | null =
    isOnline && stationCtx.mySeatIndex === 0
      ? 'w'
      : isOnline && stationCtx.mySeatIndex === 1
        ? 'b'
        : null;
  const bothOnlineSeated = isOnline && stationCtx.seats.length >= 2;
  const canIMoveOnline =
    isOnline &&
    canActInTwoPlayerTurn(
      stationCtx.mySeatIndex,
      turn === 'w' ? 0 : 1,
      bothOnlineSeated,
    );
  const whiteSeatName =
    stationCtx.seats.find((s) => s.seatIndex === 0)?.name ?? 'Brancas (Aguardando)';
  const blackSeatName =
    stationCtx.seats.find((s) => s.seatIndex === 1)?.name ?? 'Pretas (Aguardando)';

  // Synchronize opponentMode with MinigameStationBar toggle
  useEffect(() => {
    if (stationCtx.onlineActive && opponentMode !== 'online') {
      setOpponentMode('online');
      setSelected(null);
      setPendingPromo(null);
    } else if (!stationCtx.onlineActive && opponentMode === 'online') {
      setOpponentMode('ai');
      setSelected(null);
      setPendingPromo(null);
    }
  }, [opponentMode, stationCtx.onlineActive]);

  const clockSpec = CLOCK_OPTIONS.find((c) => c.id === clockMode) ?? CLOCK_OPTIONS[0];

  const selectedMoves = useMemo(() => {
    if (!selected || result !== 'ongoing') return [];
    if (opponentMode === 'ai' && turn === 'b') return [];
    if (isOnline && !canIMoveOnline) return [];
    return getLegalMovesForSquare(
      board,
      selected.r,
      selected.c,
      castling,
      frozenSq,
      royalShieldColor,
    );
  }, [
    board,
    canIMoveOnline,
    castling,
    frozenSq,
    isOnline,
    opponentMode,
    result,
    royalShieldColor,
    selected,
    turn,
  ]);

  const inCheckColor: PieceColor | null = useMemo(() => {
    if (result !== 'ongoing') return null;
    if (isKingInCheck(board, turn)) return turn;
    return null;
  }, [board, result, turn]);

  // Material balance (+N) from active pieces on board
  const materialDelta = useMemo(() => {
    let wMat = 0;
    let bMat = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        if (cell.color === 'w') wMat += MATERIAL_POINTS[cell.kind];
        else bMat += MATERIAL_POINTS[cell.kind];
      }
    }
    return wMat - bMat;
  }, [board]);

  const shieldedPos = useMemo(
    () => (royalShieldColor ? findRoyalShieldTarget(board, royalShieldColor) : null),
    [board, royalShieldColor],
  );

  // Fog of war visible squares for the viewer (strictly per-seat in Online, full view for Spectators!)
  const fogViewer: PieceColor | 'spectator' = isOnline
    ? myOnlineColor ?? 'spectator'
    : opponentMode === 'ai'
      ? 'w'
      : turn;
  const visibleSquares = useMemo(() => {
    if (!fogOfWar || fogViewer === 'spectator') return null;
    const vis = new Set<string>();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r][c];
        if (!cell || cell.color !== fogViewer) continue;
        vis.add(`${r}-${c}`);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (inBounds(nr, nc)) vis.add(`${nr}-${nc}`);
          }
        }
        const pieceMoves = getLegalMovesForSquare(board, r, c, castling);
        for (const m of pieceMoves) {
          vis.add(`${m.to.r}-${m.to.c}`);
        }
      }
    }
    return vis;
  }, [board, castling, fogOfWar, fogViewer]);

  const buildOnlinePayload = useCallback(
    (overrides?: Partial<ChessOnlineState>): ChessOnlineState => ({
      board,
      turn,
      castling,
      clockMode,
      whiteClock,
      blackClock,
      lastMove,
      notation,
      capturedByWhite,
      capturedByBlack,
      result,
      fogOfWar,
      chaosMode,
      whiteCards,
      blackCards,
      whiteMoveCount,
      blackMoveCount,
      frozenSq,
      royalShieldColor,
      chaosNotice,
      ...overrides,
    }),
    [
      blackCards,
      blackClock,
      blackMoveCount,
      board,
      capturedByBlack,
      capturedByWhite,
      castling,
      chaosMode,
      chaosNotice,
      clockMode,
      fogOfWar,
      frozenSq,
      lastMove,
      notation,
      result,
      royalShieldColor,
      turn,
      whiteCards,
      whiteClock,
      whiteMoveCount,
    ],
  );

  // Hydrate non-host (or newly joined player) from authoritative station stateJson
  useEffect(() => {
    if (!isOnline || !stationCtx.station?.stateJson) return;
    if (stationCtx.isHost && appliedRemoteSeqRef.current > 0) return;
    if (stationCtx.station.stateSeq <= appliedRemoteSeqRef.current) return;
    try {
      const parsed = JSON.parse(stationCtx.station.stateJson) as ChessOnlineState;
      if (!parsed || !Array.isArray(parsed.board)) return;
      appliedRemoteSeqRef.current = stationCtx.station.stateSeq;
      setBoard(parsed.board);
      setTurn(parsed.turn);
      setCastling(parsed.castling);
      setClockMode(parsed.clockMode);
      setWhiteClock(parsed.whiteClock);
      setBlackClock(parsed.blackClock);
      setLastMove(parsed.lastMove);
      setNotation(parsed.notation ?? []);
      setCapturedByWhite(parsed.capturedByWhite ?? []);
      setCapturedByBlack(parsed.capturedByBlack ?? []);
      setResult(parsed.result ?? 'ongoing');
      setFogOfWar(Boolean(parsed.fogOfWar));
      setChaosMode(Boolean(parsed.chaosMode));
      setWhiteCards(parsed.whiteCards ?? []);
      setBlackCards(parsed.blackCards ?? []);
      setWhiteMoveCount(parsed.whiteMoveCount ?? 0);
      setBlackMoveCount(parsed.blackMoveCount ?? 0);
      setFrozenSq(parsed.frozenSq ?? null);
      setRoyalShieldColor(parsed.royalShieldColor ?? null);
      setChaosNotice(parsed.chaosNotice ?? null);
      setSelected(null);
      setPendingPromo(null);
    } catch {
      // ignore malformed remote state
    }
  }, [
    isOnline,
    stationCtx.isHost,
    stationCtx.station?.stateJson,
    stationCtx.station?.stateSeq,
  ]);

  // Host publishes authoritative state whenever board/turn/clocks/mutators change in Online mode
  useEffect(() => {
    if (!isOnline || !stationCtx.isHost) return;
    const status =
      result !== 'ongoing'
        ? 'finished'
        : bothOnlineSeated
          ? 'playing'
          : 'waiting';
    stationCtx.publishHostState(status, buildOnlinePayload());
  }, [bothOnlineSeated, buildOnlinePayload, isOnline, result, stationCtx]);

  const resetGame = useCallback(
    (nextClock?: ClockMode, nextOpponent?: OpponentMode) => {
      const targetClock = nextClock ?? clockMode;
      const targetOpp = nextOpponent ?? opponentMode;
      if (targetOpp === 'online' && !stationCtx.onlineActive) {
        stationCtx.setOnlineActive(true);
      } else if (targetOpp !== 'online' && stationCtx.onlineActive) {
        stationCtx.setOnlineActive(false);
      }
      if (targetOpp === 'online' && !stationCtx.isHost && stationCtx.onlineActive) {
        stationCtx.sendClientAction('request_reset', {});
        return;
      }
      const seconds = CLOCK_OPTIONS.find((c) => c.id === targetClock)?.seconds ?? 300;
      setClockMode(targetClock);
      setOpponentMode(targetOpp);
      setBoard(createInitialBoard());
      setTurn('w');
      setCastling(createInitialCastling());
      setWhiteClock(seconds);
      setBlackClock(seconds);
      setSelected(null);
      setLastMove(null);
      setHistory([]);
      setNotation([]);
      setCapturedByWhite([]);
      setCapturedByBlack([]);
      setPendingPromo(null);
      setResult('ongoing');
      setWhiteCards([]);
      setBlackCards([]);
      setWhiteMoveCount(0);
      setBlackMoveCount(0);
      setFrozenSq(null);
      setRoyalShieldColor(null);
      setChaosNotice(null);
    },
    [clockMode, opponentMode, stationCtx],
  );

  const commitMove = useCallback(
    (move: ChessMove, saveSnapshot: boolean) => {
      const movingPiece = board[move.from.r][move.from.c];
      const targetPiece = board[move.to.r][move.to.c];
      if (!movingPiece) return;

      if (saveSnapshot) {
        const snap: ChessSnapshot = {
          board: cloneBoard(board),
          turn,
          castling: { ...castling },
          lastMove,
          notation: [...notation],
          capturedByWhite: [...capturedByWhite],
          capturedByBlack: [...capturedByBlack],
          whiteClock,
          blackClock,
          whiteCards: [...whiteCards],
          blackCards: [...blackCards],
          whiteMoveCount,
          blackMoveCount,
          frozenSq,
          royalShieldColor,
          chaosNotice,
        };
        setHistory((prev) => [...prev.slice(-30), snap]);
      }

      const nextBoard = applyMove(board, move);
      const nextCastling = updateCastlingRights(castling, move, movingPiece);
      const note = formatMoveNotation(board, move, nextBoard, nextCastling);
      const nextTurn: PieceColor = turn === 'w' ? 'b' : 'w';

      if (targetPiece) {
        if (movingPiece.color === 'w') {
          setCapturedByWhite((prev) => [...prev, targetPiece]);
        } else {
          setCapturedByBlack((prev) => [...prev, targetPiece]);
        }
      }

      // Clear temporary chaos effects once the affected side finishes its turn or the frozen square is captured
      const nextFrozen =
        frozenSq &&
        (board[frozenSq.r][frozenSq.c]?.color === turn ||
          (move.to.r === frozenSq.r && move.to.c === frozenSq.c))
          ? null
          : frozenSq;
      const nextShield = royalShieldColor === nextTurn ? null : royalShieldColor;

      setFrozenSq(nextFrozen);
      setRoyalShieldColor(nextShield);

      // Grant tactical card every 3 turns of a player in Chaos Mode
      if (chaosMode) {
        if (turn === 'w') {
          const nextWCount = whiteMoveCount + 1;
          setWhiteMoveCount(nextWCount);
          if (nextWCount % 3 === 0) {
            const drawn = CHAOS_CARDS[Math.floor(Math.random() * CHAOS_CARDS.length)];
            setWhiteCards((prev) => (prev.length < 3 ? [...prev, drawn.id] : prev));
            setChaosNotice(`Brancas ganharam carta: ${drawn.label}!`);
          }
        } else {
          const nextBCount = blackMoveCount + 1;
          setBlackMoveCount(nextBCount);
          if ((opponentMode === 'local' || opponentMode === 'online') && nextBCount % 3 === 0) {
            const drawn = CHAOS_CARDS[Math.floor(Math.random() * CHAOS_CARDS.length)];
            setBlackCards((prev) => (prev.length < 3 ? [...prev, drawn.id] : prev));
            setChaosNotice(`Pretas ganharam carta: ${drawn.label}!`);
          }
        }
      }

      setBoard(nextBoard);
      setCastling(nextCastling);
      setLastMove(move);
      setNotation((prev) => [...prev, note]);
      setSelected(null);

      const opponentMoves = getAllLegalMoves(
        nextBoard,
        nextTurn,
        nextCastling,
        nextFrozen,
        nextShield,
      );
      if (opponentMoves.length === 0) {
        if (isKingInCheck(nextBoard, nextTurn)) {
          setResult(turn === 'w' ? 'white_win' : 'black_win');
        } else {
          setResult('draw');
        }
      } else {
        setTurn(nextTurn);
      }
    },
    [
      blackCards,
      blackClock,
      blackMoveCount,
      board,
      capturedByBlack,
      capturedByWhite,
      castling,
      chaosMode,
      chaosNotice,
      frozenSq,
      lastMove,
      notation,
      opponentMode,
      royalShieldColor,
      turn,
      whiteCards,
      whiteClock,
      whiteMoveCount,
    ],
  );

  // Match clock countdown (begins after first move; authoritative on Host when Online)
  useEffect(() => {
    if (clockSpec.seconds === null || result !== 'ongoing' || notation.length === 0) return;
    if (isOnline && !stationCtx.isHost) return;

    const timerId = window.setInterval(() => {
      if (turn === 'w') {
        setWhiteClock((prev) => {
          if (prev <= 1) {
            setResult('white_timeout');
            return 0;
          }
          return prev - 1;
        });
      } else {
        setBlackClock((prev) => {
          if (prev <= 1) {
            setResult('black_timeout');
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [clockSpec.seconds, isOnline, notation.length, result, stationCtx.isHost, turn]);

  // AI turn (Black)
  useEffect(() => {
    if (opponentMode !== 'ai' || turn !== 'b' || result !== 'ongoing' || pendingPromo) return;

    const timerId = window.setTimeout(() => {
      const aiMove = chooseBotMove(
        board,
        'b',
        difficulty,
        castling,
        frozenSq,
        royalShieldColor,
      );
      if (!aiMove) {
        setResult(isKingInCheck(board, 'b') ? 'white_win' : 'draw');
        return;
      }
      commitMove(aiMove, false);
    }, 260);

    return () => window.clearTimeout(timerId);
  }, [
    board,
    castling,
    commitMove,
    difficulty,
    frozenSq,
    opponentMode,
    pendingPromo,
    result,
    royalShieldColor,
    turn,
  ]);

  const dispatchOrCommitMove = useCallback(
    (move: ChessMove) => {
      if (isOnline && !stationCtx.isHost) {
        stationCtx.sendClientAction('chess_move', move);
        setSelected(null);
        return;
      }
      commitMove(move, !isOnline);
    },
    [commitMove, isOnline, stationCtx],
  );

  const handleSquareClick = (r: number, c: number) => {
    if (result !== 'ongoing' || pendingPromo) return;
    if (opponentMode === 'ai' && turn === 'b') return;
    if (isOnline && !canIMoveOnline) return;

    const matchingMove = selectedMoves.find((m) => m.to.r === r && m.to.c === c);
    if (matchingMove) {
      const movingPiece = board[matchingMove.from.r][matchingMove.from.c];
      const promoRow = turn === 'w' ? 0 : 7;
      if (movingPiece?.kind === 'P' && r === promoRow) {
        setPendingPromo({ from: matchingMove.from, to: matchingMove.to });
        return;
      }
      dispatchOrCommitMove(matchingMove);
      return;
    }

    const clickedPiece = board[r][c];
    if (clickedPiece && clickedPiece.color === turn) {
      if (selected && selected.r === r && selected.c === c) {
        setSelected(null);
      } else {
        setSelected({ r, c });
      }
      return;
    }

    setSelected(null);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const snap = history[history.length - 1];
    setBoard(snap.board);
    setTurn(snap.turn);
    setCastling(snap.castling);
    setLastMove(snap.lastMove);
    setNotation(snap.notation);
    setCapturedByWhite(snap.capturedByWhite);
    setCapturedByBlack(snap.capturedByBlack);
    setWhiteClock(snap.whiteClock);
    setBlackClock(snap.blackClock);
    setWhiteCards(snap.whiteCards);
    setBlackCards(snap.blackCards);
    setWhiteMoveCount(snap.whiteMoveCount);
    setBlackMoveCount(snap.blackMoveCount);
    setFrozenSq(snap.frozenSq);
    setRoyalShieldColor(snap.royalShieldColor);
    setChaosNotice(snap.chaosNotice);
    setHistory((prev) => prev.slice(0, -1));
    setSelected(null);
    setPendingPromo(null);
    setResult('ongoing');
  };

  const applyChaosCard = useCallback(
    (cardId: ChaosCardId, idx: number) => {
      if (result !== 'ongoing' || pendingPromo) return;
      if (opponentMode === 'ai' && turn === 'b') return;

      const nextBoard = cloneBoard(board);
      let applied = false;

      if (cardId === 'freeze_piece') {
        const opp: PieceColor = turn === 'w' ? 'b' : 'w';
        const candidates: SquarePos[] = [];
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = nextBoard[r][c];
            if (p && p.color === opp && p.kind !== 'K') {
              candidates.push({ r, c });
            }
          }
        }
        if (candidates.length > 0) {
          candidates.sort(
            (a, b) =>
              PIECE_VALUE[nextBoard[b.r][b.c]!.kind] - PIECE_VALUE[nextBoard[a.r][a.c]!.kind],
          );
          const topPool = candidates.slice(0, Math.min(3, candidates.length));
          const pick = topPool[Math.floor(Math.random() * topPool.length)];
          setFrozenSq(pick);
          setChaosNotice(`Congelar Peça: ${formatCoord(pick)} congelada por 1 turno!`);
          applied = true;
        } else {
          setChaosNotice('Nenhuma peça inimiga disponível para congelar.');
        }
      } else if (cardId === 'royal_shield') {
        const target = findRoyalShieldTarget(nextBoard, turn);
        if (target) {
          setRoyalShieldColor(turn);
          const piece = nextBoard[target.r][target.c];
          const label = piece ? PIECE_LABELS_PT[piece.kind] : 'Peça';
          setChaosNotice(`Escudo Real: ${label} em ${formatCoord(target)} protegida!`);
          applied = true;
        } else {
          setChaosNotice('Sem peças aliadas além do Rei para proteger.');
        }
      } else if (cardId === 'double_advance') {
        const dir = turn === 'w' ? -1 : 1;
        const promoRow = turn === 'w' ? 0 : 7;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = nextBoard[r][c];
            if (!p || p.color !== turn || p.kind !== 'P') continue;
            const step1 = r + dir;
            const step2 = r + dir * 2;
            if (
              inBounds(step2, c) &&
              !nextBoard[step1][c] &&
              !nextBoard[step2][c]
            ) {
              nextBoard[step2][c] = { color: turn, kind: step2 === promoRow ? 'Q' : 'P' };
              nextBoard[r][c] = null;
              if (!isKingInCheck(nextBoard, turn)) {
                setBoard(nextBoard);
                setLastMove({ from: { r, c }, to: { r: step2, c }, captured: null });
                setChaosNotice(
                  `Avanço Duplo: Peão saltou de ${formatCoord({ r, c })} para ${formatCoord({ r: step2, c })}!`,
                );
                applied = true;
                break;
              }
              nextBoard[r][c] = { color: turn, kind: 'P' };
              nextBoard[step2][c] = null;
            }
          }
          if (applied) break;
        }
        if (!applied) {
          setChaosNotice('Nenhum peão possui 2 casas livres à frente.');
        }
      }

      if (applied) {
        if (turn === 'w') {
          setWhiteCards((prev) => prev.filter((_, i) => i !== idx));
        } else {
          setBlackCards((prev) => prev.filter((_, i) => i !== idx));
        }
      }
    },
    [board, opponentMode, pendingPromo, result, turn],
  );

  const useChaosCard = (cardId: ChaosCardId, idx: number) => {
    if (isOnline && !canIMoveOnline) return;
    if (isOnline && !stationCtx.isHost) {
      stationCtx.sendClientAction('chaos_card', { cardId, idx });
      return;
    }
    applyChaosCard(cardId, idx);
  };

  // Host validates and applies remote Player 2 moves, chaos cards & rematch requests
  useEffect(() => {
    if (!isOnline || !stationCtx.isHost) return;
    return stationCtx.onClientAction((inp) => {
      const seat = stationCtx.seats.find((s) => s.uid === inp.uid);
      if (!seat) return;
      const actorColor: PieceColor | null =
        seat.seatIndex === 0 ? 'w' : seat.seatIndex === 1 ? 'b' : null;
      if (!actorColor) return;

      if (inp.actionKind === 'request_reset' && result !== 'ongoing') {
        resetGame(clockMode, 'online');
        return;
      }

      if (result !== 'ongoing' || actorColor !== turn) return;

      try {
        if (inp.actionKind === 'chess_move') {
          const rawMove = JSON.parse(inp.payloadJson) as ChessMove;
          if (!rawMove?.from || !rawMove?.to) return;
          const legal = getLegalMovesForSquare(
            board,
            rawMove.from.r,
            rawMove.from.c,
            castling,
            frozenSq,
            royalShieldColor,
          ).find((m) => m.to.r === rawMove.to.r && m.to.c === rawMove.to.c);
          if (!legal) return;
          const promo: PieceKind | undefined =
            rawMove.promotion && ['Q', 'R', 'B', 'N'].includes(rawMove.promotion)
              ? rawMove.promotion
              : legal.promotion;
          commitMove({ ...legal, promotion: promo }, false);
        } else if (inp.actionKind === 'chaos_card') {
          const data = JSON.parse(inp.payloadJson) as {
            cardId?: ChaosCardId;
            idx?: number;
          };
          const cards = actorColor === 'w' ? whiteCards : blackCards;
          if (
            data.cardId &&
            typeof data.idx === 'number' &&
            cards[data.idx] === data.cardId
          ) {
            applyChaosCard(data.cardId, data.idx);
          }
        }
      } catch {
        // ignore malformed client action
      }
    });
  }, [
    applyChaosCard,
    blackCards,
    board,
    castling,
    clockMode,
    commitMove,
    frozenSq,
    isOnline,
    resetGame,
    result,
    royalShieldColor,
    stationCtx,
    turn,
    whiteCards,
  ]);

  const activeCards = turn === 'w' ? whiteCards : blackCards;
  const activeTurnMoves = turn === 'w' ? whiteMoveCount : blackMoveCount;
  const nextCardIn = 3 - (activeTurnMoves % 3);

  const statusText = useMemo(() => {
    if (result === 'white_win') {
      return isOnline ? `Xeque-mate! ${whiteSeatName} venceu!` : 'Xeque-mate! Brancas venceram!';
    }
    if (result === 'black_win') {
      return isOnline
        ? `Xeque-mate! ${blackSeatName} venceu!`
        : opponentMode === 'ai'
          ? 'Xeque-mate! A IA venceu.'
          : 'Xeque-mate! Pretas venceram!';
    }
    if (result === 'white_timeout') return 'Tempo esgotado das Brancas!';
    if (result === 'black_timeout') return 'Tempo esgotado das Pretas! Brancas venceram!';
    if (result === 'draw') return 'Empate por afogamento.';
    if (isOnline && !bothOnlineSeated) return 'Aguardando 2º jogador sentar na mesa...';
    if (opponentMode === 'ai' && turn === 'b') return 'IA pensando...';
    if (inCheckColor === 'w') return 'Xeque no Rei Branco!';
    if (inCheckColor === 'b') return 'Xeque no Rei Preto!';
    if (isOnline) {
      if (stationCtx.isSpectator) {
        return `Assistindo · Vez de ${turn === 'w' ? whiteSeatName : blackSeatName}`;
      }
      return canIMoveOnline
        ? `Sua vez (${myOnlineColor === 'w' ? 'Brancas' : 'Pretas'})`
        : `Vez de ${turn === 'w' ? whiteSeatName : blackSeatName}`;
    }
    if (opponentMode === 'ai') return 'Sua vez (Brancas)';
    return turn === 'w' ? 'Vez das Brancas' : 'Vez das Pretas';
  }, [
    blackSeatName,
    bothOnlineSeated,
    canIMoveOnline,
    inCheckColor,
    isOnline,
    myOnlineColor,
    opponentMode,
    result,
    stationCtx.isSpectator,
    turn,
    whiteSeatName,
  ]);

  return (
    <section
      aria-label="Xadrez da Praça"
      className="quime-pixel-root w-full quime-pixel-panel p-2.5 sm:p-3 text-amber-50 select-none flex flex-col gap-2"
    >
      {/* Header / Status Bar */}
      <header className="quime-pixel-panel-dark px-2.5 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 quime-pixel-slot inline-flex items-center justify-center shrink-0">
            <Crown className="w-4 h-4 text-amber-300 pointer-events-none" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-200 truncate">
              Xadrez da Praça
            </h2>
            <p
              role="status"
              aria-live="polite"
              className={`quime-pixel-text text-sm leading-none truncate ${
                result === 'white_win' || result === 'black_timeout'
                  ? 'text-emerald-300'
                  : inCheckColor || result === 'black_win' || result === 'white_timeout'
                    ? 'text-rose-300'
                    : 'text-amber-100/80'
              }`}
            >
              {statusText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="quime-pixel-slot px-2 py-1 text-[10px] font-bold text-amber-200 tabular-nums">
            L:{Math.ceil(notation.length / 2)}
          </span>
          <PixelIconButton
            label="Desfazer último lance"
            size="sm"
            disabled={isOnline || history.length === 0}
            onClick={handleUndo}
          >
            <Undo2 className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          </PixelIconButton>
          <PixelIconButton
            label="Reiniciar partida de xadrez"
            size="sm"
            disabled={isOnline && stationCtx.isSpectator}
            onClick={() => resetGame()}
          >
            <RotateCcw className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          </PixelIconButton>
        </div>
      </header>

      {/* Modes, Difficulty, Clock & Mutators */}
      <div className="quime-pixel-panel-dark px-2.5 py-2 flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div role="group" aria-label="Modo de oponente" className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => resetGame(clockMode, 'ai')}
              aria-pressed={opponentMode === 'ai'}
              className={`px-2 py-1 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer ${
                opponentMode === 'ai' ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              <Bot className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
              <span>vs IA</span>
            </button>
            <button
              type="button"
              onClick={() => resetGame(clockMode, 'local')}
              aria-pressed={opponentMode === 'local'}
              className={`px-2 py-1 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer ${
                opponentMode === 'local' ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              <Users className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
              <span>2P Local</span>
            </button>
            <button
              type="button"
              disabled={!stationCtx.isOnlineCapable}
              onClick={() => resetGame(clockMode, 'online')}
              aria-pressed={isOnline}
              className={`px-2 py-1 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isOnline ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              <Globe className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
              <span>Online</span>
            </button>
          </div>

          {opponentMode === 'ai' && (
            <div role="group" aria-label="Nível da IA" className="flex items-center gap-1">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  aria-pressed={difficulty === d.id}
                  className={`px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                    difficulty === d.id ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div role="group" aria-label="Relógio da partida" className="flex items-center gap-1">
            <Clock className="w-3 h-3 text-amber-300 shrink-0 pointer-events-none" strokeWidth={1.75} />
            {CLOCK_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isOnline && !stationCtx.isHost}
                onClick={() => resetGame(opt.id)}
                aria-pressed={clockMode === opt.id}
                className={`px-2 py-1 text-[10px] font-bold uppercase cursor-pointer disabled:opacity-45 ${
                  clockMode === opt.id ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isOnline && !stationCtx.isHost}
              onClick={() => setFogOfWar((v) => !v)}
              aria-pressed={fogOfWar}
              aria-label="Alternar Névoa de Guerra"
              className={`px-2 py-1 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 ${
                fogOfWar ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              <EyeOff className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
              <span>Névoa</span>
            </button>

            <button
              type="button"
              disabled={isOnline && !stationCtx.isHost}
              onClick={() => setChaosMode((v) => !v)}
              aria-pressed={chaosMode}
              aria-label="Alternar Modo Caótico"
              className={`px-2 py-1 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 ${
                chaosMode ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              <Flame className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
              <span>Caótico</span>
            </button>
          </div>
        </div>
      </div>

      {/* Chaos Mode Tactical Cards */}
      {chaosMode && (
        <div className="quime-pixel-panel-dark px-2.5 py-2 space-y-1.5 border-amber-500/60">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-amber-300 inline-flex items-center gap-1 uppercase">
              <Sparkles className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
              Cartas ({turn === 'w' ? 'Brancas' : 'Pretas'})
            </span>
            <span className="text-amber-200/70 tabular-nums">
              Próx. em {nextCardIn} turno(s)
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {activeCards.length === 0 ? (
              <span className="quime-pixel-text text-sm text-amber-200/70">
                Jogue 3 turnos para ganhar uma carta tática.
              </span>
            ) : (
              activeCards.map((cid, idx) => {
                const meta = CHAOS_CARDS.find((c) => c.id === cid);
                if (!meta) return null;
                return (
                  <button
                    key={`${cid}-${idx}`}
                    type="button"
                    onClick={() => useChaosCard(cid, idx)}
                    aria-label={`${meta.label}: ${meta.desc}`}
                    className="quime-pixel-btn px-2 py-1 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {cid === 'freeze_piece' ? (
                      <Snowflake className="w-3 h-3 text-cyan-300 pointer-events-none" strokeWidth={1.75} />
                    ) : cid === 'royal_shield' ? (
                      <Shield className="w-3 h-3 text-amber-300 pointer-events-none" strokeWidth={1.75} />
                    ) : (
                      <Zap className="w-3 h-3 text-emerald-300 pointer-events-none" strokeWidth={1.75} />
                    )}
                    <span>{meta.label}</span>
                  </button>
                );
              })
            )}
          </div>

          {chaosNotice && (
            <p className="quime-pixel-text text-sm leading-tight text-emerald-300">{chaosNotice}</p>
          )}
        </div>
      )}

      {/* Black HUD Bar */}
      <div className="quime-pixel-slot px-2.5 py-1.5 flex items-center justify-between gap-2 min-h-[30px]">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase text-amber-200/80">
            {isOnline
              ? `${blackSeatName} (Pretas)${myOnlineColor === 'b' ? ' · Você' : ''}`
              : opponentMode === 'ai'
                ? 'IA (Pretas)'
                : 'Pretas'}
          </span>
          {materialDelta < 0 && (
            <span className="px-1.5 py-0.5 bg-amber-300 text-[#090705] text-[10px] font-bold tabular-nums">
              +{Math.abs(materialDelta)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 flex-wrap justify-end">
            {capturedByBlack.map((p, idx) => (
              <PixelChessPieceSvg key={`cb-${idx}`} piece={p} compact />
            ))}
          </div>
          {clockSpec.seconds !== null && (
            <span
              className={`px-2 py-0.5 text-xs font-bold tabular-nums border-2 ${
                turn === 'b' && result === 'ongoing'
                  ? blackClock <= 30
                    ? 'bg-[#4c1515] border-[#ef4444] text-rose-200'
                    : 'bg-[#362614] border-amber-300 text-amber-200'
                  : 'bg-[#120d0a] border-[#3c2d21] text-amber-200/70'
              }`}
            >
              {formatClock(blackClock)}
            </span>
          )}
        </div>
      </div>

      {/* 8x8 Pixel Chessboard */}
      <div className="relative w-full max-w-[388px] mx-auto quime-pixel-panel p-2">
        <div
          className="grid grid-cols-8 aspect-square w-full border-2 border-[#090705]"
          role="grid"
          aria-label="Tabuleiro de Xadrez da Praça 8 por 8"
        >
          {board.map((row, r) =>
            row.map((cell, c) => {
              const isLight = (r + c) % 2 === 0;
              const isSelected = selected?.r === r && selected?.c === c;
              const validTarget = selectedMoves.find((m) => m.to.r === r && m.to.c === c);
              const isLastSquare =
                (lastMove?.from.r === r && lastMove.from.c === c) ||
                (lastMove?.to.r === r && lastMove.to.c === c);
              const isCheckedKing = cell?.kind === 'K' && cell.color === inCheckColor;
              const isFogged = visibleSquares !== null && !visibleSquares.has(`${r}-${c}`);
              const isFrozen = frozenSq !== null && frozenSq.r === r && frozenSq.c === c;
              const isShielded =
                shieldedPos !== null && shieldedPos.r === r && shieldedPos.c === c;

              let squareBg = isLight ? 'bg-[#d8be98]' : 'bg-[#734d34]';
              if (isLastSquare && !isFogged) {
                squareBg = isLight ? 'bg-[#e3c66b]' : 'bg-[#947236]';
              }
              if (isSelected) {
                squareBg = 'bg-[#2a7d4c]';
              }
              if (isCheckedKing && !isFogged) {
                squareBg = 'bg-[#b91c1c]';
              }

              const coord = `${FILES[c]}${8 - r}`;
              const ariaDesc = isFogged
                ? `${coord} - coberta por névoa`
                : cell
                  ? `${coord} - ${PIECE_LABELS_PT[cell.kind]} ${cell.color === 'w' ? 'branca' : 'preta'}`
                  : `${coord} - casa vazia`;

              return (
                <button
                  key={coord}
                  type="button"
                  onClick={() => handleSquareClick(r, c)}
                  aria-label={ariaDesc}
                  className={`relative flex items-center justify-center aspect-square cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${squareBg}`}
                >
                  {c === 0 && (
                    <span
                      className={`absolute top-0.5 left-0.5 text-[8px] font-bold leading-none pointer-events-none ${
                        isLight ? 'text-[#5a3b27]' : 'text-[#e7d4b8]'
                      }`}
                    >
                      {8 - r}
                    </span>
                  )}
                  {r === 7 && (
                    <span
                      className={`absolute bottom-0.5 right-0.5 text-[8px] font-bold leading-none pointer-events-none ${
                        isLight ? 'text-[#5a3b27]' : 'text-[#e7d4b8]'
                      }`}
                    >
                      {FILES[c]}
                    </span>
                  )}

                  {isFogged ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 bg-[#0d0a08]/95 border border-[#1f1712] pointer-events-none"
                    />
                  ) : (
                    <>
                      {isFrozen && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 bg-cyan-400/25 border-2 border-cyan-300 pointer-events-none"
                        />
                      )}
                      {isShielded && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 bg-amber-400/20 border-2 border-amber-300 pointer-events-none"
                        />
                      )}
                      {cell && <PixelChessPieceSvg piece={cell} />}
                      {validTarget && !cell && (
                        <span className="absolute w-2.5 h-2.5 bg-emerald-400 border border-[#090705] pointer-events-none" />
                      )}
                      {validTarget && cell && (
                        <span className="absolute inset-0.5 border-2 border-rose-400 pointer-events-none" />
                      )}
                    </>
                  )}
                </button>
              );
            }),
          )}
        </div>

        {/* Pawn Promotion Picker Overlay */}
        {pendingPromo && (
          <div className="absolute inset-0 bg-[#090705]/85 flex items-center justify-center p-3 z-20">
            <div className="quime-pixel-panel p-3 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2.5">
                Promover Peão
              </p>
              <div className="flex items-center justify-center gap-2">
                {(['Q', 'R', 'B', 'N'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-label={`Promover peão para ${PIECE_LABELS_PT[kind]}`}
                    onClick={() => {
                      const move: ChessMove = {
                        from: pendingPromo.from,
                        to: pendingPromo.to,
                        captured: board[pendingPromo.to.r][pendingPromo.to.c],
                        promotion: kind,
                      };
                      setPendingPromo(null);
                      dispatchOrCommitMove(move);
                    }}
                    className="quime-pixel-btn w-12 h-12 p-1.5 flex items-center justify-center cursor-pointer"
                  >
                    <PixelChessPieceSvg piece={{ color: turn, kind }} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Endgame Overlay */}
        {result !== 'ongoing' && (
          <div className="absolute inset-0 bg-[#090705]/85 flex flex-col items-center justify-center gap-2.5 p-4 text-center z-20">
            <div className="quime-pixel-panel p-3.5 flex flex-col items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-amber-300 pointer-events-none" strokeWidth={1.75} />
              <p className="text-xs sm:text-sm font-bold text-amber-100">{statusText}</p>
              <div className="flex items-center gap-2">
                {!isOnline && history.length > 0 && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    className="quime-pixel-btn px-3 py-1.5 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
                    <span>Desfazer</span>
                  </button>
                )}
                {(!isOnline || !stationCtx.isSpectator) && (
                  <button
                    type="button"
                    onClick={() => resetGame()}
                    className="quime-pixel-btn-active px-3 py-1.5 text-[10px] font-bold uppercase inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
                    <span>Nova partida</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* White HUD Bar */}
      <div className="quime-pixel-slot px-2.5 py-1.5 flex items-center justify-between gap-2 min-h-[30px]">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase text-emerald-300">
            {isOnline
              ? `${whiteSeatName} (Brancas)${myOnlineColor === 'w' ? ' · Você' : ''}`
              : opponentMode === 'ai'
                ? 'Você (Brancas)'
                : 'Brancas'}
          </span>
          {materialDelta > 0 && (
            <span className="px-1.5 py-0.5 bg-emerald-400 text-[#090705] text-[10px] font-bold tabular-nums">
              +{materialDelta}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 flex-wrap justify-end">
            {capturedByWhite.map((p, idx) => (
              <PixelChessPieceSvg key={`cw-${idx}`} piece={p} compact />
            ))}
          </div>
          {clockSpec.seconds !== null && (
            <span
              className={`px-2 py-0.5 text-xs font-bold tabular-nums border-2 ${
                turn === 'w' && result === 'ongoing'
                  ? whiteClock <= 30
                    ? 'bg-[#4c1515] border-[#ef4444] text-rose-200'
                    : 'bg-[#193826] border-emerald-400 text-emerald-200'
                  : 'bg-[#120d0a] border-[#3c2d21] text-amber-200/70'
              }`}
            >
              {formatClock(whiteClock)}
            </span>
          )}
        </div>
      </div>

      {/* Algebraic Move History */}
      <div className="quime-pixel-slot px-2.5 py-1.5">
        <div className="flex items-center justify-between text-[10px] font-bold text-amber-200/70 mb-1">
          <span>Histórico (Roque O-O / O-O-O suportado)</span>
          <span className="tabular-nums">{notation.length} lances</span>
        </div>
        <div className="max-h-16 overflow-y-auto flex flex-wrap gap-x-2.5 gap-y-0.5 quime-pixel-text text-sm leading-tight">
          {notation.length === 0 ? (
            <span className="text-amber-200/45">Mova uma peça branca para iniciar.</span>
          ) : (
            Array.from({ length: Math.ceil(notation.length / 2) }).map((_, i) => (
              <span key={i} className="tabular-nums">
                <span className="text-amber-300">{i + 1}.</span>{' '}
                <span className="text-amber-50">{notation[i * 2]}</span>{' '}
                {notation[i * 2 + 1] ? (
                  <span className="text-amber-200/80">{notation[i * 2 + 1]}</span>
                ) : null}
              </span>
            ))
          )}
        </div>
      </div>
    </section>
  );
};
