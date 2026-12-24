import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Box,
  Download,
  Film,
  Grid2x2,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { AccessibleTooltip } from '../../../../shared/ui';
import { canvasToWebpBlob, downloadImageAsWebp } from '../../../../shared/utils/mediaConvert';

export interface IkTargetVec3 {
  x: number;
  y: number;
  z: number;
}

export interface MannequinPose {
  id: string;
  name: string;
  color: string;
  posX: number;
  posZ: number;
  rotY: number;
  leftHand: IkTargetVec3;
  rightHand: IkTargetVec3;
  leftFoot: IkTargetVec3;
  rightFoot: IkTargetVec3;
}

export interface Studio3DProp {
  id: string;
  name: string;
  shape: 'box' | 'sphere' | 'cylinder' | 'cone';
  x: number;
  y: number;
  z: number;
  scale: number;
  color: string;
}

export interface Keyframe3D {
  id: string;
  timeSec: number;
  mannequins: MannequinPose[];
  cameraAngle: number;
  cameraHeight: number;
}

export interface Studio3DViewProps {
  onNotify?: (msg: string) => void;
  onExportSpriteSheet?: (blob: Blob, name: string) => void;
}

function makeDefaultMannequin(index: number): MannequinPose {
  const colors = ['#818cf8', '#f472b6', '#34d399', '#fbbf24'];
  return {
    id: `man_${Date.now().toString(36)}_${index}`,
    name: `Manequim ${index + 1}`,
    color: colors[index % colors.length],
    posX: index === 0 ? 0 : (index % 2 === 1 ? 1.6 : -1.6),
    posZ: 0,
    rotY: 0,
    leftHand: { x: -0.75, y: 1.35, z: 0.25 },
    rightHand: { x: 0.75, y: 1.55, z: 0.3 },
    leftFoot: { x: -0.25, y: 0.05, z: 0 },
    rightFoot: { x: 0.25, y: 0.05, z: 0.1 },
  };
}

/**
 * Analytic 2-bone Inverse Kinematics solver in 3D space.
 * Returns the mid-joint (elbow/knee) position given root, target, bone lengths, and pole hint.
 */
function solveTwoBoneIk(
  root: THREE.Vector3,
  target: THREE.Vector3,
  len1: number,
  len2: number,
  poleDir: THREE.Vector3
): { mid: THREE.Vector3; end: THREE.Vector3 } {
  const diff = new THREE.Vector3().subVectors(target, root);
  const maxDist = Math.max(0.001, len1 + len2 - 0.005);
  const minDist = Math.abs(len1 - len2) + 0.005;
  const dist = Math.max(minDist, Math.min(maxDist, diff.length()));
  const dir = diff.lengthSq() > 1e-6 ? diff.clone().normalize() : new THREE.Vector3(0, -1, 0);

  const cosAngle = Math.max(
    -1,
    Math.min(1, (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist))
  );
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));

  const bendAxis = new THREE.Vector3().crossVectors(dir, poleDir);
  if (bendAxis.lengthSq() < 1e-5) bendAxis.set(1, 0, 0);
  bendAxis.normalize();
  const ortho = new THREE.Vector3().crossVectors(bendAxis, dir).normalize();

  const mid = root
    .clone()
    .addScaledVector(dir, len1 * cosAngle)
    .addScaledVector(ortho, len1 * sinAngle);
  const end = root.clone().addScaledVector(dir, dist);
  return { mid, end };
}

function orientLimbCylinder(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const diff = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.01, diff.length());
  mesh.position.copy(mid);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
}

function lerpVec3(a: IkTargetVec3, b: IkTargetVec3, t: number): IkTargetVec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

export function Studio3DView({ onNotify, onExportSpriteSheet }: Studio3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);

  const [mannequins, setMannequins] = useState<MannequinPose[]>(() => [makeDefaultMannequin(0)]);
  const [selectedId, setSelectedId] = useState<string>(() => mannequins[0]?.id || '');
  const [activeLimb, setActiveLimb] = useState<'leftHand' | 'rightHand' | 'leftFoot' | 'rightFoot'>('rightHand');
  const [propsList, setPropsList] = useState<Studio3DProp[]>([]);
  const [celShading, setCelShading] = useState<boolean>(true);
  const [outlineThickness, setOutlineThickness] = useState<number>(0.035);
  const [cameraAngle, setCameraAngle] = useState<number>(0.45);
  const [cameraHeight, setCameraHeight] = useState<number>(2.1);

  const [keyframes, setKeyframes] = useState<Keyframe3D[]>([]);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playTime, setPlayTime] = useState<number>(0);
  const [recording, setRecording] = useState<boolean>(false);

  const selectedMannequin =
    mannequins.find((m) => m.id === selectedId) || mannequins[0] || null;

  // Initialize Three.js Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0f19');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      100
    );
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x1e293b, 0.9);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 1.3);
    dir.position.set(4, 7, 5);
    scene.add(dir);

    const grid = new THREE.GridHelper(10, 20, 0x4f46e5, 0x1e293b);
    scene.add(grid);

    const dynGroup = new THREE.Group();
    scene.add(dynGroup);
    dynamicGroupRef.current = dynGroup;

    const ro = new ResizeObserver(() => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    });
    ro.observe(container);

    let rafId = 0;
    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop);
      renderer.render(scene, camera);
    };
    renderLoop();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.dispose();
    };
  }, []);

  // Rebuild dynamic mannequins (with 2-bone IK + optional Cel-Shading outline) and props
  useEffect(() => {
    const group = dynamicGroupRef.current;
    const camera = cameraRef.current;
    if (!group || !camera) return;

    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }

    camera.position.set(Math.sin(cameraAngle) * 5.2, cameraHeight, Math.cos(cameraAngle) * 5.2);
    camera.lookAt(0, 1.15, 0);

    const makeMat = (hex: string) =>
      celShading
        ? new THREE.MeshToonMaterial({ color: hex })
        : new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45, metalness: 0.15 });

    const outlineMat = new THREE.MeshBasicMaterial({
      color: 0x05070c,
      side: THREE.BackSide,
    });

    const addWithOutline = (parent: THREE.Object3D, mesh: THREE.Mesh) => {
      parent.add(mesh);
      if (celShading && outlineThickness > 0.001) {
        const out = new THREE.Mesh(mesh.geometry, outlineMat);
        out.position.copy(mesh.position);
        out.quaternion.copy(mesh.quaternion);
        out.scale.copy(mesh.scale).multiplyScalar(1 + outlineThickness * 2.5);
        parent.add(out);
      }
    };

    const cylGeo = new THREE.CylinderGeometry(0.065, 0.055, 1, 12);
    const jointGeo = new THREE.SphereGeometry(0.075, 12, 12);
    const handleGeo = new THREE.OctahedronGeometry(0.09);

    for (const m of mannequins) {
      const root = new THREE.Group();
      root.position.set(m.posX, 0, m.posZ);
      root.rotation.y = m.rotY;

      const bodyMat = makeMat(m.color);
      const handleMat = new THREE.MeshBasicMaterial({
        color: m.id === selectedId ? 0xfbbf24 : 0x38bdf8,
      });

      // Torso & Head
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.52, 8, 14), bodyMat);
      torso.position.set(0, 1.28, 0);
      addWithOutline(root, torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), bodyMat);
      head.position.set(0, 1.85, 0);
      addWithOutline(root, head);

      // 4 Limbs solved by 2-bone IK
      const limbs: Array<{
        rootPos: THREE.Vector3;
        target: IkTargetVec3;
        l1: number;
        l2: number;
        pole: THREE.Vector3;
      }> = [
        {
          rootPos: new THREE.Vector3(-0.28, 1.56, 0),
          target: m.leftHand,
          l1: 0.38,
          l2: 0.36,
          pole: new THREE.Vector3(-0.6, 0, -0.5),
        },
        {
          rootPos: new THREE.Vector3(0.28, 1.56, 0),
          target: m.rightHand,
          l1: 0.38,
          l2: 0.36,
          pole: new THREE.Vector3(0.6, 0, -0.5),
        },
        {
          rootPos: new THREE.Vector3(-0.15, 0.92, 0),
          target: m.leftFoot,
          l1: 0.46,
          l2: 0.45,
          pole: new THREE.Vector3(0, 0, 1),
        },
        {
          rootPos: new THREE.Vector3(0.15, 0.92, 0),
          target: m.rightFoot,
          l1: 0.46,
          l2: 0.45,
          pole: new THREE.Vector3(0, 0, 1),
        },
      ];

      for (const limb of limbs) {
        const tgtVec = new THREE.Vector3(limb.target.x, limb.target.y, limb.target.z);
        const { mid, end } = solveTwoBoneIk(limb.rootPos, tgtVec, limb.l1, limb.l2, limb.pole);

        const upper = new THREE.Mesh(cylGeo, bodyMat);
        orientLimbCylinder(upper, limb.rootPos, mid);
        addWithOutline(root, upper);

        const lower = new THREE.Mesh(cylGeo, bodyMat);
        orientLimbCylinder(lower, mid, end);
        addWithOutline(root, lower);

        const joint = new THREE.Mesh(jointGeo, bodyMat);
        joint.position.copy(mid);
        root.add(joint);

        const handle = new THREE.Mesh(handleGeo, handleMat);
        handle.position.copy(end);
        root.add(handle);
      }

      group.add(root);
    }

    // Scene Props
    for (const p of propsList) {
      const geo =
        p.shape === 'sphere'
          ? new THREE.SphereGeometry(0.35 * p.scale, 16, 16)
          : p.shape === 'cylinder'
          ? new THREE.CylinderGeometry(0.25 * p.scale, 0.25 * p.scale, 0.7 * p.scale, 16)
          : p.shape === 'cone'
          ? new THREE.ConeGeometry(0.32 * p.scale, 0.7 * p.scale, 16)
          : new THREE.BoxGeometry(0.55 * p.scale, 0.55 * p.scale, 0.55 * p.scale);
      const mesh = new THREE.Mesh(geo, makeMat(p.color));
      mesh.position.set(p.x, p.y, p.z);
      addWithOutline(group, mesh);
    }
  }, [mannequins, propsList, celShading, outlineThickness, cameraAngle, cameraHeight, selectedId]);

  // Keyframe Timeline Playback Interpolation
  useEffect(() => {
    if (!isPlaying || keyframes.length < 2) return;
    const sorted = [...keyframes].sort((a, b) => a.timeSec - b.timeSec);
    const maxTime = Math.max(0.5, sorted[sorted.length - 1].timeSec);
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setPlayTime((prev) => {
        const next = (prev + dt) % maxTime;
        let k0 = sorted[0];
        let k1 = sorted[sorted.length - 1];
        for (let i = 0; i < sorted.length - 1; i++) {
          if (next >= sorted[i].timeSec && next <= sorted[i + 1].timeSec) {
            k0 = sorted[i];
            k1 = sorted[i + 1];
            break;
          }
        }
        const span = Math.max(0.001, k1.timeSec - k0.timeSec);
        const alpha = Math.max(0, Math.min(1, (next - k0.timeSec) / span));
        setCameraAngle(k0.cameraAngle + (k1.cameraAngle - k0.cameraAngle) * alpha);
        setCameraHeight(k0.cameraHeight + (k1.cameraHeight - k0.cameraHeight) * alpha);
        setMannequins(
          k0.mannequins.map((m0) => {
            const m1 = k1.mannequins.find((x) => x.id === m0.id) || m0;
            return {
              ...m0,
              posX: m0.posX + (m1.posX - m0.posX) * alpha,
              posZ: m0.posZ + (m1.posZ - m0.posZ) * alpha,
              rotY: m0.rotY + (m1.rotY - m0.rotY) * alpha,
              leftHand: lerpVec3(m0.leftHand, m1.leftHand, alpha),
              rightHand: lerpVec3(m0.rightHand, m1.rightHand, alpha),
              leftFoot: lerpVec3(m0.leftFoot, m1.leftFoot, alpha),
              rightFoot: lerpVec3(m0.rightFoot, m1.rightFoot, alpha),
            };
          })
        );
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, keyframes]);

  const updateSelectedLimb = useCallback(
    (axis: 'x' | 'y' | 'z', val: number) => {
      if (!selectedMannequin) return;
      setMannequins((prev) =>
        prev.map((m) =>
          m.id === selectedMannequin.id
            ? { ...m, [activeLimb]: { ...m[activeLimb], [axis]: val } }
            : m
        )
      );
    },
    [selectedMannequin, activeLimb]
  );

  const handleAddKeyframe = useCallback(() => {
    const nextTime = keyframes.length === 0 ? 0 : keyframes[keyframes.length - 1].timeSec + 1;
    setKeyframes((prev) => [
      ...prev,
      {
        id: `kf_${Date.now().toString(36)}`,
        timeSec: nextTime,
        mannequins: JSON.parse(JSON.stringify(mannequins)) as MannequinPose[],
        cameraAngle,
        cameraHeight,
      },
    ]);
    onNotify?.(`Keyframe adicionado em ${nextTime.toFixed(1)}s`);
  }, [keyframes, mannequins, cameraAngle, cameraHeight, onNotify]);

  const handleExportSpriteSheet = useCallback(async () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;

    const frames = Math.max(4, Math.min(8, keyframes.length || 4));
    const fw = 256;
    const fh = 256;
    const sheet = document.createElement('canvas');
    sheet.width = fw * frames;
    sheet.height = fh;
    const ctx = sheet.getContext('2d');
    if (!ctx) return;

    const origAngle = cameraAngle;
    for (let i = 0; i < frames; i++) {
      const ang = origAngle + (i / frames) * Math.PI * 2;
      camera.position.set(Math.sin(ang) * 5.2, cameraHeight, Math.cos(ang) * 5.2);
      camera.lookAt(0, 1.15, 0);
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, 0, 0, renderer.domElement.width, renderer.domElement.height, i * fw, 0, fw, fh);
    }

    void (async () => {
      if (onExportSpriteSheet) {
        const blob = await canvasToWebpBlob(sheet);
        onExportSpriteSheet(blob, `odira-spritesheet-${frames}f.webp`);
      } else {
        await downloadImageAsWebp(`odira-spritesheet-${frames}f`, sheet);
      }
      onNotify?.(`Sprite Sheet WebP (${frames} quadros) exportado para rotoscopia!`);
    })();
  }, [cameraAngle, cameraHeight, keyframes.length, onExportSpriteSheet, onNotify]);

  const handleRecordWebm = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer || recording) return;
    const stream = renderer.domElement.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `odira-studio3d-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setRecording(false);
      onNotify?.('Clipe .webm exportado do Estúdio 3D!');
    };
    setRecording(true);
    setIsPlaying(true);
    recorder.start();
    window.setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop();
      setIsPlaying(false);
    }, 3000);
  }, [recording, onNotify]);

  const activeVec = selectedMannequin ? selectedMannequin[activeLimb] : { x: 0, y: 1, z: 0 };

  return (
    <div className="h-full flex flex-col bg-transparent text-[var(--cg-ink)] overflow-hidden">
      {/* Top Toolbar */}
      <div className="h-10 shrink-0 px-3 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5">
          <AccessibleTooltip content="Adicionar outro manequim articulado na cena" side="bottom">
            <button
              type="button"
              onClick={() => {
                const next = makeDefaultMannequin(mannequins.length);
                setMannequins((p) => [...p, next]);
                setSelectedId(next.id);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-surface-elevated)] hover:bg-[var(--hover-tint)] border border-[var(--border-subtle)] text-[11px] transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-[var(--cg-accent)]" /> +Manequim
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Adicionar Prop 3D na cena" side="bottom">
            <button
              type="button"
              onClick={() =>
                setPropsList((p) => [
                  ...p,
                  {
                    id: `prop_${Date.now().toString(36)}`,
                    name: `Prop ${p.length + 1}`,
                    shape: (['box', 'sphere', 'cylinder', 'cone'] as const)[p.length % 4],
                    x: (p.length % 2 === 0 ? 1 : -1) * 1.1,
                    y: 0.35,
                    z: 0.8,
                    scale: 1,
                    color: '#38bdf8',
                  },
                ])
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-[var(--cg-border)] text-[11px]"
            >
              <Box className="w-3.5 h-3.5 text-cyan-400" /> +Prop
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Alternar modo Cel-Shading (Anime/HQ) com outline" side="bottom">
            <button
              type="button"
              onClick={() => setCelShading((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border ${
                celShading
                  ? 'bg-[var(--cg-accent)]/20 text-[var(--cg-accent)] border-[var(--cg-accent)]/40'
                  : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> Cel-Shading
            </button>
          </AccessibleTooltip>
        </div>

        <div className="flex items-center gap-1.5">
          <AccessibleTooltip content="Exportar Sprite Sheet PNG para Pixel Art / Rotoscopia" side="bottom">
            <button
              type="button"
              onClick={() => void handleExportSpriteSheet()}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--cg-border)] text-[11px] hover:bg-white/[0.06]"
            >
              <Grid2x2 className="w-3.5 h-3.5 text-emerald-400" /> Sprite Sheet
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Gravar clipe 3s .webm para o modo Vídeo" side="bottom">
            <button
              type="button"
              disabled={recording}
              onClick={handleRecordWebm}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--cg-accent)] text-white text-[11px] font-semibold disabled:opacity-50"
            >
              <Film className="w-3.5 h-3.5" /> {recording ? 'Gravando...' : '.webm'}
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Main Viewport + IK Inspector */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div ref={mountRef} className="flex-1 min-w-0 h-full relative" />

        <aside className="w-64 shrink-0 border-l border-[var(--cg-border)] bg-[var(--cg-surface)] p-3 overflow-y-auto space-y-3 text-xs">
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--cg-ink-muted)]">
              Manequins ({mannequins.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {mannequins.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedId(m.id)}
                  className={`px-2 py-1 rounded-md text-[11px] border ${
                    m.id === selectedMannequin?.id
                      ? 'bg-[var(--cg-accent)]/20 border-[var(--cg-accent)] text-[var(--cg-ink)]'
                      : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>

          {selectedMannequin && (
            <div className="space-y-2 border-t border-[var(--cg-border)] pt-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                Alça IK (2-Bone Solver)
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['leftHand', 'Mão Esq.'],
                    ['rightHand', 'Mão Dir.'],
                    ['leftFoot', 'Pé Esq.'],
                    ['rightFoot', 'Pé Dir.'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setActiveLimb(k)}
                    className={`px-2 py-1 rounded text-[10px] font-semibold border ${
                      activeLimb === k
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {(['x', 'y', 'z'] as const).map((axis) => (
                <label key={axis} className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-mono text-[var(--cg-ink-muted)]">
                    <span>IK {axis.toUpperCase()}</span>
                    <span>{activeVec[axis].toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={axis === 'y' ? 0 : -1.4}
                    max={axis === 'y' ? 2.2 : 1.4}
                    step={0.02}
                    value={activeVec[axis]}
                    onChange={(e) => updateSelectedLimb(axis, parseFloat(e.target.value))}
                    className="w-full accent-[var(--cg-accent)]"
                  />
                </label>
              ))}
            </div>
          )}

          <div className="space-y-2 border-t border-[var(--cg-border)] pt-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--cg-ink-muted)]">
              Câmera & Outline
            </div>
            <label className="block">
              <span className="text-[10px] text-[var(--cg-ink-muted)]">Órbita ({cameraAngle.toFixed(2)})</span>
              <input
                type="range"
                min={-3.14}
                max={3.14}
                step={0.05}
                value={cameraAngle}
                onChange={(e) => setCameraAngle(parseFloat(e.target.value))}
                className="w-full accent-[var(--cg-accent)]"
              />
            </label>
            {celShading && (
              <label className="block">
                <span className="text-[10px] text-[var(--cg-ink-muted)]">
                  Contorno Outline ({(outlineThickness * 100).toFixed(0)}%)
                </span>
                <input
                  type="range"
                  min={0}
                  max={0.08}
                  step={0.005}
                  value={outlineThickness}
                  onChange={(e) => setOutlineThickness(parseFloat(e.target.value))}
                  className="w-full accent-[var(--cg-accent)]"
                />
              </label>
            )}
          </div>
        </aside>
      </div>

      {/* Bottom 3D Keyframes Timeline */}
      <div className="h-14 shrink-0 px-3 border-t border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsPlaying((v) => !v)}
            disabled={keyframes.length < 2}
            className="p-1.5 rounded-lg bg-[var(--cg-accent)] text-white disabled:opacity-40"
            aria-label="Reproduzir timeline 3D"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleAddKeyframe}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--cg-border)] text-[11px] hover:bg-white/[0.06]"
          >
            <Plus className="w-3 h-3" /> Keyframe
          </button>
          <span className="font-mono text-[11px] text-[var(--cg-ink-muted)]">
            {playTime.toFixed(1)}s
          </span>
        </div>

        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto">
          {keyframes.map((kf, idx) => (
            <div
              key={kf.id}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[10px] font-mono shrink-0"
            >
              <span>KF{idx + 1} ({kf.timeSec}s)</span>
              <button
                type="button"
                onClick={() => setKeyframes((prev) => prev.filter((k) => k.id !== kf.id))}
                aria-label="Remover keyframe"
                className="text-[var(--cg-ink-muted)] hover:text-rose-400"
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>

        <Download className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] shrink-0 opacity-40" />
      </div>
    </div>
  );
}
