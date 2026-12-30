import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { Box, RotateCw } from 'lucide-react';
import { AccessibleTooltip } from '../ui';

export interface Object3DPreviewProps {
  modelUrl: string;
  modelName?: string;
  accentColor?: string;
  className?: string;
}

export function Object3DPreview({
  modelUrl,
  modelName,
  accentColor = '#06B6D4',
  className = '',
}: Object3DPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !modelUrl) return;

    setErrorMsg(null);
    const width = Math.max(220, container.clientWidth || 320);
    const height = Math.max(180, container.clientHeight || 220);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setErrorMsg('Preview 3D indisponível neste navegador.');
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 1000);
    camera.position.set(0, 1.1, 3.6);
    camera.lookAt(0, 0, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(3, 5, 4);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(new THREE.Color(accentColor), 0.7);
    rimLight.position.set(-3, -2, -3);
    scene.add(rimLight);

    const pivot = new THREE.Group();
    scene.add(pivot);

    const centerAndScale = (obj: THREE.Object3D) => {
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const scale = 1.9 / maxDim;
      obj.scale.setScalar(scale);
      obj.position.sub(center.multiplyScalar(scale));
      pivot.add(obj);
    };

    const lowerName = (modelName || modelUrl).toLowerCase();
    let cancelled = false;

    if (lowerName.endsWith('.obj') || modelUrl.startsWith('data:text/plain')) {
      const loader = new OBJLoader();
      loader.load(
        modelUrl,
        (obj) => {
          if (cancelled) return;
          obj.traverse((child) => {
            if (child instanceof THREE.Mesh && !child.material) {
              child.material = new THREE.MeshStandardMaterial({
                color: new THREE.Color(accentColor),
                roughness: 0.45,
                metalness: 0.25,
              });
            }
          });
          centerAndScale(obj);
        },
        undefined,
        () => {
          if (!cancelled) setErrorMsg('Não foi possível carregar o modelo .OBJ.');
        }
      );
    } else {
      const loader = new GLTFLoader();
      loader.load(
        modelUrl,
        (gltf) => {
          if (cancelled) return;
          centerAndScale(gltf.scene);
        },
        undefined,
        () => {
          if (!cancelled) setErrorMsg('Não foi possível carregar o modelo 3D (.GLB/.GLTF).');
        }
      );
    }

    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      pivot.rotation.y += dx * 0.012;
      pivot.rotation.x = Math.max(-1.2, Math.min(1.2, pivot.rotation.x + dy * 0.012));
    };
    const onPointerUp = () => {
      dragging = false;
    };

    const domEl = renderer.domElement;
    domEl.style.touchAction = 'none';
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (autoRotateRef.current && !dragging) {
        pivot.rotation.y += 0.008;
      }
      renderer?.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const w = Math.max(220, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer?.dispose();
    };
  }, [modelUrl, modelName, accentColor]);

  return (
    <div className={`relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/70 overflow-hidden ${className}`}>
      <div ref={containerRef} className="w-full h-52 cursor-grab active:cursor-grabbing" />
      <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[var(--bg-surface)]/85 border border-[var(--border-subtle)] text-[10px] font-medium text-[var(--text-secondary)] inline-flex items-center gap-1">
        <Box className="w-3 h-3 text-[var(--accent-primary)]" />
        <span className="truncate max-w-[140px]">{modelName || 'Objeto 3D'}</span>
      </div>
      <div className="absolute top-2 right-2">
        <AccessibleTooltip content={autoRotate ? 'Pausar rotação' : 'Girar automaticamente'} side="left">
          <button
            type="button"
            aria-label={autoRotate ? 'Pausar rotação 3D' : 'Ativar rotação 3D'}
            onClick={() => setAutoRotate((v) => !v)}
            className={`w-7 h-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 flex items-center justify-center cursor-pointer ${
              autoRotate ? 'text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
      </div>
      {errorMsg && (
        <div className="absolute inset-0 flex items-center justify-center bg-[var(--bg-app)]/90 p-4 text-center text-xs text-rose-400">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
