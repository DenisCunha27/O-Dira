import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Flame, Magnet, Play, RotateCcw, Shield, Sparkles, Trophy } from 'lucide-react';
import { AccessibleTooltip } from '../../../shared/ui';
import {
  generateDeterministicDinoEvent,
  PLAYER_SEAT_PALETTE,
  rankDinoRaceRunners,
  type DinoRaceStandingEntry,
} from './minigameMultiplayerService';
import { useMinigameStationContext } from './useMinigameStationSession';
import '../quime.css';

type RunnerStatus = 'ready' | 'running' | 'gameover';
type BiomeId = 'deserto' | 'floresta_neon' | 'espaco';
type ObstacleKind = 'cactus-sm' | 'cactus-lg' | 'cactus-pair' | 'rock' | 'ptero-high' | 'ptero-low';
type PickupKind = 'star' | 'shield' | 'magnet';

interface DinoSkin {
  id: string;
  name: string;
  bodyColor: string;
  bellyColor: string;
  accentColor: string;
  unlockScore: number;
}

interface Obstacle {
  x: number;
  y: number;
  width: number;
  height: number;
  kind: ObstacleKind;
  wingPhase: number;
}

interface Pickup {
  x: number;
  y: number;
  kind: PickupKind;
}

interface BossAttack {
  lane: 'high' | 'low';
  telegraph: number;
  active: number;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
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

interface Cloud {
  x: number;
  y: number;
  w: number;
  speed: number;
}

interface RemoteDinoRunner {
  uid: string;
  name: string;
  seatIndex: number;
  y: number;
  ducking: boolean;
  grounded: boolean;
  alive: boolean;
  score: number;
  skinId: string;
  updatedAtMs: number;
}

interface OnlineDinoRaceState {
  raceId: number;
  raceSeed: number;
  status: 'waiting' | 'running' | 'finished';
  standings: Record<string, DinoRaceStandingEntry>;
}

const CANVAS_W = 480;
const CANVAS_H = 192;
const GROUND_Y = 156;
const DINO_X = 44;
const DINO_STAND_W = 22;
const DINO_STAND_H = 28;
const DINO_DUCK_W = 28;
const DINO_DUCK_H = 16;

const JUMP_PRIMARY_VY = -375;
const JUMP_DOUBLE_VY = -325;
const FAST_FALL_VY = 320;
const GRAVITY_NORMAL = 1080;
const GRAVITY_SPACE = 680;
const BASE_SPEED = 185;
const MAX_SPEED = 390;

const HI_STORAGE_KEY = 'quime_dino_highscore_v1';
const SKIN_STORAGE_KEY = 'quime_dino_skin_v1';

const DINO_SKINS: readonly DinoSkin[] = [
  {
    id: 'classico',
    name: 'T-Rex Clássico',
    bodyColor: '#34d399',
    bellyColor: '#a7f3d0',
    accentColor: '#059669',
    unlockScore: 0,
  },
  {
    id: 'cyber',
    name: 'Cyber Néon',
    bodyColor: '#06b6d4',
    bellyColor: '#67e8f9',
    accentColor: '#ec4899',
    unlockScore: 150,
  },
  {
    id: 'vulcao',
    name: 'Magma Rubi',
    bodyColor: '#ef4444',
    bellyColor: '#fde047',
    accentColor: '#991b1b',
    unlockScore: 300,
  },
  {
    id: 'arkanis',
    name: 'Draco Arkanis',
    bodyColor: '#a855f7',
    bellyColor: '#e9d5ff',
    accentColor: '#f59e0b',
    unlockScore: 500,
  },
  {
    id: 'astral',
    name: 'Sombra Dourada',
    bodyColor: '#fbbf24',
    bellyColor: '#fef3c7',
    accentColor: '#334155',
    unlockScore: 800,
  },
  {
    id: 'fantasma',
    name: 'Espectro Gélido',
    bodyColor: '#e2e8f0',
    bellyColor: '#93c5fd',
    accentColor: '#3b82f6',
    unlockScore: 1200,
  },
];

const BIOME_META: Record<BiomeId, { label: string; hint: string; badgeClass: string }> = {
  deserto: {
    label: 'Deserto',
    hint: 'Gravidade padrão · Cactos e dunas',
    badgeClass: 'bg-amber-500/20 border-amber-400 text-amber-300',
  },
  floresta_neon: {
    label: 'Floresta Néon',
    hint: 'Selva luminosa · Velocidade crescente',
    badgeClass: 'bg-emerald-500/20 border-emerald-400 text-emerald-300',
  },
  espaco: {
    label: 'Espaço Baixa-Gravidade',
    hint: 'Pulo mais leve · Gravidade reduzida!',
    badgeClass: 'bg-violet-500/20 border-violet-400 text-violet-300',
  },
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
    // ignore storage errors
  }
}

function readSelectedSkin(): string {
  try {
    const raw = window.localStorage.getItem(SKIN_STORAGE_KEY);
    return raw && DINO_SKINS.some((s) => s.id === raw) ? raw : 'classico';
  } catch {
    return 'classico';
  }
}

function writeSelectedSkin(skinId: string): void {
  try {
    window.localStorage.setItem(SKIN_STORAGE_KEY, skinId);
  } catch {
    // ignore storage errors
  }
}

function createObstacleFromKind(
  spawnX: number,
  kind: ObstacleKind,
): Obstacle {
  if (kind === 'ptero-high') {
    return { x: spawnX, y: GROUND_Y - 36, width: 24, height: 15, kind, wingPhase: 0 };
  }
  if (kind === 'ptero-low') {
    return { x: spawnX, y: GROUND_Y - 18, width: 24, height: 15, kind, wingPhase: 0 };
  }
  if (kind === 'cactus-sm') {
    return { x: spawnX, y: GROUND_Y - 22, width: 12, height: 22, kind, wingPhase: 0 };
  }
  if (kind === 'cactus-lg') {
    return { x: spawnX, y: GROUND_Y - 30, width: 14, height: 30, kind, wingPhase: 0 };
  }
  if (kind === 'cactus-pair') {
    return { x: spawnX, y: GROUND_Y - 24, width: 22, height: 24, kind, wingPhase: 0 };
  }
  return { x: spawnX, y: GROUND_Y - 15, width: 20, height: 15, kind: 'rock', wingPhase: 0 };
}

function createObstacle(spawnX: number, score: number): Obstacle {
  const roll = Math.random();
  if (score >= 60 && roll < 0.34) {
    return createObstacleFromKind(spawnX, Math.random() < 0.55 ? 'ptero-high' : 'ptero-low');
  }
  if (roll < 0.52) return createObstacleFromKind(spawnX, 'cactus-sm');
  if (roll < 0.72) return createObstacleFromKind(spawnX, 'cactus-lg');
  if (roll < 0.88) return createObstacleFromKind(spawnX, 'cactus-pair');
  return createObstacleFromKind(spawnX, 'rock');
}

function drawPixelDino(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ducking: boolean,
  grounded: boolean,
  stepPhase: number,
  dead: boolean,
  skin: DinoSkin,
  hasShield: boolean,
  hasMagnet: boolean,
  nowMs: number,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const bodyColor = dead ? '#f87171' : skin.bodyColor;
  const bellyColor = dead ? '#fecaca' : skin.bellyColor;
  const ridgeColor = dead ? '#dc2626' : skin.accentColor;

  if (hasMagnet) {
    const pulse = Math.floor(nowMs / 120) % 2 === 0 ? 1 : 0;
    const w = (ducking ? DINO_DUCK_W : DINO_STAND_W) + 6 + pulse * 2;
    const h = (ducking ? DINO_DUCK_H : DINO_STAND_H) + 6 + pulse * 2;
    const mx = px - 3 - pulse;
    const my = py - 3 - pulse;
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(mx, my, 5, 2);
    ctx.fillRect(mx + w - 5, my, 5, 2);
    ctx.fillRect(mx, my + h - 2, 5, 2);
    ctx.fillRect(mx + w - 5, my + h - 2, 5, 2);
  }

  if (hasShield) {
    const w = (ducking ? DINO_DUCK_W : DINO_STAND_W) + 8;
    const h = (ducking ? DINO_DUCK_H : DINO_STAND_H) + 8;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - 4, py - 4, w, h);
  }

  if (ducking && grounded) {
    // Low-profile horizontal sprint pose
    ctx.fillStyle = bodyColor;
    ctx.fillRect(px - 4, py + 5, 7, 4);
    ctx.fillRect(px + 3, py + 3, 15, 9);
    ctx.fillRect(px + 17, py + 1, 11, 8);
    ctx.fillStyle = bellyColor;
    ctx.fillRect(px + 6, py + 8, 10, 4);
    ctx.fillStyle = ridgeColor;
    ctx.fillRect(px + 5, py + 1, 3, 2);
    ctx.fillRect(px + 10, py + 1, 3, 2);
    ctx.fillStyle = '#090705';
    ctx.fillRect(px + 22, py + 3, 2, 2);

    ctx.fillStyle = bodyColor;
    if (stepPhase % 2 === 0) {
      ctx.fillRect(px + 6, py + 12, 3, 4);
      ctx.fillRect(px + 13, py + 12, 3, 2);
    } else {
      ctx.fillRect(px + 6, py + 12, 3, 2);
      ctx.fillRect(px + 13, py + 12, 3, 4);
    }
    return;
  }

  // Tail
  ctx.fillStyle = bodyColor;
  ctx.fillRect(px, py + 12, 5, 6);
  ctx.fillRect(px - 3, py + 9, 4, 5);

  // Torso
  ctx.fillRect(px + 5, py + 10, 11, 12);
  ctx.fillRect(px + 7, py + 8, 9, 14);

  // Belly highlight
  ctx.fillStyle = bellyColor;
  ctx.fillRect(px + 11, py + 12, 4, 8);

  // Head & snout
  ctx.fillStyle = bodyColor;
  ctx.fillRect(px + 10, py + 1, 12, 9);
  ctx.fillRect(px + 12, py, 8, 2);
  ctx.fillRect(px + 14, py + 9, 7, 2);

  // Back pixel spikes
  ctx.fillStyle = ridgeColor;
  ctx.fillRect(px + 8, py + 3, 2, 3);
  ctx.fillRect(px + 5, py + 7, 2, 3);
  ctx.fillRect(px + 3, py + 11, 2, 3);

  // Little arm
  ctx.fillStyle = bodyColor;
  ctx.fillRect(px + 16, py + 14, 3, 2);

  // Eye
  ctx.fillStyle = '#090705';
  if (dead) {
    ctx.fillRect(px + 14, py + 3, 1, 1);
    ctx.fillRect(px + 16, py + 3, 1, 1);
    ctx.fillRect(px + 15, py + 4, 1, 1);
    ctx.fillRect(px + 14, py + 5, 1, 1);
    ctx.fillRect(px + 16, py + 5, 1, 1);
  } else {
    ctx.fillRect(px + 15, py + 3, 2, 2);
  }

  // Legs
  ctx.fillStyle = bodyColor;
  if (!grounded) {
    ctx.fillRect(px + 7, py + 22, 3, 5);
    ctx.fillRect(px + 12, py + 21, 3, 5);
  } else if (stepPhase % 2 === 0) {
    ctx.fillRect(px + 7, py + 22, 3, 6);
    ctx.fillRect(px + 12, py + 22, 3, 3);
  } else {
    ctx.fillRect(px + 7, py + 22, 3, 3);
    ctx.fillRect(px + 12, py + 22, 3, 6);
  }
}

function drawSingleCactus(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  w: number,
  h: number,
  biome: BiomeId,
): void {
  const px = Math.round(x);
  const topY = bottomY - h;
  const mainCol = biome === 'espaco' ? '#a855f7' : biome === 'floresta_neon' ? '#22c55e' : '#10b981';
  const darkCol = biome === 'espaco' ? '#6b21a8' : '#047857';
  const spineCol = biome === 'espaco' ? '#f0abfc' : '#a7f3d0';

  ctx.fillStyle = mainCol;
  ctx.fillRect(px + Math.floor(w / 2) - 2, topY + 1, 5, h - 1);
  ctx.fillRect(px + Math.floor(w / 2) - 1, topY, 3, 2);
  ctx.fillRect(px, topY + 6, 3, 7);
  ctx.fillRect(px + 2, topY + 11, 3, 2);
  ctx.fillRect(px + w - 3, topY + 4, 3, 8);
  ctx.fillRect(px + w - 5, topY + 10, 3, 2);

  ctx.fillStyle = darkCol;
  ctx.fillRect(px + Math.floor(w / 2) + 1, topY + 2, 2, h - 2);
  ctx.fillStyle = spineCol;
  ctx.fillRect(px + Math.floor(w / 2) - 2, topY + 4, 1, 1);
  ctx.fillRect(px + Math.floor(w / 2) - 2, topY + 12, 1, 1);
}

function drawObstacle(ctx: CanvasRenderingContext2D, obs: Obstacle, biome: BiomeId): void {
  const px = Math.round(obs.x);
  if (obs.kind === 'ptero-high' || obs.kind === 'ptero-low') {
    const py = Math.round(obs.y);
    const wingUp = Math.sin(obs.wingPhase) >= 0;
    // Beak & body
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(px + 6, py + 5, 13, 6);
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(px, py + 6, 7, 3);
    ctx.fillStyle = '#9f1239';
    ctx.fillRect(px + 10, py + 3, 5, 2);
    ctx.fillRect(px + 19, py + 7, 5, 2);
    // Wing flap
    ctx.fillStyle = wingUp ? '#fb7185' : '#be123c';
    if (wingUp) {
      ctx.fillRect(px + 9, py - 4, 6, 9);
    } else {
      ctx.fillRect(px + 9, py + 9, 6, 8);
    }
    // Eye
    ctx.fillStyle = '#fde047';
    ctx.fillRect(px + 6, py + 6, 2, 2);
    return;
  }

  if (obs.kind === 'cactus-sm' || obs.kind === 'cactus-lg') {
    drawSingleCactus(ctx, px, GROUND_Y, obs.width, obs.height, biome);
  } else if (obs.kind === 'cactus-pair') {
    drawSingleCactus(ctx, px, GROUND_Y, 10, 24, biome);
    drawSingleCactus(ctx, px + 11, GROUND_Y, 10, 18, biome);
  } else {
    const topY = GROUND_Y - obs.height;
    ctx.fillStyle = '#78716c';
    ctx.fillRect(px + 3, topY + 2, 14, obs.height - 2);
    ctx.fillRect(px + 1, topY + 5, 18, obs.height - 5);
    ctx.fillRect(px + 6, topY, 8, 3);
    ctx.fillStyle = '#a8a29e';
    ctx.fillRect(px + 6, topY + 1, 5, 2);
    ctx.fillStyle = '#44403c';
    ctx.fillRect(px + 11, topY + 7, 7, obs.height - 7);
    ctx.fillStyle = biome === 'espaco' ? '#a855f7' : '#34d399';
    ctx.fillRect(px + 4, topY + 2, 4, 2);
  }
}

function drawPickup(ctx: CanvasRenderingContext2D, pk: Pickup, nowMs: number): void {
  const px = Math.round(pk.x);
  const py = Math.round(pk.y + Math.sin(nowMs / 150) * 2);
  const borderCol =
    pk.kind === 'shield' ? '#38bdf8' : pk.kind === 'magnet' ? '#f472b6' : '#fbbf24';

  ctx.fillStyle = borderCol;
  ctx.fillRect(px - 7, py - 7, 14, 14);
  ctx.fillStyle = '#090705';
  ctx.fillRect(px - 5, py - 5, 10, 10);

  if (pk.kind === 'shield') {
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(px - 3, py - 3, 6, 4);
    ctx.fillRect(px - 2, py + 1, 4, 2);
    ctx.fillRect(px - 1, py + 3, 2, 1);
  } else if (pk.kind === 'magnet') {
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(px - 3, py - 3, 2, 5);
    ctx.fillRect(px + 1, py - 3, 2, 5);
    ctx.fillRect(px - 3, py + 1, 6, 2);
  } else {
    ctx.fillStyle = '#fde047';
    ctx.fillRect(px - 1, py - 4, 2, 8);
    ctx.fillRect(px - 4, py - 1, 8, 2);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(px - 2, py - 2, 4, 4);
  }
}

export const DinoMinigame: React.FC = () => {
  const stationCtx = useMinigameStationContext();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stationCtxRef = useRef(stationCtx);
  stationCtxRef.current = stationCtx;
  const isOnline = stationCtx.onlineActive;
  const raceIdRef = useRef<number>(0);
  const raceSeedRef = useRef<number>(0);
  const spawnEventIdxRef = useRef<number>(0);
  const remoteRunnersRef = useRef<Map<string, RemoteDinoRunner>>(new Map());
  const appliedRemoteSeqRef = useRef<number>(0);
  const [onlineStandings, setOnlineStandings] = useState<DinoRaceStandingEntry[]>([]);
  const statusRef = useRef<RunnerStatus>('ready');
  const dinoYRef = useRef<number>(GROUND_Y - DINO_STAND_H);
  const dinoVyRef = useRef<number>(0);
  const jumpsLeftRef = useRef<number>(2);
  const duckingRef = useRef<boolean>(false);
  const shieldRef = useRef<boolean>(false);
  const magnetTimerRef = useRef<number>(0);
  const invulnRef = useRef<number>(0);
  const speedRef = useRef<number>(BASE_SPEED);
  const distanceScoreRef = useRef<number>(0);
  const groundScrollRef = useRef<number>(0);
  const biomeRef = useRef<BiomeId>('deserto');
  const obstaclesRef = useRef<Obstacle[]>([]);
  const pickupsRef = useRef<Pickup[]>([]);
  const nextSpawnGapRef = useRef<number>(175);
  const pickupCooldownRef = useRef<number>(2.5);
  const bossTimerRef = useRef<number>(0);
  const bossAttackCdRef = useRef<number>(1.3);
  const nextBossAtRef = useRef<number>(1000);
  const bossAttacksRef = useRef<BossAttack[]>([]);
  const dustRef = useRef<DustParticle[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const cloudsRef = useRef<Cloud[]>([
    { x: 70, y: 26, w: 30, speed: 14 },
    { x: 220, y: 42, w: 36, speed: 10 },
    { x: 370, y: 22, w: 26, speed: 17 },
  ]);
  const collisionTimeRef = useRef<number>(0);

  const [status, setStatus] = useState<RunnerStatus>('ready');
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() => readHighScore());
  const [selectedSkinId, setSelectedSkinId] = useState<string>(() => readSelectedSkin());
  const [biome, setBiome] = useState<BiomeId>('deserto');
  const [hasShield, setHasShield] = useState<boolean>(false);
  const [magnetSec, setMagnetSec] = useState<number>(0);
  const [bossActive, setBossActive] = useState<boolean>(false);

  const hiScoreRef = useRef<number>(highScore);
  const skinRef = useRef<DinoSkin>(
    DINO_SKINS.find((s) => s.id === selectedSkinId) ?? DINO_SKINS[0],
  );

  useEffect(() => {
    skinRef.current = DINO_SKINS.find((s) => s.id === selectedSkinId) ?? DINO_SKINS[0];
    writeSelectedSkin(selectedSkinId);
  }, [selectedSkinId]);

  const spawnDust = useCallback((x: number, y: number, color: string, count = 5) => {
    for (let i = 0; i < count; i++) {
      dustRef.current.push({
        x,
        y,
        vx: -45 - Math.random() * 65,
        vy: -18 - Math.random() * 44,
        life: 0.25 + Math.random() * 0.2,
        color,
      });
    }
    if (dustRef.current.length > 48) {
      dustRef.current.splice(0, dustRef.current.length - 48);
    }
  }, []);

  const addPopup = useCallback((x: number, y: number, text: string, color: string) => {
    popupsRef.current.push({ x, y, text, color, life: 1.05 });
  }, []);

  const resetAndStart = useCallback((forcedSeed?: number, forcedRaceId?: number) => {
    dinoYRef.current = GROUND_Y - DINO_STAND_H;
    dinoVyRef.current = 0;
    jumpsLeftRef.current = 2;
    duckingRef.current = false;
    shieldRef.current = false;
    magnetTimerRef.current = 0;
    invulnRef.current = 0;
    speedRef.current = BASE_SPEED;
    distanceScoreRef.current = 0;
    biomeRef.current = 'deserto';
    spawnEventIdxRef.current = 0;

    if (stationCtxRef.current.onlineActive) {
      const nextSeed = forcedSeed ?? Math.floor(Math.random() * 1_000_000_000) + 1;
      const nextRaceId = forcedRaceId ?? raceIdRef.current + 1;
      raceSeedRef.current = nextSeed;
      raceIdRef.current = nextRaceId;
      const firstEv = generateDeterministicDinoEvent(nextSeed, 0);
      spawnEventIdxRef.current = 1;
      obstaclesRef.current = [createObstacleFromKind(CANVAS_W + 40, firstEv.kind)];
      nextSpawnGapRef.current = firstEv.gapAfterPx;
      remoteRunnersRef.current.clear();

      if (stationCtxRef.current.isHost && forcedSeed === undefined) {
        const initStandings: Record<string, DinoRaceStandingEntry> = {};
        for (const s of stationCtxRef.current.seats) {
          initStandings[s.uid] = {
            uid: s.uid,
            name: s.name,
            seatIndex: s.seatIndex,
            score: 0,
            alive: true,
          };
        }
        const raceState: OnlineDinoRaceState = {
          raceId: nextRaceId,
          raceSeed: nextSeed,
          status: 'running',
          standings: initStandings,
        };
        setOnlineStandings(rankDinoRaceRunners(Object.values(initStandings)));
        stationCtxRef.current.publishHostState('playing', raceState, true);
        stationCtxRef.current.sendFastPacket('dino_start', {
          raceId: nextRaceId,
          raceSeed: nextSeed,
        });
      }
    } else {
      raceSeedRef.current = 0;
      obstaclesRef.current = [createObstacle(CANVAS_W + 40, 0)];
      nextSpawnGapRef.current = 180;
    }

    pickupsRef.current = [];
    pickupCooldownRef.current = 2.4;
    bossTimerRef.current = 0;
    bossAttackCdRef.current = 1.4;
    nextBossAtRef.current = 1000;
    bossAttacksRef.current = [];
    dustRef.current = [];
    popupsRef.current = [];
    statusRef.current = 'running';

    setScore(0);
    setBiome('deserto');
    setHasShield(false);
    setMagnetSec(0);
    setBossActive(false);
    setStatus('running');
  }, []);

  // Listen to fast P2P Dino runner telemetry + race start triggers
  useEffect(() => {
    if (!isOnline) {
      remoteRunnersRef.current.clear();
      setOnlineStandings([]);
      return;
    }
    const unsubFast = stationCtx.onFastPacket((pkt) => {
      if (pkt.kind === 'dino_start' && !stationCtxRef.current.isHost) {
        const seed = typeof pkt.payload.raceSeed === 'number' ? pkt.payload.raceSeed : 0;
        const rid = typeof pkt.payload.raceId === 'number' ? pkt.payload.raceId : 0;
        if (seed > 0 && rid > raceIdRef.current) {
          resetAndStart(seed, rid);
        }
      } else if (pkt.kind === 'dino_pose') {
        const seat = stationCtxRef.current.seats.find((s) => s.uid === pkt.senderUid);
        const seatIndex =
          typeof pkt.payload.seatIndex === 'number'
            ? pkt.payload.seatIndex
            : seat?.seatIndex ?? 1;
        remoteRunnersRef.current.set(pkt.senderUid, {
          uid: pkt.senderUid,
          name: pkt.senderName,
          seatIndex,
          y: typeof pkt.payload.y === 'number' ? pkt.payload.y : GROUND_Y - DINO_STAND_H,
          ducking: Boolean(pkt.payload.ducking),
          grounded: Boolean(pkt.payload.grounded),
          alive: Boolean(pkt.payload.alive),
          score: typeof pkt.payload.score === 'number' ? pkt.payload.score : 0,
          skinId: typeof pkt.payload.skinId === 'string' ? pkt.payload.skinId : 'classico',
          updatedAtMs: Date.now(),
        });
      }
    });

    const unsubActions = stationCtx.onClientAction((inp) => {
      if (!stationCtxRef.current.isHost) return;
      if (inp.actionKind === 'dino_restart') {
        resetAndStart();
      }
    });

    return () => {
      unsubFast();
      unsubActions();
    };
  }, [isOnline, resetAndStart, stationCtx]);

  // Firestore fallback race sync (late joiners / non-WebRTC start)
  useEffect(() => {
    if (!isOnline || stationCtx.isHost || !stationCtx.station?.stateJson) return;
    if (stationCtx.station.stateSeq <= appliedRemoteSeqRef.current) return;
    try {
      const parsed = JSON.parse(stationCtx.station.stateJson) as OnlineDinoRaceState;
      if (!parsed || typeof parsed.raceSeed !== 'number') return;
      appliedRemoteSeqRef.current = stationCtx.station.stateSeq;
      if (parsed.raceId > raceIdRef.current && parsed.status === 'running') {
        resetAndStart(parsed.raceSeed, parsed.raceId);
      }
      if (parsed.standings) {
        setOnlineStandings(rankDinoRaceRunners(Object.values(parsed.standings)));
      }
    } catch {
      // ignore malformed state
    }
  }, [
    isOnline,
    resetAndStart,
    stationCtx.isHost,
    stationCtx.station?.stateJson,
    stationCtx.station?.stateSeq,
  ]);

  const triggerJumpOrRestart = useCallback(() => {
    if (statusRef.current === 'ready') {
      resetAndStart();
      dinoVyRef.current = JUMP_PRIMARY_VY;
      jumpsLeftRef.current = 1;
      return;
    }

    if (statusRef.current === 'gameover') {
      if (performance.now() - collisionTimeRef.current >= 140) {
        resetAndStart();
      }
      return;
    }

    if (jumpsLeftRef.current > 0) {
      dinoVyRef.current = jumpsLeftRef.current === 2 ? JUMP_PRIMARY_VY : JUMP_DOUBLE_VY;
      jumpsLeftRef.current -= 1;
      spawnDust(DINO_X + 10, GROUND_Y - 2, skinRef.current.bellyColor, 6);
    }
  }, [resetAndStart, spawnDust]);

  const setDuckState = useCallback((isDown: boolean) => {
    duckingRef.current = isDown;
    if (isDown && statusRef.current === 'running') {
      const targetGroundY = GROUND_Y - DINO_STAND_H;
      if (dinoYRef.current < targetGroundY - 1) {
        dinoVyRef.current = Math.max(dinoVyRef.current, FAST_FALL_VY);
      }
    }
  }, []);

  // Capture-phase keydown + keyup so village movement is blocked
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === ' ' || key === 'arrowup' || key === 'w') {
        e.preventDefault();
        e.stopPropagation();
        triggerJumpOrRestart();
      } else if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        e.stopPropagation();
        setDuckState(true);
      } else if (key === 'r' && statusRef.current === 'gameover') {
        e.preventDefault();
        e.stopPropagation();
        resetAndStart();
      } else if (key === 'enter' && statusRef.current !== 'running') {
        e.preventDefault();
        e.stopPropagation();
        triggerJumpOrRestart();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        e.stopPropagation();
        setDuckState(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('keyup', handleKeyUp, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('keyup', handleKeyUp, { capture: true });
    };
  }, [resetAndStart, setDuckState, triggerJumpOrRestart]);

  // Main animation loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;
    let netSyncAccum = 0;

    const recordGameOver = () => {
      statusRef.current = 'gameover';
      collisionTimeRef.current = performance.now();
      const finalScore = Math.floor(distanceScoreRef.current);
      setScore(finalScore);
      setMagnetSec(0);
      setBossActive(false);
      if (finalScore > hiScoreRef.current) {
        hiScoreRef.current = finalScore;
        setHighScore(finalScore);
        writeHighScore(finalScore);
      }
      setStatus('gameover');
    };

    const renderScene = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = false;
      const curBiome = biomeRef.current;

      // Stepped pixel sky bands per biome
      const skyBands =
        curBiome === 'floresta_neon'
          ? ['#061a14', '#0b2b20', '#113a2a']
          : curBiome === 'espaco'
            ? ['#0c0a1d', '#171436', '#251e4f']
            : ['#1c1410', '#2a1c14', '#3d2518'];
      const bandH = Math.ceil(GROUND_Y / skyBands.length);
      for (let i = 0; i < skyBands.length; i++) {
        ctx.fillStyle = skyBands[i];
        ctx.fillRect(0, i * bandH, CANVAS_W, bandH + 1);
      }

      // Celestial / Biome Backdrop
      if (curBiome === 'espaco') {
        // Twinkling stars & ringed pixel planet
        ctx.fillStyle = '#e0e7ff';
        for (let i = 0; i < 18; i++) {
          const sx = (i * 53 + 17) % (CANVAS_W - 12);
          const sy = (i * 31 + 11) % (GROUND_Y - 36);
          if ((Math.floor(nowMs / 300) + i) % 3 !== 0) {
            ctx.fillRect(sx, sy, 2, 2);
          }
        }
        ctx.fillStyle = '#4c1d95';
        ctx.fillRect(116, 26, 24, 24);
        ctx.fillStyle = '#7c3aed';
        ctx.fillRect(120, 30, 14, 14);
        ctx.fillStyle = '#c4b5fd';
        ctx.fillRect(106, 36, 44, 4);
      } else if (curBiome === 'floresta_neon') {
        ctx.fillStyle = '#34d399';
        ctx.fillRect(420, 18, 14, 14);
        ctx.fillStyle = '#061a14';
        ctx.fillRect(424, 18, 9, 9);
        const scrollM = Math.floor(groundScrollRef.current * 0.25) % 96;
        for (let mx = -scrollM; mx < CANVAS_W + 96; mx += 96) {
          ctx.fillStyle = '#064e3b';
          ctx.fillRect(mx + 14, GROUND_Y - 34, 26, 34);
          ctx.fillRect(mx + 20, GROUND_Y - 48, 14, 14);
          ctx.fillStyle = '#10b981';
          ctx.fillRect(mx + 26, GROUND_Y - 52, 2, 52);
        }
      } else {
        // Desert crescent moon + pixel mesas
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(418, 18, 12, 12);
        ctx.fillStyle = skyBands[0];
        ctx.fillRect(422, 18, 8, 8);
        const scrollM = Math.floor(groundScrollRef.current * 0.2) % 120;
        for (let mx = -scrollM; mx < CANVAS_W + 120; mx += 120) {
          ctx.fillStyle = '#4a2c18';
          ctx.fillRect(mx + 12, GROUND_Y - 22, 68, 22);
          ctx.fillRect(mx + 24, GROUND_Y - 34, 40, 12);
        }
      }

      // Pixel clouds
      ctx.fillStyle =
        curBiome === 'espaco'
          ? 'rgba(196, 181, 253, 0.16)'
          : curBiome === 'floresta_neon'
            ? 'rgba(52, 211, 153, 0.16)'
            : 'rgba(253, 230, 138, 0.18)';
      for (const cloud of cloudsRef.current) {
        const cx = Math.round(cloud.x);
        ctx.fillRect(cx + 4, cloud.y, cloud.w - 8, 5);
        ctx.fillRect(cx, cloud.y + 3, cloud.w, 4);
      }

      // Ground earth per biome
      ctx.fillStyle =
        curBiome === 'espaco'
          ? '#1e1b4b'
          : curBiome === 'floresta_neon'
            ? '#052e16'
            : '#291e17';
      ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

      ctx.fillStyle =
        curBiome === 'espaco'
          ? '#8b5cf6'
          : curBiome === 'floresta_neon'
            ? '#4ade80'
            : '#d97706';
      ctx.fillRect(0, GROUND_Y, CANVAS_W, 2);

      const scroll = Math.floor(groundScrollRef.current);
      for (let i = 0; i < 20; i++) {
        const gx = ((i * 28 - scroll) % CANVAS_W + CANVAS_W) % CANVAS_W;
        ctx.fillStyle =
          curBiome === 'espaco'
            ? '#6366f1'
            : curBiome === 'floresta_neon'
              ? '#22c55e'
              : '#78350f';
        ctx.fillRect(gx, GROUND_Y + 6 + (i % 4) * 5, 6, 2);
      }

      // Pickups
      for (const pk of pickupsRef.current) {
        drawPickup(ctx, pk, nowMs);
      }

      // Obstacles
      for (const obs of obstaclesRef.current) {
        drawObstacle(ctx, obs, curBiome);
      }

      // MECHA-REX Boss & Telegraphed Lane Beams
      if (bossTimerRef.current > 0) {
        const bx = CANVAS_W - 56;
        const by = Math.round(72 + Math.sin(nowMs * 0.006) * 7);
        const flameLen = Math.floor(nowMs / 80) % 2 === 0 ? 10 : 16;

        // Thruster flame
        ctx.fillStyle = '#f97316';
        ctx.fillRect(bx + 14, by + 4, flameLen, 8);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx + 14, by + 6, flameLen - 4, 4);

        // Mecha-Rex head
        ctx.fillStyle = '#090705';
        ctx.fillRect(bx - 22, by - 16, 38, 22);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(bx - 20, by - 14, 34, 18);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(bx - 20, by - 14, 34, 4);
        // Crimson visor
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(bx - 16, by - 9, 14, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(bx - 13, by - 8, 6, 2);
        // Mechanical jaw teeth
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx - 18, by + 4, 28, 7);
        ctx.fillStyle = '#fef3c7';
        for (let tx = -15; tx <= 3; tx += 6) {
          ctx.fillRect(bx + tx, by + 4, 3, 4);
        }

        ctx.font = 'bold 9px "Silkscreen", monospace';
        ctx.fillStyle = '#fda4af';
        ctx.textAlign = 'center';
        ctx.fillText('MECHA-REX', bx - 4, by + 22);
      }

      for (const ba of bossAttacksRef.current) {
        const laneY = ba.lane === 'high' ? GROUND_Y - 36 : GROUND_Y - 18;
        if (ba.telegraph > 0) {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
          ctx.fillRect(0, laneY, CANVAS_W, 16);
          ctx.fillStyle = '#fb7185';
          for (let dx = 0; dx < CANVAS_W; dx += 16) {
            ctx.fillRect(dx, laneY, 8, 2);
            ctx.fillRect(dx, laneY + 14, 8, 2);
          }
          ctx.font = 'bold 9px "Silkscreen", monospace';
          ctx.fillStyle = '#fef3c7';
          ctx.textAlign = 'left';
          ctx.fillText(
            ba.lane === 'high' ? 'ABAIXE! (S / ↓)' : 'PULE! (↑)',
            12,
            laneY + 11,
          );
        } else {
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(0, laneY + 1, CANVAS_W, 14);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(0, laneY + 5, CANVAS_W, 6);
        }
      }

      // Dino
      const isDuck = duckingRef.current && jumpsLeftRef.current === 2;
      const dinoH = isDuck ? DINO_DUCK_H : DINO_STAND_H;
      const grounded = dinoYRef.current >= GROUND_Y - dinoH - 0.5;
      const stepPhase = Math.floor(groundScrollRef.current / 18);

      // Remote online racers rendered side-by-side on the same track with translucent nameplates
      if (stationCtxRef.current.onlineActive) {
        const nowCheck = Date.now();
        remoteRunnersRef.current.forEach((runner) => {
          if (nowCheck - runner.updatedAtMs > 12_000) return;
          const rx = DINO_X + ((runner.seatIndex % 4) + 1) * 14;
          const rSkin = DINO_SKINS.find((s) => s.id === runner.skinId) ?? DINO_SKINS[0];
          const seatColor =
            PLAYER_SEAT_PALETTE[runner.seatIndex] ?? PLAYER_SEAT_PALETTE[1];
          ctx.save();
          ctx.globalAlpha = runner.alive ? 0.68 : 0.28;
          drawPixelDino(
            ctx,
            rx,
            runner.y,
            runner.ducking,
            runner.grounded,
            stepPhase,
            !runner.alive,
            { ...rSkin, bodyColor: seatColor },
            false,
            false,
            nowMs,
          );
          ctx.globalAlpha = 0.92;
          ctx.font = 'bold 8px "Silkscreen", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#090705';
          ctx.fillText(runner.name.slice(0, 7).toUpperCase(), rx + 11, Math.max(12, runner.y - 4));
          ctx.fillStyle = seatColor;
          ctx.fillText(runner.name.slice(0, 7).toUpperCase(), rx + 10, Math.max(11, runner.y - 5));
          ctx.restore();
        });
      }

      // Local Dino
      ctx.save();
      if (invulnRef.current > 0 && Math.floor(nowMs / 65) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }
      drawPixelDino(
        ctx,
        DINO_X,
        dinoYRef.current,
        isDuck,
        grounded,
        stepPhase,
        statusRef.current === 'gameover',
        skinRef.current,
        shieldRef.current,
        magnetTimerRef.current > 0,
        nowMs,
      );
      ctx.restore();

      // Dust particles
      for (const p of dustRef.current) {
        // Remote online racers rendered side-by-side on the same track with translucent nameplates
      if (stationCtxRef.current.onlineActive) {
        const nowCheck = Date.now();
        remoteRunnersRef.current.forEach((runner) => {
          if (nowCheck - runner.updatedAtMs > 12_000) return;
          const rx = DINO_X + ((runner.seatIndex % 4) + 1) * 14;
          const rSkin = DINO_SKINS.find((s) => s.id === runner.skinId) ?? DINO_SKINS[0];
          const seatColor =
            PLAYER_SEAT_PALETTE[runner.seatIndex] ?? PLAYER_SEAT_PALETTE[1];
          ctx.save();
          ctx.globalAlpha = runner.alive ? 0.68 : 0.28;
          drawPixelDino(
            ctx,
            rx,
            runner.y,
            runner.ducking,
            runner.grounded,
            stepPhase,
            !runner.alive,
            { ...rSkin, bodyColor: seatColor },
            false,
            false,
            nowMs,
          );
          ctx.globalAlpha = 0.92;
          ctx.font = 'bold 8px "Silkscreen", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#090705';
          ctx.fillText(runner.name.slice(0, 7).toUpperCase(), rx + 11, Math.max(12, runner.y - 4));
          ctx.fillStyle = seatColor;
          ctx.fillText(runner.name.slice(0, 7).toUpperCase(), rx + 10, Math.max(11, runner.y - 5));
          ctx.restore();
        });
      }

      // Local Dino
      ctx.save();
        ctx.globalAlpha = Math.max(0, p.life * 2.5);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
        ctx.restore();
      }

      // Floating popups
      ctx.font = 'bold 10px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      for (const pp of popupsRef.current) {
        // Remote online racers rendered side-by-side on the same track with translucent nameplates
      if (stationCtxRef.current.onlineActive) {
        const nowCheck = Date.now();
        remoteRunnersRef.current.forEach((runner) => {
          if (nowCheck - runner.updatedAtMs > 12_000) return;
          const rx = DINO_X + ((runner.seatIndex % 4) + 1) * 14;
          const rSkin = DINO_SKINS.find((s) => s.id === runner.skinId) ?? DINO_SKINS[0];
          const seatColor =
            PLAYER_SEAT_PALETTE[runner.seatIndex] ?? PLAYER_SEAT_PALETTE[1];
          ctx.save();
          ctx.globalAlpha = runner.alive ? 0.68 : 0.28;
          drawPixelDino(
            ctx,
            rx,
            runner.y,
            runner.ducking,
            runner.grounded,
            stepPhase,
            !runner.alive,
            { ...rSkin, bodyColor: seatColor },
            false,
            false,
            nowMs,
          );
          ctx.globalAlpha = 0.92;
          ctx.font = 'bold 8px "Silkscreen", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#090705';
          ctx.fillText(runner.name.slice(0, 7).toUpperCase(), rx + 11, Math.max(12, runner.y - 4));
          ctx.fillStyle = seatColor;
          ctx.fillText(runner.name.slice(0, 7).toUpperCase(), rx + 10, Math.max(11, runner.y - 5));
          ctx.restore();
        });
      }

      // Local Dino
      ctx.save();
        ctx.globalAlpha = Math.min(1, pp.life * 1.4);
        ctx.fillStyle = '#090705';
        ctx.fillText(pp.text, Math.round(pp.x) + 1, Math.round(pp.y) + 1);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, Math.round(pp.x), Math.round(pp.y));
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (statusRef.current === 'running') {
        speedRef.current = Math.min(MAX_SPEED, speedRef.current + dt * 6.5);
        const movePx = speedRef.current * dt;
        groundScrollRef.current += movePx;
        distanceScoreRef.current += dt * 18;

        // Dynamic Biome every 400 pts
        const cycle = distanceScoreRef.current % 1200;
        const nextBiome: BiomeId =
          cycle < 400 ? 'deserto' : cycle < 800 ? 'floresta_neon' : 'espaco';
        if (nextBiome !== biomeRef.current) {
          biomeRef.current = nextBiome;
          setBiome(nextBiome);
          addPopup(
            CANVAS_W / 2,
            52,
            `BIOMA: ${BIOME_META[nextBiome].label.toUpperCase()}`,
            nextBiome === 'espaco'
              ? '#c4b5fd'
              : nextBiome === 'floresta_neon'
                ? '#4ade80'
                : '#fbbf24',
          );
        }

        // Boss Event every 1000 pts (MECHA-REX)
        if (distanceScoreRef.current >= nextBossAtRef.current && bossTimerRef.current <= 0) {
          bossTimerRef.current = 10.5;
          bossAttackCdRef.current = 1.1;
          nextBossAtRef.current += 1000;
          setBossActive(true);
          addPopup(CANVAS_W / 2, 68, 'CHEFE: MECHA-REX!', '#fb7185');
        }

        if (bossTimerRef.current > 0) {
          bossTimerRef.current -= dt;
          bossAttackCdRef.current -= dt;
          if (bossAttackCdRef.current <= 0) {
            bossAttackCdRef.current = 2.05;
            bossAttacksRef.current.push({
              lane: Math.random() < 0.5 ? 'high' : 'low',
              telegraph: 0.85,
              active: 0.45,
            });
          }
          if (bossTimerRef.current <= 0) {
            bossTimerRef.current = 0;
            setBossActive(false);
            distanceScoreRef.current += 250;
            addPopup(CANVAS_W / 2, 62, 'MECHA-REX DERROTADO! +250', '#fde047');
          }
        }

        if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
        if (magnetTimerRef.current > 0) {
          magnetTimerRef.current = Math.max(0, magnetTimerRef.current - dt);
        }

        // Clouds
        for (const cloud of cloudsRef.current) {
          cloud.x -= cloud.speed * dt;
          if (cloud.x + cloud.w < 0) {
            cloud.x = CANVAS_W + 16;
          }
        }

        // Dino physics (low-gravity in Space biome!)
        const isGrounded = jumpsLeftRef.current === 2;
        const dinoH = duckingRef.current && isGrounded ? DINO_DUCK_H : DINO_STAND_H;
        const dinoW = duckingRef.current && isGrounded ? DINO_DUCK_W : DINO_STAND_W;
        const gravity = biomeRef.current === 'espaco' ? GRAVITY_SPACE : GRAVITY_NORMAL;

        dinoVyRef.current += gravity * dt;
        dinoYRef.current += dinoVyRef.current * dt;
        if (dinoYRef.current >= GROUND_Y - dinoH) {
          dinoYRef.current = GROUND_Y - dinoH;
          dinoVyRef.current = 0;
          jumpsLeftRef.current = 2;
        }

        // Obstacles move & spawn (pause spawning during active Mecha-Rex boss event)
        const nextObstacles: Obstacle[] = [];
        for (const obs of obstaclesRef.current) {
          obs.x -= movePx;
          obs.wingPhase += dt * 11;
          if (obs.x + obs.width > -12) {
            nextObstacles.push(obs);
          }
        }
        obstaclesRef.current = nextObstacles;

        if (bossTimerRef.current <= 0) {
          const lastObs = nextObstacles[nextObstacles.length - 1];
          if (!lastObs || CANVAS_W - (lastObs.x + lastObs.width) >= nextSpawnGapRef.current) {
            if (stationCtxRef.current.onlineActive && raceSeedRef.current > 0) {
              const ev = generateDeterministicDinoEvent(
                raceSeedRef.current,
                spawnEventIdxRef.current,
              );
              spawnEventIdxRef.current += 1;
              obstaclesRef.current.push(createObstacleFromKind(CANVAS_W + 16, ev.kind));
              nextSpawnGapRef.current = ev.gapAfterPx;
              if (ev.pickupKind !== 'none') {
                pickupsRef.current.push({
                  x: CANVAS_W + 24,
                  y: GROUND_Y - ev.pickupYOffset,
                  kind: ev.pickupKind,
                });
              }
            } else {
              obstaclesRef.current.push(createObstacle(CANVAS_W + 16, distanceScoreRef.current));
              const minGap = 110 + (speedRef.current - BASE_SPEED) * 0.34;
              nextSpawnGapRef.current = minGap + Math.random() * 105;
            }
          }
        }

        // Pickups spawn (solo uses random cooldown; online uses deterministic event stream above)
        if (!stationCtxRef.current.onlineActive) {
          pickupCooldownRef.current -= dt;
          if (pickupCooldownRef.current <= 0) {
            pickupCooldownRef.current = 3.0 + Math.random() * 2.4;
            const roll = Math.random();
            let kind: PickupKind = 'star';
            if (!shieldRef.current && roll < 0.22) kind = 'shield';
            else if (magnetTimerRef.current <= 0 && roll >= 0.22 && roll < 0.44) kind = 'magnet';
            pickupsRef.current.push({
              x: CANVAS_W + 24,
              y: GROUND_Y - 26 - Math.random() * 44,
              kind,
            });
          }
        }

        // Collision checks
        const dinoBox = {
          x: DINO_X + 4,
          y: dinoYRef.current + 3,
          w: dinoW - 8,
          h: dinoH - 5,
        };

        for (const obs of obstaclesRef.current) {
          const obsBox = {
            x: obs.x + 2,
            y: obs.y + 2,
            w: obs.width - 4,
            h: obs.height - 4,
          };

          const overlapped =
            dinoBox.x < obsBox.x + obsBox.w &&
            dinoBox.x + dinoBox.w > obsBox.x &&
            dinoBox.y < obsBox.y + obsBox.h &&
            dinoBox.y + dinoBox.h > obsBox.y;

          if (overlapped && invulnRef.current <= 0) {
            if (shieldRef.current) {
              shieldRef.current = false;
              invulnRef.current = 0.9;
              setHasShield(false);
              spawnDust(obs.x, obs.y + 6, '#38bdf8', 12);
              addPopup(DINO_X + 12, dinoYRef.current - 6, 'ESCUDO!', '#38bdf8');
              obs.x = -200;
            } else {
              recordGameOver();
              break;
            }
          }
        }

        // Boss attacks collision
        for (const ba of bossAttacksRef.current) {
          if (ba.telegraph > 0) {
            ba.telegraph -= dt;
          } else {
            ba.active -= dt;
            const laneY = ba.lane === 'high' ? GROUND_Y - 36 : GROUND_Y - 18;
            const laneH = 16;
            const hitBoss =
              invulnRef.current <= 0 &&
              dinoBox.y < laneY + laneH &&
              dinoBox.y + dinoBox.h > laneY;
            if (hitBoss) {
              if (shieldRef.current) {
                shieldRef.current = false;
                invulnRef.current = 0.9;
                setHasShield(false);
                addPopup(DINO_X + 12, dinoYRef.current - 6, 'ESCUDO!', '#38bdf8');
              } else {
                recordGameOver();
                break;
              }
            }
          }
        }
        bossAttacksRef.current = bossAttacksRef.current.filter((ba) => ba.active > 0);

        // Pickups update + magnet attraction
        const dinoCx = DINO_X + dinoW / 2;
        const dinoCy = dinoYRef.current + dinoH / 2;
        const keptPickups: Pickup[] = [];
        for (const pk of pickupsRef.current) {
          if (magnetTimerRef.current > 0 && pk.kind === 'star') {
            const dx = dinoCx - pk.x;
            const dy = dinoCy - pk.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 190 && dist > 1) {
              pk.x += (dx / dist) * 320 * dt;
              pk.y += (dy / dist) * 320 * dt;
            } else {
              pk.x -= movePx;
            }
          } else {
            pk.x -= movePx;
          }

          if (Math.hypot(pk.x - dinoCx, pk.y - dinoCy) < 20) {
            if (pk.kind === 'shield') {
              shieldRef.current = true;
              setHasShield(true);
              spawnDust(pk.x, pk.y, '#38bdf8', 10);
              addPopup(pk.x, pk.y - 6, 'ESCUDO!', '#38bdf8');
            } else if (pk.kind === 'magnet') {
              magnetTimerRef.current = 8.0;
              setMagnetSec(8);
              spawnDust(pk.x, pk.y, '#f472b6', 10);
              addPopup(pk.x, pk.y - 6, 'ÍMÃ 8s!', '#f472b6');
            } else {
              const bonus = magnetTimerRef.current > 0 ? 75 : 50;
              distanceScoreRef.current += bonus;
              spawnDust(pk.x, pk.y, '#fde047', 8);
              addPopup(pk.x, pk.y - 6, `+${bonus} ★`, '#fde047');
            }
            continue;
          }
          if (pk.x > -24) keptPickups.push(pk);
        }
        pickupsRef.current = keptPickups;

        // Stream local runner pose at ~20 Hz over P2P + update live 2-4p standings
        if (stationCtxRef.current.onlineActive) {
          netSyncAccum += dt;
          if (netSyncAccum >= 0.055) {
            netSyncAccum = 0;
            const curScore = Math.floor(distanceScoreRef.current);
            const isDuckNow = duckingRef.current && jumpsLeftRef.current === 2;
            const curH = isDuckNow ? DINO_DUCK_H : DINO_STAND_H;
            const isGroundedNow = dinoYRef.current >= GROUND_Y - curH - 0.5;
            stationCtxRef.current.sendFastPacket('dino_pose', {
              seatIndex: Math.max(0, stationCtxRef.current.mySeatIndex),
              y: Math.round(dinoYRef.current),
              ducking: isDuckNow,
              grounded: isGroundedNow,
              alive: statusRef.current === 'running',
              score: curScore,
              skinId: skinRef.current.id,
            });

            const entries: DinoRaceStandingEntry[] = [
              {
                uid: stationCtxRef.current.myUid,
                name: stationCtxRef.current.myDisplayName,
                seatIndex: Math.max(0, stationCtxRef.current.mySeatIndex),
                score: curScore,
                alive: statusRef.current === 'running',
              },
            ];
            remoteRunnersRef.current.forEach((r) => {
              entries.push({
                uid: r.uid,
                name: r.name,
                seatIndex: r.seatIndex,
                score: r.score,
                alive: r.alive,
              });
            });
            setOnlineStandings(rankDinoRaceRunners(entries));
          }
        }

        // Sync score & HUD timers
        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.08) {
          uiSyncAccum = 0;
          const curScore = Math.floor(distanceScoreRef.current);
          setScore(curScore);
          setMagnetSec(Math.ceil(magnetTimerRef.current));
          if (curScore > hiScoreRef.current) {
            hiScoreRef.current = curScore;
            setHighScore(curScore);
            writeHighScore(curScore);
          }
        }
      }

      // Dust & popups decay
      dustRef.current = dustRef.current.filter((p) => {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        return p.life > 0;
      });
      popupsRef.current = popupsRef.current.filter((pp) => {
        pp.life -= dt;
        pp.y -= 26 * dt;
        return pp.life > 0;
      });

      renderScene(now);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [addPopup, spawnDust]);

  const biomeMeta = BIOME_META[biome];
  const bestForUnlock = Math.max(highScore, score);

  return (
    <div className="quime-pixel-root w-full max-w-[500px] mx-auto flex flex-col gap-2.5 select-none text-amber-50">
      {/* Arcade Header HUD */}
      <div className="quime-pixel-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-block w-2.5 h-2.5 bg-emerald-400 border border-[#090705] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-100 truncate">
              Jurassir · Dino Run
            </h3>
            <p className="quime-pixel-text text-sm leading-none text-amber-200/75 truncate">
              Espaço / ↑: Pulo Duplo · S / ↓: Abaixar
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

          <AccessibleTooltip content="Reiniciar Jurassir Dino Run" side="bottom">
            <button
              type="button"
              onClick={() => {
                if (isOnline && !stationCtx.isHost) {
                  stationCtx.sendClientAction('dino_restart', {});
                  return;
                }
                resetAndStart();
              }}
              aria-label="Reiniciar Jurassir Dino Run"
              className="quime-pixel-btn w-8 h-8 inline-flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Online 2-4p Race Live Standings */}
      {isOnline && onlineStandings.length > 0 && (
        <div className="quime-pixel-panel-dark px-2.5 py-1.5 flex flex-col gap-1">
          <span className="text-[9px] font-bold uppercase text-emerald-300">
            Corrida Simultânea 2–4P · Mesmos obstáculos
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {onlineStandings.map((r, idx) => (
              <div
                key={r.uid}
                className={`px-2 py-1 border text-[10px] font-bold flex items-center justify-between gap-1 ${
                  r.alive
                    ? 'bg-[#120d0a] border-[#3c2d21] text-amber-100'
                    : 'bg-[#1a0f0f] border-rose-900/60 text-amber-200/60'
                }`}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                <span className="inline-flex items-center gap-1 min-w-0">
                  <span
                    className="w-2 h-2 border border-[#090705] shrink-0"
                    style={{
                      backgroundColor:
                        PLAYER_SEAT_PALETTE[r.seatIndex] ?? PLAYER_SEAT_PALETTE[0],
                    }}
                  />
                  <span className="truncate">
                    #{idx + 1} {r.name}
                  </span>
                </span>
                <span className="text-emerald-300 shrink-0">{r.score}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Biome / Boss / Powerup Strip */}
      <div className="quime-pixel-panel-dark px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`px-1.5 py-0.5 border font-bold uppercase ${biomeMeta.badgeClass}`}>
            {biomeMeta.label}
          </span>
          {bossActive && (
            <span className="px-1.5 py-0.5 bg-rose-500/25 border border-rose-400 text-rose-200 font-bold uppercase inline-flex items-center gap-1">
              <Flame className="w-3 h-3" strokeWidth={2} />
              <span>MECHA-REX</span>
            </span>
          )}
          {hasShield && (
            <span className="px-1.5 py-0.5 bg-sky-500/20 border border-sky-400 text-sky-200 font-bold uppercase inline-flex items-center gap-1">
              <Shield className="w-3 h-3" strokeWidth={2} />
              <span>ESCUDO</span>
            </span>
          )}
          {magnetSec > 0 && (
            <span className="px-1.5 py-0.5 bg-fuchsia-500/20 border border-fuchsia-400 text-fuchsia-200 font-bold uppercase inline-flex items-center gap-1">
              <Magnet className="w-3 h-3" strokeWidth={2} />
              <span>ÍMÃ {magnetSec}s</span>
            </span>
          )}
        </div>
        <span className="quime-pixel-text text-sm leading-none text-amber-200/75">
          {biomeMeta.hint}
        </span>
      </div>

      {/* Pixel Canvas */}
      <div
        onPointerDown={(e) => {
          e.preventDefault();
          triggerJumpOrRestart();
        }}
        className="relative quime-pixel-panel-dark p-1 overflow-hidden cursor-pointer touch-manipulation"
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          style={{ imageRendering: 'pixelated' }}
          className="block w-full aspect-[5/2] bg-[#1c1410]"
        />

        {status !== 'running' && (
          <div className="absolute inset-0 bg-[#0d0907]/80 flex flex-col items-center justify-center p-3 text-center">
            <div className="quime-pixel-panel p-3.5 max-w-[320px] w-full flex flex-col items-center gap-2">
              {status === 'gameover' ? (
                <>
                  <p className="text-sm font-bold uppercase text-rose-400">
                    Jurassir tropeçou!
                  </p>
                  <p className="quime-pixel-text text-lg text-amber-100 tabular-nums">
                    Pontuação: <strong className="text-emerald-400">{score}</strong>
                  </p>
                  <span className="quime-pixel-btn-active px-3.5 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Toque ou Espaço para correr</span>
                  </span>
                </>
              ) : (
                <>
                  <p className="text-xs font-bold uppercase text-amber-300">
                    Biomas, Chefes e Pulo Duplo!
                  </p>
                  <p className="quime-pixel-text text-base leading-tight text-amber-100/85">
                    Estrelas (+50), Escudo, Ímã, Pterodáctilos e Mecha-Rex a cada 1000 pts.
                  </p>
                  <span className="quime-pixel-btn-active px-3.5 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5">
                    <Play className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Toque ou aperte Espaço</span>
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Duck & Jump Bar */}
      <div className="quime-pixel-panel px-3 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            setDuckState(true);
          }}
          onPointerUp={() => setDuckState(false)}
          onPointerLeave={() => setDuckState(false)}
          onPointerCancel={() => setDuckState(false)}
          aria-label="Abaixar ou cair rápido"
          className="quime-pixel-btn px-3.5 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
        >
          <ArrowDown className="w-4 h-4" strokeWidth={2} />
          <span>Abaixar</span>
        </button>

        <span className="quime-pixel-text text-sm text-amber-200/75 hidden sm:inline">
          Desbloqueie skins batendo recordes
        </span>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            triggerJumpOrRestart();
          }}
          aria-label="Pular duplo ou reiniciar corrida"
          className="quime-pixel-btn-active px-4 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
        >
          <ArrowUp className="w-4 h-4" strokeWidth={2} />
          <span>{status === 'gameover' ? 'Recomeçar' : 'Pular (x2)'}</span>
        </button>
      </div>

      {/* Unlockable Skin Selector */}
      <div className="quime-pixel-panel px-3 py-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200 mb-2 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-300" strokeWidth={2} />
          <span>Paleta / Skin do Dino</span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {DINO_SKINS.map((skin) => {
            const unlocked = bestForUnlock >= skin.unlockScore;
            const active = selectedSkinId === skin.id;
            return (
              <button
                key={skin.id}
                type="button"
                disabled={!unlocked}
                onClick={() => setSelectedSkinId(skin.id)}
                className={`p-1.5 text-left flex flex-col gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active ? 'quime-pixel-btn-active' : 'quime-pixel-btn'
                }`}
              >
                <div className="flex items-center gap-1">
                  <span
                    className="w-3.5 h-3.5 border border-[#090705]"
                    style={{ backgroundColor: skin.bodyColor }}
                  />
                  <span
                    className="w-2.5 h-2.5 border border-[#090705]"
                    style={{ backgroundColor: skin.accentColor }}
                  />
                </div>
                <span className="text-[9px] font-bold leading-tight truncate w-full">
                  {skin.name}
                </span>
                <span className="quime-pixel-text text-xs leading-none opacity-85">
                  {unlocked ? (active ? 'Em uso' : 'Livre') : `${skin.unlockScore} pts`}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
