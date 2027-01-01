import type { QuimeMapData, TileRef } from '../types';

const MAP_W = 12;
const MAP_H = 10;
const TILE = 48;

const IA5 = 'Inside_A5';
const IB = 'Inside_B';

const T = {
  black: { sheet: IA5, tx: 0, ty: 0 } satisfies TileRef,
  woodFloor: { sheet: IA5, tx: 1, ty: 2 } satisfies TileRef,
  woodFloorAlt: { sheet: IA5, tx: 2, ty: 2 } satisfies TileRef,
  woodWallTop: { sheet: IA5, tx: 0, ty: 3 } satisfies TileRef,
  woodWall: { sheet: IA5, tx: 1, ty: 3 } satisfies TileRef,
  rug: { sheet: IA5, tx: 1, ty: 13, hue: 145 } satisfies TileRef,
  rugEdge: { sheet: IA5, tx: 0, ty: 13, hue: 145 } satisfies TileRef,
} as const;

function emptyGrid(w: number, h: number): Array<Array<TileRef | null>> {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => null));
}

function buildGround(): Array<Array<TileRef | null>> {
  const g = emptyGrid(MAP_W, MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (y === 0 || x === 0 || x === MAP_W - 1 || (y === MAP_H - 1 && x !== 5 && x !== 6)) {
        g[y][x] = T.black;
      } else if (y === 1) {
        g[y][x] = T.woodWallTop;
      } else if (y === 2) {
        g[y][x] = T.woodWall;
      } else {
        g[y][x] = (x + y) % 4 === 0 ? T.woodFloorAlt : T.woodFloor;
      }
    }
  }
  return g;
}

function buildGroundDetails(): Array<Array<TileRef | null>> {
  const d = emptyGrid(MAP_W, MAP_H);
  for (let x = 4; x <= 7; x++) {
    d[5][x] = x === 4 || x === 7 ? T.rugEdge : T.rug;
    d[6][x] = x === 4 || x === 7 ? T.rugEdge : T.rug;
  }
  d[1][3] = { sheet: IB, tx: 10, ty: 0 };
  d[1][8] = { sheet: IB, tx: 11, ty: 0 };
  return d;
}

/**
 * Molde padrão de interior residencial para as casas individuais dos usuários na Fase 5B (`ownerUid`).
 * Já equipado com Guarda-Roupas (`wardrobe`), Cama (`bed`), Piano/Som (`jukebox`) e Assento (`seat`).
 */
export const CASA_PADRAO_INTERIOR_MAP: QuimeMapData = {
  id: 'casa-padrao-interior',
  mapId: 'casa-padrao-interior',
  ownerUid: null,
  name: 'Casa Modelo (Molde)',
  isIndoor: true,
  width: MAP_W,
  height: MAP_H,
  tileSize: TILE,
  tilesets: [
    { id: 'Inside_A5', kind: 'A5', path: '/assets/quime/tilesets/Inside_A5.png', cols: 8, rows: 16, tileSize: 48 },
    { id: 'Inside_B', kind: 'B', path: '/assets/quime/tilesets/Inside_B.png', cols: 16, rows: 16, tileSize: 48 },
  ],
  ground: buildGround(),
  groundDetails: buildGroundDetails(),
  propsYSort: [
    {
      id: 'molde-bed',
      sheet: IB,
      tx: 8,
      ty: 5,
      tw: 1,
      th: 2,
      x: 1.4,
      y: 2.5,
      hue: 160,
      shadow: true,
      objectAction: 'bed',
      sortYOffset: 88,
      collision: { ox: 4, oy: 26, w: 40, h: 62 },
    },
    {
      id: 'molde-wardrobe',
      sheet: IB,
      tx: 10,
      ty: 1,
      tw: 1,
      th: 2,
      x: 3.2,
      y: 1.2,
      shadow: true,
      objectAction: 'wardrobe',
      sortYOffset: 88,
      collision: { ox: 4, oy: 48, w: 40, h: 40 },
    },
    {
      id: 'molde-mirror',
      sheet: IB,
      tx: 6,
      ty: 14,
      tw: 1,
      th: 2,
      x: 4.5,
      y: 1.25,
      shadow: true,
      sortYOffset: 88,
      collision: { ox: 6, oy: 52, w: 36, h: 32 },
    },
    {
      id: 'molde-bookshelf',
      sheet: IB,
      tx: 14,
      ty: 3,
      tw: 2,
      th: 2,
      x: 6.0,
      y: 1.2,
      sortYOffset: 88,
      collision: { ox: 4, oy: 44, w: 88, h: 42 },
    },
    {
      id: 'molde-piano-jukebox',
      sheet: IB,
      tx: 14,
      ty: 9,
      tw: 2,
      th: 2,
      x: 8.6,
      y: 1.4,
      objectAction: 'jukebox',
      sortYOffset: 88,
      collision: { ox: 4, oy: 44, w: 88, h: 44 },
    },
    {
      id: 'molde-table',
      sheet: IB,
      tx: 4,
      ty: 15,
      tw: 1,
      th: 1,
      x: 8.5,
      y: 5.5,
      shadow: true,
      collision: { ox: 6, oy: 16, w: 36, h: 26 },
    },
    {
      id: 'molde-stool',
      sheet: IB,
      tx: 0,
      ty: 15,
      tw: 1,
      th: 1,
      x: 7.4,
      y: 5.6,
      shadow: true,
      objectAction: 'seat',
      collision: { ox: 8, oy: 16, w: 32, h: 24 },
    },
  ],
  overhead: [],
  collisions: [
    { tx: 1, ty: 1, tw: 10, th: 1.4 },
  ],
  lights: [
    { id: 'molde-light-1', x: 3.5, y: 4.2, radius: 118, hue: 0, intensity: 0.38 },
    { id: 'molde-light-2', x: 8.5, y: 4.5, radius: 118, hue: 25, intensity: 0.36 },
  ],
  portals: [
    {
      id: 'exit-casa-padrao',
      tx: 5,
      ty: 8.85,
      tw: 2,
      th: 0.85,
      targetMapId: 'area-residencial',
      targetTx: 8.5,
      targetTy: 8.65,
      targetDirection: 'down',
      label: 'Sair para Área Residencial',
    },
  ],
  interactables: [
    {
      id: 'int-molde-wardrobe',
      label: 'Abrir Guarda-Roupas',
      tx: 3.7,
      ty: 2.2,
      radiusPx: 78,
      objectAction: 'wardrobe',
      linkedPropId: 'molde-wardrobe',
      lines: [],
    },
    {
      id: 'int-molde-bed',
      label: 'Descansar na Cama',
      tx: 1.9,
      ty: 3.5,
      radiusPx: 78,
      objectAction: 'bed',
      linkedPropId: 'molde-bed',
      lines: [],
    },
    {
      id: 'int-molde-jukebox',
      label: 'Tocar Piano Ambiente',
      tx: 9.6,
      ty: 2.4,
      radiusPx: 80,
      objectAction: 'jukebox',
      linkedPropId: 'molde-piano-jukebox',
      lines: [],
    },
    {
      id: 'int-molde-stool',
      label: 'Sentar na Banqueta',
      tx: 7.9,
      ty: 6.1,
      radiusPx: 64,
      objectAction: 'seat',
      linkedPropId: 'molde-stool',
      lines: [],
    },
  ],
  playerSpawn: {
    tx: 5.5,
    ty: 7.4,
    direction: 'up',
  },
  npcs: [],
};
