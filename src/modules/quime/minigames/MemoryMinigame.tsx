import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, RotateCcw, Sparkles } from 'lucide-react';

type SymbolId =
  | 'apple'
  | 'flower'
  | 'gem'
  | 'leaf'
  | 'star'
  | 'moon'
  | 'mushroom'
  | 'teacup';

interface CardItem {
  uid: number;
  symbolId: SymbolId;
  label: string;
  matched: boolean;
}

interface SymbolMeta {
  id: SymbolId;
  label: string;
}

const SYMBOLS: readonly SymbolMeta[] = [
  { id: 'apple', label: 'Maçã' },
  { id: 'flower', label: 'Flor' },
  { id: 'gem', label: 'Gema' },
  { id: 'leaf', label: 'Folha' },
  { id: 'star', label: 'Estrela' },
  { id: 'moon', label: 'Lua' },
  { id: 'mushroom', label: 'Cogumelo' },
  { id: 'teacup', label: 'Xícara de Chá' },
];

const BEST_SCORE_STORAGE_KEY = 'quime.memory.bestMoves.v1';

function readBestMoves(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeBestMoves(moves: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(moves));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function createShuffledDeck(): CardItem[] {
  const deck: CardItem[] = [];
  let uid = 0;
  for (const sym of SYMBOLS) {
    deck.push({ uid: uid++, symbolId: sym.id, label: sym.label, matched: false });
    deck.push({ uid: uid++, symbolId: sym.id, label: sym.label, matched: false });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function PixelIcon({ symbolId }: { symbolId: SymbolId }) {
  switch (symbolId) {
    case 'apple':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-8 h-8 sm:w-9 sm:h-9 pointer-events-none" aria-hidden="true">
          <rect x="7" y="2" width="2" height="2" fill="#92400e" />
          <rect x="9" y="2" width="3" height="2" fill="#34d399" />
          <rect x="4" y="4" width="3" height="1" fill="#ef4444" />
          <rect x="9" y="4" width="3" height="1" fill="#ef4444" />
          <rect x="3" y="5" width="10" height="6" fill="#dc2626" />
          <rect x="4" y="6" width="2" height="2" fill="#fca5a5" />
          <rect x="4" y="11" width="8" height="2" fill="#b91c1c" />
          <rect x="5" y="13" width="2" height="1" fill="#991b1b" />
          <rect x="9" y="13" width="2" height="1" fill="#991b1b" />
        </svg>
      );
    case 'flower':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-8 h-8 sm:w-9 sm:h-9 pointer-events-none" aria-hidden="true">
          <rect x="6" y="2" width="4" height="2" fill="#f472b6" />
          <rect x="3" y="4" width="3" height="4" fill="#f472b6" />
          <rect x="10" y="4" width="3" height="4" fill="#f472b6" />
          <rect x="6" y="8" width="4" height="2" fill="#f472b6" />
          <rect x="6" y="4" width="4" height="4" fill="#fde047" />
          <rect x="7" y="5" width="2" height="2" fill="#f59e0b" />
          <rect x="7" y="10" width="2" height="5" fill="#34d399" />
          <rect x="5" y="11" width="2" height="2" fill="#10b981" />
          <rect x="9" y="12" width="2" height="2" fill="#10b981" />
        </svg>
      );
    case 'gem':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-8 h-8 sm:w-9 sm:h-9 pointer-events-none" aria-hidden="true">
          <rect x="5" y="3" width="6" height="2" fill="#6ee7b7" />
          <rect x="3" y="5" width="10" height="3" fill="#34d399" />
          <rect x="5" y="5" width="2" height="2" fill="#d1fae5" />
          <rect x="4" y="8" width="8" height="2" fill="#10b981" />
          <rect x="5" y="10" width="6" height="2" fill="#059669" />
          <rect x="7" y="12" width="2" height="2" fill="#047857" />
        </svg>
      );
    case 'leaf':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-8 h-8 sm:w-9 sm:h-9 pointer-events-none" aria-hidden="true">
          <rect x="9" y="2" width="4" height="2" fill="#34d399" />
          <rect x="6" y="4" width="7" height="3" fill="#10b981" />
          <rect x="4" y="6" width="8" height="4" fill="#34d399" />
          <rect x="4" y="10" width="6" height="2" fill="#059669" />
          <rect x="7" y="6" width="2" height="2" fill="#a7f3d0" />
          <rect x="5" y="8" width="2" height="2" fill="#a7f3d0" />
          <rect x="2" y="12" width="3" height="2" fill="#78350f" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-8 h-8 sm:w-9 sm:h-9 pointer-events-none" aria-hidden="true">
          <rect x="7" y="2" width="2" height="3" fill="#fde047" />
          <rect x="2" y="5" width="12" height="2" fill="#facc15" />
          <rect x="4" y="7" width="8" height="3" fill="#fde047" />
          <rect x="6" y="6" width="4" height="2" fill="#fef9c3" />
          <rect x="4" y="10" width="3" height="3" fill="#eab308" />
          <rect x="9" y="10" width="3" height="3" fill="#eab308" />
          <rect x="3" y="13" width="2" height="1" fill="#ca8a04" />
          <rect x="11" y="13" width="2" height="1" fill="#ca8a04" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-8 h-8 sm:w-9 sm:h-9 pointer-events-none" aria-hidden="true">
          <rect x="6" y="2" width="5" height="2" fill="#fde68a" />
          <rect x="4" y="4" width="4" height="2" fill="#fcd34d" />
          <rect x="3" y="6" width="4" height="4" fill="#fcd34d" />
          <rect x="4" y="10" width="4" height="2" fill="#fbbf24" />
          <rect x="6" y="12" width="5" height="2" fill="#f59e0b" />
          <rect x="10" y="11" width="2" height="2" fill="#f59e0b" />
          <rect x="11" y="4" width="1" height="1" fill="#fef3c7" />
          <rect x="12" y="7" width="1" height="1" fill="#fef3c7" />
        </svg>
      );
    case 'mushroom':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-8 h-8 sm:w-9 sm:h-9 pointer-events-none" aria-hidden="true">
          <rect x="5" y="2" width="6" height="2" fill="#ef4444" />
          <rect x="3" y="4" width="10" height="4" fill="#dc2626" />
          <rect x="4" y="4" width="2" height="2" fill="#fef2f2" />
          <rect x="9" y="5" width="2" height="2" fill="#fef2f2" />
          <rect x="6" y="3" width="2" height="1" fill="#fef2f2" />
          <rect x="5" y="8" width="6" height="2" fill="#fde68a" />
          <rect x="6" y="10" width="4" height="4" fill="#fef3c7" />
        </svg>
      );
    case 'teacup':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-8 h-8 sm:w-9 sm:h-9 pointer-events-none" aria-hidden="true">
          <rect x="5" y="2" width="1" height="2" fill="#d6d3d1" />
          <rect x="8" y="1" width="1" height="3" fill="#d6d3d1" />
          <rect x="3" y="5" width="8" height="2" fill="#f5f5f4" />
          <rect x="4" y="6" width="6" height="1" fill="#34d399" />
          <rect x="3" y="7" width="8" height="4" fill="#e7e5e4" />
          <rect x="11" y="6" width="2" height="4" fill="#d6d3d1" />
          <rect x="4" y="11" width="6" height="2" fill="#a8a29e" />
          <rect x="2" y="13" width="10" height="1" fill="#d6d3d1" />
        </svg>
      );
  }
}

export function MemoryMinigame() {
  const [cards, setCards] = useState<CardItem[]>(() => createShuffledDeck());
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [bestMoves, setBestMoves] = useState<number | null>(() => readBestMoves());
  const [isChecking, setIsChecking] = useState(false);

  const mismatchTimerRef = useRef<number | null>(null);
  const recordedWinRef = useRef(false);

  const matchedPairs = cards.reduce((acc, c) => acc + (c.matched ? 1 : 0), 0) / 2;
  const totalPairs = SYMBOLS.length;
  const isVictory = matchedPairs === totalPairs;

  const clearMismatchTimer = useCallback(() => {
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearMismatchTimer();
  }, [clearMismatchTimer]);

  useEffect(() => {
    if (!isVictory || recordedWinRef.current) return;
    recordedWinRef.current = true;
    setBestMoves((prev) => {
      if (prev === null || moves < prev) {
        writeBestMoves(moves);
        return moves;
      }
      return prev;
    });
  }, [isVictory, moves]);

  const handleRestart = useCallback(() => {
    clearMismatchTimer();
    recordedWinRef.current = false;
    setIsChecking(false);
    setFlippedIndices([]);
    setMoves(0);
    setCards(createShuffledDeck());
  }, [clearMismatchTimer]);

  const handleCardClick = (index: number) => {
    if (isChecking || isVictory) return;
    if (cards[index]?.matched) return;
    if (flippedIndices.includes(index)) return;

    const nextFlipped = [...flippedIndices, index];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length < 2) return;

    const [firstIdx, secondIdx] = nextFlipped;
    setMoves((m) => m + 1);

    const firstCard = cards[firstIdx];
    const secondCard = cards[secondIdx];

    if (firstCard && secondCard && firstCard.symbolId === secondCard.symbolId) {
      setCards((prev) =>
        prev.map((card, i) =>
          i === firstIdx || i === secondIdx ? { ...card, matched: true } : card,
        ),
      );
      setFlippedIndices([]);
      return;
    }

    setIsChecking(true);
    clearMismatchTimer();
    mismatchTimerRef.current = window.setTimeout(() => {
      mismatchTimerRef.current = null;
      setFlippedIndices([]);
      setIsChecking(false);
    }, 680);
  };

  return (
    <section
      aria-label="Memória do Vale"
      className="w-full rounded-2xl border border-amber-200/20 bg-[#1e1713] p-3.5 sm:p-4 text-amber-50 shadow-[0_14px_34px_rgba(0,0,0,0.5)] select-none"
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pb-2.5 border-b border-amber-200/15">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-200/20 bg-[#2a201a] text-emerald-400">
            <Sparkles className="w-4 h-4 pointer-events-none" strokeWidth={1.75} />
          </span>
          <h2 className="text-sm font-semibold tracking-tight text-amber-50 truncate">
            Memória do Vale
          </h2>
        </div>

        <button
          type="button"
          onClick={handleRestart}
          aria-label="Reiniciar jogo da memória"
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200/20 bg-[#2a201a] px-2.5 py-1 text-xs font-medium text-amber-200 hover:bg-[#362921] hover:text-amber-50 active:scale-95 transition"
        >
          <RotateCcw className="w-3.5 h-3.5 pointer-events-none" strokeWidth={1.75} />
          <span>Reiniciar</span>
        </button>
      </header>

      {/* Metrics Strip */}
      <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-amber-200/15 bg-[#16110e] px-2 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-amber-100/60 font-medium">
            Pares
          </div>
          <div className="text-sm font-bold tabular-nums text-emerald-300">
            {matchedPairs}/{totalPairs}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200/15 bg-[#16110e] px-2 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-amber-100/60 font-medium">
            Jogadas
          </div>
          <div className="text-sm font-bold tabular-nums text-amber-50">{moves}</div>
        </div>
        <div className="rounded-xl border border-amber-300/20 bg-[#16110e] px-2 py-1.5">
          <div className="flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-amber-300/80 font-medium">
            <Award className="w-3 h-3 pointer-events-none" strokeWidth={1.75} />
            <span>Recorde</span>
          </div>
          <div className="text-sm font-bold tabular-nums text-amber-300">
            {bestMoves !== null ? bestMoves : '—'}
          </div>
        </div>
      </div>

      {/* 4x4 Grid */}
      <div className="mt-3 flex justify-center">
        <div
          role="grid"
          aria-label="Tabuleiro 4 por 4 da Memória do Vale"
          className="grid grid-cols-4 gap-2 w-full max-w-[292px] sm:max-w-[312px] aspect-square rounded-2xl border border-amber-200/20 bg-[#140f0c] p-2.5 shadow-inner"
        >
          {cards.map((card, index) => {
            const isFlipped = card.matched || flippedIndices.includes(index);

            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleCardClick(index)}
                disabled={isFlipped || isChecking}
                aria-label={
                  isFlipped
                    ? `Carta ${index + 1}: ${card.label}${card.matched ? ' (combinada)' : ''}`
                    : `Carta ${index + 1} virada para baixo`
                }
                aria-pressed={isFlipped}
                className={`relative flex items-center justify-center rounded-xl border transition-all duration-150 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 ${
                  card.matched
                    ? 'border-emerald-400/55 bg-emerald-500/15 shadow-[inset_0_0_10px_rgba(52,211,153,0.18)]'
                    : isFlipped
                      ? 'border-amber-300/60 bg-[#2c221b]'
                      : 'border-amber-200/20 bg-[#251c16] hover:bg-[#31251d] hover:border-amber-300/40 active:scale-95'
                } disabled:cursor-default`}
              >
                {isFlipped ? (
                  <PixelIcon symbolId={card.symbolId} />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 items-center justify-center rounded-md border border-amber-200/15 bg-[#1b1410]"
                  >
                    <span className="h-2 w-2 rotate-45 rounded-[1px] bg-amber-300/45" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer Status */}
      <footer className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200/15 bg-[#16110e] px-3 py-2">
        <p
          role="status"
          aria-live="polite"
          className={`text-xs font-medium ${isVictory ? 'text-emerald-300' : 'text-amber-100/85'}`}
        >
          {isVictory
            ? `Vale completo em ${moves} jogadas!`
            : 'Encontre todos os 8 pares do vale.'}
        </p>
        {isVictory ? (
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 transition"
          >
            Jogar de novo
          </button>
        ) : null}
      </footer>
    </section>
  );
}
