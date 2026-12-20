import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Droplets,
  Pause,
  Play,
  RotateCcw,
  Star,
  Trophy,
  Users,
  User,
  Volume2,
  VolumeX,
  ChevronRight,
  Shuffle,
  Swords,
  LogOut,
} from 'lucide-react';
import type { QuimeAvatarConfig } from '../../../../core/types/vault';
import { AccessibleTooltip } from '../../../../shared/ui';
import {
  DEFAULT_QUIME_AVATAR,
  drawQuimePixelTempleHero,
} from './quimePixelSprites';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  coloredOutlineFor,
  hashCoordInt,
  hexWithAlpha,
  hueShiftShade,
  pxDashedLine,
  pxOutlineRect,
  pxPixelCircle,
  pxRect,
  pxShadowOval,
  pxStepHalo,
  setupCrispContext,
} from '../../quime/quimePixelSystem';
import { PixelBadge, PixelButton, PixelPanel } from '../../quime/QuimePixelUi';
import {
  ALL_FIRE_WATER_LEVELS,
  calculateFireWaterStars,
  createFireWaterState,
  createFireWaterStateFromDef,
  FW_HEIGHT,
  FW_WIDTH,
  generateRandomFireWaterLevel,
  stepFireWaterState,
  type DualHeroInput,
  type FireWaterLevelDef,
  type FireWaterState,
  type HeroEntity,
  type SlimeEnemy,
} from '../../../../shared/utils/fireWaterLogic';
import { isCasualAudioMuted, setCasualAudioMuted } from '../../../../shared/utils/casualAudio';

const STARS_STORAGE_KEY = 'odira_fire_water_stars_v1';

function loadBestStars(): Record<number, number> {
  try {
    const raw = localStorage.getItem(STARS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    const out: Record<number, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const id = Number(k);
      if (Number.isFinite(id) && typeof v === 'number') out[id] = Math.min(3, Math.max(0, v));
    }
    return out;
  } catch {
    return {};
  }
}

export interface FireWaterGuestOption {
  id: string;
  name: string;
  avatar: QuimeAvatarConfig;
}

const DEFAULT_GUEST_ID = '__guest_elemental__';
const DEFAULT_GUEST_AVATAR: QuimeAvatarConfig = {
  trainerName: 'Guest Elemental',
  skinTone: '#BAE6FD',
  hairStyle: 'bob',
  hairColor: '#0284C7',
  shirtColor: '#0EA5E9',
  pantsColor: '#1E3A8A',
  accentColor: '#38BDF8',
};

interface FireWaterGameProps {
  levelsCleared: number;
  onRecordLevelCleared: (highestClearedCount: number) => void;
  onExit?: () => void;
  playerAvatar?: QuimeAvatarConfig;
  guestOptions?: FireWaterGuestOption[];
}

type UiPhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

interface TemplePalette {
  bgTop: string;
  bgMid: string;
  bgBot: string;
  stoneTop: string;
  stoneMid: string;
  stoneBot: string;
  accent: string;
  torchGlow: string;
}

const TEMPLE_PALETTES: TemplePalette[] = [
  // 1: Salão do Despertar (Arenito e Brasa)
  {
    bgTop: QUIME_PALETTE.night[0],
    bgMid: '#241B29',
    bgBot: QUIME_PALETTE.dirt[0],
    stoneTop: QUIME_PALETTE.dirt[3],
    stoneMid: QUIME_PALETTE.dirt[1],
    stoneBot: QUIME_PALETTE.inkUmber,
    accent: QUIME_PALETTE.uiGold,
    torchGlow: QUIME_PALETTE.fire[3],
  },
  // 2: Elevadores do Templo (Santuário Cobalto)
  {
    bgTop: QUIME_PALETTE.night[0],
    bgMid: QUIME_PALETTE.water[0],
    bgBot: QUIME_PALETTE.stone[0],
    stoneTop: QUIME_PALETTE.stone[3],
    stoneMid: QUIME_PALETTE.stone[1],
    stoneBot: QUIME_PALETTE.stone[0],
    accent: QUIME_PALETTE.water[3],
    torchGlow: QUIME_PALETTE.water[3],
  },
  // 3: Câmara das Caixas (Obsidiana Crepuscular)
  {
    bgTop: QUIME_PALETTE.night[0],
    bgMid: QUIME_PALETTE.night[1],
    bgBot: QUIME_PALETTE.inkDeep,
    stoneTop: QUIME_PALETTE.night[4],
    stoneMid: QUIME_PALETTE.night[2],
    stoneBot: QUIME_PALETTE.night[1],
    accent: QUIME_PALETTE.uiViolet,
    torchGlow: QUIME_PALETTE.uiViolet,
  },
  // 4: Torre Gêmea (Solar-Lunar)
  {
    bgTop: QUIME_PALETTE.night[0],
    bgMid: QUIME_PALETTE.inkNight,
    bgBot: QUIME_PALETTE.stone[0],
    stoneTop: QUIME_PALETTE.stone[3],
    stoneMid: QUIME_PALETTE.stone[2],
    stoneBot: QUIME_PALETTE.stone[0],
    accent: QUIME_PALETTE.fire[3],
    torchGlow: QUIME_PALETTE.fire[3],
  },
  // 5: Santuário Final (Carmesim e Ouro)
  {
    bgTop: QUIME_PALETTE.inkDeep,
    bgMid: QUIME_PALETTE.inkWine,
    bgBot: QUIME_PALETTE.fire[0],
    stoneTop: QUIME_PALETTE.dirt[3],
    stoneMid: QUIME_PALETTE.inkWine,
    stoneBot: QUIME_PALETTE.inkDeep,
    accent: QUIME_PALETTE.uiGold,
    torchGlow: QUIME_PALETTE.fire[2],
  },
];

class FireWaterSfxEngine {
  private ctx: AudioContext | null = null;
  private activeNodes = new Set<AudioScheduledSourceNode>();
  private muted = isCasualAudioMuted();

  setMuted(m: boolean) {
    this.muted = m;
    setCasualAudioMuted(m);
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType = 'triangle',
    peak = 0.1,
    delay = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, f0), now);
      if (f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.015, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      this.activeNodes.add(osc);
      osc.onended = () => {
        this.activeNodes.delete(osc);
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // ignore autoplay errors
    }
  }

  private noise(dur: number, peak = 0.07, filterHz = 1100, filterType: BiquadFilterType = 'bandpass') {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = filterHz;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(peak, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      this.activeNodes.add(src);
      src.onended = () => {
        this.activeNodes.delete(src);
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
      src.start(now);
    } catch {
      // ignore
    }
  }

  click() {
    this.tone(520, 380, 0.05, 'triangle', 0.07);
  }
  jump() {
    this.tone(250, 560, 0.12, 'sine', 0.09);
  }
  land() {
    this.tone(140, 75, 0.05, 'triangle', 0.05);
  }
  swap() {
    this.tone(440, 660, 0.07, 'sine', 0.08, 0);
    this.tone(660, 880, 0.08, 'triangle', 0.07, 0.045);
  }
  gem() {
    this.tone(740, 1120, 0.08, 'sine', 0.09, 0);
    this.tone(1120, 1520, 0.13, 'triangle', 0.09, 0.055);
  }
  switch() {
    this.tone(420, 680, 0.08, 'square', 0.055);
  }
  portal() {
    this.tone(360, 920, 0.18, 'sine', 0.08, 0);
    this.tone(540, 1280, 0.18, 'triangle', 0.06, 0.04);
  }
  splash() {
    this.noise(0.11, 0.07, 900, 'lowpass');
    this.tone(380, 620, 0.07, 'sine', 0.04);
  }
  sizzle() {
    this.noise(0.12, 0.065, 2400, 'highpass');
  }
  defeat() {
    this.tone(320, 140, 0.2, 'sawtooth', 0.08, 0);
    this.tone(200, 90, 0.24, 'triangle', 0.08, 0.12);
  }
  victory() {
    this.tone(523, 523, 0.1, 'triangle', 0.09, 0);
    this.tone(659, 659, 0.1, 'triangle', 0.09, 0.09);
    this.tone(784, 784, 0.12, 'triangle', 0.09, 0.18);
    this.tone(1046, 1046, 0.26, 'sine', 0.11, 0.27);
  }

  dispose() {
    for (const node of this.activeNodes) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

interface TempleParticle {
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

function drawHeroSprite(
  ctx: CanvasRenderingContext2D,
  hero: HeroEntity,
  avatar: QuimeAvatarConfig,
  time: number,
  isActiveSolo: boolean
) {
  const cx = Math.round(hero.x + hero.w / 2);
  const squishOffset = hero.squashY < 0.94 ? 2 : 0;
  const bottomY = Math.round(hero.y + hero.h) + squishOffset;
  const isFire = hero.kind === 'fire';

  ctx.save();
  ctx.translate(cx, bottomY);

  // Active Solo pixel halo frame around hero
  if (isActiveSolo) {
    const flick = Math.floor(time * 8) % 2;
    const ringCol = isFire ? QUIME_PALETTE.fire[4] : QUIME_PALETTE.water[4];
    const pad = flick === 0 ? 2 : 4;
    pxRect(ctx, -16 - pad, -46 - pad, 32 + pad * 2, 2, ringCol);
    pxRect(ctx, -16 - pad, 0, 32 + pad * 2, 2, ringCol);
  }

  drawQuimePixelTempleHero(
    ctx,
    avatar,
    hero.facing,
    hero.walkPhase,
    Math.abs(hero.vx) > 10,
    !hero.onGround,
    isFire ? 'fire' : 'water',
    time
  );

  // Active Solo pixel indicator arrow
  if (isActiveSolo) {
    const bob = Math.floor(time * 8) % 2 === 0 ? -2 : 0;
    const arrowCol = isFire ? QUIME_PALETTE.fire[4] : QUIME_PALETTE.water[4];
    pxRect(ctx, -5, -56 + bob, 10, 2, arrowCol);
    pxRect(ctx, -3, -54 + bob, 6, 2, arrowCol);
    pxRect(ctx, -1, -52 + bob, 2, 2, arrowCol);
  }

  ctx.restore();
}

function drawSlimeEnemy(ctx: CanvasRenderingContext2D, slime: SlimeEnemy, time: number) {
  const cx = Math.round(slime.x + slime.w / 2);
  const bottomY = Math.round(slime.y + slime.h);
  const frame = Math.floor(time * 6 + slime.phase) % 2;
  const cMain =
    slime.kind === 'lava'
      ? QUIME_PALETTE.fire[3]
      : slime.kind === 'water'
        ? QUIME_PALETTE.water[3]
        : QUIME_PALETTE.grass[3];
  const cHi = hueShiftShade(cMain, 0.34);
  const cDeep = hueShiftShade(cMain, -0.34);
  const cInk = coloredOutlineFor(cMain);
  const p = 2;

  // Sombra de contato pixelada e halo sutil em degraus
  pxShadowOval(ctx, cx, bottomY - 1, 14, 3, QUIME_PALETTE.inkShadowStrong, 2);
  pxStepHalo(ctx, cx, bottomY - 10, 18, cMain, 2, 0.7);

  // Corpo em domo pixelado (zero bezier / gradiente borrado)
  const wShift = frame === 1 ? 2 : 0;
  const hShift = frame === 1 ? -2 : 0;
  const ox = cx - 12 - wShift / 2;
  const oy = bottomY - 18 - hShift;

  // Silhueta sel-out escura
  pxRect(ctx, ox + 3 * p, oy, 6 * p + wShift, 1 * p, cInk);
  pxRect(ctx, ox + 1 * p, oy + 1 * p, 10 * p + wShift, 2 * p, cInk);
  pxRect(ctx, ox, oy + 3 * p, 12 * p + wShift, 6 * p + hShift, cInk);

  // Preenchimento base + sombra inferior fria + luz quente no topo
  pxRect(ctx, ox + 3 * p, oy + 1 * p, 6 * p + wShift, 2 * p, cMain);
  pxRect(ctx, ox + 1 * p, oy + 2 * p, 10 * p + wShift, 6 * p + hShift, cMain);
  pxRect(ctx, ox + 1 * p, oy + 7 * p + hShift, 10 * p + wShift, 1 * p, cDeep);
  pxRect(ctx, ox + 2 * p, oy + 2 * p, 4 * p, 2 * p, cHi);
  pxRect(ctx, ox + 3 * p, oy + 1 * p, 2 * p, 1 * p, cHi);

  // Olhos expressivos direcionados
  const dir = slime.vx >= 0 ? 1 : -1;
  const eyeBaseX = cx + dir * 2;
  pxRect(ctx, eyeBaseX - 5, oy + 4 * p, 3, 4, QUIME_PALETTE.inkDeep);
  pxRect(ctx, eyeBaseX + 2, oy + 4 * p, 3, 4, QUIME_PALETTE.inkDeep);
  pxRect(ctx, eyeBaseX - 5, oy + 4 * p, 1, 1, QUIME_PALETTE.uiCream);
  pxRect(ctx, eyeBaseX + 2, oy + 4 * p, 1, 1, QUIME_PALETTE.uiCream);
}

export const FireWaterGame: React.FC<FireWaterGameProps> = ({
  levelsCleared,
  onRecordLevelCleared,
  onExit,
  playerAvatar,
  guestOptions,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sfxRef = useRef<FireWaterSfxEngine | null>(null);
  if (!sfxRef.current) {
    sfxRef.current = new FireWaterSfxEngine();
  }
  const [levelIdx, setLevelIdx] = useState(0);
  const [randomDef, setRandomDef] = useState<FireWaterLevelDef | null>(null);
  const [randomCount, setRandomCount] = useState(0);
  const [uiPhase, setUiPhase] = useState<UiPhase>('title');
  const [soloMode, setSoloMode] = useState(false);
  const [activeSoloHero, setActiveSoloHero] = useState<'fire' | 'water'>('fire');
  const [muted, setMuted] = useState(isCasualAudioMuted());
  const [bestStars, setBestStars] = useState<Record<number, number>>(() => loadBestStars());
  const [selectedGuestId, setSelectedGuestId] = useState<string>(DEFAULT_GUEST_ID);
  const [hudStats, setHudStats] = useState({
    time: 0,
    gems: 0,
    totalGems: ALL_FIRE_WATER_LEVELS[0].gems.length,
    deathReason: '',
  });

  const allGuests = useMemo<FireWaterGuestOption[]>(() => {
    const base: FireWaterGuestOption = {
      id: DEFAULT_GUEST_ID,
      name: 'Guest Elemental',
      avatar: DEFAULT_GUEST_AVATAR,
    };
    return [base, ...(guestOptions ?? [])];
  }, [guestOptions]);

  const activeGuest = useMemo(
    () => allGuests.find((g) => g.id === selectedGuestId) ?? allGuests[0],
    [allGuests, selectedGuestId]
  );

  const playerAvatarRef = useRef<QuimeAvatarConfig>(playerAvatar ?? DEFAULT_QUIME_AVATAR);
  const guestAvatarRef = useRef<QuimeAvatarConfig>(activeGuest.avatar);

  useEffect(() => {
    playerAvatarRef.current = playerAvatar ?? DEFAULT_QUIME_AVATAR;
  }, [playerAvatar]);

  useEffect(() => {
    guestAvatarRef.current = activeGuest.avatar;
  }, [activeGuest]);

  const stateRef = useRef<FireWaterState>(createFireWaterState(0));
  const randomDefRef = useRef<FireWaterLevelDef | null>(null);
  const uiPhaseRef = useRef<UiPhase>('title');
  const soloModeRef = useRef(false);
  const activeSoloRef = useRef<'fire' | 'water'>('fire');
  const clearedRef = useRef(levelsCleared);
  const onRecordLevelClearedRef = useRef(onRecordLevelCleared);
  const [sabotageMode, setSabotageMode] = useState(false);
  const sabotageModeRef = useRef(false);
  const [sabotageWinner, setSabotageWinner] = useState<'fire' | 'water' | null>(null);
  const powersRef = useRef({
    fireDashCd: 0,
    waterBubbleCd: 0,
    waterBubbleTimer: 0,
    sabotageSlowFire: 0,
    sabotageSlowWater: 0,
    crystalX: FW_WIDTH / 2,
    crystalY: 120,
  });

  useEffect(() => {
    sabotageModeRef.current = sabotageMode;
  }, [sabotageMode]);

  const triggerFireDash = useCallback(() => {
    const p = powersRef.current;
    if (p.fireDashCd > 0 || uiPhaseRef.current !== 'playing') return;
    const hero = stateRef.current.fire;
    const dir = hero.facing < 0 ? -1 : 1;
    hero.x = Math.max(20, Math.min(FW_WIDTH - hero.w - 20, hero.x + dir * 86));
    hero.vx = dir * 240;
    p.fireDashCd = 4.0;
    sfxRef.current?.jump();
  }, []);

  const triggerWaterBubble = useCallback(() => {
    const p = powersRef.current;
    if (p.waterBubbleCd > 0 || uiPhaseRef.current !== 'playing') return;
    p.waterBubbleTimer = 3.5;
    p.waterBubbleCd = 5.0;
    sfxRef.current?.gem();
  }, []);

  useEffect(() => {
    uiPhaseRef.current = uiPhase;
    document.body.dataset.state =
      uiPhase === 'victory' ? 'gameover' : uiPhase;

    return () => {
      if (document.body.dataset.state === uiPhase || document.body.dataset.state === 'gameover') {
        delete document.body.dataset.state;
      }
    };
  }, [uiPhase]);

  useEffect(() => {
    soloModeRef.current = soloMode;
  }, [soloMode]);

  useEffect(() => {
    activeSoloRef.current = activeSoloHero;
  }, [activeSoloHero]);

  useEffect(() => {
    clearedRef.current = levelsCleared;
  }, [levelsCleared]);

  useEffect(() => {
    onRecordLevelClearedRef.current = onRecordLevelCleared;
  }, [onRecordLevelCleared]);

  const startLevel = useCallback((idx: number) => {
    const safe = Math.max(0, Math.min(ALL_FIRE_WATER_LEVELS.length - 1, idx));
    randomDefRef.current = null;
    setRandomDef(null);
    setLevelIdx(safe);
    const fresh = createFireWaterState(safe);
    stateRef.current = fresh;
    setHudStats({
      time: 0,
      gems: 0,
      totalGems: fresh.gems.length,
      deathReason: '',
    });
    setUiPhase('playing');
    sfxRef.current?.gem();
  }, []);

  const startRandomLevel = useCallback((nextNum?: number) => {
    const stageNum = nextNum ?? randomCount + 1;
    const def = generateRandomFireWaterLevel(stageNum);
    randomDefRef.current = def;
    setRandomDef(def);
    setRandomCount(stageNum);
    const fresh = createFireWaterStateFromDef(def, ALL_FIRE_WATER_LEVELS.length - 1);
    stateRef.current = fresh;
    setHudStats({
      time: 0,
      gems: 0,
      totalGems: fresh.gems.length,
      deathReason: '',
    });
    setUiPhase('playing');
    sfxRef.current?.gem();
  }, [randomCount]);

  const restartCurrentLevel = useCallback(() => {
    if (randomDefRef.current) {
      const fresh = createFireWaterStateFromDef(randomDefRef.current, ALL_FIRE_WATER_LEVELS.length - 1);
      stateRef.current = fresh;
      setHudStats({
        time: 0,
        gems: 0,
        totalGems: fresh.gems.length,
        deathReason: '',
      });
      setUiPhase('playing');
      sfxRef.current?.gem();
    } else {
      startLevel(stateRef.current.levelIndex);
    }
  }, [startLevel]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    sfxRef.current?.setMuted(next);
    setMuted(next);
    if (!next) sfxRef.current?.click();
  }, [muted]);

  const handleExitGame = useCallback(() => {
    sfxRef.current?.dispose();
    onExit?.();
  }, [onExit]);

  // Core 60 FPS Canvas2D Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const heldKeys = new Set<string>();
    let fireJumpEdge = false;
    let waterJumpEdge = false;

    // Pooled 96 particles (zero per-frame allocations)
    const particles: TempleParticle[] = Array.from({ length: 96 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.4,
      size: 3,
      color: '#FDE047',
    }));

    const spawnBurst = (x: number, y: number, color: string, count = 10) => {
      let n = 0;
      for (const p of particles) {
        if (!p.active) {
          p.active = true;
          p.x = x;
          p.y = y;
          const angle = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 130;
          p.vx = Math.cos(angle) * spd;
          p.vy = Math.sin(angle) * spd - 45;
          p.maxLife = 0.28 + Math.random() * 0.25;
          p.life = p.maxLife;
          p.size = 2.5 + Math.random() * 3;
          p.color = color;
          n++;
          if (n >= count) break;
        }
      }
    };

    const LAVA_COLORS = ['#FB923C', '#FDE047', '#EF4444'];
    const WATER_COLORS = ['#38BDF8', '#BAE6FD', '#E0F2FE'];
    const spawnPoolSplash = (x: number, y: number, kind: 'lava' | 'water', count = 3) => {
      const palette = kind === 'lava' ? LAVA_COLORS : WATER_COLORS;
      let n = 0;
      for (const p of particles) {
        if (!p.active) {
          p.active = true;
          p.x = x + (Math.random() - 0.5) * 14;
          p.y = y;
          p.vx = (Math.random() - 0.5) * 95;
          p.vy = -(70 + Math.random() * 95);
          p.maxLife = 0.22 + Math.random() * 0.22;
          p.life = p.maxLife;
          p.size = 1.8 + Math.random() * 2.2;
          p.color = palette[n % palette.length];
          n++;
          if (n >= count) break;
        }
      }
    };
    let splashCooldown = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (uiPhaseRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startLevel(stateRef.current.levelIndex);
        return;
      }
      if (e.code === 'KeyR' && (uiPhaseRef.current === 'playing' || uiPhaseRef.current === 'gameover')) {
        e.preventDefault();
        restartCurrentLevel();
        return;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (uiPhaseRef.current === 'playing') setUiPhase('paused');
        else if (uiPhaseRef.current === 'paused') setUiPhase('playing');
        return;
      }
      if (
        (e.code === 'Tab' || e.code === 'KeyQ' || e.code === 'KeyE') &&
        soloModeRef.current &&
        uiPhaseRef.current === 'playing'
      ) {
        e.preventDefault();
        setActiveSoloHero((prev) => (prev === 'fire' ? 'water' : 'fire'));
        sfxRef.current?.swap();
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!heldKeys.has(e.code)) {
        if (soloModeRef.current) {
          if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
            if (activeSoloRef.current === 'fire') fireJumpEdge = true;
            else waterJumpEdge = true;
          }
        } else {
          if (e.code === 'ArrowUp') fireJumpEdge = true;
          if (e.code === 'KeyW') waterJumpEdge = true;
        }
      }
      heldKeys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
    };

    const clearHeld = () => heldKeys.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);

    let rafId = 0;
    let prev = performance.now();
    let hudTimer = 0;

    const renderScene = (st: FireWaterState, time: number) => {
      setupCrispContext(ctx);
      const pal = TEMPLE_PALETTES[st.levelIndex % TEMPLE_PALETTES.length];
      const flameFrame = Math.floor(time * 8) % 2;

      // 1. Fundo de Templo em Faixas Pixeladas (zero gradiente suave)
      pxRect(ctx, 0, 0, FW_WIDTH, Math.floor(FW_HEIGHT * 0.34), pal.bgTop);
      pxRect(ctx, 0, Math.floor(FW_HEIGHT * 0.34), FW_WIDTH, Math.floor(FW_HEIGHT * 0.34), pal.bgMid);
      pxRect(ctx, 0, Math.floor(FW_HEIGHT * 0.68), FW_WIDTH, FW_HEIGHT, pal.bgBot);

      // Pilares de runas em parallax discreto (coordenadas inteiras)
      const camBias = Math.round(((st.fire.x + st.water.x) * 0.5 - FW_WIDTH * 0.5) * 0.04);
      const pillarFill = hexWithAlpha(QUIME_PALETTE.uiCream, 0.035);
      const runeTint = hexWithAlpha(pal.accent, 0.14);
      for (const px of [95, 310, 560, 815]) {
        const xOff = Math.round(px - camBias);
        pxRect(ctx, xOff - 16, 24, 32, FW_HEIGHT - 52, pillarFill);
        pxRect(ctx, xOff - 2, 60, 4, FW_HEIGHT - 120, runeTint);
      }

      // Grade sutil de alvenaria pixelada (quebrando monotonia com hash)
      const seamCol = hexWithAlpha(QUIME_PALETTE.uiCream, 0.035);
      const brickTint = hexWithAlpha(QUIME_PALETTE.inkDeep, 0.16);
      for (let row = 0; row < FW_HEIGHT; row += 32) {
        pxRect(ctx, 0, row, FW_WIDTH, 1, seamCol);
        const offset = ((row / 32) % 2) * 32;
        for (let col = offset; col < FW_WIDTH; col += 64) {
          pxRect(ctx, col, row, 1, 32, seamCol);
          if (hashCoordInt(col, row, 5, st.levelIndex + 11) === 0) {
            pxRect(ctx, col + 2, row + 2, 60, 28, brickTint);
          }
        }
      }

      // Arcos esculpidos de templo em degraus pixelados (zero arc())
      const archFill = hexWithAlpha(QUIME_PALETTE.inkDeep, 0.42);
      const archEdge = hexWithAlpha(QUIME_PALETTE.uiCream, 0.06);
      for (const ax of [160, 460, 760]) {
        pxRect(ctx, ax - 72, 148, 144, FW_HEIGHT - 148, archFill);
        pxRect(ctx, ax - 64, 124, 128, 24, archFill);
        pxRect(ctx, ax - 48, 104, 96, 20, archFill);
        pxRect(ctx, ax - 28, 92, 56, 12, archFill);
        pxRect(ctx, ax - 72, 148, 2, FW_HEIGHT - 148, archEdge);
        pxRect(ctx, ax + 70, 148, 2, FW_HEIGHT - 148, archEdge);
        pxRect(ctx, ax - 28, 92, 56, 2, archEdge);
      }

      // Tochas de parede com halo em degraus pixelados e chama de 2 frames
      const torchSpots: Array<[number, number]> = [
        [140, 120],
        [460, 110],
        [780, 120],
        [240, 360],
        [680, 360],
      ];
      for (const [tx, ty] of torchSpots) {
        const flickR = flameFrame === 0 ? 72 : 66;
        pxStepHalo(ctx, tx, ty - 4, flickR, pal.torchGlow, 4, 0.85);
        pxOutlineRect(ctx, tx - 4, ty, 8, 16, QUIME_PALETTE.stone[1], QUIME_PALETTE.inkDeep, QUIME_PALETTE.stone[3], 1);
        pxRect(ctx, tx - 6, ty - 2, 12, 3, QUIME_PALETTE.stone[3]);

        // Chama pixelada de 2 frames
        pxRect(ctx, tx - 4, ty - 8 - flameFrame * 2, 8, 6 + flameFrame * 2, QUIME_PALETTE.fire[2]);
        pxRect(ctx, tx - 2, ty - 12 - flameFrame * 2, 4, 4, QUIME_PALETTE.fire[3]);
        pxRect(ctx, tx - 2, ty - 6 - flameFrame, 4, 4, QUIME_PALETTE.fire[4]);
      }

      // 2. Dutos tracejados pixelados conectando botoes/alavancas aos elevadores
      for (const p of st.plates) {
        const target = st.platforms.find((pl) => pl.id === p.targetPlatformId);
        if (!target) continue;
        pxDashedLine(
          ctx,
          p.x + p.w / 2,
          p.y,
          target.x + target.w / 2,
          target.y + target.h / 2,
          p.pressed ? p.color : hexWithAlpha(p.color, 0.35),
          2,
          6,
          4
        );
      }
      for (const lv of st.levers) {
        const target = st.platforms.find((pl) => pl.id === lv.targetPlatformId);
        if (!target) continue;
        pxDashedLine(
          ctx,
          lv.x,
          lv.y - 12,
          target.x + target.w / 2,
          target.y + target.h / 2,
          lv.active ? lv.color : hexWithAlpha(lv.color, 0.35),
          2,
          6,
          4
        );
      }

      // 3. Paredes & Plataformas de Pedra com juntas pixeladas e variacao deterministica
      for (const w of st.walls) {
        const wx = Math.round(w.x);
        const wy = Math.round(w.y);
        const ww = Math.round(w.w);
        const wh = Math.round(w.h);
        pxOutlineRect(ctx, wx, wy, ww, wh, pal.stoneMid, QUIME_PALETTE.inkDeep, pal.stoneTop, 1);
        pxRect(ctx, wx + 1, wy + wh - 3, Math.max(0, ww - 2), 2, pal.stoneBot);
        if (ww >= 48) {
          for (let sx = wx + 28; sx < wx + ww - 8; sx += 28) {
            pxRect(ctx, sx, wy + 3, 2, Math.max(2, wh - 5), QUIME_PALETTE.inkDeep);
            if (hashCoordInt(sx, wy, 4, st.levelIndex + 3) === 0 && wh >= 14) {
              pxRect(ctx, sx + 4, wy + 5, 8, 3, pal.stoneBot);
            }
          }
        }
      }

      // 4. Elevadores moveis em pixel art
      for (const pl of st.platforms) {
        pxOutlineRect(
          ctx,
          pl.x,
          pl.y,
          pl.w,
          pl.h,
          QUIME_PALETTE.stone[1],
          QUIME_PALETTE.inkDeep,
          QUIME_PALETTE.stone[3],
          1
        );
        pxRect(ctx, Math.round(pl.x + 6), Math.round(pl.y + 4), Math.max(4, Math.round(pl.w - 12)), 4, pl.color);
      }

      // 5. Lagos Elementais (Lava, Agua, Acido) com ondas em degraus e bolhas quadradas
      for (const hz of st.hazards) {
        const hx = Math.round(hz.x);
        const hy = Math.round(hz.y);
        const hw = Math.round(hz.w);
        const hh = Math.round(hz.h);
        const cTop =
          hz.kind === 'lava'
            ? QUIME_PALETTE.fire[2]
            : hz.kind === 'water'
              ? QUIME_PALETTE.water[2]
              : QUIME_PALETTE.grass[2];
        const cHi =
          hz.kind === 'lava'
            ? QUIME_PALETTE.fire[4]
            : hz.kind === 'water'
              ? QUIME_PALETTE.water[4]
              : QUIME_PALETTE.grass[4];
        const cBot =
          hz.kind === 'lava'
            ? QUIME_PALETTE.fire[0]
            : hz.kind === 'water'
              ? QUIME_PALETTE.water[0]
              : QUIME_PALETTE.grass[0];

        // Brilho escalonado sobre a superficie
        pxRect(ctx, hx, hy - 14, hw, 6, hexWithAlpha(cTop, 0.1));
        pxRect(ctx, hx, hy - 8, hw, 8, hexWithAlpha(cTop, 0.22));

        // Colunas pixeladas de 4px criando onda em degraus
        for (let px = 0; px < hw; px += 4) {
          const colW = Math.min(4, hw - px);
          const waveY = Math.round(Math.sin(time * 5 + (hx + px) * 0.08) * 2);
          const sy = hy + waveY;
          pxRect(ctx, hx + px, sy, colW, Math.max(2, hh - waveY), cTop);
          pxRect(ctx, hx + px, sy + Math.floor(hh * 0.45), colW, Math.ceil(hh * 0.55) - waveY, cBot);
          pxRect(ctx, hx + px, sy, colW, 2, cHi);
        }

        // Bolhas quadradas 2x2 subindo
        for (let b = 0; b < 3; b++) {
          const bx = hx + 12 + ((b * 37 + Math.floor(time * 18)) % Math.max(12, hw - 24));
          const by = hy + 3 - (Math.floor(time * 16 + b * 7) % 10);
          pxRect(ctx, bx, by, 2, 2, cHi);
        }
      }

      // 6. Botoes de Pressao e Temporizadores
      for (const p of st.plates) {
        const lift = p.pressed ? 3 : 0;
        pxOutlineRect(ctx, p.x - 2, p.y + 4, p.w + 4, 6, QUIME_PALETTE.stone[0], QUIME_PALETTE.inkDeep);
        pxOutlineRect(
          ctx,
          p.x,
          p.y + lift,
          p.w,
          Math.max(4, p.h - lift),
          p.color,
          coloredOutlineFor(p.color),
          hueShiftShade(p.color, 0.3),
          1
        );

        if (p.timedHoldSec && p.timedHoldSec > 0) {
          const ratio = Math.max(0, Math.min(1, (p.holdTimer ?? 0) / p.timedHoldSec));
          pxOutlineRect(ctx, p.x, p.y - 11, p.w, 6, QUIME_PALETTE.inkDeep, QUIME_PALETTE.stone[2]);
          if (ratio > 0) {
            pxRect(ctx, p.x + 1, p.y - 10, Math.max(2, Math.round((p.w - 2) * ratio)), 4, p.color);
          }
        }
      }

      // 6b. Portais Elementais Pixelados
      for (const pt of st.portals) {
        const pcx = Math.round(pt.x + pt.w / 2);
        const pcy = Math.round(pt.y + pt.h / 2);
        const pFrame = Math.floor(time * 6 + pt.x) % 2;
        const pLight = hueShiftShade(pt.color, 0.35);

        pxDashedLine(
          ctx,
          pcx,
          pcy,
          pt.targetX + 12,
          pt.targetY + 18,
          hexWithAlpha(pt.color, 0.32),
          2,
          4,
          6
        );
        pxPixelCircle(ctx, pt.targetX + 12, pt.targetY + 26, 6 + pFrame, hexWithAlpha(pt.color, 0.38), 2);
        pxStepHalo(ctx, pcx, pcy, 28 + pFrame * 2, pt.color, 2, 0.85);

        pxShadowOval(ctx, pcx, pcy, 13 + pFrame, 21 + pFrame, QUIME_PALETTE.inkDeep, 2);
        pxShadowOval(ctx, pcx, pcy, 11 + pFrame, 19 + pFrame, pt.color, 2);
        pxShadowOval(
          ctx,
          pcx,
          pcy,
          8,
          14,
          pt.cooldown > 0 ? QUIME_PALETTE.stone[2] : hexWithAlpha(pLight, 0.72),
          2
        );

        const sx = Math.round(pcx + Math.cos(time * 5.5) * 6);
        const sy = Math.round(pcy + Math.sin(time * 5.5) * 11);
        pxRect(ctx, sx - 2, sy - 2, 4, 4, QUIME_PALETTE.uiCream);
      }

      // Alavancas pixeladas
      for (const lv of st.levers) {
        pxOutlineRect(ctx, lv.x - 10, lv.y - 6, 20, 6, QUIME_PALETTE.stone[1], QUIME_PALETTE.inkDeep);
        const tipX = Math.round(lv.x + (lv.active ? 11 : -11));
        const tipY = Math.round(lv.y - 23);
        pxDashedLine(ctx, lv.x, lv.y - 6, tipX, tipY, QUIME_PALETTE.stone[4], 3, 12, 0);
        pxPixelCircle(ctx, tipX, tipY, 6, QUIME_PALETTE.inkDeep, 1);
        pxPixelCircle(ctx, tipX, tipY, 4, lv.color, 1);
        pxRect(ctx, tipX - 2, tipY - 2, 2, 2, QUIME_PALETTE.uiCream);
      }

      // 7. Caixas de Madeira com Sombra e Cravos Pixelados
      for (const c of st.crates) {
        const cx = Math.round(c.x);
        const cy = Math.round(c.y);
        const cw = Math.round(c.w);
        const ch = Math.round(c.h);
        pxShadowOval(ctx, cx + cw / 2, cy + ch, cw * 0.48, 2, QUIME_PALETTE.inkShadowStrong, 1);
        pxOutlineRect(ctx, cx, cy, cw, ch, QUIME_PALETTE.dirt[2], QUIME_PALETTE.inkUmber, QUIME_PALETTE.dirt[3], 1);
        pxRect(ctx, cx + 2, cy + 2, cw - 4, ch - 4, QUIME_PALETTE.dirt[1]);
        pxOutlineRect(ctx, cx + 4, cy + 4, cw - 8, ch - 8, QUIME_PALETTE.dirt[2], QUIME_PALETTE.dirt[0], QUIME_PALETTE.dirt[3], 1);
        pxDashedLine(ctx, cx + 5, cy + 5, cx + cw - 6, cy + ch - 6, QUIME_PALETTE.dirt[0], 2, 64, 0);
        pxDashedLine(ctx, cx + cw - 6, cy + 5, cx + 5, cy + ch - 6, QUIME_PALETTE.dirt[0], 2, 64, 0);
        for (const [rx, ry] of [
          [cx + 3, cy + 3],
          [cx + cw - 5, cy + 3],
          [cx + 3, cy + ch - 5],
          [cx + cw - 5, cy + ch - 5],
        ]) {
          pxRect(ctx, rx, ry, 2, 2, QUIME_PALETTE.uiGold);
        }
      }

      // 8. Portas do Templo em Degraus Pixelados + Runa Elemental
      for (const door of st.doors) {
        const dx = Math.round(door.x);
        const dy = Math.round(door.y);
        const dw = Math.round(door.w);
        const dh = Math.round(door.h);
        const isFire = door.kind === 'fire';
        const lit = isFire ? st.fire.inDoor : st.water.inDoor;
        const borderGlow = isFire ? QUIME_PALETTE.fire[2] : QUIME_PALETTE.water[3];
        const dcx = Math.round(dx + dw / 2);

        // Arco externo sel-out
        pxRect(ctx, dx + 6, dy - 4, dw - 12, 4, QUIME_PALETTE.inkDeep);
        pxRect(ctx, dx + 2, dy, dw - 4, 6, QUIME_PALETTE.inkDeep);
        pxRect(ctx, dx - 2, dy + 6, dw + 4, dh - 6, QUIME_PALETTE.inkDeep);

        // Moldura elemental iluminada
        pxRect(ctx, dx + 6, dy - 2, dw - 12, 4, lit ? borderGlow : QUIME_PALETTE.stone[1]);
        pxRect(ctx, dx + 2, dy + 2, dw - 4, dh - 2, borderGlow);
        pxRect(ctx, dx + 5, dy + 5, dw - 10, dh - 6, lit ? borderGlow : QUIME_PALETTE.stone[0]);

        // Interior luminoso
        const innerCol = lit
          ? isFire
            ? QUIME_PALETTE.fire[4]
            : QUIME_PALETTE.water[4]
          : isFire
            ? QUIME_PALETTE.fire[0]
            : QUIME_PALETTE.water[0];
        pxRect(ctx, dx + 7, dy + 7, dw - 14, dh - 8, innerCol);

        // Runa de Chama ou Gota em pixels
        const runeCol = isFire ? QUIME_PALETTE.fire[4] : QUIME_PALETTE.water[4];
        const runeDark = isFire ? QUIME_PALETTE.fire[1] : QUIME_PALETTE.water[1];
        if (isFire) {
          pxRect(ctx, dcx - 1, dy + 14, 2, 4, runeCol);
          pxRect(ctx, dcx - 3, dy + 18, 6, 6, runeCol);
          pxRect(ctx, dcx - 5, dy + 22, 10, 6, lit ? runeDark : runeCol);
          pxRect(ctx, dcx - 3, dy + 28, 6, 2, runeCol);
        } else {
          pxRect(ctx, dcx - 1, dy + 14, 2, 4, runeCol);
          pxRect(ctx, dcx - 3, dy + 18, 6, 4, runeCol);
          pxRect(ctx, dcx - 5, dy + 22, 10, 6, lit ? runeDark : runeCol);
          pxRect(ctx, dcx - 3, dy + 28, 6, 2, runeCol);
        }
      }

      // 9. Gemas Elementais Facetadas em Pixel Art
      for (const gem of st.gems) {
        if (gem.collected) continue;
        const bob = Math.round(Math.sin(time * 4.5 + gem.x * 0.05) * 3);
        const gx = Math.round(gem.x);
        const gy = Math.round(gem.y + bob);
        const isFire = gem.kind === 'fire';
        const gCol = isFire ? QUIME_PALETTE.fire[2] : QUIME_PALETTE.water[3];
        const gHi = isFire ? QUIME_PALETTE.fire[4] : QUIME_PALETTE.water[4];
        const gInk = coloredOutlineFor(gCol);

        pxStepHalo(ctx, gx, gy, 18 + (flameFrame === 0 ? 2 : 0), gCol, 2, 0.9);
        // Contorno losango pixelado
        pxRect(ctx, gx - 2, gy - 11, 4, 22, gInk);
        pxRect(ctx, gx - 5, gy - 7, 10, 14, gInk);
        pxRect(ctx, gx - 8, gy - 3, 16, 6, gInk);
        // Facetas internas
        pxRect(ctx, gx - 1, gy - 9, 2, 18, gCol);
        pxRect(ctx, gx - 4, gy - 5, 8, 10, gCol);
        pxRect(ctx, gx - 6, gy - 2, 12, 4, gCol);
        // Brilho quente superior esquerdo
        pxRect(ctx, gx - 3, gy - 5, 4, 4, gHi);
        pxRect(ctx, gx - 1, gy - 8, 2, 3, gHi);
      }

      // 9b. Slimes Elementais Pixelados
      for (const slime of st.slimes) {
        drawSlimeEnemy(ctx, slime, time);
      }

      // 10. Herois (Quime Avatars em Pixel Art Crisp)
      drawHeroSprite(
        ctx,
        st.water,
        guestAvatarRef.current,
        time,
        soloModeRef.current && activeSoloRef.current === 'water'
      );
      drawHeroSprite(
        ctx,
        st.fire,
        playerAvatarRef.current,
        time,
        soloModeRef.current && activeSoloRef.current === 'fire'
      );

      // Overlays de Poderes Elementais & Modo Sabotagem
      const pw = powersRef.current;
      if (pw.waterBubbleTimer > 0) {
        const bx = Math.round(st.water.x + st.water.w / 2);
        const by = Math.round(st.water.y + st.water.h + 4);
        pxShadowOval(ctx, bx, by, 20, 8, QUIME_PALETTE.water[3], 2);
        pxShadowOval(ctx, bx, by, 17, 6, hexWithAlpha(QUIME_PALETTE.water[4], 0.45), 2);
      }
      if (pw.sabotageSlowFire > 0) {
        pxStepHalo(ctx, st.fire.x + st.fire.w / 2, st.fire.y + st.fire.h / 2, 24, QUIME_PALETTE.uiViolet, 2, 1);
      }
      if (pw.sabotageSlowWater > 0) {
        pxStepHalo(ctx, st.water.x + st.water.w / 2, st.water.y + st.water.h / 2, 24, QUIME_PALETTE.uiViolet, 2, 1);
      }
      if (sabotageModeRef.current) {
        const cx = Math.round(pw.crystalX);
        const cy = Math.round(pw.crystalY + Math.sin(time * 4) * 4);
        pxStepHalo(ctx, cx, cy, 22, QUIME_PALETTE.uiViolet, 2, 1);
        pxRect(ctx, cx - 2, cy - 14, 4, 28, QUIME_PALETTE.inkDeep);
        pxRect(ctx, cx - 6, cy - 9, 12, 18, QUIME_PALETTE.inkDeep);
        pxRect(ctx, cx - 10, cy - 4, 20, 8, QUIME_PALETTE.inkDeep);
        pxRect(ctx, cx - 1, cy - 12, 2, 24, QUIME_PALETTE.uiViolet);
        pxRect(ctx, cx - 5, cy - 7, 10, 14, QUIME_PALETTE.uiViolet);
        pxRect(ctx, cx - 8, cy - 2, 16, 4, QUIME_PALETTE.uiCream);
      }

      // 11. Particulas em Pixels Inteiros (zero subpixel / zero arc)
      for (const p of particles) {
        if (!p.active) continue;
        const lifeRatio = Math.max(0, p.life / p.maxLife);
        if (lifeRatio < 0.25 && Math.floor(time * 24) % 2 === 0) continue;
        const sz = Math.max(2, Math.round(p.size));
        pxRect(ctx, p.x - sz * 0.5, p.y - sz * 0.5, sz, sz, p.color);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      const time = now / 1000;

      if (uiPhaseRef.current === 'playing') {
        const input: DualHeroInput = soloModeRef.current
          ? {
              fireLeft:
                activeSoloRef.current === 'fire' &&
                (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')),
              fireRight:
                activeSoloRef.current === 'fire' &&
                (heldKeys.has('ArrowRight') || heldKeys.has('KeyD')),
              fireJump:
                activeSoloRef.current === 'fire' &&
                (heldKeys.has('ArrowUp') || heldKeys.has('KeyW') || heldKeys.has('Space')),
              fireJumpPressed: fireJumpEdge,
              waterLeft:
                activeSoloRef.current === 'water' &&
                (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')),
              waterRight:
                activeSoloRef.current === 'water' &&
                (heldKeys.has('ArrowRight') || heldKeys.has('KeyD')),
              waterJump:
                activeSoloRef.current === 'water' &&
                (heldKeys.has('ArrowUp') || heldKeys.has('KeyW') || heldKeys.has('Space')),
              waterJumpPressed: waterJumpEdge,
            }
          : {
              fireLeft: heldKeys.has('ArrowLeft'),
              fireRight: heldKeys.has('ArrowRight'),
              fireJump: heldKeys.has('ArrowUp'),
              fireJumpPressed: fireJumpEdge,
              waterLeft: heldKeys.has('KeyA'),
              waterRight: heldKeys.has('KeyD'),
              waterJump: heldKeys.has('KeyW'),
              waterJumpPressed: waterJumpEdge,
            };

        fireJumpEdge = false;
        waterJumpEdge = false;

        // Elemental Power hotkeys (Fire: ArrowDown/ShiftRight, Water: KeyS/KeyE)
        const pw = powersRef.current;
        pw.fireDashCd = Math.max(0, pw.fireDashCd - dt);
        pw.waterBubbleCd = Math.max(0, pw.waterBubbleCd - dt);
        pw.waterBubbleTimer = Math.max(0, pw.waterBubbleTimer - dt);
        pw.sabotageSlowFire = Math.max(0, pw.sabotageSlowFire - dt);
        pw.sabotageSlowWater = Math.max(0, pw.sabotageSlowWater - dt);

        if ((heldKeys.has('ArrowDown') || heldKeys.has('ShiftRight')) && pw.fireDashCd <= 0) {
          triggerFireDash();
        }
        if ((heldKeys.has('KeyS') || heldKeys.has('KeyE')) && pw.waterBubbleCd <= 0) {
          triggerWaterBubble();
        }

        // Apply Sabotage slow debuff if opponent flipped a lever
        if (pw.sabotageSlowFire > 0) {
          stateRef.current.fire.vx *= 0.45;
        }
        if (pw.sabotageSlowWater > 0) {
          stateRef.current.water.vx *= 0.45;
        }

        // Bolha Flutuante: protect Water over acid puddles
        if (pw.waterBubbleTimer > 0) {
          const wHero = stateRef.current.water;
          for (const hz of stateRef.current.hazards) {
            if (hz.kind !== 'acid') continue;
            if (
              wHero.x + wHero.w > hz.x - 6 &&
              wHero.x < hz.x + hz.w + 6 &&
              wHero.y + wHero.h >= hz.y - 14 &&
              wHero.y <= hz.y + hz.h
            ) {
              wHero.y = hz.y - wHero.h - 14;
              if (wHero.vy > 0) wHero.vy = -40;
            }
          }
        }

        const st = stepFireWaterState(stateRef.current, input, dt);

        // Sabotage Mode: lever flips slow opponent; touching Central Crystal wins immediately
        if (sabotageModeRef.current) {
          if (st.events.includes('switch')) {
            const dFire = Math.min(
              ...st.levers.map((l) => Math.hypot(st.fire.x - l.x, st.fire.y - l.y)),
              999
            );
            const dWater = Math.min(
              ...st.levers.map((l) => Math.hypot(st.water.x - l.x, st.water.y - l.y)),
              999
            );
            if (dFire < dWater) {
              pw.sabotageSlowWater = 2.5;
            } else {
              pw.sabotageSlowFire = 2.5;
            }
          }
          const fireDist = Math.hypot(st.fire.x + st.fire.w / 2 - pw.crystalX, st.fire.y + st.fire.h / 2 - pw.crystalY);
          const waterDist = Math.hypot(st.water.x + st.water.w / 2 - pw.crystalX, st.water.y + st.water.h / 2 - pw.crystalY);
          if (fireDist < 28 || waterDist < 28) {
            const winner: 'fire' | 'water' = fireDist < waterDist ? 'fire' : 'water';
            setSabotageWinner(winner);
            sfxRef.current?.victory();
            setUiPhase('victory');
          }
        }
        const didJump = st.events.includes('jump');

        // Lightweight water/lava splash particles when heroes walk or jump on their matching pools
        splashCooldown = Math.max(0, splashCooldown - dt);
        const checkMatchingPoolSplash = (hero: HeroEntity, matchKind: 'lava' | 'water') => {
          const feetY = hero.y + hero.h;
          const cx = hero.x + hero.w / 2;
          for (const hz of st.hazards) {
            if (hz.kind !== matchKind) continue;
            const inHoriz = hero.x + hero.w > hz.x + 2 && hero.x < hz.x + hz.w - 2;
            const nearSurface = feetY >= hz.y - 4 && hero.y <= hz.y + hz.h;
            if (!inHoriz || !nearSurface) continue;
            if (didJump && hero.vy < -300) {
              spawnPoolSplash(cx, hz.y, matchKind, 7);
              if (matchKind === 'water') sfxRef.current?.splash();
              else sfxRef.current?.sizzle();
            } else if (Math.abs(hero.vx) > 20 && splashCooldown <= 0) {
              spawnPoolSplash(cx, hz.y, matchKind, 3);
            }
          }
        };
        checkMatchingPoolSplash(st.fire, 'lava');
        checkMatchingPoolSplash(st.water, 'water');
        if (splashCooldown <= 0) splashCooldown = 0.075;

        // Emit sounds & pooled particles for simulation events
        for (const ev of st.events) {
          if (ev === 'jump') {
            sfxRef.current?.jump();
          } else if (ev === 'land') {
            sfxRef.current?.land();
          } else if (ev === 'gem') {
            sfxRef.current?.gem();
            spawnBurst(st.fire.x + 12, st.fire.y + 18, '#FDE047', 8);
            spawnBurst(st.water.x + 12, st.water.y + 18, '#7DD3FC', 8);
          } else if (ev === 'switch') {
            sfxRef.current?.switch();
          } else if (ev === 'portal') {
            sfxRef.current?.portal();
            spawnBurst(st.fire.x + 12, st.fire.y + 18, '#C084FC', 10);
            spawnBurst(st.water.x + 12, st.water.y + 18, '#38BDF8', 10);
          } else if (ev === 'death') {
            sfxRef.current?.defeat();
            spawnBurst(st.fire.x + 12, st.fire.y + 20, '#F97316', 12);
            spawnBurst(st.water.x + 12, st.water.y + 20, '#38BDF8', 12);
            setHudStats({
              time: st.elapsedSec,
              gems: st.gems.filter((g) => g.collected).length,
              totalGems: st.gems.length,
              deathReason: st.deathReason || 'Um dos heróis caiu no perigo elemental!',
            });
            setUiPhase('gameover');
          } else if (ev === 'victory') {
            sfxRef.current?.victory();
            spawnBurst(st.fire.x + 12, st.fire.y + 12, '#FDE047', 16);
            spawnBurst(st.water.x + 12, st.water.y + 12, '#38BDF8', 16);
            const collectedCount = st.gems.filter((g) => g.collected).length;
            const starsEarned = calculateFireWaterStars(
              collectedCount,
              st.gems.length,
              st.elapsedSec
            );
            if (!randomDefRef.current) {
              const lvlId = ALL_FIRE_WATER_LEVELS[st.levelIndex]?.id;
              if (lvlId) {
                setBestStars((prev) => {
                  const next = { ...prev, [lvlId]: Math.max(prev[lvlId] || 0, starsEarned) };
                  try {
                    localStorage.setItem(STARS_STORAGE_KEY, JSON.stringify(next));
                  } catch {
                    // ignore quota
                  }
                  return next;
                });
              }
            }
            const cleared = st.levelIndex + 1;
            if (cleared > clearedRef.current) {
              clearedRef.current = cleared;
              onRecordLevelClearedRef.current(cleared);
            }
            setHudStats({
              time: st.elapsedSec,
              gems: collectedCount,
              totalGems: st.gems.length,
              deathReason: '',
            });
            setUiPhase('victory');
          }
        }

        hudTimer += dt;
        if (hudTimer >= 0.15) {
          hudTimer = 0;
          setHudStats({
            time: st.elapsedSec,
            gems: st.gems.filter((g) => g.collected).length,
            totalGems: st.gems.length,
            deathReason: st.deathReason || '',
          });
        }
      }

      // Step particles even on overlays so victory bursts finish cleanly
      for (const p of particles) {
        if (!p.active) continue;
        p.life -= dt;
        p.vy += 320 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) p.active = false;
      }

      renderScene(stateRef.current, time);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
      sfxRef.current?.dispose();
    };
  }, [startLevel, restartCurrentLevel]);

  const currentDef = randomDef || ALL_FIRE_WATER_LEVELS[levelIdx];
  const earnedStars = calculateFireWaterStars(
    hudStats.gems,
    hudStats.totalGems,
    hudStats.time
  );
  const rank = earnedStars === 3 ? 'A' : earnedStars === 2 ? 'B' : 'C';

  const fireDisplayName = playerAvatar?.trainerName || 'Fogo';
  const waterDisplayName = activeGuest.name;

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell relative w-full h-full flex flex-col items-center p-1.5 sm:p-3 select-none overflow-hidden"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiBg,
        color: QUIME_PALETTE.uiCream,
      }}
    >
      {/* Compact Pixel Top Bar */}
      <div className="w-full max-w-[920px] flex flex-wrap items-center justify-between gap-1 sm:gap-2 mb-1.5 sm:mb-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <PixelBadge tone="gold">
            {randomDef ? `Aleatória #${randomCount}` : `Fase ${currentDef.id}/${ALL_FIRE_WATER_LEVELS.length}`} · {currentDef.name}
          </PixelBadge>
          <PixelBadge tone="default">
            {hudStats.time.toFixed(1)}s
          </PixelBadge>
          <PixelBadge tone="amber">
            Gemas: {hudStats.gems}/{hudStats.totalGems}
          </PixelBadge>
          <AccessibleTooltip content="Meta de estrelas: ★★★ = todas as gemas em até 60s">
            <PixelBadge tone="default">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className="w-3 h-3"
                  style={{
                    color: n <= earnedStars ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiBorderMid,
                    fill: n <= earnedStars ? QUIME_PALETTE.uiGold : 'transparent',
                  }}
                />
              ))}
              <span className="ml-1 text-[9px]" style={{ color: QUIME_PALETTE.uiMuted }}>60s</span>
            </PixelBadge>
          </AccessibleTooltip>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <AccessibleTooltip content="Parceiro Elemental (Água)">
            <label
              className="quime-pixel-ui inline-flex items-center gap-1.5 px-2 py-1 border-2 text-[11px]"
              style={{
                backgroundColor: '#162742',
                borderColor: QUIME_PALETTE.water[2],
                color: QUIME_PALETTE.water[4],
                boxShadow: `2px 2px 0 ${QUIME_PALETTE.inkDeep}`,
              }}
            >
              <Droplets className="w-3.5 h-3.5 shrink-0" style={{ color: QUIME_PALETTE.water[3] }} />
              <select
                value={activeGuest.id}
                onChange={(e) => {
                  setSelectedGuestId(e.target.value);
                  sfxRef.current?.click();
                }}
                aria-label="Escolher parceiro de Água"
                className="bg-transparent text-[11px] font-bold focus:outline-none cursor-pointer max-w-[130px]"
                style={{ fontFamily: QUIME_PIXEL_FONT_STACK, color: QUIME_PALETTE.water[4] }}
              >
                {allGuests.map((g) => (
                  <option
                    key={g.id}
                    value={g.id}
                    style={{ backgroundColor: QUIME_PALETTE.uiSurface, color: QUIME_PALETTE.uiCream }}
                  >
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          </AccessibleTooltip>

          <AccessibleTooltip content="Gerar uma nova fase de templo aleatória">
            <PixelButton tone="emerald" size="xs" onClick={() => startRandomLevel()}>
              <Shuffle className="w-3.5 h-3.5" />
              Fase Aleatória
            </PixelButton>
          </AccessibleTooltip>

          <AccessibleTooltip content="Alternar entre 2 Jogadores (Setas + WASD) ou 1 Jogador (Tab / Q / E alterna herói)">
            <PixelButton
              tone={soloMode ? 'violet' : 'default'}
              active={soloMode}
              size="xs"
              onClick={() => {
                setSoloMode((s) => !s);
                sfxRef.current?.swap();
              }}
            >
              {soloMode ? <User className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
              {soloMode ? `1P (${activeSoloHero === 'fire' ? fireDisplayName : waterDisplayName} · Tab)` : '2P Co-op'}
            </PixelButton>
          </AccessibleTooltip>

          <AccessibleTooltip content="Reiniciar Fase (R)">
            <PixelButton tone="default" size="xs" onClick={restartCurrentLevel} aria-label="Reiniciar Fase">
              <RotateCcw className="w-3.5 h-3.5" />
            </PixelButton>
          </AccessibleTooltip>

          <AccessibleTooltip content={muted ? 'Ativar Som' : 'Silenciar'}>
            <PixelButton
              tone={muted ? 'rose' : 'default'}
              size="xs"
              onClick={handleToggleMute}
              aria-label={muted ? 'Ativar Som' : 'Silenciar'}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </PixelButton>
          </AccessibleTooltip>

          {uiPhase !== 'title' && (
            <AccessibleTooltip content="Pausar / Continuar (P)">
              <PixelButton
                tone={uiPhase === 'paused' ? 'gold' : 'default'}
                size="xs"
                onClick={() => setUiPhase((p) => (p === 'paused' ? 'playing' : 'paused'))}
                aria-label="Pausar ou continuar"
              >
                {uiPhase === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </PixelButton>
            </AccessibleTooltip>
          )}

          {onExit && (
            <AccessibleTooltip content="Sair do Jogo">
              <PixelButton tone="rose" size="xs" onClick={handleExitGame} aria-label="Sair do Jogo">
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </PixelButton>
            </AccessibleTooltip>
          )}
        </div>
      </div>

      {/* Temple Canvas Container — fits 920:560 cleanly in both portrait & landscape */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center [container-type:size]">
      <div
        className="relative border-[3px] overflow-hidden shrink-0"
        style={{
          width: 'min(100cqw, calc(100cqh * 920 / 560), 880px)',
          height: 'min(100cqh, calc(100cqw * 560 / 920), calc(880px * 560 / 920))',
          backgroundColor: QUIME_PALETTE.inkDeep,
          borderColor: QUIME_PALETTE.uiAmber,
          boxShadow: `6px 6px 0 ${QUIME_PALETTE.inkDeep}`,
        }}
      >
        <canvas
          ref={canvasRef}
          width={FW_WIDTH}
          height={FW_HEIGHT}
          style={{ imageRendering: 'pixelated' }}
          className="w-full h-full block"
        />

        {/* Title Screen Overlay */}
        {uiPhase === 'title' && (
          <div
            className="absolute inset-0 flex items-start sm:items-center justify-center p-2 sm:p-4 z-20 overflow-y-auto"
            style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.88) }}
          >
            <PixelPanel tone="amber" className="w-full max-w-lg text-center space-y-2.5 sm:space-y-3 my-auto">
              <div className="flex items-center justify-center gap-3">
                <div
                  className="w-10 h-10 border-2 flex items-center justify-center"
                  style={{
                    backgroundColor: QUIME_PALETTE.fire[0],
                    borderColor: QUIME_PALETTE.fire[2],
                    color: QUIME_PALETTE.fire[3],
                  }}
                >
                  <Flame className="w-5 h-5" />
                </div>
                <div
                  className="w-10 h-10 border-2 flex items-center justify-center"
                  style={{
                    backgroundColor: QUIME_PALETTE.water[0],
                    borderColor: QUIME_PALETTE.water[2],
                    color: QUIME_PALETTE.water[3],
                  }}
                >
                  <Droplets className="w-5 h-5" />
                </div>
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-wider uppercase" style={{ color: QUIME_PALETTE.uiGold }}>
                SHARKLAVA E BOYGIRL
              </h2>
              <p className="text-[11px] leading-relaxed" style={{ color: QUIME_PALETTE.uiCream }}>
                Templo Elemental · 8 fases cooperativas com lava, água, ácido, portais, botões temporizados e elevadores.
              </p>

              {/* Stage selector with earned star ratings */}
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                {ALL_FIRE_WATER_LEVELS.map((lvl, idx) => {
                  const stars = bestStars[lvl.id] || 0;
                  const active = levelIdx === idx;
                  return (
                    <PixelButton
                      key={lvl.id}
                      tone={active ? 'gold' : 'default'}
                      active={active}
                      size="xs"
                      onClick={() => {
                        setLevelIdx(idx);
                        stateRef.current = createFireWaterState(idx);
                        sfxRef.current?.click();
                      }}
                      className="flex-col py-1"
                    >
                      <span>Fase {lvl.id}</span>
                      <span className="inline-flex items-center gap-0.5 text-[9px] leading-none">
                        {[1, 2, 3].map((n) => (
                          <Star
                            key={n}
                            className="w-2.5 h-2.5"
                            style={{
                              color:
                                n <= stars
                                  ? active
                                    ? QUIME_PALETTE.inkDeep
                                    : QUIME_PALETTE.uiGold
                                  : active
                                    ? QUIME_PALETTE.inkUmber
                                    : QUIME_PALETTE.uiBorderMid,
                              fill:
                                n <= stars
                                  ? active
                                    ? QUIME_PALETTE.inkDeep
                                    : QUIME_PALETTE.uiGold
                                  : 'transparent',
                            }}
                          />
                        ))}
                      </span>
                    </PixelButton>
                  );
                })}
              </div>
              <p className="text-[11px]" style={{ color: QUIME_PALETTE.uiGold }}>
                {currentDef.subtitle}
              </p>

              {/* Guest Partner Picker */}
              <PixelPanel tone="sky" noPadding className="p-2.5 text-left">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[10px] font-bold flex items-center gap-1" style={{ color: QUIME_PALETTE.water[4] }}>
                    <Droplets className="w-3.5 h-3.5" /> Parceiro da Água (P2)
                  </span>
                  <span className="text-[10px] font-bold" style={{ color: QUIME_PALETTE.fire[3] }}>
                    P1 (Fogo): {fireDisplayName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {allGuests.map((guest) => {
                    const selected = guest.id === activeGuest.id;
                    return (
                      <PixelButton
                        key={guest.id}
                        tone={selected ? 'sky' : 'default'}
                        active={selected}
                        size="xs"
                        onClick={() => {
                          setSelectedGuestId(guest.id);
                          sfxRef.current?.click();
                        }}
                      >
                        <span
                          className="w-2.5 h-2.5 border shrink-0"
                          style={{ backgroundColor: guest.avatar.shirtColor, borderColor: QUIME_PALETTE.inkDeep }}
                        />
                        <span className="truncate max-w-[110px]">{guest.name}</span>
                      </PixelButton>
                    );
                  })}
                </div>
              </PixelPanel>

              <PixelPanel tone="default" noPadding className="grid grid-cols-2 gap-2 text-left text-[10px] p-2.5">
                <div style={{ color: QUIME_PALETTE.fire[3] }}>
                  <strong>{fireDisplayName} (Fogo):</strong> Setas ← → ↑ · <strong>↓ / Shift</strong> Dash Ígneo
                </div>
                <div style={{ color: QUIME_PALETTE.water[3] }}>
                  <strong>{waterDisplayName} (Água):</strong> W A D · <strong>S / E</strong> Bolha Flutuante
                </div>
              </PixelPanel>

              <div className="flex flex-wrap gap-2 pt-1">
                <PixelButton
                  data-start="true"
                  tone="gold"
                  size="md"
                  className="flex-1"
                  onClick={() => {
                    setSabotageMode(false);
                    setSabotageWinner(null);
                    startLevel(levelIdx);
                  }}
                >
                  <Play className="w-4 h-4 fill-current" />
                  JOGAR FASE {ALL_FIRE_WATER_LEVELS[levelIdx].id}
                </PixelButton>
                <AccessibleTooltip
                  title="Modo Sabotagem (2P Competitivo)"
                  content="Quem pegar o Cristal Central primeiro vence! Alavancas desaceleram o oponente."
                  side="top"
                >
                  <PixelButton
                    tone="violet"
                    size="md"
                    onClick={() => {
                      setSabotageMode(true);
                      setSabotageWinner(null);
                      startLevel(levelIdx);
                    }}
                  >
                    <Swords className="w-4 h-4" />
                    Sabotagem 2P
                  </PixelButton>
                </AccessibleTooltip>
                <PixelButton
                  tone="emerald"
                  size="md"
                  onClick={() => {
                    setSabotageMode(false);
                    setSabotageWinner(null);
                    startRandomLevel();
                  }}
                >
                  <Shuffle className="w-4 h-4" />
                  Aleatória
                </PixelButton>
              </div>
            </PixelPanel>
          </div>
        )}

        {/* Pause Modal */}
        {uiPhase === 'paused' && (
          <div
            className="absolute inset-0 flex items-start sm:items-center justify-center z-20 p-2 sm:p-4 overflow-y-auto"
            style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.82) }}
          >
            <PixelPanel tone="gold" className="w-full max-w-xs text-center space-y-3 my-auto">
              <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiGold }}>
                Templo Pausado
              </h3>
              <div className="flex flex-col gap-2">
                <PixelButton tone="gold" size="md" onClick={() => setUiPhase('playing')}>
                  Continuar
                </PixelButton>
                <PixelButton tone="default" size="sm" onClick={restartCurrentLevel}>
                  Reiniciar Fase
                </PixelButton>
                <PixelButton tone="default" size="sm" onClick={() => setUiPhase('title')}>
                  Escolher Fase
                </PixelButton>
                {onExit && (
                  <PixelButton tone="rose" size="sm" onClick={handleExitGame}>
                    <LogOut className="w-3.5 h-3.5" />
                    Sair do Jogo
                  </PixelButton>
                )}
              </div>
            </PixelPanel>
          </div>
        )}

        {/* Game Over Modal */}
        {uiPhase === 'gameover' && (
          <div
            className="absolute inset-0 flex items-start sm:items-center justify-center z-20 p-2 sm:p-4 overflow-y-auto"
            style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.84) }}
          >
            <PixelPanel tone="rose" className="w-full max-w-sm text-center space-y-3 my-auto">
              <h3 className="text-base font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiRose }}>
                ELEMENTO DISSIPADO!
              </h3>
              <p className="text-xs" style={{ color: QUIME_PALETTE.uiCream }}>
                {hudStats.deathReason}
              </p>
              <div className="flex gap-2 pt-1">
                <PixelButton tone="rose" size="md" className="flex-1" onClick={restartCurrentLevel}>
                  Tentar Novamente (R)
                </PixelButton>
                <PixelButton tone="default" size="md" onClick={() => setUiPhase('title')}>
                  Fases
                </PixelButton>
              </div>
            </PixelPanel>
          </div>
        )}

        {/* Victory Modal with Star Classification */}
        {uiPhase === 'victory' && (
          <div
            className="absolute inset-0 flex items-start sm:items-center justify-center z-20 p-2 sm:p-4 overflow-y-auto"
            style={{ backgroundColor: hexWithAlpha(QUIME_PALETTE.inkDeep, 0.84) }}
          >
            <PixelPanel tone="emerald" className="w-full max-w-sm text-center space-y-3 my-auto">
              <Trophy className="w-8 h-8 mx-auto" style={{ color: QUIME_PALETTE.uiGold }} />
              <h3 className="text-base font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiEmerald }}>
                {sabotageWinner
                  ? sabotageWinner === 'fire'
                    ? 'FOGO CONQUISTOU O CRISTAL!'
                    : 'ÁGUA CONQUISTOU O CRISTAL!'
                  : 'TEMPLO CONCLUÍDO!'}
              </h3>

              <div
                className="flex items-center justify-center gap-2"
                aria-label={`Classificação ${earnedStars} de 3 estrelas`}
              >
                {[1, 2, 3].map((n) => (
                  <Star
                    key={n}
                    className="w-6 h-6"
                    style={{
                      color: n <= earnedStars ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiBorderMid,
                      fill: n <= earnedStars ? QUIME_PALETTE.uiGold : 'transparent',
                    }}
                  />
                ))}
              </div>
              <p className="text-[10px]" style={{ color: QUIME_PALETTE.uiGold }}>
                {earnedStars === 3
                  ? '★★★ Perfeito! Todas as gemas em tempo recorde!'
                  : earnedStars === 2
                    ? '★★ Excelente! Colete todas as gemas em até 60s para ★★★.'
                    : '★ Concluído! Colete mais gemas para melhorar sua nota.'}
              </p>

              <PixelPanel tone="default" noPadding className="grid grid-cols-3 gap-2 p-2.5">
                <div>
                  <div className="text-[9px]" style={{ color: QUIME_PALETTE.uiMuted }}>Tempo</div>
                  <div className="text-xs font-bold" style={{ color: QUIME_PALETTE.uiCream }}>{hudStats.time.toFixed(1)}s</div>
                </div>
                <div>
                  <div className="text-[9px]" style={{ color: QUIME_PALETTE.uiMuted }}>Gemas</div>
                  <div className="text-xs font-bold" style={{ color: QUIME_PALETTE.uiGold }}>
                    {hudStats.gems}/{hudStats.totalGems}
                  </div>
                </div>
                <div>
                  <div className="text-[9px]" style={{ color: QUIME_PALETTE.uiMuted }}>Nota</div>
                  <div className="text-xs font-bold" style={{ color: QUIME_PALETTE.uiEmerald }}>
                    {rank} ({'★'.repeat(earnedStars)})
                  </div>
                </div>
              </PixelPanel>

              <div className="flex flex-wrap gap-2 pt-1">
                {randomDef ? (
                  <PixelButton tone="emerald" size="md" className="flex-1" onClick={() => startRandomLevel()}>
                    <Shuffle className="w-4 h-4" />
                    Nova Aleatória
                  </PixelButton>
                ) : levelIdx < ALL_FIRE_WATER_LEVELS.length - 1 ? (
                  <PixelButton tone="emerald" size="md" className="flex-1" onClick={() => startLevel(levelIdx + 1)}>
                    Próxima Fase
                    <ChevronRight className="w-4 h-4" />
                  </PixelButton>
                ) : (
                  <PixelButton tone="gold" size="md" className="flex-1" onClick={() => startRandomLevel()}>
                    <Shuffle className="w-4 h-4" />
                    Fase Aleatória
                  </PixelButton>
                )}
                <PixelButton tone="default" size="md" onClick={() => setUiPhase('title')}>
                  Menu
                </PixelButton>
                {onExit && (
                  <PixelButton tone="rose" size="md" onClick={handleExitGame}>
                    <LogOut className="w-3.5 h-3.5" />
                    Sair
                  </PixelButton>
                )}
              </div>
            </PixelPanel>
          </div>
        )}
      </div>
      </div>

      {/* Bottom concise controls legend (hidden on mobile where VirtualGameControls is active) */}
      <div
        className="hidden sm:flex mt-2 flex-wrap items-center justify-center gap-4 text-[10px] shrink-0"
        style={{ color: QUIME_PALETTE.uiMuted }}
      >
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: QUIME_PALETTE.fire[2] }} /> {fireDisplayName} (Fogo): Setas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: QUIME_PALETTE.water[3] }} /> {waterDisplayName} (Água): WASD
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: QUIME_PALETTE.grass[3] }} /> Ácido & Slimes: Perigo
        </span>
        <span>Tab/Q/E: Trocar (1P) · R: Reiniciar · P: Pausar</span>
      </div>
    </div>
  );
};
