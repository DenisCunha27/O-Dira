import {
  composeCharacterWalkSheet,
  getCachedWalkSheet,
} from './characterComposer';
import { FNAF_PIZZERIA_CUSTOM_PROPS } from './data/fnafPizzeriaMap';
import { PIZZERIA_FOREST_CUSTOM_PROPS } from './data/pizzeriaForestMap';
import {
  FNAF_ANIMATRONIC_ORDER,
  FNAF_ANIMATRONICS,
  FNAF_MAP_IDS,
  FNAF_ROOMS,
} from './fnaf/fnafData';
import {
  drawAnimatronicWorldSprite,
  drawDoorwayThreatSilhouette,
  drawFnafCustomProp,
  renderAnimatronicJumpscare,
  renderCctvPixelFilter,
} from './fnaf/fnafSprites';
import type {
  FnafCustomPropKind,
  FnafPlayerLocalGear,
  FnafShiftState,
} from './fnaf/fnafTypes';
import { getRotatedTintedTileCanvas, getTintedAsset, normalizeHue, normalizeRotation } from './hueCache';
import {
  buildStaticColliderRects,
  findNearestWalkableTile,
  hasGroundAtTile,
  isPortalTargetValid,
  isTileWalkable,
  resolveArrivalTile,
} from './mapIntegrity';
import {
  getCharacterFrameRect,
  getGridTileRect,
  MzAssetBank,
} from './mzAssets';
import { isQuimeJukeboxPlaying } from './pixelAudio';
import { PixelWeatherSystem } from './weatherSystem';
import {
  PROXIMITY_CHAT_RADIUS_PX,
  type ActiveDialogueState,
  type CharacterLayerRecipe,
  type CollisionRect,
  type DialogueLine,
  type Direction,
  type InteractionPrompt,
  type LiteraryCharacterSummary,
  type LocalPlayerPose,
  type MapLightObject,
  type MapNpcSpawn,
  type MapPortal,
  type MapPropInstance,
  type MinigameId,
  type MzCharacterRef,
  type NpcEmoteKind,
  type QuimeEditorState,
  type QuimeHudState,
  type QuimeMapData,
  type RemotePlayerSnapshot,
  type TimeOfDay,
  type WeatherKind,
  type ZoomLevel,
} from './types';

export type DraggableEntityKind = 'prop' | 'light' | 'npc' | 'portal';

export interface EditorDragUpdate {
  kind: DraggableEntityKind;
  id: string;
  x: number;
  y: number;
  phase: 'start' | 'move' | 'end';
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  radius: number;
}

interface RuntimeNpc {
  spawn: MapNpcSpawn;
  x: number;
  y: number;
  direction: Direction;
  walkTimer: number;
  moving: boolean;
  pauseTimer: number;
  targetX: number;
  targetY: number;
  emote: NpcEmoteKind | null;
  emoteTimer: number;
}

interface DrawableItem {
  sortY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

interface RuntimeRemotePlayer {
  uid: string;
  displayName: string;
  renderX: number;
  renderY: number;
  targetX: number;
  targetY: number;
  direction: Direction;
  isMoving: boolean;
  isSitting: boolean;
  walkTimer: number;
  character: MzCharacterRef;
  seenBubbleId: string;
  activeBubbleText: string;
  bubbleTimer: number;
  activeEmote: NpcEmoteKind | null;
  emoteTimer: number;
}

export interface FnafEngineBridgeState {
  shift: FnafShiftState | null;
  gear: FnafPlayerLocalGear;
  gentleMode: boolean;
  maskedRemoteUids?: ReadonlyArray<string>;
}

export interface QuimeEngineOptions {
  canvas: HTMLCanvasElement;
  map: QuimeMapData;
  playerCharacterPath: string;
  playerCharacterIndex: number;
  initialZoom: ZoomLevel;
  initialTimeOfDay: TimeOfDay;
  initialWeather?: WeatherKind;
  onHudUpdate?: (hud: QuimeHudState) => void;
  onOpenDialogue?: (dialogue: ActiveDialogueState) => void;
  onOpenMinigame?: (minigameId: MinigameId, label: string, stationId: string) => void;
  onOpenWardrobe?: () => void;
  onRestBed?: () => void;
  onToggleJukebox?: () => void;
  onClaimLot?: (lotIndex: number) => void;
  onFnafInteract?: (targetId: string) => void;
  onPortalEnter?: (portal: MapPortal) => void;
  shouldRequestAiDialogue?: () => boolean;
  onRequestGemmaLine?: (
    npc: MapNpcSpawn,
    linked: LiteraryCharacterSummary | undefined,
    mapName: string,
    timeOfDay: TimeOfDay,
    weather: WeatherKind
  ) => Promise<string | null>;
  onEditorCellAction?: (tx: number, ty: number, phase: 'down' | 'move', exactX: number, exactY: number) => void;
  onEditorSelect?: (sel: { propId: string | null; lightId: string | null }) => void;
  onEditorDrag?: (drag: EditorDragUpdate) => void;
  onEditorRotateProp?: (propId: string, rotation: number) => void;
  onLocalPoseChange?: (pose: LocalPlayerPose) => void;
}

const PLAYER_SPEED_PX_PER_SEC = 168;
const NPC_SPEED_PX_PER_SEC = 38;
const FOOT_HITBOX_W = 22;
const FOOT_HITBOX_H = 12;
const WALK_CYCLE: ReadonlyArray<0 | 1 | 2> = [1, 0, 1, 2];

function normalizeLines(raw: Array<string | DialogueLine> | undefined): DialogueLine[] {
  if (!raw) return [];
  return raw.map((item) => (typeof item === 'string' ? { text: item } : item));
}

function directionFromDelta(dx: number, dy: number): Direction {
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy < 0 ? 'up' : 'down';
  }
  return dx < 0 ? 'left' : 'right';
}

export class QuimeEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly assets = new MzAssetBank();
  private playerPath: string;
  private playerIndex: number;
  private playerHue = 0;
  private playerSaturation = 100;
  private playerRecipe?: CharacterLayerRecipe;
  private readonly onHudUpdate?: (hud: QuimeHudState) => void;
  private readonly onOpenDialogue?: (dialogue: ActiveDialogueState) => void;
  private readonly onOpenMinigame?: (minigameId: MinigameId, label: string, stationId: string) => void;
  private readonly onOpenWardrobe?: () => void;
  private readonly onRestBed?: () => void;
  private readonly onToggleJukebox?: () => void;
  private readonly onClaimLot?: (lotIndex: number) => void;
  private readonly onFnafInteract?: (targetId: string) => void;
  private readonly onPortalEnter?: (portal: MapPortal) => void;
  private readonly shouldRequestAiDialogue?: () => boolean;
  private readonly onRequestGemmaLine?: QuimeEngineOptions['onRequestGemmaLine'];
  private readonly onEditorCellAction?: QuimeEngineOptions['onEditorCellAction'];
  private readonly onEditorSelect?: QuimeEngineOptions['onEditorSelect'];
  private readonly onEditorDrag?: QuimeEngineOptions['onEditorDrag'];
  private readonly onEditorRotateProp?: QuimeEngineOptions['onEditorRotateProp'];
  private readonly onLocalPoseChange?: QuimeEngineOptions['onLocalPoseChange'];
  private readonly weatherSystem = new PixelWeatherSystem();
  private readonly remotePlayers = new Map<string, RuntimeRemotePlayer>();
  private isSeated = false;
  private localBubbleText = '';
  private localBubbleTimer = 0;
  private localEmote: NpcEmoteKind | null = null;
  private localEmoteTimer = 0;
  private lastEmittedPoseKey = '';

  private map: QuimeMapData;
  private staticColliders: CollisionRect[] = [];
  private runtimeNpcs: RuntimeNpc[] = [];
  private fireflies: Firefly[] = [];
  private characterLinks: Record<string, LiteraryCharacterSummary | undefined> = {};
  private allMapsRef: Record<string, QuimeMapData> = {};
  private editorState: QuimeEditorState | null = null;
  private hoverTile: { tx: number; ty: number } | null = null;
  private activeDrag: {
    kind: DraggableEntityKind;
    id: string;
    grabOffsetX: number;
    grabOffsetY: number;
  } | null = null;
  /** Anti-loop: impede reativar o portal de chegada até o jogador sair dele. */
  private blockedPortalIds = new Set<string>();

  private zoom: ZoomLevel;
  private timeOfDay: TimeOfDay;
  private showDebugHitboxes = false;
  private paused = false;
  private activeDialogueNpcId: string | null = null;
  private ready = false;
  private disposed = false;
  private portalCooldown = 0;
  private lastPromptKey = '';
  private npcTalkRotation = new Map<string, number>();

  private rafId: number | null = null;
  private lastTs = 0;
  private hudAccum = 0;
  private frameCount = 0;
  private fps = 60;

  private playerX: number;
  private playerY: number;
  private playerDir: Direction;
  private walkTimer = 0;
  private isMoving = false;

  private virtualX = 0;
  private virtualY = 0;

  private camX = 0;
  private camY = 0;
  private camInitialized = false;

  private viewW = 800;
  private viewH = 500;
  private dpr = 1;

  private readonly keys = new Set<string>();
  private currentPrompt: InteractionPrompt | null = null;
  private autoWalkPath: Array<{ x: number; y: number }> = [];
  private autoWalkStuckTimer = 0;
  private clickMarker: { x: number; y: number; timer: number } | null = null;
  private pendingClickTarget:
    | { kind: 'npc'; id: string }
    | { kind: 'interactable'; id: string }
    | null = null;
  private fnafBridge: FnafEngineBridgeState = {
    shift: null,
    gear: { cctvOpen: false, terminalOpen: false, maskOn: false, selectedCam: 'show_stage' },
    gentleMode: false,
    maskedRemoteUids: [],
  };
  private wasShiftActiveOnMap = false;
  private mouseNormX = 0;
  private mouseNormY = 0;
  private lookPanX = 0;
  private lookPanY = 0;
  private doorShakeSec = 0;
  private prevDoorSnapshot = '';

  constructor(options: QuimeEngineOptions) {
    this.canvas = options.canvas;
    const context = this.canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Não foi possível inicializar o contexto 2D do Canvas.');
    }
    this.ctx = context;
    this.map = options.map;
    this.playerPath = options.playerCharacterPath;
    this.playerIndex = options.playerCharacterIndex;
    this.zoom = options.initialZoom;
    this.timeOfDay = options.initialTimeOfDay;
    this.onHudUpdate = options.onHudUpdate;
    this.onOpenDialogue = options.onOpenDialogue;
    this.onOpenMinigame = options.onOpenMinigame;
    this.onOpenWardrobe = options.onOpenWardrobe;
    this.onRestBed = options.onRestBed;
    this.onToggleJukebox = options.onToggleJukebox;
    this.onClaimLot = options.onClaimLot;
    this.onFnafInteract = options.onFnafInteract;
    this.onPortalEnter = options.onPortalEnter;
    this.shouldRequestAiDialogue = options.shouldRequestAiDialogue;
    this.onRequestGemmaLine = options.onRequestGemmaLine;
    this.onEditorCellAction = options.onEditorCellAction;
    this.onEditorSelect = options.onEditorSelect;
    this.onEditorDrag = options.onEditorDrag;
    this.onEditorRotateProp = options.onEditorRotateProp;
    this.onLocalPoseChange = options.onLocalPoseChange;
    this.weatherSystem.configureWorld(this.map.width * this.map.tileSize, this.map.height * this.map.tileSize);
    this.weatherSystem.setWeather(options.initialWeather ?? this.map.weather ?? 'clear');

    this.playerX = (this.map.playerSpawn.tx + 0.5) * this.map.tileSize;
    this.playerY = (this.map.playerSpawn.ty + 0.5) * this.map.tileSize;
    this.playerDir = this.map.playerSpawn.direction;

    this.staticColliders = this.buildStaticColliders();
    this.runtimeNpcs = this.buildRuntimeNpcs();
    this.fireflies = this.createFireflies(26);
  }

  private buildStaticColliders(): CollisionRect[] {
    return buildStaticColliderRects(this.map);
  }

  /**
   * Teleporte de segurança (Unstuck via BFS) para jogador e NPCs.
   * Só desloca quem estiver fora do mapa, sem chão ou dentro de colisão.
   */
  ensureSafePositions(): void {
    const t = this.map.tileSize;
    const footRect = this.getFootRect(this.playerX, this.playerY);
    if (this.intersectsWorld(footRect)) {
      const safe = findNearestWalkableTile(
        this.map,
        this.playerX / t,
        this.playerY / t
      );
      this.playerX = (safe.tx + 0.5) * t;
      this.playerY = (safe.ty + 0.5) * t;
    }

    for (const npc of this.runtimeNpcs) {
      const npcRect: CollisionRect = {
        x: npc.x - 10,
        y: npc.y - 8,
        w: 20,
        h: 12,
      };
      if (this.intersectsStaticOrVoid(npcRect)) {
        const safe = findNearestWalkableTile(this.map, npc.x / t, npc.y / t);
        npc.x = (safe.tx + 0.5) * t;
        npc.y = (safe.ty + 0.5) * t;
        npc.moving = false;
      }
    }
  }

  private buildRuntimeNpcs(): RuntimeNpc[] {
    return this.map.npcs.map((spawn, idx) => ({
      spawn,
      x: spawn.x,
      y: spawn.y,
      direction: spawn.direction,
      walkTimer: 0,
      moving: false,
      pauseTimer: 1.4 + idx * 0.9,
      targetX: spawn.x,
      targetY: spawn.y,
      emote: null,
      emoteTimer: 0,
    }));
  }

  private createFireflies(count: number): Firefly[] {
    const worldW = this.map.width * this.map.tileSize;
    const worldH = this.map.height * this.map.tileSize;
    const list: Firefly[] = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: (((i * 197) % 1000) / 1000) * worldW,
        y: (((i * 353 + 89) % 1000) / 1000) * worldH,
        vx: (i % 2 === 0 ? 1 : -1) * (8 + (i % 5) * 3),
        vy: Math.sin(i * 1.7) * 8,
        phase: i * 0.9,
        radius: 1.5 + (i % 3) * 0.5,
      });
    }
    return list;
  }

  private async preloadMapAssets(map: QuimeMapData): Promise<void> {
    const tasks: Array<Promise<unknown>> = [
      ...map.tilesets.map((spec) => this.assets.loadTileset(spec)),
      this.assets.loadCharacter(this.playerPath),
      ...(this.playerRecipe?.enabled ? [composeCharacterWalkSheet(this.playerRecipe)] : []),
      ...map.npcs.map((npc) =>
        npc.character.recipe?.enabled
          ? composeCharacterWalkSheet(npc.character.recipe)
          : this.assets.loadCharacter(npc.character.path, npc.character.isSingle)
      ),
    ];
    await Promise.all(tasks);
  }

  async start(): Promise<void> {
    await this.preloadMapAssets(this.map);
    if (this.disposed) return;

    this.ready = true;
    this.ensureSafePositions();
    this.centerCameraInstant();
    this.lastTs = performance.now();
    this.emitLocalPose();
    this.emitHud();
    this.rafId = requestAnimationFrame(this.loop);
  }

  async switchMap(
    nextMap: QuimeMapData,
    spawnTx: number,
    spawnTy: number,
    spawnDir: Direction,
    fromPortal = false
  ): Promise<void> {
    this.ready = false;
    this.keys.clear();
    this.autoWalkPath = [];
    this.pendingClickTarget = null;
    this.clickMarker = null;
    this.virtualX = 0;
    this.virtualY = 0;
    this.currentPrompt = null;
    this.lastPromptKey = '';
    this.activeDialogueNpcId = null;

    await this.preloadMapAssets(nextMap);
    if (this.disposed) return;

    this.map = nextMap;
    this.isSeated = false;
    this.remotePlayers.clear();
    this.weatherSystem.configureWorld(nextMap.width * nextMap.tileSize, nextMap.height * nextMap.tileSize);
    this.staticColliders = this.buildStaticColliders();
    this.runtimeNpcs = this.buildRuntimeNpcs();
    this.fireflies = this.createFireflies(26);

    const safeTile = fromPortal
      ? resolveArrivalTile(nextMap, spawnTx, spawnTy, spawnDir)
      : findNearestWalkableTile(nextMap, spawnTx, spawnTy);

    this.playerX = (safeTile.tx + 0.5) * nextMap.tileSize;
    this.playerY = (safeTile.ty + 0.5) * nextMap.tileSize;
    this.playerDir = spawnDir;
    this.ensureSafePositions();

    // Anti-loop: bloqueia qualquer portal sob o ponto de chegada até o jogador sair dele
    this.blockedPortalIds.clear();
    const pRect = this.getFootRect(this.playerX, this.playerY);
    const t = nextMap.tileSize;
    for (const p of nextMap.portals ?? []) {
      if (this.rectsOverlap(pRect, { x: p.tx * t, y: p.ty * t, w: p.tw * t, h: p.th * t })) {
        this.blockedPortalIds.add(p.id);
      }
    }

    this.portalCooldown = 0.5;
    this.centerCameraInstant();
    this.ready = true;
    this.emitLocalPose();
    this.emitHud();
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.keys.clear();
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.viewW = w;
    this.viewH = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.ctx.imageSmoothingEnabled = false;
  }

  setZoom(zoom: ZoomLevel): void {
    this.zoom = zoom;
    this.emitHud();
  }

  setTimeOfDay(timeOfDay: TimeOfDay): void {
    this.timeOfDay = timeOfDay;
    this.emitHud();
  }

  setWeather(weather: WeatherKind): void {
    this.weatherSystem.setWeather(weather);
    this.emitHud();
  }

  setShowDebugHitboxes(show: boolean): void {
    this.showDebugHitboxes = show;
    this.emitHud();
  }

  setCharacterLinks(links: Record<string, LiteraryCharacterSummary | undefined>): void {
    this.characterLinks = links;
  }

  setAllMaps(maps: Record<string, QuimeMapData>): void {
    this.allMapsRef = maps;
  }

  setEditorState(editor: QuimeEditorState | null): void {
    const wasEditing = Boolean(this.editorState?.active);
    this.editorState = editor;
    if (editor?.active) {
      this.isMoving = false;
    } else if (wasEditing && this.ready) {
      // Unstuck automático ao sair do Modo Editar e voltar para o Modo Jogar
      this.ensureSafePositions();
    }
  }

  async setPlayerAppearance(
    path: string,
    index: number,
    hue = 0,
    saturation = 100,
    recipe?: CharacterLayerRecipe
  ): Promise<void> {
    this.playerPath = path;
    this.playerIndex = index;
    this.playerHue = hue;
    this.playerSaturation = saturation;
    this.playerRecipe = recipe;
    if (recipe?.enabled) {
      await composeCharacterWalkSheet(recipe);
    } else {
      await this.assets.loadCharacter(path);
    }
  }

  async replaceCurrentMapData(nextMap: QuimeMapData): Promise<void> {
    await this.preloadMapAssets(nextMap);
    if (this.disposed) return;
    this.map = nextMap;
    this.isSeated = false;
    this.remotePlayers.clear();
    this.weatherSystem.configureWorld(nextMap.width * nextMap.tileSize, nextMap.height * nextMap.tileSize);
    this.staticColliders = this.buildStaticColliders();
    this.runtimeNpcs = this.buildRuntimeNpcs();
    if (!this.editorState?.active) {
      this.ensureSafePositions();
    }
    this.emitHud();
  }

  private getOfficeBoundsTiles(): { x1: number; y1: number; x2: number; y2: number } {
    const leftDoor = this.map.propsYSort.find((p) => p.id === 'fnaf-steel-door-left');
    const rightDoor = this.map.propsYSort.find((p) => p.id === 'fnaf-steel-door-right');
    const x1 = leftDoor ? Math.round(leftDoor.x) + 1 : 14;
    const x2 = rightDoor ? Math.round(rightDoor.x) : 22;
    return {
      x1: Math.min(x1, x2 - 4),
      y1: 20,
      x2: Math.max(x2, x1 + 4),
      y2: 26,
    };
  }

  private getEffectiveZoom(): number {
    if (this.editorState?.active) {
      return this.zoom;
    }
    const t = this.map.tileSize;
    if (this.isFnafCctvActive()) {
      // Câmera CCTV bem próxima: enquadra no máx ~4.3 x 3.1 tiles (não pega nem a sala inteira!)
      const maxCamW = 4.35 * t;
      const maxCamH = 3.15 * t;
      return Math.max(3.0, this.viewW / maxCamW, this.viewH / maxCamH);
    }
    if (this.isFnafShiftActiveOnCurrentMap() || this.map.id === FNAF_MAP_IDS.pizzeria) {
      // Câmera claustrofóbica FNaF dentro da Pizzaria (já aplicada ao entrar): enquadra ~4.65 x 3.35 tiles
      const maxOfficeW = 4.65 * t;
      const maxOfficeH = 3.35 * t;
      return Math.max(2.8, this.viewW / maxOfficeW, this.viewH / maxOfficeH);
    }
    return this.zoom;
  }

  private computeTurretPanOffsetPx(spanTiles: number): number {
    if (spanTiles <= 0) return 0;
    // Movimento mecânico lento de torre de câmera FNaF com pausa nas duas extremidades
    const cycleSec = 11.0;
    const phase = ((performance.now() / 1000) % cycleSec) / cycleSec; // 0..1
    let wave = 0;
    if (phase < 0.38) {
      wave = -1 + (phase / 0.38) * 2;
    } else if (phase < 0.5) {
      wave = 1;
    } else if (phase < 0.88) {
      wave = 1 - ((phase - 0.5) / 0.38) * 2;
    } else {
      wave = -1;
    }
    return wave * spanTiles * this.map.tileSize * 0.5;
  }

  handlePlayPointerMove(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
    this.mouseNormX = Math.max(-1, Math.min(1, nx));
    this.mouseNormY = Math.max(-1, Math.min(1, ny));
  }

  private isFnafShiftActiveOnCurrentMap(): boolean {
    const sh = this.fnafBridge.shift;
    return Boolean(
      !this.editorState?.active &&
        this.map.id === FNAF_MAP_IDS.pizzeria &&
        sh &&
        (sh.status === 'running' || sh.status === 'blackout' || sh.status === 'jumpscare')
    );
  }

  private isFnafCctvActive(): boolean {
    const sh = this.fnafBridge.shift;
    return Boolean(
      !this.editorState?.active &&
        this.map.id === FNAF_MAP_IDS.pizzeria &&
        sh &&
        sh.status === 'running' &&
        this.fnafBridge.gear.cctvOpen
    );
  }

  setFnafBridgeState(next: FnafEngineBridgeState): void {
    const prevWasCctv = this.isFnafCctvActive();
    this.fnafBridge = next;
    const activeNow = this.isFnafShiftActiveOnCurrentMap();

    // Vibração mecânica curta ao bater portas de aço, selar duto ou impacto do Foxy
    if (next.shift) {
      const snap = `${next.shift.leftDoorClosed ? 1 : 0}|${next.shift.rightDoorClosed ? 1 : 0}|${next.shift.ventSealed ? 1 : 0}`;
      if (this.prevDoorSnapshot && snap !== this.prevDoorSnapshot && activeNow) {
        this.doorShakeSec = 0.16;
      }
      this.prevDoorSnapshot = snap;
    } else {
      this.prevDoorSnapshot = '';
    }

    // Ao iniciar o Turno Noturno, garante que o guarda esteja fisicamente dentro do Escritório de Segurança
    if (activeNow && !this.wasShiftActiveOnMap) {
      const t = this.map.tileSize;
      const ob = this.getOfficeBoundsTiles();
      const inOfficeNow =
        this.playerX >= (ob.x1 + 0.2) * t &&
        this.playerX <= (ob.x2 - 0.2) * t &&
        this.playerY >= (ob.y1 + 0.3) * t &&
        this.playerY <= (ob.y2 - 0.3) * t;
      if (!inOfficeNow) {
        this.playerX = ((ob.x1 + ob.x2) * 0.5) * t;
        this.playerY = (ob.y2 - 2.4) * t;
        this.playerDir = 'up';
      }
      this.lookPanX = 0;
      this.lookPanY = 0;
      this.autoWalkPath = [];
      this.pendingClickTarget = null;
      this.isSeated = false;
      this.centerCameraInstant();
      this.emitLocalPose();
    }
    this.wasShiftActiveOnMap = activeNow;

    if (prevWasCctv !== this.isFnafCctvActive()) {
      this.centerCameraInstant();
    }
  }

  teleportPlayerToTile(tx: number, ty: number, dir: Direction = 'up'): void {
    const safe = findNearestWalkableTile(this.map, tx, ty);
    this.playerX = (safe.tx + 0.5) * this.map.tileSize;
    this.playerY = (safe.ty + 0.5) * this.map.tileSize;
    this.playerDir = dir;
    this.autoWalkPath = [];
    this.pendingClickTarget = null;
    this.centerCameraInstant();
    this.emitLocalPose();
  }

  screenToWorld(clientX: number, clientY: number): { wx: number; wy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const z = this.getEffectiveZoom();
    return {
      wx: (clientX - rect.left) / z + Math.round(this.camX),
      wy: (clientY - rect.top) / z + Math.round(this.camY),
    };
  }

  screenToTile(clientX: number, clientY: number): { tx: number; ty: number } | null {
    const { wx, wy } = this.screenToWorld(clientX, clientY);
    const tx = Math.floor(wx / this.map.tileSize);
    const ty = Math.floor(wy / this.map.tileSize);
    if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return null;
    return { tx, ty };
  }

  panByScreenDelta(dxPx: number, dyPx: number): void {
    this.camX -= dxPx / this.zoom;
    this.camY -= dyPx / this.zoom;
  }

  handlePointerHover(clientX: number, clientY: number): void {
    this.hoverTile = this.screenToTile(clientX, clientY);
  }

  private hitTestDraggable(
    wx: number,
    wy: number
  ): { kind: DraggableEntityKind; id: string; ox: number; oy: number } | null {
    const t = this.map.tileSize;
    const layer = this.editorState?.layer;
    const isSelectTool = this.editorState?.tool === 'select';

    // 1. Lights
    if (isSelectTool || layer === 'lights') {
      for (const l of this.map.lights ?? []) {
        const lx = l.x * t;
        const ly = l.y * t;
        if (Math.hypot(wx - lx, wy - ly) <= 18) {
          return { kind: 'light', id: l.id, ox: wx - lx, oy: wy - ly };
        }
      }
    }

    // 2. Portals
    if (isSelectTool || layer === 'portals') {
      for (const p of this.map.portals ?? []) {
        const px = p.tx * t;
        const py = p.ty * t;
        if (wx >= px && wx <= px + p.tw * t && wy >= py && wy <= py + p.th * t) {
          return { kind: 'portal', id: p.id, ox: wx - px, oy: wy - py };
        }
      }
    }

    // 3. NPCs
    if (isSelectTool) {
      for (const npc of this.map.npcs) {
        if (wx >= npc.x - 20 && wx <= npc.x + 20 && wy >= npc.y - 44 && wy <= npc.y + 6) {
          return { kind: 'npc', id: npc.id, ox: wx - npc.x, oy: wy - npc.y };
        }
      }
    }

    // 4. Props (from topmost/frontmost to backmost)
    if (isSelectTool || layer === 'propsYSort') {
      const sorted = [...this.map.propsYSort].sort(
        (a, b) =>
          b.y * t + (b.sortYOffset ?? b.th * t) - (a.y * t + (a.sortYOffset ?? a.th * t))
      );
      for (const prop of sorted) {
        const px = prop.x * t;
        const py = prop.y * t;
        if (wx >= px && wx <= px + prop.tw * t && wy >= py && wy <= py + prop.th * t) {
          return { kind: 'prop', id: prop.id, ox: wx - px, oy: wy - py };
        }
      }
    }

    return null;
  }

  handleEditorPointerDown(clientX: number, clientY: number, shiftKey: boolean): void {
    if (!this.editorState?.active) return;
    const { wx, wy } = this.screenToWorld(clientX, clientY);
    const t = this.map.tileSize;
    this.hoverTile = this.screenToTile(clientX, clientY);

    if (!this.editorState.placingNpcId) {
      const allowDrag =
        this.editorState.tool === 'select' ||
        (this.editorState.tool === 'brush' &&
          (this.editorState.layer === 'lights' || this.editorState.layer === 'portals'));
      const hit = allowDrag ? this.hitTestDraggable(wx, wy) : null;

      if (hit) {
        this.activeDrag = {
          kind: hit.kind,
          id: hit.id,
          grabOffsetX: hit.ox,
          grabOffsetY: hit.oy,
        };
        this.onEditorSelect?.({
          propId: hit.kind === 'prop' ? hit.id : null,
          lightId: hit.kind === 'light' ? hit.id : null,
        });
        const rawX = wx - hit.ox;
        const rawY = wy - hit.oy;
        const coordX =
          hit.kind === 'npc'
            ? shiftKey
              ? Math.round(rawX)
              : Math.round(rawX / t - 0.5) * t + t * 0.5
            : shiftKey
              ? Math.round(rawX) / t
              : Math.round(rawX / t);
        const coordY =
          hit.kind === 'npc'
            ? shiftKey
              ? Math.round(rawY)
              : Math.round(rawY / t - 0.85) * t + t * 0.85
            : shiftKey
              ? Math.round(rawY) / t
              : Math.round(rawY / t);
        this.onEditorDrag?.({ kind: hit.kind, id: hit.id, x: coordX, y: coordY, phase: 'start' });
        return;
      }

      if (this.editorState.tool === 'select') {
        // Check if user clicked any prop even while on another layer
        const anyHit = this.hitTestDraggable(wx, wy);
        this.onEditorSelect?.({
          propId: anyHit?.kind === 'prop' ? anyHit.id : null,
          lightId: anyHit?.kind === 'light' ? anyHit.id : null,
        });
        return;
      }
    }

    if (this.hoverTile && this.onEditorCellAction) {
      const exactX = shiftKey ? Math.round(wx) / t : this.hoverTile.tx;
      const exactY = shiftKey ? Math.round(wy) / t : this.hoverTile.ty;
      this.onEditorCellAction(this.hoverTile.tx, this.hoverTile.ty, 'down', exactX, exactY);
    }
  }

  handleEditorPointerMove(clientX: number, clientY: number, isDown: boolean, shiftKey: boolean): void {
    if (!this.editorState?.active) return;
    const { wx, wy } = this.screenToWorld(clientX, clientY);
    const t = this.map.tileSize;
    this.hoverTile = this.screenToTile(clientX, clientY);

    if (isDown && this.activeDrag) {
      const rawX = wx - this.activeDrag.grabOffsetX;
      const rawY = wy - this.activeDrag.grabOffsetY;
      const coordX =
        this.activeDrag.kind === 'npc'
          ? shiftKey
            ? Math.round(rawX)
            : Math.round(rawX / t - 0.5) * t + t * 0.5
          : shiftKey
            ? Math.round(rawX) / t
            : Math.round(rawX / t);
      const coordY =
        this.activeDrag.kind === 'npc'
          ? shiftKey
            ? Math.round(rawY)
            : Math.round(rawY / t - 0.85) * t + t * 0.85
          : shiftKey
            ? Math.round(rawY) / t
            : Math.round(rawY / t);
      this.onEditorDrag?.({
        kind: this.activeDrag.kind,
        id: this.activeDrag.id,
        x: coordX,
        y: coordY,
        phase: 'move',
      });
      return;
    }

    if (isDown && this.editorState.tool !== 'select' && this.hoverTile && this.onEditorCellAction) {
      const exactX = shiftKey ? Math.round(wx) / t : this.hoverTile.tx;
      const exactY = shiftKey ? Math.round(wy) / t : this.hoverTile.ty;
      this.onEditorCellAction(this.hoverTile.tx, this.hoverTile.ty, 'move', exactX, exactY);
    }
  }

  handleEditorPointerUp(): void {
    if (this.activeDrag) {
      this.activeDrag = null;
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.virtualX = 0;
      this.virtualY = 0;
      this.isMoving = false;
    } else {
      this.activeDialogueNpcId = null;
    }
  }

  setVirtualDirection(dx: number, dy: number): void {
    this.virtualX = dx;
    this.virtualY = dy;
  }

  showNpcEmote(npcId: string, kind: NpcEmoteKind): void {
    const npc = this.runtimeNpcs.find((n) => n.spawn.id === npcId);
    if (!npc) return;
    npc.emote = kind;
    npc.emoteTimer = 1.9;
  }

  showLocalSpeechBubble(text: string): void {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    this.localBubbleText = clean;
    this.localBubbleTimer = 5.2;
  }

  showLocalEmote(kind: NpcEmoteKind): void {
    this.localEmote = kind;
    this.localEmoteTimer = 3.0;
  }

  /**
   * Atualiza os jogadores remotos presentes no mesmo `mapId` aplicando:
   * - Pré-carregamento assíncrono de spritesheets / receitas customizadas
   * - Alvos de interpolação suave (`lerp`)
   * - REGRA ESTRITA DE PROXIMIDADE: bolhas de chat e emotes só são aceitos se o jogador remoto
   *   estiver dentro de `PROXIMITY_CHAT_RADIUS_PX` (~260px / ~5.4 tiles) no momento do envio.
   */
  setRemotePlayers(snapshots: RemotePlayerSnapshot[]): void {
    const activeIds = new Set<string>();

    for (const snap of snapshots) {
      if (snap.mapId !== this.map.id) continue;
      activeIds.add(snap.uid);

      if (snap.character.recipe?.enabled) {
        if (!getCachedWalkSheet(snap.character.recipe)) {
          void composeCharacterWalkSheet(snap.character.recipe);
        }
      } else if (!this.assets.getCharacter(snap.character.path)) {
        void this.assets.loadCharacter(snap.character.path);
      }

      const existing = this.remotePlayers.get(snap.uid);
      const distToSelf = Math.hypot(this.playerX - snap.x, this.playerY - snap.y);
      const withinHearingRange = distToSelf <= PROXIMITY_CHAT_RADIUS_PX;

      if (!existing) {
        const acceptInitialBubble = Boolean(snap.bubbleId && withinHearingRange);
        this.remotePlayers.set(snap.uid, {
          uid: snap.uid,
          displayName: snap.displayName,
          renderX: snap.x,
          renderY: snap.y,
          targetX: snap.x,
          targetY: snap.y,
          direction: snap.direction,
          isMoving: snap.isMoving,
          isSitting: snap.isSitting,
          walkTimer: 0,
          character: snap.character,
          seenBubbleId: snap.bubbleId,
          activeBubbleText: acceptInitialBubble ? snap.bubbleText : '',
          bubbleTimer: acceptInitialBubble && snap.bubbleText ? 5.2 : 0,
          activeEmote: acceptInitialBubble ? snap.emote : null,
          emoteTimer: acceptInitialBubble && snap.emote ? 3.0 : 0,
        });
      } else {
        const jumpDist = Math.hypot(snap.x - existing.renderX, snap.y - existing.renderY);
        if (jumpDist > 240) {
          existing.renderX = snap.x;
          existing.renderY = snap.y;
        }
        existing.displayName = snap.displayName;
        existing.targetX = snap.x;
        existing.targetY = snap.y;
        existing.direction = snap.direction;
        existing.isMoving = snap.isMoving;
        existing.isSitting = snap.isSitting;
        existing.character = snap.character;

        if (snap.bubbleId && snap.bubbleId !== existing.seenBubbleId) {
          existing.seenBubbleId = snap.bubbleId;
          if (withinHearingRange) {
            if (snap.bubbleText) {
              existing.activeBubbleText = snap.bubbleText;
              existing.bubbleTimer = 5.2;
            }
            if (snap.emote) {
              existing.activeEmote = snap.emote;
              existing.emoteTimer = 3.0;
            }
          }
        }
      }
    }

    for (const uid of Array.from(this.remotePlayers.keys())) {
      if (!activeIds.has(uid)) {
        this.remotePlayers.delete(uid);
      }
    }
    this.emitHud();
  }

  private emitLocalPose(): void {
    if (!this.onLocalPoseChange) return;
    const rx = Math.round(this.playerX);
    const ry = Math.round(this.playerY);
    const key = `${this.map.id}|${rx}|${ry}|${this.playerDir}|${this.isMoving ? 1 : 0}|${this.isSeated ? 1 : 0}`;
    if (key === this.lastEmittedPoseKey) return;
    this.lastEmittedPoseKey = key;
    this.onLocalPoseChange({
      mapId: this.map.id,
      x: rx,
      y: ry,
      direction: this.playerDir,
      isMoving: this.isMoving,
      isSitting: this.isSeated,
    });
  }

  recenter(): void {
    this.centerCameraInstant();
  }

  handleKeyDown(code: string, shiftKey = false): boolean {
    if (this.paused) return false;
    if (this.editorState?.active && code === 'KeyR' && this.editorState.selectedPropId) {
      const sp = this.map.propsYSort.find((p) => p.id === this.editorState?.selectedPropId);
      if (sp) {
        const step = shiftKey ? 5 : 45;
        const nextRot = normalizeRotation((sp.rotation ?? 0) + step);
        this.onEditorRotateProp?.(sp.id, nextRot);
        return true;
      }
    }
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      this.keys.add(code);
      return true;
    }
    if (code === 'KeyE' || code === 'Space') {
      return this.interact();
    }
    return false;
  }

  handleKeyUp(code: string): void {
    this.keys.delete(code);
  }

  private triggerInteractableObject(
    obj: NonNullable<QuimeMapData['interactables']>[number]
  ): boolean {
    if (obj.id.startsWith('fnaf-') && !obj.minigameId && obj.objectAction !== 'sign') {
      this.onFnafInteract?.(obj.id);
      return true;
    }
    if (obj.id.startsWith('for-sale-lot-') && this.onClaimLot) {
      const lotIdx = Number.parseInt(obj.id.replace('for-sale-lot-', ''), 10);
      if (Number.isFinite(lotIdx) && lotIdx >= 0) {
        this.onClaimLot(lotIdx);
        return true;
      }
    }
    if (obj.objectAction === 'wardrobe') {
      this.onOpenWardrobe?.();
      return true;
    }
    if (obj.objectAction === 'bed') {
      this.onRestBed?.();
      return true;
    }
    if (obj.objectAction === 'jukebox') {
      this.onToggleJukebox?.();
      this.emitHud();
      return true;
    }
    if (obj.objectAction === 'seat') {
      this.isSeated = !this.isSeated;
      this.emitLocalPose();
      this.emitHud();
      return true;
    }
    if (obj.minigameId && this.onOpenMinigame) {
      const stationId = obj.linkedPropId?.trim() || obj.id;
      this.onOpenMinigame(obj.minigameId, obj.label, stationId);
      return true;
    }
    if (obj.lines.length > 0 && this.onOpenDialogue) {
      this.onOpenDialogue({
        speaker: obj.speaker ?? obj.label,
        lines: normalizeLines(obj.lines),
        index: 0,
      });
      return true;
    }
    return false;
  }

  private isTileAllowedForWalk(tx: number, ty: number): boolean {
    if (!isTileWalkable(this.map, tx, ty, this.staticColliders)) return false;
    if (this.isFnafShiftActiveOnCurrentMap()) {
      const ob = this.getOfficeBoundsTiles();
      if (tx < ob.x1 || tx >= ob.x2 || ty < ob.y1 || ty >= ob.y2) return false;
    }
    return true;
  }

  private computeWalkPathToWorld(targetWx: number, targetWy: number): Array<{ x: number; y: number }> {
    const t = this.map.tileSize;
    const startTx = Math.max(0, Math.min(this.map.width - 1, Math.floor(this.playerX / t)));
    const startTy = Math.max(0, Math.min(this.map.height - 1, Math.floor(this.playerY / t)));

    let goalTx = Math.max(0, Math.min(this.map.width - 1, Math.floor(targetWx / t)));
    let goalTy = Math.max(0, Math.min(this.map.height - 1, Math.floor(targetWy / t)));

    if (!this.isTileAllowedForWalk(goalTx, goalTy)) {
      const safe = findNearestWalkableTile(this.map, goalTx, goalTy);
      if (!this.isTileAllowedForWalk(safe.tx, safe.ty)) return [];
      goalTx = safe.tx;
      goalTy = safe.ty;
    }

    if (startTx === goalTx && startTy === goalTy) {
      const clampedX = Math.max(8, Math.min(this.map.width * t - 8, targetWx));
      const clampedY = Math.max(12, Math.min(this.map.height * t - 6, targetWy));
      if (!this.intersectsWorld(this.getFootRect(clampedX, clampedY))) {
        return [{ x: clampedX, y: clampedY }];
      }
      return [{ x: (goalTx + 0.5) * t, y: (goalTy + 0.5) * t }];
    }

    const startKey = `${startTx}:${startTy}`;
    const goalKey = `${goalTx}:${goalTy}`;
    const parent = new Map<string, string | null>();
    const coords = new Map<string, { tx: number; ty: number }>();
    const queue: Array<{ tx: number; ty: number }> = [{ tx: startTx, ty: startTy }];
    parent.set(startKey, null);
    coords.set(startKey, { tx: startTx, ty: startTy });

    const dirs: ReadonlyArray<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];

    let found = false;
    let head = 0;
    while (head < queue.length && head < 2400) {
      const cur = queue[head++];
      const curKey = `${cur.tx}:${cur.ty}`;
      if (curKey === goalKey) {
        found = true;
        break;
      }

      for (const [dx, dy] of dirs) {
        const nx = cur.tx + dx;
        const ny = cur.ty + dy;
        if (nx < 0 || ny < 0 || nx >= this.map.width || ny >= this.map.height) continue;
        const nKey = `${nx}:${ny}`;
        if (parent.has(nKey)) continue;
        if (!this.isTileAllowedForWalk(nx, ny)) continue;
        // Evita cortar quinas sólidas na diagonal
        if (dx !== 0 && dy !== 0) {
          if (
            !this.isTileAllowedForWalk(cur.tx + dx, cur.ty) ||
            !this.isTileAllowedForWalk(cur.tx, cur.ty + dy)
          ) {
            continue;
          }
        }
        parent.set(nKey, curKey);
        coords.set(nKey, { tx: nx, ty: ny });
        queue.push({ tx: nx, ty: ny });
      }
    }

    if (!found) return [];

    const tileChain: Array<{ tx: number; ty: number }> = [];
    let traceKey: string | null = goalKey;
    while (traceKey && traceKey !== startKey) {
      const c = coords.get(traceKey);
      if (c) tileChain.push(c);
      traceKey = parent.get(traceKey) ?? null;
    }
    tileChain.reverse();

    const points = tileChain.map((c) => ({
      x: (c.tx + 0.5) * t,
      y: (c.ty + 0.5) * t,
    }));

    // Ajuste fino sub-tile no último ponto caso o clique exato seja livre de colisão
    if (points.length > 0) {
      const clampedX = Math.max(8, Math.min(this.map.width * t - 8, targetWx));
      const clampedY = Math.max(12, Math.min(this.map.height * t - 6, targetWy));
      if (
        Math.floor(clampedX / t) === goalTx &&
        Math.floor(clampedY / t) === goalTy &&
        !this.intersectsWorld(this.getFootRect(clampedX, clampedY))
      ) {
        points[points.length - 1] = { x: clampedX, y: clampedY };
      }
    }

    return points;
  }

  handleCanvasClick(clientX: number, clientY: number): boolean {
    if (this.paused || !this.ready || this.editorState?.active || this.isFnafCctvActive()) {
      return false;
    }
    const { wx, wy } = this.screenToWorld(clientX, clientY);
    const t = this.map.tileSize;

    // Resposta instantânea estilo FNaF ao clicar nos botões físicos de parede/mesa durante o Turno Noturno!
    if (this.isFnafShiftActiveOnCurrentMap()) {
      for (const p of this.map.propsYSort) {
        const px = p.x * t;
        const py = p.y * t;
        const pw = p.tw * t;
        const ph = p.th * t;
        if (wx < px - 6 || wx > px + pw + 6 || wy < py - 6 || wy > py + ph + 6) continue;

        if (p.id === 'fnaf-door-panel-left') {
          const isBottomLightBtn = wy >= py + ph * 0.5;
          this.onFnafInteract?.(isBottomLightBtn ? 'fnaf-panel-left-light' : 'fnaf-panel-left');
          return true;
        }
        if (p.id === 'fnaf-door-panel-right') {
          const isBottomLightBtn = wy >= py + ph * 0.5;
          this.onFnafInteract?.(isBottomLightBtn ? 'fnaf-panel-right-light' : 'fnaf-panel-right');
          return true;
        }
        if (p.id === 'fnaf-steel-door-left') {
          this.onFnafInteract?.('fnaf-panel-left');
          return true;
        }
        if (p.id === 'fnaf-steel-door-right') {
          this.onFnafInteract?.('fnaf-panel-right');
          return true;
        }
        if (p.id === 'fnaf-office-desk') {
          const clickedFanSide = wx >= px + pw * 0.62;
          this.onFnafInteract?.(clickedFanSide ? 'fnaf-desk-fan' : 'fnaf-cctv-monitor');
          return true;
        }
        if (p.id === 'fnaf-vent-hatch') {
          this.onFnafInteract?.('fnaf-vent-hatch');
          return true;
        }
        if (p.id === 'fnaf-mask-stand') {
          this.onFnafInteract?.('fnaf-mask');
          return true;
        }
        if (p.id === 'fnaf-service-terminal') {
          this.onFnafInteract?.('fnaf-terminal');
          return true;
        }
        if (p.id === 'fnaf-poster-celebrate') {
          this.onFnafInteract?.('fnaf-poster-honk');
          return true;
        }
      }
    }

    for (const npc of this.runtimeNpcs) {
      const distClick = Math.hypot(wx - npc.x, wy - (npc.y - 24));
      if (distClick < 34) {
        const distPlayer = Math.hypot(this.playerX - npc.x, this.playerY - npc.y);
        if (distPlayer < 88) {
          this.autoWalkPath = [];
          this.pendingClickTarget = null;
          this.openNpcDialogue(npc);
          return true;
        }
        const path = this.computeWalkPathToWorld(npc.x, npc.y + 26);
        if (path.length > 0) {
          this.autoWalkPath = path;
          this.autoWalkStuckTimer = 0;
          this.pendingClickTarget = { kind: 'npc', id: npc.spawn.id };
          const last = path[path.length - 1];
          this.clickMarker = { x: last.x, y: last.y, timer: 0.75 };
          return true;
        }
      }
    }

    if (this.map.interactables) {
      const t = this.map.tileSize;
      for (const obj of this.map.interactables) {
        const ox = obj.tx * t;
        const oy = obj.ty * t;
        if (Math.hypot(wx - ox, wy - oy) < 42) {
          if (Math.hypot(this.playerX - ox, this.playerY - oy) < obj.radiusPx + 20) {
            this.autoWalkPath = [];
            this.pendingClickTarget = null;
            if (this.triggerInteractableObject(obj)) return true;
          } else {
            const path = this.computeWalkPathToWorld(ox, oy);
            if (path.length > 0) {
              this.autoWalkPath = path;
              this.autoWalkStuckTimer = 0;
              this.pendingClickTarget = { kind: 'interactable', id: obj.id };
              const last = path[path.length - 1];
              this.clickMarker = { x: last.x, y: last.y, timer: 0.75 };
              return true;
            }
          }
        }
      }
    }

    // Click-to-walk em qualquer ponto caminhável do mapa!
    const path = this.computeWalkPathToWorld(wx, wy);
    if (path.length > 0) {
      this.autoWalkPath = path;
      this.autoWalkStuckTimer = 0;
      this.pendingClickTarget = null;
      const dest = path[path.length - 1];
      this.clickMarker = { x: dest.x, y: dest.y, timer: 0.75 };
      return true;
    }

    return false;
  }

  clearKeys(): void {
    this.keys.clear();
    this.autoWalkPath = [];
    this.pendingClickTarget = null;
    this.clickMarker = null;
    this.virtualX = 0;
    this.virtualY = 0;
  }

  private getNpcDisplayName(npc: RuntimeNpc): string {
    return this.characterLinks[npc.spawn.id]?.name || npc.spawn.name;
  }

  private openNpcDialogue(npc: RuntimeNpc): void {
    if (!this.onOpenDialogue) return;

    // Pausa rotina do NPC e vira na direção do jogador
    npc.moving = false;
    npc.direction = directionFromDelta(this.playerX - npc.x, this.playerY - npc.y);
    this.activeDialogueNpcId = npc.spawn.id;

    const linked = this.characterLinks[npc.spawn.id];
    const speaker = linked?.name || npc.spawn.name;
    const timeLines = npc.spawn.dialogueByTime?.[this.timeOfDay];
    const fallbackLines =
      timeLines && timeLines.length > 0
        ? timeLines
        : normalizeLines(npc.spawn.dialogue);

    let finalLines: DialogueLine[] = fallbackLines;
    if (linked?.summary && !timeLines?.length) {
      finalLines = [{ text: linked.summary }, ...fallbackLines];
    } else if (finalLines.length === 0) {
      finalLines = [{ text: '...' }];
    }

    const initialEmote = finalLines[0]?.emote ?? npc.spawn.defaultEmote;
    if (initialEmote) {
      npc.emote = initialEmote;
      npc.emoteTimer = 1.9;
    }

    const rot = this.npcTalkRotation.get(npc.spawn.id) ?? 0;
    this.npcTalkRotation.set(npc.spawn.id, rot + 1);

    const aiWillRun = Boolean(
      this.onRequestGemmaLine && (this.shouldRequestAiDialogue?.() ?? false)
    );

    const baseState: ActiveDialogueState = {
      npcId: npc.spawn.id,
      speaker,
      face: npc.spawn.face,
      fallbackAvatarUrl: linked?.avatarUrl,
      lines: finalLines,
      index: 0,
      sourceBadge: linked ? 'ficha' : undefined,
      isLoadingAi: aiWillRun,
      canReply: aiWillRun,
      history: finalLines[0]?.text
        ? [{ role: 'assistant', content: finalLines[0].text }]
        : [],
    };

    this.onOpenDialogue(baseState);

    // Gancho opcional de IA unificada (assíncrono; cai suavemente nas falas estáticas se offline)
    if (aiWillRun && this.onRequestGemmaLine) {
      void this.onRequestGemmaLine(
        npc.spawn,
        linked,
        this.map.name,
        this.timeOfDay,
        this.weatherSystem.getWeather()
      ).then((line) => {
        if (this.disposed || this.activeDialogueNpcId !== npc.spawn.id) return;
        if (!line) {
          this.onOpenDialogue?.({
            ...baseState,
            isLoadingAi: false,
          });
          return;
        }
        this.onOpenDialogue?.({
          ...baseState,
          lines: [{ text: line, emote: npc.spawn.defaultEmote }],
          index: 0,
          sourceBadge: 'ia',
          isLoadingAi: false,
          canReply: true,
          history: [{ role: 'assistant', content: line }],
        });
      });
    }
  }

  interact(): boolean {
    const prompt = this.currentPrompt;
    if (!prompt) return false;

    if (prompt.kind === 'portal') {
      const portal = this.map.portals?.find((p) => p.id === prompt.targetId);
      if (portal && this.onPortalEnter) {
        this.portalCooldown = 0.8;
        this.onPortalEnter(portal);
        return true;
      }
      return false;
    }

    if (prompt.kind === 'npc') {
      const npc = this.runtimeNpcs.find((n) => n.spawn.id === prompt.targetId);
      if (npc) {
        this.openNpcDialogue(npc);
        return true;
      }
      return false;
    }

    if (prompt.kind === 'action') {
      if (prompt.objectAction === 'wardrobe') {
        this.onOpenWardrobe?.();
        return true;
      }
      if (prompt.objectAction === 'bed') {
        this.onRestBed?.();
        return true;
      }
      if (prompt.objectAction === 'jukebox') {
        this.onToggleJukebox?.();
        this.emitHud();
        return true;
      }
      if (prompt.objectAction === 'seat') {
        this.isSeated = !this.isSeated;
        this.emitLocalPose();
        this.emitHud();
        return true;
      }
    }

    if (prompt.kind === 'minigame' && prompt.minigameId) {
      if (this.onOpenMinigame) {
        const obj = this.map.interactables?.find((o) => o.id === prompt.targetId);
        const stationId =
          prompt.stationId || obj?.linkedPropId?.trim() || obj?.id || prompt.targetId;
        this.onOpenMinigame(prompt.minigameId, prompt.label, stationId);
        return true;
      }
      return false;
    }

    if (prompt.kind === 'object') {
      if (prompt.targetId.startsWith('fnaf-')) {
        const obj = this.map.interactables?.find((o) => o.id === prompt.targetId);
        if (obj && !obj.minigameId && obj.objectAction !== 'sign') {
          this.onFnafInteract?.(obj.id);
          return true;
        }
      }
      if (prompt.targetId.startsWith('for-sale-lot-') && this.onClaimLot) {
        const lotIdx = Number.parseInt(prompt.targetId.replace('for-sale-lot-', ''), 10);
        if (Number.isFinite(lotIdx) && lotIdx >= 0) {
          this.onClaimLot(lotIdx);
          return true;
        }
      }
      const obj = this.map.interactables?.find((o) => o.id === prompt.targetId);
      if (obj && obj.lines.length > 0 && this.onOpenDialogue) {
        this.onOpenDialogue({
          speaker: obj.speaker ?? obj.label,
          lines: normalizeLines(obj.lines),
          index: 0,
        });
        return true;
      }
    }

    return false;
  }

  private getTargetCamera(): { x: number; y: number } {
    const t = this.map.tileSize;
    const worldW = this.map.width * t;
    const worldH = this.map.height * t;
    const z = this.getEffectiveZoom();
    const visibleW = this.viewW / z;
    const visibleH = this.viewH / z;

    // 1. CCTV Ao Vivo: lente bem próxima com pan mecânico FNaF e travada dentro dos limites da sala!
    if (this.isFnafCctvActive()) {
      const room = FNAF_ROOMS[this.fnafBridge.gear.selectedCam] ?? FNAF_ROOMS.show_stage;
      const panPx = this.computeTurretPanOffsetPx(room.panSpanTiles ?? 1.2);
      const focusX = room.camTileX * t + panPx;
      const focusY = room.camTileY * t;

      let tx = focusX - visibleW / 2;
      let ty = focusY - visibleH / 2;

      if (room.bounds) {
        const bx1 = room.bounds.x1 * t;
        const bx2 = room.bounds.x2 * t;
        const by1 = room.bounds.y1 * t;
        const by2 = room.bounds.y2 * t;
        if (bx2 - bx1 <= visibleW) {
          tx = (bx1 + bx2 - visibleW) / 2;
        } else {
          tx = Math.max(bx1, Math.min(bx2 - visibleW, tx));
        }
        if (by2 - by1 <= visibleH) {
          ty = (by1 + by2 - visibleH) / 2;
        } else {
          ty = Math.max(by1, Math.min(by2 - visibleH, ty));
        }
      }
      return { x: tx, y: ty };
    }

    // 2. Escritório de Segurança no Turno Noturno: câmera bem próxima + pan de olhar pelo mouse estilo FNaF!
    if (this.isFnafShiftActiveOnCurrentMap()) {
      const ob = this.getOfficeBoundsTiles();
      const focusX = this.playerX + this.lookPanX;
      const focusY = this.playerY - 20 + this.lookPanY;

      let tx = focusX - visibleW / 2;
      let ty = focusY - visibleH / 2;

      const minWorldX = (ob.x1 - 1.45) * t;
      const maxWorldX = (ob.x2 + 1.45) * t;
      const minWorldY = (ob.y1 - 1.05) * t;
      const maxWorldY = (ob.y2 + 0.15) * t;

      if (maxWorldX - minWorldX <= visibleW) {
        tx = (minWorldX + maxWorldX - visibleW) / 2;
      } else {
        tx = Math.max(minWorldX, Math.min(maxWorldX - visibleW, tx));
      }
      if (maxWorldY - minWorldY <= visibleH) {
        ty = (minWorldY + maxWorldY - visibleH) / 2;
      } else {
        ty = Math.max(minWorldY, Math.min(maxWorldY - visibleH, ty));
      }

      if (this.doorShakeSec > 0 && !this.fnafBridge.gentleMode) {
        tx += Math.sin(performance.now() * 0.09) * 3.5;
        ty += Math.cos(performance.now() * 0.11) * 3.0;
      }
      return { x: tx, y: ty };
    }

    let tx = this.playerX - visibleW / 2;
    let ty = this.playerY - 18 - visibleH / 2;

    if (worldW <= visibleW) {
      tx = (worldW - visibleW) / 2;
    } else {
      tx = Math.max(0, Math.min(worldW - visibleW, tx));
    }

    if (worldH <= visibleH) {
      ty = (worldH - visibleH) / 2;
    } else {
      ty = Math.max(0, Math.min(worldH - visibleH, ty));
    }

    return { x: tx, y: ty };
  }

  private centerCameraInstant(): void {
    const target = this.getTargetCamera();
    this.camX = target.x;
    this.camY = target.y;
    this.camInitialized = true;
  }

  private getFootRect(px: number, py: number): CollisionRect {
    return {
      x: px - FOOT_HITBOX_W / 2,
      y: py - FOOT_HITBOX_H,
      w: FOOT_HITBOX_W,
      h: FOOT_HITBOX_H,
    };
  }

  private rectsOverlap(a: CollisionRect, b: CollisionRect): boolean {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  private intersectsStaticOrVoid(rect: CollisionRect): boolean {
    const t = this.map.tileSize;
    const worldW = this.map.width * t;
    const worldH = this.map.height * t;

    if (
      rect.x < 4 ||
      rect.y < 4 ||
      rect.x + rect.w > worldW - 4 ||
      rect.y + rect.h > worldH - 4
    ) {
      return true;
    }

    // Vazio = Bloqueado: todos os tiles cobertos pela hitbox precisam ter chão válido
    const minTx = Math.floor(rect.x / t);
    const maxTx = Math.floor((rect.x + rect.w - 0.01) / t);
    const minTy = Math.floor(rect.y / t);
    const maxTy = Math.floor((rect.y + rect.h - 0.01) / t);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!hasGroundAtTile(this.map, tx, ty)) return true;
      }
    }

    for (let i = 0; i < this.staticColliders.length; i++) {
      if (this.rectsOverlap(rect, this.staticColliders[i])) return true;
    }

    // Durante o Turno Noturno ativo na pizzaria, mantém os guardas fisicamente dentro do Escritório de Segurança
    if (this.isFnafShiftActiveOnCurrentMap()) {
      const ob = this.getOfficeBoundsTiles();
      const minX = ob.x1 * t + 3;
      const maxX = ob.x2 * t - 3;
      const minY = ob.y1 * t + 4;
      const maxY = ob.y2 * t - 4;
      if (rect.x < minX || rect.x + rect.w > maxX || rect.y < minY || rect.y + rect.h > maxY) {
        return true;
      }
    }

    return false;
  }

  private intersectsWorld(rect: CollisionRect, ignoreNpcId?: string): boolean {
    if (this.intersectsStaticOrVoid(rect)) return true;

    for (let i = 0; i < this.runtimeNpcs.length; i++) {
      const npc = this.runtimeNpcs[i];
      if (npc.spawn.id === ignoreNpcId) continue;
      if (this.rectsOverlap(rect, { x: npc.x - 10, y: npc.y - 8, w: 20, h: 12 })) {
        return true;
      }
    }

    if (ignoreNpcId) {
      if (this.rectsOverlap(rect, this.getFootRect(this.playerX, this.playerY))) {
        return true;
      }
    }

    return false;
  }

  private movePlayerWithSlide(dx: number, dy: number): void {
    const tryAxisX = (deltaX: number): boolean => {
      if (deltaX === 0) return false;
      const next = this.playerX + deltaX;
      if (!this.intersectsWorld(this.getFootRect(next, this.playerY))) {
        this.playerX = next;
        return true;
      }
      return false;
    };

    const tryAxisY = (deltaY: number): boolean => {
      if (deltaY === 0) return false;
      const next = this.playerY + deltaY;
      if (!this.intersectsWorld(this.getFootRect(this.playerX, next))) {
        this.playerY = next;
        return true;
      }
      return false;
    };

    tryAxisX(dx);
    tryAxisY(dy);

    const nudge = Math.abs(dx || dy) * 0.6;
    if (dx !== 0 && dy === 0) {
      const blocked = this.intersectsWorld(this.getFootRect(this.playerX + Math.sign(dx) * 2, this.playerY));
      if (blocked) {
        if (!this.intersectsWorld(this.getFootRect(this.playerX + Math.sign(dx) * 2, this.playerY - 10))) {
          tryAxisY(-nudge);
        } else if (!this.intersectsWorld(this.getFootRect(this.playerX + Math.sign(dx) * 2, this.playerY + 10))) {
          tryAxisY(nudge);
        }
      }
    } else if (dy !== 0 && dx === 0) {
      const blocked = this.intersectsWorld(this.getFootRect(this.playerX, this.playerY + Math.sign(dy) * 2));
      if (blocked) {
        if (!this.intersectsWorld(this.getFootRect(this.playerX - 10, this.playerY + Math.sign(dy) * 2))) {
          tryAxisX(-nudge);
        } else if (!this.intersectsWorld(this.getFootRect(this.playerX + 10, this.playerY + Math.sign(dy) * 2))) {
          tryAxisX(nudge);
        }
      }
    }
  }

  private updateNpcs(dt: number): void {
    const t = this.map.tileSize;
    for (const npc of this.runtimeNpcs) {
      if (npc.emoteTimer > 0) {
        npc.emoteTimer = Math.max(0, npc.emoteTimer - dt);
        if (npc.emoteTimer === 0) npc.emote = null;
      }

      if (this.paused && this.activeDialogueNpcId === npc.spawn.id) {
        npc.moving = false;
        continue;
      }

      const bounds = npc.spawn.wanderBounds;
      if (!bounds) continue;

      if (!npc.moving) {
        npc.pauseTimer -= dt;
        if (npc.pauseTimer <= 0) {
          npc.targetX = (bounds.minX + Math.random() * (bounds.maxX - bounds.minX)) * t;
          npc.targetY = (bounds.minY + Math.random() * (bounds.maxY - bounds.minY)) * t;
          npc.moving = true;
        }
        continue;
      }

      const dx = npc.targetX - npc.x;
      const dy = npc.targetY - npc.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 4) {
        npc.moving = false;
        npc.walkTimer = 0;
        npc.pauseTimer = 2.0 + Math.random() * 2.8;
        continue;
      }

      const stepX = (dx / dist) * NPC_SPEED_PX_PER_SEC * dt;
      const stepY = (dy / dist) * NPC_SPEED_PX_PER_SEC * dt;
      const nextRect: CollisionRect = {
        x: npc.x + stepX - 10,
        y: npc.y + stepY - 8,
        w: 20,
        h: 12,
      };

      if (this.intersectsWorld(nextRect, npc.spawn.id)) {
        npc.moving = false;
        npc.walkTimer = 0;
        npc.pauseTimer = 1.6 + Math.random() * 1.6;
        continue;
      }

      npc.x += stepX;
      npc.y += stepY;
      npc.direction = directionFromDelta(dx, dy);
      npc.walkTimer += dt * 4.2;
    }
  }

  private detectInteractionPrompt(): InteractionPrompt | null {
    const t = this.map.tileSize;

    if (this.map.portals) {
      for (const p of this.map.portals) {
        const cx = (p.tx + p.tw / 2) * t;
        const cy = (p.ty + p.th / 2) * t;
        if (Math.hypot(this.playerX - cx, this.playerY - cy) < 46) {
          return { kind: 'portal', label: p.label, targetId: p.id };
        }
      }
    }

    let closestNpc: { id: string; name: string; dist: number } | null = null;
    for (const npc of this.runtimeNpcs) {
      const dist = Math.hypot(this.playerX - npc.x, this.playerY - npc.y);
      if (dist < 66 && (!closestNpc || dist < closestNpc.dist)) {
        closestNpc = { id: npc.spawn.id, name: this.getNpcDisplayName(npc), dist };
      }
    }
    if (closestNpc) {
      return { kind: 'npc', label: `Falar com ${closestNpc.name}`, targetId: closestNpc.id };
    }

    if (this.map.interactables) {
      let closestObj: { obj: NonNullable<QuimeMapData['interactables']>[number]; dist: number } | null = null;
      for (const obj of this.map.interactables) {
        const dist = Math.hypot(this.playerX - obj.tx * t, this.playerY - obj.ty * t);
        if (dist < obj.radiusPx && (!closestObj || dist < closestObj.dist)) {
          closestObj = { obj, dist };
        }
      }
      if (closestObj) {
        const o = closestObj.obj;
        if (o.objectAction === 'wardrobe') {
          return {
            kind: 'action',
            label: o.label || 'Abrir Guarda-Roupas',
            targetId: o.id,
            objectAction: 'wardrobe',
          };
        }
        if (o.objectAction === 'bed') {
          return {
            kind: 'action',
            label: o.label || 'Descansar na Cama',
            targetId: o.id,
            objectAction: 'bed',
          };
        }
        if (o.objectAction === 'jukebox') {
          return {
            kind: 'action',
            label: isQuimeJukeboxPlaying() ? 'Pausar Música' : o.label || 'Tocar Música',
            targetId: o.id,
            objectAction: 'jukebox',
          };
        }
        if (o.objectAction === 'seat') {
          return {
            kind: 'action',
            label: this.isSeated ? 'Levantar' : o.label || 'Sentar',
            targetId: o.id,
            objectAction: 'seat',
          };
        }
        if (o.minigameId || o.objectAction === 'minigame') {
          return {
            kind: 'minigame',
            label: `Jogar ${o.label}`,
            targetId: o.id,
            stationId: o.linkedPropId?.trim() || o.id,
            objectAction: 'minigame',
            minigameId: o.minigameId,
          };
        }
        return { kind: 'object', label: o.label, targetId: o.id, objectAction: o.objectAction };
      }
    }

    return null;
  }

  private checkAutoPortal(): void {
    if (!this.map.portals || !this.onPortalEnter) return;
    const t = this.map.tileSize;
    const pRect = this.getFootRect(this.playerX, this.playerY);

    // Libera travas anti-loop dos portais que o jogador já deixou completamente
    for (const lockedId of Array.from(this.blockedPortalIds)) {
      const portal = this.map.portals.find((p) => p.id === lockedId);
      if (
        !portal ||
        !this.rectsOverlap(pRect, { x: portal.tx * t, y: portal.ty * t, w: portal.tw * t, h: portal.th * t })
      ) {
        this.blockedPortalIds.delete(lockedId);
      }
    }

    if (this.portalCooldown > 0) return;

    for (const p of this.map.portals) {
      if (this.blockedPortalIds.has(p.id)) continue;
      if (this.rectsOverlap(pRect, { x: p.tx * t, y: p.ty * t, w: p.tw * t, h: p.th * t })) {
        if (Object.keys(this.allMapsRef).length > 0 && !isPortalTargetValid(p, this.allMapsRef).valid) {
          continue;
        }
        this.blockedPortalIds.add(p.id);
        this.portalCooldown = 0.65;
        this.onPortalEnter(p);
        return;
      }
    }
  }

  private update(dt: number, elapsedSec: number): void {
    if (this.portalCooldown > 0) {
      this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    }

    if (this.editorState?.active) {
      // WASD / Arrows move camera smoothly while in Edit mode
      const panSpeed = 320 / this.zoom;
      let px = 0;
      let py = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) px -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) px += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) py -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) py += 1;
      if (px !== 0 || py !== 0) {
        const inv = 1 / Math.hypot(px, py);
        this.camX += px * inv * panSpeed * dt;
        this.camY += py * inv * panSpeed * dt;
      }
      return;
    }

    if (this.clickMarker) {
      this.clickMarker.timer = Math.max(0, this.clickMarker.timer - dt);
      if (this.clickMarker.timer === 0) this.clickMarker = null;
    }
    if (this.doorShakeSec > 0) {
      this.doorShakeSec = Math.max(0, this.doorShakeSec - dt);
    }
    if (this.isFnafShiftActiveOnCurrentMap() && !this.isFnafCctvActive()) {
      const targetLookX = this.mouseNormX * 84;
      const targetLookY = this.mouseNormY * 34;
      const panLerp = Math.min(1, dt * 8.5);
      this.lookPanX += (targetLookX - this.lookPanX) * panLerp;
      this.lookPanY += (targetLookY - this.lookPanY) * panLerp;
    } else {
      this.lookPanX = 0;
      this.lookPanY = 0;
    }

    this.weatherSystem.update(dt, elapsedSec, Boolean(this.map.isIndoor));
    this.updateRemotePlayersAndBubbles(dt);
    this.updateNpcs(dt);

    if (!this.paused) {
      let inputX = this.virtualX;
      let inputY = this.virtualY;

      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputY -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputY += 1;

      if (inputX !== 0 || inputY !== 0) {
        // Qualquer comando manual (WASD / Setas / D-Pad) cancela imediatamente o Click-to-Walk
        this.autoWalkPath = [];
        this.pendingClickTarget = null;
        if (this.isSeated) {
          this.isSeated = false;
          this.emitHud();
        }
        const invLen = 1 / Math.hypot(inputX, inputY);
        this.movePlayerWithSlide(
          inputX * invLen * PLAYER_SPEED_PX_PER_SEC * dt,
          inputY * invLen * PLAYER_SPEED_PX_PER_SEC * dt
        );
        this.isMoving = true;
        this.walkTimer += dt * 7.2;
        this.playerDir = directionFromDelta(inputX, inputY);
        this.emitLocalPose();
        this.checkAutoPortal();
      } else if (this.autoWalkPath.length > 0 && !this.isFnafCctvActive()) {
        if (this.isSeated) {
          this.isSeated = false;
          this.emitHud();
        }
        const wp = this.autoWalkPath[0];
        const dx = wp.x - this.playerX;
        const dy = wp.y - this.playerY;
        const dist = Math.hypot(dx, dy);

        if (dist <= 6) {
          this.autoWalkPath.shift();
          if (this.autoWalkPath.length === 0 && this.pendingClickTarget) {
            const pending = this.pendingClickTarget;
            this.pendingClickTarget = null;
            if (pending.kind === 'npc') {
              const npc = this.runtimeNpcs.find((n) => n.spawn.id === pending.id);
              if (npc && Math.hypot(this.playerX - npc.x, this.playerY - npc.y) < 104) {
                this.openNpcDialogue(npc);
              }
            } else {
              const obj = this.map.interactables?.find((o) => o.id === pending.id);
              if (
                obj &&
                Math.hypot(
                  this.playerX - obj.tx * this.map.tileSize,
                  this.playerY - obj.ty * this.map.tileSize
                ) <
                  obj.radiusPx + 34
              ) {
                this.triggerInteractableObject(obj);
              }
            }
          }
        } else {
          const prevX = this.playerX;
          const prevY = this.playerY;
          const stepDist = Math.min(dist, PLAYER_SPEED_PX_PER_SEC * dt);
          this.movePlayerWithSlide((dx / dist) * stepDist, (dy / dist) * stepDist);
          const moved = Math.hypot(this.playerX - prevX, this.playerY - prevY);
          if (moved < 0.25) {
            this.autoWalkStuckTimer += dt;
            if (this.autoWalkStuckTimer > 0.26) {
              this.autoWalkPath = [];
              this.pendingClickTarget = null;
            }
          } else {
            this.autoWalkStuckTimer = 0;
          }
          this.isMoving = true;
          this.walkTimer += dt * 7.2;
          this.playerDir = directionFromDelta(dx, dy);
          this.emitLocalPose();
          this.checkAutoPortal();
        }
      } else {
        if (this.isMoving) {
          this.isMoving = false;
          this.walkTimer = 0;
          this.emitLocalPose();
        } else {
          this.isMoving = false;
          this.walkTimer = 0;
        }
      }

      const nextPrompt = this.detectInteractionPrompt();
      const nextKey = nextPrompt ? `${nextPrompt.kind}:${nextPrompt.targetId}` : '';
      if (nextKey !== this.lastPromptKey) {
        this.currentPrompt = nextPrompt;
        this.lastPromptKey = nextKey;
        this.emitHud();
      }
    }

    const target = this.getTargetCamera();
    if (!this.camInitialized) {
      this.camX = target.x;
      this.camY = target.y;
      this.camInitialized = true;
    } else {
      const alpha = 1 - Math.exp(-9 * dt);
      this.camX += (target.x - this.camX) * alpha;
      this.camY += (target.y - this.camY) * alpha;
    }

    if (!this.map.isIndoor && this.timeOfDay === 'noite') {
      const worldW = this.map.width * this.map.tileSize;
      const worldH = this.map.height * this.map.tileSize;
      for (const f of this.fireflies) {
        f.x += f.vx * dt;
        f.y += (f.vy + Math.sin(elapsedSec * 1.4 + f.phase) * 9) * dt;
        if (f.x < 0) f.x += worldW;
        if (f.x > worldW) f.x -= worldW;
        if (f.y < 0) f.y += worldH;
        if (f.y > worldH) f.y -= worldH;
      }
    }
  }

  private updateRemotePlayersAndBubbles(dt: number): void {
    if (this.localBubbleTimer > 0) {
      this.localBubbleTimer = Math.max(0, this.localBubbleTimer - dt);
      if (this.localBubbleTimer === 0) this.localBubbleText = '';
    }
    if (this.localEmoteTimer > 0) {
      this.localEmoteTimer = Math.max(0, this.localEmoteTimer - dt);
      if (this.localEmoteTimer === 0) this.localEmote = null;
    }

    const lerpAlpha = Math.min(1, dt * 11.5);
    for (const rp of this.remotePlayers.values()) {
      const dx = rp.targetX - rp.renderX;
      const dy = rp.targetY - rp.renderY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.35) {
        rp.renderX += dx * lerpAlpha;
        rp.renderY += dy * lerpAlpha;
      } else {
        rp.renderX = rp.targetX;
        rp.renderY = rp.targetY;
      }

      if (rp.isMoving || dist > 1.5) {
        rp.walkTimer += dt * 7.2;
      } else {
        rp.walkTimer = 0;
      }

      if (rp.bubbleTimer > 0) {
        rp.bubbleTimer = Math.max(0, rp.bubbleTimer - dt);
        if (rp.bubbleTimer === 0) rp.activeBubbleText = '';
      }
      if (rp.emoteTimer > 0) {
        rp.emoteTimer = Math.max(0, rp.emoteTimer - dt);
        if (rp.emoteTimer === 0) rp.activeEmote = null;
      }
    }
  }

  private drawPlayerNameTag(ctx: CanvasRenderingContext2D, cx: number, footY: number, name: string): void {
    const label = name.trim().slice(0, 18);
    if (!label) return;
    ctx.save();
    ctx.font = 'bold 9px "Silkscreen", "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textW = Math.ceil(ctx.measureText(label).width);
    const padX = 5;
    const boxW = textW + padX * 2;
    const boxH = 13;
    const bx = Math.round(cx - boxW / 2);
    const by = Math.round(footY + 4);

    ctx.fillStyle = 'rgba(9, 7, 5, 0.82)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.fillStyle = '#3b2f26';
    ctx.fillRect(bx, by, boxW, 1);
    ctx.fillRect(bx, by + boxH - 1, boxW, 1);
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(label, Math.round(cx), by + Math.floor(boxH / 2) + 1);
    ctx.restore();
  }

  private wrapSpeechBubbleLines(ctx: CanvasRenderingContext2D, text: string, maxWidthPx: number): string[] {
    const words = text.trim().split(/\s+/);
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidthPx) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word.slice(0, 24);
        if (lines.length >= 2) break;
      }
    }
    if (current && lines.length < 3) {
      lines.push(current);
    }
    return lines.slice(0, 3);
  }

  private drawPixelSpeechTextBubble(
    ctx: CanvasRenderingContext2D,
    cx: number,
    headTopY: number,
    text: string,
    remainingSec: number
  ): void {
    if (!text) return;
    ctx.save();
    const alpha = remainingSec < 0.45 ? Math.max(0.15, remainingSec / 0.45) : 1;
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 10px "VT323", "Silkscreen", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const lines = this.wrapSpeechBubbleLines(ctx, text, 148);
    if (lines.length === 0) {
      ctx.restore();
      return;
    }

    let maxW = 28;
    for (const ln of lines) {
      maxW = Math.max(maxW, Math.ceil(ctx.measureText(ln).width));
    }

    const lineH = 12;
    const padX = 8;
    const padY = 5;
    const boxW = maxW + padX * 2;
    const boxH = lines.length * lineH + padY * 2;
    const bx = Math.round(cx - boxW / 2);
    const by = Math.round(headTopY - boxH - 9);

    // Hard pixel arcade shadow (no blur)
    ctx.fillStyle = 'rgba(9, 7, 5, 0.65)';
    ctx.fillRect(bx + 2, by + 2, boxW, boxH);

    // Outer pixel border (stepped corners)
    ctx.fillStyle = '#090705';
    ctx.fillRect(bx + 2, by - 2, boxW - 4, boxH + 4);
    ctx.fillRect(bx - 2, by + 2, boxW + 4, boxH - 4);

    // Inner warm parchment fill
    ctx.fillStyle = '#fff9ec';
    ctx.fillRect(bx, by, boxW, boxH);

    // Pixel tail pointing down to character's head
    const tailX = Math.round(cx - 3);
    const tailY = by + boxH;
    ctx.fillStyle = '#090705';
    ctx.fillRect(tailX - 1, tailY, 8, 4);
    ctx.fillRect(tailX + 1, tailY + 4, 4, 2);
    ctx.fillStyle = '#fff9ec';
    ctx.fillRect(tailX + 1, tailY - 1, 4, 4);

    ctx.fillStyle = '#1c140e';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], Math.round(cx), by + padY + i * lineH);
    }

    ctx.restore();
  }

  private drawTileLayer(
    ctx: CanvasRenderingContext2D,
    layer: QuimeMapData['ground'],
    clipBounds?: { minCol: number; maxCol: number; minRow: number; maxRow: number }
  ): void {
    const t = this.map.tileSize;
    const effZ = this.getEffectiveZoom();
    let minCol = Math.max(0, Math.floor(this.camX / t) - 1);
    let maxCol = Math.min(this.map.width - 1, Math.ceil((this.camX + this.viewW / effZ) / t) + 1);
    let minRow = Math.max(0, Math.floor(this.camY / t) - 1);
    let maxRow = Math.min(this.map.height - 1, Math.ceil((this.camY + this.viewH / effZ) / t) + 1);

    if (clipBounds) {
      minCol = Math.max(minCol, clipBounds.minCol);
      maxCol = Math.min(maxCol, clipBounds.maxCol);
      minRow = Math.max(minRow, clipBounds.minRow);
      maxRow = Math.min(maxRow, clipBounds.maxRow);
    }

    for (let row = minRow; row <= maxRow; row++) {
      const line = layer[row];
      if (!line) continue;
      for (let col = minCol; col <= maxCol; col++) {
        const ref = line[col];
        if (!ref) continue;
        const asset = this.assets.getTileset(ref.sheet);
        if (!asset) continue;
        const src = getTintedAsset(`ts:${ref.sheet}`, asset.source, ref.hue);
        const r = getGridTileRect(ref.tx, ref.ty, 1, 1, t);
        ctx.drawImage(src, r.sx, r.sy, r.sw, r.sh, col * t, row * t, t, t);
      }
    }
  }

  private drawProp(ctx: CanvasRenderingContext2D, prop: MapPropInstance): void {
    const asset = this.assets.getTileset(prop.sheet);
    if (!asset) return;
    const t = this.map.tileSize;
    const dx = Math.round(prop.x * t);
    const dy = Math.round(prop.y * t);
    const dw = prop.tw * t;
    const dh = prop.th * t;

    if (prop.shadow) {
      ctx.fillStyle = 'rgba(18, 28, 16, 0.22)';
      ctx.beginPath();
      ctx.ellipse(dx + dw * 0.5, dy + dh - 8, dw * 0.36, Math.min(12, dh * 0.14), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const normRot = normalizeRotation(prop.rotation);
    const r = getGridTileRect(prop.tx, prop.ty, prop.tw, prop.th, t);
    if (normRot !== 0) {
      const rotated = getRotatedTintedTileCanvas(
        `ts:${prop.sheet}`,
        asset.source,
        r.sx,
        r.sy,
        r.sw,
        r.sh,
        prop.hue,
        normRot
      );
      if (rotated) {
        const cx = dx + dw / 2;
        const cy = dy + dh / 2;
        ctx.drawImage(
          rotated,
          Math.round(cx - rotated.width / 2),
          Math.round(cy - rotated.height / 2)
        );
        return;
      }
    }

    const src = getTintedAsset(`ts:${prop.sheet}`, asset.source, prop.hue);
    ctx.drawImage(src, r.sx, r.sy, r.sw, r.sh, dx, dy, dw, dh);
  }

  private drawCharacter(
    ctx: CanvasRenderingContext2D,
    path: string,
    index: number,
    isSingle: boolean | undefined,
    footX: number,
    footY: number,
    direction: Direction,
    animStep: 0 | 1 | 2,
    hue?: number,
    saturation?: number,
    recipe?: CharacterLayerRecipe
  ): void {
    ctx.fillStyle = 'rgba(15, 22, 14, 0.28)';
    ctx.beginPath();
    ctx.ellipse(Math.round(footX), Math.round(footY - 2), 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (recipe?.enabled) {
      const composed = getCachedWalkSheet(recipe);
      if (!composed) {
        void composeCharacterWalkSheet(recipe);
        return;
      }
      const r = getCharacterFrameRect(
        { source: composed, width: 144, height: 192, isFallback: false },
        { path: '$custom.png', index: 0, isSingle: true },
        direction,
        animStep
      );
      const dx = Math.round(footX - r.sw / 2);
      const dy = Math.round(footY - r.sh + 3);
      ctx.drawImage(composed, r.sx, r.sy, r.sw, r.sh, dx, dy, r.sw, r.sh);
      return;
    }

    const asset = this.assets.getCharacter(path);
    if (!asset) return;

    const src = getTintedAsset(`ch:${path}`, asset.source, hue, saturation);
    const r = getCharacterFrameRect(asset, { path, index, isSingle }, direction, animStep);
    const dx = Math.round(footX - r.sw / 2);
    const dy = Math.round(footY - r.sh + 3);
    ctx.drawImage(src, r.sx, r.sy, r.sw, r.sh, dx, dy, r.sw, r.sh);
  }

  private drawPixelBubble(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    kind: NpcEmoteKind | 'prompt' | 'game',
    elapsedSec: number
  ): void {
    const bob = Math.round(Math.sin(elapsedSec * 4.5) * 2);
    const bx = Math.round(cx - 10);
    const by = Math.round(topY - 20 + bob);

    // Crisp pixel speech bubble
    ctx.fillStyle = '#fff9ec';
    ctx.fillRect(bx + 2, by, 16, 14);
    ctx.fillRect(bx, by + 2, 20, 10);
    ctx.fillRect(bx + 8, by + 14, 4, 3);

    ctx.fillStyle = '#3b2f26';
    ctx.fillRect(bx + 2, by - 1, 16, 1);
    ctx.fillRect(bx + 2, by + 14, 6, 1);
    ctx.fillRect(bx + 12, by + 14, 6, 1);
    ctx.fillRect(bx - 1, by + 2, 1, 10);
    ctx.fillRect(bx + 20, by + 2, 1, 10);

    if (kind === 'prompt' || kind === 'dots') {
      ctx.fillStyle = '#3b2f26';
      ctx.fillRect(bx + 4, by + 6, 2, 2);
      ctx.fillRect(bx + 9, by + 6, 2, 2);
      ctx.fillRect(bx + 14, by + 6, 2, 2);
    } else if (kind === 'heart') {
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(bx + 6, by + 4, 3, 2);
      ctx.fillRect(bx + 11, by + 4, 3, 2);
      ctx.fillRect(bx + 5, by + 5, 10, 3);
      ctx.fillRect(bx + 6, by + 8, 8, 2);
      ctx.fillRect(bx + 8, by + 10, 4, 2);
    } else if (kind === 'music') {
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(bx + 7, by + 3, 7, 2);
      ctx.fillRect(bx + 7, by + 4, 2, 6);
      ctx.fillRect(bx + 12, by + 4, 2, 6);
      ctx.fillRect(bx + 5, by + 9, 4, 3);
      ctx.fillRect(bx + 10, by + 9, 4, 3);
    } else if (kind === 'exclaim') {
      ctx.fillStyle = '#d97706';
      ctx.fillRect(bx + 9, by + 3, 2, 6);
      ctx.fillRect(bx + 9, by + 10, 2, 2);
    } else if (kind === 'question') {
      ctx.fillStyle = '#7c3aed';
      ctx.fillRect(bx + 7, by + 3, 6, 2);
      ctx.fillRect(bx + 11, by + 5, 2, 2);
      ctx.fillRect(bx + 9, by + 7, 2, 2);
      ctx.fillRect(bx + 9, by + 10, 2, 2);
    } else if (kind === 'sweat') {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(bx + 9, by + 3, 2, 2);
      ctx.fillRect(bx + 8, by + 5, 4, 3);
      ctx.fillRect(bx + 7, by + 8, 6, 3);
      ctx.fillRect(bx + 9, by + 11, 2, 1);
    } else if (kind === 'game') {
      // Tiny pixel arcade/gamepad badge
      ctx.fillStyle = '#10b981';
      ctx.fillRect(bx + 4, by + 4, 12, 6);
      ctx.fillRect(bx + 3, by + 6, 14, 4);
      ctx.fillStyle = '#fff9ec';
      ctx.fillRect(bx + 6, by + 6, 2, 2);
      ctx.fillRect(bx + 12, by + 5, 2, 2);
      ctx.fillRect(bx + 14, by + 7, 2, 2);
    }
  }

  private resolveMapLights(): MapLightObject[] {
    if (this.map.lights && this.map.lights.length > 0) return this.map.lights;
    return (this.map.lightSources ?? []).map(([x, y], i) => ({
      id: `legacy-${i}`,
      x,
      y,
      radius: this.map.isIndoor ? 104 : 94,
      hue: 0,
      intensity: this.map.isIndoor ? 0.36 : 0.44,
    }));
  }

  private drawLightHalos(
    ctx: CanvasRenderingContext2D,
    lights: MapLightObject[],
    elapsedSec: number
  ): void {
    if (lights.length === 0) return;
    const t = this.map.tileSize;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      const gx = light.x * t;
      const gy = light.y * t;
      const pulse = 1 + Math.sin(elapsedSec * 2.6 + light.x) * 0.045;
      const radius = Math.max(36, light.radius) * pulse;
      const alpha = Math.max(0.1, Math.min(0.9, light.intensity ?? 0.42));
      const h = normalizeHue(light.hue);
      const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, radius);
      if (h === 0) {
        grad.addColorStop(0, `rgba(255, 212, 118, ${alpha.toFixed(2)})`);
        grad.addColorStop(0.5, `rgba(255, 174, 82, ${(alpha * 0.38).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(255, 160, 64, 0)');
      } else {
        const baseHue = (38 + h) % 360;
        grad.addColorStop(0, `hsla(${baseHue}, 95%, 72%, ${alpha.toFixed(2)})`);
        grad.addColorStop(0.5, `hsla(${baseHue}, 90%, 60%, ${(alpha * 0.38).toFixed(2)})`);
        grad.addColorStop(1, `hsla(${baseHue}, 90%, 50%, 0)`);
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFreddyAvatarMask(ctx: CanvasRenderingContext2D, footX: number, footY: number): void {
    const cx = Math.round(footX);
    const hy = Math.round(footY - 38);
    ctx.save();
    // Orelhas + cartola + rosto oco do Freddy vestido pelo guarda
    ctx.fillStyle = '#1D1310';
    ctx.fillRect(cx - 11, hy - 2, 5, 5);
    ctx.fillRect(cx + 6, hy - 2, 5, 5);
    ctx.fillRect(cx - 4, hy - 7, 8, 5);
    ctx.fillRect(cx - 6, hy - 3, 12, 2);
    ctx.fillRect(cx - 9, hy - 1, 18, 14);
    ctx.fillStyle = '#7A492C';
    ctx.fillRect(cx - 8, hy, 16, 12);
    ctx.fillStyle = '#BA855A';
    ctx.fillRect(cx - 6, hy + 6, 12, 5);
    ctx.fillStyle = '#090705';
    ctx.fillRect(cx - 6, hy + 3, 4, 3);
    ctx.fillRect(cx + 2, hy + 3, 4, 3);
    ctx.fillRect(cx - 2, hy + 6, 4, 2);
    ctx.restore();
  }

  private drawLighting(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
    const worldW = this.map.width * this.map.tileSize;
    const worldH = this.map.height * this.map.tileSize;
    const lights = this.resolveMapLights();

    // Iluminação claustrofóbica real da Freddy Fazbear's Pizza durante o Turno Noturno
    if (this.isFnafShiftActiveOnCurrentMap() && this.fnafBridge.shift) {
      const sh = this.fnafBridge.shift;
      const t = this.map.tileSize;
      if (this.isFnafCctvActive()) {
        const camRoom = FNAF_ROOMS[this.fnafBridge.gear.selectedCam] ?? FNAF_ROOMS.show_stage;
        ctx.fillStyle = 'rgba(4, 10, 14, 0.54)';
        ctx.fillRect(0, 0, worldW, worldH);
        this.drawLightHalos(
          ctx,
          [
            {
              id: 'cctv-ir-beam',
              x: camRoom.camTileX + this.computeTurretPanOffsetPx(camRoom.panSpanTiles ?? 1.2) / t,
              y: camRoom.camTileY,
              radius: 148,
              hue: 155,
              intensity: 0.48,
            },
          ],
          elapsedSec
        );
        return;
      }

      if (sh.status === 'blackout') {
        ctx.fillStyle = 'rgba(2, 2, 5, 0.95)';
        ctx.fillRect(0, 0, worldW, worldH);
        return;
      }

      const ob = this.getOfficeBoundsTiles();
      const midX = (ob.x1 + ob.x2) * 0.5;
      const midY = (ob.y1 + ob.y2) * 0.5 - 0.5;

      // Penumbra densa dentro do escritório + lâmpada central quente de mesa
      ctx.fillStyle = 'rgba(5, 5, 12, 0.66)';
      ctx.fillRect(0, 0, worldW, worldH);

      const lampFlicker = Math.sin(elapsedSec * 19) > -0.92 ? 0.52 : 0.34;
      const shiftLights: MapLightObject[] = [
        { id: 'shift-office-desk', x: midX, y: midY, radius: 138, hue: 14, intensity: lampFlicker },
      ];
      if (sh.leftLightOn) {
        const fluo = Math.sin(elapsedSec * 37) > -0.76 ? 0.88 : 0.28;
        shiftLights.push({
          id: 'shift-hall-left',
          x: ob.x1 - 0.65,
          y: ob.y1 + 2.6,
          radius: 112,
          hue: 185,
          intensity: fluo,
        });
      }
      if (sh.rightLightOn) {
        const fluo = Math.sin(elapsedSec * 41) > -0.76 ? 0.88 : 0.28;
        shiftLights.push({
          id: 'shift-hall-right',
          x: ob.x2 + 0.65,
          y: ob.y1 + 2.6,
          radius: 112,
          hue: 185,
          intensity: fluo,
        });
      }
      this.drawLightHalos(ctx, shiftLights, elapsedSec);

      // Distorção térmica quando a temperatura passa de 94°F
      if (sh.temperatureF > 94) {
        const heatAlpha = Math.min(0.24, ((sh.temperatureF - 94) / 26) * 0.24);
        ctx.fillStyle = `rgba(220, 38, 38, ${heatAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, worldW, worldH);
      }

      // Pulso de falta de ar quando a ventilação falha
      if (sh.faults.ventilation) {
        const pulse = (Math.sin(elapsedSec * 3.4) * 0.5 + 0.5) * 0.38;
        ctx.fillStyle = `rgba(0, 0, 0, ${pulse.toFixed(3)})`;
        ctx.fillRect(0, 0, worldW, worldH);
      }
      return;
    }

    // Ambiente sombrio extra na Floresta da Pizzaria mesmo de dia
    if (this.map.id === FNAF_MAP_IDS.forest) {
      ctx.fillStyle =
        this.timeOfDay === 'noite'
          ? 'rgba(8, 12, 32, 0.62)'
          : this.timeOfDay === 'tarde'
            ? 'rgba(28, 18, 38, 0.38)'
            : 'rgba(14, 22, 34, 0.28)';
      ctx.fillRect(0, 0, worldW, worldH);
      this.drawLightHalos(ctx, lights, elapsedSec);
      return;
    }

    if (this.map.isIndoor) {
      ctx.fillStyle =
        this.timeOfDay === 'noite'
          ? 'rgba(18, 16, 36, 0.28)'
          : this.timeOfDay === 'tarde'
            ? 'rgba(244, 152, 68, 0.14)'
            : 'rgba(255, 244, 214, 0.05)';
      ctx.fillRect(0, 0, worldW, worldH);
      this.drawLightHalos(ctx, lights, elapsedSec);
      return;
    }

    if (this.timeOfDay === 'manha') {
      ctx.fillStyle = 'rgba(255, 248, 220, 0.05)';
      ctx.fillRect(0, 0, worldW, worldH);
      return;
    }

    if (this.timeOfDay === 'tarde') {
      ctx.fillStyle = 'rgba(244, 140, 56, 0.22)';
      ctx.fillRect(0, 0, worldW, worldH);
      if (Boolean(this.editorState?.active)) {
        this.drawLightHalos(ctx, lights, elapsedSec);
      }
      return;
    }

    ctx.fillStyle = 'rgba(12, 22, 58, 0.56)';
    ctx.fillRect(0, 0, worldW, worldH);
    this.drawLightHalos(ctx, lights, elapsedSec);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.fireflies) {
      const alpha = 0.25 + (Math.sin(elapsedSec * 2.8 + f.phase) * 0.5 + 0.5) * 0.7;
      ctx.fillStyle = `rgba(253, 240, 138, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(Math.round(f.x), Math.round(f.y), f.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private render(elapsedSec: number): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const fnafShift = this.fnafBridge.shift;
    const shiftActive = this.isFnafShiftActiveOnCurrentMap();
    const cctvActive = this.isFnafCctvActive();

    ctx.fillStyle = shiftActive
      ? '#020205'
      : this.map.isIndoor
        ? '#120e0b'
        : this.timeOfDay === 'noite'
          ? '#091024'
          : this.timeOfDay === 'tarde'
            ? '#2c1f1a'
            : '#182419';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    if (!this.ready) return;

    // Quando o CCTV está em modo AUDIO ONLY (Cozinha) ou com falha de vídeo, não precisa desenhar o mapa por baixo!
    const activeCamMeta = cctvActive
      ? FNAF_ROOMS[this.fnafBridge.gear.selectedCam] ?? FNAF_ROOMS.show_stage
      : null;
    const skipWorldForCctvBlind = Boolean(
      cctvActive && (activeCamMeta?.audioOnly || fnafShift?.faults.video)
    );

    const camX = Math.round(this.camX);
    const camY = Math.round(this.camY);
    const effZoom = this.getEffectiveZoom();
    const t = this.map.tileSize;
    const officeBounds = shiftActive ? this.getOfficeBoundsTiles() : null;

    if (!skipWorldForCctvBlind) {
      ctx.save();
      ctx.scale(effZoom, effZoom);
      ctx.translate(-camX, -camY);

      // Recorte estrito de mundo:
      // - No Escritório durante o turno (!cctvActive): IMPOSSÍVEL ver qualquer corredor/sala fora do escritório!
      // - No CCTV (cctvActive): recorta estritamente os limites da sala filmada!
      let tileClip: { minCol: number; maxCol: number; minRow: number; maxRow: number } | undefined;
      if (shiftActive && !cctvActive && officeBounds) {
        const clipX1 = (officeBounds.x1 - 1) * t;
        const clipY1 = (officeBounds.y1 - 1) * t;
        const clipW = (officeBounds.x2 - officeBounds.x1 + 2) * t;
        const clipH = (officeBounds.y2 - officeBounds.y1 + 2) * t;
        ctx.beginPath();
        ctx.rect(clipX1, clipY1, clipW, clipH);
        ctx.clip();
        tileClip = {
          minCol: Math.max(0, officeBounds.x1 - 1),
          maxCol: Math.min(this.map.width - 1, officeBounds.x2),
          minRow: Math.max(0, officeBounds.y1 - 1),
          maxRow: Math.min(this.map.height - 1, officeBounds.y2),
        };
      } else if (cctvActive && activeCamMeta?.bounds) {
        const b = activeCamMeta.bounds;
        ctx.beginPath();
        ctx.rect(b.x1 * t, b.y1 * t, (b.x2 - b.x1) * t, (b.y2 - b.y1) * t);
        ctx.clip();
        tileClip = {
          minCol: Math.max(0, Math.floor(b.x1)),
          maxCol: Math.min(this.map.width - 1, Math.ceil(b.x2)),
          minRow: Math.max(0, Math.floor(b.y1)),
          maxRow: Math.min(this.map.height - 1, Math.ceil(b.y2)),
        };
      }

      this.drawTileLayer(ctx, this.map.ground, tileClip);
      this.drawTileLayer(ctx, this.map.groundDetails, tileClip);

      // Marcador pixelado discreto do destino de Click-to-Walk
      if (this.clickMarker && this.clickMarker.timer > 0 && !this.editorState?.active && !cctvActive) {
        const mx = Math.round(this.clickMarker.x);
        const my = Math.round(this.clickMarker.y);
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.clickMarker.timer * 1.6);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(mx - 8, my - 5, 4, 2);
        ctx.fillRect(mx + 4, my - 5, 4, 2);
        ctx.fillRect(mx - 8, my + 3, 4, 2);
        ctx.fillRect(mx + 4, my + 3, 4, 2);
        ctx.fillRect(mx - 1, my - 1, 2, 2);
        ctx.restore();
      }

      const drawables: DrawableItem[] = [];
      const dynState = {
        leftDoorClosed: Boolean(shiftActive && fnafShift?.leftDoorClosed),
        rightDoorClosed: Boolean(shiftActive && fnafShift?.rightDoorClosed),
        leftLightOn: Boolean(shiftActive && fnafShift?.leftLightOn),
        rightLightOn: Boolean(shiftActive && fnafShift?.rightLightOn),
        ventSealed: Boolean(shiftActive && fnafShift?.ventSealed),
        fanOn: shiftActive ? Boolean(fnafShift?.fanOn) : true,
        foxyStage: shiftActive ? (fnafShift?.animatronics.foxy.stage ?? 0) : 0,
        musicBoxCharge: shiftActive ? (fnafShift?.musicBoxCharge ?? 100) : 100,
        shiftActive,
        blackout: fnafShift?.status === 'blackout',
      };

      const dynamicPropKindById: Record<string, FnafCustomPropKind> = {
        'fnaf-steel-door-left': 'steel_door_left',
        'fnaf-steel-door-right': 'steel_door_right',
        'fnaf-door-panel-left': 'door_panel_left',
        'fnaf-door-panel-right': 'door_panel_right',
        'fnaf-vent-hatch': 'vent_hatch',
        'fnaf-office-desk': 'office_desk',
        'fnaf-pirate-curtain': 'pirate_cove_curtain',
        'fnaf-prize-box': 'prize_box',
      };

      for (const prop of this.map.propsYSort) {
        // Durante o turno ativo, esconde as estátuas estáticas de exploração dos animatrônicos (pois a IA viva assume!)
        const isStaticAnimatronicProp =
          prop.sheet === 'Fazbear_B' && prop.ty === 6 && prop.tx >= 0 && prop.tx <= 6;
        if (shiftActive && isStaticAnimatronicProp) {
          continue;
        }

        // Culling estrito fora do escritório quando as câmeras estão baixadas!
        if (shiftActive && !cctvActive && officeBounds) {
          const cx = prop.x + prop.tw * 0.5;
          const cy = prop.y + prop.th * 0.5;
          if (
            cx < officeBounds.x1 - 1.1 ||
            cx > officeBounds.x2 + 1.1 ||
            cy < officeBounds.y1 - 1.1 ||
            cy > officeBounds.y2 + 0.6
          ) {
            continue;
          }
        } else if (cctvActive && activeCamMeta?.bounds) {
          const b = activeCamMeta.bounds;
          if (
            prop.x + prop.tw < b.x1 ||
            prop.x > b.x2 ||
            prop.y + prop.th < b.y1 ||
            prop.y > b.y2
          ) {
            continue;
          }
        }

        const sortY = prop.y * t + (prop.sortYOffset ?? prop.th * t);
        const dynKind = shiftActive ? dynamicPropKindById[prop.id] : undefined;
        if (dynKind) {
          drawables.push({
            sortY,
            draw: (c) =>
              drawFnafCustomProp(
                c,
                {
                  id: prop.id,
                  kind: dynKind,
                  x: prop.x,
                  y: prop.y,
                  tw: prop.tw,
                  th: prop.th,
                  sortYOffset: prop.sortYOffset,
                },
                t,
                elapsedSec,
                dynState
              ),
          });
        } else {
          drawables.push({
            sortY,
            draw: (c) => this.drawProp(c, prop),
          });
        }
      }

      // Props customizados externos (ex.: letreiro neon piscando da fachada na Floresta da Pizzaria)
      const customProps =
        this.map.id === FNAF_MAP_IDS.forest
          ? PIZZERIA_FOREST_CUSTOM_PROPS
          : FNAF_PIZZERIA_CUSTOM_PROPS;

      for (const cp of customProps) {
        const sortY = cp.y * t + (cp.sortYOffset ?? cp.th * t);
        drawables.push({
          sortY,
          draw: (c) => drawFnafCustomProp(c, cp, t, elapsedSec, dynState),
        });
      }

      // --- Renderização dos 7 Animatrônicos Vivos durante o Turno Noturno ---
      if (this.map.id === FNAF_MAP_IDS.pizzeria && shiftActive && fnafShift) {
        if (cctvActive && activeCamMeta) {
          // MODO CCTV: mostra APENAS os animatrônicos presentes na sala filmada agora, encarando a lente!
          const watchedRoomId = activeCamMeta.id;
          const roomSlotCursor = new Map<string, number>();

          for (const id of FNAF_ANIMATRONIC_ORDER) {
            const rt = fnafShift.animatronics[id];
            if (id === 'golden_freddy') continue;

            if (id === 'foxy' && rt.sprinting && watchedRoomId === 'west_hall') {
              const startY = 14.4 * t;
              const endY = 20.6 * t;
              const fx = 11.4 * t;
              const fy = startY + (endY - startY) * rt.sprintProgress;
              drawables.push({
                sortY: fy,
                draw: (c) =>
                  drawAnimatronicWorldSprite(c, 'foxy', fx, fy, {
                    pose: 'sprint',
                    step: Math.floor(elapsedSec * 15),
                  }),
              });
              continue;
            }

            if (rt.room !== watchedRoomId) continue;
            // Se Foxy já saiu correndo da Pirate Cove (estágio 3 + fora), a cortina fica escancarada e vazia!
            const spots = activeCamMeta.spots;
            if (!spots || spots.length === 0) continue;
            const used = roomSlotCursor.get(rt.room) ?? 0;
            roomSlotCursor.set(rt.room, used + 1);
            const spot = spots[used % spots.length];
            const fx = spot.tx * t;
            const fy = spot.ty * t;

            drawables.push({
              sortY: fy,
              draw: (c) =>
                drawAnimatronicWorldSprite(c, id, fx, fy, {
                  pose: 'cam_stare',
                  step: Math.floor(elapsedSec * 2.5),
                  stage: rt.stage,
                }),
            });
          }
        } else if (officeBounds) {
          // MODO ESCRITÓRIO: escuridão total nos vãos das portas a menos que a Luz do Corredor revele a ameaça!
          const leftDoorX = (officeBounds.x1 - 1) * t;
          const rightDoorX = officeBounds.x2 * t;
          const doorTopY = (officeBounds.y1 + 1.45) * t;
          const doorH = 2.55 * t;

          if (fnafShift.status === 'blackout') {
            if (fnafShift.blackoutPhase === 'freddy_song') {
              const fx = leftDoorX + t * 0.45;
              const fy = doorTopY + doorH - 6;
              drawables.push({
                sortY: fy + 20,
                draw: (c) =>
                  drawAnimatronicWorldSprite(c, 'freddy', fx, fy, {
                    pose: 'blackout_eyes',
                    step: Math.floor(elapsedSec * 7),
                  }),
              });
            }
          } else {
            // Golden Freddy sentado bem no meio do Escritório!
            if (fnafShift.goldenFreddyActive) {
              const gx = ((officeBounds.x1 + officeBounds.x2) * 0.5 - 0.8) * t;
              const gy = (officeBounds.y2 - 1.55) * t;
              drawables.push({
                sortY: gy,
                draw: (c) =>
                  drawAnimatronicWorldSprite(c, 'golden_freddy', gx, gy, {
                    pose: 'slumped',
                    alpha: 0.96,
                  }),
              });
            }

            // Vão da Porta Esquerda: breu absoluto se Luz Esq. estiver apagada; silhueta aterrorizante se acesa!
            if (!fnafShift.leftDoorClosed) {
              const leftThreat =
                fnafShift.animatronics.bonnie.room === 'west_door'
                  ? 'bonnie'
                  : fnafShift.animatronics.foxy.room === 'west_door' ||
                      (fnafShift.animatronics.foxy.sprinting &&
                        fnafShift.animatronics.foxy.sprintProgress > 0.72)
                    ? 'foxy'
                    : null;

              drawables.push({
                sortY: doorTopY + doorH - 4,
                draw: (c) => {
                  if (!fnafShift.leftLightOn) {
                    c.fillStyle = '#020205';
                    c.fillRect(leftDoorX + 2, doorTopY, t - 6, doorH);
                  } else if (leftThreat) {
                    drawDoorwayThreatSilhouette(
                      c,
                      leftThreat,
                      leftDoorX,
                      doorTopY,
                      t,
                      doorH,
                      'left',
                      elapsedSec
                    );
                  }
                },
              });
            }

            // Vão da Porta Direita: breu absoluto se Luz Dir. estiver apagada; silhueta aterrorizante se acesa!
            if (!fnafShift.rightDoorClosed) {
              const rightThreat =
                fnafShift.animatronics.chica.room === 'east_door'
                  ? 'chica'
                  : fnafShift.animatronics.freddy.room === 'east_door'
                    ? 'freddy'
                    : null;

              drawables.push({
                sortY: doorTopY + doorH - 4,
                draw: (c) => {
                  if (!fnafShift.rightLightOn) {
                    c.fillStyle = '#020205';
                    c.fillRect(rightDoorX + 4, doorTopY, t - 6, doorH);
                  } else if (rightThreat) {
                    drawDoorwayThreatSilhouette(
                      c,
                      rightThreat,
                      rightDoorX,
                      doorTopY,
                      t,
                      doorH,
                      'right',
                      elapsedSec
                    );
                  }
                },
              });
            }
          }
        }
      }

      // NPCs e Jogadores (ocultos quando estiver assistindo câmeras remotas no CCTV!)
      if (!cctvActive) {
        for (const npc of this.runtimeNpcs) {
          const step: 0 | 1 | 2 = npc.moving
            ? WALK_CYCLE[Math.floor(npc.walkTimer) % WALK_CYCLE.length]
            : 1;
          drawables.push({
            sortY: npc.y,
            draw: (c) =>
              this.drawCharacter(
                c,
                npc.spawn.character.path,
                npc.spawn.character.index,
                npc.spawn.character.isSingle,
                npc.x,
                npc.y,
                npc.direction,
                step,
                npc.spawn.character.hue,
                npc.spawn.character.saturation,
                npc.spawn.character.recipe
              ),
          });
        }

        for (const rp of this.remotePlayers.values()) {
          if (shiftActive && officeBounds) {
            if (
              rp.renderX < (officeBounds.x1 - 0.5) * t ||
              rp.renderX > (officeBounds.x2 + 0.5) * t ||
              rp.renderY < (officeBounds.y1 - 0.5) * t ||
              rp.renderY > (officeBounds.y2 + 0.5) * t
            ) {
              continue;
            }
          }
          const movingNow =
            rp.isMoving || Math.hypot(rp.targetX - rp.renderX, rp.targetY - rp.renderY) > 1.5;
          const rStep: 0 | 1 | 2 = movingNow
            ? WALK_CYCLE[Math.floor(rp.walkTimer) % WALK_CYCLE.length]
            : 1;
          const drawFootY = rp.isSitting ? rp.renderY - 3 : rp.renderY;
          drawables.push({
            sortY: rp.renderY,
            draw: (c) => {
              this.drawCharacter(
                c,
                rp.character.path,
                rp.character.index,
                rp.character.isSingle,
                rp.renderX,
                drawFootY,
                rp.direction,
                rStep,
                rp.character.hue,
                rp.character.saturation,
                rp.character.recipe
              );
              if (this.fnafBridge.maskedRemoteUids?.includes(rp.uid)) {
                this.drawFreddyAvatarMask(c, rp.renderX, drawFootY);
              }
              this.drawPlayerNameTag(c, rp.renderX, rp.renderY, rp.displayName);
            },
          });
        }

        const animStep: 0 | 1 | 2 = this.isMoving
          ? WALK_CYCLE[Math.floor(this.walkTimer) % WALK_CYCLE.length]
          : 1;
        const localDrawFootY = this.isSeated ? this.playerY - 3 : this.playerY;

        drawables.push({
          sortY: this.playerY,
          draw: (c) => {
            this.drawCharacter(
              c,
              this.playerPath,
              this.playerIndex,
              undefined,
              this.playerX,
              localDrawFootY,
              this.playerDir,
              animStep,
              this.playerHue,
              this.playerSaturation,
              this.playerRecipe
            );
            if (this.fnafBridge.gear.maskOn && this.map.id === FNAF_MAP_IDS.pizzeria) {
              this.drawFreddyAvatarMask(c, this.playerX, localDrawFootY);
            }
          },
        });
      }

      drawables.sort((a, b) => a.sortY - b.sortY);
      for (let i = 0; i < drawables.length; i++) {
        drawables[i].draw(ctx);
      }

      if (!shiftActive) {
        for (const item of this.map.overhead) {
          const asset = this.assets.getTileset(item.sheet);
          if (!asset) continue;
          const src = getTintedAsset(`ts:${item.sheet}`, asset.source, item.hue);
          const r = getGridTileRect(item.tx, item.ty, item.tw, item.th, t);
          ctx.drawImage(src, r.sx, r.sy, r.sw, r.sh, item.x * t, item.y * t, item.tw * t, item.th * t);
        }
      }

    const editing = Boolean(this.editorState?.active);
    if (this.showDebugHitboxes || editing) {
      if (editing) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx <= this.map.width; gx++) {
          ctx.beginPath();
          ctx.moveTo(gx * t, 0);
          ctx.lineTo(gx * t, this.map.height * t);
          ctx.stroke();
        }
        for (let gy = 0; gy <= this.map.height; gy++) {
          ctx.beginPath();
          ctx.moveTo(0, gy * t);
          ctx.lineTo(this.map.width * t, gy * t);
          ctx.stroke();
        }
      }

      if (this.showDebugHitboxes || this.editorState?.layer === 'collisions') {
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.fillStyle = 'rgba(248, 113, 113, 0.24)';
        ctx.lineWidth = 1;
        for (const c of this.staticColliders) {
          ctx.fillRect(c.x, c.y, c.w, c.h);
          ctx.strokeRect(c.x, c.y, c.w, c.h);
        }
      }

      if (this.map.portals && (this.showDebugHitboxes || this.editorState?.layer === 'portals' || editing)) {
        for (const p of this.map.portals) {
          const check =
            Object.keys(this.allMapsRef).length > 0
              ? isPortalTargetValid(p, this.allMapsRef)
              : { valid: true };
          ctx.strokeStyle = check.valid ? 'rgba(56, 189, 248, 0.95)' : 'rgba(245, 158, 11, 0.98)';
          ctx.fillStyle = check.valid ? 'rgba(56, 189, 248, 0.24)' : 'rgba(245, 158, 11, 0.32)';
          ctx.fillRect(p.tx * t, p.ty * t, p.tw * t, p.th * t);
          ctx.strokeRect(p.tx * t, p.ty * t, p.tw * t, p.th * t);
          if (!check.valid && editing) {
            ctx.fillStyle = '#fef3c7';
            ctx.font = 'bold 16px sans-serif';
            ctx.fillText('!', p.tx * t + (p.tw * t) / 2 - 3, p.ty * t + (p.th * t) / 2 + 5);
          }
        }
      }

      // Indicador visual de Fontes de Luz e Objeto Selecionado no modo edição
      if (editing) {
        for (const l of this.resolveMapLights()) {
          const lx = Math.round(l.x * t);
          const ly = Math.round(l.y * t);
          const selected = this.editorState?.selectedLightId === l.id;
          if (selected || this.editorState?.layer === 'lights') {
            ctx.save();
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = selected ? '#fde047' : 'rgba(253, 224, 71, 0.45)';
            ctx.lineWidth = selected ? 2 : 1;
            ctx.beginPath();
            ctx.arc(lx, ly, l.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          // Crisp pixel lantern marker
          ctx.fillStyle = '#090705';
          ctx.fillRect(lx - 7, ly - 7, 14, 14);
          ctx.fillStyle = selected ? '#4ade80' : '#fde047';
          ctx.fillRect(lx - 5, ly - 5, 10, 10);
          ctx.fillStyle = '#fffbeb';
          ctx.fillRect(lx - 2, ly - 2, 4, 4);
        }

        if (this.editorState?.selectedPropId) {
          const sp = this.map.propsYSort.find((p) => p.id === this.editorState?.selectedPropId);
          if (sp) {
            const sx = Math.round(sp.x * t);
            const sy = Math.round(sp.y * t);
            const sw = sp.tw * t;
            const sh = sp.th * t;
            ctx.strokeStyle = '#4ade80';
            ctx.lineWidth = 2;
            ctx.strokeRect(sx - 1, sy - 1, sw + 2, sh + 2);
            ctx.fillStyle = '#4ade80';
            ctx.fillRect(sx - 3, sy - 3, 6, 6);
            ctx.fillRect(sx + sw - 3, sy - 3, 6, 6);
            ctx.fillRect(sx - 3, sy + sh - 3, 6, 6);
            ctx.fillRect(sx + sw - 3, sy + sh - 3, 6, 6);

            // Alça visual circular de rotação acima do objeto selecionado (atalho R / Shift livre)
            const rotHandleX = sx + sw / 2;
            const rotHandleY = sy - 18;
            ctx.beginPath();
            ctx.moveTo(rotHandleX, sy - 1);
            ctx.lineTo(rotHandleX, rotHandleY + 6);
            ctx.stroke();
            ctx.fillStyle = '#090705';
            ctx.beginPath();
            ctx.arc(rotHandleX, rotHandleY, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = sp.rotation ? '#fbbf24' : '#34d399';
            ctx.beginPath();
            ctx.arc(rotHandleX, rotHandleY, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      if (editing && this.map.interactables) {
        for (const obj of this.map.interactables) {
          const cx = obj.tx * t;
          const cy = obj.ty * t;
          ctx.fillStyle = obj.isInvisibleTrigger ? 'rgba(167, 139, 250, 0.95)' : 'rgba(251, 191, 36, 0.95)';
          ctx.beginPath();
          ctx.arc(cx, cy, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#1a1512';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      if (this.showDebugHitboxes) {
        const pRect = this.getFootRect(this.playerX, this.playerY);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.95)';
        ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
        ctx.fillRect(pRect.x, pRect.y, pRect.w, pRect.h);
        ctx.strokeRect(pRect.x, pRect.y, pRect.w, pRect.h);
      }
    }

    if (editing && this.hoverTile && this.editorState) {
      const sel = this.editorState.selection;
      const bw =
        this.editorState.placingNpcId ||
        this.editorState.layer === 'collisions' ||
        this.editorState.layer === 'portals'
          ? 1
          : sel.tw;
      const bh =
        this.editorState.placingNpcId ||
        this.editorState.layer === 'collisions' ||
        this.editorState.layer === 'portals'
          ? 1
          : sel.th;
      ctx.strokeStyle = this.editorState.placingNpcId
        ? '#f59e0b'
        : this.editorState.tool === 'eraser'
          ? '#f87171'
          : '#34d399';
      ctx.fillStyle = this.editorState.placingNpcId
        ? 'rgba(245, 158, 11, 0.22)'
        : this.editorState.tool === 'eraser'
          ? 'rgba(248, 113, 113, 0.20)'
          : 'rgba(52, 211, 153, 0.18)';
      ctx.lineWidth = 2;
      ctx.fillRect(this.hoverTile.tx * t, this.hoverTile.ty * t, bw * t, bh * t);
      ctx.strokeRect(this.hoverTile.tx * t, this.hoverTile.ty * t, bw * t, bh * t);
    }

    // Weather particles strictly on outdoor maps ONLY (never inside houses or hotel)
    this.weatherSystem.render(ctx, elapsedSec, this.timeOfDay, Boolean(this.map.isIndoor));

    // Lighting before floating pixel bubbles so indicators stay crisp & readable
    this.drawLighting(ctx, elapsedSec);

    // Floating pixel speech bubble prompt / active emote above NPCs & minigames
    for (const npc of this.runtimeNpcs) {
      if (npc.emote) {
        this.drawPixelBubble(ctx, npc.x, npc.y - 48, npc.emote, elapsedSec);
      } else if (
        !this.paused &&
        this.currentPrompt?.kind === 'npc' &&
        this.currentPrompt.targetId === npc.spawn.id
      ) {
        this.drawPixelBubble(ctx, npc.x, npc.y - 48, 'prompt', elapsedSec);
      }
    }

    if (!this.paused && !editing && this.map.interactables) {
      for (const obj of this.map.interactables) {
        if (obj.id.startsWith('for-sale-lot-')) {
          const ox = obj.tx * t;
          const oy = obj.ty * t;
          this.drawPlayerNameTag(ctx, ox, oy - 48, 'VENDE-SE');
          continue;
        }
        if (!obj.minigameId) continue;
        const ox = obj.tx * t;
        const oy = obj.ty * t;
        const isCurrent =
          this.currentPrompt?.kind === 'minigame' && this.currentPrompt.targetId === obj.id;
        if (isCurrent || Math.hypot(this.playerX - ox, this.playerY - oy) < 150) {
          this.drawPixelBubble(ctx, ox, oy - 22, 'game', elapsedSec);
        }
      }
    }

      // Proximity speech bubbles & quick emotes above remote and local players (after lighting for crisp readability)
      if (!cctvActive) {
        for (const rp of this.remotePlayers.values()) {
          if (rp.activeBubbleText && rp.bubbleTimer > 0) {
            this.drawPixelSpeechTextBubble(
              ctx,
              rp.renderX,
              rp.renderY - 48,
              rp.activeBubbleText,
              rp.bubbleTimer
            );
          } else if (rp.activeEmote && rp.emoteTimer > 0) {
            this.drawPixelBubble(ctx, rp.renderX, rp.renderY - 48, rp.activeEmote, elapsedSec);
          }
        }

        if (this.localBubbleText && this.localBubbleTimer > 0) {
          this.drawPixelSpeechTextBubble(
            ctx,
            this.playerX,
            this.playerY - 48,
            this.localBubbleText,
            this.localBubbleTimer
          );
        } else if (this.localEmote && this.localEmoteTimer > 0) {
          this.drawPixelBubble(ctx, this.playerX, this.playerY - 48, this.localEmote, elapsedSec);
        }
      }

      ctx.restore();
    }

    // Vinheta claustrofóbica de FNaF nas bordas da tela durante o Turno Noturno no Escritório
    if (shiftActive && !cctvActive && fnafShift && fnafShift.status === 'running') {
      ctx.save();
      const grad = ctx.createRadialGradient(
        this.viewW * 0.5,
        this.viewH * 0.52,
        Math.min(this.viewW, this.viewH) * 0.25,
        this.viewW * 0.5,
        this.viewH * 0.52,
        Math.max(this.viewW, this.viewH) * 0.72
      );
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.58)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
    }

    // --- Overlays Screen-Space do Turno Noturno FNaF (CCTV Real, Máscara, IT'S ME e Jumpscare) ---
    if (this.map.id === FNAF_MAP_IDS.pizzeria && fnafShift) {
      if (cctvActive) {
        const camRoom = FNAF_ROOMS[this.fnafBridge.gear.selectedCam] ?? FNAF_ROOMS.show_stage;
        const glitching = Boolean(
          (fnafShift.cameraGlitchTimerSec ?? 0) > 0 &&
            fnafShift.cameraGlitchRooms?.includes(camRoom.id)
        );
        renderCctvPixelFilter(ctx, this.viewW, this.viewH, elapsedSec, {
          camCode: camRoom.camCode,
          camName: camRoom.name,
          audioOnly: Boolean(camRoom.audioOnly),
          kitchenActive: fnafShift.kitchenAudioActive,
          videoFault: fnafShift.faults.video,
          gentleMode: this.fnafBridge.gentleMode,
          movementGlitch: glitching,
        });
      } else if (this.fnafBridge.gear.maskOn && fnafShift.status === 'running') {
        // Visor interno da Máscara do Freddy nas bordas da tela
        ctx.save();
        ctx.fillStyle = 'rgba(18, 10, 8, 0.42)';
        ctx.fillRect(0, 0, this.viewW, 38);
        ctx.fillRect(0, this.viewH - 42, this.viewW, 42);
        ctx.fillRect(0, 38, 44, this.viewH - 80);
        ctx.fillRect(this.viewW - 44, 38, 44, this.viewH - 80);
        ctx.strokeStyle = '#522E1A';
        ctx.lineWidth = 6;
        ctx.strokeRect(44, 38, Math.max(20, this.viewW - 88), Math.max(20, this.viewH - 80));
        ctx.restore();
      }

      // Alucinação pixelada "IT'S ME" quando Golden Freddy surge no escritório
      if (fnafShift.goldenFreddyActive && fnafShift.status === 'running') {
        const showFlash = this.fnafBridge.gentleMode
          ? true
          : Math.floor(elapsedSec * 9) % 2 === 0;
        if (showFlash) {
          ctx.save();
          ctx.fillStyle = this.fnafBridge.gentleMode
            ? 'rgba(245, 158, 11, 0.12)'
            : 'rgba(245, 158, 11, 0.2)';
          ctx.fillRect(0, 0, this.viewW, this.viewH);
          ctx.fillStyle = '#FDE68A';
          ctx.font = 'bold 22px "Press Start 2P", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText("IT'S ME", this.viewW / 2, 56);
          ctx.restore();
        }
      }

      // Animação de Jumpscare Pixel-Art no próprio Canvas!
      if (fnafShift.status === 'jumpscare' && fnafShift.jumpscareBy) {
        const prog = Math.min(1, fnafShift.jumpscareTimerSec / 0.95);
        renderAnimatronicJumpscare(
          ctx,
          this.viewW,
          this.viewH,
          fnafShift.jumpscareBy,
          prog,
          this.fnafBridge.gentleMode
        );
      }
    }
  }

  private emitHud(): void {
    if (!this.onHudUpdate) return;
    this.onHudUpdate({
      mapId: this.map.id,
      mapName: this.map.name,
      isIndoor: Boolean(this.map.isIndoor),
      zoom: this.zoom,
      timeOfDay: this.timeOfDay,
      weather: this.weatherSystem.getWeather(),
      jukeboxPlaying: isQuimeJukeboxPlaying(),
      isSeated: this.isSeated,
      playerTileX: Math.floor(this.playerX / this.map.tileSize),
      playerTileY: Math.floor(this.playerY / this.map.tileSize),
      fps: this.fps,
      showDebugHitboxes: this.showDebugHitboxes,
      prompt: this.currentPrompt,
      onlinePlayersInMap: this.remotePlayers.size + 1,
    });
  }

  private readonly loop = (ts: number): void => {
    if (this.disposed) return;
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.frameCount += 1;
    this.hudAccum += dt;
    if (this.hudAccum >= 0.25) {
      this.fps = Math.round(this.frameCount / this.hudAccum);
      this.frameCount = 0;
      this.hudAccum = 0;
      this.emitHud();
    }

    this.update(dt, ts / 1000);
    this.render(ts / 1000);
    this.rafId = requestAnimationFrame(this.loop);
  };
}
