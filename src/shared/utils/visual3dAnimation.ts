import { clampMannequinJoint, MANNEQUIN_BODY_PRESETS } from './visualLogic';
import { DEFAULT_MANNEQUIN_DEFORM, interpolateMannequinDeform } from './mannequinDeform';
import type { MannequinDeform, MannequinFingerCurl } from '../../core/types/vault';

export type AnimationEasing3D = 'linear' | 'easeInOut' | 'easeOut' | 'bounce';

export interface AnimationKeyframe3D {
  id: string;
  time: number; // seconds, >= 0
  label: string;
  easing: AnimationEasing3D;
  rootY: number; // vertical bounce/height offset in meters
  rootYaw: number; // root Y rotation in radians
  joints: Record<string, [number, number, number]>;
  deform?: MannequinDeform;
  leftFingers?: MannequinFingerCurl;
  rightFingers?: MannequinFingerCurl;
}

export type AnimationPreset3DId =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'wave'
  | 'punch'
  | 'crouch'
  | 'turntable'
  | '67';

export interface AnimationPreset3DMeta {
  id: AnimationPreset3DId;
  label: string;
  duration: number;
  loop: boolean;
}

export const ANIMATION_PRESETS_3D: AnimationPreset3DMeta[] = [
  { id: 'idle', label: 'Respiração', duration: 2.4, loop: true },
  { id: 'walk', label: 'Caminhada', duration: 1.2, loop: true },
  { id: 'run', label: 'Corrida', duration: 0.85, loop: true },
  { id: 'jump', label: 'Salto', duration: 1.2, loop: true },
  { id: 'wave', label: 'Aceno', duration: 1.6, loop: true },
  { id: 'punch', label: 'Soco', duration: 1.0, loop: true },
  { id: 'crouch', label: 'Agachar', duration: 1.5, loop: true },
  { id: 'turntable', label: 'Giro 360°', duration: 3.0, loop: true },
  { id: '67', label: '67', duration: 1.2, loop: true },
];

export function applyEasing3D(t: number, easing: AnimationEasing3D): number {
  const u = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'easeInOut':
      return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    case 'easeOut':
      return 1 - Math.pow(1 - u, 3);
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (u < 1 / d1) return n1 * u * u;
      if (u < 2 / d1) {
        const x = u - 1.5 / d1;
        return n1 * x * x + 0.75;
      }
      if (u < 2.5 / d1) {
        const x = u - 2.25 / d1;
        return n1 * x * x + 0.9375;
      }
      const x = u - 2.625 / d1;
      return n1 * x * x + 0.984375;
    }
    case 'linear':
    default:
      return u;
  }
}

export interface SampledPose3D {
  joints: Record<string, [number, number, number]>;
  rootY: number;
  rootYaw: number;
  deform?: MannequinDeform;
}

/**
 * Samples high-quality procedural animation clip at normalized phase 0..1.
 */
export function sampleProceduralClip3D(preset: AnimationPreset3DId, phase01: number): SampledPose3D {
  const p = ((phase01 % 1) + 1) % 1;
  const tau = p * Math.PI * 2;
  const s = Math.sin(tau);
  const c = Math.cos(tau);
  const base = structuredClone(MANNEQUIN_BODY_PRESETS.neutro);
  let rootY = 0;
  let rootYaw = 0;

  if (preset === 'idle') {
    const breath = Math.sin(tau);
    base.spine = [0.03 * breath, 0.05 * c, 0];
    base.neck = [-0.03 * breath, 0.08 * s, 0.02 * c];
    base.leftShoulder = [-0.04 + 0.03 * breath, 0, 0.13 + 0.03 * breath];
    base.rightShoulder = [-0.04 + 0.03 * breath, 0, -0.13 - 0.03 * breath];
    base.leftElbow = [-0.18 - 0.04 * breath, 0, 0];
    base.rightElbow = [-0.18 - 0.04 * breath, 0, 0];
    rootY = 0.008 * breath;
  } else if (preset === 'walk') {
    // Anatomically grounded walk cycle with pelvic bounce & knee lift
    const doubleStep = Math.abs(Math.sin(tau));
    rootY = -0.025 + 0.035 * doubleStep;
    base.spine = [0.06, 0.14 * s, -0.04 * s];
    base.neck = [-0.04, -0.08 * s, 0.02 * s];
    base.leftHip = [-0.52 * s, 0, 0.03];
    base.rightHip = [0.52 * s, 0, -0.03];
    base.leftKnee = [Math.max(0.06, 0.72 * Math.max(0, c) + 0.12 * Math.max(0, -s)), 0, 0];
    base.rightKnee = [Math.max(0.06, 0.72 * Math.max(0, -c) + 0.12 * Math.max(0, s)), 0, 0];
    base.leftAnkle = [-0.18 * c, 0, 0];
    base.rightAnkle = [0.18 * c, 0, 0];
    base.leftShoulder = [0.46 * s, 0, 0.11];
    base.rightShoulder = [-0.46 * s, 0, -0.11];
    base.leftElbow = [-0.28 - Math.max(0, 0.42 * -s), 0, 0];
    base.rightElbow = [-0.28 - Math.max(0, 0.42 * s), 0, 0];
  } else if (preset === 'run') {
    const bounce = Math.sin(tau * 2);
    rootY = 0.045 + 0.065 * bounce;
    base.spine = [0.24, 0.24 * s, -0.05 * s];
    base.neck = [-0.12, -0.1 * s, 0];
    base.leftHip = [-0.92 * s - 0.12, 0, 0.04];
    base.rightHip = [0.92 * s - 0.12, 0, -0.04];
    base.leftKnee = [Math.max(0.18, 1.38 * Math.max(0, c) + 0.25), 0, 0];
    base.rightKnee = [Math.max(0.18, 1.38 * Math.max(0, -c) + 0.25), 0, 0];
    base.leftAnkle = [-0.25 * c, 0, 0];
    base.rightAnkle = [0.25 * c, 0, 0];
    base.leftShoulder = [0.95 * s, 0, 0.14];
    base.rightShoulder = [-0.95 * s, 0, -0.14];
    base.leftElbow = [-1.35, 0, 0];
    base.rightElbow = [-1.35, 0, 0];
  } else if (preset === 'jump') {
    // 0..0.25 anticipation crouch, 0.25..0.75 airborne arc, 0.75..1 landing recovery
    if (p < 0.25) {
      const k = Math.sin((p / 0.25) * Math.PI * 0.5);
      rootY = -0.22 * k;
      base.spine = [0.26 * k, 0, 0];
      base.leftHip = [-0.85 * k, 0, 0.08];
      base.rightHip = [-0.85 * k, 0, -0.08];
      base.leftKnee = [1.45 * k, 0, 0];
      base.rightKnee = [1.45 * k, 0, 0];
      base.leftShoulder = [0.55 * k, 0, 0.2];
      base.rightShoulder = [0.55 * k, 0, -0.2];
      base.leftElbow = [-0.7 * k, 0, 0];
      base.rightElbow = [-0.7 * k, 0, 0];
    } else if (p < 0.75) {
      const airP = (p - 0.25) / 0.5;
      const arc = Math.sin(airP * Math.PI);
      rootY = 0.42 * arc;
      base.spine = [-0.14 * arc, 0, 0];
      base.neck = [-0.1 * arc, 0, 0];
      base.leftHip = [-0.45 * arc, 0, 0.1];
      base.rightHip = [-0.28 * arc, 0, -0.1];
      base.leftKnee = [0.85 * arc, 0, 0];
      base.rightKnee = [0.55 * arc, 0, 0];
      base.leftAnkle = [0.35 * arc, 0, 0];
      base.rightAnkle = [0.35 * arc, 0, 0];
      base.leftShoulder = [-2.1 * arc, 0, 0.32];
      base.rightShoulder = [-2.1 * arc, 0, -0.32];
      base.leftElbow = [-0.35, 0, 0];
      base.rightElbow = [-0.35, 0, 0];
    } else {
      const landP = (p - 0.75) / 0.25;
      const k = Math.sin((1 - landP) * Math.PI);
      rootY = -0.18 * k;
      base.spine = [0.22 * k, 0, 0];
      base.leftHip = [-0.7 * k, 0, 0.08];
      base.rightHip = [-0.7 * k, 0, -0.08];
      base.leftKnee = [1.2 * k, 0, 0];
      base.rightKnee = [1.2 * k, 0, 0];
      base.leftShoulder = [0.2 * k, 0, 0.18];
      base.rightShoulder = [0.2 * k, 0, -0.18];
    }
  } else if (preset === 'wave') {
    const waveOsc = Math.sin(tau * 2);
    base.spine = [0.02, -0.08, 0.05];
    base.neck = [-0.04, 0.1, -0.06];
    base.rightShoulder = [-2.45, 0.25, -0.55 + 0.14 * waveOsc];
    base.rightElbow = [-1.1 + 0.35 * waveOsc, 0, 0];
    base.rightWrist = [0, 0, -0.25 * waveOsc];
    base.leftShoulder = [-0.05, 0, 0.16];
    base.leftElbow = [-0.25, 0, 0];
    rootY = 0.01 * Math.sin(tau);
  } else if (preset === 'punch') {
    const strike = Math.max(0, Math.sin(tau));
    const windup = Math.max(0, -Math.sin(tau));
    base.spine = [0.15, -0.45 * windup + 0.58 * strike, 0];
    base.neck = [0, 0.32 * windup - 0.36 * strike, 0];
    base.rightShoulder = [-1.42 * strike - 0.5 * windup, -0.25 * strike, -0.22];
    base.rightElbow = [-1.55 * (1 - strike) - 0.08 * strike, 0, 0];
    base.leftShoulder = [-0.88, 0.35, 0.24];
    base.leftElbow = [-1.55, 0, 0];
    base.leftHip = [-0.38, 0.12, 0.14];
    base.rightHip = [0.32, -0.12, -0.14];
    base.leftKnee = [0.46, 0, 0];
    base.rightKnee = [0.34, 0, 0];
    rootY = -0.08;
  } else if (preset === 'crouch') {
    const down = 0.5 - 0.5 * c;
    rootY = -0.34 * down;
    base.spine = [0.32 * down, 0, 0];
    base.neck = [-0.18 * down, 0, 0];
    base.leftHip = [-1.25 * down, 0, 0.12 * down];
    base.rightHip = [-1.25 * down, 0, -0.12 * down];
    base.leftKnee = [2.05 * down, 0, 0];
    base.rightKnee = [2.05 * down, 0, 0];
    base.leftAnkle = [-0.55 * down, 0, 0];
    base.rightAnkle = [-0.55 * down, 0, 0];
    base.leftShoulder = [-0.45 * down, 0, 0.22];
    base.rightShoulder = [-0.45 * down, 0, -0.22];
    base.leftElbow = [-0.7 * down, 0, 0];
    base.rightElbow = [-0.7 * down, 0, 0];
  } else if (preset === 'turntable') {
    rootYaw = tau;
    base.spine = [0.02 * s, 0, 0];
    base.leftShoulder = [-0.08, 0, 0.18];
    base.rightShoulder = [-0.08, 0, -0.18];
  } else if (preset === '67') {
    // Iconic alternating palms-up "67" hand-weighing bounce with rhythmic knee dip & head/torso groove
    const groove = Math.cos(2 * tau);
    const bounce = 0.5 - 0.5 * groove;
    rootY = -0.055 * bounce;
    base.spine = [0.09 + 0.06 * bounce, 0.18 * s, -0.09 * s];
    base.neck = [0.05 + 0.08 * bounce, -0.14 * s, 0.09 * s];
    // Alternating arms pumping up/down in front of torso
    base.leftShoulder = [-0.36 - 0.44 * s, 0.14, 0.22 + 0.08 * s];
    base.rightShoulder = [-0.36 + 0.44 * s, -0.14, -0.22 + 0.08 * s];
    // Forearms bent ~85° so hands sit cleanly in front of chest and weigh alternately
    base.leftElbow = [-1.52 - 0.22 * s, 0, 0.16];
    base.rightElbow = [-1.52 + 0.22 * s, 0, -0.16];
    // Palms turned upward/inward with responsive wrist bounce
    base.leftWrist = [0.16 + 0.28 * s, 0.65, 0.28];
    base.rightWrist = [0.16 - 0.28 * s, -0.65, -0.28];
    // Grounded rhythmic stance
    base.leftHip = [-0.15 - 0.08 * bounce, 0.05, 0.09];
    base.rightHip = [-0.15 - 0.08 * bounce, -0.05, -0.09];
    base.leftKnee = [0.26 + 0.14 * bounce, 0, 0];
    base.rightKnee = [0.26 + 0.14 * bounce, 0, 0];
    base.leftAnkle = [-0.11 - 0.06 * bounce, 0, 0];
    base.rightAnkle = [-0.11 - 0.06 * bounce, 0, 0];
  }

  for (const key of Object.keys(base)) {
    base[key] = clampMannequinJoint(key, base[key]);
  }

  return { joints: base, rootY, rootYaw };
}

/**
 * Generates editable keyframes from a procedural preset so users can tweak,
 * reorder, or customize any moment on the timeline.
 */
export function bakeProceduralPresetToKeyframes(
  preset: AnimationPreset3DId,
  count = 5,
  baseDeform?: MannequinDeform
): AnimationKeyframe3D[] {
  const meta = ANIMATION_PRESETS_3D.find((m) => m.id === preset) || ANIMATION_PRESETS_3D[0];
  const steps = Math.max(2, count);
  const out: AnimationKeyframe3D[] = [];
  for (let i = 0; i < steps; i++) {
    const phase = i / (steps - 1);
    const sampled = sampleProceduralClip3D(preset, phase === 1 && meta.loop ? 0 : phase);
    out.push({
      id: `kf_${preset}_${i}_${Date.now().toString(36)}`,
      time: Number((phase * meta.duration).toFixed(2)),
      label: `${meta.label} ${i + 1}`,
      easing: preset === 'turntable' ? 'linear' : 'easeInOut',
      rootY: sampled.rootY,
      rootYaw: preset === 'turntable' ? phase * Math.PI * 2 : sampled.rootYaw,
      joints: sampled.joints,
      deform: baseDeform ? { ...baseDeform } : undefined,
    });
  }
  return out;
}

/**
 * Interpolates a sorted list of 3D keyframes at time `timeSec`.
 */
export function evaluateKeyframes3D(
  keyframes: AnimationKeyframe3D[],
  timeSec: number,
  fallbackDeform?: MannequinDeform
): SampledPose3D | null {
  if (keyframes.length === 0) return null;
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (sorted.length === 1 || timeSec <= sorted[0].time) {
    return {
      joints: structuredClone(sorted[0].joints),
      rootY: sorted[0].rootY,
      rootYaw: sorted[0].rootYaw,
      deform: sorted[0].deform ? { ...sorted[0].deform } : undefined,
    };
  }
  const last = sorted[sorted.length - 1];
  if (timeSec >= last.time) {
    return {
      joints: structuredClone(last.joints),
      rootY: last.rootY,
      rootYaw: last.rootYaw,
      deform: last.deform ? { ...last.deform } : undefined,
    };
  }

  let a = sorted[0];
  let b = sorted[1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (timeSec >= sorted[i].time && timeSec <= sorted[i + 1].time) {
      a = sorted[i];
      b = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, b.time - a.time);
  const rawT = (timeSec - a.time) / span;
  const t = applyEasing3D(rawT, b.easing || 'easeInOut');

  const keys = new Set([...Object.keys(a.joints), ...Object.keys(b.joints)]);
  const joints: Record<string, [number, number, number]> = {};
  for (const key of keys) {
    const ja = a.joints[key] || [0, 0, 0];
    const jb = b.joints[key] || [0, 0, 0];
    joints[key] = clampMannequinJoint(key, [
      ja[0] + (jb[0] - ja[0]) * t,
      ja[1] + (jb[1] - ja[1]) * t,
      ja[2] + (jb[2] - ja[2]) * t,
    ]);
  }

  const hasAnyDeform = Boolean(a.deform || b.deform);
  const baseDeform = fallbackDeform || DEFAULT_MANNEQUIN_DEFORM;
  const deform = hasAnyDeform
    ? interpolateMannequinDeform(a.deform || baseDeform, b.deform || baseDeform, t)
    : undefined;

  return {
    joints,
    rootY: a.rootY + (b.rootY - a.rootY) * t,
    rootYaw: a.rootYaw + (b.rootYaw - a.rootYaw) * t,
    deform,
  };
}
