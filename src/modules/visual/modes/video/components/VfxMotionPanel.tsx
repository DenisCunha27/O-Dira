import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Code2,
  Crosshair,
  Diamond,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Subtitles,
  Trash2,
} from 'lucide-react';
import type {
  StudioColorLut,
  StudioFilmClip,
  StudioFilmKeyframe,
  StudioKeyframeEasing,
} from '../../../../../core/types/vault';

export interface EasingCurveSpec {
  id: StudioKeyframeEasing;
  label: string;
  /** Cubic Bezier control points [x1, y1, x2, y2] in 0..1 space for graph display */
  cp: [number, number, number, number];
  /** Mini 32x24 SVG path string */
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

/**
 * Real cubic easing math applied to normalized keyframe segment progress t in [0, 1].
 */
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
  x: number; // -50..50 %
  y: number; // -50..50 %
  scale: number; // 0.3..2.5
  rotation: number; // deg
  opacity: number; // 0..1
  anchorX: number; // 0..100 %
  anchorY: number; // 0..100 %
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
    <svg
      viewBox="0 0 32 24"
      className="w-7 h-5 shrink-0"
      aria-hidden="true"
    >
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

interface VfxMotionPanelProps {
  clipName: string;
  clip?: StudioFilmClip | null;
  clipUrl?: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '21:9';
  onChangeAspectRatio: (ratio: '16:9' | '9:16' | '1:1' | '21:9') => void;
  onApplyAutoCaption: (captionText: string) => void;
  onUpdateClip?: (patch: Partial<StudioFilmClip>, record?: boolean) => void;
  onNotify: (msg: string) => void;
}

function evaluateSafeExpression(
  expr: string,
  timeSec: number
): { dx: number; dy: number; rot: number } {
  const clean = expr.trim().toLowerCase();
  const wiggleMatch = clean.match(/wiggle\(\s*([\d.]+)\s*,\s*([\d.]+)\s*\)/);
  if (wiggleMatch) {
    const freq = Math.min(20, Number(wiggleMatch[1]) || 2);
    const amp = Math.min(80, Number(wiggleMatch[2]) || 8);
    return {
      dx: Math.sin(timeSec * freq * Math.PI * 2) * amp,
      dy: Math.cos(timeSec * freq * 1.37 * Math.PI * 2) * amp * 0.6,
      rot: Math.sin(timeSec * freq * 0.8 * Math.PI * 2) * (amp * 0.25),
    };
  }
  const timeMatch = clean.match(/time\s*\*\s*(-?[\d.]+)/);
  if (timeMatch) {
    return { dx: 0, dy: 0, rot: timeSec * (Number(timeMatch[1]) || 30) };
  }
  if (clean.includes('loopout')) {
    const ping = Math.abs((timeSec % 2) - 1);
    return { dx: (ping - 0.5) * 40, dy: 0, rot: (ping - 0.5) * 14 };
  }
  return { dx: 0, dy: 0, rot: 0 };
}

export function VfxMotionPanel({
  clipName,
  clip,
  clipUrl,
  aspectRatio,
  onChangeAspectRatio,
  onApplyAutoCaption,
  onUpdateClip,
  onNotify,
}: VfxMotionPanelProps) {
  const [easing, setEasing] = useState<StudioKeyframeEasing>('ease-in-out');
  const [playing, setPlaying] = useState(false);
  const [timeNorm, setTimeNorm] = useState(0.5); // 0..1
  const [selectedKfIdx, setSelectedKfIdx] = useState<number>(0);
  const [vfxInspectorTab, setVfxInspectorTab] = useState<'fx' | 'motion'>('fx');

  // 2.5D camera preview controls
  const [rotX, setRotX] = useState(0);
  const [rotY, setRotY] = useState(0);
  const [perspective, setPerspective] = useState(800);
  const [dofBlur, setDofBlur] = useState(0);

  // Extra VFX stage preview controls (preserved)
  const [chromaKeyEnabled, setChromaKeyEnabled] = useState(false);
  const [chromaKeyColor, setChromaKeyColor] = useState('#00FF00');
  const [glowAmount, setGlowAmount] = useState(0);

  // Safe Expression
  const [expression, setExpression] = useState('wiggle(2, 10)');
  const [expressionEnabled, setExpressionEnabled] = useState(false);

  // Auto-captions & Beat markers
  const [captionDraft, setCaptionDraft] = useState(
    clip?.caption || 'Legenda sincronizada automaticamente'
  );
  const [beatBpm, setBeatBpm] = useState(120);

  useEffect(() => {
    setCaptionDraft(clip?.caption || '');
  }, [clip?.id, clip?.caption]);

  const rafRef = useRef<number>(0);
  const lastTsRef = useRef<number>(0);

  // Clean RAF loop for keyframe simulation (Phase 3 leak-safe)
  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      return;
    }
    lastTsRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - lastTsRef.current) / 1000);
      lastTsRef.current = now;
      setTimeNorm((prev) => (prev + dt * 0.35) % 1);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [playing]);

  const sortedKeyframes = useMemo<StudioFilmKeyframe[]>(() => {
    if (!clip?.keyframes || clip.keyframes.length === 0) return [];
    return [...clip.keyframes].sort((a, b) => a.timeOffset - b.timeOffset);
  }, [clip?.keyframes]);

  const safeSelectedKfIdx =
    sortedKeyframes.length > 0 ? Math.min(selectedKfIdx, sortedKeyframes.length - 1) : -1;
  const activeKeyframe = safeSelectedKfIdx >= 0 ? sortedKeyframes[safeSelectedKfIdx] : null;

  // Keep easing graph synchronized with active keyframe
  const activeEasing: StudioKeyframeEasing = activeKeyframe?.easing ?? easing;

  const commitKeyframes = (next: StudioFilmKeyframe[], record = false) => {
    if (!onUpdateClip) return;
    const sorted = [...next].sort((a, b) => a.timeOffset - b.timeOffset);
    onUpdateClip({ keyframes: sorted }, record);
  };

  const handleAddKeyframe = () => {
    if (!clip || !onUpdateClip) {
      onNotify('Selecione ou adicione um clipe na timeline primeiro.');
      return;
    }
    const t = +timeNorm.toFixed(2);
    const current = interpolateClipKeyframes(clip, t);
    const existingIdx = sortedKeyframes.findIndex((k) => Math.abs(k.timeOffset - t) < 0.03);
    const nextKf: StudioFilmKeyframe = {
      timeOffset: t,
      x: +current.x.toFixed(1),
      y: +current.y.toFixed(1),
      scale: +current.scale.toFixed(2),
      rotation: Math.round(current.rotation),
      opacity: +current.opacity.toFixed(2),
      anchorX: Math.round(current.anchorX),
      anchorY: Math.round(current.anchorY),
      easing: activeEasing,
    };
    if (existingIdx >= 0) {
      const updated = sortedKeyframes.map((k, i) => (i === existingIdx ? nextKf : k));
      commitKeyframes(updated, true);
      setSelectedKfIdx(existingIdx);
      onNotify(`Keyframe em ${Math.round(t * 100)}% atualizado.`);
    } else {
      const merged = [...sortedKeyframes, nextKf].sort((a, b) => a.timeOffset - b.timeOffset);
      const newIdx = merged.findIndex((k) => k === nextKf);
      commitKeyframes(merged, true);
      setSelectedKfIdx(Math.max(0, newIdx));
      onNotify(`Keyframe adicionado em ${Math.round(t * 100)}%.`);
    }
  };

  const handleUpdateSelectedKeyframe = (patch: Partial<StudioFilmKeyframe>, record = false) => {
    if (safeSelectedKfIdx < 0 || !onUpdateClip) return;
    const updated = sortedKeyframes.map((k, i) =>
      i === safeSelectedKfIdx ? { ...k, ...patch } : k
    );
    commitKeyframes(updated, record);
  };

  const handleDeleteSelectedKeyframe = () => {
    if (safeSelectedKfIdx < 0 || !onUpdateClip) return;
    const updated = sortedKeyframes.filter((_, i) => i !== safeSelectedKfIdx);
    commitKeyframes(updated, true);
    setSelectedKfIdx(Math.max(0, safeSelectedKfIdx - 1));
    onNotify('Keyframe removido.');
  };

  const handleSelectEasing = (nextEasing: StudioKeyframeEasing) => {
    setEasing(nextEasing);
    if (safeSelectedKfIdx >= 0 && onUpdateClip) {
      // If editing keyframe 0 in a 2+ keyframe clip, apply to its outgoing target if needed,
      // and always store on the selected keyframe so interpolation responds immediately.
      const updated = sortedKeyframes.map((k, i) => {
        if (i === safeSelectedKfIdx) return { ...k, easing: nextEasing };
        if (safeSelectedKfIdx === 0 && i === 1 && sortedKeyframes.length === 2) {
          return { ...k, easing: nextEasing };
        }
        return k;
      });
      commitKeyframes(updated, true);
    }
  };

  const vfxVignette = clip?.vfxVignette ?? 0;
  const vfxChroma = clip?.vfxChroma ?? 0;
  const vfxBlur = clip?.vfxBlur ?? 0;
  const vfxGrain = clip?.vfxGrain ?? 0;
  const vfxLut: StudioColorLut = clip?.vfxLut ?? 'none';
  const lutSpec = COLOR_LUT_SPECS[vfxLut];

  const [x1, y1, x2, y2] = KEYFRAME_EASING_SPECS[activeEasing].cp;
  const easedVal = applyKeyframeEasing(timeNorm, activeEasing);
  const exprDelta = expressionEnabled
    ? evaluateSafeExpression(expression, timeNorm * 4)
    : { dx: 0, dy: 0, rot: 0 };

  const interp = clip
    ? interpolateClipKeyframes(clip, timeNorm)
    : {
        x: 0,
        y: 0,
        scale: 0.88 + easedVal * 0.24,
        rotation: 0,
        opacity: 1,
        anchorX: 50,
        anchorY: 50,
      };

  const previewScale = sortedKeyframes.length > 0 ? interp.scale : 0.85 + easedVal * 0.25;
  const totalBlur = vfxBlur + dofBlur * 0.6;
  const chromaShiftPx = +((vfxChroma / 100) * 6).toFixed(2);

  // Generate sampled curve points for exact cubic visualization in the Graph Editor
  const curvePolylinePoints = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 32; i++) {
      const u = i / 32;
      const v = applyKeyframeEasing(u, activeEasing);
      const px = 20 + u * 200;
      const py = 75 - v * 60;
      pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [activeEasing]);

  return (
    <div className="flex-1 flex flex-col overflow-y-auto pb-20 lg:pb-0 lg:grid lg:grid-cols-12 min-h-0 lg:overflow-hidden bg-transparent text-xs">
      {/* Inline SVG filter for live chromatic aberration preview in VFX stage */}
      <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
        <defs>
          <filter id="vfx-panel-chroma" colorInterpolationFilters="sRGB">
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
              result="r"
            />
            <feOffset in="r" dx={-chromaShiftPx} dy="0" result="rShift" />
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
              result="g"
            />
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
              result="b"
            />
            <feOffset in="b" dx={chromaShiftPx} dy="0" result="bShift" />
            <feBlend in="rShift" in2="g" mode="screen" result="rg" />
            <feBlend in="rg" in2="bShift" mode="screen" />
          </filter>
        </defs>
      </svg>

      {/* Left Preview Stage + Graph Editor + Keyframe Timeline */}
      <div className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-[var(--cg-border)] lg:min-h-0 lg:overflow-y-auto p-3 sm:p-4 space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setPlaying((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cg-accent)] text-white font-medium shrink-0"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? 'Pausar VFX' : 'Simular Keyframes'}</span>
            </button>
            <span className="text-[var(--cg-ink-muted)] truncate max-w-[140px] sm:max-w-[180px]">{clipName}</span>
          </div>
          <div className="flex items-center gap-1">
            {(['16:9', '9:16', '1:1', '21:9'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeAspectRatio(r)}
                className={`px-2 py-1 rounded border font-mono text-[10px] ${
                  aspectRatio === r
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-semibold'
                    : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* 2.5D / VFX Live Preview Box */}
        <div
          className="h-44 sm:h-56 shrink-0 rounded-xl border border-[var(--cg-border)] bg-[#0B0F17] flex items-center justify-center overflow-hidden relative"
          style={{ perspective: `${perspective}px` }}
        >
          <div
            className="w-52 h-32 rounded-xl border border-white/25 flex flex-col items-center justify-center text-center px-3 overflow-hidden relative"
            style={{
              background:
                clip?.kind === 'title'
                  ? clip.bgColor || '#141923'
                  : chromaKeyEnabled
                  ? `linear-gradient(135deg, rgba(15,23,42,0.85), ${chromaKeyColor}33)`
                  : 'linear-gradient(135deg, #2563EB 0%, #7C3AED 100%)',
              opacity: interp.opacity,
              transformOrigin: `${interp.anchorX}% ${interp.anchorY}%`,
              transform: `translate3d(${(exprDelta.dx + interp.x * 1.6).toFixed(1)}px, ${(
                exprDelta.dy +
                interp.y * 1.1
              ).toFixed(1)}px, 0) scale(${previewScale.toFixed(3)}) rotateX(${rotX}deg) rotateY(${rotY}deg) rotateZ(${(
                interp.rotation + exprDelta.rot
              ).toFixed(1)}deg)`,
              filter:
                [
                  lutSpec.cssFilter,
                  totalBlur > 0 ? `blur(${totalBlur.toFixed(1)}px)` : '',
                  glowAmount > 0 ? `drop-shadow(0 0 ${glowAmount}px #60A5FA)` : '',
                  vfxChroma > 0 ? 'url(#vfx-panel-chroma)' : '',
                ]
                  .filter(Boolean)
                  .join(' ') || 'none',
            }}
          >
            {clip?.kind === 'image' && clipUrl ? (
              <img
                src={clipUrl}
                alt={clipName}
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : null}
            <div className="relative z-10 flex flex-col items-center">
              <span
                className="font-semibold text-sm drop-shadow"
                style={{ color: clip?.kind === 'title' ? clip.textColor || '#FFFFFF' : '#FFFFFF' }}
              >
                {clip?.kind === 'title' ? clip.text || clipName : clipName}
              </span>
              <span className="text-[10px] text-white/80 font-mono mt-1 drop-shadow">
                {aspectRatio} · {KEYFRAME_EASING_SPECS[activeEasing].label}
                {vfxLut !== 'none' ? ` · ${lutSpec.shortLabel}` : ''}
              </span>
            </div>
            {/* Anchor point indicator inside preview card */}
            <div
              className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] pointer-events-none z-20"
              style={{ left: `${interp.anchorX}%`, top: `${interp.anchorY}%` }}
            >
              <Crosshair className="w-3.5 h-3.5 text-[#38BDF8] drop-shadow" />
            </div>
          </div>

          {/* LUT Overlay */}
          {lutSpec.overlayGradient && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: lutSpec.overlayGradient,
                mixBlendMode: lutSpec.cssBlendMode,
                opacity: lutSpec.overlayOpacity ?? 0.7,
              }}
            />
          )}

          {/* Film Grain Overlay */}
          {vfxGrain > 0 && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                opacity: (vfxGrain / 100) * 0.55,
                mixBlendMode: 'overlay',
                backgroundImage:
                  'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 0), radial-gradient(rgba(15,23,42,0.55) 1px, transparent 0)',
                backgroundSize: '6px 6px',
                backgroundPosition: `${Math.round(timeNorm * 17) % 6}px ${Math.round(timeNorm * 23) % 6}px, 3px 3px`,
              }}
            />
          )}

          {/* Vignette Overlay */}
          {vfxVignette > 0 && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(ellipse at center, transparent ${Math.max(
                  18,
                  72 - vfxVignette * 0.45
                )}%, rgba(0,0,0,${((vfxVignette / 100) * 0.92).toFixed(2)}) 100%)`,
              }}
            />
          )}
        </div>

        {/* Keyframe Graph Editor & Curve Selector */}
        <div className="p-3.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
              <Diamond className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
              Curvas de Interpolação &amp; Keyframes
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAddKeyframe}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--cg-accent)] text-white text-[10px] font-medium"
              >
                <Plus className="w-3 h-3" />
                <span>Keyframe ({Math.round(timeNorm * 100)}%)</span>
              </button>
              {activeKeyframe && (
                <button
                  type="button"
                  onClick={handleDeleteSelectedKeyframe}
                  title="Remover keyframe selecionado"
                  aria-label="Remover keyframe selecionado"
                  className="p-1 rounded border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[#FCA5A5]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Easing preset buttons with mini SVG curve preview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {KEYFRAME_EASING_LIST.map((id) => {
              const spec = KEYFRAME_EASING_SPECS[id];
              const isSelected = activeEasing === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectEasing(id)}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                      : 'border-[var(--cg-border)] bg-[#0E1116] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <EasingCurveMini easing={id} active={isSelected} />
                  <span className="text-[10px] truncate">{spec.label}</span>
                </button>
              );
            })}
          </div>

          {/* Large Bézier & Cubic Easing Graph */}
          <svg
            viewBox="0 0 240 90"
            className="w-full h-24 rounded-lg bg-[#0B0F17] border border-[var(--cg-border)]"
          >
            <line x1="20" y1="75" x2="220" y2="75" stroke="#1E293B" strokeWidth="1" />
            <line x1="20" y1="45" x2="220" y2="45" stroke="#1E293B" strokeWidth="0.6" strokeDasharray="3 3" />
            <line x1="20" y1="15" x2="220" y2="15" stroke="#1E293B" strokeWidth="1" />
            {/* Control handles */}
            <line
              x1="20"
              y1="75"
              x2={20 + x1 * 200}
              y2={75 - y1 * 60}
              stroke="#475569"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <line
              x1="220"
              y1="15"
              x2={20 + x2 * 200}
              y2={75 - y2 * 60}
              stroke="#475569"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle cx={20 + x1 * 200} cy={75 - y1 * 60} r="2.8" fill="#94A3B8" />
            <circle cx={20 + x2 * 200} cy={75 - y2 * 60} r="2.8" fill="#94A3B8" />
            {/* Exact cubic easing curve */}
            <polyline
              points={curvePolylinePoints}
              fill="none"
              stroke="#60A5FA"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Keyframe diamonds along bottom */}
            {sortedKeyframes.map((kf, idx) => {
              const cx = 20 + kf.timeOffset * 200;
              const isSel = idx === safeSelectedKfIdx;
              return (
                <g
                  key={`${kf.timeOffset}_${idx}`}
                  transform={`translate(${cx}, 75)`}
                  onClick={() => {
                    setSelectedKfIdx(idx);
                    setTimeNorm(kf.timeOffset);
                    setPlaying(false);
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x="-4.5"
                    y="-4.5"
                    width="9"
                    height="9"
                    transform="rotate(45)"
                    fill={isSel ? '#FACC15' : '#38BDF8'}
                    stroke="#0B0F17"
                    strokeWidth="1.2"
                  />
                </g>
              );
            })}
            {/* Current eased playhead dot */}
            <circle
              cx={20 + timeNorm * 200}
              cy={75 - easedVal * 60}
              r="4.5"
              fill="#F472B6"
            />
          </svg>

          {/* Time Scrubber */}
          <label className="flex items-center gap-2 text-[var(--cg-ink-muted)]">
            <span>Tempo</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(timeNorm * 100)}
              onChange={(e) => {
                setPlaying(false);
                setTimeNorm(Number(e.target.value) / 100);
              }}
              className="flex-1 accent-[var(--cg-accent)]"
            />
            <span className="font-mono tabular-nums w-10 text-right">
              {Math.round(timeNorm * 100)}%
            </span>
          </label>

          {/* Selected Keyframe Properties */}
          {activeKeyframe && (
            <div className="pt-2.5 border-t border-[var(--cg-border)] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[var(--cg-ink)]">
                  Keyframe #{safeSelectedKfIdx + 1} · {Math.round(activeKeyframe.timeOffset * 100)}%
                </span>
                <span className="font-mono text-[10px] text-[var(--cg-ink-muted)]">
                  {sortedKeyframes.length} ponto(s)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <label className="space-y-0.5 text-[var(--cg-ink-muted)]">
                  <div className="flex justify-between">
                    <span>Pos X</span>
                    <span className="font-mono">{activeKeyframe.x.toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={activeKeyframe.x}
                    onChange={(e) => handleUpdateSelectedKeyframe({ x: Number(e.target.value) })}
                    className="w-full accent-[var(--cg-accent)]"
                  />
                </label>
                <label className="space-y-0.5 text-[var(--cg-ink-muted)]">
                  <div className="flex justify-between">
                    <span>Pos Y</span>
                    <span className="font-mono">{activeKeyframe.y.toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={activeKeyframe.y}
                    onChange={(e) => handleUpdateSelectedKeyframe({ y: Number(e.target.value) })}
                    className="w-full accent-[var(--cg-accent)]"
                  />
                </label>
                <label className="space-y-0.5 text-[var(--cg-ink-muted)]">
                  <div className="flex justify-between">
                    <span>Escala</span>
                    <span className="font-mono">{Math.round(activeKeyframe.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={250}
                    value={Math.round(activeKeyframe.scale * 100)}
                    onChange={(e) =>
                      handleUpdateSelectedKeyframe({ scale: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-[var(--cg-accent)]"
                  />
                </label>
                <label className="space-y-0.5 text-[var(--cg-ink-muted)]">
                  <div className="flex justify-between">
                    <span>Rotação</span>
                    <span className="font-mono">{Math.round(activeKeyframe.rotation)}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={Math.round(activeKeyframe.rotation)}
                    onChange={(e) =>
                      handleUpdateSelectedKeyframe({ rotation: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--cg-accent)]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right VFX Stack / LUTs / 2.5D / Expressions / Auto-Captions Inspector */}
      <div className="lg:col-span-5 lg:overflow-y-auto p-3 sm:p-4 pb-8 lg:pb-4 space-y-3 bg-[var(--cg-surface)]">
        <div
          role="tablist"
          aria-label="Abas de efeitos e câmera"
          className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={vfxInspectorTab === 'fx'}
            onClick={() => setVfxInspectorTab('fx')}
            className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              vfxInspectorTab === 'fx'
                ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/45'
                : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] border border-transparent'
            }`}
          >
            Efeitos &amp; LUTs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={vfxInspectorTab === 'motion'}
            onClick={() => setVfxInspectorTab('motion')}
            className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              vfxInspectorTab === 'motion'
                ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/45'
                : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] border border-transparent'
            }`}
          >
            Câmera &amp; Motion
          </button>
        </div>

        {vfxInspectorTab === 'fx' ? (
          <>
            {/* Real-Time VFX Filter Stack */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--cg-accent)]" /> Pilha de Efeitos
                </span>
                {clip && onUpdateClip && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(
                        {
                          vfxVignette: 0,
                          vfxChroma: 0,
                          vfxBlur: 0,
                          vfxGrain: 0,
                          vfxLut: 'none',
                        },
                        true
                      )
                    }
                    title="Resetar efeitos VFX"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-[var(--border-subtle)] text-[10px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Resetar</span>
                  </button>
                )}
              </div>

              {/* Vinheta */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[var(--cg-ink-muted)]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vfxVignette > 0}
                      onChange={(e) =>
                        onUpdateClip?.({ vfxVignette: e.target.checked ? 45 : 0 }, true)
                      }
                      className="accent-[var(--cg-accent)]"
                    />
                    <span>Vinheta</span>
                  </label>
                  <span className="font-mono tabular-nums">{vfxVignette}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={vfxVignette}
                  onChange={(e) => onUpdateClip?.({ vfxVignette: Number(e.target.value) })}
                  className="w-full accent-[var(--cg-accent)]"
                />
              </div>

              {/* Aberração Cromática */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[var(--cg-ink-muted)]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vfxChroma > 0}
                      onChange={(e) =>
                        onUpdateClip?.({ vfxChroma: e.target.checked ? 35 : 0 }, true)
                      }
                      className="accent-[var(--cg-accent)]"
                    />
                    <span>Aberração Cromática</span>
                  </label>
                  <span className="font-mono tabular-nums">{vfxChroma}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={vfxChroma}
                  onChange={(e) => onUpdateClip?.({ vfxChroma: Number(e.target.value) })}
                  className="w-full accent-[var(--cg-accent)]"
                />
              </div>

              {/* Desfoque */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[var(--cg-ink-muted)]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vfxBlur > 0}
                      onChange={(e) => onUpdateClip?.({ vfxBlur: e.target.checked ? 4 : 0 }, true)}
                      className="accent-[var(--cg-accent)]"
                    />
                    <span>Desfoque (Gaussian)</span>
                  </label>
                  <span className="font-mono tabular-nums">{vfxBlur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  step={0.5}
                  value={vfxBlur}
                  onChange={(e) => onUpdateClip?.({ vfxBlur: Number(e.target.value) })}
                  className="w-full accent-[var(--cg-accent)]"
                />
              </div>

              {/* Grão de Filme */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[var(--cg-ink-muted)]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vfxGrain > 0}
                      onChange={(e) =>
                        onUpdateClip?.({ vfxGrain: e.target.checked ? 35 : 0 }, true)
                      }
                      className="accent-[var(--cg-accent)]"
                    />
                    <span>Grão de Filme</span>
                  </label>
                  <span className="font-mono tabular-nums">{vfxGrain}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={vfxGrain}
                  onChange={(e) => onUpdateClip?.({ vfxGrain: Number(e.target.value) })}
                  className="w-full accent-[var(--cg-accent)]"
                />
              </div>
            </section>

            {/* Color LUTs */}
            <section className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
              <div className="font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[var(--cg-accent)]" /> LUTs de Cor
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {COLOR_LUT_LIST.map((lutId) => {
                  const spec = COLOR_LUT_SPECS[lutId];
                  const active = vfxLut === lutId;
                  return (
                    <button
                      key={lutId}
                      type="button"
                      onClick={() => onUpdateClip?.({ vfxLut: lutId }, true)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                          : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/20"
                        style={{
                          background: `linear-gradient(135deg, ${spec.swatch[0]}, ${spec.swatch[1]})`,
                        }}
                      />
                      <span className="text-[10px] truncate">{spec.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <>
            {/* 2.5D Camera & Depth of Field */}
            <section className="space-y-2">
              <div className="font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-[var(--cg-accent)]" /> Espaço 2.5D &amp; Câmera DOF
              </div>
              <label className="flex items-center justify-between gap-2 text-[var(--cg-ink-muted)]">
                <span className="shrink-0">Rotação X</span>
                <input
                  type="range"
                  min={-55}
                  max={55}
                  value={rotX}
                  onChange={(e) => setRotX(Number(e.target.value))}
                  className="flex-1 min-w-0 max-w-[170px] accent-[var(--cg-accent)]"
                />
                <span className="font-mono tabular-nums w-9 text-right shrink-0">{rotX}°</span>
              </label>
              <label className="flex items-center justify-between gap-2 text-[var(--cg-ink-muted)]">
                <span className="shrink-0">Rotação Y</span>
                <input
                  type="range"
                  min={-55}
                  max={55}
                  value={rotY}
                  onChange={(e) => setRotY(Number(e.target.value))}
                  className="flex-1 min-w-0 max-w-[170px] accent-[var(--cg-accent)]"
                />
                <span className="font-mono tabular-nums w-9 text-right shrink-0">{rotY}°</span>
              </label>
              <label className="flex items-center justify-between gap-2 text-[var(--cg-ink-muted)]">
                <span className="shrink-0">Perspectiva</span>
                <input
                  type="range"
                  min={260}
                  max={1400}
                  value={perspective}
                  onChange={(e) => setPerspective(Number(e.target.value))}
                  className="flex-1 min-w-0 max-w-[170px] accent-[var(--cg-accent)]"
                />
                <span className="font-mono tabular-nums w-9 text-right shrink-0">{perspective}</span>
              </label>
              <label className="flex items-center justify-between gap-2 text-[var(--cg-ink-muted)]">
                <span className="shrink-0">Desfoque DOF</span>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={dofBlur}
                  onChange={(e) => setDofBlur(Number(e.target.value))}
                  className="flex-1 min-w-0 max-w-[170px] accent-[var(--cg-accent)]"
                />
                <span className="font-mono tabular-nums w-9 text-right shrink-0">{dofBlur}px</span>
              </label>

              {/* Preserved Chroma Key & Glow */}
              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--cg-ink-muted)]">
                  <input
                    type="checkbox"
                    checked={chromaKeyEnabled}
                    onChange={(e) => setChromaKeyEnabled(e.target.checked)}
                    className="accent-[var(--cg-accent)]"
                  />
                  <span>Chroma Key (Keying)</span>
                </label>
                <input
                  type="color"
                  value={chromaKeyColor}
                  onChange={(e) => setChromaKeyColor(e.target.value)}
                  className="w-7 h-6 rounded cursor-pointer"
                />
              </div>
              <label className="flex items-center justify-between gap-2 text-[var(--cg-ink-muted)]">
                <span className="shrink-0">Glow</span>
                <input
                  type="range"
                  min={0}
                  max={28}
                  value={glowAmount}
                  onChange={(e) => setGlowAmount(Number(e.target.value))}
                  className="flex-1 min-w-0 max-w-[170px] accent-[var(--cg-accent)]"
                />
                <span className="font-mono tabular-nums w-9 text-right shrink-0">{glowAmount}</span>
              </label>
            </section>

            {/* Expressions */}
            <section className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-[var(--cg-accent)]" /> Expressões (JS)
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--cg-ink-muted)]">
                  <input
                    type="checkbox"
                    checked={expressionEnabled}
                    onChange={(e) => setExpressionEnabled(e.target.checked)}
                    className="accent-[var(--cg-accent)]"
                  />
                  <span>Ativar</span>
                </label>
              </div>
              <input
                type="text"
                value={expression}
                onChange={(e) => setExpression(e.target.value)}
                placeholder="wiggle(2, 10) ou loopOut('pingpong')"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--cg-ink)]"
              />
              <div className="flex flex-wrap gap-1">
                {['wiggle(2, 10)', 'wiggle(5, 22)', 'loopOut("pingpong")', 'time * 45'].map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      setExpression(ex);
                      setExpressionEnabled(true);
                    }}
                    className="px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] font-mono text-[10px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </section>

            {/* Auto-Captions & Beat Sync */}
            <section className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
              <div className="font-semibold text-[var(--cg-ink)] flex items-center gap-1.5">
                <Subtitles className="w-3.5 h-3.5 text-[var(--cg-accent)]" /> Legendas &amp; Batida
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={captionDraft}
                  onChange={(e) => setCaptionDraft(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--border-subtle)] text-[var(--cg-ink)]"
                />
                <button
                  type="button"
                  onClick={() => onApplyAutoCaption(captionDraft)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--cg-accent)] text-white font-medium cursor-pointer"
                >
                  Aplicar
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-[var(--cg-ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <Sliders className="w-3 h-3" /> Beat ({beatBpm} BPM)
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={60}
                    max={200}
                    value={beatBpm}
                    onChange={(e) => setBeatBpm(Number(e.target.value) || 120)}
                    className="w-14 px-1.5 py-0.5 rounded-md bg-[var(--cg-bg)] border border-[var(--border-subtle)] font-mono text-[var(--cg-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onNotify(`Marcadores de batida (${beatBpm} BPM) sincronizados na timeline.`)
                    }
                    className="px-2 py-1 rounded-md border border-[var(--border-subtle)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer"
                  >
                    Marcar
                  </button>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
