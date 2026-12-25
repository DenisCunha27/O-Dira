import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCustomization } from '../../../../core/contexts/CustomizationProvider';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeftRight,
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Compass,
  Copy,
  Crosshair,
  Download,
  Film,
  FlipHorizontal2,
  Grid2x2,
  Image as ImageIcon,
  Lightbulb,
  Maximize2,
  Move,
  Pause,
  PersonStanding,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Save,
  SkipBack,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import type {
  MannequinDeform,
  Scene3DData,
  Scene3DModelInstance,
} from '../../../../core/types/vault';
import {
  clampMannequinJoint,
  cloneScene3D,
  createMannequinInstance,
  HAND_FINGER_PRESETS,
  MANNEQUIN_BODY_PRESETS,
  MANNEQUIN_JOINT_META,
  mirrorPoseJoints,
} from '../../../../shared/utils/visualLogic';
import {
  applyDragDeformToZone,
  DEFAULT_MANNEQUIN_DEFORM,
  DEFORM_ZONE_LABELS,
  deformToLegacyMass,
  MANNEQUIN_DEFORM_PRESETS,
  resolveDeformZoneFromPart,
  resolveMannequinDeform,
  type DeformZoneId,
} from '../../../../shared/utils/mannequinDeform';
import {
  ANIMATION_PRESETS_3D,
  bakeProceduralPresetToKeyframes,
  evaluateKeyframes3D,
  sampleProceduralClip3D,
  type AnimationEasing3D,
  type AnimationKeyframe3D,
  type AnimationPreset3DId,
  type SampledPose3D,
} from '../../../../shared/utils/visual3dAnimation';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { AccessibleTooltip, CollapsibleInspectorPanel } from '../../../../shared/ui';
import { downloadImageAsWebp } from '../../../../shared/utils/mediaConvert';
import { MobileCompactToggleButton } from '../../shared/MobileCompactToggleButton';
import { pickSupportedWebmMimeType } from '../../shared/visualModuleHelpers';
import {
  DEFAULT_MANNEQUIN_GLB_URL,
  applyClayMaterialColor,
  applyDeformToGlbRig,
  applyFingerCurlsToGlbRig,
  applyPoseToGlbRig,
  applySingleJointToGlbRig,
  disposeSharedGltfLoader,
  getPrimaryBoneForJointKey,
  getRigResetPose,
  loadGlbMannequin,
  resolveNearestJointFromWorldPoint,
  type LoadedMannequinRig,
} from './mannequinGlbRig';
import {
  applyExpressionToGlbRig,
  MANNEQUIN_EXPRESSION_PRESETS,
} from './mannequinExpressions';

interface Visual3DViewProps {
  sceneData: Scene3DData;
  onUpdateScene: (next: Scene3DData) => void;
  onSaveToGallery: (payload: {
    name: string;
    blob: Blob;
    mimeType: string;
    width: number;
    height: number;
    scene3dData: Scene3DData;
  }) => Promise<void>;
  onNotify: (msg: string) => void;
}

type StudioMode = 'pose' | 'deformar' | 'animacao';
type InspectorTab = 'pose' | 'massa' | 'luz' | 'animacao';
type TechnicalExportKind = 'png' | 'openpose' | 'depth' | 'normal' | 'canny';

interface SavedCameraSlot {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

const CAMERA_PRESETS: Array<{
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}> = [
  { id: 'americano', label: 'Americano', position: [0.35, 1.24, 2.75], target: [0, 1.12, 0], fov: 38 },
  { id: 'closeup', label: 'Close-up', position: [0.16, 1.64, 1.08], target: [0, 1.58, 0], fov: 32 },
  { id: 'contraplongee', label: 'Heroico', position: [0.82, 0.44, 2.55], target: [0, 1.24, 0], fov: 50 },
  { id: 'frontal', label: 'Frontal', position: [0, 1.04, 3.35], target: [0, 0.96, 0], fov: 36 },
  { id: 'perfil34', label: 'Perfil 3/4', position: [2.15, 1.56, 2.45], target: [0, 0.98, 0], fov: 40 },
];

const JOINT_SECTIONS: Array<{
  title: string;
  joints: Array<{ key: string; short: string }>;
}> = [
  {
    title: 'Eixo Central',
    joints: [
      { key: 'neck', short: 'Pescoço' },
      { key: 'spine', short: 'Tronco' },
    ],
  },
  {
    title: 'Braço Esq.',
    joints: [
      { key: 'leftShoulder', short: 'Ombro E' },
      { key: 'leftElbow', short: 'Cotov. E' },
      { key: 'leftWrist', short: 'Pulso E' },
    ],
  },
  {
    title: 'Braço Dir.',
    joints: [
      { key: 'rightShoulder', short: 'Ombro D' },
      { key: 'rightElbow', short: 'Cotov. D' },
      { key: 'rightWrist', short: 'Pulso D' },
    ],
  },
  {
    title: 'Perna Esq.',
    joints: [
      { key: 'leftHip', short: 'Quadril E' },
      { key: 'leftKnee', short: 'Joelho E' },
      { key: 'leftAnkle', short: 'Tornoz. E' },
    ],
  },
  {
    title: 'Perna Dir.',
    joints: [
      { key: 'rightHip', short: 'Quadril D' },
      { key: 'rightKnee', short: 'Joelho D' },
      { key: 'rightAnkle', short: 'Tornoz. D' },
    ],
  },
];

const EASING_OPTIONS: Array<{ id: AnimationEasing3D; label: string; path: string }> = [
  { id: 'linear', label: 'Linear', path: 'M2 14 L14 2' },
  { id: 'easeInOut', label: 'Suave', path: 'M2 14 C7 14, 9 2, 14 2' },
  { id: 'easeOut', label: 'Saída', path: 'M2 14 C3 4, 8 2, 14 2' },
  { id: 'bounce', label: 'Quique', path: 'M2 14 Q6 1 9 8 Q11 2 14 2' },
];

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2] as const;

/** Convert Kelvin color temperature (2700K–9500K) to sRGB hex string */
function kelvinToHex(kelvin: number): string {
  const temp = Math.max(2700, Math.min(9500, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

function withComputedNormals<T extends THREE.BufferGeometry>(geo: T): T {
  geo.computeVertexNormals();
  return geo;
}

function radToDeg(rad: number): number {
  return Math.round((rad * 180) / Math.PI);
}

/** Build 3-axis color-coded X/Y/Z interactive rotation gizmo rings centered on active joint */
function createJointGizmo(): THREE.Group {
  const group = new THREE.Group();
  group.visible = false;
  group.renderOrder = 999;

  const makeRing = (axis: 'x' | 'y' | 'z', color: string, rot: [number, number, number]) => {
    const geo = withComputedNormals(new THREE.TorusGeometry(0.145, 0.008, 8, 28));
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.set(rot[0], rot[1], rot[2]);
    ring.renderOrder = 1000;
    ring.userData = { isGizmoRing: true, gizmoAxis: axis };
    return ring;
  };

  group.add(makeRing('x', '#EF4444', [0, Math.PI / 2, 0]));
  group.add(makeRing('y', '#22C55E', [Math.PI / 2, 0, 0]));
  group.add(makeRing('z', '#3B82F6', [0, 0, 0]));

  const centerDot = new THREE.Mesh(
    withComputedNormals(new THREE.SphereGeometry(0.02, 12, 10)),
    new THREE.MeshBasicMaterial({
      color: '#FBBF24',
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
    })
  );
  centerDot.renderOrder = 1001;
  group.add(centerDot);

  return group;
}

/** Visual reference indicator showing exactly where the Key Light comes from in 3D space */
function createLightSourceIndicator(): {
  group: THREE.Group;
  update: (azimuthDeg: number, elevationDeg: number, kelvin: number, intensity: number) => void;
} {
  const group = new THREE.Group();
  group.name = 'KeyLightReferenceIndicator';

  const bulbGroup = new THREE.Group();
  group.add(bulbGroup);

  const coreMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });
  const coreBulb = new THREE.Mesh(withComputedNormals(new THREE.SphereGeometry(0.055, 16, 14)), coreMat);
  bulbGroup.add(coreBulb);

  const glowMat = new THREE.MeshBasicMaterial({
    color: '#FDE68A',
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const glowSphere = new THREE.Mesh(withComputedNormals(new THREE.SphereGeometry(0.095, 16, 14)), glowMat);
  bulbGroup.add(glowSphere);

  const haloMat = new THREE.MeshBasicMaterial({
    color: '#FEF3C7',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const haloRing = new THREE.Mesh(withComputedNormals(new THREE.TorusGeometry(0.09, 0.005, 8, 28)), haloMat);
  bulbGroup.add(haloRing);

  // Small directional cone pointing from bulb toward target
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#FDE68A',
    transparent: true,
    opacity: 0.85,
  });
  const arrowCone = new THREE.Mesh(withComputedNormals(new THREE.ConeGeometry(0.028, 0.085, 12)), coneMat);
  group.add(arrowCone);

  // Ray line from light source to torso center (0, 1.12, 0)
  const rayPositions = new Float32Array([0, 2, 2, 0, 1.12, 0]);
  const rayGeo = new THREE.BufferGeometry();
  rayGeo.setAttribute('position', new THREE.BufferAttribute(rayPositions, 3));
  const rayMat = new THREE.LineBasicMaterial({
    color: '#FDE68A',
    transparent: true,
    opacity: 0.55,
  });
  const rayLine = new THREE.Line(rayGeo, rayMat);
  group.add(rayLine);

  const target = new THREE.Vector3(0, 1.12, 0);
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const update = (azimuthDeg: number, elevationDeg: number, kelvin: number, intensity: number) => {
    const az = (azimuthDeg * Math.PI) / 180;
    const el = (elevationDeg * Math.PI) / 180;
    const radius = 1.42;
    pos.set(
      radius * Math.cos(el) * Math.sin(az),
      Math.max(0.32, Math.min(2.02, target.y + radius * Math.sin(el) - 0.14)),
      radius * Math.cos(el) * Math.cos(az)
    );

    bulbGroup.position.copy(pos);
    bulbGroup.lookAt(target);
    const scaleBoost = 0.85 + Math.min(1.4, intensity * 0.25);
    glowSphere.scale.setScalar(scaleBoost);

    dir.subVectors(target, pos).normalize();
    arrowCone.position.copy(pos).addScaledVector(dir, 0.24);
    arrowCone.quaternion.setFromUnitVectors(up, dir);

    const rayAttr = rayGeo.getAttribute('position') as THREE.BufferAttribute;
    rayAttr.setXYZ(0, pos.x, pos.y, pos.z);
    const endPt = pos.clone().lerp(target, 0.62);
    rayAttr.setXYZ(1, endPt.x, endPt.y, endPt.z);
    rayAttr.needsUpdate = true;

    const col = new THREE.Color(kelvinToHex(kelvin));
    coreMat.color.copy(col);
    glowMat.color.copy(col);
    haloMat.color.copy(col);
    coneMat.color.copy(col);
    rayMat.color.copy(col);
  };

  return { group, update };
}

function disposeThreeObject(root: THREE.Object3D, protectedTextures?: Set<THREE.Texture>) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        const maps = [
          std.map,
          std.bumpMap,
          std.normalMap,
          std.roughnessMap,
          std.metalnessMap,
          std.alphaMap,
          std.emissiveMap,
        ];
        for (const tex of maps) {
          if (tex && !protectedTextures?.has(tex)) {
            tex.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

export function Visual3DView({
  sceneData,
  onUpdateScene,
  onSaveToGallery,
  onNotify,
}: Visual3DViewProps) {
  // Single hero mannequin only (multi-mannequin feature removed as requested)
  const mannequinModels = useMemo(
    () =>
      sceneData.models
        .filter((m) => m.kind === 'mannequin' && (m.usdzPreset as string | undefined) !== 'puppet_hand')
        .slice(0, 1),
    [sceneData.models]
  );
  const heroModel = mannequinModels[0] || null;

  const [studioMode, setStudioMode] = useState<StudioMode>('pose');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('pose');
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [directPoseActive, setDirectPoseActive] = useState(true);
  const [gizmoVisible, setGizmoVisible] = useState(true);
  const [showLightRef, setShowLightRef] = useState(true);
  const [kinematicsMode, setKinematicsMode] = useState<'fk' | 'ik'>('fk');
  const [cameraFov, setCameraFov] = useState(() =>
    Math.max(24, Math.min(85, sceneData.cameraFov ?? 40))
  );
  const [savedCameras, setSavedCameras] = useState<SavedCameraSlot[]>([]);
  const [refPlaneUrl, setRefPlaneUrl] = useState<string | null>(null);
  const [refPlaneOpacity, setRefPlaneOpacity] = useState(0.85);
  const [exportKind, setExportKind] = useState<TechnicalExportKind>('png');
  const [customGlbUrl, setCustomGlbUrl] = useState<string | null>(null);
  const [customGlbName, setCustomGlbName] = useState<string>('mannequin.glb');
  const [glbLoading, setGlbLoading] = useState<boolean>(false);
  const [glbLoadError, setGlbLoadError] = useState<string | null>(null);
  const [mappedBoneCount, setMappedBoneCount] = useState<number>(0);

  // Dedicated 3D Animation Studio State
  const [activeClipPreset, setActiveClipPreset] = useState<AnimationPreset3DId | null>(null);
  const [animKeyframes, setAnimKeyframes] = useState<AnimationKeyframe3D[]>(() =>
    bakeProceduralPresetToKeyframes('idle', 5)
  );
  const [selectedKfId, setSelectedKfId] = useState<string | null>(null);
  const custom = useCustomization();
  const threeDQuality = custom?.settings.visual?.threeDQuality || 'equilibrado';
  const threeDShadows = custom?.settings.visual?.threeDShadows !== false;
  const shadowFloorRef = useRef<THREE.Mesh | null>(null);
  const isSoftwareRef = useRef(false);

  const [animPlaying, setAnimPlaying] = useState(false);
  const [animLoop, setAnimLoop] = useState(true);
  const [animPingPong, setAnimPingPong] = useState(false);
  const [animSpeed, setAnimSpeed] = useState<number>(1);
  const [animDuration, setAnimDuration] = useState<number>(2.4);
  const [animTime, setAnimTime] = useState<number>(0);
  const [animRecording, setAnimRecording] = useState(false);
  const [currentRootY, setCurrentRootY] = useState<number>(0);
  const [currentRootYaw, setCurrentRootYaw] = useState<number>(0);

  const [activeJointKey, setActiveJointKey] = useState<string | null>(null);
  const [hoveredJoint, setHoveredJoint] = useState<{ key: string; label: string } | null>(null);
  const [isDraggingJoint, setIsDraggingJoint] = useState(false);
  const [activeDeformZone, setActiveDeformZone] = useState<DeformZoneId>('torso');
  const [isDraggingDeform, setIsDraggingDeform] = useState(false);
  const dragJointRef = useRef<{
    jointKey: string;
    modelId: string;
    startX: number;
    startY: number;
    startRot: [number, number, number];
    currentRot: [number, number, number];
    gizmoAxis?: 'x' | 'y' | 'z';
    parentKey?: string;
    parentStartRot?: [number, number, number];
    parentCurrentRot?: [number, number, number];
  } | null>(null);
  const dragDeformRef = useRef<{
    modelId: string;
    zone: DeformZoneId;
    startX: number;
    startY: number;
    startDeform: MannequinDeform;
    currentDeform: MannequinDeform;
  } | null>(null);
  const deformFlushRafRef = useRef<number | null>(null);

  const mountRef = useRef<HTMLDivElement>(null);
  const refPlaneFileRef = useRef<HTMLInputElement>(null);
  const glbFileInputRef = useRef<HTMLInputElement>(null);
  const timelineTrackRef = useRef<HTMLDivElement>(null);
  const draggingKfIdRef = useRef<string | null>(null);
  const scrubbingTrackRef = useRef(false);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const gizmoGroupRef = useRef<THREE.Group | null>(null);
  const lightRefApiRef = useRef<{
    group: THREE.Group;
    update: (az: number, el: number, kelvin: number, intensity: number) => void;
  } | null>(null);
  const refPlaneMeshRef = useRef<THREE.Mesh | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const renderRequestedRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const modelEntriesRef = useRef<
    Map<string, { obj: THREE.Object3D; rig: LoadedMannequinRig; sig: string; deform: MannequinDeform }>
  >(new Map());
  const glbRigRef = useRef<LoadedMannequinRig | null>(null);
  const expressionSigRef = useRef<string>('');
  const jointPivotMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const hoveredJointRef = useRef<{ key: string; label: string } | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const pointerNdcRef = useRef<THREE.Vector2>(new THREE.Vector2());
  const tmpVecA = useRef<THREE.Vector3>(new THREE.Vector3());
  const tmpQuat = useRef<THREE.Quaternion>(new THREE.Quaternion());
  const prevCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const prevCamTargetRef = useRef<THREE.Vector3>(new THREE.Vector3());

  const sceneDataRef = useRef(sceneData);
  const onUpdateSceneRef = useRef(onUpdateScene);
  const activeJointKeyRef = useRef(activeJointKey);
  const heroModelIdRef = useRef(heroModel?.id || '');
  const gizmoVisibleRef = useRef(gizmoVisible);
  const studioModeRef = useRef(studioMode);
  const animTimeRef = useRef(animTime);
  const animDirRef = useRef<1 | -1>(1);
  const refPlaneOpacityRef = useRef(refPlaneOpacity);
  refPlaneOpacityRef.current = refPlaneOpacity;
  const webmTimerRef = useRef<number | null>(null);
  const webmStreamRef = useRef<MediaStream | null>(null);
  const hasHeroModel = Boolean(heroModel);

  useEffect(() => {
    sceneDataRef.current = sceneData;
  }, [sceneData]);
  useEffect(() => {
    onUpdateSceneRef.current = onUpdateScene;
  }, [onUpdateScene]);
  useEffect(() => {
    activeJointKeyRef.current = activeJointKey;
  }, [activeJointKey]);
  useEffect(() => {
    heroModelIdRef.current = heroModel?.id || '';
  }, [heroModel?.id]);
  useEffect(() => {
    gizmoVisibleRef.current = gizmoVisible;
  }, [gizmoVisible]);
  useEffect(() => {
    studioModeRef.current = studioMode;
  }, [studioMode]);
  useEffect(() => {
    animTimeRef.current = animTime;
  }, [animTime]);

  // Ensure strictly 1 hero mannequin in sceneData
  useEffect(() => {
    const needsNormalize =
      sceneData.models.length !== 1 ||
      sceneData.models[0]?.kind !== 'mannequin' ||
      (sceneData.models[0]?.usdzPreset as string | undefined) === 'puppet_hand';
    if (needsNormalize) {
      const nextModels =
        mannequinModels.length > 0
          ? [mannequinModels[0]]
          : [createMannequinInstance('Manequim', 'procedural')];
      onUpdateSceneRef.current({
        ...sceneData,
        models: nextModels,
        updatedAt: new Date().toISOString(),
      });
    }
  }, [sceneData, mannequinModels]);

  useEffect(() => {
    if (typeof sceneData.cameraFov === 'number') {
      setCameraFov(Math.max(24, Math.min(85, sceneData.cameraFov)));
    }
  }, [sceneData.cameraFov]);

  const requestRender = useCallback(() => {
    if (renderRequestedRef.current) return;
    renderRequestedRef.current = true;
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      renderRequestedRef.current = false;
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!renderer || !scene || !camera) return;

      let needsNextFrame = false;
      if (controls && controls.enableDamping) {
        prevCamPosRef.current.copy(camera.position);
        prevCamTargetRef.current.copy(controls.target);
        controls.update();
        if (
          prevCamPosRef.current.distanceToSquared(camera.position) > 1e-7 ||
          prevCamTargetRef.current.distanceToSquared(controls.target) > 1e-7
        ) {
          needsNextFrame = true;
        }
      }

      renderer.render(scene, camera);
      if (needsNextFrame) {
        requestRender();
      }
    });
  }, []);

  const animPlayingRef = useRef(animPlaying);
  useEffect(() => {
    animPlayingRef.current = animPlaying;
  }, [animPlaying]);

  const syncGizmoToActiveJoint = useCallback(() => {
    const gizmo = gizmoGroupRef.current;
    const grp = modelGroupRef.current;
    const jKey = activeJointKeyRef.current;
    const mId = heroModelIdRef.current;
    if (!gizmo || !grp) return;
    if (!gizmoVisibleRef.current || animPlayingRef.current || studioModeRef.current === 'deformar' || !jKey || !mId) {
      gizmo.visible = false;
      return;
    }
    grp.updateMatrixWorld(true);
    const targetObj = jointPivotMapRef.current.get(`${mId}:${jKey}`) ?? null;
    if (targetObj) {
      targetObj.getWorldPosition(tmpVecA.current);
      targetObj.getWorldQuaternion(tmpQuat.current);
      gizmo.position.copy(tmpVecA.current);
      gizmo.quaternion.copy(tmpQuat.current);
      gizmo.visible = true;
    } else {
      gizmo.visible = false;
    }
  }, []);

  const indexJointPivotsFromRig = useCallback((modelId: string, rig: LoadedMannequinRig) => {
    Array.from(jointPivotMapRef.current.keys()).forEach((k) => {
      if (k.startsWith(`${modelId}:`)) jointPivotMapRef.current.delete(k);
    });
    for (const jointKey of Object.keys(MANNEQUIN_JOINT_META)) {
      const bone = getPrimaryBoneForJointKey(rig, jointKey);
      if (bone) {
        jointPivotMapRef.current.set(`${modelId}:${jointKey}`, bone);
      }
    }
  }, []);

  /** Apply a SampledPose3D directly to GLB skeleton bones (60fps, zero React re-renders, zero mesh rebuilds) */
  const applySampledPoseDirect = useCallback(
    (pose: SampledPose3D) => {
      const rig = glbRigRef.current;
      if (!rig) return;

      if (pose.deform) {
        applyDeformToGlbRig(rig, pose.deform);
      }
      applyPoseToGlbRig(rig, pose.joints, pose.rootY, pose.rootYaw);
      syncGizmoToActiveJoint();
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    },
    [syncGizmoToActiveJoint]
  );

  const effectiveDuration = useMemo(() => {
    if (activeClipPreset) {
      return ANIMATION_PRESETS_3D.find((p) => p.id === activeClipPreset)?.duration ?? 1.6;
    }
    const maxKfTime = animKeyframes.reduce((acc, kf) => Math.max(acc, kf.time), 0);
    return Math.max(0.6, animDuration, maxKfTime);
  }, [activeClipPreset, animDuration, animKeyframes]);

  const sampleAtTime = useCallback(
    (timeSec: number): SampledPose3D | null => {
      if (activeClipPreset) {
        const meta = ANIMATION_PRESETS_3D.find((p) => p.id === activeClipPreset);
        const dur = meta?.duration || 1.6;
        const phase = ((timeSec / dur) % 1 + 1) % 1;
        return sampleProceduralClip3D(activeClipPreset, phase);
      }
      const curHero = sceneDataRef.current.models[0];
      return evaluateKeyframes3D(animKeyframes, timeSec, curHero ? resolveMannequinDeform(curHero) : undefined);
    },
    [activeClipPreset, animKeyframes]
  );

  const updateModel = useCallback(
    (id: string, updater: (m: Scene3DModelInstance) => Scene3DModelInstance) => {
      const cur = sceneDataRef.current;
      onUpdateSceneRef.current({
        ...cur,
        models: cur.models.map((m) => (m.id === id ? updater(m) : m)),
        updatedAt: new Date().toISOString(),
      });
    },
    []
  );

  // Smooth 60fps Animation Playback Loop (drives both procedural clips & keyframe tracks + rootY + rootYaw + deform)
  useEffect(() => {
    if (!animPlaying || !hasHeroModel) return;
    if (!activeClipPreset && animKeyframes.length < 2) {
      setAnimPlaying(false);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let curr = animTimeRef.current;
    let lastPose: SampledPose3D | null = null;
    const dur = effectiveDuration;

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - lastTs) / 1000) * animSpeed;
      lastTs = now;

      curr += dt * animDirRef.current;
      if (curr >= dur) {
        if (animPingPong) {
          curr = dur;
          animDirRef.current = -1;
        } else if (animLoop) {
          curr = curr % dur;
        } else {
          curr = dur;
          const endPose = sampleAtTime(curr);
          if (endPose) {
            lastPose = endPose;
            applySampledPoseDirect(endPose);
          }
          animTimeRef.current = curr;
          setAnimTime(curr);
          setAnimPlaying(false);
          return;
        }
      } else if (curr <= 0 && animDirRef.current === -1) {
        curr = 0;
        animDirRef.current = 1;
        if (!animLoop) {
          const startPose = sampleAtTime(0);
          if (startPose) {
            lastPose = startPose;
            applySampledPoseDirect(startPose);
          }
          animTimeRef.current = 0;
          setAnimTime(0);
          setAnimPlaying(false);
          return;
        }
      }

      animTimeRef.current = curr;
      setAnimTime(curr);
      const pose = sampleAtTime(curr);
      if (pose) {
        lastPose = pose;
        applySampledPoseDirect(pose);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (lastPose && heroModelIdRef.current) {
        setCurrentRootY(lastPose.rootY);
        setCurrentRootYaw(lastPose.rootYaw);
        const targetId = heroModelIdRef.current;
        const finalJoints = lastPose.joints;
        const finalDeform = lastPose.deform;
        updateModel(targetId, (m) => ({
          ...m,
          joints: { ...(m.joints || {}), ...finalJoints },
          ...(finalDeform ? { deform: finalDeform, mass: deformToLegacyMass(finalDeform) } : {}),
        }));
      }
    };
  }, [
    animPlaying,
    activeClipPreset,
    animKeyframes,
    animLoop,
    animPingPong,
    animSpeed,
    effectiveDuration,
    hasHeroModel,
    sampleAtTime,
    applySampledPoseDirect,
    updateModel,
  ]);

  // Initialize Three.js WebGL stage once with software-renderer & headless safety
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let isSoftware = false;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (probeGl) {
        const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
        const param = dbg ? dbg.UNMASKED_RENDERER_WEBGL : probeGl.RENDERER;
        const glStr = String(probeGl.getParameter(param) || '');
        isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(glStr);
        probeGl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      isSoftware = true;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftware,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL indisponível neste dispositivo.');
      return;
    }

    const basePixelRatio = isSoftware
      ? 1
      : threeDQuality === 'performance'
        ? 1
        : threeDQuality === 'alta'
          ? Math.min(window.devicePixelRatio || 1, 2)
          : Math.min(window.devicePixelRatio || 1, 1.5);
    isSoftwareRef.current = isSoftware;
    renderer.setPixelRatio(basePixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = threeDShadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 480);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    const initBg = new THREE.Color(sceneData.bgColor || '#10141C');
    scene.background = initBg;
    scene.fog = new THREE.FogExp2(initBg, 0.048);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    scene.environment = envTex;

    const initFov = Math.max(24, Math.min(85, sceneData.cameraFov ?? 40));
    const camera = new THREE.PerspectiveCamera(
      initFov,
      (container.clientWidth || 640) / Math.max(1, container.clientHeight || 480),
      0.1,
      100
    );
    camera.position.set(...sceneData.cameraPosition);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.target.set(...sceneData.cameraTarget);
    controls.update();

    const handleControlsChange = () => requestRender();
    controls.addEventListener('change', handleControlsChange);
    controlsRef.current = controls;

    // Subtle studio floor shadow plane for grounded contact & crisp mannequin shadows
    const shadowFloorGeo = new THREE.PlaneGeometry(10, 10);
    const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.34 });
    const shadowFloor = new THREE.Mesh(shadowFloorGeo, shadowFloorMat);
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.y = 0.001;
    shadowFloor.receiveShadow = true;
    shadowFloor.visible = threeDShadows;
    shadowFloorRef.current = shadowFloor;
    scene.add(shadowFloor);

    // 3-Point Studio Lighting Rig
    const hemi = new THREE.HemisphereLight('#DCEBFF', '#1A1F2B', 0.46);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(
      kelvinToHex(sceneData.keyLightTemp ?? 5500),
      sceneData.lightIntensity || 1.55
    );
    dirLight.castShadow = threeDShadows;
    const shadowRes = threeDQuality === 'performance' ? 1024 : 2048;
    dirLight.shadow.mapSize.set(shadowRes, shadowRes);
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 14;
    dirLight.shadow.camera.left = -1.6;
    dirLight.shadow.camera.right = 1.6;
    dirLight.shadow.camera.top = 2.2;
    dirLight.shadow.camera.bottom = -0.35;
    dirLight.shadow.bias = -0.0003;
    dirLight.shadow.normalBias = 0.015;
    dirLight.shadow.radius = 2.0;
    dirLight.target.position.set(0, 0.92, 0);
    scene.add(dirLight.target);
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    const fillLight = new THREE.DirectionalLight(
      kelvinToHex(sceneData.fillLightTemp ?? 6500),
      sceneData.fillLightIntensity ?? 0.55
    );
    fillLight.position.set(-3.4, 2.2, 3.0);
    scene.add(fillLight);
    fillLightRef.current = fillLight;

    const rimLight = new THREE.DirectionalLight(
      kelvinToHex(sceneData.rimLightTemp ?? 8000),
      sceneData.rimLightIntensity ?? 0.72
    );
    rimLight.position.set(-3.8, 3.2, -4.2);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    // Visual Key Light Source Indicator
    const lightRefApi = createLightSourceIndicator();
    scene.add(lightRefApi.group);
    lightRefApiRef.current = lightRefApi;

    const modelsGroup = new THREE.Group();
    scene.add(modelsGroup);
    modelGroupRef.current = modelsGroup;

    // 3-Axis Color-Coded Joint Rotation Gizmo
    const gizmoGroup = createJointGizmo();
    scene.add(gizmoGroup);
    gizmoGroupRef.current = gizmoGroup;

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Contexto 3D interrompido temporariamente.');
    };
    const onContextRestored = () => {
      setWebglError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    requestRender();

    const disposeAll = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (deformFlushRafRef.current !== null) {
        cancelAnimationFrame(deformFlushRafRef.current);
        deformFlushRafRef.current = null;
      }
      if (webmTimerRef.current !== null) {
        window.clearTimeout(webmTimerRef.current);
        webmTimerRef.current = null;
      }
      if (webmStreamRef.current) {
        webmStreamRef.current.getTracks().forEach((t) => t.stop());
        webmStreamRef.current = null;
      }
      renderRequestedRef.current = false;
      ro.disconnect();
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      disposeThreeObject(scene);
      modelEntriesRef.current.clear();
      jointPivotMapRef.current.clear();
      glbRigRef.current = null;
      expressionSigRef.current = '';
      disposeSharedGltfLoader();

      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };

    if (import.meta.hot) {
      import.meta.hot.dispose(disposeAll);
    }

    return () => {
      disposeAll();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      modelGroupRef.current = null;
      gizmoGroupRef.current = null;
      lightRefApiRef.current = null;
      refPlaneMeshRef.current = null;
      dirLightRef.current = null;
      fillLightRef.current = null;
      rimLightRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Revoke local custom GLB object URL on change/unmount
  useEffect(() => {
    return () => {
      if (customGlbUrl) {
        URL.revokeObjectURL(customGlbUrl);
      }
    };
  }, [customGlbUrl]);

  // Load real rigged GLB mannequin asynchronously (default public/models/mannequin.glb or local user .glb)
  const heroModelId = heroModel?.id ?? '';
  useEffect(() => {
    const grp = modelGroupRef.current;
    const inst = sceneDataRef.current.models.find((m) => m.id === heroModelId) || sceneDataRef.current.models[0];
    if (!grp || !inst) return;

    let cancelled = false;
    const targetUrl = customGlbUrl || DEFAULT_MANNEQUIN_GLB_URL;
    const targetLabel = customGlbUrl ? customGlbName : 'mannequin.glb';

    setGlbLoading(true);
    setGlbLoadError(null);

    loadGlbMannequin(targetUrl, inst, targetLabel)
      .then((rig) => {
        if (cancelled) {
          disposeThreeObject(rig.root);
          return;
        }

        // Remove any previously mounted mannequin
        modelEntriesRef.current.forEach((entry) => {
          grp.remove(entry.obj);
          disposeThreeObject(entry.obj);
        });
        modelEntriesRef.current.clear();
        jointPivotMapRef.current.clear();

        const liveInst =
          sceneDataRef.current.models.find((m) => m.id === inst.id) || inst;
        rig.root.position.set(...liveInst.position);
        rig.root.rotation.set(...liveInst.rotation);
        rig.root.scale.set(...liveInst.scale);
        grp.add(rig.root);

        glbRigRef.current = rig;
        indexJointPivotsFromRig(liveInst.id, rig);

        applyClayMaterialColor(rig, liveInst.color || '#DFD7C8');
        applyDeformToGlbRig(rig, resolveMannequinDeform(liveInst));
        applyPoseToGlbRig(
          rig,
          liveInst.joints || MANNEQUIN_BODY_PRESETS.neutro,
          currentRootY,
          currentRootYaw
        );
        applyFingerCurlsToGlbRig(rig, liveInst.leftFingers, liveInst.rightFingers);

        applyExpressionToGlbRig(
          rig,
          liveInst.expression ?? 'neutro',
          liveInst.showFacePoints !== false
        );
        expressionSigRef.current = JSON.stringify({
          expr: liveInst.expression ?? 'neutro',
          show: liveInst.showFacePoints !== false,
        });

        modelEntriesRef.current.set(liveInst.id, {
          obj: rig.root,
          rig,
          sig: targetUrl,
          deform: resolveMannequinDeform(liveInst),
        });
        setMappedBoneCount(rig.mappedBoneCount);
        setGlbLoading(false);
        syncGizmoToActiveJoint();
        requestRender();
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('[Studio 3D] Erro ao carregar GLB:', err);
        setGlbLoading(false);
        setGlbLoadError('Não foi possível carregar o modelo .glb.');
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroModelId, customGlbUrl, indexJointPivotsFromRig, syncGizmoToActiveJoint, requestRender]);

  // Sync Scene Lighting, Light Source Reference Orb, Background, Hero Mannequin Rig, and Gizmo
  useEffect(() => {
    const scene = sceneRef.current;
    const grp = modelGroupRef.current;
    const keyLight = dirLightRef.current;
    const fillLight = fillLightRef.current;
    const rimLight = rimLightRef.current;
    if (!scene || !grp || !keyLight) return;

    const nextBg = new THREE.Color(sceneData.bgColor || '#10141C');
    scene.background = nextBg;
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(nextBg);
    }

    const renderer = rendererRef.current;
    if (renderer) {
      const targetDpr = isSoftwareRef.current
        ? 1
        : threeDQuality === 'performance'
          ? 1
          : threeDQuality === 'alta'
            ? Math.min(window.devicePixelRatio || 1, 2)
            : Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.setPixelRatio(targetDpr);
      renderer.shadowMap.enabled = threeDShadows;
      renderer.shadowMap.needsUpdate = true;
    }
    if (shadowFloorRef.current) {
      shadowFloorRef.current.visible = threeDShadows;
    }
    keyLight.castShadow = threeDShadows;
    const shadowRes = threeDQuality === 'performance' ? 1024 : 2048;
    if (keyLight.shadow.mapSize.x !== shadowRes) {
      keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      if (keyLight.shadow.map) {
        keyLight.shadow.map.dispose();
        keyLight.shadow.map = null;
      }
    }

    const az = (sceneData.lightAzimuth * Math.PI) / 180;
    const el = (sceneData.lightElevation * Math.PI) / 180;
    const r = 6;
    keyLight.position.set(
      r * Math.cos(el) * Math.sin(az),
      r * Math.sin(el),
      r * Math.cos(el) * Math.cos(az)
    );
    keyLight.intensity = sceneData.lightIntensity;
    keyLight.color.set(kelvinToHex(sceneData.keyLightTemp ?? 5500));

    if (lightRefApiRef.current) {
      lightRefApiRef.current.group.visible = showLightRef;
      lightRefApiRef.current.update(
        sceneData.lightAzimuth,
        sceneData.lightElevation,
        sceneData.keyLightTemp ?? 5500,
        sceneData.lightIntensity
      );
    }

    if (fillLight) {
      const fillAz = az - Math.PI * 0.65;
      fillLight.position.set(4.8 * Math.sin(fillAz), 2.3, 4.8 * Math.cos(fillAz));
      fillLight.intensity = sceneData.fillLightIntensity ?? 0.55;
      fillLight.color.set(kelvinToHex(sceneData.fillLightTemp ?? 6500));
    }

    if (rimLight) {
      const rimAz = az + Math.PI;
      rimLight.position.set(5.2 * Math.sin(rimAz), 3.2, 5.2 * Math.cos(rimAz));
      rimLight.intensity = sceneData.rimLightIntensity ?? 0.72;
      rimLight.color.set(kelvinToHex(sceneData.rimLightTemp ?? 8000));
    }

    const inst = mannequinModels[0];
    const rig = glbRigRef.current;
    if (inst && rig) {
      rig.root.position.set(...inst.position);
      rig.root.rotation.set(...inst.rotation);
      rig.root.scale.set(...inst.scale);

      applyClayMaterialColor(rig, inst.color || '#DFD7C8');
      applyDeformToGlbRig(rig, resolveMannequinDeform(inst));
      applyPoseToGlbRig(
        rig,
        inst.joints || MANNEQUIN_BODY_PRESETS.neutro,
        currentRootY,
        currentRootYaw
      );
      applyFingerCurlsToGlbRig(rig, inst.leftFingers, inst.rightFingers);

      const nextExprSig = JSON.stringify({
        expr: inst.expression ?? 'neutro',
        show: inst.showFacePoints !== false,
      });
      if (expressionSigRef.current !== nextExprSig) {
        applyExpressionToGlbRig(rig, inst.expression ?? 'neutro', inst.showFacePoints !== false);
        expressionSigRef.current = nextExprSig;
      }
    }

    syncGizmoToActiveJoint();
    requestRender();
  }, [
    sceneData,
    mannequinModels,
    showLightRef,
    currentRootY,
    currentRootYaw,
    threeDQuality,
    threeDShadows,
    requestRender,
    syncGizmoToActiveJoint,
  ]);

  useEffect(() => {
    syncGizmoToActiveJoint();
    requestRender();
  }, [activeJointKey, heroModel?.id, gizmoVisible, animPlaying, studioMode, syncGizmoToActiveJoint, requestRender]);

  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    cam.fov = cameraFov;
    cam.updateProjectionMatrix();
    requestRender();
  }, [cameraFov, requestRender]);

  // Sync 2D Reference Image Plane inside 3D scene (cancelled-safe, decoupled from opacity slider)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;
    if (refPlaneMeshRef.current) {
      scene.remove(refPlaneMeshRef.current);
      refPlaneMeshRef.current.geometry.dispose();
      const m = refPlaneMeshRef.current.material as THREE.MeshBasicMaterial;
      m.map?.dispose();
      m.dispose();
      refPlaneMeshRef.current = null;
    }
    if (!refPlaneUrl) {
      requestRender();
      return;
    }
    const loader = new THREE.TextureLoader();
    loader.load(refPlaneUrl, (tex) => {
      if (cancelled || sceneRef.current !== scene) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      const geo = new THREE.PlaneGeometry(2.6, 2.6);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: refPlaneOpacityRef.current,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 1.35, -1.25);
      scene.add(mesh);
      refPlaneMeshRef.current = mesh;
      requestRender();
    });
    return () => {
      cancelled = true;
    };
  }, [refPlaneUrl, requestRender]);

  // Update 2D Reference Plane opacity in-place without re-decoding texture
  useEffect(() => {
    if (!refPlaneMeshRef.current) return;
    const mat = refPlaneMeshRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = refPlaneOpacity;
    mat.needsUpdate = true;
    requestRender();
  }, [refPlaneOpacity, requestRender]);

  const resetCamera = useCallback(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (cam && ctrl) {
      cam.position.set(2.35, 1.92, 3.55);
      ctrl.target.set(0, 1.0, 0);
      cam.fov = 40;
      cam.updateProjectionMatrix();
      ctrl.update();
      setCameraFov(40);
      requestRender();
    }
  }, [requestRender]);

  const applyCameraPreset = (preset: {
    label: string;
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  }) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (cam && ctrl) {
      cam.position.set(...preset.position);
      ctrl.target.set(...preset.target);
      cam.fov = preset.fov;
      cam.updateProjectionMatrix();
      ctrl.update();
    }
    setCameraFov(preset.fov);
    onUpdateScene({
      ...sceneData,
      cameraPosition: [...preset.position],
      cameraTarget: [...preset.target],
      cameraFov: preset.fov,
      updatedAt: new Date().toISOString(),
    });
    requestRender();
    onNotify(`Câmera: ${preset.label}`);
  };

  const mirrorSelectedPose = useCallback(
    (mode: 'swap' | 'leftToRight' = 'swap') => {
      const curModel = sceneDataRef.current.models[0] || null;
      if (!curModel || curModel.kind !== 'mannequin') return;
      setAnimPlaying(false);
      setActiveClipPreset(null);
      const src = curModel.joints || MANNEQUIN_BODY_PRESETS.neutro;
      const mirrored =
        mode === 'swap'
          ? mirrorPoseJoints(src)
          : (() => {
              const out: Record<string, [number, number, number]> = { ...src };
              const flipYZ = (r?: [number, number, number]): [number, number, number] => {
                const [rx, ry, rz] = r || [0, 0, 0];
                return [rx, -ry, -rz];
              };
              for (const [lKey, rKey] of [
                ['leftShoulder', 'rightShoulder'],
                ['leftElbow', 'rightElbow'],
                ['leftWrist', 'rightWrist'],
                ['leftHip', 'rightHip'],
                ['leftKnee', 'rightKnee'],
                ['leftAnkle', 'rightAnkle'],
              ] as const) {
                out[rKey] = clampMannequinJoint(rKey, flipYZ(src[lKey]));
              }
              return out;
            })();

      const nextLeftFingers =
        mode === 'swap'
          ? curModel.rightFingers
            ? { ...curModel.rightFingers }
            : curModel.leftFingers
          : curModel.leftFingers;
      const nextRightFingers = curModel.leftFingers
        ? { ...curModel.leftFingers }
        : curModel.rightFingers;

      updateModel(curModel.id, (m) => ({
        ...m,
        joints: mirrored,
        leftFingers: nextLeftFingers,
        rightFingers: nextRightFingers,
      }));
      onNotify(mode === 'swap' ? 'Pose espelhada (Esq ↔ Dir).' : 'Pose simetrizada (Esq → Dir).');
    },
    [onNotify, updateModel]
  );

  // Keyboard shortcuts: R (center camera), G (gizmo), M (mirror), L (light orb), Space (play/pause in Anim mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'r') {
        e.preventDefault();
        resetCamera();
        onNotify('Câmera centralizada (R).');
      } else if (key === 'g') {
        e.preventDefault();
        setGizmoVisible((prev) => !prev);
      } else if (key === 'm') {
        e.preventDefault();
        mirrorSelectedPose('swap');
      } else if (key === 'l') {
        e.preventDefault();
        setShowLightRef((v) => !v);
      } else if (key === ' ' && studioModeRef.current === 'animacao') {
        e.preventDefault();
        setAnimPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resetCamera, mirrorSelectedPose, onNotify]);

  // Animation Timeline Helpers
  const scrubToTime = useCallback(
    (t: number, commitReact = false) => {
      const clamped = Math.max(0, Math.min(effectiveDuration, Number(t.toFixed(2))));
      animTimeRef.current = clamped;
      setAnimTime(clamped);
      const pose = sampleAtTime(clamped);
      if (pose) {
        applySampledPoseDirect(pose);
        setCurrentRootY(pose.rootY);
        setCurrentRootYaw(pose.rootYaw);
        if (commitReact && heroModelIdRef.current) {
          const finalDeform = pose.deform;
          updateModel(heroModelIdRef.current, (m) => ({
            ...m,
            joints: { ...(m.joints || {}), ...pose.joints },
            ...(finalDeform ? { deform: finalDeform, mass: deformToLegacyMass(finalDeform) } : {}),
          }));
        }
      }
    },
    [effectiveDuration, sampleAtTime, applySampledPoseDirect, updateModel]
  );

  const captureCurrentPoseSnapshot = useCallback((): Record<string, [number, number, number]> => {
    const out: Record<string, [number, number, number]> = {};
    const rig = glbRigRef.current;
    const base = heroModel?.joints || MANNEQUIN_BODY_PRESETS.neutro;
    for (const [k, v] of Object.entries(base)) {
      const cur = rig?.currentJoints[k];
      out[k] = cur ? [cur[0], cur[1], cur[2]] : [v[0], v[1], v[2]];
    }
    return out;
  }, [heroModel]);

  const handleAddKeyframe = useCallback(() => {
    if (!heroModel) return;
    setAnimPlaying(false);
    setActiveClipPreset(null);
    const snap = captureCurrentPoseSnapshot();
    const deformSnap = resolveMannequinDeform(heroModel);
    const sorted = [...animKeyframes].sort((a, b) => a.time - b.time);
    // If playhead collides closely with an existing KF, nudge by +0.4s
    let targetTime = Number(animTimeRef.current.toFixed(2));
    if (sorted.some((kf) => Math.abs(kf.time - targetTime) < 0.05)) {
      targetTime = Number(((sorted[sorted.length - 1]?.time ?? 0) + 0.5).toFixed(2));
    }
    const newKf: AnimationKeyframe3D = {
      id: generateId('kf3d'),
      time: targetTime,
      label: `Pose ${animKeyframes.length + 1}`,
      easing: 'easeInOut',
      rootY: currentRootY,
      rootYaw: currentRootYaw,
      joints: snap,
      deform: deformSnap,
      leftFingers: heroModel.leftFingers ? { ...heroModel.leftFingers } : undefined,
      rightFingers: heroModel.rightFingers ? { ...heroModel.rightFingers } : undefined,
    };
    setAnimKeyframes((prev) => [...prev, newKf].sort((a, b) => a.time - b.time));
    setSelectedKfId(newKf.id);
    if (targetTime > animDuration) setAnimDuration(Number(Math.max(targetTime, 1).toFixed(1)));
    animTimeRef.current = targetTime;
    setAnimTime(targetTime);
    onNotify(`Keyframe criado em ${targetTime.toFixed(2)}s (pose e deformação).`);
  }, [heroModel, captureCurrentPoseSnapshot, animKeyframes, currentRootY, currentRootYaw, animDuration, onNotify]);

  const handleUpdateSelectedKeyframe = useCallback(() => {
    if (!selectedKfId || !heroModel) return;
    const snap = captureCurrentPoseSnapshot();
    const deformSnap = resolveMannequinDeform(heroModel);
    setAnimKeyframes((prev) =>
      prev.map((kf) =>
        kf.id === selectedKfId
          ? {
              ...kf,
              joints: snap,
              deform: deformSnap,
              rootY: currentRootY,
              rootYaw: currentRootYaw,
              leftFingers: heroModel.leftFingers ? { ...heroModel.leftFingers } : kf.leftFingers,
              rightFingers: heroModel.rightFingers ? { ...heroModel.rightFingers } : kf.rightFingers,
            }
          : kf
      )
    );
    onNotify('Keyframe atualizado com pose e deformação atuais.');
  }, [selectedKfId, heroModel, captureCurrentPoseSnapshot, currentRootY, currentRootYaw, onNotify]);

  const handleDuplicateSelectedKeyframe = useCallback(() => {
    const src = animKeyframes.find((kf) => kf.id === selectedKfId);
    if (!src) return;
    const nextTime = Number(Math.min(effectiveDuration + 0.5, src.time + 0.4).toFixed(2));
    const dup: AnimationKeyframe3D = {
      ...structuredClone(src),
      id: generateId('kf3d'),
      time: nextTime,
      label: `${src.label} (cópia)`,
    };
    setAnimKeyframes((prev) => [...prev, dup].sort((a, b) => a.time - b.time));
    setSelectedKfId(dup.id);
    if (nextTime > animDuration) setAnimDuration(nextTime);
    scrubToTime(nextTime, true);
    onNotify('Keyframe duplicado.');
  }, [animKeyframes, selectedKfId, effectiveDuration, animDuration, scrubToTime, onNotify]);

  const handleDeleteSelectedKeyframe = useCallback(() => {
    if (!selectedKfId) return;
    setAnimKeyframes((prev) => prev.filter((kf) => kf.id !== selectedKfId));
    setSelectedKfId(null);
    onNotify('Keyframe removido.');
  }, [selectedKfId, onNotify]);

  const handleSelectClipPreset = (presetId: AnimationPreset3DId, bakeImmediately = false) => {
    const meta = ANIMATION_PRESETS_3D.find((p) => p.id === presetId) || ANIMATION_PRESETS_3D[0];
    animDirRef.current = 1;
    animTimeRef.current = 0;
    setAnimTime(0);
    setAnimDuration(meta.duration);

    if (bakeImmediately) {
      const baked = bakeProceduralPresetToKeyframes(
        presetId,
        5,
        heroModel ? resolveMannequinDeform(heroModel) : undefined
      );
      setActiveClipPreset(null);
      setAnimKeyframes(baked);
      setSelectedKfId(baked[0]?.id || null);
      setAnimPlaying(true);
      onNotify(`"${meta.label}" convertido em ${baked.length} keyframes editáveis!`);
    } else {
      setActiveClipPreset(presetId);
      setAnimPlaying(true);
    }
  };

  const jumpKeyframe = (dir: -1 | 1) => {
    if (activeClipPreset) {
      scrubToTime(dir === -1 ? 0 : effectiveDuration * 0.5, true);
      return;
    }
    const sorted = [...animKeyframes].sort((a, b) => a.time - b.time);
    if (sorted.length === 0) return;
    const cur = animTimeRef.current;
    const target =
      dir === -1
        ? [...sorted].reverse().find((kf) => kf.time < cur - 0.02) || sorted[0]
        : sorted.find((kf) => kf.time > cur + 0.02) || sorted[sorted.length - 1];
    if (target) {
      setAnimPlaying(false);
      setSelectedKfId(target.id);
      scrubToTime(target.time, true);
    }
  };

  const applyDeformUpdate = useCallback(
    (modelId: string, nextDeform: MannequinDeform) => {
      updateModel(modelId, (m) => ({
        ...m,
        deform: nextDeform,
        mass: deformToLegacyMass(nextDeform),
      }));
    },
    [updateModel]
  );

  const handleLocalGlbFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      onNotify('Selecione um arquivo .glb ou .gltf válido.');
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    setCustomGlbName(file.name);
    setCustomGlbUrl(nextUrl);
    onNotify(`Carregando manequim local: ${file.name}`);
  };

  const handleRestoreDefaultGlb = () => {
    setCustomGlbUrl(null);
    setCustomGlbName('mannequin.glb');
    onNotify('Manequim anatômico padrão restaurado.');
  };

  // Viewport Pointer Pose & Deform Interaction
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!mountRef.current || !modelGroupRef.current || !cameraRef.current) return;
    if (studioMode !== 'deformar' && !directPoseActive) return;
    if (animPlaying) setAnimPlaying(false);

    const rect = mountRef.current.getBoundingClientRect();
    pointerNdcRef.current.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycasterRef.current.setFromCamera(pointerNdcRef.current, cameraRef.current);

    // Deform mode: click & drag any body zone directly to stretch/thicken it
    if (studioMode === 'deformar' && heroModel) {
      const rig = glbRigRef.current;
      const targets = rig ? rig.bodyMeshes : modelGroupRef.current.children;
      const hits = raycasterRef.current.intersectObjects(targets, !rig);
      const hit = hits[0];
      const resolved = hit && rig ? resolveNearestJointFromWorldPoint(rig, hit.point) : null;
      if (resolved) {
        const zone = resolveDeformZoneFromPart(resolved.jointKey, resolved.partName);
        setActiveDeformZone(zone);
        setInspectorTab('massa');

        if (e.button === 0) {
          const startDeform = resolveMannequinDeform(heroModel);
          dragDeformRef.current = {
            modelId: heroModel.id,
            zone,
            startX: e.clientX,
            startY: e.clientY,
            startDeform,
            currentDeform: startDeform,
          };
          setIsDraggingDeform(true);
          if (controlsRef.current) controlsRef.current.enabled = false;
          e.currentTarget.setPointerCapture(e.pointerId);
          e.preventDefault();
        }
      }
      return;
    }

    // 1. Check 3D Gizmo Rings first
    const gizmo = gizmoGroupRef.current;
    const rig = glbRigRef.current;
    if (e.button === 0 && gizmo && gizmo.visible && activeJointKey && heroModel) {
      const gizmoHits = raycasterRef.current.intersectObjects(gizmo.children, true);
      const ringHit = gizmoHits.find((h) => h.object.userData?.isGizmoRing);
      if (ringHit && ringHit.object.userData?.gizmoAxis) {
        const axis = ringHit.object.userData.gizmoAxis as 'x' | 'y' | 'z';
        const curJoint = rig?.currentJoints[activeJointKey] ?? heroModel.joints?.[activeJointKey] ?? [0, 0, 0];
        const startRot: [number, number, number] = [curJoint[0], curJoint[1], curJoint[2]];
        dragJointRef.current = {
          jointKey: activeJointKey,
          modelId: heroModel.id,
          startX: e.clientX,
          startY: e.clientY,
          startRot: [...startRot],
          currentRot: [...startRot],
          gizmoAxis: axis,
        };
        setIsDraggingJoint(true);
        if (controlsRef.current) controlsRef.current.enabled = false;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
    }

    // 2. Raycast real GLB mannequin body meshes and resolve nearest skeleton bone
    const bodyTargets = rig ? rig.bodyMeshes : modelGroupRef.current.children;
    const hits = raycasterRef.current.intersectObjects(bodyTargets, !rig);
    const hit = hits[0];
    const resolved = hit && rig ? resolveNearestJointFromWorldPoint(rig, hit.point) : null;
    if (resolved && heroModel) {
      const jointKey = resolved.jointKey;
      const modelId = heroModel.id;
      setActiveJointKey(jointKey);
      if (studioMode === 'pose') setInspectorTab('pose');

      if (e.button === 0) {
        const curJoint = rig?.currentJoints[jointKey] ?? heroModel.joints?.[jointKey] ?? [0, 0, 0];
        const startRot: [number, number, number] = [curJoint[0], curJoint[1], curJoint[2]];
        const ikParentMap: Record<string, string> = {
          leftWrist: 'leftShoulder',
          leftElbow: 'leftShoulder',
          rightWrist: 'rightShoulder',
          rightElbow: 'rightShoulder',
          leftAnkle: 'leftHip',
          leftKnee: 'leftHip',
          rightAnkle: 'rightHip',
          rightKnee: 'rightHip',
        };
        const parentKey = kinematicsMode === 'ik' ? ikParentMap[jointKey] : undefined;
        const parentCur = parentKey
          ? rig?.currentJoints[parentKey] ?? heroModel.joints?.[parentKey] ?? [0, 0, 0]
          : undefined;
        const parentStartRot: [number, number, number] | undefined = parentCur
          ? [parentCur[0], parentCur[1], parentCur[2]]
          : undefined;
        dragJointRef.current = {
          jointKey,
          modelId,
          startX: e.clientX,
          startY: e.clientY,
          startRot: [...startRot],
          currentRot: [...startRot],
          parentKey,
          parentStartRot,
          parentCurrentRot: parentStartRot ? [...parentStartRot] : undefined,
        };
        setIsDraggingJoint(true);
        if (controlsRef.current) controlsRef.current.enabled = false;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const deformDrag = dragDeformRef.current;
    if (deformDrag) {
      const dx = e.clientX - deformDrag.startX;
      const dy = e.clientY - deformDrag.startY;
      deformDrag.currentDeform = applyDragDeformToZone(deformDrag.startDeform, deformDrag.zone, dx, dy);
      if (deformFlushRafRef.current === null) {
        deformFlushRafRef.current = requestAnimationFrame(() => {
          deformFlushRafRef.current = null;
          const active = dragDeformRef.current;
          if (active) applyDeformUpdate(active.modelId, active.currentDeform);
        });
      }
      return;
    }

    const drag = dragJointRef.current;
    if (drag) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const factor = 0.015;
      const axis = drag.gizmoAxis;

      let rx = drag.startRot[0];
      let ry = drag.startRot[1];
      let rz = drag.startRot[2];

      if (axis === 'x') {
        rx += dy * factor;
      } else if (axis === 'y') {
        ry += dx * factor;
      } else if (axis === 'z') {
        rz += dx * factor;
      } else {
        rx += dy * factor;
        ry += e.shiftKey ? 0 : dx * factor;
        rz += e.shiftKey ? dx * factor : 0;
      }

      const clamped = clampMannequinJoint(drag.jointKey, [rx, ry, rz]);
      drag.currentRot = clamped;

      const rig = glbRigRef.current;
      if (rig) {
        applySingleJointToGlbRig(rig, drag.jointKey, clamped);
      }

      if (!axis && drag.parentKey && drag.parentStartRot) {
        const pStart = drag.parentStartRot;
        const pClamped = clampMannequinJoint(drag.parentKey, [
          pStart[0] + dy * factor * 0.68,
          pStart[1] + dx * factor * 0.4,
          pStart[2] + dx * factor * 0.45,
        ]);
        drag.parentCurrentRot = pClamped;
        if (rig) {
          applySingleJointToGlbRig(rig, drag.parentKey, pClamped);
        }
      }

      syncGizmoToActiveJoint();
      requestRender();
      return;
    }

    if ((directPoseActive || studioMode === 'deformar') && mountRef.current && modelGroupRef.current && cameraRef.current) {
      const rect = mountRef.current.getBoundingClientRect();
      pointerNdcRef.current.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycasterRef.current.setFromCamera(pointerNdcRef.current, cameraRef.current);

      const updateHover = (next: { key: string; label: string } | null) => {
        const prev = hoveredJointRef.current;
        if (prev?.key === next?.key && prev?.label === next?.label) return;
        hoveredJointRef.current = next;
        setHoveredJoint(next);
      };

      const rig = glbRigRef.current;

      if (studioMode === 'deformar') {
        const hits = rig ? raycasterRef.current.intersectObjects(rig.bodyMeshes, false) : [];
        const hit = hits[0];
        const resolved = hit && rig ? resolveNearestJointFromWorldPoint(rig, hit.point) : null;
        if (resolved) {
          const zone = resolveDeformZoneFromPart(resolved.jointKey, resolved.partName);
          updateHover({
            key: zone,
            label: `${DEFORM_ZONE_LABELS[zone]} · Arraste ↔ / ↕`,
          });
          mountRef.current.style.cursor = 'move';
        } else {
          updateHover(null);
          mountRef.current.style.cursor = 'default';
        }
        return;
      }

      const gizmo = gizmoGroupRef.current;
      if (gizmo && gizmo.visible && activeJointKey) {
        const gHits = raycasterRef.current.intersectObjects(gizmo.children, true);
        const rHit = gHits.find((h) => h.object.userData?.isGizmoRing);
        if (rHit && rHit.object.userData?.gizmoAxis) {
          const ax = String(rHit.object.userData.gizmoAxis).toUpperCase();
          updateHover({
            key: activeJointKey,
            label: `Eixo ${ax} · ${MANNEQUIN_JOINT_META[activeJointKey]?.label || activeJointKey}`,
          });
          mountRef.current.style.cursor = 'grab';
          return;
        }
      }

      const hits = rig ? raycasterRef.current.intersectObjects(rig.bodyMeshes, false) : [];
      const hit = hits[0];
      const resolved = hit && rig ? resolveNearestJointFromWorldPoint(rig, hit.point) : null;
      if (resolved) {
        updateHover({
          key: resolved.jointKey,
          label: resolved.partName,
        });
        mountRef.current.style.cursor = 'grab';
      } else {
        updateHover(null);
        mountRef.current.style.cursor = 'default';
      }
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const deformDrag = dragDeformRef.current;
    if (deformDrag) {
      if (deformFlushRafRef.current !== null) {
        cancelAnimationFrame(deformFlushRafRef.current);
        deformFlushRafRef.current = null;
      }
      if (webmTimerRef.current !== null) {
        window.clearTimeout(webmTimerRef.current);
        webmTimerRef.current = null;
      }
      if (webmStreamRef.current) {
        webmStreamRef.current.getTracks().forEach((t) => t.stop());
        webmStreamRef.current = null;
      }
      dragDeformRef.current = null;
      setIsDraggingDeform(false);
      if (controlsRef.current) controlsRef.current.enabled = true;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      applyDeformUpdate(deformDrag.modelId, deformDrag.currentDeform);
      return;
    }

    const drag = dragJointRef.current;
    if (drag) {
      dragJointRef.current = null;
      setIsDraggingJoint(false);
      if (controlsRef.current) controlsRef.current.enabled = true;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      const patchJoints: Record<string, [number, number, number]> = {
        [drag.jointKey]: drag.currentRot,
      };
      if (!drag.gizmoAxis && drag.parentKey && drag.parentCurrentRot) {
        patchJoints[drag.parentKey] = drag.parentCurrentRot;
      }
      setActiveClipPreset(null);
      updateModel(drag.modelId, (m) => ({
        ...m,
        joints: {
          ...(m.joints || {}),
          ...patchJoints,
        },
      }));
    }
  };

  const captureSnapshotScene = (): Scene3DData => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const snap = cloneScene3D(sceneData);
    snap.cameraFov = cameraFov;
    if (cam && ctrl) {
      snap.cameraPosition = [
        Number(cam.position.x.toFixed(3)),
        Number(cam.position.y.toFixed(3)),
        Number(cam.position.z.toFixed(3)),
      ];
      snap.cameraTarget = [
        Number(ctrl.target.x.toFixed(3)),
        Number(ctrl.target.y.toFixed(3)),
        Number(ctrl.target.z.toFixed(3)),
      ];
    }
    return snap;
  };

  const renderTechnicalBlob = async (kind: TechnicalExportKind): Promise<Blob | null> => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return null;

    const prevOverride = scene.overrideMaterial;
    const prevBg = scene.background;
    const gizmo = gizmoGroupRef.current;
    const prevGizmoVis = gizmo ? gizmo.visible : false;
    const lightInd = lightRefApiRef.current?.group ?? null;
    const prevLightIndVis = lightInd ? lightInd.visible : false;

    if (gizmo) gizmo.visible = false;
    if (lightInd) lightInd.visible = false;

    try {
      if (kind === 'depth') {
        scene.background = new THREE.Color('#000000');
        scene.overrideMaterial = new THREE.MeshDepthMaterial();
        renderer.render(scene, camera);
        return await new Promise<Blob | null>((res) => renderer.domElement.toBlob(res, 'image/png'));
      }
      if (kind === 'normal') {
        scene.background = new THREE.Color('#8080FF');
        scene.overrideMaterial = new THREE.MeshNormalMaterial();
        renderer.render(scene, camera);
        return await new Promise<Blob | null>((res) => renderer.domElement.toBlob(res, 'image/png'));
      }
      renderer.render(scene, camera);
      const srcCanvas = renderer.domElement;
      if (kind === 'png') {
        return await new Promise<Blob | null>((res) => srcCanvas.toBlob(res, 'image/png'));
      }
      if (kind === 'canny') {
        const w = srcCanvas.width;
        const h = srcCanvas.height;
        const out = document.createElement('canvas');
        out.width = w;
        out.height = h;
        const ctx = out.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(srcCanvas, 0, 0);
        const img = ctx.getImageData(0, 0, w, h);
        const gray = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) {
          gray[i] = img.data[i * 4] * 0.299 + img.data[i * 4 + 1] * 0.587 + img.data[i * 4 + 2] * 0.114;
        }
        const outImg = ctx.createImageData(w, h);
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = y * w + x;
            const gx =
              -gray[idx - w - 1] + gray[idx - w + 1] - 2 * gray[idx - 1] + 2 * gray[idx + 1] - gray[idx + w - 1] + gray[idx + w + 1];
            const gy =
              -gray[idx - w - 1] - 2 * gray[idx - w] - gray[idx - w + 1] + gray[idx + w - 1] + 2 * gray[idx + w] + gray[idx + w + 1];
            const mag = Math.sqrt(gx * gx + gy * gy) > 52 ? 255 : 0;
            const o = idx * 4;
            outImg.data[o] = mag;
            outImg.data[o + 1] = mag;
            outImg.data[o + 2] = mag;
            outImg.data[o + 3] = 255;
          }
        }
        ctx.putImageData(outImg, 0, 0);
        return await new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'));
      }
      // OpenPose skeleton projection
      const w = srcCanvas.width;
      const h = srcCanvas.height;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      const pts: Record<string, { x: number; y: number }> = {};
      const vec = new THREE.Vector3();
      const mId = heroModelIdRef.current;
      modelGroupRef.current?.updateMatrixWorld(true);
      if (mId) {
        for (const key of Object.keys(MANNEQUIN_JOINT_META)) {
          const bone = jointPivotMapRef.current.get(`${mId}:${key}`);
          if (bone) {
            bone.getWorldPosition(vec);
            vec.project(camera);
            pts[key] = { x: (vec.x * 0.5 + 0.5) * w, y: (-vec.y * 0.5 + 0.5) * h };
          }
        }
      }
      const bones: Array<[string, string, string]> = [
        ['neck', 'spine', '#FF5500'],
        ['neck', 'leftShoulder', '#FFAA00'],
        ['leftShoulder', 'leftElbow', '#AAFF00'],
        ['leftElbow', 'leftWrist', '#00FF00'],
        ['neck', 'rightShoulder', '#00FFAA'],
        ['rightShoulder', 'rightElbow', '#00AAFF'],
        ['rightElbow', 'rightWrist', '#0055FF'],
        ['spine', 'leftHip', '#5500FF'],
        ['leftHip', 'leftKnee', '#AA00FF'],
        ['leftKnee', 'leftAnkle', '#FF00AA'],
        ['spine', 'rightHip', '#FF0055'],
        ['rightHip', 'rightKnee', '#FF3366'],
        ['rightKnee', 'rightAnkle', '#FF6699'],
      ];
      ctx.lineWidth = Math.max(4, Math.round(w / 140));
      ctx.lineCap = 'round';
      for (const [a, b, col] of bones) {
        if (pts[a] && pts[b]) {
          ctx.strokeStyle = col;
          ctx.beginPath();
          ctx.moveTo(pts[a].x, pts[a].y);
          ctx.lineTo(pts[b].x, pts[b].y);
          ctx.stroke();
        }
      }
      for (const p of Object.values(pts)) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(4, w / 160), 0, Math.PI * 2);
        ctx.fill();
      }
      return await new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'));
    } finally {
      const tempOverride = scene.overrideMaterial;
      scene.overrideMaterial = prevOverride;
      if (tempOverride && tempOverride !== prevOverride) tempOverride.dispose();
      scene.background = prevBg;
      if (gizmo) gizmo.visible = prevGizmoVis;
      if (lightInd) lightInd.visible = prevLightIndVis;
      renderer.render(scene, camera);
    }
  };

  const handleSaveToGallery = async (downloadOnly = false, kindOverride?: TechnicalExportKind) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const activeKind = kindOverride ?? exportKind;
    setSaving(true);
    try {
      const blob = await renderTechnicalBlob(downloadOnly ? activeKind : 'png');
      if (!blob) return;

      if (downloadOnly) {
        await downloadImageAsWebp(`${sceneData.name || 'referencia-3d'}_${activeKind}`, blob);
        onNotify(`Exportação 3D (${activeKind.toUpperCase()}) concluída.`);
        return;
      }

      const canvas = renderer.domElement;
      const snapshotScene = captureSnapshotScene();
      await onSaveToGallery({
        name: `${sceneData.name || 'Referência 3D'}.png`,
        blob,
        mimeType: 'image/png',
        width: canvas.width,
        height: canvas.height,
        scene3dData: snapshotScene,
      });
    } finally {
      setSaving(false);
    }
  };

  // Real frame-stepping Sprite Sheet WebP export
  const handleExportSpriteSheet = async () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;

    const frames = 8;
    const fw = 256;
    const fh = 256;
    const sheet = document.createElement('canvas');
    sheet.width = fw * frames;
    sheet.height = fh;
    const sctx = sheet.getContext('2d');
    if (!sctx) return;

    const gizmo = gizmoGroupRef.current;
    const lightInd = lightRefApiRef.current?.group ?? null;
    const prevG = gizmo?.visible ?? false;
    const prevL = lightInd?.visible ?? false;
    if (gizmo) gizmo.visible = false;
    if (lightInd) lightInd.visible = false;

    try {
      for (let i = 0; i < frames; i++) {
        const t = (i / frames) * effectiveDuration;
        const pose = sampleAtTime(t);
        if (pose) applySampledPoseDirect(pose);
        renderer.render(scene, camera);
        sctx.drawImage(
          renderer.domElement,
          0,
          0,
          renderer.domElement.width,
          renderer.domElement.height,
          i * fw,
          0,
          fw,
          fh
        );
      }
      await downloadImageAsWebp(`odira-3d-spritesheet-${frames}f`, sheet);
      onNotify(`Sprite Sheet WebP (${frames} quadros animados) exportado!`);
    } finally {
      if (gizmo) gizmo.visible = prevG;
      if (lightInd) lightInd.visible = prevL;
      scrubToTime(animTimeRef.current, false);
      requestRender();
    }
  };

  // Real animated .webm capture from t=0 over full clip duration
  const handleExportWebm = () => {
    const renderer = rendererRef.current;
    if (!renderer || animRecording) return;
    if (typeof MediaRecorder === 'undefined') {
      onNotify('Gravação de vídeo indisponível neste navegador.');
      return;
    }
    const stream = renderer.domElement.captureStream(30);
    const mime = pickSupportedWebmMimeType();
    let rec: MediaRecorder;
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      onNotify('Formato de vídeo WebM indisponível neste dispositivo.');
      return;
    }
    webmStreamRef.current = stream;
    const chunks: Blob[] = [];
    const cleanupStream = () => {
      if (webmTimerRef.current !== null) {
        window.clearTimeout(webmTimerRef.current);
        webmTimerRef.current = null;
      }
      stream.getTracks().forEach((t) => t.stop());
      if (webmStreamRef.current === stream) webmStreamRef.current = null;
    };
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    rec.onerror = () => {
      cleanupStream();
      setAnimRecording(false);
      onNotify('Falha ao gravar vídeo WebM.');
    };
    rec.onstop = () => {
      cleanupStream();
      const blob = new Blob(chunks, { type: mime || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `odira-3d-anim-${Date.now()}.webm`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setAnimRecording(false);
      onNotify('Clipe .webm exportado do Estúdio 3D!');
    };
    setAnimRecording(true);
    animDirRef.current = 1;
    scrubToTime(0, false);
    setAnimPlaying(true);
    rec.start();
    const recordMs = Math.max(1200, Math.min(8000, Math.round((effectiveDuration / animSpeed) * 1000)));
    webmTimerRef.current = window.setTimeout(() => {
      webmTimerRef.current = null;
      if (rec.state === 'recording') rec.stop();
    }, recordMs);
  };

  // Interactive Timeline Track Scrubbing & Keyframe Diamond Dragging
  const timeFromClientX = (clientX: number): number => {
    const el = timelineTrackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Number((ratio * effectiveDuration).toFixed(2));
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingKfIdRef.current) return;
    setAnimPlaying(false);
    scrubbingTrackRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubToTime(timeFromClientX(e.clientX), false);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingKfIdRef.current) {
      const nextT = timeFromClientX(e.clientX);
      const id = draggingKfIdRef.current;
      setAnimKeyframes((prev) =>
        prev.map((kf) => (kf.id === id ? { ...kf, time: nextT } : kf)).sort((a, b) => a.time - b.time)
      );
      scrubToTime(nextT, false);
      return;
    }
    if (scrubbingTrackRef.current) {
      scrubToTime(timeFromClientX(e.clientX), false);
    }
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingKfIdRef.current || scrubbingTrackRef.current) {
      draggingKfIdRef.current = null;
      scrubbingTrackRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      scrubToTime(animTimeRef.current, true);
    }
  };

  const selectedKeyframe = useMemo(
    () => animKeyframes.find((kf) => kf.id === selectedKfId) || null,
    [animKeyframes, selectedKfId]
  );

  const switchStudioMode = (mode: StudioMode) => {
    setStudioMode(mode);
    if (mode === 'animacao') {
      setInspectorTab('animacao');
    } else if (mode === 'deformar') {
      setAnimPlaying(false);
      setInspectorTab('massa');
    } else {
      setAnimPlaying(false);
      if (inspectorTab === 'animacao') setInspectorTab('pose');
    }
  };

  const rulerTicks = useMemo(() => {
    const count = 6;
    return Array.from({ length: count + 1 }, (_, i) => Number(((i / count) * effectiveDuration).toFixed(2)));
  }, [effectiveDuration]);

  return (
    <div className="h-full flex flex-col overflow-hidden bg-transparent">
      {/* Mobile Ultra-Compact Single-Line Top Bar */}
      <div
        data-testid="mobile-3d-topbar"
        className="md:hidden px-2 py-1 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between gap-1 shrink-0"
      >
        <div className="flex items-center gap-1 min-w-0 flex-1">
          <MobileCompactToggleButton
            testId="mobile-3d-mode-toggle"
            ariaLabel="Modo 3D (toque alterna Pose/Deformar/Animação · segure lista)"
            title={studioMode === 'pose' ? 'Pose' : studioMode === 'deformar' ? 'Deformar' : 'Animação'}
            active
            activeStyle="soft"
            widthClass="w-8"
            heightClass="h-8"
            iconClassName="w-3.5 h-3.5"
            icon={
              studioMode === 'deformar'
                ? Maximize2
                : studioMode === 'animacao'
                  ? Clapperboard
                  : PersonStanding
            }
            onTap={() =>
              switchStudioMode(
                studioMode === 'pose'
                  ? 'deformar'
                  : studioMode === 'deformar'
                    ? 'animacao'
                    : 'pose'
              )
            }
            options={[
              {
                id: 'pose',
                label: 'Pose',
                icon: PersonStanding,
                active: studioMode === 'pose',
                onSelect: () => switchStudioMode('pose'),
              },
              {
                id: 'deformar',
                label: 'Deformar',
                icon: Maximize2,
                active: studioMode === 'deformar',
                onSelect: () => switchStudioMode('deformar'),
              },
              {
                id: 'animacao',
                label: 'Animação',
                icon: Clapperboard,
                active: studioMode === 'animacao',
                onSelect: () => switchStudioMode('animacao'),
              },
            ]}
          />

          <MobileCompactToggleButton
            testId="mobile-3d-tools-toggle"
            ariaLabel="Controles 3D (toque alterna Gizmo · segure ferramentas)"
            title="Ferramentas 3D"
            active={gizmoVisible || directPoseActive || showLightRef}
            activeStyle="outline"
            widthClass="w-8"
            heightClass="h-8"
            iconClassName="w-3.5 h-3.5"
            icon={directPoseActive ? Crosshair : Compass}
            onTap={() => setGizmoVisible((v) => !v)}
            options={[
              {
                id: 'reset-cam',
                label: 'Centralizar câmera',
                icon: RotateCcw,
                active: false,
                onSelect: () => {
                  resetCamera();
                  onNotify('Câmera centralizada (R).');
                },
              },
              {
                id: 'gizmo',
                label: 'Gizmo 3D',
                icon: Compass,
                active: gizmoVisible,
                onSelect: () => setGizmoVisible((v) => !v),
              },
              {
                id: 'mirror',
                label: 'Espelhar pose',
                icon: FlipHorizontal2,
                active: false,
                onSelect: () => {
                  if (heroModel) mirrorSelectedPose('swap');
                },
              },
              {
                id: 'direct-pose',
                label: 'Pose Direta',
                icon: Crosshair,
                active: directPoseActive,
                onSelect: () => setDirectPoseActive((v) => !v),
              },
              {
                id: 'kinematics',
                label: kinematicsMode === 'ik' ? 'Cinemática: IK' : 'Cinemática: FK',
                icon: Move,
                active: kinematicsMode === 'ik',
                onSelect: () => setKinematicsMode((m) => (m === 'fk' ? 'ik' : 'fk')),
              },
              {
                id: 'light-ref',
                label: 'Luz principal',
                icon: Lightbulb,
                active: showLightRef,
                onSelect: () => setShowLightRef((v) => !v),
              },
            ]}
          />

          <input
            type="text"
            value={sceneData.name}
            onChange={(e) => onUpdateScene({ ...sceneData, name: e.target.value })}
            aria-label="Nome da cena 3D"
            className="flex-1 min-w-0 max-w-[116px] h-8 px-2 text-[11px] font-semibold rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] truncate"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <MobileCompactToggleButton
            testId="mobile-3d-export-toggle"
            ariaLabel={`Baixar 3D (${exportKind.toUpperCase()}) · segure para escolher mapa`}
            title={`Exportar (${exportKind.toUpperCase()})`}
            active={false}
            widthClass="w-8"
            heightClass="h-8"
            iconClassName="w-3.5 h-3.5"
            icon={Download}
            onTap={() => {
              if (!saving) void handleSaveToGallery(true);
            }}
            options={(['png', 'openpose', 'depth', 'normal', 'canny'] as const).map((kind) => ({
              id: kind,
              label:
                kind === 'png'
                  ? 'PNG'
                  : kind === 'openpose'
                    ? 'OpenPose'
                    : kind === 'depth'
                      ? 'Depth'
                      : kind === 'normal'
                        ? 'Normal'
                        : 'Canny',
              icon: Download,
              active: exportKind === kind,
              onSelect: () => {
                setExportKind(kind);
                if (!saving) void handleSaveToGallery(true, kind);
              },
            }))}
          />

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveToGallery(false)}
            aria-label="Salvar cena 3D na Galeria"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-black font-semibold disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="mobile-3d-inspector-btn"
            onClick={() => setMobileInspectorOpen(true)}
            aria-label="Abrir painel Estúdio 3D"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors ${
              mobileInspectorOpen
                ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Desktop Clean Visual Top Toolbar (Icon-First + Tooltips) */}
      <div className="hidden md:flex px-3 py-1.5 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={sceneData.name}
            onChange={(e) => onUpdateScene({ ...sceneData, name: e.target.value })}
            aria-label="Nome da cena 3D"
            className="w-32 px-2.5 py-1 text-xs font-semibold rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
          />

          {/* Mode Switcher: Pose vs Deformar vs Animação */}
          <div className="inline-flex rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] p-0.5">
            <AccessibleTooltip content="Modo Pose — articule juntas e gestos">
              <button
                type="button"
                data-testid="mode-pose-btn"
                onClick={() => switchStudioMode('pose')}
                aria-label="Modo Pose"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  studioMode === 'pose'
                    ? 'bg-[var(--cg-accent)] text-black shadow-sm'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <PersonStanding className="w-3.5 h-3.5" />
                <span>Pose</span>
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Modo Deformar — arraste partes do manequim para esticar ou alargar">
              <button
                type="button"
                data-testid="mode-deform-btn"
                onClick={() => switchStudioMode('deformar')}
                aria-label="Modo Deformar"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  studioMode === 'deformar'
                    ? 'bg-[var(--cg-accent)] text-black shadow-sm'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Deformar</span>
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Estúdio de Animação 3D — timeline, keyframes, curvas e clipes">
              <button
                type="button"
                data-testid="mode-anim-btn"
                onClick={() => switchStudioMode('animacao')}
                aria-label="Modo Animação"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  studioMode === 'animacao'
                    ? 'bg-[var(--cg-accent)] text-black shadow-sm'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <Clapperboard className="w-3.5 h-3.5" />
                <span>Animação</span>
              </button>
            </AccessibleTooltip>
          </div>

          <div className="h-4 w-px bg-[var(--cg-border)] mx-0.5" />

          {/* Visual Icon-Only Manipulation Tools */}
          <AccessibleTooltip content="Centralizar câmera (R)">
            <button
              type="button"
              onClick={() => {
                resetCamera();
                onNotify('Câmera centralizada (R).');
              }}
              aria-label="Centralizar câmera"
              className="p-1.5 rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Alternar Gizmo 3D nos eixos X/Y/Z (G)">
            <button
              type="button"
              onClick={() => setGizmoVisible((v) => !v)}
              aria-label="Alternar Gizmo 3D"
              className={`p-1.5 rounded-lg border transition-colors ${
                gizmoVisible
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent)] text-black'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Espelhar pose Esq ↔ Dir (M)">
            <button
              type="button"
              onClick={() => mirrorSelectedPose('swap')}
              disabled={!heroModel}
              aria-label="Espelhar pose"
              className="p-1.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] disabled:opacity-40"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Pose Direta — clique e arraste qualquer parte no viewport">
            <button
              type="button"
              onClick={() => setDirectPoseActive((v) => !v)}
              aria-label="Pose Direta"
              className={`p-1.5 rounded-lg border transition-colors ${
                directPoseActive
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent)] text-black'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip
            content={
              kinematicsMode === 'ik'
                ? 'Cinemática Inversa (IK) ativa — arrastar a extremidade guia o membro'
                : 'Cinemática Direta (FK) ativa — controle individual por junta'
            }
          >
            <button
              type="button"
              onClick={() => setKinematicsMode((m) => (m === 'fk' ? 'ik' : 'fk'))}
              aria-label={`Alternar Cinemática (${kinematicsMode.toUpperCase()})`}
              className={`px-2 py-1 text-[11px] rounded-lg border font-mono font-bold transition-colors ${
                kinematicsMode === 'ik'
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent)] text-black'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]'
              }`}
            >
              {kinematicsMode.toUpperCase()}
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Mostrar/ocultar ponto visual da luz principal (L)">
            <button
              type="button"
              onClick={() => setShowLightRef((v) => !v)}
              aria-label="Indicador visual da luz principal"
              className={`p-1.5 rounded-lg border transition-colors ${
                showLightRef
                  ? 'border-amber-400/70 bg-amber-400/20 text-amber-300'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        </div>

        {/* Right Export & Save Icon Actions */}
        <div className="flex items-center gap-1.5">
          <AccessibleTooltip content="Formato de exportação técnica">
            <select
              value={exportKind}
              onChange={(e) => setExportKind(e.target.value as TechnicalExportKind)}
              aria-label="Formato técnico de exportação"
              className="px-2 py-1 text-[11px] rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
            >
              <option value="png">PNG</option>
              <option value="openpose">OpenPose</option>
              <option value="depth">Depth</option>
              <option value="normal">Normal</option>
              <option value="canny">Canny</option>
            </select>
          </AccessibleTooltip>
          <AccessibleTooltip content="Baixar render ou mapa técnico em WebP">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveToGallery(true)}
              aria-label="Baixar imagem 3D"
              className="p-1.5 rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content={saving ? 'Salvando cena na Galeria...' : 'Salvar cena 3D na Galeria'}>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveToGallery(false)}
              aria-label="Salvar cena 3D na Galeria"
              className="p-1.5 rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-black font-semibold disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Main Content Area: Viewport (+ Docked Animation Timeline) + Right Collapsible Inspector */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* 3D WebGL Viewport */}
          <div
            data-testid="visual-3d-canvas"
            data-studio-mode={studioMode}
            data-anim-playing={animPlaying ? 'true' : 'false'}
            className="flex-1 relative min-h-0 bg-[#10141C] select-none touch-none"
            onPointerDown={handleViewportPointerDown}
            onPointerMove={handleViewportPointerMove}
            onPointerUp={handleViewportPointerUp}
            onPointerCancel={handleViewportPointerUp}
          >
            {webglError ? (
              <div className="h-full flex items-center justify-center text-xs text-[#FCA5A5] p-6">
                {webglError}
              </div>
            ) : (
              <div ref={mountRef} className="w-full h-full" />
            )}

            {/* Minimal Hover / Drag Feedback Badge (solid dark surface — zero backdrop-blur) */}
            {isDraggingDeform && dragDeformRef.current && (
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#0F766E] text-white font-medium text-[11px] flex items-center gap-1.5 shadow-lg border border-teal-400/40 pointer-events-none">
                <Maximize2 className="w-3.5 h-3.5" />
                <span>
                  <strong>{DEFORM_ZONE_LABELS[dragDeformRef.current.zone]}</strong> · ↔ largura · ↕ comprimento
                </span>
              </div>
            )}

            {!isDraggingDeform && isDraggingJoint && dragJointRef.current && (
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#1D4ED8] text-white font-medium text-[11px] flex items-center gap-1.5 shadow-lg border border-blue-400/40 pointer-events-none">
                <Move className="w-3.5 h-3.5" />
                <span>
                  <strong>
                    {MANNEQUIN_JOINT_META[dragJointRef.current.jointKey]?.label || dragJointRef.current.jointKey}
                  </strong>{' '}
                  · Shift: inclinar
                </span>
              </div>
            )}

            {!isDraggingDeform && !isDraggingJoint && hoveredJoint && (
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#0B0F17] border border-blue-500/45 text-blue-200 font-medium text-[11px] flex items-center gap-1.5 shadow-lg pointer-events-none">
                {studioMode === 'deformar' ? (
                  <Maximize2 className="w-3.5 h-3.5 text-teal-400" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5 text-blue-400" />
                )}
                <strong className="text-white">{hoveredJoint.label}</strong>
              </div>
            )}

            {glbLoading && (
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-[#0B0F17]/90 border border-[var(--cg-border)] text-[var(--cg-ink)] text-[11px] flex items-center gap-1.5 shadow-lg pointer-events-none">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--cg-accent)]" />
                <span>Carregando {customGlbName}…</span>
              </div>
            )}

            {glbLoadError && !glbLoading && (
              <div className="absolute bottom-3 left-3 px-2.5 py-1.5 rounded-lg bg-red-950/90 border border-red-500/50 text-red-200 text-[11px] flex items-center gap-2 shadow-lg">
                <span>{glbLoadError}</span>
                {customGlbUrl && (
                  <button
                    type="button"
                    onClick={handleRestoreDefaultGlb}
                    className="underline font-semibold hover:text-white"
                  >
                    Restaurar padrão
                  </button>
                )}
              </div>
            )}

            <input
              ref={glbFileInputRef}
              type="file"
              accept=".glb,.gltf"
              onChange={handleLocalGlbFileChange}
              className="hidden"
              aria-label="Carregar outro modelo .glb local"
            />
          </div>

          {/* Dedicated Docked Animation Timeline (visible in Animação Mode — solid surface, zero WebGL overlap) */}
          {studioMode === 'animacao' && (
            <div
              data-testid="visual-3d-anim-dock"
              className="shrink-0 bg-[#0B0F17] border-t border-[var(--cg-border)] px-2 sm:px-3 py-1.5 sm:py-2.5 text-[11px] text-white space-y-1.5 sm:space-y-2"
            >
              {/* Mobile Ultra-Compact Single-Row Transport & Keyframe Bar */}
              <div
                data-testid="mobile-3d-anim-bar"
                className="flex md:hidden items-center justify-between gap-1"
              >
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAnimPlaying(false);
                      animDirRef.current = 1;
                      scrubToTime(0, true);
                    }}
                    aria-label="Voltar ao início"
                    className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-white/15 bg-white/5 text-white/80 shrink-0"
                  >
                    <SkipBack className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    data-testid="mobile-anim-play-btn"
                    onClick={() => setAnimPlaying((p) => !p)}
                    disabled={!activeClipPreset && animKeyframes.length < 2}
                    aria-label={animPlaying ? 'Pausar animação' : 'Reproduzir animação'}
                    className="h-7 px-2 inline-flex items-center justify-center rounded-md bg-[var(--cg-accent)] text-black disabled:opacity-40 shrink-0"
                  >
                    {animPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  </button>
                  <MobileCompactToggleButton
                    testId="mobile-3d-anim-playback-toggle"
                    ariaLabel="Navegação e reprodução (toque alterna Loop · segure opções)"
                    title="Reprodução"
                    active={animLoop || animPingPong}
                    activeStyle="soft"
                    widthClass="w-7"
                    heightClass="h-7"
                    iconClassName="w-3 h-3"
                    icon={animPingPong ? ArrowLeftRight : Repeat}
                    onTap={() => setAnimLoop((v) => !v)}
                    options={[
                      {
                        id: 'prev-kf',
                        label: 'Keyframe anterior',
                        icon: ChevronLeft,
                        active: false,
                        onSelect: () => jumpKeyframe(-1),
                      },
                      {
                        id: 'next-kf',
                        label: 'Próximo keyframe',
                        icon: ChevronRight,
                        active: false,
                        onSelect: () => jumpKeyframe(1),
                      },
                      {
                        id: 'stop',
                        label: 'Parar e zerar',
                        icon: Square,
                        active: false,
                        onSelect: () => {
                          setAnimPlaying(false);
                          animDirRef.current = 1;
                          scrubToTime(0, true);
                        },
                      },
                      {
                        id: 'loop',
                        label: 'Repetição (Loop)',
                        icon: Repeat,
                        active: animLoop,
                        onSelect: () => setAnimLoop((v) => !v),
                      },
                      {
                        id: 'pingpong',
                        label: 'Vai-e-Volta',
                        icon: ArrowLeftRight,
                        active: animPingPong,
                        onSelect: () => setAnimPingPong((v) => !v),
                      },
                      {
                        id: 'speed',
                        label: `Velocidade (${animSpeed}×)`,
                        icon: Play,
                        active: animSpeed !== 1,
                        onSelect: () => {
                          const idx = SPEED_OPTIONS.indexOf(animSpeed as (typeof SPEED_OPTIONS)[number]);
                          setAnimSpeed(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
                        },
                      },
                    ]}
                  />
                  <span className="font-mono text-[10px] text-white/75 tabular-nums whitespace-nowrap pl-0.5">
                    {animTime.toFixed(1)}/{effectiveDuration.toFixed(1)}s
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleAddKeyframe}
                    aria-label="Adicionar Keyframe"
                    className="h-7 px-1.5 inline-flex items-center gap-0.5 rounded-md bg-[var(--cg-accent)] text-black font-bold text-[10px] shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>KF</span>
                  </button>
                  <MobileCompactToggleButton
                    testId="mobile-3d-anim-kf-toggle"
                    ariaLabel="Ações de keyframe e exportação (toque atualiza KF · segure opções)"
                    title="Keyframes e exportação"
                    active={animRecording}
                    activeStyle="outline"
                    widthClass="w-7"
                    heightClass="h-7"
                    iconClassName="w-3 h-3"
                    icon={RefreshCw}
                    onTap={() => {
                      if (selectedKfId) handleUpdateSelectedKeyframe();
                      else handleAddKeyframe();
                    }}
                    options={[
                      {
                        id: 'update-kf',
                        label: 'Atualizar Keyframe',
                        icon: RefreshCw,
                        active: false,
                        onSelect: handleUpdateSelectedKeyframe,
                      },
                      {
                        id: 'dup-kf',
                        label: 'Duplicar Keyframe',
                        icon: Copy,
                        active: false,
                        onSelect: handleDuplicateSelectedKeyframe,
                      },
                      {
                        id: 'del-kf',
                        label: 'Excluir Keyframe',
                        icon: Trash2,
                        active: false,
                        onSelect: handleDeleteSelectedKeyframe,
                      },
                      {
                        id: 'spritesheet',
                        label: 'Sprite Sheet WebP',
                        icon: Grid2x2,
                        active: false,
                        onSelect: () => void handleExportSpriteSheet(),
                      },
                      {
                        id: 'webm',
                        label: animRecording ? 'Gravando .webm...' : 'Gravar vídeo .webm',
                        icon: Video,
                        active: animRecording,
                        onSelect: handleExportWebm,
                      },
                    ]}
                  />
                </div>
              </div>

              {/* Desktop Transport & Keyframe Action Bar */}
              <div className="hidden md:flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <AccessibleTooltip content="Voltar ao início (0.0s)">
                    <button
                      type="button"
                      onClick={() => {
                        setAnimPlaying(false);
                        animDirRef.current = 1;
                        scrubToTime(0, true);
                      }}
                      aria-label="Voltar ao início"
                      className="p-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/15 text-white/80 hover:text-white"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>

                  <AccessibleTooltip content="Keyframe anterior">
                    <button
                      type="button"
                      onClick={() => jumpKeyframe(-1)}
                      aria-label="Keyframe anterior"
                      className="p-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/15 text-white/80 hover:text-white"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>

                  <AccessibleTooltip content={animPlaying ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)'}>
                    <button
                      type="button"
                      data-testid="anim-play-btn"
                      onClick={() => setAnimPlaying((p) => !p)}
                      disabled={!activeClipPreset && animKeyframes.length < 2}
                      aria-label={animPlaying ? 'Pausar animação' : 'Reproduzir animação'}
                      className="p-1.5 px-2.5 rounded-md bg-[var(--cg-accent)] text-black hover:opacity-90 disabled:opacity-40 font-bold"
                    >
                      {animPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                  </AccessibleTooltip>

                  <AccessibleTooltip content="Parar e zerar agulha">
                    <button
                      type="button"
                      onClick={() => {
                        setAnimPlaying(false);
                        animDirRef.current = 1;
                        scrubToTime(0, true);
                      }}
                      aria-label="Parar animação"
                      className="p-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/15 text-white/80 hover:text-white"
                    >
                      <Square className="w-3 h-3" />
                    </button>
                  </AccessibleTooltip>

                  <AccessibleTooltip content="Próximo Keyframe">
                    <button
                      type="button"
                      onClick={() => jumpKeyframe(1)}
                      aria-label="Próximo keyframe"
                      className="p-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/15 text-white/80 hover:text-white"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>

                  <div className="h-4 w-px bg-white/15 mx-1" />

                  <AccessibleTooltip content="Repetição contínua (Loop)">
                    <button
                      type="button"
                      onClick={() => setAnimLoop((v) => !v)}
                      aria-label="Alternar Loop"
                      className={`p-1.5 rounded-md border transition-colors ${
                        animLoop
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent)]/20 text-[var(--cg-accent)]'
                          : 'border-white/15 text-white/55 hover:text-white'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>

                  <AccessibleTooltip content="Modo Vai-e-Volta (Ping-Pong)">
                    <button
                      type="button"
                      onClick={() => setAnimPingPong((v) => !v)}
                      aria-label="Alternar Vai-e-Volta"
                      className={`p-1.5 rounded-md border transition-colors ${
                        animPingPong
                          ? 'border-cyan-400 bg-cyan-400/20 text-cyan-300'
                          : 'border-white/15 text-white/55 hover:text-white'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>

                  {/* Speed cycle button */}
                  <AccessibleTooltip content="Velocidade de reprodução (clique para alternar)">
                    <button
                      type="button"
                      onClick={() => {
                        const idx = SPEED_OPTIONS.indexOf(animSpeed as (typeof SPEED_OPTIONS)[number]);
                        const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
                        setAnimSpeed(next);
                      }}
                      aria-label="Velocidade da animação"
                      className="px-2 py-1 rounded-md border border-white/15 bg-white/5 hover:bg-white/15 font-mono text-[10px] text-white/90"
                    >
                      {animSpeed}×
                    </button>
                  </AccessibleTooltip>

                  <span className="ml-1 font-mono text-[11px] text-white/80 tabular-nums">
                    {animTime.toFixed(2)}s / {effectiveDuration.toFixed(2)}s
                  </span>
                  {activeClipPreset && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-semibold">
                      Clipe: {ANIMATION_PRESETS_3D.find((p) => p.id === activeClipPreset)?.label}
                    </span>
                  )}
                </div>

                {/* Keyframe CRUD & Video/Sprite Exports */}
                <div className="flex items-center gap-1">
                  <AccessibleTooltip content="Capturar pose atual como novo Keyframe">
                    <button
                      type="button"
                      onClick={handleAddKeyframe}
                      aria-label="Adicionar Keyframe"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--cg-accent)] text-black font-bold text-[10px] hover:opacity-90"
                    >
                      <Plus className="w-3 h-3" />
                      <span>KF</span>
                    </button>
                  </AccessibleTooltip>

                  <AccessibleTooltip content="Sobrescrever Keyframe selecionado com a pose atual">
                    <button
                      type="button"
                      disabled={!selectedKfId}
                      onClick={handleUpdateSelectedKeyframe}
                      aria-label="Atualizar Keyframe selecionado"
                      className="p-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/15 text-white/80 disabled:opacity-35"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>

                  <AccessibleTooltip content="Duplicar Keyframe selecionado">
                    <button
                      type="button"
                      disabled={!selectedKfId}
                      onClick={handleDuplicateSelectedKeyframe}
                      aria-label="Duplicar Keyframe"
                      className="p-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/15 text-white/80 disabled:opacity-35"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>

                  <AccessibleTooltip content="Excluir Keyframe selecionado">
                    <button
                      type="button"
                      disabled={!selectedKfId}
                      onClick={handleDeleteSelectedKeyframe}
                      aria-label="Excluir Keyframe"
                      className="p-1.5 rounded-md border border-white/15 bg-white/5 hover:border-red-400/50 hover:text-red-300 text-white/80 disabled:opacity-35"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>

                  <div className="h-4 w-px bg-white/15 mx-1" />

                  <AccessibleTooltip content="Exportar Sprite Sheet WebP (8 quadros animados)">
                    <button
                      type="button"
                      onClick={() => void handleExportSpriteSheet()}
                      aria-label="Exportar Sprite Sheet WebP"
                      className="p-1.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/15 text-white/85"
                    >
                      <Grid2x2 className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>

                  <AccessibleTooltip content={animRecording ? 'Gravando vídeo .webm...' : 'Gravar vídeo .webm da animação'}>
                    <button
                      type="button"
                      disabled={animRecording}
                      onClick={handleExportWebm}
                      aria-label="Exportar vídeo WebM"
                      className={`p-1.5 rounded-md border transition-colors ${
                        animRecording
                          ? 'border-red-400 bg-red-500/30 text-red-200'
                          : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                </div>
              </div>

              {/* Interactive Visual Keyframe Track & Scrubber */}
              <div className="space-y-1">
                {/* Time ruler ticks */}
                <div className="flex justify-between text-[9px] font-mono text-white/45 px-1 select-none">
                  {rulerTicks.map((tk, idx) => (
                    <span key={idx}>{tk.toFixed(1)}s</span>
                  ))}
                </div>

                {/* Scrubber Track with Draggable Diamond Keyframes */}
                <div
                  ref={timelineTrackRef}
                  onPointerDown={handleTrackPointerDown}
                  onPointerMove={handleTrackPointerMove}
                  onPointerUp={handleTrackPointerUp}
                  onPointerCancel={handleTrackPointerUp}
                  className="relative h-7 md:h-9 rounded-lg bg-[#141A26] border border-white/12 cursor-ew-resize select-none touch-none overflow-visible"
                >
                  {/* Subtle vertical grid guides */}
                  {rulerTicks.slice(1, -1).map((tk, idx) => (
                    <div
                      key={idx}
                      className="absolute top-0 bottom-0 w-px bg-white/8 pointer-events-none"
                      style={{ left: `${(tk / effectiveDuration) * 100}%` }}
                    />
                  ))}

                  {/* Center keyframe rail */}
                  <div className="absolute left-2 right-2 top-1/2 h-0.5 -translate-y-1/2 bg-white/12 rounded-full pointer-events-none" />

                  {/* Progress fill */}
                  <div
                    className="absolute left-0 top-0 bottom-0 bg-[var(--cg-accent)]/12 pointer-events-none rounded-l-lg"
                    style={{ width: `${Math.min(100, (animTime / effectiveDuration) * 100)}%` }}
                  />

                  {/* Diamond Keyframe Markers (shown when using custom/baked timeline) */}
                  {!activeClipPreset &&
                    animKeyframes.map((kf) => {
                      const pct = Math.max(0, Math.min(100, (kf.time / effectiveDuration) * 100));
                      const isSel = kf.id === selectedKfId;
                      return (
                        <AccessibleTooltip
                          key={kf.id}
                          content={`${kf.label} · ${kf.time.toFixed(2)}s (arraste para mover)`}
                        >
                          <button
                            type="button"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setAnimPlaying(false);
                              setSelectedKfId(kf.id);
                              draggingKfIdRef.current = kf.id;
                              timelineTrackRef.current?.setPointerCapture(e.pointerId);
                              scrubToTime(kf.time, true);
                            }}
                            aria-label={`Keyframe ${kf.label}`}
                            style={{ left: `${pct}%` }}
                            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 md:w-3.5 md:h-3.5 rotate-45 rounded-[2px] border transition-transform hover:scale-125 cursor-grab active:cursor-grabbing ${
                              isSel
                                ? 'bg-amber-400 border-white shadow-[0_0_8px_rgba(251,191,36,0.9)] z-20 scale-110'
                                : 'bg-cyan-400 border-[#0B0F17] z-10'
                            }`}
                          />
                        </AccessibleTooltip>
                      );
                    })}

                  {/* Playhead Needle */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[var(--cg-accent)] pointer-events-none z-30"
                    style={{ left: `${Math.min(100, (animTime / effectiveDuration) * 100)}%` }}
                  >
                    <div className="w-2 h-2 md:w-2.5 md:h-2.5 -ml-[3px] md:-ml-[4px] -mt-1 rounded-full bg-[var(--cg-accent)] border border-black shadow" />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Collapsible Inspector (Compact & Visual — mobile uses topbar trigger, zero floating FAB overlap) */}
        <CollapsibleInspectorPanel
          title="Estúdio 3D"
          side="right"
          widthClass="w-72"
          storageKey="odira_panel_3d"
          hideMobileTrigger
          mobileOpen={mobileInspectorOpen}
          onMobileOpenChange={setMobileInspectorOpen}
        >
          <div className="flex flex-col h-full text-[11px] md:text-xs">
            {/* Visual Icon Tabs with Tooltips */}
            <div className="grid grid-cols-4 border-b border-[var(--cg-border)] bg-[var(--cg-surface-soft)]">
              {(
                [
                  { id: 'pose', label: 'Pose & Juntas', icon: PersonStanding },
                  { id: 'animacao', label: 'Animação & Clipes', icon: Film },
                  { id: 'massa', label: 'Deformar & Proporções', icon: SlidersHorizontal },
                  { id: 'luz', label: 'Luz, Câmera & Fundo', icon: Sun },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <AccessibleTooltip key={id} content={label}>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectorTab(id);
                      if (id === 'animacao' && studioMode !== 'animacao') {
                        setStudioMode('animacao');
                      }
                    }}
                    aria-label={label}
                    className={`py-1.5 md:py-2.5 flex items-center justify-center transition-colors ${
                      inspectorTab === id
                        ? 'bg-[var(--cg-surface)] text-[var(--cg-accent)] border-b-2 border-[var(--cg-accent)]'
                        : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                </AccessibleTooltip>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {/* POSE TAB — Compact Sliders */}
              {inspectorTab === 'pose' && heroModel && (
                <>
                  {/* Active Joint Compact Control Box */}
                  {activeJointKey && (
                    <div className="p-2.5 rounded-lg border border-[var(--cg-accent)]/60 bg-[var(--cg-accent-soft)] space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[11px] text-[var(--cg-accent)] flex items-center gap-1">
                          <Crosshair className="w-3 h-3" />
                          {MANNEQUIN_JOINT_META[activeJointKey]?.label || activeJointKey}
                        </span>
                        <AccessibleTooltip content="Zerar rotação desta junta">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveClipPreset(null);
                              updateModel(heroModel.id, (m) => ({
                                ...m,
                                joints: { ...(m.joints || {}), [activeJointKey]: [0, 0, 0] },
                              }));
                            }}
                            aria-label="Zerar junta"
                            className="p-1 rounded border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                      </div>

                      {(['X', 'Y', 'Z'] as const).map((axis, ai) => {
                        const rot = heroModel.joints?.[activeJointKey] || [0, 0, 0];
                        const limits = MANNEQUIN_JOINT_META[activeJointKey];
                        const minVal = limits ? limits.min[ai] : -2.4;
                        const maxVal = limits ? limits.max[ai] : 2.4;
                        const axisColors = ['text-red-400', 'text-emerald-400', 'text-blue-400'];
                        return (
                          <div key={axis} className="flex items-center gap-1.5 h-5">
                            <span className={`w-3.5 font-mono text-[10px] font-bold ${axisColors[ai]}`}>
                              {axis}
                            </span>
                            <input
                              type="range"
                              min={minVal}
                              max={maxVal}
                              step={0.04}
                              value={rot[ai]}
                              aria-label={`${activeJointKey} eixo ${axis}`}
                              onChange={(e) => {
                                setActiveClipPreset(null);
                                const nextRot: [number, number, number] = [...rot];
                                nextRot[ai] = Number(e.target.value);
                                const clamped = clampMannequinJoint(activeJointKey, nextRot);
                                updateModel(heroModel.id, (m) => ({
                                  ...m,
                                  joints: { ...(m.joints || {}), [activeJointKey]: clamped },
                                }));
                              }}
                              className="flex-1 h-1 accent-[var(--cg-accent)] cursor-pointer"
                            />
                            <span className="w-8 font-mono text-[10px] text-right text-[var(--cg-ink-muted)] tabular-nums">
                              {radToDeg(rot[ai])}°
                            </span>
                          </div>
                        );
                      })}

                      {/* Articulated Hand Fingers when Wrist is selected */}
                      {(activeJointKey === 'leftWrist' || activeJointKey === 'rightWrist') && (() => {
                        const fSideKey = activeJointKey === 'leftWrist' ? 'leftFingers' : 'rightFingers';
                        const curFingers = heroModel[fSideKey] || HAND_FINGER_PRESETS.relaxada;
                        return (
                          <div className="pt-1.5 mt-1 border-t border-[var(--cg-border)] space-y-1">
                            <div className="flex flex-wrap gap-1">
                              {(Object.keys(HAND_FINGER_PRESETS) as Array<keyof typeof HAND_FINGER_PRESETS>).map((hp) => (
                                <button
                                  key={hp}
                                  type="button"
                                  onClick={() =>
                                    updateModel(heroModel.id, (m) => ({
                                      ...m,
                                      [fSideKey]: { ...HAND_FINGER_PRESETS[hp] },
                                    }))
                                  }
                                  className="px-1.5 py-0.5 rounded border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[10px] capitalize hover:border-[var(--cg-accent)]"
                                >
                                  {hp}
                                </button>
                              ))}
                            </div>
                            {(
                              [
                                ['polegar', 'Pol'],
                                ['indicador', 'Ind'],
                                ['medio', 'Méd'],
                                ['anelar', 'Ane'],
                                ['minimo', 'Mín'],
                              ] as const
                            ).map(([fk, fl]) => (
                              <div key={fk} className="flex items-center gap-1.5 h-4 text-[10px] text-[var(--cg-ink-muted)]">
                                <span className="w-7 font-medium">{fl}</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={fk === 'polegar' ? 95 : 105}
                                  step={1}
                                  value={curFingers[fk] ?? 15}
                                  onChange={(e) => {
                                    const val = Math.max(0, Math.min(fk === 'polegar' ? 95 : 105, Number(e.target.value)));
                                    updateModel(heroModel.id, (m) => ({
                                      ...m,
                                      [fSideKey]: { ...curFingers, [fk]: val },
                                    }));
                                  }}
                                  className="flex-1 h-1 accent-[var(--cg-accent)]"
                                />
                                <span className="w-7 font-mono text-right tabular-nums">{curFingers[fk] ?? 15}°</span>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Quick Static Poses */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)]">
                        Poses base
                      </span>
                      <div className="flex items-center gap-1">
                        <AccessibleTooltip content="Restaurar pose original do modelo (A-Pose)">
                          <button
                            type="button"
                            onClick={() => {
                              setAnimPlaying(false);
                              setActiveClipPreset(null);
                              setCurrentRootY(0);
                              setCurrentRootYaw(0);
                              updateModel(heroModel.id, (m) => ({
                                ...m,
                                joints: getRigResetPose('apose'),
                              }));
                            }}
                            className="px-1.5 py-0.5 rounded border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] text-[10px] font-medium"
                          >
                            A-Pose
                          </button>
                        </AccessibleTooltip>
                        <AccessibleTooltip content="Posicionar braços em T-Pose">
                          <button
                            type="button"
                            onClick={() => {
                              setAnimPlaying(false);
                              setActiveClipPreset(null);
                              setCurrentRootY(0);
                              setCurrentRootYaw(0);
                              updateModel(heroModel.id, (m) => ({
                                ...m,
                                joints: getRigResetPose('tpose'),
                              }));
                            }}
                            className="px-1.5 py-0.5 rounded border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] text-[10px] font-medium"
                          >
                            T-Pose
                          </button>
                        </AccessibleTooltip>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(MANNEQUIN_BODY_PRESETS) as Array<keyof typeof MANNEQUIN_BODY_PRESETS>).map(
                        (preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setAnimPlaying(false);
                              setActiveClipPreset(null);
                              setCurrentRootY(0);
                              setCurrentRootYaw(0);
                              updateModel(heroModel.id, (m) => ({
                                ...m,
                                joints: structuredClone(MANNEQUIN_BODY_PRESETS[preset]),
                              }));
                            }}
                            className="px-2 py-0.5 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] text-[11px] capitalize"
                          >
                            {preset}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Clean Compact Joint Selector Grid (click any part to adjust its compact X/Y/Z sliders above) */}
                  <div className="space-y-2 pt-2 border-t border-[var(--cg-border)]">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)]">
                      Partes do Corpo
                    </div>
                    {JOINT_SECTIONS.map((sec) => (
                      <div key={sec.title} className="space-y-1">
                        <div className="text-[10px] font-medium text-[var(--cg-ink-muted)]">{sec.title}</div>
                        <div className="grid grid-cols-2 gap-1">
                          {sec.joints.map((j) => {
                            const rot = heroModel.joints?.[j.key] || [0, 0, 0];
                            const isActive = j.key === activeJointKey;
                            const isRotated =
                              Math.abs(rot[0]) > 0.04 || Math.abs(rot[1]) > 0.04 || Math.abs(rot[2]) > 0.04;
                            return (
                              <button
                                key={j.key}
                                type="button"
                                onClick={() => setActiveJointKey(j.key)}
                                className={`px-2 py-1 rounded-md text-left flex items-center justify-between transition-colors border ${
                                  isActive
                                    ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)] text-[var(--cg-accent)] font-semibold'
                                    : 'bg-[var(--cg-surface-soft)] border-transparent hover:border-[var(--cg-border)] text-[var(--cg-ink)]'
                                }`}
                              >
                                <span className="text-[11px] truncate">{j.short}</span>
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isActive
                                      ? 'bg-[var(--cg-accent)]'
                                      : isRotated
                                      ? 'bg-emerald-400'
                                      : 'bg-white/15'
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* ANIMATION TAB — Dedicated Animation Clips, Keyframe Curves & Root Motion */}
              {inspectorTab === 'animacao' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)]">
                        Clipes Prontos
                      </span>
                      {activeClipPreset && (
                        <AccessibleTooltip content="Converter clipe atual em keyframes editáveis na timeline">
                          <button
                            type="button"
                            onClick={() => handleSelectClipPreset(activeClipPreset, true)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--cg-accent)] text-black text-[10px] font-bold hover:opacity-90"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>Editar KFs</span>
                          </button>
                        </AccessibleTooltip>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {ANIMATION_PRESETS_3D.map((clip) => {
                        const active = activeClipPreset === clip.id;
                        return (
                          <AccessibleTooltip
                            key={clip.id}
                            content={`Reproduzir ${clip.label} (${clip.duration}s) · Duplo clique converte em Keyframes`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectClipPreset(clip.id, false)}
                              onDoubleClick={() => handleSelectClipPreset(clip.id, true)}
                              className={`px-1.5 py-1.5 rounded-md border text-[10px] font-medium truncate transition-colors ${
                                active
                                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent)] font-semibold'
                                  : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]'
                              }`}
                            >
                              {clip.label}
                            </button>
                          </AccessibleTooltip>
                        );
                      })}
                    </div>
                  </div>

                  {/* Root Motion & Duration Compact Sliders */}
                  <div className="pt-2 border-t border-[var(--cg-border)] space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)]">
                      Movimento Raiz & Tempo
                    </div>

                    <div className="flex items-center gap-2 h-5">
                      <span className="w-14 text-[10px] text-[var(--cg-ink-muted)]">Altura Y</span>
                      <input
                        type="range"
                        min={-0.45}
                        max={0.6}
                        step={0.01}
                        value={currentRootY}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setCurrentRootY(val);
                          if (selectedKfId) {
                            setAnimKeyframes((prev) =>
                              prev.map((kf) => (kf.id === selectedKfId ? { ...kf, rootY: val } : kf))
                            );
                          }
                        }}
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                      <span className="w-10 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                        {currentRootY.toFixed(2)}m
                      </span>
                    </div>

                    <div className="flex items-center gap-2 h-5">
                      <span className="w-14 text-[10px] text-[var(--cg-ink-muted)]">Giro 360°</span>
                      <input
                        type="range"
                        min={-Math.PI}
                        max={Math.PI}
                        step={0.05}
                        value={currentRootYaw}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setCurrentRootYaw(val);
                          if (selectedKfId) {
                            setAnimKeyframes((prev) =>
                              prev.map((kf) => (kf.id === selectedKfId ? { ...kf, rootYaw: val } : kf))
                            );
                          }
                        }}
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                      <span className="w-10 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                        {radToDeg(currentRootYaw)}°
                      </span>
                    </div>

                    {!activeClipPreset && (
                      <div className="flex items-center gap-2 h-5">
                        <span className="w-14 text-[10px] text-[var(--cg-ink-muted)]">Duração</span>
                        <input
                          type="range"
                          min={0.6}
                          max={6.0}
                          step={0.1}
                          value={animDuration}
                          onChange={(e) => setAnimDuration(Number(e.target.value))}
                          className="flex-1 h-1 accent-[var(--cg-accent)]"
                        />
                        <span className="w-10 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                          {animDuration.toFixed(1)}s
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Selected Keyframe Easing Curve Picker */}
                  {!activeClipPreset && selectedKeyframe && (
                    <div className="pt-2 border-t border-[var(--cg-border)] space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-amber-400">
                          Curva · {selectedKeyframe.label}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--cg-ink-muted)]">
                          {selectedKeyframe.time.toFixed(2)}s
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {EASING_OPTIONS.map((opt) => {
                          const isSel = selectedKeyframe.easing === opt.id;
                          return (
                            <AccessibleTooltip key={opt.id} content={`Curva ${opt.label}`}>
                              <button
                                type="button"
                                onClick={() =>
                                  setAnimKeyframes((prev) =>
                                    prev.map((kf) =>
                                      kf.id === selectedKeyframe.id ? { ...kf, easing: opt.id } : kf
                                    )
                                  )
                                }
                                aria-label={`Curva ${opt.label}`}
                                className={`flex flex-col items-center gap-0.5 py-1.5 rounded-md border transition-colors ${
                                  isSel
                                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent)]'
                                    : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                                }`}
                              >
                                <svg viewBox="0 0 16 16" className="w-4 h-4 fill-none stroke-current stroke-[1.8]">
                                  <path d={opt.path} strokeLinecap="round" />
                                </svg>
                                <span className="text-[9px] font-medium">{opt.label}</span>
                              </button>
                            </AccessibleTooltip>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Compact Keyframe List */}
                  {!activeClipPreset && (
                    <div className="pt-2 border-t border-[var(--cg-border)] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)]">
                          Keyframes ({animKeyframes.length})
                        </span>
                        <AccessibleTooltip content="Limpar keyframes e iniciar do zero">
                          <button
                            type="button"
                            onClick={() => {
                              setAnimPlaying(false);
                              setAnimKeyframes([]);
                              setSelectedKfId(null);
                            }}
                            aria-label="Limpar keyframes"
                            className="text-[10px] text-[var(--cg-ink-muted)] hover:text-[#FCA5A5]"
                          >
                            Limpar
                          </button>
                        </AccessibleTooltip>
                      </div>
                      <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                        {animKeyframes.map((kf) => {
                          const isSel = kf.id === selectedKfId;
                          return (
                            <div
                              key={kf.id}
                              onClick={() => {
                                setAnimPlaying(false);
                                setSelectedKfId(kf.id);
                                scrubToTime(kf.time, true);
                              }}
                              className={`flex items-center justify-between px-2 py-1 rounded-md cursor-pointer border text-[11px] ${
                                isSel
                                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-ink)]'
                                  : 'border-transparent bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                              }`}
                            >
                              <span className="truncate font-medium">{kf.label}</span>
                              <span className="font-mono text-[10px] tabular-nums">{kf.time.toFixed(2)}s</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* DEFORMAR & PROPORÇÕES TAB — Clean, Focused Zone Controls */}
              {inspectorTab === 'massa' && heroModel && (() => {
                const curDeform = resolveMannequinDeform(heroModel);
                const facePointsOn = heroModel.showFacePoints !== false;

                const updateDeformField = (field: keyof MannequinDeform, value: number) => {
                  applyDeformUpdate(heroModel.id, { ...curDeform, [field]: value });
                };

                const zoneSliders: Record<
                  DeformZoneId,
                  Array<{ field: keyof MannequinDeform; label: string; min: number; max: number }>
                > = {
                  head: [
                    { field: 'headWidth', label: 'Largura', min: 0.55, max: 1.65 },
                    { field: 'headHeight', label: 'Altura', min: 0.55, max: 1.65 },
                  ],
                  shoulders: [{ field: 'shoulders', label: 'Largura', min: 0.6, max: 1.6 }],
                  torso: [
                    { field: 'torsoWidth', label: 'Largura', min: 0.6, max: 1.6 },
                    { field: 'torsoLength', label: 'Altura', min: 0.7, max: 1.45 },
                    { field: 'waist', label: 'Cintura', min: 0.6, max: 1.55 },
                  ],
                  arms: [
                    { field: 'armsThickness', label: 'Volume', min: 0.55, max: 1.65 },
                    { field: 'armsLength', label: 'Comprim.', min: 0.65, max: 1.45 },
                  ],
                  hips: [
                    { field: 'hips', label: 'Largura', min: 0.6, max: 1.6 },
                    { field: 'waist', label: 'Cintura', min: 0.6, max: 1.55 },
                  ],
                  legs: [
                    { field: 'legsThickness', label: 'Volume', min: 0.55, max: 1.65 },
                    { field: 'legsLength', label: 'Comprim.', min: 0.65, max: 1.45 },
                  ],
                };

                return (
                  <div className="space-y-3" data-testid="deform-panel">
                    {/* Presets & Reset */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)]">
                          Deformação Rápida
                        </span>
                        <AccessibleTooltip content="Restaurar proporções padrão (100%)">
                          <button
                            type="button"
                            data-testid="deform-reset-btn"
                            onClick={() => applyDeformUpdate(heroModel.id, { ...DEFAULT_MANNEQUIN_DEFORM })}
                            aria-label="Restaurar proporções padrão"
                            className="p-1 rounded border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {MANNEQUIN_DEFORM_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            data-testid={`deform-preset-${preset.id}`}
                            onClick={() => applyDeformUpdate(heroModel.id, { ...preset.deform })}
                            className="px-1.5 py-1 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] text-[10px] font-medium text-[var(--cg-ink)] truncate"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Zone Selector (synced when clicking/dragging on the 3D mannequin) */}
                    <div className="space-y-1.5 pt-2 border-t border-[var(--cg-border)]">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)]">
                          Parte do Corpo
                        </span>
                        {studioMode !== 'deformar' && (
                          <button
                            type="button"
                            onClick={() => switchStudioMode('deformar')}
                            className="text-[10px] text-[var(--cg-accent)] hover:underline"
                          >
                            Arrastar no 3D
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(Object.keys(DEFORM_ZONE_LABELS) as DeformZoneId[]).map((zoneId) => {
                          const active = activeDeformZone === zoneId;
                          return (
                            <button
                              key={zoneId}
                              type="button"
                              data-testid={`deform-zone-${zoneId}`}
                              onClick={() => setActiveDeformZone(zoneId)}
                              className={`px-2 py-1 rounded-md border text-[11px] transition-colors ${
                                active
                                  ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)] text-[var(--cg-accent)] font-semibold'
                                  : 'bg-[var(--cg-surface-soft)] border-transparent hover:border-[var(--cg-border)] text-[var(--cg-ink)]'
                              }`}
                            >
                              {DEFORM_ZONE_LABELS[zoneId]}
                            </button>
                          );
                        })}
                      </div>

                      {/* Focused Active Zone Sliders (1-3 sliders max) */}
                      <div className="p-2.5 rounded-lg border border-[var(--cg-accent)]/50 bg-[var(--cg-accent-soft)] space-y-1.5">
                        <div className="text-[11px] font-semibold text-[var(--cg-accent)]">
                          {DEFORM_ZONE_LABELS[activeDeformZone]}
                        </div>
                        {zoneSliders[activeDeformZone].map((ctrl) => {
                          const val = curDeform[ctrl.field];
                          return (
                            <div key={ctrl.field} className="flex items-center gap-2 h-5">
                              <span className="w-14 text-[10px] text-[var(--cg-ink-muted)]">{ctrl.label}</span>
                              <input
                                type="range"
                                min={ctrl.min}
                                max={ctrl.max}
                                step={0.02}
                                value={val}
                                aria-label={`${DEFORM_ZONE_LABELS[activeDeformZone]} ${ctrl.label}`}
                                onChange={(e) => updateDeformField(ctrl.field, Number(e.target.value))}
                                className="flex-1 h-1 accent-[var(--cg-accent)] cursor-pointer"
                              />
                              <span className="w-9 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                                {Math.round(val * 100)}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Global Height & Clay Color */}
                    <div className="pt-2 border-t border-[var(--cg-border)] space-y-2">
                      <div className="flex items-center gap-2 h-5">
                        <span className="w-14 text-[11px] text-[var(--cg-ink-muted)]">Estatura</span>
                        <input
                          type="range"
                          min={0.65}
                          max={1.45}
                          step={0.02}
                          value={curDeform.height}
                          aria-label="Estatura geral do manequim"
                          onChange={(e) => updateDeformField('height', Number(e.target.value))}
                          className="flex-1 h-1 accent-[var(--cg-accent)] cursor-pointer"
                        />
                        <span className="w-9 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                          {Math.round(curDeform.height * 100)}%
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-[var(--cg-ink-muted)]">Pontos Faciais</span>
                        <button
                          type="button"
                          data-testid="toggle-face-points-btn"
                          onClick={() =>
                            updateModel(heroModel.id, (m) => ({ ...m, showFacePoints: !facePointsOn }))
                          }
                          aria-label="Olhos, nariz e boca"
                          className={`px-2 py-0.5 rounded border text-[10px] font-medium transition-colors ${
                            facePointsOn
                              ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)] text-[var(--cg-accent)]'
                              : 'bg-[var(--cg-surface-soft)] border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                          }`}
                        >
                          {facePointsOn ? 'Visível' : 'Oculto'}
                        </button>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-[var(--cg-ink-muted)]">Cor da argila</span>
                        <input
                          type="color"
                          value={heroModel.color || '#DFD7C8'}
                          onChange={(e) =>
                            updateModel(heroModel.id, (m) => ({ ...m, color: e.target.value }))
                          }
                          aria-label="Cor da argila do manequim"
                          className="w-7 h-6 rounded cursor-pointer border border-[var(--cg-border)]"
                        />
                      </div>

                      {/* Local GLB Model Swap */}
                      <div className="pt-1.5 border-t border-[var(--cg-border)]/60 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-[var(--cg-ink-muted)] truncate" title={customGlbName}>
                            Modelo: <strong className="text-[var(--cg-ink)]">{customGlbName}</strong>
                          </span>
                          {mappedBoneCount > 0 && (
                            <span className="text-[9px] font-mono text-[var(--cg-ink-muted)] shrink-0">
                              {mappedBoneCount} ossos
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => glbFileInputRef.current?.click()}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] text-[10px] font-medium text-[var(--cg-ink)] transition-colors"
                          >
                            <Upload className="w-3 h-3 text-[var(--cg-accent)]" />
                            <span>Carregar outro .glb local</span>
                          </button>
                          {customGlbUrl && (
                            <AccessibleTooltip content="Voltar ao manequim padrão">
                              <button
                                type="button"
                                onClick={handleRestoreDefaultGlb}
                                aria-label="Restaurar manequim padrão"
                                className="p-1 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            </AccessibleTooltip>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expressão Facial (Estudo) */}
                    <div className="pt-2 border-t border-[var(--cg-border)] space-y-2.5">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)] block">
                        Expressão Facial (Estudo)
                      </span>

                      <div className="space-y-1">
                        <div className="grid grid-cols-3 gap-1">
                          {MANNEQUIN_EXPRESSION_PRESETS.map((expr) => {
                            const active = (heroModel.expression ?? 'neutro') === expr.id;
                            return (
                              <button
                                key={expr.id}
                                type="button"
                                onClick={() =>
                                  updateModel(heroModel.id, (m) => ({ ...m, expression: expr.id }))
                                }
                                className={`px-1.5 py-1 rounded border text-[10px] font-medium transition-colors ${
                                  active
                                    ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)] text-[var(--cg-accent)]'
                                    : 'bg-[var(--cg-surface-soft)] border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                                }`}
                              >
                                {expr.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* LUZ & CÂMERA TAB */}
              {inspectorTab === 'luz' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)] flex items-center gap-1">
                        <Sun className="w-3 h-3 text-amber-400" /> Luz Principal
                      </span>
                      <AccessibleTooltip content="Mostrar ou ocultar esfera de referência da luz na cena">
                        <button
                          type="button"
                          onClick={() => setShowLightRef((v) => !v)}
                          aria-label="Alternar esfera de luz"
                          className={`p-1 rounded border ${
                            showLightRef
                              ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                              : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                          }`}
                        >
                          <Lightbulb className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                    </div>

                    <div className="flex items-center gap-2 h-5">
                      <span className="w-14 text-[10px] text-[var(--cg-ink-muted)]">Azimute</span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        value={sceneData.lightAzimuth}
                        onChange={(e) =>
                          onUpdateScene({ ...sceneData, lightAzimuth: Number(e.target.value) })
                        }
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                      <span className="w-9 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                        {sceneData.lightAzimuth}°
                      </span>
                    </div>

                    <div className="flex items-center gap-2 h-5">
                      <span className="w-14 text-[10px] text-[var(--cg-ink-muted)]">Elevação</span>
                      <input
                        type="range"
                        min={5}
                        max={89}
                        value={sceneData.lightElevation}
                        onChange={(e) =>
                          onUpdateScene({ ...sceneData, lightElevation: Number(e.target.value) })
                        }
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                      <span className="w-9 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                        {sceneData.lightElevation}°
                      </span>
                    </div>

                    <div className="flex items-center gap-2 h-5">
                      <span className="w-14 text-[10px] text-[var(--cg-ink-muted)]">Força</span>
                      <input
                        type="range"
                        min={0.2}
                        max={3.0}
                        step={0.1}
                        value={sceneData.lightIntensity}
                        onChange={(e) =>
                          onUpdateScene({ ...sceneData, lightIntensity: Number(e.target.value) })
                        }
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                      <span className="w-9 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                        {sceneData.lightIntensity.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 h-5">
                      <span className="w-14 text-[10px] text-[var(--cg-ink-muted)]">Kelvin</span>
                      <input
                        type="range"
                        min={2700}
                        max={9500}
                        step={100}
                        value={sceneData.keyLightTemp ?? 5500}
                        onChange={(e) =>
                          onUpdateScene({ ...sceneData, keyLightTemp: Number(e.target.value) })
                        }
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                      <span className="w-9 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                        {sceneData.keyLightTemp ?? 5500}K
                      </span>
                    </div>
                  </div>

                  {/* Fill & Rim Compact Controls */}
                  <div className="pt-2 border-t border-[var(--cg-border)] space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)]">
                      Fill & Contraluz
                    </div>
                    <div className="flex items-center gap-2 h-5">
                      <span className="w-10 text-[10px] text-[var(--cg-ink-muted)]">Fill</span>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={sceneData.fillLightIntensity ?? 0.55}
                        onChange={(e) =>
                          onUpdateScene({ ...sceneData, fillLightIntensity: Number(e.target.value) })
                        }
                        aria-label="Intensidade Fill"
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                      <input
                        type="range"
                        min={2700}
                        max={9500}
                        step={100}
                        value={sceneData.fillLightTemp ?? 6500}
                        onChange={(e) =>
                          onUpdateScene({ ...sceneData, fillLightTemp: Number(e.target.value) })
                        }
                        aria-label="Kelvin Fill"
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                    </div>
                    <div className="flex items-center gap-2 h-5">
                      <span className="w-10 text-[10px] text-[var(--cg-ink-muted)]">Rim</span>
                      <input
                        type="range"
                        min={0}
                        max={2.4}
                        step={0.05}
                        value={sceneData.rimLightIntensity ?? 0.72}
                        onChange={(e) =>
                          onUpdateScene({ ...sceneData, rimLightIntensity: Number(e.target.value) })
                        }
                        aria-label="Intensidade Rim"
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                      <input
                        type="range"
                        min={2700}
                        max={9500}
                        step={100}
                        value={sceneData.rimLightTemp ?? 8000}
                        onChange={(e) =>
                          onUpdateScene({ ...sceneData, rimLightTemp: Number(e.target.value) })
                        }
                        aria-label="Kelvin Rim"
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-[var(--cg-ink-muted)]">Fundo</span>
                      <input
                        type="color"
                        value={sceneData.bgColor}
                        onChange={(e) => onUpdateScene({ ...sceneData, bgColor: e.target.value })}
                        aria-label="Cor de fundo 3D"
                        className="w-7 h-6 rounded cursor-pointer border border-[var(--cg-border)]"
                      />
                    </div>
                  </div>

                  {/* Camera Presets & FOV */}
                  <div className="pt-2 border-t border-[var(--cg-border)] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)] flex items-center gap-1">
                        <Camera className="w-3 h-3 text-[var(--cg-accent)]" /> Câmera
                      </span>
                      <AccessibleTooltip content="Salvar ângulo atual da câmera">
                        <button
                          type="button"
                          onClick={() => {
                            const cam = cameraRef.current;
                            const ctrl = controlsRef.current;
                            if (!cam || !ctrl) return;
                            setSavedCameras((prev) => [
                              ...prev,
                              {
                                id: generateId('cam'),
                                label: `Câm ${prev.length + 1}`,
                                position: [cam.position.x, cam.position.y, cam.position.z],
                                target: [ctrl.target.x, ctrl.target.y, ctrl.target.z],
                                fov: cameraFov,
                              },
                            ]);
                            onNotify('Ângulo salvo.');
                          }}
                          aria-label="Salvar ângulo de câmera"
                          className="p-1 rounded border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
                        >
                          <Bookmark className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {CAMERA_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyCameraPreset(preset)}
                          className="px-2 py-0.5 rounded border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[10px] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 h-5">
                      <span className="w-10 text-[10px] text-[var(--cg-ink-muted)]">FOV</span>
                      <input
                        type="range"
                        min={20}
                        max={90}
                        value={cameraFov}
                        onChange={(e) => setCameraFov(Number(e.target.value))}
                        className="flex-1 h-1 accent-[var(--cg-accent)]"
                      />
                      <span className="w-8 font-mono text-[10px] text-right tabular-nums text-[var(--cg-ink-muted)]">
                        {cameraFov}°
                      </span>
                    </div>
                    {savedCameras.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {savedCameras.map((slot) => (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => {
                              const cam = cameraRef.current;
                              const ctrl = controlsRef.current;
                              if (!cam || !ctrl) return;
                              cam.position.set(...slot.position);
                              ctrl.target.set(...slot.target);
                              setCameraFov(slot.fov);
                              ctrl.update();
                              requestRender();
                            }}
                            className="px-2 py-0.5 rounded border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[10px] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
                          >
                            {slot.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 2D Reference Plane */}
                  <div className="pt-2 border-t border-[var(--cg-border)] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)] flex items-center gap-1">
                        <ImageIcon className="w-3 h-3 text-[var(--cg-accent)]" /> Plano 2D
                      </span>
                      <div className="flex items-center gap-1">
                        <AccessibleTooltip content={refPlaneUrl ? 'Trocar imagem de fundo' : 'Importar imagem de referência 2D'}>
                          <button
                            type="button"
                            onClick={() => refPlaneFileRef.current?.click()}
                            aria-label="Importar imagem de referência 2D"
                            className="p-1 rounded border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)]"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                        {refPlaneUrl && (
                          <AccessibleTooltip content="Remover plano de referência 2D">
                            <button
                              type="button"
                              onClick={() => setRefPlaneUrl(null)}
                              aria-label="Remover imagem de referência 2D"
                              className="p-1 rounded border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[#FCA5A5]"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        )}
                      </div>
                    </div>
                    <input
                      ref={refPlaneFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') setRefPlaneUrl(reader.result);
                          };
                          reader.readAsDataURL(f);
                        }
                        e.target.value = '';
                      }}
                    />
                    {refPlaneUrl && (
                      <div className="flex items-center gap-2 h-5">
                        <span className="w-14 text-[10px] text-[var(--cg-ink-muted)]">Opacidade</span>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={refPlaneOpacity}
                          onChange={(e) => setRefPlaneOpacity(Number(e.target.value))}
                          className="flex-1 h-1 accent-[var(--cg-accent)]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </CollapsibleInspectorPanel>
      </div>
    </div>
  );
}
