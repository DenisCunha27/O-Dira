import type { MapPropInstance, QuimeMapData, TileRef } from '../types';

const MAP_W = 14;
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
  rugViolet: { sheet: IA5, tx: 1, ty: 13, hue: 265 } satisfies TileRef,
  rugVioletEdge: { sheet: IA5, tx: 0, ty: 13, hue: 265 } satisfies TileRef,
} as const;

function emptyGrid(w: number, h: number): Array<Array<TileRef | null>> {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => null));
}

function buildGround(): Array<Array<TileRef | null>> {
  const g = emptyGrid(MAP_W, MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (y === 0 || y === MAP_H - 1 || x === 0 || x === MAP_W - 1) {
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
  g[8][6] = T.woodFloorAlt;
  g[8][7] = T.woodFloorAlt;
  return g;
}

function buildGroundDetails(): Array<Array<TileRef | null>> {
  const d = emptyGrid(MAP_W, MAP_H);

  // Tapete aconchegante com Hue Shift lilás/lavanda
  for (let x = 4; x <= 9; x++) {
    d[5][x] = x === 4 || x === 9 ? T.rugVioletEdge : T.rugViolet;
    d[6][x] = x === 4 || x === 9 ? T.rugVioletEdge : T.rugViolet;
  }

  // Quadros de arte e janelas com cortinas (substituindo o antigo Estúdio Visual)
  d[1][3] = { sheet: IB, tx: 10, ty: 0 };
  d[1][4] = { sheet: IB, tx: 11, ty: 0 };
  d[1][6] = { sheet: IB, tx: 12, ty: 0 };
  d[1][9] = { sheet: IB, tx: 14, ty: 0 };
  d[2][2] = { sheet: IB, tx: 2, ty: 8, hue: 250 };
  d[2][11] = { sheet: IB, tx: 3, ty: 8, hue: 250 };

  return d;
}

function buildProps(): MapPropInstance[] {
  return [
    // Cama aconchegante da personagem (lençol lilás via Hue Shift)
    {
      id: 'char-bed',
      sheet: IB,
      tx: 8,
      ty: 5,
      tw: 1,
      th: 2,
      x: 1.4,
      y: 2.7,
      hue: 65,
      sortYOffset: 88,
      shadow: true,
      collision: { ox: 4, oy: 24, w: 40, h: 64 },
    },
    // Estante de cadernos, tintas e livros
    {
      id: 'char-bookshelf',
      sheet: IB,
      tx: 14,
      ty: 3,
      tw: 2,
      th: 2,
      x: 3.1,
      y: 1.2,
      sortYOffset: 88,
      collision: { ox: 2, oy: 40, w: 92, h: 44 },
    },
    // Espelho dourado de corpo inteiro (herança afetiva do antigo Estúdio Visual!)
    {
      id: 'char-mirror',
      sheet: IB,
      tx: 6,
      ty: 14,
      tw: 1,
      th: 2,
      x: 6.5,
      y: 1.3,
      sortYOffset: 88,
      shadow: true,
      collision: { ox: 6, oy: 52, w: 36, h: 32 },
    },
    // Estante de pelúcias e colecionáveis
    {
      id: 'char-plush-shelf',
      sheet: IB,
      tx: 10,
      ty: 3,
      tw: 1,
      th: 2,
      x: 8.3,
      y: 1.2,
      sortYOffset: 88,
      collision: { ox: 2, oy: 40, w: 44, h: 44 },
    },
    // Lareira lateral
    {
      id: 'char-fireplace',
      sheet: IB,
      tx: 14,
      ty: 7,
      tw: 2,
      th: 2,
      x: 10.4,
      y: 1.2,
      sortYOffset: 90,
      collision: { ox: 4, oy: 48, w: 88, h: 40 },
    },
    // Escrivaninha / Mesa de desenho ampla
    {
      id: 'drawing-desk',
      sheet: IB,
      tx: 0,
      ty: 14,
      tw: 2,
      th: 1,
      x: 2.0,
      y: 6.5,
      sortYOffset: 44,
      shadow: true,
      collision: { ox: 4, oy: 12, w: 88, h: 30 },
    },
    // Banqueta da escrivaninha
    {
      id: 'desk-stool',
      sheet: IB,
      tx: 1,
      ty: 15,
      tw: 1,
      th: 1,
      x: 2.5,
      y: 7.4,
      hue: 260,
      shadow: true,
    },
    // Mesinha central com flores
    {
      id: 'center-flowers',
      sheet: IB,
      tx: 4,
      ty: 15,
      tw: 1,
      th: 1,
      x: 6.5,
      y: 5.2,
      hue: 310,
      shadow: true,
      collision: { ox: 4, oy: 12, w: 40, h: 30 },
    },
  ];
}

export const CASA_PERSONAGEM_MAP: QuimeMapData = {
  id: 'casa-personagem-interior',
  name: 'Casa da Personagem',
  isIndoor: true,
  lightSources: [
    [11.4, 2.6],
    [3.0, 6.6],
    [7.0, 5.4],
  ],
  width: MAP_W,
  height: MAP_H,
  tileSize: TILE,
  tilesets: [
    { id: IA5, kind: 'A5', path: '/assets/quime/tilesets/Inside_A5.png', cols: 8, rows: 16, tileSize: TILE },
    { id: IB, kind: 'B', path: '/assets/quime/tilesets/Inside_B.png', cols: 16, rows: 16, tileSize: TILE },
  ],
  ground: buildGround(),
  groundDetails: buildGroundDetails(),
  propsYSort: buildProps(),
  overhead: [],
  collisions: [
    { tx: 0, ty: 0, tw: MAP_W, th: 2.7 },
    { tx: 0, ty: 0, tw: 1, th: MAP_H },
    { tx: MAP_W - 1, ty: 0, tw: 1, th: MAP_H },
    { tx: 0, ty: 9, tw: 6, th: 1 },
    { tx: 8, ty: 9, tw: 6, th: 1 },
  ],
  portals: [
    {
      id: 'exit-casa-personagem',
      tx: 6,
      ty: 8.6,
      tw: 2,
      th: 0.6,
      targetMapId: 'vila-quime-pracinha',
      targetTx: 18.0,
      targetTy: 8.5,
      targetDirection: 'down',
      label: 'Sair para a Vila do Quimê',
    },
  ],
  interactables: [
    {
      id: 'int-char-desk',
      label: 'Mesa de Desenho',
      tx: 3.0,
      ty: 6.9,
      radiusPx: 72,
      lines: [
        'Folhas pontilhadas, aquarelas, nanquim e rascunhos dos moradores da vila.',
        'Este cantinho criativo substituiu o antigo portal do Estúdio Visual.',
      ],
    },
    {
      id: 'int-char-mirror',
      label: 'Espelho Dourado',
      tx: 7.0,
      ty: 2.8,
      radiusPx: 68,
      lines: [
        'Você ajeita o cabelo diante do espelho.',
        'Dica: use a aba Personagens do Editor (com Hue Shift!) para trocar seu visual a qualquer hora.',
      ],
    },
    {
      id: 'int-char-books',
      label: 'Estante de Cadernos',
      tx: 4.1,
      ty: 2.7,
      radiusPx: 68,
      lines: ['Álbuns de memórias, partituras rabiscadas e histórias do vale.'],
    },
    {
      id: 'int-char-bed',
      label: 'Cama da Personagem',
      tx: 1.9,
      ty: 3.8,
      radiusPx: 66,
      lines: ['Travesseiros macios e uma manta cor de lavanda feita à mão.'],
    },
  ],
  playerSpawn: {
    tx: 6.5,
    ty: 7.6,
    direction: 'up',
  },
  npcs: [],
};
