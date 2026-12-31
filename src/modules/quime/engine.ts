import {
  getCharacterFrameRect,
  getGridTileRect,
  MzAssetBank,
} from './mzAssets';
import type {
  ActiveDialogueState,
  CollisionRect,
  Direction,
  InteractionPrompt,
  MapPortal,
  MapPropInstance,
  QuimeHudState,
  QuimeMapData,
  TimeOfDay,
  ZoomLevel,
} from './types';

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  radius: number;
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
  onPortalEnter?: (portal: MapPortal) => void;
}

const PLAYER_SPEED_PX_PER_SEC = 168;
const FOOT_HITBOX_W = 22;
const FOOT_HITBOX_H = 12;
const WALK_CYCLE: ReadonlyArray<0 | 1 | 2> = [1, 0, 1, 2];

export class QuimeEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly assets = new MzAssetBank();
  private readonly playerPath: string;
  private readonly playerIndex: number;
  private readonly onHudUpdate?: (hud: QuimeHudState) => void;
  private readonly onOpenDialogue?: (dialogue: ActiveDialogueState) => void;
  private readonly onPortalEnter?: (portal: MapPortal) => void;

  private map: QuimeMapData;
  private colliders: CollisionRect[] = [];
  private fireflies: Firefly[] = [];

  private zoom: ZoomLevel;
  private timeOfDay: TimeOfDay;
  private showDebugHitboxes = false;
  private paused = false;
  private ready = false;
  private disposed = false;
  private portalCooldown = 0;
  private lastPromptKey = '';

  private rafId: number | null = null;
  private lastTs = 0;
  private hudAccum = 0;
  private frameCount = 0;
  private fps = 60;

  // Player state (x, y represent the foot center in world pixels)
  private playerX: number;
  private playerY: number;
  private playerDir: Direction;
  private walkTimer = 0;
  private isMoving = false;

  // Virtual mobile D-pad vector
  private virtualX = 0;
  private virtualY = 0;

  // Camera state (top-left in world pixels, before zoom)
  private camX = 0;
  private camY = 0;
  private camInitialized = false;

  // Viewport logical CSS pixels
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
    this.onPortalEnter = options.onPortalEnter;

    this.playerX = (this.map.playerSpawn.tx + 0.5) * this.map.tileSize;
    this.playerY = (this.map.playerSpawn.ty + 0.5) * this.map.tileSize;
    this.playerDir = this.map.playerSpawn.direction;

    this.colliders = this.buildColliders();
    this.fireflies = this.createFireflies(26);
  }

  private buildColliders(): CollisionRect[] {
    const t = this.map.tileSize;
    const list: CollisionRect[] = [];

    for (const c of this.map.collisions) {
      list.push({
        x: c.tx * t,
        y: c.ty * t,
        w: c.tw * t,
        h: c.th * t,
      });
    }

    for (const prop of this.map.propsYSort) {
      if (!prop.collision) continue;
      list.push({
        x: prop.x * t + prop.collision.ox,
        y: prop.y * t + prop.collision.oy,
        w: prop.collision.w,
        h: prop.collision.h,
      });
    }

    for (const npc of this.map.npcs) {
      list.push({
        x: npc.x - 10,
        y: npc.y - 6,
        w: 20,
        h: 12,
      });
    }

    return list;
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
      ...map.npcs.map((npc) =>
        this.assets.loadCharacter(npc.character.path, npc.character.isSingle)
      ),
    ];
    await Promise.all(tasks);
  }

  async start(): Promise<void> {
    await this.preloadMapAssets(this.map);
    if (this.disposed) return;

    this.ready = true;
    this.centerCameraInstant();
    this.lastTs = performance.now();
    this.emitHud();
    this.rafId = requestAnimationFrame(this.loop);
  }

  async switchMap(
    nextMap: QuimeMapData,
    spawnTx: number,
    spawnTy: number,
    spawnDir: Direction
  ): Promise<void> {
    this.ready = false;
    this.keys.clear();
    this.virtualX = 0;
    this.virtualY = 0;
    this.currentPrompt = null;
    this.lastPromptKey = '';

    await this.preloadMapAssets(nextMap);
    if (this.disposed) return;

    this.map = nextMap;
    this.playerX = (spawnTx + 0.5) * nextMap.tileSize;
    this.playerY = (spawnTy + 0.5) * nextMap.tileSize;
    this.playerDir = spawnDir;
    this.colliders = this.buildColliders();
    this.fireflies = this.createFireflies(26);
    this.portalCooldown = 0.7;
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

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.virtualX = 0;
      this.virtualY = 0;
      this.isMoving = false;
    }
  }

  setVirtualDirection(dx: number, dy: number): void {
    this.virtualX = dx;
    this.virtualY = dy;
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

  clearKeys(): void {
    this.keys.clear();
    this.virtualX = 0;
    this.virtualY = 0;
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
      const npc = this.map.npcs.find((n) => n.id === prompt.targetId);
      if (npc && npc.dialogue && npc.dialogue.length > 0 && this.onOpenDialogue) {
        this.onOpenDialogue({
          speaker: npc.name,
          face: npc.face,
          lines: npc.dialogue,
          index: 0,
        });
        return true;
      }
      return false;
    }

    if (prompt.kind === 'object') {
      const obj = this.map.interactables?.find((o) => o.id === prompt.targetId);
      if (obj && obj.lines.length > 0 && this.onOpenDialogue) {
        this.onOpenDialogue({
          speaker: obj.speaker ?? obj.label,
          lines: obj.lines,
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

  private intersectsAny(rect: CollisionRect): boolean {
    const worldW = this.map.width * this.map.tileSize;
    const worldH = this.map.height * this.map.tileSize;

    if (
      rect.x < 4 ||
      rect.y < 4 ||
      rect.x + rect.w > worldW - 4 ||
      rect.y + rect.h > worldH - 4
    ) {
      return true;
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (
        rect.x < c.x + c.w &&
        rect.x + rect.w > c.x &&
        rect.y < c.y + c.h &&
        rect.y + rect.h > c.y
      ) {
        return true;
      }
    }
    return false;
  }

  private moveWithSlide(dx: number, dy: number): void {
    const tryAxisX = (deltaX: number): boolean => {
      if (deltaX === 0) return false;
      const next = this.playerX + deltaX;
      if (!this.intersectsAny(this.getFootRect(next, this.playerY))) {
        this.playerX = next;
        return true;
      }
      return false;
    };

    const tryAxisY = (deltaY: number): boolean => {
      if (deltaY === 0) return false;
      const next = this.playerY + deltaY;
      if (!this.intersectsAny(this.getFootRect(this.playerX, next))) {
        this.playerY = next;
        return true;
      }
      return false;
    };

    tryAxisX(dx);
    tryAxisY(dy);

    const nudge = Math.abs(dx || dy) * 0.6;
    if (dx !== 0 && dy === 0) {
      const blocked = this.intersectsAny(this.getFootRect(this.playerX + Math.sign(dx) * 2, this.playerY));
      if (blocked) {
        if (!this.intersectsAny(this.getFootRect(this.playerX + Math.sign(dx) * 2, this.playerY - 10))) {
          tryAxisY(-nudge);
        } else if (!this.intersectsAny(this.getFootRect(this.playerX + Math.sign(dx) * 2, this.playerY + 10))) {
          tryAxisY(nudge);
        }
      }
    } else if (dy !== 0 && dx === 0) {
      const blocked = this.intersectsAny(this.getFootRect(this.playerX, this.playerY + Math.sign(dy) * 2));
      if (blocked) {
        if (!this.intersectsAny(this.getFootRect(this.playerX - 10, this.playerY + Math.sign(dy) * 2))) {
          tryAxisX(-nudge);
        } else if (!this.intersectsAny(this.getFootRect(this.playerX + 10, this.playerY + Math.sign(dy) * 2))) {
          tryAxisX(nudge);
        }
      }
    }
  }

  private detectInteractionPrompt(): InteractionPrompt | null {
    const t = this.map.tileSize;

    // 1. Nearby portal
    if (this.map.portals) {
      for (const p of this.map.portals) {
        const cx = (p.tx + p.tw / 2) * t;
        const cy = (p.ty + p.th / 2) * t;
        const dist = Math.hypot(this.playerX - cx, this.playerY - cy);
        if (dist < 46) {
          return { kind: 'portal', label: p.label, targetId: p.id };
        }
      }
    }

    // 2. Nearby NPC
    let closestNpc: { id: string; name: string; dist: number } | null = null;
    for (const npc of this.map.npcs) {
      if (!npc.dialogue?.length) continue;
      const dist = Math.hypot(this.playerX - npc.x, this.playerY - npc.y);
      if (dist < 62 && (!closestNpc || dist < closestNpc.dist)) {
        closestNpc = { id: npc.id, name: npc.name, dist };
      }
    }
    if (closestNpc) {
      return { kind: 'npc', label: `Falar com ${closestNpc.name}`, targetId: closestNpc.id };
    }

    // 3. Nearby inspectable object
    if (this.map.interactables) {
      for (const obj of this.map.interactables) {
        const dist = Math.hypot(this.playerX - obj.tx * t, this.playerY - obj.ty * t);
        if (dist < obj.radiusPx) {
          return { kind: 'object', label: obj.label, targetId: obj.id };
        }
      }
    }

    return null;
  }

  private checkAutoPortal(): void {
    if (this.portalCooldown > 0 || !this.map.portals || !this.onPortalEnter) return;
    const t = this.map.tileSize;
    const pRect = this.getFootRect(this.playerX, this.playerY);

    for (const p of this.map.portals) {
      const px = p.tx * t;
      const py = p.ty * t;
      const pw = p.tw * t;
      const ph = p.th * t;
      if (
        pRect.x < px + pw &&
        pRect.x + pRect.w > px &&
        pRect.y < py + ph &&
        pRect.y + pRect.h > py
      ) {
        this.portalCooldown = 0.85;
        this.onPortalEnter(p);
        return;
      }
    }
  }

  private update(dt: number, elapsedSec: number): void {
    if (this.portalCooldown > 0) {
      this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    }

    if (!this.paused) {
      let inputX = this.virtualX;
      let inputY = this.virtualY;

      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputY -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputY += 1;

      if (inputX !== 0 || inputY !== 0) {
        const invLen = 1 / Math.hypot(inputX, inputY);
        const vx = inputX * invLen * PLAYER_SPEED_PX_PER_SEC * dt;
        const vy = inputY * invLen * PLAYER_SPEED_PX_PER_SEC * dt;
        this.moveWithSlide(vx, vy);
        this.isMoving = true;
        this.walkTimer += dt * 7.2;

        if (Math.abs(inputY) >= Math.abs(inputX)) {
          this.playerDir = inputY < 0 ? 'up' : 'down';
        } else {
          this.playerDir = inputX < 0 ? 'left' : 'right';
        }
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

    // Smooth camera lerp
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

    // Update ambient fireflies when outdoors at night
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
        const r = getGridTileRect(ref.tx, ref.ty, 1, 1, t);
        ctx.drawImage(asset.source, r.sx, r.sy, r.sw, r.sh, col * t, row * t, t, t);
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

    const r = getGridTileRect(prop.tx, prop.ty, prop.tw, prop.th, t);
    ctx.drawImage(asset.source, r.sx, r.sy, r.sw, r.sh, dx, dy, dw, dh);
  }

  private drawCharacter(
    ctx: CanvasRenderingContext2D,
    path: string,
    index: number,
    isSingle: boolean | undefined,
    footX: number,
    footY: number,
    direction: Direction,
    animStep: 0 | 1 | 2
  ): void {
    const asset = this.assets.getCharacter(path);
    if (!asset) return;

    ctx.fillStyle = 'rgba(15, 22, 14, 0.28)';
    ctx.beginPath();
    ctx.ellipse(Math.round(footX), Math.round(footY - 2), 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const r = getCharacterFrameRect(asset, { path, index, isSingle }, direction, animStep);
    const dx = Math.round(footX - r.sw / 2);
    const dy = Math.round(footY - r.sh + 3);
    ctx.drawImage(asset.source, r.sx, r.sy, r.sw, r.sh, dx, dy, r.sw, r.sh);
  }

  private drawLighting(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
    const worldW = this.map.width * this.map.tileSize;
    const worldH = this.map.height * this.map.tileSize;
    const t = this.map.tileSize;
    const lights = this.map.lightSources ?? [];

    if (this.map.isIndoor) {
      // Subtle cozy ambient warmth indoors at all times (slightly dimmer at night)
      ctx.fillStyle =
        this.timeOfDay === 'noite'
          ? 'rgba(18, 16, 36, 0.28)'
          : this.timeOfDay === 'tarde'
            ? 'rgba(244, 152, 68, 0.14)'
            : 'rgba(255, 244, 214, 0.05)';
      ctx.fillRect(0, 0, worldW, worldH);

      if (lights.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const [lx, ly] of lights) {
          const gx = lx * t;
          const gy = ly * t;
          const pulse = 1 + Math.sin(elapsedSec * 3.1 + lx) * 0.05;
          const radius = this.timeOfDay === 'noite' ? 120 * pulse : 86 * pulse;
          const grad = ctx.createRadialGradient(gx, gy, 6, gx, gy, radius);
          grad.addColorStop(0, 'rgba(255, 200, 108, 0.34)');
          grad.addColorStop(0.55, 'rgba(255, 162, 74, 0.12)');
          grad.addColorStop(1, 'rgba(255, 148, 56, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(gx, gy, radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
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
      return;
    }

    ctx.fillStyle = 'rgba(12, 22, 58, 0.56)';
    ctx.fillRect(0, 0, worldW, worldH);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [lx, ly] of lights) {
      const gx = lx * t;
      const gy = ly * t;
      const pulse = 1 + Math.sin(elapsedSec * 2.4 + lx) * 0.04;
      const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, 92 * pulse);
      grad.addColorStop(0, 'rgba(255, 212, 118, 0.42)');
      grad.addColorStop(0.5, 'rgba(255, 178, 86, 0.16)');
      grad.addColorStop(1, 'rgba(255, 160, 64, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, 92 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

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

    // 0. Ground & 1. Ground details
    this.drawTileLayer(ctx, this.map.ground);
    this.drawTileLayer(ctx, this.map.groundDetails);

    // 2. Real Y-Sorting layer
    const drawables: DrawableItem[] = [];
    const t = this.map.tileSize;

    for (const prop of this.map.propsYSort) {
      const sortY = prop.y * t + (prop.sortYOffset ?? prop.th * t);
      drawables.push({
        sortY,
        draw: (c) => this.drawProp(c, prop),
      });
    }

    for (const npc of this.map.npcs) {
      drawables.push({
        sortY: npc.y,
        draw: (c) =>
          this.drawCharacter(
            c,
            npc.character.path,
            npc.character.index,
            npc.character.isSingle,
            npc.x,
            npc.y,
            npc.direction,
            1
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
          animStep
        ),
    });

    drawables.sort((a, b) => a.sortY - b.sortY);
    for (let i = 0; i < drawables.length; i++) {
      drawables[i].draw(ctx);
    }

    // 3. Overhead layer
    for (const item of this.map.overhead) {
      const asset = this.assets.getTileset(item.sheet);
      if (!asset) continue;
      const r = getGridTileRect(item.tx, item.ty, item.tw, item.th, t);
      ctx.drawImage(asset.source, r.sx, r.sy, r.sw, r.sh, item.x * t, item.y * t, item.tw * t, item.th * t);
    }

    // Optional debug hitboxes + portal markers
    if (this.showDebugHitboxes) {
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.fillStyle = 'rgba(248, 113, 113, 0.16)';
      ctx.lineWidth = 1;
      for (const c of this.colliders) {
        ctx.fillRect(c.x, c.y, c.w, c.h);
        ctx.strokeRect(c.x, c.y, c.w, c.h);
      }
      if (this.map.portals) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        for (const p of this.map.portals) {
          ctx.fillRect(p.tx * t, p.ty * t, p.tw * t, p.th * t);
          ctx.strokeRect(p.tx * t, p.ty * t, p.tw * t, p.th * t);
        }
      }
      const pRect = this.getFootRect(this.playerX, this.playerY);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.95)';
      ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
      ctx.fillRect(pRect.x, pRect.y, pRect.w, pRect.h);
      ctx.strokeRect(pRect.x, pRect.y, pRect.w, pRect.h);
    }

    // 4. Time-of-day / indoor lighting
    this.drawLighting(ctx, elapsedSec);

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
