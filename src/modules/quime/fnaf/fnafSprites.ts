import type {
  FnafAnimatronicId,
  FnafCustomPropKind,
  FnafCustomPropPlacement,
} from './fnafTypes';

export type FnafSpritePose =
  | 'idle'
  | 'walk'
  | 'cam_stare'
  | 'window'
  | 'slumped'
  | 'sprint'
  | 'blackout_eyes';

export interface FnafWorldSpriteOptions {
  pose?: FnafSpritePose;
  step?: number;
  alpha?: number;
  stage?: number;
}

export interface FnafDynamicPropState {
  leftDoorClosed?: boolean;
  rightDoorClosed?: boolean;
  leftLightOn?: boolean;
  rightLightOn?: boolean;
  ventSealed?: boolean;
  fanOn?: boolean;
  foxyStage?: number;
  musicBoxCharge?: number;
  shiftActive?: boolean;
  blackout?: boolean;
}

export interface FnafCctvFilterOptions {
  camCode: string;
  camName: string;
  audioOnly?: boolean;
  kitchenActive?: boolean;
  videoFault?: boolean;
  gentleMode?: boolean;
  movementGlitch?: boolean;
}

interface AnimatronicPalette7 {
  outline: string;
  deepShadow: string;
  dark: string;
  primary: string;
  highlight: string;
  specular: string;
  muzzle: string;
  muzzleShadow: string;
  eye: string;
  eyeGlow: string;
  accent: string;
  accentDark: string;
  accentLight: string;
  bgPortrait: string;
}

const ENDO_DARK = '#252A34';
const ENDO_MID = '#64748B';
const ENDO_LIGHT = '#94A3B8';
const ENDO_SPEC = '#E2E8F0';

const PALETTES: Record<FnafAnimatronicId, AnimatronicPalette7> = {
  freddy: {
    outline: '#160D09',
    deepShadow: '#341B0F',
    dark: '#542D19',
    primary: '#7A4628',
    highlight: '#9E623D',
    specular: '#BD8158',
    muzzle: '#C79265',
    muzzleShadow: '#9E6D45',
    eye: '#38BDF8',
    eyeGlow: '#A5F3FC',
    accent: '#15141E',
    accentDark: '#0B0A10',
    accentLight: '#3B3852',
    bgPortrait: '#19121C',
  },
  bonnie: {
    outline: '#120F29',
    deepShadow: '#231D4F',
    dark: '#3A3378',
    primary: '#5750A3',
    highlight: '#7B74C7',
    specular: '#A29CE3',
    muzzle: '#B7B1EB',
    muzzleShadow: '#8D86C9',
    eye: '#E11D48',
    eyeGlow: '#FDA4AF',
    accent: '#DC2626',
    accentDark: '#991B1B',
    accentLight: '#FCA5A5',
    bgPortrait: '#131429',
  },
  chica: {
    outline: '#211505',
    deepShadow: '#734F08',
    dark: '#B3800E',
    primary: '#E6B31E',
    highlight: '#FACC43',
    specular: '#FEF08A',
    muzzle: '#EA6A15',
    muzzleShadow: '#B84B09',
    eye: '#D946EF',
    eyeGlow: '#F5D0FE',
    accent: '#F8FAFC',
    accentDark: '#CBD5E1',
    accentLight: '#9333EA',
    bgPortrait: '#21190F',
  },
  foxy: {
    outline: '#1D0909',
    deepShadow: '#470E0D',
    dark: '#751C18',
    primary: '#A82F29',
    highlight: '#CF4D44',
    specular: '#E8776D',
    muzzle: '#C78F62',
    muzzleShadow: '#99663F',
    eye: '#FACC15',
    eyeGlow: '#FEF08A',
    accent: '#5C3A21',
    accentDark: '#3B2413',
    accentLight: '#7D5130',
    bgPortrait: '#210F13',
  },
  puppet: {
    outline: '#07060C',
    deepShadow: '#0E0D16',
    dark: '#151320',
    primary: '#1E1C2B',
    highlight: '#2E2B42',
    specular: '#464263',
    muzzle: '#F7F5EE',
    muzzleShadow: '#D6D2C7',
    eye: '#FFFFFF',
    eyeGlow: '#F8FAFC',
    accent: '#DC2626',
    accentDark: '#991B1B',
    accentLight: '#9333EA',
    bgPortrait: '#0F0E19',
  },
  golden_freddy: {
    outline: '#171105',
    deepShadow: '#4F3708',
    dark: '#8C6312',
    primary: '#C79626',
    highlight: '#E3B646',
    specular: '#F7D779',
    muzzle: '#DFB248',
    muzzleShadow: '#AD8224',
    eye: '#FFFFFF',
    eyeGlow: '#FFFFFF',
    accent: '#13172E',
    accentDark: '#0A0C1A',
    accentLight: '#2A3361',
    bgPortrait: '#16130B',
  },
  springtrap: {
    outline: '#12150A',
    deepShadow: '#282E10',
    dark: '#47501D',
    primary: '#6B7433',
    highlight: '#8B9547',
    specular: '#A8B35F',
    muzzle: '#7D8741',
    muzzleShadow: '#555E26',
    eye: '#CBD5E1',
    eyeGlow: '#F8FAFC',
    accent: '#7F1D1D',
    accentDark: '#450A0A',
    accentLight: '#B91C1C',
    bgPortrait: '#12170F',
  },
};

const WORLD_SPRITE_W = 64;
const WORLD_SPRITE_H = 72;
const WORLD_FOOT_ANCHOR_Y = 68;
const PORTRAIT_SIZE = 96;

const worldSpriteCache = new Map<string, HTMLCanvasElement>();
const portraitDataUrlCache: Partial<Record<FnafAnimatronicId, string>> = {};

/**
 * Mini fonte bitmap pixel-art (5px de altura, 100% nítida sem anti-aliasing de browser)
 * para placas, pôsteres, letreiros e babador da Chica.
 */
const MINI_FONT_5PX: Readonly<Record<string, readonly string[]>> = {
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['011', '100', '100', '100', '011'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['011', '100', '101', '101', '011'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '010'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['10001', '11011', '10101', '10001', '10001'],
  N: ['1001', '1101', '1011', '1001', '1001'],
  O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'],
  Q: ['010', '101', '101', '011', '001'],
  R: ['110', '101', '110', '101', '101'],
  S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['10001', '10001', '10101', '11011', '10001'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['110', '001', '010', '100', '111'],
  '3': ['110', '001', '010', '001', '110'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '110', '001', '110'],
  '6': ['011', '100', '110', '101', '010'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['010', '101', '010', '101', '010'],
  '9': ['010', '101', '011', '001', '110'],
  '!': ['1', '1', '1', '0', '1'],
  "'": ['1', '1', '0', '0', '0'],
  '.': ['0', '0', '0', '0', '1'],
  '-': ['000', '000', '111', '000', '000'],
  '/': ['001', '001', '010', '100', '100'],
  ':': ['0', '1', '0', '1', '0'],
  ' ': ['00', '00', '00', '00', '00'],
};

export function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }
  return canvas;
}

export function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), rw, rh);
}

/**
 * Grade lógica 2x (1 unidade lógica = 2x2 pixels reais).
 */
function g2(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gw: number,
  gh: number,
  color: string
): void {
  px(ctx, gx * 2, gy * 2, gw * 2, gh * 2, color);
}

/**
 * Dithering xadrez fino de 1px ou 2px para transições de pelagem, penumbra e desgaste.
 */
export function ditherArea(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  cell = 1,
  parity = 0
): void {
  ctx.fillStyle = color;
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  const x1 = x0 + Math.round(w);
  const y1 = y0 + Math.round(h);
  const step = Math.max(1, Math.round(cell));
  for (let py = y0; py < y1; py += step) {
    const rowIdx = Math.floor((py - y0) / step);
    for (let px0 = x0; px0 < x1; px0 += step) {
      const colIdx = Math.floor((px0 - x0) / step);
      if ((rowIdx + colIdx + parity) % 2 === 0) {
        ctx.fillRect(px0, py, Math.min(step, x1 - px0), Math.min(step, y1 - py));
      }
    }
  }
}

export function measureMiniPixelText(text: string, scale = 1): number {
  const upper = text.toUpperCase();
  const s = Math.max(1, Math.round(scale));
  let total = 0;
  for (let i = 0; i < upper.length; i += 1) {
    const glyph = MINI_FONT_5PX[upper[i]] ?? MINI_FONT_5PX[' '];
    total += glyph[0].length * s;
    if (i < upper.length - 1) total += s;
  }
  return total;
}

export function drawMiniPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  scale: number,
  color: string,
  align: 'left' | 'center' | 'right' = 'left'
): void {
  const upper = text.toUpperCase();
  const s = Math.max(1, Math.round(scale));
  const totalW = measureMiniPixelText(upper, s);
  let cursorX =
    align === 'center'
      ? Math.round(x - totalW / 2)
      : align === 'right'
        ? Math.round(x - totalW)
        : Math.round(x);
  const baseY = Math.round(y);

  ctx.fillStyle = color;
  for (let i = 0; i < upper.length; i += 1) {
    const glyph = MINI_FONT_5PX[upper[i]] ?? MINI_FONT_5PX[' '];
    const gw = glyph[0].length;
    for (let row = 0; row < glyph.length; row += 1) {
      const bits = glyph[row];
      for (let col = 0; col < gw; col += 1) {
        if (bits[col] === '1') {
          ctx.fillRect(cursorX + col * s, baseY + row * s, s, s);
        }
      }
    }
    cursorX += (gw + 1) * s;
  }
}

function clamp01(val: number): number {
  if (val < 0) return 0;
  if (val > 1) return 1;
  return val;
}

function drawOvalFootShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number): void {
  px(ctx, cx - rx, cy - 1, rx * 2, 3, 'rgba(8, 6, 14, 0.22)');
  px(ctx, cx - rx + 3, cy - 2, (rx - 3) * 2, 5, 'rgba(8, 6, 14, 0.36)');
  px(ctx, cx - rx + 7, cy - 1, Math.max(4, (rx - 7) * 2), 3, 'rgba(5, 4, 10, 0.45)');
}

function drawEndoJoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  px(ctx, x, y, w, h, ENDO_DARK);
  if (w >= 3 && h >= 2) {
    px(ctx, x + 1, y, w - 2, h, ENDO_MID);
    px(ctx, x + 1, y, Math.max(1, w - 3), 1, ENDO_LIGHT);
    px(ctx, x + Math.floor(w / 2), y + Math.floor(h / 2), 1, 1, ENDO_SPEC);
  } else {
    px(ctx, x, y, Math.max(1, w - 1), Math.max(1, h - 1), ENDO_LIGHT);
  }
}

function drawTeethRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  toothW: number,
  toothH: number,
  toothColor: string,
  gap = 1
): void {
  for (let i = 0; i < count; i += 1) {
    const tx = x + i * (toothW + gap);
    px(ctx, tx, y, toothW, toothH, toothColor);
    if (toothH >= 2) {
      px(ctx, tx, y, Math.max(1, toothW - 1), 1, '#FFFFFF');
    }
  }
}

function drawShadedLimbSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  p: AnimatronicPalette7
): void {
  px(ctx, x, y, w, h, p.outline);
  if (w <= 2 || h <= 2) return;
  px(ctx, x + 1, y + 1, w - 2, h - 2, p.dark);
  if (w >= 5) {
    px(ctx, x + 2, y + 1, w - 3, h - 2, p.primary);
    px(ctx, x + 2, y + 1, Math.max(1, Math.floor((w - 3) * 0.5)), h - 3, p.highlight);
    ditherArea(ctx, x + 1, y + 1, 1, h - 2, p.deepShadow, 1, 0);
  }
}

function drawMrCupcakeMini(
  ctx: CanvasRenderingContext2D,
  plateX: number,
  plateY: number,
  stepFrame: number
): void {
  // Prato prateado
  px(ctx, plateX, plateY + 8, 10, 2, '#475569');
  px(ctx, plateX + 1, plateY + 8, 8, 1, '#E2E8F0');
  // Forminha marrom frisada
  px(ctx, plateX + 2, plateY + 5, 6, 3, '#78350F');
  px(ctx, plateX + 3, plateY + 5, 1, 3, '#B45309');
  px(ctx, plateX + 5, plateY + 5, 1, 3, '#B45309');
  px(ctx, plateX + 7, plateY + 5, 1, 3, '#92400E');
  // Cobertura rosa com brilho
  px(ctx, plateX + 1, plateY + 2, 8, 4, '#831843');
  px(ctx, plateX + 2, plateY + 2, 6, 3, '#EC4899');
  px(ctx, plateX + 3, plateY + 1, 4, 2, '#F472B6');
  px(ctx, plateX + 3, plateY + 1, 2, 1, '#FBCFE8');
  // Olhos amarelos vivos + dentinho
  px(ctx, plateX + 2, plateY + 3, 2, 2, '#FACC15');
  px(ctx, plateX + 6, plateY + 3, 2, 2, '#FACC15');
  px(ctx, plateX + 3, plateY + 4, 1, 1, '#0F172A');
  px(ctx, plateX + 6, plateY + 4, 1, 1, '#0F172A');
  px(ctx, plateX + 4, plateY + 5, 2, 1, '#FFFFFF');
  // Vela listrada vermelha/branca + chama acesa
  px(ctx, plateX + 4, plateY - 2, 2, 3, '#F8FAFC');
  px(ctx, plateX + 4, plateY - 1, 2, 1, '#EF4444');
  const flameShift = stepFrame % 2 === 0 ? 0 : 1;
  px(ctx, plateX + 4, plateY - 5, 2, 3, '#F97316');
  px(ctx, plateX + 4 + flameShift, plateY - 4, 1, 2, '#FEF08A');
}

/**
 * Renderiza o animatrônico em alta definição pixel-art 64x72 (grade lógica 32x36 em 2x + detalhes finos de 1px).
 * Mantém a silhueta principal entre x=8..55 em pose 'idle'/'slumped' para caber perfeitamente também em tiles 48x96.
 */
function paintAnimatronic64x72(
  ctx: CanvasRenderingContext2D,
  id: FnafAnimatronicId,
  pose: FnafSpritePose,
  stepFrame: number
): void {
  ctx.imageSmoothingEnabled = false;
  const p = PALETTES[id];

  // Pose especial de blecaute do Freddy: olhos cintilantes de Toreador March na escuridão
  if (pose === 'blackout_eyes') {
    const blinkOn = stepFrame % 2 === 0;
    px(ctx, 20, 12, 24, 22, 'rgba(14, 11, 19, 0.56)');
    px(ctx, 24, 4, 16, 8, 'rgba(10, 9, 15, 0.5)');
    if (blinkOn) {
      px(ctx, 23, 18, 6, 5, 'rgba(56, 189, 248, 0.35)');
      px(ctx, 35, 18, 6, 5, 'rgba(56, 189, 248, 0.35)');
      px(ctx, 24, 19, 4, 3, '#7FF9FF');
      px(ctx, 36, 19, 4, 3, '#7FF9FF');
      px(ctx, 25, 20, 2, 2, '#FFFFFF');
      px(ctx, 37, 20, 2, 2, '#FFFFFF');
      px(ctx, 24, 24, 16, 3, 'rgba(199, 146, 101, 0.38)');
      drawTeethRow(ctx, 27, 28, 4, 2, 2, 'rgba(226, 232, 240, 0.42)', 1);
    } else {
      px(ctx, 25, 20, 2, 1, '#0284C7');
      px(ctx, 37, 20, 2, 1, '#0284C7');
    }
    return;
  }

  const isCamStare = pose === 'cam_stare';
  const isWindow = pose === 'window';
  const isMenacingStare = isCamStare || isWindow;
  const isSlumped =
    pose === 'slumped' ||
    (id === 'golden_freddy' && pose !== 'walk' && pose !== 'sprint');
  const isSprint = pose === 'sprint';
  const isWalk = pose === 'walk' || isSprint;
  const bobY = isWalk && stepFrame % 2 === 1 ? -2 : 0;
  const leftLegY = isWalk ? (stepFrame % 2 === 0 ? -2 : 0) : 0;
  const rightLegY = isWalk ? (stepFrame % 2 === 1 ? -2 : 0) : 0;

  drawOvalFootShadow(ctx, 32, WORLD_FOOT_ANCHOR_Y, isSlumped ? 21 : 17);

  // =========================================================================
  // 1) THE PUPPET (MARIONETTE) — silhueta longa, esguia, máscara de porcelana
  // =========================================================================
  if (id === 'puppet') {
    const py = bobY;

    // Pernas esguias pretas + listras brancas horizontais nítidas nas canelas
    const lx = 25;
    const rx = 35;
    px(ctx, lx, 44 + leftLegY, 4, 24, p.outline);
    px(ctx, lx + 1, 44 + leftLegY, 2, 23, p.primary);
    px(ctx, rx, 44 + rightLegY, 4, 24, p.outline);
    px(ctx, rx + 1, 44 + rightLegY, 2, 23, p.primary);
    for (let sy = 53; sy <= 63; sy += 3) {
      px(ctx, lx + 1, sy + leftLegY, 2, 1, p.muzzle);
      px(ctx, lx + 2, sy + leftLegY, 1, 1, p.muzzleShadow);
      px(ctx, rx + 1, sy + rightLegY, 2, 1, p.muzzle);
      px(ctx, rx + 2, sy + rightLegY, 1, 1, p.muzzleShadow);
    }
    // Pés pontudos finos
    px(ctx, lx - 1, 66 + leftLegY, 5, 2, p.outline);
    px(ctx, rx, 66 + rightLegY, 5, 2, p.outline);

    // Tronco longo e estreito com 3 botões brancos no tórax
    px(ctx, 26, 26 + py, 12, 19, p.outline);
    px(ctx, 27, 27 + py, 10, 17, p.primary);
    px(ctx, 28, 28 + py, 2, 14, p.highlight);
    ditherArea(ctx, 34, 28 + py, 2, 14, p.deepShadow, 1, 0);
    // Cintura afilada
    px(ctx, 26, 40 + py, 1, 5, 'rgba(0,0,0,0)');
    // 3 botões brancos verticais
    for (let bi = 0; bi < 3; bi += 1) {
      const by = 30 + bi * 4 + py;
      px(ctx, 31, by, 2, 2, p.muzzle);
      px(ctx, 32, by + 1, 1, 1, p.muzzleShadow);
    }

    // Pescoço fino listrado
    px(ctx, 30, 23 + py, 4, 4, p.outline);
    px(ctx, 31, 24 + py, 2, 1, p.muzzle);

    // Braços longos arqueados + listras horizontais brancas nos antebraços + 3 dedos finos pontiagudos
    const armSpread = isMenacingStare ? 1 : 0;
    // Braço esquerdo visual
    px(ctx, 19 - armSpread, 27 + py, 7, 3, p.outline);
    px(ctx, 20 - armSpread, 28 + py, 6, 2, p.primary);
    px(ctx, 17 - armSpread, 29 + py, 4, 19, p.outline);
    px(ctx, 18 - armSpread, 29 + py, 2, 18, p.primary);
    // Braço direito visual
    px(ctx, 38 + armSpread, 27 + py, 7, 3, p.outline);
    px(ctx, 38 + armSpread, 28 + py, 6, 2, p.primary);
    px(ctx, 43 + armSpread, 29 + py, 4, 19, p.outline);
    px(ctx, 44 + armSpread, 29 + py, 2, 18, p.primary);
    // Listras nos antebraços
    for (let ay = 38; ay <= 46; ay += 3) {
      px(ctx, 18 - armSpread, ay + py, 2, 1, p.muzzle);
      px(ctx, 44 + armSpread, ay + py, 2, 1, p.muzzle);
    }
    // Mãos longas de 3 dedos finos pontiagudos (1px cada)
    const lhX = 16 - armSpread;
    const rhX = 43 + armSpread;
    px(ctx, lhX + 1, 48 + py, 3, 2, p.primary);
    px(ctx, lhX, 50 + py, 1, 5, p.outline);
    px(ctx, lhX + 2, 50 + py, 1, 6, p.outline);
    px(ctx, lhX + 4, 50 + py, 1, 4, p.outline);
    px(ctx, lhX, 50 + py, 1, 4, p.muzzle);
    px(ctx, lhX + 2, 50 + py, 1, 5, p.muzzle);
    px(ctx, lhX + 4, 50 + py, 1, 3, p.muzzle);

    px(ctx, rhX + 1, 48 + py, 3, 2, p.primary);
    px(ctx, rhX, 50 + py, 1, 4, p.outline);
    px(ctx, rhX + 2, 50 + py, 1, 6, p.outline);
    px(ctx, rhX + 4, 50 + py, 1, 5, p.outline);
    px(ctx, rhX, 50 + py, 1, 3, p.muzzle);
    px(ctx, rhX + 2, 50 + py, 1, 5, p.muzzle);
    px(ctx, rhX + 4, 50 + py, 1, 4, p.muzzle);

    // Cabeça / máscara oval branca de porcelana
    px(ctx, 23, 6 + py, 18, 18, p.outline);
    px(ctx, 25, 5 + py, 14, 1, p.outline);
    px(ctx, 26, 24 + py, 12, 1, p.outline);
    px(ctx, 24, 7 + py, 16, 16, p.muzzle);
    px(ctx, 26, 6 + py, 12, 1, p.muzzle);
    // Sombreamento lateral de porcelana
    px(ctx, 24, 9 + py, 1, 12, p.muzzleShadow);
    px(ctx, 39, 9 + py, 1, 12, p.muzzleShadow);
    px(ctx, 27, 7 + py, 8, 2, '#FFFFFF');

    // Fendas oculares curvas negras
    px(ctx, 26, 12 + py, 4, 3, p.outline);
    px(ctx, 25, 13 + py, 1, 1, p.outline);
    px(ctx, 34, 12 + py, 4, 3, p.outline);
    px(ctx, 38, 13 + py, 1, 1, p.outline);
    if (isMenacingStare) {
      px(ctx, 27, 13 + py, 1, 1, '#FFFFFF');
      px(ctx, 36, 13 + py, 1, 1, '#FFFFFF');
    }

    // Trilhas roxas de lágrimas descendo até o sorriso largo esculpido
    px(ctx, 27, 15 + py, 2, 6, '#7E22CE');
    px(ctx, 28, 15 + py, 1, 5, '#A855F7');
    px(ctx, 35, 15 + py, 2, 6, '#7E22CE');
    px(ctx, 35, 15 + py, 1, 5, '#A855F7');

    // Bochechas vermelhas circulares
    px(ctx, 24, 15 + py, 3, 3, p.accent);
    px(ctx, 25, 15 + py, 1, 1, '#FCA5A5');
    px(ctx, 37, 15 + py, 3, 3, p.accent);
    px(ctx, 38, 15 + py, 1, 1, '#FCA5A5');

    // Sorriso largo esculpido
    px(ctx, 26, 19 + py, 1, 2, p.outline);
    px(ctx, 37, 19 + py, 1, 2, p.outline);
    px(ctx, 27, 20 + py, 10, 2, p.outline);
    px(ctx, 30, 19 + py, 4, 1, p.accentDark);
    return;
  }

  // =========================================================================
  // 2) GOLDEN FREDDY / POSTURA CAÍDA (SLUMPED) — cabeça tombada, fios soltos
  // =========================================================================
  if (isSlumped) {
    // Tronco arriado sentado no chão
    px(ctx, 19, 36, 26, 20, p.outline);
    px(ctx, 20, 37, 24, 18, p.dark);
    px(ctx, 21, 37, 20, 16, p.primary);
    ditherArea(ctx, 21, 38, 4, 14, p.highlight, 1, 0);
    ditherArea(ctx, 39, 40, 4, 13, p.deepShadow, 1, 1);
    // Barriga bege-ouro envelhecida
    px(ctx, 24, 41, 16, 12, p.muzzleShadow);
    px(ctx, 25, 41, 14, 11, p.muzzle);
    // Gravata borboleta azul-escura quase preta
    px(ctx, 27, 38, 10, 3, p.outline);
    px(ctx, 28, 38, 3, 3, p.accent);
    px(ctx, 33, 38, 3, 3, p.accent);
    px(ctx, 31, 39, 2, 2, p.accentLight);

    // Juntas metálicas e fios soltos nos ombros
    drawEndoJoint(ctx, 17, 38, 3, 3);
    drawEndoJoint(ctx, 44, 38, 3, 3);
    px(ctx, 16, 36, 2, 1, '#991B1B');
    px(ctx, 15, 37, 1, 2, ENDO_LIGHT);
    px(ctx, 46, 36, 1, 2, '#991B1B');
    px(ctx, 47, 37, 2, 1, ENDO_SPEC);

    // Braços largados frouxos nas laterais
    drawShadedLimbSegment(ctx, 13, 41, 6, 10, p);
    drawEndoJoint(ctx, 14, 50, 4, 2);
    drawShadedLimbSegment(ctx, 12, 52, 6, 9, p);
    drawShadedLimbSegment(ctx, 45, 41, 6, 10, p);
    drawEndoJoint(ctx, 46, 50, 4, 2);
    drawShadedLimbSegment(ctx, 46, 52, 6, 9, p);

    // Microfone prateado largado no chão ao lado da mão direita
    px(ctx, 9, 62, 5, 2, '#1E293B');
    px(ctx, 13, 61, 3, 4, ENDO_MID);
    px(ctx, 14, 61, 2, 2, ENDO_SPEC);
    px(ctx, 14, 63, 1, 1, ENDO_DARK);

    // Pernas esticadas para frente mostrando solas das patas e juntas de joelho
    drawEndoJoint(ctx, 21, 54, 4, 3);
    drawEndoJoint(ctx, 39, 54, 4, 3);
    drawShadedLimbSegment(ctx, 15, 55, 9, 8, p);
    drawShadedLimbSegment(ctx, 40, 55, 9, 8, p);
    // Solas das patas voltadas para a câmera
    px(ctx, 11, 57, 8, 11, p.outline);
    px(ctx, 12, 58, 6, 9, p.primary);
    px(ctx, 13, 60, 4, 5, p.muzzleShadow);
    px(ctx, 45, 57, 8, 11, p.outline);
    px(ctx, 46, 58, 6, 9, p.primary);
    px(ctx, 47, 60, 4, 5, p.muzzleShadow);

    // Cabeça tombada de lado (+2px para a direita e assimétrica)
    const hx = 22;
    const hy = 16;
    // Orelhas assimétricas pela inclinação
    px(ctx, hx - 4, hy + 1, 6, 6, p.outline);
    px(ctx, hx - 3, hy + 2, 4, 4, p.primary);
    px(ctx, hx + 20, hy + 4, 6, 6, p.outline);
    px(ctx, hx + 21, hy + 5, 4, 4, p.dark);

    // Crânio inclinado
    px(ctx, hx, hy + 2, 22, 17, p.outline);
    px(ctx, hx + 1, hy + 3, 20, 15, p.primary);
    px(ctx, hx + 3, hy + 3, 14, 2, p.highlight);
    ditherArea(ctx, hx + 2, hy + 5, 16, 4, p.highlight, 2, 0);
    ditherArea(ctx, hx + 15, hy + 9, 5, 8, p.dark, 1, 0);

    // Cartola azul-escura quase preta inclinada
    px(ctx, hx + 6, hy - 5, 10, 6, p.outline);
    px(ctx, hx + 7, hy - 4, 8, 5, p.accent);
    px(ctx, hx + 7, hy - 1, 8, 1, p.accentLight);
    px(ctx, hx + 4, hy + 1, 14, 2, p.outline);
    px(ctx, hx + 5, hy + 1, 12, 1, p.accent);

    // Sobrancelhas pesadas + órbitas oculares completamente ocas e negras
    px(ctx, hx + 3, hy + 6, 6, 1, p.outline);
    px(ctx, hx + 13, hy + 7, 6, 1, p.outline);
    px(ctx, hx + 3, hy + 7, 6, 5, '#040407');
    px(ctx, hx + 13, hy + 8, 6, 5, '#040407');

    // Apenas 1 pixel branco brilhante puntiforme no centro (em cam_stare / window)!
    if (isMenacingStare) {
      px(ctx, hx + 6, hy + 9, 1, 1, '#FFFFFF');
      px(ctx, hx + 16, hy + 10, 1, 1, '#FFFFFF');
    }

    // Focinho duplo arredondado + 3 sardas de cada lado + mandíbula frouxa aberta
    px(ctx, hx + 2, hy + 12, 18, 6, p.outline);
    px(ctx, hx + 3, hy + 12, 8, 5, p.muzzle);
    px(ctx, hx + 11, hy + 12, 8, 5, p.muzzleShadow);
    px(ctx, hx + 9, hy + 12, 4, 2, p.outline);
    px(ctx, hx + 10, hy + 12, 1, 1, '#64748B');
    // 3 sardas de cada lado
    px(ctx, hx + 4, hy + 14, 1, 1, p.outline);
    px(ctx, hx + 6, hy + 15, 1, 1, p.outline);
    px(ctx, hx + 5, hy + 16, 1, 1, p.outline);
    px(ctx, hx + 15, hy + 14, 1, 1, p.outline);
    px(ctx, hx + 17, hy + 15, 1, 1, p.outline);
    px(ctx, hx + 16, hy + 16, 1, 1, p.outline);

    // Mandíbula caída
    px(ctx, hx + 4, hy + 18, 14, 5, p.outline);
    px(ctx, hx + 5, hy + 18, 12, 3, '#050508');
    drawTeethRow(ctx, hx + 6, hy + 19, 4, 2, 2, '#D6C887', 1);
    px(ctx, hx + 5, hy + 21, 12, 2, p.dark);
    return;
  }

  // =========================================================================
  // 3) ANATOMIA BÍPEDE DETALHADA (FREDDY, BONNIE, CHICA, FOXY, SPRINGTRAP)
  // =========================================================================
  const leanX = isSprint ? 3 : 0;
  const bodyY = bobY + (isSprint ? 2 : 0);

  // --- QUADRIL & JUNTAS DE ENDOESQUELETO ---
  px(ctx, 22 + leanX, 46 + bodyY, 20, 5, p.outline);
  px(ctx, 23 + leanX, 47 + bodyY, 18, 3, id === 'foxy' ? p.accent : p.dark);
  drawEndoJoint(ctx, 29 + leanX, 45 + bodyY, 6, 2);
  drawEndoJoint(ctx, 24 + leanX, 50 + bodyY, 5, 3);
  drawEndoJoint(ctx, 35 + leanX, 50 + bodyY, 5, 3);

  // --- PERNAS, JOELHOS METÁLICOS & PÉS ---
  const lLegX = 22 + leanX;
  const rLegX = 34 + leanX;

  if (id === 'foxy') {
    // Bermudas marrons rasgadas com rasgos revelando hastes das coxas
    px(ctx, lLegX, 51 + leftLegY, 8, 7, p.outline);
    px(ctx, lLegX + 1, 51 + leftLegY, 6, 5, p.accent);
    px(ctx, lLegX + 2, 52 + leftLegY, 2, 4, p.accentLight);
    px(ctx, lLegX + 1, 56 + leftLegY, 2, 2, p.accentDark);
    px(ctx, lLegX + 5, 56 + leftLegY, 2, 2, p.accentDark);
    px(ctx, lLegX + 3, 54 + leftLegY, 2, 3, ENDO_MID);

    px(ctx, rLegX, 51 + rightLegY, 8, 7, p.outline);
    px(ctx, rLegX + 1, 51 + rightLegY, 6, 5, p.accent);
    px(ctx, rLegX + 2, 52 + rightLegY, 2, 4, p.accentLight);
    px(ctx, rLegX + 2, 56 + rightLegY, 3, 2, p.accentDark);
    px(ctx, rLegX + 4, 54 + rightLegY, 2, 3, ENDO_MID);

    // Joelhos e canelas 100% metálicas expostas do endoesqueleto
    drawEndoJoint(ctx, lLegX + 2, 58 + leftLegY, 4, 3);
    drawEndoJoint(ctx, rLegX + 2, 58 + rightLegY, 4, 3);
    px(ctx, lLegX + 2, 61 + leftLegY, 4, 5, ENDO_DARK);
    px(ctx, lLegX + 3, 61 + leftLegY, 2, 5, ENDO_LIGHT);
    px(ctx, lLegX + 3, 62 + leftLegY, 1, 3, ENDO_SPEC);
    px(ctx, rLegX + 2, 61 + rightLegY, 4, 5, ENDO_DARK);
    px(ctx, rLegX + 3, 61 + rightLegY, 2, 5, ENDO_LIGHT);
    px(ctx, rLegX + 3, 62 + rightLegY, 1, 3, ENDO_SPEC);

    // Pés metálicos de 3 garras
    for (const [fx, fy] of [
      [lLegX, 65 + leftLegY],
      [rLegX, 65 + rightLegY],
    ] as const) {
      px(ctx, fx, fy, 8, 3, ENDO_DARK);
      px(ctx, fx + 1, fy + 1, 2, 2, ENDO_LIGHT);
      px(ctx, fx + 3, fy + 1, 2, 2, ENDO_SPEC);
      px(ctx, fx + 6, fy + 1, 1, 2, ENDO_LIGHT);
    }
  } else {
    // Coxas sombreadas
    drawShadedLimbSegment(ctx, lLegX, 51 + leftLegY, 8, 7, p);
    drawShadedLimbSegment(ctx, rLegX, 51 + rightLegY, 8, 7, p);
    if (id === 'springtrap') {
      // Fendas nas coxas mostrando cabos vermelhos e metal
      px(ctx, lLegX + 3, 53 + leftLegY, 3, 3, '#171A10');
      px(ctx, lLegX + 4, 53 + leftLegY, 1, 3, p.accent);
      px(ctx, rLegX + 2, 54 + rightLegY, 3, 2, '#171A10');
      px(ctx, rLegX + 3, 54 + rightLegY, 2, 1, ENDO_LIGHT);
    }

    // Juntas aparentes dos joelhos
    drawEndoJoint(ctx, lLegX + 1, 57 + leftLegY, 6, 3);
    drawEndoJoint(ctx, rLegX + 1, 57 + rightLegY, 6, 3);

    // Canelas
    drawShadedLimbSegment(ctx, lLegX + 1, 59 + leftLegY, 6, 6, p);
    drawShadedLimbSegment(ctx, rLegX + 1, 59 + rightLegY, 6, 6, p);
    if (id === 'springtrap') {
      px(ctx, rLegX + 2, 61 + rightLegY, 3, 3, ENDO_DARK);
      px(ctx, rLegX + 3, 61 + rightLegY, 1, 3, ENDO_LIGHT);
    }

    // Pés articulados (pés laranjas de 3 garras para Chica; patas de 3 dedos para os demais)
    for (const [fx, fy] of [
      [lLegX - 1, 64 + leftLegY],
      [rLegX - 1, 64 + rightLegY],
    ] as const) {
      if (id === 'chica') {
        px(ctx, fx, fy, 10, 4, p.outline);
        px(ctx, fx + 1, fy + 1, 8, 2, p.muzzle);
        px(ctx, fx + 2, fy + 1, 5, 1, '#FDBA74');
        // 3 garras separadas
        px(ctx, fx + 1, fy + 3, 2, 1, '#F8FAFC');
        px(ctx, fx + 4, fy + 3, 2, 1, '#F8FAFC');
        px(ctx, fx + 7, fy + 3, 2, 1, '#F8FAFC');
      } else {
        px(ctx, fx, fy, 10, 4, p.outline);
        px(ctx, fx + 1, fy + 1, 8, 3, p.primary);
        px(ctx, fx + 2, fy + 1, 6, 1, p.highlight);
        px(ctx, fx + 3, fy + 2, 1, 2, p.outline);
        px(ctx, fx + 6, fy + 2, 1, 2, p.outline);
      }
    }
  }

  // --- TRONCO & DETALHES DE PEITO ---
  const tx = 20 + leanX;
  const ty = 29 + bodyY;
  px(ctx, tx, ty, 24, 17, p.outline);
  px(ctx, tx + 1, ty + 1, 22, 15, p.dark);
  px(ctx, tx + 2, ty + 1, 19, 14, p.primary);
  px(ctx, tx + 3, ty + 1, 15, 2, p.highlight);
  ditherArea(ctx, tx + 2, ty + 3, 3, 11, p.highlight, 1, 0);
  ditherArea(ctx, tx + 19, ty + 3, 3, 12, p.deepShadow, 1, 1);

  if (id === 'freddy' || id === 'bonnie') {
    // Barriga arredondada sombreada + gravata borboleta
    px(ctx, tx + 5, ty + 4, 14, 11, p.muzzleShadow);
    px(ctx, tx + 5, ty + 4, 13, 10, p.muzzle);
    ditherArea(ctx, tx + 6, ty + 12, 11, 2, p.muzzleShadow, 1, 0);
    // Gravata borboleta (preta no Freddy, vermelha viva no Bonnie)
    px(ctx, tx + 7, ty + 1, 10, 4, p.outline);
    px(ctx, tx + 8, ty + 1, 3, 4, p.accent);
    px(ctx, tx + 13, ty + 1, 3, 4, p.accent);
    px(ctx, tx + 8, ty + 1, 2, 1, p.accentLight);
    px(ctx, tx + 14, ty + 1, 2, 1, p.accentLight);
    px(ctx, tx + 11, ty + 2, 2, 2, p.accentDark);
    // Botões pretos sutis no Freddy
    if (id === 'freddy') {
      px(ctx, tx + 11, ty + 7, 2, 2, p.accent);
      px(ctx, tx + 11, ty + 10, 2, 2, p.accent);
    }
  } else if (id === 'chica') {
    // Babador branco detalhado com escrita pixelada "LET'S / EAT" e confetes coloridos
    px(ctx, tx + 4, ty + 1, 16, 12, p.outline);
    px(ctx, tx + 5, ty + 1, 14, 11, '#F8FAFC');
    px(ctx, tx + 5, ty + 10, 14, 2, '#E2E8F0');
    // Micro-letras pixeladas nítidas representando "LET'S / EAT"
    px(ctx, tx + 7, ty + 3, 1, 3, '#D97706');
    px(ctx, tx + 8, ty + 5, 1, 1, '#D97706');
    px(ctx, tx + 10, ty + 3, 2, 1, '#D97706');
    px(ctx, tx + 10, ty + 4, 1, 2, '#D97706');
    px(ctx, tx + 13, ty + 3, 3, 1, '#D97706');
    px(ctx, tx + 14, ty + 4, 1, 2, '#D97706');
    px(ctx, tx + 8, ty + 7, 2, 3, '#EA580C');
    px(ctx, tx + 11, ty + 7, 2, 3, '#EA580C');
    px(ctx, tx + 14, ty + 7, 2, 3, '#EA580C');
    // Confetes coloridos de 1px
    px(ctx, tx + 6, ty + 4, 1, 1, '#EC4899');
    px(ctx, tx + 17, ty + 4, 1, 1, '#38BDF8');
    px(ctx, tx + 6, ty + 8, 1, 1, '#22C55E');
    px(ctx, tx + 17, ty + 8, 1, 1, '#EAB308');
    px(ctx, tx + 12, ty + 10, 1, 1, '#EC4899');
  } else if (id === 'foxy') {
    // Peito bege rasgado revelando costelas e coluna metálica do endoesqueleto
    px(ctx, tx + 5, ty + 3, 14, 11, p.muzzleShadow);
    px(ctx, tx + 6, ty + 3, 12, 10, p.muzzle);
    // Rasgos escuros diagonais/horizontais
    px(ctx, tx + 7, ty + 5, 10, 7, '#161115');
    px(ctx, tx + 6, ty + 7, 3, 2, '#161115');
    px(ctx, tx + 15, ty + 4, 3, 2, '#161115');
    // Costelas e espinha metálicas do endoesqueleto
    px(ctx, tx + 11, ty + 5, 2, 7, ENDO_MID);
    for (let ry = ty + 6; ry <= ty + 10; ry += 2) {
      px(ctx, tx + 8, ry, 8, 1, ENDO_LIGHT);
      px(ctx, tx + 11, ry, 2, 1, ENDO_SPEC);
    }
  } else if (id === 'springtrap') {
    // Tórax verde-oliva apodrecido cheio de fendas com cabos avermelhados e hastes metálicas
    px(ctx, tx + 5, ty + 4, 14, 10, p.muzzleShadow);
    px(ctx, tx + 6, ty + 4, 12, 9, p.muzzle);
    px(ctx, tx + 6, ty + 5, 5, 6, '#14170E');
    px(ctx, tx + 12, ty + 7, 5, 5, '#14170E');
    // Cabos avermelhados/orgânicos + costelas metálicas
    px(ctx, tx + 7, ty + 5, 2, 5, p.accent);
    px(ctx, tx + 8, ty + 6, 1, 4, p.accentLight);
    px(ctx, tx + 13, ty + 8, 2, 4, p.accent);
    px(ctx, tx + 9, ty + 7, 6, 1, ENDO_LIGHT);
    px(ctx, tx + 10, ty + 9, 5, 1, ENDO_MID);
    // Único botão escuro corroído
    px(ctx, tx + 11, ty + 3, 2, 2, '#18181B');
  }

  // --- OMBROS METÁLICOS, BRAÇOS & ACESSÓRIOS ---
  drawEndoJoint(ctx, tx - 3, ty + 2, 3, 4);
  drawEndoJoint(ctx, tx + 24, ty + 2, 3, 4);

  const lArmX = tx - 7;
  const rArmX = tx + 25;
  const clawRaise =
    (id === 'bonnie' && pose !== 'idle') || isMenacingStare || isSprint ? -2 : 0;

  // Braço direito do personagem (esquerda visual)
  drawShadedLimbSegment(ctx, lArmX, ty + 3, 6, 8, p);
  drawEndoJoint(ctx, lArmX + 1, ty + 11, 4, 2);
  drawShadedLimbSegment(ctx, lArmX, ty + 13 + clawRaise, 6, 7, p);

  // Braço esquerdo do personagem (direita visual)
  drawShadedLimbSegment(ctx, rArmX, ty + 3, 6, 8, p);
  drawEndoJoint(ctx, rArmX + 1, ty + 11, 4, 2);
  drawShadedLimbSegment(ctx, rArmX, ty + 13 + clawRaise, 6, 7, p);

  if (id === 'springtrap') {
    // Fendas nos braços com hastes expostas
    px(ctx, lArmX + 2, ty + 6, 2, 3, '#14170E');
    px(ctx, lArmX + 2, ty + 6, 1, 3, ENDO_LIGHT);
    px(ctx, rArmX + 2, ty + 14 + clawRaise, 2, 4, '#14170E');
    px(ctx, rArmX + 3, ty + 14 + clawRaise, 1, 4, p.accentLight);
  }

  // Acessórios específicos nos braços/mãos
  if (id === 'freddy') {
    // Microfone prateado com globo reticulado na mão direita (esquerda visual)
    const mx = lArmX - 2;
    const my = ty + 10 + clawRaise;
    px(ctx, mx + 2, my + 5, 3, 6, '#1E293B');
    px(ctx, mx + 2, my + 4, 3, 1, ENDO_SPEC);
    // Globo reticulado de 1px
    px(ctx, mx, my, 6, 5, '#334155');
    px(ctx, mx + 1, my, 4, 4, ENDO_LIGHT);
    ditherArea(ctx, mx + 1, my + 1, 4, 3, '#334155', 1, 0);
    px(ctx, mx + 1, my, 2, 1, '#FFFFFF');
  } else if (id === 'bonnie') {
    if (pose === 'idle') {
      // Guitarra rock em "V" vermelha e branca atravessada no peito
      // Asas em "V" vermelhas à esquerda inferior
      px(ctx, tx - 8, ty + 10, 12, 11, p.outline);
      px(ctx, tx - 7, ty + 11, 10, 4, p.accent);
      px(ctx, tx - 7, ty + 16, 8, 4, p.accent);
      px(ctx, tx - 6, ty + 11, 6, 1, p.accentLight);
      // Escudo branco central da guitarra V + ponte prateada
      px(ctx, tx - 2, ty + 11, 7, 6, '#F8FAFC');
      px(ctx, tx - 1, ty + 13, 3, 2, ENDO_MID);
      // Braço da guitarra subindo em diagonal com trastes de 1px
      for (let gi = 0; gi < 7; gi += 1) {
        const gx0 = tx + 5 + gi * 3;
        const gy0 = ty + 10 - Math.floor(gi * 1.3);
        px(ctx, gx0, gy0, 3, 3, '#18181B');
        px(ctx, gx0 + 1, gy0 + 1, 1, 1, ENDO_SPEC);
      }
      // Headstock vermelho na ponta direita
      px(ctx, tx + 26, ty - 1, 6, 4, p.outline);
      px(ctx, tx + 27, ty, 4, 2, p.accent);
      px(ctx, tx + 28, ty - 1, 1, 1, ENDO_SPEC);
      px(ctx, tx + 30, ty - 1, 1, 1, ENDO_SPEC);
    } else {
      // Mãos em garra ameaçadoras sem guitarra em walk / cam_stare / window
      for (const gx0 of [lArmX, rArmX]) {
        const gy0 = ty + 19 + clawRaise;
        px(ctx, gx0, gy0, 1, 4, p.outline);
        px(ctx, gx0 + 2, gy0, 1, 5, p.outline);
        px(ctx, gx0 + 4, gy0, 1, 4, p.outline);
        px(ctx, gx0, gy0, 1, 3, ENDO_LIGHT);
        px(ctx, gx0 + 2, gy0, 1, 4, ENDO_SPEC);
        px(ctx, gx0 + 4, gy0, 1, 3, ENDO_LIGHT);
      }
    }
  } else if (id === 'chica') {
    // Segurando prato com Mr. Cupcake rosa (olhos amarelos e vela listrada acesa!)
    drawMrCupcakeMini(ctx, rArmX - 1, ty + 6 + clawRaise, stepFrame);
  } else if (id === 'foxy') {
    // Gancho curvo de aço polido no braço direito (esquerda visual)
    const hkX = lArmX + 1;
    const hkY = ty + 19 + clawRaise;
    px(ctx, hkX - 1, hkY, 6, 2, '#334155');
    px(ctx, hkX + 1, hkY + 2, 2, 3, ENDO_MID);
    px(ctx, hkX - 2, hkY + 4, 4, 2, ENDO_LIGHT);
    px(ctx, hkX - 3, hkY + 5, 2, 3, ENDO_MID);
    px(ctx, hkX - 2, hkY + 7, 3, 2, ENDO_LIGHT);
    // Brilho especular de aço polido de 1px na curva
    px(ctx, hkX + 2, hkY + 2, 1, 3, '#FFFFFF');
    px(ctx, hkX - 2, hkY + 5, 1, 3, '#FFFFFF');
    px(ctx, hkX, hkY + 8, 1, 1, '#FFFFFF');

    // Mão esquerda esquelética metálica
    const ehY = ty + 19 + clawRaise;
    px(ctx, rArmX + 1, ehY, 1, 4, ENDO_LIGHT);
    px(ctx, rArmX + 3, ehY, 1, 5, ENDO_SPEC);
    px(ctx, rArmX + 5, ehY, 1, 4, ENDO_MID);
  }

  // --- PESCOÇO DE ENDOESQUELETO ---
  drawEndoJoint(ctx, 29 + leanX, 27 + bodyY, 6, 3);

  // --- CABEÇA, ORELHAS, CHAPÉU, OLHOS, FOCINHO/BICO & DENTES ---
  const hx = 20 + leanX;
  const hy = 9 + bodyY;

  // Orelhas / Cartola / Penacho antes do crânio
  if (id === 'freddy') {
    // Orelhas redondas com hastes metálicas
    drawEndoJoint(ctx, hx - 1, hy + 2, 2, 2);
    drawEndoJoint(ctx, hx + 23, hy + 2, 2, 2);
    px(ctx, hx - 5, hy - 2, 7, 7, p.outline);
    px(ctx, hx - 4, hy - 1, 5, 5, p.primary);
    px(ctx, hx - 3, hy, 3, 3, p.dark);
    px(ctx, hx + 22, hy - 2, 7, 7, p.outline);
    px(ctx, hx + 23, hy - 1, 5, 5, p.primary);
    px(ctx, hx + 24, hy, 3, 3, p.dark);

    // Cartola preta com faixa acetinada
    px(ctx, hx + 6, hy - 8, 12, 7, p.outline);
    px(ctx, hx + 7, hy - 7, 10, 6, p.accent);
    px(ctx, hx + 8, hy - 6, 2, 4, p.accentLight);
    // Faixa acetinada
    px(ctx, hx + 7, hy - 3, 10, 2, '#2E2B45');
    px(ctx, hx + 8, hy - 3, 5, 1, '#635E8C');
    // Aba da cartola
    px(ctx, hx + 3, hy - 1, 18, 2, p.outline);
    px(ctx, hx + 4, hy - 1, 16, 1, p.accentLight);
  } else if (id === 'bonnie') {
    // Orelhas longas bi-articuladas dobradas com haste metálica visível na dobra
    // Segmento inferior
    px(ctx, hx + 2, hy - 4, 6, 5, p.outline);
    px(ctx, hx + 3, hy - 3, 4, 4, p.primary);
    px(ctx, hx + 4, hy - 2, 2, 3, p.muzzle);
    px(ctx, hx + 16, hy - 4, 6, 5, p.outline);
    px(ctx, hx + 17, hy - 3, 4, 4, p.primary);
    px(ctx, hx + 18, hy - 2, 2, 3, p.muzzle);
    // Haste metálica aparente na dobra
    drawEndoJoint(ctx, hx + 4, hy - 5, 2, 2);
    drawEndoJoint(ctx, hx + 18, hy - 5, 2, 2);
    // Segmento superior (orelha direita levemente dobrada/inclinada)
    px(ctx, hx + 1, hy - 9, 6, 5, p.outline);
    px(ctx, hx + 2, hy - 8, 4, 3, p.highlight);
    px(ctx, hx + 3, hy - 7, 2, 2, p.muzzle);
    px(ctx, hx + 17, hy - 8, 6, 4, p.outline);
    px(ctx, hx + 18, hy - 7, 4, 2, p.primary);
    px(ctx, hx + 19, hy - 7, 2, 1, p.muzzle);
  } else if (id === 'chica') {
    // Penacho de 3 penas distintas no topo da cabeça
    px(ctx, hx + 7, hy - 4, 4, 5, p.outline);
    px(ctx, hx + 10, hy - 6, 4, 7, p.outline);
    px(ctx, hx + 13, hy - 4, 4, 5, p.outline);
    px(ctx, hx + 8, hy - 3, 2, 4, p.highlight);
    px(ctx, hx + 11, hy - 5, 2, 6, p.specular);
    px(ctx, hx + 14, hy - 3, 2, 4, p.primary);
  } else if (id === 'foxy') {
    // Orelhas pontudas largas de raposa + topete
    drawEndoJoint(ctx, hx, hy + 1, 2, 2);
    drawEndoJoint(ctx, hx + 22, hy + 1, 2, 2);
    px(ctx, hx - 6, hy - 4, 8, 7, p.outline);
    px(ctx, hx - 5, hy - 3, 6, 5, p.primary);
    px(ctx, hx - 4, hy - 2, 3, 3, p.deepShadow);
    px(ctx, hx + 22, hy - 4, 8, 7, p.outline);
    px(ctx, hx + 23, hy - 3, 6, 5, p.primary);
    px(ctx, hx + 25, hy - 2, 3, 3, p.deepShadow);
    // Topete de 3 fios carmesim
    px(ctx, hx + 10, hy - 3, 2, 3, p.highlight);
    px(ctx, hx + 12, hy - 4, 2, 4, p.primary);
  } else if (id === 'springtrap') {
    // Orelha direita (esquerda visual) quebrada ao meio com fio metálico exposto!
    px(ctx, hx + 2, hy - 4, 6, 5, p.outline);
    px(ctx, hx + 3, hy - 3, 4, 4, p.dark);
    px(ctx, hx + 4, hy - 7, 2, 4, ENDO_MID);
    px(ctx, hx + 4, hy - 8, 1, 3, ENDO_SPEC);
    px(ctx, hx + 6, hy - 6, 1, 2, p.accentLight);

    // Orelha esquerda (direita visual) inteira mas corroída
    px(ctx, hx + 16, hy - 4, 6, 5, p.outline);
    px(ctx, hx + 17, hy - 3, 4, 4, p.primary);
    drawEndoJoint(ctx, hx + 18, hy - 5, 2, 2);
    px(ctx, hx + 16, hy - 9, 6, 5, p.outline);
    px(ctx, hx + 17, hy - 8, 4, 3, p.dark);
    px(ctx, hx + 20, hy - 7, 2, 2, '#14170E');
  }

  // Crânio principal
  px(ctx, hx, hy, 24, 15, p.outline);
  px(ctx, hx + 1, hy + 1, 22, 13, p.dark);
  px(ctx, hx + 2, hy + 1, 19, 12, p.primary);
  px(ctx, hx + 4, hy + 1, 15, 2, p.highlight);
  ditherArea(ctx, hx + 3, hy + 3, 16, 2, p.highlight, 1, 0);
  ditherArea(ctx, hx + 18, hy + 5, 4, 8, p.deepShadow, 1, 1);

  if (id === 'foxy') {
    // Tufos laterais pontudos nas bochechas
    px(ctx, hx - 3, hy + 8, 4, 5, p.outline);
    px(ctx, hx - 2, hy + 9, 3, 3, p.primary);
    px(ctx, hx + 23, hy + 8, 4, 5, p.outline);
    px(ctx, hx + 23, hy + 9, 3, 3, p.dark);
  } else if (id === 'springtrap') {
    // Rachaduras assimétricas no crânio
    px(ctx, hx + 3, hy + 2, 2, 4, '#14170E');
    px(ctx, hx + 4, hy + 3, 1, 2, p.accent);
    px(ctx, hx + 18, hy + 8, 3, 4, '#14170E');
  }

  // Penumbra superior dramática em window / cam_stare
  if (isMenacingStare) {
    px(ctx, hx + 1, hy + 1, 22, 7, 'rgba(6, 5, 12, 0.44)');
  }

  // Sobrancelhas / Pálpebras e Olhos
  if (id === 'freddy') {
    // Sobrancelhas grossas expressivas
    px(ctx, hx + 3, hy + 3, 6, 2, p.accent);
    px(ctx, hx + 15, hy + 3, 6, 2, p.accent);
  } else if (id === 'chica') {
    // Pálpebras roxas pesadas
    px(ctx, hx + 3, hy + 3, 6, 2, '#581C87');
    px(ctx, hx + 4, hy + 3, 4, 1, '#A855F7');
    px(ctx, hx + 15, hy + 3, 6, 2, '#581C87');
    px(ctx, hx + 16, hy + 3, 4, 1, '#A855F7');
  }

  // Cavidades oculares profundas
  px(ctx, hx + 3, hy + 5, 6, 4, '#07060C');
  px(ctx, hx + 15, hy + 5, 6, 4, '#07060C');

  if (id === 'freddy') {
    if (isMenacingStare) {
      // Olhos esbranquiçados intensos encarando a lente na penumbra!
      px(ctx, hx + 5, hy + 6, 3, 2, '#BAE6FD');
      px(ctx, hx + 6, hy + 6, 2, 2, '#FFFFFF');
      px(ctx, hx + 16, hy + 6, 3, 2, '#BAE6FD');
      px(ctx, hx + 16, hy + 6, 2, 2, '#FFFFFF');
    } else {
      px(ctx, hx + 4, hy + 5, 4, 3, p.eye);
      px(ctx, hx + 5, hy + 5, 2, 2, p.eyeGlow);
      px(ctx, hx + 5, hy + 5, 1, 1, '#FFFFFF');
      px(ctx, hx + 16, hy + 5, 4, 3, p.eye);
      px(ctx, hx + 17, hy + 5, 2, 2, p.eyeGlow);
      px(ctx, hx + 17, hy + 5, 1, 1, '#FFFFFF');
    }
  } else if (id === 'bonnie') {
    if (isMenacingStare) {
      px(ctx, hx + 5, hy + 6, 2, 2, '#FDA4AF');
      px(ctx, hx + 6, hy + 6, 1, 1, '#FFFFFF');
      px(ctx, hx + 17, hy + 6, 2, 2, '#FDA4AF');
      px(ctx, hx + 17, hy + 6, 1, 1, '#FFFFFF');
    } else {
      px(ctx, hx + 4, hy + 5, 4, 3, p.eye);
      px(ctx, hx + 5, hy + 6, 2, 1, p.eyeGlow);
      px(ctx, hx + 5, hy + 5, 1, 1, '#FFFFFF');
      px(ctx, hx + 16, hy + 5, 4, 3, p.eye);
      px(ctx, hx + 17, hy + 6, 2, 1, p.eyeGlow);
      px(ctx, hx + 17, hy + 5, 1, 1, '#FFFFFF');
    }
  } else if (id === 'chica') {
    // Olhos magenta arregalados com esclera branca
    px(ctx, hx + 3, hy + 5, 6, 4, '#F8FAFC');
    px(ctx, hx + 15, hy + 5, 6, 4, '#F8FAFC');
    px(ctx, hx + 5, hy + 6, 3, 2, p.eye);
    px(ctx, hx + 16, hy + 6, 3, 2, p.eye);
    px(ctx, hx + 6, hy + 6, 1, 1, '#0F172A');
    px(ctx, hx + 17, hy + 6, 1, 1, '#0F172A');
    if (isMenacingStare) {
      px(ctx, hx + 6, hy + 6, 1, 1, '#FFFFFF');
      px(ctx, hx + 17, hy + 6, 1, 1, '#FFFFFF');
    }
  } else if (id === 'foxy') {
    // Tira diagonal do tapa-olho
    px(ctx, hx + 1, hy + 3, 22, 1, '#09090D');
    // Olho esquerdo sempre dourado brilhante
    px(ctx, hx + 16, hy + 5, 4, 3, p.eye);
    px(ctx, hx + 17, hy + 5, 2, 2, '#FFFFFF');
    // Tapa-olho preto articulado: abaixado em idle/walk, levantado revelando olho dourado em sprint/window/cam_stare!
    const patchRaised = isSprint || isMenacingStare;
    if (patchRaised) {
      px(ctx, hx + 3, hy + 1, 6, 3, '#0B0A10');
      px(ctx, hx + 4, hy + 2, 4, 1, '#27272A');
      px(ctx, hx + 4, hy + 5, 4, 3, p.eye);
      px(ctx, hx + 5, hy + 5, 2, 2, '#FFFFFF');
    } else {
      px(ctx, hx + 2, hy + 4, 7, 5, '#0B0A10');
      px(ctx, hx + 3, hy + 5, 5, 3, '#1F1E29');
    }
  } else if (id === 'springtrap') {
    // Olhos fantasmas cinza-prateados com anéis concêntricos brilhantes!
    for (const ex of [hx + 3, hx + 15]) {
      px(ctx, ex + 1, hy + 5, 4, 4, '#475569');
      px(ctx, ex + 2, hy + 6, 2, 2, '#E2E8F0');
      px(ctx, ex + 2, hy + 6, 1, 1, '#0F172A');
      px(ctx, ex + 3, hy + 5, 1, 1, '#FFFFFF');
      if (isMenacingStare) {
        px(ctx, ex + 2, hy + 7, 2, 1, '#FFFFFF');
      }
    }
  }

  // --- FOCINHO / BICO & MANDÍBULA COM DENTES INDIVIDUAIS ---
  if (id === 'chica') {
    // Bico laranja segmentado deixando ver dentes internos do endoesqueleto
    px(ctx, hx + 6, hy + 9, 12, 5, p.outline);
    px(ctx, hx + 7, hy + 9, 10, 4, p.muzzle);
    px(ctx, hx + 9, hy + 9, 6, 1, '#FDBA74');
    px(ctx, hx + 10, hy + 10, 1, 1, p.outline);
    px(ctx, hx + 13, hy + 10, 1, 1, p.outline);
    // Cavidade oral escura com dentes internos do endoesqueleto
    px(ctx, hx + 7, hy + 13, 10, 4, '#08060D');
    drawTeethRow(ctx, hx + 9, hy + 14, 3, 2, 2, ENDO_SPEC, 1);
    // Bico inferior
    px(ctx, hx + 7, hy + 17, 10, 3, p.outline);
    px(ctx, hx + 8, hy + 17, 8, 2, p.muzzleShadow);
  } else if (id === 'foxy') {
    // Focinho comprido pontudo com presas afiadas
    px(ctx, hx + 3, hy + 9, 18, 6, p.outline);
    px(ctx, hx + 4, hy + 9, 16, 5, p.primary);
    px(ctx, hx + 6, hy + 9, 12, 4, p.muzzle);
    px(ctx, hx + 10, hy + 9, 4, 2, p.outline);
    px(ctx, hx + 11, hy + 9, 1, 1, '#94A3B8');
    // Mandíbula longa com presas brancas e 1 dente dourado
    const jawDrop = isSprint || isMenacingStare ? 2 : 0;
    px(ctx, hx + 4, hy + 14, 16, 5 + jawDrop, p.outline);
    px(ctx, hx + 5, hy + 14, 14, 3 + jawDrop, '#09060C');
    drawTeethRow(ctx, hx + 6, hy + 14, 5, 1, 2, '#F8FAFC', 2);
    drawTeethRow(ctx, hx + 7, hy + 15 + jawDrop, 4, 1, 2, '#F8FAFC', 2);
    px(ctx, hx + 13, hy + 15 + jawDrop, 1, 2, '#FACC15');
    px(ctx, hx + 5, hy + 17 + jawDrop, 14, 2, p.dark);
  } else if (id === 'springtrap') {
    // Nariz gasto + sorriso largo rachado com dentes amarelados largos
    px(ctx, hx + 3, hy + 9, 18, 5, p.muzzle);
    px(ctx, hx + 10, hy + 9, 4, 2, '#27272A');
    px(ctx, hx + 3, hy + 13, 18, 6, p.outline);
    px(ctx, hx + 4, hy + 13, 16, 4, '#0D0B10');
    // Fendas subindo nos cantos do sorriso
    px(ctx, hx + 2, hy + 12, 2, 2, '#0D0B10');
    px(ctx, hx + 20, hy + 12, 2, 2, '#0D0B10');
    drawTeethRow(ctx, hx + 5, hy + 13, 5, 2, 2, '#D6C887', 1);
    drawTeethRow(ctx, hx + 5, hy + 16, 5, 2, 2, '#B8A965', 1);
    px(ctx, hx + 6, hy + 15, 2, 1, p.accentLight);
    px(ctx, hx + 16, hy + 15, 2, 1, p.accentLight);
    px(ctx, hx + 4, hy + 18, 16, 2, p.dark);
  } else {
    // Freddy & Bonnie: focinho duplo arredondado + nariz brilhante + fileira de dentes inferiores
    px(ctx, hx + 2, hy + 9, 20, 6, p.outline);
    px(ctx, hx + 3, hy + 9, 9, 5, p.muzzle);
    px(ctx, hx + 12, hy + 9, 9, 5, p.muzzle);
    px(ctx, hx + 11, hy + 11, 2, 3, p.muzzleShadow);
    px(ctx, hx + 9, hy + 9, 6, 2, p.outline);
    px(ctx, hx + 10, hy + 9, 2, 1, '#94A3B8');

    if (id === 'freddy') {
      // 3 sardas pretas nítidas de 1px de cada lado do focinho!
      px(ctx, hx + 4, hy + 11, 1, 1, p.outline);
      px(ctx, hx + 6, hy + 12, 1, 1, p.outline);
      px(ctx, hx + 5, hy + 13, 1, 1, p.outline);
      px(ctx, hx + 17, hy + 11, 1, 1, p.outline);
      px(ctx, hx + 19, hy + 12, 1, 1, p.outline);
      px(ctx, hx + 18, hy + 13, 1, 1, p.outline);
    }

    const jawOpen = isMenacingStare ? 1 : 0;
    px(ctx, hx + 4, hy + 14, 16, 5 + jawOpen, p.outline);
    px(ctx, hx + 5, hy + 14, 14, 3 + jawOpen, '#08060D');
    drawTeethRow(ctx, hx + 6, hy + 15 + jawOpen, 4, 2, 2, '#F4F1EA', 2);
    px(ctx, hx + 5, hy + 17 + jawOpen, 14, 2, p.dark);
  }
}

export function drawAnimatronicWorldSprite(
  ctx: CanvasRenderingContext2D,
  id: FnafAnimatronicId,
  footX: number,
  footY: number,
  opts?: FnafWorldSpriteOptions
): void {
  const pose: FnafSpritePose = opts?.pose ?? (id === 'golden_freddy' ? 'slumped' : 'idle');
  const stepFrame = Math.abs(Math.floor(opts?.step ?? 0)) % 2;
  const stage = opts?.stage ?? 0;
  const alpha = opts?.alpha ?? 1;
  if (alpha <= 0.005) return;

  const key = `${id}:${pose}:${stepFrame}:${stage}`;
  let cached = worldSpriteCache.get(key);
  if (!cached) {
    const created = createOffscreenCanvas(WORLD_SPRITE_W, WORLD_SPRITE_H);
    if (created) {
      const octx = created.getContext('2d');
      if (octx) {
        paintAnimatronic64x72(octx, id, pose, stepFrame);
      }
      worldSpriteCache.set(key, created);
      cached = created;
    }
  }

  const drawX = Math.round(footX - WORLD_SPRITE_W / 2);
  const drawY = Math.round(footY - WORLD_FOOT_ANCHOR_Y);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (alpha < 0.999) {
    ctx.globalAlpha = clamp01(alpha);
  }
  if (cached) {
    ctx.drawImage(cached, drawX, drawY);
  } else {
    ctx.translate(drawX, drawY);
    paintAnimatronic64x72(ctx, id, pose, stepFrame);
  }
  ctx.restore();
}

interface Portrait48Options {
  scareMode: boolean;
  jawOpenExtra: number;
  stageFrame: number;
}

/**
 * Retrato Close-Up & Jumpscare em Alta Densidade 96x96 (grade lógica 48x48 em escala 2x + detalhes finos de 1px/2px).
 */
function paintPortrait48(
  ctx: CanvasRenderingContext2D,
  id: FnafAnimatronicId,
  opts: Portrait48Options
): void {
  ctx.imageSmoothingEnabled = false;
  const p = PALETTES[id];
  const { scareMode, jawOpenExtra, stageFrame } = opts;

  if (!scareMode) {
    px(ctx, 0, 0, 96, 96, p.bgPortrait);
    ditherArea(ctx, 4, 4, 88, 88, 'rgba(255, 255, 255, 0.03)', 2, 0);
    // Moldura CRT interna do retrato
    px(ctx, 2, 2, 92, 2, 'rgba(255, 255, 255, 0.08)');
    px(ctx, 2, 92, 92, 2, 'rgba(0, 0, 0, 0.45)');
    px(ctx, 2, 2, 2, 92, 'rgba(255, 255, 255, 0.06)');
    px(ctx, 92, 2, 2, 92, 'rgba(0, 0, 0, 0.45)');
  }

  // Caso especial: The Puppet em alta densidade 96x96
  if (id === 'puppet') {
    const jawPx = jawOpenExtra * 2;
    // Ombros esguios e botões na base
    if (!scareMode) {
      g2(ctx, 13, 40, 22, 8, p.outline);
      g2(ctx, 15, 41, 18, 7, p.primary);
      g2(ctx, 23, 43, 2, 2, p.muzzle);
      g2(ctx, 23, 46, 2, 2, p.muzzle);
    }
    // Capuz e máscara oval de porcelana branca
    g2(ctx, 11, 6, 26, 34 + jawOpenExtra, p.outline);
    g2(ctx, 14, 5, 20, 2, p.outline);
    g2(ctx, 13, 7, 22, 31 + jawOpenExtra, p.muzzle);
    g2(ctx, 15, 6, 18, 2, '#FFFFFF');
    // Sombreamento esculpido nas laterais e maçãs do rosto
    ditherArea(ctx, 26, 16, 4, 46, p.muzzleShadow, 2, 0);
    ditherArea(ctx, 66, 16, 4, 46, p.muzzleShadow, 2, 1);
    px(ctx, 34, 14, 24, 4, '#FFFFFF');

    // Fendas oculares curvas negras
    const eyeH = scareMode ? 12 : 9;
    px(ctx, 30, 28, 13, eyeH, p.outline);
    px(ctx, 28, 31, 2, 4, p.outline);
    px(ctx, 53, 28, 13, eyeH, p.outline);
    px(ctx, 66, 31, 2, 4, p.outline);
    if (scareMode) {
      const pulse = stageFrame % 2 === 0 ? '#FFFFFF' : '#E9D5FF';
      px(ctx, 36, 33, 2, 2, pulse);
      px(ctx, 58, 33, 2, 2, pulse);
    }

    // Trilhas roxas de lágrimas detalhadas
    px(ctx, 34, 37, 4, 22, '#6B21A8');
    px(ctx, 35, 37, 2, 20, '#A855F7');
    px(ctx, 58, 37, 4, 22, '#6B21A8');
    px(ctx, 59, 37, 2, 20, '#A855F7');

    // Bochechas vermelhas circulares
    px(ctx, 27, 40, 8, 8, p.accentDark);
    px(ctx, 28, 40, 6, 7, p.accent);
    px(ctx, 29, 41, 2, 2, '#FCA5A5');
    px(ctx, 61, 40, 8, 8, p.accentDark);
    px(ctx, 62, 40, 6, 7, p.accent);
    px(ctx, 63, 41, 2, 2, '#FCA5A5');

    // Sorriso largo esculpido (abre de forma assustadora no jumpscare)
    px(ctx, 31, 54, 3, 5, p.outline);
    px(ctx, 62, 54, 3, 5, p.outline);
    px(ctx, 34, 57, 28, 5 + jawPx, '#06050A');
    if (scareMode && jawOpenExtra >= 2) {
      // Garganta oca sombria
      px(ctx, 40, 60, 16, jawPx, '#181326');
    }
    return;
  }

  // --- ORELHAS / CARTOLA / PENACHO (96x96) ---
  if (id === 'freddy' || id === 'golden_freddy') {
    const tilt = id === 'golden_freddy' && !scareMode ? 3 : 0;
    drawEndoJoint(ctx, 18 + tilt, 24, 5, 5);
    drawEndoJoint(ctx, 73 + tilt, 26, 5, 5);
    px(ctx, 8 + tilt, 14, 15, 15, p.outline);
    px(ctx, 10 + tilt, 16, 11, 11, p.primary);
    px(ctx, 12 + tilt, 18, 7, 7, p.deepShadow);
    px(ctx, 73 + tilt, 16, 15, 15, p.outline);
    px(ctx, 75 + tilt, 18, 11, 11, p.primary);
    px(ctx, 77 + tilt, 20, 7, 7, p.deepShadow);

    // Cartola com faixa acetinada
    px(ctx, 34 + tilt, 3, 28, 15, p.outline);
    px(ctx, 36 + tilt, 5, 24, 12, p.accent);
    px(ctx, 38 + tilt, 6, 4, 9, p.accentLight);
    px(ctx, 36 + tilt, 13, 24, 3, id === 'freddy' ? '#2E2B45' : p.accentLight);
    px(ctx, 28 + tilt, 17, 40, 4, p.outline);
    px(ctx, 30 + tilt, 18, 36, 2, p.accentLight);
  } else if (id === 'bonnie') {
    // Orelhas longas bi-articuladas com haste metálica na dobra
    px(ctx, 22, 11, 14, 11, p.outline);
    px(ctx, 24, 12, 10, 9, p.primary);
    px(ctx, 26, 14, 6, 6, p.muzzle);
    px(ctx, 60, 11, 14, 11, p.outline);
    px(ctx, 62, 12, 10, 9, p.primary);
    px(ctx, 64, 14, 6, 6, p.muzzle);
    drawEndoJoint(ctx, 26, 8, 6, 4);
    drawEndoJoint(ctx, 64, 8, 6, 4);
    px(ctx, 20, 0, 14, 9, p.outline);
    px(ctx, 22, 1, 10, 7, p.highlight);
    px(ctx, 25, 2, 4, 4, p.muzzle);
    px(ctx, 62, 1, 15, 8, p.outline);
    px(ctx, 64, 2, 11, 6, p.primary);
    px(ctx, 67, 3, 5, 3, p.muzzle);
  } else if (id === 'springtrap') {
    // Orelha direita (esquerda visual) quebrada ao meio com haste metálica e fio vermelho!
    px(ctx, 22, 10, 14, 12, p.outline);
    px(ctx, 24, 12, 10, 9, p.dark);
    drawEndoJoint(ctx, 26, 3, 5, 8);
    px(ctx, 28, 1, 2, 6, ENDO_SPEC);
    px(ctx, 31, 4, 2, 5, p.accentLight);

    // Orelha esquerda corroída
    px(ctx, 60, 11, 14, 11, p.outline);
    px(ctx, 62, 12, 10, 9, p.primary);
    drawEndoJoint(ctx, 64, 8, 6, 4);
    px(ctx, 60, 1, 14, 8, p.outline);
    px(ctx, 62, 2, 10, 6, p.dark);
    px(ctx, 69, 3, 4, 3, '#12150A');
  } else if (id === 'foxy') {
    drawEndoJoint(ctx, 18, 20, 5, 4);
    drawEndoJoint(ctx, 73, 20, 5, 4);
    px(ctx, 6, 8, 18, 15, p.outline);
    px(ctx, 8, 10, 14, 11, p.primary);
    px(ctx, 10, 12, 8, 7, p.deepShadow);
    px(ctx, 72, 8, 18, 15, p.outline);
    px(ctx, 74, 10, 14, 11, p.primary);
    px(ctx, 78, 12, 8, 7, p.deepShadow);
    // Topete de 3 mechas
    px(ctx, 43, 9, 4, 8, p.highlight);
    px(ctx, 47, 7, 4, 10, p.primary);
    px(ctx, 51, 10, 3, 7, p.dark);
  } else if (id === 'chica') {
    // Penacho de 3 penas no topo
    px(ctx, 36, 7, 8, 12, p.outline);
    px(ctx, 44, 3, 8, 16, p.outline);
    px(ctx, 52, 7, 8, 12, p.outline);
    px(ctx, 38, 9, 4, 9, p.highlight);
    px(ctx, 46, 5, 4, 13, p.specular);
    px(ctx, 54, 9, 4, 9, p.primary);
  }

  // --- CRÂNIO PRINCIPAL (96x96) ---
  const headShiftX = id === 'golden_freddy' && !scareMode ? 2 : 0;
  px(ctx, 16 + headShiftX, 19, 64, 44, p.outline);
  px(ctx, 18 + headShiftX, 21, 60, 40, p.dark);
  px(ctx, 20 + headShiftX, 21, 54, 37, p.primary);
  px(ctx, 24 + headShiftX, 21, 44, 4, p.highlight);
  ditherArea(ctx, 22 + headShiftX, 25, 48, 5, p.highlight, 2, 0);
  ditherArea(ctx, 66 + headShiftX, 29, 10, 28, p.deepShadow, 2, 1);

  if (id === 'foxy') {
    // Tufos pontudos das bochechas
    px(ctx, 9, 42, 9, 12, p.outline);
    px(ctx, 11, 44, 7, 8, p.primary);
    px(ctx, 78, 42, 9, 12, p.outline);
    px(ctx, 78, 44, 7, 8, p.dark);
  } else if (id === 'springtrap') {
    // Fendas profundas mostrando endoesqueleto e cabos no rosto
    px(ctx, 23, 24, 5, 11, '#12150A');
    px(ctx, 25, 25, 2, 8, p.accentLight);
    px(ctx, 67, 42, 7, 12, '#12150A');
    px(ctx, 69, 44, 3, 8, ENDO_MID);
  } else if (id === 'golden_freddy') {
    // Fios soltos saindo da têmpora/ombro
    px(ctx, 14 + headShiftX, 52, 3, 2, '#991B1B');
    px(ctx, 79 + headShiftX, 49, 3, 2, ENDO_SPEC);
  }

  // --- SOBRANCELHAS / PÁLPEBRAS & OLHOS ---
  if (id === 'freddy' || id === 'golden_freddy') {
    const browTilt = scareMode ? 2 : 0;
    px(ctx, 24 + headShiftX, 27 + browTilt, 16, 4, p.accent);
    px(ctx, 56 + headShiftX, 27 + browTilt, 16, 4, p.accent);
  } else if (id === 'chica') {
    // Pálpebras roxas pesadas
    px(ctx, 24, 28, 16, 5, '#581C87');
    px(ctx, 26, 29, 12, 2, '#A855F7');
    px(ctx, 56, 28, 16, 5, '#581C87');
    px(ctx, 58, 29, 12, 2, '#A855F7');
  }

  // Cavidades oculares
  px(ctx, 24 + headShiftX, 32, 16, 12, '#06050A');
  px(ctx, 56 + headShiftX, 32, 16, 12, '#06050A');
  // Anéis metálicos sutis de endoesqueleto ao redor da órbita em jumpscare
  if (scareMode && id !== 'golden_freddy') {
    px(ctx, 25 + headShiftX, 33, 14, 1, ENDO_DARK);
    px(ctx, 57 + headShiftX, 33, 14, 1, ENDO_DARK);
  }

  if (id === 'golden_freddy') {
    // Órbitas completamente ocas com 1 pixel puntiforme branco brilhante em scareMode
    if (scareMode) {
      px(ctx, 32 + headShiftX, 38, 2, 2, '#FFFFFF');
      px(ctx, 64 + headShiftX, 38, 2, 2, '#FFFFFF');
    }
  } else if (id === 'foxy') {
    px(ctx, 18, 26, 60, 3, '#09090D');
    // Olho esquerdo dourado
    px(ctx, 59, 34, 10, 8, p.eye);
    px(ctx, 61, 35, 6, 5, p.eyeGlow);
    px(ctx, 63, 36, 2, 2, '#0F172A');
    px(ctx, 62, 35, 2, 2, '#FFFFFF');
    if (scareMode) {
      // Tapa-olho levantado revelando olho dourado em chamas!
      px(ctx, 23, 21, 18, 8, '#09090D');
      px(ctx, 25, 23, 14, 3, '#27272A');
      px(ctx, 27, 34, 10, 8, p.eye);
      px(ctx, 29, 35, 6, 5, p.eyeGlow);
      px(ctx, 31, 36, 2, 2, '#0F172A');
      px(ctx, 30, 35, 2, 2, '#FFFFFF');
    } else {
      px(ctx, 22, 30, 20, 15, '#09090D');
      px(ctx, 24, 32, 16, 11, '#1E1D28');
    }
  } else if (id === 'springtrap') {
    // Olhos fantasmas cinza-prateados com anéis concêntricos brilhantes!
    for (const ex of [24, 56]) {
      px(ctx, ex + 2, 33, 12, 10, '#334155');
      px(ctx, ex + 4, 34, 8, 8, '#94A3B8');
      px(ctx, ex + 5, 35, 6, 6, '#F1F5F9');
      px(ctx, ex + 7, 37, 2, 2, '#090D16');
      px(ctx, ex + 6, 35, 2, 2, '#FFFFFF');
    }
  } else if (id === 'chica') {
    px(ctx, 25, 33, 14, 10, '#F8FAFC');
    px(ctx, 57, 33, 14, 10, '#F8FAFC');
    px(ctx, 28, 35, 8, 7, p.eye);
    px(ctx, 60, 35, 8, 7, p.eye);
    px(ctx, 31, 37, 3, 3, '#0F172A');
    px(ctx, 63, 37, 3, 3, '#0F172A');
    px(ctx, 30, 35, 2, 2, '#FFFFFF');
    px(ctx, 62, 35, 2, 2, '#FFFFFF');
  } else {
    // Freddy & Bonnie
    const irisCol = scareMode && stageFrame % 2 === 1 ? p.eyeGlow : p.eye;
    for (const ex of [24, 56]) {
      px(ctx, ex + 3, 34, 10, 8, irisCol);
      px(ctx, ex + 5, 36, 5, 4, '#090D16');
      px(ctx, ex + 4, 35, 3, 2, '#FFFFFF');
      if (scareMode) {
        px(ctx, ex + 6, 37, 2, 2, '#FFFFFF');
      }
    }
  }

  // --- FOCINHO / BICO + MANDÍBULA EXTERNA & SEGUNDA MANDÍBULA METÁLICA INTERNA ---
  const jawPx = jawOpenExtra * 2 + (scareMode ? 6 : 0);

  if (id === 'chica') {
    // Bico superior laranja segmentado
    px(ctx, 32, 44, 32, 12, p.outline);
    px(ctx, 34, 45, 28, 10, p.muzzle);
    px(ctx, 38, 45, 20, 3, '#FDBA74');
    px(ctx, 43, 49, 2, 2, p.outline);
    px(ctx, 51, 49, 2, 2, p.outline);

    // Boca aberta revelando segunda mandíbula metálica do endoesqueleto lá dentro!
    const mouthH = Math.max(6, 5 + jawPx);
    px(ctx, 33, 56, 30, mouthH, '#06050A');
    // Dentes metálicos internos do endoesqueleto
    px(ctx, 38, 58, 20, Math.max(4, mouthH - 4), ENDO_DARK);
    drawTeethRow(ctx, 39, 58, 5, 3, 3, ENDO_SPEC, 1);
    if (scareMode || jawPx >= 4) {
      drawTeethRow(ctx, 39, 56 + mouthH - 5, 5, 3, 3, ENDO_LIGHT, 1);
    }
    // Bico inferior
    px(ctx, 34, 56 + mouthH, 28, 7, p.outline);
    px(ctx, 36, 57 + mouthH, 24, 5, p.muzzleShadow);
  } else {
    // Focinho duplo arredondado (ou comprido em Foxy / gasto em Springtrap)
    px(ctx, 22 + headShiftX, 45, 52, 14, p.outline);
    px(ctx, 24 + headShiftX, 46, 23, 12, p.muzzle);
    px(ctx, 49 + headShiftX, 46, 23, 12, p.muzzle);
    px(ctx, 46 + headShiftX, 49, 4, 9, p.muzzleShadow);
    // Nariz
    px(ctx, 41 + headShiftX, 45, 14, 6, p.outline);
    px(ctx, 43 + headShiftX, 46, 4, 2, '#94A3B8');

    if (id === 'freddy' || id === 'golden_freddy') {
      // 3 sardas pretas de cada lado
      for (const [fx, fy] of [
        [28, 51],
        [33, 53],
        [30, 55],
        [61, 51],
        [66, 53],
        [63, 55],
      ] as const) {
        px(ctx, fx + headShiftX, fy, 2, 2, p.outline);
      }
    }

    // Cavidade bucal + fileiras de dentes + segunda mandíbula metálica de endoesqueleto!
    const mouthH = Math.max(6, 5 + jawPx);
    px(ctx, 24 + headShiftX, 59, 48, mouthH + 7, p.outline);
    px(ctx, 26 + headShiftX, 59, 44, mouthH, '#07050C');

    const outerToothCol = id === 'springtrap' ? '#D6C887' : '#F4F1EA';
    if (id === 'foxy') {
      // Presas afiadas
      drawTeethRow(ctx, 28, 59, 7, 3, 4, '#F8FAFC', 3);
      drawTeethRow(ctx, 29, 59 + mouthH - 4, 6, 3, 4, '#F8FAFC', 4);
      px(ctx, 57, 59 + mouthH - 4, 3, 4, '#FACC15');
    } else if (id === 'springtrap') {
      drawTeethRow(ctx, 28, 59, 7, 5, 4, outerToothCol, 1);
      drawTeethRow(ctx, 28, 59 + mouthH - 4, 7, 5, 4, '#B8A965', 1);
    } else {
      if (scareMode) {
        drawTeethRow(ctx, 30 + headShiftX, 59, 6, 4, 3, outerToothCol, 2);
      }
      drawTeethRow(ctx, 30 + headShiftX, 59 + mouthH - 4, 6, 4, 4, outerToothCol, 2);
    }

    // Segunda mandíbula metálica do endoesqueleto visível lá dentro quando a boca abre!
    if (scareMode && mouthH >= 10) {
      const innerY = 63;
      const innerH = Math.max(4, mouthH - 8);
      px(ctx, 34 + headShiftX, innerY, 28, innerH, '#161922');
      px(ctx, 35 + headShiftX, innerY, 2, innerH, ENDO_MID);
      px(ctx, 59 + headShiftX, innerY, 2, innerH, ENDO_MID);
      drawTeethRow(ctx, 37 + headShiftX, innerY, 5, 3, 2, ENDO_SPEC, 2);
      drawTeethRow(ctx, 37 + headShiftX, innerY + innerH - 2, 5, 3, 2, ENDO_LIGHT, 2);
      if (id === 'springtrap') {
        px(ctx, 39, innerY + 2, 4, innerH - 3, p.accentLight);
        px(ctx, 53, innerY + 2, 4, innerH - 3, p.accent);
      }
    }

    // Queixo inferior do traje
    px(ctx, 26 + headShiftX, 59 + mouthH, 44, 6, p.dark);
    px(ctx, 30 + headShiftX, 60 + mouthH, 36, 3, p.primary);
  }

  // --- OMBROS / GRAVATA / BABADOR NA BASE DO RETRATO (quando !scareMode) ---
  if (!scareMode) {
    px(ctx, 18, 76, 60, 20, p.outline);
    px(ctx, 20, 78, 56, 18, p.dark);
    px(ctx, 24, 78, 48, 18, p.primary);
    if (id === 'chica') {
      px(ctx, 26, 77, 44, 19, '#F8FAFC');
      drawMiniPixelText(ctx, "LET'S", 48, 80, 1, '#D97706', 'center');
      drawMiniPixelText(ctx, 'EAT!', 48, 87, 1, '#EA580C', 'center');
      px(ctx, 30, 82, 2, 2, '#EC4899');
      px(ctx, 64, 83, 2, 2, '#38BDF8');
    } else if (id === 'freddy' || id === 'bonnie' || id === 'golden_freddy') {
      px(ctx, 32, 77, 32, 11, p.outline);
      px(ctx, 34, 78, 11, 9, p.accent);
      px(ctx, 51, 78, 11, 9, p.accent);
      px(ctx, 35, 79, 5, 2, p.accentLight);
      px(ctx, 54, 79, 5, 2, p.accentLight);
      px(ctx, 45, 80, 6, 6, p.accentDark);
    } else if (id === 'foxy') {
      px(ctx, 34, 80, 28, 14, '#141014');
      px(ctx, 46, 80, 4, 14, ENDO_MID);
      px(ctx, 38, 84, 20, 2, ENDO_LIGHT);
      px(ctx, 38, 89, 20, 2, ENDO_LIGHT);
    } else if (id === 'springtrap') {
      px(ctx, 32, 80, 32, 14, '#12150A');
      px(ctx, 36, 82, 6, 10, p.accentLight);
      px(ctx, 42, 85, 16, 3, ENDO_MID);
    }
  }
}

export function getAnimatronicPortraitDataUrl(id: FnafAnimatronicId): string {
  const existing = portraitDataUrlCache[id];
  if (existing) return existing;

  const canvas = createOffscreenCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);
  if (!canvas) return '';
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  paintPortrait48(ctx, id, { scareMode: false, jawOpenExtra: 0, stageFrame: 0 });
  const url = canvas.toDataURL('image/png');
  portraitDataUrlCache[id] = url;
  return url;
}

/**
 * Desenha o animatrônico enorme encostado bem na porta/janela do escritório quando a Luz do Corredor é acesa
 * (meio corpo em close sombrio espiando para dentro + sombra projetada no chão do escritório!).
 */
export function drawDoorwayThreatSilhouette(
  ctx: CanvasRenderingContext2D,
  id: FnafAnimatronicId,
  x: number,
  y: number,
  w: number,
  h: number,
  side: 'left' | 'right',
  elapsedSec: number
): void {
  if (w <= 2 || h <= 2) return;
  const p = PALETTES[id];
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const dir = side === 'left' ? 1 : -1;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1) Sombra longa ameaçadora projetada para dentro do chão do escritório!
  const floorY = ry + rh - Math.max(4, Math.round(rh * 0.08));
  const shadowReach = Math.round(rw * 1.45);
  const steps = 6;
  for (let i = 0; i < steps; i += 1) {
    const ratio = (i + 1) / steps;
    const bandW = Math.round(shadowReach * ratio);
    const bandH = Math.max(4, Math.round(rh * (0.1 + i * 0.035)));
    const sx = side === 'left' ? rx + Math.round(rw * 0.25) : rx + rw - Math.round(rw * 0.25) - bandW;
    const sy = floorY - Math.round(bandH * 0.35) + i * 2;
    ctx.fillStyle = i < 3 ? 'rgba(6, 5, 12, 0.30)' : 'rgba(6, 5, 12, 0.14)';
    ctx.fillRect(sx, sy, bandW, bandH);
  }

  // 2) Feixe frio oscilante da lâmpada do corredor atrás do animatrônico
  const buzz = Math.sin(elapsedSec * 33) > -0.65 ? 0.22 : 0.09;
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  ctx.fillStyle = `rgba(186, 230, 253, ${buzz})`;
  ctx.fillRect(rx, ry, rw, rh);

  // 3) Meio corpo enorme encostado no batente espiando para dentro
  const breatheY = Math.floor(elapsedSec * 2.5) % 2 === 0 ? 0 : 2;
  const bustSize = Math.round(Math.max(rw * 1.38, rh * 0.72));
  const peekOffsetX =
    side === 'left'
      ? rx - Math.round(bustSize * 0.26)
      : rx + rw - Math.round(bustSize * 0.74);
  const headY = ry + Math.round(rh * 0.1) + breatheY;

  // Tronco sombrio monumental abaixo da cabeça
  const torsoW = Math.round(bustSize * 0.82);
  const torsoX = peekOffsetX + Math.round((bustSize - torsoW) / 2);
  const torsoY = headY + Math.round(bustSize * 0.72);
  const torsoH = Math.max(12, ry + rh - torsoY);
  px(ctx, torsoX, torsoY, torsoW, torsoH, p.outline);
  px(ctx, torsoX + 3, torsoY + 2, Math.max(2, torsoW - 6), torsoH, p.deepShadow);
  // Luz de recorte (rim-light) na lateral voltada para o escritório
  const rimX = side === 'left' ? torsoX + torsoW - 6 : torsoX + 2;
  px(ctx, rimX, torsoY + 2, 4, torsoH, p.primary);

  // Retrato 96x96 escalado com nitidez espiando pela porta
  const off = createOffscreenCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);
  if (off) {
    const octx = off.getContext('2d');
    if (octx) {
      paintPortrait48(octx, id, {
        scareMode: true,
        jawOpenExtra: 1,
        stageFrame: Math.floor(elapsedSec * 4),
      });
      // Penumbra pesada na metade externa do corredor para efeito noir de porta FNaF
      octx.fillStyle = 'rgba(5, 5, 12, 0.54)';
      if (side === 'left') {
        octx.fillRect(0, 0, 50, 96);
      } else {
        octx.fillRect(46, 0, 50, 96);
      }
    }
    ctx.drawImage(off, peekOffsetX, headY, bustSize, bustSize);
  } else {
    // Fallback SSR/direto sem offscreen canvas
    px(ctx, peekOffsetX + 8, headY + 8, bustSize - 16, bustSize - 16, p.deepShadow);
    px(ctx, rx + Math.round(rw * 0.45), headY + Math.round(bustSize * 0.4), 4, 4, p.eyeGlow);
  }

  // 4) Garra / Gancho do Foxy / Dedos da Puppet agarrando a borda metálica interna do batente!
  const gripEdgeX = side === 'left' ? rx + rw - Math.max(10, Math.round(rw * 0.28)) : rx + 2;
  const gripY = ry + Math.round(rh * 0.56) + breatheY;
  const fingerW = Math.max(6, Math.round(rw * 0.22));

  if (id === 'foxy') {
    // Gancho de aço polido encostado no batente
    px(ctx, gripEdgeX, gripY, fingerW, 4, ENDO_MID);
    px(ctx, gripEdgeX + (dir > 0 ? 0 : fingerW - 3), gripY + 4, 3, 8, ENDO_LIGHT);
    px(ctx, gripEdgeX + 1, gripY + 10, fingerW - 1, 3, ENDO_SPEC);
  } else if (id === 'puppet') {
    // 3 dedos longos brancos/pretos envolvendo o batente
    for (let fi = 0; fi < 3; fi += 1) {
      px(ctx, gripEdgeX, gripY + fi * 5, fingerW + 2, 2, p.outline);
      px(ctx, gripEdgeX + 1, gripY + fi * 5, fingerW, 1, p.muzzle);
    }
  } else {
    for (let fi = 0; fi < 3; fi += 1) {
      const fy = gripY + fi * 6;
      px(ctx, gripEdgeX, fy, fingerW, 5, p.outline);
      px(ctx, gripEdgeX + 1, fy + 1, Math.max(2, fingerW - 2), 3, p.dark);
      px(
        ctx,
        side === 'left' ? gripEdgeX + fingerW - 2 : gripEdgeX + 1,
        fy + 1,
        2,
        2,
        ENDO_LIGHT
      );
    }
  }

  ctx.restore();
}

function drawPixelStripes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colA: string,
  colB: string,
  stripeW: number
): void {
  const step = Math.max(1, Math.round(stripeW));
  const endX = Math.round(x + w);
  let toggle = false;
  for (let sx = Math.round(x); sx < endX; sx += step) {
    const sw = Math.min(step, endX - sx);
    px(ctx, sx, y, sw, h, toggle ? colB : colA);
    toggle = !toggle;
  }
}

export function drawFnafCustomProp(
  ctx: CanvasRenderingContext2D,
  prop: FnafCustomPropPlacement,
  tileSize: number,
  elapsedSec: number,
  dynamicState?: FnafDynamicPropState
): void {
  const x = Math.round(prop.x * tileSize);
  const y = Math.round(prop.y * tileSize);
  const w = Math.max(8, Math.round(prop.tw * tileSize));
  const h = Math.max(8, Math.round(prop.th * tileSize));
  const blackout = Boolean(dynamicState?.blackout);
  // Resolução fina real de 1px / 2px (em tileSize=48 => p1=1px, p2=2px, NUNCA blocos grosseiros de 3px!)
  const p1 = Math.max(1, Math.round(tileSize / 48));
  const p2 = p1 * 2;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const kind: FnafCustomPropKind = prop.kind;

  switch (kind) {
    case 'facade_sign': {
      // Letreiro neon detalhado "FREDDY FAZBEAR'S / PIZZERIA" com emblema do Freddy e lâmpadas marquee
      px(ctx, x, y, w, h, '#120C1C');
      px(ctx, x + p2, y + p2, w - p2 * 2, h - p2 * 2, '#2A163B');
      px(ctx, x + p2 * 2, y + p2 * 2, w - p2 * 4, h - p2 * 4, '#160D22');
      // Tubo neon duplo interno
      const tubeCol = blackout ? '#3B284A' : '#EC4899';
      px(ctx, x + p2 * 2, y + p2 * 2, w - p2 * 4, p1, tubeCol);
      px(ctx, x + p2 * 2, y + h - p2 * 2 - p1, w - p2 * 4, p1, tubeCol);

      // Lâmpadas marquee de 2px na moldura
      const phase = Math.floor(elapsedSec * 4);
      let bulbIdx = 0;
      for (let bx = x + p2 * 2; bx <= x + w - p2 * 3; bx += p2 * 3) {
        const lit = !blackout && (bulbIdx + phase) % 2 === 0;
        px(ctx, bx, y + p1, p2, p2, lit ? '#FEF08A' : '#4A3B1C');
        px(ctx, bx, y + h - p1 - p2, p2, p2, lit ? '#FB7185' : '#471F2C');
        bulbIdx += 1;
      }

      // Emblema pixel-art detalhado do Freddy à esquerda
      const emX = x + p2 * 4;
      const emY = y + Math.max(p2 * 3, Math.round(h * 0.22));
      px(ctx, emX + p2 * 2, emY, p2 * 4, p2 * 2, '#0F172A');
      px(ctx, emX + p2, emY + p2 * 2, p2 * 6, p1, '#E11D48');
      px(ctx, emX, emY + p2 * 2, p2 * 2, p2 * 2, '#542D19');
      px(ctx, emX + p2 * 6, emY + p2 * 2, p2 * 2, p2 * 2, '#542D19');
      px(ctx, emX + p2, emY + p2 * 3, p2 * 6, p2 * 5, '#7A4628');
      px(ctx, emX + p2 * 2, emY + p2 * 6, p2 * 4, p2 * 2, '#C79265');
      if (!blackout) {
        px(ctx, emX + p2 * 2, emY + p2 * 4, p2, p2, '#7FF9FF');
        px(ctx, emX + p2 * 5, emY + p2 * 4, p2, p2, '#7FF9FF');
      }

      // Texto pixel-art nítido "FREDDY FAZBEAR'S" / "PIZZERIA"
      const textStartX = emX + p2 * 10;
      const availW = x + w - p2 * 4 - textStartX;
      const textCenterX = textStartX + Math.round(availW / 2);
      const topScale = availW >= 150 ? p2 : p1;
      const subScale = availW >= 96 ? p2 : p1;
      drawMiniPixelText(
        ctx,
        "FREDDY FAZBEAR'S",
        textCenterX,
        y + Math.round(h * 0.28),
        topScale,
        blackout ? '#4B3A54' : '#FBBF24',
        'center'
      );
      drawMiniPixelText(
        ctx,
        'PIZZERIA',
        textCenterX,
        y + Math.round(h * 0.58),
        subScale,
        blackout ? '#3F2D45' : '#FB7185',
        'center'
      );
      break;
    }

    case 'show_stage_curtain': {
      // Palco de madeira vermelha envernizada + cortinas vermelhas pregueadas + holofotes
      const platformH = Math.max(p2 * 6, Math.round(h * 0.26));
      const curtainH = h - platformH;

      // Fundo estrelado escuro do palco
      px(ctx, x, y, w, curtainH, '#120E1A');
      ditherArea(ctx, x + p2 * 4, y + p2 * 4, w - p2 * 8, curtainH - p2 * 6, '#1E172B', 2, 0);

      // Piso de madeira vermelha de palco com tábuas de 1px/2px
      px(ctx, x, y + curtainH, w, platformH, '#5C241D');
      px(ctx, x, y + curtainH, w, p2, '#993B2E');
      px(ctx, x, y + curtainH, w, p1, '#C2594A');
      for (let py0 = y + curtainH + p2 * 2; py0 < y + h; py0 += p2 * 2) {
        px(ctx, x, py0, w, p1, '#3D1510');
      }
      for (let pxPlank = x + p2 * 5; pxPlank < x + w; pxPlank += p2 * 6) {
        px(ctx, pxPlank, y + curtainH + p2, p1, platformH - p2, '#3D1510');
      }

      // Cortinas laterais pregueadas com dobras de 2px + franja dourada
      const sideW = Math.max(p2 * 7, Math.round(w * 0.23));
      drawPixelStripes(ctx, x, y, sideW, curtainH, '#991B1B', '#691111', p2 * 2);
      drawPixelStripes(ctx, x + p1, y, sideW - p2, curtainH, '#B91C1C', '#7F1D1D', p2 * 2);
      drawPixelStripes(ctx, x + w - sideW, y, sideW, curtainH, '#991B1B', '#691111', p2 * 2);
      // Amarração dourada nas cortinas laterais
      px(ctx, x, y + Math.round(curtainH * 0.62), sideW, p2, '#EAB308');
      px(ctx, x + w - sideW, y + Math.round(curtainH * 0.62), sideW, p2, '#EAB308');

      // Sanefa superior + franja dourada dentada de 1px/2px
      drawPixelStripes(ctx, x, y, w, p2 * 4, '#B91C1C', '#7F1D1D', p2 * 2);
      px(ctx, x, y + p2 * 4, w, p2, '#CA8A04');
      ditherArea(ctx, x, y + p2 * 4, w, p2, '#FEF08A', p1, 0);

      // Holofotes superiores metálicos + cones de luz
      const spots = [
        x + Math.round(w * 0.28),
        x + Math.round(w * 0.5),
        x + Math.round(w * 0.72),
      ];
      for (const sx of spots) {
        px(ctx, sx - p2 * 2, y + p1, p2 * 4, p2 * 2, '#1E293B');
        if (!blackout) {
          px(ctx, sx - p2, y + p2 * 2, p2 * 2, p2, '#FEF08A');
          ctx.fillStyle = 'rgba(254, 240, 138, 0.11)';
          ctx.fillRect(sx - p2 * 5, y + p2 * 3, p2 * 10, curtainH - p2 * 3);
        }
      }
      break;
    }

    case 'pirate_cove_curtain': {
      // Cortina roxa estrelada da Pirate Cove abrindo conforme foxyStage (0..3) + placa OUT / IT'S ME
      const stage = Math.max(0, Math.min(3, Math.floor(dynamicState?.foxyStage ?? 0)));
      const baseH = p2 * 4;
      const curtH = h - baseH;

      // Interior breu da Pirate Cove + tablado de madeira
      px(ctx, x, y, w, curtH, '#08060E');
      px(ctx, x, y + curtH, w, baseH, '#4D2D1C');
      px(ctx, x, y + curtH, w, p2, '#7D4E32');
      for (let bx = x + p2 * 4; bx < x + w; bx += p2 * 6) {
        px(ctx, bx, y + curtH + p2, p1, baseH - p2, '#2E1A0F');
      }

      const gapRatio = stage === 0 ? 0.04 : stage === 1 ? 0.24 : stage === 2 ? 0.54 : 0.78;
      const gapW = Math.round(w * gapRatio);
      const wingW = Math.max(p2 * 3, Math.round((w - gapW) / 2));

      // Cortinas roxas pregueadas
      drawPixelStripes(ctx, x, y, wingW, curtH, '#6D28D9', '#4C1D95', p2 * 2);
      drawPixelStripes(ctx, x + w - wingW, y, wingW, curtH, '#6D28D9', '#4C1D95', p2 * 2);
      // Sanefa roxa superior com estrelas
      drawPixelStripes(ctx, x, y, w, p2 * 3, '#7C3AED', '#4C1D95', p2 * 2);
      px(ctx, x, y + p2 * 3, w, p1, '#C4B5FD');

      // Estrelas prateadas/douradas de 1px em cruz nas cortinas
      const drawTinyStar = (sx: number, sy: number, col: string): void => {
        px(ctx, sx, sy - p1, p1, p1 * 3, col);
        px(ctx, sx - p1, sy, p1 * 3, p1, col);
      };
      for (let sy = y + p2 * 5; sy < y + curtH - p2 * 4; sy += p2 * 5) {
        if (wingW > p2 * 5) {
          drawTinyStar(x + p2 * 3, sy, '#F8FAFC');
          drawTinyStar(x + w - wingW + p2 * 2, sy + p2, '#FDE047');
        }
        if (wingW > p2 * 10) {
          drawTinyStar(x + p2 * 8, sy + p2 * 2, '#FDE047');
          drawTinyStar(x + w - wingW + p2 * 7, sy - p1, '#F8FAFC');
        }
      }

      // Olho dourado e gancho do Foxy espreitando na fresta no estágio 1
      if (stage === 1 && !blackout) {
        const cx = x + Math.round(w / 2);
        const ey = y + Math.round(curtH * 0.42);
        px(ctx, cx - p2, ey, p2, p2, '#FACC15');
        px(ctx, cx - p2 + p1, ey, p1, p1, '#FFFFFF');
        px(ctx, cx + p1, ey + p2 * 5, p2, p2 * 2, ENDO_SPEC);
      }

      // Placa "OUT" / "IT'S ME" (estágio >= 2 exibe "IT'S ME"!)
      const signText = stage >= 2 ? "IT'S ME" : 'OUT';
      const signW = Math.min(w - p2 * 2, Math.max(p2 * 16, measureMiniPixelText(signText, p1) + p2 * 4));
      const signH = p2 * 6;
      const signX = x + Math.round((w - signW) / 2);
      const signY = y + curtH - signH + p2;
      px(ctx, signX + p2 * 3, signY + signH, p2, baseH - p2, '#27272A');
      px(ctx, signX + signW - p2 * 4, signY + signH, p2, baseH - p2, '#27272A');
      px(ctx, signX, signY, signW, signH, '#1E1B28');
      px(ctx, signX + p1, signY + p1, signW - p2, signH - p2, stage >= 2 ? '#DDD6FE' : '#E7E0D2');
      drawMiniPixelText(
        ctx,
        signText,
        signX + Math.round(signW / 2),
        signY + Math.round((signH - 5 * p1) / 2),
        p1,
        stage >= 2 ? '#991B1B' : '#1E1B24',
        'center'
      );
      break;
    }

    case 'prize_box': {
      // Balcão festivo + Caixa de Música (Prize Box) com fitas, pelúcias e manivela girando
      const counterH = Math.round(h * 0.5);
      const counterY = y + h - counterH;
      px(ctx, x, counterY, w, counterH, '#1E1B4B');
      px(ctx, x + p1, counterY + p2 * 2, w - p2, counterH - p2 * 3, '#312E81');
      drawPixelStripes(ctx, x, counterY, w, p2 * 2, '#F43F5E', '#FBBF24', p2 * 2);
      // Estrelas decorativas na frente do balcão
      for (let sx = x + p2 * 4; sx < x + w - p2 * 4; sx += p2 * 7) {
        px(ctx, sx, counterY + Math.round(counterH * 0.55), p2, p2, '#FDE047');
      }

      // Caixa de música listrada azul/vermelha com laço dourado
      const boxW = Math.min(w - p2 * 6, Math.max(p2 * 10, Math.round(w * 0.52)));
      const boxH = Math.max(p2 * 9, h - counterH - p2 * 2);
      const boxX = x + Math.round((w - boxW) / 2);
      const boxY = counterY - boxH + p2;
      px(ctx, boxX - p1, boxY - p1, boxW + p2, boxH + p2, '#0F172A');
      drawPixelStripes(ctx, boxX, boxY, boxW, boxH, '#1D4ED8', '#DC2626', p2 * 2);
      px(ctx, boxX, boxY, boxW, p2, '#FACC15');
      px(ctx, boxX, boxY + Math.round(boxH * 0.48), boxW, p2, '#FACC15');
      px(ctx, boxX + Math.round(boxW / 2) - p1, boxY, p2, boxH, '#FACC15');
      // Laço dourado no topo
      px(ctx, boxX + Math.round(boxW / 2) - p2 * 2, boxY - p2, p2 * 4, p2, '#FDE047');

      // Manivela lateral metálica girando
      const crankAngle = elapsedSec * 3.5;
      const tipOffY = Math.round(Math.sin(crankAngle) * p2 * 2);
      const cy0 = boxY + Math.round(boxH / 2);
      px(ctx, boxX + boxW, cy0, p2 * 2, p1, '#CBD5E1');
      px(ctx, boxX + boxW + p2 * 2, Math.min(cy0, cy0 + tipOffY), p1, Math.abs(tipOffY) + p2, '#94A3B8');
      px(ctx, boxX + boxW + p2 * 2, cy0 + tipOffY, p2, p2, '#FDE047');

      // LED indicador de carga da Music Box
      const charge = dynamicState?.musicBoxCharge ?? 100;
      if (!blackout) {
        const warn = charge < 35 && Math.floor(elapsedSec * 6) % 2 === 0;
        px(ctx, boxX + p2, boxY + p2 * 2, p2 * 2, p2, warn ? '#EF4444' : '#38BDF8');
      }
      break;
    }

    case 'steel_door_left':
    case 'steel_door_right': {
      const isLeft = kind === 'steel_door_left';
      const closed = isLeft
        ? Boolean(dynamicState?.leftDoorClosed)
        : Boolean(dynamicState?.rightDoorClosed);
      const lightOn =
        !blackout &&
        (isLeft ? Boolean(dynamicState?.leftLightOn) : Boolean(dynamicState?.rightLightOn));

      // Trilhos laterais de aço com rebites de 1px
      px(ctx, x, y, p2 * 2, h, '#18181B');
      px(ctx, x + p1, y, p2, h, '#3F3F46');
      px(ctx, x + w - p2 * 2, y, p2 * 2, h, '#18181B');
      px(ctx, x + w - p2 - p1, y, p2, h, '#3F3F46');
      for (let ry = y + p2 * 2; ry < y + h - p2; ry += p2 * 5) {
        px(ctx, x + p1, ry, p1, p1, '#A1A1AA');
        px(ctx, x + w - p2, ry, p1, p1, '#A1A1AA');
      }

      if (lightOn) {
        const flicker = Math.sin(elapsedSec * 29) > -0.7 ? 0.22 : 0.09;
        ctx.fillStyle = `rgba(186, 230, 253, ${flicker})`;
        ctx.fillRect(x - p2 * 2, y, w + p2 * 4, h);
      }

      const innerX = x + p2 * 2;
      const innerW = Math.max(p2 * 2, w - p2 * 4);

      if (closed) {
        // Porta blindada pesada abaixada com placas rebitadas e faixa de alerta
        px(ctx, innerX, y, innerW, h, '#4B5563');
        for (let ry = y + p2 * 2; ry < y + h - p2 * 5; ry += p2 * 4) {
          px(ctx, innerX + p1, ry, innerW - p2, p2, '#374151');
          px(ctx, innerX + p1, ry + p2, innerW - p2, p1, '#9CA3AF');
        }
        drawPixelStripes(ctx, innerX, y + h - p2 * 4, innerW, p2 * 4, '#EAB308', '#18181B', p2 * 2);
        px(ctx, innerX, y + h - p2 * 4, innerW, p1, '#FEF08A');
      } else {
        // Vão escuro aberto + batente superior com chapa de aço recolhida
        px(ctx, innerX, y, innerW, h, 'rgba(9, 9, 14, 0.55)');
        const lintelH = Math.min(h, Math.max(p2 * 6, Math.round(h * 0.26)));
        px(ctx, innerX, y, innerW, lintelH, '#3F3F46');
        px(ctx, innerX + p1, y + p2, innerW - p2, p2, '#52525B');
        drawPixelStripes(
          ctx,
          innerX,
          y + lintelH - p2 * 3,
          innerW,
          p2 * 3,
          '#EAB308',
          '#18181B',
          p2 * 2
        );
      }
      break;
    }

    case 'door_panel_left':
    case 'door_panel_right': {
      const isLeft = kind === 'door_panel_left';
      const doorClosed = isLeft
        ? Boolean(dynamicState?.leftDoorClosed)
        : Boolean(dynamicState?.rightDoorClosed);
      const lightOn =
        !blackout &&
        (isLeft ? Boolean(dynamicState?.leftLightOn) : Boolean(dynamicState?.rightLightOn));

      const pw = Math.max(p2 * 8, Math.min(w - p2 * 2, p2 * 12));
      const ph = Math.max(p2 * 13, Math.min(h - p2 * 2, p2 * 19));
      const px0 = x + Math.round((w - pw) / 2);
      const py0 = y + Math.round((h - ph) / 2);

      // Conduíte metálico superior + caixa de aço chanfrada
      px(ctx, px0 + Math.round(pw / 2) - p1, y, p2, Math.max(1, py0 - y), '#52525B');
      px(ctx, px0, py0, pw, ph, '#09090B');
      px(ctx, px0 + p1, py0 + p1, pw - p2, ph - p2, '#3F3F46');
      px(ctx, px0 + p2, py0 + p2, pw - p2 * 2, ph - p2 * 2, '#27272A');

      const btnW = pw - p2 * 4;
      const btnH = Math.max(p2 * 3, Math.floor((ph - p2 * 7) / 2));

      // Botão vermelho DOOR (topo)
      const topBtnY = py0 + p2 * 2;
      px(ctx, px0 + p2 * 2 - p1, topBtnY - p1, btnW + p2, btnH + p2, '#09090B');
      px(
        ctx,
        px0 + p2 * 2,
        topBtnY,
        btnW,
        btnH,
        blackout ? '#27272A' : doorClosed ? '#EF4444' : '#991B1B'
      );
      px(
        ctx,
        px0 + p2 * 2 + p1,
        topBtnY + p1,
        Math.max(1, btnW - p2),
        p1,
        blackout ? '#3F3F46' : doorClosed ? '#FECACA' : '#DC2626'
      );

      // Botão branco/azul LIGHT (base)
      const botBtnY = topBtnY + btnH + p2 * 2;
      px(ctx, px0 + p2 * 2 - p1, botBtnY - p1, btnW + p2, btnH + p2, '#09090B');
      px(
        ctx,
        px0 + p2 * 2,
        botBtnY,
        btnW,
        btnH,
        blackout ? '#27272A' : lightOn ? '#BAE6FD' : '#CBD5E1'
      );
      px(
        ctx,
        px0 + p2 * 2 + p1,
        botBtnY + p1,
        Math.max(1, btnW - p2),
        p1,
        blackout ? '#3F3F46' : '#FFFFFF'
      );
      break;
    }

    case 'vent_hatch': {
      // Comporta/trava metálica de duto com aletas de 1px/2px, parafusos e LED
      const sealed = Boolean(dynamicState?.ventSealed);
      px(ctx, x, y, w, h, '#18181B');
      px(ctx, x + p1, y + p1, w - p2, h - p2, '#52525B');
      px(ctx, x + p2 * 2, y + p2 * 2, w - p2 * 4, h - p2 * 4, sealed ? '#3F3F46' : '#09090D');

      // Parafusos nos 4 cantos
      px(ctx, x + p2, y + p2, p2, p2, '#A1A1AA');
      px(ctx, x + w - p2 * 2, y + p2, p2, p2, '#A1A1AA');
      px(ctx, x + p2, y + h - p2 * 2, p2, p2, '#A1A1AA');
      px(ctx, x + w - p2 * 2, y + h - p2 * 2, p2, p2, '#A1A1AA');

      for (let gy = y + p2 * 3; gy < y + h - p2 * 3; gy += p2 * 2) {
        px(ctx, x + p2 * 3, gy, w - p2 * 6, p2, sealed ? '#71717A' : '#27272A');
        px(ctx, x + p2 * 3, gy, w - p2 * 6, p1, sealed ? '#A1A1AA' : '#3F3F46');
      }

      if (!blackout) {
        const pulse = Math.floor(elapsedSec * 4) % 2 === 0;
        const ledCol = sealed ? (pulse ? '#EF4444' : '#F97316') : '#22C55E';
        px(ctx, x + w - p2 * 4, y + p2, p2 * 2, p2, ledCol);
      }
      break;
    }

    case 'office_desk': {
      // Mesa do Escritório de Segurança com 3 monitores CRT, ventilador e copo de refrigerante
      const deskTopY = y + Math.round(h * 0.44);
      const deskH = h - Math.round(h * 0.44);
      // Pernas laterais e gaveteiro sob a mesa
      px(ctx, x + p2, deskTopY + p2 * 3, p2 * 3, deskH - p2 * 3, '#291B12');
      px(ctx, x + w - p2 * 8, deskTopY + p2 * 3, p2 * 7, deskH - p2 * 3, '#382518');
      px(ctx, x + w - p2 * 6, deskTopY + p2 * 6, p2 * 3, p1, '#94A3B8');
      // Tampo de madeira da mesa
      px(ctx, x, deskTopY, w, p2 * 4, '#291B12');
      px(ctx, x + p1, deskTopY + p1, w - p2, p2 * 3, '#5C3D28');
      px(ctx, x + p1, deskTopY + p1, w - p2, p1, '#855A3C');

      // 3 monitores CRT empilhados à esquerda
      const crtX = x + p2 * 2;
      const crtW = Math.max(p2 * 7, Math.round(w * 0.22));
      const crtH = Math.max(p2 * 6, Math.round(h * 0.18));
      const drawMiniCrt = (mx: number, my: number, screenTint: string): void => {
        px(ctx, mx, my, crtW, crtH, '#18181B');
        px(ctx, mx + p1, my + p1, crtW - p2, crtH - p2, '#3F3F46');
        px(ctx, mx + p2, my + p2, crtW - p2 * 2, crtH - p2 * 2, blackout ? '#09090B' : screenTint);
        if (!blackout) {
          ditherArea(ctx, mx + p2, my + p2, crtW - p2 * 2, crtH - p2 * 3, 'rgba(226,232,240,0.22)', p1, 0);
          px(ctx, mx + crtW - p2 * 2, my + crtH - p2, p1, p1, '#22C55E');
        }
      };
      drawMiniCrt(crtX, deskTopY - crtH + p2, '#0F172A');
      drawMiniCrt(crtX + crtW + p1, deskTopY - crtH + p2, '#064E3B');
      drawMiniCrt(crtX + Math.round(crtW * 0.5), deskTopY - crtH * 2 + p2, '#1E293B');

      // Ventilador metálico de mesa no centro
      const fanCx = x + Math.round(w * 0.56);
      const fanBaseY = deskTopY + p1;
      px(ctx, fanCx - p2 * 2, fanBaseY - p2, p2 * 4, p2, '#18181B');
      px(ctx, fanCx - p1, fanBaseY - p2 * 4, p2, p2 * 3, '#27272A');
      const cageR = p2 * 4;
      const cageY = fanBaseY - p2 * 4 - cageR;
      px(ctx, fanCx - cageR, cageY, cageR * 2, cageR * 2, '#18181B');
      px(ctx, fanCx - cageR + p1, cageY + p1, cageR * 2 - p2, cageR * 2 - p2, '#27272A');
      const fanPhase = dynamicState?.fanOn && !blackout ? Math.floor(elapsedSec * 18) % 3 : 0;
      if (fanPhase === 0) {
        px(ctx, fanCx - p1, cageY + p2, p2, cageR * 2 - p2 * 2, '#94A3B8');
        px(ctx, fanCx - cageR + p2, cageY + cageR - p1, cageR * 2 - p2 * 2, p2, '#64748B');
      } else if (fanPhase === 1) {
        px(ctx, fanCx - cageR + p2, cageY + cageR - p1, cageR * 2 - p2 * 2, p2, '#CBD5E1');
        px(ctx, fanCx - p1, cageY + p2, p2, cageR * 2 - p2 * 2, '#64748B');
      } else {
        ditherArea(ctx, fanCx - cageR + p2, cageY + p2, cageR * 2 - p2 * 2, cageR * 2 - p2 * 2, '#CBD5E1', p1, 0);
      }
      px(ctx, fanCx - p1, cageY + cageR - p1, p2, p2, '#E2E8F0');

      // Copo de refrigerante listrado com tampa/canudo + bolinhas de papel
      const cupX = x + w - p2 * 8;
      const cupY = deskTopY - p2 * 4;
      px(ctx, cupX, cupY, p2 * 3, p2 * 5, '#E2E8F0');
      px(ctx, cupX, cupY + p2 * 2, p2 * 3, p2, '#EF4444');
      px(ctx, cupX - p1, cupY, p2 * 4, p1, '#F8FAFC');
      px(ctx, cupX + p2, cupY - p2 * 2, p1, p2 * 2, '#F43F5E');
      // Bolinhas de papel amassado
      px(ctx, cupX + p2 * 4, deskTopY + p2, p2, p2, '#CBD5E1');
      px(ctx, fanCx - p2 * 5, deskTopY + p2, p2, p2, '#E2E8F0');
      break;
    }

    case 'freddy_mask_stand': {
      // Suporte metálico com a Máscara oca do Freddy
      const cx = x + Math.round(w / 2);
      px(ctx, cx - p2 * 5, y + h - p2 * 3, p2 * 10, p2 * 2, '#1F2937');
      px(ctx, cx - p2 * 4, y + h - p2 * 3, p2 * 8, p1, '#6B7280');
      px(ctx, cx - p1, y + Math.round(h * 0.38), p2, Math.round(h * 0.56), '#4B5563');
      px(ctx, cx - p1, y + Math.round(h * 0.38), p1, Math.round(h * 0.56), '#9CA3AF');

      const headW = p2 * 12;
      const headH = p2 * 10;
      const hx = cx - Math.round(headW / 2);
      const hy = y + p2 * 4;
      // Orelhas e cartola
      px(ctx, hx - p2 * 2, hy, p2 * 3, p2 * 3, '#341B0F');
      px(ctx, hx + headW - p2, hy, p2 * 3, p2 * 3, '#341B0F');
      px(ctx, cx - p2 * 2, hy - p2 * 3, p2 * 4, p2 * 3, '#15141E');
      // Cabeça do Freddy
      px(ctx, hx, hy + p2, headW, headH, '#160D09');
      px(ctx, hx + p1, hy + p2 + p1, headW - p2, headH - p2, '#7A4628');
      px(ctx, hx + p2 * 2, hy + p2 + p1, headW - p2 * 4, p1, '#9E623D');
      px(ctx, hx + p2, hy + p2 * 6, headW - p2 * 2, p2 * 4, '#C79265');
      px(ctx, cx - p2, hy + p2 * 6, p2 * 2, p2, '#160D09');
      // Órbitas ocas escuras para vestir
      px(ctx, hx + p2 * 2, hy + p2 * 3, p2 * 3, p2 * 2, '#050508');
      px(ctx, hx + headW - p2 * 5, hy + p2 * 3, p2 * 3, p2 * 2, '#050508');
      break;
    }

    case 'service_terminal': {
      // Terminal de Serviço verde-fósforo (gabinete industrial)
      px(ctx, x + p2 * 2, y + p2, w - p2 * 4, h - p2, '#111827');
      px(ctx, x + p2 * 2 + p1, y + p2 + p1, w - p2 * 4 - p2, h - p2 * 2, '#374151');
      const scrX = x + p2 * 4;
      const scrY = y + p2 * 4;
      const scrW = w - p2 * 8;
      const scrH = Math.round(h * 0.36);
      px(ctx, scrX - p1, scrY - p1, scrW + p2, scrH + p2, '#090D16');
      px(ctx, scrX, scrY, scrW, scrH, blackout ? '#050807' : '#052E16');
      if (!blackout) {
        for (let i = 0; i < 4; i += 1) {
          const lw = Math.max(p2 * 2, ((i * 2 + Math.floor(elapsedSec * 2)) % 4 + 1) * p2 * 2);
          px(
            ctx,
            scrX + p2,
            scrY + p2 + i * (p2 + p1),
            Math.min(scrW - p2 * 2, lw),
            p1,
            i === 0 ? '#86EFAC' : '#22C55E'
          );
        }
      }
      // Teclado chanfrado e LEDs
      const kbY = scrY + scrH + p2 * 2;
      px(ctx, x + p2 * 2, kbY, w - p2 * 4, p2 * 3, '#1F2937');
      ditherArea(ctx, x + p2 * 4, kbY + p1, w - p2 * 8, p2, '#9CA3AF', p1, 0);
      // Grade inferior de ventilação do gabinete
      for (let vy = kbY + p2 * 5; vy < y + h - p2 * 3; vy += p2 * 2) {
        px(ctx, x + p2 * 4, vy, w - p2 * 8, p1, '#111827');
      }
      break;
    }

    case 'punch_clock': {
      // Relógio de Ponto metálico industrial + suporte de cartões
      px(ctx, x + p2 * 3, y + p2 * 2, w - p2 * 6, Math.round(h * 0.56), '#18181B');
      px(ctx, x + p2 * 3 + p1, y + p2 * 2 + p1, w - p2 * 6 - p2, Math.round(h * 0.56) - p2, '#991B1B');
      px(ctx, x + p2 * 4, y + p2 * 3, w - p2 * 8, Math.round(h * 0.4), '#D97706');

      // Mostrador circular/quadrado claro com ponteiros de 1px
      const dialW = Math.max(p2 * 6, w - p2 * 10);
      const dialH = p2 * 7;
      const dialX = x + Math.round((w - dialW) / 2);
      const dialY = y + p2 * 5;
      px(ctx, dialX - p1, dialY - p1, dialW + p2, dialH + p2, '#18181B');
      px(ctx, dialX, dialY, dialW, dialH, '#FEF3C7');
      const dCx = dialX + Math.round(dialW / 2);
      const dCy = dialY + Math.round(dialH / 2);
      px(ctx, dCx, dCy - p2 * 2, p1, p2 * 2 + p1, '#18181B');
      px(ctx, dCx, dCy, p2 * 2, p1, '#DC2626');

      // Fenda + cartão de ponto branco saindo + rack inferior
      const cardY = y + Math.round(h * 0.52);
      px(ctx, dialX + p2, cardY, Math.max(p2 * 3, dialW - p2 * 2), p2 * 4, '#F8FAFC');
      px(ctx, dialX + p2, cardY, Math.max(p2 * 3, dialW - p2 * 2), p2, '#38BDF8');
      // Rack de cartões na metade inferior
      const rackY = y + Math.round(h * 0.64);
      px(ctx, x + p2 * 4, rackY, w - p2 * 8, Math.round(h * 0.3), '#3F3F46');
      for (let ry = rackY + p2; ry < y + h - p2 * 4; ry += p2 * 3) {
        px(ctx, x + p2 * 5, ry, w - p2 * 10, p2, '#E2E8F0');
      }
      break;
    }

    case 'arcade_machine': {
      // 3 variantes de Fliperama: 0 = Fazbear vermelho, 1 = Foxy roxo/azul, 2 = Chica amarelo/verde
      const variant = Math.abs(prop.variant ?? 0) % 3;
      const cabDark = variant === 0 ? '#450A0A' : variant === 1 ? '#1E1B4B' : '#365314';
      const cabMain = variant === 0 ? '#991B1B' : variant === 1 ? '#4338CA' : '#CA8A04';
      const cabTrim = variant === 0 ? '#FBBF24' : variant === 1 ? '#22D3EE' : '#4ADE80';

      px(ctx, x + p2 * 2, y + p1, w - p2 * 4, h - p2, '#09090D');
      px(ctx, x + p2 * 2 + p1, y + p2, w - p2 * 4 - p2, h - p2 * 2, cabDark);
      px(ctx, x + p2 * 3, y + p2 * 2, w - p2 * 6, h - p2 * 3, cabMain);
      // Moldura lateral T-molding de 1px
      px(ctx, x + p2 * 2 + p1, y + p2, p1, h - p2 * 2, cabTrim);
      px(ctx, x + w - p2 * 2 - p2, y + p2, p1, h - p2 * 2, cabTrim);

      // Marquee iluminado superior
      const mqX = x + p2 * 3;
      const mqY = y + p2 * 2;
      const mqW = w - p2 * 6;
      px(ctx, mqX, mqY, mqW, p2 * 4, blackout ? '#27272A' : cabTrim);
      if (!blackout) {
        const tag = variant === 0 ? 'FAZ' : variant === 1 ? 'FOXY' : 'CHICA';
        drawMiniPixelText(ctx, tag, x + Math.round(w / 2), mqY + p1, p1, '#09090D', 'center');
      }

      // Tela CRT inclinada com mini-jogo pixel-art animado
      const scrX = x + p2 * 4;
      const scrY = y + p2 * 8;
      const scrW = w - p2 * 8;
      const scrH = Math.max(p2 * 8, Math.round(h * 0.3));
      px(ctx, scrX - p1, scrY - p1, scrW + p2, scrH + p2, '#09090D');
      px(ctx, scrX, scrY, scrW, scrH, '#070B14');
      if (!blackout) {
        const spriteX =
          scrX +
          p2 +
          Math.round(((Math.sin(elapsedSec * 3 + variant * 1.7) + 1) * 0.5) * Math.max(2, scrW - p2 * 5));
        px(ctx, spriteX, scrY + scrH - p2 * 4, p2 * 2, p2 * 2, cabTrim);
        px(ctx, spriteX + p1, scrY + p2 * 2, p1, p2, '#FEF08A');
        px(ctx, scrX + p2, scrY + p2, scrW - p2 * 2, p1, 'rgba(255,255,255,0.2)');
      }

      // Painel de controle com joystick + botões coloridos + moedeiro
      const deckY = scrY + scrH + p2;
      px(ctx, x + p2 * 2, deckY, w - p2 * 4, p2 * 4, '#18181B');
      px(ctx, x + p2 * 3, deckY + p1, w - p2 * 6, p2 * 2, cabDark);
      // Joystick bola vermelha + 2 botões
      px(ctx, x + p2 * 5, deckY - p2, p1, p2 * 2, '#CBD5E1');
      px(ctx, x + p2 * 5 - p1, deckY - p2 - p1, p2, p2, '#EF4444');
      px(ctx, x + w - p2 * 7, deckY, p2, p1, '#FACC15');
      px(ctx, x + w - p2 * 5, deckY + p1, p2, p1, '#38BDF8');

      // Moedeiro metálico frontal
      const coinY = deckY + p2 * 6;
      const coinW = p2 * 6;
      const coinX = x + Math.round((w - coinW) / 2);
      px(ctx, coinX, coinY, coinW, p2 * 6, '#18181B');
      px(ctx, coinX + p2, coinY + p2 * 2, p1, p2 * 2, '#EF4444');
      px(ctx, coinX + coinW - p2 - p1, coinY + p2 * 2, p1, p2 * 2, '#EF4444');
      break;
    }

    case 'party_table': {
      // Mesa de festa com toalha branca caída, confetes coloridos, pratos e chapéus cônicos
      const legY = y + h - p2 * 6;
      px(ctx, x + p2 * 3, legY, p2 * 2, p2 * 6, '#3E2414');
      px(ctx, x + w - p2 * 5, legY, p2 * 2, p2 * 6, '#3E2414');

      const clothY = y + p2 * 4;
      const clothH = h - p2 * 9;
      px(ctx, x + p1, clothY, w - p2, clothH, '#1E293B');
      px(ctx, x + p2, clothY + p1, w - p2 * 2, clothH - p2, '#F8FAFC');
      // Barra franzida da toalha com faixa festiva vermelha/azul
      px(ctx, x + p2, clothY + clothH - p2 * 4, w - p2 * 2, p2 * 3, '#E2E8F0');
      drawPixelStripes(ctx, x + p2, clothY + clothH - p2 * 5, w - p2 * 2, p2, '#F43F5E', '#38BDF8', p2 * 2);

      // Confetes espalhados na toalha
      const confettiCols = ['#EC4899', '#3B82F6', '#EAB308', '#22C55E', '#A855F7'];
      for (let ci = 0; ci < 12; ci += 1) {
        const cx0 = x + p2 * 4 + ((ci * 17) % Math.max(4, w - p2 * 8));
        const cy0 = clothY + p2 * 3 + ((ci * 11) % Math.max(4, clothH - p2 * 10));
        px(ctx, cx0, cy0, p1 * 2, p1, confettiCols[ci % confettiCols.length]);
      }

      // Chapéus cônicos de festa + pratinhos brancos
      const hatColors = ['#EC4899', '#3B82F6', '#EAB308', '#22C55E'];
      let hatIdx = 0;
      for (let hx = x + p2 * 5; hx < x + w - p2 * 7; hx += p2 * 10) {
        const hc = hatColors[hatIdx % hatColors.length];
        const hy = clothY + p2 * 4 + (hatIdx % 2) * p2 * 4;
        // Pratinho ao lado
        px(ctx, hx + p2 * 5, hy + p2 * 2, p2 * 3, p2 * 2, '#CBD5E1');
        px(ctx, hx + p2 * 5 + p1, hy + p2 * 2, p2 * 2, p1, '#FFFFFF');
        // Chapéu cônico em degraus de 1px/2px + pompom amarelo
        px(ctx, hx, hy + p2 * 2, p2 * 4, p2, hc);
        px(ctx, hx + p1, hy + p2, p2 * 3, p2, hc);
        px(ctx, hx + p2, hy, p2 * 2, p2, hc);
        px(ctx, hx + p2 + p1, hy - p1, p2, p2, '#FEF08A');
        hatIdx += 1;
      }
      break;
    }

    case 'wall_poster': {
      // 4 variantes de pôsteres (0=CELEBRATE!, 1=LET'S PARTY!, 2=RULES, 3=IT'S ME dourado)
      const variant = Math.abs(prop.variant ?? 0) % 4;
      const pw = Math.max(p2 * 14, w - p2 * 4);
      const ph = Math.max(p2 * 16, h - p2 * 4);
      const px0 = x + Math.round((w - pw) / 2);
      const py0 = y + Math.round((h - ph) / 2);

      px(ctx, px0, py0, pw, ph, '#0F0D16');
      const bgCol =
        variant === 0
          ? '#172554'
          : variant === 1
            ? '#1E1B4B'
            : variant === 2
              ? '#F1F5F9'
              : '#1C1608';
      px(ctx, px0 + p1, py0 + p1, pw - p2, ph - p2, bgCol);

      const midX = px0 + Math.round(pw / 2);

      if (variant === 0) {
        // Pôster CELEBRATE! com silhuetas nítidas de Bonnie, Freddy e Chica
        drawMiniPixelText(ctx, 'CELEBRATE!', midX, py0 + p2 * 2, p1, '#FBBF24', 'center');
        const figY = py0 + p2 * 7;
        // Bonnie à esquerda (azul + orelhas longas)
        px(ctx, midX - p2 * 7, figY - p2 * 2, p1, p2 * 2, '#7B74C7');
        px(ctx, midX - p2 * 5, figY - p2 * 2, p1, p2 * 2, '#7B74C7');
        px(ctx, midX - p2 * 7, figY, p2 * 3, p2 * 7, '#5750A3');
        px(ctx, midX - p2 * 6, figY + p2 * 3, p2, p1, '#EF4444');
        // Freddy no centro (marrom + cartola + microfone)
        px(ctx, midX - p2, figY - p2 * 2, p2 * 2, p2 * 2, '#0F172A');
        px(ctx, midX - p2 * 2, figY, p2 * 4, p2 * 8, '#7A4628');
        px(ctx, midX - p2, figY + p2 * 2, p2 * 2, p2 * 2, '#C79265');
        px(ctx, midX - p2, figY + p1, p1, p1, '#7FF9FF');
        px(ctx, midX + p1, figY + p1, p1, p1, '#7FF9FF');
        // Chica à direita (amarela + bico laranja + babador branco)
        px(ctx, midX + p2 * 4, figY, p2 * 3, p2 * 7, '#E6B31E');
        px(ctx, midX + p2 * 5, figY + p2, p2, p1, '#EA6A15');
        px(ctx, midX + p2 * 5, figY + p2 * 3, p2 * 2, p2 * 2, '#F8FAFC');
      } else if (variant === 1) {
        // Pôster LET'S PARTY!
        drawMiniPixelText(ctx, "LET'S", midX, py0 + p2 * 2, p1, '#F472B6', 'center');
        drawMiniPixelText(ctx, 'PARTY!', midX, py0 + p2 * 5 + p1, p1, '#38BDF8', 'center');
        // Balões festivos coloridos + fios de 1px
        px(ctx, midX - p2 * 4, py0 + p2 * 10, p2 * 3, p2 * 3, '#EF4444');
        px(ctx, midX - p2 * 3, py0 + p2 * 13, p1, p2 * 3, '#CBD5E1');
        px(ctx, midX + p2, py0 + p2 * 9, p2 * 3, p2 * 3, '#FACC15');
        px(ctx, midX + p2 * 2, py0 + p2 * 12, p1, p2 * 4, '#CBD5E1');
      } else if (variant === 2) {
        // Pôster RULES da pizzaria
        drawMiniPixelText(ctx, 'RULES', midX, py0 + p2 * 2, p1, '#991B1B', 'center');
        px(ctx, px0 + p2 * 2, py0 + p2 * 5 + p1, pw - p2 * 4, p1, '#991B1B');
        for (let i = 0; i < 5; i += 1) {
          const ly = py0 + p2 * 7 + i * p2 * 2;
          px(ctx, px0 + p2 * 2, ly, p1, p1, '#1E293B');
          px(ctx, px0 + p2 * 4, ly, pw - p2 * 6 - (i % 2) * p2 * 2, p1, '#475569');
        }
      } else {
        // Pôster IT'S ME dourado (Golden Freddy)
        drawMiniPixelText(ctx, "IT'S ME", midX, py0 + p2 * 2, p1, '#FACC15', 'center');
        // Rosto sombrio dourado com pupilas puntiformes brancas
        px(ctx, midX - p2 * 4, py0 + p2 * 7, p2 * 8, p2 * 7, '#C79626');
        px(ctx, midX - p2 * 3, py0 + p2 * 9, p2 * 2, p2 * 2, '#040407');
        px(ctx, midX + p2, py0 + p2 * 9, p2 * 2, p2 * 2, '#040407');
        px(ctx, midX - p2 * 2, py0 + p2 * 10, p1, p1, '#FFFFFF');
        px(ctx, midX + p2 * 2, py0 + p2 * 10, p1, p1, '#FFFFFF');
        px(ctx, midX - p2 * 3, py0 + p2 * 12, p2 * 6, p2 * 2, '#DFB248');
      }
      break;
    }
  }

  ctx.restore();
}

export function renderAnimatronicJumpscare(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  id: FnafAnimatronicId,
  progress01: number,
  gentleMode: boolean
): void {
  const t = clamp01(progress01);
  const p = PALETTES[id];

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Estágios discretos inspirados nos frames originais de FNaF
  const stageFrame = Math.min(7, Math.floor(t * 8));

  if (gentleMode) {
    ctx.fillStyle = `rgba(10, 8, 16, ${0.74 + t * 0.24})`;
    ctx.fillRect(0, 0, viewW, viewH);
  } else {
    ctx.fillStyle = t < 0.1 ? '#1C090F' : '#08060D';
    ctx.fillRect(0, 0, viewW, viewH);

    // Raios laterais pixelados de impacto
    const rayCol = 'rgba(185, 28, 28, 0.24)';
    const barStep = Math.max(10, Math.round(viewH / 22));
    for (let ry = 0; ry < viewH; ry += barStep * 2) {
      const len = Math.round((0.1 + 0.14 * ((ry * 7 + stageFrame) % 3)) * viewW * t);
      px(ctx, 0, ry, len, Math.max(2, Math.round(barStep * 0.5)), rayCol);
      px(
        ctx,
        viewW - len,
        ry + Math.round(barStep * 0.5),
        len,
        Math.max(2, Math.round(barStep * 0.5)),
        rayCol
      );
    }
  }

  const ease = 1 - Math.pow(1 - t, 3);
  const minDim = Math.min(viewW, viewH);
  const targetSize = Math.round(minDim * (gentleMode ? 0.54 + ease * 0.28 : 0.48 + ease * 0.54));

  // Tremor e inclinação de cabeça em múltiplos estágios (respeitando gentleMode sem tremor brusco!)
  const shakeX = gentleMode ? 0 : Math.round(Math.sin(t * 62) * (1 - t * 0.3) * 11);
  const shakeY = gentleMode ? 0 : Math.round(Math.cos(t * 51) * (1 - t * 0.3) * 9);
  const headTiltRad = gentleMode
    ? 0
    : ((stageFrame % 3) - 1) * 0.065 * (0.4 + ease * 0.6);

  // Abertura progressiva da mandíbula revelando a 2ª mandíbula metálica do endoesqueleto
  const jawWave = gentleMode ? ease * 5 : ease * 6 + Math.max(0, Math.sin(t * 24) * 1.6);
  const jawOpenExtra = Math.max(1, Math.min(8, Math.round(jawWave)));

  const off = createOffscreenCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);
  const centerX = Math.round(viewW / 2) + shakeX;
  const centerY = Math.round(viewH / 2) + shakeY;
  const destX = Math.round(centerX - targetSize / 2);
  const destY = Math.round(centerY - targetSize / 2);

  if (gentleMode) {
    ctx.globalAlpha = clamp01(0.35 + ease * 0.65);
  }

  if (off) {
    const octx = off.getContext('2d');
    if (octx) {
      paintPortrait48(octx, id, {
        scareMode: true,
        jawOpenExtra,
        stageFrame,
      });
    }
    ctx.save();
    ctx.translate(centerX, centerY);
    if (headTiltRad !== 0) {
      ctx.rotate(headTiltRad);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      off,
      -Math.round(targetSize / 2),
      -Math.round(targetSize / 2),
      targetSize,
      targetSize
    );
    ctx.restore();
  } else {
    // Fallback direto sem offscreen canvas
    ctx.save();
    ctx.translate(destX, destY);
    paintPortrait48(ctx, id, { scareMode: true, jawOpenExtra, stageFrame });
    ctx.restore();
  }

  // Garras / Gancho do Foxy / Dedos da Puppet avançando nas bordas inferiores
  const clawW = Math.max(24, Math.round(targetSize * 0.24));
  const clawH = Math.max(32, Math.round(targetSize * 0.36));
  const clawY = Math.round(viewH - clawH * (0.62 + ease * 0.38)) + shakeY;
  const leftClawX = destX - Math.round(clawW * 0.32);
  const rightClawX = destX + targetSize - Math.round(clawW * 0.68);
  const fingerW = Math.max(4, Math.round(clawW * 0.22));

  if (id === 'foxy') {
    // Gancho gigante de aço polido avançando na esquerda + garra metálica na direita
    px(ctx, leftClawX + Math.round(clawW * 0.3), clawY + Math.round(clawH * 0.45), Math.round(clawW * 0.55), Math.round(clawH * 0.55), '#1F2937');
    px(ctx, leftClawX + Math.round(clawW * 0.42), clawY + Math.round(clawH * 0.12), fingerW * 2, Math.round(clawH * 0.36), ENDO_MID);
    px(ctx, leftClawX + Math.round(clawW * 0.15), clawY, Math.round(clawW * 0.45), fingerW, ENDO_LIGHT);
    px(ctx, leftClawX + Math.round(clawW * 0.12), clawY, fingerW, Math.round(clawH * 0.28), ENDO_SPEC);
  } else {
    // Mão esquerda articulada com 3 garras
    px(ctx, leftClawX, clawY + Math.round(clawH * 0.32), clawW, Math.round(clawH * 0.68), p.outline);
    px(ctx, leftClawX + 4, clawY + Math.round(clawH * 0.36), clawW - 8, Math.round(clawH * 0.64), p.primary);
    for (let fi = 0; fi < 3; fi += 1) {
      const fx = leftClawX + Math.round(fi * (clawW * 0.33));
      px(ctx, fx, clawY, fingerW + 4, Math.round(clawH * 0.36), p.outline);
      px(ctx, fx + 2, clawY + 2, fingerW, Math.round(clawH * 0.28), id === 'puppet' ? p.muzzle : ENDO_LIGHT);
    }
  }

  // Mão direita articulada com 3 garras
  px(ctx, rightClawX, clawY + Math.round(clawH * 0.32), clawW, Math.round(clawH * 0.68), p.outline);
  px(ctx, rightClawX + 4, clawY + Math.round(clawH * 0.36), clawW - 8, Math.round(clawH * 0.64), p.primary);
  for (let fi = 0; fi < 3; fi += 1) {
    const fx = rightClawX + Math.round(fi * (clawW * 0.33));
    px(ctx, fx, clawY, fingerW + 4, Math.round(clawH * 0.36), p.outline);
    px(ctx, fx + 2, clawY + 2, fingerW, Math.round(clawH * 0.28), id === 'puppet' ? p.muzzle : ENDO_LIGHT);
  }

  ctx.restore();
}

export function renderCctvPixelFilter(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  elapsedSec: number,
  opts: FnafCctvFilterOptions
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  if (opts.videoFault) {
    // Falha total de vídeo: estática pesada + VIDEO ERROR
    px(ctx, 0, 0, viewW, viewH, '#0B0D12');
    const block = 6;
    const seedBase = Math.floor(elapsedSec * (opts.gentleMode ? 6 : 16));
    for (let gy = 0; gy < viewH; gy += block * 2) {
      for (let gx = 0; gx < viewW; gx += block * 3) {
        const hash = ((gx * 31 + gy * 17 + seedBase * 53) & 0xff) / 255;
        if (hash > 0.54) {
          const shade = hash > 0.82 ? 'rgba(203, 213, 225, 0.24)' : 'rgba(100, 116, 139, 0.16)';
          px(ctx, gx, gy, block * 2, block, shade);
        }
      }
    }

    ctx.fillStyle = '#EF4444';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('! ERRO DE VÍDEO !', viewW / 2, viewH / 2 - 10);
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('REINICIE O SISTEMA NO TERMINAL', viewW / 2, viewH / 2 + 12);
    ctx.textAlign = 'start';
  } else if (opts.audioOnly) {
    // Modo AUDIO ONLY (Cozinha): fundo escuro + barras de onda sonora quando kitchenActive
    px(ctx, 0, 0, viewW, viewH, '#0A0B10');
    ctx.fillStyle = '#FACC15';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('— SOMENTE ÁUDIO —', viewW / 2, Math.round(viewH * 0.34));
    ctx.fillStyle = '#94A3B8';
    ctx.font = '11px monospace';
    ctx.fillText('SINAL DE CÂMERA DESATIVADO', viewW / 2, Math.round(viewH * 0.42));

    const barCount = 15;
    const barW = 8;
    const gap = 5;
    const totalW = barCount * barW + (barCount - 1) * gap;
    const startX = Math.round((viewW - totalW) / 2);
    const midY = Math.round(viewH * 0.62);

    for (let i = 0; i < barCount; i += 1) {
      const wave = opts.kitchenActive
        ? Math.abs(Math.sin(elapsedSec * 9.5 + i * 0.85) * Math.cos(elapsedSec * 5.2 - i * 0.4))
        : 0.08;
      const bh = Math.max(4, Math.round(wave * 44));
      px(
        ctx,
        startX + i * (barW + gap),
        midY - Math.round(bh / 2),
        barW,
        bh,
        opts.kitchenActive ? '#F59E0B' : '#334155'
      );
    }
    ctx.textAlign = 'start';
  } else {
    // Lavagem esverdeada/fria sutil de monitor de segurança
    ctx.fillStyle = 'rgba(14, 32, 28, 0.16)';
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // Glitch intenso de movimento estilo FNaF (faixas horizontais VHS + SINAL INTERROMPIDO)
  if (opts.movementGlitch && !opts.videoFault) {
    const glitchTick = Math.floor(elapsedSec * (opts.gentleMode ? 8 : 24));
    px(
      ctx,
      0,
      0,
      viewW,
      viewH,
      opts.gentleMode ? 'rgba(9, 11, 18, 0.62)' : 'rgba(8, 10, 16, 0.76)'
    );

    const bandCount = opts.gentleMode ? 7 : 13;
    for (let b = 0; b < bandCount; b += 1) {
      const by = ((b * 67 + glitchTick * 37) % Math.max(1, viewH - 12));
      const bh = 4 + ((b * 13 + glitchTick * 7) % 14);
      const offset = ((b * 29 + glitchTick * 19) % 24) - 12;
      const bright = (b + glitchTick) % 3 === 0;
      px(
        ctx,
        Math.max(0, offset),
        by,
        viewW - Math.abs(offset),
        bh,
        bright
          ? opts.gentleMode
            ? 'rgba(203, 213, 225, 0.22)'
            : 'rgba(241, 245, 249, 0.38)'
          : 'rgba(71, 85, 105, 0.32)'
      );
      // Ruído granulado dentro da faixa VHS
      for (let sx = 8; sx < viewW - 16; sx += 18) {
        if (((sx + by + glitchTick * 11) & 3) === 0) {
          px(ctx, sx, by + 1, 10, 2, 'rgba(248, 250, 252, 0.48)');
        }
      }
    }

    // Banner piscante "SINAL INTERROMPIDO"
    const bannerW = Math.min(viewW - 24, 236);
    const bannerH = 26;
    const bx = Math.round((viewW - bannerW) / 2);
    const by = Math.round(viewH * 0.48 - bannerH / 2);
    px(ctx, bx, by, bannerW, bannerH, 'rgba(9, 11, 18, 0.88)');
    px(ctx, bx, by, bannerW, 2, '#FACC15');
    px(ctx, bx, by + bannerH - 2, bannerW, 2, '#FACC15');
    ctx.fillStyle = '#FACC15';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('// SINAL INTERROMPIDO //', viewW / 2, by + bannerH / 2);
    ctx.textAlign = 'start';
  }

  // Scanlines horizontais CRT finas (1px/2px a cada 4px)
  ctx.fillStyle = 'rgba(8, 10, 14, 0.24)';
  for (let sy = 0; sy < viewH; sy += 4) {
    ctx.fillRect(0, sy, viewW, 2);
  }

  // Granulação pixelada fina (2x1 / 2x2)
  const grainSteps = opts.gentleMode ? 20 : 42;
  const frameTick = Math.floor(elapsedSec * (opts.gentleMode ? 8 : 20));
  ctx.fillStyle = 'rgba(226, 232, 240, 0.12)';
  for (let i = 0; i < grainSteps; i += 1) {
    const gx = ((i * 73 + frameTick * 41) % Math.max(1, viewW - 4));
    const gy = ((i * 127 + frameTick * 29) % Math.max(1, viewH - 3));
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Vinheta CRT nas 4 bordas
  const vThick = Math.max(10, Math.round(Math.min(viewW, viewH) * 0.045));
  ctx.fillStyle = 'rgba(5, 6, 10, 0.42)';
  ctx.fillRect(0, 0, viewW, vThick);
  ctx.fillRect(0, viewH - vThick, viewW, vThick);
  ctx.fillRect(0, vThick, vThick, viewH - vThick * 2);
  ctx.fillRect(viewW - vThick, vThick, vThick, viewH - vThick * 2);

  // Cantoneiras brancas CRT nítidas de 2px
  const m = 12;
  const arm = 18;
  const cCol = 'rgba(226, 232, 240, 0.74)';
  px(ctx, m, m, arm, 2, cCol);
  px(ctx, m, m, 2, arm, cCol);
  px(ctx, viewW - m - arm, m, arm, 2, cCol);
  px(ctx, viewW - m - 2, m, 2, arm, cCol);
  px(ctx, m, viewH - m - 2, arm, 2, cCol);
  px(ctx, m, viewH - m - arm, 2, arm, cCol);
  px(ctx, viewW - m - arm, viewH - m - 2, arm, 2, cCol);
  px(ctx, viewW - m - 2, viewH - m - arm, 2, arm, cCol);

  // Indicador ● REC piscando + Código/Nome da Câmera
  const recVisible = Math.floor(elapsedSec * 2) % 2 === 0;
  if (recVisible) {
    px(ctx, m + 10, m + 10, 8, 8, '#EF4444');
    px(ctx, m + 12, m + 12, 2, 2, '#FCA5A5');
  }
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 12px monospace';
  ctx.textBaseline = 'top';
  ctx.fillText('REC', m + 23, m + 8);

  const label = `${opts.camCode} • ${opts.camName.toUpperCase()}`;
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(label, m + 10, viewH - m - 20);

  ctx.restore();
}
