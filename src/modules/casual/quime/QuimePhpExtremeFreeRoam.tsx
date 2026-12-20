import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { QuimeAvatarConfig, QuimeEconomyState } from '../../../core/types/vault';
import { AccessibleTooltip } from '../../../shared/ui/AccessibleTooltip';
import { casualSfx } from '../../../shared/utils/casualAudio';
import { createInitialPizzeriaSim } from '../../../shared/utils/quimeEconomy';
import { QUIME_INTERIORS } from './quimeInteriors';
import { QUIME_TILE_SIZE } from './quimeMapData';
import { getAnimatronicSprite } from './quimePixelAtlas';
import { QUIME_PALETTE, QUIME_PIXEL_FONT_STACK, setupCrispContext } from './quimePixelSystem';
import { PixelBadge, PixelButton, PixelPanel } from './QuimePixelUi';
import {
  UCN_ANIMATRONICS,
  UCN_ANIMATRONIC_MAP,
  UCN_PRESETS,
  calculateUcnRewardQ,
  calculateUcnTargetScore,
  type UcnAnimatronicId,
  type UcnPresetDef,
} from './quimePizzeriaUcnEngine';
import {
  PhpExtremeNightController,
  bakeStaticPizzeriaMap,
  patchPizzeriaSecurityDoors,
  renderNightLightingLayer,
  type NightMoveInput,
  type PhpExtremeHudSnapshot,
} from './quimePhpExtremeRuntime';

export interface QuimePhpExtremeFreeRoamProps {
  playerAvatar: QuimeAvatarConfig;
  nightsCleared: number;
  economy: QuimeEconomyState;
  onUpdateEconomy: (updater: (eco: QuimeEconomyState) => QuimeEconomyState) => void;
  onShiftVictory: (nightNumber: number, ucnScore: number, rewardQ: number) => void;
  onNotify: (msg: string) => void;
  onExit: () => void;
}

type ScreenMode = 'ucn_setup' | 'night' | 'jumpscare' | 'gameover' | 'victory';
type UcnLevelsMap = Record<UcnAnimatronicId, number>;

interface HudRenderState {
  snapshot: PhpExtremeHudSnapshot;
  camEntities: Record<string, UcnAnimatronicId[]>;
}

const PIZZARIA = QUIME_INTERIORS.fnaf1;
const WORLD_W = PIZZARIA.width * QUIME_TILE_SIZE;
const WORLD_H = PIZZARIA.height * QUIME_TILE_SIZE;
const CAMERA_ZOOM = 2; // Escala estritamente inteira (zero mixels)
const HUD_THROTTLE_MS = 250;
const JUMPSCARE_DURATION_MS = 1350;
const BULK_LEVELS: readonly number[] = [0, 1, 5, 10, 20];
const CAM_ROOMS = (PIZZARIA.rooms ?? []).filter((room) => room.id !== 'office');

const DEFAULT_CAM_ENTITIES: Record<string, UcnAnimatronicId[]> = {
  cam_stage: [],
  cam_dining: [],
  cam_kitchen: [],
  cam_backstage: [],
  cam_west: [],
  cam_east: [],
  office: [],
};

function clampAiLevel(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(20, Math.round(value)));
}

function normalizeUcnLevels(raw?: Record<string, number>): UcnLevelsMap {
  const result = {} as UcnLevelsMap;
  for (const def of UCN_ANIMATRONICS) {
    result[def.id] = clampAiLevel(raw?.[def.id] ?? 0);
  }
  return result;
}

function formatNightHour(hour: number): string {
  return hour <= 0 ? '12 AM' : `${String(hour).padStart(2, '0')} AM`;
}

function buildHudRenderState(ctrl: PhpExtremeNightController): HudRenderState {
  const camEntities: Record<string, UcnAnimatronicId[]> = {
    cam_stage: [],
    cam_dining: [],
    cam_kitchen: [],
    cam_backstage: [],
    cam_west: [],
    cam_east: [],
    office: [],
  };
  for (let i = 0; i < ctrl.entities.length; i++) {
    const entity = ctrl.entities[i];
    if (!entity.visible) continue;
    if (!camEntities[entity.currentCamId]) {
      camEntities[entity.currentCamId] = [];
    }
    camEntities[entity.currentCamId].push(entity.id);
  }
  return {
    snapshot: ctrl.getHudSnapshot(),
    camEntities,
  };
}

function createInitialHudSnapshot(): PhpExtremeHudSnapshot {
  return {
    status: 'running',
    jumpscareBy: null,
    hour: 0,
    power: 100,
    temperature: 22,
    noiseLevel: 1,
    musicBox: 100,
    leftDoorClosed: false,
    rightDoorClosed: false,
    ventClosed: false,
    hallLightsOn: false,
    flashlightOn: true,
    maskOn: false,
    camsOpen: false,
    activeCam: 'cam_stage',
    fanOn: true,
    acOn: false,
    silentVentOn: false,
    generatorOn: false,
    lureCamId: null,
    blackoutApplied: false,
    camRadarCounts: {
      cam_stage: 0,
      cam_dining: 0,
      cam_kitchen: 0,
      cam_backstage: 0,
      cam_west: 0,
      cam_east: 0,
      office: 0,
    },
    activeAnimatronicCount: 0,
    ventAlert: false,
    foxySprintAlert: false,
    kitchenRattleAlert: false,
    toreadorAlert: false,
    camJammed: false,
    goldenAlert: false,
  };
}

// ============================================================================
// INLINE SVG ICONS (ZERO EXTERNAL ICON DEPS)
// ============================================================================

function IconSvg({
  children,
  size = 15,
}: {
  children: ReactNode;
  size?: 15 | 18;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      strokeLinejoin="miter"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const Icons = {
  play: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <polygon points="6 4 20 12 6 20 6 4" />
    </IconSvg>
  ),
  exit: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </IconSvg>
  ),
  minus: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <line x1="5" y1="12" x2="19" y2="12" />
    </IconSvg>
  ),
  plus: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </IconSvg>
  ),
  close: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </IconSvg>
  ),
  doorLeft: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <rect x="4" y="3" width="12" height="18" rx="1.5" />
      <path d="M16 12h5" />
      <polyline points="19 9 22 12 19 15" />
      <circle cx="13" cy="12" r="1" />
    </IconSvg>
  ),
  doorRight: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <rect x="8" y="3" width="12" height="18" rx="1.5" />
      <path d="M8 12H3" />
      <polyline points="5 9 2 12 5 15" />
      <circle cx="11" cy="12" r="1" />
    </IconSvg>
  ),
  vent: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="7" y1="9" x2="17" y2="9" />
      <line x1="7" y1="12" x2="17" y2="12" />
      <line x1="7" y1="15" x2="17" y2="15" />
    </IconSvg>
  ),
  flashlight: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z" />
      <line x1="6" y1="6" x2="18" y2="6" />
      <line x1="12" y1="12" x2="12" y2="14" />
    </IconSvg>
  ),
  bulb: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
    </IconSvg>
  ),
  mask: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <path d="M4 9c0-3 3.5-5 8-5s8 2 8 5v4c0 4.5-3.5 7-8 7s-8-2.5-8-7V9z" />
      <circle cx="9" cy="11" r="1.25" />
      <circle cx="15" cy="11" r="1.25" />
      <path d="M9.5 15.5h5" />
    </IconSvg>
  ),
  camera: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </IconSvg>
  ),
  fan: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <path d="M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618z" />
      <circle cx="12" cy="12" r="1.5" />
    </IconSvg>
  ),
  ac: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <line x1="12" y1="2" x2="12" y2="22" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M4.93 4.93l14.14 14.14" />
      <path d="M19.07 4.93L4.93 19.07" />
    </IconSvg>
  ),
  silentVent: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2" />
      <path d="M9.6 4.6A2 2 0 1 1 11 8H2" />
      <path d="M12.6 19.4A2 2 0 1 0 14 16H2" />
    </IconSvg>
  ),
  generator: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </IconSvg>
  ),
  audioLure: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </IconSvg>
  ),
  musicBox: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </IconSvg>
  ),
  retry: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <polyline points="1 4 1 10 7 10" />
      <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
    </IconSvg>
  ),
  sliders: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <line x1="4" y1="21" x2="4" y2="14" />
      <line x1="4" y1="10" x2="4" y2="3" />
      <line x1="12" y1="21" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12" y2="3" />
      <line x1="20" y1="21" x2="20" y2="16" />
      <line x1="20" y1="12" x2="20" y2="3" />
      <line x1="1" y1="14" x2="7" y2="14" />
      <line x1="9" y1="8" x2="15" y2="8" />
      <line x1="17" y1="16" x2="23" y2="16" />
    </IconSvg>
  ),
  info: (size: 15 | 18 = 15) => (
    <IconSvg size={size}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </IconSvg>
  ),
};

// ============================================================================
// SUBCOMPONENT: ANIMATRONIC SPRITE PREVIEW (30x40 CRISP PIXEL CANVAS)
// ============================================================================

interface AnimatronicSpritePreviewProps {
  id: UcnAnimatronicId;
  active?: boolean;
  walkStep?: 0 | 1;
  width?: number;
  height?: number;
  className?: string;
}

function AnimatronicSpritePreview({
  id,
  active = true,
  walkStep = 0,
  width = 45,
  height = 60,
  className = '',
}: AnimatronicSpritePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setupCrispContext(ctx);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sprite = getAnimatronicSprite(id, walkStep, active);
    ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
  }, [id, active, walkStep]);

  return (
    <canvas
      ref={canvasRef}
      width={30}
      height={40}
      aria-hidden="true"
      className={className}
      style={{
        width,
        height,
        imageRendering: 'pixelated',
      }}
    />
  );
}

// ============================================================================
// SUBCOMPONENT: UCN SETUP VIEW
// ============================================================================

interface UcnSetupViewProps {
  levels: UcnLevelsMap;
  targetScore: number;
  rewardQ: number;
  bestUcnScore: number;
  onSetLevel: (id: UcnAnimatronicId, level: number) => void;
  onApplyPreset: (preset: UcnPresetDef) => void;
  onBulkSet: (level: number) => void;
  onStartNight: () => void;
  onExit: () => void;
}

function UcnSetupView({
  levels,
  targetScore,
  rewardQ,
  bestUcnScore,
  onSetLevel,
  onApplyPreset,
  onBulkSet,
  onStartNight,
  onExit,
}: UcnSetupViewProps) {
  const activeCount = useMemo(
    () => UCN_ANIMATRONICS.reduce((acc, def) => acc + (levels[def.id] > 0 ? 1 : 0), 0),
    [levels]
  );

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell fixed inset-0 z-50 flex flex-col overflow-hidden select-none"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiBg,
        color: QUIME_PALETTE.uiCream,
      }}
    >
      {/* Compact Header (48px) */}
      <header
        className="flex h-12 shrink-0 items-center justify-between gap-3 border-b-[3px] px-3 sm:px-4"
        style={{
          backgroundColor: QUIME_PALETTE.uiSurface,
          borderColor: QUIME_PALETTE.uiBorderMid,
        }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <PixelBadge tone="gold">UCN</PixelBadge>
          <h1 className="truncate text-xs font-bold uppercase tracking-wider sm:text-sm" style={{ color: QUIME_PALETTE.uiGold }}>
            PHP Extreme
          </h1>
          <span
            className="hidden text-[11px] sm:inline tabular-nums"
            style={{ color: QUIME_PALETTE.uiMuted }}
          >
            {activeCount}/12 ativos
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="flex items-center gap-1.5 text-[11px] tabular-nums">
            <PixelBadge tone="default">Alvo: {targetScore}</PixelBadge>
            <PixelBadge tone="gold">+{rewardQ} Q$</PixelBadge>
            <PixelBadge tone="sky" className="hidden md:inline-flex">
              Rec: {bestUcnScore}
            </PixelBadge>
          </div>

          <AccessibleTooltip title="Iniciar Turno UCN" content="Entra na pizzaria até as 06:00 AM" side="bottom">
            <PixelButton
              tone="gold"
              size="sm"
              onClick={onStartNight}
              aria-label="Iniciar Turno UCN"
            >
              {Icons.play(15)}
              <span>Iniciar</span>
            </PixelButton>
          </AccessibleTooltip>

          <AccessibleTooltip title="Sair para Quimê" side="bottom">
            <PixelButton
              tone="rose"
              size="xs"
              onClick={onExit}
              aria-label="Sair para Quimê"
              className="h-8 w-8"
            >
              {Icons.exit(15)}
            </PixelButton>
          </AccessibleTooltip>
        </div>
      </header>

      {/* Preset & Bulk Controls Bar */}
      <div
        className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-[3px] px-3 py-2 sm:px-4"
        style={{
          backgroundColor: QUIME_PALETTE.uiSurface,
          borderColor: QUIME_PALETTE.uiBorderDark,
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {UCN_PRESETS.map((preset) => (
            <AccessibleTooltip
              key={preset.id}
              title={preset.label}
              content={preset.desc}
              side="bottom"
            >
              <PixelButton
                tone="default"
                size="xs"
                onClick={() => onApplyPreset(preset)}
                aria-label={`Aplicar preset ${preset.label}`}
              >
                {preset.label}
              </PixelButton>
            </AccessibleTooltip>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <span className="mr-1 text-[10px] font-bold uppercase" style={{ color: QUIME_PALETTE.uiMuted }}>
            Todos:
          </span>
          {BULK_LEVELS.map((lv) => (
            <AccessibleTooltip
              key={lv}
              title={`Definir todos para ${lv}`}
              content={`Ajusta os 12 animatrônicos para nível ${lv}`}
              side="bottom"
            >
              <PixelButton
                tone={lv === 20 ? 'gold' : 'default'}
                size="xs"
                onClick={() => onBulkSet(lv)}
                aria-label={`Definir todos os animatrônicos para nível ${lv}`}
                className="h-7 w-7 px-0"
              >
                {lv}
              </PixelButton>
            </AccessibleTooltip>
          ))}
        </div>
      </div>

      {/* 12 Animatronics Grid */}
      <main className="flex-1 overflow-y-auto quime-pixel-scroll p-3 sm:p-4">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {UCN_ANIMATRONICS.map((def) => {
            const lv = levels[def.id] ?? 0;
            const isActive = lv > 0;
            return (
              <PixelPanel
                key={def.id}
                tone={isActive ? 'amber' : 'default'}
                elevated={isActive}
                className="flex flex-col gap-2.5 p-3"
                style={{
                  borderColor: isActive ? def.color : QUIME_PALETTE.uiBorderMid,
                  opacity: isActive ? 1 : 0.84,
                }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="flex h-[72px] w-[54px] shrink-0 items-center justify-center border-2"
                    style={{
                      backgroundColor: QUIME_PALETTE.uiBg,
                      borderColor: QUIME_PALETTE.inkDeep,
                    }}
                  >
                    <AnimatronicSpritePreview
                      id={def.id}
                      active={isActive}
                      width={44}
                      height={60}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <h2 className="truncate text-xs font-bold uppercase" style={{ color: QUIME_PALETTE.uiCream }}>{def.name}</h2>
                      <AccessibleTooltip
                        title={def.name}
                        content={`${def.mechanicSummary} Contra-ataque: ${def.counterHint}`}
                        side="top"
                      >
                        <PixelButton
                          tone="default"
                          size="xs"
                          aria-label={`Mecânica de ${def.name}`}
                          className="h-7 w-7 px-0 shrink-0"
                        >
                          {Icons.info(15)}
                        </PixelButton>
                      </AccessibleTooltip>
                    </div>
                    <p
                      className="mt-0.5 truncate text-[10px]"
                      style={{ color: QUIME_PALETTE.uiMuted }}
                    >
                      {def.role}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span style={{ color: QUIME_PALETTE.uiMuted }}>IA</span>
                      <span
                        className="border-2 px-1.5 py-0.5 font-bold tabular-nums"
                        style={{
                          backgroundColor: isActive ? def.color : QUIME_PALETTE.uiBg,
                          borderColor: QUIME_PALETTE.inkDeep,
                          color: isActive ? QUIME_PALETTE.inkDeep : QUIME_PALETTE.uiMuted,
                        }}
                      >
                        {lv}
                      </span>
                    </div>
                  </div>
                </div>

                {/* AI Level Slider + - / + Controls */}
                <div className="flex items-center gap-2">
                  <AccessibleTooltip title={`Diminuir ${def.name}`} side="bottom">
                    <PixelButton
                      tone="default"
                      size="xs"
                      onClick={() => onSetLevel(def.id, lv - 1)}
                      disabled={lv <= 0}
                      aria-label={`Diminuir nível de ${def.name}`}
                      className="h-7 w-7 px-0 shrink-0"
                    >
                      {Icons.minus(15)}
                    </PixelButton>
                  </AccessibleTooltip>

                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={lv}
                    onChange={(e) => onSetLevel(def.id, Number(e.target.value))}
                    aria-label={`Nível de inteligência de ${def.name}`}
                    className="h-2 flex-1 cursor-pointer accent-[#F7C648]"
                  />

                  <AccessibleTooltip title={`Aumentar ${def.name}`} side="bottom">
                    <PixelButton
                      tone="default"
                      size="xs"
                      onClick={() => onSetLevel(def.id, lv + 1)}
                      disabled={lv >= 20}
                      aria-label={`Aumentar nível de ${def.name}`}
                      className="h-7 w-7 px-0 shrink-0"
                    >
                      {Icons.plus(15)}
                    </PixelButton>
                  </AccessibleTooltip>
                </div>
              </PixelPanel>
            );
          })}
        </div>
      </main>
    </div>
  );
}

// ============================================================================
// SUBCOMPONENT: NIGHT TOP HUD
// ============================================================================

interface NightTopHudProps {
  hud: PhpExtremeHudSnapshot;
  targetScore: number;
  puppetActive: boolean;
  onExit: () => void;
}

function NightTopHud({ hud, targetScore, puppetActive, onExit }: NightTopHudProps) {
  const highTemp = hud.temperature > 30;
  const lowPower = hud.power <= 20;
  const lowBox = puppetActive && hud.musicBox <= 35;

  return (
    <header
      className="quime-pixel-ui flex h-12 shrink-0 items-center justify-between gap-2 border-b-[3px] px-3 sm:px-4"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiSurface,
        borderColor: QUIME_PALETTE.uiBorderMid,
      }}
    >
      <div className="flex items-center gap-2 sm:gap-3">
        <PixelBadge tone="gold">{formatNightHour(hud.hour)}</PixelBadge>
        <span
          className="hidden text-[11px] tabular-nums sm:inline"
          style={{ color: QUIME_PALETTE.uiMuted }}
        >
          {targetScore} pts · {hud.activeAnimatronicCount} ativos
        </span>
        {hud.blackoutApplied && (
          <PixelBadge tone="rose">{hud.toreadorAlert ? '♪ TOREADOR' : 'BLACKOUT'}</PixelBadge>
        )}
        {hud.ventAlert && <PixelBadge tone="amber">DUTO!</PixelBadge>}
        {hud.foxySprintAlert && <PixelBadge tone="rose">FOXY!</PixelBadge>}
        {hud.kitchenRattleAlert && (
          <PixelBadge tone="gold" className="hidden sm:inline-flex">COZINHA!</PixelBadge>
        )}
      </div>

      <div className="flex items-center gap-1.5 text-[11px] font-bold tabular-nums sm:gap-2">
        <PixelBadge tone={lowPower ? 'rose' : 'emerald'}>{hud.power}%</PixelBadge>
        <PixelBadge tone={highTemp ? 'amber' : 'default'}>{hud.temperature}°C</PixelBadge>
        <PixelBadge tone={hud.noiseLevel >= 3 ? 'sky' : 'default'} className="hidden sm:inline-flex">
          Ruído {hud.noiseLevel}/5
        </PixelBadge>
        {puppetActive && (
          <PixelBadge tone={lowBox ? 'rose' : 'violet'}>
            Caixa {hud.musicBox}%
          </PixelBadge>
        )}

        <AccessibleTooltip title="Encerrar Turno" content="Voltar para Quimê" side="bottom">
          <PixelButton
            tone="rose"
            size="xs"
            onClick={onExit}
            aria-label="Encerrar turno e sair"
            className="h-8 w-8 px-0"
          >
            {Icons.exit(15)}
          </PixelButton>
        </AccessibleTooltip>
      </div>
    </header>
  );
}

// ============================================================================
// SUBCOMPONENT: NIGHT CONTROLS BAR (ICON-FIRST SQUARE TOOLBAR)
// ============================================================================

interface NightControlsBarProps {
  hud: PhpExtremeHudSnapshot;
  onAction: (
    action:
      | 'leftDoor'
      | 'rightDoor'
      | 'vent'
      | 'flashlight'
      | 'hallLights'
      | 'mask'
      | 'cams'
      | 'fan'
      | 'ac'
      | 'silentVent'
      | 'generator'
  ) => void;
}

interface ControlButtonDef {
  id:
    | 'leftDoor'
    | 'rightDoor'
    | 'vent'
    | 'flashlight'
    | 'hallLights'
    | 'mask'
    | 'cams'
    | 'fan'
    | 'ac'
    | 'silentVent'
    | 'generator';
  label: string;
  shortcut: string;
  active: boolean;
  disabled: boolean;
  icon: ReactNode;
  dividerBefore?: boolean;
}

function NightControlsBar({ hud, onAction }: NightControlsBarProps) {
  const noPower = hud.power <= 0;

  const buttons: ControlButtonDef[] = [
    {
      id: 'leftDoor',
      label: 'Porta Esquerda',
      shortcut: 'Q',
      active: hud.leftDoorClosed,
      disabled: noPower,
      icon: Icons.doorLeft(18),
    },
    {
      id: 'rightDoor',
      label: 'Porta Direita',
      shortcut: 'E',
      active: hud.rightDoorClosed,
      disabled: noPower,
      icon: Icons.doorRight(18),
    },
    {
      id: 'vent',
      label: 'Comporta do Duto',
      shortcut: 'V',
      active: hud.ventClosed,
      disabled: noPower,
      icon: Icons.vent(18),
    },
    {
      id: 'flashlight',
      label: 'Lanterna',
      shortcut: 'F',
      active: hud.flashlightOn,
      disabled: noPower,
      icon: Icons.flashlight(18),
    },
    {
      id: 'hallLights',
      label: 'Luzes do Salão',
      shortcut: 'L',
      active: hud.hallLightsOn,
      disabled: noPower,
      icon: Icons.bulb(18),
    },
    {
      id: 'mask',
      label: 'Máscara',
      shortcut: 'M',
      active: hud.maskOn,
      disabled: false,
      icon: Icons.mask(18),
    },
    {
      id: 'cams',
      label: 'Câmeras',
      shortcut: 'C',
      active: hud.camsOpen,
      disabled: noPower,
      icon: Icons.camera(18),
    },
    {
      id: 'fan',
      label: 'Ventilador',
      shortcut: '1',
      active: hud.fanOn,
      disabled: noPower,
      icon: Icons.fan(18),
      dividerBefore: true,
    },
    {
      id: 'ac',
      label: 'Ar-Condicionado',
      shortcut: '2',
      active: hud.acOn,
      disabled: noPower,
      icon: Icons.ac(18),
    },
    {
      id: 'silentVent',
      label: 'Ventilação Silenciosa',
      shortcut: '3',
      active: hud.silentVentOn,
      disabled: noPower,
      icon: Icons.silentVent(18),
    },
    {
      id: 'generator',
      label: 'Gerador de Energia',
      shortcut: '4',
      active: hud.generatorOn,
      disabled: noPower,
      icon: Icons.generator(18),
    },
  ];

  return (
    <footer
      className="quime-pixel-ui flex shrink-0 items-center justify-start sm:justify-center gap-1.5 overflow-x-auto border-t-[3px] px-3 py-2 touch-pan-x"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiSurface,
        borderColor: QUIME_PALETTE.uiBorderMid,
        paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom, 0px))',
      }}
    >
      {buttons.map((btn) => (
        <div key={btn.id} className="flex items-center gap-1.5">
          {btn.dividerBefore && (
            <div
              className="mx-0.5 h-6 w-[2px] shrink-0"
              style={{ backgroundColor: QUIME_PALETTE.uiBorderMid }}
              aria-hidden="true"
            />
          )}
          <AccessibleTooltip
            title={btn.label}
            content={btn.active ? 'Ligado / Fechado' : 'Desligado / Aberto'}
            shortcut={btn.shortcut}
            side="top"
          >
            <PixelButton
              tone={btn.active ? 'gold' : 'default'}
              active={btn.active}
              size="xs"
              onClick={() => onAction(btn.id)}
              disabled={btn.disabled}
              aria-label={`${btn.label} (${btn.shortcut})`}
              aria-pressed={btn.active}
              className="h-10 w-10 sm:h-9 sm:w-9 px-0 shrink-0 touch-manipulation"
            >
              {btn.icon}
            </PixelButton>
          </AccessibleTooltip>
        </div>
      ))}
    </footer>
  );
}

// ============================================================================
// SUBCOMPONENT: CAMERA RADAR OVERLAY
// ============================================================================

interface NightCameraModalProps {
  hud: PhpExtremeHudSnapshot;
  camEntities: Record<string, UcnAnimatronicId[]>;
  onSelectCam: (camId: string) => void;
  onTriggerLure: (camId: string) => void;
  onWindMusicBox: () => void;
  onClose: () => void;
}

function NightCameraModal({
  hud,
  camEntities,
  onSelectCam,
  onTriggerLure,
  onWindMusicBox,
  onClose,
}: NightCameraModalProps) {
  const activeRoom = CAM_ROOMS.find((room) => room.id === hud.activeCam) ?? CAM_ROOMS[0];
  const activeIds = activeRoom ? camEntities[activeRoom.id] ?? [] : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Monitor de Câmeras"
      className="quime-pixel-ui absolute inset-0 z-30 flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
      style={{ backgroundColor: 'rgba(18, 15, 36, 0.86)' }}
    >
      <PixelPanel
        tone="default"
        elevated
        className="flex w-full max-w-2xl max-h-full overflow-y-auto flex-col gap-2.5 sm:gap-3 p-3 sm:p-4 my-auto"
        style={{
          color: QUIME_PALETTE.uiCream,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 border"
              style={{ backgroundColor: QUIME_PALETTE.uiRose, borderColor: QUIME_PALETTE.inkDeep }}
              aria-hidden="true"
            />
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: QUIME_PALETTE.uiCream }}>
              {activeRoom?.name ?? 'Câmera'}
            </h2>
            {hud.lureCamId === hud.activeCam && (
              <PixelBadge tone="gold">Isca Ativa</PixelBadge>
            )}
          </div>

          <AccessibleTooltip title="Fechar Câmeras" shortcut="Esc" side="left">
            <PixelButton
              tone="rose"
              size="xs"
              onClick={onClose}
              aria-label="Fechar monitor de câmeras"
              className="h-8 w-8 px-0"
            >
              {Icons.close(15)}
            </PixelButton>
          </AccessibleTooltip>
        </div>

        {/* 6 Rooms Radar Grid */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CAM_ROOMS.map((room) => {
            const selected = hud.activeCam === room.id;
            const lureHere = hud.lureCamId === room.id;
            const ids = camEntities[room.id] ?? [];

            return (
              <button
                key={room.id}
                type="button"
                onClick={() => onSelectCam(room.id)}
                aria-label={`Selecionar ${room.name}`}
                aria-pressed={selected}
                className="quime-pixel-card flex min-h-[94px] flex-col justify-between gap-2 border-2 p-2.5 text-left cursor-pointer"
                style={{
                  backgroundColor: selected ? QUIME_PALETTE.uiSurfaceElevated : QUIME_PALETTE.uiBg,
                  borderColor: selected ? QUIME_PALETTE.uiGold : QUIME_PALETTE.uiBorderMid,
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-bold uppercase">{room.name}</span>
                  {lureHere && (
                    <span
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center border"
                      style={{
                        backgroundColor: QUIME_PALETTE.uiGold,
                        borderColor: QUIME_PALETTE.inkDeep,
                        color: QUIME_PALETTE.inkDeep,
                      }}
                    >
                      {Icons.audioLure(15)}
                    </span>
                  )}
                </div>

                {ids.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ids.map((animId) => {
                      const def = UCN_ANIMATRONIC_MAP.get(animId);
                      return (
                        <div
                          key={animId}
                          className="flex items-center gap-1 border-2 px-1 py-0.5"
                          style={{
                            backgroundColor: QUIME_PALETTE.uiSurface,
                            borderColor: def?.color ?? QUIME_PALETTE.uiBorderMid,
                          }}
                        >
                          <AnimatronicSpritePreview
                            id={animId}
                            active
                            width={24}
                            height={32}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-[10px]" style={{ color: QUIME_PALETTE.uiMuted }}>
                    Sem sinal
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Active Room Feed + Actions */}
        {hud.camJammed && hud.activeCam === 'cam_west' && (
          <div
            className="border-2 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-center"
            style={{
              backgroundColor: '#3D1523',
              borderColor: QUIME_PALETTE.uiRose,
              color: QUIME_PALETTE.uiGold,
            }}
          >
            ⚠ SINAL INTERROMPIDO POR BONNIE SQL — CHEQUE A PORTA ESQUERDA (Q)!
          </div>
        )}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-2 px-3 py-2"
          style={{
            backgroundColor: QUIME_PALETTE.uiBg,
            borderColor: QUIME_PALETTE.uiBorderMid,
          }}
        >
          <div className="flex items-center gap-2 text-[11px] flex-wrap">
            <span style={{ color: QUIME_PALETTE.uiMuted }}>Detectados:</span>
            <span className="font-bold tabular-nums" style={{ color: QUIME_PALETTE.uiCream }}>
              {hud.camJammed && hud.activeCam === 'cam_west'
                ? 'ESTÁTICA / SINAL PERDIDO'
                : activeIds.length > 0
                  ? activeIds.map((id) => UCN_ANIMATRONIC_MAP.get(id)?.name ?? id).join(', ')
                  : 'Nenhum'}
            </span>
            {hud.kitchenRattleAlert && hud.activeCam === 'cam_kitchen' && (
              <PixelBadge tone="amber">Panelas (+Ruído)</PixelBadge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <AccessibleTooltip
              title="Isca Sonora"
              content={`Atrai animatrônicos sensíveis ao som para ${activeRoom?.name ?? 'esta sala'}`}
              side="top"
            >
              <PixelButton
                tone="default"
                size="xs"
                onClick={() => onTriggerLure(hud.activeCam)}
                aria-label="Ativar isca sonora nesta câmera"
              >
                {Icons.audioLure(15)}
                <span>Isca</span>
              </PixelButton>
            </AccessibleTooltip>

            <AccessibleTooltip
              title="Dar Corda na Caixa"
              content="Recarrega +35% da Caixa de Música"
              side="top"
            >
              <PixelButton
                tone="gold"
                size="xs"
                onClick={onWindMusicBox}
                aria-label="Dar corda na Caixa de Música (+35%)"
              >
                {Icons.musicBox(15)}
                <span>Caixa ({hud.musicBox}%)</span>
              </PixelButton>
            </AccessibleTooltip>
          </div>
        </div>
      </PixelPanel>
    </div>
  );
}

// ============================================================================
// SUBCOMPONENT: JUMPSCARE / GAMEOVER / VICTORY MODAL
// ============================================================================

interface NightEndModalProps {
  mode: 'jumpscare' | 'gameover' | 'victory';
  jumpscareBy: UcnAnimatronicId;
  hourReached: number;
  targetScore: number;
  rewardQ: number;
  onRematch: () => void;
  onBackToSetup: () => void;
  onExit: () => void;
}

function NightEndModal({
  mode,
  jumpscareBy,
  hourReached,
  targetScore,
  rewardQ,
  onRematch,
  onBackToSetup,
  onExit,
}: NightEndModalProps) {
  const attacker = UCN_ANIMATRONIC_MAP.get(jumpscareBy);

  if (mode === 'jumpscare') {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="quime-pixel-ui fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 select-none"
        style={{
          fontFamily: QUIME_PIXEL_FONT_STACK,
          backgroundColor: QUIME_PALETTE.inkDeep,
          color: QUIME_PALETTE.uiCream,
        }}
      >
        <style>{`
          @keyframes ucnJumpscareShake {
            0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
            20% { transform: translate3d(-10px, 6px, 0) scale(1.08); }
            40% { transform: translate3d(10px, -8px, 0) scale(1.12); }
            60% { transform: translate3d(-8px, -6px, 0) scale(1.07); }
            80% { transform: translate3d(8px, 8px, 0) scale(1.11); }
          }
        `}</style>
        <div
          className="motion-reduce:transform-none"
          style={{
            animation: 'ucnJumpscareShake 180ms linear infinite',
            willChange: 'transform, opacity',
          }}
        >
          <AnimatronicSpritePreview id={jumpscareBy} active width={180} height={240} />
        </div>
        <p className="text-lg font-bold tracking-wider uppercase" style={{ color: QUIME_PALETTE.uiRose }}>
          {attacker?.name ?? jumpscareBy}
        </p>
      </div>
    );
  }

  const isVictory = mode === 'victory';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'Vitória 06:00 AM' : 'Fim de Turno'}
      className="quime-pixel-ui fixed inset-0 z-50 flex items-center justify-center p-4 select-none"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiBg,
        color: QUIME_PALETTE.uiCream,
      }}
    >
      <PixelPanel
        tone={isVictory ? 'gold' : 'rose'}
        elevated
        className="flex w-full max-w-md flex-col items-center gap-4 p-6 text-center"
      >
        {isVictory ? (
          <>
            <PixelBadge tone="gold">Turno Concluído</PixelBadge>
            <h2 className="text-3xl font-bold tracking-wider tabular-nums" style={{ color: QUIME_PALETTE.uiGold }}>
              06:00 AM
            </h2>
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold tabular-nums">
              <PixelBadge tone="default">{targetScore} pts</PixelBadge>
              <PixelBadge tone="gold">+{rewardQ} Q$</PixelBadge>
              <PixelBadge tone="emerald">+2 Pizzas · +1 Troféu</PixelBadge>
            </div>
          </>
        ) : (
          <>
            <div
              className="flex h-24 w-20 items-center justify-center border-[3px]"
              style={{
                backgroundColor: QUIME_PALETTE.uiBg,
                borderColor: QUIME_PALETTE.uiRose,
              }}
            >
              <AnimatronicSpritePreview id={jumpscareBy} active width={60} height={80} />
            </div>
            <div>
              <h2 className="text-base font-bold uppercase" style={{ color: QUIME_PALETTE.uiRose }}>
                {attacker?.name ?? jumpscareBy} te pegou
              </h2>
              <p className="mt-1 text-[11px] tabular-nums" style={{ color: QUIME_PALETTE.uiMuted }}>
                Horário alcançado: {formatNightHour(hourReached)}
              </p>
            </div>
            {attacker && (
              <div
                className="w-full border-2 p-3 text-left text-[11px]"
                style={{
                  backgroundColor: QUIME_PALETTE.uiBg,
                  borderColor: QUIME_PALETTE.uiBorderMid,
                }}
              >
                <p className="font-bold">{attacker.counterHint}</p>
              </div>
            )}
          </>
        )}

        <div className="flex w-full items-center justify-center gap-2 pt-1">
          <AccessibleTooltip title="Tentar Novamente" side="top">
            <PixelButton
              tone="gold"
              size="sm"
              onClick={onRematch}
              aria-label="Jogar novamente com a mesma configuração"
            >
              {Icons.retry(15)}
              <span>Revanche</span>
            </PixelButton>
          </AccessibleTooltip>

          <AccessibleTooltip title="Configurar UCN" side="top">
            <PixelButton
              tone="default"
              size="xs"
              onClick={onBackToSetup}
              aria-label="Voltar para configuração da UCN"
              className="h-9 w-9 px-0"
            >
              {Icons.sliders(15)}
            </PixelButton>
          </AccessibleTooltip>

          <AccessibleTooltip title="Sair para Quimê" side="top">
            <PixelButton
              tone="rose"
              size="xs"
              onClick={onExit}
              aria-label="Sair para Quimê"
              className="h-9 w-9 px-0"
            >
              {Icons.exit(15)}
            </PixelButton>
          </AccessibleTooltip>
        </div>
      </PixelPanel>
    </div>
  );
}

// ============================================================================
// MAIN COMPONENT: QuimePhpExtremeFreeRoam
// ============================================================================

export function QuimePhpExtremeFreeRoam({
  playerAvatar,
  nightsCleared,
  economy,
  onUpdateEconomy,
  onShiftVictory,
  onNotify,
  onExit,
}: QuimePhpExtremeFreeRoamProps) {
  const [mode, setMode] = useState<ScreenMode>('ucn_setup');
  const [localLevels, setLocalLevels] = useState<UcnLevelsMap>(() =>
    normalizeUcnLevels(economy.pizzeriaSim?.ucnLevels)
  );
  const [hudState, setHudState] = useState<HudRenderState>(() => ({
    snapshot: createInitialHudSnapshot(),
    camEntities: DEFAULT_CAM_ENTITIES,
  }));
  const [jumpscareAnimId, setJumpscareAnimId] = useState<UcnAnimatronicId>('freddy_php');

  // Mutable refs for 60 FPS loop & single-subscription effects
  const playerAvatarRef = useRef(playerAvatar);
  playerAvatarRef.current = playerAvatar;

  const economyRef = useRef(economy);
  economyRef.current = economy;

  const nightsClearedRef = useRef(nightsCleared);
  nightsClearedRef.current = nightsCleared;

  const onShiftVictoryRef = useRef(onShiftVictory);
  onShiftVictoryRef.current = onShiftVictory;

  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const levelsRef = useRef(localLevels);
  levelsRef.current = localLevels;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const worldStageRef = useRef<HTMLDivElement | null>(null);
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const entitiesCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lightingCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const viewSizeRef = useRef<{ width: number; height: number }>({ width: 800, height: 600 });
  const controllerRef = useRef<PhpExtremeNightController | null>(null);
  const keysRef = useRef<NightMoveInput>({
    up: false,
    down: false,
    left: false,
    right: false,
  });
  const endHandledRef = useRef(false);

  const persistLevels = useCallback(
    (nextLevels: UcnLevelsMap) => {
      setLocalLevels(nextLevels);
      levelsRef.current = nextLevels;
      onUpdateEconomy((eco) => {
        const simPrev = eco.pizzeriaSim ?? createInitialPizzeriaSim();
        return {
          ...eco,
          pizzeriaSim: {
            ...simPrev,
            ucnLevels: { ...nextLevels },
          },
        };
      });
    },
    [onUpdateEconomy]
  );

  const handleSetLevel = useCallback(
    (id: UcnAnimatronicId, rawLevel: number) => {
      const clamped = clampAiLevel(rawLevel);
      const next: UcnLevelsMap = {
        ...levelsRef.current,
        [id]: clamped,
      };
      persistLevels(next);
    },
    [persistLevels]
  );

  const handleApplyPreset = useCallback(
    (preset: UcnPresetDef) => {
      casualSfx.click();
      const next = {} as UcnLevelsMap;
      for (const def of UCN_ANIMATRONICS) {
        next[def.id] = clampAiLevel(preset.levels[def.id] ?? 0);
      }
      persistLevels(next);
    },
    [persistLevels]
  );

  const handleBulkSet = useCallback(
    (level: number) => {
      casualSfx.click();
      const clamped = clampAiLevel(level);
      const next = {} as UcnLevelsMap;
      for (const def of UCN_ANIMATRONICS) {
        next[def.id] = clamped;
      }
      persistLevels(next);
    },
    [persistLevels]
  );

  const syncHudSnapshot = useCallback((ctrl: PhpExtremeNightController) => {
    setHudState(buildHudRenderState(ctrl));
  }, []);

  const startNight = useCallback(() => {
    casualSfx.click();
    endHandledRef.current = false;
    setMode('night');
  }, []);

  // Viewport ResizeObserver (writes to ref without causing React re-renders)
  useEffect(() => {
    if (mode !== 'night') return;
    const viewportEl = viewportRef.current;
    if (!viewportEl) return;

    const updateSize = () => {
      const rect = viewportEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        viewSizeRef.current = { width: rect.width, height: rect.height };
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(viewportEl);
    return () => observer.disconnect();
  }, [mode]);

  // Decoupled 3-layer RAF simulation loop (depends ONLY on [mode])
  useEffect(() => {
    if (mode !== 'night') return;

    const eco = economyRef.current;
    const nowEpoch = Date.now();
    const ctrl = new PhpExtremeNightController({
      levels: levelsRef.current,
      map: PIZZARIA,
      securityLevel: eco.pizzeriaSim?.upgrades.securityLevel ?? 1,
      menteAfiadaActive: (eco.buffs.menteAfiadaUntil ?? 0) > nowEpoch,
      nervosDeAcoActive: (eco.buffs.nervosDeAcoUntil ?? 0) > nowEpoch,
    });

    controllerRef.current = ctrl;
    endHandledRef.current = false;
    setHudState(buildHudRenderState(ctrl));

    // Bake static pizzeria map ONCE at night start
    if (mapCanvasRef.current) {
      bakeStaticPizzeriaMap(
        mapCanvasRef.current,
        PIZZARIA,
        ctrl.leftDoorClosed,
        ctrl.rightDoorClosed
      );
    }

    const entitiesCtx = entitiesCanvasRef.current?.getContext('2d') ?? null;
    const lightingCtx = lightingCanvasRef.current?.getContext('2d') ?? null;

    let lastLeftDoor = ctrl.leftDoorClosed;
    let lastRightDoor = ctrl.rightDoorClosed;
    let lastTime = performance.now();
    let lastHudSync = lastTime;
    let rafId = 0;

    const applyCameraTransform = () => {
      const stage = worldStageRef.current;
      if (!stage) return;
      const { width: vw, height: vh } = viewSizeRef.current;
      const effectiveZoom = Math.min(vw, vh) < 420 ? 2 : CAMERA_ZOOM;
      const scaledW = WORLD_W * effectiveZoom;
      const scaledH = WORLD_H * effectiveZoom;
      const rawTx = vw / 2 - ctrl.player.x * QUIME_TILE_SIZE * effectiveZoom;
      const rawTy = vh / 2 - ctrl.player.y * QUIME_TILE_SIZE * effectiveZoom;

      const tx =
        scaledW <= vw ? (vw - scaledW) / 2 : Math.max(vw - scaledW, Math.min(0, rawTx));
      const ty =
        scaledH <= vh ? (vh - scaledH) / 2 : Math.max(vh - scaledH, Math.min(0, rawTy));

      stage.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0) scale(${effectiveZoom})`;
    };

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      ctrl.step(dtSec, now, keysRef.current);

      // Patch ONLY the security doors when their state changes
      if (ctrl.leftDoorClosed !== lastLeftDoor || ctrl.rightDoorClosed !== lastRightDoor) {
        lastLeftDoor = ctrl.leftDoorClosed;
        lastRightDoor = ctrl.rightDoorClosed;
        if (mapCanvasRef.current) {
          patchPizzeriaSecurityDoors(
            mapCanvasRef.current,
            PIZZARIA,
            ctrl.leftDoorClosed,
            ctrl.rightDoorClosed
          );
        }
      }

      if (entitiesCtx) {
        ctrl.renderEntitiesLayer(entitiesCtx, now, playerAvatarRef.current);
      }

      if (lightingCtx) {
        renderNightLightingLayer(
          lightingCtx,
          WORLD_W,
          WORLD_H,
          ctrl.player.x,
          ctrl.player.y,
          ctrl.hallLightsOn,
          ctrl.flashlightOn,
          ctrl.power,
          ctrl.flickerAlpha
        );
      }

      applyCameraTransform();

      if (ctrl.status === 'victory' && !endHandledRef.current) {
        endHandledRef.current = true;
        const nightNum = nightsClearedRef.current + 1;
        const score = calculateUcnTargetScore(levelsRef.current);
        const rewardQ = calculateUcnRewardQ(score);
        setHudState(buildHudRenderState(ctrl));
        casualSfx.victory();
        onShiftVictoryRef.current(nightNum, score, rewardQ);
        setMode('victory');
        return;
      }

      if (ctrl.status === 'jumpscare' && !endHandledRef.current) {
        endHandledRef.current = true;
        const killer = ctrl.jumpscareBy ?? 'freddy_php';
        setHudState(buildHudRenderState(ctrl));
        setJumpscareAnimId(killer);
        casualSfx.jumpscare();
        setMode('jumpscare');
        return;
      }

      if (now - lastHudSync >= HUD_THROTTLE_MS) {
        lastHudSync = now;
        setHudState(buildHudRenderState(ctrl));
      }

      rafId = window.requestAnimationFrame(tick);
    };

    applyCameraTransform();
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      controllerRef.current = null;
    };
  }, [mode]);

  // Single-subscription keyboard listeners during 'night' (depends ONLY on [mode])
  useEffect(() => {
    if (mode !== 'night') return;

    keysRef.current = { up: false, down: false, left: false, right: false };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') {
        e.preventDefault();
        keysRef.current.up = true;
        return;
      }
      if (code === 'KeyS' || code === 'ArrowDown') {
        e.preventDefault();
        keysRef.current.down = true;
        return;
      }
      if (code === 'KeyA' || code === 'ArrowLeft') {
        e.preventDefault();
        keysRef.current.left = true;
        return;
      }
      if (code === 'KeyD' || code === 'ArrowRight') {
        e.preventDefault();
        keysRef.current.right = true;
        return;
      }

      if (e.repeat) return;
      const ctrl = controllerRef.current;
      if (!ctrl || ctrl.status !== 'running') return;

      switch (code) {
        case 'KeyQ':
          ctrl.toggleLeftDoor();
          casualSfx.click();
          syncHudSnapshot(ctrl);
          break;
        case 'KeyE':
          ctrl.toggleRightDoor();
          casualSfx.click();
          syncHudSnapshot(ctrl);
          break;
        case 'KeyV':
          ctrl.toggleVent();
          casualSfx.click();
          syncHudSnapshot(ctrl);
          break;
        case 'KeyF':
          ctrl.toggleFlashlight();
          casualSfx.switch();
          syncHudSnapshot(ctrl);
          break;
        case 'KeyL':
          ctrl.toggleHallLights();
          casualSfx.switch();
          syncHudSnapshot(ctrl);
          break;
        case 'KeyM':
          ctrl.toggleMask();
          casualSfx.flip();
          syncHudSnapshot(ctrl);
          break;
        case 'KeyC':
          ctrl.toggleCams();
          casualSfx.flip();
          syncHudSnapshot(ctrl);
          break;
        case 'Digit1':
        case 'Numpad1':
          ctrl.toggleFan();
          casualSfx.switch();
          syncHudSnapshot(ctrl);
          break;
        case 'Digit2':
        case 'Numpad2':
          ctrl.toggleAc();
          casualSfx.switch();
          syncHudSnapshot(ctrl);
          break;
        case 'Digit3':
        case 'Numpad3':
          ctrl.toggleSilentVent();
          casualSfx.switch();
          syncHudSnapshot(ctrl);
          break;
        case 'Digit4':
        case 'Numpad4':
          ctrl.toggleGenerator();
          casualSfx.switch();
          syncHudSnapshot(ctrl);
          break;
        case 'Escape':
          if (ctrl.camsOpen) {
            ctrl.setCamsOpen(false);
            casualSfx.flip();
            syncHudSnapshot(ctrl);
          }
          break;
        default:
          break;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') keysRef.current.up = false;
      else if (code === 'KeyS' || code === 'ArrowDown') keysRef.current.down = false;
      else if (code === 'KeyA' || code === 'ArrowLeft') keysRef.current.left = false;
      else if (code === 'KeyD' || code === 'ArrowRight') keysRef.current.right = false;
    };

    const handleBlur = () => {
      keysRef.current.up = false;
      keysRef.current.down = false;
      keysRef.current.left = false;
      keysRef.current.right = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [mode, syncHudSnapshot]);

  // Jumpscare -> Game Over transition after 1350ms
  useEffect(() => {
    if (mode !== 'jumpscare') return;
    const timer = window.setTimeout(() => {
      casualSfx.defeat();
      setMode('gameover');
    }, JUMPSCARE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [mode]);

  const handleControlAction = useCallback(
    (
      action:
        | 'leftDoor'
        | 'rightDoor'
        | 'vent'
        | 'flashlight'
        | 'hallLights'
        | 'mask'
        | 'cams'
        | 'fan'
        | 'ac'
        | 'silentVent'
        | 'generator'
    ) => {
      const ctrl = controllerRef.current;
      if (!ctrl || ctrl.status !== 'running') return;

      switch (action) {
        case 'leftDoor':
          ctrl.toggleLeftDoor();
          casualSfx.click();
          break;
        case 'rightDoor':
          ctrl.toggleRightDoor();
          casualSfx.click();
          break;
        case 'vent':
          ctrl.toggleVent();
          casualSfx.click();
          break;
        case 'flashlight':
          ctrl.toggleFlashlight();
          casualSfx.switch();
          break;
        case 'hallLights':
          ctrl.toggleHallLights();
          casualSfx.switch();
          break;
        case 'mask':
          ctrl.toggleMask();
          casualSfx.flip();
          break;
        case 'cams':
          ctrl.toggleCams();
          casualSfx.flip();
          break;
        case 'fan':
          ctrl.toggleFan();
          casualSfx.switch();
          break;
        case 'ac':
          ctrl.toggleAc();
          casualSfx.switch();
          break;
        case 'silentVent':
          ctrl.toggleSilentVent();
          casualSfx.switch();
          break;
        case 'generator':
          ctrl.toggleGenerator();
          casualSfx.switch();
          break;
      }

      syncHudSnapshot(ctrl);
    },
    [syncHudSnapshot]
  );

  const handleSelectCam = useCallback(
    (camId: string) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      ctrl.selectCam(camId);
      casualSfx.click();
      syncHudSnapshot(ctrl);
    },
    [syncHudSnapshot]
  );

  const handleTriggerLure = useCallback(
    (camId: string) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      ctrl.triggerAudioLure(camId, performance.now());
      casualSfx.check();
      onNotifyRef.current('Isca Sonora ativada!');
      syncHudSnapshot(ctrl);
    },
    [syncHudSnapshot]
  );

  const handleWindMusicBox = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.windMusicBox(35 / 34);
    casualSfx.gem();
    syncHudSnapshot(ctrl);
  }, [syncHudSnapshot]);

  const handleCloseCams = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.setCamsOpen(false);
    casualSfx.flip();
    syncHudSnapshot(ctrl);
  }, [syncHudSnapshot]);

  const targetScore = useMemo(() => calculateUcnTargetScore(localLevels), [localLevels]);
  const rewardQ = useMemo(() => calculateUcnRewardQ(targetScore), [targetScore]);
  const bestUcnScore = economy.pizzeriaSim?.bestUcnScore ?? 0;
  const puppetActive = (localLevels.puppet_async ?? 0) > 0;

  if (mode === 'ucn_setup') {
    return (
      <UcnSetupView
        levels={localLevels}
        targetScore={targetScore}
        rewardQ={rewardQ}
        bestUcnScore={bestUcnScore}
        onSetLevel={handleSetLevel}
        onApplyPreset={handleApplyPreset}
        onBulkSet={handleBulkSet}
        onStartNight={startNight}
        onExit={onExit}
      />
    );
  }

  if (mode === 'jumpscare' || mode === 'gameover' || mode === 'victory') {
    return (
      <NightEndModal
        mode={mode}
        jumpscareBy={jumpscareAnimId}
        hourReached={hudState.snapshot.hour}
        targetScore={targetScore}
        rewardQ={rewardQ}
        onRematch={startNight}
        onBackToSetup={() => setMode('ucn_setup')}
        onExit={onExit}
      />
    );
  }

  return (
    <div
      className="quime-pixel-ui quime-pixel-shell fixed inset-0 z-50 flex flex-col overflow-hidden select-none"
      style={{
        fontFamily: QUIME_PIXEL_FONT_STACK,
        backgroundColor: QUIME_PALETTE.uiBg,
        color: QUIME_PALETTE.uiCream,
      }}
    >
      <NightTopHud
        hud={hudState.snapshot}
        targetScore={targetScore}
        puppetActive={puppetActive}
        onExit={() => setMode('ucn_setup')}
      />

      {/* Responsive World Viewport */}
      <div
        ref={viewportRef}
        className="relative flex-1 overflow-hidden"
        style={{ backgroundColor: PIZZARIA.ambientBg }}
      >
        <div
          ref={worldStageRef}
          style={{
            width: WORLD_W,
            height: WORLD_H,
            transformOrigin: '0 0',
            willChange: 'transform',
          }}
        >
          <canvas
            ref={mapCanvasRef}
            width={WORLD_W}
            height={WORLD_H}
            className="absolute inset-0 block"
            style={{ imageRendering: 'pixelated' }}
          />
          <canvas
            ref={entitiesCanvasRef}
            width={WORLD_W}
            height={WORLD_H}
            className="absolute inset-0 block"
            style={{ imageRendering: 'pixelated' }}
          />
          <canvas
            ref={lightingCanvasRef}
            width={WORLD_W}
            height={WORLD_H}
            className="absolute inset-0 block"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>

        {/* Golden PDO "IT'S ME" Pixel Flicker */}
        {hudState.snapshot.goldenAlert && !hudState.snapshot.maskOn && !hudState.snapshot.camsOpen && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
            style={{ backgroundColor: 'rgba(18, 15, 32, 0.36)' }}
          >
            <div
              className="border-2 px-4 py-1.5 text-sm sm:text-base font-black uppercase tracking-widest"
              style={{
                backgroundColor: QUIME_PALETTE.inkDeep,
                borderColor: QUIME_PALETTE.uiGold,
                color: QUIME_PALETTE.uiGold,
                boxShadow: `4px 4px 0 ${QUIME_PALETTE.inkDeep}`,
              }}
            >
              IT&apos;S ME · USE MÁSCARA (M) OU CÂMERA (C)
            </div>
          </div>
        )}

        {/* Mask Visual Overlay — Pixel Art Stepped Visor */}
        {hudState.snapshot.maskOn && (
          <svg
            viewBox="0 0 160 90"
            preserveAspectRatio="none"
            shapeRendering="crispEdges"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 w-full h-full"
          >
            <rect x="0" y="0" width="160" height="22" fill={QUIME_PALETTE.inkDeep} fillOpacity="0.92" />
            <rect x="0" y="68" width="160" height="22" fill={QUIME_PALETTE.inkDeep} fillOpacity="0.92" />
            <rect x="0" y="22" width="24" height="46" fill={QUIME_PALETTE.inkDeep} fillOpacity="0.92" />
            <rect x="136" y="22" width="24" height="46" fill={QUIME_PALETTE.inkDeep} fillOpacity="0.92" />
            <rect x="72" y="22" width="16" height="46" fill={QUIME_PALETTE.dirt[0]} fillOpacity="0.94" />
            <rect x="24" y="22" width="48" height="4" fill={QUIME_PALETTE.dirt[1]} />
            <rect x="88" y="22" width="48" height="4" fill={QUIME_PALETTE.dirt[1]} />
            <rect x="24" y="64" width="48" height="4" fill={QUIME_PALETTE.dirt[1]} />
            <rect x="88" y="64" width="48" height="4" fill={QUIME_PALETTE.dirt[1]} />
          </svg>
        )}

        {/* Mobile Night Free-Roam Touch D-Pad (< md) */}
        {!hudState.snapshot.camsOpen && (
          <div className="quime-pixel-ui md:hidden absolute bottom-2.5 left-2.5 z-20 grid grid-cols-3 gap-1 w-28 touch-none select-none">
            <div />
            <PixelButton
              size="xs"
              aria-label="Mover para cima"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                keysRef.current.up = true;
              }}
              onPointerUp={() => {
                keysRef.current.up = false;
              }}
              onPointerCancel={() => {
                keysRef.current.up = false;
              }}
              onPointerLeave={() => {
                keysRef.current.up = false;
              }}
              className="h-9 !p-0 flex items-center justify-center touch-none"
            >
              ▲
            </PixelButton>
            <div />
            <PixelButton
              size="xs"
              aria-label="Mover para esquerda"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                keysRef.current.left = true;
              }}
              onPointerUp={() => {
                keysRef.current.left = false;
              }}
              onPointerCancel={() => {
                keysRef.current.left = false;
              }}
              onPointerLeave={() => {
                keysRef.current.left = false;
              }}
              className="h-9 !p-0 flex items-center justify-center touch-none"
            >
              ◀
            </PixelButton>
            <div />
            <PixelButton
              size="xs"
              aria-label="Mover para direita"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                keysRef.current.right = true;
              }}
              onPointerUp={() => {
                keysRef.current.right = false;
              }}
              onPointerCancel={() => {
                keysRef.current.right = false;
              }}
              onPointerLeave={() => {
                keysRef.current.right = false;
              }}
              className="h-9 !p-0 flex items-center justify-center touch-none"
            >
              ▶
            </PixelButton>
            <div />
            <PixelButton
              size="xs"
              aria-label="Mover para baixo"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                keysRef.current.down = true;
              }}
              onPointerUp={() => {
                keysRef.current.down = false;
              }}
              onPointerCancel={() => {
                keysRef.current.down = false;
              }}
              onPointerLeave={() => {
                keysRef.current.down = false;
              }}
              className="h-9 !p-0 flex items-center justify-center touch-none"
            >
              ▼
            </PixelButton>
            <div />
          </div>
        )}

        {/* Camera Monitor Modal */}
        {hudState.snapshot.camsOpen && (
          <NightCameraModal
            hud={hudState.snapshot}
            camEntities={hudState.camEntities}
            onSelectCam={handleSelectCam}
            onTriggerLure={handleTriggerLure}
            onWindMusicBox={handleWindMusicBox}
            onClose={handleCloseCams}
          />
        )}
      </div>

      <NightControlsBar hud={hudState.snapshot} onAction={handleControlAction} />
    </div>
  );
}
