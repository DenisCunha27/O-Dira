/**
 * Looping keyframe animation engine for Gacha Nebula characters.
 * Pure TypeScript, cyclic wrap-around interpolation, zero external dependencies.
 */

import type {
  GachaKeyframe,
  GachaLoopAnimation,
  GachaRigBoneOverride,
  GachaRigPartName,
} from './gachaNebulaTypes';

export interface SampledGachaAnimFrame {
  rigOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>;
  rootDy: number;
  breatheScale: number;
  blink: number;
  eyeGazeX?: number;
  eyeGazeY?: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function wrapUnit(t: number): number {
  if (!Number.isFinite(t)) return 0;
  const mod = t % 1;
  return mod < 0 ? mod + 1 : mod;
}

function easeInOutCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function cloneRigOverrides(
  overrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>
): Partial<Record<GachaRigPartName, GachaRigBoneOverride>> {
  const out: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = {};
  for (const [part, bone] of Object.entries(overrides) as Array<
    [GachaRigPartName, GachaRigBoneOverride | undefined]
  >) {
    if (bone) {
      out[part] = { dx: bone.dx, dy: bone.dy, rot: bone.rot };
    }
  }
  return out;
}

function cloneKeyframe(kf: GachaKeyframe): GachaKeyframe {
  return {
    id: kf.id,
    time: clamp(kf.time, 0, 1),
    rigOverrides: cloneRigOverrides(kf.rigOverrides),
    ...(kf.rootDy !== undefined ? { rootDy: kf.rootDy } : {}),
    ...(kf.breatheScale !== undefined ? { breatheScale: kf.breatheScale } : {}),
    ...(kf.blink !== undefined ? { blink: kf.blink } : {}),
    ...(kf.eyeGazeX !== undefined ? { eyeGazeX: kf.eyeGazeX } : {}),
    ...(kf.eyeGazeY !== undefined ? { eyeGazeY: kf.eyeGazeY } : {}),
  };
}

export const GACHA_LOOP_PRESETS: ReadonlyArray<GachaLoopAnimation> = [
  {
    id: 'respirar',
    name: 'Respirando',
    durationMs: 2200,
    easing: 'ease',
    keyframes: [
      {
        id: 'resp-0',
        time: 0,
        rigOverrides: {
          body: { dx: 0, dy: 0, rot: 0 },
          shoulder: { dx: 0, dy: 0, rot: 0 },
          backshoulder: { dx: 0, dy: 0, rot: 0 },
          head: { dx: 0, dy: 0, rot: -1 },
        },
        rootDy: 0,
        breatheScale: 1,
        blink: 0,
      },
      {
        id: 'resp-1',
        time: 0.45,
        rigOverrides: {
          body: { dx: 0, dy: -2, rot: 0.6 },
          shoulder: { dx: 0, dy: -2.2, rot: -2.5 },
          backshoulder: { dx: 0, dy: -1.8, rot: 2 },
          head: { dx: 0, dy: -1.5, rot: 1.4 },
        },
        rootDy: -1.5,
        breatheScale: 1.028,
        blink: 0,
      },
      {
        id: 'resp-2',
        time: 0.72,
        rigOverrides: {
          body: { dx: 0, dy: -0.9, rot: 0.2 },
          shoulder: { dx: 0, dy: -1, rot: -1 },
          backshoulder: { dx: 0, dy: -0.8, rot: 0.8 },
          head: { dx: 0, dy: -0.6, rot: 0.3 },
        },
        rootDy: -0.6,
        breatheScale: 1.012,
        blink: 0,
      },
      {
        id: 'resp-3',
        time: 0.75,
        rigOverrides: {
          body: { dx: 0, dy: -0.7, rot: 0.1 },
          shoulder: { dx: 0, dy: -0.8, rot: -0.8 },
          backshoulder: { dx: 0, dy: -0.6, rot: 0.6 },
          head: { dx: 0, dy: -0.4, rot: 0.1 },
        },
        rootDy: -0.4,
        breatheScale: 1.009,
        blink: 1,
      },
      {
        id: 'resp-4',
        time: 0.78,
        rigOverrides: {
          body: { dx: 0, dy: -0.5, rot: 0 },
          shoulder: { dx: 0, dy: -0.5, rot: -0.5 },
          backshoulder: { dx: 0, dy: -0.4, rot: 0.4 },
          head: { dx: 0, dy: -0.2, rot: -0.2 },
        },
        rootDy: -0.2,
        breatheScale: 1.006,
        blink: 0,
      },
    ],
  },
  {
    id: 'pular',
    name: 'Pulando',
    durationMs: 1100,
    easing: 'ease',
    keyframes: [
      {
        id: 'pular-0',
        time: 0,
        rigOverrides: {
          body: { dx: 0, dy: 0, rot: 0 },
          head: { dx: 0, dy: 0, rot: 0 },
          shoulder: { dx: 0, dy: 0, rot: 4 },
          backshoulder: { dx: 0, dy: 0, rot: -4 },
          thigh: { dx: 0, dy: 0, rot: 0 },
          backthigh: { dx: 0, dy: 0, rot: 0 },
          foot: { dx: 0, dy: 0, rot: 0 },
          backfoot: { dx: 0, dy: 0, rot: 0 },
        },
        rootDy: 0,
        breatheScale: 1,
        blink: 0,
      },
      {
        id: 'pular-1',
        time: 0.18,
        rigOverrides: {
          body: { dx: 0, dy: 3, rot: 4 },
          head: { dx: 0, dy: 2, rot: -4 },
          shoulder: { dx: 0, dy: 2, rot: 18 },
          backshoulder: { dx: 0, dy: 2, rot: -16 },
          handx: { dx: 0, dy: 0, rot: 10 },
          backhand: { dx: 0, dy: 0, rot: -8 },
          thigh: { dx: 0, dy: -2, rot: -18 },
          backthigh: { dx: 0, dy: -2, rot: -14 },
          foot: { dx: 0, dy: 0, rot: 20 },
          backfoot: { dx: 0, dy: 0, rot: 16 },
        },
        rootDy: 7,
        breatheScale: 0.985,
        blink: 0.25,
      },
      {
        id: 'pular-2',
        time: 0.5,
        rigOverrides: {
          body: { dx: 0, dy: -3, rot: -3 },
          head: { dx: 0, dy: -2, rot: 4 },
          shoulder: { dx: 0, dy: -4, rot: -42 },
          backshoulder: { dx: 0, dy: -4, rot: 36 },
          handx: { dx: 0, dy: -2, rot: -18 },
          backhand: { dx: 0, dy: -2, rot: 16 },
          thigh: { dx: 0, dy: -2, rot: -26 },
          backthigh: { dx: 0, dy: -1, rot: 14 },
          foot: { dx: 0, dy: 0, rot: 32 },
          backfoot: { dx: 0, dy: 0, rot: 22 },
          backhair: { dx: 0, dy: 4, rot: 4 },
        },
        rootDy: -34,
        breatheScale: 1.02,
        blink: 0,
      },
      {
        id: 'pular-3',
        time: 0.84,
        rigOverrides: {
          body: { dx: 0, dy: 2.5, rot: 2.5 },
          head: { dx: 0, dy: 1.5, rot: -2.5 },
          shoulder: { dx: 0, dy: 1.5, rot: 12 },
          backshoulder: { dx: 0, dy: 1.5, rot: -10 },
          thigh: { dx: 0, dy: -1.5, rot: -12 },
          backthigh: { dx: 0, dy: -1.5, rot: -10 },
          foot: { dx: 0, dy: 0, rot: 14 },
          backfoot: { dx: 0, dy: 0, rot: 12 },
        },
        rootDy: 5,
        breatheScale: 0.99,
        blink: 0,
      },
    ],
  },
  {
    id: 'piscar',
    name: 'Piscando',
    durationMs: 2600,
    easing: 'ease',
    keyframes: [
      {
        id: 'piscar-0',
        time: 0,
        rigOverrides: {
          head: { dx: 0, dy: 0, rot: 0 },
          body: { dx: 0, dy: 0, rot: 0 },
        },
        rootDy: 0,
        breatheScale: 1,
        blink: 0,
        eyeGazeX: 0,
        eyeGazeY: 0,
      },
      {
        id: 'piscar-1',
        time: 0.16,
        rigOverrides: {
          head: { dx: 0, dy: -0.5, rot: 1.2 },
          body: { dx: 0, dy: -0.6, rot: 0.2 },
        },
        rootDy: -0.5,
        breatheScale: 1.012,
        blink: 0,
        eyeGazeX: 0,
        eyeGazeY: 0,
      },
      {
        id: 'piscar-2',
        time: 0.2,
        rigOverrides: {
          head: { dx: 0, dy: -0.4, rot: 1.4 },
          body: { dx: 0, dy: -0.7, rot: 0.2 },
        },
        rootDy: -0.5,
        breatheScale: 1.014,
        blink: 1,
        eyeGazeX: 0.5,
        eyeGazeY: 0,
      },
      {
        id: 'piscar-3',
        time: 0.24,
        rigOverrides: {
          head: { dx: 0, dy: -0.5, rot: 1.6 },
          body: { dx: 0, dy: -0.8, rot: 0.3 },
        },
        rootDy: -0.6,
        breatheScale: 1.015,
        blink: 0,
        eyeGazeX: 2.2,
        eyeGazeY: -0.4,
      },
      {
        id: 'piscar-4',
        time: 0.34,
        rigOverrides: {
          head: { dx: 0, dy: -0.6, rot: 2 },
          body: { dx: 0, dy: -0.9, rot: 0.4 },
        },
        rootDy: -0.7,
        breatheScale: 1.018,
        blink: 0,
        eyeGazeX: 3.4,
        eyeGazeY: -0.5,
      },
      {
        id: 'piscar-5',
        time: 0.38,
        rigOverrides: {
          head: { dx: 0, dy: -0.5, rot: 1.8 },
          body: { dx: 0, dy: -0.8, rot: 0.3 },
        },
        rootDy: -0.6,
        breatheScale: 1.016,
        blink: 1,
        eyeGazeX: 3.4,
        eyeGazeY: -0.4,
      },
      {
        id: 'piscar-6',
        time: 0.42,
        rigOverrides: {
          head: { dx: 0, dy: -0.4, rot: 1.5 },
          body: { dx: 0, dy: -0.7, rot: 0.2 },
        },
        rootDy: -0.5,
        breatheScale: 1.014,
        blink: 0,
        eyeGazeX: 2.8,
        eyeGazeY: -0.2,
      },
      {
        id: 'piscar-7',
        time: 0.7,
        rigOverrides: {
          head: { dx: 0, dy: 0, rot: -1.6 },
          body: { dx: 0, dy: -0.3, rot: -0.3 },
        },
        rootDy: -0.2,
        breatheScale: 1.006,
        blink: 0,
        eyeGazeX: -2.4,
        eyeGazeY: 0.2,
      },
    ],
  },
  {
    id: 'acenar',
    name: 'Acenando',
    durationMs: 1400,
    easing: 'ease',
    keyframes: [
      {
        id: 'acenar-0',
        time: 0,
        rigOverrides: {
          shoulder: { dx: 0, dy: 0, rot: -120 },
          handx: { dx: 0, dy: 0, rot: -26 },
          head: { dx: 0, dy: 0, rot: 5 },
          body: { dx: 0, dy: 0, rot: -1.8 },
        },
        rootDy: 0,
        breatheScale: 1.006,
        blink: 0,
      },
      {
        id: 'acenar-1',
        time: 0.25,
        rigOverrides: {
          shoulder: { dx: 0, dy: 0, rot: -128 },
          handx: { dx: 0, dy: 0, rot: 24 },
          head: { dx: 0, dy: 0, rot: 7.5 },
          body: { dx: 0, dy: 0, rot: -2.8 },
        },
        rootDy: -1.2,
        breatheScale: 1.018,
        blink: 0,
      },
      {
        id: 'acenar-2',
        time: 0.5,
        rigOverrides: {
          shoulder: { dx: 0, dy: 0, rot: -118 },
          handx: { dx: 0, dy: 0, rot: -28 },
          head: { dx: 0, dy: 0, rot: 4.5 },
          body: { dx: 0, dy: 0, rot: -1.5 },
        },
        rootDy: 0,
        breatheScale: 1.006,
        blink: 0,
      },
      {
        id: 'acenar-3',
        time: 0.75,
        rigOverrides: {
          shoulder: { dx: 0, dy: 0, rot: -128 },
          handx: { dx: 0, dy: 0, rot: 26 },
          head: { dx: 0, dy: 0, rot: 8 },
          body: { dx: 0, dy: 0, rot: -2.8 },
        },
        rootDy: -1.2,
        breatheScale: 1.018,
        blink: 0.15,
      },
    ],
  },
  {
    id: '67',
    name: '67',
    durationMs: 1100,
    easing: 'ease',
    keyframes: [
      {
        id: '67-0',
        time: 0,
        rigOverrides: {
          shoulder: { dx: 0, dy: 0, rot: -34 },
          handx: { dx: 0, dy: 0, rot: -46 },
          backshoulder: { dx: 0, dy: 0, rot: 34 },
          backhand: { dx: 0, dy: 0, rot: 14 },
          head: { dx: 0, dy: 0, rot: -4 },
          body: { dx: 0, dy: 0, rot: -2 },
        },
        rootDy: 0,
        breatheScale: 1.01,
        blink: 0,
      },
      {
        id: '67-1',
        time: 0.25,
        rigOverrides: {
          shoulder: { dx: 0, dy: 0, rot: -24 },
          handx: { dx: 0, dy: 0, rot: -12 },
          backshoulder: { dx: 0, dy: 0, rot: 36 },
          backhand: { dx: 0, dy: 0, rot: -18 },
          head: { dx: 0, dy: 0, rot: 0 },
          body: { dx: 0, dy: 0, rot: 0 },
        },
        rootDy: -3,
        breatheScale: 1.02,
        blink: 0,
      },
      {
        id: '67-2',
        time: 0.5,
        rigOverrides: {
          shoulder: { dx: 0, dy: 0, rot: -34 },
          handx: { dx: 0, dy: 0, rot: 14 },
          backshoulder: { dx: 0, dy: 0, rot: 34 },
          backhand: { dx: 0, dy: 0, rot: -46 },
          head: { dx: 0, dy: 0, rot: 4 },
          body: { dx: 0, dy: 0, rot: 2 },
        },
        rootDy: 0,
        breatheScale: 1.01,
        blink: 0,
      },
      {
        id: '67-3',
        time: 0.75,
        rigOverrides: {
          shoulder: { dx: 0, dy: 0, rot: -36 },
          handx: { dx: 0, dy: 0, rot: -18 },
          backshoulder: { dx: 0, dy: 0, rot: 24 },
          backhand: { dx: 0, dy: 0, rot: -12 },
          head: { dx: 0, dy: 0, rot: 0 },
          body: { dx: 0, dy: 0, rot: 0 },
        },
        rootDy: -3,
        breatheScale: 1.02,
        blink: 0.1,
      },
    ],
  },
];

export function sampleGachaAnimation(
  anim: GachaLoopAnimation,
  t01: number
): SampledGachaAnimFrame {
  const kfs = anim.keyframes;
  if (!kfs || kfs.length === 0) {
    return {
      rigOverrides: {},
      rootDy: 0,
      breatheScale: 1,
      blink: 0,
    };
  }

  if (kfs.length === 1) {
    const only = kfs[0];
    return {
      rigOverrides: cloneRigOverrides(only.rigOverrides),
      rootDy: only.rootDy ?? 0,
      breatheScale: only.breatheScale ?? 1,
      blink: clamp(only.blink ?? 0, 0, 1),
      ...(only.eyeGazeX !== undefined ? { eyeGazeX: only.eyeGazeX } : {}),
      ...(only.eyeGazeY !== undefined ? { eyeGazeY: only.eyeGazeY } : {}),
    };
  }

  const sorted = [...kfs].sort((a, b) => a.time - b.time);
  const t = wrapUnit(t01);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const firstTime = clamp(first.time, 0, 1);
  const lastTime = clamp(last.time, 0, 1);

  let kfA: GachaKeyframe = last;
  let kfB: GachaKeyframe = first;
  let span = 1 - lastTime + firstTime;
  let elapsed = 0;

  if (t < firstTime) {
    kfA = last;
    kfB = first;
    span = 1 - lastTime + firstTime;
    elapsed = 1 - lastTime + t;
  } else if (t >= lastTime) {
    kfA = last;
    kfB = first;
    span = 1 - lastTime + firstTime;
    elapsed = t - lastTime;
  } else {
    for (let i = 0; i < sorted.length - 1; i++) {
      const aTime = clamp(sorted[i].time, 0, 1);
      const bTime = clamp(sorted[i + 1].time, 0, 1);
      if (t >= aTime && t <= bTime) {
        kfA = sorted[i];
        kfB = sorted[i + 1];
        span = bTime - aTime;
        elapsed = t - aTime;
        break;
      }
    }
  }

  const rawU = span > 1e-6 ? clamp(elapsed / span, 0, 1) : 0;
  const u = anim.easing === 'ease' ? easeInOutCubic(rawU) : rawU;

  const rigOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = {};
  const boneKeys = new Set<GachaRigPartName>([
    ...(Object.keys(kfA.rigOverrides) as GachaRigPartName[]),
    ...(Object.keys(kfB.rigOverrides) as GachaRigPartName[]),
  ]);

  for (const bone of boneKeys) {
    const a = kfA.rigOverrides[bone] ?? { dx: 0, dy: 0, rot: 0 };
    const b = kfB.rigOverrides[bone] ?? { dx: 0, dy: 0, rot: 0 };
    rigOverrides[bone] = {
      dx: round3(lerp(a.dx, b.dx, u)),
      dy: round3(lerp(a.dy, b.dy, u)),
      rot: round3(lerp(a.rot, b.rot, u)),
    };
  }

  const frame: SampledGachaAnimFrame = {
    rigOverrides,
    rootDy: round3(lerp(kfA.rootDy ?? 0, kfB.rootDy ?? 0, u)),
    breatheScale: round3(lerp(kfA.breatheScale ?? 1, kfB.breatheScale ?? 1, u)),
    blink: round3(clamp(lerp(kfA.blink ?? 0, kfB.blink ?? 0, u), 0, 1)),
  };

  if (kfA.eyeGazeX !== undefined || kfB.eyeGazeX !== undefined) {
    frame.eyeGazeX = round3(lerp(kfA.eyeGazeX ?? 0, kfB.eyeGazeX ?? 0, u));
  }
  if (kfA.eyeGazeY !== undefined || kfB.eyeGazeY !== undefined) {
    frame.eyeGazeY = round3(lerp(kfA.eyeGazeY ?? 0, kfB.eyeGazeY ?? 0, u));
  }

  return frame;
}

export function upsertKeyframe(
  anim: GachaLoopAnimation,
  kf: GachaKeyframe
): GachaLoopAnimation {
  const cloned = cloneKeyframe(kf);
  const existingIdx = anim.keyframes.findIndex((item) => item.id === cloned.id);
  const nextKeyframes =
    existingIdx >= 0
      ? anim.keyframes.map((item, idx) => (idx === existingIdx ? cloned : cloneKeyframe(item)))
      : [...anim.keyframes.map(cloneKeyframe), cloned];

  nextKeyframes.sort((a, b) => a.time - b.time);

  return {
    ...anim,
    keyframes: nextKeyframes,
  };
}

export function removeKeyframe(
  anim: GachaLoopAnimation,
  id: string
): GachaLoopAnimation {
  return {
    ...anim,
    keyframes: anim.keyframes.filter((kf) => kf.id !== id).map(cloneKeyframe),
  };
}

export function createDefaultLoopAnimation(): GachaLoopAnimation {
  const base = GACHA_LOOP_PRESETS[0];
  return {
    id: base.id,
    name: base.name,
    durationMs: base.durationMs,
    easing: base.easing,
    keyframes: base.keyframes.map(cloneKeyframe),
  };
}

export const GACHA_ANIMATIONS_STORAGE_KEY = 'odira_gacha_animations_v1';

const PRESET_IDS = new Set(GACHA_LOOP_PRESETS.map((p) => p.id));

export function createBlankLoopAnimation(
  name = 'Nova Animação',
  baseRig?: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>
): GachaLoopAnimation {
  const id = `anim-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const rigOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = {};
  if (baseRig) {
    for (const [k, v] of Object.entries(baseRig)) {
      if (v) rigOverrides[k as GachaRigPartName] = { dx: v.dx, dy: v.dy, rot: v.rot };
    }
  }
  return {
    id,
    name: name.trim().slice(0, 48) || 'Nova Animação',
    durationMs: 1600,
    easing: 'ease',
    keyframes: [
      {
        id: `${id}-kf0`,
        time: 0,
        rigOverrides,
        rootDy: 0,
        breatheScale: 1,
        blink: 0,
      },
    ],
  };
}

function cloneLoopAnimation(anim: GachaLoopAnimation): GachaLoopAnimation {
  return {
    id: anim.id,
    name: anim.name.trim().slice(0, 48) || 'Animação',
    durationMs: Math.max(400, Math.min(8000, Math.round(anim.durationMs || 1600))),
    easing: anim.easing === 'linear' ? 'linear' : 'ease',
    keyframes: Array.isArray(anim.keyframes) ? anim.keyframes.map(cloneKeyframe) : [],
  };
}

export function loadSavedAnimations(): GachaLoopAnimation[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(GACHA_ANIMATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: GachaLoopAnimation[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<GachaLoopAnimation>;
      if (typeof obj.id !== 'string' || !obj.id.trim() || seen.has(obj.id)) continue;
      if (!Array.isArray(obj.keyframes) || obj.keyframes.length === 0) continue;
      seen.add(obj.id);
      out.push(
        cloneLoopAnimation({
          id: obj.id.trim(),
          name: typeof obj.name === 'string' ? obj.name : 'Animação',
          durationMs: typeof obj.durationMs === 'number' ? obj.durationMs : 1600,
          easing: obj.easing === 'linear' ? 'linear' : 'ease',
          keyframes: obj.keyframes,
        })
      );
    }
    return out;
  } catch {
    return [];
  }
}

export function saveSavedAnimations(list: ReadonlyArray<GachaLoopAnimation>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(GACHA_ANIMATIONS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function upsertSavedAnimation(
  list: ReadonlyArray<GachaLoopAnimation>,
  anim: GachaLoopAnimation
): { saved: GachaLoopAnimation; list: GachaLoopAnimation[] } {
  const isPreset = PRESET_IDS.has(anim.id);
  const nextId = isPreset
    ? `anim-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    : anim.id;
  const saved = cloneLoopAnimation({
    ...anim,
    id: nextId,
    name: anim.name.trim() || 'Animação',
  });
  const existsIdx = list.findIndex((a) => a.id === saved.id);
  const nextList =
    existsIdx >= 0
      ? list.map((a, idx) => (idx === existsIdx ? saved : cloneLoopAnimation(a)))
      : [saved, ...list.map(cloneLoopAnimation)];
  return { saved, list: nextList };
}

export function deleteSavedAnimation(
  list: ReadonlyArray<GachaLoopAnimation>,
  id: string
): GachaLoopAnimation[] {
  return list.filter((a) => a.id !== id).map(cloneLoopAnimation);
}
