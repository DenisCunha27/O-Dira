import { FlipHorizontal2, Lock, RotateCcw, Unlock } from 'lucide-react';
import {
  clampRigJointAngle,
  createNeutralRigPose,
  HAND_GESTURE_OPTIONS,
  mirrorRigPose,
  RIG_JOINT_LABELS,
  RIG_JOINT_LIMITS,
  type AvatarRigPose,
  type HandGestureId,
  type RigJointId,
} from '../../../../../../shared/utils/avatarPoseEngine';

interface AvatarPosePanelProps {
  pose: AvatarRigPose;
  selectedJoint: RigJointId | null;
  onSelectJoint: (joint: RigJointId) => void;
  onChangePose: (next: AvatarRigPose) => void;
  bangsOpacity?: number;
  onChangeBangsOpacity?: (opacity: number) => void;
}

const EDITABLE_JOINTS: RigJointId[] = [
  'pelvis', 'torso', 'neck', 'head',
  'leftUpperArm', 'leftForearm', 'leftHand',
  'rightUpperArm', 'rightForearm', 'rightHand',
  'leftThigh', 'leftShin', 'leftFoot',
  'rightThigh', 'rightShin', 'rightFoot',
  'hairBack',
];

export function AvatarPosePanel({
  pose,
  selectedJoint,
  onSelectJoint,
  onChangePose,
  bangsOpacity = 1,
  onChangeBangsOpacity,
}: AvatarPosePanelProps) {
  const activeJoint: RigJointId = selectedJoint ?? 'torso';
  const [minDeg, maxDeg] = pose.unlockLimits ? [-180, 180] : RIG_JOINT_LIMITS[activeJoint];
  const curDeg = pose.joints[activeJoint] ?? 0;

  const setJoint = (joint: RigJointId, val: number) => {
    onChangePose({
      ...pose,
      presetId: undefined,
      joints: {
        ...pose.joints,
        [joint]: clampRigJointAngle(joint, val, Boolean(pose.unlockLimits)),
      },
    });
  };

  const setGesture = (side: 'left' | 'right', g: HandGestureId) => {
    onChangePose({
      ...pose,
      presetId: undefined,
      handGestures: {
        ...pose.handGestures,
        [side]: g,
      },
    });
  };

  const toggleDepth = (
    key: Exclude<keyof AvatarRigPose['limbDepth'], 'pantsOverBoots'>
  ) => {
    onChangePose({
      ...pose,
      presetId: undefined,
      limbDepth: {
        ...pose.limbDepth,
        [key]: pose.limbDepth[key] === 'front' ? 'back' : 'front',
      },
    });
  };

  const cyclePantsOverBoots = () => {
    const cur = pose.limbDepth.pantsOverBoots ?? 'auto';
    const next = cur === 'auto' ? 'over' : cur === 'over' ? 'inside' : 'auto';
    onChangePose({
      ...pose,
      presetId: undefined,
      limbDepth: {
        ...pose.limbDepth,
        pantsOverBoots: next,
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Quick Actions */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          onClick={() => onChangePose(createNeutralRigPose())}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[#EF4444]/60 transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Resetar Pose</span>
        </button>
        <button
          type="button"
          onClick={() => onChangePose(mirrorRigPose(pose))}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[#EF4444]/60 transition cursor-pointer"
        >
          <FlipHorizontal2 className="w-3.5 h-3.5" />
          <span>Espelhar</span>
        </button>
        <button
          type="button"
          onClick={() => onChangePose({ ...pose, unlockLimits: !pose.unlockLimits })}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
            pose.unlockLimits
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
          }`}
        >
          {pose.unlockLimits ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
          <span>{pose.unlockLimits ? 'Limites Livres' : 'Limites Anatômicos'}</span>
        </button>
      </div>

      {/* Hand Gestures (Left & Right) */}
      <section className="space-y-2">
        <h3 className="text-xs font-medium text-[var(--cg-ink-muted)]">Gestos de Mão</h3>
        {(['left', 'right'] as const).map((side) => (
          <div key={side} className="space-y-1">
            <span className="text-[10px] text-[var(--cg-ink-muted)]">
              {side === 'left' ? 'Mão Esquerda' : 'Mão Direita'}
            </span>
            <div className="flex flex-wrap gap-1">
              {HAND_GESTURE_OPTIONS.map((opt) => {
                const isSel = pose.handGestures[side] === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setGesture(side, opt.id)}
                    className={`px-2 py-1 rounded-md text-[10px] font-medium border transition cursor-pointer ${
                      isSel
                        ? 'bg-[#EF4444] border-[#EF4444] text-white'
                        : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {/* Z-Order / Expanded Depth & Layering Controls */}
      <section className="space-y-2.5">
        <h3 className="text-xs font-medium text-[var(--cg-ink-muted)]">Profundidade / Camadas (Frente / Trás)</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { key: 'leftArm' as const, label: 'Braço Esq.', frontLabel: 'Frente', backLabel: 'Trás' },
              { key: 'rightArm' as const, label: 'Braço Dir.', frontLabel: 'Frente', backLabel: 'Trás' },
              { key: 'leftLeg' as const, label: 'Perna Esq.', frontLabel: 'Frente', backLabel: 'Trás' },
              { key: 'rightLeg' as const, label: 'Perna Dir.', frontLabel: 'Frente', backLabel: 'Trás' },
              { key: 'neck' as const, label: 'Pescoço / Gola', frontLabel: 'Na Frente', backLabel: 'Atrás da Gola' },
              { key: 'bangs' as const, label: 'Franja / Olhos', frontLabel: 'Na Frente', backLabel: 'Atrás Olhos' },
              { key: 'ears' as const, label: 'Orelhas / Cabelo', frontLabel: 'Na Frente', backLabel: 'Atrás Cabelo' },
              { key: 'outerwearOverHair' as const, label: 'Casaco / Cabelo', frontLabel: 'Na Frente', backLabel: 'Atrás Cabelo' },
              { key: 'neckAccessory' as const, label: 'Colar / Gola', frontLabel: 'Na Frente', backLabel: 'Atrás da Gola' },
            ]
          ).map((item) => {
            const isBack = pose.limbDepth[item.key] === 'back';
            const isHighlighted = item.key === 'neck' || item.key === 'ears' || item.key === 'outerwearOverHair' ? !isBack : isBack;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleDepth(item.key)}
                className={`px-2 py-1.5 rounded-lg text-[10.5px] font-medium border flex items-center justify-between gap-1 transition cursor-pointer ${
                  isHighlighted
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                    : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-[var(--cg-ink)]'
                }`}
              >
                <span className="truncate">{item.label}</span>
                <span className="text-[9.5px] opacity-80 shrink-0">
                  {isBack ? item.backLabel : item.frontLabel}
                </span>
              </button>
            );
          })}

          {/* Calça vs Cano da Bota (Auto / Por Cima / Por Dentro) */}
          <button
            type="button"
            onClick={cyclePantsOverBoots}
            className={`px-2 py-1.5 rounded-lg text-[10.5px] font-medium border flex items-center justify-between gap-1 transition cursor-pointer ${
              (pose.limbDepth.pantsOverBoots ?? 'auto') !== 'auto'
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-[var(--cg-ink)]'
            }`}
          >
            <span className="truncate">Calça / Bota</span>
            <span className="text-[9.5px] opacity-80 shrink-0">
              {pose.limbDepth.pantsOverBoots === 'over'
                ? 'Por Cima'
                : pose.limbDepth.pantsOverBoots === 'inside'
                  ? 'Por Dentro'
                  : 'Automático'}
            </span>
          </button>
        </div>

        {/* Semi-transparent bangs slider so eyes can peek softly through bangs */}
        {onChangeBangsOpacity && (
          <label className="block space-y-1 pt-1">
            <div className="flex items-center justify-between text-[10.5px] text-[var(--cg-ink-muted)]">
              <span>Transparência da Franja (Olhos)</span>
              <span className="font-mono text-[var(--cg-ink)]">{Math.round(bangsOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.35}
              max={1}
              step={0.05}
              value={bangsOpacity}
              onChange={(e) => onChangeBangsOpacity(Number(e.target.value))}
              className="w-full accent-[#EF4444]"
            />
          </label>
        )}
      </section>

      {/* Fine-tune Joint Slider + Root Position */}
      <section className="space-y-2.5 p-2.5 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-[var(--cg-ink)]">Ajuste Fino por Junta</h3>
          <select
            aria-label="Selecionar junta do esqueleto"
            value={activeJoint}
            onChange={(e) => onSelectJoint(e.target.value as RigJointId)}
            className="text-[11px] px-2 py-1 rounded-md bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
          >
            {EDITABLE_JOINTS.map((j) => (
              <option key={j} value={j}>
                {RIG_JOINT_LABELS[j]}
              </option>
            ))}
          </select>
        </div>

        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--cg-ink-muted)]">
            <span>Rotação ({RIG_JOINT_LABELS[activeJoint]})</span>
            <span className="font-mono text-[var(--cg-ink)]">{curDeg.toFixed(0)}°</span>
          </div>
          <input
            type="range"
            min={minDeg}
            max={maxDeg}
            step={1}
            value={curDeg}
            onChange={(e) => setJoint(activeJoint, Number(e.target.value))}
            className="w-full accent-[#EF4444]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--cg-border)]/50">
          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[var(--cg-ink-muted)]">
              <span>Raiz X</span>
              <span className="font-mono">{Math.round(pose.rootOffset.x)}</span>
            </div>
            <input
              type="range"
              min={-90}
              max={90}
              step={1}
              value={pose.rootOffset.x}
              onChange={(e) =>
                onChangePose({
                  ...pose,
                  presetId: undefined,
                  rootOffset: { ...pose.rootOffset, x: Number(e.target.value) },
                })
              }
              className="w-full accent-amber-500"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[var(--cg-ink-muted)]">
              <span>Altura / Pulo Y</span>
              <span className="font-mono">{Math.round(pose.rootOffset.y)}</span>
            </div>
            <input
              type="range"
              min={-90}
              max={90}
              step={1}
              value={pose.rootOffset.y}
              onChange={(e) =>
                onChangePose({
                  ...pose,
                  presetId: undefined,
                  rootOffset: { ...pose.rootOffset, y: Number(e.target.value) },
                })
              }
              className="w-full accent-amber-500"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
