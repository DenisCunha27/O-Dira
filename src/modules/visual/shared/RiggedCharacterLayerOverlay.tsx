import { useCallback, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Crosshair, Eye, FlipHorizontal2, RotateCcw } from 'lucide-react';
import type {
  VisualPaintLayer,
  VisualRiggedCharacterLayer,
} from '../../../core/types/vault';
import {
  normalizeGachaNebulaConfig,
  type GachaNebulaConfig,
  type GachaRigBoneOverride,
  type GachaRigPartName,
} from '../../../shared/utils/gachaNebulaTypes';
import {
  applyRigBoneMoveDrag,
  applyRigBoneRotateDrag,
  getRigBoneOverride,
} from '../../../shared/utils/gachaDirectEdit';
import { AccessibleTooltip } from '../../../shared/ui';
import { AvatarSvg } from '../modes/novo/tabs/avatar/AvatarSvg';
import type { GachaPoseInteractive } from '../modes/novo/tabs/avatar/GachaNebulaSvg';

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function lerpNum(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function lerpAngleDeg(a: number, b: number, u: number): number {
  let diff = ((b - a + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return a + diff * u;
}

/**
 * Smoothly interpolates rigged character layers (bone rigOverrides, pupil gaze,
 * placement, scale and opacity) between two animation keyframes using easeInOutCubic.
 */
export function interpolateFrameLayers(
  layersA: VisualPaintLayer[],
  layersB: VisualPaintLayer[],
  rawT: number
): VisualPaintLayer[] {
  const u = easeInOutCubic(rawT);
  if (u <= 0.0001) return layersA;
  if (u >= 0.9999) return layersB;

  const byId = new Map<string, VisualPaintLayer>();
  const byCharName = new Map<string, VisualPaintLayer>();
  for (const lb of layersB) {
    byId.set(lb.id, lb);
    if (lb.riggedCharacter?.name) {
      byCharName.set(lb.riggedCharacter.name, lb);
    }
  }

  return layersA.map((la) => {
    const lb =
      byId.get(la.id) ??
      (la.riggedCharacter?.name ? byCharName.get(la.riggedCharacter.name) : undefined);
    if (!lb) return la;

    const nextOpacity = lerpNum(la.opacity, lb.opacity, u);
    if (!la.riggedCharacter || !lb.riggedCharacter) {
      return { ...la, opacity: nextOpacity };
    }

    const rA = la.riggedCharacter;
    const rB = lb.riggedCharacter;
    const gA = normalizeGachaNebulaConfig(rA.config.gachaNebula);
    const gB = normalizeGachaNebulaConfig(rB.config.gachaNebula);

    const ovA = gA.rigOverrides ?? {};
    const ovB = gB.rigOverrides ?? {};
    const boneKeys = new Set<GachaRigPartName>([
      ...(Object.keys(ovA) as GachaRigPartName[]),
      ...(Object.keys(ovB) as GachaRigPartName[]),
    ]);

    const nextOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>> = {};
    for (const key of boneKeys) {
      const a = ovA[key] ?? { dx: 0, dy: 0, rot: 0 };
      const b = ovB[key] ?? { dx: 0, dy: 0, rot: 0 };
      nextOverrides[key] = {
        dx: lerpNum(a.dx, b.dx, u),
        dy: lerpNum(a.dy, b.dy, u),
        rot: lerpAngleDeg(a.rot, b.rot, u),
      };
    }

    return {
      ...la,
      opacity: nextOpacity,
      riggedCharacter: {
        ...rA,
        x: lerpNum(rA.x, rB.x, u),
        y: lerpNum(rA.y, rB.y, u),
        scale: lerpNum(rA.scale, rB.scale, u),
        config: {
          ...rA.config,
          gachaNebula: {
            ...gA,
            rigOverrides: nextOverrides,
            eyeGazeX: lerpNum(gA.eyeGazeX ?? 0, gB.eyeGazeX ?? 0, u),
            eyeGazeY: lerpNum(gA.eyeGazeY ?? 0, gB.eyeGazeY ?? 0, u),
          },
        },
      },
    };
  });
}

export interface SinglePassVideoSample {
  idxA: number;
  idxB: number;
  frac: number;
}

/**
 * Builds a single-pass (start-to-finish, ONCE) frame sampling plan for video export.
 * Never wraps back to frame 0 and never duplicates the loop.
 */
export function buildSinglePassVideoSamples(
  frameHolds: readonly number[],
  fps: number,
  smoothMode: boolean
): { captureFps: number; totalDurationSec: number; samples: SinglePassVideoSample[] } {
  const safeFps = Math.max(1, Math.min(60, Math.round(fps || 12)));
  const captureFps = smoothMode ? 30 : Math.max(1, Math.min(30, safeFps));

  const seq: number[] = [];
  frameHolds.forEach((hold, idx) => {
    const repeat = Math.max(1, Math.min(8, Math.round(hold || 1)));
    for (let r = 0; r < repeat; r++) seq.push(idx);
  });
  if (seq.length === 0) {
    return { captureFps, totalDurationSec: 1 / safeFps, samples: [{ idxA: 0, idxB: 0, frac: 0 }] };
  }

  const totalSteps = seq.length;
  const totalDurationSec = totalSteps / safeFps;
  const totalOutFrames = Math.max(1, Math.round(totalDurationSec * captureFps));
  const samples: SinglePassVideoSample[] = [];

  for (let f = 0; f < totalOutFrames; f++) {
    const tSec = f / captureFps;
    const floatStep = Math.min(totalSteps - 1, tSec * safeFps);
    const stepA = Math.floor(floatStep);
    const stepB = Math.min(totalSteps - 1, stepA + 1);
    const frac = smoothMode && stepA < stepB ? floatStep - stepA : 0;
    samples.push({
      idxA: seq[stepA] ?? 0,
      idxB: seq[stepB] ?? seq[stepA] ?? 0,
      frac,
    });
  }

  return { captureFps, totalDurationSec, samples };
}

const RIG_PART_LABELS: Partial<Record<GachaRigPartName, string>> = {
  head: 'Cabeça',
  body: 'Tronco',
  belt: 'Quadril',
  shoulder: 'Braço Esq.',
  handx: 'Mão Esq.',
  backshoulder: 'Braço Dir.',
  backhand: 'Mão Dir.',
  thigh: 'Perna Esq.',
  foot: 'Pé Esq.',
  backthigh: 'Perna Dir.',
  backfoot: 'Pé Dir.',
  wings: 'Asas',
  tail: 'Cauda',
  cape: 'Capa',
  backhair: 'Cabelo Trás',
  scarf: 'Cachecol',
  weapon: 'Arma Dir.',
  backweapon: 'Arma Esq.',
  shield: 'Escudo',
};

interface RigDragState {
  layerId: string;
  pointerId: number;
  part: GachaRigPartName;
  action: 'move' | 'rotate';
  startClientX: number;
  startClientY: number;
  origOv: GachaRigBoneOverride;
  baseOverrides: Partial<Record<GachaRigPartName, GachaRigBoneOverride>>;
  flipMul: number;
  scalePx: number;
}

export interface RiggedCharacterCanvasLayersProps {
  layers: VisualPaintLayer[];
  activeLayerId: string;
  canvasWidth: number;
  canvasHeight: number;
  selectedRigPart: GachaRigPartName | null;
  onSelectRigPart: (part: GachaRigPartName | null) => void;
  onSelectLayer: (layerId: string) => void;
  onUpdateRiggedLayer: (
    layerId: string,
    updater: (prev: VisualRiggedCharacterLayer) => VisualRiggedCharacterLayer
  ) => void;
}

export function RiggedCharacterCanvasLayers({
  layers,
  activeLayerId,
  canvasWidth,
  canvasHeight,
  selectedRigPart,
  onSelectRigPart,
  onSelectLayer,
  onUpdateRiggedLayer,
}: RiggedCharacterCanvasLayersProps) {
  const [hoveredPart, setHoveredPart] = useState<GachaRigPartName | null>(null);
  const dragRef = useRef<RigDragState | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const riggedLayers = useMemo(
    () => layers.filter((l) => l.visible && Boolean(l.riggedCharacter)),
    [layers]
  );

  const handleRigPartPointerDown = useCallback(
    (
      layer: VisualPaintLayer,
      part: GachaRigPartName,
      mode: 'move' | 'rotate',
      e: ReactPointerEvent<SVGElement>
    ) => {
      if (e.button !== 0 || !layer.riggedCharacter || layer.locked) return;
      e.stopPropagation();
      e.preventDefault();
      onSelectLayer(layer.id);
      onSelectRigPart(part);

      const gacha = normalizeGachaNebulaConfig(layer.riggedCharacter.config.gachaNebula);
      const baseOverrides = gacha.rigOverrides ?? {};
      const origOv = getRigBoneOverride(baseOverrides, part);
      const flipMul = layer.riggedCharacter.flipX || gacha.flipX ? -1 : 1;
      const rect = containerRef.current?.getBoundingClientRect();
      const scalePx = rect && rect.height > 0 ? 640 / rect.height : 1;

      dragRef.current = {
        layerId: layer.id,
        pointerId: e.pointerId,
        part,
        action: e.altKey ? 'move' : mode,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origOv,
        baseOverrides,
        flipMul,
        scalePx,
      };
      containerRef.current?.setPointerCapture(e.pointerId);
    },
    [onSelectLayer, onSelectRigPart]
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      e.stopPropagation();
      const screenDx = e.clientX - drag.startClientX;
      const screenDy = e.clientY - drag.startClientY;
      const flashDx = (screenDx * drag.scalePx * drag.flipMul) / 1.92;
      const flashDy = (screenDy * drag.scalePx) / 1.92;

      const nextOv =
        drag.action === 'rotate'
          ? applyRigBoneRotateDrag(
              drag.baseOverrides,
              drag.part,
              drag.origOv,
              screenDx * 0.85 * drag.flipMul,
              e.shiftKey
            )
          : applyRigBoneMoveDrag(
              drag.baseOverrides,
              drag.part,
              drag.origOv,
              flashDx,
              flashDy,
              e.shiftKey
            );

      onUpdateRiggedLayer(drag.layerId, (prev) => {
        const g = normalizeGachaNebulaConfig(prev.config.gachaNebula);
        return {
          ...prev,
          config: {
            ...prev.config,
            gachaNebula: {
              ...g,
              rigOverrides: nextOv,
            },
          },
        };
      });
    },
    [onUpdateRiggedLayer]
  );

  const handlePointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      containerRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture was already released
    }
  }, []);

  if (riggedLayers.length === 0) return null;

  return (
    <div
      ref={containerRef}
      data-rigged-layers-root="true"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="absolute inset-0 pointer-events-none z-20 overflow-hidden"
    >
      {riggedLayers.map((layer) => {
        const rc = layer.riggedCharacter;
        if (!rc) return null;
        const isActive = layer.id === activeLayerId && !layer.locked;
        const charH = canvasHeight * Math.max(0.2, Math.min(2.5, rc.scale || 0.85));
        const charW = charH * 0.5;
        const leftPct = 50 + (rc.x / Math.max(1, canvasWidth)) * 100;
        const topPct = 50 + (rc.y / Math.max(1, canvasHeight)) * 100;
        const widthPct = (charW / Math.max(1, canvasWidth)) * 100;
        const heightPct = (charH / Math.max(1, canvasHeight)) * 100;

        const gacha = normalizeGachaNebulaConfig(rc.config.gachaNebula);
        const effectiveConfig = {
          ...rc.config,
          flipX: Boolean(rc.flipX),
          gachaNebula: {
            ...gacha,
            flipX: Boolean(rc.flipX ?? gacha.flipX),
          },
        };

        const poseInteractive: GachaPoseInteractive | undefined = isActive
          ? {
              enabled: true,
              selectedRigPart,
              hoveredRigPart: hoveredPart,
              onHoverRigPart: setHoveredPart,
              onRigPartPointerDown: (part, mode, e) =>
                handleRigPartPointerDown(layer, part, mode, e),
            }
          : undefined;

        return (
          <div
            key={layer.id}
            data-rigged-layer-id={layer.id}
            data-rigged-left={String(leftPct)}
            data-rigged-top={String(topPct)}
            data-rigged-width={String(widthPct)}
            data-rigged-height={String(heightPct)}
            data-rigged-opacity={String(layer.opacity)}
            style={{
              position: 'absolute',
              left: `${leftPct}%`,
              top: `${topPct}%`,
              width: `${widthPct}%`,
              height: `${heightPct}%`,
              transform: 'translate(-50%, -50%)',
              opacity: layer.opacity,
              pointerEvents: isActive ? 'auto' : 'none',
            }}
          >
            <AvatarSvg
              config={effectiveConfig}
              name={rc.name}
              cropMode="full"
              transparent
              gachaPoseInteractive={poseInteractive}
              className="w-full h-full overflow-visible"
            />
          </div>
        );
      })}
    </div>
  );
}

export interface RiggedCharacterMiniToolbarProps {
  layer: VisualPaintLayer;
  selectedRigPart: GachaRigPartName | null;
  onUpdateRiggedLayer: (
    updater: (prev: VisualRiggedCharacterLayer) => VisualRiggedCharacterLayer
  ) => void;
  onResetPose: () => void;
}

export function RiggedCharacterMiniToolbar({
  layer,
  selectedRigPart,
  onUpdateRiggedLayer,
  onResetPose,
}: RiggedCharacterMiniToolbarProps) {
  const rc = layer.riggedCharacter;
  if (!rc) return null;

  const gacha = normalizeGachaNebulaConfig(rc.config.gachaNebula);
  const gazeX = gacha.eyeGazeX ?? 0;
  const gazeY = gacha.eyeGazeY ?? 0;

  const patchGacha = (patch: Partial<GachaNebulaConfig>) => {
    onUpdateRiggedLayer((prev) => {
      const cur = normalizeGachaNebulaConfig(prev.config.gachaNebula);
      return {
        ...prev,
        config: {
          ...prev.config,
          gachaNebula: {
            ...cur,
            ...patch,
          },
        },
      };
    });
  };

  const handlePadPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1 && e.type === 'pointermove') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
    patchGacha({
      eyeGazeX: Math.round(nx * 10 * 10) / 10,
      eyeGazeY: Math.round(ny * 8 * 10) / 10,
    });
  };

  return (
    <div
      className="absolute top-2 left-1/2 -translate-x-1/2 z-30 max-w-[95%] flex flex-wrap items-center justify-center gap-2 px-2.5 py-1.5 rounded-xl border shadow-lg text-[11px]"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--cg-surface) 94%, transparent)',
        borderColor: 'var(--cg-border)',
        color: 'var(--cg-ink)',
      }}
    >
      <span className="font-semibold text-[var(--cg-accent)] truncate max-w-[110px]">
        {rc.name}
      </span>

      {selectedRigPart ? (
        <span className="px-1.5 py-0.5 rounded bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] text-[10px] font-medium">
          {RIG_PART_LABELS[selectedRigPart] ?? selectedRigPart}
        </span>
      ) : (
        <span className="hidden sm:inline text-[10px] text-[var(--cg-ink-muted)]">
          Arraste ossos p/ posar (Alt = mover)
        </span>
      )}

      {/* Pupil Gaze 2D Pad */}
      <div className="flex items-center gap-1.5 pl-1 border-l border-[var(--cg-border)]">
        <Eye className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] shrink-0" aria-hidden="true" />
        <div
          role="slider"
          aria-label="Direção das pupilas"
          aria-valuemin={-10}
          aria-valuemax={10}
          aria-valuenow={Math.round(gazeX)}
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePadPointer(e);
          }}
          onPointerMove={handlePadPointer}
          className="relative w-10 h-7 rounded-md border border-[var(--cg-border)] bg-[var(--cg-bg)] cursor-crosshair touch-none shrink-0"
        >
          <span
            className="absolute w-2 h-2 rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{
              backgroundColor: 'var(--cg-accent)',
              left: `${50 + (gazeX / 10) * 38}%`,
              top: `${50 + (gazeY / 8) * 38}%`,
            }}
          />
        </div>
        <AccessibleTooltip content="Centralizar pupilas">
          <button
            type="button"
            aria-label="Centralizar pupilas"
            onClick={() => patchGacha({ eyeGazeX: 0, eyeGazeY: 0 })}
            className="w-6 h-6 rounded-md inline-flex items-center justify-center border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
          >
            <Crosshair className="w-3 h-3" />
          </button>
        </AccessibleTooltip>
      </div>

      {/* Placement & Scale */}
      <div className="flex items-center gap-1.5 pl-1 border-l border-[var(--cg-border)]">
        <label className="flex items-center gap-1">
          <span className="text-[10px] text-[var(--cg-ink-muted)]">X</span>
          <input
            type="range"
            min={-400}
            max={400}
            step={4}
            value={Math.round(rc.x)}
            aria-label="Posição horizontal da personagem"
            onChange={(e) =>
              onUpdateRiggedLayer((prev) => ({ ...prev, x: Number(e.target.value) }))
            }
            className="w-14 accent-[var(--cg-accent)]"
          />
        </label>
        <label className="flex items-center gap-1">
          <span className="text-[10px] text-[var(--cg-ink-muted)]">Y</span>
          <input
            type="range"
            min={-400}
            max={400}
            step={4}
            value={Math.round(rc.y)}
            aria-label="Posição vertical da personagem"
            onChange={(e) =>
              onUpdateRiggedLayer((prev) => ({ ...prev, y: Number(e.target.value) }))
            }
            className="w-14 accent-[var(--cg-accent)]"
          />
        </label>
        <label className="flex items-center gap-1">
          <span className="text-[10px] text-[var(--cg-ink-muted)]">Tam.</span>
          <input
            type="range"
            min={0.25}
            max={2}
            step={0.05}
            value={rc.scale}
            aria-label="Tamanho da personagem"
            onChange={(e) =>
              onUpdateRiggedLayer((prev) => ({ ...prev, scale: Number(e.target.value) }))
            }
            className="w-14 accent-[var(--cg-accent)]"
          />
        </label>
        <AccessibleTooltip content="Espelhar personagem">
          <button
            type="button"
            aria-label="Espelhar personagem"
            onClick={() =>
              onUpdateRiggedLayer((prev) => ({ ...prev, flipX: !prev.flipX }))
            }
            className="w-6 h-6 rounded-md inline-flex items-center justify-center border cursor-pointer"
            style={{
              backgroundColor: rc.flipX ? 'var(--cg-accent-soft)' : 'transparent',
              borderColor: rc.flipX ? 'var(--cg-accent)' : 'var(--cg-border)',
              color: rc.flipX ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
            }}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
        <AccessibleTooltip content="Resetar pose do rig">
          <button
            type="button"
            aria-label="Resetar pose do rig"
            onClick={onResetPose}
            className="w-6 h-6 rounded-md inline-flex items-center justify-center border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
      </div>
    </div>
  );
}
