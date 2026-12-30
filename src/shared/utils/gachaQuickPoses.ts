/**
 * Quick Poses manager for Gacha Nebula Character Studio.
 * Only 2 built-in presets: Pose Padrão (neutral) and T-Pose, plus user-saved quick poses.
 * Strict TypeScript, zero `any`.
 */

import type { GachaRigBoneOverride, GachaRigPartName } from './gachaNebulaTypes';

export interface GachaQuickPose {
  id: string;
  name: string;
  poseIndex: number;
  rigOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>;
  builtIn?: boolean;
  createdAt: string;
}

const STORAGE_KEY = 'odira_gacha_quick_poses_v1';

export const BUILTIN_QUICK_POSES: ReadonlyArray<GachaQuickPose> = [
  {
    id: 'builtin-padrao',
    name: 'Pose Padrão',
    poseIndex: 0,
    rigOverrides: {},
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-tpose',
    name: 'T-Pose',
    poseIndex: 0,
    rigOverrides: {
      shoulder: { dx: 0, dy: 0, rot: -88 },
      handx: { dx: 0, dy: 0, rot: 0 },
      backshoulder: { dx: 0, dy: 0, rot: -88 },
      backhand: { dx: 0, dy: 0, rot: 0 },
      thigh: { dx: 0, dy: 0, rot: 0 },
      foot: { dx: 0, dy: 0, rot: 0 },
      backthigh: { dx: 0, dy: 0, rot: 0 },
      backfoot: { dx: 0, dy: 0, rot: 0 },
      head: { dx: 0, dy: 0, rot: 0 },
      body: { dx: 0, dy: 0, rot: 0 },
    },
    builtIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export function loadQuickPoses(): GachaQuickPose[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...BUILTIN_QUICK_POSES];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...BUILTIN_QUICK_POSES];
    const custom = parsed.filter(
      (item): item is GachaQuickPose =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as GachaQuickPose).id === 'string' &&
        typeof (item as GachaQuickPose).name === 'string' &&
        !(item as GachaQuickPose).builtIn
    );
    return [...BUILTIN_QUICK_POSES, ...custom];
  } catch {
    return [...BUILTIN_QUICK_POSES];
  }
}

export function saveQuickPoses(poses: ReadonlyArray<GachaQuickPose>): void {
  try {
    const customOnly = poses.filter((p) => !p.builtIn);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(customOnly));
  } catch {
    // Ignore storage quota errors
  }
}

export function createQuickPose(
  name: string,
  poseIndex: number,
  rigOverrides?: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>
): GachaQuickPose {
  const cloned: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = {};
  if (rigOverrides) {
    for (const [k, v] of Object.entries(rigOverrides)) {
      if (v) cloned[k as GachaRigPartName] = { ...v };
    }
  }
  return {
    id: `qpose_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Pose Rápida',
    poseIndex,
    rigOverrides: cloned,
    builtIn: false,
    createdAt: new Date().toISOString(),
  };
}
