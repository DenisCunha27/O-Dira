import { useEffect } from 'react';
import type { User } from 'firebase/auth';
import { X } from 'lucide-react';
import { PixelIconButton, PixelMinigameIcon } from '../components/PixelUi';
import type { MinigameId } from '../types';
import { ChessMinigame } from './ChessMinigame';
import { DinoMinigame } from './DinoMinigame';
import { MemoryMinigame } from './MemoryMinigame';
import { MinesweeperMinigame } from './MinesweeperMinigame';
import { MinigameStationBar } from './MinigameStationBar';
import { SnakeMinigame } from './SnakeMinigame';
import { TicTacToeMinigame } from './TicTacToeMinigame';
import { MinigameStationProvider } from './useMinigameStationSession';

export interface MinigameMeta {
  id: MinigameId;
  shortLabel: string;
  title: string;
}

export const MINIGAME_REGISTRY: ReadonlyArray<MinigameMeta> = [
  { id: 'chess', shortLabel: 'Xadrez', title: 'Xadrez da Vila' },
  { id: 'tictactoe', shortLabel: 'Velha', title: 'Asilo · Jogo da Velha' },
  { id: 'memory', shortLabel: 'Memória', title: 'Memória do Vale' },
  { id: 'snake', shortLabel: 'Cobra', title: 'Lúcia, a Cobrinha' },
  { id: 'dino', shortLabel: 'Dino', title: 'Jurassir · Dino Run' },
  { id: 'minesweeper', shortLabel: 'Minas', title: 'Campo Minado Tático' },
];

export interface MinigameHostModalProps {
  activeGameId: MinigameId;
  mapId?: string;
  stationId?: string;
  stationLabel?: string;
  authUser?: User | null;
  playerDisplayName?: string;
  onClose: () => void;
}

export function MinigameHostModal({
  activeGameId,
  mapId = 'vila-quime-pracinha',
  stationId = activeGameId,
  authUser = null,
  playerDisplayName = 'Viajante',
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
    <MinigameStationProvider
      gameId={activeGameId}
      mapId={mapId}
      stationId={stationId}
      authUser={authUser}
      playerDisplayName={playerDisplayName}
    >
      <div
        className="quime-pixel-root absolute inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/75"
        role="dialog"
        aria-modal="true"
        aria-label={`Minigame: ${currentMeta.title}`}
        data-testid="quime-minigame-modal"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-[560px] max-h-[94vh] flex flex-col quime-pixel-panel text-amber-50 overflow-hidden">
          {/* Arcade Cabinet Top Marquee (bound strictly to the physical station!) */}
          <div className="h-11 px-3 border-b-2 border-[#090705] bg-[#120d0a] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <PixelMinigameIcon gameId={activeGameId} className="w-5 h-5 shrink-0" />
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-amber-200 truncate">
                {currentMeta.title}
              </span>
            </div>

            <PixelIconButton
              label="Fechar minigame (Esc)"
              size="sm"
              tooltipSide="left"
              onClick={onClose}
              data-testid="quime-minigame-close"
            >
              <X className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </PixelIconButton>
          </div>

          {/* Physical Station Multiplayer Bar (Local <-> Mesa Online + Seated Players + Spectator) */}
          <MinigameStationBar />

          {/* Active Arcade/Tabletop Game */}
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
    </MinigameStationProvider>
  );
}
