import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Clock,
  Flame,
  Heart,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import { AccessibleTooltip } from '../../../shared/ui';
import {
  advanceMultiSeatTurn,
  PLAYER_SEAT_PALETTE,
  scaleCoopRpgBossAndHeroHp,
} from './minigameMultiplayerService';
import { useMinigameStationContext } from './useMinigameStationSession';
import '../quime.css';

type PresetId = '4x3' | '4x4' | '6x4';
type GameMode = 'livre' | 'relogio' | 'rpg';
type RpgCardEffect = 'attack' | 'heal' | 'shield';

type SymbolId =
  | 'potion'
  | 'shield'
  | 'sword'
  | 'gem'
  | 'star'
  | 'apple'
  | 'flower'
  | 'leaf'
  | 'moon'
  | 'mushroom'
  | 'teacup'
  | 'crown';

interface MemoryPreset {
  id: PresetId;
  label: string;
  pairs: number;
  colsClass: string;
  timeLimitSec: number;
}

interface SymbolMeta {
  id: SymbolId;
  label: string;
}

interface CardItem {
  uid: number;
  symbolId: SymbolId;
  label: string;
  matched: boolean;
  matchedBySeat?: number;
  rpgEffect: RpgCardEffect;
}

interface MemoryOnlineState {
  presetId: PresetId;
  mode: GameMode;
  cards: CardItem[];
  flippedIndices: number[];
  isChecking: boolean;
  moves: number;
  combo: number;
  maxCombo: number;
  score: number;
  elapsedSec: number;
  timeLeft: number;
  timeUp: boolean;
  activeTurnSeat: number;
  pairsBySeat: Record<number, number>;
  pointsBySeat: Record<number, number>;
  bossIdx: number;
  bossHp: number;
  bossMaxHp: number;
  heroHp: number;
  heroMaxHp: number;
  heroShield: number;
  battleLog: string;
}

interface RpgBoss {
  id: 'dragon' | 'lich' | 'kraken';
  name: string;
  element: string;
  maxHp: number;
  atk: number;
  accentColor: string;
}

type BestMovesByPreset = Partial<Record<PresetId, number>>;

const MEMORY_PRESETS: ReadonlyArray<MemoryPreset> = [
  { id: '4x3', label: '4×3', pairs: 6, colsClass: 'grid-cols-4', timeLimitSec: 45 },
  { id: '4x4', label: '4×4', pairs: 8, colsClass: 'grid-cols-4', timeLimitSec: 75 },
  { id: '6x4', label: '6×4', pairs: 12, colsClass: 'grid-cols-6', timeLimitSec: 120 },
];

const SYMBOLS: ReadonlyArray<SymbolMeta> = [
  { id: 'potion', label: 'Poção' },
  { id: 'shield', label: 'Escudo' },
  { id: 'sword', label: 'Espada' },
  { id: 'gem', label: 'Gema' },
  { id: 'star', label: 'Estrela' },
  { id: 'apple', label: 'Maçã' },
  { id: 'flower', label: 'Flor' },
  { id: 'leaf', label: 'Folha' },
  { id: 'moon', label: 'Lua' },
  { id: 'mushroom', label: 'Cogumelo' },
  { id: 'teacup', label: 'Chá' },
  { id: 'crown', label: 'Coroa' },
];

const RPG_BOSSES: ReadonlyArray<RpgBoss> = [
  {
    id: 'dragon',
    name: 'Dragão de Obsidiana',
    element: 'Fogo',
    maxHp: 120,
    atk: 14,
    accentColor: '#fb923c',
  },
  {
    id: 'lich',
    name: 'Lich das Runas',
    element: 'Arcano',
    maxHp: 150,
    atk: 16,
    accentColor: '#c084fc',
  },
  {
    id: 'kraken',
    name: 'Kraken Abissal',
    element: 'Água',
    maxHp: 180,
    atk: 18,
    accentColor: '#38bdf8',
  },
];

const BEST_STORAGE_KEY = 'quime.memory.bestByPreset.v1';
const LEGACY_BEST_KEY = 'quime.memory.bestMoves.v1';

function readBestMovesMap(): BestMovesByPreset {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        const out: BestMovesByPreset = {};
        for (const key of ['4x3', '4x4', '6x4'] as const) {
          const val = record[key];
          if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
            out[key] = val;
          }
        }
        return out;
      }
    }
    const legacyRaw = window.localStorage.getItem(LEGACY_BEST_KEY);
    if (legacyRaw) {
      const legacyParsed = Number.parseInt(legacyRaw, 10);
      if (Number.isFinite(legacyParsed) && legacyParsed > 0) {
        return { '4x4': legacyParsed };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

function writeBestMovesMap(map: BestMovesByPreset): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function resolveRpgEffect(symbolIndex: number): RpgCardEffect {
  if (symbolIndex === 0 || symbolIndex === 8) return 'heal';
  if (symbolIndex === 1 || symbolIndex === 9) return 'shield';
  return 'attack';
}

function createShuffledDeck(pairs: number, startUid = 0): CardItem[] {
  const chosen = SYMBOLS.slice(0, pairs);
  const deck: CardItem[] = [];
  let uid = startUid;

  chosen.forEach((sym, idx) => {
    const rpgEffect = resolveRpgEffect(idx);
    deck.push({ uid: uid++, symbolId: sym.id, label: sym.label, matched: false, rpgEffect });
    deck.push({ uid: uid++, symbolId: sym.id, label: sym.label, matched: false, rpgEffect });
  });

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function PixelIcon({ symbolId, compact }: { symbolId: SymbolId; compact: boolean }) {
  const sizeClass = compact ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7 sm:w-8 sm:h-8';
  switch (symbolId) {
    case 'potion':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
          <rect x="6" y="1" width="4" height="2" fill="#d97706" />
          <rect x="5" y="3" width="6" height="2" fill="#cbd5e1" />
          <rect x="6" y="5" width="4" height="2" fill="#e2e8f0" />
          <rect x="3" y="7" width="10" height="6" fill="#10b981" />
          <rect x="4" y="8" width="8" height="4" fill="#34d399" />
          <rect x="5" y="8" width="2" height="2" fill="#a7f3d0" />
          <rect x="4" y="13" width="8" height="2" fill="#059669" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
          <rect x="3" y="2" width="10" height="2" fill="#bae6fd" />
          <rect x="2" y="4" width="12" height="5" fill="#38bdf8" />
          <rect x="4" y="4" width="8" height="5" fill="#0284c7" />
          <rect x="7" y="4" width="2" height="8" fill="#e0f2fe" />
          <rect x="5" y="6" width="6" height="2" fill="#e0f2fe" />
          <rect x="4" y="9" width="8" height="3" fill="#0369a1" />
          <rect x="6" y="12" width="4" height="2" fill="#075985" />
          <rect x="7" y="14" width="2" height="1" fill="#0c4a6e" />
        </svg>
      );
    case 'sword':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
          <rect x="12" y="2" width="2" height="2" fill="#f8fafc" />
          <rect x="10" y="4" width="2" height="2" fill="#e2e8f0" />
          <rect x="8" y="6" width="2" height="2" fill="#cbd5e1" />
          <rect x="6" y="8" width="2" height="2" fill="#94a3b8" />
          <rect x="3" y="7" width="2" height="2" fill="#fbbf24" />
          <rect x="7" y="11" width="2" height="2" fill="#fbbf24" />
          <rect x="4" y="9" width="3" height="3" fill="#f59e0b" />
          <rect x="2" y="12" width="2" height="2" fill="#78350f" />
        </svg>
      );
    case 'apple':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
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
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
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
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
          <rect x="5" y="3" width="6" height="2" fill="#a5f3fc" />
          <rect x="3" y="5" width="10" height="3" fill="#22d3ee" />
          <rect x="5" y="5" width="2" height="2" fill="#ecfeff" />
          <rect x="4" y="8" width="8" height="2" fill="#06b6d4" />
          <rect x="5" y="10" width="6" height="2" fill="#0891b2" />
          <rect x="7" y="12" width="2" height="2" fill="#0e7490" />
        </svg>
      );
    case 'leaf':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
          <rect x="9" y="2" width="4" height="2" fill="#4ade80" />
          <rect x="6" y="4" width="7" height="3" fill="#22c55e" />
          <rect x="4" y="6" width="8" height="4" fill="#4ade80" />
          <rect x="4" y="10" width="6" height="2" fill="#16a34a" />
          <rect x="7" y="6" width="2" height="2" fill="#bbf7d0" />
          <rect x="5" y="8" width="2" height="2" fill="#bbf7d0" />
          <rect x="2" y="12" width="3" height="2" fill="#78350f" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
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
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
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
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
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
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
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
    case 'crown':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`${sizeClass} pointer-events-none`} aria-hidden="true">
          <rect x="2" y="4" width="2" height="2" fill="#fde047" />
          <rect x="7" y="3" width="2" height="3" fill="#fde047" />
          <rect x="12" y="4" width="2" height="2" fill="#fde047" />
          <rect x="2" y="6" width="12" height="4" fill="#facc15" />
          <rect x="4" y="7" width="2" height="2" fill="#ef4444" />
          <rect x="7" y="7" width="2" height="2" fill="#38bdf8" />
          <rect x="10" y="7" width="2" height="2" fill="#ef4444" />
          <rect x="2" y="10" width="12" height="3" fill="#d97706" />
          <rect x="3" y="11" width="10" height="1" fill="#fef08a" />
        </svg>
      );
  }
}

function PixelCardCrest() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-5 h-5 sm:w-6 sm:h-6 pointer-events-none"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="2" height="2" fill="#6b5039" />
      <rect x="12" y="2" width="2" height="2" fill="#6b5039" />
      <rect x="2" y="12" width="2" height="2" fill="#6b5039" />
      <rect x="12" y="12" width="2" height="2" fill="#6b5039" />
      <rect x="7" y="4" width="2" height="1" fill="#fbbf24" />
      <rect x="6" y="5" width="4" height="2" fill="#f59e0b" />
      <rect x="5" y="7" width="6" height="2" fill="#fbbf24" />
      <rect x="6" y="9" width="4" height="2" fill="#f59e0b" />
      <rect x="7" y="11" width="2" height="1" fill="#d97706" />
      <rect x="7" y="7" width="2" height="2" fill="#fef3c7" />
    </svg>
  );
}

function PixelBossSprite({ bossId, hit }: { bossId: RpgBoss['id']; hit: boolean }) {
  const animCls = hit ? 'scale-110 brightness-150 -translate-y-0.5' : '';
  if (bossId === 'dragon') {
    return (
      <svg
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        className={`w-10 h-10 pointer-events-none transition-transform duration-150 ${animCls}`}
        aria-hidden="true"
      >
        {/* Horns */}
        <rect x="3" y="1" width="2" height="3" fill="#fbbf24" />
        <rect x="11" y="1" width="2" height="3" fill="#fbbf24" />
        {/* Head */}
        <rect x="4" y="3" width="8" height="6" fill="#334155" />
        <rect x="3" y="5" width="10" height="4" fill="#1e293b" />
        {/* Glowing fire eyes */}
        <rect x="5" y="5" width="2" height="2" fill="#fb923c" />
        <rect x="9" y="5" width="2" height="2" fill="#fb923c" />
        <rect x="6" y="5" width="1" height="1" fill="#fef08a" />
        <rect x="10" y="5" width="1" height="1" fill="#fef08a" />
        {/* Wings & Body */}
        <rect x="1" y="8" width="3" height="5" fill="#7c2d12" />
        <rect x="12" y="8" width="3" height="5" fill="#7c2d12" />
        <rect x="4" y="9" width="8" height="5" fill="#0f172a" />
        <rect x="6" y="10" width="4" height="4" fill="#ea580c" />
        {/* Fangs */}
        <rect x="5" y="9" width="1" height="1" fill="#f8fafc" />
        <rect x="10" y="9" width="1" height="1" fill="#f8fafc" />
      </svg>
    );
  }

  if (bossId === 'lich') {
    return (
      <svg
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        className={`w-10 h-10 pointer-events-none transition-transform duration-150 ${animCls}`}
        aria-hidden="true"
      >
        {/* Rune Crown */}
        <rect x="5" y="1" width="6" height="2" fill="#c084fc" />
        <rect x="7" y="0" width="2" height="2" fill="#e9d5ff" />
        {/* Hood & Skull */}
        <rect x="4" y="3" width="8" height="6" fill="#3b0764" />
        <rect x="5" y="4" width="6" height="5" fill="#e2e8f0" />
        <rect x="6" y="5" width="1" height="2" fill="#a855f7" />
        <rect x="9" y="5" width="1" height="2" fill="#a855f7" />
        <rect x="7" y="8" width="2" height="1" fill="#64748b" />
        {/* Robe & Staff Orb */}
        <rect x="3" y="9" width="10" height="6" fill="#581c87" />
        <rect x="6" y="10" width="4" height="5" fill="#7e22ce" />
        <rect x="1" y="6" width="2" height="8" fill="#78350f" />
        <rect x="1" y="4" width="2" height="2" fill="#38bdf8" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`w-10 h-10 pointer-events-none transition-transform duration-150 ${animCls}`}
      aria-hidden="true"
    >
      {/* Kraken Dome */}
      <rect x="5" y="1" width="6" height="3" fill="#0284c7" />
      <rect x="4" y="4" width="8" height="5" fill="#0369a1" />
      <rect x="6" y="2" width="2" height="2" fill="#7dd3fc" />
      {/* Eyes */}
      <rect x="5" y="6" width="2" height="2" fill="#fde047" />
      <rect x="9" y="6" width="2" height="2" fill="#fde047" />
      {/* Tentacles */}
      <rect x="2" y="9" width="2" height="5" fill="#0ea5e9" />
      <rect x="5" y="10" width="2" height="5" fill="#38bdf8" />
      <rect x="9" y="10" width="2" height="5" fill="#38bdf8" />
      <rect x="12" y="9" width="2" height="5" fill="#0ea5e9" />
      <rect x="1" y="13" width="2" height="2" fill="#0284c7" />
      <rect x="13" y="13" width="2" height="2" fill="#0284c7" />
    </svg>
  );
}

function PixelStar({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className="w-4 h-4 pointer-events-none" aria-hidden="true">
      <rect x="5" y="1" width="2" height="2" fill={filled ? '#fde047' : '#3c2d21'} />
      <rect x="1" y="3" width="10" height="2" fill={filled ? '#facc15' : '#3c2d21'} />
      <rect x="3" y="5" width="6" height="2" fill={filled ? '#fde047' : '#3c2d21'} />
      <rect x="3" y="7" width="2" height="3" fill={filled ? '#eab308' : '#3c2d21'} />
      <rect x="7" y="7" width="2" height="3" fill={filled ? '#eab308' : '#3c2d21'} />
    </svg>
  );
}

function PixelBar({
  value,
  max,
  fillClass,
  segments = 10,
}: {
  value: number;
  max: number;
  fillClass: string;
  segments?: number;
}) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const filledCount = Math.round(ratio * segments);
  return (
    <div className="quime-pixel-slot p-0.5 grid gap-0.5" style={{ gridTemplateColumns: `repeat(${segments}, minmax(0, 1fr))` }}>
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className={`h-2 block ${i < filledCount ? fillClass : 'bg-[#1f1712]'}`}
        />
      ))}
    </div>
  );
}

export function MemoryMinigame() {
  const stationCtx = useMinigameStationContext();
  const [preset, setPreset] = useState<MemoryPreset>(MEMORY_PRESETS[1]);
  const [mode, setMode] = useState<GameMode>('livre');

  const [cards, setCards] = useState<CardItem[]>(() => createShuffledDeck(MEMORY_PRESETS[1].pairs));
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timeLeft, setTimeLeft] = useState(MEMORY_PRESETS[1].timeLimitSec);
  const [timeUp, setTimeUp] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [bestByPreset, setBestByPreset] = useState<BestMovesByPreset>(() => readBestMovesMap());

  // Multiplayer 2-4p Turn & Score State
  const [activeTurnSeat, setActiveTurnSeat] = useState<number>(0);
  const [pairsBySeat, setPairsBySeat] = useState<Record<number, number>>({});
  const [pointsBySeat, setPointsBySeat] = useState<Record<number, number>>({});

  // RPG Battle State
  const [bossIdx, setBossIdx] = useState(0);
  const [bossHp, setBossHp] = useState(RPG_BOSSES[0].maxHp);
  const [bossMaxHp, setBossMaxHp] = useState(RPG_BOSSES[0].maxHp);
  const [heroHp, setHeroHp] = useState(100);
  const [heroMaxHp, setHeroMaxHp] = useState(100);
  const [heroShield, setHeroShield] = useState(0);
  const [battleLog, setBattleLog] = useState('Combine pares para atacar, curar ou erguer escudo!');
  const [bossHit, setBossHit] = useState(false);
  const [heroHit, setHeroHit] = useState(false);

  const timerRef = useRef<number | null>(null);
  const hitTimerRef = useRef<number | null>(null);
  const uidCounterRef = useRef<number>(100);
  const recordedWinRef = useRef(false);
  const appliedRemoteSeqRef = useRef(0);

  const isOnline = stationCtx.onlineActive;
  const occupiedSeats = useMemo(
    () => stationCtx.seats.map((s) => s.seatIndex).sort((a, b) => a - b),
    [stationCtx.seats],
  );
  const isMyOnlineTurn =
    isOnline &&
    stationCtx.seats.length >= 2 &&
    stationCtx.mySeatIndex >= 0 &&
    stationCtx.mySeatIndex === activeTurnSeat;
  const activeSeatMember =
    stationCtx.seats.find((s) => s.seatIndex === activeTurnSeat) ??
    stationCtx.seats[0] ??
    null;

  const currentBoss = RPG_BOSSES[bossIdx];
  const matchedPairs = cards.reduce((acc, c) => acc + (c.matched ? 1 : 0), 0) / 2;
  const totalPairs = preset.pairs;

  const rpgDefeat = mode === 'rpg' && heroHp <= 0;
  const rpgBossDefeated = mode === 'rpg' && bossHp <= 0;
  const isAllCampaignCleared = rpgBossDefeated && bossIdx >= RPG_BOSSES.length - 1;
  const isVictory = mode === 'rpg' ? rpgBossDefeated : matchedPairs === totalPairs;
  const isStopped = isVictory || timeUp || rpgDefeat;
  const hasStarted = moves > 0 || flippedIndices.length > 0;

  const clearFlipTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearPendingTimers = useCallback(() => {
    clearFlipTimer();
    if (hitTimerRef.current !== null) {
      window.clearTimeout(hitTimerRef.current);
      hitTimerRef.current = null;
    }
  }, [clearFlipTimer]);

  useEffect(() => {
    return () => clearPendingTimers();
  }, [clearPendingTimers]);

  // If the current activeTurnSeat player leaves mid-game, automatically advance turn to next occupied seat
  useEffect(() => {
    if (!isOnline || !stationCtx.isHost || occupiedSeats.length === 0) return;
    if (!occupiedSeats.includes(activeTurnSeat)) {
      setActiveTurnSeat(advanceMultiSeatTurn(occupiedSeats, activeTurnSeat, false));
    }
  }, [activeTurnSeat, isOnline, occupiedSeats, stationCtx.isHost]);

  // Countdown & elapsed clock (Host authoritative when Online)
  useEffect(() => {
    if (!hasStarted || isStopped) return;
    if (isOnline && !stationCtx.isHost) return;
    const intervalId = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      if (mode === 'relogio') {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            setTimeUp(true);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [hasStarted, isOnline, isStopped, mode, stationCtx.isHost]);

  // Record best moves on solo victory
  useEffect(() => {
    if (!isVictory || recordedWinRef.current || mode === 'rpg' || isOnline) return;
    recordedWinRef.current = true;
    setBestByPreset((prev) => {
      const currentBest = prev[preset.id];
      if (currentBest === undefined || moves < currentBest) {
        const updated: BestMovesByPreset = { ...prev, [preset.id]: moves };
        writeBestMovesMap(updated);
        return updated;
      }
      return prev;
    });
  }, [isOnline, isVictory, mode, moves, preset.id]);

  // Hydrate non-host from online station state
  useEffect(() => {
    if (!isOnline || !stationCtx.station?.stateJson) return;
    if (stationCtx.isHost && appliedRemoteSeqRef.current > 0) return;
    if (stationCtx.station.stateSeq <= appliedRemoteSeqRef.current) return;
    try {
      const parsed = JSON.parse(stationCtx.station.stateJson) as MemoryOnlineState;
      if (!parsed || !Array.isArray(parsed.cards)) return;
      appliedRemoteSeqRef.current = stationCtx.station.stateSeq;
      const foundPreset =
        MEMORY_PRESETS.find((p) => p.id === parsed.presetId) ?? MEMORY_PRESETS[1];
      setPreset(foundPreset);
      setMode(parsed.mode);
      setCards(parsed.cards);
      setFlippedIndices(parsed.flippedIndices ?? []);
      setIsChecking(Boolean(parsed.isChecking));
      setMoves(parsed.moves ?? 0);
      setCombo(parsed.combo ?? 0);
      setMaxCombo(parsed.maxCombo ?? 0);
      setScore(parsed.score ?? 0);
      setElapsedSec(parsed.elapsedSec ?? 0);
      setTimeLeft(parsed.timeLeft ?? foundPreset.timeLimitSec);
      setTimeUp(Boolean(parsed.timeUp));
      setActiveTurnSeat(parsed.activeTurnSeat ?? 0);
      setPairsBySeat(parsed.pairsBySeat ?? {});
      setPointsBySeat(parsed.pointsBySeat ?? {});
      setBossIdx(parsed.bossIdx ?? 0);
      setBossHp(parsed.bossHp ?? RPG_BOSSES[0].maxHp);
      setBossMaxHp(parsed.bossMaxHp ?? RPG_BOSSES[0].maxHp);
      setHeroHp(parsed.heroHp ?? 100);
      setHeroMaxHp(parsed.heroMaxHp ?? 100);
      setHeroShield(parsed.heroShield ?? 0);
      setBattleLog(parsed.battleLog ?? '');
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
    const payload: MemoryOnlineState = {
      presetId: preset.id,
      mode,
      cards,
      flippedIndices,
      isChecking,
      moves,
      combo,
      maxCombo,
      score,
      elapsedSec,
      timeLeft,
      timeUp,
      activeTurnSeat,
      pairsBySeat,
      pointsBySeat,
      bossIdx,
      bossHp,
      bossMaxHp,
      heroHp,
      heroMaxHp,
      heroShield,
      battleLog,
    };
    stationCtx.publishHostState(
      isStopped ? 'finished' : stationCtx.seats.length >= 2 ? 'playing' : 'waiting',
      payload,
    );
  }, [
    activeTurnSeat,
    battleLog,
    bossHp,
    bossIdx,
    bossMaxHp,
    cards,
    combo,
    elapsedSec,
    flippedIndices,
    heroHp,
    heroMaxHp,
    heroShield,
    isChecking,
    isOnline,
    isStopped,
    maxCombo,
    mode,
    moves,
    pairsBySeat,
    pointsBySeat,
    preset.id,
    score,
    stationCtx,
    timeLeft,
    timeUp,
  ]);

  const startSession = useCallback(
    (
      nextPreset: MemoryPreset = preset,
      nextMode: GameMode = mode,
      nextBossIdx = 0,
      preserveCampaignScore = false,
    ) => {
      clearPendingTimers();
      recordedWinRef.current = false;
      const clampedBossIdx = Math.max(0, Math.min(RPG_BOSSES.length - 1, nextBossIdx));
      const targetBoss = RPG_BOSSES[clampedBossIdx];
      const nextUidStart = uidCounterRef.current;
      uidCounterRef.current += nextPreset.pairs * 2 + 4;

      setPreset(nextPreset);
      setMode(nextMode);
      setCards(createShuffledDeck(nextPreset.pairs, nextUidStart));
      setFlippedIndices([]);
      setIsChecking(false);
      setCombo(0);
      setElapsedSec(0);
      setTimeLeft(nextPreset.timeLimitSec);
      setTimeUp(false);
      setBossHit(false);
      setHeroHit(false);

      if (!preserveCampaignScore) {
        setMoves(0);
        setMaxCombo(0);
        setScore(0);
        setPairsBySeat({});
        setPointsBySeat({});
      }

      const partyCount = isOnline ? Math.max(2, stationCtx.seats.length) : 1;
      const scaled = scaleCoopRpgBossAndHeroHp(targetBoss.maxHp, partyCount);
      const firstSeat = occupiedSeats[0] ?? 0;
      setActiveTurnSeat(firstSeat);
      setBossIdx(clampedBossIdx);
      setBossMaxHp(scaled.bossMaxHp);
      setBossHp(scaled.bossMaxHp);
      setHeroMaxHp(scaled.heroMaxHp);
      setHeroHp(scaled.heroMaxHp);
      setHeroShield(0);
      setBattleLog(
        isOnline && nextMode === 'rpg'
          ? `Raid Co-op ${partyCount}P vs ${targetBoss.name} (${targetBoss.element})!`
          : `${targetBoss.name} (${targetBoss.element}) surgiu!`,
      );
    },
    [clearPendingTimers, isOnline, mode, occupiedSeats, preset, stationCtx.seats.length],
  );

  const applyCardFlipForSeat = useCallback(
    (index: number, actingSeat: number) => {
      if (isChecking || isStopped) return;
      const targetCard = cards[index];
      if (!targetCard || targetCard.matched) return;
      if (flippedIndices.includes(index)) return;

      const nextFlipped = [...flippedIndices, index];
      setFlippedIndices(nextFlipped);

      if (nextFlipped.length < 2) return;

      const [firstIdx, secondIdx] = nextFlipped;
      const firstCard = cards[firstIdx];
      const secondCard = cards[secondIdx];
      setMoves((m) => m + 1);

      if (firstCard && secondCard && firstCard.symbolId === secondCard.symbolId) {
        const nextCombo = combo + 1;
        const gainedPts = 100 * nextCombo;
        setCombo(nextCombo);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        setScore((s) => s + gainedPts);
        setPairsBySeat((prev) => ({
          ...prev,
          [actingSeat]: (prev[actingSeat] ?? 0) + 1,
        }));
        setPointsBySeat((prev) => ({
          ...prev,
          [actingSeat]: (prev[actingSeat] ?? 0) + gainedPts,
        }));

        if (mode === 'relogio' && nextCombo >= 2) {
          setTimeLeft((prev) => Math.min(preset.timeLimitSec, prev + 2));
        }

        const actorLabel =
          isOnline
            ? stationCtx.seats.find((s) => s.seatIndex === actingSeat)?.name ?? `P${actingSeat + 1}`
            : 'Herói';

        let defeatedBossNow = false;
        if (mode === 'rpg') {
          if (firstCard.rpgEffect === 'heal') {
            setHeroHp((hp) => Math.min(heroMaxHp, hp + 22));
            setBattleLog(`${actorLabel}: Poção de Cura! +22 HP (${nextCombo}x).`);
          } else if (firstCard.rpgEffect === 'shield') {
            setHeroShield((sh) => Math.min(80, sh + 20));
            setBattleLog(`${actorLabel}: Escudo Arcano! +20 barreira (${nextCombo}x).`);
          } else {
            const dmg = 18 + nextCombo * 6;
            const nextBossHp = Math.max(0, bossHp - dmg);
            defeatedBossNow = nextBossHp <= 0;
            setBossHp(nextBossHp);
            setBossHit(true);
            if (hitTimerRef.current !== null) window.clearTimeout(hitTimerRef.current);
            hitTimerRef.current = window.setTimeout(() => setBossHit(false), 260);
            setBattleLog(`${actorLabel} atacou com ${firstCard.label}: ${dmg} dano (${nextCombo}x)!`);
          }
        }

        setIsChecking(true);
        clearFlipTimer();
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          const updated = cards.map((card, idx) =>
            idx === firstIdx || idx === secondIdx
              ? { ...card, matched: true, matchedBySeat: actingSeat }
              : card,
          );
          const boardCleared = updated.every((c) => c.matched);

          if (mode === 'rpg' && boardCleared && !defeatedBossNow) {
            const nextUid = uidCounterRef.current;
            uidCounterRef.current += preset.pairs * 2 + 4;
            setCards(createShuffledDeck(preset.pairs, nextUid));
            setBattleLog('Baralho renovado! Continuem atacando o chefe!');
          } else {
            setCards(updated);
          }
          setFlippedIndices([]);
          setIsChecking(false);
          if (isOnline) {
            setActiveTurnSeat((cur) =>
              advanceMultiSeatTurn(occupiedSeats, cur, true),
            );
          }
        }, 260);
        return;
      }

      // Mismatch
      setCombo(0);
      if (mode === 'rpg') {
        const incoming = currentBoss.atk;
        const absorbed = Math.min(heroShield, incoming);
        const hpDamage = incoming - absorbed;
        setHeroShield((sh) => Math.max(0, sh - absorbed));
        setHeroHp((hp) => Math.max(0, hp - hpDamage));
        setHeroHit(true);
        if (hitTimerRef.current !== null) window.clearTimeout(hitTimerRef.current);
        hitTimerRef.current = window.setTimeout(() => setHeroHit(false), 260);
        setBattleLog(
          absorbed > 0
            ? `${currentBoss.name} atacou! Escudo absorveu ${absorbed}, -${hpDamage} HP.`
            : `${currentBoss.name} contra-atacou e causou ${hpDamage} de dano!`,
        );
      }

      setIsChecking(true);
      clearFlipTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setFlippedIndices([]);
        setIsChecking(false);
        if (isOnline) {
          setActiveTurnSeat((cur) =>
            advanceMultiSeatTurn(occupiedSeats, cur, false),
          );
        }
      }, 640);
    },
    [
      bossHp,
      cards,
      clearFlipTimer,
      combo,
      currentBoss.atk,
      currentBoss.name,
      flippedIndices,
      heroMaxHp,
      heroShield,
      isChecking,
      isOnline,
      isStopped,
      mode,
      occupiedSeats,
      preset.pairs,
      preset.timeLimitSec,
      stationCtx.seats,
    ],
  );

  const handleCardClick = (index: number) => {
    if (isOnline) {
      if (!isMyOnlineTurn) return;
      if (!stationCtx.isHost) {
        stationCtx.sendClientAction('memory_flip', { index });
        return;
      }
      applyCardFlipForSeat(index, stationCtx.mySeatIndex);
      return;
    }
    applyCardFlipForSeat(index, 0);
  };

  // Host processes remote seated players' card flips & restart/next-boss actions
  useEffect(() => {
    if (!isOnline || !stationCtx.isHost) return;
    return stationCtx.onClientAction((inp) => {
      const seat = stationCtx.seats.find((s) => s.uid === inp.uid);
      if (!seat) return;
      if (inp.actionKind === 'memory_restart' && isStopped) {
        startSession(preset, mode, 0, false);
        return;
      }
      if (inp.actionKind === 'memory_next_boss' && isVictory && mode === 'rpg' && !isAllCampaignCleared) {
        startSession(preset, 'rpg', bossIdx + 1, true);
        return;
      }
      if (inp.actionKind === 'memory_flip' && seat.seatIndex === activeTurnSeat) {
        try {
          const data = JSON.parse(inp.payloadJson) as { index?: number };
          if (typeof data.index === 'number' && data.index >= 0 && data.index < cards.length) {
            applyCardFlipForSeat(data.index, seat.seatIndex);
          }
        } catch {
          // ignore malformed input
        }
      }
    });
  }, [
    activeTurnSeat,
    applyCardFlipForSeat,
    bossIdx,
    cards.length,
    isAllCampaignCleared,
    isOnline,
    isStopped,
    isVictory,
    mode,
    preset,
    startSession,
    stationCtx,
  ]);

  const stars =
    mode === 'rpg'
      ? heroHp >= 70
        ? 3
        : heroHp >= 35
          ? 2
          : 1
      : moves <= preset.pairs + 4
        ? 3
        : moves <= preset.pairs * 2
          ? 2
          : 1;

  const currentBest = bestByPreset[preset.id];
  const isCompactCards = preset.id === '6x4';

  return (
    <section
      aria-label="Memória do Vale"
      className="quime-pixel-root quime-pixel-panel w-full p-3 sm:p-4 text-amber-50 select-none"
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2 border-[#3c2d21]">
        <div className="min-w-0">
          <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-200 truncate">
            Memória do Vale
          </h2>
          <p className="quime-pixel-text text-sm leading-none text-amber-100/75 mt-0.5 truncate">
            {mode === 'rpg'
              ? `Batalha RPG · Chefe ${bossIdx + 1}/${RPG_BOSSES.length}`
              : mode === 'relogio'
                ? `Contra o Relógio · +2s em combo 2x+`
                : `Modo Livre · ${totalPairs} pares`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div role="group" aria-label="Tamanho do tabuleiro" className="inline-flex items-center gap-1">
            {MEMORY_PRESETS.map((p) => {
              const active = preset.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={isOnline && !stationCtx.isHost}
                  onClick={() => startSession(p, mode, 0, false)}
                  aria-pressed={active}
                  className={`px-2 py-1 text-[10px] font-bold tabular-nums cursor-pointer disabled:opacity-45 ${
                    active ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <AccessibleTooltip content="Reiniciar jogo da memória" side="left">
            <button
              type="button"
              disabled={isOnline && !stationCtx.isHost && !isStopped}
              onClick={() => {
                if (isOnline && !stationCtx.isHost) {
                  stationCtx.sendClientAction('memory_restart', {});
                  return;
                }
                startSession(preset, mode, 0, false);
              }}
              aria-label="Reiniciar jogo da memória"
              className="quime-pixel-btn h-7 w-7 inline-flex items-center justify-center cursor-pointer disabled:opacity-45"
            >
              <RotateCcw className="w-3.5 h-3.5 pointer-events-none" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
        </div>
      </header>

      {/* Mode Selector */}
      <div
        role="group"
        aria-label="Modo de jogo da memória"
        className="mt-2.5 flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          disabled={isOnline && !stationCtx.isHost}
          onClick={() => startSession(preset, 'livre', 0, false)}
          aria-pressed={mode === 'livre'}
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer disabled:opacity-45 ${
            mode === 'livre' ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
          }`}
        >
          <Sparkles className="w-3 h-3 pointer-events-none" strokeWidth={2} />
          <span>{isOnline ? 'Duelo Pares' : 'Livre'}</span>
        </button>

        <button
          type="button"
          disabled={isOnline && !stationCtx.isHost}
          onClick={() => startSession(preset, 'relogio', 0, false)}
          aria-pressed={mode === 'relogio'}
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer disabled:opacity-45 ${
            mode === 'relogio' ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
          }`}
        >
          <Clock className="w-3 h-3 pointer-events-none" strokeWidth={2} />
          <span>Relógio ({preset.timeLimitSec}s)</span>
        </button>

        <button
          type="button"
          disabled={isOnline && !stationCtx.isHost}
          onClick={() => startSession(preset, 'rpg', 0, false)}
          aria-pressed={mode === 'rpg'}
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer disabled:opacity-45 ${
            mode === 'rpg' ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
          }`}
        >
          <Swords className="w-3 h-3 pointer-events-none" strokeWidth={2} />
          <span>{isOnline ? 'Raid Co-op RPG' : 'Batalha RPG'}</span>
        </button>
      </div>

      {/* Online 2-4p Turn & Live Scoreboard Strip */}
      {isOnline && (
        <div className="mt-2.5 quime-pixel-panel-dark p-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="uppercase text-amber-200">
              {stationCtx.seats.length < 2
                ? 'Aguardando 2º jogador sentar na mesa (2–4P)...'
                : isMyOnlineTurn
                  ? 'Sua vez! Vire 2 cartas (acertou = joga de novo)'
                  : `Vez de ${activeSeatMember?.name ?? 'Jogador'}`}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {stationCtx.seats.map((member) => {
              const isTurn = member.seatIndex === activeTurnSeat && stationCtx.seats.length >= 2;
              const pPairs = pairsBySeat[member.seatIndex] ?? 0;
              const pPts = pointsBySeat[member.seatIndex] ?? 0;
              return (
                <div
                  key={member.uid}
                  className={`px-2 py-1 border text-[10px] font-bold flex items-center justify-between gap-1 ${
                    isTurn
                      ? 'bg-[#281e15] border-amber-300 text-amber-100'
                      : 'bg-[#120d0a] border-[#3c2d21] text-amber-100/75'
                  }`}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <span
                      className="w-2 h-2 border border-[#090705] shrink-0"
                      style={{ backgroundColor: member.color }}
                    />
                    <span className="truncate">{member.name}</span>
                  </span>
                  <span className="text-emerald-300 shrink-0">
                    {pPairs}p · {pPts}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* RPG Boss Battle HUD */}
      {mode === 'rpg' && (
        <div className="mt-2.5 quime-pixel-panel-dark p-2.5">
          <div className="flex items-center gap-2.5">
            {/* Hero Stats */}
            <div className={`flex-1 min-w-0 transition-transform ${heroHit ? 'translate-x-1' : ''}`}>
              <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <Heart className="w-3 h-3 pointer-events-none" strokeWidth={2} />
                  <span>{isOnline ? 'Equipe' : 'Herói'}</span>
                </span>
                <span className="tabular-nums text-amber-50">
                  {heroHp}/{heroMaxHp}
                  {heroShield > 0 && (
                    <span className="ml-1 inline-flex items-center gap-0.5 text-sky-300">
                      <Shield className="w-2.5 h-2.5 pointer-events-none" strokeWidth={2} />+{heroShield}
                    </span>
                  )}
                </span>
              </div>
              <PixelBar value={heroHp} max={heroMaxHp} fillClass="bg-emerald-400" segments={10} />
            </div>

            {/* Pixel Boss Sprite */}
            <div className="quime-pixel-slot px-1.5 py-1 shrink-0">
              <PixelBossSprite bossId={currentBoss.id} hit={bossHit} />
            </div>

            {/* Boss Stats */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[10px] font-bold mb-1">
                <span className="truncate" style={{ color: currentBoss.accentColor }}>
                  {currentBoss.name}
                </span>
                <span className="tabular-nums text-amber-50 shrink-0">
                  {bossHp}/{bossMaxHp}
                </span>
              </div>
              <PixelBar value={bossHp} max={bossMaxHp} fillClass="bg-rose-400" segments={10} />
            </div>
          </div>

          <p
            role="status"
            aria-live="polite"
            className="quime-pixel-text mt-2 pt-1.5 border-t border-[#3c2d21] text-sm leading-tight text-center text-amber-200"
          >
            {battleLog}
          </p>
        </div>
      )}

      {/* Relógio Progress Bar */}
      {mode === 'relogio' && (
        <div className="mt-2.5">
          <div className="flex items-center justify-between text-[10px] font-bold mb-1">
            <span className="text-amber-100/75">Tempo restante (+2s no combo 2x+)</span>
            <span
              className={`tabular-nums ${
                timeLeft <= 10 ? 'text-rose-400 animate-pulse' : 'text-amber-300'
              }`}
            >
              {timeLeft}s
            </span>
          </div>
          <PixelBar
            value={timeLeft}
            max={preset.timeLimitSec}
            fillClass={timeLeft <= 10 ? 'bg-rose-400' : timeLeft <= 25 ? 'bg-amber-400' : 'bg-emerald-400'}
            segments={12}
          />
        </div>
      )}

      {/* Telemetry Strip */}
      <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
        <div className="quime-pixel-slot px-1.5 py-1">
          <div className="text-[9px] uppercase font-bold text-amber-100/65">Pares</div>
          <div className="text-xs font-bold tabular-nums text-emerald-300">
            {matchedPairs}/{totalPairs}
          </div>
        </div>
        <div className="quime-pixel-slot px-1.5 py-1">
          <div className="text-[9px] uppercase font-bold text-amber-100/65">Jogadas</div>
          <div className="text-xs font-bold tabular-nums text-amber-50">{moves}</div>
        </div>
        <div className="quime-pixel-slot px-1.5 py-1">
          <div className="text-[9px] uppercase font-bold text-amber-100/65">Pontos</div>
          <div className="text-xs font-bold tabular-nums text-amber-300 flex items-center justify-center gap-1">
            <span>{score}</span>
            {combo >= 1 && (
              <span className="inline-flex items-center gap-0.5 px-1 bg-amber-400/20 border border-amber-400/60 text-amber-200 text-[9px]">
                <Flame className="w-2.5 h-2.5 pointer-events-none" strokeWidth={2} />
                {combo}x
              </span>
            )}
          </div>
        </div>
        <div className="quime-pixel-slot px-1.5 py-1">
          <div className="flex items-center justify-center gap-0.5 text-[9px] uppercase font-bold text-amber-100/65">
            {mode === 'relogio' ? (
              <>
                <Clock className="w-2.5 h-2.5 pointer-events-none" strokeWidth={2} />
                <span>Resta</span>
              </>
            ) : (
              <>
                <Award className="w-2.5 h-2.5 pointer-events-none" strokeWidth={2} />
                <span>Recorde</span>
              </>
            )}
          </div>
          <div className="text-xs font-bold tabular-nums text-amber-200">
            {mode === 'relogio'
              ? `${timeLeft}s`
              : currentBest !== undefined
                ? currentBest
                : '—'}
          </div>
        </div>
      </div>

      {/* Card Grid */}
      <div className="mt-3 flex justify-center">
        <div
          role="grid"
          aria-label={`Tabuleiro ${preset.label} da Memória do Vale`}
          className={`quime-pixel-panel-dark grid ${preset.colsClass} ${
            isCompactCards ? 'gap-1.5 max-w-[396px]' : 'gap-2 max-w-[300px] sm:max-w-[320px]'
          } w-full p-2`}
        >
          {cards.map((card, index) => {
            const isFlipped = card.matched || flippedIndices.includes(index);
            const effectBadge =
              mode === 'rpg' && card.rpgEffect !== 'attack'
                ? card.rpgEffect === 'heal'
                  ? 'CURA'
                  : 'ESCUDO'
                : null;

            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleCardClick(index)}
                disabled={
                  isFlipped ||
                  isChecking ||
                  isStopped ||
                  (isOnline && !isMyOnlineTurn)
                }
                aria-label={
                  isFlipped
                    ? `Carta ${index + 1}: ${card.label}${card.matched ? ' (combinada)' : ''}`
                    : `Carta ${index + 1} virada para baixo`
                }
                aria-pressed={isFlipped}
                style={
                  isOnline && card.matched && card.matchedBySeat !== undefined
                    ? {
                        borderColor:
                          PLAYER_SEAT_PALETTE[card.matchedBySeat] ??
                          PLAYER_SEAT_PALETTE[0],
                      }
                    : undefined
                }
                className={`relative aspect-square flex flex-col items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer disabled:cursor-default ${
                  card.matched
                    ? 'quime-pixel-slot-active'
                    : isFlipped
                      ? 'quime-pixel-slot border-amber-300 bg-[#261c15]'
                      : 'quime-pixel-btn'
                }`}
              >
                {isFlipped ? (
                  <>
                    <PixelIcon symbolId={card.symbolId} compact={isCompactCards} />
                    {effectBadge && (
                      <span
                        className={`absolute top-0.5 right-0.5 px-1 text-[7px] font-bold uppercase leading-tight border border-[#090705] ${
                          card.rpgEffect === 'heal'
                            ? 'bg-emerald-400 text-[#090705]'
                            : 'bg-sky-400 text-[#090705]'
                        }`}
                      >
                        {effectBadge}
                      </span>
                    )}
                  </>
                ) : (
                  <PixelCardCrest />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer / End Banners */}
      {rpgDefeat ? (
        <footer className="mt-3 quime-pixel-panel-dark border-rose-500 p-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-rose-300">
              Derrotado por {currentBoss.name}!
            </div>
            <div className="quime-pixel-text text-sm text-amber-100/80 tabular-nums">
              {score} pts · Combo máx. {maxCombo}x
            </div>
          </div>
          <button
            type="button"
            onClick={() => startSession(preset, 'rpg', bossIdx, false)}
            className="quime-pixel-btn quime-pixel-btn-danger inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold uppercase cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3 pointer-events-none" strokeWidth={2} />
            <span>Revanche</span>
          </button>
        </footer>
      ) : timeUp && !isVictory ? (
        <footer className="mt-3 quime-pixel-panel-dark border-rose-500 p-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-rose-300">Tempo esgotado!</div>
            <div className="quime-pixel-text text-sm text-amber-100/80 tabular-nums">
              {matchedPairs}/{totalPairs} pares · {score} pts · Combo máx. {maxCombo}x
            </div>
          </div>
          <button
            type="button"
            onClick={() => startSession(preset, 'relogio', 0, false)}
            className="quime-pixel-btn quime-pixel-btn-danger inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold uppercase cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3 pointer-events-none" strokeWidth={2} />
            <span>Tentar de novo</span>
          </button>
        </footer>
      ) : isVictory ? (
        <footer className="mt-3 quime-pixel-panel-dark border-emerald-400 p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-emerald-300">
                {mode === 'rpg'
                  ? isAllCampaignCleared
                    ? 'Todos os 3 Chefes Derrotados!'
                    : `${currentBoss.name} Derrotado!`
                  : isOnline && stationCtx.seats.length >= 2
                    ? (() => {
                        const ranked = [...stationCtx.seats].sort(
                          (a, b) =>
                            (pairsBySeat[b.seatIndex] ?? 0) -
                              (pairsBySeat[a.seatIndex] ?? 0) ||
                            (pointsBySeat[b.seatIndex] ?? 0) -
                              (pointsBySeat[a.seatIndex] ?? 0),
                        );
                        const top = ranked[0];
                        return top
                          ? `Vitória de ${top.name} (${pairsBySeat[top.seatIndex] ?? 0} pares)!`
                          : 'Vale Completo!';
                      })()
                    : 'Vale Completo!'}
              </span>
              <span className="inline-flex items-center gap-0.5" aria-label={`${stars} de 3 estrelas`}>
                {[1, 2, 3].map((n) => (
                  <PixelStar key={n} filled={n <= stars} />
                ))}
              </span>
            </div>
            <div className="quime-pixel-text text-sm text-amber-100/85 tabular-nums">
              {moves} jogadas · {elapsedSec}s · {score} pts · Combo máx. {maxCombo}x
            </div>
          </div>

          {mode === 'rpg' && !isAllCampaignCleared ? (
            <button
              type="button"
              disabled={isOnline && stationCtx.isSpectator}
              onClick={() => {
                if (isOnline && !stationCtx.isHost) {
                  stationCtx.sendClientAction('memory_next_boss', {});
                  return;
                }
                startSession(preset, 'rpg', bossIdx + 1, true);
              }}
              className="quime-pixel-btn quime-pixel-btn-active inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold uppercase cursor-pointer shrink-0 disabled:opacity-45"
            >
              <Swords className="w-3 h-3 pointer-events-none" strokeWidth={2} />
              <span>Próximo Chefe</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isOnline && stationCtx.isSpectator}
              onClick={() => {
                if (isOnline && !stationCtx.isHost) {
                  stationCtx.sendClientAction('memory_restart', {});
                  return;
                }
                startSession(preset, mode, 0, false);
              }}
              className="quime-pixel-btn quime-pixel-btn-active inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold uppercase cursor-pointer shrink-0 disabled:opacity-45"
            >
              <RotateCcw className="w-3 h-3 pointer-events-none" strokeWidth={2} />
              <span>{mode === 'rpg' ? 'Nova Campanha' : 'Jogar de novo'}</span>
            </button>
          )}
        </footer>
      ) : (
        <footer className="mt-3 quime-pixel-panel-dark px-3 py-2 flex items-center justify-between gap-2">
          <p role="status" aria-live="polite" className="quime-pixel-text text-sm text-amber-100/85">
            {mode === 'rpg'
              ? 'Poção cura · Escudo protege · Demais causam dano.'
              : `Encontre os ${totalPairs} pares em sequência para subir o combo.`}
          </p>
          <span className="quime-pixel-text text-sm text-amber-200/75 tabular-nums shrink-0">
            {elapsedSec}s
          </span>
        </footer>
      )}
    </section>
  );
}
