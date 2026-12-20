/**
 * QUIME PIXEL SYSTEM — Fonte Unica de Verdade Visual (Direcao de Arte Pixel Art)
 *
 * Regras:
 * 1) Paleta Mestra de 44 cores organizadas em rampas com Hue Shifting:
 *    - Sombras sempre deslocam para matizes frios (indigo/violeta/ciano).
 *    - Luzes sempre deslocam para matizes quentes (amarelo/creme).
 *    - Proibido sombrear com #000000 ou clarear com #FFFFFF puro.
 * 2) Zero mixels & zero borrao: todas as posicoes e escalas em inteiros.
 */

export const QUIME_PIXEL_FONT_STACK = "'Silkscreen', 'Press Start 2P', 'IBM Plex Mono', monospace";
export const QUIME_PIXEL_DISPLAY_FONT = "'Press Start 2P', 'Silkscreen', monospace";

export const QUIME_PALETTE = {
  // Contornos coloridos escuros (sel-out — zero #000000)
  inkDeep: '#181425',
  inkNight: '#231F36',
  inkPlum: '#31253B',
  inkUmber: '#3A261E',
  inkWine: '#4A192C',
  inkShadow: 'rgba(24, 20, 37, 0.42)',
  inkShadowStrong: 'rgba(24, 20, 37, 0.68)',

  // Rampas com hue shifting (do mais escuro/frio ao mais claro/quente)
  grass: ['#1E4D45', '#296E52', '#3D9455', '#67BD52', '#A8E05F'] as const,
  dirt: ['#3A261E', '#593627', '#825036', '#B3784C', '#DBAB74'] as const,
  stone: ['#222538', '#333B54', '#505D78', '#7C8BA1', '#B5C2D1'] as const,
  water: ['#1E3266', '#265494', '#3184BD', '#54B7D6', '#9BE6E3'] as const,
  skin: ['#6E3D3F', '#9E5C52', '#CC886E', '#EDB58E', '#FCE0B8'] as const,
  neon: ['#2E1638', '#6B2259', '#B82E6B', '#F26470', '#FFD466'] as const,
  fire: ['#611829', '#A82628', '#E35723', '#FA9C2D', '#FFF078'] as const,
  night: ['#120F24', '#1E1A3B', '#2F2D5C', '#4D4B82', '#7B80B3'] as const,

  // UI Pixelada & Acentos semanticos
  uiBg: '#191528',
  uiSurface: '#242038',
  uiSurfaceElevated: '#312B4B',
  uiBorderDark: '#120F20',
  uiBorderMid: '#565078',
  uiBorderLight: '#9FA6C9',
  uiCream: '#F4ECD8',
  uiMuted: '#A8AFC9',
  uiGold: '#F7C648',
  uiAmber: '#E88B38',
  uiEmerald: '#4FD17B',
  uiSky: '#5EC5F2',
  uiRose: '#E84A63',
  uiViolet: '#A875F2',
} as const;

export type QuimeRampName =
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'water'
  | 'skin'
  | 'neon'
  | 'fire'
  | 'night';

// --- Conversoes de Cor & Hue Shifting ---

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface HslColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

export function parseHexColor(hex: string): RgbColor | null {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  if (clean.length >= 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  return null;
}

function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l: l * 100 };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h / 6) * 360, s: s * 100, l: l * 100 };
}

function hslToRgb({ h, s, l }: HslColor): RgbColor {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  if (sn === 0) {
    const v = ln * 255;
    return { r: v, g: v, b: v };
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: hue2rgb(p, q, hn + 1 / 3) * 255,
    g: hue2rgb(p, q, hn) * 255,
    b: hue2rgb(p, q, hn - 1 / 3) * 255,
  };
}

function shiftHueToward(current: number, target: number, strength: number): number {
  let diff = ((target - current + 540) % 360) - 180;
  return (current + diff * strength + 360) % 360;
}

const HUE_SHIFT_CACHE = new Map<string, string>();

/**
 * Hue Shifting coerente (sem #000000 ou #FFFFFF):
 * - amount < 0: desloca matiz em direcao a roxo-azul frio (252 deg), aumenta levemente saturacao.
 * - amount > 0: desloca matiz em direcao a amarelo-ouro quente (50 deg), evita branco estourado.
 */
export function hueShiftShade(hex: string, amount: number): string {
  const key = `${hex}_${Math.round(amount * 100)}`;
  const cached = HUE_SHIFT_CACHE.get(key);
  if (cached) return cached;

  const rgb = parseHexColor(hex);
  if (!rgb) return hex;
  if (Math.abs(amount) < 0.01) return rgbToHex(rgb);

  const hsl = rgbToHsl(rgb);
  const mag = Math.min(1, Math.abs(amount));

  if (amount < 0) {
    // Sombra mais fria e rica (violeta/azul profundo, nunca preto puro)
    const targetHue = hsl.s < 8 ? 252 : shiftHueToward(hsl.h, 252, mag * 0.42);
    const nextS = hsl.s < 6 ? 18 * mag : Math.min(92, hsl.s + mag * 14);
    const nextL = Math.max(9, hsl.l * (1 - mag * 0.64));
    const res = rgbToHex(hslToRgb({ h: targetHue, s: nextS, l: nextL }));
    HUE_SHIFT_CACHE.set(key, res);
    return res;
  }

  // Luz mais quente (amarelo sol/creme, evitando estourar para branco absoluto)
  const targetHue = hsl.s < 8 ? 48 : shiftHueToward(hsl.h, 52, mag * 0.38);
  const nextS = Math.max(12, hsl.s - mag * 8);
  const nextL = Math.min(93, hsl.l + (95 - hsl.l) * mag * 0.62);
  const res = rgbToHex(hslToRgb({ h: targetHue, s: nextS, l: nextL }));
  HUE_SHIFT_CACHE.set(key, res);
  return res;
}

/**
 * Gera contorno colorido escuro harmonioso a partir de uma cor base (sel-out).
 */
export function coloredOutlineFor(hex: string): string {
  const rgb = parseHexColor(hex);
  if (!rgb) return QUIME_PALETTE.inkDeep;
  const hsl = rgbToHsl(rgb);
  const targetHue = shiftHueToward(hsl.h, 258, 0.45);
  return rgbToHex(
    hslToRgb({
      h: targetHue,
      s: Math.min(72, Math.max(26, hsl.s * 0.8)),
      l: 12,
    })
  );
}

/**
 * Converte hex + alpha em rgba() sem poluir com rgb puro preto.
 */
export function hexWithAlpha(hex: string, alpha: number): string {
  const rgb = parseHexColor(hex);
  if (!rgb) return `rgba(24, 20, 37, ${alpha})`;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

// --- Hash Deterministico de Coordenadas ---

export function hashCoord(x: number, y: number, salt = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

export function hashCoordInt(x: number, y: number, mod: number, salt = 0): number {
  if (mod <= 1) return 0;
  return Math.floor(hashCoord(x, y, salt) * mod) % mod;
}

// --- Primitivas Pixel-Crisp de Canvas (Zero Subpixel / Zero Mixels) ---

export function setupCrispContext(ctx: CanvasRenderingContext2D): void {
  ctx.imageSmoothingEnabled = false;
}

/**
 * Calcula escala inteira para viewport preservando resolucao virtual fixa e pixel 100% uniforme.
 */
export function computeIntegerCanvasScale(
  containerWidth: number,
  containerHeight: number,
  logicalWidth: number,
  logicalHeight: number,
  minScale = 1,
  maxScale = 6
): { scale: number; displayWidth: number; displayHeight: number } {
  if (containerWidth <= 0 || containerHeight <= 0 || logicalWidth <= 0 || logicalHeight <= 0) {
    return { scale: minScale, displayWidth: logicalWidth * minScale, displayHeight: logicalHeight * minScale };
  }
  const raw = Math.min(containerWidth / logicalWidth, containerHeight / logicalHeight);
  const scale = Math.max(minScale, Math.min(maxScale, Math.floor(raw)));
  return {
    scale,
    displayWidth: logicalWidth * scale,
    displayHeight: logicalHeight * scale,
  };
}

/** Retangulo alinhado a pixels inteiros. */
export function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (rw === 0 || rh === 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(rx, ry, rw, rh);
}

/** Retangulo estilizado com contorno colorido escuro (sel-out) e chanfro de 1px nos cantos. */
export function pxOutlineRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fillColor: string,
  outlineColor: string = QUIME_PALETTE.inkDeep,
  highlightColor?: string,
  pixelUnit = 1
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(pixelUnit * 3, Math.round(w));
  const rh = Math.max(pixelUnit * 3, Math.round(h));
  const u = Math.max(1, Math.round(pixelUnit));

  // Contorno externo com cantos chanfrados (estilo pixel art)
  ctx.fillStyle = outlineColor;
  ctx.fillRect(rx + u, ry, rw - u * 2, rh);
  ctx.fillRect(rx, ry + u, rw, rh - u * 2);

  // Preenchimento interno
  ctx.fillStyle = fillColor;
  ctx.fillRect(rx + u, ry + u, rw - u * 2, rh - u * 2);

  if (highlightColor) {
    ctx.fillStyle = highlightColor;
    ctx.fillRect(rx + u, ry + u, rw - u * 2, u);
  }
}

/**
 * Sombra de contato oval construida estritamente com linhas horizontais de pixel
 * (nunca usa ctx.ellipse anti-aliased nem gradiente borrado).
 */
export function pxShadowOval(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string = QUIME_PALETTE.inkShadow,
  step = 1
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const irx = Math.max(2, Math.round(rx));
  const iry = Math.max(1, Math.round(ry));
  const s = Math.max(1, Math.round(step));
  ctx.fillStyle = color;
  for (let dy = -iry; dy <= iry; dy += s) {
    const ny = dy / (iry + 0.35);
    const span = Math.round(irx * Math.sqrt(Math.max(0, 1 - ny * ny)));
    if (span <= 0) continue;
    const snappedSpan = Math.max(s, Math.round(span / s) * s);
    ctx.fillRect(icx - snappedSpan, icy + dy, snappedSpan * 2, s);
  }
}

/** Circulo solido desenhado com scanlines inteiras (sem anti-aliasing). */
export function pxPixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  step = 1
): void {
  pxShadowOval(ctx, cx, cy, radius, radius, color, step);
}

/**
 * Brilho em degraus pixelados (3 aneis concentricos sem createRadialGradient).
 */
export function pxStepHalo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  color: string,
  step = 2,
  alphaScale = 1
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const r3 = Math.max(4, Math.round(outerRadius));
  const r2 = Math.max(3, Math.round(outerRadius * 0.65));
  const r1 = Math.max(2, Math.round(outerRadius * 0.34));

  pxShadowOval(ctx, icx, icy, r3, Math.round(r3 * 0.85), hexWithAlpha(color, 0.11 * alphaScale), step);
  pxShadowOval(ctx, icx, icy, r2, Math.round(r2 * 0.85), hexWithAlpha(color, 0.19 * alphaScale), step);
  pxShadowOval(ctx, icx, icy, r1, Math.round(r1 * 0.85), hexWithAlpha(color, 0.30 * alphaScale), step);
}

/** Linha ortogonal/diagonal tracejada em blocos de pixel (Bresenham em degraus). */
export function pxDashedLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 2,
  dashOn = 4,
  dashOff = 4
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const period = Math.max(1, dashOn + dashOff);
  const half = Math.floor(thickness / 2);
  let count = 0;

  ctx.fillStyle = color;
  while (true) {
    if (count % period < dashOn) {
      ctx.fillRect(ix0 - half, iy0 - half, thickness, thickness);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
    count++;
    if (count > 4096) break;
  }
}

export interface DayCycleAtmosphere {
  label: string;
  tintHex: string;
  tintAlpha: number;
  lightIntensity: number; // 0 (dia claro) .. 1 (noite plena)
  vignetteAlpha: number;
}

export function getDayCycleAtmosphere(
  phase: 'morning' | 'afternoon' | 'night'
): DayCycleAtmosphere {
  if (phase === 'night') {
    return {
      label: 'Noite',
      tintHex: QUIME_PALETTE.night[0],
      tintAlpha: 0.36,
      lightIntensity: 1,
      vignetteAlpha: 0.34,
    };
  }
  if (phase === 'afternoon') {
    return {
      label: 'Entardecer',
      tintHex: QUIME_PALETTE.fire[2],
      tintAlpha: 0.14,
      lightIntensity: 0.55,
      vignetteAlpha: 0.16,
    };
  }
  return {
    label: 'Dia',
    tintHex: QUIME_PALETTE.fire[4],
    tintAlpha: 0.03,
    lightIntensity: 0.08,
    vignetteAlpha: 0.06,
  };
}
