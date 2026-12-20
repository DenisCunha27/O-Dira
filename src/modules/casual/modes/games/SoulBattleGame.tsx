import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Heart,
  Package,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { QuimeAvatarConfig } from '../../../../core/types/vault';
import { KANTO_151 } from '../../../../core/data/kanto151';
import { KantoSpriteRenderer } from './KantoSpriteRenderer';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  coloredOutlineFor,
  hexWithAlpha,
  hueShiftShade,
  pxOutlineRect,
  pxRect,
  pxShadowOval,
  pxStepHalo,
  setupCrispContext,
} from '../../quime/quimePixelSystem';
import {
  PixelBadge,
  PixelButton,
  PixelPanel,
  PixelProgressBar,
} from '../../quime/QuimePixelUi';

export interface SoulWorldEncounter {
  id: string;
  name: string;
  subtitle: string;
  hp: number;
  accentColor: string;
}

export interface SoulHeroInput {
  id: string;
  name: string;
  speciesId: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  typeColor?: string;
}

export interface SoulEnemyInput {
  id: string;
  name: string;
  title?: string;
  maxHp: number;
  color: string;
  speciesId?: string;
  emoji?: string;
  patterns?: AttackPattern[];
}

export interface SoulBattleGamePanelProps {
  wins: number;
  onWin: (mode: 'pacifist' | 'fighter', bossName: string) => void;
  onDefeat?: () => void;
  onNotify?: (msg: string) => void;
  playerAvatar?: QuimeAvatarConfig;
  heroParty?: SoulHeroInput[];
  customEnemies?: SoulEnemyInput[];
  worldEncounter?: SoulWorldEncounter;
  onExit?: () => void;
}

type AttackPattern = 'bones' | 'spears' | 'soundwaves' | 'lasers' | 'stars' | 'void_rings';
type Phase = 'hero_select' | 'fight_bar' | 'act_menu' | 'skill_menu' | 'item_menu' | 'enemy_dodge' | 'victory' | 'defeat';

interface HeroState {
  id: string;
  name: string;
  speciesId: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  color: string;
  defending: boolean;
}

interface EnemyState {
  id: string;
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  mercy: number;
  color: string;
  speciesId?: string;
  emoji: string;
  patterns: AttackPattern[];
  spared: boolean;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  kind: AttackPattern;
  age: number;
  maxAge: number;
  grazed?: boolean;
}

interface GrazeSpark {
  x: number;
  y: number;
  life: number;
}

interface EncounterPreset {
  id: string;
  label: string;
  enemies: SoulEnemyInput[];
}

const SPECIES_MAP = new Map(KANTO_151.map((s) => [s.id, s]));

const HERO_COLORS = [QUIME_PALETTE.uiSky, QUIME_PALETTE.uiRose, QUIME_PALETTE.uiGold] as const;

const DEFAULT_HEROES: SoulHeroInput[] = [
  { id: 'h1', name: 'Pikachu', speciesId: 'pikachu', hp: 85, maxHp: 85, atk: 24, def: 12, typeColor: QUIME_PALETTE.uiGold },
  { id: 'h2', name: 'Bulbasaur', speciesId: 'bulbasaur', hp: 95, maxHp: 95, atk: 20, def: 16, typeColor: QUIME_PALETTE.uiEmerald },
  { id: 'h3', name: 'Charmander', speciesId: 'charmander', hp: 82, maxHp: 82, atk: 26, def: 11, typeColor: QUIME_PALETTE.uiAmber },
];

const BUILTIN_ENCOUNTERS: EncounterPreset[] = [
  {
    id: 'ossuary',
    label: 'Guardião Ossuário & Sentinelas',
    enemies: [
      { id: 'sk1', name: 'Caveirinha A', title: 'Escudeiro', maxHp: 65, color: '#94A3B8', emoji: '🦴', patterns: ['bones'] },
      { id: 'ossuary', name: 'Guardião Ossuário', title: 'Sentinela das Catacumbas', maxHp: 130, color: '#38BDF8', emoji: '💀', patterns: ['bones', 'soundwaves'] },
      { id: 'sk2', name: 'Caveirinha B', title: 'Arqueiro', maxHp: 65, color: '#94A3B8', emoji: '🦴', patterns: ['spears'] },
    ],
  },
  {
    id: 'valkyrie',
    label: 'Valquíria & Guarda Astral',
    enemies: [
      { id: 'vg1', name: 'Lança Prata', title: 'Vanguarda', maxHp: 80, color: '#FBBF24', emoji: '🗡️', patterns: ['spears'] },
      { id: 'valkyrie', name: 'Valquíria Astral', title: 'Capitã da Guarda', maxHp: 160, color: '#F59E0B', emoji: '🛡️', patterns: ['spears', 'lasers', 'stars'] },
    ],
  },
  {
    id: 'abyss_symphony',
    label: 'Sinfonia do Abismo',
    enemies: [
      { id: 'note1', name: 'Eco Dissonante', title: 'Coro', maxHp: 75, color: '#C084FC', emoji: '🎵', patterns: ['soundwaves'] },
      { id: 'abyss', name: 'Maestro do Abismo', title: 'Regente Sombrio', maxHp: 185, color: '#A855F7', emoji: '🎭', patterns: ['soundwaves', 'void_rings', 'lasers'] },
      { id: 'note2', name: 'Eco Rítmico', title: 'Coro', maxHp: 75, color: '#EC4899', emoji: '🎶', patterns: ['stars'] },
    ],
  },
];

function drawPixelHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string, size = 12) {
  const s = Math.max(1, Math.round(size / 8));
  const rows = [
    [0, 1, 1, 0, 0, 1, 1, 0],
    [1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1],
    [0, 1, 1, 1, 1, 1, 1, 0],
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 0, 0, 1, 1, 0, 0, 0],
  ];
  const ox = Math.round(cx - (8 * s) / 2);
  const oy = Math.round(cy - (rows.length * s) / 2);
  const outline = coloredOutlineFor(color);
  const highlight = hueShiftShade(color, 0.45);

  // Sel-out escuro (1 passo de pixel ao redor)
  ctx.fillStyle = outline;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c]) {
        ctx.fillRect(ox + c * s - 1, oy + r * s, s + 2, s);
        ctx.fillRect(ox + c * s, oy + r * s - 1, s, s + 2);
      }
    }
  }

  ctx.fillStyle = color;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c]) {
        ctx.fillRect(ox + c * s, oy + r * s, s, s);
      }
    }
  }

  // Brilho quente superior esquerdo (hue shifting)
  ctx.fillStyle = highlight;
  ctx.fillRect(ox + s, oy + s, s, s);
  ctx.fillRect(ox + s * 2, oy + s, s, s);
}

export function SoulBattleGamePanel({
  wins,
  onWin,
  onDefeat,
  onNotify,
  heroParty,
  customEnemies,
  worldEncounter,
  onExit,
}: SoulBattleGamePanelProps) {
  const [encounterIdx, setEncounterIdx] = useState(0);
  const [muted, setMuted] = useState(false);

  const initialEnemies: EnemyState[] = useMemo(() => {
    const src: SoulEnemyInput[] = customEnemies && customEnemies.length > 0
      ? customEnemies
      : worldEncounter
        ? [
            { id: `${worldEncounter.id}_g1`, name: 'Sombra Eco', title: 'Guardião', maxHp: Math.round(worldEncounter.hp * 0.55), color: '#94A3B8', emoji: '👻', patterns: ['stars', 'soundwaves'] },
            { id: worldEncounter.id, name: worldEncounter.name, title: worldEncounter.subtitle, maxHp: worldEncounter.hp, color: worldEncounter.accentColor, emoji: '⚔️', patterns: ['bones', 'spears', 'void_rings', 'lasers'] },
          ]
        : BUILTIN_ENCOUNTERS[encounterIdx].enemies;

    return src.map((e) => ({
      id: e.id,
      name: e.name,
      title: e.title ?? 'Inimigo Astral',
      hp: e.maxHp,
      maxHp: e.maxHp,
      mercy: 0,
      color: e.color,
      speciesId: e.speciesId,
      emoji: e.emoji ?? '✦',
      patterns: e.patterns ?? ['stars', 'spears', 'void_rings'],
      spared: false,
    }));
  }, [customEnemies, encounterIdx, worldEncounter]);

  const initialHeroes: HeroState[] = useMemo(() => {
    const src = heroParty && heroParty.length > 0 ? heroParty.slice(0, 3) : DEFAULT_HEROES;
    return src.map((h, i) => ({
      id: h.id,
      name: h.name,
      speciesId: h.speciesId,
      hp: Math.max(1, h.hp),
      maxHp: Math.max(1, h.maxHp),
      atk: h.atk,
      def: h.def,
      color: h.typeColor ?? HERO_COLORS[i % HERO_COLORS.length],
      defending: false,
    }));
  }, [heroParty]);

  const [heroes, setHeroes] = useState<HeroState[]>(initialHeroes);
  const [enemies, setEnemies] = useState<EnemyState[]>(initialEnemies);
  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const [targetEnemyIdx, setTargetEnemyIdx] = useState(0);
  const [tp, setTp] = useState(20); // Tension Points 0-100
  const [phase, setPhase] = useState<Phase>('hero_select');
  const [items, setItems] = useState({ pizza: 2, potion: 3 });
  const [log, setLog] = useState('Um grupo hostil bloqueia o caminho! Comande seus 3 heróis.');
  const [dodgeTimer, setDodgeTimer] = useState(0);
  const [barCursor, setBarCursor] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const soulRef = useRef({ x: 220, y: 120, invuln: 0 });
  const pointerTargetRef = useRef<{ x: number; y: number } | null>(null);
  const trailRef = useRef<Array<{ x: number; y: number }>>([]);
  const sparksRef = useRef<GrazeSpark[]>([]);
  const keysRef = useRef<Set<string>>(new Set());
  const bulletsRef = useRef<Bullet[]>([]);
  const heroesRef = useRef(heroes);
  const enemiesRef = useRef(enemies);
  const tpRef = useRef(tp);

  useEffect(() => {
    heroesRef.current = heroes;
  }, [heroes]);
  useEffect(() => {
    enemiesRef.current = enemies;
  }, [enemies]);
  useEffect(() => {
    tpRef.current = tp;
  }, [tp]);

  const playTone = useCallback(
    (freq: number, dur = 0.08, type: OscillatorType = 'square') => {
      if (muted) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.value = 0.06;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + dur);
        osc.onended = () => void ctx.close();
      } catch {
        // ignore audio errors
      }
    },
    [muted]
  );

  const resetBattle = useCallback(() => {
    setHeroes(initialHeroes);
    setEnemies(initialEnemies);
    setActiveHeroIdx(0);
    setTargetEnemyIdx(0);
    setTp(20);
    setItems({ pizza: 2, potion: 3 });
    setPhase('hero_select');
    setLog('Encontro iniciado! Escolha a ação de cada herói.');
  }, [initialEnemies, initialHeroes]);

  // Ensure targetEnemyIdx points to an active enemy
  useEffect(() => {
    const aliveIdx = enemies.findIndex((e) => e.hp > 0 && !e.spared);
    if (aliveIdx >= 0 && (enemies[targetEnemyIdx]?.hp <= 0 || enemies[targetEnemyIdx]?.spared)) {
      setTargetEnemyIdx(aliveIdx);
    }
  }, [enemies, targetEnemyIdx]);

  const checkWinOrAdvanceTurn = useCallback(
    (nextEnemies: EnemyState[], modeUsed: 'fighter' | 'pacifist', msgPrefix: string) => {
      const remaining = nextEnemies.some((e) => e.hp > 0 && !e.spared);
      if (!remaining) {
        setPhase('victory');
        setLog(`${msgPrefix} Todos os inimigos foram vencidos!`);
        playTone(660, 0.2, 'triangle');
        onWin(modeUsed, nextEnemies[0]?.name ?? 'Inimigos');
        return;
      }

      // Advance to next alive hero, or start enemy bullet-hell!
      const curHeroes = heroesRef.current;
      let nextH = -1;
      for (let i = activeHeroIdx + 1; i < curHeroes.length; i++) {
        if (curHeroes[i].hp > 0) {
          nextH = i;
          break;
        }
      }
      if (nextH >= 0) {
        setActiveHeroIdx(nextH);
        setPhase('hero_select');
        setLog(`${msgPrefix} Agora comande ${curHeroes[nextH].name}!`);
      } else {
        setActiveHeroIdx(0);
        setPhase('enemy_dodge');
        setDodgeTimer(5.8);
        bulletsRef.current = [];
        sparksRef.current = [];
        soulRef.current = { x: 220, y: 120, invuln: 0 };
        setLog(`${msgPrefix} Desvie dos ataques com WASD / Setas!`);
      }
    },
    [activeHeroIdx, onWin, playTone]
  );

  // Fight bar animation
  useEffect(() => {
    if (phase !== 'fight_bar') return;
    let cursor = 0;
    let dir = 1;
    const id = window.setInterval(() => {
      cursor += dir * 3.8;
      if (cursor >= 100) {
        cursor = 100;
        dir = -1;
      } else if (cursor <= 0) {
        cursor = 0;
        dir = 1;
      }
      setBarCursor(cursor);
    }, 16);
    return () => window.clearInterval(id);
  }, [phase]);

  const executeFightStrike = () => {
    const hero = heroes[activeHeroIdx] ?? heroes[0];
    const distFromCenter = Math.abs(barCursor - 50) / 50;
    const mult = Math.max(0.45, 1.45 - distFromCenter);
    const dmg = Math.max(10, Math.round((hero.atk * 1.15) * mult));
    const isCrit = distFromCenter < 0.14;
    playTone(isCrit ? 520 : 340, 0.1, 'sawtooth');

    setTp((t) => Math.min(100, t + (isCrit ? 14 : 8)));
    const nextEnemies = enemies.map((e, idx) =>
      idx === targetEnemyIdx ? { ...e, hp: Math.max(0, e.hp - dmg) } : e
    );
    setEnemies(nextEnemies);
    checkWinOrAdvanceTurn(
      nextEnemies,
      'fighter',
      `${hero.name} atacou ${enemies[targetEnemyIdx]?.name} (-${dmg} HP${isCrit ? ' CRÍTICO!' : ''})!`
    );
  };

  const handleHeroDefend = () => {
    const hero = heroes[activeHeroIdx];
    const nextHeroes = heroes.map((h, i) => (i === activeHeroIdx ? { ...h, defending: true } : h));
    setHeroes(nextHeroes);
    heroesRef.current = nextHeroes;
    setTp((t) => Math.min(100, t + 16));
    playTone(440, 0.08, 'sine');
    checkWinOrAdvanceTurn(enemies, 'pacifist', `${hero.name} defendeu (+16% TP)!`);
  };

  const handleHeroAct = (mercyGain: number, text: string) => {
    const hero = heroes[activeHeroIdx];
    setTp((t) => Math.min(100, t + 10));
    const nextEnemies = enemies.map((e, idx) =>
      idx === targetEnemyIdx ? { ...e, mercy: Math.min(100, e.mercy + mercyGain) } : e
    );
    setEnemies(nextEnemies);
    playTone(580, 0.1, 'triangle');
    checkWinOrAdvanceTurn(nextEnemies, 'pacifist', `${hero.name}: ${text}`);
  };

  const handleHeroSpare = () => {
    const target = enemies[targetEnemyIdx];
    if (!target || target.mercy < 100) {
      onNotify?.('A barra de Poupar precisa estar em 100%!');
      return;
    }
    const nextEnemies = enemies.map((e, idx) =>
      idx === targetEnemyIdx ? { ...e, spared: true } : e
    );
    setEnemies(nextEnemies);
    playTone(680, 0.12, 'triangle');
    checkWinOrAdvanceTurn(nextEnemies, 'pacifist', `${target.name} foi poupado!`);
  };

  const handleSkill = (skill: 'burst' | 'heal_all' | 'pacify_all') => {
    const hero = heroes[activeHeroIdx];
    if (skill === 'burst') {
      if (tp < 32) return;
      setTp((t) => t - 32);
      const dmg = Math.round(hero.atk * 2.1);
      const nextEnemies = enemies.map((e, idx) =>
        idx === targetEnemyIdx ? { ...e, hp: Math.max(0, e.hp - dmg) } : e
      );
      setEnemies(nextEnemies);
      playTone(620, 0.15, 'sawtooth');
      checkWinOrAdvanceTurn(nextEnemies, 'fighter', `${hero.name} usou Rude Buster (-${dmg} HP)!`);
    } else if (skill === 'heal_all') {
      if (tp < 35) return;
      setTp((t) => t - 35);
      const nextHeroes = heroes.map((h) => ({
        ...h,
        hp: h.hp > 0 ? Math.min(h.maxHp, h.hp + 28) : Math.round(h.maxHp * 0.35),
      }));
      setHeroes(nextHeroes);
      heroesRef.current = nextHeroes;
      playTone(720, 0.15, 'sine');
      checkWinOrAdvanceTurn(enemies, 'pacifist', `${hero.name} usou Oração em Grupo (+28 HP a todos)!`);
    } else {
      if (tp < 25) return;
      setTp((t) => t - 25);
      const nextEnemies = enemies.map((e) =>
        e.hp > 0 && !e.spared ? { ...e, mercy: Math.min(100, e.mercy + 35) } : e
      );
      setEnemies(nextEnemies);
      playTone(540, 0.14, 'triangle');
      checkWinOrAdvanceTurn(nextEnemies, 'pacifist', `${hero.name} usou Canção Serena (+35% Mercy em todos)!`);
    }
  };

  const handleUseItem = (kind: 'pizza' | 'potion') => {
    if (items[kind] <= 0) return;
    const healAmt = kind === 'pizza' ? 45 : 28;
    setItems((prev) => ({ ...prev, [kind]: prev[kind] - 1 }));
    const nextHeroes = heroes.map((h, i) =>
      i === activeHeroIdx ? { ...h, hp: Math.min(h.maxHp, h.hp + healAmt) } : h
    );
    setHeroes(nextHeroes);
    heroesRef.current = nextHeroes;
    playTone(620, 0.1, 'sine');
    checkWinOrAdvanceTurn(
      enemies,
      'pacifist',
      `${heroes[activeHeroIdx].name} usou ${kind === 'pizza' ? 'Pizza' : 'Poção'} (+${healAmt} HP)!`
    );
  };

  // Keyboard listeners for bullet-hell & Fight bar Space
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keysRef.current.add(e.key.toLowerCase());
      if (phase === 'fight_bar' && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        executeFightStrike();
      }
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  });

  // Main 60fps Deltarune Bullet-Hell + Astral Stage Canvas Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let spawnAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const W = canvas.width;
          const H = canvas.height;
          setupCrispContext(ctx);

          // Deltarune animated astral grid background (pixel-crisp orthogonal strips)
          pxRect(ctx, 0, 0, W, H, QUIME_PALETTE.uiBg);

          const gridOffset = Math.round((now / 45) % 28);
          const gridColor = hexWithAlpha(QUIME_PALETTE.uiViolet, 0.16);
          for (let gx = -28; gx < W + 28; gx += 28) {
            pxRect(ctx, gx + gridOffset, 0, 1, H, gridColor);
          }
          for (let gy = -28; gy < H + 28; gy += 28) {
            pxRect(ctx, 0, gy + gridOffset, W, 1, gridColor);
          }

          // Bullet-hell box (9-slice pixel frame)
          const boxX = 95;
          const boxY = 20;
          const boxW = 250;
          const boxH = 175;
          const boxBorder = phase === 'enemy_dodge' ? QUIME_PALETTE.uiCream : QUIME_PALETTE.uiViolet;
          pxOutlineRect(ctx, boxX - 2, boxY - 2, boxW + 4, boxH + 4, QUIME_PALETTE.inkDeep, QUIME_PALETTE.night[0], boxBorder, 2);
          pxRect(ctx, boxX, boxY, boxW, 2, boxBorder);
          pxRect(ctx, boxX, boxY + boxH - 2, boxW, 2, boxBorder);
          pxRect(ctx, boxX, boxY, 2, boxH, boxBorder);
          pxRect(ctx, boxX + boxW - 2, boxY, 2, boxH, boxBorder);

          // Halo pixelado sutil no centro da caixa astral
          pxStepHalo(ctx, boxX + boxW / 2, boxY + boxH / 2, 46, QUIME_PALETTE.uiViolet, 2, 0.35);

          if (phase === 'enemy_dodge') {
            // Soul movement
            const spd = 165;
            let vx = 0;
            let vy = 0;
            const k = keysRef.current;
            if (k.has('arrowup') || k.has('w')) vy -= 1;
            if (k.has('arrowdown') || k.has('s')) vy += 1;
            if (k.has('arrowleft') || k.has('a')) vx -= 1;
            if (k.has('arrowright') || k.has('d')) vx += 1;
            if (vx !== 0 || vy !== 0) {
              const len = Math.hypot(vx, vy);
              soulRef.current.x = Math.max(boxX + 10, Math.min(boxX + boxW - 10, soulRef.current.x + (vx / len) * spd * dt));
              soulRef.current.y = Math.max(boxY + 10, Math.min(boxY + boxH - 10, soulRef.current.y + (vy / len) * spd * dt));
            } else if (pointerTargetRef.current) {
              const dx = pointerTargetRef.current.x - soulRef.current.x;
              const dy = pointerTargetRef.current.y - soulRef.current.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 2) {
                const step = Math.min(dist, spd * 1.35 * dt);
                soulRef.current.x = Math.max(boxX + 10, Math.min(boxX + boxW - 10, soulRef.current.x + (dx / dist) * step));
                soulRef.current.y = Math.max(boxY + 10, Math.min(boxY + boxH - 10, soulRef.current.y + (dy / dist) * step));
              }
            }
            if (soulRef.current.invuln > 0) soulRef.current.invuln -= dt;

            // Integer trail
            trailRef.current.unshift({ x: Math.round(soulRef.current.x), y: Math.round(soulRef.current.y) });
            if (trailRef.current.length > 7) trailRef.current.pop();
            trailRef.current.forEach((pt, idx) => {
              drawPixelHeart(ctx, pt.x, pt.y, hexWithAlpha(QUIME_PALETTE.uiRose, (1 - idx / 7) * 0.38), 10);
            });

            // Spawn patterns from active enemies
            spawnAccum += dt;
            if (spawnAccum >= 0.34) {
              spawnAccum = 0;
              const activeEn = enemiesRef.current.filter((e) => e.hp > 0 && !e.spared);
              const picker = activeEn[Math.floor(Math.random() * Math.max(1, activeEn.length))];
              const pat = picker?.patterns[Math.floor(Math.random() * picker.patterns.length)] ?? 'stars';

              if (pat === 'stars' || pat === 'soundwaves') {
                const sx = boxX + 16 + Math.random() * (boxW - 32);
                bulletsRef.current.push({
                  x: sx,
                  y: boxY + 4,
                  vx: (Math.random() - 0.5) * 48,
                  vy: 95 + Math.random() * 45,
                  w: 8,
                  h: 8,
                  kind: pat,
                  age: 0,
                  maxAge: 3.5,
                });
              } else if (pat === 'void_rings') {
                for (let a = 0; a < 6; a++) {
                  const ang = (a / 6) * Math.PI * 2 + now / 500;
                  bulletsRef.current.push({
                    x: boxX + boxW / 2,
                    y: boxY + 26,
                    vx: Math.cos(ang) * 85,
                    vy: Math.sin(ang) * 85,
                    w: 8,
                    h: 8,
                    kind: 'void_rings',
                    age: 0,
                    maxAge: 3.2,
                  });
                }
              } else {
                const fromLeft = Math.random() < 0.5;
                const sy = boxY + 18 + Math.random() * (boxH - 36);
                bulletsRef.current.push({
                  x: fromLeft ? boxX + 4 : boxX + boxW - 12,
                  y: sy,
                  vx: fromLeft ? 135 : -135,
                  vy: 0,
                  w: 14,
                  h: 6,
                  kind: pat,
                  age: 0,
                  maxAge: 3.2,
                });
              }
            }

            // Update & draw crisp pixel bullets + Graze + Hit
            const nextBullets: Bullet[] = [];
            for (const b of bulletsRef.current) {
              b.age += dt;
              b.x += b.vx * dt;
              b.y += b.vy * dt;
              if (b.age > b.maxAge || b.x < boxX - 20 || b.x > boxX + boxW + 20 || b.y < boxY - 20 || b.y > boxY + boxH + 20) {
                continue;
              }
              nextBullets.push(b);

              const bulletColor =
                b.kind === 'void_rings'
                  ? QUIME_PALETTE.uiViolet
                  : b.kind === 'stars'
                    ? QUIME_PALETTE.uiGold
                    : QUIME_PALETTE.uiCream;
              pxOutlineRect(
                ctx,
                b.x,
                b.y,
                b.w,
                b.h,
                bulletColor,
                coloredOutlineFor(bulletColor),
                hueShiftShade(bulletColor, 0.35),
                1
              );

              const dist = Math.hypot(soulRef.current.x - (b.x + b.w / 2), soulRef.current.y - (b.y + b.h / 2));
              if (dist < 9 && soulRef.current.invuln <= 0) {
                soulRef.current.invuln = 0.75;
                playTone(150, 0.14, 'sawtooth');
                const alive = heroesRef.current.filter((h) => h.hp > 0);
                const victim = alive[Math.floor(Math.random() * alive.length)];
                if (victim) {
                  const dmg = victim.defending ? 6 : 13;
                  const updated = heroesRef.current.map((h) =>
                    h.id === victim.id ? { ...h, hp: Math.max(0, h.hp - dmg) } : h
                  );
                  heroesRef.current = updated;
                  setHeroes(updated);
                  if (updated.every((h) => h.hp <= 0)) {
                    setPhase('defeat');
                    setLog('Todos os heróis caíram...');
                    onDefeat?.();
                  }
                }
              } else if (dist < 22 && !b.grazed) {
                b.grazed = true;
                setTp((t) => Math.min(100, t + 3));
                sparksRef.current.push({ x: Math.round(soulRef.current.x), y: Math.round(soulRef.current.y), life: 0.35 });
                playTone(880, 0.04, 'sine');
              }
            }
            bulletsRef.current = nextBullets;

            // Pixel-crisp stepped graze sparks (ZERO ctx.arc!)
            sparksRef.current = sparksRef.current.filter((s) => {
              s.life -= dt;
              if (s.life <= 0) return false;
              const radius = Math.round((0.35 - s.life) * 44 + 6);
              const sparkColor = hexWithAlpha(QUIME_PALETTE.uiGold, Math.min(1, s.life * 2.5));
              pxStepHalo(ctx, s.x, s.y, radius, QUIME_PALETTE.uiGold, 2, Math.min(1, s.life * 2.4));
              pxRect(ctx, s.x - radius, s.y - 1, 3, 3, sparkColor);
              pxRect(ctx, s.x + radius - 2, s.y - 1, 3, 3, sparkColor);
              pxRect(ctx, s.x - 1, s.y - radius, 3, 3, sparkColor);
              pxRect(ctx, s.x - 1, s.y + radius - 2, 3, 3, sparkColor);
              return true;
            });

            // Draw Soul Heart + subtle contact shadow
            pxShadowOval(ctx, soulRef.current.x, soulRef.current.y + 8, 5, 2, QUIME_PALETTE.inkShadowStrong, 1);
            if (soulRef.current.invuln <= 0 || Math.floor(now / 70) % 2 === 0) {
              drawPixelHeart(ctx, soulRef.current.x, soulRef.current.y, QUIME_PALETTE.uiRose, 12);
            }
          } else {
            // Idle soul heart in center with contact shadow
            pxShadowOval(ctx, boxX + boxW / 2, boxY + boxH / 2 + 10, 7, 2, QUIME_PALETTE.inkShadowStrong, 1);
            drawPixelHeart(ctx, boxX + boxW / 2, boxY + boxH / 2, QUIME_PALETTE.uiRose, 14);
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [onDefeat, phase, playTone]);

  // Dodge phase countdown
  useEffect(() => {
    if (phase !== 'enemy_dodge') return;
    const id = window.setInterval(() => {
      setDodgeTimer((t) => {
        if (t <= 0.1) {
          const resetDef = heroesRef.current.map((h) => ({ ...h, defending: false }));
          setHeroes(resetDef);
          heroesRef.current = resetDef;
          const firstAlive = Math.max(0, resetDef.findIndex((h) => h.hp > 0));
          setActiveHeroIdx(firstAlive);
          setPhase('hero_select');
          setLog(`Turno livre! Comande ${resetDef[firstAlive]?.name ?? 'seu time'}.`);
          return 0;
        }
        return Number((t - 0.1).toFixed(1));
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [phase]);

  const activeHero = heroes[activeHeroIdx] ?? heroes[0];
  const targetEnemy = enemies[targetEnemyIdx] ?? enemies[0];

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell h-full w-full flex flex-col p-3 sm:p-4 overflow-y-auto select-none"
      style={{
        imageRendering: 'pixelated',
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiBg,
        color: QUIME_PALETTE.uiCream,
      }}
    >
      {/* Header */}
      <PixelPanel
        noPadding
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 mb-2"
        tone="violet"
      >
        <div className="flex items-center gap-2 flex-wrap">
          {onExit && (
            <PixelButton tone="amber" size="xs" onClick={onExit}>
              <ArrowLeft className="w-4 h-4" />
            </PixelButton>
          )}
          <Heart className="w-4 h-4 shrink-0" style={{ color: QUIME_PALETTE.uiRose, fill: QUIME_PALETTE.uiRose }} />
          <span className="text-xs sm:text-sm font-bold tracking-wide" style={{ color: QUIME_PALETTE.uiCream }}>
            CONTO DE BAIXO · DELTARUNE
          </span>
          <PixelBadge tone="violet">Vitórias: {wins}</PixelBadge>
        </div>

        <div className="flex items-center gap-2">
          {!customEnemies && !worldEncounter && (
            <select
              value={encounterIdx}
              onChange={(e) => {
                setEncounterIdx(Number(e.target.value));
              }}
              className="px-2 py-1 border-2 rounded-none text-xs cursor-pointer"
              style={{
                fontFamily: QUIME_PIXEL_FONT_STACK,
                backgroundColor: QUIME_PALETTE.uiBg,
                borderColor: QUIME_PALETTE.uiBorderMid,
                color: QUIME_PALETTE.uiCream,
              }}
            >
              {BUILTIN_ENCOUNTERS.map((enc, idx) => (
                <option key={enc.id} value={idx}>
                  {enc.label}
                </option>
              ))}
            </select>
          )}
          <PixelButton
            tone="default"
            size="xs"
            onClick={() => setMuted((m) => !m)}
            aria-label="Alternar som"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </PixelButton>
          <PixelButton
            tone="default"
            size="xs"
            onClick={resetBattle}
            title="Reiniciar Encontro"
          >
            <RotateCcw className="w-4 h-4" />
          </PixelButton>
        </div>
      </PixelPanel>

      {/* Horizontal Deltarune Arena: TP | Heroes (Left) | Soul Box (Center) | Enemies (Right) */}
      <div className="max-w-5xl w-full mx-auto my-2 grid grid-cols-1 md:grid-cols-[52px_196px_1fr_212px] gap-2 items-stretch">
        {/* Far-Left Vertical TP Gauge */}
        <PixelPanel
          noPadding
          tone="amber"
          className="hidden md:flex flex-col items-center justify-between py-2.5 px-2"
        >
          <span className="text-[10px] font-bold" style={{ color: QUIME_PALETTE.uiGold }}>TP</span>
          <div
            className="w-4 flex-1 my-1.5 border-2 rounded-none overflow-hidden flex flex-col justify-end"
            style={{
              backgroundColor: QUIME_PALETTE.inkDeep,
              borderColor: QUIME_PALETTE.uiBorderMid,
            }}
          >
            <div
              className="w-full"
              style={{
                height: `${tp}%`,
                backgroundColor: tp >= 35 ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiAmber,
                transition: 'height 80ms steps(4, end)',
              }}
            />
          </div>
          <span className="text-[10px] font-bold" style={{ color: QUIME_PALETTE.uiCream }}>{tp}%</span>
        </PixelPanel>

        {/* Left Side: 3 Heroes on Stage */}
        <PixelPanel noPadding className="flex md:flex-col justify-center gap-2 p-2">
          {heroes.map((h, idx) => {
            const sp = SPECIES_MAP.get(h.speciesId);
            const active = idx === activeHeroIdx && phase !== 'enemy_dodge' && h.hp > 0;
            const dead = h.hp <= 0;
            return (
              <div
                key={h.id}
                className={`flex-1 md:flex-none p-2 border-2 rounded-none flex items-center gap-2 ${
                  dead ? 'opacity-40' : active ? 'translate-x-1.5' : ''
                }`}
                style={{
                  backgroundColor: active ? QUIME_PALETTE.uiSurfaceElevated : QUIME_PALETTE.uiBg,
                  borderColor: active ? h.color : QUIME_PALETTE.uiBorderMid,
                  boxShadow: active ? `3px 3px 0 ${QUIME_PALETTE.inkDeep}` : `2px 2px 0 ${QUIME_PALETTE.inkDeep}`,
                  transition: 'transform 60ms steps(2, end)',
                }}
              >
                <div className="relative shrink-0 flex flex-col items-center">
                  {sp && <KantoSpriteRenderer species={sp} size={46} />}
                  <div
                    className="w-8 h-1 mt-0.5"
                    style={{ backgroundColor: QUIME_PALETTE.inkShadowStrong }}
                  />
                  {active && (
                    <span
                      className="absolute -left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold"
                      style={{ color: h.color }}
                    >
                      ▶
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[11px] font-bold truncate flex items-center gap-1" style={{ color: QUIME_PALETTE.uiCream }}>
                    <span className="truncate">{h.name}</span>
                    {h.defending && <Shield className="w-3 h-3 shrink-0" style={{ color: QUIME_PALETTE.uiSky }} />}
                  </div>
                  <PixelProgressBar
                    value={h.hp}
                    max={h.maxHp}
                    tone={h.hp / h.maxHp <= 0.3 ? 'rose' : 'emerald'}
                    segments={10}
                    height={8}
                  />
                  <div className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                    {h.hp}/{h.maxHp}
                  </div>
                </div>
              </div>
            );
          })}
        </PixelPanel>

        {/* Center: Soul Battle Box Canvas + Mobile TP */}
        <PixelPanel noPadding tone="violet" className="flex flex-col items-center justify-center gap-2 p-2">
          <div className="flex md:hidden items-center gap-2 w-full px-1">
            <span className="text-[10px] font-bold" style={{ color: QUIME_PALETTE.uiGold }}>TP {tp}%</span>
            <PixelProgressBar value={tp} max={100} tone="gold" segments={12} height={8} className="flex-1" />
          </div>
          <canvas
            ref={canvasRef}
            width={420}
            height={230}
            onPointerDown={(e) => {
              if (phase !== 'enemy_dodge') return;
              const rect = e.currentTarget.getBoundingClientRect();
              if (!rect.width || !rect.height) return;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              pointerTargetRef.current = {
                x: ((e.clientX - rect.left) / rect.width) * 420,
                y: ((e.clientY - rect.top) / rect.height) * 230,
              };
            }}
            onPointerMove={(e) => {
              if (phase !== 'enemy_dodge' || !pointerTargetRef.current) return;
              const rect = e.currentTarget.getBoundingClientRect();
              if (!rect.width || !rect.height) return;
              pointerTargetRef.current = {
                x: ((e.clientX - rect.left) / rect.width) * 420,
                y: ((e.clientY - rect.top) / rect.height) * 230,
              };
            }}
            onPointerUp={() => {
              pointerTargetRef.current = null;
            }}
            onPointerCancel={() => {
              pointerTargetRef.current = null;
            }}
            className={`border-2 rounded-none w-full max-w-[440px] ${phase === 'enemy_dodge' ? 'touch-none' : ''}`}
            style={{
              imageRendering: 'pixelated',
              backgroundColor: QUIME_PALETTE.inkDeep,
              borderColor: QUIME_PALETTE.uiBorderLight,
              boxShadow: `3px 3px 0 ${QUIME_PALETTE.inkDeep}`,
            }}
          />
          <div
            className="w-full px-2.5 py-1.5 border-2 rounded-none flex items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: QUIME_PALETTE.uiBg,
              borderColor: QUIME_PALETTE.uiBorderMid,
            }}
          >
            <span className="font-bold truncate" style={{ color: QUIME_PALETTE.uiCream }}>{log}</span>
            {phase === 'enemy_dodge' && (
              <PixelBadge tone="amber" className="shrink-0">{dodgeTimer}s</PixelBadge>
            )}
          </div>
        </PixelPanel>

        {/* Right Side: Multiple Enemies */}
        <PixelPanel noPadding className="flex md:flex-col justify-center gap-2 p-2">
          {enemies.map((en, idx) => {
            const deadOrSpared = en.hp <= 0 || en.spared;
            const isTarget = idx === targetEnemyIdx && !deadOrSpared;
            const sp = en.speciesId ? SPECIES_MAP.get(en.speciesId) : null;
            return (
              <button
                key={en.id}
                type="button"
                disabled={deadOrSpared}
                onClick={() => setTargetEnemyIdx(idx)}
                className={`flex-1 md:flex-none p-2 border-2 rounded-none text-left flex items-center gap-2 ${
                  deadOrSpared
                    ? 'opacity-40 cursor-default'
                    : isTarget
                      ? '-translate-x-1 cursor-pointer'
                      : 'cursor-pointer'
                }`}
                style={{
                  backgroundColor: isTarget ? QUIME_PALETTE.inkPlum : QUIME_PALETTE.uiBg,
                  borderColor: isTarget ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiBorderMid,
                  boxShadow: `2px 2px 0 ${QUIME_PALETTE.inkDeep}`,
                  transition: 'transform 60ms steps(2, end)',
                }}
              >
                <div
                  className="w-11 h-11 border-2 rounded-none flex flex-col items-center justify-center shrink-0"
                  style={{
                    backgroundColor: QUIME_PALETTE.inkDeep,
                    borderColor: en.color,
                  }}
                >
                  {sp ? <KantoSpriteRenderer species={sp} size={38} /> : <span className="text-lg">{en.emoji}</span>}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold truncate" style={{ color: QUIME_PALETTE.uiCream }}>{en.name}</span>
                    {isTarget && <span className="text-[9px] font-bold shrink-0" style={{ color: QUIME_PALETTE.uiGold }}>ALVO</span>}
                  </div>
                  <PixelProgressBar value={en.hp} max={en.maxHp} tone="rose" segments={10} height={8} />
                  <div className="flex items-center justify-between text-[9px]">
                    <span style={{ color: QUIME_PALETTE.uiRose }}>{en.hp}/{en.maxHp}</span>
                    <span style={{ color: QUIME_PALETTE.uiGold }}>{en.mercy}%</span>
                  </div>
                </div>
              </button>
            );
          })}
        </PixelPanel>
      </div>

      {/* Action Controls */}
      <div className="max-w-5xl w-full mx-auto mt-1">
        {phase === 'hero_select' && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            <PixelButton tone="amber" size="md" onClick={() => setPhase('fight_bar')}>
              <Swords className="w-3.5 h-3.5" />
              <span>LUTAR</span>
            </PixelButton>
            <PixelButton tone="violet" size="md" onClick={() => setPhase('skill_menu')}>
              <Zap className="w-3.5 h-3.5" />
              <span>MAGIA (TP)</span>
            </PixelButton>
            <PixelButton tone="sky" size="md" onClick={() => setPhase('act_menu')}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>AGIR</span>
            </PixelButton>
            <PixelButton tone="emerald" size="md" onClick={() => setPhase('item_menu')}>
              <Package className="w-3.5 h-3.5" />
              <span>ITEM</span>
            </PixelButton>
            <PixelButton tone="sky" size="md" onClick={handleHeroDefend}>
              <Shield className="w-3.5 h-3.5" />
              <span>DEFENDER</span>
            </PixelButton>
            <PixelButton
              tone="gold"
              size="md"
              onClick={handleHeroSpare}
              disabled={!targetEnemy || targetEnemy.mercy < 100}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>POUPAR</span>
            </PixelButton>
          </div>
        )}

        {phase === 'fight_bar' && (
          <PixelPanel tone="amber" className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold" style={{ color: QUIME_PALETTE.uiGold }}>
              <span>Aperte ESPAÇO ou clique em ATACAR no centro!</span>
              <PixelButton tone="amber" active size="xs" onClick={executeFightStrike}>
                ATACAR!
              </PixelButton>
            </div>
            <div
              className="relative h-5 border-2 rounded-none overflow-hidden"
              style={{
                backgroundColor: QUIME_PALETTE.inkDeep,
                borderColor: QUIME_PALETTE.uiBorderMid,
              }}
            >
              <div
                className="absolute inset-y-0 left-[44%] w-[12%]"
                style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.uiEmerald, 0.45) }}
              />
              <div
                className="absolute inset-y-0 w-2"
                style={{ left: `${barCursor}%`, backgroundColor: QUIME_PALETTE.uiCream }}
              />
            </div>
          </PixelPanel>
        )}

        {phase === 'skill_menu' && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <PixelButton tone="violet" size="md" disabled={tp < 32} onClick={() => handleSkill('burst')}>
              Rude Buster (32% TP)
            </PixelButton>
            <PixelButton tone="emerald" size="md" disabled={tp < 35} onClick={() => handleSkill('heal_all')}>
              Oração Grupo (35% TP)
            </PixelButton>
            <PixelButton tone="sky" size="md" disabled={tp < 25} onClick={() => handleSkill('pacify_all')}>
              Canção Serena (25% TP)
            </PixelButton>
            <PixelButton tone="default" size="md" onClick={() => setPhase('hero_select')}>
              Voltar
            </PixelButton>
          </div>
        )}

        {phase === 'act_menu' && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <PixelButton tone="sky" size="md" onClick={() => handleHeroAct(35, `conversou com ${targetEnemy?.name}!`)}>
              Conversar (+35% Mercy)
            </PixelButton>
            <PixelButton tone="sky" size="md" onClick={() => handleHeroAct(40, `elogiou ${targetEnemy?.name}!`)}>
              Elogiar (+40% Mercy)
            </PixelButton>
            <PixelButton tone="sky" size="md" onClick={() => handleHeroAct(30, `ofereceu paz a ${targetEnemy?.name}!`)}>
              Trégua (+30% Mercy)
            </PixelButton>
            <PixelButton tone="default" size="md" onClick={() => setPhase('hero_select')}>
              Voltar
            </PixelButton>
          </div>
        )}

        {phase === 'item_menu' && (
          <div className="grid grid-cols-3 gap-2">
            <PixelButton tone="amber" size="md" disabled={items.pizza <= 0} onClick={() => handleUseItem('pizza')}>
              Pizza (+45 HP) x{items.pizza}
            </PixelButton>
            <PixelButton tone="emerald" size="md" disabled={items.potion <= 0} onClick={() => handleUseItem('potion')}>
              Poção (+28 HP) x{items.potion}
            </PixelButton>
            <PixelButton tone="default" size="md" onClick={() => setPhase('hero_select')}>
              Voltar
            </PixelButton>
          </div>
        )}

        {(phase === 'victory' || phase === 'defeat') && (
          <div className="flex items-center justify-center gap-3 pt-2">
            {phase === 'defeat' && (
              <PixelButton tone="rose" size="md" onClick={resetBattle}>
                Tentar Novamente
              </PixelButton>
            )}
            {onExit && (
              <PixelButton tone="violet" size="md" onClick={onExit}>
                {phase === 'victory' ? 'Continuar' : 'Voltar'}
              </PixelButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
