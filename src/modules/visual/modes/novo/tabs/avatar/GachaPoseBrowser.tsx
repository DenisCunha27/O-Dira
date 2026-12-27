import { memo, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, FlipHorizontal2, Minus, Plus } from 'lucide-react';
import {
  useGachaNebulaAssets,
  type GachaPoseEntry,
  type Matrix6,
} from '../../../../../../shared/utils/gachaNebulaLoader';
import { AccessibleTooltip } from '../../../../../../shared/ui';

export interface GachaPoseBrowserProps {
  poseIndex: number;
  totalPoses: number;
  flipX: boolean;
  bodyScale: number;
  headScale: number;
  shadow: number;
  shadowOpacity: number;
  onSelectPose: (index: number) => void;
  onToggleFlipX: () => void;
  onChangeBodyScale: (v: number) => void;
  onChangeHeadScale: (v: number) => void;
  onChangeShadow: (v: number) => void;
  onChangeShadowOpacity: (v: number) => void;
}

const GROUP_SIZE = 25;
const MAX_SHADOW_INDEX = 20;
const SHADOW_PARTS = ['shadow'] as const;

interface Point2D {
  x: number;
  y: number;
}

function txPoint(m: Matrix6 | undefined): Point2D | null {
  if (!m) return null;
  return { x: m[4], y: m[5] };
}

function transformLocal(m: Matrix6, lx: number, ly: number): Point2D {
  return {
    x: m[0] * lx + m[2] * ly + m[4],
    y: m[1] * lx + m[3] * ly + m[5],
  };
}

interface PoseMannequinSvgProps {
  pose: GachaPoseEntry;
  flipX: boolean;
  active: boolean;
}

const PoseMannequinSvg = memo(function PoseMannequinSvg({
  pose,
  flipX,
  active,
}: PoseMannequinSvgProps) {
  const geom = useMemo(() => {
    const map: Record<string, Matrix6> = {};
    for (const [partName, mat] of pose) {
      map[partName] = mat;
    }

    const headMat = map.head;
    const headPivot = txPoint(headMat) ?? { x: 0, y: -134 };
    const headCenter = headMat
      ? transformLocal(headMat, 0, -18)
      : { x: headPivot.x, y: headPivot.y - 18 };
    const body = txPoint(map.body) ?? { x: 0, y: -108 };
    const belt = txPoint(map.belt) ?? { x: body.x, y: body.y + 30 };

    const shL = txPoint(map.shoulder);
    const handL = txPoint(map.handx);
    const shR = txPoint(map.backshoulder);
    const handR = txPoint(map.backhand);

    const thL = txPoint(map.thigh);
    const ftL = txPoint(map.foot);
    const thR = txPoint(map.backthigh);
    const ftR = txPoint(map.backfoot);

    const wings = txPoint(map.wings);
    const weaponMat = map.weapon;
    const weaponStart = txPoint(weaponMat);
    const weaponTip = weaponMat ? transformLocal(weaponMat, 0, -24) : null;

    const corePoints: Point2D[] = [headCenter, headPivot, body, belt];
    if (shL) corePoints.push(shL);
    if (handL) corePoints.push(handL);
    if (shR) corePoints.push(shR);
    if (handR) corePoints.push(handR);
    if (thL) corePoints.push(thL);
    if (ftL) corePoints.push(ftL);
    if (thR) corePoints.push(thR);
    if (ftR) corePoints.push(ftR);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of corePoints) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const span = Math.max(150, maxX - minX + 58, maxY - minY + 58);
    const viewBox = `${(cx - span / 2).toFixed(1)} ${(cy - span / 2).toFixed(1)} ${span.toFixed(1)} ${span.toFixed(1)}`;

    return {
      viewBox,
      cx,
      headCenter,
      headPivot,
      body,
      belt,
      shL,
      handL,
      shR,
      handR,
      thL,
      ftL,
      thR,
      ftR,
      wings,
      weaponStart,
      weaponTip,
    };
  }, [pose]);

  const strokeMain = active ? 'var(--cg-accent-text)' : 'var(--cg-ink)';
  const strokeAccent = 'var(--cg-accent)';

  return (
    <svg
      viewBox={geom.viewBox}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="w-full h-full pointer-events-none"
    >
      <g transform={flipX ? `translate(${geom.cx * 2} 0) scale(-1 1)` : undefined}>
        {/* Subtle wings indicator */}
        {geom.wings && (
          <path
            d={`M ${geom.wings.x - 22} ${geom.wings.y - 8} L ${geom.wings.x} ${geom.wings.y + 4} L ${geom.wings.x + 22} ${geom.wings.y - 8}`}
            fill="none"
            stroke={strokeAccent}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.28}
          />
        )}

        {/* Back leg (recessed depth) */}
        {geom.thR && (
          <g stroke={strokeMain} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" opacity={0.42}>
            <line x1={geom.belt.x} y1={geom.belt.y} x2={geom.thR.x} y2={geom.thR.y} />
            {geom.ftR && <line x1={geom.thR.x} y1={geom.thR.y} x2={geom.ftR.x} y2={geom.ftR.y} />}
          </g>
        )}

        {/* Back arm (recessed depth) */}
        {geom.shR && (
          <g stroke={strokeMain} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" opacity={0.42}>
            <line x1={geom.body.x} y1={geom.body.y} x2={geom.shR.x} y2={geom.shR.y} />
            {geom.handR && <line x1={geom.shR.x} y1={geom.shR.y} x2={geom.handR.x} y2={geom.handR.y} />}
          </g>
        )}

        {/* Torso & pelvis spine */}
        <line
          x1={geom.headPivot.x}
          y1={geom.headPivot.y}
          x2={geom.body.x}
          y2={geom.body.y}
          stroke={strokeMain}
          strokeWidth={8}
          strokeLinecap="round"
          opacity={0.85}
        />
        <line
          x1={geom.body.x}
          y1={geom.body.y}
          x2={geom.belt.x}
          y2={geom.belt.y}
          stroke={strokeMain}
          strokeWidth={13}
          strokeLinecap="round"
          opacity={0.88}
        />

        {/* Front leg */}
        {geom.thL && (
          <g stroke={strokeMain} strokeWidth={8.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.92}>
            <line x1={geom.belt.x} y1={geom.belt.y} x2={geom.thL.x} y2={geom.thL.y} />
            {geom.ftL && <line x1={geom.thL.x} y1={geom.thL.y} x2={geom.ftL.x} y2={geom.ftL.y} />}
          </g>
        )}

        {/* Weapon line cue */}
        {geom.weaponStart && geom.weaponTip && (
          <line
            x1={geom.weaponStart.x}
            y1={geom.weaponStart.y}
            x2={geom.weaponTip.x}
            y2={geom.weaponTip.y}
            stroke={strokeAccent}
            strokeWidth={4}
            strokeLinecap="round"
            opacity={0.55}
          />
        )}

        {/* Front arm */}
        {geom.shL && (
          <g stroke={strokeMain} strokeWidth={7.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.95}>
            <line x1={geom.body.x} y1={geom.body.y} x2={geom.shL.x} y2={geom.shL.y} />
            {geom.handL && <line x1={geom.shL.x} y1={geom.shL.y} x2={geom.handL.x} y2={geom.handL.y} />}
          </g>
        )}

        {/* Head circle */}
        <circle
          cx={geom.headCenter.x}
          cy={geom.headCenter.y}
          r={18}
          fill={active ? 'var(--cg-accent)' : 'var(--cg-surface)'}
          stroke={strokeMain}
          strokeWidth={5.5}
        />
      </g>
    </svg>
  );
});

function sliderStyleFor(value: number, min: number, max: number): CSSProperties {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return { ['--slider-progress' as string]: `${pct}%` };
}

export function GachaPoseBrowser({
  poseIndex,
  totalPoses,
  flipX,
  bodyScale,
  headScale,
  shadow,
  shadowOpacity,
  onSelectPose,
  onToggleFlipX,
  onChangeBodyScale,
  onChangeHeadScale,
  onChangeShadow,
  onChangeShadowOpacity,
}: GachaPoseBrowserProps) {
  const { poses } = useGachaNebulaAssets(SHADOW_PARTS);

  const effectiveTotal = Math.max(1, poses?.length || totalPoses || 631);
  const totalGroups = Math.max(1, Math.ceil(effectiveTotal / GROUP_SIZE));

  const [group, setGroup] = useState<number>(() =>
    Math.max(1, Math.min(totalGroups, Math.floor(Math.max(0, poseIndex) / GROUP_SIZE) + 1))
  );
  const [jumpDraft, setJumpDraft] = useState<string>('');

  useEffect(() => {
    setGroup((prev) => Math.max(1, Math.min(totalGroups, prev)));
  }, [totalGroups]);

  const groupPoseIndices = useMemo(() => {
    const start = (group - 1) * GROUP_SIZE;
    const end = Math.min(effectiveTotal - 1, group * GROUP_SIZE - 1);
    const items: number[] = [];
    for (let i = start; i <= end; i += 1) {
      items.push(i);
    }
    return items;
  }, [group, effectiveTotal]);

  const handleJumpCommit = () => {
    const cleaned = jumpDraft.replace(/[^0-9]/g, '');
    if (!cleaned) {
      setJumpDraft('');
      return;
    }
    const parsed = parseInt(cleaned, 10);
    if (Number.isNaN(parsed)) {
      setJumpDraft('');
      return;
    }
    // User types 1..effectiveTotal -> convert to 0-based poseIndex
    const targetIdx = Math.max(0, Math.min(effectiveTotal - 1, parsed - 1));
    onSelectPose(targetIdx);
    setGroup(Math.floor(targetIdx / GROUP_SIZE) + 1);
    setJumpDraft('');
  };

  const handleLocateActivePose = () => {
    const clamped = Math.max(0, Math.min(effectiveTotal - 1, poseIndex));
    setGroup(Math.floor(clamped / GROUP_SIZE) + 1);
  };

  return (
    <div className="space-y-2.5">
      {/* Top quick-bar: Flip, Body Scale, Head Scale, Ground Shadow + Opacity */}
      <div className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-2.5 space-y-2.5">
        {/* Row 1: Flip + Body/Head scales */}
        <div className="flex items-center gap-2">
          <AccessibleTooltip content="Espelhar personagem horizontalmente" side="top">
            <button
              type="button"
              onClick={onToggleFlipX}
              aria-label="Espelhar personagem horizontalmente"
              aria-pressed={flipX}
              className={`inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg border text-[11px] font-medium shrink-0 cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                flipX
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]/60'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" strokeWidth={1.85} />
              <span>Flip</span>
            </button>
          </AccessibleTooltip>

          <div className="flex-1 min-w-0 grid grid-cols-2 gap-2.5">
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[var(--cg-ink-muted)]">Corpo</span>
                <span className="font-mono tabular-nums text-[var(--cg-ink)]">
                  {Math.round(bodyScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.35}
                step={0.01}
                value={bodyScale}
                onChange={(e) => onChangeBodyScale(Number(e.target.value))}
                onDoubleClick={() => onChangeBodyScale(1)}
                style={sliderStyleFor(bodyScale, 0.7, 1.35)}
                aria-label="Escala do corpo"
                className="odira-range w-full"
              />
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[var(--cg-ink-muted)]">Cabeça</span>
                <span className="font-mono tabular-nums text-[var(--cg-ink)]">
                  {Math.round(headScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.3}
                step={0.01}
                value={headScale}
                onChange={(e) => onChangeHeadScale(Number(e.target.value))}
                onDoubleClick={() => onChangeHeadScale(1)}
                style={sliderStyleFor(headScale, 0.75, 1.3)}
                aria-label="Escala da cabeça"
                className="odira-range w-full"
              />
            </div>
          </div>
        </div>

        {/* Row 2: Ground Shadow selector (0..20) + Opacity */}
        <div className="flex items-center gap-2.5 pt-2 border-t border-[var(--cg-border)]/70">
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[10px] font-medium text-[var(--cg-ink-muted)] mr-0.5">
              Sombra
            </span>
            <AccessibleTooltip content="Sombra anterior" side="top">
              <button
                type="button"
                disabled={shadow <= 0}
                onClick={() => onChangeShadow(Math.max(0, shadow - 1))}
                aria-label="Diminuir estilo de sombra"
                className="inline-flex items-center justify-center w-6 h-6 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              >
                <Minus className="w-3 h-3" strokeWidth={2} />
              </button>
            </AccessibleTooltip>

            <span className="min-w-[34px] text-center text-[10px] font-mono tabular-nums text-[var(--cg-ink)]">
              {shadow === 0 ? 'Off' : `#${shadow}`}
            </span>

            <AccessibleTooltip content="Próxima sombra" side="top">
              <button
                type="button"
                disabled={shadow >= MAX_SHADOW_INDEX}
                onClick={() => onChangeShadow(Math.min(MAX_SHADOW_INDEX, shadow + 1))}
                aria-label="Aumentar estilo de sombra"
                className="inline-flex items-center justify-center w-6 h-6 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              >
                <Plus className="w-3 h-3" strokeWidth={2} />
              </button>
            </AccessibleTooltip>
          </div>

          <div className="flex-1 min-w-0 space-y-0.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[var(--cg-ink-muted)]">Opacidade</span>
              <span className="font-mono tabular-nums text-[var(--cg-ink)]">
                {Math.round(shadowOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={shadowOpacity}
              disabled={shadow === 0}
              onChange={(e) => onChangeShadowOpacity(Number(e.target.value))}
              onDoubleClick={() => onChangeShadowOpacity(0.32)}
              style={sliderStyleFor(shadowOpacity, 0, 1)}
              aria-label="Opacidade da sombra no chão"
              className="odira-range w-full disabled:opacity-40"
            />
          </div>
        </div>
      </div>

      {/* Group pagination bar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[var(--cg-ink)]">Poses</span>
          <AccessibleTooltip content="Ir para o grupo da pose ativa" side="top">
            <button
              type="button"
              onClick={handleLocateActivePose}
              aria-label={`Pose ativa #${poseIndex + 1}, clique para localizar`}
              className="px-1.5 py-0.5 rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[10px] font-mono tabular-nums text-[var(--cg-accent-text)] hover:border-[var(--cg-accent)] cursor-pointer transition-[transform,opacity] duration-150 active:scale-95"
            >
              #{poseIndex + 1}/{effectiveTotal}
            </button>
          </AccessibleTooltip>
        </div>

        <div className="flex items-center gap-1">
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1.5 text-[10px] font-mono text-[var(--cg-ink-muted)]"
            >
              #
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={jumpDraft}
              onChange={(e) => setJumpDraft(e.target.value.replace(/[^0-9]/g, ''))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleJumpCommit();
                  e.currentTarget.blur();
                }
              }}
              onBlur={handleJumpCommit}
              placeholder={String(poseIndex + 1)}
              aria-label={`Ir para pose número (1 a ${effectiveTotal})`}
              className="w-12 h-7 pl-4 pr-1 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[11px] font-mono tabular-nums text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/60 focus:outline-none focus:border-[var(--cg-accent)]"
            />
          </div>

          <AccessibleTooltip content="Grupo anterior" side="top">
            <button
              type="button"
              disabled={group <= 1}
              onClick={() => setGroup((g) => Math.max(1, g - 1))}
              aria-label="Grupo anterior de poses"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
            >
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </AccessibleTooltip>

          <span className="px-1 text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)] whitespace-nowrap select-none">
            Grupo {group}/{totalGroups}
          </span>

          <AccessibleTooltip content="Próximo grupo" side="top">
            <button
              type="button"
              disabled={group >= totalGroups}
              onClick={() => setGroup((g) => Math.min(totalGroups, g + 1))}
              aria-label="Próximo grupo de poses"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
            >
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* 25-tile stick-mannequin pose grid */}
      <div className="grid grid-cols-5 gap-1.5">
        {groupPoseIndices.map((idx) => {
          const isActive = poseIndex === idx;
          const poseData = poses?.[idx];
          return (
            <AccessibleTooltip key={idx} content={`Pose #${idx + 1}`} side="top">
              <button
                type="button"
                onClick={() => onSelectPose(idx)}
                aria-label={`Selecionar pose #${idx + 1}`}
                aria-pressed={isActive}
                className={`relative aspect-square rounded-lg border p-1 overflow-hidden flex items-center justify-center cursor-pointer transition-[transform,opacity] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] ${
                  isActive
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] ring-1 ring-[var(--cg-accent)]/60'
                    : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)]/60'
                }`}
              >
                {poseData ? (
                  <PoseMannequinSvg pose={poseData} flipX={flipX} active={isActive} />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-6 h-8 rounded-md bg-[var(--cg-border)]/60 animate-pulse"
                  />
                )}

                <span
                  className={`absolute bottom-0.5 right-0.5 px-1 py-px rounded text-[9px] font-mono tabular-nums leading-tight pointer-events-none ${
                    isActive
                      ? 'bg-[var(--cg-accent)] text-[var(--cg-bg)] font-bold'
                      : 'bg-[var(--cg-bg)]/80 text-[var(--cg-ink-muted)]'
                  }`}
                >
                  #{idx + 1}
                </span>
              </button>
            </AccessibleTooltip>
          );
        })}
      </div>
    </div>
  );
}
