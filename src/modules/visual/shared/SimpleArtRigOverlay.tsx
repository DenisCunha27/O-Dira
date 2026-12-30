import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Bone,
  Check,
  Move,
  Plus,
  RotateCcw,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import {
  createHumanoidRigBones,
  hasActiveRigPose,
  resetArtRigPose,
  solveArtRigHierarchy,
  type ArtRigBone,
} from '../../../shared/utils/artRigLogic';
import { generateId } from '../../../shared/utils/vaultLogic';
import { AccessibleTooltip } from '../../../shared/ui';

export type RigInteractionMode = 'pose' | 'add';

export interface SimpleArtRigCanvasSvgProps {
  width: number;
  height: number;
  bones: ArtRigBone[];
  rigMode: RigInteractionMode;
  selectedBoneId: string | null;
  onSelectBone: (id: string | null) => void;
  onChangeBones: (next: ArtRigBone[]) => void;
}

type DragAction =
  | {
      kind: 'rotate';
      boneId: string;
      pivotX: number;
      pivotY: number;
      startPointerAngleRad: number;
      startAngleDeg: number;
    }
  | {
      kind: 'move';
      boneId: string;
      startX: number;
      startY: number;
      origOffsetX: number;
      origOffsetY: number;
    }
  | {
      kind: 'draw_bone';
      startX: number;
      startY: number;
      currX: number;
      currY: number;
      parentId: string | null;
    };

export function SimpleArtRigCanvasSvg({
  width,
  height,
  bones,
  rigMode,
  selectedBoneId,
  onSelectBone,
  onChangeBones,
}: SimpleArtRigCanvasSvgProps) {
  const [draftBone, setDraftBone] = useState<{
    x: number;
    y: number;
    endX: number;
    endY: number;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragAction | null>(null);

  const solved = useMemo(() => solveArtRigHierarchy(bones), [bones]);

  const toCanvasCoords = (e: ReactPointerEvent<SVGElement>): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * width,
      y: ((e.clientY - rect.top) / rect.height) * height,
    };
  };

  const handleSvgPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (rigMode !== 'add') return;
    e.stopPropagation();
    const pt = toCanvasCoords(e);
    const parentId =
      selectedBoneId && bones.some((b) => b.id === selectedBoneId) ? selectedBoneId : null;
    dragRef.current = {
      kind: 'draw_bone',
      startX: pt.x,
      startY: pt.y,
      currX: pt.x,
      currY: pt.y,
      parentId,
    };
    setDraftBone({ x: pt.x, y: pt.y, endX: pt.x, endY: pt.y });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSvgPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const dr = dragRef.current;
    if (!dr) return;
    e.stopPropagation();
    const pt = toCanvasCoords(e);

    if (dr.kind === 'draw_bone') {
      dr.currX = pt.x;
      dr.currY = pt.y;
      setDraftBone({ x: dr.startX, y: dr.startY, endX: pt.x, endY: pt.y });
      return;
    }

    if (dr.kind === 'rotate') {
      const curAngle = Math.atan2(pt.y - dr.pivotY, pt.x - dr.pivotX);
      let deltaRad = curAngle - dr.startPointerAngleRad;
      while (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
      while (deltaRad < -Math.PI) deltaRad += Math.PI * 2;
      const nextAngle = Math.round((dr.startAngleDeg + (deltaRad * 180) / Math.PI) * 10) / 10;
      onChangeBones(bones.map((b) => (b.id === dr.boneId ? { ...b, angleDeg: nextAngle } : b)));
      return;
    }

    if (dr.kind === 'move') {
      const dx = Math.round((pt.x - dr.startX) * 10) / 10;
      const dy = Math.round((pt.y - dr.startY) * 10) / 10;
      onChangeBones(
        bones.map((b) =>
          b.id === dr.boneId
            ? { ...b, offsetX: dr.origOffsetX + dx, offsetY: dr.origOffsetY + dy }
            : b
        )
      );
    }
  };

  const handleSvgPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    const dr = dragRef.current;
    if (!dr) return;
    e.stopPropagation();
    dragRef.current = null;

    if (dr.kind === 'draw_bone') {
      setDraftBone(null);
      const len = Math.hypot(dr.currX - dr.startX, dr.currY - dr.startY);
      if (len >= Math.max(2, Math.min(width, height) * 0.02)) {
        const newBone: ArtRigBone = {
          id: generateId('bone'),
          name: `Osso ${bones.length + 1}`,
          parentId: dr.parentId,
          x: Math.round(dr.startX * 10) / 10,
          y: Math.round(dr.startY * 10) / 10,
          endX: Math.round(dr.currX * 10) / 10,
          endY: Math.round(dr.currY * 10) / 10,
          angleDeg: 0,
          offsetX: 0,
          offsetY: 0,
          radius: Math.round(Math.max(12, len * 1.15) * 10) / 10,
        };
        onChangeBones([...bones, newBone]);
        onSelectBone(newBone.id);
      }
    }
  };

  const startRotateBone = (e: ReactPointerEvent<SVGElement>, bone: ArtRigBone) => {
    if (rigMode === 'add') return;
    e.stopPropagation();
    onSelectBone(bone.id);
    const pose = solved.get(bone.id);
    if (!pose) return;
    const pt = toCanvasCoords(e);
    dragRef.current = {
      kind: 'rotate',
      boneId: bone.id,
      pivotX: pose.posedStartX,
      pivotY: pose.posedStartY,
      startPointerAngleRad: Math.atan2(pt.y - pose.posedStartY, pt.x - pose.posedStartX),
      startAngleDeg: bone.angleDeg,
    };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const startMoveBone = (e: ReactPointerEvent<SVGElement>, bone: ArtRigBone) => {
    if (rigMode === 'add') return;
    e.stopPropagation();
    onSelectBone(bone.id);
    const pt = toCanvasCoords(e);
    dragRef.current = {
      kind: 'move',
      boneId: bone.id,
      startX: pt.x,
      startY: pt.y,
      origOffsetX: bone.offsetX ?? 0,
      origOffsetY: bone.offsetY ?? 0,
    };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const pinR = Math.max(0.9, Math.min(width, height) * 0.014);
  const boneHalfW = pinR * 0.85;

  return (
    <svg
      ref={svgRef}
      data-testid="art-rig-overlay"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      onPointerDown={handleSvgPointerDown}
      onPointerMove={handleSvgPointerMove}
      onPointerUp={handleSvgPointerUp}
      onPointerCancel={handleSvgPointerUp}
      className={`absolute inset-0 w-full h-full z-20 touch-none overflow-visible ${
        rigMode === 'add' ? 'cursor-crosshair' : 'cursor-default'
      }`}
    >
      {bones.map((bone) => {
        const pose = solved.get(bone.id);
        if (!pose) return null;
        const isSelected = bone.id === selectedBoneId;
        const dx = pose.posedEndX - pose.posedStartX;
        const dy = pose.posedEndY - pose.posedStartY;
        const len = Math.max(0.001, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;
        const px = -uy;
        const py = ux;
        const shoulderDist = Math.min(len * 0.25, boneHalfW * 2.2);
        const midX = pose.posedStartX + ux * shoulderDist;
        const midY = pose.posedStartY + uy * shoulderDist;

        const diamondPoints = [
          `${pose.posedStartX},${pose.posedStartY}`,
          `${midX + px * boneHalfW},${midY + py * boneHalfW}`,
          `${pose.posedEndX},${pose.posedEndY}`,
          `${midX - px * boneHalfW},${midY - py * boneHalfW}`,
        ].join(' ');

        const parentPose = bone.parentId ? solved.get(bone.parentId) : null;

        return (
          <g key={bone.id}>
            {parentPose && (
              <line
                x1={parentPose.posedStartX}
                y1={parentPose.posedStartY}
                x2={pose.posedStartX}
                y2={pose.posedStartY}
                stroke="rgba(148,163,184,0.65)"
                strokeWidth={1.25}
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            )}
            <polygon
              points={diamondPoints}
              fill={isSelected ? 'rgba(239,68,68,0.34)' : 'rgba(56,189,248,0.24)'}
              stroke={isSelected ? '#EF4444' : '#38BDF8'}
              strokeWidth={isSelected ? 2 : 1.5}
              vectorEffect="non-scaling-stroke"
              className={rigMode === 'pose' ? 'cursor-grab active:cursor-grabbing' : undefined}
              onPointerDown={(e) => startRotateBone(e, bone)}
            />
            <circle
              cx={pose.posedEndX}
              cy={pose.posedEndY}
              r={pinR * 0.9}
              fill={isSelected ? '#EF4444' : '#38BDF8'}
              stroke="#FFFFFF"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              className={rigMode === 'pose' ? 'cursor-grab active:cursor-grabbing' : undefined}
              onPointerDown={(e) => startRotateBone(e, bone)}
            />
            <circle
              cx={pose.posedStartX}
              cy={pose.posedStartY}
              r={pinR * 1.15}
              fill={bone.parentId === null ? '#F59E0B' : '#0F172A'}
              stroke={isSelected ? '#EF4444' : '#FFFFFF'}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
              className={rigMode === 'pose' ? 'cursor-move' : undefined}
              onPointerDown={(e) => startMoveBone(e, bone)}
            />
          </g>
        );
      })}

      {draftBone && (
        <line
          x1={draftBone.x}
          y1={draftBone.y}
          x2={draftBone.endX}
          y2={draftBone.endY}
          stroke="#F59E0B"
          strokeWidth={2}
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

export interface SimpleArtRigToolbarProps {
  width: number;
  height: number;
  bones: ArtRigBone[];
  rigMode: RigInteractionMode;
  selectedBoneId: string | null;
  onChangeRigMode: (mode: RigInteractionMode) => void;
  onSelectBone: (id: string | null) => void;
  onChangeBones: (next: ArtRigBone[]) => void;
  onBakePose: () => void;
  onClose: () => void;
}

export function SimpleArtRigToolbar({
  width,
  height,
  bones,
  rigMode,
  selectedBoneId,
  onChangeRigMode,
  onSelectBone,
  onChangeBones,
  onBakePose,
  onClose,
}: SimpleArtRigToolbarProps) {
  const posed = useMemo(() => hasActiveRigPose(bones), [bones]);

  const handleDeleteSelected = () => {
    if (!selectedBoneId) return;
    const target = bones.find((b) => b.id === selectedBoneId);
    const next = bones
      .filter((b) => b.id !== selectedBoneId)
      .map((b) => (b.parentId === selectedBoneId ? { ...b, parentId: target?.parentId ?? null } : b));
    onChangeBones(next);
    onSelectBone(next[0]?.id ?? null);
  };

  return (
    <div
      data-testid="art-rig-toolbar"
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[var(--cg-surface)]/95 border border-[var(--cg-border)] backdrop-blur-md shadow-xl text-xs max-w-[94vw] overflow-x-auto no-scrollbar"
    >
      <Bone className="w-3.5 h-3.5 text-[var(--cg-accent)] shrink-0 mr-0.5" />
      <AccessibleTooltip content="Posar ossos (arraste a ponta para girar ou o pino para mover)" side="bottom">
        <button
          type="button"
          aria-label="Modo Posar Ossos"
          aria-pressed={rigMode === 'pose'}
          onClick={() => onChangeRigMode('pose')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-medium shrink-0 cursor-pointer transition-colors ${
            rigMode === 'pose'
              ? 'bg-[var(--cg-accent)] text-white'
              : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
          }`}
        >
          <Move className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Posar</span>
        </button>
      </AccessibleTooltip>

      <AccessibleTooltip content="Criar novo osso arrastando no quadro (vincula ao osso selecionado)" side="bottom">
        <button
          type="button"
          aria-label="Adicionar Osso"
          aria-pressed={rigMode === 'add'}
          onClick={() => onChangeRigMode('add')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-medium shrink-0 cursor-pointer transition-colors ${
            rigMode === 'add'
              ? 'bg-[var(--cg-accent)] text-white'
              : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Osso</span>
        </button>
      </AccessibleTooltip>

      <AccessibleTooltip content="Gerar esqueleto humanoide simples (igual ao Estúdio de Personagens)" side="bottom">
        <button
          type="button"
          aria-label="Esqueleto Humanoide"
          onClick={() => {
            const preset = createHumanoidRigBones(width, height);
            onChangeBones(preset);
            onSelectBone(preset[0]?.id ?? null);
            onChangeRigMode('pose');
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] shrink-0 cursor-pointer"
        >
          <UserRound className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Humanoide</span>
        </button>
      </AccessibleTooltip>

      <div className="w-px h-4 bg-[var(--cg-border)] mx-0.5 shrink-0" />

      <AccessibleTooltip content="Resetar pose dos ossos para posição neutra" side="bottom">
        <button
          type="button"
          aria-label="Resetar Pose do Rig"
          disabled={!posed}
          onClick={() => onChangeBones(resetArtRigPose(bones))}
          className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-35 shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </AccessibleTooltip>

      <AccessibleTooltip content="Aplicar deformação da pose definitivamente na arte" side="bottom">
        <button
          type="button"
          aria-label="Aplicar Pose na Arte"
          disabled={!posed}
          onClick={onBakePose}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--cg-accent)] text-white font-medium disabled:opacity-35 shrink-0 cursor-pointer hover:brightness-110"
        >
          <Check className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Aplicar</span>
        </button>
      </AccessibleTooltip>

      {selectedBoneId && (
        <AccessibleTooltip content="Remover osso selecionado" side="bottom">
          <button
            type="button"
            aria-label="Remover osso selecionado"
            onClick={handleDeleteSelected}
            className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-rose-400 shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
      )}

      <AccessibleTooltip content="Sair do modo Rig" side="bottom">
        <button
          type="button"
          aria-label="Fechar modo Rig"
          onClick={onClose}
          className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </AccessibleTooltip>
    </div>
  );
}
