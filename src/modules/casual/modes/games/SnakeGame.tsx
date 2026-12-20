import React, { useEffect, useRef, useState } from 'react';
import { Ghost, LogOut, Magnet, Pause, Play, Volume2, VolumeX, Zap } from 'lucide-react';
import type { QuimeAvatarConfig } from '../../../../core/types/vault';
import { casualSfx, isCasualAudioMuted, setCasualAudioMuted } from '../../../../shared/utils/casualAudio';
import { AccessibleTooltip } from '../../../../shared/ui';
import {
  DEFAULT_QUIME_AVATAR,
  drawQuimePixelHead,
  pxRect,
} from './quimePixelSprites';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  coloredOutlineFor,
  hashCoordInt,
  hexWithAlpha,
  hueShiftShade,
  pxShadowOval,
  pxStepHalo,
  setupCrispContext,
} from '../../quime/quimePixelSystem';
import { PixelBadge, PixelButton, PixelPanel } from '../../quime/QuimePixelUi';

// ========================
// 8. SNAKE GAME PREMIUM (Cobra Articulada + Cobras Rivais IA + Power-ups Fantasma/Ímã/Laser)
// ========================
type SnakeMode = 'classico' | 'sem_paredes' | 'progressivo' | 'arena';
type PowerupKind = 'ghost' | 'magnet' | 'laser';

interface SnakePowerup {
  x: number;
  y: number;
  kind: PowerupKind;
  ttl: number;
}

interface RivalSnake {
  segments: Array<{ x: number; y: number }>;
  dir: { x: number; y: number };
  color: string;
  respawnTimer: number;
}

interface BonusOrb {
  x: number;
  y: number;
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

interface SnakeParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface TrailNode {
  x: number;
  y: number;
  life: number;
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

const SNAKE_MODES: Array<{ id: SnakeMode; label: string; desc: string }> = [
  { id: 'classico', label: 'Clássico', desc: 'Paredes sólidas e ritmo equilibrado' },
  { id: 'sem_paredes', label: 'Sem Paredes', desc: 'Atravesse as bordas da arena' },
  { id: 'progressivo', label: 'Velocidade Progressiva', desc: 'Acelera a cada fruta coletada' },
  { id: 'arena', label: 'Arena (Cobras Rivais IA)', desc: '2–3 rivais IA disputam frutas e explodem em bônus!' },
];

export function SnakeGamePanel({
  bestScore,
  onSaveBest,
  onGameOver,
  playerAvatar,
  onExit,
}: {
  bestScore: number;
  onSaveBest: (score: number) => void;
  onGameOver?: (score: number) => void;
  playerAvatar?: QuimeAvatarConfig;
  onExit?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<SnakeMode>('classico');
  const [phase, setPhase] = useState<'title' | 'playing' | 'paused' | 'gameover'>('title');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [speedLevel, setSpeedLevel] = useState(1);
  const [activePowerup, setActivePowerup] = useState<{ kind: PowerupKind; sec: number } | null>(null);
  const [muted, setMuted] = useState(isCasualAudioMuted());

  const phaseRef = useRef(phase);
  const modeRef = useRef(mode);
  const bestRef = useRef(bestScore);
  const onSaveBestRef = useRef(onSaveBest);
  const onGameOverRef = useRef(onGameOver);
  const avatarRef = useRef<QuimeAvatarConfig>(playerAvatar ?? DEFAULT_QUIME_AVATAR);
  const restartRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    avatarRef.current = playerAvatar ?? DEFAULT_QUIME_AVATAR;
  }, [playerAvatar]);

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    return () => {
      if (document.body.dataset.state === phase) delete document.body.dataset.state;
    };
  }, [phase]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    bestRef.current = bestScore;
  }, [bestScore]);

  useEffect(() => {
    onSaveBestRef.current = onSaveBest;
    onGameOverRef.current = onGameOver;
  }, [onSaveBest, onGameOver]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const GRID = 20;
    const CELL = 24; // 480x480 crisp canvas
    const GOLDEN_TTL = 7.0;

    let snake: Array<{ x: number; y: number }> = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    let prevSnake: Array<{ x: number; y: number }> = snake.map((s) => ({ ...s }));
    let dir = { x: 1, y: 0 };
    const dirQueue: Array<{ x: number; y: number }> = [];
    let food = { x: 15, y: 10 };
    let goldenFood: { x: number; y: number; ttl: number; maxTtl: number } | null = null;
    let powerup: SnakePowerup | null = null;
    let ghostTimer = 0;
    let magnetTimer = 0;
    let powerupSpawnCd = 5.5;
    let laserBeam: LaserBeam | null = null;
    let rivals: RivalSnake[] = [];
    let bonusOrbs: BonusOrb[] = [];
    let curScore = 0;
    let fruitsEaten = 0;
    let curCombo = 1;
    let comboTimer = 0;
    let accum = 0;
    let shake = 0;
    let trailAccum = 0;
    let trail: TrailNode[] = [];
    let rings: CollectRing[] = [];
    let popups: FloatingPopup[] = [];

    const RIVAL_COLORS = [QUIME_PALETTE.uiRose, QUIME_PALETTE.uiSky, QUIME_PALETTE.uiViolet];

    const createRivals = (): RivalSnake[] => [
      { segments: [{ x: 3, y: 3 }, { x: 2, y: 3 }, { x: 1, y: 3 }], dir: { x: 1, y: 0 }, color: RIVAL_COLORS[0], respawnTimer: 0 },
      { segments: [{ x: 16, y: 16 }, { x: 17, y: 16 }, { x: 18, y: 16 }], dir: { x: -1, y: 0 }, color: RIVAL_COLORS[1], respawnTimer: 0 },
      { segments: [{ x: 16, y: 3 }, { x: 16, y: 2 }, { x: 16, y: 1 }], dir: { x: 0, y: 1 }, color: RIVAL_COLORS[2], respawnTimer: 0 },
    ];

    const explodeRival = (r: RivalSnake) => {
      for (const seg of r.segments) {
        bonusOrbs.push({ x: seg.x, y: seg.y, color: r.color, ttl: 10 });
        spawnBurst(seg.x, seg.y, r.color, 6);
      }
      r.segments = [];
      r.respawnTimer = 4.5;
      casualSfx.explosion();
    };

    const particles: SnakeParticle[] = Array.from({ length: 64 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.4,
      size: 3,
      color: '#34D399',
    }));

    const spawnBurst = (gx: number, gy: number, color: string, count = 14) => {
      const cx = gx * CELL + CELL / 2;
      const cy = gy * CELL + CELL / 2;
      rings.push({ x: cx, y: cy, radius: 6, maxRadius: 28, life: 0.36, color });
      let n = 0;
      for (const p of particles) {
        if (!p.active) {
          p.active = true;
          p.x = cx;
          p.y = cy;
          const a = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 145;
          p.vx = Math.cos(a) * spd;
          p.vy = Math.sin(a) * spd;
          p.maxLife = 0.36 + Math.random() * 0.24;
          p.life = p.maxLife;
          p.size = 2 + Math.random() * 2.5;
          p.color = color;
          n++;
          if (n >= count) break;
        }
      }
    };

    const randomFreeCell = () => {
      for (let tries = 0; tries < 100; tries++) {
        const x = Math.floor(Math.random() * GRID);
        const y = Math.floor(Math.random() * GRID);
        const onSnake = snake.some((s) => s.x === x && s.y === y);
        const onFood = food.x === x && food.y === y;
        const onGolden = goldenFood !== null && goldenFood.x === x && goldenFood.y === y;
        if (!onSnake && !onFood && !onGolden) return { x, y };
      }
      return { x: 2, y: 2 };
    };

    const resetGame = () => {
      snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 },
      ];
      prevSnake = snake.map((s) => ({ ...s }));
      dir = { x: 1, y: 0 };
      dirQueue.length = 0;
      goldenFood = null;
      powerup = null;
      ghostTimer = 0;
      magnetTimer = 0;
      powerupSpawnCd = 4.5;
      laserBeam = null;
      bonusOrbs = [];
      rivals = modeRef.current === 'arena' ? createRivals() : [];
      setActivePowerup(null);
      food = randomFreeCell();
      curScore = 0;
      fruitsEaten = 0;
      curCombo = 1;
      comboTimer = 0;
      accum = 0;
      shake = 0;
      trail = [];
      rings = [];
      popups = [];
      setScore(0);
      setCombo(1);
      setSpeedLevel(1);
      setPhase('playing');
      casualSfx.match();
    };
    restartRef.current = resetGame;

    const queueDir = (nx: number, ny: number) => {
      const last = dirQueue.length > 0 ? dirQueue[dirQueue.length - 1] : dir;
      if (last.x === -nx && last.y === -ny) return;
      if (last.x === nx && last.y === ny) return;
      if (dirQueue.length < 2) dirQueue.push({ x: nx, y: ny });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        resetGame();
        return;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (phaseRef.current === 'playing') setPhase('paused');
        else if (phaseRef.current === 'paused') setPhase('playing');
        return;
      }
      if (e.code === 'KeyR' && phaseRef.current === 'gameover') {
        resetGame();
        return;
      }
      if (phaseRef.current !== 'playing') return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        queueDir(0, -1);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        queueDir(0, 1);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        queueDir(-1, 0);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        queueDir(1, 0);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    let rafId = 0;
    let prevTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const baseStep =
        modeRef.current === 'progressivo'
          ? Math.max(0.052, 0.132 - fruitsEaten * 0.0045)
          : Math.max(0.088, 0.132 - fruitsEaten * 0.0012);

      if (phaseRef.current === 'playing') {
        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) {
            curCombo = 1;
            setCombo(1);
          }
        }
        if (goldenFood) {
          goldenFood.ttl -= dt;
          if (goldenFood.ttl <= 0) goldenFood = null;
        }
        if (ghostTimer > 0) {
          ghostTimer = Math.max(0, ghostTimer - dt);
          setActivePowerup(ghostTimer > 0 ? { kind: 'ghost', sec: Math.ceil(ghostTimer) } : null);
        }
        if (magnetTimer > 0) {
          magnetTimer = Math.max(0, magnetTimer - dt);
          if (ghostTimer <= 0) {
            setActivePowerup(magnetTimer > 0 ? { kind: 'magnet', sec: Math.ceil(magnetTimer) } : null);
          }
        }
        if (laserBeam) {
          laserBeam.life -= dt;
          if (laserBeam.life <= 0) laserBeam = null;
        }
        if (powerup) {
          powerup.ttl -= dt;
          if (powerup.ttl <= 0) powerup = null;
        } else {
          powerupSpawnCd -= dt;
          if (powerupSpawnCd <= 0) {
            powerupSpawnCd = 8 + Math.random() * 5;
            const kinds: PowerupKind[] = ['ghost', 'magnet', 'laser'];
            const cell = randomFreeCell();
            powerup = { ...cell, kind: kinds[Math.floor(Math.random() * kinds.length)], ttl: 9.5 };
          }
        }
        bonusOrbs = bonusOrbs.filter((o) => {
          o.ttl -= dt;
          return o.ttl > 0;
        });
        if (shake > 0) shake = Math.max(0, shake - dt * 28);

        accum += dt;
        while (accum >= baseStep) {
          accum -= baseStep;
          prevSnake = snake.map((s) => ({ ...s }));
          if (dirQueue.length > 0) dir = dirQueue.shift()!;

          let nx = snake[0].x + dir.x;
          let ny = snake[0].y + dir.y;

          if (modeRef.current === 'sem_paredes' || modeRef.current === 'arena') {
            nx = (nx + GRID) % GRID;
            ny = (ny + GRID) % GRID;
          } else if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
            shake = 9;
            casualSfx.defeat();
            if (curScore > bestRef.current) onSaveBestRef.current(curScore);
            onGameOverRef.current?.(curScore);
            setPhase('gameover');
            break;
          }

          const hitSelf = snake.some((s) => s.x === nx && s.y === ny);
          const hitRival = rivals.some((r) => r.segments.some((s) => s.x === nx && s.y === ny));
          if ((hitSelf || hitRival) && ghostTimer <= 0) {
            shake = 9;
            casualSfx.defeat();
            if (curScore > bestRef.current) onSaveBestRef.current(curScore);
            onGameOverRef.current?.(curScore);
            setPhase('gameover');
            break;
          }

          snake.unshift({ x: nx, y: ny });

          // Magnet pulls food & nearby bonus orbs 1 cell closer
          if (magnetTimer > 0) {
            const distF = Math.hypot(food.x - nx, food.y - ny);
            if (distF > 0 && distF <= 5) {
              food.x += Math.sign(nx - food.x);
              food.y += Math.sign(ny - food.y);
            }
          }

          // Collect special power-up
          if (powerup && nx === powerup.x && ny === powerup.y) {
            const picked = powerup.kind;
            powerup = null;
            if (picked === 'ghost') {
              ghostTimer = 6.5;
              setActivePowerup({ kind: 'ghost', sec: 7 });
              popups.push({ x: nx * CELL + CELL / 2, y: ny * CELL, text: 'FANTASMA!', color: '#38BDF8', life: 1.0 });
            } else if (picked === 'magnet') {
              magnetTimer = 7.5;
              setActivePowerup({ kind: 'magnet', sec: 8 });
              popups.push({ x: nx * CELL + CELL / 2, y: ny * CELL, text: 'ÍMÃ!', color: '#E879F9', life: 1.0 });
            } else {
              laserBeam = { x: nx, y: ny, dx: dir.x, dy: dir.y, life: 0.4 };
              popups.push({ x: nx * CELL + CELL / 2, y: ny * CELL, text: 'LASER!', color: '#FB923C', life: 1.0 });
              // Destroy any rival in laser path
              for (const r of rivals) {
                const hitByLaser = r.segments.some(
                  (seg) =>
                    (dir.x !== 0 && seg.y === ny && Math.sign(seg.x - nx) === dir.x) ||
                    (dir.y !== 0 && seg.x === nx && Math.sign(seg.y - ny) === dir.y)
                );
                if (hitByLaser) explodeRival(r);
              }
            }
            spawnBurst(nx, ny, '#38BDF8', 16);
            casualSfx.match();
          }

          // Collect bonus orbs from exploded rivals
          const orbIdx = bonusOrbs.findIndex((o) => o.x === nx && o.y === ny);
          if (orbIdx !== -1) {
            const orb = bonusOrbs[orbIdx];
            bonusOrbs.splice(orbIdx, 1);
            curScore += 15;
            setScore(curScore);
            if (curScore > bestRef.current) onSaveBestRef.current(curScore);
            spawnBurst(nx, ny, orb.color, 10);
            popups.push({ x: nx * CELL + CELL / 2, y: ny * CELL, text: '+15', color: orb.color, life: 0.7 });
            casualSfx.gem();
          }

          // Step Arena Rival Snakes AI
          if (modeRef.current === 'arena') {
            for (const r of rivals) {
              if (r.segments.length === 0) {
                r.respawnTimer -= baseStep;
                if (r.respawnTimer <= 0) {
                  const sp = randomFreeCell();
                  r.segments = [sp, { x: (sp.x - 1 + GRID) % GRID, y: sp.y }, { x: (sp.x - 2 + GRID) % GRID, y: sp.y }];
                  r.dir = { x: 1, y: 0 };
                }
                continue;
              }
              const head = r.segments[0];
              const candidates = [
                { x: 1, y: 0 },
                { x: -1, y: 0 },
                { x: 0, y: 1 },
                { x: 0, y: -1 },
              ].filter((d) => !(d.x === -r.dir.x && d.y === -r.dir.y));
              candidates.sort((a, b) => {
                const da = Math.abs(((head.x + a.x + GRID) % GRID) - food.x) + Math.abs(((head.y + a.y + GRID) % GRID) - food.y);
                const db = Math.abs(((head.x + b.x + GRID) % GRID) - food.x) + Math.abs(((head.y + b.y + GRID) % GRID) - food.y);
                return da - db;
              });
              const chosen = candidates[0] || r.dir;
              r.dir = chosen;
              const rx = (head.x + chosen.x + GRID) % GRID;
              const ry = (head.y + chosen.y + GRID) % GRID;
              // If rival crashes into player's body -> explodes into bonus orbs!
              if (snake.some((s) => s.x === rx && s.y === ry)) {
                explodeRival(r);
                popups.push({ x: rx * CELL + CELL / 2, y: ry * CELL, text: 'RIVAL EXPLODIU!', color: '#FACC15', life: 1.0 });
                continue;
              }
              r.segments.unshift({ x: rx, y: ry });
              if (rx === food.x && ry === food.y) {
                food = randomFreeCell();
              } else {
                r.segments.pop();
              }
            }
          }

          let ate = false;
          if (nx === food.x && ny === food.y) {
            ate = true;
            fruitsEaten += 1;
            const gained = 10 * curCombo;
            curScore += gained;
            curCombo = Math.min(5, curCombo + 1);
            comboTimer = 4.2;
            setScore(curScore);
            setCombo(curCombo);
            setSpeedLevel(1 + Math.floor(fruitsEaten / 3));
            if (curScore > bestRef.current) onSaveBestRef.current(curScore);
            spawnBurst(nx, ny, '#F43F5E', 14);
            popups.push({
              x: nx * CELL + CELL / 2,
              y: ny * CELL,
              text: `+${gained}`,
              color: '#FDE047',
              life: 0.78,
            });
            casualSfx.eat();
            food = randomFreeCell();
            if (!goldenFood && (fruitsEaten % 4 === 0 || Math.random() < 0.25)) {
              const gf = randomFreeCell();
              goldenFood = { ...gf, ttl: GOLDEN_TTL, maxTtl: GOLDEN_TTL };
            }
          } else if (goldenFood && nx === goldenFood.x && ny === goldenFood.y) {
            ate = true;
            fruitsEaten += 1;
            const gained = 30 * curCombo;
            curScore += gained;
            curCombo = Math.min(5, curCombo + 1);
            comboTimer = 5.0;
            setScore(curScore);
            setCombo(curCombo);
            setSpeedLevel(1 + Math.floor(fruitsEaten / 3));
            if (curScore > bestRef.current) onSaveBestRef.current(curScore);
            spawnBurst(nx, ny, '#FACC15', 22);
            popups.push({
              x: nx * CELL + CELL / 2,
              y: ny * CELL,
              text: `+${gained} ★`,
              color: '#FACC15',
              life: 0.95,
            });
            casualSfx.gem();
            goldenFood = null;
          }

          if (!ate) {
            snake.pop();
          } else {
            prevSnake.push({ ...prevSnake[prevSnake.length - 1] });
          }
        }
      }

      // Compute interpolated snake positions
      const alpha = phaseRef.current === 'playing' ? Math.min(1, accum / baseStep) : 1;
      const interpPts = snake.map((cur, i) => {
        const prev = prevSnake[i] || cur;
        const wrapJump = Math.abs(cur.x - prev.x) > 1 || Math.abs(cur.y - prev.y) > 1;
        const ix = wrapJump ? cur.x : prev.x + (cur.x - prev.x) * alpha;
        const iy = wrapJump ? cur.y : prev.y + (cur.y - prev.y) * alpha;
        return { px: ix * CELL + CELL / 2, py: iy * CELL + CELL / 2, wrapJump };
      });

      // Emit soft glowing trail from tail/body while moving
      if (phaseRef.current === 'playing') {
        trailAccum += dt;
        if (trailAccum >= 0.025 && interpPts.length > 0) {
          trailAccum = 0;
          const tail = interpPts[interpPts.length - 1];
          trail.push({
            x: tail.px,
            y: tail.py,
            life: 0.45,
            color: curCombo >= 3 ? '#FACC15' : '#34D399',
          });
          if (trail.length > 36) trail.shift();
        }
      }

      trail = trail.filter((t) => {
        t.life -= dt;
        return t.life > 0;
      });
      rings = rings.filter((r) => {
        r.life -= dt;
        r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 11);
        return r.life > 0;
      });

      // Step particles & floating popups
      for (const p of particles) {
        if (!p.active) continue;
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.95;
        p.vy *= 0.95;
        if (p.life <= 0) p.active = false;
      }
      popups = popups.filter((pp) => {
        pp.life -= dt;
        pp.y -= 36 * dt;
        return pp.life > 0;
      });

      // Render 480x480 Crisp Pixel-Art Arena
      setupCrispContext(ctx);
      ctx.save();
      if (shake > 0) {
        ctx.translate(
          Math.round((Math.random() - 0.5) * shake),
          Math.round((Math.random() - 0.5) * shake)
        );
      }

      // Organic stepped pixel meadow (night palette + hashCoordInt micro-details)
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const base = (r + c) % 2 === 0 ? QUIME_PALETTE.night[0] : QUIME_PALETTE.night[1];
          ctx.fillStyle = base;
          ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
          const v = hashCoordInt(c, r, 9, 41);
          if (v === 1) {
            pxRect(ctx, c * CELL + 6, r * CELL + 12, 4, 2, QUIME_PALETTE.grass[0]);
            pxRect(ctx, c * CELL + 8, r * CELL + 10, 2, 2, QUIME_PALETTE.grass[1]);
          } else if (v === 4) {
            pxRect(ctx, c * CELL + 14, r * CELL + 6, 3, 2, QUIME_PALETTE.stone[1]);
          } else if (v === 7) {
            pxRect(ctx, c * CELL + 4, r * CELL + 18, 2, 2, QUIME_PALETTE.night[2]);
          }
        }
      }

      // Pixel dashed border when in Sem Paredes mode
      if (modeRef.current === 'sem_paredes') {
        ctx.fillStyle = hexWithAlpha(QUIME_PALETTE.water[3], 0.65);
        for (let i = 0; i < GRID * CELL; i += 16) {
          ctx.fillRect(i, 0, 8, 3);
          ctx.fillRect(i, GRID * CELL - 3, 8, 3);
          ctx.fillRect(0, i, 3, 8);
          ctx.fillRect(GRID * CELL - 3, i, 3, 8);
        }
      }

      // Crisp Pixel Trail behind Snake
      for (const node of trail) {
        const ratio = Math.max(0, node.life / 0.45);
        const sz = Math.max(2, Math.round(ratio * 4) * 2);
        ctx.save();
        ctx.globalAlpha = ratio * 0.42;
        pxRect(ctx, Math.round(node.x - sz / 2), Math.round(node.y - sz / 2), sz, sz, node.color);
        ctx.restore();
      }

      // Pixel-Art Apple + Contact Shadow
      const pulseStep = Math.sin(now / 180) > 0 ? 1 : 0;
      const fx = Math.round(food.x * CELL + CELL / 2);
      const fy = Math.round(food.y * CELL + CELL / 2);
      pxShadowOval(ctx, fx, fy + 8, 7, 2, QUIME_PALETTE.inkShadowStrong, 2);
      pxRect(ctx, fx - 8 - pulseStep, fy - 6 - pulseStep, 16 + pulseStep * 2, 14 + pulseStep * 2, QUIME_PALETTE.inkWine);
      pxRect(ctx, fx - 6 - pulseStep, fy - 4 - pulseStep, 12 + pulseStep * 2, 10 + pulseStep * 2, QUIME_PALETTE.uiRose);
      pxRect(ctx, fx - 4, fy - 2, 4, 4, QUIME_PALETTE.neon[4]);
      pxRect(ctx, fx - 1, fy - 10, 2, 4, QUIME_PALETTE.dirt[2]);
      pxRect(ctx, fx + 1, fy - 10, 4, 2, QUIME_PALETTE.uiEmerald);

      // Timed Golden Special Fruit (+30 pts) with stepped halo & pixel countdown
      if (goldenFood) {
        const gx = Math.round(goldenFood.x * CELL + CELL / 2);
        const gy = Math.round(goldenFood.y * CELL + CELL / 2);
        const pct = Math.max(0, goldenFood.ttl / goldenFood.maxTtl);
        const barW = Math.round(20 * pct);
        pxStepHalo(ctx, gx, gy, 15, QUIME_PALETTE.uiGold, 2, 0.7);
        pxShadowOval(ctx, gx, gy + 8, 7, 2, QUIME_PALETTE.inkShadowStrong, 2);
        pxRect(ctx, gx - 10, gy - 13, 20, 2, QUIME_PALETTE.inkDeep);
        pxRect(ctx, gx - 10, gy - 13, barW, 2, pct < 0.3 ? QUIME_PALETTE.uiRose : QUIME_PALETTE.uiGold);

        pxRect(ctx, gx - 8, gy - 6, 16, 14, QUIME_PALETTE.dirt[1]);
        pxRect(ctx, gx - 6, gy - 4, 12, 10, QUIME_PALETTE.uiGold);
        pxRect(ctx, gx - 4, gy - 2, 4, 4, QUIME_PALETTE.uiCream);
        pxRect(ctx, gx - 1, gy - 10, 2, 4, QUIME_PALETTE.dirt[2]);
        pxRect(ctx, gx + 1, gy - 10, 4, 2, QUIME_PALETTE.grass[4]);
      }

      // Pixel-Art Snake Body Segments using playerAvatar.skinTone + Hue Shifting
      const curAvatar = avatarRef.current;
      const skinBase = curAvatar.skinTone;
      const skinBorder = coloredOutlineFor(skinBase);
      const skinShade = hueShiftShade(skinBase, -0.32);
      const skinHighlight = hueShiftShade(skinBase, 0.34);

      ctx.save();
      if (ghostTimer > 0) {
        ctx.globalAlpha = 0.62;
      }

      // Draw body segments tail -> neck
      for (let i = interpPts.length - 1; i >= 1; i--) {
        const { px, py } = interpPts[i];
        const t = i / Math.max(1, interpPts.length);
        const half = i === interpPts.length - 1 ? 7 : Math.max(8, Math.round(10 - t * 2));
        const size = half * 2;
        const sx = Math.round(px - half);
        const sy = Math.round(py - half);

        // Connector bridge toward previous segment so pixel body stays contiguous
        const prevPt = interpPts[i - 1];
        if (prevPt && Math.hypot(px - prevPt.px, py - prevPt.py) <= CELL * 1.5) {
          const mx = Math.round((px + prevPt.px) * 0.5 - (half - 1));
          const my = Math.round((py + prevPt.py) * 0.5 - (half - 1));
          const mSize = (half - 1) * 2;
          pxRect(ctx, mx, my, mSize, mSize, ghostTimer > 0 ? QUIME_PALETTE.water[2] : skinBorder);
          pxRect(ctx, mx + 2, my + 2, mSize - 4, mSize - 4, skinBase);
        }

        pxShadowOval(ctx, Math.round(px), Math.round(py + half + 1), half - 1, 2, QUIME_PALETTE.inkShadowStrong, 2);
        pxRect(ctx, sx, sy, size, size, ghostTimer > 0 ? QUIME_PALETTE.uiSky : skinBorder);
        pxRect(ctx, sx + 2, sy + 2, size - 4, size - 4, skinBase);
        pxRect(ctx, sx + 2, sy + size - 4, size - 4, 2, skinShade);
        pxRect(ctx, sx + size - 4, sy + 2, 2, size - 4, skinShade);
        pxRect(ctx, sx + 3, sy + 3, 3, 3, skinHighlight);
      }

      // Draw Snake Head as crisp pixel-art Quimê avatar head facing movement direction
      const headPt = interpPts[0];
      if (headPt) {
        pxShadowOval(ctx, Math.round(headPt.px), Math.round(headPt.py + 10), 9, 3, QUIME_PALETTE.inkShadowStrong, 2);
        drawQuimePixelHead(ctx, curAvatar, Math.round(headPt.px), Math.round(headPt.py), 2, dir.x, dir.y);
      }
      ctx.restore();

      // Draw Bonus Orbs from exploded rivals (pixel gems)
      for (const orb of bonusOrbs) {
        const ox = Math.round(orb.x * CELL + CELL / 2);
        const oy = Math.round(orb.y * CELL + CELL / 2);
        pxShadowOval(ctx, ox, oy + 7, 5, 2, QUIME_PALETTE.inkShadowStrong, 2);
        pxRect(ctx, ox - 6, oy - 6, 12, 12, QUIME_PALETTE.inkDeep);
        pxRect(ctx, ox - 4, oy - 4, 8, 8, orb.color);
        pxRect(ctx, ox - 2, oy - 2, 3, 3, QUIME_PALETTE.uiCream);
      }

      // Draw Special Power-up (Ghost / Magnet / Laser) in crisp pixel art
      if (powerup) {
        const px = Math.round(powerup.x * CELL + CELL / 2);
        const py = Math.round(powerup.y * CELL + CELL / 2);
        const pColor =
          powerup.kind === 'ghost'
            ? QUIME_PALETTE.uiSky
            : powerup.kind === 'magnet'
              ? QUIME_PALETTE.uiViolet
              : QUIME_PALETTE.fire[3];
        const bobY = Math.sin(now / 150) > 0 ? -1 : 0;

        pxStepHalo(ctx, px, py, 16, pColor, 2, 0.75);
        pxShadowOval(ctx, px, py + 10, 8, 2, QUIME_PALETTE.inkShadowStrong, 2);
        pxRect(ctx, px - 10, py - 10 + bobY, 20, 20, pColor);
        pxRect(ctx, px - 8, py - 8 + bobY, 16, 16, QUIME_PALETTE.inkDeep);

        if (powerup.kind === 'ghost') {
          pxRect(ctx, px - 4, py - 5 + bobY, 8, 8, QUIME_PALETTE.water[4]);
          pxRect(ctx, px - 5, py - 3 + bobY, 10, 7, QUIME_PALETTE.water[4]);
          pxRect(ctx, px - 3, py - 2 + bobY, 2, 2, QUIME_PALETTE.inkDeep);
          pxRect(ctx, px + 1, py - 2 + bobY, 2, 2, QUIME_PALETTE.inkDeep);
        } else if (powerup.kind === 'magnet') {
          pxRect(ctx, px - 5, py - 5 + bobY, 3, 8, QUIME_PALETTE.neon[3]);
          pxRect(ctx, px + 2, py - 5 + bobY, 3, 8, QUIME_PALETTE.neon[3]);
          pxRect(ctx, px - 5, py + 2 + bobY, 10, 3, QUIME_PALETTE.neon[3]);
          pxRect(ctx, px - 5, py - 5 + bobY, 3, 2, QUIME_PALETTE.uiCream);
          pxRect(ctx, px + 2, py - 5 + bobY, 3, 2, QUIME_PALETTE.uiCream);
        } else {
          pxRect(ctx, px, py - 6 + bobY, 4, 4, QUIME_PALETTE.fire[4]);
          pxRect(ctx, px - 4, py - 2 + bobY, 8, 3, QUIME_PALETTE.fire[4]);
          pxRect(ctx, px - 2, py + 1 + bobY, 4, 5, QUIME_PALETTE.fire[3]);
        }
      }

      // Draw Arena Rival Snakes as crisp pixel serpents with directional pixel eyes
      for (const r of rivals) {
        if (r.segments.length === 0) continue;
        const rDark = hueShiftShade(r.color, -0.4);
        const rOutline = coloredOutlineFor(r.color);
        for (let idx = r.segments.length - 1; idx >= 0; idx--) {
          const seg = r.segments[idx];
          const cx = Math.round(seg.x * CELL + CELL / 2);
          const cy = Math.round(seg.y * CELL + CELL / 2);
          const half = idx === 0 ? 10 : 8;
          pxShadowOval(ctx, cx, cy + half + 1, half - 1, 2, QUIME_PALETTE.inkShadowStrong, 2);
          pxRect(ctx, cx - half, cy - half, half * 2, half * 2, rOutline);
          pxRect(ctx, cx - half + 2, cy - half + 2, half * 2 - 4, half * 2 - 4, r.color);
          pxRect(ctx, cx - half + 2, cy + half - 4, half * 2 - 4, 2, rDark);

          if (idx === 0) {
            const perpX = -r.dir.y * 4;
            const perpY = r.dir.x * 4;
            pxRect(ctx, cx + r.dir.x * 3 + perpX - 2, cy + r.dir.y * 3 + perpY - 2, 4, 4, QUIME_PALETTE.fire[4]);
            pxRect(ctx, cx + r.dir.x * 3 - perpX - 2, cy + r.dir.y * 3 - perpY - 2, 4, 4, QUIME_PALETTE.fire[4]);
            pxRect(ctx, cx + r.dir.x * 4 + perpX - 1, cy + r.dir.y * 4 + perpY - 1, 2, 2, QUIME_PALETTE.inkDeep);
            pxRect(ctx, cx + r.dir.x * 4 - perpX - 1, cy + r.dir.y * 4 - perpY - 1, 2, 2, QUIME_PALETTE.inkDeep);
          }
        }
      }

      // Draw Pixel Laser Beam
      if (laserBeam) {
        ctx.save();
        const sx = Math.round(laserBeam.x * CELL + CELL / 2);
        const sy = Math.round(laserBeam.y * CELL + CELL / 2);
        const thick = Math.max(4, Math.round(10 * (laserBeam.life / 0.4)));
        const ex = sx + laserBeam.dx * 480;
        const ey = sy + laserBeam.dy * 480;
        const rx = Math.min(sx, ex) - (laserBeam.dy !== 0 ? thick / 2 : 0);
        const ry = Math.min(sy, ey) - (laserBeam.dx !== 0 ? thick / 2 : 0);
        const rw = laserBeam.dx !== 0 ? Math.abs(ex - sx) : thick;
        const rh = laserBeam.dy !== 0 ? Math.abs(ey - sy) : thick;
        pxRect(ctx, rx, ry, rw, rh, '#FB923C');
        pxRect(ctx, rx + (laserBeam.dy !== 0 ? 2 : 0), ry + (laserBeam.dx !== 0 ? 2 : 0), Math.max(2, rw - (laserBeam.dy !== 0 ? 4 : 0)), Math.max(2, rh - (laserBeam.dx !== 0 ? 4 : 0)), '#FEF08A');
        ctx.restore();
      }

      // Pixel collect rings
      for (const r of rings) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, r.life * 2.4);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2;
        const rad = Math.round(r.radius);
        ctx.strokeRect(Math.round(r.x - rad), Math.round(r.y - rad), rad * 2, rad * 2);
        ctx.restore();
      }

      // Pooled pixel particles
      for (const p of particles) {
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        const sz = Math.max(2, Math.round(p.size) * 2);
        pxRect(ctx, p.x - sz / 2, p.y - sz / 2, sz, sz, p.color);
      }
      ctx.globalAlpha = 1;

      // Floating pixel popups
      ctx.font = `bold 11px ${QUIME_PIXEL_FONT_STACK}`;
      ctx.textAlign = 'center';
      for (const pp of popups) {
        ctx.globalAlpha = Math.min(1, pp.life * 1.5);
        ctx.fillStyle = QUIME_PALETTE.inkDeep;
        ctx.fillText(pp.text, Math.round(pp.x) + 1, Math.round(pp.y) + 1);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, Math.round(pp.x), Math.round(pp.y));
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell w-full h-full flex flex-col items-center justify-start sm:justify-center p-2 sm:p-4 overflow-y-auto"
      style={{ fontFamily: QUIME_PIXEL_FONT_STACK }}
    >
      <div className="w-full max-w-[480px] flex items-center justify-between gap-2 mb-2 shrink-0">
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <PixelBadge tone="emerald">
            Pontos: {score} {combo > 1 ? `(${combo}x)` : ''}
          </PixelBadge>
          <PixelBadge tone="gold">
            Recorde: {Math.max(bestScore, score)}
          </PixelBadge>
          {mode === 'progressivo' && phase === 'playing' && (
            <PixelBadge tone="sky">Vel. {speedLevel}</PixelBadge>
          )}
          {activePowerup && phase === 'playing' && (
            <AccessibleTooltip
              content={
                activePowerup.kind === 'ghost'
                  ? 'Fantasma: atravesse o próprio corpo e rivais'
                  : activePowerup.kind === 'magnet'
                    ? 'Ímã: puxa frutas próximas'
                    : 'Laser: dispara feixe destruidor'
              }
            >
              <PixelBadge tone="violet">
                {activePowerup.kind === 'ghost' ? (
                  <Ghost className="w-3 h-3" />
                ) : activePowerup.kind === 'magnet' ? (
                  <Magnet className="w-3 h-3" />
                ) : (
                  <Zap className="w-3 h-3" />
                )}
                {activePowerup.kind === 'ghost' ? 'Fantasma' : activePowerup.kind === 'magnet' ? 'Ímã' : 'Laser'} {activePowerup.sec}s
              </PixelBadge>
            </AccessibleTooltip>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <AccessibleTooltip content={muted ? 'Ativar som' : 'Silenciar'}>
            <PixelButton
              tone="default"
              size="xs"
              onClick={() => {
                const next = !muted;
                setCasualAudioMuted(next);
                setMuted(next);
              }}
              aria-label={muted ? 'Ativar som' : 'Silenciar'}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </PixelButton>
          </AccessibleTooltip>
          {phase === 'playing' || phase === 'paused' ? (
            <AccessibleTooltip content={phase === 'paused' ? 'Continuar (P)' : 'Pausar (P)'}>
              <PixelButton
                tone="default"
                size="xs"
                onClick={() => setPhase((p) => (p === 'paused' ? 'playing' : 'paused'))}
                aria-label={phase === 'paused' ? 'Continuar' : 'Pausar'}
              >
                {phase === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </PixelButton>
            </AccessibleTooltip>
          ) : null}
          {onExit && (
            <AccessibleTooltip content="Sair do Jogo">
              <PixelButton tone="rose" size="xs" onClick={onExit} aria-label="Sair do Jogo">
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </PixelButton>
            </AccessibleTooltip>
          )}
        </div>
      </div>

      <div
        className="relative w-full max-w-[min(480px,54dvh)] sm:max-w-[480px] aspect-square border-[3px] rounded-none overflow-hidden shrink-0 touch-none"
        style={{
          borderColor: QUIME_PALETTE.uiEmerald,
          backgroundColor: QUIME_PALETTE.night[0],
          boxShadow: `6px 6px 0 ${QUIME_PALETTE.inkDeep}`,
        }}
      >
        <canvas
          ref={canvasRef}
          width={480}
          height={480}
          onPointerDown={(e) => {
            if (phase !== 'playing') return;
            e.currentTarget.dataset.swipeX = String(e.clientX);
            e.currentTarget.dataset.swipeY = String(e.clientY);
          }}
          onPointerUp={(e) => {
            if (phase !== 'playing') return;
            const sx = Number(e.currentTarget.dataset.swipeX);
            const sy = Number(e.currentTarget.dataset.swipeY);
            if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;
            const dx = e.clientX - sx;
            const dy = e.clientY - sy;
            if (Math.hypot(dx, dy) < 18) return;
            const key =
              Math.abs(dx) > Math.abs(dy)
                ? dx > 0
                  ? 'ArrowRight'
                  : 'ArrowLeft'
                : dy > 0
                  ? 'ArrowDown'
                  : 'ArrowUp';
            window.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true }));
          }}
          style={{ imageRendering: 'pixelated' }}
          className="w-full h-full block"
        />

        {phase === 'title' && (
          <div
            className="absolute inset-0 flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
            style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.88) }}
          >
            <PixelPanel tone="emerald" elevated className="w-full max-w-xs text-center my-auto">
              <h3 className="text-xl font-black uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiEmerald }}>
                LÚCIA, A COBRA
              </h3>
              <p className="mt-1 text-[11px]" style={{ color: QUIME_PALETTE.uiCream }}>
                Cobra articulada, rastro brilhante e Fruta Dourada cronometrada (+30 pts)!
              </p>
              <div className="mt-4 flex flex-col gap-1.5">
                {SNAKE_MODES.map((m) => (
                  <PixelButton
                    key={m.id}
                    tone="emerald"
                    size="xs"
                    active={mode === m.id}
                    onClick={() => setMode(m.id)}
                    className="!flex-col !items-start !text-left w-full py-1.5"
                  >
                    <div className="text-[11px] font-bold">{m.label}</div>
                    <div className="text-[9px] font-normal normal-case opacity-85">{m.desc}</div>
                  </PixelButton>
                ))}
              </div>
              <PixelButton
                tone="emerald"
                active
                size="md"
                data-start="true"
                onClick={() => restartRef.current?.()}
                className="mt-4 w-full"
              >
                JOGAR AGORA
              </PixelButton>
            </PixelPanel>
          </div>
        )}

        {phase === 'paused' && (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.82) }}
          >
            <PixelPanel tone="default" elevated className="text-center">
              <h4 className="text-base font-bold uppercase mb-3" style={{ color: QUIME_PALETTE.uiCream }}>
                Pausado
              </h4>
              <PixelButton tone="emerald" active onClick={() => setPhase('playing')}>
                Continuar
              </PixelButton>
            </PixelPanel>
          </div>
        )}

        {phase === 'gameover' && (
          <div
            className="absolute inset-0 flex items-center justify-center p-4"
            style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.85) }}
          >
            <PixelPanel tone="rose" elevated className="w-full max-w-xs text-center">
              <h4 className="text-xl font-black uppercase" style={{ color: QUIME_PALETTE.uiRose }}>
                FIM DE JOGO!
              </h4>
              <p className="mt-2 text-sm" style={{ color: QUIME_PALETTE.uiCream }}>
                Pontuação: <strong style={{ color: QUIME_PALETTE.uiGold }}>{score}</strong>
              </p>
              <div className="mt-3 flex justify-center gap-1 flex-wrap">
                {SNAKE_MODES.map((m) => (
                  <PixelButton
                    key={m.id}
                    tone="emerald"
                    size="xs"
                    active={mode === m.id}
                    onClick={() => setMode(m.id)}
                  >
                    {m.label}
                  </PixelButton>
                ))}
              </div>
              <PixelButton
                tone="emerald"
                active
                size="md"
                onClick={() => restartRef.current?.()}
                className="mt-4 w-full"
              >
                Jogar Novamente (R)
              </PixelButton>
            </PixelPanel>
          </div>
        )}
      </div>

      <p className="mt-2 text-[11px] text-center" style={{ color: QUIME_PALETTE.uiMuted }}>
        WASD ou Setas para mover · P para pausar · Fruta Dourada cronometrada vale +30 pts base!
      </p>
    </div>
  );
}

export default SnakeGamePanel;
