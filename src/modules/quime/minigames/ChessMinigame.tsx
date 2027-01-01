import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Crown, RotateCcw, Sparkles } from 'lucide-react';

type PieceColor = 'w' | 'b';
type PieceKind = 'P' | 'R' | 'N' | 'B' | 'Q' | 'K';

interface Piece {
  color: PieceColor;
  kind: PieceKind;
}

interface SquarePos {
  r: number;
  c: number;
}

interface ChessMove {
  from: SquarePos;
  to: SquarePos;
  captured: Piece | null;
  promotedToQueen: boolean;
}

type BoardState = (Piece | null)[][];
type GameResult = 'ongoing' | 'white_win' | 'black_win' | 'draw';

const PIECE_VALUE: Record<PieceKind, number> = {
  P: 100,
  N: 320,
  B: 330,
  R: 500,
  Q: 900,
  K: 20000,
};

const PIECE_LABELS_PT: Record<PieceKind, string> = {
  P: 'Peão',
  R: 'Torre',
  N: 'Cavalo',
  B: 'Bispo',
  Q: 'Dama',
  K: 'Rei',
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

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

function getPseudoMovesForSquare(board: BoardState, r: number, c: number): ChessMove[] {
  const piece = board[r][c];
  if (!piece) return [];

  const moves: ChessMove[] = [];
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';

  const pushMove = (tr: number, tc: number, promotedToQueen = false) => {
    moves.push({
      from: { r, c },
      to: { r: tr, c: tc },
      captured: board[tr][tc],
      promotedToQueen,
    });
  };

  if (piece.kind === 'P') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    const promoRow = piece.color === 'w' ? 0 : 7;

    const oneAhead = r + dir;
    if (inBounds(oneAhead, c) && !board[oneAhead][c]) {
      pushMove(oneAhead, c, oneAhead === promoRow);

      const twoAhead = r + dir * 2;
      if (r === startRow && inBounds(twoAhead, c) && !board[twoAhead][c]) {
        pushMove(twoAhead, c, false);
      }
    }

    for (const dc of [-1, 1]) {
      const tc = c + dc;
      if (inBounds(oneAhead, tc)) {
        const target = board[oneAhead][tc];
        if (target && target.color === enemy) {
          pushMove(oneAhead, tc, oneAhead === promoRow);
        }
      }
    }
    return moves;
  }

  if (piece.kind === 'N') {
    const jumps: [number, number][] = [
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
  if (moving) {
    next[move.to.r][move.to.c] = {
      color: moving.color,
      kind: move.promotedToQueen ? 'Q' : moving.kind,
    };
  }
  return next;
}

function getLegalMovesForColor(board: BoardState, color: PieceColor): ChessMove[] {
  const legal: ChessMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell || cell.color !== color) continue;
      const pseudo = getPseudoMovesForSquare(board, r, c);
      for (const move of pseudo) {
        const nextBoard = applyMove(board, move);
        if (!isKingInCheck(nextBoard, color)) {
          legal.push(move);
        }
      }
    }
  }
  return legal;
}

function centerBonus(r: number, c: number): number {
  const distR = Math.abs(r - 3.5);
  const distC = Math.abs(c - 3.5);
  return Math.round((7 - (distR + distC)) * 8);
}

function evaluateBoardForBlack(board: BoardState): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      const base = PIECE_VALUE[cell.kind];
      const pos =
        cell.kind === 'K'
          ? 0
          : centerBonus(r, c) +
            (cell.kind === 'P' ? (cell.color === 'b' ? r * 6 : (7 - r) * 6) : 0);
      const total = base + pos;
      score += cell.color === 'b' ? total : -total;
    }
  }
  return score;
}

function chooseBestBlackMove(board: BoardState): ChessMove | null {
  const blackMoves = getLegalMovesForColor(board, 'b');
  if (blackMoves.length === 0) return null;

  let bestScore = -Infinity;
  let bestMoves: ChessMove[] = [];

  for (const move of blackMoves) {
    const afterBlack = applyMove(board, move);
    const whiteReplies = getLegalMovesForColor(afterBlack, 'w');

    // Immediate checkmate or stalemate check
    if (whiteReplies.length === 0) {
      if (isKingInCheck(afterBlack, 'w')) {
        return move; // Winning checkmate immediately
      }
      // Stalemate score
      const stalemateScore = 0;
      if (stalemateScore > bestScore) {
        bestScore = stalemateScore;
        bestMoves = [move];
      }
      continue;
    }

    // Tactical bonus for captures + center control + check
    let immediateBonus = 0;
    if (move.captured) {
      immediateBonus += PIECE_VALUE[move.captured.kind] * 0.2;
    }
    immediateBonus += centerBonus(move.to.r, move.to.c) * 0.35;
    if (isKingInCheck(afterBlack, 'w')) {
      immediateBonus += 25;
    }

    // 1-ply lookahead: find White's strongest reply
    let worstForBlack = Infinity;
    for (const reply of whiteReplies) {
      const afterWhite = applyMove(afterBlack, reply);
      const evalScore = evaluateBoardForBlack(afterWhite);
      if (evalScore < worstForBlack) {
        worstForBlack = evalScore;
      }
    }

    const totalScore = worstForBlack + immediateBonus;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestMoves = [move];
    } else if (totalScore === bestScore) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? blackMoves[0];
}

const PieceSvg: React.FC<{ piece: Piece }> = ({ piece }) => {
  const fill = piece.color === 'w' ? '#fef3c7' : '#291d16';
  const stroke = piece.color === 'w' ? '#3f2a1d' : '#f59e0b';
  const strokeWidth = piece.color === 'w' ? 1.6 : 1.4;

  return (
    <svg
      viewBox="0 0 36 36"
      className="w-7 h-7 sm:w-8 sm:h-8 drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]"
      aria-hidden="true"
    >
      {piece.kind === 'P' && (
        <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
          <circle cx="18" cy="11" r="4.5" />
          <path d="M13 28h10l-1.5-8.5c-0.4-2.1-1.7-3.5-3.5-3.5s-3.1 1.4-3.5 3.5L13 28z" />
          <rect x="10" y="28" width="16" height="3.5" rx="1.2" />
        </g>
      )}
      {piece.kind === 'R' && (
        <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
          <path d="M10 8h3v3h3V8h4v3h3V8h3v6l-2 2v11H12V16l-2-2V8z" />
          <rect x="9" y="27" width="18" height="4" rx="1.2" />
        </g>
      )}
      {piece.kind === 'N' && (
        <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
          <path d="M11 27c0-5 2-8 5-10-1.5-1.5-2.5-1-4-1 0-3 2.5-6 6-7l1-3 3 2c4 1 6 5 5 11l-3 1-1-3c-2 2-3 5-2 10H11z" />
          <rect x="9" y="27" width="18" height="4" rx="1.2" />
        </g>
      )}
      {piece.kind === 'B' && (
        <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
          <circle cx="18" cy="6.5" r="2" />
          <path d="M18 9c-4 3-5.5 7.5-4 12l-2 6h12l-2-6c1.5-4.5 0-9-4-12z" />
          <path d="M15.5 14.5l5 5" stroke={stroke} strokeWidth={strokeWidth} />
          <rect x="10" y="27" width="16" height="4" rx="1.2" />
        </g>
      )}
      {piece.kind === 'Q' && (
        <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
          <circle cx="8" cy="11" r="1.8" />
          <circle cx="13" cy="8.5" r="1.8" />
          <circle cx="18" cy="7.5" r="2" />
          <circle cx="23" cy="8.5" r="1.8" />
          <circle cx="28" cy="11" r="1.8" />
          <path d="M9 13l4 14h10l4-14-4.5 5L18 10l-4.5 8L9 13z" />
          <rect x="10" y="27" width="16" height="4" rx="1.2" />
        </g>
      )}
      {piece.kind === 'K' && (
        <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round">
          <path d="M18 5v6M15 8h6" stroke={stroke} strokeWidth={2} strokeLinecap="round" />
          <path d="M11 16c0-3 3-5 7-5s7 2 7 5c0 4-2 7-3 11H14c-1-4-3-7-3-11z" />
          <rect x="10" y="27" width="16" height="4" rx="1.2" />
        </g>
      )}
    </svg>
  );
};

export const ChessMinigame: React.FC = () => {
  const [board, setBoard] = useState<BoardState>(createInitialBoard);
  const [turn, setTurn] = useState<PieceColor>('w');
  const [selected, setSelected] = useState<SquarePos | null>(null);
  const [lastMove, setLastMove] = useState<ChessMove | null>(null);
  const [capturedByWhite, setCapturedByWhite] = useState<Piece[]>([]);
  const [capturedByBlack, setCapturedByBlack] = useState<Piece[]>([]);
  const [result, setResult] = useState<GameResult>('ongoing');
  const [moveCount, setMoveCount] = useState<number>(0);

  const whiteLegalMoves = useMemo(
    () => (turn === 'w' && result === 'ongoing' ? getLegalMovesForColor(board, 'w') : []),
    [board, result, turn],
  );

  const selectedMoves = useMemo(() => {
    if (!selected) return [];
    return whiteLegalMoves.filter(
      (m) => m.from.r === selected.r && m.from.c === selected.c,
    );
  }, [selected, whiteLegalMoves]);

  const inCheckColor: PieceColor | null = useMemo(() => {
    if (isKingInCheck(board, 'w')) return 'w';
    if (isKingInCheck(board, 'b')) return 'b';
    return null;
  }, [board]);

  const resetGame = useCallback(() => {
    setBoard(createInitialBoard());
    setTurn('w');
    setSelected(null);
    setLastMove(null);
    setCapturedByWhite([]);
    setCapturedByBlack([]);
    setResult('ongoing');
    setMoveCount(0);
  }, []);

  const executeMove = useCallback(
    (currentBoard: BoardState, move: ChessMove, mover: PieceColor) => {
      const nextBoard = applyMove(currentBoard, move);
      const nextColor: PieceColor = mover === 'w' ? 'b' : 'w';
      const opponentMoves = getLegalMovesForColor(nextBoard, nextColor);

      if (move.captured) {
        const cap = move.captured;
        if (mover === 'w') {
          setCapturedByWhite((prev) => [...prev, cap]);
        } else {
          setCapturedByBlack((prev) => [...prev, cap]);
        }
      }

      setBoard(nextBoard);
      setLastMove(move);
      setSelected(null);
      setMoveCount((prev) => prev + 1);

      if (opponentMoves.length === 0) {
        if (isKingInCheck(nextBoard, nextColor)) {
          setResult(mover === 'w' ? 'white_win' : 'black_win');
        } else {
          setResult('draw');
        }
      } else {
        setTurn(nextColor);
      }
    },
    [],
  );

  // Smart tactical AI response after 250ms
  useEffect(() => {
    if (turn !== 'b' || result !== 'ongoing') return;

    const timerId = window.setTimeout(() => {
      const aiMove = chooseBestBlackMove(board);
      if (!aiMove) {
        setResult(isKingInCheck(board, 'b') ? 'white_win' : 'draw');
        return;
      }
      executeMove(board, aiMove, 'b');
    }, 250);

    return () => window.clearTimeout(timerId);
  }, [board, executeMove, result, turn]);

  const handleSquareClick = (r: number, c: number) => {
    if (turn !== 'w' || result !== 'ongoing') return;

    const matchingMove = selectedMoves.find((m) => m.to.r === r && m.to.c === c);
    if (matchingMove) {
      executeMove(board, matchingMove, 'w');
      return;
    }

    const clickedPiece = board[r][c];
    if (clickedPiece && clickedPiece.color === 'w') {
      if (selected && selected.r === r && selected.c === c) {
        setSelected(null);
      } else {
        setSelected({ r, c });
      }
      return;
    }

    setSelected(null);
  };

  const statusText = useMemo(() => {
    if (result === 'white_win') return 'Xeque-mate! Você venceu!';
    if (result === 'black_win') return 'Xeque-mate! A praça venceu.';
    if (result === 'draw') return 'Empate por afogamento.';
    if (turn === 'b') return 'IA pensando...';
    if (inCheckColor === 'w') return 'Seu Rei está em Xeque!';
    if (inCheckColor === 'b') return 'Rei adversário em Xeque!';
    return 'Sua vez (Brancas)';
  }, [inCheckColor, result, turn]);

  return (
    <div className="w-full max-w-[460px] mx-auto flex flex-col gap-2.5 select-none text-amber-50">
      {/* Header / Status Bar */}
      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1e1713] border border-amber-200/20 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Crown className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={1.75} />
          <div className="truncate">
            <h3 className="text-sm font-semibold tracking-tight text-amber-50 truncate">
              Xadrez da Praça
            </h3>
            <p
              className={`text-[11px] font-medium truncate ${
                result === 'white_win'
                  ? 'text-emerald-400'
                  : inCheckColor === 'w' || result === 'black_win'
                    ? 'text-amber-300'
                    : 'text-amber-200/75'
              }`}
            >
              {statusText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-[11px] text-amber-200/70 tabular-nums">
            Lances: <strong className="text-amber-100">{Math.ceil(moveCount / 2)}</strong>
          </span>
          <button
            type="button"
            onClick={resetGame}
            aria-label="Reiniciar partida de xadrez"
            className="p-2 rounded-lg bg-amber-200/10 hover:bg-amber-200/20 border border-amber-200/20 text-amber-100 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Captured by Black (AI) */}
      <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-[#1e1713] border border-amber-200/15 min-h-[28px]">
        <span className="text-[11px] text-amber-200/70">Adversário (Pretas)</span>
        <div className="flex items-center gap-0.5 flex-wrap justify-end">
          {capturedByBlack.length === 0 ? (
            <span className="text-[10px] text-amber-200/40">Sem capturas</span>
          ) : (
            capturedByBlack.map((p, idx) => (
              <span
                key={`cb-${idx}`}
                className="inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold rounded bg-amber-100/15 text-amber-100"
              >
                {p.kind}
              </span>
            ))
          )}
        </div>
      </div>

      {/* 8x8 Chessboard */}
      <div className="relative rounded-xl overflow-hidden border-2 border-amber-200/25 bg-[#3b281c] p-1 shadow-inner">
        <div
          className="grid grid-cols-8 aspect-square w-full rounded-lg overflow-hidden"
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
              const isCheckedKing =
                cell?.kind === 'K' && cell.color === inCheckColor;

              let squareBg = isLight ? 'bg-[#caa77b]' : 'bg-[#734d34]';
              if (isLastSquare) {
                squareBg = isLight ? 'bg-[#d9be78]' : 'bg-[#8d6b38]';
              }
              if (isSelected) {
                squareBg = 'bg-emerald-500/65';
              }
              if (isCheckedKing) {
                squareBg = 'bg-red-500/75';
              }

              const coord = `${FILES[c]}${8 - r}`;
              const ariaDesc = cell
                ? `${coord} - ${PIECE_LABELS_PT[cell.kind]} ${cell.color === 'w' ? 'branca' : 'preta'}`
                : `${coord} - casa vazia`;

              return (
                <button
                  key={coord}
                  type="button"
                  onClick={() => handleSquareClick(r, c)}
                  aria-label={ariaDesc}
                  className={`relative flex items-center justify-center aspect-square transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${squareBg}`}
                >
                  {cell && <PieceSvg piece={cell} />}

                  {/* Valid move indicator */}
                  {validTarget && !cell && (
                    <span className="absolute w-3 h-3 rounded-full bg-emerald-400/90 shadow-sm pointer-events-none" />
                  )}
                  {validTarget && cell && (
                    <span className="absolute inset-1 rounded-full border-2 border-emerald-400 pointer-events-none" />
                  )}
                </button>
              );
            }),
          )}
        </div>

        {result !== 'ongoing' && (
          <div className="absolute inset-0 bg-[#1e1713]/80 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <Sparkles className="w-6 h-6 text-amber-300" strokeWidth={1.75} />
            <p className="text-base font-bold text-amber-50">{statusText}</p>
            <button
              type="button"
              onClick={resetGame}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Nova partida</span>
            </button>
          </div>
        )}
      </div>

      {/* Captured by White (Player) */}
      <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-[#1e1713] border border-amber-200/15 min-h-[28px]">
        <span className="text-[11px] text-emerald-400 font-medium">Você (Brancas)</span>
        <div className="flex items-center gap-0.5 flex-wrap justify-end">
          {capturedByWhite.length === 0 ? (
            <span className="text-[10px] text-amber-200/40">Sem capturas</span>
          ) : (
            capturedByWhite.map((p, idx) => (
              <span
                key={`cw-${idx}`}
                className="inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold rounded bg-amber-300/20 text-amber-300"
              >
                {p.kind}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
