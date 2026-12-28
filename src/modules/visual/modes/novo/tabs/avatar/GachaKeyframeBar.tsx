/**
 * GachaKeyframeBar — Compact floating keyframe timeline bar for Gacha Nebula "Animar" mode.
 * Responsive across desktop and mobile without horizontal overflow; zero native title attributes.
 */

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowUpDown,
  Check,
  Eye,
  EyeOff,
  FilePlus2,
  Pause,
  Play,
  Plus,
  Save,
  Spline,
  Timer,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import type {
  GachaKeyframe,
  GachaLoopAnimation,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import { GACHA_LOOP_PRESETS } from '../../../../../../shared/utils/gachaKeyframes';
import { AccessibleTooltip } from '../../../../../../shared/ui';

export interface GachaKeyframeBarProps {
  animation: GachaLoopAnimation;
  savedAnimations: ReadonlyArray<GachaLoopAnimation>;
  playing: boolean;
  playhead: number; // 0..1
  selectedKeyframeId: string | null;
  onTogglePlay: () => void;
  onSeek: (t01: number) => void;
  onSelectPreset: (preset: GachaLoopAnimation) => void;
  onSelectSavedAnimation: (anim: GachaLoopAnimation) => void;
  onDeleteSavedAnimation: (id: string) => void;
  onCreateNewAnimation: () => void;
  onSaveAnimation: () => void;
  onRenameAnimation: (name: string) => void;
  onSelectKeyframe: (id: string | null) => void;
  onCaptureKeyframe: () => void;
  onUpdateKeyframe: (id: string, patch: Partial<GachaKeyframe>) => void;
  onDeleteKeyframe: (id: string) => void;
  onChangeDuration: (durationMs: number) => void;
  onToggleEasing: () => void;
}

const MIN_DURATION_MS = 600;
const MAX_DURATION_MS = 4000;
const MIN_ROOT_DY = -45;
const MAX_ROOT_DY = 18;
const MIN_BREATHE = 0.96;
const MAX_BREATHE = 1.06;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function sliderProgressStyle(value: number, min: number, max: number): CSSProperties {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return {
    ['--slider-progress' as string]: `${pct}%`,
  };
}

export function GachaKeyframeBar({
  animation,
  savedAnimations,
  playing,
  playhead,
  selectedKeyframeId,
  onTogglePlay,
  onSeek,
  onSelectPreset,
  onSelectSavedAnimation,
  onDeleteSavedAnimation,
  onCreateNewAnimation,
  onSaveAnimation,
  onRenameAnimation,
  onSelectKeyframe,
  onCaptureKeyframe,
  onUpdateKeyframe,
  onDeleteKeyframe,
  onChangeDuration,
  onToggleEasing,
}: GachaKeyframeBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingPointerIdRef = useRef<number | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const handleSaveClick = () => {
    onSaveAnimation();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1100);
  };

  const clampedPlayhead = clamp01(playhead);
  const playheadPct = clampedPlayhead * 100;
  const clampedDurationMs = Math.max(
    MIN_DURATION_MS,
    Math.min(MAX_DURATION_MS, Math.round(animation.durationMs))
  );

  const selectedKeyframe = useMemo<GachaKeyframe | null>(() => {
    if (!selectedKeyframeId) return null;
    return animation.keyframes.find((kf) => kf.id === selectedKeyframeId) ?? null;
  }, [animation.keyframes, selectedKeyframeId]);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const t = clamp01((clientX - rect.left) / rect.width);
      onSeek(Math.round(t * 1000) / 1000);
    },
    [onSeek]
  );

  const handleTrackPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      draggingPointerIdRef.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      seekFromClientX(e.clientX);
    },
    [seekFromClientX]
  );

  const handleTrackPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (draggingPointerIdRef.current !== e.pointerId) return;
      e.stopPropagation();
      seekFromClientX(e.clientX);
    },
    [seekFromClientX]
  );

  const handleTrackPointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingPointerIdRef.current !== e.pointerId) return;
    draggingPointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const handleTrackKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      const step = e.shiftKey ? 0.1 : 0.02;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onSeek(clamp01(Math.round((clampedPlayhead - step) * 1000) / 1000));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onSeek(clamp01(Math.round((clampedPlayhead + step) * 1000) / 1000));
      } else if (e.key === 'Home') {
        e.preventDefault();
        onSeek(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        onSeek(1);
      } else if (e.key === ' ') {
        e.preventDefault();
        onTogglePlay();
      }
    },
    [clampedPlayhead, onSeek, onTogglePlay]
  );

  const canDeleteSelected = animation.keyframes.length > 1;
  const selectedRootDy = selectedKeyframe?.rootDy ?? 0;
  const selectedBreathe = selectedKeyframe?.breatheScale ?? 1;
  const selectedBlink = Boolean(selectedKeyframe?.blink && selectedKeyframe.blink > 0.5);

  return (
    <div
      data-testid="gacha-keyframe-bar"
      className="w-full max-w-full rounded-xl border backdrop-blur-md px-2.5 py-2 space-y-2 shadow-lg pointer-events-auto overflow-hidden"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--cg-surface) 94%, transparent)',
        borderColor: 'var(--cg-border)',
      }}
    >
      {/* Row 0: Animation Name + Create New + Save + Saved Library */}
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <input
          type="text"
          value={animation.name}
          onChange={(e) => onRenameAnimation(e.target.value)}
          aria-label="Nome da animação"
          placeholder="Nome da animação..."
          maxLength={48}
          className="h-7 px-2 text-[11px] font-medium rounded-lg border outline-none min-w-0 w-36 sm:w-44"
          style={{
            backgroundColor: 'var(--cg-surface-soft)',
            borderColor: 'var(--cg-border)',
            color: 'var(--cg-ink)',
          }}
        />
        <AccessibleTooltip content="Criar nova animação do zero" side="top">
          <button
            type="button"
            onClick={onCreateNewAnimation}
            aria-label="Criar nova animação"
            className="px-2 h-7 shrink-0 inline-flex items-center gap-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--cg-surface-soft)',
              borderColor: 'var(--cg-border)',
              color: 'var(--cg-ink)',
            }}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Nova</span>
          </button>
        </AccessibleTooltip>
        <AccessibleTooltip content="Salvar animação na biblioteca" side="top">
          <button
            type="button"
            onClick={handleSaveClick}
            aria-label="Salvar animação"
            className="px-2 h-7 shrink-0 inline-flex items-center gap-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors"
            style={{
              backgroundColor: justSaved ? 'var(--cg-accent-soft)' : 'var(--cg-accent)',
              borderColor: 'var(--cg-accent)',
              color: justSaved ? 'var(--cg-accent-text)' : '#ffffff',
            }}
          >
            {justSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>{justSaved ? 'Salva' : 'Salvar'}</span>
          </button>
        </AccessibleTooltip>

        {savedAnimations.length > 0 ? (
          <div
            role="group"
            aria-label="Animações salvas"
            className="flex items-center gap-1 min-w-0 overflow-x-auto max-w-full py-0.5"
          >
            {savedAnimations.map((saved) => {
              const active = animation.id === saved.id;
              return (
                <div
                  key={saved.id}
                  className="inline-flex items-center rounded-md border shrink-0 overflow-hidden"
                  style={{
                    backgroundColor: active ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                    borderColor: active ? 'var(--cg-accent)' : 'var(--cg-border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSavedAnimation(saved)}
                    className="px-2 h-6 text-[11px] font-medium whitespace-nowrap cursor-pointer"
                    style={{
                      color: active ? 'var(--cg-accent-text)' : 'var(--cg-ink)',
                    }}
                  >
                    {saved.name}
                  </button>
                  <AccessibleTooltip content={`Excluir "${saved.name}"`} side="top">
                    <button
                      type="button"
                      aria-label={`Excluir animação ${saved.name}`}
                      onClick={() => onDeleteSavedAnimation(saved.id)}
                      className="w-5 h-6 inline-flex items-center justify-center cursor-pointer text-[var(--cg-ink-muted)] hover:text-red-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </AccessibleTooltip>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Row 1: Play/Pause, Presets, Duration, Easing, + Frame */}
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <AccessibleTooltip content={playing ? 'Pausar loop' : 'Reproduzir loop'} side="top">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? 'Pausar animação em loop' : 'Reproduzir animação em loop'}
            aria-pressed={playing}
            className="w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-lg border cursor-pointer transition-[transform,background-color,border-color,color] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
            style={{
              backgroundColor: playing ? 'var(--cg-accent)' : 'var(--cg-surface-soft)',
              borderColor: playing ? 'var(--cg-accent)' : 'var(--cg-border)',
              color: playing ? '#ffffff' : 'var(--cg-ink)',
            }}
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
        </AccessibleTooltip>

        {/* Preset pills */}
        <div
          role="group"
          aria-label="Presets de animação em loop"
          className="flex items-center gap-1 min-w-0 overflow-x-auto max-w-full py-0.5"
        >
          {GACHA_LOOP_PRESETS.map((preset: GachaLoopAnimation) => {
            const active = animation.id === preset.id;
            return (
              <AccessibleTooltip
                key={preset.id}
                content={`Aplicar loop "${preset.name}" (${(preset.durationMs / 1000).toFixed(1)}s)`}
                side="top"
              >
                <button
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  aria-pressed={active}
                  className="px-2 h-6 shrink-0 rounded-md border text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
                  style={{
                    backgroundColor: active ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                    borderColor: active ? 'var(--cg-accent)' : 'var(--cg-border)',
                    color: active ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                  }}
                >
                  {preset.name}
                </button>
              </AccessibleTooltip>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 ml-auto flex-wrap">
          {/* Duration pill + compact range */}
          <AccessibleTooltip content="Duração total do ciclo (0.6s a 4.0s)" side="top">
            <div
              className="inline-flex items-center gap-1.5 px-2 h-7 rounded-lg border shrink-0"
              style={{
                backgroundColor: 'var(--cg-surface-soft)',
                borderColor: 'var(--cg-border)',
              }}
            >
              <Timer className="w-3 h-3 text-[var(--cg-ink-muted)] shrink-0" aria-hidden="true" />
              <input
                type="range"
                min={MIN_DURATION_MS}
                max={MAX_DURATION_MS}
                step={100}
                value={clampedDurationMs}
                onChange={(e) => onChangeDuration(Number(e.target.value))}
                style={sliderProgressStyle(clampedDurationMs, MIN_DURATION_MS, MAX_DURATION_MS)}
                aria-label="Duração do loop em segundos"
                className="odira-range w-14 sm:w-20"
              />
              <span
                className="text-[10px] font-mono font-medium text-[var(--cg-ink)] min-w-[26px] text-right"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {(clampedDurationMs / 1000).toFixed(1)}s
              </span>
            </div>
          </AccessibleTooltip>

          {/* Easing toggle */}
          <AccessibleTooltip
            content={
              animation.easing === 'ease'
                ? 'Interpolação Suave (clique para Linear)'
                : 'Interpolação Linear (clique para Suave)'
            }
            side="top"
          >
            <button
              type="button"
              onClick={onToggleEasing}
              aria-label={`Alternar curva de interpolação (atual: ${animation.easing === 'ease' ? 'Suave' : 'Linear'})`}
              aria-pressed={animation.easing === 'ease'}
              className="inline-flex items-center gap-1 px-2 h-7 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              style={{
                backgroundColor:
                  animation.easing === 'ease' ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                borderColor:
                  animation.easing === 'ease' ? 'var(--cg-accent)' : 'var(--cg-border)',
                color:
                  animation.easing === 'ease' ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
              }}
            >
              <Spline className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{animation.easing === 'ease' ? 'Suave' : 'Linear'}</span>
            </button>
          </AccessibleTooltip>

          {/* + Frame capture */}
          <AccessibleTooltip content="Capturar pose atual como keyframe no playhead" side="top">
            <button
              type="button"
              onClick={onCaptureKeyframe}
              aria-label="Capturar novo keyframe na posição atual"
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg border text-[11px] font-semibold cursor-pointer transition-[transform,opacity] duration-150 active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              style={{
                backgroundColor: 'var(--cg-accent)',
                borderColor: 'var(--cg-accent)',
                color: '#ffffff',
              }}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Frame</span>
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Row 2: Scrubbable timeline track with playhead + keyframe diamond markers */}
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="text-[10px] font-mono text-[var(--cg-ink-muted)] shrink-0 min-w-[30px]"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {Math.round(playheadPct)}%
        </span>

        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Linha do tempo da animação"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(playheadPct)}
          aria-valuetext={`${Math.round(playheadPct)}% do ciclo`}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onPointerCancel={handleTrackPointerUp}
          onKeyDown={handleTrackKeyDown}
          className="relative flex-1 h-7 flex items-center touch-none select-none cursor-ew-resize rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
        >
          {/* Base rail */}
          <div
            className="w-full h-1.5 rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--cg-border)' }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${playheadPct}%`,
                backgroundColor: 'color-mix(in srgb, var(--cg-accent) 45%, transparent)',
              }}
            />
          </div>

          {/* Subtle quarter ticks */}
          {[25, 50, 75].map((tick) => (
            <span
              key={tick}
              aria-hidden="true"
              className="absolute top-1/2 -translate-y-1/2 w-px h-2.5 pointer-events-none opacity-40"
              style={{ left: `${tick}%`, backgroundColor: 'var(--cg-ink-muted)' }}
            />
          ))}

          {/* Playhead line + top cap */}
          <div
            aria-hidden="true"
            className="absolute top-0.5 bottom-0.5 w-0.5 -translate-x-1/2 pointer-events-none z-10"
            style={{ left: `${playheadPct}%`, backgroundColor: 'var(--cg-accent)' }}
          >
            <span
              className="block w-2 h-2 rounded-full -translate-x-[3px] -translate-y-0.5"
              style={{ backgroundColor: 'var(--cg-accent)' }}
            />
          </div>

          {/* Keyframe diamond markers */}
          {animation.keyframes.map((kf) => {
            const kfPct = clamp01(kf.time) * 100;
            const isSelected = kf.id === selectedKeyframeId;
            const blinkLabel = kf.blink && kf.blink > 0.5 ? ' · Piscar' : '';
            return (
              <AccessibleTooltip
                key={kf.id}
                content={`Keyframe em ${Math.round(kfPct)}%${blinkLabel}`}
                side="top"
              >
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectKeyframe(isSelected ? null : kf.id);
                    onSeek(clamp01(kf.time));
                  }}
                  aria-label={`Selecionar keyframe em ${Math.round(kfPct)}%`}
                  aria-pressed={isSelected}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-5 h-5 inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] rounded-sm"
                  style={{ left: `${kfPct}%` }}
                >
                  <span
                    className={`block w-2.5 h-2.5 rotate-45 rounded-[2px] border transition-transform duration-150 ${
                      isSelected ? 'scale-125' : 'hover:scale-110'
                    }`}
                    style={{
                      backgroundColor: isSelected ? 'var(--cg-accent)' : 'var(--cg-surface)',
                      borderColor: isSelected ? '#ffffff' : 'var(--cg-accent)',
                    }}
                  />
                </button>
              </AccessibleTooltip>
            );
          })}
        </div>

        <span
          className="hidden sm:inline text-[10px] font-mono text-[var(--cg-ink-muted)] shrink-0"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {animation.keyframes.length}kf
        </span>
      </div>

      {/* Row 3: Contextual strip for selected keyframe */}
      {selectedKeyframe ? (
        <div
          className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-1.5 border-t min-w-0"
          style={{ borderColor: 'var(--cg-border)' }}
        >
          <span
            className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded-md border shrink-0"
            style={{
              backgroundColor: 'var(--cg-accent-soft)',
              borderColor: 'var(--cg-accent)',
              color: 'var(--cg-accent-text)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            t = {Math.round(clamp01(selectedKeyframe.time) * 100)}%
          </span>

          {/* 1-click Blink toggle */}
          <AccessibleTooltip
            content={selectedBlink ? 'Desativar piscada neste frame' : 'Fechar olhos neste frame'}
            side="top"
          >
            <button
              type="button"
              onClick={() =>
                onUpdateKeyframe(selectedKeyframe.id, { blink: selectedBlink ? 0 : 1 })
              }
              aria-label="Alternar piscada neste keyframe"
              aria-pressed={selectedBlink}
              className="inline-flex items-center gap-1 px-2 h-6 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              style={{
                backgroundColor: selectedBlink ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                borderColor: selectedBlink ? 'var(--cg-accent)' : 'var(--cg-border)',
                color: selectedBlink ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
              }}
            >
              {selectedBlink ? (
                <EyeOff className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span>Piscar</span>
            </button>
          </AccessibleTooltip>

          {/* Pulo / Altura Y slider */}
          <AccessibleTooltip
            content="Altura vertical / pulo do personagem (-45 a +18). Duplo clique no valor restaura 0."
            side="top"
          >
            <div className="flex items-center gap-1.5 min-w-[110px] flex-1 max-w-[175px]">
              <ArrowUpDown className="w-3 h-3 text-[var(--cg-ink-muted)] shrink-0" aria-hidden="true" />
              <span className="text-[10px] text-[var(--cg-ink-muted)] shrink-0">Pulo</span>
              <input
                type="range"
                min={MIN_ROOT_DY}
                max={MAX_ROOT_DY}
                step={1}
                value={selectedRootDy}
                onChange={(e) =>
                  onUpdateKeyframe(selectedKeyframe.id, { rootDy: Number(e.target.value) })
                }
                onDoubleClick={() => onUpdateKeyframe(selectedKeyframe.id, { rootDy: 0 })}
                style={sliderProgressStyle(selectedRootDy, MIN_ROOT_DY, MAX_ROOT_DY)}
                aria-label="Altura Y ou pulo do keyframe"
                className="odira-range flex-1 min-w-[44px]"
              />
              <button
                type="button"
                onDoubleClick={() => onUpdateKeyframe(selectedKeyframe.id, { rootDy: 0 })}
                aria-label="Duplo clique para restaurar altura Y para 0"
                className="text-[10px] font-mono text-[var(--cg-ink)] min-w-[26px] text-right cursor-pointer"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {selectedRootDy > 0 ? `+${selectedRootDy}` : selectedRootDy}
              </button>
            </div>
          </AccessibleTooltip>

          {/* Respiração slider */}
          <AccessibleTooltip
            content="Escala de respiração do tronco (0.96 a 1.06). Duplo clique restaura 100%."
            side="top"
          >
            <div className="flex items-center gap-1.5 min-w-[115px] flex-1 max-w-[180px]">
              <Wind className="w-3 h-3 text-[var(--cg-ink-muted)] shrink-0" aria-hidden="true" />
              <span className="text-[10px] text-[var(--cg-ink-muted)] shrink-0">Resp.</span>
              <input
                type="range"
                min={MIN_BREATHE}
                max={MAX_BREATHE}
                step={0.005}
                value={selectedBreathe}
                onChange={(e) =>
                  onUpdateKeyframe(selectedKeyframe.id, { breatheScale: Number(e.target.value) })
                }
                onDoubleClick={() => onUpdateKeyframe(selectedKeyframe.id, { breatheScale: 1 })}
                style={sliderProgressStyle(selectedBreathe, MIN_BREATHE, MAX_BREATHE)}
                aria-label="Escala de respiração do keyframe"
                className="odira-range flex-1 min-w-[44px]"
              />
              <button
                type="button"
                onDoubleClick={() => onUpdateKeyframe(selectedKeyframe.id, { breatheScale: 1 })}
                aria-label="Duplo clique para restaurar respiração para 100%"
                className="text-[10px] font-mono text-[var(--cg-ink)] min-w-[30px] text-right cursor-pointer"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {Math.round(selectedBreathe * 100)}%
              </button>
            </div>
          </AccessibleTooltip>

          {/* Delete selected keyframe */}
          <AccessibleTooltip
            content={
              canDeleteSelected
                ? 'Remover keyframe selecionado'
                : 'Mantenha ao menos 1 keyframe na animação'
            }
            side="top"
          >
            <button
              type="button"
              disabled={!canDeleteSelected}
              onClick={() => onDeleteKeyframe(selectedKeyframe.id)}
              aria-label="Remover keyframe selecionado"
              className="ml-auto inline-flex items-center gap-1 px-2 h-6 rounded-md border text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-35 disabled:pointer-events-none shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)]"
              style={{
                backgroundColor: 'var(--cg-surface-soft)',
                borderColor: 'var(--cg-border)',
                color: 'var(--cg-ink-muted)',
              }}
            >
              <Trash2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Remover</span>
            </button>
          </AccessibleTooltip>
        </div>
      ) : null}
    </div>
  );
}
