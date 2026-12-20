import React, { useEffect, useRef, useState } from 'react';
import { Flame, LogOut, Magnet, Shield, Sparkles } from 'lucide-react';
import type { QuimeAvatarConfig } from '../../../../core/types/vault';
import { DINO_SKINS } from '../../../../shared/utils/casualGamesLogic';
import { casualSfx } from '../../../../shared/utils/casualAudio';
import { AccessibleTooltip } from '../../../../shared/ui';
import {
  DEFAULT_QUIME_AVATAR,
  drawQuimePixelRider,
  pxRect,
} from './quimePixelSprites';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  coloredOutlineFor,
  hexWithAlpha,
  hueShiftShade,
  pxShadowOval,
  pxStepHalo,
  setupCrispContext,
} from '../../quime/quimePixelSystem';
import {
  PixelBadge,
  PixelButton,
  PixelPanel,
  type PixelTone,
} from '../../quime/QuimePixelUi';

// ========================
// 9. DINO RUN PREMIUM (Biomas Dinâmicos: Deserto/Floresta Neon/Espaço + Chefes a cada 1000m + Escudo & Ímã)
// ========================
type BiomeId = 'deserto' | 'floresta_neon' | 'espaco';

const BIOME_META: Record<BiomeId, { label: string; tone: PixelTone; desc: string }> = {
  deserto: {
    label: 'Deserto',
    tone: 'gold',
    desc: 'Gravidade padrão · Dunas escaldantes',
  },
  floresta_neon: {
    label: 'Floresta Neon',
    tone: 'emerald',
    desc: 'Selva cibernética com flora luminosa',
  },
  espaco: {
    label: 'Espaço Sideral',
    tone: 'violet',
    desc: 'Gravidade reduzida no pulo!',
  },
};

interface BossAttack {
  lane: 'high' | 'low';
  telegraph: number;
  active: number;
  x: number;
}

interface CloudLayerItem {
  x: number;
  y: number;
  w: number;
  speedMult: number;
}

interface StarItem {
  x: number;
  y: number;
  r: number;
  phase: number;
}

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'cactus_s' | 'cactus_t' | 'cactus_double' | 'ptero';
  wing: number;
}

interface Pickup {
  x: number;
  y: number;
  kind: 'feather' | 'shield' | 'magnet';
}

interface ScorePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * clamped);
  const g = Math.round(a[1] + (b[1] - a[1]) * clamped);
  const bl = Math.round(a[2] + (b[2] - a[2]) * clamped);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function DinoRunPanel({
  bestScore,
  unlockedSkins,
  selectedSkinId,
  onSelectSkin,
  onRecordScore,
  playerAvatar,
  onExit,
}: {
  bestScore: number;
  unlockedSkins: string[];
  selectedSkinId: string;
  onSelectSkin: (skinId: string) => void;
  onRecordScore: (score: number) => void;
  playerAvatar?: QuimeAvatarConfig;
  onExit?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'title' | 'playing' | 'gameover'>('title');
  const [score, setScore] = useState(0);
  const [hasShield, setHasShield] = useState(false);
  const [magnetSec, setMagnetSec] = useState(0);
  const [biome, setBiome] = useState<BiomeId>('deserto');
  const [bossName, setBossName] = useState<string | null>(null);

  const skinRef = useRef(DINO_SKINS.find((s) => s.id === selectedSkinId) || DINO_SKINS[0]);
  const phaseRef = useRef(phase);
  const bestScoreRef = useRef(bestScore);
  const avatarRef = useRef<QuimeAvatarConfig>(playerAvatar ?? DEFAULT_QUIME_AVATAR);
  const onRecordScoreRef = useRef(onRecordScore);
  const startRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    skinRef.current = DINO_SKINS.find((s) => s.id === selectedSkinId) || DINO_SKINS[0];
  }, [selectedSkinId]);

  useEffect(() => {
    bestScoreRef.current = bestScore;
  }, [bestScore]);

  useEffect(() => {
    avatarRef.current = playerAvatar ?? DEFAULT_QUIME_AVATAR;
  }, [playerAvatar]);

  useEffect(() => {
    onRecordScoreRef.current = onRecordScore;
  }, [onRecordScore]);

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    return () => {
      if (document.body.dataset.state === phase) delete document.body.dataset.state;
    };
  }, [phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 760;
    const H = 290;
    const GROUND_Y = 236;

    let dinoY = GROUND_Y - 46;
    let dinoVy = 0;
    let jumpsLeft = 2;
    let ducking = false;
    let shield = false;
    let magnetTimer = 0;
    let invuln = 0;
    let speed = 340;
    let distScore = 0;
    let spawnCooldown = 1.1;
    let bonusCooldown = 2.6;
    let groundOffset = 0;
    let farMountainOffset = 0;
    let nearHillOffset = 0;
    let runDustTimer = 0;
    let hitstop = 0;

    let obstacles: Obstacle[] = [];
    let pickups: Pickup[] = [];
    let popups: ScorePopup[] = [];
    let curBiome: BiomeId = 'deserto';
    let nextBossMilestone = 1000;
    let bossTimer = 0;
    let bossType: 'mecha_rex' | 'meteor_shower' = 'mecha_rex';
    let bossAttackCd = 1.6;
    let bossAttacks: BossAttack[] = [];

    const stars: StarItem[] = Array.from({ length: 42 }, (_, idx) => ({
      x: ((idx * 173 + 31) % (W - 20)) + 10,
      y: ((idx * 89 + 17) % 135) + 12,
      r: idx % 5 === 0 ? 1.8 : 1.1,
      phase: idx * 0.9,
    }));

    const clouds: CloudLayerItem[] = [
      { x: 90, y: 44, w: 68, speedMult: 0.06 },
      { x: 270, y: 68, w: 84, speedMult: 0.085 },
      { x: 470, y: 38, w: 62, speedMult: 0.055 },
      { x: 640, y: 74, w: 92, speedMult: 0.095 },
    ];

    const dust = Array.from({ length: 32 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      color: '#CBD5E1',
    }));

    const spawnDust = (x: number, y: number, color = '#CBD5E1', count = 6) => {
      let n = 0;
      for (const p of dust) {
        if (!p.active) {
          p.active = true;
          p.x = x;
          p.y = y;
          p.vx = -65 - Math.random() * 85;
          p.vy = -22 - Math.random() * 58;
          p.life = 0.28 + Math.random() * 0.22;
          p.color = color;
          n++;
          if (n >= count) break;
        }
      }
    };

    const startRun = () => {
      dinoY = GROUND_Y - 46;
      dinoVy = 0;
      jumpsLeft = 2;
      ducking = false;
      shield = false;
      magnetTimer = 0;
      invuln = 0;
      speed = 350;
      distScore = 0;
      spawnCooldown = 0.95;
      bonusCooldown = 2.4;
      obstacles = [];
      pickups = [];
      popups = [];
      curBiome = 'deserto';
      nextBossMilestone = 1000;
      bossTimer = 0;
      bossType = 'mecha_rex';
      bossAttackCd = 1.6;
      bossAttacks = [];
      setBiome('deserto');
      setBossName(null);
      setScore(0);
      setHasShield(false);
      setMagnetSec(0);
      setPhase('playing');
      casualSfx.match();
    };
    startRef.current = startRun;

    const triggerJump = () => {
      if (phaseRef.current !== 'playing') {
        startRun();
        return;
      }
      if (jumpsLeft > 0) {
        dinoVy = jumpsLeft === 2 ? -575 : -495;
        jumpsLeft -= 1;
        spawnDust(96, GROUND_Y - 4, skinRef.current.trail || '#CBD5E1', 7);
        casualSfx.jump();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        triggerJump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        ducking = true;
        if (dinoY < GROUND_Y - 46) dinoVy = Math.max(dinoVy, 420);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') ducking = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let rafId = 0;
    let prev = performance.now();
    let scoreTick = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;

      if (hitstop > 0) {
        hitstop -= dt;
      } else if (phaseRef.current === 'playing') {
        speed = Math.min(710, speed + dt * 11);
        distScore += dt * 16;
        groundOffset = (groundOffset + speed * dt) % 48;
        farMountainOffset = (farMountainOffset + speed * 0.11 * dt) % 280;
        nearHillOffset = (nearHillOffset + speed * 0.26 * dt) % 220;

        // Dynamic Biome Transition based on score (Deserto -> Floresta Neon -> Espaço Sideral)
        const cycle = distScore % 1200;
        const nextBiome: BiomeId =
          cycle < 400 ? 'deserto' : cycle < 800 ? 'floresta_neon' : 'espaco';
        if (nextBiome !== curBiome) {
          curBiome = nextBiome;
          setBiome(nextBiome);
          popups.push({
            x: W / 2,
            y: 78,
            text: `BIOMA: ${BIOME_META[nextBiome].label.toUpperCase()}`,
            color: nextBiome === 'espaco' ? '#A5B4FC' : nextBiome === 'floresta_neon' ? '#34D399' : '#FBBF24',
            life: 1.4,
          });
        }

        // Boss trigger every 1000m
        if (distScore >= nextBossMilestone && bossTimer <= 0) {
          bossType = (nextBossMilestone / 1000) % 2 === 1 ? 'mecha_rex' : 'meteor_shower';
          bossTimer = 11.5;
          bossAttackCd = 1.2;
          nextBossMilestone += 1000;
          const label = bossType === 'mecha_rex' ? 'MECHA-REX' : 'CHUVA DE METEOROS';
          setBossName(label);
          casualSfx.switch();
          popups.push({ x: W / 2, y: 104, text: `⚠️ CHEFE: ${label}!`, color: '#FB7185', life: 1.6 });
        }

        if (bossTimer > 0) {
          bossTimer -= dt;
          bossAttackCd -= dt;
          if (bossAttackCd <= 0) {
            bossAttackCd = 2.1;
            bossAttacks.push({
              lane: Math.random() < 0.5 ? 'high' : 'low',
              telegraph: 0.72,
              active: 0.55,
              x: W - 90,
            });
          }
          if (bossTimer <= 0) {
            setBossName(null);
            distScore += 250;
            casualSfx.victory();
            popups.push({ x: W / 2, y: 92, text: 'CHEFE DERROTADO! +250', color: '#FACC15', life: 1.4 });
          }
        }

        for (const cl of clouds) {
          cl.x -= speed * cl.speedMult * dt;
          if (cl.x + cl.w < -20) {
            cl.x = W + 30 + Math.random() * 80;
            cl.y = 32 + Math.random() * 58;
          }
        }

        if (invuln > 0) invuln -= dt;
        if (magnetTimer > 0) {
          magnetTimer = Math.max(0, magnetTimer - dt);
        }

        const isGrounded = jumpsLeft === 2;
        const dinoH = ducking && isGrounded ? 28 : 46;
        const dinoW = ducking && isGrounded ? 44 : 34;

        // Reduced jump gravity in Espaço Sideral!
        const gravity = curBiome === 'espaco' ? 1020 : 1550;
        dinoVy += gravity * dt;
        dinoY += dinoVy * dt;
        if (dinoY >= GROUND_Y - dinoH) {
          if (jumpsLeft < 2) {
            spawnDust(94, GROUND_Y - 2, '#94A3B8', 5);
            casualSfx.land();
          }
          dinoY = GROUND_Y - dinoH;
          dinoVy = 0;
          jumpsLeft = 2;
        }

        // Running / ducking footstep dust
        if (jumpsLeft === 2) {
          runDustTimer -= dt;
          if (runDustTimer <= 0) {
            runDustTimer = ducking ? 0.08 : 0.14;
            spawnDust(86, GROUND_Y - 2, ducking ? '#FDE68A' : '#94A3B8', 1);
          }
        }

        // Spawn obstacles
        spawnCooldown -= dt;
        if (spawnCooldown <= 0) {
          spawnCooldown = Math.max(0.65, 1.44 - speed / 1000) + Math.random() * 0.42;
          const r = Math.random();
          if (distScore > 70 && r < 0.34) {
            const high = Math.random() < 0.55;
            obstacles.push({
              x: W + 30,
              y: high ? GROUND_Y - 62 : GROUND_Y - 36,
              w: 42,
              h: 24,
              kind: 'ptero',
              wing: 0,
            });
          } else if (r < 0.58) {
            obstacles.push({ x: W + 30, y: GROUND_Y - 40, w: 30, h: 40, kind: 'cactus_s', wing: 0 });
          } else if (r < 0.8) {
            obstacles.push({ x: W + 30, y: GROUND_Y - 56, w: 26, h: 56, kind: 'cactus_t', wing: 0 });
          } else {
            obstacles.push({ x: W + 30, y: GROUND_Y - 44, w: 46, h: 44, kind: 'cactus_double', wing: 0 });
          }
        }

        // Spawn golden feathers, shields & point magnets
        bonusCooldown -= dt;
        if (bonusCooldown <= 0) {
          bonusCooldown = 2.9 + Math.random() * 2.4;
          const roll = Math.random();
          let kind: Pickup['kind'] = 'feather';
          if (!shield && roll < 0.22) kind = 'shield';
          else if (magnetTimer <= 0 && roll >= 0.22 && roll < 0.44) kind = 'magnet';
          pickups.push({
            x: W + 40,
            y: GROUND_Y - 68 - Math.random() * 56,
            kind,
          });
        }

        // Step obstacles & collisions
        const dBox = { x: 84 + 5, y: dinoY + 4, w: dinoW - 10, h: dinoH - 8 };
        for (const o of obstacles) {
          o.x -= speed * dt;
          o.wing += dt * 11;
          const hit =
            dBox.x < o.x + o.w - 4 &&
            dBox.x + dBox.w > o.x + 4 &&
            dBox.y < o.y + o.h - 4 &&
            dBox.y + dBox.h > o.y + 4;
          if (hit && invuln <= 0) {
            if (shield) {
              shield = false;
              invuln = 0.9;
              hitstop = 0.08;
              setHasShield(false);
              spawnDust(o.x, o.y + 12, '#38BDF8', 14);
              casualSfx.explosion();
              o.x = -200;
            } else {
              hitstop = 0.1;
              casualSfx.defeat();
              const finalScore = Math.floor(distScore);
              setScore(finalScore);
              setMagnetSec(0);
              onRecordScoreRef.current(finalScore);
              setPhase('gameover');
              break;
            }
          }
        }
        obstacles = obstacles.filter((o) => o.x > -80);

        // Step Boss telegraphed attacks
        for (const ba of bossAttacks) {
          if (ba.telegraph > 0) {
            ba.telegraph -= dt;
          } else {
            ba.active -= dt;
            const atkY = ba.lane === 'high' ? GROUND_Y - 58 : GROUND_Y - 26;
            const atkH = 22;
            const hitBoss =
              invuln <= 0 &&
              dBox.y < atkY + atkH &&
              dBox.y + dBox.h > atkY;
            if (hitBoss) {
              if (shield) {
                shield = false;
                invuln = 0.9;
                setHasShield(false);
                casualSfx.explosion();
              } else {
                hitstop = 0.1;
                casualSfx.defeat();
                const finalScore = Math.floor(distScore);
                setScore(finalScore);
                setMagnetSec(0);
                setBossName(null);
                onRecordScoreRef.current(finalScore);
                setPhase('gameover');
                break;
              }
            }
          }
        }
        bossAttacks = bossAttacks.filter((ba) => ba.active > 0);

        // Step pickups (with active Magnet attraction!)
        const dinoCenterX = 84 + dinoW / 2;
        const dinoCenterY = dinoY + dinoH / 2;
        for (const pk of pickups) {
          if (magnetTimer > 0 && pk.kind === 'feather') {
            const dx = dinoCenterX - pk.x;
            const dy = dinoCenterY - pk.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 260 && dist > 1) {
              pk.x += (dx / dist) * 520 * dt;
              pk.y += (dy / dist) * 520 * dt;
            } else {
              pk.x -= speed * dt;
            }
          } else {
            pk.x -= speed * dt;
          }

          if (Math.hypot(pk.x - dinoCenterX, pk.y - dinoCenterY) < 30) {
            if (pk.kind === 'shield') {
              shield = true;
              setHasShield(true);
              casualSfx.match();
              spawnDust(pk.x, pk.y, '#38BDF8', 12);
              popups.push({ x: pk.x, y: pk.y - 10, text: 'ESCUDO!', color: '#38BDF8', life: 0.85 });
            } else if (pk.kind === 'magnet') {
              magnetTimer = 8.0;
              setMagnetSec(8);
              casualSfx.match();
              spawnDust(pk.x, pk.y, '#F472B6', 14);
              popups.push({ x: pk.x, y: pk.y - 10, text: 'ÍMÃ 8s!', color: '#F472B6', life: 0.9 });
            } else {
              const bonus = magnetTimer > 0 ? 75 : 50;
              distScore += bonus;
              casualSfx.gem();
              spawnDust(pk.x, pk.y, '#FDE047', 10);
              popups.push({ x: pk.x, y: pk.y - 8, text: `+${bonus}`, color: '#FDE047', life: 0.75 });
            }
            pk.x = -200;
          }
        }
        pickups = pickups.filter((pk) => pk.x > -40);

        scoreTick += dt;
        if (scoreTick >= 0.08) {
          scoreTick = 0;
          setScore(Math.floor(distScore));
          setMagnetSec(Math.ceil(magnetTimer));
        }
      }

      // Dust & popups
      for (const p of dust) {
        if (!p.active) continue;
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) p.active = false;
      }
      popups = popups.filter((pp) => {
        pp.life -= dt;
        pp.y -= 34 * dt;
        return pp.life > 0;
      });

      // === CRISP PIXEL-ART MULTI-LAYER PARALLAX SKY ===
      setupCrispContext(ctx);
      const cyclePos = (distScore / 260) % 3; // 0..1 Day, 1..2 Sunset, 2..3 Night
      const dayTop: [number, number, number] = [30, 50, 102];
      const dayBot: [number, number, number] = [49, 132, 189];
      const sunsetTop: [number, number, number] = [74, 25, 44];
      const sunsetBot: [number, number, number] = [227, 87, 35];
      const nightTop: [number, number, number] = [18, 15, 36];
      const nightBot: [number, number, number] = [47, 45, 92];

      let topRgb: [number, number, number] = dayTop;
      let botRgb: [number, number, number] = dayBot;
      let nightFactor = 0;
      const lerpRgb = (
        a: [number, number, number],
        b: [number, number, number],
        t: number
      ): [number, number, number] => {
        const c = Math.max(0, Math.min(1, t));
        return [
          Math.round(a[0] + (b[0] - a[0]) * c),
          Math.round(a[1] + (b[1] - a[1]) * c),
          Math.round(a[2] + (b[2] - a[2]) * c),
        ];
      };
      if (cyclePos < 1) {
        const t = Math.max(0, (cyclePos - 0.65) / 0.35);
        topRgb = lerpRgb(dayTop, sunsetTop, t);
        botRgb = lerpRgb(dayBot, sunsetBot, t);
        nightFactor = 0;
      } else if (cyclePos < 2) {
        const t = Math.max(0, (cyclePos - 1.55) / 0.45);
        topRgb = lerpRgb(sunsetTop, nightTop, t);
        botRgb = lerpRgb(sunsetBot, nightBot, t);
        nightFactor = t;
      } else {
        const t = Math.max(0, (cyclePos - 2.65) / 0.35);
        topRgb = lerpRgb(nightTop, dayTop, t);
        botRgb = lerpRgb(nightBot, dayBot, t);
        nightFactor = 1 - t;
      }
      const topCol = `rgb(${topRgb[0]}, ${topRgb[1]}, ${topRgb[2]})`;

      // Stepped pixel sky bands (no smooth gradients)
      const SKY_BANDS = 8;
      const bandH = Math.ceil(GROUND_Y / SKY_BANDS);
      for (let b = 0; b < SKY_BANDS; b++) {
        ctx.fillStyle = lerpColor(topRgb, botRgb, b / (SKY_BANDS - 1));
        ctx.fillRect(0, b * bandH, W, bandH + 1);
      }
      ctx.fillStyle = QUIME_PALETTE.inkDeep;
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

      // Twinkling pixel stars during dusk & night
      if (nightFactor > 0.05) {
        for (const st of stars) {
          const twinkle = Math.sin(now / 320 + st.phase) > 0 ? 1 : 0.4;
          const sz = st.r > 1.4 ? 4 : 2;
          ctx.fillStyle = hexWithAlpha(QUIME_PALETTE.uiCream, nightFactor * twinkle);
          ctx.fillRect(Math.round(st.x / 2) * 2, Math.round(st.y / 2) * 2, sz, sz);
        }
      }

      // Stepped Pixel Sun / Crescent Moon
      const celestialY = Math.round((52 + Math.sin(cyclePos * Math.PI) * 14) / 2) * 2;
      const celX = 640;
      if (nightFactor > 0.5) {
        pxStepHalo(ctx, celX, celestialY, 26, QUIME_PALETTE.uiCream, 2, 0.55);
        pxRect(ctx, celX - 14, celestialY - 14, 28, 28, QUIME_PALETTE.uiCream);
        pxRect(ctx, celX - 10, celestialY - 18, 20, 4, QUIME_PALETTE.uiCream);
        pxRect(ctx, celX - 10, celestialY + 14, 20, 4, QUIME_PALETTE.uiCream);
        pxRect(ctx, celX - 2, celestialY - 14, 16, 20, topCol);
      } else {
        pxStepHalo(ctx, celX, celestialY, 28, QUIME_PALETTE.fire[4], 2, 0.7);
        pxRect(ctx, celX - 14, celestialY - 14, 28, 28, QUIME_PALETTE.uiGold);
        pxRect(ctx, celX - 10, celestialY - 18, 20, 4, QUIME_PALETTE.uiGold);
        pxRect(ctx, celX - 10, celestialY + 14, 20, 4, QUIME_PALETTE.uiGold);
        pxRect(ctx, celX - 10, celestialY - 10, 8, 8, QUIME_PALETTE.fire[4]);
      }

      // Parallax Layer 2: Crisp Pixel-Art Clouds
      const cloudMain =
        nightFactor > 0.5
          ? hexWithAlpha(QUIME_PALETTE.stone[3], 0.28)
          : hexWithAlpha(QUIME_PALETTE.uiCream, 0.42);
      const cloudShadow =
        nightFactor > 0.5
          ? hexWithAlpha(QUIME_PALETTE.stone[2], 0.24)
          : hexWithAlpha(QUIME_PALETTE.stone[4], 0.32);
      for (const cl of clouds) {
        const cx = Math.round(cl.x / 2) * 2;
        const cy = Math.round(cl.y / 2) * 2;
        const cw = Math.round(cl.w / 2) * 2;
        pxRect(ctx, cx - cw * 0.4, cy, cw * 0.8, 12, cloudMain);
        pxRect(ctx, cx - cw * 0.25, cy - 8, cw * 0.48, 8, cloudMain);
        pxRect(ctx, cx - cw * 0.4, cy + 10, cw * 0.8, 4, cloudShadow);
      }

      // Parallax Layer 3A: Pixel Biome Backdrops
      if (curBiome === 'espaco') {
        const px = 180;
        const py = 74;
        pxRect(ctx, px - 22, py - 14, 44, 28, QUIME_PALETTE.night[2]);
        pxRect(ctx, px - 16, py - 20, 32, 40, QUIME_PALETTE.night[3]);
        pxRect(ctx, px - 10, py - 12, 12, 12, QUIME_PALETTE.night[4]);
        pxRect(ctx, px - 38, py + 2, 76, 6, hexWithAlpha(QUIME_PALETTE.uiViolet, 0.72));
        pxRect(ctx, px - 32, py - 2, 22, 4, hexWithAlpha(QUIME_PALETTE.uiViolet, 0.45));
        pxRect(ctx, px + 10, py + 6, 22, 4, hexWithAlpha(QUIME_PALETTE.uiViolet, 0.45));
      } else if (curBiome === 'floresta_neon') {
        const stepOff = Math.round(farMountainOffset / 2) * 2;
        for (let mx = -stepOff; mx < W + 280; mx += 280) {
          for (let s = 0; s < 5; s++) {
            const w = 120 - s * 24;
            const h = 18;
            pxRect(ctx, mx + s * 12, GROUND_Y - (s + 1) * h, w, h, hexWithAlpha(QUIME_PALETTE.grass[0], 0.8));
          }
          pxRect(ctx, mx + 58, GROUND_Y - 96, 4, 96, hexWithAlpha(QUIME_PALETTE.uiEmerald, 0.55));
          for (let s = 0; s < 6; s++) {
            const w = 120 - s * 20;
            const h = 19;
            pxRect(ctx, mx + 120 + s * 10, GROUND_Y - (s + 1) * h, w, h, hexWithAlpha(QUIME_PALETTE.grass[0], 0.8));
          }
          pxRect(ctx, mx + 178, GROUND_Y - 118, 4, 118, hexWithAlpha(QUIME_PALETTE.uiEmerald, 0.6));
        }
      } else {
        const stepOff = Math.round(farMountainOffset / 2) * 2;
        const mCol =
          nightFactor > 0.5
            ? hexWithAlpha(QUIME_PALETTE.night[0], 0.72)
            : hexWithAlpha(QUIME_PALETTE.stone[1], 0.35);
        for (let mx = -stepOff; mx < W + 280; mx += 280) {
          for (let s = 0; s < 5; s++) {
            pxRect(ctx, mx + 16 + s * 14, GROUND_Y - (s + 1) * 18, 136 - s * 28, 18, mCol);
          }
          for (let s = 0; s < 4; s++) {
            pxRect(ctx, mx + 150 + s * 14, GROUND_Y - (s + 1) * 18, 112 - s * 28, 18, mCol);
          }
        }
      }

      // Parallax Layer 3B: Near Pixel Mesas / Dunes
      const hillCol =
        curBiome === 'floresta_neon'
          ? hexWithAlpha(QUIME_PALETTE.grass[0], 0.85)
          : curBiome === 'espaco'
            ? hexWithAlpha(QUIME_PALETTE.night[1], 0.75)
            : nightFactor > 0.5
              ? hexWithAlpha(QUIME_PALETTE.stone[0], 0.8)
              : hexWithAlpha(QUIME_PALETTE.dirt[1], 0.48);
      const hillStepOff = Math.round(nearHillOffset / 2) * 2;
      for (let hx = -hillStepOff; hx < W + 220; hx += 220) {
        pxRect(ctx, hx + 12, GROUND_Y - 22, 196, 22, hillCol);
        pxRect(ctx, hx + 32, GROUND_Y - 38, 140, 16, hillCol);
        pxRect(ctx, hx + 56, GROUND_Y - 50, 76, 12, hillCol);
      }

      // Parallax Layer 4: Pixel-Art Desert / Biome Track
      const trackBg =
        curBiome === 'floresta_neon'
          ? QUIME_PALETTE.grass[0]
          : curBiome === 'espaco'
            ? QUIME_PALETTE.night[1]
            : QUIME_PALETTE.dirt[0];
      const trackEdge =
        curBiome === 'floresta_neon'
          ? QUIME_PALETTE.grass[3]
          : curBiome === 'espaco'
            ? QUIME_PALETTE.night[4]
            : QUIME_PALETTE.dirt[3];
      const trackTrim =
        curBiome === 'floresta_neon'
          ? QUIME_PALETTE.uiEmerald
          : curBiome === 'espaco'
            ? QUIME_PALETTE.uiSky
            : QUIME_PALETTE.uiGold;
      const trackPebble =
        curBiome === 'floresta_neon'
          ? QUIME_PALETTE.grass[1]
          : curBiome === 'espaco'
            ? QUIME_PALETTE.night[2]
            : QUIME_PALETTE.dirt[1];
      pxRect(ctx, 0, GROUND_Y, W, H - GROUND_Y, trackBg);
      pxRect(ctx, 0, GROUND_Y, W, 4, trackEdge);
      pxRect(ctx, 0, GROUND_Y, W, 2, trackTrim);
      const gOff = Math.round(groundOffset / 2) * 2;
      for (let gx = -gOff; gx < W + 48; gx += 48) {
        pxRect(ctx, gx, GROUND_Y + 10, 16, 4, trackPebble);
        pxRect(ctx, gx + 24, GROUND_Y + 22, 8, 4, trackPebble);
        pxRect(ctx, gx + 36, GROUND_Y + 14, 4, 4, trackEdge);
      }

      // Pixel-Art Pickups (Golden Star, Shield Crest, U-Magnet)
      for (const pk of pickups) {
        const px = Math.round(pk.x / 2) * 2;
        const py = Math.round((pk.y + Math.sin(now / 150) * 4) / 2) * 2;
        const mainCol =
          pk.kind === 'shield'
            ? QUIME_PALETTE.uiSky
            : pk.kind === 'magnet'
              ? QUIME_PALETTE.neon[3]
              : QUIME_PALETTE.uiGold;
        pxStepHalo(ctx, px, py, 16, mainCol, 2, 0.72);
        pxRect(ctx, px - 10, py - 10, 20, 20, mainCol);
        pxRect(ctx, px - 8, py - 8, 16, 16, QUIME_PALETTE.inkDeep);

        if (pk.kind === 'shield') {
          pxRect(ctx, px - 4, py - 5, 8, 6, QUIME_PALETTE.water[4]);
          pxRect(ctx, px - 3, py + 1, 6, 3, QUIME_PALETTE.uiSky);
          pxRect(ctx, px - 1, py + 4, 2, 2, QUIME_PALETTE.uiSky);
        } else if (pk.kind === 'magnet') {
          pxRect(ctx, px - 5, py - 5, 3, 8, QUIME_PALETTE.neon[3]);
          pxRect(ctx, px + 2, py - 5, 3, 8, QUIME_PALETTE.neon[3]);
          pxRect(ctx, px - 5, py + 2, 10, 3, QUIME_PALETTE.neon[3]);
          pxRect(ctx, px - 5, py - 5, 3, 2, QUIME_PALETTE.uiCream);
          pxRect(ctx, px + 2, py - 5, 3, 2, QUIME_PALETTE.uiCream);
        } else {
          pxRect(ctx, px - 2, py - 6, 4, 12, QUIME_PALETTE.fire[4]);
          pxRect(ctx, px - 6, py - 2, 12, 4, QUIME_PALETTE.fire[4]);
          pxRect(ctx, px - 4, py - 4, 8, 8, QUIME_PALETTE.uiGold);
        }
      }

      // Pixel-Art Obstacles (Cacti & Pterodactyl)
      const drawPixelCactus = (cxRaw: number, cyRaw: number, cwRaw: number, chRaw: number) => {
        const cx = Math.round(cxRaw / 2) * 2;
        const cy = Math.round(cyRaw / 2) * 2;
        const cw = Math.round(cwRaw / 2) * 2;
        const ch = Math.round(chRaw / 2) * 2;
        const trunkW = Math.max(10, cw - 16);
        const trunkX = cx + 8;

        pxShadowOval(ctx, Math.round(cx + cw / 2), GROUND_Y + 2, Math.max(6, Math.round(cw * 0.45)), 2, QUIME_PALETTE.inkShadowStrong, 2);
        // Dark colored pixel outline
        pxRect(ctx, trunkX - 2, cy - 2, trunkW + 4, ch + 2, QUIME_PALETTE.grass[0]);
        pxRect(ctx, cx - 2, cy + 4, 8, 16, QUIME_PALETTE.grass[0]);
        pxRect(ctx, cx, cy + 12, 10, 8, QUIME_PALETTE.grass[0]);
        pxRect(ctx, cx + cw - 6, cy + 10, 8, 16, QUIME_PALETTE.grass[0]);
        pxRect(ctx, cx + cw - 10, cy + 18, 10, 8, QUIME_PALETTE.grass[0]);

        // Hue-shifted green body fill
        pxRect(ctx, trunkX, cy, trunkW, ch, QUIME_PALETTE.grass[2]);
        pxRect(ctx, cx, cy + 6, 4, 12, QUIME_PALETTE.grass[3]);
        pxRect(ctx, cx, cy + 14, 8, 4, QUIME_PALETTE.grass[2]);
        pxRect(ctx, cx + cw - 4, cy + 12, 4, 12, QUIME_PALETTE.grass[1]);
        pxRect(ctx, cx + cw - 8, cy + 20, 8, 4, QUIME_PALETTE.grass[2]);

        // Warm highlight & spines
        pxRect(ctx, trunkX + 2, cy + 2, 4, ch - 4, QUIME_PALETTE.grass[3]);
        pxRect(ctx, trunkX + trunkW - 4, cy + 2, 4, ch - 4, QUIME_PALETTE.grass[1]);
        pxRect(ctx, trunkX - 2, cy + 8, 2, 2, QUIME_PALETTE.grass[4]);
        pxRect(ctx, trunkX + trunkW, cy + 16, 2, 2, QUIME_PALETTE.grass[4]);
      };

      for (const o of obstacles) {
        if (o.kind === 'ptero') {
          const ox = Math.round(o.x / 2) * 2;
          const oy = Math.round(o.y / 2) * 2;
          const wingUp = Math.sin(o.wing) >= 0;
          pxShadowOval(ctx, ox + 20, GROUND_Y + 2, 12, 2, QUIME_PALETTE.inkShadow, 2);

          // Body + pointed beak + crest
          pxRect(ctx, ox + 10, oy + 8, 24, 10, QUIME_PALETTE.neon[2]);
          pxRect(ctx, ox, oy + 10, 12, 6, QUIME_PALETTE.neon[3]);
          pxRect(ctx, ox - 4, oy + 12, 6, 2, QUIME_PALETTE.neon[4]);
          pxRect(ctx, ox + 16, oy + 4, 10, 4, QUIME_PALETTE.inkWine);
          // Tail
          pxRect(ctx, ox + 32, oy + 10, 10, 4, QUIME_PALETTE.neon[1]);
          // Stepped wing flap
          if (wingUp) {
            pxRect(ctx, ox + 16, oy - 8, 12, 16, QUIME_PALETTE.neon[3]);
            pxRect(ctx, ox + 20, oy - 12, 8, 4, QUIME_PALETTE.neon[4]);
          } else {
            pxRect(ctx, ox + 16, oy + 14, 12, 14, QUIME_PALETTE.neon[1]);
            pxRect(ctx, ox + 20, oy + 26, 8, 4, QUIME_PALETTE.inkWine);
          }
          // Pixel eye
          pxRect(ctx, ox + 8, oy + 10, 4, 4, QUIME_PALETTE.fire[4]);
          pxRect(ctx, ox + 8, oy + 12, 2, 2, QUIME_PALETTE.inkDeep);
        } else if (o.kind === 'cactus_double') {
          drawPixelCactus(o.x, o.y, 26, o.h);
          drawPixelCactus(o.x + 20, o.y + 10, 24, o.h - 10);
        } else {
          drawPixelCactus(o.x, o.y, o.w, o.h);
        }
      }

      // === PIXEL-ART JURASSIR + MOUNTED QUIMÊ RIDER ===
      const skin = skinRef.current;
      const curAvatar = avatarRef.current;
      const isDuck = ducking && jumpsLeft === 2;
      const dinoH = isDuck ? 28 : 46;
      const dinoW = isDuck ? 44 : 34;
      const strideFrame: 0 | 1 =
        phaseRef.current === 'playing' && jumpsLeft === 2 && Math.floor(now / 75) % 2 === 1 ? 1 : 0;
      const dinoBob = phaseRef.current === 'playing' && jumpsLeft === 2 ? (strideFrame === 1 ? -2 : 0) : 0;
      const riderJumpBob =
        jumpsLeft < 2 ? Math.max(-4, Math.min(2, Math.round(dinoVy * 0.005))) : strideFrame === 1 ? -4 : 0;

      ctx.save();
      if (invuln > 0 && Math.floor(now / 70) % 2 === 0) ctx.globalAlpha = 0.5;

      // Stepped pixel ground contact shadow
      const shadowRx = Math.max(8, Math.round((18 - (GROUND_Y - (dinoY + dinoH)) * 0.09) / 2) * 2);
      pxShadowOval(ctx, Math.round(84 + dinoW / 2), GROUND_Y + 2, shadowRx, 3, QUIME_PALETTE.inkShadowStrong, 2);

      // Pixel Magnet Aura
      if (magnetTimer > 0) {
        const pulseStep = Math.floor(now / 120) % 2 === 0 ? 2 : 0;
        const mCol = QUIME_PALETTE.neon[3];
        const mx = 80 - pulseStep;
        const my = Math.round(dinoY) - 18 - pulseStep;
        const mw = dinoW + 12 + pulseStep * 2;
        const mh = dinoH + 22 + pulseStep * 2;
        pxRect(ctx, mx, my, 8, 2, mCol);
        pxRect(ctx, mx + mw - 8, my, 8, 2, mCol);
        pxRect(ctx, mx, my + mh, 8, 2, mCol);
        pxRect(ctx, mx + mw - 8, my + mh, 8, 2, mCol);
      }

      // Pixel Energy Shield Aura
      if (shield) {
        const sx = 76;
        const sy = Math.round(dinoY) - 20;
        const sw = dinoW + 18;
        const sh = dinoH + 24;
        pxRect(ctx, sx, sy, sw, sh, hexWithAlpha(QUIME_PALETTE.uiSky, 0.14));
        pxRect(ctx, sx, sy, sw, 2, QUIME_PALETTE.uiSky);
        pxRect(ctx, sx, sy + sh - 2, sw, 2, QUIME_PALETTE.uiSky);
        pxRect(ctx, sx, sy, 2, sh, QUIME_PALETTE.uiSky);
        pxRect(ctx, sx + sw - 2, sy, 2, sh, QUIME_PALETTE.uiSky);
      }

      if (skin.id === 'tung_sahur') {
        const cx = Math.round(84 + dinoW / 2);
        const bodyTop = Math.round(dinoY) + dinoBob + (isDuck ? 4 : 0);
        const bodyH = isDuck ? 22 : 38;
        const bodyW = isDuck ? 34 : 22;
        const leftLegOff = strideFrame === 0 ? -2 : 4;
        const rightLegOff = strideFrame === 0 ? 4 : -2;

        pxRect(ctx, cx - 6 + leftLegOff, bodyTop + bodyH - 2, 4, 8, QUIME_PALETTE.dirt[1]);
        pxRect(ctx, cx + 2 + rightLegOff, bodyTop + bodyH - 2, 4, 8, QUIME_PALETTE.dirt[1]);
        pxRect(ctx, cx - bodyW / 2 - 2, bodyTop - 2, bodyW + 4, bodyH + 4, QUIME_PALETTE.inkUmber);
        pxRect(ctx, cx - bodyW / 2, bodyTop, bodyW, bodyH, QUIME_PALETTE.dirt[3]);
        pxRect(ctx, cx - bodyW / 2 + 2, bodyTop + 2, 4, bodyH - 4, QUIME_PALETTE.dirt[4]);
        pxRect(ctx, cx + bodyW / 2 - 4, bodyTop + 2, 4, bodyH - 4, QUIME_PALETTE.dirt[2]);
        pxRect(ctx, cx + 1, bodyTop + 8, 6, 6, QUIME_PALETTE.uiCream);
        pxRect(ctx, cx + 8, bodyTop + 8, 5, 6, QUIME_PALETTE.uiCream);
        pxRect(ctx, cx + 3, bodyTop + 10, 3, 3, QUIME_PALETTE.inkDeep);
        pxRect(ctx, cx + 9, bodyTop + 10, 2, 3, QUIME_PALETTE.inkDeep);
        pxRect(ctx, cx + 2, bodyTop + 18, 8, 2, QUIME_PALETTE.inkUmber);
        const batSwing = strideFrame === 1 ? -2 : 0;
        pxRect(ctx, cx + 8, bodyTop + 12 + batSwing, 4, 14, QUIME_PALETTE.dirt[4]);
        pxRect(ctx, cx + 8, bodyTop + 24 + batSwing, 4, 4, QUIME_PALETTE.dirt[2]);

        drawQuimePixelRider(ctx, curAvatar, cx - 10, bodyTop - 22 + riderJumpBob, 2, strideFrame, isDuck);
      } else {
        const bx = 84;
        const by = Math.round(dinoY) + dinoBob;
        const bodyCol = skin.bodyColor;
        const darkCol = hueShiftShade(bodyCol, -0.32);
        const bellyCol = skin.bellyColor;
        const dinoOutline = coloredOutlineFor(bodyCol);
        const tailWag = strideFrame === 1 ? -2 : 0;
        const legA = strideFrame === 0 ? 0 : -4;
        const legB = strideFrame === 0 ? -4 : 0;

        if (isDuck) {
          pxRect(ctx, bx - 14, by + 10 + tailWag, 16, 8, dinoOutline);
          pxRect(ctx, bx - 12, by + 12 + tailWag, 14, 4, bodyCol);
          pxRect(ctx, bx + 10 + legA, by + dinoH - 10, 6, 10, darkCol);
          pxRect(ctx, bx + 2, by + 4, 32, 18, dinoOutline);
          pxRect(ctx, bx + 4, by + 6, 28, 14, bodyCol);
          pxRect(ctx, bx + 8, by + 14, 20, 6, bellyCol);
          pxRect(ctx, bx + 28, by + 2, 18, 14, dinoOutline);
          pxRect(ctx, bx + 30, by + 4, 14, 10, bodyCol);
          pxRect(ctx, bx + 36, by + 6, 4, 4, QUIME_PALETTE.uiCream);
          pxRect(ctx, bx + 38, by + 7, 2, 2, QUIME_PALETTE.inkDeep);
          pxRect(ctx, bx + 18 + legB, by + dinoH - 10, 6, 10, bodyCol);

          drawQuimePixelRider(ctx, curAvatar, bx + 8, by - 14 + riderJumpBob, 2, strideFrame, true);
        } else {
          pxRect(ctx, bx - 14, by + 20 + tailWag, 18, 10, dinoOutline);
          pxRect(ctx, bx - 12, by + 22 + tailWag, 16, 6, bodyCol);
          pxRect(ctx, bx - 16, by + 16 + tailWag, 6, 6, darkCol);
          pxRect(ctx, bx + 8, by + dinoH - 12 + legA, 6, 12, darkCol);
          pxRect(ctx, bx + 2, by + 16, 4, 4, darkCol);
          pxRect(ctx, bx + 4, by + 22, 4, 4, darkCol);
          pxRect(ctx, bx + 6, by + 28, 4, 4, darkCol);
          pxRect(ctx, bx + 4, by + 14, 24, 22, dinoOutline);
          pxRect(ctx, bx + 6, by + 16, 20, 18, bodyCol);
          pxRect(ctx, bx + 16, by + 18, 10, 14, bellyCol);
          pxRect(ctx, bx + 26, by + 22, 6, 4, darkCol);
          pxRect(ctx, bx + 12, by, 24, 16, dinoOutline);
          pxRect(ctx, bx + 14, by + 2, 20, 12, bodyCol);
          pxRect(ctx, bx + 20, by + 12, 14, 4, darkCol);
          pxRect(ctx, bx + 24, by + 12, 2, 2, QUIME_PALETTE.uiCream);
          pxRect(ctx, bx + 29, by + 12, 2, 2, QUIME_PALETTE.uiCream);
          pxRect(ctx, bx + 22, by + 4, 4, 4, QUIME_PALETTE.uiCream);
          pxRect(ctx, bx + 24, by + 5, 2, 2, QUIME_PALETTE.inkDeep);
          pxRect(ctx, bx + 18, by + dinoH - 12 + legB, 6, 12, bodyCol);

          drawQuimePixelRider(ctx, curAvatar, bx + 2, by - 6 + riderJumpBob, 2, strideFrame, false);
        }
      }
      ctx.restore();

      // Dynamic Biome atmosphere overlay & 1000m Boss rendering
      if (curBiome === 'floresta_neon') {
        ctx.fillStyle = hexWithAlpha(QUIME_PALETTE.uiEmerald, 0.1);
        ctx.fillRect(0, 0, W, H);
      } else if (curBiome === 'espaco') {
        ctx.fillStyle = hexWithAlpha(QUIME_PALETTE.night[1], 0.28);
        ctx.fillRect(0, 0, W, H);
      }

      if (bossTimer > 0) {
        ctx.save();
        const bxPos = W - 82;
        const byPos = Math.round((86 + Math.sin(now * 0.005) * 9) / 2) * 2;
        ctx.translate(bxPos, byPos);

        if (bossType === 'mecha_rex') {
          const hoverFlame = Math.floor(now / 80) % 2 === 0 ? 12 : 18;
          pxRect(ctx, 18, 4, hoverFlame, 10, QUIME_PALETTE.fire[2]);
          pxRect(ctx, 18, 6, hoverFlame - 6, 6, QUIME_PALETTE.fire[4]);
          pxRect(ctx, -28, -20, 48, 26, QUIME_PALETTE.inkDeep);
          pxRect(ctx, -26, -18, 44, 22, QUIME_PALETTE.stone[2]);
          pxRect(ctx, -26, -18, 44, 6, QUIME_PALETTE.stone[3]);
          pxRect(ctx, -24, 6, 36, 10, QUIME_PALETTE.stone[0]);
          for (let tx = -20; tx <= 2; tx += 8) {
            pxRect(ctx, tx, 6, 4, 5, QUIME_PALETTE.uiCream);
          }
          pxRect(ctx, -22, -12, 18, 6, QUIME_PALETTE.uiRose);
          pxRect(ctx, -18, -10, 8, 2, QUIME_PALETTE.neon[4]);
          pxRect(ctx, 12, -30, 4, 10, QUIME_PALETTE.stone[4]);
          pxRect(ctx, 11, -34, 6, 4, QUIME_PALETTE.uiRose);
        } else {
          const flameLen = Math.floor(now / 90) % 2 === 0 ? 28 : 36;
          pxRect(ctx, 10, -24, flameLen, 14, hexWithAlpha(QUIME_PALETTE.fire[2], 0.72));
          pxRect(ctx, 12, -18, flameLen - 8, 8, hexWithAlpha(QUIME_PALETTE.fire[4], 0.85));
          pxRect(ctx, -22, -18, 40, 36, QUIME_PALETTE.dirt[0]);
          pxRect(ctx, -18, -14, 32, 28, QUIME_PALETTE.fire[2]);
          pxRect(ctx, -12, -8, 12, 12, QUIME_PALETTE.fire[3]);
          pxRect(ctx, 2, -2, 8, 8, QUIME_PALETTE.fire[4]);
        }

        ctx.font = `bold 10px ${QUIME_PIXEL_FONT_STACK}`;
        ctx.fillStyle = QUIME_PALETTE.uiRose;
        ctx.textAlign = 'center';
        ctx.fillText(bossType === 'mecha_rex' ? 'MECHA-REX' : 'METEOROS', 0, 34);
        ctx.restore();
      }

      for (const ba of bossAttacks) {
        const laneY = ba.lane === 'high' ? GROUND_Y - 58 : GROUND_Y - 26;
        ctx.save();
        if (ba.telegraph > 0) {
          ctx.fillStyle = hexWithAlpha(QUIME_PALETTE.uiRose, 0.25);
          ctx.fillRect(0, laneY, W, 22);
          ctx.fillStyle = QUIME_PALETTE.uiRose;
          for (let dx = 0; dx < W; dx += 16) {
            ctx.fillRect(dx, laneY, 8, 2);
            ctx.fillRect(dx, laneY + 20, 8, 2);
          }
          ctx.font = `bold 10px ${QUIME_PIXEL_FONT_STACK}`;
          ctx.fillStyle = QUIME_PALETTE.uiCream;
          ctx.textAlign = 'left';
          ctx.fillText(ba.lane === 'high' ? 'ABAIXE! (v)' : 'PULE! (^)', 16, laneY + 15);
        } else {
          ctx.fillStyle = QUIME_PALETTE.uiRose;
          ctx.fillRect(0, laneY + 2, W, 18);
          ctx.fillStyle = QUIME_PALETTE.fire[4];
          ctx.fillRect(0, laneY + 6, W, 10);
        }
        ctx.restore();
      }

      // Pixel dust particles
      for (const p of dust) {
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life * 2.5);
        pxRect(ctx, p.x, p.y, 4, 4, p.color);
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

      // Crisp Pixel-Art In-Canvas Retro HUD
      const hiVal = String(Math.max(bestScoreRef.current, Math.floor(distScore))).padStart(5, '0');
      const curVal = String(Math.floor(distScore)).padStart(5, '0');
      pxRect(ctx, W - 188, 10, 178, 24, hexWithAlpha(QUIME_PALETTE.inkDeep, 0.78));
      pxRect(ctx, W - 188, 10, 178, 2, hexWithAlpha(QUIME_PALETTE.uiGold, 0.55));
      ctx.font = `bold 11px ${QUIME_PIXEL_FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = QUIME_PALETTE.uiMuted;
      ctx.fillText(`HI ${hiVal}`, W - 76, 26);
      ctx.fillStyle = QUIME_PALETTE.uiGold;
      ctx.fillText(curVal, W - 16, 26);

      // Rider name tag in pixel HUD top-left
      const riderName = (curAvatar.trainerName || 'VIAJANTE').toUpperCase().slice(0, 14);
      pxRect(ctx, 10, 10, 148, 22, hexWithAlpha(QUIME_PALETTE.inkDeep, 0.78));
      pxRect(ctx, 14, 15, 10, 10, curAvatar.shirtColor);
      pxRect(ctx, 16, 17, 6, 6, curAvatar.skinTone);
      ctx.textAlign = 'left';
      ctx.font = `bold 10px ${QUIME_PIXEL_FONT_STACK}`;
      ctx.fillStyle = QUIME_PALETTE.uiCream;
      ctx.fillText(riderName, 30, 25);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell w-full h-full flex flex-col items-center justify-start sm:justify-center p-2 sm:p-4 overflow-y-auto"
      style={{ fontFamily: QUIME_PIXEL_FONT_STACK }}
    >
      <div className="w-full max-w-[760px] flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-2 shrink-0">
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <PixelBadge tone="gold">{score} pts</PixelBadge>
          <PixelBadge tone="emerald">Recorde: {Math.max(bestScore, score)}</PixelBadge>
          <AccessibleTooltip content={BIOME_META[biome].desc}>
            <PixelBadge tone={BIOME_META[biome].tone}>{BIOME_META[biome].label}</PixelBadge>
          </AccessibleTooltip>
          {bossName && (
            <PixelBadge tone="rose" className="animate-pulse">
              <Flame className="w-3 h-3" /> {bossName}
            </PixelBadge>
          )}
          {hasShield && (
            <PixelBadge tone="sky">
              <Shield className="w-3 h-3" /> Escudo
            </PixelBadge>
          )}
          {magnetSec > 0 && (
            <PixelBadge tone="violet">
              <Magnet className="w-3 h-3" /> Ímã {magnetSec}s
            </PixelBadge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-[11px]" style={{ color: QUIME_PALETTE.uiMuted }}>
            Espaço / ↑: Pulo Duplo · ↓: Abaixar
          </span>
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
        className="relative w-full max-w-[min(760px,calc(52dvh*760/290))] sm:max-w-[760px] aspect-[760/290] border-[3px] rounded-none overflow-hidden shrink-0 touch-none"
        style={{
          borderColor: QUIME_PALETTE.uiGold,
          backgroundColor: QUIME_PALETTE.inkDeep,
          boxShadow: `6px 6px 0 ${QUIME_PALETTE.inkDeep}`,
        }}
      >
        <canvas
          ref={canvasRef}
          width={760}
          height={290}
          onPointerDown={(e) => {
            if (phase !== 'playing') return;
            e.preventDefault();
            window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
          }}
          onPointerUp={() => {
            if (phase !== 'playing') return;
            window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true }));
          }}
          style={{ imageRendering: 'pixelated' }}
          className="w-full h-full block cursor-pointer"
        />

        {phase !== 'playing' && (
          <div
            className="absolute inset-0 flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto"
            style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.8) }}
          >
            <PixelPanel tone="gold" elevated className="px-4 py-3 sm:px-7 sm:py-5 text-center max-w-md my-auto">
              <h3 className="text-sm sm:text-lg font-black uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiGold }}>
                {phase === 'gameover' ? `FIM DA CORRIDA · ${score} PTS` : 'JURASSIR: PROJETO VERÃO'}
              </h3>
              <p className="mt-1 text-[10px] sm:text-[11px]" style={{ color: QUIME_PALETTE.uiCream }}>
                Paralaxe dia/noite com estrelas, pterodáctilos, Escudo Protetor e Ímã de Pontos!
              </p>
              <PixelButton
                tone="gold"
                active
                size="md"
                data-start="true"
                onClick={() => startRef.current?.()}
                className="mt-3 sm:mt-4"
              >
                {phase === 'gameover' ? 'CORRER NOVAMENTE' : 'COMEÇAR CORRIDA'}
              </PixelButton>
            </PixelPanel>
          </div>
        )}
      </div>

      {/* Unlockable Skin Selector */}
      <PixelPanel tone="default" className="w-full max-w-[760px] mt-4">
        <div className="text-xs font-bold mb-2 flex items-center gap-1.5" style={{ color: QUIME_PALETTE.uiCream }}>
          <Sparkles className="w-3.5 h-3.5" style={{ color: QUIME_PALETTE.uiGold }} />
          Skins do Dino (desbloqueie batendo recordes)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          {DINO_SKINS.map((skin) => {
            const unlocked = unlockedSkins.includes(skin.id) || bestScore >= skin.unlockScore;
            const active = selectedSkinId === skin.id;
            return (
              <PixelButton
                key={skin.id}
                tone="gold"
                size="xs"
                active={active}
                disabled={!unlocked}
                onClick={() => {
                  onSelectSkin(skin.id);
                  casualSfx.click();
                }}
                className="!flex-col !items-start !text-left p-2"
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <span
                    className="w-4 h-4 border border-[#181425]"
                    style={{ backgroundColor: skin.bodyColor }}
                  />
                  <span
                    className="w-2.5 h-2.5 border border-[#181425]"
                    style={{ backgroundColor: skin.accentColor }}
                  />
                </div>
                <div className="text-[11px] font-bold truncate w-full">{skin.name}</div>
                <div className="text-[9px] font-normal normal-case opacity-80">
                  {unlocked ? (active ? 'Equipada' : 'Liberada') : `${skin.unlockScore} pts`}
                </div>
              </PixelButton>
            );
          })}
        </div>
      </PixelPanel>
    </div>
  );
}

export default DinoRunPanel;
