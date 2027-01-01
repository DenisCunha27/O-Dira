import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';

interface Point {
  x: number;
  y: number;
}

type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
type FoodKind = 'apple' | 'golden';
type GameStatus = 'ready' | 'playing' | 'paused' | 'gameover';

interface FoodItem extends Point {
  kind: FoodKind;
}

const GRID_COLS = 18;
const GRID_ROWS = 14;
const TILE_PX = 16;
const CANVAS_W = GRID_COLS * TILE_PX;
const CANVAS_H = GRID_ROWS * TILE_PX;
const BASE_TICK_MS = 145;
const MIN_TICK_MS = 80;
const HI_STORAGE_KEY = 'quime_snake_highscore_v1';

const INITIAL_SNAKE: Point[] = [
  { x: 6, y: 7 },
  { x: 5, y: 7 },
  { x: 4, y: 7 },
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

function spawnFood(snake: Point[], forceGolden = false): FoodItem {
  const occupied = new Set(snake.map((s) => `${s.x},${s.y}`));
  const free: Point[] = [];
  for (let y = 0; y < GRID_ROWS; y++) {
    for (let x = 0; x < GRID_COLS; x++) {
      if (!occupied.has(`${x},${y}`)) {
        free.push({ x, y });
      }
    }
  }
  if (free.length === 0) {
    return { x: 0, y: 0, kind: 'golden' };
  }
  const pick = free[Math.floor(Math.random() * free.length)];
  const kind: FoodKind = forceGolden || Math.random() < 0.2 ? 'golden' : 'apple';
  return { x: pick.x, y: pick.y, kind };
}

function drawPixelFood(ctx: CanvasRenderingContext2D, food: FoodItem, tick: number): void {
  const ox = food.x * TILE_PX;
  const oy = food.y * TILE_PX;

  // Stem & leaf
  ctx.fillStyle = '#78350f';
  ctx.fillRect(ox + 7, oy + 2, 2, 3);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(ox + 9, oy + 2, 3, 2);

  if (food.kind === 'golden') {
    const pulse = Math.floor(tick / 4) % 2 === 0;
    ctx.fillStyle = pulse ? '#fbbf24' : '#f59e0b';
    ctx.fillRect(ox + 4, oy + 5, 8, 8);
    ctx.fillRect(ox + 3, oy + 6, 10, 6);
    ctx.fillRect(ox + 5, oy + 4, 6, 10);
    // Highlight
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(ox + 5, oy + 6, 2, 2);
    if (pulse) {
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(ox + 2, oy + 3, 1, 1);
      ctx.fillRect(ox + 13, oy + 11, 1, 1);
    }
  } else {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(ox + 4, oy + 5, 8, 8);
    ctx.fillRect(ox + 3, oy + 6, 10, 6);
    ctx.fillRect(ox + 5, oy + 4, 6, 10);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(ox + 5, oy + 12, 6, 2);
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(ox + 5, oy + 6, 2, 2);
  }
}

function drawPixelSnake(
  ctx: CanvasRenderingContext2D,
  snake: Point[],
  dir: Direction,
  tick: number,
  isDead: boolean,
): void {
  for (let i = snake.length - 1; i >= 0; i--) {
    const seg = snake[i];
    const ox = seg.x * TILE_PX;
    const oy = seg.y * TILE_PX;
    const isHead = i === 0;
    const isTail = i === snake.length - 1;

    if (isHead) {
      ctx.fillStyle = isDead ? '#f87171' : '#34d399';
      ctx.fillRect(ox + 2, oy + 2, 12, 12);
      ctx.fillRect(ox + 1, oy + 3, 14, 10);
      ctx.fillRect(ox + 3, oy + 1, 10, 14);

      // Belly/scale highlight
      ctx.fillStyle = isDead ? '#fca5a5' : '#6ee7b7';
      ctx.fillRect(ox + 4, oy + 3, 4, 2);

      // Eyes oriented by direction
      ctx.fillStyle = '#1e1713';
      if (dir === 'RIGHT') {
        ctx.fillRect(ox + 10, oy + 4, 2, 2);
        ctx.fillRect(ox + 10, oy + 10, 2, 2);
      } else if (dir === 'LEFT') {
        ctx.fillRect(ox + 4, oy + 4, 2, 2);
        ctx.fillRect(ox + 4, oy + 10, 2, 2);
      } else if (dir === 'UP') {
        ctx.fillRect(ox + 4, oy + 4, 2, 2);
        ctx.fillRect(ox + 10, oy + 4, 2, 2);
      } else {
        ctx.fillRect(ox + 4, oy + 10, 2, 2);
        ctx.fillRect(ox + 10, oy + 10, 2, 2);
      }

      // Cute pixel tongue flick
      if (!isDead && tick % 6 < 2) {
        ctx.fillStyle = '#fb7185';
        if (dir === 'RIGHT') ctx.fillRect(ox + 15, oy + 7, 2, 2);
        else if (dir === 'LEFT') ctx.fillRect(ox - 1, oy + 7, 2, 2);
        else if (dir === 'UP') ctx.fillRect(ox + 7, oy - 1, 2, 2);
        else ctx.fillRect(ox + 7, oy + 15, 2, 2);
      }
    } else if (isTail) {
      ctx.fillStyle = '#059669';
      ctx.fillRect(ox + 4, oy + 4, 8, 8);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(ox + 5, oy + 5, 6, 6);
    } else {
      const even = i % 2 === 0;
      ctx.fillStyle = even ? '#10b981' : '#059669';
      ctx.fillRect(ox + 2, oy + 2, 12, 12);
      ctx.fillStyle = even ? '#34d399' : '#10b981';
      ctx.fillRect(ox + 4, oy + 4, 4, 4);
    }
  }
}

export const SnakeMinigame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snakeRef = useRef<Point[]>(INITIAL_SNAKE.map((p) => ({ ...p })));
  const dirRef = useRef<Direction>('RIGHT');
  const queueRef = useRef<Direction[]>([]);
  const foodRef = useRef<FoodItem>(spawnFood(INITIAL_SNAKE));
  const statusRef = useRef<GameStatus>('ready');
  const scoreRef = useRef<number>(0);
  const hiScoreRef = useRef<number>(readHighScore());
  const animTickRef = useRef<number>(0);

  const [status, setStatus] = useState<GameStatus>('ready');
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(hiScoreRef.current);
  const [lastBonus, setLastBonus] = useState<string | null>(null);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;

    // Cozy checkered moss/garden tiles
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#182118' : '#1d271d';
        ctx.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);
      }
    }

    // Subtle border trim inside canvas
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, CANVAS_W - 2, CANVAS_H - 2);

    drawPixelFood(ctx, foodRef.current, animTickRef.current);
    drawPixelSnake(
      ctx,
      snakeRef.current,
      dirRef.current,
      animTickRef.current,
      statusRef.current === 'gameover',
    );
  }, []);

  const resetGame = useCallback(
    (autoStart = true) => {
      const freshSnake = INITIAL_SNAKE.map((p) => ({ ...p }));
      snakeRef.current = freshSnake;
      dirRef.current = 'RIGHT';
      queueRef.current = [];
      foodRef.current = spawnFood(freshSnake);
      scoreRef.current = 0;
      const nextStatus: GameStatus = autoStart ? 'playing' : 'ready';
      statusRef.current = nextStatus;
      setScore(0);
      setStatus(nextStatus);
      setLastBonus(null);
      drawFrame();
    },
    [drawFrame],
  );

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

  // Keyboard listener (stopPropagation so village movement is blocked)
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
      } else if (key === 'enter' && statusRef.current === 'gameover') {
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

  // Game tick loop
  useEffect(() => {
    drawFrame();

    const step = () => {
      animTickRef.current += 1;

      if (statusRef.current !== 'playing') {
        drawFrame();
        return;
      }

      if (queueRef.current.length > 0) {
        const next = queueRef.current.shift();
        if (next) dirRef.current = next;
      }

      const vec = DIR_VECTORS[dirRef.current];
      const currentSnake = snakeRef.current;
      const nextHead: Point = {
        x: currentSnake[0].x + vec.x,
        y: currentSnake[0].y + vec.y,
      };

      // Wall collision
      if (
        nextHead.x < 0 ||
        nextHead.x >= GRID_COLS ||
        nextHead.y < 0 ||
        nextHead.y >= GRID_ROWS
      ) {
        statusRef.current = 'gameover';
        setStatus('gameover');
        drawFrame();
        return;
      }

      const ateFood =
        nextHead.x === foodRef.current.x && nextHead.y === foodRef.current.y;

      // Tail moves away unless eating
      const bodyToCheck = ateFood
        ? currentSnake
        : currentSnake.slice(0, currentSnake.length - 1);

      const hitSelf = bodyToCheck.some(
        (seg) => seg.x === nextHead.x && seg.y === nextHead.y,
      );

      if (hitSelf) {
        statusRef.current = 'gameover';
        setStatus('gameover');
        drawFrame();
        return;
      }

      const updatedSnake = [nextHead, ...currentSnake];
      if (!ateFood) {
        updatedSnake.pop();
      } else {
        const points = foodRef.current.kind === 'golden' ? 30 : 10;
        const nextScore = scoreRef.current + points;
        scoreRef.current = nextScore;
        setScore(nextScore);
        setLastBonus(foodRef.current.kind === 'golden' ? '+30 Fruta Dourada!' : '+10');

        if (nextScore > hiScoreRef.current) {
          hiScoreRef.current = nextScore;
          setHighScore(nextScore);
          writeHighScore(nextScore);
        }

        const shouldForceGolden = nextScore > 0 && nextScore % 50 === 0;
        foodRef.current = spawnFood(updatedSnake, shouldForceGolden);
      }

      snakeRef.current = updatedSnake;
      drawFrame();
    };

    const tickSpeed = Math.max(MIN_TICK_MS, BASE_TICK_MS - Math.floor(score / 40) * 5);
    const intervalId = window.setInterval(step, tickSpeed);
    return () => window.clearInterval(intervalId);
  }, [drawFrame, score]);

  return (
    <div className="w-full max-w-[480px] mx-auto flex flex-col gap-3 select-none text-amber-50">
      {/* Header / HUD */}
      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1e1713] border border-amber-200/20 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0" />
          <div className="truncate">
            <h3 className="text-sm font-semibold tracking-tight text-amber-50 truncate">
              Lúcia, a Cobrinha
            </h3>
            {lastBonus ? (
              <p className="text-[11px] text-amber-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" strokeWidth={1.75} />
                <span>{lastBonus}</span>
              </p>
            ) : (
              <p className="text-[11px] text-amber-200/70">WASD ou Setas · Espaço pausa</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-amber-200/60">Pontos</div>
            <div className="text-sm font-bold tabular-nums text-emerald-400">{score}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-amber-200/60 flex items-center justify-end gap-1">
              <Trophy className="w-3 h-3 text-amber-300" strokeWidth={1.75} />
              <span>Recorde</span>
            </div>
            <div className="text-sm font-bold tabular-nums text-amber-300">{highScore}</div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={togglePause}
              aria-label={status === 'playing' ? 'Pausar jogo' : 'Iniciar ou retomar jogo'}
              className="p-2 rounded-lg bg-amber-200/10 hover:bg-amber-200/20 border border-amber-200/20 text-amber-100 transition-colors cursor-pointer"
            >
              {status === 'playing' ? (
                <Pause className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Play className="w-4 h-4 text-emerald-400" strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              onClick={() => resetGame(true)}
              aria-label="Reiniciar Lúcia, a Cobrinha"
              className="p-2 rounded-lg bg-amber-200/10 hover:bg-amber-200/20 border border-amber-200/20 text-amber-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      {/* Pixel Canvas Container */}
      <div className="relative rounded-xl overflow-hidden bg-[#151c15] border-2 border-amber-200/25 shadow-inner">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          style={{ imageRendering: 'pixelated' }}
          className="block w-full aspect-[18/14]"
        />

        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#1e1713]/80 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            {status === 'gameover' ? (
              <>
                <p className="text-base font-bold text-amber-300">Ops! Lúcia bateu!</p>
                <p className="text-xs text-amber-100/80 tabular-nums">
                  Pontuação final: <strong className="text-emerald-400">{score}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => resetGame(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Jogar de novo</span>
                </button>
              </>
            ) : status === 'paused' ? (
              <>
                <p className="text-base font-bold text-amber-100">Jogo Pausado</p>
                <button
                  type="button"
                  onClick={togglePause}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Continuar</span>
                </button>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-amber-100">
                  Colha maçãs (+10) e frutas douradas (+30)
                </p>
                <button
                  type="button"
                  onClick={() => resetGame(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Começar</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Compact On-Screen Mobile D-Pad */}
      <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1e1713] border border-amber-200/20 px-3 py-2">
        <div className="text-[11px] text-amber-200/75 leading-snug">
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-red-500" />
            <span>Maçã: +10</span>
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-300" />
            <span>Fruta Dourada: +30</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 w-[124px]" role="group" aria-label="Controles direcionais">
          <div />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              queueDirection('UP');
            }}
            aria-label="Mover para cima"
            className="h-9 flex items-center justify-center rounded-lg bg-amber-200/10 active:bg-emerald-500/30 border border-amber-200/20 text-amber-100 cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <div />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              queueDirection('LEFT');
            }}
            aria-label="Mover para a esquerda"
            className="h-9 flex items-center justify-center rounded-lg bg-amber-200/10 active:bg-emerald-500/30 border border-amber-200/20 text-amber-100 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              queueDirection('DOWN');
            }}
            aria-label="Mover para baixo"
            className="h-9 flex items-center justify-center rounded-lg bg-amber-200/10 active:bg-emerald-500/30 border border-amber-200/20 text-amber-100 cursor-pointer"
          >
            <ArrowDown className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              queueDirection('RIGHT');
            }}
            aria-label="Mover para a direita"
            className="h-9 flex items-center justify-center rounded-lg bg-amber-200/10 active:bg-emerald-500/30 border border-amber-200/20 text-amber-100 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
};
