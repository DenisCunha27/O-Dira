import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, RotateCcw, Sparkles, Users } from 'lucide-react';

type PlayerMark = 'X' | 'O';
type CellValue = PlayerMark | null;
type GameMode = 'ai' | 'local';

interface WinResult {
  winner: PlayerMark;
  line: readonly [number, number, number];
}

interface ScoreBoard {
  X: number;
  O: number;
  draws: number;
}

const WIN_LINES: ReadonlyArray<readonly [number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

const COZY_OPENINGS: ReadonlyArray<number> = [4, 0, 2, 6, 8];

function checkWinner(board: readonly CellValue[]): WinResult | null {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    const mark = board[a];
    if (mark && mark === board[b] && mark === board[c]) {
      return { winner: mark, line };
    }
  }
  return null;
}

function getEmptyIndices(board: readonly CellValue[]): number[] {
  const empty: number[] = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) empty.push(i);
  }
  return empty;
}

function findWinningMove(board: readonly CellValue[], mark: PlayerMark): number | null {
  for (const index of getEmptyIndices(board)) {
    const next = board.slice();
    next[index] = mark;
    if (checkWinner(next)?.winner === mark) {
      return index;
    }
  }
  return null;
}

function minimax(
  board: CellValue[],
  depth: number,
  isMaximizing: boolean,
  aiMark: PlayerMark,
  humanMark: PlayerMark,
): number {
  const result = checkWinner(board);
  if (result) {
    return result.winner === aiMark ? 10 - depth : depth - 10;
  }

  const empty = getEmptyIndices(board);
  if (empty.length === 0) return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (const idx of empty) {
      board[idx] = aiMark;
      const score = minimax(board, depth + 1, false, aiMark, humanMark);
      board[idx] = null;
      if (score > best) best = score;
    }
    return best;
  }

  let best = Infinity;
  for (const idx of empty) {
    board[idx] = humanMark;
    const score = minimax(board, depth + 1, true, aiMark, humanMark);
    board[idx] = null;
    if (score < best) best = score;
  }
  return best;
}

function chooseAiMove(board: readonly CellValue[], aiMark: PlayerMark, humanMark: PlayerMark): number | null {
  const empty = getEmptyIndices(board);
  if (empty.length === 0) return null;

  // 1. Always take an immediate winning move
  const winMove = findWinningMove(board, aiMark);
  if (winMove !== null) return winMove;

  // 2. Always block an immediate opponent win
  const blockMove = findWinningMove(board, humanMark);
  if (blockMove !== null) return blockMove;

  // 3. Occasional cozy opening on early board (first AI reply) so games feel varied
  if (empty.length === 8 && Math.random() < 0.35) {
    const cozyChoices = COZY_OPENINGS.filter((idx) => board[idx] === null);
    if (cozyChoices.length > 0) {
      return cozyChoices[Math.floor(Math.random() * cozyChoices.length)];
    }
  }

  // 4. Smart minimax tactical evaluation with random tie-breaking
  const draft = board.slice();
  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of empty) {
    draft[idx] = aiMark;
    const score = minimax(draft, 0, false, aiMark, humanMark);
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

function MarkGlyph({ mark, isWinning }: { mark: PlayerMark; isWinning: boolean }) {
  if (mark === 'X') {
    return (
      <svg
        viewBox="0 0 36 36"
        className={`w-7 h-7 sm:w-8 sm:h-8 pointer-events-none transition-transform duration-150 motion-reduce:transition-none ${
          isWinning ? 'scale-110 text-emerald-300' : 'text-emerald-400'
        }`}
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M9 9L27 27M27 9L9 27"
          stroke="currentColor"
          strokeWidth="3.75"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 36 36"
      className={`w-7 h-7 sm:w-8 sm:h-8 pointer-events-none transition-transform duration-150 motion-reduce:transition-none ${
        isWinning ? 'scale-110 text-amber-200' : 'text-amber-300'
      }`}
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="18"
        cy="18"
        r="9.5"
        stroke="currentColor"
        strokeWidth="3.75"
      />
    </svg>
  );
}

export function TicTacToeMinigame() {
  const [board, setBoard] = useState<CellValue[]>(() => Array<CellValue>(9).fill(null));
  const [turn, setTurn] = useState<PlayerMark>('X');
  const [mode, setMode] = useState<GameMode>('ai');
  const [starter, setStarter] = useState<PlayerMark>('X');
  const [scores, setScores] = useState<ScoreBoard>({ X: 0, O: 0, draws: 0 });
  const [aiThinking, setAiThinking] = useState(false);

  const aiTimerRef = useRef<number | null>(null);
  const scoredRoundRef = useRef(false);

  const winResult = checkWinner(board);
  const isDraw = winResult === null && board.every((cell) => cell !== null);
  const isRoundOver = winResult !== null || isDraw;

  const clearAiTimer = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAiTimer();
  }, [clearAiTimer]);

  // Record score exactly once per finished round
  useEffect(() => {
    if (!isRoundOver || scoredRoundRef.current) return;
    scoredRoundRef.current = true;

    if (winResult) {
      const winner = winResult.winner;
      setScores((prev) => ({ ...prev, [winner]: prev[winner] + 1 }));
    } else if (isDraw) {
      setScores((prev) => ({ ...prev, draws: prev.draws + 1 }));
    }
  }, [isRoundOver, winResult, isDraw]);

  // Trigger AI move when it's O's turn in 1P vs IA mode
  useEffect(() => {
    if (mode !== 'ai' || turn !== 'O' || isRoundOver) {
      setAiThinking(false);
      return;
    }

    setAiThinking(true);
    clearAiTimer();

    aiTimerRef.current = window.setTimeout(() => {
      aiTimerRef.current = null;
      setBoard((prev) => {
        if (checkWinner(prev) || prev.every((c) => c !== null)) return prev;
        const move = chooseAiMove(prev, 'O', 'X');
        if (move === null || prev[move] !== null) return prev;
        const next = prev.slice();
        next[move] = 'O';
        return next;
      });
      setTurn('X');
      setAiThinking(false);
    }, 320);

    return () => clearAiTimer();
  }, [mode, turn, isRoundOver, clearAiTimer]);

  const startNewRound = useCallback(
    (nextStarter?: PlayerMark) => {
      clearAiTimer();
      scoredRoundRef.current = false;
      setAiThinking(false);
      const effectiveStarter = nextStarter ?? (starter === 'X' ? 'O' : 'X');
      setStarter(effectiveStarter);
      setTurn(effectiveStarter);
      setBoard(Array<CellValue>(9).fill(null));
    },
    [clearAiTimer, starter],
  );

  const handleModeSwitch = (nextMode: GameMode) => {
    if (nextMode === mode) return;
    clearAiTimer();
    scoredRoundRef.current = false;
    setAiThinking(false);
    setMode(nextMode);
    setStarter('X');
    setTurn('X');
    setBoard(Array<CellValue>(9).fill(null));
    setScores({ X: 0, O: 0, draws: 0 });
  };

  const handleCellClick = (index: number) => {
    if (isRoundOver || aiThinking) return;
    if (mode === 'ai' && turn === 'O') return;
    if (board[index] !== null) return;

    setBoard((prev) => {
      if (prev[index] !== null) return prev;
      const next = prev.slice();
      next[index] = turn;
      return next;
    });
    setTurn((prev) => (prev === 'X' ? 'O' : 'X'));
  };

  const opponentLabel = mode === 'ai' ? 'IA' : 'Jog. 2';

  let statusText: string;
  if (winResult) {
    if (mode === 'ai') {
      statusText = winResult.winner === 'X' ? 'Você venceu a rodada!' : 'A IA do Asilo venceu!';
    } else {
      statusText = `Vitória de ${winResult.winner}!`;
    }
  } else if (isDraw) {
    statusText = 'Empate aconchegante!';
  } else if (aiThinking) {
    statusText = 'IA pensando...';
  } else if (mode === 'ai') {
    statusText = turn === 'X' ? 'Sua vez (X)' : 'Vez da IA (O)';
  } else {
    statusText = `Vez de ${turn}`;
  }

  return (
    <section
      aria-label="Asilo · Jogo da Velha"
      className="w-full rounded-2xl border border-amber-200/20 bg-[#1e1713] p-3.5 sm:p-4 text-amber-50 shadow-[0_14px_34px_rgba(0,0,0,0.5)] select-none"
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-amber-200/15">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-200/20 bg-[#2a201a] text-amber-300">
            <Sparkles className="w-4 h-4 pointer-events-none" strokeWidth={1.75} />
          </span>
          <h2 className="text-sm font-semibold tracking-tight text-amber-50 truncate">
            Asilo · Jogo da Velha
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Modo de jogo"
            className="inline-flex rounded-lg border border-amber-200/20 bg-[#140f0c] p-0.5"
          >
            <button
              type="button"
              onClick={() => handleModeSwitch('ai')}
              aria-pressed={mode === 'ai'}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                mode === 'ai'
                  ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/35'
                  : 'text-amber-100/70 hover:text-amber-50 border border-transparent'
              }`}
            >
              <Bot className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
              <span>1P vs IA</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('local')}
              aria-pressed={mode === 'local'}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                mode === 'local'
                  ? 'bg-amber-300/20 text-amber-200 border border-amber-300/35'
                  : 'text-amber-100/70 hover:text-amber-50 border border-transparent'
              }`}
            >
              <Users className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
              <span>2P Local</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => startNewRound('X')}
            aria-label="Reiniciar partida"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-200/20 bg-[#2a201a] text-amber-200 hover:bg-[#362921] hover:text-amber-50 active:scale-95 transition"
          >
            <RotateCcw className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* Score Strip */}
      <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-emerald-400/20 bg-[#16110e] px-2 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-emerald-300/80 font-medium">
            {mode === 'ai' ? 'Você (X)' : 'Jog. 1 (X)'}
          </div>
          <div className="text-sm font-bold tabular-nums text-emerald-300">{scores.X}</div>
        </div>
        <div className="rounded-xl border border-amber-200/15 bg-[#16110e] px-2 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-amber-100/60 font-medium">
            Empates
          </div>
          <div className="text-sm font-bold tabular-nums text-amber-100">{scores.draws}</div>
        </div>
        <div className="rounded-xl border border-amber-300/20 bg-[#16110e] px-2 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-amber-300/80 font-medium">
            {opponentLabel} (O)
          </div>
          <div className="text-sm font-bold tabular-nums text-amber-300">{scores.O}</div>
        </div>
      </div>

      {/* Board */}
      <div className="mt-3 flex justify-center">
        <div
          role="grid"
          aria-label="Tabuleiro 3 por 3 do Jogo da Velha"
          className="grid grid-cols-3 gap-2 w-full max-w-[256px] sm:max-w-[272px] aspect-square rounded-2xl border border-amber-200/20 bg-[#140f0c] p-2.5 shadow-inner"
        >
          {board.map((cell, index) => {
            const row = Math.floor(index / 3) + 1;
            const col = (index % 3) + 1;
            const isWinCell = winResult?.line.includes(index) ?? false;
            const isDisabled = cell !== null || isRoundOver || aiThinking || (mode === 'ai' && turn === 'O');

            return (
              <button
                key={index}
                type="button"
                onClick={() => handleCellClick(index)}
                disabled={isDisabled}
                aria-label={`Linha ${row}, coluna ${col}: ${cell ?? 'vazio'}`}
                className={`flex items-center justify-center rounded-xl border transition-all duration-150 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                  isWinCell
                    ? 'border-emerald-400/60 bg-emerald-500/15 shadow-[inset_0_0_12px_rgba(52,211,153,0.2)]'
                    : cell !== null
                      ? 'border-amber-200/20 bg-[#271e18]'
                      : 'border-amber-200/15 bg-[#221a15] hover:bg-[#2d221b] hover:border-amber-300/35 active:scale-[0.97]'
                } disabled:cursor-default`}
              >
                {cell !== null ? <MarkGlyph mark={cell} isWinning={isWinCell} /> : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer Status & Next Round CTA */}
      <footer className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200/15 bg-[#16110e] px-3 py-2">
        <p
          role="status"
          aria-live="polite"
          className={`text-xs font-medium ${
            winResult
              ? 'text-emerald-300'
              : isDraw
                ? 'text-amber-300'
                : 'text-amber-100/90'
          }`}
        >
          {statusText}
        </p>

        {isRoundOver ? (
          <button
            type="button"
            onClick={() => startNewRound()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 transition"
          >
            <RotateCcw className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
            <span>Nova rodada</span>
          </button>
        ) : (
          <span className="text-[11px] text-amber-200/55 tabular-nums">
            {board.filter((c) => c !== null).length}/9 casas
          </span>
        )}
      </footer>
    </section>
  );
}
