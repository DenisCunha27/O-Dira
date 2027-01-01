import { useEffect } from 'react';
import { Gamepad2, X } from 'lucide-react';
import { AccessibleTooltip } from '../../../shared/ui';
import type { MinigameId } from '../types';
import { ChessMinigame } from './ChessMinigame';
import { DinoMinigame } from './DinoMinigame';
import { MemoryMinigame } from './MemoryMinigame';
import { MinesweeperMinigame } from './MinesweeperMinigame';
import { SnakeMinigame } from './SnakeMinigame';
import { TicTacToeMinigame } from './TicTacToeMinigame';

export interface MinigameMeta {
  id: MinigameId;
  shortLabel: string;
  title: string;
}

export const MINIGAME_REGISTRY: ReadonlyArray<MinigameMeta> = [
  { id: 'chess', shortLabel: 'Xadrez', title: 'Xadrez da Praça' },
  { id: 'tictactoe', shortLabel: 'Velha', title: 'Asilo · Jogo da Velha' },
  { id: 'memory', shortLabel: 'Memória', title: 'Memória do Vale' },
  { id: 'snake', shortLabel: 'Cobrinha', title: 'Lúcia, a Cobrinha' },
  { id: 'dino', shortLabel: 'Dino', title: 'Jurassir · Dino Run' },
  { id: 'minesweeper', shortLabel: 'Minas', title: 'Campo Minado Tático' },
];

export interface MinigameHostModalProps {
  activeGameId: MinigameId;
  onSelectGame: (id: MinigameId) => void;
  onClose: () => void;
}

export function MinigameHostModal({
  activeGameId,
  onSelectGame,
  onClose,
}: MinigameHostModalProps) {
  const currentMeta =
    MINIGAME_REGISTRY.find((g) => g.id === activeGameId) ?? MINIGAME_REGISTRY[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [onClose]);

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Minigame: ${currentMeta.title}`}
      data-testid="quime-minigame-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] max-h-[92vh] flex flex-col rounded-2xl border-2 border-amber-200/30 ring-1 ring-black/60 bg-gradient-to-b from-[#231b15] to-[#16110e] text-amber-50 shadow-[0_20px_56px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Compact Header */}
        <div className="h-11 px-3 border-b border-amber-200/15 flex items-center justify-between gap-2 shrink-0 bg-black/20">
          <div className="flex items-center gap-2 min-w-0">
            <Gamepad2 className="w-[16px] h-[16px] text-emerald-300 shrink-0" strokeWidth={1.75} />
            <span className="text-xs font-bold tracking-wide text-amber-50 truncate">
              {currentMeta.title}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <AccessibleTooltip content="Fechar minigame (Esc)" side="left">
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar minigame"
                data-testid="quime-minigame-close"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-amber-200/20 bg-white/5 hover:bg-white/10 text-amber-100 cursor-pointer shrink-0"
              >
                <X className="w-[15px] h-[15px]" strokeWidth={1.75} />
              </button>
            </AccessibleTooltip>
          </div>
        </div>

        {/* Compact Game Tabs */}
        <div className="px-2.5 py-1.5 border-b border-amber-200/10 flex items-center gap-1 overflow-x-auto shrink-0 bg-black/15">
          {MINIGAME_REGISTRY.map((g) => {
            const active = g.id === activeGameId;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onSelectGame(g.id)}
                className={`px-2.5 h-7 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-200'
                    : 'text-amber-100/65 hover:text-amber-50 hover:bg-white/5'
                }`}
              >
                {g.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Active Minigame Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3">
          {activeGameId === 'tictactoe' && <TicTacToeMinigame />}
          {activeGameId === 'memory' && <MemoryMinigame />}
          {activeGameId === 'minesweeper' && <MinesweeperMinigame />}
          {activeGameId === 'snake' && <SnakeMinigame />}
          {activeGameId === 'dino' && <DinoMinigame />}
          {activeGameId === 'chess' && <ChessMinigame />}
        </div>
      </div>
    </div>
  );
}
