import type { MapPropInstance, QuimeMapData, TileRef } from '../types';

const MAP_W = 16;
const MAP_H = 11;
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
  g[9][7] = T.woodFloorAlt;
  g[9][8] = T.woodFloorAlt;
  return g;
}

function buildGroundDetails(): Array<Array<TileRef | null>> {
  const d = emptyGrid(MAP_W, MAP_H);

  // Tapete central do saguão do Hotel
  for (let x = 4; x <= 11; x++) {
    d[5][x] = x === 4 || x === 11 ? T.rugEdge : T.rug;
    d[6][x] = x === 4 || x === 11 ? T.rugEdge : T.rug;
    d[7][x] = x === 4 || x === 11 ? T.rugEdge : T.rug;
  }

  // Quadros e janelas do Hotel
  d[1][2] = { sheet: IB, tx: 10, ty: 0 };
  d[1][3] = { sheet: IB, tx: 11, ty: 0 };
  d[1][11] = { sheet: IB, tx: 8, ty: 0 };
  d[1][12] = { sheet: IB, tx: 9, ty: 0 };
  d[2][2] = { sheet: IB, tx: 2, ty: 8 };
  d[2][13] = { sheet: IB, tx: 3, ty: 8 };

  return d;
}

function buildProps(): MapPropInstance[] {
  return [
    // Lareira central do Hotel
    {
      id: 'hotel-fireplace',
      sheet: IB,
      tx: 14,
      ty: 7,
      tw: 2,
      th: 2,
      x: 7,
      y: 1.1,
      sortYOffset: 90,
      collision: { ox: 4, oy: 48, w: 88, h: 40 },
    },
    // Camas de hóspedes à esquerda
    {
      id: 'hotel-bed-1',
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
    // Estante do saguão
    {
      id: 'hotel-bookshelf',
      sheet: IB,
      tx: 14,
      ty: 3,
      tw: 2,
      th: 2,
      x: 12.6,
      y: 1.2,
      sortYOffset: 88,
      collision: { ox: 2, oy: 40, w: 92, h: 44 },
    },
    // Copa / Chás do Hotel
    {
      id: 'hotel-tea-shelf',
      sheet: IB,
      tx: 12,
      ty: 1,
      tw: 2,
      th: 2,
      x: 4.0,
      y: 1.2,
      sortYOffset: 88,
      collision: { ox: 2, oy: 40, w: 92, h: 44 },
    },
    // MESA 1 DO HOTEL: Jogo da Velha (Esquerda do tapete)
    {
      id: 'hotel-table-tictactoe',
      sheet: IB,
      tx: 4,
      ty: 15,
      tw: 1,
      th: 1,
      x: 5.0,
      y: 5.8,
      shadow: true,
      collision: { ox: 4, oy: 12, w: 40, h: 30 },
    },
    {
      id: 'hotel-stool-ttt-l',
      sheet: IB,
      tx: 0,
      ty: 15,
      tw: 1,
      th: 1,
      x: 4.0,
      y: 5.9,
      shadow: true,
    },
    {
      id: 'hotel-stool-ttt-r',
      sheet: IB,
      tx: 0,
      ty: 15,
      tw: 1,
      th: 1,
      x: 6.0,
      y: 5.9,
      shadow: true,
    },
    // MESA 2 DO HOTEL: Jogo da Memória (Direita do tapete)
    {
      id: 'hotel-table-memory',
      sheet: IB,
      tx: 3,
      ty: 15,
      tw: 1,
      th: 1,
      x: 10.0,
      y: 5.8,
      hue: 260,
      shadow: true,
      collision: { ox: 4, oy: 12, w: 40, h: 30 },
    },
    {
      id: 'hotel-stool-mem-l',
      sheet: IB,
      tx: 0,
      ty: 15,
      tw: 1,
      th: 1,
      x: 9.0,
      y: 5.9,
      shadow: true,
    },
    {
      id: 'hotel-stool-mem-r',
      sheet: IB,
      tx: 0,
      ty: 15,
      tw: 1,
      th: 1,
      x: 11.0,
      y: 5.9,
      shadow: true,
    },
    // Relógio de pêndulo
    {
      id: 'hotel-clock',
      sheet: IB,
      tx: 5,
      ty: 14,
      tw: 1,
      th: 2,
      x: 13.7,
      y: 5.5,
      sortYOffset: 88,
      shadow: true,
      collision: { ox: 6, oy: 56, w: 36, h: 30 },
    },
  ];
}

export const CABANA_INTERIOR_MAP: QuimeMapData = {
  id: 'cabana-interior',
  name: 'Hotel da Vila',
  isIndoor: true,
  lightSources: [
    [8.0, 2.5],
    [5.5, 6.0],
    [10.5, 6.0],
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
    { tx: 0, ty: 10, tw: 7, th: 1 },
    { tx: 9, ty: 10, tw: 7, th: 1 },
  ],
  portals: [
    {
      id: 'exit-cabana',
      tx: 7,
      ty: 9.5,
      tw: 2,
      th: 0.6,
      targetMapId: 'vila-quime-pracinha',
      targetTx: 7.4,
      targetTy: 8.6,
      targetDirection: 'down',
      label: 'Sair para a Vila do Quimê',
    },
  ],
  interactables: [
    {
      id: 'hotel-mg-tictactoe',
      label: 'Jogo da Velha',
      tx: 5.5,
      ty: 6.3,
      radiusPx: 68,
      minigameId: 'tictactoe',
      linkedPropId: 'hotel-table-tictactoe',
      lines: [],
    },
    {
      id: 'hotel-mg-memory',
      label: 'Memória do Vale',
      tx: 10.5,
      ty: 6.3,
      radiusPx: 68,
      minigameId: 'memory',
      linkedPropId: 'hotel-table-memory',
      lines: [],
    },
    {
      id: 'int-hotel-fireplace',
      label: 'Lareira do Hotel',
      tx: 8.0,
      ty: 2.8,
      radiusPx: 72,
      linkedPropId: 'hotel-fireplace',
      lines: ['O saguão do Hotel está quentinho, com mesas de tabuleiro prontas para jogar.'],
    },
  ],
  playerSpawn: {
    tx: 7.5,
    ty: 8.4,
    direction: 'up',
  },
  npcs: [
    {
      id: 'npc-lina',
      name: 'Lina',
      character: { path: '/assets/quime/characters/People1.png', index: 3 },
      face: { path: '/assets/quime/faces/People1.png', index: 3, isExpressionSheet: false },
      x: 8.0 * TILE,
      y: 4.3 * TILE,
      direction: 'down',
      defaultEmote: 'heart',
      personality: 'Anfitriã acolhedora do Hotel da Vila; serve chás e cuida das mesas de Velha e Memória.',
      wanderBounds: { minX: 6.4, maxX: 9.8, minY: 3.5, maxY: 4.8 },
      dialogue: [
        'Bem-vindo ao Hotel da Vila! Fique à vontade no saguão.',
        'A mesa esquerda tem Jogo da Velha e a mesa roxa à direita tem Jogo da Memória!',
      ],
      dialogueByTime: {
        manha: [
          { text: 'Bom dia! Preparei chá quentinho para quem vier jogar no saguão do Hotel.', emote: 'heart', mood: 'happy' },
          { text: 'Jogo da Velha na mesa esquerda e Memória na mesa direita!', emote: 'music' },
        ],
        tarde: [
          { text: 'À tarde o saguão do Hotel fica calminho — ótimo para treinar a memória.', mood: 'happy' },
          { text: 'Já testou o modo Batalha RPG na mesa da Memória?', emote: 'question' },
        ],
        noite: [
          { text: 'Lá fora esfriou, né? Puxe um banquinho perto da lareira.', emote: 'music', mood: 'happy' },
          { text: 'Os quartos do Hotel estão sempre prontos para receber viajantes.', emote: 'heart' },
        ],
      },
    },
  ],
};
