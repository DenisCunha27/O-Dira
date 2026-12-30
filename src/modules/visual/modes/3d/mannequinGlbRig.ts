import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import type {
  MannequinDeform,
  MannequinFingerCurl,
  Scene3DModelInstance,
} from '../../../../core/types/vault';
import {
  clampMannequinJoint,
  MANNEQUIN_BODY_PRESETS,
  MANNEQUIN_JOINT_META,
} from '../../../../shared/utils/visualLogic';
import {
  DEFAULT_MANNEQUIN_DEFORM,
  resolveMannequinDeform,
} from '../../../../shared/utils/mannequinDeform';

export const DEFAULT_MANNEQUIN_GLB_URL = '/models/mannequin.glb';
export const MANNEQUIN_TARGET_HEIGHT = 1.75;

export type CanonicalBoneId =
  | 'hips'
  | 'spine'
  | 'spine1'
  | 'spine2'
  | 'neck'
  | 'head'
  | 'headTop'
  | 'leftShoulder'
  | 'leftArm'
  | 'leftForeArm'
  | 'leftHand'
  | 'rightShoulder'
  | 'rightArm'
  | 'rightForeArm'
  | 'rightHand'
  | 'leftUpLeg'
  | 'leftLeg'
  | 'leftFoot'
  | 'rightUpLeg'
  | 'rightLeg'
  | 'rightFoot';

export interface RestBoneData {
  id: CanonicalBoneId;
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
  restLocalScale: THREE.Vector3;
  /** Orientation of this bone relative to the normalized mannequin root in rest pose */
  restRootQuat: THREE.Quaternion;
  restRootQuatInv: THREE.Quaternion;
  /** World-space position of this bone in rest pose (normalized 1.75m space, feet at y=0) */
  restWorldPos: THREE.Vector3;
  /** World-space scale of this bone in rest pose (used to place meter-scale attachments) */
  restWorldScale: THREE.Vector3;
}

export interface MorphTargetMeshRef {
  mesh: THREE.Mesh;
  dictionary: Record<string, number>;
  influences: number[];
}

export interface MannequinMeasurements {
  height: number;
  hipsY: number;
  chestY: number;
  shoulderWidth: number;
  hipWidth: number;
  torsoHeight: number;
  thighLength: number;
  shinLength: number;
  upperArmLength: number;
  headCenter: THREE.Vector3;
  headRadius: number;
  faceSurfaceZ: number;
}

export interface LoadedMannequinRig {
  /** Outer wrapper placed in the Three.js scene (handles model position/rotation/scale) */
  root: THREE.Group;
  /** Inner normalized wrapper containing the loaded GLB scene (scaled to 1.75m, feet at y=0) */
  modelContainer: THREE.Group;
  /** Raw GLTF scene object */
  glbScene: THREE.Object3D;
  /** Uniform scale applied to normalize the GLB to ~1.75m */
  normScale: number;
  /** Base Y offset of modelContainer so feet rest at y = 0 */
  baseOffsetY: number;
  /** Shared anatomical clay material applied to mannequin body meshes */
  clayMaterial: THREE.MeshStandardMaterial;
  /** All canonical mapped bones with preserved rest pose transforms */
  bones: Partial<Record<CanonicalBoneId, RestBoneData>>;
  /** Optional finger bone chains (left/right, keyed by finger name) */
  fingerBones: {
    left: Record<keyof MannequinFingerCurl, THREE.Bone[]>;
    right: Record<keyof MannequinFingerCurl, THREE.Bone[]>;
  };
  /** Rest quaternions for finger bones */
  fingerRestQuats: Map<THREE.Bone, THREE.Quaternion>;
  /** All meshes in the loaded GLB that have morph targets */
  morphMeshes: MorphTargetMeshRef[];
  /** All meshes belonging to the GLB mannequin body (excluding expression overlays) */
  bodyMeshes: THREE.Mesh[];
  /** Current logical Euler rotations [rx, ry, rz] per UI jointKey */
  currentJoints: Record<string, [number, number, number]>;
  /** Current root offsets for animation */
  currentRootY: number;
  currentRootYaw: number;
  /** Measured body proportions in normalized 1.75m meters */
  measurements: MannequinMeasurements;
  /** Active anchor attached to head bone for facial expressions */
  expressionAnchor: THREE.Group | null;
  /** Count of mapped core joints for UI feedback */
  mappedBoneCount: number;
  /** Source label (e.g. 'mannequin.glb' or custom file name) */
  sourceLabel: string;
}

const BONE_ALIAS_TABLE: Array<{ id: CanonicalBoneId; patterns: RegExp[] }> = [
  { id: 'hips', patterns: [/^(hips|pelvis|hip|cog|rootbone|hipsroot)$/] },
  { id: 'spine2', patterns: [/^(spine2|spine03|upperchest|chestupper|ribcage|upperback|torso2)$/] },
  { id: 'spine1', patterns: [/^(spine1|spine02|chest|torso|middleback|spineupper)$/] },
  { id: 'spine', patterns: [/^(spine|spine0|spine01|waist|abdomen|lowerback|spinelower)$/] },
  { id: 'neck', patterns: [/^(neck|neck0?1|cervical)$/] },
  { id: 'headTop', patterns: [/^(headtopend|headend|headtop)$/] },
  { id: 'head', patterns: [/^(head|head0?1|cranium)$/] },
  { id: 'leftShoulder', patterns: [/^(leftshoulder|lshoulder|shoulderl|leftclavicle|lclavicle|claviclel|leftcollar|collarl)$/] },
  { id: 'leftArm', patterns: [/^(leftarm|larm|arml|leftupperarm|lupperarm|upperarml|leftshoulderarm)$/] },
  { id: 'leftForeArm', patterns: [/^(leftforearm|lforearm|forearml|leftlowerarm|llowerarm|lowerarml|leftelbow|elbowl)$/] },
  { id: 'leftHand', patterns: [/^(lefthand|lhand|handl|leftwrist|lwrist|wristl)$/] },
  { id: 'rightShoulder', patterns: [/^(rightshoulder|rshoulder|shoulderr|rightclavicle|rclavicle|clavicler|rightcollar|collarr)$/] },
  { id: 'rightArm', patterns: [/^(rightarm|rarm|armr|rightupperarm|rupperarm|upperarmr|rightshoulderarm)$/] },
  { id: 'rightForeArm', patterns: [/^(rightforearm|rforearm|forearmr|rightlowerarm|rlowerarm|lowerarmr|rightelbow|elbowr)$/] },
  { id: 'rightHand', patterns: [/^(righthand|rhand|handr|rightwrist|rwrist|wristr)$/] },
  { id: 'leftUpLeg', patterns: [/^(leftupleg|lupleg|uplegl|leftthigh|lthigh|thighl|lefthip|lhip|hipl|leftupperleg|upperlegl)$/] },
  { id: 'leftLeg', patterns: [/^(leftleg|lleg|legl|leftcalf|lcalf|calfl|leftshin|lshin|shinl|leftlowerleg|lowerlegl|leftknee|kneel)$/] },
  { id: 'leftFoot', patterns: [/^(leftfoot|lfoot|footl|leftankle|lankle|anklel)$/] },
  { id: 'rightUpLeg', patterns: [/^(rightupleg|rupleg|uplegr|rightthigh|rthigh|thighr|righthip|rhip|hipr|rightupperleg|upperlegr)$/] },
  { id: 'rightLeg', patterns: [/^(rightleg|rleg|legr|rightcalf|rcalf|calfr|rightshin|rshin|shinr|rightlowerleg|lowerlegr|rightknee|kneer)$/] },
  { id: 'rightFoot', patterns: [/^(rightfoot|rfoot|footr|rightankle|rankle|ankler)$/] },
];

/**
 * Strips common rig prefixes (mixamorig:, Armature_, Bip01_, CC_Base_, DEF-)
 * and trailing Sketchfab/FBX numeric indices (_01, _031, .001) to match canonical bones.
 */
export function normalizeBoneName(rawName: string): CanonicalBoneId | null {
  if (!rawName) return null;
  let cleaned = rawName.trim();
  // Strip known prefixes
  cleaned = cleaned.replace(/^(mixamorig\d*[:_.-]?|armature[:_.-]|bip01[:_. -]|cc_base_|valvebiped\.bip01_|j_bip_|def-|org-|mch-|character\d+_)/i, '');
  // Strip trailing numeric export indices like _01, _031, .002
  cleaned = cleaned.replace(/[._-]\d{1,3}$/i, '');
  // Collapse separators & lowercase
  const token = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!token) return null;

  for (const entry of BONE_ALIAS_TABLE) {
    if (entry.patterns.some((re) => re.test(token))) {
      return entry.id;
    }
  }
  return null;
}

function matchFingerBone(rawName: string): { side: 'left' | 'right'; finger: keyof MannequinFingerCurl } | null {
  const lower = rawName.toLowerCase().replace(/[._-]\d{1,3}$/, '');
  const isLeft = /left|\bl[._-]|[._-]l$/.test(lower);
  const isRight = /right|\br[._-]|[._-]r$/.test(lower);
  if (!isLeft && !isRight) return null;
  const side: 'left' | 'right' = isLeft ? 'left' : 'right';

  if (lower.includes('thumb')) return { side, finger: 'polegar' };
  if (lower.includes('index')) return { side, finger: 'indicador' };
  if (lower.includes('middle')) return { side, finger: 'medio' };
  if (lower.includes('ring')) return { side, finger: 'anelar' };
  if (lower.includes('pinky') || lower.includes('little')) return { side, finger: 'minimo' };
  return null;
}

let sharedLoader: GLTFLoader | null = null;
let sharedDraco: DRACOLoader | null = null;

function getSharedGltfLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedDraco = new DRACOLoader();
    sharedDraco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    sharedLoader.setDRACOLoader(sharedDraco);
  }
  return sharedLoader;
}

export function disposeSharedGltfLoader(): void {
  if (sharedDraco) {
    sharedDraco.dispose();
    sharedDraco = null;
  }
  sharedLoader = null;
}

/**
 * Creates the clean matte anatomical clay study material (no plastic specular).
 */
export function createAnatomicalClayMaterial(hexColor = '#DFD7C8'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexColor || '#DFD7C8'),
    roughness: 0.72,
    metalness: 0.04,
    envMapIntensity: 0.55,
  });
}

/**
 * Measures the normalized mannequin's real bone positions and front-face surface
 * so garments and facial expressions sit flush with zero floating or clipping.
 */
function measureRigProportions(
  root: THREE.Group,
  bones: Partial<Record<CanonicalBoneId, RestBoneData>>,
  bodyMeshes: THREE.Mesh[]
): MannequinMeasurements {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const height = Math.max(0.5, box.max.y - box.min.y);

  const getPos = (id: CanonicalBoneId, fallback: THREE.Vector3): THREE.Vector3 =>
    bones[id]?.restWorldPos.clone() ?? fallback.clone();

  const hipsPos = getPos('hips', new THREE.Vector3(0, height * 0.53, 0));
  const spine2Pos = getPos('spine2', getPos('spine1', new THREE.Vector3(0, height * 0.74, 0)));
  const neckPos = getPos('neck', new THREE.Vector3(0, height * 0.82, 0));
  const headPos = getPos('head', new THREE.Vector3(0, height * 0.88, 0));
  const headTopPos = bones.headTop?.restWorldPos.clone() ?? new THREE.Vector3(headPos.x, box.max.y, headPos.z);

  const lArm = getPos('leftArm', new THREE.Vector3(0.18, height * 0.79, 0));
  const rArm = getPos('rightArm', new THREE.Vector3(-0.18, height * 0.79, 0));
  const lFore = getPos('leftForeArm', new THREE.Vector3(0.26, height * 0.64, 0));
  const lUpLeg = getPos('leftUpLeg', new THREE.Vector3(0.09, height * 0.51, 0));
  const rUpLeg = getPos('rightUpLeg', new THREE.Vector3(-0.09, height * 0.51, 0));
  const lLeg = getPos('leftLeg', new THREE.Vector3(0.095, height * 0.28, 0));
  const lFoot = getPos('leftFoot', new THREE.Vector3(0.095, height * 0.05, 0));

  const shoulderWidth = Math.max(0.24, Math.abs(lArm.x - rArm.x));
  const hipWidth = Math.max(0.14, Math.abs(lUpLeg.x - rUpLeg.x));
  const torsoHeight = Math.max(0.28, neckPos.y - hipsPos.y);
  const thighLength = Math.max(0.25, lUpLeg.distanceTo(lLeg));
  const shinLength = Math.max(0.25, lLeg.distanceTo(lFoot));
  const upperArmLength = Math.max(0.18, lArm.distanceTo(lFore));

  const headSpanY = Math.max(0.16, headTopPos.y - headPos.y);
  const headCenter = new THREE.Vector3(
    headPos.x,
    headPos.y + headSpanY * 0.48,
    headPos.z + 0.015
  );
  const headRadius = Math.max(0.075, Math.min(0.125, headSpanY * 0.44));

  // Raycast directly onto the head mesh from +Z to find the exact front-face Z coordinate
  let faceSurfaceZ = headCenter.z + headRadius * 0.92;
  if (bodyMeshes.length > 0) {
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(headCenter.x, headCenter.y, headCenter.z + 0.8),
      new THREE.Vector3(0, 0, -1),
      0.01,
      1.6
    );
    const hits = raycaster.intersectObjects(bodyMeshes, false);
    if (hits.length > 0) {
      faceSurfaceZ = hits[0].point.z;
    }
  }

  return {
    height,
    hipsY: hipsPos.y,
    chestY: spine2Pos.y,
    shoulderWidth,
    hipWidth,
    torsoHeight,
    thighLength,
    shinLength,
    upperArmLength,
    headCenter,
    headRadius,
    faceSurfaceZ,
  };
}

/**
 * Loads a GLB/GLTF mannequin, normalizes scale to ~1.75m with feet at y = 0 and centered on X/Z,
 * applies the matte anatomical clay material, enables shadows, and extracts the full normalized bone rig.
 */
export async function loadGlbMannequin(
  url: string,
  inst: Scene3DModelInstance,
  sourceLabel = 'mannequin.glb'
): Promise<LoadedMannequinRig> {
  const loader = getSharedGltfLoader();
  const gltf = await loader.loadAsync(url);

  const root = new THREE.Group();
  root.name = `mannequin-glb-${inst.id}`;

  const modelContainer = new THREE.Group();
  modelContainer.name = 'mannequin-normalized-container';
  const glbScene = gltf.scene;
  modelContainer.add(glbScene);
  root.add(modelContainer);

  const clayMaterial = createAnatomicalClayMaterial(inst.color || '#DFD7C8');
  const bodyMeshes: THREE.Mesh[] = [];
  const morphMeshes: MorphTargetMeshRef[] = [];

  glbScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      // Preserve morph target references if present
      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        morphMeshes.push({
          mesh,
          dictionary: mesh.morphTargetDictionary,
          influences: mesh.morphTargetInfluences,
        });
      }

      // Dispose original embedded materials & their PBR textures before replacing with unified clay material
      if (mesh.material) {
        const oldMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of oldMats) {
          const std = m as THREE.MeshStandardMaterial;
          const textures = [
            std.map,
            std.normalMap,
            std.roughnessMap,
            std.metalnessMap,
            std.aoMap,
            std.emissiveMap,
            std.bumpMap,
            std.alphaMap,
          ];
          for (const tex of textures) {
            tex?.dispose();
          }
          m.dispose();
        }
      }
      mesh.material = clayMaterial;
      mesh.userData = {
        ...mesh.userData,
        isMannequinPart: true,
        isGlbBodyMesh: true,
        modelId: inst.id,
      };
      bodyMeshes.push(mesh);
    }
  });

  // Update world matrices & skinned meshes before measuring bounding box
  root.updateMatrixWorld(true);
  for (const m of bodyMeshes) {
    const skinned = m as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh && skinned.skeleton) {
      skinned.skeleton.update();
    }
  }

  const rawBox = new THREE.Box3().setFromObject(glbScene);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const rawHeight = rawSize.y > 1e-4 ? rawSize.y : 1.75;
  const normScale = MANNEQUIN_TARGET_HEIGHT / rawHeight;

  modelContainer.scale.setScalar(normScale);
  // Center X & Z at 0, place feet exactly at y = 0
  const offsetX = -rawCenter.x * normScale;
  const offsetY = -rawBox.min.y * normScale;
  const offsetZ = -rawCenter.z * normScale;
  modelContainer.position.set(offsetX, offsetY, offsetZ);
  root.updateMatrixWorld(true);

  // Extract and normalize all skeleton bones
  const bones: Partial<Record<CanonicalBoneId, RestBoneData>> = {};
  const fingerBones: LoadedMannequinRig['fingerBones'] = {
    left: { polegar: [], indicador: [], medio: [], anelar: [], minimo: [] },
    right: { polegar: [], indicador: [], medio: [], anelar: [], minimo: [] },
  };
  const fingerRestQuats = new Map<THREE.Bone, THREE.Quaternion>();

  const rootWorldQuat = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQuat);
  const rootWorldQuatInv = rootWorldQuat.clone().invert();

  glbScene.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone) return;
    const bone = obj as THREE.Bone;

    const fingerMatch = matchFingerBone(bone.name);
    if (fingerMatch) {
      fingerBones[fingerMatch.side][fingerMatch.finger].push(bone);
      fingerRestQuats.set(bone, bone.quaternion.clone());
      return;
    }

    const canonical = normalizeBoneName(bone.name);
    if (canonical && !bones[canonical]) {
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      const worldScale = new THREE.Vector3();
      bone.matrixWorld.decompose(worldPos, worldQuat, worldScale);

      const restRootQuat = rootWorldQuatInv.clone().multiply(worldQuat);
      bones[canonical] = {
        id: canonical,
        bone,
        restLocalQuat: bone.quaternion.clone(),
        restLocalPos: bone.position.clone(),
        restLocalScale: bone.scale.clone(),
        restRootQuat,
        restRootQuatInv: restRootQuat.clone().invert(),
        restWorldPos: worldPos,
        restWorldScale: worldScale,
      };
    }
  });

  const measurements = measureRigProportions(root, bones, bodyMeshes);

  // Count how many core UI-controllable bones were found
  const coreBoneIds: CanonicalBoneId[] = [
    'hips', 'spine', 'neck', 'head',
    'leftArm', 'leftForeArm', 'leftHand',
    'rightArm', 'rightForeArm', 'rightHand',
    'leftUpLeg', 'leftLeg', 'leftFoot',
    'rightUpLeg', 'rightLeg', 'rightFoot',
  ];
  const mappedBoneCount = coreBoneIds.filter((id) => Boolean(bones[id])).length;

  const rig: LoadedMannequinRig = {
    root,
    modelContainer,
    glbScene,
    normScale,
    baseOffsetY: offsetY,
    clayMaterial,
    bones,
    fingerBones,
    fingerRestQuats,
    morphMeshes,
    bodyMeshes,
    currentJoints: structuredClone(inst.joints || MANNEQUIN_BODY_PRESETS.neutro),
    currentRootY: 0,
    currentRootYaw: 0,
    measurements,
    expressionAnchor: null,
    mappedBoneCount,
    sourceLabel,
  };

  root.userData = {
    isGlbMannequinRoot: true,
    modelId: inst.id,
    rig,
  };

  return rig;
}

const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _tmpDeltaQuat = new THREE.Quaternion();
const _tmpLocalDelta = new THREE.Quaternion();

/**
 * Applies a character-space Euler delta [rx, ry, rz] to a canonical bone
 * while strictly preserving its rest pose orientation (zero distortion on any rig).
 */
function applyBoneDelta(data: RestBoneData | undefined, rx: number, ry: number, rz: number): void {
  if (!data) return;
  _tmpEuler.set(rx, ry, rz, 'XYZ');
  _tmpDeltaQuat.setFromEuler(_tmpEuler);
  // localDelta = restRootQuatInv * deltaQuat * restRootQuat
  _tmpLocalDelta.copy(data.restRootQuatInv).multiply(_tmpDeltaQuat).multiply(data.restRootQuat);
  data.bone.quaternion.copy(data.restLocalQuat).multiply(_tmpLocalDelta);
}

/**
 * Maps a single UI joint key (neck, spine, leftShoulder, leftElbow, etc.) to the corresponding
 * GLB bone(s), respecting anatomical angular limits via `clampMannequinJoint`.
 */
export function applySingleJointToGlbRig(
  rig: LoadedMannequinRig,
  jointKey: string,
  rawEuler: [number, number, number]
): [number, number, number] {
  const clamped = clampMannequinJoint(jointKey, rawEuler);
  rig.currentJoints[jointKey] = clamped;
  const [rx, ry, rz] = clamped;
  const b = rig.bones;

  switch (jointKey) {
    case 'spine': {
      const chain = [b.spine, b.spine1, b.spine2].filter(Boolean) as RestBoneData[];
      if (chain.length === 3) {
        applyBoneDelta(chain[0], rx * 0.35, ry * 0.35, rz * 0.35);
        applyBoneDelta(chain[1], rx * 0.35, ry * 0.35, rz * 0.35);
        applyBoneDelta(chain[2], rx * 0.30, ry * 0.30, rz * 0.30);
      } else if (chain.length === 2) {
        applyBoneDelta(chain[0], rx * 0.5, ry * 0.5, rz * 0.5);
        applyBoneDelta(chain[1], rx * 0.5, ry * 0.5, rz * 0.5);
      } else if (chain.length === 1) {
        applyBoneDelta(chain[0], rx, ry, rz);
      }
      break;
    }
    case 'neck': {
      if (b.neck && b.head) {
        applyBoneDelta(b.neck, rx * 0.45, ry * 0.45, rz * 0.45);
        applyBoneDelta(b.head, rx * 0.55, ry * 0.55, rz * 0.55);
      } else if (b.head) {
        applyBoneDelta(b.head, rx, ry, rz);
      } else if (b.neck) {
        applyBoneDelta(b.neck, rx, ry, rz);
      }
      break;
    }
    case 'leftShoulder': {
      if (b.leftShoulder) {
        applyBoneDelta(b.leftShoulder, rx * 0.14, ry * 0.14, Math.max(-0.15, Math.min(0.32, rz * 0.18)));
      }
      applyBoneDelta(b.leftArm, rx * 0.86, ry * 0.86, rz * 0.86);
      break;
    }
    case 'leftElbow':
      applyBoneDelta(b.leftForeArm, rx, ry, rz);
      break;
    case 'leftWrist':
      applyBoneDelta(b.leftHand, rx, ry, rz);
      break;
    case 'rightShoulder': {
      if (b.rightShoulder) {
        applyBoneDelta(b.rightShoulder, rx * 0.14, ry * 0.14, Math.max(-0.32, Math.min(0.15, rz * 0.18)));
      }
      applyBoneDelta(b.rightArm, rx * 0.86, ry * 0.86, rz * 0.86);
      break;
    }
    case 'rightElbow':
      applyBoneDelta(b.rightForeArm, rx, ry, rz);
      break;
    case 'rightWrist':
      applyBoneDelta(b.rightHand, rx, ry, rz);
      break;
    case 'leftHip':
      applyBoneDelta(b.leftUpLeg, rx, ry, rz);
      break;
    case 'leftKnee':
      applyBoneDelta(b.leftLeg, rx, ry, rz);
      break;
    case 'leftAnkle':
      applyBoneDelta(b.leftFoot, rx, ry, rz);
      break;
    case 'rightHip':
      applyBoneDelta(b.rightUpLeg, rx, ry, rz);
      break;
    case 'rightKnee':
      applyBoneDelta(b.rightLeg, rx, ry, rz);
      break;
    case 'rightAnkle':
      applyBoneDelta(b.rightFoot, rx, ry, rz);
      break;
    default:
      break;
  }

  return clamped;
}

/**
 * Applies a full joint map + optional root vertical bounce & yaw (for animations).
 */
export function applyPoseToGlbRig(
  rig: LoadedMannequinRig,
  joints: Record<string, [number, number, number]>,
  rootY = 0,
  rootYaw = 0
): void {
  const keys = Object.keys(MANNEQUIN_JOINT_META);
  for (const key of keys) {
    const rot = joints[key] ?? [0, 0, 0];
    applySingleJointToGlbRig(rig, key, rot);
  }
  rig.currentRootY = rootY;
  rig.currentRootYaw = rootYaw;
  rig.modelContainer.position.y = rig.baseOffsetY + rootY;
  rig.modelContainer.rotation.y = rootYaw;
}

/**
 * Applies subtle finger curl angles (0..90 deg) to mapped finger bones if present in the GLB.
 */
export function applyFingerCurlsToGlbRig(
  rig: LoadedMannequinRig,
  left?: MannequinFingerCurl,
  right?: MannequinFingerCurl
): void {
  const applySide = (side: 'left' | 'right', curls?: MannequinFingerCurl) => {
    const sideBones = rig.fingerBones[side];
    const fingerKeys: Array<keyof MannequinFingerCurl> = ['polegar', 'indicador', 'medio', 'anelar', 'minimo'];
    for (const fKey of fingerKeys) {
      const list = sideBones[fKey];
      if (!list.length) continue;
      const deg = curls ? curls[fKey] ?? 0 : 0;
      const rad = (Math.max(0, Math.min(90, deg)) * Math.PI) / 180;
      const perJoint = rad * 0.55;
      for (const bone of list) {
        const rest = rig.fingerRestQuats.get(bone);
        if (!rest) continue;
        _tmpEuler.set(perJoint, 0, 0, 'XYZ');
        _tmpDeltaQuat.setFromEuler(_tmpEuler);
        bone.quaternion.copy(rest).multiply(_tmpDeltaQuat);
      }
    }
  };
  applySide('left', left);
  applySide('right', right);
}

/**
 * Applies proportional body deformation cleanly via bone/container scales without rebuilding meshes.
 */
export function applyDeformToGlbRig(
  rig: LoadedMannequinRig,
  deformInput?: MannequinDeform | null
): void {
  const d = deformInput ? resolveMannequinDeform({ deform: deformInput }) : DEFAULT_MANNEQUIN_DEFORM;
  const b = rig.bones;

  // Reset all mapped bone scales to rest first
  for (const data of Object.values(b)) {
    if (data) {
      data.bone.scale.copy(data.restLocalScale);
    }
  }

  // Overall height scale on normalized container
  const heightScale = d.height;
  const torsoDepth = d.torsoDepth ?? 1;
  rig.modelContainer.scale.set(
    rig.normScale * (0.65 + 0.35 * d.torsoWidth),
    rig.normScale * heightScale,
    rig.normScale * (0.7 + 0.3 * d.torsoWidth) * (0.65 + 0.35 * torsoDepth)
  );
  rig.modelContainer.position.y = rig.baseOffsetY * heightScale + rig.currentRootY;

  // Bone-level proportion overrides (including optional individual per-limb scales)
  if (b.neck && typeof d.neckLength === 'number') {
    b.neck.bone.scale.set(
      b.neck.restLocalScale.x,
      b.neck.restLocalScale.y * d.neckLength,
      b.neck.restLocalScale.z
    );
  }
  if (b.head) {
    b.head.bone.scale.set(
      b.head.restLocalScale.x * d.headWidth,
      b.head.restLocalScale.y * d.headHeight,
      b.head.restLocalScale.z * (d.headWidth * 0.65 + d.headHeight * 0.35)
    );
  }
  if (b.spine2) {
    b.spine2.bone.scale.set(
      b.spine2.restLocalScale.x * (0.55 + 0.45 * d.shoulders),
      b.spine2.restLocalScale.y * (0.7 + 0.3 * d.torsoLength),
      b.spine2.restLocalScale.z * (0.75 + 0.25 * d.torsoWidth) * (0.6 + 0.4 * torsoDepth)
    );
  }
  if (b.spine) {
    b.spine.bone.scale.set(
      b.spine.restLocalScale.x * (0.65 + 0.35 * d.waist),
      b.spine.restLocalScale.y * (0.8 + 0.2 * d.torsoLength),
      b.spine.restLocalScale.z * (0.7 + 0.3 * d.waist)
    );
  }
  if (b.hips) {
    b.hips.bone.scale.set(
      b.hips.restLocalScale.x * (0.65 + 0.35 * d.hips),
      b.hips.restLocalScale.y,
      b.hips.restLocalScale.z * (0.75 + 0.25 * d.hips)
    );
  }

  const leftArmT = d.leftArmThickness ?? d.armsThickness;
  const leftArmL = d.leftArmLength ?? d.armsLength;
  const rightArmT = d.rightArmThickness ?? d.armsThickness;
  const rightArmL = d.rightArmLength ?? d.armsLength;
  if (b.leftArm) {
    b.leftArm.bone.scale.set(
      b.leftArm.restLocalScale.x * (0.7 + 0.3 * leftArmT),
      b.leftArm.restLocalScale.y * (0.75 + 0.25 * leftArmL),
      b.leftArm.restLocalScale.z * (0.7 + 0.3 * leftArmT)
    );
  }
  if (b.rightArm) {
    b.rightArm.bone.scale.set(
      b.rightArm.restLocalScale.x * (0.7 + 0.3 * rightArmT),
      b.rightArm.restLocalScale.y * (0.75 + 0.25 * rightArmL),
      b.rightArm.restLocalScale.z * (0.7 + 0.3 * rightArmT)
    );
  }
  if (b.leftForeArm && typeof d.leftForearmThickness === 'number') {
    const f = 0.65 + 0.35 * d.leftForearmThickness;
    b.leftForeArm.bone.scale.set(
      b.leftForeArm.restLocalScale.x * f,
      b.leftForeArm.restLocalScale.y,
      b.leftForeArm.restLocalScale.z * f
    );
  }
  if (b.rightForeArm && typeof d.rightForearmThickness === 'number') {
    const f = 0.65 + 0.35 * d.rightForearmThickness;
    b.rightForeArm.bone.scale.set(
      b.rightForeArm.restLocalScale.x * f,
      b.rightForeArm.restLocalScale.y,
      b.rightForeArm.restLocalScale.z * f
    );
  }
  const leftHandS = d.leftHandScale ?? d.handsScale;
  const rightHandS = d.rightHandScale ?? d.handsScale;
  if (b.leftHand && typeof leftHandS === 'number') {
    b.leftHand.bone.scale.copy(b.leftHand.restLocalScale).multiplyScalar(leftHandS);
  }
  if (b.rightHand && typeof rightHandS === 'number') {
    b.rightHand.bone.scale.copy(b.rightHand.restLocalScale).multiplyScalar(rightHandS);
  }

  const leftLegT = d.leftLegThickness ?? d.legsThickness;
  const leftLegL = d.leftLegLength ?? d.legsLength;
  const rightLegT = d.rightLegThickness ?? d.legsThickness;
  const rightLegL = d.rightLegLength ?? d.legsLength;
  if (b.leftUpLeg) {
    b.leftUpLeg.bone.scale.set(
      b.leftUpLeg.restLocalScale.x * (0.7 + 0.3 * leftLegT),
      b.leftUpLeg.restLocalScale.y * (0.75 + 0.25 * leftLegL),
      b.leftUpLeg.restLocalScale.z * (0.7 + 0.3 * leftLegT)
    );
  }
  if (b.rightUpLeg) {
    b.rightUpLeg.bone.scale.set(
      b.rightUpLeg.restLocalScale.x * (0.7 + 0.3 * rightLegT),
      b.rightUpLeg.restLocalScale.y * (0.75 + 0.25 * rightLegL),
      b.rightUpLeg.restLocalScale.z * (0.7 + 0.3 * rightLegT)
    );
  }
  if (b.leftLeg && typeof d.leftShinThickness === 'number') {
    const s = 0.65 + 0.35 * d.leftShinThickness;
    b.leftLeg.bone.scale.set(
      b.leftLeg.restLocalScale.x * s,
      b.leftLeg.restLocalScale.y,
      b.leftLeg.restLocalScale.z * s
    );
  }
  if (b.rightLeg && typeof d.rightShinThickness === 'number') {
    const s = 0.65 + 0.35 * d.rightShinThickness;
    b.rightLeg.bone.scale.set(
      b.rightLeg.restLocalScale.x * s,
      b.rightLeg.restLocalScale.y,
      b.rightLeg.restLocalScale.z * s
    );
  }
  const leftFootS = d.leftFootScale ?? d.feetScale;
  const rightFootS = d.rightFootScale ?? d.feetScale;
  if (b.leftFoot && typeof leftFootS === 'number') {
    b.leftFoot.bone.scale.copy(b.leftFoot.restLocalScale).multiplyScalar(leftFootS);
  }
  if (b.rightFoot && typeof rightFootS === 'number') {
    b.rightFoot.bone.scale.copy(b.rightFoot.restLocalScale).multiplyScalar(rightFootS);
  }
}

/**
 * Updates the matte anatomical clay color live without reloading the GLB.
 */
export function applyClayMaterialColor(rig: LoadedMannequinRig, hexColor: string): void {
  rig.clayMaterial.color.set(hexColor || '#DFD7C8');
}

/**
 * Returns the primary Three.js Bone corresponding to a UI jointKey (used to anchor the 3D rotation gizmo).
 */
export function getPrimaryBoneForJointKey(
  rig: LoadedMannequinRig,
  jointKey: string
): THREE.Bone | null {
  const b = rig.bones;
  switch (jointKey) {
    case 'neck':
      return b.neck?.bone ?? b.head?.bone ?? null;
    case 'spine':
      return b.spine1?.bone ?? b.spine2?.bone ?? b.spine?.bone ?? null;
    case 'leftShoulder':
      return b.leftArm?.bone ?? b.leftShoulder?.bone ?? null;
    case 'leftElbow':
      return b.leftForeArm?.bone ?? null;
    case 'leftWrist':
      return b.leftHand?.bone ?? null;
    case 'rightShoulder':
      return b.rightArm?.bone ?? b.rightShoulder?.bone ?? null;
    case 'rightElbow':
      return b.rightForeArm?.bone ?? null;
    case 'rightWrist':
      return b.rightHand?.bone ?? null;
    case 'leftHip':
      return b.leftUpLeg?.bone ?? null;
    case 'leftKnee':
      return b.leftLeg?.bone ?? null;
    case 'leftAnkle':
      return b.leftFoot?.bone ?? null;
    case 'rightHip':
      return b.rightUpLeg?.bone ?? null;
    case 'rightKnee':
      return b.rightLeg?.bone ?? null;
    case 'rightAnkle':
      return b.rightFoot?.bone ?? null;
    default:
      return null;
  }
}

/**
 * Given a world-space raycast hit point on the mannequin's SkinnedMesh,
 * resolves the nearest anatomical jointKey so clicking anywhere on any GLB selects the right joint.
 */
export function resolveNearestJointFromWorldPoint(
  rig: LoadedMannequinRig,
  worldPoint: THREE.Vector3
): { jointKey: string; partName: string } | null {
  rig.root.updateMatrixWorld(true);
  const candidates: Array<{ jointKey: string; bone: THREE.Bone }> = [];
  for (const jointKey of Object.keys(MANNEQUIN_JOINT_META)) {
    const bone = getPrimaryBoneForJointKey(rig, jointKey);
    if (bone) candidates.push({ jointKey, bone });
  }
  if (candidates.length === 0) return null;

  let bestKey = candidates[0].jointKey;
  let bestDistSq = Infinity;
  const boneWorldPos = new THREE.Vector3();

  for (const c of candidates) {
    c.bone.getWorldPosition(boneWorldPos);
    const distSq = boneWorldPos.distanceToSquared(worldPoint);
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestKey = c.jointKey;
    }
  }

  return {
    jointKey: bestKey,
    partName: MANNEQUIN_JOINT_META[bestKey]?.label || bestKey,
  };
}

/**
 * Creates a character-space aligned anchor group (in world meters: +X left, +Y up, +Z front)
 * parented directly to a real GLB bone so garments and facial features follow bone rotations cleanly.
 */
export function createBoneAlignedAnchor(
  rig: LoadedMannequinRig,
  boneId: CanonicalBoneId,
  name: string
): THREE.Group | null {
  const data = rig.bones[boneId];
  if (!data) return null;

  const anchor = new THREE.Group();
  anchor.name = name;
  // Counter-rotate bone's rest orientation so anchor axes align with character world space
  anchor.quaternion.copy(data.restRootQuatInv);
  // Counter-scale bone's world scale so 1 unit inside anchor == 1 world meter
  const sx = Math.abs(data.restWorldScale.x) > 1e-4 ? 1 / data.restWorldScale.x : 1 / rig.normScale;
  const sy = Math.abs(data.restWorldScale.y) > 1e-4 ? 1 / data.restWorldScale.y : 1 / rig.normScale;
  const sz = Math.abs(data.restWorldScale.z) > 1e-4 ? 1 / data.restWorldScale.z : 1 / rig.normScale;
  anchor.scale.set(sx, sy, sz);

  data.bone.add(anchor);
  return anchor;
}

/**
 * Generates clean reset poses:
 * - 'apose': Exact GLB rest pose (all deltas = [0, 0, 0])
 * - 'tpose': Horizontal arms raised cleanly from rest pose
 */
export function getRigResetPose(mode: 'apose' | 'tpose'): Record<string, [number, number, number]> {
  const zero: Record<string, [number, number, number]> = {};
  for (const key of Object.keys(MANNEQUIN_JOINT_META)) {
    zero[key] = [0, 0, 0];
  }
  if (mode === 'tpose') {
    zero.leftShoulder = [0, 0, 1.18];
    zero.rightShoulder = [0, 0, -1.18];
  }
  return zero;
}
