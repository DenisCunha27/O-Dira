import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Compass,
  Globe,
  Info,
  Maximize,
  Pencil,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  MapDrawing,
  MapPin,
  MapPinCategory,
  MapRoute,
  WorldMap,
} from '../../../../../core/types/vault';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { MapArtworkSvg } from './MapArtworkSvg';

export interface GlobePinItem {
  pin: MapPin;
  displayLabel: string;
  color: string;
  isChildMap?: boolean;
}

export interface MapGlobe3DProps {
  map: WorldMap;
  pins: GlobePinItem[];
  selectedPinId: string | null;
  darkMode: boolean;
  showGrid?: boolean;
  showLabels?: boolean;
  showRoutes?: boolean;
  filteredDrawing?: MapDrawing;
  visibleRoutes?: MapRoute[];
  onSelectPin: (pinId: string) => void;
  onSwitchTo2D: () => void;
}

const GLOBE_RADIUS = 1;

function pinPercentToSpherePos(xPct: number, yPct: number, radius = GLOBE_RADIUS): THREE.Vector3 {
  const u = Math.max(0, Math.min(1, xPct / 100));
  const v = Math.max(0.002, Math.min(0.998, yPct / 100));
  const phi = u * Math.PI * 2;
  const theta = v * Math.PI;
  const x = -radius * Math.cos(phi) * Math.sin(theta);
  const y = radius * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return new THREE.Vector3(x, y, z);
}

const CATEGORY_FALLBACK_COLORS: Record<MapPinCategory, string> = {
  capital: '#1D4ED8',
  cidade: '#0F766E',
  vila: '#059669',
  templo: '#D97706',
  porto: '#0369A1',
  ruina: '#6D28D9',
  fortaleza: '#334155',
  portal: '#9333EA',
  santuario: '#B45309',
  natureza: '#15803D',
  batalha: '#B91C1C',
};

export function MapGlobe3D({
  map,
  pins,
  selectedPinId,
  darkMode,
  showGrid = true,
  showLabels = true,
  showRoutes = true,
  filteredDrawing,
  visibleRoutes,
  onSelectPin,
  onSwitchTo2D,
}: MapGlobe3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hiddenSvgWrapRef = useRef<HTMLDivElement>(null);
  const pinElsRef = useRef<Record<string, HTMLButtonElement | null>>({});

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sphereMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const pinAnchorsGroupRef = useRef<THREE.Group | null>(null);

  const [autoRotate, setAutoRotate] = useState(true);
  const autoRotateRef = useRef(true);
  const [pauseOnInteract, setPauseOnInteract] = useState(true);
  const pauseOnInteractRef = useRef(true);
  const interactingRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const [textureReady, setTextureReady] = useState(false);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate && !(pauseOnInteractRef.current && interactingRef.current);
    }
  }, [autoRotate]);

  useEffect(() => {
    pauseOnInteractRef.current = pauseOnInteract;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotateRef.current && !(pauseOnInteract && interactingRef.current);
    }
  }, [pauseOnInteract]);

  const pinsWithCoords = useMemo(
    () =>
      pins.map((item) => ({
        ...item,
        pos3d: pinPercentToSpherePos(item.pin.x, item.pin.y, GLOBE_RADIUS * 1.008),
      })),
    [pins]
  );

  const pinsRef = useRef(pinsWithCoords);
  pinsRef.current = pinsWithCoords;

  // Build equirectangular CanvasTexture from either uploaded imageUrl or serialized MapArtworkSvg
  const rebuildTexture = useCallback(() => {
    const mat = sphereMatRef.current;
    if (!mat) return;

    const routesToDraw = showRoutes ? (visibleRoutes ?? map.routes ?? []) : [];

    const finalizeCanvasTexture = (sourceImg: HTMLImageElement) => {
      const canvas = document.createElement('canvas');
      canvas.width = 2048;
      canvas.height = 1024;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(sourceImg, 0, 0, canvas.width, canvas.height);

      // Draw saved routes onto the equirectangular texture
      for (const rt of routesToDraw) {
        if (rt.points.length < 2) continue;
        ctx.save();
        ctx.beginPath();
        ctx.lineWidth = 4;
        ctx.strokeStyle =
          rt.kind === 'maritima'
            ? '#3B82F6'
            : rt.kind === 'terrestre'
            ? '#D97706'
            : '#EF4444';
        if (rt.kind === 'maritima') ctx.setLineDash([12, 8]);
        else if (rt.kind === 'fronteira') ctx.setLineDash([18, 8, 4, 8]);

        rt.points.forEach((pt, idx) => {
          const px = (pt.x / 100) * canvas.width;
          const py = (pt.y / 100) * canvas.height;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
      }

      if (textureRef.current) {
        textureRef.current.dispose();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = 4;
      tex.needsUpdate = true;

      textureRef.current = tex;
      mat.map = tex;
      mat.needsUpdate = true;
      setTextureReady(true);
    };

    if (map.imageUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => finalizeCanvasTexture(img);
      img.onerror = () => setTextureReady(true);
      img.src = map.imageUrl;
      return;
    }

    const svgEl = hiddenSvgWrapRef.current?.querySelector('svg');
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const img = new Image();
    img.onload = () => {
      finalizeCanvasTexture(img);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setTextureReady(true);
    };
    img.src = url;
  }, [map.imageUrl, map.routes, showRoutes, visibleRoutes]);

  // Initialize Three.js Scene, Camera, Renderer, Sphere, and OrbitControls
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 2.75);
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
    controls.enablePan = false;
    controls.minDistance = 1.55;
    controls.maxDistance = 4.6;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.8;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 0.55;
    controlsRef.current = controls;

    const handleControlStart = () => {
      interactingRef.current = true;
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      if (pauseOnInteractRef.current) {
        controls.autoRotate = false;
      }
    };
    const handleControlEnd = () => {
      interactingRef.current = false;
      if (autoRotateRef.current) {
        if (pauseOnInteractRef.current) {
          resumeTimerRef.current = window.setTimeout(() => {
            if (!interactingRef.current && autoRotateRef.current && controlsRef.current) {
              controlsRef.current.autoRotate = true;
            }
          }, 1200);
        } else {
          controls.autoRotate = true;
        }
      }
    };
    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('end', handleControlEnd);

    // Lighting
    const ambient = new THREE.AmbientLight(0xffffff, darkMode ? 1.05 : 1.25);
    scene.add(ambient);

    const sunLight = new THREE.DirectionalLight(0xfff8eb, 1.35);
    sunLight.position.set(4, 3, 4);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.45);
    rimLight.position.set(-4, -2, -3);
    scene.add(rimLight);

    // Main Globe Sphere
    const sphereGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 48);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.04,
    });
    sphereMatRef.current = sphereMat;
    const globeMesh = new THREE.Mesh(sphereGeo, sphereMat);
    scene.add(globeMesh);

    // Subtle Atmosphere Halo
    const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.035, 48, 32);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: darkMode ? 0x38bdf8 : 0x0ea5e9,
      transparent: true,
      opacity: darkMode ? 0.1 : 0.07,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    scene.add(atmoMesh);

    // Group for 3D pin anchor dots
    const anchorsGroup = new THREE.Group();
    pinAnchorsGroupRef.current = anchorsGroup;
    scene.add(anchorsGroup);

    // Handle Resize
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Reusable vectors for 60fps HTML pin projection
    const projected = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    const normal = new THREE.Vector3();

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);

      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (cw <= 0 || ch <= 0) return;

      for (const item of pinsRef.current) {
        const el = pinElsRef.current[item.pin.id];
        if (!el) continue;

        normal.copy(item.pos3d).normalize();
        toCam.copy(camera.position).sub(item.pos3d).normalize();
        const facing = normal.dot(toCam);

        if (facing <= 0.06) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        projected.copy(item.pos3d).project(camera);
        if (projected.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const sx = (projected.x * 0.5 + 0.5) * cw;
        const sy = (-projected.y * 0.5 + 0.5) * ch;
        const fade = Math.min(1, (facing - 0.06) * 4);

        el.style.opacity = String(fade);
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    };
    animate();

    // Initial texture build
    rebuildTexture();

    return () => {
      cancelAnimationFrame(rafId);
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('end', handleControlEnd);
      ro.disconnect();
      controls.dispose();
      sphereGeo.dispose();
      sphereMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      if (textureRef.current) {
        textureRef.current.dispose();
        textureRef.current = null;
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      cameraRef.current = null;
      controlsRef.current = null;
      sphereMatRef.current = null;
      pinAnchorsGroupRef.current = null;
    };
  }, [darkMode, rebuildTexture]);

  // Rebuild texture when map visual inputs change
  useEffect(() => {
    rebuildTexture();
  }, [rebuildTexture, map.preset, map.drawing, showGrid, darkMode]);

  // Sync 3D surface anchor dots on sphere
  useEffect(() => {
    const group = pinAnchorsGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) {
          child.material.dispose();
        }
      }
    }

    const dotGeo = new THREE.SphereGeometry(0.015, 12, 10);
    for (const item of pinsWithCoords) {
      const isSelected = item.pin.id === selectedPinId;
      const dotMat = new THREE.MeshBasicMaterial({
        color: isSelected ? '#ffffff' : item.color,
      });
      const mesh = new THREE.Mesh(dotGeo, dotMat);
      mesh.position.copy(item.pos3d);
      if (isSelected) mesh.scale.setScalar(1.4);
      group.add(mesh);
    }

    return () => {
      dotGeo.dispose();
    };
  }, [pinsWithCoords, selectedPinId]);

  const handleZoom = (factor: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const dist = camera.position.length();
    const nextDist = Math.max(1.55, Math.min(4.6, dist * factor));
    camera.position.setLength(nextDist);
    controls.update();
  };

  const handleResetView = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    camera.position.set(0, 0.35, 2.75);
    controls.target.set(0, 0, 0);
    controls.update();
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[var(--bg-app)] select-none">
      {/* Hidden offscreen SVG source used to bake equirectangular CanvasTexture when no imageUrl is set */}
      {!map.imageUrl && (
        <div
          ref={hiddenSvgWrapRef}
          aria-hidden="true"
          className="fixed -left-[9999px] -top-[9999px] w-[1200px] h-[760px] pointer-events-none opacity-0"
        >
          <MapArtworkSvg
            preset={map.preset}
            showGrid={showGrid}
            darkMode={darkMode}
            scaleUnit={map.scaleUnit}
            scaleFactor={map.scaleFactor}
            showCompass={false}
            showScaleBar={false}
            forGlobeTexture
            drawing={filteredDrawing ?? map.drawing}
          />
        </div>
      )}

      {/* Three.js WebGL Canvas Container */}
      <div
        ref={containerRef}
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Projected Interactive Pins Overlay (read-only click to inspect) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {pinsWithCoords.map(({ pin, displayLabel, color, isChildMap }) => {
          const isSelected = pin.id === selectedPinId;
          const pinColor = color || CATEGORY_FALLBACK_COLORS[pin.category] || '#1D4ED8';
          return (
            <button
              key={pin.id}
              ref={(el) => {
                pinElsRef.current[pin.id] = el;
              }}
              type="button"
              aria-label={`Inspecionar pino ${displayLabel}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPin(pin.id);
              }}
              style={{ opacity: 0, left: 0, top: 0 }}
              className="absolute z-10 flex flex-col items-center cursor-pointer focus:outline-none group"
            >
              {showLabels && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shadow-lg whitespace-nowrap border transition-transform ${
                    isSelected
                      ? 'scale-110 bg-[var(--accent-primary)] text-[var(--accent-contrast)] border-white/70'
                      : 'bg-[var(--bg-surface)]/92 text-[var(--text-primary)] border-[var(--border-subtle)] group-hover:scale-105'
                  }`}
                  style={!isSelected ? { borderColor: pinColor } : undefined}
                >
                  {displayLabel}
                  {isChildMap ? ' ↳' : ''}
                </span>
              )}
              <span
                className={`w-2.5 h-2.5 rounded-full border-2 border-white shadow mt-0.5 transition-transform ${
                  isSelected ? 'scale-125 ring-2 ring-[var(--accent-primary)]' : ''
                }`}
                style={{ backgroundColor: pinColor }}
              />
            </button>
          );
        })}
      </div>

      {/* Top Read-Only 3D Banner + Switch to 2D Toggle */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-1.5rem)] flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-md shadow-lg text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-primary)]">
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span>Globo 3D</span>
        </span>
        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
          <Info className="w-3 h-3 shrink-0" />
          <span>Somente visualização · clique nos pins para inspecionar</span>
        </span>
        <button
          type="button"
          onClick={onSwitchTo2D}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[11px] font-medium hover:brightness-110 transition-all cursor-pointer"
        >
          <Pencil className="w-3 h-3" />
          <span>Voltar ao 2D para editar</span>
        </button>
      </div>

      {/* Loading indicator while texture bakes */}
      {!textureReady && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)]/90 border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] flex items-center gap-2 shadow">
            <Compass className="w-3.5 h-3.5 animate-spin text-[var(--accent-primary)]" />
            <span>Projetando globo 3D...</span>
          </div>
        </div>
      )}

      {/* Bottom-Left 3D Camera Controls */}
      <div className="absolute bottom-4 left-4 z-20 flex items-center gap-0.5 p-1 bg-[var(--bg-surface)]/92 backdrop-blur-md border border-[var(--border-subtle)] rounded-xl shadow-lg">
        <AccessibleTooltip content="Afastar globo">
          <button
            type="button"
            onClick={() => handleZoom(1.18)}
            aria-label="Afastar globo"
            className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
        <AccessibleTooltip content="Aproximar globo">
          <button
            type="button"
            onClick={() => handleZoom(0.84)}
            aria-label="Aproximar globo"
            className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
        <AccessibleTooltip content={autoRotate ? 'Pausar rotação automática' : 'Girar globo automaticamente'}>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            aria-label={autoRotate ? 'Pausar rotação automática' : 'Girar globo automaticamente'}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              autoRotate
                ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
            }`}
          >
            <RotateCw className={`w-3.5 h-3.5 ${autoRotate ? 'animate-[spin_12s_linear_infinite]' : ''}`} />
          </button>
        </AccessibleTooltip>
        <AccessibleTooltip content={pauseOnInteract ? 'Pausa ao arrastar ativada (clique para manter girando)' : 'Mantém girando ao arrastar (clique para pausar ao interagir)'}>
          <button
            type="button"
            onClick={() => setPauseOnInteract((v) => !v)}
            aria-label="Alternar pausa ao interagir"
            aria-pressed={pauseOnInteract}
            className={`px-2 py-1 text-[10px] font-medium rounded-lg transition-colors cursor-pointer ${
              pauseOnInteract
                ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
            }`}
          >
            {pauseOnInteract ? 'Auto-pausa' : 'Contínuo'}
          </button>
        </AccessibleTooltip>
        <AccessibleTooltip content="Centralizar globo">
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Centralizar globo"
            className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
          >
            <Maximize className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
      </div>
    </div>
  );
}
