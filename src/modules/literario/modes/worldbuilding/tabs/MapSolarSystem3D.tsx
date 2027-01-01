import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ChevronDown,
  ChevronRight,
  Maximize,
  Moon,
  Orbit,
  Pause,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { WorldMap } from '../../../../../core/types/vault';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { AccessibleTooltip, ChromaticTrianglePicker } from '../../../../../shared/ui';
import { MapArtworkSvg } from './MapArtworkSvg';

export interface SolarMoonConfig {
  id: string;
  name: string;
  mapId?: string;
  color: string;
  radius: number;
  orbitRadius: number;
  orbitSpeed: number;
}

export interface SolarPlanetConfig {
  id: string;
  name: string;
  mapId?: string;
  color: string;
  radius: number;
  orbitRadius: number;
  orbitSpeed: number;
  rotationSpeed: number;
  hasRings: boolean;
  tiltDeg: number;
  moons: SolarMoonConfig[];
}

export interface SolarSystemState {
  starName: string;
  starColor: string;
  planets: SolarPlanetConfig[];
}

interface MapSolarSystem3DProps {
  universeId: string;
  maps: WorldMap[];
  darkMode: boolean;
  onOpenMap?: (mapId: string) => void;
}

function getStorageKey(universeId: string): string {
  return `odira_solar_system_v1_${universeId || 'default'}`;
}

function buildInitialSolarState(maps: WorldMap[]): SolarSystemState {
  const worldMaps = maps.filter((m) => m.isWorldMap || m.preset === 'world');
  const pool = worldMaps.length > 0 ? worldMaps : maps;
  const first = pool[0];
  const planets: SolarPlanetConfig[] = [];
  if (first) {
    planets.push({
      id: generateId('planet'),
      name: first.name,
      mapId: first.id,
      color: '#4F8CC9',
      radius: 1.15,
      orbitRadius: 7.5,
      orbitSpeed: 0.28,
      rotationSpeed: 0.35,
      hasRings: false,
      tiltDeg: 14,
      moons: [
        {
          id: generateId('moon'),
          name: 'Lua I',
          color: '#CBD5E1',
          radius: 0.26,
          orbitRadius: 2.1,
          orbitSpeed: 1.25,
        },
      ],
    });
  }
  const second = pool[1];
  if (second) {
    planets.push({
      id: generateId('planet'),
      name: second.name,
      mapId: second.id,
      color: '#C9895B',
      radius: 0.88,
      orbitRadius: 12.2,
      orbitSpeed: 0.17,
      rotationSpeed: 0.28,
      hasRings: true,
      tiltDeg: 22,
      moons: [],
    });
  }
  return {
    starName: 'Sol Central',
    starColor: '#FDE68A',
    planets,
  };
}

function loadSolarState(universeId: string, maps: WorldMap[]): SolarSystemState {
  try {
    const raw = localStorage.getItem(getStorageKey(universeId));
    if (raw) {
      const parsed = JSON.parse(raw) as SolarSystemState;
      if (parsed && Array.isArray(parsed.planets)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return buildInitialSolarState(maps);
}

const PLANET_PALETTE = ['#4F8CC9', '#C9895B', '#68B38E', '#9C7CD8', '#D97288', '#52B5C7', '#D6B65C'];

export function MapSolarSystem3D({
  universeId,
  maps,
  darkMode,
  onOpenMap,
}: MapSolarSystem3DProps) {
  const [system, setSystem] = useState<SolarSystemState>(() => loadSolarState(universeId, maps));
  const [selectedPlanetId, setSelectedPlanetId] = useState<string | null>(
    () => system.planets[0]?.id ?? null
  );
  const [playing, setPlaying] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [showOrbits, setShowOrbits] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [colorPickerTarget, setColorPickerTarget] = useState<
    | { kind: 'star' }
    | { kind: 'planet'; planetId: string }
    | { kind: 'moon'; planetId: string; moonId: string }
    | null
  >(null);

  const playingRef = useRef(playing);
  playingRef.current = playing;
  const showOrbitsRef = useRef(showOrbits);
  showOrbitsRef.current = showOrbits;

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const orbitGroupRef = useRef<THREE.Group | null>(null);
  const texturesCacheRef = useRef<Map<string, THREE.CanvasTexture>>(new Map());
  const planetRuntimeRef = useRef<
    Array<{
      id: string;
      angle: number;
      orbitSpeed: number;
      rotationSpeed: number;
      orbitRadius: number;
      pivot: THREE.Group;
      mesh: THREE.Mesh;
      moons: Array<{
        id: string;
        angle: number;
        orbitSpeed: number;
        orbitRadius: number;
        pivot: THREE.Group;
      }>;
    }>
  >([]);

  // Persist per universe
  useEffect(() => {
    try {
      localStorage.setItem(getStorageKey(universeId), JSON.stringify(system));
    } catch {
      // ignore storage quota
    }
  }, [universeId, system]);

  const mapsById = useMemo(() => new Map(maps.map((m) => [m.id, m])), [maps]);

  // Used maps for offscreen SVG baking
  const referencedMapIds = useMemo(() => {
    const ids = new Set<string>();
    system.planets.forEach((p) => {
      if (p.mapId && mapsById.has(p.mapId)) ids.add(p.mapId);
      p.moons.forEach((m) => {
        if (m.mapId && mapsById.has(m.mapId)) ids.add(m.mapId);
      });
    });
    return Array.from(ids);
  }, [system.planets, mapsById]);

  const selectedPlanet = useMemo(
    () => system.planets.find((p) => p.id === selectedPlanetId) || null,
    [system.planets, selectedPlanetId]
  );

  // Build or retrieve CanvasTexture for a WorldMap
  const getMapTexture = useCallback(
    (mapId: string | undefined, onLoaded: (tex: THREE.CanvasTexture) => void) => {
      if (!mapId) return;
      const map = mapsById.get(mapId);
      if (!map) return;

      const cached = texturesCacheRef.current.get(mapId);
      if (cached) {
        onLoaded(cached);
        return;
      }

      const bakeFromImg = (img: HTMLImageElement) => {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        texturesCacheRef.current.set(mapId, tex);
        onLoaded(tex);
      };

      if (map.imageUrl) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => bakeFromImg(img);
        img.src = map.imageUrl;
        return;
      }

      const svgWrap = svgRefs.current[mapId];
      const svgEl = svgWrap?.querySelector('svg');
      if (!svgEl) return;
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(svgEl);
      const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        bakeFromImg(img);
        URL.revokeObjectURL(url);
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    },
    [mapsById]
  );

  // Invalidate cached textures when maps change
  useEffect(() => {
    texturesCacheRef.current.forEach((tex) => tex.dispose());
    texturesCacheRef.current.clear();
  }, [maps]);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 260);
    camera.position.set(0, 14, 24);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5;
    controls.maxDistance = 80;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Background Starfield
    const starCount = 900;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 60 + Math.random() * 110;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starsMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.35,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    scene.add(new THREE.Points(starsGeo, starsMat));

    // Lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.55);
    scene.add(ambient);
    const point = new THREE.PointLight(0xfff4cc, 2.6, 120, 0.5);
    point.position.set(0, 0, 0);
    scene.add(point);

    const orbitGroup = new THREE.Group();
    orbitGroupRef.current = orbitGroup;
    scene.add(orbitGroup);

    const ro = new ResizeObserver((entries) => {
      const e = entries[0];
      if (!e) return;
      const w = Math.max(1, Math.floor(e.contentRect.width));
      const h = Math.max(1, Math.floor(e.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    const worldPos = new THREE.Vector3();
    const projected = new THREE.Vector3();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());

      if (playingRef.current) {
        for (const p of planetRuntimeRef.current) {
          p.angle += p.orbitSpeed * dt;
          p.pivot.position.set(
            Math.cos(p.angle) * p.orbitRadius,
            0,
            Math.sin(p.angle) * p.orbitRadius
          );
          p.mesh.rotation.y += p.rotationSpeed * dt;

          for (const m of p.moons) {
            m.angle += m.orbitSpeed * dt;
            m.pivot.position.set(
              Math.cos(m.angle) * m.orbitRadius,
              0,
              Math.sin(m.angle) * m.orbitRadius
            );
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (cw <= 0 || ch <= 0) return;

      for (const p of planetRuntimeRef.current) {
        const el = labelElsRef.current[p.id];
        if (!el) continue;
        p.pivot.getWorldPosition(worldPos);
        worldPos.y += 1.45;
        projected.copy(worldPos).project(camera);
        if (projected.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        const sx = (projected.x * 0.5 + 0.5) * cw;
        const sy = (-projected.y * 0.5 + 0.5) * ch;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      starsGeo.dispose();
      starsMat.dispose();
      texturesCacheRef.current.forEach((tex) => tex.dispose());
      texturesCacheRef.current.clear();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      orbitGroupRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, []);

  // Rebuild dynamic star, orbits, planets, and moons when config changes
  useEffect(() => {
    const group = orbitGroupRef.current;
    if (!group) return;

    // Preserve previous angles so editing doesn't jump planets
    const prevAngles = new Map<string, number>();
    const prevMoonAngles = new Map<string, number>();
    planetRuntimeRef.current.forEach((p) => {
      prevAngles.set(p.id, p.angle);
      p.moons.forEach((m) => prevMoonAngles.set(m.id, m.angle));
    });

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((mat) => mat.dispose());
          } else if (obj.material) {
            obj.material.dispose();
          }
        }
      });
    }

    // Central Star
    const starColor = new THREE.Color(system.starColor || '#FDE68A');
    const starMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.05, 48, 36),
      new THREE.MeshBasicMaterial({ color: starColor })
    );
    group.add(starMesh);

    const coronaMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.55, 36, 28),
      new THREE.MeshBasicMaterial({
        color: starColor,
        transparent: true,
        opacity: 0.22,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    group.add(coronaMesh);

    const nextRuntime: typeof planetRuntimeRef.current = [];

    system.planets.forEach((planet, idx) => {
      // Orbit ring path around central star
      if (showOrbits) {
        const segs = 96;
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * planet.orbitRadius, 0, Math.sin(a) * planet.orbitRadius));
        }
        const orbitLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({
            color: planet.id === selectedPlanetId ? 0x38bdf8 : 0x64748b,
            transparent: true,
            opacity: planet.id === selectedPlanetId ? 0.65 : 0.28,
          })
        );
        group.add(orbitLine);
      }

      const pivot = new THREE.Group();
      const startAngle = prevAngles.get(planet.id) ?? idx * ((Math.PI * 2) / Math.max(1, system.planets.length));
      pivot.position.set(
        Math.cos(startAngle) * planet.orbitRadius,
        0,
        Math.sin(startAngle) * planet.orbitRadius
      );
      group.add(pivot);

      // Planet Sphere
      const planetMat = new THREE.MeshStandardMaterial({
        color: planet.mapId && mapsById.has(planet.mapId) ? 0xffffff : new THREE.Color(planet.color || '#4F8CC9'),
        roughness: 0.72,
        metalness: 0.08,
      });
      const planetMesh = new THREE.Mesh(new THREE.SphereGeometry(planet.radius, 48, 36), planetMat);
      planetMesh.rotation.z = THREE.MathUtils.degToRad(planet.tiltDeg || 0);
      pivot.add(planetMesh);

      if (planet.mapId && mapsById.has(planet.mapId)) {
        getMapTexture(planet.mapId, (tex) => {
          planetMat.map = tex;
          planetMat.color.setHex(0xffffff);
          planetMat.needsUpdate = true;
        });
      }

      // Optional Planetary Rings
      if (planet.hasRings) {
        const ringGeo = new THREE.RingGeometry(planet.radius * 1.38, planet.radius * 2.05, 64);
        const ringMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(planet.color || '#CBD5E1'),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.42,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2 - THREE.MathUtils.degToRad(planet.tiltDeg || 12);
        pivot.add(ringMesh);
      }

      // Moons
      const moonRuntimes: typeof nextRuntime[number]['moons'] = [];
      planet.moons.forEach((moon, mIdx) => {
        if (showOrbits) {
          const segs = 48;
          const mPts: THREE.Vector3[] = [];
          for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            mPts.push(new THREE.Vector3(Math.cos(a) * moon.orbitRadius, 0, Math.sin(a) * moon.orbitRadius));
          }
          pivot.add(
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(mPts),
              new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.25 })
            )
          );
        }

        const mPivot = new THREE.Group();
        const mAngle = prevMoonAngles.get(moon.id) ?? mIdx * 2.1;
        mPivot.position.set(
          Math.cos(mAngle) * moon.orbitRadius,
          0,
          Math.sin(mAngle) * moon.orbitRadius
        );
        const mMat = new THREE.MeshStandardMaterial({
          color: moon.mapId && mapsById.has(moon.mapId) ? 0xffffff : new THREE.Color(moon.color || '#CBD5E1'),
          roughness: 0.85,
          metalness: 0.05,
        });
        const mMesh = new THREE.Mesh(new THREE.SphereGeometry(moon.radius, 24, 18), mMat);
        mPivot.add(mMesh);
        pivot.add(mPivot);

        if (moon.mapId && mapsById.has(moon.mapId)) {
          getMapTexture(moon.mapId, (tex) => {
            mMat.map = tex;
            mMat.color.setHex(0xffffff);
            mMat.needsUpdate = true;
          });
        }

        moonRuntimes.push({
          id: moon.id,
          angle: mAngle,
          orbitSpeed: moon.orbitSpeed,
          orbitRadius: moon.orbitRadius,
          pivot: mPivot,
        });
      });

      nextRuntime.push({
        id: planet.id,
        angle: startAngle,
        orbitSpeed: planet.orbitSpeed,
        rotationSpeed: planet.rotationSpeed,
        orbitRadius: planet.orbitRadius,
        pivot,
        mesh: planetMesh,
        moons: moonRuntimes,
      });
    });

    planetRuntimeRef.current = nextRuntime;
  }, [system, selectedPlanetId, showOrbits, mapsById, getMapTexture]);

  const handleResetView = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    cam.position.set(0, 14, 24);
    ctrl.target.set(0, 0, 0);
    ctrl.update();
  };

  const handleAddPlanet = () => {
    const count = system.planets.length;
    const lastOrbit = system.planets.reduce((max, p) => Math.max(max, p.orbitRadius), 4);
    const defaultMap = maps[count % Math.max(1, maps.length)];
    const newPlanet: SolarPlanetConfig = {
      id: generateId('planet'),
      name: defaultMap ? defaultMap.name : `Planeta ${count + 1}`,
      mapId: defaultMap?.id,
      color: PLANET_PALETTE[count % PLANET_PALETTE.length],
      radius: 0.95,
      orbitRadius: Number((lastOrbit + 4.2).toFixed(1)),
      orbitSpeed: Number(Math.max(0.08, 0.34 - count * 0.045).toFixed(2)),
      rotationSpeed: 0.3,
      hasRings: false,
      tiltDeg: 10,
      moons: [],
    };
    setSystem((prev) => ({ ...prev, planets: [...prev.planets, newPlanet] }));
    setSelectedPlanetId(newPlanet.id);
    setPanelOpen(true);
  };

  const handleRemovePlanet = (planetId: string) => {
    setSystem((prev) => {
      const nextPlanets = prev.planets.filter((p) => p.id !== planetId);
      if (selectedPlanetId === planetId) {
        setSelectedPlanetId(nextPlanets[0]?.id ?? null);
      }
      return { ...prev, planets: nextPlanets };
    });
  };

  const patchPlanet = (planetId: string, patch: Partial<SolarPlanetConfig>) => {
    setSystem((prev) => ({
      ...prev,
      planets: prev.planets.map((p) => (p.id === planetId ? { ...p, ...patch } : p)),
    }));
  };

  const handleAddMoon = (planetId: string) => {
    setSystem((prev) => ({
      ...prev,
      planets: prev.planets.map((p) => {
        if (p.id !== planetId) return p;
        const mCount = p.moons.length;
        const newMoon: SolarMoonConfig = {
          id: generateId('moon'),
          name: `Lua ${mCount + 1}`,
          color: '#CBD5E1',
          radius: 0.22,
          orbitRadius: Number((p.radius + 0.85 + mCount * 0.65).toFixed(2)),
          orbitSpeed: Number((1.3 - mCount * 0.2).toFixed(2)),
        };
        return { ...p, moons: [...p.moons, newMoon] };
      }),
    }));
  };

  const patchMoon = (planetId: string, moonId: string, patch: Partial<SolarMoonConfig>) => {
    setSystem((prev) => ({
      ...prev,
      planets: prev.planets.map((p) =>
        p.id !== planetId
          ? p
          : { ...p, moons: p.moons.map((m) => (m.id === moonId ? { ...m, ...patch } : m)) }
      ),
    }));
  };

  const handleRemoveMoon = (planetId: string, moonId: string) => {
    setSystem((prev) => ({
      ...prev,
      planets: prev.planets.map((p) =>
        p.id !== planetId ? p : { ...p, moons: p.moons.filter((m) => m.id !== moonId) }
      ),
    }));
  };

  const activePickerColor = useMemo(() => {
    if (!colorPickerTarget) return '#4F8CC9';
    if (colorPickerTarget.kind === 'star') return system.starColor;
    const p = system.planets.find((item) => item.id === colorPickerTarget.planetId);
    if (!p) return '#4F8CC9';
    if (colorPickerTarget.kind === 'planet') return p.color;
    return p.moons.find((m) => m.id === colorPickerTarget.moonId)?.color || '#CBD5E1';
  }, [colorPickerTarget, system]);

  const applyPickerColor = (hex: string) => {
    if (!colorPickerTarget) return;
    if (colorPickerTarget.kind === 'star') {
      setSystem((prev) => ({ ...prev, starColor: hex }));
    } else if (colorPickerTarget.kind === 'planet') {
      patchPlanet(colorPickerTarget.planetId, { color: hex });
    } else {
      patchMoon(colorPickerTarget.planetId, colorPickerTarget.moonId, { color: hex });
    }
  };

  return (
    <div className="relative flex w-full h-full overflow-hidden bg-[#060911] select-none">
      {/* Offscreen SVGs used to bake WorldMap textures onto 3D planets & moons */}
      <div className="fixed -left-[9999px] -top-[9999px] pointer-events-none opacity-0" aria-hidden="true">
        {referencedMapIds.map((mapId) => {
          const map = mapsById.get(mapId);
          if (!map || map.imageUrl) return null;
          return (
            <div
              key={map.id}
              ref={(el) => {
                svgRefs.current[map.id] = el;
              }}
              className="w-[1024px] h-[512px]"
            >
              <MapArtworkSvg
                preset={map.preset}
                showGrid={false}
                darkMode={darkMode}
                scaleUnit={map.scaleUnit}
                scaleFactor={map.scaleFactor}
                showCompass={false}
                showScaleBar={false}
                forGlobeTexture
                drawing={map.drawing}
              />
            </div>
          );
        })}
      </div>

      {/* Main 3D Viewport */}
      <div className="relative flex-1 min-w-0 h-full">
        <div
          ref={containerRef}
          className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
        />

        {/* Projected Planet Labels */}
        {showLabels && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {system.planets.map((p) => {
              const isSelected = p.id === selectedPlanetId;
              return (
                <button
                  key={p.id}
                  ref={(el) => {
                    labelElsRef.current[p.id] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setSelectedPlanetId(p.id);
                    setPanelOpen(true);
                  }}
                  style={{ opacity: 0, left: 0, top: 0 }}
                  className={`absolute z-10 px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] border-white/70 shadow-lg'
                      : 'bg-[#0b1220]/85 text-slate-100 border-white/20 hover:border-white/60'
                  }`}
                >
                  {p.name}
                  {p.moons.length > 0 && (
                    <span className="ml-1 opacity-70 font-mono">· {p.moons.length}L</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Top Badge */}
        <div className="absolute top-3 left-3 z-20 flex items-center gap-2 px-3 py-1.5 rounded-xl border border-white/10 bg-[#0b1220]/85 backdrop-blur-md text-xs text-slate-100 shadow-lg">
          <Orbit className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          <span className="font-semibold">Sistema Interplanetário 3D</span>
          <span className="text-[10px] text-slate-400 font-mono">
            {system.planets.length} {system.planets.length === 1 ? 'planeta' : 'planetas'}
          </span>
        </div>

        {/* Bottom-Left Controls */}
        <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#0b1220]/85 backdrop-blur-md shadow-lg">
          <AccessibleTooltip content={playing ? 'Pausar órbitas' : 'Retomar órbitas'}>
            <button
              type="button"
              onClick={() => setPlaying((v) => !v)}
              aria-label={playing ? 'Pausar órbitas' : 'Retomar órbitas'}
              className="p-1.5 rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content={showOrbits ? 'Ocultar linhas de órbita' : 'Mostrar linhas de órbita'}>
            <button
              type="button"
              onClick={() => setShowOrbits((v) => !v)}
              aria-label="Alternar linhas de órbita"
              className={`p-1.5 rounded-lg cursor-pointer ${
                showOrbits ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Orbit className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content={showLabels ? 'Ocultar nomes' : 'Mostrar nomes'}>
            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              aria-label="Alternar rótulos dos planetas"
              className={`px-2 py-1 text-[10px] font-medium rounded-lg cursor-pointer ${
                showLabels ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/10'
              }`}
            >
              Nomes
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Resetar câmera">
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Resetar câmera"
              className="p-1.5 rounded-lg text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Maximize className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          {!panelOpen && (
            <AccessibleTooltip content="Abrir painel do sistema">
              <button
                type="button"
                onClick={() => setPanelOpen(true)}
                aria-label="Abrir painel do sistema"
                className="p-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          )}
        </div>
      </div>

      {/* Right Control Panel */}
      {panelOpen && (
        <aside className="w-72 sm:w-80 shrink-0 h-full border-l border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] flex flex-col overflow-hidden z-20">
          <div className="h-11 px-3 border-b border-[var(--wb-border-hairline)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>Corpos Celestes</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleAddPlanet}
                aria-label="Adicionar planeta"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[11px] font-medium hover:brightness-110 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Planeta</span>
              </button>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="Fechar painel"
                className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {/* Central Star Config */}
            <div className="rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/70 p-2.5 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Estrela Central
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setColorPickerTarget((prev) =>
                      prev?.kind === 'star' ? null : { kind: 'star' }
                    )
                  }
                  aria-label="Escolher cor da estrela"
                  className="w-6 h-6 rounded-full border border-white/40 shrink-0 cursor-pointer"
                  style={{ backgroundColor: system.starColor }}
                />
                <input
                  type="text"
                  value={system.starName}
                  onChange={(e) => setSystem((prev) => ({ ...prev, starName: e.target.value }))}
                  aria-label="Nome da estrela"
                  className="wb-input-tonal flex-1 px-2 py-1 rounded-lg text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            {/* Embedded ChromaticTrianglePicker Popover */}
            {colorPickerTarget && (
              <div className="rounded-xl border border-[var(--wb-accent-ring)] bg-[var(--bg-app)] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Cor ({colorPickerTarget.kind === 'star' ? 'Estrela' : colorPickerTarget.kind === 'planet' ? 'Planeta' : 'Lua'})
                  </span>
                  <button
                    type="button"
                    onClick={() => setColorPickerTarget(null)}
                    aria-label="Fechar seletor de cor"
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <ChromaticTrianglePicker
                  color={activePickerColor}
                  onChange={applyPickerColor}
                  size={180}
                  compact
                  hideNativePicker
                />
              </div>
            )}

            {/* Planet List */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Planetas ({system.planets.length})
              </div>
              {system.planets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--wb-border-hairline)] p-3 text-center text-xs text-[var(--text-secondary)]">
                  Clique em <strong>+ Planeta</strong> para criar o primeiro mundo em órbita.
                </div>
              ) : (
                system.planets.map((planet) => {
                  const isOpen = planet.id === selectedPlanetId;
                  return (
                    <div
                      key={planet.id}
                      className={`rounded-xl border transition-colors ${
                        isOpen
                          ? 'border-[var(--wb-accent-ring)] bg-[var(--wb-accent-soft)]/35'
                          : 'border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedPlanetId(isOpen ? null : planet.id)}
                        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                          )}
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                            style={{ backgroundColor: planet.color }}
                          />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {planet.name}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[var(--text-secondary)] shrink-0">
                          {planet.moons.length}L
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-2.5 pb-2.5 pt-1 border-t border-[var(--wb-border-hairline)] space-y-2.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setColorPickerTarget({ kind: 'planet', planetId: planet.id })
                              }
                              aria-label="Cor do planeta"
                              className="w-6 h-6 rounded-full border border-white/40 shrink-0 cursor-pointer"
                              style={{ backgroundColor: planet.color }}
                            />
                            <input
                              type="text"
                              value={planet.name}
                              onChange={(e) => patchPlanet(planet.id, { name: e.target.value })}
                              aria-label="Nome do planeta"
                              className="wb-input-tonal flex-1 px-2 py-1 rounded-lg text-xs"
                            />
                            <AccessibleTooltip content="Remover planeta">
                              <button
                                type="button"
                                onClick={() => handleRemovePlanet(planet.id)}
                                aria-label="Remover planeta"
                                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </AccessibleTooltip>
                          </div>

                          <label className="block space-y-1">
                            <span className="text-[10px] font-medium text-[var(--text-secondary)]">
                              Mapa atribuído (textura 3D)
                            </span>
                            <select
                              value={planet.mapId || ''}
                              onChange={(e) =>
                                patchPlanet(planet.id, {
                                  mapId: e.target.value || undefined,
                                })
                              }
                              aria-label="Mapa atribuído ao planeta"
                              className="wb-input-tonal w-full px-2 py-1 rounded-lg text-xs bg-[var(--bg-surface)]"
                            >
                              <option value="">Sem mapa (cor sólida)</option>
                              {maps.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name}
                                </option>
                              ))}
                            </select>
                          </label>

                          {planet.mapId && onOpenMap && (
                            <button
                              type="button"
                              onClick={() => onOpenMap(planet.mapId!)}
                              className="w-full py-1 rounded-lg border border-[var(--wb-border-hairline)] text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--wb-accent-soft)] cursor-pointer"
                            >
                              Abrir mapa para editar
                            </button>
                          )}

                          <div className="grid grid-cols-2 gap-2 text-[10px]">
                            <label className="space-y-0.5">
                              <span className="text-[var(--text-secondary)]">
                                Tamanho ({planet.radius.toFixed(2)})
                              </span>
                              <input
                                type="range"
                                min={0.4}
                                max={2.2}
                                step={0.05}
                                value={planet.radius}
                                onChange={(e) =>
                                  patchPlanet(planet.id, { radius: Number(e.target.value) })
                                }
                                className="w-full accent-[var(--accent-primary)]"
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="text-[var(--text-secondary)]">
                                Órbita ({planet.orbitRadius.toFixed(1)})
                              </span>
                              <input
                                type="range"
                                min={4}
                                max={32}
                                step={0.5}
                                value={planet.orbitRadius}
                                onChange={(e) =>
                                  patchPlanet(planet.id, { orbitRadius: Number(e.target.value) })
                                }
                                className="w-full accent-[var(--accent-primary)]"
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="text-[var(--text-secondary)]">
                                Vel. órbita ({planet.orbitSpeed.toFixed(2)})
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={1.2}
                                step={0.02}
                                value={planet.orbitSpeed}
                                onChange={(e) =>
                                  patchPlanet(planet.id, { orbitSpeed: Number(e.target.value) })
                                }
                                className="w-full accent-[var(--accent-primary)]"
                              />
                            </label>
                            <label className="flex items-center gap-1.5 pt-3 cursor-pointer text-[var(--text-primary)]">
                              <input
                                type="checkbox"
                                checked={planet.hasRings}
                                onChange={(e) =>
                                  patchPlanet(planet.id, { hasRings: e.target.checked })
                                }
                                className="accent-[var(--accent-primary)]"
                              />
                              <span>Anéis</span>
                            </label>
                          </div>

                          {/* Moons */}
                          <div className="pt-2 border-t border-[var(--wb-border-hairline)] space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                                <Moon className="w-3 h-3" />
                                Luas ({planet.moons.length})
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddMoon(planet.id)}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] text-[10px] font-semibold cursor-pointer"
                              >
                                <Plus className="w-2.5 h-2.5" />
                                Lua
                              </button>
                            </div>
                            {planet.moons.map((moon) => (
                              <div
                                key={moon.id}
                                className="rounded-lg border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] p-1.5 space-y-1.5"
                              >
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setColorPickerTarget({
                                        kind: 'moon',
                                        planetId: planet.id,
                                        moonId: moon.id,
                                      })
                                    }
                                    aria-label="Cor da lua"
                                    className="w-4 h-4 rounded-full border border-white/40 shrink-0 cursor-pointer"
                                    style={{ backgroundColor: moon.color }}
                                  />
                                  <input
                                    type="text"
                                    value={moon.name}
                                    onChange={(e) =>
                                      patchMoon(planet.id, moon.id, { name: e.target.value })
                                    }
                                    aria-label="Nome da lua"
                                    className="wb-input-tonal flex-1 px-1.5 py-0.5 rounded text-[11px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveMoon(planet.id, moon.id)}
                                    aria-label="Remover lua"
                                    className="p-0.5 text-[var(--text-secondary)] hover:text-rose-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                                <select
                                  value={moon.mapId || ''}
                                  onChange={(e) =>
                                    patchMoon(planet.id, moon.id, {
                                      mapId: e.target.value || undefined,
                                    })
                                  }
                                  aria-label="Mapa atribuído à lua"
                                  className="wb-input-tonal w-full px-1.5 py-0.5 rounded text-[10px] bg-[var(--bg-surface)]"
                                >
                                  <option value="">Lua sem mapa (cor sólida)</option>
                                  {maps.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {selectedPlanet && (
            <div className="px-3 py-2 border-t border-[var(--wb-border-hairline)] text-[10px] text-[var(--text-secondary)] flex items-center justify-between shrink-0">
              <span className="truncate">Selecionado: {selectedPlanet.name}</span>
              <span className="font-mono shrink-0">Arraste / Zoom</span>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
