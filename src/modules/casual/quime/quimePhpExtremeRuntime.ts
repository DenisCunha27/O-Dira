import type { QuimeAvatarConfig } from '../../../core/types/vault';
import { QUIME_INTERIORS, type InteriorTileKind, type QuimeInteriorMap } from './quimeInteriors';
import { QUIME_TILE_SIZE } from './quimeMapData';
import { drawInteriorTile, getAnimatronicSprite, getCharacterSprite } from './quimePixelAtlas';
import {
  QUIME_PALETTE,
  QUIME_PIXEL_FONT_STACK,
  hexWithAlpha,
  pxOutlineRect,
  pxPixelCircle,
  pxShadowOval,
  setupCrispContext,
} from './quimePixelSystem';
import {
  UCN_ANIMATRONIC_MAP,
  UCN_ANIMATRONICS,
  UNREACHABLE_DIST,
  chooseNextFlowStep,
  computeBfsFlowField,
  hasTileLineOfSight,
  populateWalkableGrid,
  type UcnAiArchetype,
  type UcnAnimatronicId,
} from './quimePizzeriaUcnEngine';

export const PLAYER_WORLD_W = 24;
export const PLAYER_WORLD_H = 32;
export const ANIMATRONIC_WORLD_W = 30;
export const ANIMATRONIC_WORLD_H = 40;

const HOUR_DURATION_MS = 13_000;
const PLAYER_SPEED = 5.2;
const PLAYER_RADIUS = 0.28;
const ANIM_RADIUS = 0.20;
const LIGHT_STAMP_SIZE = 176;
const LIGHT_STAMP_HALF = LIGHT_STAMP_SIZE / 2;

const DOOR_LEFT_SEEDS: ReadonlyArray<{ col: number; row: number }> = [
  { col: 10, row: 18 },
  { col: 10, row: 19 },
];

const DOOR_RIGHT_SEEDS: ReadonlyArray<{ col: number; row: number }> = [
  { col: 23, row: 18 },
  { col: 23, row: 19 },
];

const DOOR_LEFT_INSIDE_SEEDS: ReadonlyArray<{ col: number; row: number }> = [
  { col: 12, row: 18 },
  { col: 12, row: 19 },
];

const DOOR_RIGHT_INSIDE_SEEDS: ReadonlyArray<{ col: number; row: number }> = [
  { col: 21, row: 18 },
  { col: 21, row: 19 },
];

const DOOR_OUTSIDE_SEEDS: ReadonlyArray<{ col: number; row: number }> = [
  ...DOOR_LEFT_SEEDS,
  ...DOOR_RIGHT_SEEDS,
];

const LURE_ROOM_TARGETS: Readonly<Record<string, { col: number; row: number }>> = {
  cam_stage: { col: 16, row: 5 },
  cam_dining: { col: 16, row: 10 },
  cam_kitchen: { col: 5, row: 6 },
  cam_backstage: { col: 28, row: 5 },
  cam_west: { col: 5, row: 18 },
  cam_east: { col: 28, row: 18 },
  office: { col: 16, row: 20 },
};

// ============================================================================
// STATIC MAP BAKER & PRE-BAKED RADIAL LIGHT STAMP
// ============================================================================

const tileCanvasCache = new Map<string, HTMLCanvasElement>();
let cachedLightStamp: HTMLCanvasElement | null = null;

function getWallDecorVariant(col: number, row: number): string {
  if (row !== 0) return 'interior';
  if (col % 5 === 2) return 'top_win';
  if (col % 7 === 4) return 'top_poster';
  return 'top_plain';
}

function getCachedTileCanvas(
  kind: InteriorTileKind,
  col: number,
  row: number,
  wallColor: string,
  leftDoorClosed: boolean,
  rightDoorClosed: boolean
): HTMLCanvasElement {
  let stateSuffix = '0';
  if (kind === 'wall') {
    stateSuffix = `${wallColor}:${getWallDecorVariant(col, row)}`;
  } else if (kind === 'security_door_left') {
    stateSuffix = leftDoorClosed ? 'closed' : 'open';
  } else if (kind === 'security_door_right') {
    stateSuffix = rightDoorClosed ? 'closed' : 'open';
  }

  const key = `${kind}:${stateSuffix}`;
  const existing = tileCanvasCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = QUIME_TILE_SIZE;
  canvas.height = QUIME_TILE_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    const drawX = kind === 'wall' ? col * QUIME_TILE_SIZE : 0;
    const drawY = kind === 'wall' ? row * QUIME_TILE_SIZE : QUIME_TILE_SIZE;
    ctx.save();
    ctx.translate(-drawX, -drawY);
    drawInteriorTile(ctx, kind, drawX, drawY, wallColor, 0, {
      left: leftDoorClosed,
      right: rightDoorClosed,
    });
    ctx.restore();
  }

  if (tileCanvasCache.size > 128) tileCanvasCache.clear();
  tileCanvasCache.set(key, canvas);
  return canvas;
}

export function bakeStaticPizzeriaMap(
  canvas: HTMLCanvasElement,
  map: QuimeInteriorMap,
  leftDoorClosed: boolean,
  rightDoorClosed: boolean
): void {
  const worldW = map.width * QUIME_TILE_SIZE;
  const worldH = map.height * QUIME_TILE_SIZE;
  if (canvas.width !== worldW) canvas.width = worldW;
  if (canvas.height !== worldH) canvas.height = worldH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < map.height; row++) {
    const gridRow = map.grid[row];
    const py = row * QUIME_TILE_SIZE;
    for (let col = 0; col < map.width; col++) {
      const tile = getCachedTileCanvas(
        gridRow[col],
        col,
        row,
        map.wallColor,
        leftDoorClosed,
        rightDoorClosed
      );
      ctx.drawImage(tile, col * QUIME_TILE_SIZE, py);
    }
  }
}

export function patchPizzeriaSecurityDoors(
  canvas: HTMLCanvasElement,
  map: QuimeInteriorMap,
  leftDoorClosed: boolean,
  rightDoorClosed: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < map.height; row++) {
    const gridRow = map.grid[row];
    const py = row * QUIME_TILE_SIZE;
    for (let col = 0; col < map.width; col++) {
      const kind = gridRow[col];
      if (kind !== 'security_door_left' && kind !== 'security_door_right') continue;
      const tile = getCachedTileCanvas(
        kind,
        col,
        row,
        map.wallColor,
        leftDoorClosed,
        rightDoorClosed
      );
      ctx.drawImage(tile, col * QUIME_TILE_SIZE, py);
    }
  }
}

function getLightStampCanvas(): HTMLCanvasElement {
  if (cachedLightStamp) return cachedLightStamp;

  const stamp = document.createElement('canvas');
  stamp.width = LIGHT_STAMP_SIZE;
  stamp.height = LIGHT_STAMP_SIZE;
  const ctx = stamp.getContext('2d');
  if (ctx) {
    setupCrispContext(ctx);
    // Degraus pixelados nítidos (zero gradiente borrado) no recorte de lanterna
    pxPixelCircle(ctx, LIGHT_STAMP_HALF, LIGHT_STAMP_HALF, Math.round(LIGHT_STAMP_HALF * 0.96), 'rgba(255,255,255,0.28)', 4);
    pxPixelCircle(ctx, LIGHT_STAMP_HALF, LIGHT_STAMP_HALF, Math.round(LIGHT_STAMP_HALF * 0.72), 'rgba(255,255,255,0.68)', 4);
    pxPixelCircle(ctx, LIGHT_STAMP_HALF, LIGHT_STAMP_HALF, Math.round(LIGHT_STAMP_HALF * 0.44), 'rgba(255,255,255,1)', 4);
  }

  cachedLightStamp = stamp;
  return stamp;
}

export function renderNightLightingLayer(
  ctx: CanvasRenderingContext2D,
  worldW: number,
  worldH: number,
  playerX: number,
  playerY: number,
  hallLightsOn: boolean,
  flashlightOn: boolean,
  power: number,
  flickerAlpha = 0
): void {
  setupCrispContext(ctx);
  ctx.clearRect(0, 0, worldW, worldH);

  const baseAlpha = power <= 0 ? 0.94 : hallLightsOn ? 0.48 : 0.85;
  const darknessAlpha = Math.max(0.1, Math.min(0.96, baseAlpha + flickerAlpha));

  ctx.fillStyle = hexWithAlpha(QUIME_PALETTE.night[0], darknessAlpha);
  ctx.fillRect(0, 0, worldW, worldH);

  const stamp = getLightStampCanvas();
  const px = Math.round(playerX * QUIME_TILE_SIZE);
  const py = Math.round(playerY * QUIME_TILE_SIZE);

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  if (flashlightOn && power > 0) {
    ctx.globalAlpha = 0.96;
    ctx.drawImage(stamp, px - LIGHT_STAMP_HALF, py - LIGHT_STAMP_HALF);
  } else if (power > 0) {
    ctx.globalAlpha = 0.42;
    ctx.drawImage(stamp, px - 48, py - 48, 96, 96);
  } else {
    ctx.globalAlpha = 0.24;
    ctx.drawImage(stamp, px - 28, py - 28, 56, 56);
  }
  ctx.restore();
}

// ============================================================================
// COLLISION & ROOM HELPERS
// ============================================================================

function canCircleStandAt(
  cx: number,
  cy: number,
  radius: number,
  cols: number,
  rows: number,
  walkGrid: Uint8Array
): boolean {
  const minCol = Math.floor(cx - radius);
  const maxCol = Math.floor(cx + radius);
  const minRow = Math.floor(cy - radius);
  const maxRow = Math.floor(cy + radius);
  if (minCol < 0 || minRow < 0 || maxCol >= cols || maxRow >= rows) return false;

  const rSq = radius * radius;
  for (let r = minRow; r <= maxRow; r++) {
    const rowOffset = r * cols;
    for (let c = minCol; c <= maxCol; c++) {
      if (walkGrid[rowOffset + c] !== 1) {
        const nearestX = Math.max(c, Math.min(cx, c + 1));
        const nearestY = Math.max(r, Math.min(cy, r + 1));
        const dx = cx - nearestX;
        const dy = cy - nearestY;
        if (dx * dx + dy * dy < rSq) return false;
      }
    }
  }
  return true;
}

function moveWithAxisSlide(
  pos: { x: number; y: number },
  dx: number,
  dy: number,
  radius: number,
  cols: number,
  rows: number,
  walkGrid: Uint8Array
): void {
  if (dx !== 0) {
    const nextX = pos.x + dx;
    if (canCircleStandAt(nextX, pos.y, radius, cols, rows, walkGrid)) {
      pos.x = nextX;
    }
  }
  if (dy !== 0) {
    const nextY = pos.y + dy;
    if (canCircleStandAt(pos.x, nextY, radius, cols, rows, walkGrid)) {
      pos.y = nextY;
    }
  }
}

function resolvePizzeriaCamId(x: number, y: number): string {
  if (x < 10 && y < 11) return 'cam_kitchen';
  if (x >= 24 && y < 11) return 'cam_backstage';
  if (x >= 11 && x <= 22 && y <= 5) return 'cam_stage';
  if (x >= 10 && x <= 23 && y >= 6 && y <= 13) return 'cam_dining';
  if (x >= 11 && x <= 22 && y >= 15) return 'office';
  if (x < 11 && y >= 14) return 'cam_west';
  if (x >= 23 && y >= 14) return 'cam_east';
  return 'cam_dining';
}

function updateFacingFromDelta(
  dx: number,
  dy: number,
  fallback: 'up' | 'down' | 'left' | 'right'
): 'up' | 'down' | 'left' | 'right' {
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return fallback;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx < 0 ? 'left' : 'right';
  }
  return dy < 0 ? 'up' : 'down';
}

function ejectFromClosedSecurityDoors(
  pos: { x: number; y: number },
  leftDoorClosed: boolean,
  rightDoorClosed: boolean
): void {
  const row = Math.floor(pos.y);
  if (row !== 18 && row !== 19) return;
  if (leftDoorClosed && pos.x > 10.7 && pos.x < 12.3) {
    pos.x = pos.x < 11.5 ? 10.6 : 12.4;
  }
  if (rightDoorClosed && pos.x > 21.7 && pos.x < 23.3) {
    pos.x = pos.x < 22.5 ? 21.6 : 23.4;
  }
}

// ============================================================================
// NIGHT RUNTIME CONTROLLER (60FPS ZERO-ALLOCATION SIMULATION)
// ============================================================================

export type NightFacing = 'up' | 'down' | 'left' | 'right';
export type NightStatus = 'running' | 'jumpscare' | 'victory';

export interface NightMoveInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface PhpExtremeNightConfig {
  levels?: Partial<Record<UcnAnimatronicId, number>>;
  map?: QuimeInteriorMap;
  securityLevel?: number;
  menteAfiadaActive?: boolean;
  nervosDeAcoActive?: boolean;
}

export interface PlayerNightState {
  x: number;
  y: number;
  facing: NightFacing;
  moving: boolean;
  walkFrame: 0 | 1 | 2 | 3;
}

export interface AnimatronicRuntimeEntity {
  id: UcnAnimatronicId;
  name: string;
  archetype: UcnAiArchetype;
  color: string;
  level: number;
  baseSpeed: number;
  spawnX: number;
  spawnY: number;
  x: number;
  y: number;
  facing: NightFacing;
  walkStep: 0 | 1;
  walkAnimTimer: number;
  visible: boolean;
  graceTimer: number;
  blockedTimer: number;
  invaderCooldown: number;
  invaderActiveTimer: number;
  invaderCounterTimer: number;
  stuckCheckTimer: number;
  stuckRecoveryTimer: number;
  lastCheckX: number;
  lastCheckY: number;
  currentCamId: string;
  phaseTimer: number;
  chargeState: number;
  stalledByCam: boolean;
  sprinting: boolean;
  kitchenRattling: boolean;
}

export interface PhpExtremeHudSnapshot {
  status: NightStatus;
  jumpscareBy: UcnAnimatronicId | null;
  hour: number;
  power: number;
  temperature: number;
  noiseLevel: number;
  musicBox: number;
  leftDoorClosed: boolean;
  rightDoorClosed: boolean;
  ventClosed: boolean;
  hallLightsOn: boolean;
  flashlightOn: boolean;
  maskOn: boolean;
  camsOpen: boolean;
  activeCam: string;
  fanOn: boolean;
  acOn: boolean;
  silentVentOn: boolean;
  generatorOn: boolean;
  lureCamId: string | null;
  blackoutApplied: boolean;
  camRadarCounts: Record<string, number>;
  activeAnimatronicCount: number;
  ventAlert: boolean;
  foxySprintAlert: boolean;
  kitchenRattleAlert: boolean;
  toreadorAlert: boolean;
  camJammed: boolean;
  goldenAlert: boolean;
}

interface SortEntry {
  kind: 'player' | 'anim';
  entityIndex: number;
  sortY: number;
}

export class PhpExtremeNightController {
  readonly map: QuimeInteriorMap;
  readonly cols: number;
  readonly rows: number;
  readonly walkGrid: Uint8Array;
  readonly playerFlow: Int16Array;
  readonly doorOutsideFlow: Int16Array;
  readonly leftDoorFlow: Int16Array;
  readonly rightDoorFlow: Int16Array;
  readonly lureFlow: Int16Array;
  readonly bfsQueue: Int16Array;

  readonly player: PlayerNightState = {
    x: 16.5,
    y: 20.5,
    facing: 'up',
    moving: false,
    walkFrame: 0,
  };

  readonly entities: AnimatronicRuntimeEntity[] = [];

  leftDoorClosed = false;
  rightDoorClosed = false;
  ventClosed = false;
  hallLightsOn = false;
  flashlightOn = true;
  maskOn = false;
  camsOpen = false;
  activeCam = 'cam_stage';
  fanOn = true;
  acOn = false;
  silentVentOn = false;
  generatorOn = false;

  power = 100;
  temperature = 22;
  noiseLevel = 1;
  musicBox = 100;
  hour = 0;
  elapsedMs = 0;
  lureCamId: string | null = null;
  lureUntilMs = 0;
  blackoutApplied = false;
  flickerAlpha = 0;
  camJamTimer = 0;
  toreadorTimer = 0;
  status: NightStatus = 'running';
  jumpscareBy: UcnAnimatronicId | null = null;

  private readonly securityLevel: number;
  private readonly menteAfiadaActive: boolean;
  private readonly nervosDeAcoActive: boolean;
  private readonly hasPuppetActive: boolean;
  private walkAnimAccum = 0;
  private lastFlowPlayerCol = -1;
  private lastFlowPlayerRow = -1;
  private lastFlowLeftDoor = false;
  private lastFlowRightDoor = false;
  private lastLureCamId: string | null = null;
  private spawnSeedCounter = 0;
  private readonly sortBuffer: SortEntry[] = [];

  constructor(config: PhpExtremeNightConfig = {}) {
    this.map = config.map ?? QUIME_INTERIORS.fnaf1;
    this.cols = this.map.width;
    this.rows = this.map.height;
    this.securityLevel = Math.max(0, config.securityLevel ?? 0);
    this.menteAfiadaActive = Boolean(config.menteAfiadaActive);
    this.nervosDeAcoActive = Boolean(config.nervosDeAcoActive);

    const gridLen = this.cols * this.rows;
    this.walkGrid = new Uint8Array(gridLen);
    this.playerFlow = new Int16Array(gridLen);
    this.doorOutsideFlow = new Int16Array(gridLen);
    this.leftDoorFlow = new Int16Array(gridLen);
    this.rightDoorFlow = new Int16Array(gridLen);
    this.lureFlow = new Int16Array(gridLen);
    this.bfsQueue = new Int16Array(gridLen);

    const inputLevels = config.levels ?? {};
    let hasAnyActive = false;
    for (const def of UCN_ANIMATRONICS) {
      if ((inputLevels[def.id] ?? 0) > 0) {
        hasAnyActive = true;
        break;
      }
    }

    const effectiveLevels: Partial<Record<UcnAnimatronicId, number>> = hasAnyActive
      ? inputLevels
      : { freddy_php: 5, bonnie_sql: 5 };

    let idx = 0;
    for (const def of UCN_ANIMATRONICS) {
      const lv = Math.max(0, Math.min(20, Math.round(effectiveLevels[def.id] ?? 0)));
      if (lv <= 0) continue;

      const isInvader =
        def.archetype === 'mask_invader' || def.archetype === 'flashlight_invader';
      const spawnX = def.spawnX + 0.5;
      const spawnY = def.spawnY + 0.5;

      this.entities.push({
        id: def.id,
        name: def.name,
        archetype: def.archetype,
        color: def.color,
        level: lv,
        baseSpeed: def.baseSpeed,
        spawnX,
        spawnY,
        x: spawnX,
        y: spawnY,
        facing: 'down',
        walkStep: 0,
        walkAnimTimer: 0,
        visible: !isInvader,
        graceTimer: isInvader ? 0 : 1.5 + idx * 0.35,
        blockedTimer: 0,
        invaderCooldown:
          def.archetype === 'mask_invader'
            ? Math.max(4, 16 - lv * 0.4)
            : def.archetype === 'flashlight_invader'
              ? Math.max(4, 15 - lv * 0.35)
              : 0,
        invaderActiveTimer: 0,
        invaderCounterTimer: 0,
        stuckCheckTimer: 0,
        stuckRecoveryTimer: 0,
        lastCheckX: spawnX,
        lastCheckY: spawnY,
        currentCamId: def.spawnCamId,
        phaseTimer: 0,
        chargeState: 0,
        stalledByCam: false,
        sprinting: false,
        kitchenRattling: false,
      });
      idx++;
    }

    this.hasPuppetActive = this.entities.some((e) => e.id === 'puppet_async');

    // Pre-allocate sort buffer slots (player + all active entities)
    for (let i = 0; i < this.entities.length + 1; i++) {
      this.sortBuffer.push({ kind: 'player', entityIndex: -1, sortY: 0 });
    }

    this.refreshFlowFieldsIfNeeded(true);
  }

  toggleLeftDoor(): boolean {
    if (this.power <= 0) return false;
    this.leftDoorClosed = !this.leftDoorClosed;
    this.refreshFlowFieldsIfNeeded(false);
    if (this.leftDoorClosed) {
      ejectFromClosedSecurityDoors(this.player, this.leftDoorClosed, this.rightDoorClosed);
      for (const e of this.entities) {
        if (e.visible) ejectFromClosedSecurityDoors(e, this.leftDoorClosed, this.rightDoorClosed);
      }
    }
    return this.leftDoorClosed;
  }

  toggleRightDoor(): boolean {
    if (this.power <= 0) return false;
    this.rightDoorClosed = !this.rightDoorClosed;
    this.refreshFlowFieldsIfNeeded(false);
    if (this.rightDoorClosed) {
      ejectFromClosedSecurityDoors(this.player, this.leftDoorClosed, this.rightDoorClosed);
      for (const e of this.entities) {
        if (e.visible) ejectFromClosedSecurityDoors(e, this.leftDoorClosed, this.rightDoorClosed);
      }
    }
    return this.rightDoorClosed;
  }

  toggleVent(): boolean {
    if (this.power <= 0) return false;
    this.ventClosed = !this.ventClosed;
    return this.ventClosed;
  }

  toggleHallLights(): boolean {
    if (this.power <= 0) return false;
    this.hallLightsOn = !this.hallLightsOn;
    return this.hallLightsOn;
  }

  toggleFlashlight(): boolean {
    if (this.power <= 0) return false;
    this.flashlightOn = !this.flashlightOn;
    return this.flashlightOn;
  }

  toggleMask(): boolean {
    this.setMask(!this.maskOn);
    return this.maskOn;
  }

  setMask(on: boolean): void {
    this.maskOn = on;
    if (on) this.camsOpen = false;
  }

  toggleCams(): boolean {
    if (this.power <= 0) return false;
    this.setCamsOpen(!this.camsOpen);
    return this.camsOpen;
  }

  setCamsOpen(open: boolean): void {
    if (open && this.power <= 0) return;
    this.camsOpen = open;
    if (open) this.maskOn = false;
  }

  selectCam(camId: string): void {
    this.activeCam = camId;
  }

  toggleFan(): boolean {
    if (this.power <= 0) return false;
    this.fanOn = !this.fanOn;
    if (this.fanOn) this.silentVentOn = false;
    return this.fanOn;
  }

  toggleAc(): boolean {
    if (this.power <= 0) return false;
    this.acOn = !this.acOn;
    if (this.acOn) {
      this.silentVentOn = false;
      this.generatorOn = false;
    }
    return this.acOn;
  }

  toggleSilentVent(): boolean {
    if (this.power <= 0) return false;
    this.silentVentOn = !this.silentVentOn;
    if (this.silentVentOn) {
      this.fanOn = false;
      this.acOn = false;
      this.generatorOn = false;
    }
    return this.silentVentOn;
  }

  toggleGenerator(): boolean {
    if (this.power <= 0) return false;
    this.generatorOn = !this.generatorOn;
    if (this.generatorOn) {
      this.acOn = false;
      this.silentVentOn = false;
    }
    return this.generatorOn;
  }

  windMusicBox(dtSec = 0.25): void {
    if (this.status !== 'running' || this.power <= 0) return;
    this.musicBox = Math.min(100, this.musicBox + 34 * Math.max(0.05, dtSec));
  }

  triggerAudioLure(camId: string, nowMs: number): void {
    if (this.status !== 'running' || this.power <= 0) return;
    this.lureCamId = camId;
    this.lureUntilMs = nowMs + 8_000;
    this.lastLureCamId = null;
    this.refreshLureFlowIfNeeded();
  }

  step(dtSec: number, nowMs: number, input: NightMoveInput): void {
    if (this.status !== 'running') return;

    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    this.elapsedMs += dt * 1000;
    this.hour = Math.min(6, Math.floor(this.elapsedMs / HOUR_DURATION_MS));

    if (this.elapsedMs >= HOUR_DURATION_MS * 6) {
      this.hour = 6;
      this.status = 'victory';
      return;
    }

    if (this.lureCamId !== null && nowMs >= this.lureUntilMs) {
      this.lureCamId = null;
      this.lastLureCamId = null;
    }

    this.stepOfficeSystems(dt);
    this.stepPlayer(dt, input);
    this.refreshFlowFieldsIfNeeded(false);
    this.refreshLureFlowIfNeeded();
    this.stepAnimatronics(dt, nowMs);
  }

  renderEntitiesLayer(
    ctx: CanvasRenderingContext2D,
    nowMs: number,
    playerAvatar: QuimeAvatarConfig
  ): void {
    const worldW = this.cols * QUIME_TILE_SIZE;
    const worldH = this.rows * QUIME_TILE_SIZE;
    ctx.clearRect(0, 0, worldW, worldH);
    ctx.imageSmoothingEnabled = false;

    let sortCount = 0;
    const playerEntry = this.sortBuffer[sortCount++];
    playerEntry.kind = 'player';
    playerEntry.entityIndex = -1;
    playerEntry.sortY = this.player.y;

    for (let i = 0; i < this.entities.length; i++) {
      const entity = this.entities[i];
      if (!entity.visible) continue;
      const entry = this.sortBuffer[sortCount++];
      entry.kind = 'anim';
      entry.entityIndex = i;
      entry.sortY = entity.y;
    }

    // Zero-allocation insertion sort by Y foot anchor
    for (let i = 1; i < sortCount; i++) {
      const keyKind = this.sortBuffer[i].kind;
      const keyIndex = this.sortBuffer[i].entityIndex;
      const keyY = this.sortBuffer[i].sortY;
      let j = i - 1;
      while (j >= 0 && this.sortBuffer[j].sortY > keyY) {
        this.sortBuffer[j + 1].kind = this.sortBuffer[j].kind;
        this.sortBuffer[j + 1].entityIndex = this.sortBuffer[j].entityIndex;
        this.sortBuffer[j + 1].sortY = this.sortBuffer[j].sortY;
        j--;
      }
      this.sortBuffer[j + 1].kind = keyKind;
      this.sortBuffer[j + 1].entityIndex = keyIndex;
      this.sortBuffer[j + 1].sortY = keyY;
    }

    const idleBreath = !this.player.moving && Math.floor(nowMs / 650) % 2 === 1;

    for (let i = 0; i < sortCount; i++) {
      const item = this.sortBuffer[i];
      if (item.kind === 'player') {
        const px = Math.round(this.player.x * QUIME_TILE_SIZE);
        const py = Math.round(this.player.y * QUIME_TILE_SIZE);
        pxShadowOval(ctx, px, py + 2, 8, 3, QUIME_PALETTE.inkShadowStrong, 1);
        const sprite = getCharacterSprite(
          playerAvatar,
          this.player.facing,
          this.player.walkFrame,
          this.player.moving,
          false,
          false,
          idleBreath
        );
        ctx.drawImage(
          sprite,
          Math.round(px - PLAYER_WORLD_W / 2),
          Math.round(py - 28),
          PLAYER_WORLD_W,
          PLAYER_WORLD_H
        );
        continue;
      }

      const entity = this.entities[item.entityIndex];
      const ex = Math.round(entity.x * QUIME_TILE_SIZE);
      const ey = Math.round(entity.y * QUIME_TILE_SIZE);
      pxShadowOval(ctx, ex, ey + 2, 10, 4, QUIME_PALETTE.inkShadowStrong, 1);
      const animSprite = getAnimatronicSprite(entity.id, entity.walkStep, true);
      const drawX = Math.round(ex - ANIMATRONIC_WORLD_W / 2);
      const drawY = Math.round(ey - 35);

      // UCN Aura Cues: Scrap Rust (thermal glow) & DJ Docker (noise pulses)
      if (entity.id === 'scrap_rust' && this.temperature > 30) {
        pxPixelCircle(ctx, ex, ey - 14, 17, hexWithAlpha(QUIME_PALETTE.fire[2], 0.34), 2);
      } else if (entity.id === 'music_docker' && this.noiseLevel >= 3) {
        pxPixelCircle(ctx, ex, ey - 14, 17, hexWithAlpha(QUIME_PALETTE.uiSky, 0.32), 2);
      }

      ctx.drawImage(animSprite, drawX, drawY, ANIMATRONIC_WORLD_W, ANIMATRONIC_WORLD_H);

      // Status tags for individual UCN cues
      if (
        (entity.archetype === 'mask_invader' || entity.archetype === 'flashlight_invader') &&
        entity.invaderActiveTimer > 0
      ) {
        pxOutlineRect(
          ctx,
          drawX - 5,
          drawY - 12,
          ANIMATRONIC_WORLD_W + 10,
          10,
          QUIME_PALETTE.uiRose,
          QUIME_PALETTE.inkDeep,
          QUIME_PALETTE.neon[4],
          1
        );
        ctx.fillStyle = QUIME_PALETTE.uiCream;
        ctx.font = `bold 6px ${QUIME_PIXEL_FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText(
          entity.archetype === 'mask_invader' ? "IT'S ME!" : 'LANTERNA!',
          Math.round(drawX + ANIMATRONIC_WORLD_W / 2),
          Math.round(drawY - 5)
        );
      } else if (entity.sprinting) {
        pxOutlineRect(
          ctx,
          drawX - 4,
          drawY - 12,
          ANIMATRONIC_WORLD_W + 8,
          10,
          QUIME_PALETTE.fire[1],
          QUIME_PALETTE.inkDeep,
          QUIME_PALETTE.uiGold,
          1
        );
        ctx.fillStyle = QUIME_PALETTE.uiCream;
        ctx.font = `bold 6px ${QUIME_PIXEL_FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText('SPRINT!', Math.round(drawX + ANIMATRONIC_WORLD_W / 2), Math.round(drawY - 5));
      } else if (entity.stalledByCam) {
        pxOutlineRect(
          ctx,
          drawX - 4,
          drawY - 12,
          ANIMATRONIC_WORLD_W + 8,
          10,
          QUIME_PALETTE.water[0],
          QUIME_PALETTE.inkDeep,
          QUIME_PALETTE.uiSky,
          1
        );
        ctx.fillStyle = QUIME_PALETTE.uiCream;
        ctx.font = `bold 6px ${QUIME_PIXEL_FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.fillText('TRAVADO', Math.round(drawX + ANIMATRONIC_WORLD_W / 2), Math.round(drawY - 5));
      }
    }
  }

  getHudSnapshot(): PhpExtremeHudSnapshot {
    const camRadarCounts: Record<string, number> = {
      cam_stage: 0,
      cam_dining: 0,
      cam_kitchen: 0,
      cam_backstage: 0,
      cam_west: 0,
      cam_east: 0,
      office: 0,
    };

    let ventAlert = false;
    let foxySprintAlert = false;
    let kitchenRattleAlert = false;
    let goldenAlert = false;

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.visible) continue;
      camRadarCounts[e.currentCamId] = (camRadarCounts[e.currentCamId] ?? 0) + 1;
      if ((e.archetype === 'vent_crawler' || e.archetype === 'vent_lure') && e.y >= 12.2) {
        ventAlert = true;
      }
      if (e.sprinting) foxySprintAlert = true;
      if (e.kitchenRattling) kitchenRattleAlert = true;
      if (e.archetype === 'mask_invader' && e.invaderActiveTimer > 0) goldenAlert = true;
    }

    return {
      status: this.status,
      jumpscareBy: this.jumpscareBy,
      hour: this.hour,
      power: Math.round(this.power),
      temperature: Math.round(this.temperature),
      noiseLevel: Math.round(this.noiseLevel),
      musicBox: Math.round(this.musicBox),
      leftDoorClosed: this.leftDoorClosed,
      rightDoorClosed: this.rightDoorClosed,
      ventClosed: this.ventClosed,
      hallLightsOn: this.hallLightsOn,
      flashlightOn: this.flashlightOn,
      maskOn: this.maskOn,
      camsOpen: this.camsOpen,
      activeCam: this.activeCam,
      fanOn: this.fanOn,
      acOn: this.acOn,
      silentVentOn: this.silentVentOn,
      generatorOn: this.generatorOn,
      lureCamId: this.lureCamId,
      blackoutApplied: this.blackoutApplied,
      camRadarCounts,
      activeAnimatronicCount: this.entities.length,
      ventAlert,
      foxySprintAlert,
      kitchenRattleAlert,
      toreadorAlert: this.blackoutApplied && this.toreadorTimer > 0,
      camJammed: this.camJamTimer > 0,
      goldenAlert,
    };
  }

  private stepOfficeSystems(dt: number): void {
    this.flickerAlpha = Math.max(0, this.flickerAlpha - dt * 0.7);
    this.camJamTimer = Math.max(0, this.camJamTimer - dt);

    if (this.power > 0) {
      let positiveDrain = 0.22;
      if (this.leftDoorClosed) positiveDrain += 0.72;
      if (this.rightDoorClosed) positiveDrain += 0.72;
      if (this.ventClosed) positiveDrain += 0.42;
      if (this.hallLightsOn) positiveDrain += 0.42;
      if (this.flashlightOn) positiveDrain += 0.28;
      if (this.camsOpen) positiveDrain += 0.36;
      if (this.fanOn) positiveDrain += 0.2;
      if (this.acOn) positiveDrain += 0.52;
      if (this.silentVentOn) positiveDrain += 0.32;

      const secFactor = 1 - Math.min(0.36, this.securityLevel * 0.12);
      const netDrain = positiveDrain * secFactor - (this.generatorOn ? 1.15 : 0);
      this.power = Math.max(0, Math.min(100, this.power - netDrain * dt));
    }

    // Strict ONE-SHOT blackout guard + Freddy Toreador March countdown
    if (this.power <= 0 && !this.blackoutApplied) {
      this.blackoutApplied = true;
      this.toreadorTimer = 4.2;
      this.leftDoorClosed = false;
      this.rightDoorClosed = false;
      this.ventClosed = false;
      this.hallLightsOn = false;
      this.flashlightOn = false;
      this.camsOpen = false;
      this.fanOn = false;
      this.acOn = false;
      this.silentVentOn = false;
      this.generatorOn = false;
      this.refreshFlowFieldsIfNeeded(true);
    }

    if (this.blackoutApplied && this.toreadorTimer > 0) {
      this.toreadorTimer = Math.max(0, this.toreadorTimer - dt);
      if (Math.floor(this.toreadorTimer * 5) % 2 === 0) {
        this.flickerAlpha = Math.max(this.flickerAlpha, 0.22);
      }
    }

    // Temperature [18, 44]
    let tempDelta = 0.42;
    if (this.generatorOn) tempDelta += 0.75;
    if (this.leftDoorClosed) tempDelta += 0.22;
    if (this.rightDoorClosed) tempDelta += 0.22;
    if (this.fanOn) tempDelta -= 0.58;
    if (this.acOn) tempDelta -= 1.28;
    if (this.silentVentOn) tempDelta -= 0.26;
    this.temperature = Math.max(18, Math.min(44, this.temperature + tempDelta * dt));

    // Noise [1, 5]
    let noise = 1;
    if (this.fanOn) noise += 1.0;
    if (this.generatorOn) noise += 1.3;
    if (this.acOn) noise += 0.8;
    if (this.leftDoorClosed) noise += 0.45;
    if (this.rightDoorClosed) noise += 0.45;
    if (this.camsOpen) noise += 0.35;
    if (this.entities.some((e) => e.kitchenRattling)) noise += 0.85;
    if (this.silentVentOn) noise -= 0.85;
    if (this.maskOn) noise -= 0.25;
    this.noiseLevel = Math.max(1, Math.min(5, noise));

    // Music Box only decays when puppet_async is active
    if (this.hasPuppetActive) {
      const puppet = this.entities.find((e) => e.id === 'puppet_async');
      const lv = puppet ? puppet.level : 1;
      const buffFactor = this.nervosDeAcoActive ? 0.78 : 1;
      const decayRate = (2.8 + lv * 0.32) * buffFactor;
      this.musicBox = Math.max(0, this.musicBox - decayRate * dt);
    }
  }

  private stepPlayer(dt: number, input: NightMoveInput): void {
    if (this.camsOpen) {
      this.player.moving = false;
      return;
    }

    let ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let iy = (input.down ? 1 : 0) - (input.up ? 1 : 0);

    if (ix === 0 && iy === 0) {
      this.player.moving = false;
      return;
    }

    if (ix !== 0 && iy !== 0) {
      ix *= Math.SQRT1_2;
      iy *= Math.SQRT1_2;
    }

    this.player.moving = true;
    this.player.facing = updateFacingFromDelta(ix, iy, this.player.facing);

    this.walkAnimAccum += dt;
    if (this.walkAnimAccum >= 0.14) {
      this.walkAnimAccum = 0;
      this.player.walkFrame = ((this.player.walkFrame + 1) % 4) as 0 | 1 | 2 | 3;
    }

    const stepDist = PLAYER_SPEED * dt;
    moveWithAxisSlide(
      this.player,
      ix * stepDist,
      iy * stepDist,
      PLAYER_RADIUS,
      this.cols,
      this.rows,
      this.walkGrid
    );
  }

  private refreshFlowFieldsIfNeeded(force: boolean): void {
    const pCol = Math.max(0, Math.min(this.cols - 1, Math.floor(this.player.x)));
    const pRow = Math.max(0, Math.min(this.rows - 1, Math.floor(this.player.y)));

    if (
      !force &&
      pCol === this.lastFlowPlayerCol &&
      pRow === this.lastFlowPlayerRow &&
      this.leftDoorClosed === this.lastFlowLeftDoor &&
      this.rightDoorClosed === this.lastFlowRightDoor
    ) {
      return;
    }

    this.lastFlowPlayerCol = pCol;
    this.lastFlowPlayerRow = pRow;
    this.lastFlowLeftDoor = this.leftDoorClosed;
    this.lastFlowRightDoor = this.rightDoorClosed;

    populateWalkableGrid(this.map, this.leftDoorClosed, this.rightDoorClosed, this.walkGrid);
    computeBfsFlowField(
      this.cols,
      this.rows,
      this.walkGrid,
      [{ col: pCol, row: pRow }],
      this.playerFlow,
      this.bfsQueue
    );
    computeBfsFlowField(
      this.cols,
      this.rows,
      this.walkGrid,
      DOOR_OUTSIDE_SEEDS,
      this.doorOutsideFlow,
      this.bfsQueue
    );
    computeBfsFlowField(
      this.cols,
      this.rows,
      this.walkGrid,
      this.leftDoorClosed ? DOOR_LEFT_SEEDS : DOOR_LEFT_INSIDE_SEEDS,
      this.leftDoorFlow,
      this.bfsQueue
    );
    computeBfsFlowField(
      this.cols,
      this.rows,
      this.walkGrid,
      this.rightDoorClosed ? DOOR_RIGHT_SEEDS : DOOR_RIGHT_INSIDE_SEEDS,
      this.rightDoorFlow,
      this.bfsQueue
    );

    if (this.lureCamId !== null) {
      this.lastLureCamId = null;
    }
  }

  private refreshLureFlowIfNeeded(): void {
    if (this.lureCamId === null || this.lureCamId === this.lastLureCamId) return;
    this.lastLureCamId = this.lureCamId;
    const target = LURE_ROOM_TARGETS[this.lureCamId] ?? { col: 16, row: 10 };
    computeBfsFlowField(
      this.cols,
      this.rows,
      this.walkGrid,
      [target],
      this.lureFlow,
      this.bfsQueue
    );
  }

  private pickInvaderSpawnNearPlayer(desiredRadius: number): { x: number; y: number } {
    const pCol = Math.floor(this.player.x);
    const pRow = Math.floor(this.player.y);
    const offsets: ReadonlyArray<readonly [number, number]> = [
      [-2, -1],
      [2, -1],
      [-2, 1],
      [2, 1],
      [0, -2],
      [0, 2],
      [-3, 0],
      [3, 0],
    ];

    const startIdx = this.spawnSeedCounter++ % offsets.length;
    let bestCol = pCol;
    let bestRow = pRow;
    let bestScore = Infinity;

    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy] = offsets[(startIdx + i) % offsets.length];
      const scale = desiredRadius > 2.6 ? 1.35 : 1;
      const c = Math.round(pCol + ox * scale);
      const r = Math.round(pRow + oy * scale);
      if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) continue;
      if (this.walkGrid[r * this.cols + c] !== 1) continue;
      const d = Math.hypot(c + 0.5 - this.player.x, r + 0.5 - this.player.y);
      const score = Math.abs(d - desiredRadius);
      if (score < bestScore) {
        bestScore = score;
        bestCol = c;
        bestRow = r;
      }
    }

    return { x: bestCol + 0.5, y: bestRow + 0.5 };
  }

  private stepAnimatronics(dt: number, nowMs: number): void {
    const buffSlow = this.menteAfiadaActive ? 0.85 : 1;

    for (let i = 0; i < this.entities.length; i++) {
      const entity = this.entities[i];
      if (this.status !== 'running') return;

      entity.stalledByCam = false;
      entity.sprinting = false;
      entity.kitchenRattling = false;

      if (entity.archetype === 'mask_invader') {
        this.stepMaskInvader(entity, dt);
        continue;
      }

      if (entity.archetype === 'flashlight_invader') {
        this.stepFlashlightInvader(entity, dt);
        continue;
      }

      if (entity.archetype === 'music_box') {
        entity.currentCamId = resolvePizzeriaCamId(entity.x, entity.y);
        if (this.musicBox > 0) continue;
        // Puppet Livre ignora portas! Vai direto pelo playerFlow em alta velocidade
        this.stepChaserMovement(entity, dt, 4.8 * buffSlow, false, this.playerFlow);
        continue;
      }

      if (entity.graceTimer > 0) {
        entity.graceTimer = Math.max(0, entity.graceTimer - dt);
        continue;
      }

      entity.currentCamId = resolvePizzeriaCamId(entity.x, entity.y);
      const watchedOnCam = this.camsOpen && this.activeCam === entity.currentCamId;

      // Vent counterplay (Mangle React & Spring TS)
      if (
        (entity.archetype === 'vent_crawler' || entity.archetype === 'vent_lure') &&
        entity.y >= 13.5 &&
        this.ventClosed &&
        this.power > 0
      ) {
        entity.blockedTimer += dt;
        if (entity.blockedTimer >= 1.1) {
          this.repelToSpawn(entity);
        }
        continue;
      }

      // Closed security door counterplay
      const curCol = Math.floor(entity.x);
      const curRow = Math.floor(entity.y);
      const blockedAtLeftDoor =
        curCol === 10 && (curRow === 18 || curRow === 19) && this.leftDoorClosed;
      const blockedAtRightDoor =
        curCol === 23 && (curRow === 18 || curRow === 19) && this.rightDoorClosed;

      if (blockedAtLeftDoor || blockedAtRightDoor) {
        // Foxy Git bate com força na porta esquerda fechada (-3% energia) e recua imediatamente!
        if (entity.id === 'foxy_git' && blockedAtLeftDoor) {
          this.power = Math.max(0, this.power - 3);
          this.flickerAlpha = 0.35;
          entity.chargeState = 0;
          entity.phaseTimer = 0;
          this.repelToSpawn(entity);
          continue;
        }
        entity.blockedTimer += dt;
        if (entity.blockedTimer >= 1.45) {
          this.repelToSpawn(entity);
        }
        continue;
      }
      entity.blockedTimer = Math.max(0, entity.blockedTimer - dt);

      const levelFactor = 0.52 + (entity.level / 20) * 0.68;
      let archMult = 1;

      // 1. Freddy PHP: congela totalmente quando vigiado na câmera; avança no escuro; Toreador no blackout
      if (entity.id === 'freddy_php') {
        if (this.blackoutApplied && this.toreadorTimer > 0) {
          archMult = 0;
        } else if (watchedOnCam) {
          entity.stalledByCam = true;
          archMult = 0;
        } else if (!this.hallLightsOn) {
          archMult = 1.25;
        }
      }
      // 2. Bonnie SQL: passos em rajadas, trava câmera oeste brevemente ao ser observado, desacelera com Luz (L)
      else if (entity.id === 'bonnie_sql') {
        entity.phaseTimer += dt;
        const burst = entity.phaseTimer % 2.2 < 1.35 ? 1.28 : 0.45;
        archMult = burst;
        if (watchedOnCam && entity.currentCamId === 'cam_west') {
          this.camJamTimer = Math.max(this.camJamTimer, 1.3);
        }
        if (this.hallLightsOn && curCol <= 11 && curRow >= 15) {
          archMult *= 0.45;
        }
      }
      // 3. Chica CSS: faz barulho de panelas na Cozinha (+Ruído) antes de marchar pela direita
      else if (entity.id === 'chica_css') {
        entity.phaseTimer += dt;
        const cycle = entity.phaseTimer % 12;
        if (entity.currentCamId === 'cam_kitchen' && cycle < 4.5 && !this.silentVentOn && !watchedOnCam) {
          entity.kitchenRattling = true;
          archMult = 0.25;
        } else {
          archMult = 1.05;
        }
      }
      // 4. Foxy Git: acumula carga fora das câmeras -> SPRINT pelo Corredor Oeste!
      else if (entity.id === 'foxy_git') {
        if (entity.chargeState < 1) {
          if (watchedOnCam && entity.currentCamId === 'cam_backstage') {
            entity.phaseTimer = Math.max(0, entity.phaseTimer - dt * 18);
            entity.stalledByCam = true;
          } else {
            entity.phaseTimer += dt * (8 + entity.level * 0.75);
          }
          if (entity.phaseTimer >= 100) {
            entity.chargeState = 1;
          }
          archMult = 0;
        } else {
          entity.sprinting = true;
          archMult = 2.35;
        }
      }
      // 5. Scrap Rust: quase dormente < 27°C; dispara em chamas > 30°C
      else if (entity.archetype === 'thermal_stalker') {
        if (this.temperature < 27) {
          archMult = 0.32;
        } else if (this.temperature > 30) {
          archMult = 1.15 + Math.min(1.65, (this.temperature - 30) * 0.18);
        } else {
          archMult = 0.75;
        }
      }
      // 6. DJ Docker: calmo com Ruído <= 2.5; furioso quando Ruído >= 3
      else if (entity.archetype === 'noise_stalker') {
        if (this.noiseLevel < 2.5) {
          archMult = 0.32;
        } else {
          archMult = 1.1 + (this.noiseLevel - 2) * 0.42;
        }
      }
      // 7. Endo JWT: congela sólido na câmera ativa; acelera se ignorado > 9s
      else if (entity.archetype === 'camera_shy') {
        if (watchedOnCam) {
          entity.stalledByCam = true;
          entity.phaseTimer = 0;
          archMult = 0;
        } else {
          entity.phaseTimer += dt;
          archMult = entity.phaseTimer > 9 ? 1.35 : 0.95;
        }
      }

      const lureActive = this.lureCamId !== null && nowMs < this.lureUntilMs;
      const useLure =
        lureActive &&
        (entity.archetype === 'vent_lure' || entity.archetype === 'camera_shy');
      if (useLure && entity.archetype === 'vent_lure') {
        archMult *= 1.35;
      }

      // Roteamento dedicado por corredor (Direito vs Esquerdo) fora do escritório
      const insideOffice = entity.x >= 11.8 && entity.x <= 21.2 && entity.y >= 16;
      let preferredFlow = this.playerFlow;
      if (!insideOffice) {
        if (entity.archetype === 'corridor_left' || entity.archetype === 'sprinter_left') {
          preferredFlow = this.leftDoorFlow;
        } else if (entity.archetype === 'corridor_right') {
          preferredFlow = this.rightDoorFlow;
        }
      }

      const speed = entity.baseSpeed * levelFactor * archMult * buffSlow;
      this.stepChaserMovement(entity, dt, speed, useLure, preferredFlow);
    }
  }

  private stepMaskInvader(entity: AnimatronicRuntimeEntity, dt: number): void {
    if (!entity.visible) {
      entity.invaderCooldown -= dt;
      if (entity.invaderCooldown <= 0) {
        const spot = this.pickInvaderSpawnNearPlayer(2.2);
        entity.x = spot.x;
        entity.y = spot.y;
        entity.visible = true;
        entity.invaderActiveTimer = 0;
        entity.invaderCounterTimer = 0;
        entity.currentCamId = resolvePizzeriaCamId(entity.x, entity.y);
        this.flickerAlpha = 0.34;
      }
      return;
    }

    // Golden PDO: Máscara (M) ou abrir Câmeras (C) bane a aparição (fiel ao UCN!)
    if (this.maskOn || this.camsOpen) {
      entity.invaderCounterTimer += dt;
      if (entity.invaderCounterTimer >= 0.65) {
        entity.visible = false;
        entity.invaderActiveTimer = 0;
        entity.invaderCounterTimer = 0;
        entity.invaderCooldown = Math.max(5, 16 - entity.level * 0.4);
      }
      return;
    }

    entity.invaderCounterTimer = Math.max(0, entity.invaderCounterTimer - dt * 0.5);
    entity.invaderActiveTimer += dt;
    const limit = Math.max(1.2, 2.5 - entity.level * 0.05);
    if (entity.invaderActiveTimer >= limit) {
      this.triggerJumpscare(entity.id);
    }
  }

  private stepFlashlightInvader(entity: AnimatronicRuntimeEntity, dt: number): void {
    if (!entity.visible) {
      entity.invaderCooldown -= dt;
      if (entity.invaderCooldown <= 0) {
        const spot = this.pickInvaderSpawnNearPlayer(3.2);
        entity.x = spot.x;
        entity.y = spot.y;
        entity.visible = true;
        entity.invaderActiveTimer = 0;
        entity.invaderCounterTimer = 0;
        entity.lastCheckX = spot.x;
        entity.lastCheckY = spot.y;
        entity.currentCamId = resolvePizzeriaCamId(entity.x, entity.y);
      }
      return;
    }

    this.power = Math.max(0, this.power - 0.9 * dt);
    entity.invaderActiveTimer += dt;

    if (this.flashlightOn && this.power > 0) {
      entity.invaderCounterTimer += dt;
      if (entity.invaderCounterTimer >= 0.65) {
        entity.visible = false;
        entity.invaderActiveTimer = 0;
        entity.invaderCounterTimer = 0;
        entity.invaderCooldown = Math.max(5, 15 - entity.level * 0.35);
      }
      return;
    }

    entity.invaderCounterTimer = Math.max(0, entity.invaderCounterTimer - dt * 0.4);
    const creepSpeed = 1.65 + entity.level * 0.06;
    this.stepChaserMovement(entity, dt, creepSpeed, false, this.playerFlow);
  }

  private stepChaserMovement(
    entity: AnimatronicRuntimeEntity,
    dt: number,
    speed: number,
    useLure: boolean,
    preferredFlow: Int16Array = this.playerFlow
  ): void {
    if (speed <= 0.001) return;

    const curCol = Math.max(0, Math.min(this.cols - 1, Math.floor(entity.x)));
    const curRow = Math.max(0, Math.min(this.rows - 1, Math.floor(entity.y)));
    const curIdx = curRow * this.cols + curCol;
    const tileCenterX = curCol + 0.5;
    const tileCenterY = curRow + 0.5;

    const flow = useLure
      ? this.lureFlow
      : preferredFlow[curIdx] < UNREACHABLE_DIST
        ? preferredFlow
        : this.playerFlow[curIdx] < UNREACHABLE_DIST
          ? this.playerFlow
          : this.doorOutsideFlow;

    const distToPlayer = Math.hypot(this.player.x - entity.x, this.player.y - entity.y);
    const hasDirectLos = hasTileLineOfSight(
      entity.x,
      entity.y,
      this.player.x,
      this.player.y,
      this.cols,
      this.rows,
      this.walkGrid
    );

    if (!useLure && distToPlayer < 0.58 && hasDirectLos) {
      this.triggerJumpscare(entity.id);
      return;
    }

    let targetX = tileCenterX;
    let targetY = tileCenterY;

    if (entity.stuckRecoveryTimer > 0) {
      entity.stuckRecoveryTimer = Math.max(0, entity.stuckRecoveryTimer - dt);
      targetX = tileCenterX;
      targetY = tileCenterY;
    } else if (!useLure && distToPlayer < 1.8 && hasDirectLos) {
      targetX = this.player.x;
      targetY = this.player.y;
    } else {
      const nextStep = chooseNextFlowStep(
        curCol,
        curRow,
        this.cols,
        this.rows,
        this.walkGrid,
        flow
      );
      if (nextStep.reachable) {
        targetX = nextStep.nextCol + 0.5;
        targetY = nextStep.nextRow + 0.5;
      }
    }

    let dirX = targetX - entity.x;
    let dirY = targetY - entity.y;
    const dirLen = Math.hypot(dirX, dirY);
    if (dirLen > 1e-4) {
      dirX /= dirLen;
      dirY /= dirLen;
    } else {
      dirX = 0;
      dirY = 0;
    }

    // Alinha suavemente ao centro da célula de destino (targetY/targetX) para atravessar portas de 1 tile sem enganchar
    if (Math.abs(dirX) >= Math.abs(dirY)) {
      dirY += (targetY - entity.y) * 1.4;
    } else {
      dirX += (targetX - entity.x) * 1.4;
    }

    const normLen = Math.hypot(dirX, dirY);
    if (normLen > 1e-4) {
      dirX /= normLen;
      dirY /= normLen;
    }

    const moveDist = speed * dt;
    moveWithAxisSlide(
      entity,
      dirX * moveDist,
      dirY * moveDist,
      ANIM_RADIUS,
      this.cols,
      this.rows,
      this.walkGrid
    );

    entity.facing = updateFacingFromDelta(dirX, dirY, entity.facing);
    entity.currentCamId = resolvePizzeriaCamId(entity.x, entity.y);

    entity.walkAnimTimer += dt;
    if (entity.walkAnimTimer >= 0.18) {
      entity.walkAnimTimer = 0;
      entity.walkStep = entity.walkStep === 0 ? 1 : 0;
    }

    // Stuck watchdog
    entity.stuckCheckTimer += dt;
    if (entity.stuckCheckTimer >= 0.45) {
      const moved = Math.hypot(entity.x - entity.lastCheckX, entity.y - entity.lastCheckY);
      entity.lastCheckX = entity.x;
      entity.lastCheckY = entity.y;
      entity.stuckCheckTimer = 0;
      if (speed > 0.2 && moved < 0.05) {
        entity.stuckRecoveryTimer = 0.22;
      }
    }

    // Post-move contact check
    if (
      !useLure &&
      Math.hypot(this.player.x - entity.x, this.player.y - entity.y) < 0.58 &&
      hasTileLineOfSight(
        entity.x,
        entity.y,
        this.player.x,
        this.player.y,
        this.cols,
        this.rows,
        this.walkGrid
      )
    ) {
      this.triggerJumpscare(entity.id);
    }
  }

  private repelToSpawn(entity: AnimatronicRuntimeEntity): void {
    const def = UCN_ANIMATRONIC_MAP.get(entity.id);
    entity.x = def ? def.spawnX + 0.5 : entity.spawnX;
    entity.y = def ? def.spawnY + 0.5 : entity.spawnY;
    entity.blockedTimer = 0;
    entity.stuckCheckTimer = 0;
    entity.stuckRecoveryTimer = 0;
    entity.lastCheckX = entity.x;
    entity.lastCheckY = entity.y;
    entity.currentCamId = def?.spawnCamId ?? 'cam_stage';
  }

  private triggerJumpscare(by: UcnAnimatronicId): void {
    if (this.status !== 'running') return;
    this.status = 'jumpscare';
    this.jumpscareBy = by;
  }
}
