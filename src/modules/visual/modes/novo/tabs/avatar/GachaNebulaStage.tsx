/**
 * GachaNebulaStage — Interactive pan/zoom/focus camera viewport for Gacha Nebula characters.
 * Pure semantic CSS tokens, touch-none gesture safety, non-passive wheel zoom, icon-only controls with AccessibleTooltip.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Film,
  FlipHorizontal2,
  Grid,
  Layers,
  PenTool,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CharacterAvatarConfig } from '../../../../../../core/types/vault';
import { AccessibleTooltip } from '../../../../../../shared/ui';
import { useCustomization } from '../../../../../../core/contexts/CustomizationProvider';
import { AvatarSvg } from './AvatarSvg';

export type GachaCameraFocus = 'corpo' | 'cabeca' | 'torso' | 'pernas';

interface ViewRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const CAMERA_PRESETS: Record<GachaCameraFocus, { label: string; box: ViewRect }> = {
  corpo: { label: 'Corpo', box: { x: -24, y: -14, w: 368, h: 642 } },
  cabeca: { label: 'Rosto', box: { x: 40, y: 36, w: 240, h: 248 } },
  torso: { label: 'Torso', box: { x: 35, y: 210, w: 250, h: 245 } },
  pernas: { label: 'Pernas', box: { x: 40, y: 365, w: 240, h: 255 } },
};

export interface GachaNebulaStageProps {
  config: CharacterAvatarConfig;
  name?: string;
  transparent: boolean;
  onToggleTransparent: () => void;
  onToggleFlipX: () => void;
  svgRef?: React.Ref<SVGSVGElement>;
  onSendToStudio?: (target: 'pixel_anim' | 'vector' | 'video' | 'rig_json') => void;
}

export function GachaNebulaStage({
  config,
  name,
  transparent,
  onToggleTransparent,
  onToggleFlipX,
  svgRef,
  onSendToStudio,
}: GachaNebulaStageProps) {
  const custom = useCustomization();
  const zoomSensitivity = Math.max(
    0.5,
    Math.min(2.0, Number(custom?.settings.visual?.avatarZoomSensitivity ?? 1))
  );

  const [focus, setFocus] = useState<GachaCameraFocus>('corpo');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [sendMenuOpen, setSendMenuOpen] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);

  const baseBox = CAMERA_PRESETS[focus].box;
  const viewW = baseBox.w / zoom;
  const viewH = baseBox.h / zoom;
  const viewX = baseBox.x + (baseBox.w - viewW) / 2 - pan.x;
  const viewY = baseBox.y + (baseBox.h - viewH) / 2 - pan.y;
  const viewBoxStr = `${viewX.toFixed(1)} ${viewY.toFixed(1)} ${viewW.toFixed(1)} ${viewH.toFixed(1)}`;

  const handleResetView = useCallback(() => {
    setFocus('corpo');
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleFocusChange = useCallback((next: GachaCameraFocus) => {
    setFocus(next);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1 + 0.1 * zoomSensitivity : 1 / (1 + 0.1 * zoomSensitivity);
      setZoom((z) => Math.max(0.55, Math.min(4.5, Number((z * factor).toFixed(3)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomSensitivity]);

  useEffect(() => {
    if (!sendMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSendMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sendMenuOpen]);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
    },
    [pan.x, pan.y]
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      const el = stageRef.current;
      if (!drag || !el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dx = ((e.clientX - drag.startX) / rect.width) * viewW;
      const dy = ((e.clientY - drag.startY) / rect.height) * viewH;
      setPan({ x: drag.panX + dx, y: drag.panY + dy });
    },
    [viewW, viewH]
  );

  const handlePointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  }, []);

  return (
    <div
      className="relative flex flex-col w-full h-full min-h-[300px] lg:min-h-0 overflow-hidden select-none"
      style={{ backgroundColor: 'var(--cg-bg)' }}
    >
      {/* Top floating camera focus bar */}
      <div className="absolute top-2 left-2 right-2 z-10 flex items-center justify-center sm:justify-start pointer-events-none">
        <div
          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg border pointer-events-auto"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--cg-surface) 92%, transparent)',
            borderColor: 'var(--cg-border)',
          }}
          role="tablist"
          aria-label="Enquadramento da câmera"
        >
          {(Object.keys(CAMERA_PRESETS) as GachaCameraFocus[]).map((key) => {
            const active = focus === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleFocusChange(key)}
                className="px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--cg-accent)' : 'transparent',
                  color: active ? '#ffffff' : 'var(--cg-ink-muted)',
                }}
              >
                {CAMERA_PRESETS[key].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-left camera utility controls (zero mobile clipping) */}
      <div
        className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-0.5 p-0.5 rounded-lg border"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--cg-surface) 92%, transparent)',
          borderColor: 'var(--cg-border)',
        }}
      >
        <AccessibleTooltip content="Espelhar personagem">
          <button
            type="button"
            aria-label="Espelhar personagem"
            onClick={onToggleFlipX}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{
              backgroundColor: config.gachaNebula?.flipX ? 'var(--cg-accent-soft)' : 'transparent',
              color: config.gachaNebula?.flipX ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
            }}
          >
            <FlipHorizontal2 className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>

        <AccessibleTooltip content={transparent ? 'Mostrar fundo' : 'Fundo transparente'}>
          <button
            type="button"
            aria-label={transparent ? 'Mostrar fundo' : 'Fundo transparente'}
            onClick={onToggleTransparent}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{
              backgroundColor: transparent ? 'var(--cg-accent-soft)' : 'transparent',
              color: transparent ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
            }}
          >
            <Grid className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>

        <AccessibleTooltip content="Diminuir zoom">
          <button
            type="button"
            aria-label="Diminuir zoom"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z / 1.18).toFixed(2))))}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{ color: 'var(--cg-ink-muted)' }}
          >
            <ZoomOut className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>

        <span
          className="hidden sm:inline text-[11px] px-1 min-w-[36px] text-center"
          style={{ color: 'var(--cg-ink-muted)', fontVariantNumeric: 'tabular-nums' }}
        >
          {Math.round(zoom * 100)}%
        </span>

        <AccessibleTooltip content="Aumentar zoom">
          <button
            type="button"
            aria-label="Aumentar zoom"
            onClick={() => setZoom((z) => Math.min(4.5, Number((z * 1.18).toFixed(2))))}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{ color: 'var(--cg-ink-muted)' }}
          >
            <ZoomIn className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>

        <AccessibleTooltip content="Resetar câmera">
          <button
            type="button"
            aria-label="Resetar câmera"
            onClick={handleResetView}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{ color: 'var(--cg-ink-muted)' }}
          >
            <RotateCcw className="w-[15px] h-[15px]" />
          </button>
        </AccessibleTooltip>
      </div>

      {/* Main SVG viewport */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        data-testid="char-preview-box"
        className="flex-1 w-full h-full flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
        style={
          transparent
            ? {
                backgroundImage:
                  'linear-gradient(45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.12) 75%)',
                backgroundSize: '18px 18px',
                backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
              }
            : undefined
        }
      >
        <AvatarSvg
          svgRef={svgRef}
          config={config}
          name={name}
          transparent={transparent}
          cropMode="full"
          viewBoxOverride={viewBoxStr}
          className="w-full h-full max-h-[640px] object-contain"
        />
      </div>

      {/* Bottom-right Send to Studio quick launcher */}
      {onSendToStudio ? (
        <div className="absolute bottom-2.5 right-2.5 z-10">
          <div className="relative">
            <AccessibleTooltip content="Enviar para Estúdio">
              <button
                type="button"
                aria-label="Enviar para Estúdio"
                aria-expanded={sendMenuOpen}
                onClick={() => setSendMenuOpen((v) => !v)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer"
                style={{
                  backgroundColor: sendMenuOpen ? 'var(--cg-accent)' : 'var(--cg-surface)',
                  borderColor: 'var(--cg-border)',
                  color: sendMenuOpen ? '#ffffff' : 'var(--cg-ink)',
                }}
              >
                <Sparkles className="w-[15px] h-[15px]" />
              </button>
            </AccessibleTooltip>
            {sendMenuOpen ? (
              <div
                className="absolute bottom-10 right-0 w-44 rounded-lg border p-1 shadow-xl flex flex-col gap-0.5"
                style={{
                  backgroundColor: 'var(--cg-surface)',
                  borderColor: 'var(--cg-border)',
                }}
              >
                {(
                  [
                    { id: 'vector', label: 'VectorCraft (SVG)', icon: <PenTool className="w-3.5 h-3.5" /> },
                    { id: 'pixel_anim', label: 'Pixel / Animação', icon: <Layers className="w-3.5 h-3.5" /> },
                    { id: 'video', label: 'Vídeo / Cena', icon: <Film className="w-3.5 h-3.5" /> },
                    { id: 'rig_json', label: 'Exportar Rig 2D', icon: <Sparkles className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSendMenuOpen(false);
                      onSendToStudio(item.id);
                    }}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-left transition-colors cursor-pointer hover:opacity-90"
                    style={{ color: 'var(--cg-ink)' }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
