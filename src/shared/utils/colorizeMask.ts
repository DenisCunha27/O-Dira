/**
 * Krita-style Colorize Mask ("Preencher Line art") pure algorithm.
 * Multi-source BFS region fill seeded by user color guide strokes,
 * respecting line-art barriers with optional gap closing and anti-halo expansion.
 * Strict TypeScript, zero external dependencies.
 */

export interface ColorizeGuideStroke {
  id: string;
  color: string;
  isTransparent?: boolean;
  size: number;
  points: Array<{ x: number; y: number }>;
}

export interface ColorizeMaskParams {
  width: number;
  height: number;
  /** Flattened RGBA pixels of visible line art (length = width * height * 4) */
  lineArtData: Uint8ClampedArray;
  guideStrokes: ColorizeGuideStroke[];
  /** Closes small gaps in line art by dilating barriers by N pixels (0..3) */
  gapClosePx?: number;
  /** Whether the line-art source was composited over an opaque light/white background */
  opaqueBackground?: boolean;
  /** Luminance threshold (0..255) below which pixels count as dark line art on opaque bg */
  barrierLumaThreshold?: number;
}

export function parseHexRgba(hex: string): [number, number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b, 255];
    }
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b, 255];
    }
  }
  return [59, 130, 246, 255];
}

function dilateBinaryMask(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  if (radius <= 0) return src;
  let current = src;
  for (let step = 0; step < radius; step++) {
    const next = new Uint8Array(current);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const idx = row + x;
        if (current[idx]) continue;
        if (
          (x > 0 && current[idx - 1]) ||
          (x + 1 < w && current[idx + 1]) ||
          (y > 0 && current[idx - w]) ||
          (y + 1 < h && current[idx + w])
        ) {
          next[idx] = 1;
        }
      }
    }
    current = next;
  }
  return current;
}

function stampStrokeSeeds(
  seedMap: Int16Array,
  w: number,
  h: number,
  points: Array<{ x: number; y: number }>,
  radius: number,
  label: number
): void {
  if (points.length === 0) return;
  const r = Math.max(1, Math.round(radius));
  const r2 = r * r;

  const stampDisk = (cx: number, cy: number) => {
    const minX = Math.max(0, cx - r);
    const maxX = Math.min(w - 1, cx + r);
    const minY = Math.max(0, cy - r);
    const maxY = Math.min(h - 1, cy + r);
    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const row = y * w;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          seedMap[row + x] = label;
        }
      }
    }
  };

  for (let i = 0; i < points.length; i++) {
    const p0 = points[i];
    const x0 = Math.round(p0.x);
    const y0 = Math.round(p0.y);
    stampDisk(x0, y0);
    if (i + 1 < points.length) {
      const p1 = points[i + 1];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / Math.max(1, r * 0.5)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        stampDisk(Math.round(p0.x + dx * t), Math.round(p0.y + dy * t));
      }
    }
  }
}

/**
 * Computes RGBA flat-color regions from guide strokes constrained by line art.
 * Returns a Uint8ClampedArray of size width * height * 4.
 */
export function computeColorizeMaskFill(params: ColorizeMaskParams): Uint8ClampedArray {
  const {
    width,
    height,
    lineArtData,
    guideStrokes,
    gapClosePx = 1,
    opaqueBackground = false,
    barrierLumaThreshold = 205,
  } = params;

  const total = width * height;
  const out = new Uint8ClampedArray(total * 4);
  if (total === 0 || guideStrokes.length === 0) return out;

  // 1. Build barrier mask from line art
  const rawBarrier = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const off = i * 4;
    const r = lineArtData[off];
    const g = lineArtData[off + 1];
    const b = lineArtData[off + 2];
    const a = lineArtData[off + 3];
    if (opaqueBackground) {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (a >= 32 && luma < barrierLumaThreshold) {
        rawBarrier[i] = 1;
      }
    } else {
      if (a >= 48) {
        rawBarrier[i] = 1;
      }
    }
  }

  const clampedGap = Math.max(0, Math.min(3, Math.round(gapClosePx)));
  const barrier = dilateBinaryMask(rawBarrier, width, height, clampedGap);

  // 2. Rasterize guide strokes into label seeds (1..N for colors, -1 for transparent mask)
  const palette: Array<[number, number, number, number]> = [[0, 0, 0, 0]];
  const seedMap = new Int16Array(total); // 0 = unassigned, -1 = transparent, >=1 = palette index
  for (const stroke of guideStrokes) {
    if (stroke.points.length === 0) continue;
    let label = -1;
    if (!stroke.isTransparent) {
      label = palette.length;
      palette.push(parseHexRgba(stroke.color));
    }
    const radius = Math.max(1, stroke.size / 2);
    stampStrokeSeeds(seedMap, width, height, stroke.points, radius, label);
  }

  // 3. Multi-source BFS region growth respecting barriers
  const region = new Int16Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  for (let i = 0; i < total; i++) {
    const s = seedMap[i];
    if (s !== 0 && !barrier[i]) {
      region[i] = s;
      queue[tail++] = i;
    }
  }

  while (head < tail) {
    const idx = queue[head++];
    const lbl = region[idx];
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) {
      const n = idx - 1;
      if (region[n] === 0 && !barrier[n]) {
        region[n] = lbl;
        queue[tail++] = n;
      }
    }
    if (x + 1 < width) {
      const n = idx + 1;
      if (region[n] === 0 && !barrier[n]) {
        region[n] = lbl;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = idx - width;
      if (region[n] === 0 && !barrier[n]) {
        region[n] = lbl;
        queue[tail++] = n;
      }
    }
    if (y + 1 < height) {
      const n = idx + width;
      if (region[n] === 0 && !barrier[n]) {
        region[n] = lbl;
        queue[tail++] = n;
      }
    }
  }

  // 4. Expand 1px under line-art edges so dark lines sit cleanly with zero white halo
  const finalRegion = new Int16Array(region);
  const expandPasses = Math.max(1, clampedGap);
  for (let pass = 0; pass < expandPasses; pass++) {
    const prev = pass === 0 ? region : new Int16Array(finalRegion);
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const idx = row + x;
        if (prev[idx] !== 0) continue;
        // Only bleed into barrier/edge pixels bordering a colored region
        const neighbor =
          (x > 0 && prev[idx - 1] > 0 ? prev[idx - 1] : 0) ||
          (x + 1 < width && prev[idx + 1] > 0 ? prev[idx + 1] : 0) ||
          (y > 0 && prev[idx - width] > 0 ? prev[idx - width] : 0) ||
          (y + 1 < height && prev[idx + width] > 0 ? prev[idx + width] : 0);
        if (neighbor > 0) {
          finalRegion[idx] = neighbor;
        }
      }
    }
  }

  // 5. Write final RGBA buffer
  for (let i = 0; i < total; i++) {
    const lbl = finalRegion[i];
    if (lbl > 0) {
      const rgba = palette[lbl];
      const off = i * 4;
      out[off] = rgba[0];
      out[off + 1] = rgba[1];
      out[off + 2] = rgba[2];
      out[off + 3] = rgba[3];
    }
  }

  return out;
}
