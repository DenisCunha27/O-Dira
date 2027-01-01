import type { MapPropInstance, QuimeMapData, TileRef } from '../types';

const MAP_W = 14;
const MAP_H = 10;
const TILE = 48;

const IA5 = 'Inside_A5';
const IB = 'Inside_B';

const T = {
  black: { sheet: IA5, tx: 0, ty: 0 } satisfies TileRef,
  woodFloor: { sheet: IA5, tx: 1, ty: 2 } satisfies TileRef,
  woodFloorAlt: { sheet: IA5, tx: 0, ty: 2 } satisfies TileRef,
  woodWallTop: { sheet: IA5, tx: 2, ty: 2 } satisfies TileRef,
  woodWall: { sheet: IA5, tx: 1, ty: 3 } satisfies TileRef,
  rug: { sheet: IA5, tx: 1, ty: 13 } satisfies TileRef,
  rugEdge: { sheet: IA5, tx: 0, ty: 13 } satisfies TileRef,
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
        g[y][x] = (x + y) % 5 === 0 ? T.woodFloorAlt : T.woodFloor;
      }
    }
  }
  // Doorway mat tile leading back out
  g[8][6] = T.woodFloorAlt;
  g[8][7] = T.woodFloorAlt;
  return g;
}

function buildGroundDetails(): Array<Array<TileRef | null>> {
  const d = emptyGrid(MAP_W, MAP_H);

  // Cozy central woven rug
  for (let x = 4; x <= 9; x++) {
    d[5][x] = x === 4 || x === 9 ? T.rugEdge : T.rug;
    d[6][x] = x === 4 || x === 9 ? T.rugEdge : T.rug;
  }

  // Wall decorations: landscape painting, world map & green-curtain windows
  d[1][2] = { sheet: IB, tx: 10, ty: 0 };
  d[1][3] = { sheet: IB, tx: 11, ty: 0 };
  d[1][8] = { sheet: IB, tx: 8, ty: 0 };
  d[1][9] = { sheet: IB, tx: 9, ty: 0 };
  d[2][2] = { sheet: IB, tx: 2, ty: 8 };
  d[2][11] = { sheet: IB, tx: 3, ty: 8 };

  return d;
}

function buildProps(): MapPropInstance[] {
  return [
    // Fireplace in the center back wall
    {
      id: 'fireplace',
      sheet: IB,
      tx: 14,
      ty: 7,
      tw: 2,
      th: 2,
      x: 6,
      y: 1.1,
      sortYOffset: 90,
      collision: { ox: 4, oy: 48, w: 88, h: 40 },
    },
    // Cozy double bed on the left
    {
      id: 'cottage-bed',
      sheet: IB,
      tx: 9,
      ty: 5,
      tw: 2,
      th: 2,
      x: 1.2,
      y: 2.8,
      sortYOffset: 88,
      shadow: true,
      collision: { ox: 6, oy: 24, w: 84, h: 64 },
    },
    // Bookshelf against back-right wall
    {
      id: 'bookshelf-right',
      sheet: IB,
      tx: 14,
      ty: 3,
      tw: 2,
      th: 2,
      x: 10.6,
      y: 1.2,
      sortYOffset: 88,
      collision: { ox: 2, oy: 40, w: 92, h: 44 },
    },
    // Kitchen pantry shelf (cups & jars)
    {
      id: 'pantry-shelf',
      sheet: IB,
      tx: 12,
      ty: 1,
      tw: 2,
      th: 2,
      x: 3.4,
      y: 1.2,
      sortYOffset: 88,
      collision: { ox: 2, oy: 40, w: 92, h: 44 },
    },
    // Center wooden table with flower vase
    {
      id: 'flower-table',
      sheet: IB,
      tx: 4,
      ty: 15,
      tw: 1,
      th: 1,
      x: 6.5,
      y: 5.1,
      shadow: true,
      collision: { ox: 4, oy: 12, w: 40, h: 30 },
    },
    // Wooden stools beside the table
    {
      id: 'stool-left',
      sheet: IB,
      tx: 0,
      ty: 15,
      tw: 1,
      th: 1,
      x: 5.4,
      y: 5.2,
      shadow: true,
    },
    {
      id: 'stool-right',
      sheet: IB,
      tx: 0,
      ty: 15,
      tw: 1,
      th: 1,
      x: 7.6,
      y: 5.2,
      shadow: true,
    },
    // Grandfather clock near the corner
    {
      id: 'grandfather-clock',
      sheet: IB,
      tx: 5,
      ty: 14,
      tw: 1,
      th: 2,
      x: 11.7,
      y: 5.0,
      sortYOffset: 88,
      shadow: true,
      collision: { ox: 6, oy: 56, w: 36, h: 30 },
    },
    // Kitchen counter / sink along the bottom-right wall
    {
      id: 'kitchen-counter',
      sheet: IB,
      tx: 8,
      ty: 9,
      tw: 3,
      th: 1,
      x: 9.4,
      y: 7.4,
      sortYOffset: 44,
      shadow: true,
      collision: { ox: 2, oy: 12, w: 140, h: 34 },
    },
  ];
}

export const CABANA_INTERIOR_MAP: QuimeMapData = {
  id: 'cabana-interior',
  name: 'Cabana da Vila',
  isIndoor: true,
  lightSources: [
    [7.0, 2.5],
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
    // Solid walls border
    { tx: 0, ty: 0, tw: MAP_W, th: 2.7 },
    { tx: 0, ty: 0, tw: 1, th: MAP_H },
    { tx: MAP_W - 1, ty: 0, tw: 1, th: MAP_H },
    { tx: 0, ty: 9, tw: 6, th: 1 },
    { tx: 8, ty: 9, tw: 6, th: 1 },
  ],
  portals: [
    {
      id: 'exit-cabana',
      tx: 6,
      ty: 8.6,
      tw: 2,
      th: 0.6,
      targetMapId: 'vila-quime-pracinha',
      targetTx: 11.1,
      targetTy: 8.4,
      targetDirection: 'down',
      label: 'Sair para a Pracinha',
    },
  ],
  interactables: [
    {
      id: 'int-bed',
      label: 'Cama aconchegante',
      tx: 2.2,
      ty: 3.8,
      radiusPx: 68,
      lines: [
        'Os cobertores têm cheiro de lavanda fresca e sol da manhã.',
        'Um bom lugar para descansar na Fase 3 (ciclo de dias).',
      ],
    },
    {
      id: 'int-books',
      label: 'Estante de livros',
      tx: 11.6,
      ty: 2.6,
      radiusPx: 68,
      lines: [
        'Diários antigos de botânica, mapas desenhados à mão e receitas de chá.',
      ],
    },
    {
      id: 'int-fireplace',
      label: 'Lareira',
      tx: 7.0,
      ty: 2.8,
      radiusPx: 72,
      lines: ['O calor suave da lenha deixa a cabana ainda mais acolhedora.'],
    },
  ],
  playerSpawn: {
    tx: 6.5,
    ty: 7.6,
    direction: 'up',
  },
  npcs: [
    {
      id: 'npc-lina',
      name: 'Lina',
      character: { path: '/assets/quime/characters/People1.png', index: 3 },
      face: { path: '/assets/quime/faces/People1.png', index: 3 },
      x: 8.8 * TILE,
      y: 4.3 * TILE,
      direction: 'left',
      defaultEmote: 'heart',
      personality: 'Acolhedora, leitora curiosa e apaixonada por chás de ervas e livros antigos.',
      wanderBounds: { minX: 7.8, maxX: 10.4, minY: 3.4, maxY: 4.7 },
      dialogue: [
        'Fique à vontade na cabana! A lareira já está quentinha.',
        'Estou organizando os diários de botânica da prateleira.',
      ],
      dialogueByTime: {
        manha: [
          { text: 'Bom dia! Acabei de passar um chá de camomila bem cheiroso.', emote: 'heart' },
          {
            text: 'Os livros da estante direita guardam mapas antigos do vale.',
            face: { path: '/assets/quime/faces/People1.png', index: 0 },
          },
        ],
        tarde: [
          { text: 'A luz da janela nessa hora é perfeita para ler um capítulo.' },
          { text: 'O relógio de pêndulo faz a tarde passar mais devagar.' },
        ],
        noite: [
          { text: 'Lá fora esfriou, né? Ainda bem que a lareira está acesa.', emote: 'music' },
          {
            text: 'Se quiser descansar, a cama ao lado é toda sua.',
            face: { path: '/assets/quime/faces/People1.png', index: 0 },
          },
        ],
      },
    },
  ],
};
