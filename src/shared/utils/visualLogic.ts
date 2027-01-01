import type {
  GalleryMediaItem,
  KritaBrushPresetId,
  MannequinFingerCurl,
  MoodBoard,
  Scene3DData,
  Scene3DModelInstance,
  VisualRecentFile,
} from '../../core/types/vault';

export type VisualFormatMode = 'raster' | 'vector';

export interface KritaBrushPresetMeta {
  id: KritaBrushPresetId;
  label: string;
  hardness: number; // 0..100
  flow: number; // 1..100
  spacing: number; // 0.05..0.5
  taper: boolean;
  jitter: number; // 0..1
  tipShape: 'round' | 'flat' | 'grain' | 'bristle' | 'pixel' | 'scatter' | 'calligraphy';
  blendMode?: GlobalCompositeOperation;
}

export const KRITA_BRUSH_PRESETS: KritaBrushPresetMeta[] = [
  { id: 'hard_round', label: 'Redondo Duro', hardness: 94, flow: 100, spacing: 0.1, taper: false, jitter: 0, tipShape: 'round' },
  { id: 'airbrush_soft', label: 'Aerógrafo Suave', hardness: 10, flow: 42, spacing: 0.08, taper: false, jitter: 0, tipShape: 'round' },
  { id: 'ink_pen', label: 'Nanquim Preciso', hardness: 100, flow: 100, spacing: 0.06, taper: true, jitter: 0, tipShape: 'round' },
  { id: 'calligraphy_nib', label: 'Caligrafia Pena', hardness: 96, flow: 98, spacing: 0.06, taper: true, jitter: 0, tipShape: 'calligraphy' },
  { id: 'pencil_grain', label: 'Lápis Grafite', hardness: 76, flow: 74, spacing: 0.12, taper: true, jitter: 0.34, tipShape: 'grain' },
  { id: 'charcoal_rough', label: 'Carvão Texturizado', hardness: 62, flow: 68, spacing: 0.13, taper: true, jitter: 0.55, tipShape: 'grain' },
  { id: 'pastel_chalk', label: 'Giz Pastel', hardness: 54, flow: 76, spacing: 0.11, taper: false, jitter: 0.42, tipShape: 'bristle' },
  { id: 'marker_flat', label: 'Marcador Chanfrado', hardness: 88, flow: 62, spacing: 0.07, taper: false, jitter: 0, tipShape: 'flat' },
  { id: 'watercolor_wet', label: 'Aquarela Úmida', hardness: 24, flow: 38, spacing: 0.12, taper: true, jitter: 0.18, tipShape: 'round' },
  { id: 'oil_impasto', label: 'Óleo Cerdas', hardness: 82, flow: 92, spacing: 0.09, taper: true, jitter: 0.14, tipShape: 'bristle' },
  { id: 'pixel_crisp', label: 'Pixel Art Nítido', hardness: 100, flow: 100, spacing: 0.12, taper: false, jitter: 0, tipShape: 'pixel' },
  { id: 'scatter_stars', label: 'Partículas & Brilhos', hardness: 80, flow: 85, spacing: 0.42, taper: false, jitter: 0.85, tipShape: 'scatter' },
  { id: 'glow_fx', label: 'Brilho Neon FX', hardness: 18, flow: 68, spacing: 0.09, taper: false, jitter: 0, tipShape: 'round', blendMode: 'lighter' },
  { id: 'smudge', label: 'Esfumar & Mistura', hardness: 35, flow: 55, spacing: 0.12, taper: false, jitter: 0.05, tipShape: 'round' },
];

export const MANNEQUIN_JOINT_META: Record<
  string,
  { label: string; min: [number, number, number]; max: [number, number, number]; dragAxisOrder: ['x' | 'y', 'x' | 'y'] }
> = {
  neck: { label: 'Pescoço & Cabeça', min: [-0.7, -1.2, -0.5], max: [0.8, 1.2, 0.5], dragAxisOrder: ['y', 'x'] },
  spine: { label: 'Tronco / Coluna', min: [-0.65, -1.1, -0.55], max: [0.95, 1.1, 0.55], dragAxisOrder: ['y', 'x'] },
  leftShoulder: { label: 'Ombro Esquerdo', min: [-2.8, -1.6, -0.45], max: [1.8, 1.6, 2.85], dragAxisOrder: ['y', 'x'] },
  leftElbow: { label: 'Cotovelo Esquerdo', min: [-2.55, -0.35, -0.25], max: [0, 0.35, 0.25], dragAxisOrder: ['y', 'x'] },
  leftWrist: { label: 'Punho Esquerdo', min: [-1.2, -1.1, -1.1], max: [1.2, 1.1, 1.1], dragAxisOrder: ['y', 'x'] },
  rightShoulder: { label: 'Ombro Direito', min: [-2.8, -1.6, -2.85], max: [1.8, 1.6, 0.45], dragAxisOrder: ['y', 'x'] },
  rightElbow: { label: 'Cotovelo Direito', min: [-2.55, -0.35, -0.25], max: [0, 0.35, 0.25], dragAxisOrder: ['y', 'x'] },
  rightWrist: { label: 'Punho Direito', min: [-1.2, -1.1, -1.1], max: [1.2, 1.1, 1.1], dragAxisOrder: ['y', 'x'] },
  leftHip: { label: 'Quadril / Coxa Esq.', min: [-2.05, -0.9, -0.35], max: [1.65, 0.9, 1.45], dragAxisOrder: ['y', 'x'] },
  leftKnee: { label: 'Joelho Esquerdo', min: [0, -0.2, -0.2], max: [2.45, 0.2, 0.2], dragAxisOrder: ['y', 'x'] },
  leftAnkle: { label: 'Tornozelo Esquerdo', min: [-0.95, -0.45, -0.45], max: [0.95, 0.45, 0.45], dragAxisOrder: ['y', 'x'] },
  rightHip: { label: 'Quadril / Coxa Dir.', min: [-2.05, -0.9, -1.45], max: [1.65, 0.9, 0.35], dragAxisOrder: ['y', 'x'] },
  rightKnee: { label: 'Joelho Direito', min: [0, -0.2, -0.2], max: [2.45, 0.2, 0.2], dragAxisOrder: ['y', 'x'] },
  rightAnkle: { label: 'Tornozelo Direito', min: [-0.95, -0.45, -0.45], max: [0.95, 0.45, 0.45], dragAxisOrder: ['y', 'x'] },
};

export function clampMannequinJoint(
  jointKey: string,
  euler: [number, number, number]
): [number, number, number] {
  const limits = MANNEQUIN_JOINT_META[jointKey];
  if (!limits) {
    return [
      Math.max(-3.14, Math.min(3.14, euler[0])),
      Math.max(-3.14, Math.min(3.14, euler[1])),
      Math.max(-3.14, Math.min(3.14, euler[2])),
    ];
  }
  return [
    Math.max(limits.min[0], Math.min(limits.max[0], euler[0])),
    Math.max(limits.min[1], Math.min(limits.max[1], euler[1])),
    Math.max(limits.min[2], Math.min(limits.max[2], euler[2])),
  ];
}

export function mirrorPoseJoints(
  joints: Record<string, [number, number, number]>
): Record<string, [number, number, number]> {
  const next: Record<string, [number, number, number]> = {};
  const pairs: Array<[string, string]> = [
    ['leftShoulder', 'rightShoulder'],
    ['leftElbow', 'rightElbow'],
    ['leftWrist', 'rightWrist'],
    ['leftHip', 'rightHip'],
    ['leftKnee', 'rightKnee'],
    ['leftAnkle', 'rightAnkle'],
  ];
  if (joints.neck) {
    next.neck = clampMannequinJoint('neck', [joints.neck[0], -joints.neck[1], -joints.neck[2]]);
  }
  if (joints.spine) {
    next.spine = clampMannequinJoint('spine', [joints.spine[0], -joints.spine[1], -joints.spine[2]]);
  }
  for (const [lKey, rKey] of pairs) {
    const l = joints[lKey] || [0, 0, 0];
    const r = joints[rKey] || [0, 0, 0];
    next[lKey] = clampMannequinJoint(lKey, [r[0], -r[1], -r[2]]);
    next[rKey] = clampMannequinJoint(rKey, [l[0], -l[1], -l[2]]);
  }
  return next;
}

export interface ArtboardFitResult {
  scale: number;
  width: number;
  height: number;
  percent: number;
}

/**
 * Calculates proportional display size and CSS scale factor so an artboard
 * occupies ~75%-85% (default 80%) of the usable central editor viewport.
 */
export function computeArtboardFit(params: {
  viewportWidth: number;
  viewportHeight: number;
  artboardWidth: number;
  artboardHeight: number;
  fillRatio?: number;
  minSize?: number;
}): ArtboardFitResult {
  const fill = Math.max(0.4, Math.min(0.95, params.fillRatio ?? 0.8));
  const minSize = params.minSize ?? 120;
  const vw = Math.max(minSize, params.viewportWidth);
  const vh = Math.max(minSize, params.viewportHeight);
  const aw = Math.max(1, params.artboardWidth);
  const ah = Math.max(1, params.artboardHeight);
  const availW = vw * fill;
  const availH = vh * fill;
  const scale = Math.min(availW / aw, availH / ah);
  return {
    scale,
    width: Math.max(minSize, Math.round(aw * scale)),
    height: Math.max(minSize, Math.round(ah * scale)),
    percent: Math.max(1, Math.round(scale * 100)),
  };
}

/**
 * Computes new pan offset when zooming around a cursor point relative to viewport center.
 */
export function computePointerZoomPan(params: {
  offsetFromCenterX: number;
  offsetFromCenterY: number;
  currentZoom: number;
  nextZoom: number;
  currentPan: { x: number; y: number };
}): { x: number; y: number } {
  const ratio = params.nextZoom / Math.max(0.01, params.currentZoom);
  return {
    x: params.offsetFromCenterX - (params.offsetFromCenterX - params.currentPan.x) * ratio,
    y: params.offsetFromCenterY - (params.offsetFromCenterY - params.currentPan.y) * ratio,
  };
}

/**
 * Exponential moving average stabilizer used during live drawing (stabilizer 0..100).
 */
export function stabilizePoint(
  prev: { x: number; y: number },
  next: { x: number; y: number },
  stabilizerPercent: number
): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(95, stabilizerPercent));
  const follow = 1 - clamped / 100;
  return {
    x: prev.x + (next.x - prev.x) * follow,
    y: prev.y + (next.y - prev.y) * follow,
  };
}

/**
 * Subdivides jagged stroke samples using Chaikin corner-cutting smoothing.
 */
export function smoothStrokePoints<T extends { x: number; y: number }>(
  points: T[],
  iterations = 1
): Array<{ x: number; y: number }> {
  if (points.length < 3 || iterations <= 0) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }
  let current: Array<{ x: number; y: number }> = points.map((p) => ({ x: p.x, y: p.y }));
  for (let iter = 0; iter < iterations; iter++) {
    const next: Array<{ x: number; y: number }> = [current[0]];
    for (let i = 0; i < current.length - 1; i++) {
      const a = current[i];
      const b = current[i + 1];
      next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;
  let r = 0, g = 0, b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (full.length !== 6) return { h: 215, s: 0.75, v: 0.96 };
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

/**
 * Determines whether a file enables raster/PhotoCraft tools or SVG/VectorCraft tools.
 * PNG/JPG/WebP strictly disable SVG/vector editing tools.
 */
export function detectVisualFormatMode(input?: {
  mimeType?: string;
  name?: string;
  hasVectorShapes?: boolean;
}): VisualFormatMode {
  if (!input) return 'raster';
  const mime = (input.mimeType || '').toLowerCase();
  const name = (input.name || '').toLowerCase();
  if (mime.includes('svg') || name.endsWith('.svg')) {
    return 'vector';
  }
  if (mime.startsWith('image/') && !mime.includes('svg')) {
    return 'raster';
  }
  if (/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name)) {
    return 'raster';
  }
  return input.hasVectorShapes ? 'vector' : 'raster';
}

export function canRestore3DFromGalleryItem(item?: Partial<GalleryMediaItem> | null): boolean {
  return Boolean(
    item?.scene3dData &&
      typeof item.scene3dData === 'object' &&
      Array.isArray(item.scene3dData.models) &&
      item.scene3dData.models.length > 0
  );
}

export function cloneScene3D(scene: Scene3DData): Scene3DData {
  return structuredClone(scene);
}

export function serializeScene3D(scene: Scene3DData): string {
  return JSON.stringify(scene);
}

export function deserializeScene3D(raw: string): Scene3DData | null {
  try {
    const parsed = JSON.parse(raw) as Partial<Scene3DData>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.models)) return null;
    return {
      id: typeof parsed.id === 'string' ? parsed.id : `s3d_${Date.now()}`,
      name: typeof parsed.name === 'string' ? parsed.name : 'Cena 3D',
      bgColor: typeof parsed.bgColor === 'string' ? parsed.bgColor : '#10141C',
      lightAzimuth: typeof parsed.lightAzimuth === 'number' ? parsed.lightAzimuth : 42,
      lightElevation: typeof parsed.lightElevation === 'number' ? parsed.lightElevation : 55,
      lightIntensity: typeof parsed.lightIntensity === 'number' ? parsed.lightIntensity : 1.4,
      cameraPosition:
        Array.isArray(parsed.cameraPosition) && parsed.cameraPosition.length === 3
          ? (parsed.cameraPosition as [number, number, number])
          : [2.4, 2.0, 3.6],
      cameraTarget:
        Array.isArray(parsed.cameraTarget) && parsed.cameraTarget.length === 3
          ? (parsed.cameraTarget as [number, number, number])
          : [0, 1.05, 0],
      models: parsed.models,
      previewDataUrl: parsed.previewDataUrl,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export const HAND_FINGER_PRESETS: Record<
  'aberta' | 'relaxada' | 'punho' | 'apontar' | 'vitoria' | 'segurar',
  MannequinFingerCurl
> = {
  aberta: { polegar: 0, indicador: 0, medio: 0, anelar: 0, minimo: 0 },
  relaxada: { polegar: 16, indicador: 14, medio: 20, anelar: 26, minimo: 30 },
  punho: { polegar: 68, indicador: 82, medio: 86, anelar: 88, minimo: 88 },
  apontar: { polegar: 48, indicador: 0, medio: 78, anelar: 84, minimo: 84 },
  vitoria: { polegar: 52, indicador: 0, medio: 0, anelar: 82, minimo: 84 },
  segurar: { polegar: 42, indicador: 52, medio: 56, anelar: 62, minimo: 66 },
};

export const MANNEQUIN_BODY_PRESETS: Record<
  'neutro' | 'heroico' | 'corrida' | 'guarda' | 'sentado',
  Record<string, [number, number, number]>
> = {
  neutro: {
    neck: [0, 0, 0],
    spine: [0, 0, 0],
    leftShoulder: [-0.05, 0, 0.14],
    leftElbow: [-0.14, 0, 0],
    leftWrist: [0, 0, 0],
    rightShoulder: [-0.05, 0, -0.14],
    rightElbow: [-0.14, 0, 0],
    rightWrist: [0, 0, 0],
    leftHip: [-0.03, 0, 0.04],
    leftKnee: [0.04, 0, 0],
    leftAnkle: [-0.01, 0, 0],
    rightHip: [-0.03, 0, -0.04],
    rightKnee: [0.04, 0, 0],
    rightAnkle: [-0.01, 0, 0],
  },
  heroico: {
    neck: [0.05, -0.22, 0],
    spine: [-0.08, 0.14, 0],
    leftShoulder: [0.18, 0, 0.35],
    leftElbow: [-0.65, 0, 0.06],
    leftWrist: [0, 0, 0.1],
    rightShoulder: [-0.28, 0.1, -0.45],
    rightElbow: [-0.85, 0, -0.06],
    rightWrist: [0, 0, -0.12],
    leftHip: [-0.24, 0.08, 0.14],
    leftKnee: [0.32, 0, 0],
    leftAnkle: [-0.1, 0, 0],
    rightHip: [0.22, -0.08, -0.14],
    rightKnee: [0.14, 0, 0],
    rightAnkle: [-0.1, 0, 0],
  },
  corrida: {
    neck: [0.12, 0, 0],
    spine: [0.22, 0.16, 0],
    leftShoulder: [0.62, 0, 0.14],
    leftElbow: [-1.15, 0, 0],
    leftWrist: [0, 0, 0],
    rightShoulder: [-0.75, 0, -0.14],
    rightElbow: [-1.1, 0, 0],
    rightWrist: [0, 0, 0],
    leftHip: [-0.78, 0, 0.04],
    leftKnee: [0.92, 0, 0],
    leftAnkle: [0.2, 0, 0],
    rightHip: [0.68, 0, -0.04],
    rightKnee: [0.55, 0, 0],
    rightAnkle: [-0.2, 0, 0],
  },
  guarda: {
    neck: [-0.05, 0.25, 0],
    spine: [0.14, -0.24, 0],
    leftShoulder: [-0.95, 0.45, 0.22],
    leftElbow: [-1.35, 0, 0],
    leftWrist: [0.15, 0, 0],
    rightShoulder: [-0.78, -0.35, -0.18],
    rightElbow: [-1.45, 0, 0],
    rightWrist: [-0.15, 0, 0],
    leftHip: [-0.42, 0.15, 0.16],
    leftKnee: [0.52, 0, 0],
    leftAnkle: [0.12, 0, 0],
    rightHip: [0.32, -0.15, -0.16],
    rightKnee: [0.38, 0, 0],
    rightAnkle: [0.1, 0, 0],
  },
  sentado: {
    neck: [0.06, 0, 0],
    spine: [-0.06, 0, 0],
    leftShoulder: [-0.25, 0, 0.18],
    leftElbow: [-0.72, 0, 0],
    leftWrist: [0, 0, 0],
    rightShoulder: [-0.25, 0, -0.18],
    rightElbow: [-0.72, 0, 0],
    rightWrist: [0, 0, 0],
    leftHip: [-1.48, 0, 0.12],
    leftKnee: [1.45, 0, 0],
    leftAnkle: [0.05, 0, 0],
    rightHip: [-1.48, 0, -0.12],
    rightKnee: [1.45, 0, 0],
    rightAnkle: [0.05, 0, 0],
  },
};

export type MocapPreset = 'none' | 'idle' | 'walk' | 'run' | 'jump' | 'combat' | '67';

export function computeMocapJoints(
  preset: MocapPreset,
  phasePct: number
): Record<string, [number, number, number]> {
  const safePhase = Number.isFinite(phasePct) ? phasePct : 0;
  const t = (safePhase / 100) * Math.PI * 2;
  const s = Math.sin(t);
  const c = Math.cos(t);
  const base = structuredClone(MANNEQUIN_BODY_PRESETS.neutro);

  if (preset === 'idle') {
    base.spine = [0.05 * s, 0.08 * c, 0];
    base.neck = [-0.04 * s, 0.1 * s, 0];
    base.leftShoulder = [-0.06 + 0.06 * s, 0, 0.16 + 0.04 * c];
    base.rightShoulder = [-0.06 - 0.06 * s, 0, -0.16 - 0.04 * c];
  } else if (preset === 'walk') {
    base.spine = [0.08, 0.12 * s, 0];
    base.leftHip = [-0.55 * s, 0, 0.03];
    base.rightHip = [0.55 * s, 0, -0.03];
    base.leftKnee = [Math.max(0.05, 0.75 * c), 0, 0];
    base.rightKnee = [Math.max(0.05, -0.75 * c), 0, 0];
    base.leftShoulder = [0.45 * s, 0, 0.12];
    base.rightShoulder = [-0.45 * s, 0, -0.12];
    base.leftElbow = [-0.45 - Math.max(0, 0.35 * s), 0, 0];
    base.rightElbow = [-0.45 - Math.max(0, -0.35 * s), 0, 0];
  } else if (preset === 'run') {
    base.spine = [0.28, 0.2 * s, 0];
    base.leftHip = [-0.95 * s, 0, 0.04];
    base.rightHip = [0.95 * s, 0, -0.04];
    base.leftKnee = [Math.max(0.15, 1.25 * c), 0, 0];
    base.rightKnee = [Math.max(0.15, -1.25 * c), 0, 0];
    base.leftShoulder = [0.85 * s, 0, 0.15];
    base.rightShoulder = [-0.85 * s, 0, -0.15];
    base.leftElbow = [-1.25, 0, 0];
    base.rightElbow = [-1.25, 0, 0];
  } else if (preset === 'jump') {
    const air = Math.max(0, Math.sin((safePhase / 100) * Math.PI));
    base.spine = [0.18 * (1 - air) - 0.1 * air, 0, 0];
    base.leftHip = [-0.65 * air - 0.35 * (1 - air), 0, 0.12];
    base.rightHip = [-0.55 * air - 0.35 * (1 - air), 0, -0.12];
    base.leftKnee = [1.1 * air + 0.65 * (1 - air), 0, 0];
    base.rightKnee = [0.95 * air + 0.65 * (1 - air), 0, 0];
    base.leftShoulder = [-1.6 * air + 0.3 * (1 - air), 0, 0.35];
    base.rightShoulder = [-1.6 * air + 0.3 * (1 - air), 0, -0.35];
  } else if (preset === 'combat') {
    base.spine = [0.18, -0.45 + 0.35 * s, 0];
    base.neck = [0, 0.35 - 0.2 * s, 0];
    base.leftShoulder = [-0.95 - 0.5 * Math.max(0, s), 0.2, 0.3];
    base.leftElbow = [-1.2 + 0.7 * Math.max(0, s), 0, 0];
    base.rightShoulder = [-0.75, -0.25, -0.35];
    base.rightElbow = [-1.35, 0, 0];
    base.leftHip = [-0.35, 0, 0.18];
    base.rightHip = [0.35, 0, -0.18];
    base.leftKnee = [0.45, 0, 0];
    base.rightKnee = [0.35, 0, 0];
  } else if (preset === '67') {
    const groove = Math.cos(2 * t);
    base.spine = clampMannequinJoint('spine', [0.06 + 0.05 * groove, 0.14 * s, -0.06 * s]);
    base.neck = clampMannequinJoint('neck', [0.08 + 0.06 * groove, -0.1 * s, 0.05 * s]);
    base.leftShoulder = clampMannequinJoint('leftShoulder', [
      -0.42 - 0.34 * s,
      0.12,
      0.28 + 0.08 * s,
    ]);
    base.rightShoulder = clampMannequinJoint('rightShoulder', [
      -0.42 + 0.34 * s,
      -0.12,
      -0.28 + 0.08 * s,
    ]);
    base.leftElbow = clampMannequinJoint('leftElbow', [-1.38 - 0.34 * s, 0, 0.08]);
    base.rightElbow = clampMannequinJoint('rightElbow', [-1.38 + 0.34 * s, 0, -0.08]);
    base.leftWrist = clampMannequinJoint('leftWrist', [-0.2 - 0.18 * c, 1.05, 0.18]);
    base.rightWrist = clampMannequinJoint('rightWrist', [-0.2 + 0.18 * c, -1.05, -0.18]);
    base.leftHip = clampMannequinJoint('leftHip', [-0.08 - 0.04 * groove, 0, 0.07]);
    base.rightHip = clampMannequinJoint('rightHip', [-0.08 - 0.04 * groove, 0, -0.07]);
    base.leftKnee = clampMannequinJoint('leftKnee', [0.16 + 0.06 * groove, 0, 0]);
    base.rightKnee = clampMannequinJoint('rightKnee', [0.16 + 0.06 * groove, 0, 0]);
    base.leftAnkle = clampMannequinJoint('leftAnkle', [-0.08 - 0.02 * groove, 0, 0]);
    base.rightAnkle = clampMannequinJoint('rightAnkle', [-0.08 - 0.02 * groove, 0, 0]);
  }

  return base;
}

export function pushVisualRecentFile(
  list: VisualRecentFile[],
  entry: Omit<VisualRecentFile, 'id' | 'openedAt'>
): VisualRecentFile[] {
  const filtered = list.filter(
    (item) => !(item.tool === entry.tool && item.targetId === entry.targetId)
  );
  return [
    {
      ...entry,
      id: `vrf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      openedAt: new Date().toISOString(),
    },
    ...filtered,
  ].slice(0, 12);
}

export function findMoodBoardPath(boards: MoodBoard[], boardId: string): MoodBoard[] {
  const path: MoodBoard[] = [];
  const seen = new Set<string>();
  let cur: MoodBoard | undefined = boards.find((b) => b.id === boardId);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    path.unshift(cur);
    cur = cur.parentBoardId ? boards.find((b) => b.id === cur?.parentBoardId) : undefined;
  }
  return path;
}

export function createMannequinInstance(
  name = 'Manequim',
  rigMode: 'procedural' = 'procedural'
): Scene3DModelInstance {
  return {
    id: `m3d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    kind: 'mannequin',
    usdzPreset: rigMode,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    color: '#DFD7C8',
    mass: { torso: 1, shoulders: 1, arms: 1, legs: 1, hips: 1, head: 1 },
    showFacePoints: true,
    joints: structuredClone(MANNEQUIN_BODY_PRESETS.neutro),
    leftFingers: { ...HAND_FINGER_PRESETS.relaxada },
    rightFingers: { ...HAND_FINGER_PRESETS.relaxada },
  };
}

export interface ParsedGallerySearchQuery {
  kindFilter: 'all' | 'image' | 'video';
  personQueries: string[];
  textQuery: string;
}

/**
 * Parses Gallery search bar tokens:
 * - `@imagem` / `@imagens` / `@foto` / `@fotos` / `@image` -> kindFilter: 'image'
 * - `@video` / `@videos` / `@vídeo` / `@vídeos` -> kindFilter: 'video'
 * - `@pessoa <nome>` (stops at next `@` token or end of string; supports multiple) -> personQueries
 * - remaining text -> textQuery
 */
export function parseGallerySearchQuery(raw: string): ParsedGallerySearchQuery {
  let kindFilter: 'all' | 'image' | 'video' = 'all';
  const personQueries: string[] = [];
  const textParts: string[] = [];

  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    const lower = token.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (['@imagem', '@imagens', '@image', '@foto', '@fotos'].includes(lower)) {
      kindFilter = 'image';
      i += 1;
      continue;
    }
    if (['@video', '@videos'].includes(lower)) {
      kindFilter = 'video';
      i += 1;
      continue;
    }
    if (lower === '@pessoa' || lower === '@pessoas') {
      const nameParts: string[] = [];
      i += 1;
      while (i < tokens.length && !tokens[i].startsWith('@')) {
        nameParts.push(tokens[i]);
        i += 1;
      }
      const joined = nameParts.join(' ').trim().toLowerCase();
      if (joined) personQueries.push(joined);
      continue;
    }
    if (lower.startsWith('@pessoa:')) {
      const inline = token.slice(token.indexOf(':') + 1).trim().toLowerCase();
      if (inline) personQueries.push(inline);
      i += 1;
      continue;
    }
    textParts.push(token);
    i += 1;
  }

  return {
    kindFilter,
    personQueries,
    textQuery: textParts.join(' ').trim().toLowerCase(),
  };
}

/**
 * Detects whether a GalleryMediaItem is an animated asset (GIF, WebP animation, WebM/video, or tagged animation).
 */
export function isAnimatedGalleryItem(
  item: Pick<GalleryMediaItem, 'name' | 'mimeType' | 'kind' | 'tags' | 'categories'>
): boolean {
  const mime = (item.mimeType || '').toLowerCase();
  const name = (item.name || '').toLowerCase();
  if (item.kind === 'video') return true;
  if (mime === 'image/gif' || mime === 'image/webp' || mime.startsWith('video/')) return true;
  if (/\.(gif|webp|webm|mp4|mov|apng)$/i.test(name)) return true;
  const hay = [...(item.tags || []), ...(item.categories || [])]
    .join(' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return hay.includes('animac') || hay.includes('animat') || hay.includes('gif');
}

/**
 * Converts a #RGB or #RRGGBB hex color into an rgba(r, g, b, alpha) string.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(56, 189, 248, ${Math.max(0, Math.min(1, alpha))})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const a = Math.max(0, Math.min(1, Number(alpha.toFixed(2))));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
