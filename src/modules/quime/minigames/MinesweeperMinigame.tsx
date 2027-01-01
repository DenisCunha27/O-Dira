import { useCallback, useState, type MouseEvent } from 'react';
import { Bomb, Flag, Pickaxe, RotateCcw, ShieldAlert, Trophy } from 'lucide-react';

type DifficultyKey = '9x9' | '12x12';
type GameStatus = 'idle' | 'playing' | 'won' | 'lost';

interface DifficultyConfig {
  key: DifficultyKey;
  label: string;
  size: number;
  mines: number;
}

interface CellState {
  isMine: boolean;
  isRevealed: boolean;
  isFlagged: boolean;
  adjacentMines: number;
  exploded: boolean;
}

const DIFFICULTIES: Record<DifficultyKey, DifficultyConfig> = {
  '9x9': { key: '9x9', label: '9x9 (10)', size: 9, mines: 10 },
  '12x12': { key: '12x12', label: '12x12 (20)', size: 12, mines: 20 },
};

const NUMBER_COLOR_CLASSES: Record<number, string> = {
  1: 'text-sky-300',
  2: 'text-emerald-400',
  3: 'text-rose-400',
  4: 'text-amber-300',
  5: 'text-orange-400',
  6: 'text-teal-300',
  7: 'text-fuchsia-300',
  8: 'text-stone-300',
};

function createEmptyBoard(size: number): CellState[] {
  return Array.from({ length: size * size }, () => ({
    isMine: false,
    isRevealed: false,
    isFlagged: false,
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

  // Fallback if board were ever too small for full 3x3 safe zone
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
    if (!cell || cell.isRevealed || cell.isFlagged || cell.isMine) continue;

    cell.isRevealed = true;

    if (cell.adjacentMines === 0) {
      for (const nIdx of getNeighborIndices(current, size)) {
        if (!visited.has(nIdx) && !board[nIdx].isRevealed && !board[nIdx].isFlagged) {
          visited.add(nIdx);
          queue.push(nIdx);
        }
      }
    }
  }
}

export function MinesweeperMinigame() {
  const [difficulty, setDifficulty] = useState<DifficultyKey>('9x9');
  const config = DIFFICULTIES[difficulty];

  const [board, setBoard] = useState<CellState[]>(() => createEmptyBoard(config.size));
  const [status, setStatus] = useState<GameStatus>('idle');
  const [flagMode, setFlagMode] = useState(false);

  const flagCount = board.reduce((acc, cell) => acc + (cell.isFlagged ? 1 : 0), 0);
  const remainingMines = config.mines - flagCount;
  const revealedSafeCount = board.reduce(
    (acc, cell) => acc + (cell.isRevealed && !cell.isMine ? 1 : 0),
    0,
  );
  const totalSafeCells = config.size * config.size - config.mines;

  const resetGame = useCallback((nextDiff?: DifficultyKey) => {
    const targetDiff = nextDiff ?? difficulty;
    const targetConfig = DIFFICULTIES[targetDiff];
    setDifficulty(targetDiff);
    setBoard(createEmptyBoard(targetConfig.size));
    setStatus('idle');
    setFlagMode(false);
  }, [difficulty]);

  const toggleFlagAt = (index: number) => {
    if (status === 'won' || status === 'lost') return;
    setBoard((prev) => {
      const target = prev[index];
      if (!target || target.isRevealed) return prev;
      const next = prev.map((cell) => ({ ...cell }));
      next[index].isFlagged = !next[index].isFlagged;
      return next;
    });
  };

  const revealAt = (index: number) => {
    if (status === 'won' || status === 'lost') return;

    const currentCell = board[index];
    if (!currentCell || currentCell.isRevealed || currentCell.isFlagged) return;

    // Generate mines only on first reveal so first click is guaranteed safe
    const workingBoard =
      status === 'idle'
        ? populateMinesSafely(board, config.size, config.mines, index)
        : board.map((cell) => ({ ...cell }));

    const target = workingBoard[index];
    if (!target) return;

    if (target.isMine) {
      target.exploded = true;
      for (const cell of workingBoard) {
        if (cell.isMine) cell.isRevealed = true;
      }
      setBoard(workingBoard);
      setStatus('lost');
      return;
    }

    floodReveal(workingBoard, index, config.size);

    const nextSafeRevealed = workingBoard.reduce(
      (acc, cell) => acc + (cell.isRevealed && !cell.isMine ? 1 : 0),
      0,
    );

    if (nextSafeRevealed >= totalSafeCells) {
      for (const cell of workingBoard) {
        if (cell.isMine) cell.isFlagged = true;
      }
      setBoard(workingBoard);
      setStatus('won');
      return;
    }

    setBoard(workingBoard);
    setStatus('playing');
  };

  const handleCellClick = (index: number) => {
    if (flagMode) {
      toggleFlagAt(index);
      return;
    }
    revealAt(index);
  };

  const handleContextMenu = (e: MouseEvent<HTMLButtonElement>, index: number) => {
    e.preventDefault();
    toggleFlagAt(index);
  };

  const gridColsClass = config.size === 9 ? 'grid-cols-9' : 'grid-cols-12';
  const cellTextClass = config.size === 9 ? 'text-xs sm:text-sm' : 'text-[10px] sm:text-xs';
  const iconSizeClass = config.size === 9 ? 'w-3.5 h-3.5' : 'w-3 h-3';

  return (
    <section
      aria-label="Campo Minado Tático"
      className="w-full rounded-2xl border border-amber-200/20 bg-[#1e1713] p-3 sm:p-4 text-amber-50 shadow-[0_14px_34px_rgba(0,0,0,0.5)] select-none"
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-amber-200/15">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-200/20 bg-[#2a201a] text-amber-300">
            <Bomb className="w-4 h-4 pointer-events-none" strokeWidth={1.75} />
          </span>
          <h2 className="text-sm font-semibold tracking-tight text-amber-50 truncate">
            Campo Minado Tático
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Tamanho do tabuleiro"
            className="inline-flex rounded-lg border border-amber-200/20 bg-[#140f0c] p-0.5"
          >
            {(['9x9', '12x12'] as const).map((key) => {
              const active = difficulty === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => resetGame(key)}
                  aria-pressed={active}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium tabular-nums transition-colors ${
                    active
                      ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/35'
                      : 'text-amber-100/70 hover:text-amber-50 border border-transparent'
                  }`}
                >
                  {DIFFICULTIES[key].label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => resetGame()}
            aria-label="Reiniciar campo minado"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-200/20 bg-[#2a201a] text-amber-200 hover:bg-[#362921] hover:text-amber-50 active:scale-95 transition"
          >
            <RotateCcw className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* HUD Strip */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/15 bg-[#16110e] px-2.5 py-1.5">
            <Bomb className="w-3.5 h-3.5 text-amber-300 pointer-events-none" strokeWidth={1.75} />
            <span className="text-xs font-bold tabular-nums text-amber-100">{remainingMines}</span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/15 bg-[#16110e] px-2.5 py-1.5">
            <Pickaxe className="w-3.5 h-3.5 text-emerald-400 pointer-events-none" strokeWidth={1.75} />
            <span className="text-xs font-bold tabular-nums text-emerald-300">
              {revealedSafeCount}/{totalSafeCells}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setFlagMode((prev) => !prev)}
          aria-pressed={flagMode}
          aria-label={flagMode ? 'Modo Bandeira ativado (toque para escavar)' : 'Ativar Modo Bandeira'}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
            flagMode
              ? 'border-amber-300/60 bg-amber-300/20 text-amber-200 shadow-[0_0_12px_rgba(252,211,77,0.18)]'
              : 'border-amber-200/20 bg-[#2a201a] text-amber-100/80 hover:bg-[#352821] hover:text-amber-50'
          }`}
        >
          <Flag className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          <span>Modo Bandeira</span>
        </button>
      </div>

      {/* Grid */}
      <div className="mt-2.5 flex justify-center">
        <div
          role="grid"
          aria-label={`Tabuleiro ${config.size} por ${config.size} de Campo Minado`}
          className={`grid ${gridColsClass} gap-[3px] w-full max-w-[336px] sm:max-w-[356px] aspect-square rounded-2xl border border-amber-200/20 bg-[#140f0c] p-2 shadow-inner`}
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
            } else if (cell.isFlagged) {
              cellAria += 'bandeira';
            } else {
              cellAria += 'oculto';
            }

            const numColor = NUMBER_COLOR_CLASSES[cell.adjacentMines] ?? 'text-amber-50';

            return (
              <button
                key={index}
                type="button"
                onClick={() => handleCellClick(index)}
                onContextMenu={(e) => handleContextMenu(e, index)}
                disabled={isFinished || (cell.isRevealed && !cell.isMine)}
                aria-label={cellAria}
                className={`flex items-center justify-center rounded-[5px] border font-bold leading-none tabular-nums transition-colors duration-100 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${cellTextClass} ${
                  cell.exploded
                    ? 'border-rose-400/70 bg-rose-500/35 text-rose-200'
                    : cell.isRevealed && cell.isMine
                      ? 'border-amber-200/20 bg-[#2a1d19] text-rose-300'
                      : cell.isRevealed
                        ? 'border-amber-200/10 bg-[#19130f]'
                        : cell.isFlagged
                          ? 'border-amber-300/45 bg-[#33261d] text-amber-300'
                          : 'border-amber-200/20 bg-[#2b211a] hover:bg-[#382b22] active:scale-95'
                } disabled:cursor-default`}
              >
                {cell.isRevealed ? (
                  cell.isMine ? (
                    <Bomb className={`${iconSizeClass} pointer-events-none`} strokeWidth={1.75} />
                  ) : cell.adjacentMines > 0 ? (
                    <span className={numColor}>{cell.adjacentMines}</span>
                  ) : null
                ) : cell.isFlagged ? (
                  <Flag className={`${iconSizeClass} pointer-events-none`} strokeWidth={1.75} />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer Status */}
      <footer className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-200/15 bg-[#16110e] px-3 py-2">
        <p
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
            status === 'won'
              ? 'text-emerald-300'
              : status === 'lost'
                ? 'text-rose-300'
                : 'text-amber-100/80'
          }`}
        >
          {status === 'won' ? (
            <>
              <Trophy className="w-3.5 h-3.5 text-emerald-400 pointer-events-none" strokeWidth={1.75} />
              <span>Campo limpo com maestria!</span>
            </>
          ) : status === 'lost' ? (
            <>
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400 pointer-events-none" strokeWidth={1.75} />
              <span>Mina acionada! Tente de novo.</span>
            </>
          ) : (
            <span>1º clique seguro · Clique direito ou Modo Bandeira para marcar</span>
          )}
        </p>

        {status === 'won' || status === 'lost' ? (
          <button
            type="button"
            onClick={() => resetGame()}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 transition"
          >
            Novo jogo
          </button>
        ) : null}
      </footer>
    </section>
  );
}
