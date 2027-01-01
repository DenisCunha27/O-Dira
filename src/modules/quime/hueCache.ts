const MAX_CACHED_VARIANTS = 128;
const MAX_ROTATED_PROPS = 128;

const tintedCache = new Map<string, HTMLCanvasElement>();
const rotatedPropCache = new Map<string, HTMLCanvasElement>();

export function normalizeHue(hue?: number): number {
  if (!hue || !Number.isFinite(hue)) return 0;
  const mod = Math.round(hue) % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function normalizeSaturation(saturation?: number): number {
  if (saturation === undefined || !Number.isFinite(saturation)) return 100;
  return Math.max(40, Math.min(160, Math.round(saturation)));
}

export function normalizeRotation(rotation?: number): number {
  if (!rotation || !Number.isFinite(rotation)) return 0;
  const mod = Math.round(rotation) % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Gera e mantém em cache (LRU) um Canvas offscreen com `hue-rotate` aplicado sob demanda.
 * Nunca executa `ctx.filter` dentro do loop de renderização principal.
 */
export function getTintedAsset(
  assetKey: string,
  source: HTMLImageElement | HTMLCanvasElement,
  hue?: number,
  saturation?: number
): HTMLImageElement | HTMLCanvasElement {
  const normHue = normalizeHue(hue);
  const normSat = normalizeSaturation(saturation);

  if (normHue === 0 && normSat === 100) {
    return source;
  }

  const key = `${assetKey}|h:${normHue}|s:${normSat}`;
  const existing = tintedCache.get(key);
  if (existing) {
    tintedCache.delete(key);
    tintedCache.set(key, existing);
    return existing;
  }

  const w = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const h = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  if (w <= 0 || h <= 0) return source;

  const offscreen = document.createElement('canvas');
  offscreen.width = w;
  offscreen.height = h;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return source;

  ctx.imageSmoothingEnabled = false;
  const parts: string[] = [];
  if (normHue !== 0) parts.push(`hue-rotate(${normHue}deg)`);
  if (normSat !== 100) parts.push(`saturate(${normSat}%)`);
  ctx.filter = parts.join(' ');
  ctx.drawImage(source, 0, 0);
  ctx.filter = 'none';

  if (tintedCache.size >= MAX_CACHED_VARIANTS) {
    const oldestKey = tintedCache.keys().next().value;
    if (oldestKey !== undefined) {
      tintedCache.delete(oldestKey);
    }
  }
  tintedCache.set(key, offscreen);
  return offscreen;
}

/**
 * Cache offscreen integrado para Objetos com Rotação (`0°–360°`) + Hue Shift.
 * Pré-renderiza o recorte rotacionado com `imageSmoothingEnabled = false` fora do loop de frame.
 */
export function getRotatedTintedTileCanvas(
  assetKey: string,
  source: HTMLImageElement | HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  hue?: number,
  rotation?: number
): HTMLCanvasElement | null {
  const normRot = normalizeRotation(rotation);
  if (normRot === 0 || sw <= 0 || sh <= 0) return null;

  const normHue = normalizeHue(hue);
  const key = `${assetKey}|${sx},${sy},${sw},${sh}|h:${normHue}|r:${normRot}`;
  const cached = rotatedPropCache.get(key);
  if (cached) {
    rotatedPropCache.delete(key);
    rotatedPropCache.set(key, cached);
    return cached;
  }

  const tintedSource = getTintedAsset(assetKey, source, normHue);
  const rad = (normRot * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const outW = Math.max(1, Math.ceil(sw * absCos + sh * absSin));
  const outH = Math.max(1, Math.ceil(sw * absSin + sh * absCos));

  const offscreen = document.createElement('canvas');
  offscreen.width = outW;
  offscreen.height = outH;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  ctx.drawImage(tintedSource, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  ctx.restore();

  if (rotatedPropCache.size >= MAX_ROTATED_PROPS) {
    const oldest = rotatedPropCache.keys().next().value;
    if (oldest !== undefined) rotatedPropCache.delete(oldest);
  }
  rotatedPropCache.set(key, offscreen);
  return offscreen;
}

export function clearTintedAssetCache(): void {
  tintedCache.clear();
  rotatedPropCache.clear();
}
