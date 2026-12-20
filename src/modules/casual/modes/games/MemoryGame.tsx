import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Flame,
  Heart,
  LogOut,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { type MemoryCard } from '../../../../shared/utils/casualGamesLogic';
import { casualSfx } from '../../../../shared/utils/casualAudio';
import { AccessibleTooltip } from '../../../../shared/ui';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  hexWithAlpha,
} from '../../quime/quimePixelSystem';
import {
  PixelBadge,
  PixelButton,
  PixelPanel,
  PixelProgressBar,
} from '../../quime/QuimePixelUi';

// ========================
// 11. JOGO DA MEMÓRIA PREMIUM (Flip 3D rotateY, 4 Baralhos Ilustrados, Combo, Contra o Relógio, Batalha RPG)
// ========================
type MemoryPreset = {
  id: '4x3' | '4x4' | '6x4';
  label: string;
  pairs: number;
  colsClass: string;
  timeLimitSec: number;
};

type RpgCardEffect = 'attack' | 'heal' | 'shield';

interface RpgMemoryCard extends MemoryCard {
  rpgEffect?: RpgCardEffect;
}

interface RpgMonster {
  name: string;
  emoji: string;
  element: string;
  maxHp: number;
  atk: number;
  accent: string;
}

const RPG_MONSTERS: RpgMonster[] = [
  { name: 'Dragão de Obsidiana', emoji: '🐉', element: 'Fogo', maxHp: 120, atk: 14, accent: QUIME_PALETTE.fire[3] },
  { name: 'Lich das Runas', emoji: '💀', element: 'Arcano', maxHp: 150, atk: 16, accent: QUIME_PALETTE.uiViolet },
  { name: 'Kraken Abissal', emoji: '🐙', element: 'Água', maxHp: 180, atk: 18, accent: QUIME_PALETTE.uiSky },
];

type MemoryDeckThemeId = 'constelacoes' | 'criaturas' | 'runas' | 'icones';

interface DeckEntry {
  symbol: string;
  label: string;
  color: string;
}

interface MemoryDeckTheme {
  id: MemoryDeckThemeId;
  label: string;
  backBg: string;
  backBorder: string;
  accentColor: string;
  entries: DeckEntry[];
}

const MEMORY_PRESETS: MemoryPreset[] = [
  { id: '4x3', label: '4×3 (Fácil)', pairs: 6, colsClass: 'grid-cols-4', timeLimitSec: 45 },
  { id: '4x4', label: '4×4 (Padrão)', pairs: 8, colsClass: 'grid-cols-4', timeLimitSec: 75 },
  { id: '6x4', label: '6×4 (Mestre)', pairs: 12, colsClass: 'grid-cols-6', timeLimitSec: 120 },
];

const MEMORY_DECKS: Record<MemoryDeckThemeId, MemoryDeckTheme> = {
  constelacoes: {
    id: 'constelacoes',
    label: 'Constelações',
    backBg: 'bg-[#1E1A3B]',
    backBorder: 'border-[#4D4B82] hover:border-[#5EC5F2]',
    accentColor: QUIME_PALETTE.uiSky,
    entries: [
      { symbol: '✦', label: 'Órion', color: QUIME_PALETTE.uiSky },
      { symbol: '☽', label: 'Selene', color: QUIME_PALETTE.uiCream },
      { symbol: '☀', label: 'Hélio', color: QUIME_PALETTE.fire[3] },
      { symbol: '☄', label: 'Cometa', color: QUIME_PALETTE.neon[3] },
      { symbol: '✧', label: 'Lyra', color: QUIME_PALETTE.uiViolet },
      { symbol: '✶', label: 'Sírius', color: QUIME_PALETTE.water[3] },
      { symbol: '✵', label: 'Vega', color: QUIME_PALETTE.uiEmerald },
      { symbol: '❂', label: 'Eclipse', color: QUIME_PALETTE.uiGold },
      { symbol: '✴', label: 'Fênix', color: QUIME_PALETTE.uiRose },
      { symbol: '✺', label: 'Nebula', color: QUIME_PALETTE.night[4] },
      { symbol: '✪', label: 'Polaris', color: QUIME_PALETTE.water[4] },
      { symbol: '✹', label: 'Nova', color: QUIME_PALETTE.fire[4] },
    ],
  },
  criaturas: {
    id: 'criaturas',
    label: 'Criaturas',
    backBg: 'bg-[#1E4D45]',
    backBorder: 'border-[#3D9455] hover:border-[#4FD17B]',
    accentColor: QUIME_PALETTE.uiEmerald,
    entries: [
      { symbol: '🐉', label: 'Dragão', color: QUIME_PALETTE.uiEmerald },
      { symbol: '🦊', label: 'Raposa', color: QUIME_PALETTE.fire[3] },
      { symbol: '🦉', label: 'Coruja', color: QUIME_PALETTE.uiGold },
      { symbol: '🐺', label: 'Lobo', color: QUIME_PALETTE.stone[3] },
      { symbol: '🦋', label: 'Borboleta', color: QUIME_PALETTE.uiSky },
      { symbol: '🐙', label: 'Kraken', color: QUIME_PALETTE.neon[3] },
      { symbol: '🦅', label: 'Águia', color: QUIME_PALETTE.fire[4] },
      { symbol: '🐢', label: 'Tartaruga', color: QUIME_PALETTE.grass[3] },
      { symbol: '🦁', label: 'Leão', color: QUIME_PALETTE.uiAmber },
      { symbol: '🦄', label: 'Unicórnio', color: QUIME_PALETTE.uiViolet },
      { symbol: '🐬', label: 'Golfinho', color: QUIME_PALETTE.water[4] },
      { symbol: '🦂', label: 'Escorpião', color: QUIME_PALETTE.uiRose },
    ],
  },
  runas: {
    id: 'runas',
    label: 'Runas',
    backBg: 'bg-[#26183D]',
    backBorder: 'border-[#7246B8] hover:border-[#A875F2]',
    accentColor: QUIME_PALETTE.uiViolet,
    entries: [
      { symbol: 'ᚠ', label: 'Fehu', color: QUIME_PALETTE.uiGold },
      { symbol: 'ᚢ', label: 'Uruz', color: QUIME_PALETTE.fire[3] },
      { symbol: 'ᚦ', label: 'Thurisaz', color: QUIME_PALETTE.uiRose },
      { symbol: 'ᚨ', label: 'Ansuz', color: QUIME_PALETTE.uiSky },
      { symbol: 'ᚱ', label: 'Raido', color: QUIME_PALETTE.uiEmerald },
      { symbol: 'ᚲ', label: 'Kenaz', color: QUIME_PALETTE.uiAmber },
      { symbol: 'ᚷ', label: 'Gebo', color: QUIME_PALETTE.uiViolet },
      { symbol: 'ᚹ', label: 'Wunjo', color: QUIME_PALETTE.grass[3] },
      { symbol: 'ᚺ', label: 'Hagalaz', color: QUIME_PALETTE.water[3] },
      { symbol: 'ᛁ', label: 'Isa', color: QUIME_PALETTE.water[4] },
      { symbol: 'ᛉ', label: 'Algiz', color: QUIME_PALETTE.night[4] },
      { symbol: 'ᛟ', label: 'Othala', color: QUIME_PALETTE.neon[3] },
    ],
  },
  icones: {
    id: 'icones',
    label: 'Ícones',
    backBg: 'bg-[#3A261E]',
    backBorder: 'border-[#B3784C] hover:border-[#F7C648]',
    accentColor: QUIME_PALETTE.uiGold,
    entries: [
      { symbol: '⚡', label: 'Raio', color: QUIME_PALETTE.uiGold },
      { symbol: '💎', label: 'Gema', color: QUIME_PALETTE.uiSky },
      { symbol: '🔥', label: 'Chama', color: QUIME_PALETTE.fire[3] },
      { symbol: '👑', label: 'Coroa', color: QUIME_PALETTE.fire[4] },
      { symbol: '⚔️', label: 'Espadas', color: QUIME_PALETTE.stone[4] },
      { symbol: '🛡️', label: 'Escudo', color: QUIME_PALETTE.water[3] },
      { symbol: '🧭', label: 'Bússola', color: QUIME_PALETTE.uiEmerald },
      { symbol: '🎯', label: 'Alvo', color: QUIME_PALETTE.uiRose },
      { symbol: '🔮', label: 'Orbe', color: QUIME_PALETTE.uiViolet },
      { symbol: '🗝️', label: 'Chave', color: QUIME_PALETTE.uiAmber },
      { symbol: '⚓', label: 'Âncora', color: QUIME_PALETTE.water[4] },
      { symbol: '🎵', label: 'Nota', color: QUIME_PALETTE.neon[3] },
    ],
  },
};

function PixelCardBackCrest({ accentColor }: { accentColor: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-8 h-8 pointer-events-none select-none"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      {/* Corner pixel pips */}
      <rect x="1" y="1" width="2" height="2" fill={accentColor} fillOpacity="0.55" />
      <rect x="13" y="1" width="2" height="2" fill={accentColor} fillOpacity="0.55" />
      <rect x="1" y="13" width="2" height="2" fill={accentColor} fillOpacity="0.55" />
      <rect x="13" y="13" width="2" height="2" fill={accentColor} fillOpacity="0.55" />
      {/* Center pixel diamond */}
      <rect x="7" y="3" width="2" height="1" fill={accentColor} />
      <rect x="6" y="4" width="4" height="1" fill={accentColor} />
      <rect x="5" y="5" width="6" height="2" fill={accentColor} />
      <rect x="4" y="7" width="8" height="2" fill={accentColor} />
      <rect x="5" y="9" width="6" height="2" fill={accentColor} />
      <rect x="6" y="11" width="4" height="1" fill={accentColor} />
      <rect x="7" y="12" width="2" height="1" fill={accentColor} />
      {/* Inner hollow core */}
      <rect x="7" y="6" width="2" height="4" fill={QUIME_PALETTE.inkDeep} />
      <rect x="6" y="7" width="4" height="2" fill={QUIME_PALETTE.inkDeep} />
      <rect x="7" y="7" width="2" height="2" fill={QUIME_PALETTE.uiCream} />
    </svg>
  );
}

function buildThemedMemoryDeck(
  pairs: number,
  themeId: MemoryDeckThemeId,
  rpgMode = false
): RpgMemoryCard[] {
  const theme = MEMORY_DECKS[themeId];
  const chosen = theme.entries.slice(0, pairs);
  const deck: RpgMemoryCard[] = [];
  chosen.forEach((entry, idx) => {
    const rpgEffect: RpgCardEffect | undefined = rpgMode
      ? idx === 0
        ? 'heal'
        : idx === 1
          ? 'shield'
          : 'attack'
      : undefined;
    deck.push({
      id: `${themeId}-${idx}-a`,
      symbol: entry.symbol,
      label: entry.label,
      color: entry.color,
      flipped: false,
      matched: false,
      rpgEffect,
    });
    deck.push({
      id: `${themeId}-${idx}-b`,
      symbol: entry.symbol,
      label: entry.label,
      color: entry.color,
      flipped: false,
      matched: false,
      rpgEffect,
    });
  });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function MemoryGamePanel({
  bestMoves,
  onComplete,
  onExit,
}: {
  bestMoves: number;
  onComplete: (moves: number) => void;
  onExit?: () => void;
}) {
  const [preset, setPreset] = useState<MemoryPreset>(MEMORY_PRESETS[1]);
  const [deckTheme, setDeckTheme] = useState<MemoryDeckThemeId>('constelacoes');
  const [timedMode, setTimedMode] = useState(false);
  const [rpgMode, setRpgMode] = useState(false);
  const [cards, setCards] = useState<RpgMemoryCard[]>(() =>
    buildThemedMemoryDeck(MEMORY_PRESETS[1].pairs, 'constelacoes', false)
  );
  const [flippedIds, setFlippedIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [timeLeft, setTimeLeft] = useState(MEMORY_PRESETS[1].timeLimitSec);
  const [timeUp, setTimeUp] = useState(false);
  const [locked, setLocked] = useState(false);

  // RPG Battle state
  const [monsterIdx, setMonsterIdx] = useState(0);
  const [monsterHp, setMonsterHp] = useState(RPG_MONSTERS[0].maxHp);
  const [playerHp, setPlayerHp] = useState(100);
  const [playerShield, setPlayerShield] = useState(0);
  const [battleLog, setBattleLog] = useState('Combine pares para atacar o chefe!');
  const [monsterHit, setMonsterHit] = useState(false);
  const [playerHit, setPlayerHit] = useState(false);

  const flipTimeoutRef = useRef<number | null>(null);

  const monster = RPG_MONSTERS[monsterIdx % RPG_MONSTERS.length];
  const rpgDefeat = rpgMode && playerHp <= 0;
  const rpgVictory = rpgMode && monsterHp <= 0;
  const allMatched = rpgMode ? rpgVictory : cards.length > 0 && cards.every((c) => c.matched);
  const activeDeck = MEMORY_DECKS[deckTheme];

  useEffect(() => {
    return () => {
      if (flipTimeoutRef.current !== null) {
        window.clearTimeout(flipTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (allMatched || timeUp || rpgDefeat || (moves === 0 && flippedIds.length === 0)) return;
    const t = window.setInterval(() => {
      if (timedMode) {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            setTimeUp(true);
            casualSfx.defeat();
            return 0;
          }
          return prev - 1;
        });
      }
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [allMatched, flippedIds.length, moves, rpgDefeat, timeUp, timedMode]);

  const startDeck = (
    nextPreset: MemoryPreset = preset,
    nextTheme: MemoryDeckThemeId = deckTheme,
    nextTimed: boolean = timedMode,
    nextRpg: boolean = rpgMode,
    nextMonsterIdx: number = monsterIdx
  ) => {
    if (flipTimeoutRef.current !== null) {
      window.clearTimeout(flipTimeoutRef.current);
      flipTimeoutRef.current = null;
    }
    const targetMonster = RPG_MONSTERS[nextMonsterIdx % RPG_MONSTERS.length];
    setPreset(nextPreset);
    setDeckTheme(nextTheme);
    setTimedMode(nextTimed);
    setRpgMode(nextRpg);
    setMonsterIdx(nextMonsterIdx);
    setMonsterHp(targetMonster.maxHp);
    setPlayerHp(100);
    setPlayerShield(0);
    setBattleLog(`Um ${targetMonster.name} surgiu! Combine pares para atacar.`);
    setCards(buildThemedMemoryDeck(nextPreset.pairs, nextTheme, nextRpg));
    setFlippedIds([]);
    setMoves(0);
    setCombo(0);
    setMaxCombo(0);
    setScore(0);
    setSeconds(0);
    setTimeLeft(nextPreset.timeLimitSec);
    setTimeUp(false);
    setLocked(false);
    casualSfx.switch();
  };

  const handleCardClick = (id: string) => {
    if (locked || allMatched || timeUp || rpgDefeat) return;
    const clicked = cards.find((c) => c.id === id);
    if (!clicked || clicked.flipped || clicked.matched) return;

    casualSfx.flip();
    const nextCards = cards.map((c) => (c.id === id ? { ...c, flipped: true } : c));
    const nextFlipped = [...flippedIds, id];
    setCards(nextCards);
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      setLocked(true);
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [idA, idB] = nextFlipped;
      const cardA = nextCards.find((c) => c.id === idA)!;
      const cardB = nextCards.find((c) => c.id === idB)!;

      if (cardA.symbol === cardB.symbol) {
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        setScore((s) => s + 100 * nextCombo);
        if (timedMode && nextCombo >= 2) {
          setTimeLeft((prev) => Math.min(preset.timeLimitSec, prev + 2));
        }

        let defeatedBoss = false;
        if (rpgMode) {
          if (cardA.rpgEffect === 'heal') {
            setPlayerHp((hp) => Math.min(100, hp + 22));
            setBattleLog('💚 Carta de Cura! +22 HP restaurados.');
          } else if (cardA.rpgEffect === 'shield') {
            setPlayerShield((sh) => Math.min(60, sh + 20));
            setBattleLog('🛡️ Carta de Escudo! +20 de barreira arcana.');
          } else {
            const dmg = 18 + nextCombo * 6;
            setMonsterHit(true);
            window.setTimeout(() => setMonsterHit(false), 320);
            const nextHp = Math.max(0, monsterHp - dmg);
            setMonsterHp(nextHp);
            setBattleLog(`⚡ Ataque elemental (${cardA.label}) causou ${dmg} de dano!`);
            if (nextHp <= 0) defeatedBoss = true;
          }
        }

        flipTimeoutRef.current = window.setTimeout(() => {
          const matched = nextCards.map((c) =>
            c.id === idA || c.id === idB ? { ...c, matched: true } : c
          );
          const boardCleared = matched.every((c) => c.matched);
          if (rpgMode && boardCleared && !defeatedBoss) {
            setCards(buildThemedMemoryDeck(preset.pairs, deckTheme, true));
            setBattleLog('✨ Novo baralho conjurado! Continue atacando o chefe!');
          } else {
            setCards(matched);
          }
          setFlippedIds([]);
          setLocked(false);
          if (defeatedBoss || (!rpgMode && boardCleared)) {
            casualSfx.victory();
            onComplete(nextMoves);
          } else {
            casualSfx.match();
          }
        }, 280);
      } else {
        setCombo(0);
        if (rpgMode) {
          const incoming = monster.atk;
          const absorbed = Math.min(playerShield, incoming);
          const dmgToHp = incoming - absorbed;
          setPlayerShield((sh) => Math.max(0, sh - absorbed));
          setPlayerHp((hp) => {
            const next = Math.max(0, hp - dmgToHp);
            if (next <= 0) casualSfx.defeat();
            return next;
          });
          setPlayerHit(true);
          window.setTimeout(() => setPlayerHit(false), 320);
          setBattleLog(
            absorbed > 0
              ? `💥 ${monster.name} atacou! Escudo absorveu ${absorbed}, você perdeu ${dmgToHp} HP.`
              : `💥 ${monster.name} contra-atacou e causou ${dmgToHp} de dano!`
          );
        }
        flipTimeoutRef.current = window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c) => (c.id === idA || c.id === idB ? { ...c, flipped: false } : c))
          );
          setFlippedIds([]);
          setLocked(false);
        }, 680);
      }
    }
  };

  const stars =
    moves <= preset.pairs + 4 ? 3 : moves <= preset.pairs * 2 ? 2 : 1;

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell w-full h-full flex items-center justify-center p-4 overflow-y-auto"
      style={{ imageRendering: 'pixelated', fontFamily: QUIME_PIXEL_FONT_STACK }}
    >
      <PixelPanel tone="wood" className="relative w-full max-w-2xl">
        {/* Header & Size Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b-2 border-[#593627]">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4" style={{ color: QUIME_PALETTE.uiGold }} />
            <div>
              <h3 className="text-base font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiCream }}>
                Mesa de Cartas · Alzheimer
              </h3>
              <p className="text-[10px]" style={{ color: QUIME_PALETTE.dirt[4] }}>Casa de Repouso</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {MEMORY_PRESETS.map((p) => (
              <PixelButton
                key={p.id}
                tone="violet"
                size="xs"
                active={preset.id === p.id}
                onClick={() => startDeck(p, deckTheme, timedMode, rpgMode)}
              >
                {p.label}
              </PixelButton>
            ))}
            {onExit && (
              <PixelButton tone="rose" size="xs" onClick={onExit} title="Voltar">
                <LogOut className="w-3 h-3" />
                Sair
              </PixelButton>
            )}
          </div>
        </div>

        {/* Deck Theme Selector + Contra o Relógio + Batalha RPG */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(MEMORY_DECKS) as MemoryDeckThemeId[]).map((id) => {
              const d = MEMORY_DECKS[id];
              return (
                <PixelButton
                  key={id}
                  tone="gold"
                  size="xs"
                  active={deckTheme === id}
                  onClick={() => startDeck(preset, id, timedMode, rpgMode)}
                >
                  {d.label}
                </PixelButton>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <AccessibleTooltip content="Modo Batalha RPG: pares causam dano elemental; cartas especiais concedem Cura e Escudo">
              <PixelButton
                tone="amber"
                size="xs"
                active={rpgMode}
                onClick={() => startDeck(preset, deckTheme, timedMode, !rpgMode)}
              >
                <Swords className="w-3.5 h-3.5" />
                Batalha RPG
              </PixelButton>
            </AccessibleTooltip>

            <AccessibleTooltip content="Contra o Relógio: vença antes do tempo zerar">
              <PixelButton
                tone="rose"
                size="xs"
                active={timedMode}
                onClick={() => startDeck(preset, deckTheme, !timedMode, rpgMode)}
              >
                <Clock className="w-3.5 h-3.5" />
                Relógio
              </PixelButton>
            </AccessibleTooltip>
          </div>
        </div>

        {/* RPG Battle Arena HUD */}
        {rpgMode && (
          <PixelPanel tone="amber" noPadding className="mb-3 p-3">
            <div className="flex items-center justify-between gap-3">
              {/* Player Status */}
              <div className={`flex-1 transition-transform ${playerHit ? 'translate-x-1' : ''}`}>
                <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                  <span className="flex items-center gap-1" style={{ color: QUIME_PALETTE.uiEmerald }}>
                    <Heart className="w-3.5 h-3.5" /> Herói
                  </span>
                  <span className="tabular-nums" style={{ color: QUIME_PALETTE.uiCream }}>
                    {playerHp}/100 {playerShield > 0 && <span style={{ color: QUIME_PALETTE.uiSky }}>+{playerShield}</span>}
                  </span>
                </div>
                <PixelProgressBar value={playerHp} max={100} tone="emerald" segments={10} height={10} />
              </div>

              {/* Monster Sprite */}
              <PixelPanel
                tone="wood"
                noPadding
                className={`px-2 py-1 text-2xl select-none transition-transform duration-200 ${
                  monsterHit ? 'scale-125 -rotate-12 brightness-150' : ''
                }`}
                style={{ filter: `drop-shadow(2px 2px 0px ${monster.accent})` }}
              >
                {monster.emoji}
              </PixelPanel>

              {/* Monster Status */}
              <div className="flex-1">
                <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                  <span className="truncate" style={{ color: QUIME_PALETTE.fire[3] }}>{monster.name}</span>
                  <span className="tabular-nums" style={{ color: QUIME_PALETTE.uiCream }}>
                    {monsterHp}/{monster.maxHp}
                  </span>
                </div>
                <PixelProgressBar value={monsterHp} max={monster.maxHp} tone="rose" segments={10} height={10} />
              </div>
            </div>
            <div className="mt-2 pt-1.5 border-t border-[#593627] text-[11px] text-center font-bold" style={{ color: QUIME_PALETTE.uiGold }}>
              {battleLog}
            </div>
          </PixelPanel>
        )}

        {/* Timed Mode Progress Bar */}
        {timedMode && (
          <div className="mb-3">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span style={{ color: QUIME_PALETTE.dirt[4] }}>
                Tempo restante (combos 2x+ concedem +2s)
              </span>
              <span
                className={`font-bold tabular-nums ${
                  timeLeft <= 10 ? 'animate-pulse' : ''
                }`}
                style={{ color: timeLeft <= 10 ? QUIME_PALETTE.uiRose : QUIME_PALETTE.uiGold }}
              >
                {timeLeft}s
              </span>
            </div>
            <PixelProgressBar
              value={timeLeft}
              max={preset.timeLimitSec}
              tone={timeLeft <= 10 ? 'rose' : timeLeft <= 25 ? 'gold' : 'emerald'}
              segments={14}
              height={10}
            />
          </div>
        )}

        {/* Live Telemetry */}
        <div className="grid grid-cols-4 gap-2 mb-3 text-center text-xs">
          <PixelPanel tone="wood" noPadding className="py-1.5">
            <div className="text-[10px] uppercase" style={{ color: QUIME_PALETTE.dirt[4] }}>Jogadas</div>
            <div className="font-black tabular-nums" style={{ color: QUIME_PALETTE.uiCream }}>{moves}</div>
          </PixelPanel>
          <PixelPanel tone="wood" noPadding className="py-1.5">
            <div className="text-[10px] uppercase" style={{ color: QUIME_PALETTE.dirt[4] }}>
              {timedMode ? 'Restante' : 'Tempo'}
            </div>
            <div
              className="font-black tabular-nums"
              style={{ color: timedMode && timeLeft <= 10 ? QUIME_PALETTE.uiRose : QUIME_PALETTE.uiCream }}
            >
              {timedMode ? `${timeLeft}s` : `${seconds}s`}
            </div>
          </PixelPanel>
          <PixelPanel tone="wood" noPadding className="py-1.5">
            <div className="text-[10px] uppercase" style={{ color: QUIME_PALETTE.dirt[4] }}>Pontos</div>
            <div className="font-black flex items-center justify-center gap-1 tabular-nums" style={{ color: QUIME_PALETTE.uiGold }}>
              <span>{score}</span>
              {combo >= 2 && (
                <PixelBadge tone="amber">
                  <Flame className="w-2.5 h-2.5" />
                  {combo}x
                </PixelBadge>
              )}
            </div>
          </PixelPanel>
          <PixelPanel tone="wood" noPadding className="py-1.5">
            <div className="text-[10px] uppercase" style={{ color: QUIME_PALETTE.dirt[4] }}>Recorde</div>
            <div className="font-black tabular-nums" style={{ color: QUIME_PALETTE.uiEmerald }}>
              {bestMoves > 0 ? `${bestMoves} jog.` : '—'}
            </div>
          </PixelPanel>
        </div>

        {/* Pixel-Art Felt Card Table + 3D Flip Card Grid */}
        <div
          className={`p-2.5 bg-[#3A261E] border-2 border-[#825036] shadow-[4px_4px_0_0_#181425] grid ${preset.colsClass} gap-2.5`}
          style={{ perspective: '1000px' }}
        >
          {cards.map((card) => {
            const revealed = card.flipped || card.matched;
            return (
              <button
                key={card.id}
                type="button"
                disabled={timeUp || rpgDefeat}
                onClick={() => handleCardClick(card.id)}
                className="relative aspect-square rounded-none cursor-pointer focus:outline-none disabled:cursor-not-allowed"
                style={{
                  transformStyle: 'preserve-3d',
                  transition: 'transform 300ms steps(6)',
                  transform: revealed ? 'rotateY(180deg)' : 'rotateY(0deg)',
                }}
              >
                {/* Pixel Card Back */}
                <div
                  className={`absolute inset-0 rounded-none ${activeDeck.backBg} border-2 ${activeDeck.backBorder} flex items-center justify-center shadow-[3px_3px_0_0_#181425]`}
                  style={{ backfaceVisibility: 'hidden' }}
                >
                  <div
                    className="w-[82%] h-[82%] border flex items-center justify-center"
                    style={{
                      borderColor: hexWithAlpha(QUIME_PALETTE.uiCream, 0.2),
                      backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.35),
                    }}
                  >
                    <PixelCardBackCrest accentColor={activeDeck.accentColor} />
                  </div>
                </div>

                {/* Pixel Card Front */}
                <div
                  className={`absolute inset-0 rounded-none border-2 flex flex-col items-center justify-center shadow-[3px_3px_0_0_#181425] transition-colors ${
                    card.matched
                      ? 'bg-[#133126] border-[#4FD17B]'
                      : card.rpgEffect === 'heal'
                        ? 'bg-[#1B4737] border-[#4FD17B]'
                        : card.rpgEffect === 'shield'
                          ? 'bg-[#162742] border-[#5EC5F2]'
                          : 'bg-[#242038] border-[#B3784C]'
                  }`}
                  style={{
                    backfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                  }}
                >
                  <span
                    className="pointer-events-none absolute inset-1 border"
                    style={{ borderColor: hexWithAlpha(QUIME_PALETTE.uiCream, 0.14) }}
                  />
                  {rpgMode && card.rpgEffect && card.rpgEffect !== 'attack' && (
                    <span
                      className={`absolute top-1 right-1 px-1 py-0.5 rounded-none border border-[#181425] text-[8px] font-black uppercase ${
                        card.rpgEffect === 'heal'
                          ? 'bg-[#4FD17B] text-[#181425]'
                          : 'bg-[#5EC5F2] text-[#181425]'
                      }`}
                    >
                      {card.rpgEffect === 'heal' ? 'Cura' : 'Escudo'}
                    </span>
                  )}
                  <span
                    className="text-3xl leading-none"
                    style={{
                      color: card.color,
                      filter: `drop-shadow(2px 2px 0 ${QUIME_PALETTE.inkDeep})`,
                    }}
                  >
                    {card.symbol}
                  </span>
                  <span className="mt-1 text-[10px] font-bold uppercase tracking-tight" style={{ color: QUIME_PALETTE.uiCream }}>
                    {card.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* RPG Defeat Banner */}
        {rpgDefeat && (
          <PixelPanel tone="rose" className="mt-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-black" style={{ color: QUIME_PALETTE.uiRose }}>Derrotado por {monster.name}!</div>
              <div className="text-xs" style={{ color: QUIME_PALETTE.uiCream }}>
                {score} pontos · maior combo {maxCombo}x
              </div>
            </div>
            <PixelButton tone="rose" active onClick={() => startDeck(preset, deckTheme, timedMode, true, monsterIdx)}>
              <RotateCcw className="w-3.5 h-3.5" />
              Revanche
            </PixelButton>
          </PixelPanel>
        )}

        {/* Time Up Banner */}
        {timeUp && !allMatched && !rpgDefeat && (
          <PixelPanel tone="rose" className="mt-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-black" style={{ color: QUIME_PALETTE.uiRose }}>Tempo Esgotado!</div>
              <div className="text-xs" style={{ color: QUIME_PALETTE.uiCream }}>
                {score} pontos · maior combo {maxCombo}x
              </div>
            </div>
            <PixelButton tone="rose" active onClick={() => startDeck(preset, deckTheme, timedMode, rpgMode)}>
              <RotateCcw className="w-3.5 h-3.5" />
              Tentar Novamente
            </PixelButton>
          </PixelPanel>
        )}

        {/* Victory Banner */}
        {allMatched && (
          <PixelPanel tone="emerald" className="mt-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-black" style={{ color: QUIME_PALETTE.uiEmerald }}>
                {rpgMode ? `${monster.name} Derrotado!` : 'Memória Completa!'} {'★'.repeat(stars)}
                {'☆'.repeat(3 - stars)}
              </div>
              <div className="text-xs" style={{ color: QUIME_PALETTE.uiCream }}>
                {moves} jogadas · {seconds}s · {score} pts · Combo máx. {maxCombo}x
              </div>
            </div>
            <PixelButton
              tone="emerald"
              active
              onClick={() =>
                startDeck(preset, deckTheme, timedMode, rpgMode, rpgMode ? monsterIdx + 1 : monsterIdx)
              }
            >
              {rpgMode ? 'Próximo Chefe' : 'Jogar Novamente'}
            </PixelButton>
          </PixelPanel>
        )}
      </PixelPanel>
    </div>
  );
}

export default MemoryGamePanel;
