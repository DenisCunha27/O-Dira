/**
 * Simple 2D Bone Rig Engine for Desenho (Pixel & Vetor).
 * Mirrors the simple joint/bone posing feel of Estúdio de Personagens:
 * hierarchical Forward Kinematics (FK) + smooth Linear Blend Skinning (LBS)
 * for stroke points and vector shapes.
 * Strict TypeScript, zero `any`.
 */

import type { ArtRigBone, StudioVectorShape, VisualPaintLayer } from '../../core/types/vault';

export type { ArtRigBone };

export interface ComputedBonePose {
  id: string;
  restStartX: number;
  restStartY: number;
  restEndX: number;
  restEndY: number;
  posedStartX: number;
  posedStartY: number;
  posedEndX: number;
  posedEndY: number;
  deltaRad: number;
  cos: number;
  sin: number;
  length: number;
  radius: number;
}

export function createHumanoidRigBones(width: number, height: number): ArtRigBone[] {
  const cx = Math.round(width * 0.5);
  const cy = Math.round(height * 0.52);
  const unit = Math.max(8, Math.min(width, height) * 0.14);

  const r = (n: number) => Math.round(n * 10) / 10;

  return [
    {
      id: 'bone_pelvis',
      name: 'Pelve (Raiz)',
      parentId: null,
      x: cx,
      y: r(cy + unit * 0.25),
      endX: cx,
      endY: r(cy - unit * 0.15),
      angleDeg: 0,
      offsetX: 0,
      offsetY: 0,
      radius: r(unit * 1.1),
    },
    {
      id: 'bone_torso',
      name: 'Torso',
      parentId: 'bone_pelvis',
      x: cx,
      y: r(cy - unit * 0.15),
      endX: cx,
      endY: r(cy - unit * 1.25),
      angleDeg: 0,
      radius: r(unit * 1.15),
    },
    {
      id: 'bone_head',
      name: 'Cabeça',
      parentId: 'bone_torso',
      x: cx,
      y: r(cy - unit * 1.25),
      endX: cx,
      endY: r(cy - unit * 2.15),
      angleDeg: 0,
      radius: r(unit * 1.0),
    },
    {
      id: 'bone_arm_l',
      name: 'Braço Esq.',
      parentId: 'bone_torso',
      x: r(cx - unit * 0.45),
      y: r(cy - unit * 1.1),
      endX: r(cx - unit * 1.25),
      endY: r(cy - unit * 0.45),
      angleDeg: 0,
      radius: r(unit * 0.85),
    },
    {
      id: 'bone_forearm_l',
      name: 'Antebraço Esq.',
      parentId: 'bone_arm_l',
      x: r(cx - unit * 1.25),
      y: r(cy - unit * 0.45),
      endX: r(cx - unit * 1.7),
      endY: r(cy + unit * 0.3),
      angleDeg: 0,
      radius: r(unit * 0.8),
    },
    {
      id: 'bone_arm_r',
      name: 'Braço Dir.',
      parentId: 'bone_torso',
      x: r(cx + unit * 0.45),
      y: r(cy - unit * 1.1),
      endX: r(cx + unit * 1.25),
      endY: r(cy - unit * 0.45),
      angleDeg: 0,
      radius: r(unit * 0.85),
    },
    {
      id: 'bone_forearm_r',
      name: 'Antebraço Dir.',
      parentId: 'bone_arm_r',
      x: r(cx + unit * 1.25),
      y: r(cy - unit * 0.45),
      endX: r(cx + unit * 1.7),
      endY: r(cy + unit * 0.3),
      angleDeg: 0,
      radius: r(unit * 0.8),
    },
    {
      id: 'bone_leg_l',
      name: 'Coxa Esq.',
      parentId: 'bone_pelvis',
      x: r(cx - unit * 0.35),
      y: r(cy + unit * 0.25),
      endX: r(cx - unit * 0.5),
      endY: r(cy + unit * 1.3),
      angleDeg: 0,
      radius: r(unit * 0.9),
    },
    {
      id: 'bone_shin_l',
      name: 'Canela Esq.',
      parentId: 'bone_leg_l',
      x: r(cx - unit * 0.5),
      y: r(cy + unit * 1.3),
      endX: r(cx - unit * 0.55),
      endY: r(cy + unit * 2.25),
      angleDeg: 0,
      radius: r(unit * 0.85),
    },
    {
      id: 'bone_leg_r',
      name: 'Coxa Dir.',
      parentId: 'bone_pelvis',
      x: r(cx + unit * 0.35),
      y: r(cy + unit * 0.25),
      endX: r(cx + unit * 0.5),
      endY: r(cy + unit * 1.3),
      angleDeg: 0,
      radius: r(unit * 0.9),
    },
    {
      id: 'bone_shin_r',
      name: 'Canela Dir.',
      parentId: 'bone_leg_r',
      x: r(cx + unit * 0.5),
      y: r(cy + unit * 1.3),
      endX: r(cx + unit * 0.55),
      endY: r(cy + unit * 2.25),
      angleDeg: 0,
      radius: r(unit * 0.85),
    },
  ];
}

export function hasActiveRigPose(bones: ArtRigBone[]): boolean {
  return bones.some(
    (b) =>
      Math.abs(b.angleDeg) > 0.01 ||
      Math.abs(b.offsetX ?? 0) > 0.01 ||
      Math.abs(b.offsetY ?? 0) > 0.01
  );
}

export function resetArtRigPose(bones: ArtRigBone[]): ArtRigBone[] {
  return bones.map((b) => ({
    ...b,
    angleDeg: 0,
    offsetX: 0,
    offsetY: 0,
  }));
}

function transformByBone(
  x: number,
  y: number,
  pose: ComputedBonePose
): { x: number; y: number } {
  const rx = x - pose.restStartX;
  const ry = y - pose.restStartY;
  return {
    x: pose.posedStartX + rx * pose.cos - ry * pose.sin,
    y: pose.posedStartY + rx * pose.sin + ry * pose.cos,
  };
}

/**
 * Solves hierarchical forward kinematics for an arbitrary tree of ArtRigBones.
 * Safe against cycles or out-of-order parent declarations.
 */
export function solveArtRigHierarchy(bones: ArtRigBone[]): Map<string, ComputedBonePose> {
  const byId = new Map<string, ArtRigBone>();
  for (const b of bones) byId.set(b.id, b);

  const solved = new Map<string, ComputedBonePose>();
  const visiting = new Set<string>();

  const solveOne = (bone: ArtRigBone): ComputedBonePose => {
    const cached = solved.get(bone.id);
    if (cached) return cached;

    if (visiting.has(bone.id)) {
      const length = Math.max(1, Math.hypot(bone.endX - bone.x, bone.endY - bone.y));
      return {
        id: bone.id,
        restStartX: bone.x,
        restStartY: bone.y,
        restEndX: bone.endX,
        restEndY: bone.endY,
        posedStartX: bone.x,
        posedStartY: bone.y,
        posedEndX: bone.endX,
        posedEndY: bone.endY,
        deltaRad: 0,
        cos: 1,
        sin: 0,
        length,
        radius: bone.radius ?? Math.max(24, length * 1.15),
      };
    }

    visiting.add(bone.id);
    const parent = bone.parentId ? byId.get(bone.parentId) : undefined;
    const parentPose = parent ? solveOne(parent) : null;
    visiting.delete(bone.id);

    const localRad = (bone.angleDeg * Math.PI) / 180;
    const deltaRad = (parentPose ? parentPose.deltaRad : 0) + localRad;
    const cos = Math.cos(deltaRad);
    const sin = Math.sin(deltaRad);

    const baseStart = parentPose
      ? transformByBone(bone.x, bone.y, parentPose)
      : { x: bone.x, y: bone.y };
    const posedStartX = baseStart.x + (bone.offsetX ?? 0);
    const posedStartY = baseStart.y + (bone.offsetY ?? 0);

    const dx = bone.endX - bone.x;
    const dy = bone.endY - bone.y;
    const length = Math.max(1, Math.hypot(dx, dy));

    const posedEndX = posedStartX + dx * cos - dy * sin;
    const posedEndY = posedStartY + dx * sin + dy * cos;

    const result: ComputedBonePose = {
      id: bone.id,
      restStartX: bone.x,
      restStartY: bone.y,
      restEndX: bone.endX,
      restEndY: bone.endY,
      posedStartX,
      posedStartY,
      posedEndX,
      posedEndY,
      deltaRad,
      cos,
      sin,
      length,
      radius: bone.radius ?? Math.max(24, length * 1.15),
    };
    solved.set(bone.id, result);
    return result;
  };

  for (const b of bones) solveOne(b);
  return solved;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

/**
 * Deforms a single 2D point via smooth inverse-distance Linear Blend Skinning (LBS).
 */
export function deformPointWithArtRig(
  pt: { x: number; y: number },
  bones: ArtRigBone[],
  solved: Map<string, ComputedBonePose>
): { x: number; y: number } {
  if (bones.length === 0) return pt;
  let sumX = 0;
  let sumY = 0;
  let sumW = 0;

  for (const bone of bones) {
    const pose = solved.get(bone.id);
    if (!pose) continue;
    const distSq = pointToSegmentDistSq(
      pt.x,
      pt.y,
      pose.restStartX,
      pose.restStartY,
      pose.restEndX,
      pose.restEndY
    );
    const soft = Math.max(12, pose.radius * 0.45);
    const w = 1 / Math.pow(distSq + soft * soft, 1.5);
    const mapped = transformByBone(pt.x, pt.y, pose);
    sumX += mapped.x * w;
    sumY += mapped.y * w;
    sumW += w;
  }

  if (sumW <= 1e-12) return pt;
  return { x: sumX / sumW, y: sumY / sumW };
}

/**
 * Computes dominant bone rotation delta (in degrees) at a given point for rotating rigid vector shapes.
 */
function sampleDominantBoneDeltaDeg(
  pt: { x: number; y: number },
  bones: ArtRigBone[],
  solved: Map<string, ComputedBonePose>
): number {
  let bestDistSq = Infinity;
  let bestDeg = 0;
  for (const bone of bones) {
    const pose = solved.get(bone.id);
    if (!pose) continue;
    const distSq = pointToSegmentDistSq(
      pt.x,
      pt.y,
      pose.restStartX,
      pose.restStartY,
      pose.restEndX,
      pose.restEndY
    );
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestDeg = (pose.deltaRad * 180) / Math.PI;
    }
  }
  return bestDeg;
}

/**
 * Deforms all strokes of a pixel paint layer stack using the current bone pose.
 */
export function deformPixelLayersWithRig(
  layers: VisualPaintLayer[],
  bones: ArtRigBone[]
): VisualPaintLayer[] {
  if (bones.length === 0 || !hasActiveRigPose(bones)) return layers;
  const solved = solveArtRigHierarchy(bones);
  return layers.map((layer) => {
    if (layer.isGroup || layer.locked || layer.strokes.length === 0) return layer;
    return {
      ...layer,
      strokes: layer.strokes.map((st) => ({
        ...st,
        points: st.points.map((pt) => {
          const d = deformPointWithArtRig(pt, bones, solved);
          return pt.t !== undefined ? { x: d.x, y: d.y, t: pt.t } : { x: d.x, y: d.y };
        }),
      })),
    };
  });
}

/**
 * Deforms vector shapes using the current bone pose.
 * Polylines/polygons/paths deform vertex-by-vertex; primitive shapes (rect/ellipse/text/etc.)
 * translate their center via LBS and add the dominant bone's rotation delta.
 */
export function deformVectorShapesWithRig(
  shapes: StudioVectorShape[],
  bones: ArtRigBone[]
): StudioVectorShape[] {
  if (bones.length === 0 || !hasActiveRigPose(bones)) return shapes;
  const solved = solveArtRigHierarchy(bones);
  return shapes.map((shape) => {
    if (shape.locked) return shape;
    if (shape.points && shape.points.length > 0) {
      const nextPts = shape.points.map((pt) => deformPointWithArtRig(pt, bones, solved));
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of nextPts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return {
        ...shape,
        x: Math.round(minX * 10) / 10,
        y: Math.round(minY * 10) / 10,
        width: Math.max(1, Math.round((maxX - minX) * 10) / 10),
        height: Math.max(1, Math.round((maxY - minY) * 10) / 10),
        points: nextPts.map((p) => ({
          x: Math.round(p.x * 10) / 10,
          y: Math.round(p.y * 10) / 10,
        })),
      };
    }

    const cx = shape.x + shape.width / 2;
    const cy = shape.y + shape.height / 2;
    const nextCenter = deformPointWithArtRig({ x: cx, y: cy }, bones, solved);
    const deltaDeg = sampleDominantBoneDeltaDeg({ x: cx, y: cy }, bones, solved);
    return {
      ...shape,
      x: Math.round((nextCenter.x - shape.width / 2) * 10) / 10,
      y: Math.round((nextCenter.y - shape.height / 2) * 10) / 10,
      rotation: Math.round(((shape.rotation || 0) + deltaDeg) * 10) / 10,
    };
  });
}

/**
 * Updates bones' rest positions to their current posed positions (used right after baking a pose).
 */
export function bakeArtRigRestPositions(bones: ArtRigBone[]): ArtRigBone[] {
  const solved = solveArtRigHierarchy(bones);
  return bones.map((b) => {
    const pose = solved.get(b.id);
    if (!pose) return { ...b, angleDeg: 0, offsetX: 0, offsetY: 0 };
    return {
      ...b,
      x: Math.round(pose.posedStartX * 10) / 10,
      y: Math.round(pose.posedStartY * 10) / 10,
      endX: Math.round(pose.posedEndX * 10) / 10,
      endY: Math.round(pose.posedEndY * 10) / 10,
      angleDeg: 0,
      offsetX: 0,
      offsetY: 0,
    };
  });
}
