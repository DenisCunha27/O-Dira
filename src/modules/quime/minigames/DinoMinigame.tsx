import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Play, RotateCcw, Trophy } from 'lucide-react';

type RunnerStatus = 'ready' | 'running' | 'gameover';
type ObstacleKind = 'cactus-sm' | 'cactus-lg' | 'cactus-pair' | 'rock';

interface Obstacle {
  x: number;
  width: number;
  height: number;
  kind: ObstacleKind;
}

interface Cloud {
  x: number;
  y: number;
  w: number;
  speed: number;
}

const CANVAS_W = 384;
const CANVAS_H = 168;
const GROUND_Y = 136;
const DINO_X = 36;
const DINO_W = 20;
const DINO_H = 22;
const JUMP_VELOCITY = -345;
const GRAVITY = 1080;
const BASE_SPEED = 152;
const MAX_SPEED = 320;
const HI_STORAGE_KEY = 'quime_dino_highscore_v1';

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
    // ignore storage errors
  }
}

function createObstacle(spawnX: number): Obstacle {
  const roll = Math.random();
  if (roll < 0.3) {
    return { x: spawnX, width: 12, height: 22, kind: 'cactus-sm' };
  }
  if (roll < 0.6) {
    return { x: spawnX, width: 14, height: 30, kind: 'cactus-lg' };
  }
  if (roll < 0.82) {
    return { x: spawnX, width: 22, height: 24, kind: 'cactus-pair' };
  }
  return { x: spawnX, width: 20, height: 15, kind: 'rock' };
}

function drawPixelDino(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  grounded: boolean,
  stepPhase: number,
  dead: boolean,
): void {
  const px = Math.round(x);
  const py = Math.round(y);

  const bodyColor = dead ? '#f87171' : '#34d399';
  const bellyColor = dead ? '#fecaca' : '#a7f3d0';
  const ridgeColor = dead ? '#dc2626' : '#059669';

  // Tail
  ctx.fillStyle = bodyColor;
  ctx.fillRect(px, py + 9, 4, 5);
  ctx.fillRect(px - 2, py + 7, 3, 4);

  // Torso
  ctx.fillRect(px + 4, py + 8, 10, 9);
  ctx.fillRect(px + 6, py + 6, 8, 11);

  // Belly highlight
  ctx.fillStyle = bellyColor;
  ctx.fillRect(px + 10, py + 10, 3, 6);

  // Head & snout
  ctx.fillStyle = bodyColor;
  ctx.fillRect(px + 9, py + 1, 10, 7);
  ctx.fillRect(px + 11, py, 7, 2);
  // Jaw
  ctx.fillRect(px + 12, py + 7, 6, 2);

  // Back pixel spikes
  ctx.fillStyle = ridgeColor;
  ctx.fillRect(px + 7, py + 2, 2, 3);
  ctx.fillRect(px + 5, py + 5, 2, 3);

  // Little arm
  ctx.fillStyle = bodyColor;
  ctx.fillRect(px + 14, py + 11, 3, 2);

  // Eye
  ctx.fillStyle = '#1e1713';
  if (dead) {
    ctx.fillRect(px + 12, py + 2, 1, 1);
    ctx.fillRect(px + 14, py + 2, 1, 1);
    ctx.fillRect(px + 13, py + 3, 1, 1);
    ctx.fillRect(px + 12, py + 4, 1, 1);
    ctx.fillRect(px + 14, py + 4, 1, 1);
  } else {
    ctx.fillRect(px + 13, py + 2, 2, 2);
  }

  // Legs
  ctx.fillStyle = bodyColor;
  if (!grounded) {
    ctx.fillRect(px + 6, py + 17, 3, 4);
    ctx.fillRect(px + 11, py + 16, 3, 4);
  } else if (stepPhase % 2 === 0) {
    ctx.fillRect(px + 6, py + 17, 3, 5);
    ctx.fillRect(px + 11, py + 17, 3, 3);
  } else {
    ctx.fillRect(px + 6, py + 17, 3, 3);
    ctx.fillRect(px + 11, py + 17, 3, 5);
  }
}

function drawSingleCactus(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  w: number,
  h: number,
): void {
  const px = Math.round(x);
  const topY = bottomY - h;

  // Trunk
  ctx.fillStyle = '#10b981';
  ctx.fillRect(px + Math.floor(w / 2) - 2, topY + 1, 5, h - 1);
  ctx.fillRect(px + Math.floor(w / 2) - 1, topY, 3, 2);

  // Arms
  ctx.fillRect(px, topY + 6, 3, 7);
  ctx.fillRect(px + 2, topY + 11, 3, 2);
  ctx.fillRect(px + w - 3, topY + 4, 3, 8);
  ctx.fillRect(px + w - 5, topY + 10, 3, 2);

  // Pixel shading & spines
  ctx.fillStyle = '#047857';
  ctx.fillRect(px + Math.floor(w / 2) + 1, topY + 2, 2, h - 2);
  ctx.fillStyle = '#a7f3d0';
  ctx.fillRect(px + Math.floor(w / 2) - 2, topY + 4, 1, 1);
  ctx.fillRect(px + Math.floor(w / 2) - 2, topY + 12, 1, 1);
}

function drawObstacle(ctx: CanvasRenderingContext2D, obs: Obstacle): void {
  const px = Math.round(obs.x);
  if (obs.kind === 'cactus-sm' || obs.kind === 'cactus-lg') {
    drawSingleCactus(ctx, px, GROUND_Y, obs.width, obs.height);
  } else if (obs.kind === 'cactus-pair') {
    drawSingleCactus(ctx, px, GROUND_Y, 10, 24);
    drawSingleCactus(ctx, px + 11, GROUND_Y, 10, 18);
  } else {
    // Pixel rock
    const topY = GROUND_Y - obs.height;
    ctx.fillStyle = '#78716c';
    ctx.fillRect(px + 3, topY + 2, 14, obs.height - 2);
    ctx.fillRect(px + 1, topY + 5, 18, obs.height - 5);
    ctx.fillRect(px + 6, topY, 8, 3);

    // Rock highlight & moss
    ctx.fillStyle = '#a8a29e';
    ctx.fillRect(px + 6, topY + 1, 5, 2);
    ctx.fillRect(px + 3, topY + 6, 4, 3);

    ctx.fillStyle = '#44403c';
    ctx.fillRect(px + 11, topY + 7, 7, obs.height - 7);

    ctx.fillStyle = '#34d399';
    ctx.fillRect(px + 4, topY + 2, 4, 2);
  }
}

export const DinoMinigame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const statusRef = useRef<RunnerStatus>('ready');
  const dinoYRef = useRef<number>(GROUND_Y - DINO_H);
  const dinoVyRef = useRef<number>(0);
  const speedRef = useRef<number>(BASE_SPEED);
  const distanceRef = useRef<number>(0);
  const obstaclesRef = useRef<Obstacle[]>([]);
  const nextSpawnGapRef = useRef<number>(170);
  const groundScrollRef = useRef<number>(0);
  const cloudsRef = useRef<Cloud[]>([
    { x: 64, y: 26, w: 28, speed: 14 },
    { x: 205, y: 42, w: 34, speed: 10 },
    { x: 320, y: 22, w: 24, speed: 17 },
  ]);
  const collisionTimeRef = useRef<number>(0);
  const scoreRef = useRef<number>(0);
  const hiScoreRef = useRef<number>(readHighScore());

  const [status, setStatus] = useState<RunnerStatus>('ready');
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(hiScoreRef.current);

  const resetAndStart = useCallback(() => {
    dinoYRef.current = GROUND_Y - DINO_H;
    dinoVyRef.current = 0;
    speedRef.current = BASE_SPEED;
    distanceRef.current = 0;
    obstaclesRef.current = [createObstacle(CANVAS_W + 40)];
    nextSpawnGapRef.current = 180;
    scoreRef.current = 0;
    statusRef.current = 'running';
    setScore(0);
    setStatus('running');
  }, []);

  const triggerJumpOrRestart = useCallback(() => {
    if (statusRef.current === 'ready') {
      resetAndStart();
      dinoVyRef.current = JUMP_VELOCITY;
      return;
    }

    if (statusRef.current === 'gameover') {
      // Short 140ms guard so a mid-air tap right at collision doesn't skip the restart
      if (performance.now() - collisionTimeRef.current >= 140) {
        resetAndStart();
      }
      return;
    }

    const isGrounded = dinoYRef.current >= GROUND_Y - DINO_H - 0.5;
    if (isGrounded) {
      dinoVyRef.current = JUMP_VELOCITY;
    }
  }, [resetAndStart]);

  // Keyboard listener (stopPropagation so village movement doesn't trigger)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === ' ' || key === 'arrowup' || key === 'w') {
        e.preventDefault();
        e.stopPropagation();
        triggerJumpOrRestart();
      } else if (key === 'r' && statusRef.current === 'gameover') {
        e.preventDefault();
        e.stopPropagation();
        resetAndStart();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [resetAndStart, triggerJumpOrRestart]);

  // Main animation loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const renderScene = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = false;

      // Sky gradient (warm night/twilight wood tone)
      ctx.fillStyle = '#18120f';
      ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

      // Crescent moon + pixel stars
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(334, 18, 10, 10);
      ctx.fillStyle = '#18120f';
      ctx.fillRect(338, 18, 7, 7);

      ctx.fillStyle = 'rgba(253, 230, 138, 0.45)';
      ctx.fillRect(46, 20, 2, 2);
      ctx.fillRect(140, 14, 2, 2);
      ctx.fillRect(256, 30, 2, 2);
      ctx.fillRect(298, 16, 2, 2);

      // Pixel clouds
      ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
      for (const cloud of cloudsRef.current) {
        const cx = Math.round(cloud.x);
        ctx.fillRect(cx + 4, cloud.y, cloud.w - 8, 5);
        ctx.fillRect(cx, cloud.y + 3, cloud.w, 4);
      }

      // Ground earth
      ctx.fillStyle = '#291e17';
      ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(0, GROUND_Y, CANVAS_W, 2);

      // Scrolling pebbles/grass pixels
      const scroll = Math.floor(groundScrollRef.current);
      for (let i = 0; i < 16; i++) {
        const gx = ((i * 28 - scroll) % CANVAS_W + CANVAS_W) % CANVAS_W;
        ctx.fillStyle = i % 3 === 0 ? '#34d399' : '#78350f';
        ctx.fillRect(gx, GROUND_Y - 1, 3, 1);
        ctx.fillStyle = '#573b2a';
        ctx.fillRect((gx + 11) % CANVAS_W, GROUND_Y + 7 + (i % 4) * 3, 4, 2);
      }

      // Obstacles
      for (const obs of obstaclesRef.current) {
        drawObstacle(ctx, obs);
      }

      // Dino
      const grounded = dinoYRef.current >= GROUND_Y - DINO_H - 0.5;
      const stepPhase = Math.floor(distanceRef.current / 18);
      drawPixelDino(
        ctx,
        DINO_X,
        dinoYRef.current,
        grounded,
        stepPhase,
        statusRef.current === 'gameover',
      );
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (statusRef.current === 'running') {
        // Speed ramp
        speedRef.current = Math.min(MAX_SPEED, BASE_SPEED + distanceRef.current * 0.022);
        const movePx = speedRef.current * dt;
        distanceRef.current += movePx;
        groundScrollRef.current += movePx;

        // Clouds
        for (const cloud of cloudsRef.current) {
          cloud.x -= cloud.speed * dt;
          if (cloud.x + cloud.w < 0) {
            cloud.x = CANVAS_W + 16;
          }
        }

        // Dino physics
        dinoVyRef.current += GRAVITY * dt;
        dinoYRef.current += dinoVyRef.current * dt;
        if (dinoYRef.current >= GROUND_Y - DINO_H) {
          dinoYRef.current = GROUND_Y - DINO_H;
          dinoVyRef.current = 0;
        }

        // Obstacles move & spawn
        const nextObstacles: Obstacle[] = [];
        for (const obs of obstaclesRef.current) {
          obs.x -= movePx;
          if (obs.x + obs.width > -10) {
            nextObstacles.push(obs);
          }
        }
        obstaclesRef.current = nextObstacles;

        const lastObs = nextObstacles[nextObstacles.length - 1];
        if (!lastObs || CANVAS_W - (lastObs.x + lastObs.width) >= nextSpawnGapRef.current) {
          obstaclesRef.current.push(createObstacle(CANVAS_W + 16));
          const minGap = 105 + (speedRef.current - BASE_SPEED) * 0.35;
          nextSpawnGapRef.current = minGap + Math.random() * 110;
        }

        // Forgiving hitbox collision
        const dinoBox = {
          x: DINO_X + 5,
          y: dinoYRef.current + 4,
          w: DINO_W - 8,
          h: DINO_H - 6,
        };

        for (const obs of obstaclesRef.current) {
          const obsBox = {
            x: obs.x + 2,
            y: GROUND_Y - obs.height + 3,
            w: obs.width - 4,
            h: obs.height - 4,
          };

          const overlapped =
            dinoBox.x < obsBox.x + obsBox.w &&
            dinoBox.x + dinoBox.w > obsBox.x &&
            dinoBox.y < obsBox.y + obsBox.h &&
            dinoBox.y + dinoBox.h > obsBox.y;

          if (overlapped) {
            statusRef.current = 'gameover';
            collisionTimeRef.current = performance.now();
            setStatus('gameover');
            break;
          }
        }

        // Score update
        const currentScore = Math.floor(distanceRef.current / 10);
        if (currentScore !== scoreRef.current) {
          scoreRef.current = currentScore;
          setScore(currentScore);
          if (currentScore > hiScoreRef.current) {
            hiScoreRef.current = currentScore;
            setHighScore(currentScore);
            writeHighScore(currentScore);
          }
        }
      }

      renderScene();
      rafId = window.requestAnimationFrame(tick);
    };

    renderScene();
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="w-full max-w-[480px] mx-auto flex flex-col gap-3 select-none text-amber-50">
      {/* HUD */}
      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1e1713] border border-amber-200/20 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0" />
          <div className="truncate">
            <h3 className="text-sm font-semibold tracking-tight text-amber-50 truncate">
              Jurassir · Dino Run
            </h3>
            <p className="text-[11px] text-amber-200/70">Espaço, Seta ↑ ou Toque para pular</p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-amber-200/60">Distância</div>
            <div className="text-sm font-bold tabular-nums text-emerald-400">{score}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-amber-200/60 flex items-center justify-end gap-1">
              <Trophy className="w-3 h-3 text-amber-300" strokeWidth={1.75} />
              <span>Recorde</span>
            </div>
            <div className="text-sm font-bold tabular-nums text-amber-300">{highScore}</div>
          </div>

          <button
            type="button"
            onClick={resetAndStart}
            aria-label="Reiniciar Jurassir Dino Run"
            className="p-2 rounded-lg bg-amber-200/10 hover:bg-amber-200/20 border border-amber-200/20 text-amber-100 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Pixel Canvas */}
      <div
        onPointerDown={(e) => {
          e.preventDefault();
          triggerJumpOrRestart();
        }}
        className="relative rounded-xl overflow-hidden bg-[#18120f] border-2 border-amber-200/25 shadow-inner cursor-pointer touch-manipulation"
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          style={{ imageRendering: 'pixelated' }}
          className="block w-full aspect-[16/7]"
        />

        {status === 'ready' && (
          <div className="absolute inset-0 bg-[#1e1713]/65 flex flex-col items-center justify-center gap-2 p-3 text-center">
            <p className="text-xs sm:text-sm font-medium text-amber-100">
              Pule cactos e pedras pelo caminho da vila
            </p>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-semibold">
              <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Toque ou aperte Espaço</span>
            </span>
          </div>
        )}

        {status === 'gameover' && (
          <div className="absolute inset-0 bg-[#1e1713]/75 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 p-3 text-center">
            <p className="text-base font-bold text-amber-300">Jurassir tropeçou!</p>
            <p className="text-xs text-amber-100/80 tabular-nums">
              Distância: <strong className="text-emerald-400">{score}</strong>
            </p>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-semibold">
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Toque ou aperte Espaço para recomeçar</span>
            </span>
          </div>
        )}
      </div>

      {/* Mobile Jump Button */}
      <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1e1713] border border-amber-200/20 px-3 py-2">
        <span className="text-[11px] text-amber-200/75">
          Velocidade aumenta conforme você corre mais longe.
        </span>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            triggerJumpOrRestart();
          }}
          aria-label="Pular ou reiniciar corrida"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500/20 active:bg-emerald-500/35 border border-emerald-400/40 text-emerald-300 text-xs font-semibold shrink-0 cursor-pointer touch-manipulation"
        >
          <ArrowUp className="w-4 h-4" strokeWidth={1.75} />
          <span>{status === 'gameover' ? 'Recomeçar' : 'Pular'}</span>
        </button>
      </div>
    </div>
  );
};
