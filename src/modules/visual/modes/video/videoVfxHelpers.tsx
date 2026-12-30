import type {
  StudioColorLut,
  StudioFilmClip,
  StudioKeyframeEasing,
} from '../../../../core/types/vault';

export interface EasingCurveSpec {
  id: StudioKeyframeEasing;
  label: string;
  cp: [number, number, number, number];
  miniPath: string;
}

export const KEYFRAME_EASING_SPECS: Record<StudioKeyframeEasing, EasingCurveSpec> = {
  linear: {
    id: 'linear',
    label: 'Linear',
    cp: [0.25, 0.25, 0.75, 0.75],
    miniPath: 'M 3 21 L 29 3',
  },
  'ease-in': {
    id: 'ease-in',
    label: 'Ease In',
    cp: [0.55, 0.0, 1.0, 0.45],
    miniPath: 'M 3 21 C 18 21, 29 14, 29 3',
  },
  'ease-out': {
    id: 'ease-out',
    label: 'Ease Out',
    cp: [0.0, 0.55, 0.45, 1.0],
    miniPath: 'M 3 21 C 3 10, 14 3, 29 3',
  },
  'ease-in-out': {
    id: 'ease-in-out',
    label: 'Ease In-Out',
    cp: [0.65, 0.0, 0.35, 1.0],
    miniPath: 'M 3 21 C 19 21, 13 3, 29 3',
  },
};

export const KEYFRAME_EASING_LIST: StudioKeyframeEasing[] = [
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
];

export function applyKeyframeEasing(t: number, easing: StudioKeyframeEasing = 'linear'): number {
  const c = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'ease-in':
      return c * c * c;
    case 'ease-out': {
      const inv = 1 - c;
      return 1 - inv * inv * inv;
    }
    case 'ease-in-out':
      return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
    case 'linear':
    default:
      return c;
  }
}

export interface InterpolatedClipTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  anchorX: number;
  anchorY: number;
}

export function interpolateClipKeyframes(
  clip: StudioFilmClip,
  progress01: number
): InterpolatedClipTransform {
  const baseAnchorX = clip.anchorX ?? 50;
  const baseAnchorY = clip.anchorY ?? 50;
  const base: InterpolatedClipTransform = {
    x: 0,
    y: 0,
    scale: clip.scale ?? 1,
    rotation: clip.rotation ?? 0,
    opacity: clip.opacity ?? 1,
    anchorX: baseAnchorX,
    anchorY: baseAnchorY,
  };

  const kfs = clip.keyframes;
  if (!kfs || kfs.length === 0) return base;

  const sorted = [...kfs].sort((a, b) => a.timeOffset - b.timeOffset);
  const t = Math.max(0, Math.min(1, progress01));

  if (sorted.length === 1 || t <= sorted[0].timeOffset) {
    const k = sorted[0];
    return {
      x: k.x,
      y: k.y,
      scale: k.scale,
      rotation: k.rotation,
      opacity: k.opacity,
      anchorX: k.anchorX ?? baseAnchorX,
      anchorY: k.anchorY ?? baseAnchorY,
    };
  }

  const last = sorted[sorted.length - 1];
  if (t >= last.timeOffset) {
    return {
      x: last.x,
      y: last.y,
      scale: last.scale,
      rotation: last.rotation,
      opacity: last.opacity,
      anchorX: last.anchorX ?? baseAnchorX,
      anchorY: last.anchorY ?? baseAnchorY,
    };
  }

  let prev = sorted[0];
  let next = last;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (t >= sorted[i].timeOffset && t <= sorted[i + 1].timeOffset) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.timeOffset - prev.timeOffset);
  const raw = (t - prev.timeOffset) / span;
  const easing: StudioKeyframeEasing = next.easing ?? prev.easing ?? 'linear';
  const e = applyKeyframeEasing(raw, easing);
  const lerp = (a: number, b: number) => a + (b - a) * e;

  return {
    x: lerp(prev.x, next.x),
    y: lerp(prev.y, next.y),
    scale: lerp(prev.scale, next.scale),
    rotation: lerp(prev.rotation, next.rotation),
    opacity: lerp(prev.opacity, next.opacity),
    anchorX: lerp(prev.anchorX ?? baseAnchorX, next.anchorX ?? baseAnchorX),
    anchorY: lerp(prev.anchorY ?? baseAnchorY, next.anchorY ?? baseAnchorY),
  };
}

export interface ColorLutSpec {
  id: StudioColorLut;
  label: string;
  shortLabel: string;
  cssFilter: string;
  overlayGradient?: string;
  canvasStops?: Array<[number, string]>;
  canvasRadial?: boolean;
  blendMode?: GlobalCompositeOperation;
  cssBlendMode?: 'soft-light' | 'multiply' | 'screen';
  overlayOpacity?: number;
  swatch: [string, string];
}

export const COLOR_LUT_SPECS: Record<StudioColorLut, ColorLutSpec> = {
  none: {
    id: 'none',
    label: 'Nenhum',
    shortLabel: 'Nenhum',
    cssFilter: '',
    swatch: ['#334155', '#64748B'],
  },
  cinema: {
    id: 'cinema',
    label: 'Cinema Teal-Orange',
    shortLabel: 'Cinema',
    cssFilter: 'contrast(116%) saturate(114%) brightness(97%)',
    overlayGradient:
      'linear-gradient(135deg, rgba(13,148,136,0.36) 0%, rgba(15,23,42,0.06) 48%, rgba(249,115,22,0.38) 100%)',
    canvasStops: [
      [0, 'rgba(13,148,136,0.36)'],
      [0.48, 'rgba(15,23,42,0.06)'],
      [1, 'rgba(249,115,22,0.38)'],
    ],
    blendMode: 'soft-light',
    cssBlendMode: 'soft-light',
    overlayOpacity: 0.85,
    swatch: ['#0D9488', '#F97316'],
  },
  noir: {
    id: 'noir',
    label: 'Noir',
    shortLabel: 'Noir',
    cssFilter: 'grayscale(100%) contrast(146%) brightness(92%)',
    overlayGradient:
      'radial-gradient(circle at center, rgba(255,255,255,0.08) 0%, rgba(0,0,0,0.48) 100%)',
    canvasStops: [
      [0, 'rgba(255,255,255,0.06)'],
      [1, 'rgba(0,0,0,0.45)'],
    ],
    canvasRadial: true,
    blendMode: 'multiply',
    cssBlendMode: 'multiply',
    overlayOpacity: 0.55,
    swatch: ['#0F172A', '#CBD5E1'],
  },
  warm: {
    id: 'warm',
    label: 'Quente Sunset',
    shortLabel: 'Sunset',
    cssFilter: 'sepia(24%) saturate(138%) brightness(104%) hue-rotate(-8deg)',
    overlayGradient:
      'linear-gradient(155deg, rgba(251,146,60,0.36) 0%, rgba(244,63,94,0.24) 100%)',
    canvasStops: [
      [0, 'rgba(251,146,60,0.36)'],
      [1, 'rgba(244,63,94,0.24)'],
    ],
    blendMode: 'soft-light',
    cssBlendMode: 'soft-light',
    overlayOpacity: 0.82,
    swatch: ['#FB923C', '#F43F5E'],
  },
  cyber: {
    id: 'cyber',
    label: 'Cyberpunk',
    shortLabel: 'Cyber',
    cssFilter: 'contrast(128%) saturate(172%) hue-rotate(12deg) brightness(102%)',
    overlayGradient:
      'linear-gradient(125deg, rgba(6,182,212,0.38) 0%, rgba(168,85,247,0.28) 52%, rgba(236,72,153,0.40) 100%)',
    canvasStops: [
      [0, 'rgba(6,182,212,0.38)'],
      [0.52, 'rgba(168,85,247,0.28)'],
      [1, 'rgba(236,72,153,0.40)'],
    ],
    blendMode: 'screen',
    cssBlendMode: 'screen',
    overlayOpacity: 0.34,
    swatch: ['#06B6D4', '#EC4899'],
  },
};

export const COLOR_LUT_LIST: StudioColorLut[] = ['none', 'cinema', 'noir', 'warm', 'cyber'];

export function EasingCurveMini({
  easing,
  active = false,
}: {
  easing: StudioKeyframeEasing;
  active?: boolean;
}) {
  const spec = KEYFRAME_EASING_SPECS[easing];
  return (
    <svg viewBox="0 0 32 24" className="w-7 h-5 shrink-0" aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="30"
        height="22"
        rx="3"
        fill="#0B0F17"
        stroke={active ? '#60A5FA' : '#1E293B'}
        strokeWidth="1"
      />
      <path
        d={spec.miniPath}
        fill="none"
        stroke={active ? '#60A5FA' : '#94A3B8'}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="3" cy="21" r="1.5" fill={active ? '#F472B6' : '#64748B'} />
      <circle cx="29" cy="3" r="1.5" fill={active ? '#F472B6' : '#64748B'} />
    </svg>
  );
}
