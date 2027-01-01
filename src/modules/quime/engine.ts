import {
  composeCharacterWalkSheet,
  getCachedWalkSheet,
} from './characterComposer';
import { getTintedAsset, normalizeHue } from './hueCache';
import {
  buildStaticColliderRects,
  findNearestWalkableTile,
  hasGroundAtTile,
  isPortalTargetValid,
  resolveArrivalTile,
} from './mapIntegrity';
import {
  getCharacterFrameRect,
  getGridTileRect,
  MzAssetBank,
} from './mzAssets';
import type {
  ActiveDialogueState,
  CharacterLayerRecipe,
  CollisionRect,
  DialogueLine,
  Direction,
  InteractionPrompt,
  LiteraryCharacterSummary,
  MapLightObject,
  MapNpcSpawn,
  MapPortal,
  MapPropInstance,
  MinigameId,
  NpcEmoteKind,
  QuimeEditorState,
  QuimeHudState,
  QuimeMapData,
  TimeOfDay,
  ZoomLevel,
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

export interface QuimeEngineOptions {
  canvas: HTMLCanvasElement;
  map: QuimeMapData;
  playerCharacterPath: string;
  playerCharacterIndex: number;
  initialZoom: ZoomLevel;
  initialTimeOfDay: TimeOfDay;
  onHudUpdate?: (hud: QuimeHudState) => void;
  onOpenDialogue?: (dialogue: ActiveDialogueState) => void;
  onOpenMinigame?: (minigameId: MinigameId, label: string) => void;
  onPortalEnter?: (portal: MapPortal) => void;
  onRequestGemmaLine?: (npc: MapNpcSpawn, linked: LiteraryCharacterSummary | undefined, mapName: string, timeOfDay: TimeOfDay) => Promise<string | null>;
  onEditorCellAction?: (tx: number, ty: number, phase: 'down' | 'move', exactX: number, exactY: number) => void;
  onEditorSelect?: (sel: { propId: string | null; lightId: string | null }) => void;
  onEditorDrag?: (drag: EditorDragUpdate) => void;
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
  private readonly onOpenMinigame?: (minigameId: MinigameId, label: string) => void;
  private readonly onPortalEnter?: (portal: MapPortal) => void;
  private readonly onRequestGemmaLine?: QuimeEngineOptions['onRequestGemmaLine'];
  private readonly onEditorCellAction?: QuimeEngineOptions['onEditorCellAction'];
  private readonly onEditorSelect?: QuimeEngineOptions['onEditorSelect'];
  private readonly onEditorDrag?: QuimeEngineOptions['onEditorDrag'];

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
    this.onPortalEnter = options.onPortalEnter;
    this.onRequestGemmaLine = options.onRequestGemmaLine;
    this.onEditorCellAction = options.onEditorCellAction;
    this.onEditorSelect = options.onEditorSelect;
    this.onEditorDrag = options.onEditorDrag;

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
    this.virtualX = 0;
    this.virtualY = 0;
    this.currentPrompt = null;
    this.lastPromptKey = '';
    this.activeDialogueNpcId = null;

    await this.preloadMapAssets(nextMap);
    if (this.disposed) return;

    this.map = nextMap;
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
    this.staticColliders = this.buildStaticColliders();
    this.runtimeNpcs = this.buildRuntimeNpcs();
    if (!this.editorState?.active) {
      this.ensureSafePositions();
    }
    this.emitHud();
  }

  screenToWorld(clientX: number, clientY: number): { wx: number; wy: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      wx: (clientX - rect.left) / this.zoom + Math.round(this.camX),
      wy: (clientY - rect.top) / this.zoom + Math.round(this.camY),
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

  recenter(): void {
    this.centerCameraInstant();
  }

  handleKeyDown(code: string): boolean {
    if (this.paused) return false;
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
    if (code === 'KeyE' || code === 'Space' || code === 'Enter') {
      return this.interact();
    }
    return false;
  }

  handleKeyUp(code: string): void {
    this.keys.delete(code);
  }

  handleCanvasClick(clientX: number, clientY: number): boolean {
    if (this.paused || !this.ready) return false;
    const rect = this.canvas.getBoundingClientRect();
    const wx = (clientX - rect.left) / this.zoom + Math.round(this.camX);
    const wy = (clientY - rect.top) / this.zoom + Math.round(this.camY);

    for (const npc of this.runtimeNpcs) {
      const distClick = Math.hypot(wx - npc.x, wy - (npc.y - 24));
      const distPlayer = Math.hypot(this.playerX - npc.x, this.playerY - npc.y);
      if (distClick < 34 && distPlayer < 96) {
        this.openNpcDialogue(npc);
        return true;
      }
    }

    if (this.map.interactables) {
      const t = this.map.tileSize;
      for (const obj of this.map.interactables) {
        const ox = obj.tx * t;
        const oy = obj.ty * t;
        if (Math.hypot(wx - ox, wy - oy) < 40 && Math.hypot(this.playerX - ox, this.playerY - oy) < obj.radiusPx + 24) {
          if (obj.minigameId && this.onOpenMinigame) {
            this.onOpenMinigame(obj.minigameId, obj.label);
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
        }
      }
    }
    return false;
  }

  clearKeys(): void {
    this.keys.clear();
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

    const baseState: ActiveDialogueState = {
      npcId: npc.spawn.id,
      speaker,
      face: npc.spawn.face,
      fallbackAvatarUrl: linked?.avatarUrl,
      lines: finalLines,
      index: 0,
      sourceBadge: linked ? 'ficha' : undefined,
    };

    this.onOpenDialogue(baseState);

    // Gancho opcional do Gemma local (assíncrono; não bloqueia se offline)
    if (this.onRequestGemmaLine) {
      void this.onRequestGemmaLine(npc.spawn, linked, this.map.name, this.timeOfDay).then((line) => {
        if (!line || this.disposed || this.activeDialogueNpcId !== npc.spawn.id) return;
        this.onOpenDialogue?.({
          ...baseState,
          lines: [{ text: line, emote: npc.spawn.defaultEmote }],
          index: 0,
          sourceBadge: 'gemma',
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

    if (prompt.kind === 'minigame' && prompt.minigameId) {
      if (this.onOpenMinigame) {
        this.onOpenMinigame(prompt.minigameId, prompt.label);
        return true;
      }
      return false;
    }

    if (prompt.kind === 'object') {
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
    const worldW = this.map.width * this.map.tileSize;
    const worldH = this.map.height * this.map.tileSize;
    const visibleW = this.viewW / this.zoom;
    const visibleH = this.viewH / this.zoom;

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
        if (o.minigameId) {
          return {
            kind: 'minigame',
            label: `Jogar ${o.label}`,
            targetId: o.id,
            minigameId: o.minigameId,
          };
        }
        return { kind: 'object', label: o.label, targetId: o.id };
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

    this.updateNpcs(dt);

    if (!this.paused) {
      let inputX = this.virtualX;
      let inputY = this.virtualY;

      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputY -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputY += 1;

      if (inputX !== 0 || inputY !== 0) {
        const invLen = 1 / Math.hypot(inputX, inputY);
        this.movePlayerWithSlide(
          inputX * invLen * PLAYER_SPEED_PX_PER_SEC * dt,
          inputY * invLen * PLAYER_SPEED_PX_PER_SEC * dt
        );
        this.isMoving = true;
        this.walkTimer += dt * 7.2;
        this.playerDir = directionFromDelta(inputX, inputY);
        this.checkAutoPortal();
      } else {
        this.isMoving = false;
        this.walkTimer = 0;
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

  private drawTileLayer(ctx: CanvasRenderingContext2D, layer: QuimeMapData['ground']): void {
    const t = this.map.tileSize;
    const minCol = Math.max(0, Math.floor(this.camX / t) - 1);
    const maxCol = Math.min(this.map.width - 1, Math.ceil((this.camX + this.viewW / this.zoom) / t) + 1);
    const minRow = Math.max(0, Math.floor(this.camY / t) - 1);
    const maxRow = Math.min(this.map.height - 1, Math.ceil((this.camY + this.viewH / this.zoom) / t) + 1);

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

    const src = getTintedAsset(`ts:${prop.sheet}`, asset.source, prop.hue);
    const r = getGridTileRect(prop.tx, prop.ty, prop.tw, prop.th, t);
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

  private drawLighting(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
    const worldW = this.map.width * this.map.tileSize;
    const worldH = this.map.height * this.map.tileSize;
    const lights = this.resolveMapLights();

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

    ctx.fillStyle = this.map.isIndoor
      ? '#120e0b'
      : this.timeOfDay === 'noite'
        ? '#091024'
        : this.timeOfDay === 'tarde'
          ? '#2c1f1a'
          : '#182419';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    if (!this.ready) return;

    const camX = Math.round(this.camX);
    const camY = Math.round(this.camY);

    ctx.save();
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-camX, -camY);

    this.drawTileLayer(ctx, this.map.ground);
    this.drawTileLayer(ctx, this.map.groundDetails);

    const drawables: DrawableItem[] = [];
    const t = this.map.tileSize;

    for (const prop of this.map.propsYSort) {
      const sortY = prop.y * t + (prop.sortYOffset ?? prop.th * t);
      drawables.push({
        sortY,
        draw: (c) => this.drawProp(c, prop),
      });
    }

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

    const animStep: 0 | 1 | 2 = this.isMoving
      ? WALK_CYCLE[Math.floor(this.walkTimer) % WALK_CYCLE.length]
      : 1;

    drawables.push({
      sortY: this.playerY,
      draw: (c) =>
        this.drawCharacter(
          c,
          this.playerPath,
          this.playerIndex,
          undefined,
          this.playerX,
          this.playerY,
          this.playerDir,
          animStep,
          this.playerHue,
          this.playerSaturation,
          this.playerRecipe
        ),
    });

    drawables.sort((a, b) => a.sortY - b.sortY);
    for (let i = 0; i < drawables.length; i++) {
      drawables[i].draw(ctx);
    }

    for (const item of this.map.overhead) {
      const asset = this.assets.getTileset(item.sheet);
      if (!asset) continue;
      const src = getTintedAsset(`ts:${item.sheet}`, asset.source, item.hue);
      const r = getGridTileRect(item.tx, item.ty, item.tw, item.th, t);
      ctx.drawImage(src, r.sx, r.sy, r.sw, r.sh, item.x * t, item.y * t, item.tw * t, item.th * t);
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

    ctx.restore();
  }

  private emitHud(): void {
    if (!this.onHudUpdate) return;
    this.onHudUpdate({
      mapId: this.map.id,
      mapName: this.map.name,
      zoom: this.zoom,
      timeOfDay: this.timeOfDay,
      playerTileX: Math.floor(this.playerX / this.map.tileSize),
      playerTileY: Math.floor(this.playerY / this.map.tileSize),
      fps: this.fps,
      showDebugHitboxes: this.showDebugHitboxes,
      prompt: this.currentPrompt,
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
