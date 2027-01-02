import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Ghost,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { AccessibleTooltip } from '../../../shared/ui';
import {
  getOnlineSnakeCornerSpawn,
  PLAYER_SEAT_PALETTE,
  PLAYER_SEAT_SHADE_PALETTE,
} from './minigameMultiplayerService';
import { useMinigameStationContext } from './useMinigameStationSession';
import '../quime.css';

interface Point {
  x: number;
  y: number;
}

type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
type SnakeMode = 'classico' | 'sem_paredes' | 'turbo' | 'arena';
type PowerupKind = 'ghost' | 'magnet' | 'laser';
type GameStatus = 'ready' | 'playing' | 'paused' | 'gameover';

interface GoldenFood extends Point {
  ttl: number;
  maxTtl: number;
}

interface SnakePowerup extends Point {
  kind: PowerupKind;
  ttl: number;
}

interface RivalSnake {
  segments: Point[];
  dir: Direction;
  color: string;
  shade: string;
  respawnTimer: number;
}

interface BonusOrb extends Point {
  color: string;
  ttl: number;
}

interface LaserBeam {
  x: number;
  y: number;
  dx: number;
  dy: number;
  life: number;
}

interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface CollectRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  color: string;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface OnlinePlayerSnake {
  uid: string;
  name: string;
  seatIndex: number;
  color: string;
  shade: string;
  segments: Point[];
  dir: Direction;
  nextDir?: Direction;
  score: number;
  respawnTimer: number;
  ghostTimer: number;
  magnetTimer: number;
}

interface OnlineSnakeArenaSnapshot {
  status: GameStatus;
  timeLeftSec: number;
  snakes: OnlinePlayerSnake[];
  food: Point;
  golden: GoldenFood | null;
  powerup: SnakePowerup | null;
  bonusOrbs: BonusOrb[];
}

const GRID_COLS = 20;
const GRID_ROWS = 16;
const TILE_PX = 20;
const CANVAS_W = GRID_COLS * TILE_PX;
const CANVAS_H = GRID_ROWS * TILE_PX;
const GOLDEN_TTL_SEC = 7.0;
const COMBO_WINDOW_SEC = 4.2;
const HI_STORAGE_KEY = 'quime_snake_highscore_v1';

const SNAKE_MODES: ReadonlyArray<{ id: SnakeMode; label: string; desc: string }> = [
  { id: 'classico', label: 'Clássico', desc: 'Paredes sólidas e ritmo equilibrado' },
  { id: 'sem_paredes', label: 'Sem Paredes', desc: 'Atravesse as bordas da arena' },
  { id: 'turbo', label: 'Turbo', desc: 'Aceleração progressiva por fruta' },
  { id: 'arena', label: 'Arena IA', desc: '2 rivais IA que explodem em Orbs +15' },
];

const INITIAL_SNAKE: readonly Point[] = [
  { x: 9, y: 8 },
  { x: 8, y: 8 },
  { x: 7, y: 8 },
];

const DIR_VECTORS: Record<Direction, Point> = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const OPPOSITE_DIR: Record<Direction, Direction> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

const ALL_DIRS: readonly Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

function readHighScore(): number {
  try {
    const raw = window.localStorage.getItem(HI_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeHighScore(score: number): void {
  try {
    window.localStorage.setItem(HI_STORAGE_KEY, String(score));
  } catch {
    // ignore storage errors in private contexts
  }
}

function createInitialRivals(): RivalSnake[] {
  return [
    {
      segments: [
        { x: 2, y: 2 },
        { x: 1, y: 2 },
        { x: 0, y: 2 },
      ],
      dir: 'RIGHT',
      color: '#fb7185',
      shade: '#be123c',
      respawnTimer: 0,
    },
    {
      segments: [
        { x: 17, y: 13 },
        { x: 18, y: 13 },
        { x: 19, y: 13 },
      ],
      dir: 'LEFT',
      color: '#38bdf8',
      shade: '#0369a1',
      respawnTimer: 0,
    },
  ];
}

function wrapCoord(val: number, max: number): number {
  return ((val % max) + max) % max;
}

function wrappedManhattan(a: Point, b: Point): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return Math.min(dx, GRID_COLS - dx) + Math.min(dy, GRID_ROWS - dy);
}

function hashTile(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return Math.floor((n - Math.floor(n)) * 16);
}

function drawPixelApple(ctx: CanvasRenderingContext2D, food: Point, nowMs: number): void {
  const ox = food.x * TILE_PX;
  const oy = food.y * TILE_PX;
  const pulse = Math.floor(nowMs / 240) % 2 === 0 ? 0 : 1;

  // Contact shadow
  ctx.fillStyle = '#090705';
  ctx.fillRect(ox + 4, oy + 16, 12, 2);

  // Stem & leaf
  ctx.fillStyle = '#78350f';
  ctx.fillRect(ox + 9, oy + 2, 2, 3);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(ox + 11, oy + 2, 4, 2);

  // Apple body
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(ox + 4 - pulse, oy + 5 - pulse, 12 + pulse * 2, 11 + pulse * 2);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(ox + 5 - pulse, oy + 6 - pulse, 10 + pulse * 2, 9 + pulse * 2);
  ctx.fillStyle = '#fca5a5';
  ctx.fillRect(ox + 6, oy + 7, 3, 3);
}

function drawGoldenFruit(ctx: CanvasRenderingContext2D, gf: GoldenFood, nowMs: number): void {
  const ox = gf.x * TILE_PX;
  const oy = gf.y * TILE_PX;
  const pct = Math.max(0, gf.ttl / gf.maxTtl);
  const pulse = Math.floor(nowMs / 140) % 2 === 0;

  // Halo outline
  ctx.strokeStyle = pulse ? '#fde047' : '#f59e0b';
  ctx.lineWidth = 2;
  ctx.strokeRect(ox + 1, oy + 1, TILE_PX - 2, TILE_PX - 2);

  // Countdown bar above fruit
  const barW = Math.max(2, Math.round(16 * pct));
  ctx.fillStyle = '#090705';
  ctx.fillRect(ox + 2, oy - 4, 16, 3);
  ctx.fillStyle = pct < 0.3 ? '#fb7185' : '#fde047';
  ctx.fillRect(ox + 2, oy - 4, barW, 2);

  // Golden apple
  ctx.fillStyle = '#78350f';
  ctx.fillRect(ox + 9, oy + 2, 2, 3);
  ctx.fillStyle = '#86efac';
  ctx.fillRect(ox + 11, oy + 2, 3, 2);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(ox + 4, oy + 5, 12, 11);
  ctx.fillStyle = pulse ? '#fde047' : '#fbbf24';
  ctx.fillRect(ox + 5, oy + 6, 10, 9);
  ctx.fillStyle = '#fefce8';
  ctx.fillRect(ox + 6, oy + 7, 3, 3);
}

function drawPowerupSprite(ctx: CanvasRenderingContext2D, pu: SnakePowerup, nowMs: number): void {
  const ox = pu.x * TILE_PX;
  const oy = pu.y * TILE_PX + (Math.floor(nowMs / 180) % 2 === 0 ? -1 : 0);
  const borderCol =
    pu.kind === 'ghost' ? '#38bdf8' : pu.kind === 'magnet' ? '#e879f9' : '#fb923c';

  ctx.fillStyle = borderCol;
  ctx.fillRect(ox + 2, oy + 2, 16, 16);
  ctx.fillStyle = '#090705';
  ctx.fillRect(ox + 4, oy + 4, 12, 12);

  if (pu.kind === 'ghost') {
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(ox + 6, oy + 5, 8, 8);
    ctx.fillRect(ox + 5, oy + 7, 10, 6);
    ctx.fillStyle = '#090705';
    ctx.fillRect(ox + 7, oy + 8, 2, 2);
    ctx.fillRect(ox + 11, oy + 8, 2, 2);
  } else if (pu.kind === 'magnet') {
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(ox + 6, oy + 6, 3, 7);
    ctx.fillRect(ox + 11, oy + 6, 3, 7);
    ctx.fillRect(ox + 6, oy + 12, 8, 2);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(ox + 6, oy + 6, 3, 2);
    ctx.fillRect(ox + 11, oy + 6, 3, 2);
  } else {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(ox + 10, oy + 5, 4, 4);
    ctx.fillRect(ox + 6, oy + 9, 8, 3);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(ox + 8, oy + 12, 4, 4);
  }
}

function drawPlayerSnake(
  ctx: CanvasRenderingContext2D,
  snake: readonly Point[],
  dir: Direction,
  nowMs: number,
  isDead: boolean,
  isGhost: boolean,
): void {
  ctx.save();
  if (isGhost) {
    ctx.globalAlpha = 0.65;
  }

  for (let i = snake.length - 1; i >= 0; i--) {
    const seg = snake[i];
    const ox = seg.x * TILE_PX;
    const oy = seg.y * TILE_PX;
    const isHead = i === 0;
    const isTail = i === snake.length - 1;

    if (isHead) {
      const headFill = isDead ? '#f87171' : isGhost ? '#38bdf8' : '#4ade80';
      const headDark = isDead ? '#991b1b' : isGhost ? '#0369a1' : '#15803d';
      ctx.fillStyle = '#090705';
      ctx.fillRect(ox + 1, oy + 1, 18, 18);
      ctx.fillStyle = headDark;
      ctx.fillRect(ox + 2, oy + 2, 16, 16);
      ctx.fillStyle = headFill;
      ctx.fillRect(ox + 3, oy + 3, 14, 13);

      // Eyes oriented by direction
      ctx.fillStyle = '#fef3c7';
      if (dir === 'RIGHT') {
        ctx.fillRect(ox + 12, oy + 4, 4, 4);
        ctx.fillRect(ox + 12, oy + 12, 4, 4);
        ctx.fillStyle = '#090705';
        ctx.fillRect(ox + 14, oy + 5, 2, 2);
        ctx.fillRect(ox + 14, oy + 13, 2, 2);
      } else if (dir === 'LEFT') {
        ctx.fillRect(ox + 4, oy + 4, 4, 4);
        ctx.fillRect(ox + 4, oy + 12, 4, 4);
        ctx.fillStyle = '#090705';
        ctx.fillRect(ox + 4, oy + 5, 2, 2);
        ctx.fillRect(ox + 4, oy + 13, 2, 2);
      } else if (dir === 'UP') {
        ctx.fillRect(ox + 4, oy + 4, 4, 4);
        ctx.fillRect(ox + 12, oy + 4, 4, 4);
        ctx.fillStyle = '#090705';
        ctx.fillRect(ox + 5, oy + 4, 2, 2);
        ctx.fillRect(ox + 13, oy + 4, 2, 2);
      } else {
        ctx.fillRect(ox + 4, oy + 12, 4, 4);
        ctx.fillRect(ox + 12, oy + 12, 4, 4);
        ctx.fillStyle = '#090705';
        ctx.fillRect(ox + 5, oy + 14, 2, 2);
        ctx.fillRect(ox + 13, oy + 14, 2, 2);
      }

      // Pixel tongue flick
      if (!isDead && Math.floor(nowMs / 220) % 3 === 0) {
        ctx.fillStyle = '#fb7185';
        if (dir === 'RIGHT') ctx.fillRect(ox + 18, oy + 9, 3, 2);
        else if (dir === 'LEFT') ctx.fillRect(ox - 1, oy + 9, 3, 2);
        else if (dir === 'UP') ctx.fillRect(ox + 9, oy - 1, 2, 3);
        else ctx.fillRect(ox + 9, oy + 18, 2, 3);
      }
    } else if (isTail) {
      ctx.fillStyle = '#090705';
      ctx.fillRect(ox + 4, oy + 4, 12, 12);
      ctx.fillStyle = isGhost ? '#0284c7' : '#16a34a';
      ctx.fillRect(ox + 5, oy + 5, 10, 10);
    } else {
      const even = i % 2 === 0;
      ctx.fillStyle = '#090705';
      ctx.fillRect(ox + 2, oy + 2, 16, 16);
      ctx.fillStyle = isGhost
        ? even
          ? '#38bdf8'
          : '#0284c7'
        : even
          ? '#22c55e'
          : '#16a34a';
      ctx.fillRect(ox + 3, oy + 3, 14, 14);
      ctx.fillStyle = isGhost ? '#bae6fd' : '#86efac';
      ctx.fillRect(ox + 5, oy + 5, 4, 3);
    }
  }
  ctx.restore();
}

function drawRivalSnake(ctx: CanvasRenderingContext2D, rival: RivalSnake, label?: string): void {
  for (let i = rival.segments.length - 1; i >= 0; i--) {
    const seg = rival.segments[i];
    const ox = seg.x * TILE_PX;
    const oy = seg.y * TILE_PX;
    const isHead = i === 0;
    const pad = isHead ? 2 : 3;

    ctx.fillStyle = '#090705';
    ctx.fillRect(ox + pad - 1, oy + pad - 1, TILE_PX - (pad - 1) * 2, TILE_PX - (pad - 1) * 2);
    ctx.fillStyle = rival.color;
    ctx.fillRect(ox + pad, oy + pad, TILE_PX - pad * 2, TILE_PX - pad * 2);
    ctx.fillStyle = rival.shade;
    ctx.fillRect(ox + pad, oy + TILE_PX - pad - 3, TILE_PX - pad * 2, 3);

    if (isHead) {
      ctx.fillStyle = '#fde047';
      if (rival.dir === 'RIGHT' || rival.dir === 'LEFT') {
        const ex = rival.dir === 'RIGHT' ? ox + 13 : ox + 4;
        ctx.fillRect(ex, oy + 5, 3, 3);
        ctx.fillRect(ex, oy + 12, 3, 3);
      } else {
        const ey = rival.dir === 'DOWN' ? oy + 13 : oy + 4;
        ctx.fillRect(ox + 5, ey, 3, 3);
        ctx.fillRect(ox + 12, ey, 3, 3);
      }
      if (label) {
        ctx.save();
        ctx.font = 'bold 9px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#090705';
        ctx.fillText(label, ox + TILE_PX / 2 + 1, Math.max(10, oy - 2) + 1);
        ctx.fillStyle = rival.color;
        ctx.fillText(label, ox + TILE_PX / 2, Math.max(10, oy - 2));
        ctx.restore();
      }
    }
  }
}

export const SnakeMinigame: React.FC = () => {
  const stationCtx = useMinigameStationContext();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const [mode, setMode] = useState<SnakeMode>('classico');
  const [status, setStatus] = useState<GameStatus>('ready');
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() => readHighScore());
  const [combo, setCombo] = useState<number>(1);
  const [comboPct, setComboPct] = useState<number>(0);
  const [speedLevel, setSpeedLevel] = useState<number>(1);
  const [activePowerup, setActivePowerup] = useState<{ kind: PowerupKind; sec: number } | null>(null);
  const [onlineSnakesUi, setOnlineSnakesUi] = useState<OnlinePlayerSnake[]>([]);
  const [onlineTimeLeft, setOnlineTimeLeft] = useState<number>(90);

  const isOnline = stationCtx.onlineActive;
  const stationCtxRef = useRef(stationCtx);
  stationCtxRef.current = stationCtx;
  const onlineSnakesRef = useRef<OnlinePlayerSnake[]>([]);
  const onlineTimeLeftRef = useRef<number>(90);
  const appliedRemoteSeqRef = useRef<number>(0);

  const modeRef = useRef<SnakeMode>('classico');
  const statusRef = useRef<GameStatus>('ready');
  const scoreRef = useRef<number>(0);
  const hiScoreRef = useRef<number>(highScore);

  const snakeRef = useRef<Point[]>(INITIAL_SNAKE.map((p) => ({ ...p })));
  const dirRef = useRef<Direction>('RIGHT');
  const queueRef = useRef<Direction[]>([]);
  const foodRef = useRef<Point>({ x: 15, y: 8 });
  const goldenRef = useRef<GoldenFood | null>(null);
  const powerupRef = useRef<SnakePowerup | null>(null);
  const powerupCdRef = useRef<number>(5.0);
  const ghostTimerRef = useRef<number>(0);
  const magnetTimerRef = useRef<number>(0);
  const laserBeamRef = useRef<LaserBeam | null>(null);
  const rivalsRef = useRef<RivalSnake[]>([]);
  const bonusOrbsRef = useRef<BonusOrb[]>([]);
  const fruitsEatenRef = useRef<number>(0);
  const comboRef = useRef<number>(1);
  const comboTimerRef = useRef<number>(0);
  const shakeRef = useRef<number>(0);
  const particlesRef = useRef<PixelParticle[]>([]);
  const ringsRef = useRef<CollectRing[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const spawnBurst = useCallback((gx: number, gy: number, color: string, count = 12) => {
    const cx = gx * TILE_PX + TILE_PX / 2;
    const cy = gy * TILE_PX + TILE_PX / 2;
    ringsRef.current.push({ x: cx, y: cy, radius: 4, maxRadius: 24, life: 0.34, color });
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 35 + Math.random() * 115;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.34 + Math.random() * 0.22,
        maxLife: 0.56,
        size: 2 + Math.floor(Math.random() * 3),
        color,
      });
    }
    if (particlesRef.current.length > 96) {
      particlesRef.current.splice(0, particlesRef.current.length - 96);
    }
  }, []);

  const addPopup = useCallback((gx: number, gy: number, text: string, color: string) => {
    popupsRef.current.push({
      x: gx * TILE_PX + TILE_PX / 2,
      y: Math.max(14, gy * TILE_PX),
      text,
      color,
      life: 0.9,
    });
  }, []);

  const findFreeCell = useCallback((): Point => {
    const occupied = new Set<string>();
    for (const s of snakeRef.current) occupied.add(`${s.x},${s.y}`);
    for (const os of onlineSnakesRef.current) {
      for (const s of os.segments) occupied.add(`${s.x},${s.y}`);
    }
    for (const r of rivalsRef.current) {
      for (const s of r.segments) occupied.add(`${s.x},${s.y}`);
    }
    occupied.add(`${foodRef.current.x},${foodRef.current.y}`);
    if (goldenRef.current) occupied.add(`${goldenRef.current.x},${goldenRef.current.y}`);
    if (powerupRef.current) occupied.add(`${powerupRef.current.x},${powerupRef.current.y}`);

    const free: Point[] = [];
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        if (!occupied.has(`${x},${y}`)) free.push({ x, y });
      }
    }
    if (free.length === 0) return { x: 0, y: 0 };
    return free[Math.floor(Math.random() * free.length)];
  }, []);

  const addScore = useCallback((delta: number) => {
    const next = scoreRef.current + delta;
    scoreRef.current = next;
    setScore(next);
    if (next > hiScoreRef.current) {
      hiScoreRef.current = next;
      setHighScore(next);
      writeHighScore(next);
    }
  }, []);

  const explodeRival = useCallback(
    (rival: RivalSnake, reasonText?: string) => {
      const head = rival.segments[0];
      for (const seg of rival.segments) {
        bonusOrbsRef.current.push({ x: seg.x, y: seg.y, color: rival.color, ttl: 10 });
        spawnBurst(seg.x, seg.y, rival.color, 5);
      }
      if (head && reasonText) {
        addPopup(head.x, head.y, reasonText, '#fde047');
      }
      rival.segments = [];
      rival.respawnTimer = 4.5;
      shakeRef.current = Math.max(shakeRef.current, 6);
    },
    [addPopup, spawnBurst],
  );

  const resetGame = useCallback(
    (autoStart = true, targetMode?: SnakeMode) => {
      const nextMode = targetMode ?? modeRef.current;
      modeRef.current = nextMode;
      if (targetMode) setMode(targetMode);

      snakeRef.current = INITIAL_SNAKE.map((p) => ({ ...p }));
      dirRef.current = 'RIGHT';
      queueRef.current = [];
      rivalsRef.current = nextMode === 'arena' ? createInitialRivals() : [];
      bonusOrbsRef.current = [];
      goldenRef.current = null;
      powerupRef.current = null;
      powerupCdRef.current = 4.8;
      ghostTimerRef.current = 0;
      magnetTimerRef.current = 0;
      laserBeamRef.current = null;
      fruitsEatenRef.current = 0;
      comboRef.current = 1;
      comboTimerRef.current = 0;
      shakeRef.current = 0;
      particlesRef.current = [];
      ringsRef.current = [];
      popupsRef.current = [];
      foodRef.current = { x: 15, y: 8 };
      foodRef.current = findFreeCell();

      scoreRef.current = 0;
      setScore(0);
      setCombo(1);
      setComboPct(0);
      setSpeedLevel(1);
      setActivePowerup(null);

      const nextStatus: GameStatus = autoStart ? 'playing' : 'ready';
      statusRef.current = nextStatus;
      setStatus(nextStatus);

      if (stationCtxRef.current.onlineActive) {
        const currentSeats = stationCtxRef.current.seats;
        const spawned: OnlinePlayerSnake[] = currentSeats.map((m) => {
          const sp = getOnlineSnakeCornerSpawn(m.seatIndex);
          return {
            uid: m.uid,
            name: m.name,
            seatIndex: m.seatIndex,
            color: PLAYER_SEAT_PALETTE[m.seatIndex] ?? PLAYER_SEAT_PALETTE[0],
            shade: PLAYER_SEAT_SHADE_PALETTE[m.seatIndex] ?? PLAYER_SEAT_SHADE_PALETTE[0],
            segments: sp.segments.map((pt) => ({ ...pt })),
            dir: sp.dir,
            score: 0,
            respawnTimer: 0,
            ghostTimer: 0,
            magnetTimer: 0,
          };
        });
        onlineSnakesRef.current = spawned;
        onlineTimeLeftRef.current = 90;
        setOnlineSnakesUi(spawned);
        setOnlineTimeLeft(90);
      }
    },
    [findFreeCell],
  );

  // Sync online snakes roster dynamically when players sit/leave at the arcade cabinet
  useEffect(() => {
    if (!isOnline) {
      onlineSnakesRef.current = [];
      setOnlineSnakesUi([]);
      return;
    }
    if (!stationCtx.isHost) return;
    const seatByUid = new Map(stationCtx.seats.map((s) => [s.uid, s]));
    const kept = onlineSnakesRef.current.filter((s) => seatByUid.has(s.uid));
    for (const seat of stationCtx.seats) {
      const existing = kept.find((s) => s.uid === seat.uid);
      if (existing) {
        existing.name = seat.name;
        existing.seatIndex = seat.seatIndex;
        existing.color = PLAYER_SEAT_PALETTE[seat.seatIndex] ?? PLAYER_SEAT_PALETTE[0];
        existing.shade =
          PLAYER_SEAT_SHADE_PALETTE[seat.seatIndex] ?? PLAYER_SEAT_SHADE_PALETTE[0];
      } else {
        const sp = getOnlineSnakeCornerSpawn(seat.seatIndex);
        kept.push({
          uid: seat.uid,
          name: seat.name,
          seatIndex: seat.seatIndex,
          color: PLAYER_SEAT_PALETTE[seat.seatIndex] ?? PLAYER_SEAT_PALETTE[0],
          shade:
            PLAYER_SEAT_SHADE_PALETTE[seat.seatIndex] ?? PLAYER_SEAT_SHADE_PALETTE[0],
          segments: sp.segments.map((pt) => ({ ...pt })),
          dir: sp.dir,
          score: 0,
          respawnTimer: 0,
          ghostTimer: 1.5,
          magnetTimer: 0,
        });
      }
    }
    kept.sort((a, b) => a.seatIndex - b.seatIndex);
    onlineSnakesRef.current = kept;
    setOnlineSnakesUi([...kept]);

    if (stationCtx.seats.length >= 2 && statusRef.current === 'ready') {
      onlineTimeLeftRef.current = 90;
      setOnlineTimeLeft(90);
      statusRef.current = 'playing';
      setStatus('playing');
    }
  }, [isOnline, stationCtx.isHost, stationCtx.seats]);

  const applyRemoteArenaSnapshot = useCallback((snap: OnlineSnakeArenaSnapshot) => {
    statusRef.current = snap.status;
    setStatus(snap.status);
    onlineTimeLeftRef.current = snap.timeLeftSec;
    setOnlineTimeLeft(Math.ceil(snap.timeLeftSec));
    onlineSnakesRef.current = snap.snakes;
    setOnlineSnakesUi(snap.snakes);
    foodRef.current = snap.food;
    goldenRef.current = snap.golden;
    powerupRef.current = snap.powerup;
    bonusOrbsRef.current = snap.bonusOrbs ?? [];
    const me = snap.snakes.find((s) => s.uid === stationCtxRef.current.myUid);
    if (me) {
      scoreRef.current = me.score;
      setScore(me.score);
    }
  }, []);

  // Receive fast P2P snapshots (Clients/Spectators) and direction commands (Host)
  useEffect(() => {
    if (!isOnline) return;
    const unsubFast = stationCtx.onFastPacket((pkt) => {
      if (pkt.kind === 'snake_dir' && stationCtxRef.current.isHost) {
        const dir = pkt.payload.dir as Direction | undefined;
        if (!dir || !ALL_DIRS.includes(dir)) return;
        const target = onlineSnakesRef.current.find((s) => s.uid === pkt.senderUid);
        if (target && dir !== OPPOSITE_DIR[target.dir]) {
          target.nextDir = dir;
        }
      } else if (pkt.kind === 'snake_snap' && !stationCtxRef.current.isHost) {
        const snap = pkt.payload.snap as OnlineSnakeArenaSnapshot | undefined;
        if (snap && Array.isArray(snap.snakes)) {
          applyRemoteArenaSnapshot(snap);
        }
      }
    });

    const unsubActions = stationCtx.onClientAction((inp) => {
      if (!stationCtxRef.current.isHost) return;
      try {
        if (inp.actionKind === 'snake_dir') {
          const data = JSON.parse(inp.payloadJson) as { dir?: Direction };
          if (!data.dir || !ALL_DIRS.includes(data.dir)) return;
          const target = onlineSnakesRef.current.find((s) => s.uid === inp.uid);
          if (target && data.dir !== OPPOSITE_DIR[target.dir]) {
            target.nextDir = data.dir;
          }
        } else if (inp.actionKind === 'snake_restart') {
          resetGame(true);
        }
      } catch {
        // ignore malformed input
      }
    });

    return () => {
      unsubFast();
      unsubActions();
    };
  }, [applyRemoteArenaSnapshot, isOnline, resetGame, stationCtx]);

  // Firestore fallback state hydration for newly joined spectators/clients before WebRTC opens
  useEffect(() => {
    if (!isOnline || stationCtx.isHost || !stationCtx.station?.stateJson) return;
    if (stationCtx.station.stateSeq <= appliedRemoteSeqRef.current) return;
    try {
      const parsed = JSON.parse(stationCtx.station.stateJson) as OnlineSnakeArenaSnapshot;
      if (!parsed || !Array.isArray(parsed.snakes)) return;
      appliedRemoteSeqRef.current = stationCtx.station.stateSeq;
      applyRemoteArenaSnapshot(parsed);
    } catch {
      // ignore malformed state
    }
  }, [
    applyRemoteArenaSnapshot,
    isOnline,
    stationCtx.isHost,
    stationCtx.station?.stateJson,
    stationCtx.station?.stateSeq,
  ]);

  const togglePause = useCallback(() => {
    if (statusRef.current === 'playing') {
      statusRef.current = 'paused';
      setStatus('paused');
    } else if (statusRef.current === 'paused' || statusRef.current === 'ready') {
      statusRef.current = 'playing';
      setStatus('playing');
    } else if (statusRef.current === 'gameover') {
      resetGame(true);
    }
  }, [resetGame]);

  const queueDirection = useCallback((nextDir: Direction) => {
    if (stationCtxRef.current.onlineActive) {
      if (stationCtxRef.current.isSpectator || stationCtxRef.current.mySeatIndex < 0) {
        return;
      }
      if (stationCtxRef.current.isHost) {
        if (statusRef.current === 'ready') {
          statusRef.current = 'playing';
          setStatus('playing');
        }
        const me = onlineSnakesRef.current.find(
          (s) => s.uid === stationCtxRef.current.myUid,
        );
        if (me && nextDir !== OPPOSITE_DIR[me.dir]) {
          me.nextDir = nextDir;
        }
      } else {
        stationCtxRef.current.sendFastPacket('snake_dir', { dir: nextDir });
        stationCtxRef.current.sendClientAction('snake_dir', { dir: nextDir });
      }
      return;
    }

    if (statusRef.current === 'ready') {
      statusRef.current = 'playing';
      setStatus('playing');
    }
    if (statusRef.current !== 'playing') return;

    const queue = queueRef.current;
    const referenceDir = queue.length > 0 ? queue[queue.length - 1] : dirRef.current;
    if (nextDir === referenceDir || OPPOSITE_DIR[referenceDir] === nextDir) {
      return;
    }
    if (queue.length < 2) {
      queue.push(nextDir);
    }
  }, []);

  // Capture-phase keyboard handler so village movement is blocked
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      let handled = false;

      if (key === 'arrowup' || key === 'w') {
        queueDirection('UP');
        handled = true;
      } else if (key === 'arrowdown' || key === 's') {
        queueDirection('DOWN');
        handled = true;
      } else if (key === 'arrowleft' || key === 'a') {
        queueDirection('LEFT');
        handled = true;
      } else if (key === 'arrowright' || key === 'd') {
        queueDirection('RIGHT');
        handled = true;
      } else if (key === ' ' || key === 'p') {
        togglePause();
        handled = true;
      } else if ((key === 'enter' || key === 'r') && statusRef.current === 'gameover') {
        resetGame(true);
        handled = true;
      }

      if (handled) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [queueDirection, resetGame, togglePause]);

  // Main requestAnimationFrame loop (simulation + crisp pixel rendering)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let stepAccum = 0;
    let uiSyncAccum = 0;

    let firestoreSyncAccum = 0;

    const stepOnlineArena = (stepSec: number) => {
      const snakes = onlineSnakesRef.current;
      for (const sn of snakes) {
        if (sn.ghostTimer > 0) sn.ghostTimer = Math.max(0, sn.ghostTimer - stepSec);
        if (sn.magnetTimer > 0) sn.magnetTimer = Math.max(0, sn.magnetTimer - stepSec);

        if (sn.segments.length === 0) {
          sn.respawnTimer -= stepSec;
          if (sn.respawnTimer <= 0) {
            const sp = getOnlineSnakeCornerSpawn(sn.seatIndex);
            sn.segments = sp.segments.map((pt) => ({ ...pt }));
            sn.dir = sp.dir;
            sn.nextDir = undefined;
            sn.ghostTimer = 2.0; // spawn protection
          }
          continue;
        }

        if (sn.nextDir && sn.nextDir !== OPPOSITE_DIR[sn.dir]) {
          sn.dir = sn.nextDir;
        }
        sn.nextDir = undefined;
      }

      // Compute next head positions & check collisions across all 2-4 snakes
      const nextHeads = new Map<string, Point>();
      for (const sn of snakes) {
        if (sn.segments.length === 0) continue;
        const vec = DIR_VECTORS[sn.dir];
        nextHeads.set(sn.uid, {
          x: wrapCoord(sn.segments[0].x + vec.x, GRID_COLS),
          y: wrapCoord(sn.segments[0].y + vec.y, GRID_ROWS),
        });
      }

      const crashedUids = new Set<string>();
      for (const sn of snakes) {
        const nh = nextHeads.get(sn.uid);
        if (!nh || sn.ghostTimer > 0) continue;

        for (const other of snakes) {
          if (other.segments.length === 0) continue;
          const otherNh = nextHeads.get(other.uid);
          if (
            other.uid !== sn.uid &&
            otherNh &&
            otherNh.x === nh.x &&
            otherNh.y === nh.y &&
            other.ghostTimer <= 0
          ) {
            crashedUids.add(sn.uid);
            crashedUids.add(other.uid);
          }
          const checkSegs =
            other.uid === sn.uid
              ? other.segments.slice(0, Math.max(0, other.segments.length - 1))
              : other.segments;
          if (checkSegs.some((seg) => seg.x === nh.x && seg.y === nh.y)) {
            crashedUids.add(sn.uid);
          }
        }
      }

      for (const sn of snakes) {
        if (crashedUids.has(sn.uid)) {
          for (const seg of sn.segments) {
            bonusOrbsRef.current.push({
              x: seg.x,
              y: seg.y,
              color: sn.color,
              ttl: 10,
            });
            spawnBurst(seg.x, seg.y, sn.color, 4);
          }
          sn.segments = [];
          sn.respawnTimer = 3.0;
          continue;
        }

        const nh = nextHeads.get(sn.uid);
        if (!nh) continue;

        if (sn.magnetTimer > 0) {
          const dist = Math.hypot(foodRef.current.x - nh.x, foodRef.current.y - nh.y);
          if (dist > 0 && dist <= 5) {
            foodRef.current.x += Math.sign(nh.x - foodRef.current.x);
            foodRef.current.y += Math.sign(nh.y - foodRef.current.y);
          }
        }

        sn.segments.unshift(nh);
        let grew = false;

        if (nh.x === foodRef.current.x && nh.y === foodRef.current.y) {
          sn.score += 10;
          grew = true;
          spawnBurst(nh.x, nh.y, '#ef4444', 10);
          foodRef.current = findFreeCell();
          if (!goldenRef.current && Math.random() < 0.28) {
            const gf = findFreeCell();
            goldenRef.current = { ...gf, ttl: GOLDEN_TTL_SEC, maxTtl: GOLDEN_TTL_SEC };
          }
        } else if (
          goldenRef.current &&
          nh.x === goldenRef.current.x &&
          nh.y === goldenRef.current.y
        ) {
          sn.score += 30;
          grew = true;
          spawnBurst(nh.x, nh.y, '#fbbf24', 14);
          goldenRef.current = null;
        }

        if (
          powerupRef.current &&
          nh.x === powerupRef.current.x &&
          nh.y === powerupRef.current.y
        ) {
          const pk = powerupRef.current.kind;
          powerupRef.current = null;
          if (pk === 'ghost') sn.ghostTimer = 6.0;
          else if (pk === 'magnet') sn.magnetTimer = 7.0;
          else sn.score += 25;
          spawnBurst(nh.x, nh.y, sn.color, 12);
        }

        for (let i = bonusOrbsRef.current.length - 1; i >= 0; i--) {
          const orb = bonusOrbsRef.current[i];
          if (orb.x === nh.x && orb.y === nh.y) {
            bonusOrbsRef.current.splice(i, 1);
            sn.score += 15;
            spawnBurst(nh.x, nh.y, orb.color, 8);
          }
        }

        if (!grew) {
          sn.segments.pop();
        }
      }

      const me = snakes.find((s) => s.uid === stationCtxRef.current.myUid);
      if (me) {
        scoreRef.current = me.score;
        setScore(me.score);
      }
      setOnlineSnakesUi(snakes.map((s) => ({ ...s, segments: [...s.segments] })));

      const snap: OnlineSnakeArenaSnapshot = {
        status: statusRef.current,
        timeLeftSec: Math.max(0, Math.round(onlineTimeLeftRef.current * 10) / 10),
        snakes,
        food: foodRef.current,
        golden: goldenRef.current,
        powerup: powerupRef.current,
        bonusOrbs: bonusOrbsRef.current,
      };
      stationCtxRef.current.sendFastPacket('snake_snap', {
        snap: snap as unknown as Record<string, unknown>,
      });
    };

    const stepSimulation = (stepSec: number) => {
      if (queueRef.current.length > 0) {
        const next = queueRef.current.shift();
        if (next) dirRef.current = next;
      }

      const vec = DIR_VECTORS[dirRef.current];
      const currentSnake = snakeRef.current;
      let nx = currentSnake[0].x + vec.x;
      let ny = currentSnake[0].y + vec.y;

      const wraps = modeRef.current === 'sem_paredes' || modeRef.current === 'arena';
      if (wraps) {
        nx = wrapCoord(nx, GRID_COLS);
        ny = wrapCoord(ny, GRID_ROWS);
      } else if (nx < 0 || nx >= GRID_COLS || ny < 0 || ny >= GRID_ROWS) {
        shakeRef.current = 8;
        statusRef.current = 'gameover';
        setStatus('gameover');
        return;
      }

      const nextHead: Point = { x: nx, y: ny };
      const willEatFood = nx === foodRef.current.x && ny === foodRef.current.y;
      const willEatGolden =
        goldenRef.current !== null &&
        nx === goldenRef.current.x &&
        ny === goldenRef.current.y;

      const bodyToCheck =
        willEatFood || willEatGolden
          ? currentSnake
          : currentSnake.slice(0, currentSnake.length - 1);

      const hitSelf = bodyToCheck.some((seg) => seg.x === nx && seg.y === ny);
      const hitRival = rivalsRef.current.some((r) =>
        r.segments.some((seg) => seg.x === nx && seg.y === ny),
      );

      if ((hitSelf || hitRival) && ghostTimerRef.current <= 0) {
        shakeRef.current = 8;
        statusRef.current = 'gameover';
        setStatus('gameover');
        return;
      }

      const updatedSnake = [nextHead, ...currentSnake];

      // Magnet pulls food, golden fruit & nearby bonus orbs 1 cell toward head
      if (magnetTimerRef.current > 0) {
        const pullPoint = (pt: Point, range: number) => {
          const dist = Math.hypot(pt.x - nx, pt.y - ny);
          if (dist > 0 && dist <= range) {
            pt.x += Math.sign(nx - pt.x);
            pt.y += Math.sign(ny - pt.y);
          }
        };
        pullPoint(foodRef.current, 5);
        if (goldenRef.current) pullPoint(goldenRef.current, 5);
        for (const orb of bonusOrbsRef.current) pullPoint(orb, 6);
      }

      // Collect Power-up
      if (
        powerupRef.current &&
        nx === powerupRef.current.x &&
        ny === powerupRef.current.y
      ) {
        const picked = powerupRef.current.kind;
        powerupRef.current = null;
        if (picked === 'ghost') {
          ghostTimerRef.current = 6.5;
          setActivePowerup({ kind: 'ghost', sec: 7 });
          addPopup(nx, ny, 'FANTASMA!', '#38bdf8');
          spawnBurst(nx, ny, '#38bdf8', 14);
        } else if (picked === 'magnet') {
          magnetTimerRef.current = 7.5;
          setActivePowerup({ kind: 'magnet', sec: 8 });
          addPopup(nx, ny, 'ÍMÃ!', '#e879f9');
          spawnBurst(nx, ny, '#e879f9', 14);
        } else {
          laserBeamRef.current = { x: nx, y: ny, dx: vec.x, dy: vec.y, life: 0.4 };
          let hits = 0;
          for (const rival of rivalsRef.current) {
            const hitByLaser = rival.segments.some(
              (seg) =>
                (vec.x !== 0 && seg.y === ny && Math.sign(seg.x - nx) === vec.x) ||
                (vec.y !== 0 && seg.x === nx && Math.sign(seg.y - ny) === vec.y),
            );
            if (hitByLaser) {
              hits += 1;
              explodeRival(rival, 'LASER!');
            }
          }
          if (hits > 0) {
            addScore(hits * 15);
          } else {
            addScore(20);
            addPopup(nx, ny, 'LASER +20!', '#fb923c');
          }
          spawnBurst(nx, ny, '#fb923c', 16);
        }
      }

      // Collect Bonus Orbs from exploded rivals (+15)
      for (let i = bonusOrbsRef.current.length - 1; i >= 0; i--) {
        const orb = bonusOrbsRef.current[i];
        if (orb.x === nx && orb.y === ny) {
          bonusOrbsRef.current.splice(i, 1);
          addScore(15);
          addPopup(nx, ny, '+15 ORB', orb.color);
          spawnBurst(nx, ny, orb.color, 10);
        }
      }

      // Step Arena IA Rivals
      if (modeRef.current === 'arena') {
        for (const rival of rivalsRef.current) {
          if (rival.segments.length === 0) {
            rival.respawnTimer -= stepSec;
            if (rival.respawnTimer <= 0) {
              const sp = findFreeCell();
              rival.segments = [
                sp,
                { x: wrapCoord(sp.x - 1, GRID_COLS), y: sp.y },
                { x: wrapCoord(sp.x - 2, GRID_COLS), y: sp.y },
              ];
              rival.dir = 'RIGHT';
            }
            continue;
          }

          const rHead = rival.segments[0];
          const candidates = ALL_DIRS.filter((d) => d !== OPPOSITE_DIR[rival.dir]);
          candidates.sort((a, b) => {
            const va = DIR_VECTORS[a];
            const vb = DIR_VECTORS[b];
            const pa: Point = {
              x: wrapCoord(rHead.x + va.x, GRID_COLS),
              y: wrapCoord(rHead.y + va.y, GRID_ROWS),
            };
            const pb: Point = {
              x: wrapCoord(rHead.x + vb.x, GRID_COLS),
              y: wrapCoord(rHead.y + vb.y, GRID_ROWS),
            };
            const selfPenaltyA = rival.segments.some((s) => s.x === pa.x && s.y === pa.y) ? 50 : 0;
            const selfPenaltyB = rival.segments.some((s) => s.x === pb.x && s.y === pb.y) ? 50 : 0;
            return (
              wrappedManhattan(pa, foodRef.current) +
              selfPenaltyA -
              (wrappedManhattan(pb, foodRef.current) + selfPenaltyB)
            );
          });

          const chosenDir = candidates[0] ?? rival.dir;
          rival.dir = chosenDir;
          const rVec = DIR_VECTORS[chosenDir];
          const rx = wrapCoord(rHead.x + rVec.x, GRID_COLS);
          const ry = wrapCoord(rHead.y + rVec.y, GRID_ROWS);

          // If rival hits player's snake body -> explodes into +15 Bonus Orbs!
          if (updatedSnake.some((s) => s.x === rx && s.y === ry)) {
            explodeRival(rival, 'RIVAL EXPLODIU!');
            continue;
          }

          rival.segments.unshift({ x: rx, y: ry });
          if (rx === foodRef.current.x && ry === foodRef.current.y) {
            spawnBurst(rx, ry, rival.color, 8);
            foodRef.current = findFreeCell();
          } else {
            rival.segments.pop();
          }
        }
      }

      // Check food eating (re-check after magnet pull)
      const ateApple = nx === foodRef.current.x && ny === foodRef.current.y;
      const ateGolden =
        goldenRef.current !== null &&
        nx === goldenRef.current.x &&
        ny === goldenRef.current.y;

      if (ateApple) {
        fruitsEatenRef.current += 1;
        const gained = 10 * comboRef.current;
        addScore(gained);
        addPopup(nx, ny, `+${gained}${comboRef.current > 1 ? ` (${comboRef.current}x)` : ''}`, '#fde047');
        spawnBurst(nx, ny, '#ef4444', 12);

        comboRef.current = Math.min(5, comboRef.current + 1);
        comboTimerRef.current = COMBO_WINDOW_SEC;
        setCombo(comboRef.current);
        setComboPct(100);
        setSpeedLevel(1 + Math.floor(fruitsEatenRef.current / 3));

        foodRef.current = findFreeCell();
        if (!goldenRef.current && (fruitsEatenRef.current % 4 === 0 || Math.random() < 0.25)) {
          const gf = findFreeCell();
          goldenRef.current = { ...gf, ttl: GOLDEN_TTL_SEC, maxTtl: GOLDEN_TTL_SEC };
        }
      } else if (ateGolden) {
        fruitsEatenRef.current += 1;
        const gained = 30 * comboRef.current;
        addScore(gained);
        addPopup(nx, ny, `+${gained} ★`, '#fde047');
        spawnBurst(nx, ny, '#fbbf24', 18);

        comboRef.current = Math.min(5, comboRef.current + 1);
        comboTimerRef.current = COMBO_WINDOW_SEC;
        setCombo(comboRef.current);
        setComboPct(100);
        setSpeedLevel(1 + Math.floor(fruitsEatenRef.current / 3));
        goldenRef.current = null;
      } else {
        updatedSnake.pop();
      }

      snakeRef.current = updatedSnake;
    };

    const drawFrame = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = false;
      ctx.save();

      if (shakeRef.current > 0) {
        ctx.translate(
          Math.round((Math.random() - 0.5) * shakeRef.current),
          Math.round((Math.random() - 0.5) * shakeRef.current),
        );
      }

      // 20x16 checkered retro pixel arena
      for (let y = 0; y < GRID_ROWS; y++) {
        for (let x = 0; x < GRID_COLS; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#141d14' : '#192319';
          ctx.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);

          const h = hashTile(x, y);
          if (h === 2) {
            ctx.fillStyle = '#223322';
            ctx.fillRect(x * TILE_PX + 5, y * TILE_PX + 11, 4, 2);
            ctx.fillRect(x * TILE_PX + 7, y * TILE_PX + 9, 2, 2);
          } else if (h === 9) {
            ctx.fillStyle = '#1f2b1f';
            ctx.fillRect(x * TILE_PX + 12, y * TILE_PX + 6, 3, 2);
          }
        }
      }

      // Border indicator (dashed cyan for wrap modes, solid dark trim for solid walls)
      if (
        stationCtxRef.current.onlineActive ||
        modeRef.current === 'sem_paredes' ||
        modeRef.current === 'arena'
      ) {
        ctx.fillStyle =
          stationCtxRef.current.onlineActive || modeRef.current === 'arena'
            ? '#fb7185'
            : '#38bdf8';
        for (let i = 0; i < CANVAS_W; i += 16) {
          ctx.fillRect(i, 0, 8, 2);
          ctx.fillRect(i, CANVAS_H - 2, 8, 2);
        }
        for (let i = 0; i < CANVAS_H; i += 16) {
          ctx.fillRect(0, i, 2, 8);
          ctx.fillRect(CANVAS_W - 2, i, 2, 8);
        }
      } else {
        ctx.strokeStyle = '#6b5039';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, CANVAS_W - 2, CANVAS_H - 2);
      }

      // Food & Golden Fruit
      drawPixelApple(ctx, foodRef.current, nowMs);
      if (goldenRef.current) {
        drawGoldenFruit(ctx, goldenRef.current, nowMs);
      }

      // Bonus Orbs (+15)
      for (const orb of bonusOrbsRef.current) {
        const ox = orb.x * TILE_PX;
        const oy = orb.y * TILE_PX;
        ctx.fillStyle = '#090705';
        ctx.fillRect(ox + 4, oy + 4, 12, 12);
        ctx.fillStyle = orb.color;
        ctx.fillRect(ox + 5, oy + 5, 10, 10);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(ox + 7, oy + 7, 3, 3);
      }

      // Power-up on map
      if (powerupRef.current) {
        drawPowerupSprite(ctx, powerupRef.current, nowMs);
      }

      if (stationCtxRef.current.onlineActive) {
        for (const os of onlineSnakesRef.current) {
          if (os.segments.length === 0) continue;
          ctx.save();
          if (os.ghostTimer > 0) ctx.globalAlpha = 0.6;
          drawRivalSnake(
            ctx,
            {
              segments: os.segments,
              dir: os.dir,
              color: os.color,
              shade: os.shade,
              respawnTimer: os.respawnTimer,
            },
            os.name.slice(0, 8).toUpperCase(),
          );
          ctx.restore();
        }
      } else {
        // Rival snakes
        for (const rival of rivalsRef.current) {
          if (rival.segments.length > 0) {
            drawRivalSnake(ctx, rival);
          }
        }

        // Player snake
        drawPlayerSnake(
          ctx,
          snakeRef.current,
          dirRef.current,
          nowMs,
          statusRef.current === 'gameover',
          ghostTimerRef.current > 0,
        );
      }

      // Laser beam
      if (laserBeamRef.current) {
        const lb = laserBeamRef.current;
        const sx = lb.x * TILE_PX + TILE_PX / 2;
        const sy = lb.y * TILE_PX + TILE_PX / 2;
        const thick = Math.max(4, Math.round(10 * (lb.life / 0.4)));
        const ex = sx + lb.dx * CANVAS_W;
        const ey = sy + lb.dy * CANVAS_H;
        const rx = Math.min(sx, ex) - (lb.dy !== 0 ? thick / 2 : 0);
        const ry = Math.min(sy, ey) - (lb.dx !== 0 ? thick / 2 : 0);
        const rw = lb.dx !== 0 ? Math.abs(ex - sx) : thick;
        const rh = lb.dy !== 0 ? Math.abs(ey - sy) : thick;
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(Math.round(rx), Math.round(ry), Math.round(rw), Math.round(rh));
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(
          Math.round(rx + (lb.dy !== 0 ? 2 : 0)),
          Math.round(ry + (lb.dx !== 0 ? 2 : 0)),
          Math.max(2, Math.round(rw - (lb.dy !== 0 ? 4 : 0))),
          Math.max(2, Math.round(rh - (lb.dx !== 0 ? 4 : 0))),
        );
      }

      // Collect rings
      for (const ring of ringsRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ring.life * 2.5);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 2;
        const r = Math.round(ring.radius);
        ctx.strokeRect(Math.round(ring.x - r), Math.round(ring.y - r), r * 2, r * 2);
        ctx.restore();
      }

      // Particles
      for (const p of particlesRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
        ctx.restore();
      }

      // Floating pixel popups
      ctx.font = 'bold 10px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      for (const pp of popupsRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, pp.life * 1.4);
        ctx.fillStyle = '#090705';
        ctx.fillText(pp.text, Math.round(pp.x) + 1, Math.round(pp.y) + 1);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, Math.round(pp.x), Math.round(pp.y));
        ctx.restore();
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (shakeRef.current > 0) {
        shakeRef.current = Math.max(0, shakeRef.current - dt * 26);
      }

      if (
        statusRef.current === 'playing' &&
        (!stationCtxRef.current.onlineActive || stationCtxRef.current.isHost)
      ) {
        if (stationCtxRef.current.onlineActive) {
          onlineTimeLeftRef.current = Math.max(0, onlineTimeLeftRef.current - dt);
          if (onlineTimeLeftRef.current <= 0) {
            statusRef.current = 'gameover';
            setStatus('gameover');
          }
        }
        if (comboTimerRef.current > 0) {
          comboTimerRef.current = Math.max(0, comboTimerRef.current - dt);
          if (comboTimerRef.current <= 0 && comboRef.current > 1) {
            comboRef.current = 1;
            setCombo(1);
            setComboPct(0);
          }
        }

        if (goldenRef.current) {
          goldenRef.current.ttl -= dt;
          if (goldenRef.current.ttl <= 0) goldenRef.current = null;
        }

        if (ghostTimerRef.current > 0) {
          ghostTimerRef.current = Math.max(0, ghostTimerRef.current - dt);
        }
        if (magnetTimerRef.current > 0) {
          magnetTimerRef.current = Math.max(0, magnetTimerRef.current - dt);
        }
        if (laserBeamRef.current) {
          laserBeamRef.current.life -= dt;
          if (laserBeamRef.current.life <= 0) laserBeamRef.current = null;
        }

        if (powerupRef.current) {
          powerupRef.current.ttl -= dt;
          if (powerupRef.current.ttl <= 0) powerupRef.current = null;
        } else {
          powerupCdRef.current -= dt;
          if (powerupCdRef.current <= 0) {
            powerupCdRef.current = 7 + Math.random() * 4.5;
            const kinds: readonly PowerupKind[] = ['ghost', 'magnet', 'laser'];
            const cell = findFreeCell();
            powerupRef.current = {
              ...cell,
              kind: kinds[Math.floor(Math.random() * kinds.length)],
              ttl: 9.5,
            };
          }
        }

        bonusOrbsRef.current = bonusOrbsRef.current.filter((orb) => {
          orb.ttl -= dt;
          return orb.ttl > 0;
        });

        const stepSec = stationCtxRef.current.onlineActive
          ? 0.115
          : modeRef.current === 'turbo'
            ? Math.max(0.056, 0.138 - fruitsEatenRef.current * 0.0045)
            : Math.max(0.088, 0.142 - fruitsEatenRef.current * 0.0012);

        stepAccum += dt;
        while (stepAccum >= stepSec) {
          stepAccum -= stepSec;
          if (statusRef.current === 'playing') {
            if (stationCtxRef.current.onlineActive) {
              stepOnlineArena(stepSec);
            } else {
              stepSimulation(stepSec);
            }
          }
        }

        if (stationCtxRef.current.onlineActive && stationCtxRef.current.isHost) {
          firestoreSyncAccum += dt;
          if (firestoreSyncAccum >= 0.65 || statusRef.current === 'gameover') {
            firestoreSyncAccum = 0;
            setOnlineTimeLeft(Math.ceil(onlineTimeLeftRef.current));
            const snap: OnlineSnakeArenaSnapshot = {
              status: statusRef.current,
              timeLeftSec: Math.max(0, Math.round(onlineTimeLeftRef.current)),
              snakes: onlineSnakesRef.current,
              food: foodRef.current,
              golden: goldenRef.current,
              powerup: powerupRef.current,
              bonusOrbs: bonusOrbsRef.current,
            };
            stationCtxRef.current.publishHostState(
              statusRef.current === 'gameover' ? 'finished' : 'playing',
              snap,
            );
          }
        }

        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.12) {
          uiSyncAccum = 0;
          setComboPct(
            comboTimerRef.current > 0
              ? Math.round((comboTimerRef.current / COMBO_WINDOW_SEC) * 100)
              : 0,
          );
          if (ghostTimerRef.current > 0) {
            setActivePowerup({ kind: 'ghost', sec: Math.ceil(ghostTimerRef.current) });
          } else if (magnetTimerRef.current > 0) {
            setActivePowerup({ kind: 'magnet', sec: Math.ceil(magnetTimerRef.current) });
          } else {
            setActivePowerup(null);
          }
        }
      }

      // Step visual effects even on pause/gameover decay
      particlesRef.current = particlesRef.current.filter((p) => {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        return p.life > 0;
      });
      ringsRef.current = ringsRef.current.filter((r) => {
        r.life -= dt;
        r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 11);
        return r.life > 0;
      });
      popupsRef.current = popupsRef.current.filter((pp) => {
        pp.life -= dt;
        pp.y -= 28 * dt;
        return pp.life > 0;
      });

      drawFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [addPopup, addScore, explodeRival, findFreeCell, spawnBurst]);

  const currentModeMeta = SNAKE_MODES.find((m) => m.id === mode) ?? SNAKE_MODES[0];

  return (
    <div className="quime-pixel-root w-full max-w-[500px] mx-auto flex flex-col gap-2.5 select-none text-amber-50">
      {/* Arcade Header HUD */}
      <div className="quime-pixel-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-block w-2.5 h-2.5 bg-emerald-400 border border-[#090705] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-100 truncate">
              Lúcia, a Cobrinha
            </h3>
            <p className="quime-pixel-text text-sm leading-none text-amber-200/75 truncate">
              {currentModeMeta.label} · {currentModeMeta.desc}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="quime-pixel-slot px-2 py-1 text-right">
            <div className="text-[9px] uppercase text-amber-200/70">Pontos</div>
            <div className="text-xs font-bold tabular-nums text-emerald-400">{score}</div>
          </div>
          <div className="quime-pixel-slot px-2 py-1 text-right">
            <div className="text-[9px] uppercase text-amber-200/70 flex items-center justify-end gap-1">
              <Trophy className="w-2.5 h-2.5 text-amber-300" strokeWidth={2} />
              <span>Rec</span>
            </div>
            <div className="text-xs font-bold tabular-nums text-amber-300">{highScore}</div>
          </div>

          <AccessibleTooltip
            content={status === 'playing' ? 'Pausar (Espaço / P)' : 'Iniciar ou retomar'}
            side="bottom"
          >
            <button
              type="button"
              onClick={togglePause}
              aria-label={status === 'playing' ? 'Pausar jogo' : 'Iniciar ou retomar jogo'}
              className="quime-pixel-btn w-8 h-8 inline-flex items-center justify-center cursor-pointer"
            >
              {status === 'playing' ? (
                <Pause className="w-4 h-4" strokeWidth={2} />
              ) : (
                <Play className="w-4 h-4 text-emerald-400" strokeWidth={2} />
              )}
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Reiniciar partida" side="bottom">
            <button
              type="button"
              disabled={isOnline && stationCtx.isSpectator}
              onClick={() => {
                if (isOnline && !stationCtx.isHost) {
                  stationCtx.sendClientAction('snake_restart', {});
                  return;
                }
                resetGame(true);
              }}
              aria-label="Reiniciar Lúcia, a Cobrinha"
              className="quime-pixel-btn w-8 h-8 inline-flex items-center justify-center cursor-pointer disabled:opacity-45"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Online 2-4p Arena Live Scoreboard */}
      {isOnline && (
        <div className="quime-pixel-panel-dark px-2.5 py-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="uppercase text-emerald-300">
              Arena Online 2–4P · Colisão explode em Orbs +15
            </span>
            <span className="tabular-nums text-amber-300">
              {onlineTimeLeft}s
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {[...onlineSnakesUi]
              .sort((a, b) => b.score - a.score)
              .map((sn, rank) => (
                <div
                  key={sn.uid}
                  className="px-2 py-1 bg-[#120d0a] border border-[#3c2d21] text-[10px] font-bold flex items-center justify-between gap-1"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <span
                      className="w-2 h-2 border border-[#090705] shrink-0"
                      style={{ backgroundColor: sn.color }}
                    />
                    <span className="truncate">
                      #{rank + 1} {sn.name}
                    </span>
                  </span>
                  <span className="text-emerald-300 shrink-0">{sn.score}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Mode Selector + Active Combo / Powerup Strip */}
      <div className="quime-pixel-panel-dark px-2.5 py-2 flex flex-col gap-2">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-label="Modos de jogo">
          {SNAKE_MODES.map((m) => {
            const isActive = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => resetGame(status === 'playing', m.id)}
                className={`px-2 py-1 text-[10px] font-bold uppercase cursor-pointer truncate ${
                  isActive ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`px-1.5 py-0.5 border border-[#090705] font-bold ${
                combo > 1
                  ? 'bg-amber-400/20 text-amber-300 border-amber-400'
                  : 'bg-[#120d0a] text-amber-200/70'
              }`}
            >
              COMBO {combo}x
            </span>
            {combo > 1 && (
              <div className="w-16 h-2 bg-[#090705] border border-[#3c2d21]">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${comboPct}%` }}
                />
              </div>
            )}
            {mode === 'turbo' && (
              <span className="px-1.5 py-0.5 bg-sky-500/20 border border-sky-400 text-sky-300 font-bold">
                VEL {speedLevel}
              </span>
            )}
          </div>

          {activePowerup ? (
            <span className="px-1.5 py-0.5 bg-fuchsia-500/20 border border-fuchsia-400 text-fuchsia-200 font-bold inline-flex items-center gap-1">
              {activePowerup.kind === 'ghost' ? (
                <Ghost className="w-3 h-3" strokeWidth={2} />
              ) : (
                <Magnet className="w-3 h-3" strokeWidth={2} />
              )}
              <span>
                {activePowerup.kind === 'ghost' ? 'FANTASMA' : 'ÍMÃ'} {activePowerup.sec}s
              </span>
            </span>
          ) : (
            <span className="quime-pixel-text text-sm leading-none text-amber-200/65 inline-flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-300" strokeWidth={2} />
              <span>Fantasma · Ímã · Laser no mapa</span>
            </span>
          )}
        </div>
      </div>

      {/* 20x16 Pixel CRT Canvas */}
      <div className="relative quime-pixel-panel-dark p-1 overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={(e) => {
            if (statusRef.current !== 'playing') return;
            swipeStartRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            if (statusRef.current !== 'playing' || !swipeStartRef.current) return;
            const dx = e.clientX - swipeStartRef.current.x;
            const dy = e.clientY - swipeStartRef.current.y;
            swipeStartRef.current = null;
            if (Math.hypot(dx, dy) < 18) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
            } else {
              queueDirection(dy > 0 ? 'DOWN' : 'UP');
            }
          }}
          style={{ imageRendering: 'pixelated' }}
          className="block w-full aspect-[20/16] bg-[#141d14]"
        />

        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#0d0907]/85 flex flex-col items-center justify-center p-4 text-center">
            <div className="quime-pixel-panel p-4 max-w-[300px] w-full flex flex-col items-center gap-2.5">
              {status === 'gameover' ? (
                <>
                  <p className="text-sm font-bold uppercase text-rose-400">
                    {isOnline
                      ? (() => {
                          const top = [...onlineSnakesUi].sort(
                            (a, b) => b.score - a.score,
                          )[0];
                          return top
                            ? `Vitória de ${top.name} (${top.score} pts)!`
                            : 'Fim da Rodada Online!';
                        })()
                      : 'Ops! Lúcia bateu!'}
                  </p>
                  <p className="quime-pixel-text text-lg text-amber-100 tabular-nums">
                    Sua pontuação: <strong className="text-emerald-400">{score}</strong>
                  </p>
                  {(!isOnline || !stationCtx.isSpectator) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isOnline && !stationCtx.isHost) {
                          stationCtx.sendClientAction('snake_restart', {});
                          return;
                        }
                        resetGame(true);
                      }}
                      className="quime-pixel-btn-active px-4 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Jogar de novo</span>
                    </button>
                  )}
                </>
              ) : status === 'paused' ? (
                <>
                  <p className="text-sm font-bold uppercase text-amber-200">Jogo Pausado</p>
                  <button
                    type="button"
                    onClick={togglePause}
                    className="quime-pixel-btn-active px-4 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Continuar</span>
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs font-bold uppercase text-emerald-300 inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" strokeWidth={2} />
                    <span>Arcade 20×16 · {currentModeMeta.label}</span>
                  </p>
                  <p className="quime-pixel-text text-base leading-tight text-amber-100/85">
                    Maçãs (+10), Dourada (+30) com combo até 5x e power-ups!
                  </p>
                  <button
                    type="button"
                    onClick={() => resetGame(true)}
                    className="quime-pixel-btn-active px-4 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Começar</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Legend & Mobile D-Pad */}
      <div className="quime-pixel-panel px-3 py-2 flex items-center justify-between gap-3">
        <div className="quime-pixel-text text-sm leading-tight text-amber-200/85 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-red-500 border border-[#090705]" />
            <span>Maçã +10 · Dourada +30 ★</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-sky-400 border border-[#090705]" />
            <span>Deslize na tela ou use WASD</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 w-[124px]" role="group" aria-label="Controles direcionais">
          <div />
          <AccessibleTooltip content="Cima (W / ↑)" side="top">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                queueDirection('UP');
              }}
              aria-label="Mover para cima"
              className="quime-pixel-btn h-8 flex items-center justify-center cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
          <div />
          <AccessibleTooltip content="Esquerda (A / ←)" side="left">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                queueDirection('LEFT');
              }}
              aria-label="Mover para a esquerda"
              className="quime-pixel-btn h-8 flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Baixo (S / ↓)" side="bottom">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                queueDirection('DOWN');
              }}
              aria-label="Mover para baixo"
              className="quime-pixel-btn h-8 flex items-center justify-center cursor-pointer"
            >
              <ArrowDown className="w-4 h-4" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Direita (D / →)" side="right">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                queueDirection('RIGHT');
              }}
              aria-label="Mover para a direita"
              className="quime-pixel-btn h-8 flex items-center justify-center cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
        </div>
      </div>
    </div>
  );
};
