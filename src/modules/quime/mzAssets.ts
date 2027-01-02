import {
  FAZBEAR_TILESET_ID,
  FAZBEAR_TILESET_PIXEL_SIZE,
  FAZBEAR_TILESET_VIRTUAL_PATH,
  getFazbearTilesetCanvas,
  getFazbearTilesetDataUrl,
} from './fnaf/fazbearTileset';
import type {
  Direction,
  MzAutotileSpec,
  MzCharacterRef,
  MzFacesetRef,
  MzGridTilesetSpec,
} from './types';

export function resolveTilesetPreviewUrl(spec: MzGridTilesetSpec): string {
  if (spec.id === FAZBEAR_TILESET_ID || spec.path === FAZBEAR_TILESET_VIRTUAL_PATH) {
    return getFazbearTilesetDataUrl();
  }
  return spec.path;
}

export const MZ_TILE_SIZE = 48;
export const MZ_FACE_SIZE = 144;
export const MZ_FACE_COLS = 4;
export const MZ_FACE_ROWS = 2;

const DIRECTION_ROW: Record<Direction, number> = {
  down: 0,
  left: 1,
  right: 2,
  up: 3,
};

export interface LoadedImageAsset {
  source: HTMLImageElement | HTMLCanvasElement;
  width: number;
  height: number;
  isFallback: boolean;
}

export interface SpriteRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Interface reservada para futura implementação de autotiles A1–A4 na Fase 2.
 */
export interface AutotileResolver {
  readonly spec: MzAutotileSpec;
  resolveTile(bitmask: number, animFrame: number): SpriteRect;
}

/**
 * Detecta se o arquivo de personagem segue a convenção individual `$nome.png` do RPG Maker MZ.
 */
export function isSingleCharacterSheet(path: string, explicitFlag?: boolean): boolean {
  if (explicitFlag !== undefined) return explicitFlag;
  const fileName = path.split('/').pop() ?? '';
  return fileName.startsWith('$') || fileName.startsWith('!$');
}

/**
 * Calcula o recorte de frame de um sprite de personagem do RPG Maker MZ.
 * - Folha individual `$nome.png`: grade 3×4 (144×192px típico)
 * - Folha padrão de 8 personagens: grade 12×8 (576×384px típico)
 */
export function getCharacterFrameRect(
  asset: LoadedImageAsset,
  character: MzCharacterRef,
  direction: Direction,
  animStep: 0 | 1 | 2
): SpriteRect {
  const single = isSingleCharacterSheet(character.path, character.isSingle);
  const colsPerChar = 3;
  const rowsPerChar = 4;

  const totalCols = single ? colsPerChar : 12;
  const totalRows = single ? rowsPerChar : 8;

  const fw = asset.width / totalCols;
  const fh = asset.height / totalRows;

  const clampedIndex = single ? 0 : Math.max(0, Math.min(7, character.index));
  const blockCol = single ? 0 : clampedIndex % 4;
  const blockRow = single ? 0 : Math.floor(clampedIndex / 4);

  const row = DIRECTION_ROW[direction];
  const sx = (blockCol * colsPerChar + animStep) * fw;
  const sy = (blockRow * rowsPerChar + row) * fh;

  return { sx, sy, sw: fw, sh: fh };
}

/**
 * Helper tipado para recorte de Facesets do RPG Maker MZ (576×288px, grade 4×2 de 144×144px).
 * Pronto para uso nos diálogos da Fase 2.
 */
export function getFacesetRect(face: MzFacesetRef): SpriteRect {
  const clamped = Math.max(0, Math.min(MZ_FACE_COLS * MZ_FACE_ROWS - 1, face.index));
  const col = clamped % MZ_FACE_COLS;
  const row = Math.floor(clamped / MZ_FACE_COLS);
  return {
    sx: col * MZ_FACE_SIZE,
    sy: row * MZ_FACE_SIZE,
    sw: MZ_FACE_SIZE,
    sh: MZ_FACE_SIZE,
  };
}

/**
 * Recorta um tile de folhas em grade direta (A5, B, C, D e E).
 */
export function getGridTileRect(
  tx: number,
  ty: number,
  tw = 1,
  th = 1,
  tileSize = MZ_TILE_SIZE
): SpriteRect {
  return {
    sx: tx * tileSize,
    sy: ty * tileSize,
    sw: tw * tileSize,
    sh: th * tileSize,
  };
}

function createFallbackCanvas(width: number, height: number, label: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(48, width);
  canvas.height = Math.max(48, height);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = label.includes('character') ? '#d9a066' : '#5f8d4e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    for (let y = 0; y < canvas.height; y += MZ_TILE_SIZE) {
      for (let x = 0; x < canvas.width; x += MZ_TILE_SIZE) {
        ctx.strokeRect(x + 1, y + 1, MZ_TILE_SIZE - 2, MZ_TILE_SIZE - 2);
      }
    }
  }
  return canvas;
}

function loadImage(path: string, fallbackWidth: number, fallbackHeight: number): Promise<LoadedImageAsset> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || fallbackWidth,
        height: img.naturalHeight || fallbackHeight,
        isFallback: false,
      });
    };
    img.onerror = () => {
      resolve({
        source: createFallbackCanvas(fallbackWidth, fallbackHeight, path),
        width: fallbackWidth,
        height: fallbackHeight,
        isFallback: true,
      });
    };
    img.src = path;
  });
}

export class MzAssetBank {
  private readonly tilesets = new Map<string, LoadedImageAsset>();
  private readonly characters = new Map<string, LoadedImageAsset>();
  private readonly faces = new Map<string, LoadedImageAsset>();
  private readonly pending = new Map<string, Promise<LoadedImageAsset>>();

  async loadTileset(spec: MzGridTilesetSpec): Promise<LoadedImageAsset> {
    const cached = this.tilesets.get(spec.id);
    if (cached) return cached;

    if (spec.id === FAZBEAR_TILESET_ID || spec.path === FAZBEAR_TILESET_VIRTUAL_PATH) {
      const procedural = getFazbearTilesetCanvas();
      const asset: LoadedImageAsset = procedural
        ? {
            source: procedural,
            width: FAZBEAR_TILESET_PIXEL_SIZE,
            height: FAZBEAR_TILESET_PIXEL_SIZE,
            isFallback: false,
          }
        : {
            source: createFallbackCanvas(
              FAZBEAR_TILESET_PIXEL_SIZE,
              FAZBEAR_TILESET_PIXEL_SIZE,
              spec.id
            ),
            width: FAZBEAR_TILESET_PIXEL_SIZE,
            height: FAZBEAR_TILESET_PIXEL_SIZE,
            isFallback: true,
          };
      this.tilesets.set(spec.id, asset);
      return asset;
    }

    const key = `ts:${spec.id}`;
    let promise = this.pending.get(key);
    if (!promise) {
      promise = loadImage(spec.path, spec.cols * spec.tileSize, spec.rows * spec.tileSize).then((asset) => {
        this.tilesets.set(spec.id, asset);
        this.pending.delete(key);
        return asset;
      });
      this.pending.set(key, promise);
    }
    return promise;
  }

  async loadCharacter(path: string, isSingle?: boolean): Promise<LoadedImageAsset> {
    const cached = this.characters.get(path);
    if (cached) return cached;
    const key = `ch:${path}`;
    let promise = this.pending.get(key);
    if (!promise) {
      const single = isSingleCharacterSheet(path, isSingle);
      promise = loadImage(path, single ? 144 : 576, single ? 192 : 384).then((asset) => {
        this.characters.set(path, asset);
        this.pending.delete(key);
        return asset;
      });
      this.pending.set(key, promise);
    }
    return promise;
  }

  async loadFaceset(path: string): Promise<LoadedImageAsset> {
    const cached = this.faces.get(path);
    if (cached) return cached;
    const key = `fc:${path}`;
    let promise = this.pending.get(key);
    if (!promise) {
      promise = loadImage(path, 576, 288).then((asset) => {
        this.faces.set(path, asset);
        this.pending.delete(key);
        return asset;
      });
      this.pending.set(key, promise);
    }
    return promise;
  }

  getTileset(id: string): LoadedImageAsset | undefined {
    return this.tilesets.get(id);
  }

  getCharacter(path: string): LoadedImageAsset | undefined {
    return this.characters.get(path);
  }

  getFaceset(path: string): LoadedImageAsset | undefined {
    return this.faces.get(path);
  }
}
