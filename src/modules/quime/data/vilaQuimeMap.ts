import type { MapPropInstance, QuimeMapData, TileRef } from '../types';

const MAP_W = 28;
const MAP_H = 19;
const TILE = 48;

const A5 = 'Outside_A5';
const B = 'Outside_B';
const C = 'Outside_C';

const T = {
  grass: { sheet: A5, tx: 0, ty: 2 } satisfies TileRef,
  grassTuft: { sheet: A5, tx: 4, ty: 2 } satisfies TileRef,
  dirt: { sheet: A5, tx: 1, ty: 2 } satisfies TileRef,
  dirtGrass: { sheet: A5, tx: 5, ty: 2 } satisfies TileRef,
  cobble: { sheet: A5, tx: 0, ty: 3 } satisfies TileRef,
  flagstone: { sheet: A5, tx: 1, ty: 3 } satisfies TileRef,
  warmFlag: { sheet: A5, tx: 1, ty: 4 } satisfies TileRef,
  mossCobble: { sheet: A5, tx: 4, ty: 3 } satisfies TileRef,
  woodWall: { sheet: A5, tx: 2, ty: 0 } satisfies TileRef,
  woodWallAlt: { sheet: A5, tx: 3, ty: 0 } satisfies TileRef,
  stoneBase: { sheet: A5, tx: 1, ty: 5 } satisfies TileRef,

  // Details
  smallGrass: { sheet: B, tx: 8, ty: 3 } satisfies TileRef,
  lushGrass: { sheet: B, tx: 9, ty: 3 } satisfies TileRef,
  mossPatch: { sheet: B, tx: 10, ty: 3 } satisfies TileRef,
  flowerYellow: { sheet: B, tx: 8, ty: 4 } satisfies TileRef,
  flowerPurple: { sheet: B, tx: 9, ty: 4 } satisfies TileRef,
  flowerBlue: { sheet: B, tx: 10, ty: 4 } satisfies TileRef,
  flowerOrange: { sheet: B, tx: 11, ty: 4 } satisfies TileRef,
  stepStone: { sheet: B, tx: 12, ty: 1 } satisfies TileRef,
  stepPebbles: { sheet: B, tx: 11, ty: 5 } satisfies TileRef,
  mushrooms: { sheet: B, tx: 11, ty: 14 } satisfies TileRef,
} as const;

function emptyGrid(w: number, h: number): Array<Array<TileRef | null>> {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => null));
}

function fillRect(
  grid: Array<Array<TileRef | null>>,
  x: number,
  y: number,
  w: number,
  h: number,
  tile: TileRef
): void {
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) {
      if (row >= 0 && row < MAP_H && col >= 0 && col < MAP_W) {
        grid[row][col] = tile;
      }
    }
  }
}

function buildGround(): Array<Array<TileRef | null>> {
  const g = emptyGrid(MAP_W, MAP_H);
  fillRect(g, 0, 0, MAP_W, MAP_H, T.grass);

  // Subtle textured grass patches (deterministic pseudo-random)
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const hash = ((x * 73 + y * 137) % 19);
      if (hash === 0 || hash === 7) g[y][x] = T.grassTuft;
    }
  }

  // Warm dirt garden bed on the left of the cottage
  fillRect(g, 3, 9, 5, 4, T.dirt);
  g[8][4] = T.dirtGrass;
  g[8][5] = T.dirtGrass;
  g[13][3] = T.dirtGrass;
  g[13][6] = T.dirtGrass;

  // Main cobblestone path from cottage front door to plaza
  fillRect(g, 11, 8, 2, 3, T.cobble);
  fillRect(g, 7, 10, 15, 2, T.cobble);
  fillRect(g, 13, 12, 2, 6, T.cobble);

  // Cozy central plaza around the stone well
  fillRect(g, 15, 8, 7, 5, T.flagstone);
  fillRect(g, 16, 9, 5, 3, T.warmFlag);
  g[8][15] = T.mossCobble;
  g[12][21] = T.mossCobble;

  // Cottage wall facade base (behind Y-sort props/roof)
  fillRect(g, 10, 5, 4, 2, T.woodWall);
  fillRect(g, 10, 7, 4, 1, T.stoneBase);

  // Small stone terrace under market crates
  fillRect(g, 20, 6, 4, 2, T.mossCobble);

  return g;
}

function buildGroundDetails(): Array<Array<TileRef | null>> {
  const d = emptyGrid(MAP_W, MAP_H);

  // Stepping stones leading into garden
  d[10][8] = T.stepStone;
  d[11][9] = T.stepPebbles;

  // Flowers around the cottage and borders
  d[8][9] = T.flowerYellow;
  d[8][14] = T.flowerOrange;
  d[13][10] = T.flowerBlue;
  d[13][11] = T.flowerYellow;
  d[14][16] = T.flowerPurple;
  d[14][17] = T.flowerYellow;
  d[15][18] = T.flowerOrange;
  d[13][22] = T.flowerBlue;
  d[14][23] = T.flowerYellow;
  d[5][8] = T.flowerPurple;
  d[6][7] = T.flowerYellow;
  d[15][7] = T.flowerBlue;
  d[16][6] = T.flowerOrange;
  d[16][9] = T.flowerYellow;
  d[4][17] = T.flowerOrange;
  d[5][18] = T.flowerBlue;

  // Lush grass tufts & moss
  d[3][5] = T.lushGrass;
  d[4][4] = T.smallGrass;
  d[14][4] = T.lushGrass;
  d[16][11] = T.smallGrass;
  d[16][19] = T.lushGrass;
  d[12][24] = T.smallGrass;
  d[15][24] = T.mossPatch;
  d[17][22] = T.mushrooms;
  d[6][4] = T.mushrooms;

  // Windows & cottage door on the cottage facade (tile row 6–7)
  d[6][10] = { sheet: B, tx: 1, ty: 13 };
  d[6][13] = { sheet: B, tx: 2, ty: 13 };
  d[7][11] = { sheet: B, tx: 2, ty: 15 };

  return d;
}

function buildProps(): MapPropInstance[] {
  const props: MapPropInstance[] = [];

  // Cottage roof (green shingle 4x4 top+bottom compressed cleanly across rows 2..5)
  props.push({
    id: 'cottage-roof',
    sheet: C,
    tx: 8,
    ty: 0,
    tw: 4,
    th: 3,
    x: 10,
    y: 2.3,
    sortYOffset: 132,
  });

  // Big leafy 2x2 trees framing the clearing
  const bigTrees: Array<[number, number]> = [
    [1, 1],
    [4, 0.8],
    [7, 0.9],
    [16, 0.8],
    [22, 0.8],
    [24.5, 2],
    [0.8, 5],
    [0.6, 13.5],
    [3.5, 14.8],
    [24.2, 11.5],
    [22, 14.2],
  ];
  bigTrees.forEach(([x, y], i) => {
    props.push({
      id: `big-tree-${i}`,
      sheet: B,
      tx: 8,
      ty: 6,
      tw: 2,
      th: 2,
      x,
      y,
      sortYOffset: 86,
      shadow: true,
      collision: { ox: 18, oy: 56, w: 60, h: 30 },
    });
  });

  // Tall slim 1x2 trees for variety
  const tallTrees: Array<[number, number]> = [
    [15, 2.5],
    [19.2, 2.4],
    [6.5, 14.2],
    [19.5, 14.5],
  ];
  tallTrees.forEach(([x, y], i) => {
    props.push({
      id: `tall-tree-${i}`,
      sheet: B,
      tx: 13,
      ty: 3,
      tw: 1,
      th: 2,
      x,
      y,
      sortYOffset: 88,
      shadow: true,
      collision: { ox: 10, oy: 60, w: 28, h: 26 },
    });
  });

  // Stone well in the center of the cozy plaza
  props.push({
    id: 'plaza-well',
    sheet: B,
    tx: 11,
    ty: 1,
    tw: 1,
    th: 1,
    x: 18,
    y: 9.8,
    shadow: true,
    collision: { ox: 6, oy: 18, w: 36, h: 26 },
  });

  // Wooden signpost at the crossroads
  props.push({
    id: 'crossroads-sign',
    sheet: B,
    tx: 9,
    ty: 1,
    tw: 1,
    th: 1,
    x: 12.2,
    y: 12.1,
    shadow: true,
    collision: { ox: 16, oy: 26, w: 16, h: 16 },
  });

  // Street lamps (lit lanterns!)
  const lamps: Array<[number, number]> = [
    [9, 7.6],
    [15, 7.4],
    [21.6, 8.2],
  ];
  lamps.forEach(([x, y], i) => {
    props.push({
      id: `lamp-${i}`,
      sheet: B,
      tx: 0,
      ty: 0,
      tw: 1,
      th: 3,
      x,
      y,
      sortYOffset: 134,
      shadow: true,
      collision: { ox: 15, oy: 112, w: 18, h: 22 },
    });
  });

  // Wooden fences along the garden & yard
  const fenceCoords: Array<[number, number]> = [
    [3, 8.2],
    [4, 8.2],
    [5, 8.2],
    [6, 8.2],
    [7, 8.2],
    [3, 13.0],
    [4, 13.0],
    [5, 13.0],
    [6, 13.0],
    [7, 13.0],
    [16, 13.2],
    [17, 13.2],
    [18, 13.2],
    [19, 13.2],
    [20, 13.2],
  ];
  fenceCoords.forEach(([x, y], i) => {
    props.push({
      id: `fence-${i}`,
      sheet: B,
      tx: 10,
      ty: 1,
      tw: 1,
      th: 1,
      x,
      y,
      sortYOffset: 42,
      collision: { ox: 2, oy: 18, w: 44, h: 24 },
    });
  });

  // Garden crops inside the fenced yard
  const crops: Array<[number, number, number]> = [
    [3.5, 9.2, 12],
    [4.5, 9.2, 12],
    [5.5, 9.2, 13],
    [6.5, 9.2, 13],
    [3.5, 10.6, 14],
    [4.5, 10.6, 14],
    [5.5, 10.6, 15],
    [6.5, 10.6, 15],
  ];
  crops.forEach(([x, y, tx], i) => {
    props.push({
      id: `crop-${i}`,
      sheet: B,
      tx,
      ty: 5,
      tw: 1,
      th: 1,
      x,
      y,
      sortYOffset: 38,
    });
  });

  // Barrels, buckets, firewood & market crates
  props.push(
    {
      id: 'cottage-barrel-1',
      sheet: B,
      tx: 13,
      ty: 1,
      tw: 1,
      th: 1,
      x: 14,
      y: 6.9,
      shadow: true,
      collision: { ox: 8, oy: 20, w: 32, h: 24 },
    },
    {
      id: 'cottage-firewood',
      sheet: B,
      tx: 10,
      ty: 5,
      tw: 1,
      th: 1,
      x: 8.8,
      y: 6.9,
      shadow: true,
      collision: { ox: 6, oy: 18, w: 36, h: 24 },
    },
    {
      id: 'well-bucket',
      sheet: B,
      tx: 10,
      ty: 2,
      tw: 1,
      th: 1,
      x: 19.1,
      y: 10.1,
      shadow: true,
      collision: { ox: 12, oy: 24, w: 24, h: 18 },
    },
    {
      id: 'market-apples',
      sheet: B,
      tx: 15,
      ty: 6,
      tw: 1,
      th: 1,
      x: 20.6,
      y: 6.4,
      shadow: true,
      collision: { ox: 4, oy: 14, w: 40, h: 30 },
    },
    {
      id: 'market-carrots',
      sheet: B,
      tx: 14,
      ty: 7,
      tw: 1,
      th: 1,
      x: 21.7,
      y: 6.4,
      shadow: true,
      collision: { ox: 4, oy: 14, w: 40, h: 30 },
    },
    {
      id: 'market-crate',
      sheet: B,
      tx: 12,
      ty: 7,
      tw: 1,
      th: 1,
      x: 22.8,
      y: 6.4,
      shadow: true,
      collision: { ox: 4, oy: 14, w: 40, h: 30 },
    },
    {
      id: 'stump-1',
      sheet: B,
      tx: 12,
      ty: 3,
      tw: 1,
      th: 1,
      x: 9.2,
      y: 14.2,
      shadow: true,
      collision: { ox: 8, oy: 20, w: 32, h: 22 },
    },
    {
      id: 'bush-1',
      sheet: B,
      tx: 14,
      ty: 4,
      tw: 1,
      th: 1,
      x: 15.2,
      y: 14.3,
      shadow: true,
      collision: { ox: 6, oy: 20, w: 36, h: 22 },
    },
    {
      id: 'bush-2',
      sheet: B,
      tx: 14,
      ty: 4,
      tw: 1,
      th: 1,
      x: 21.2,
      y: 12.6,
      shadow: true,
      collision: { ox: 6, oy: 20, w: 36, h: 22 },
    },
    {
      id: 'rock-1',
      sheet: B,
      tx: 15,
      ty: 3,
      tw: 1,
      th: 1,
      x: 23.2,
      y: 9.8,
      shadow: true,
      collision: { ox: 6, oy: 20, w: 36, h: 22 },
    }
  );

  return props;
}

export const VILA_QUIME_MAP: QuimeMapData = {
  id: 'vila-quime-pracinha',
  name: 'Pracinha da Cabana',
  width: MAP_W,
  height: MAP_H,
  tileSize: TILE,
  tilesets: [
    { id: A5, kind: 'A5', path: '/assets/quime/tilesets/Outside_A5.png', cols: 8, rows: 16, tileSize: TILE },
    { id: B, kind: 'B', path: '/assets/quime/tilesets/Outside_B.png', cols: 16, rows: 16, tileSize: TILE },
    { id: C, kind: 'C', path: '/assets/quime/tilesets/Outside_C.png', cols: 16, rows: 16, tileSize: TILE },
  ],
  ground: buildGround(),
  groundDetails: buildGroundDetails(),
  propsYSort: buildProps(),
  overhead: [],
  lightSources: [
    [9.5, 8.2],
    [15.5, 8.0],
    [22.1, 8.8],
    [10.5, 6.5],
    [13.5, 6.5],
  ],
  collisions: [
    // Solid cottage footprint
    { tx: 10, ty: 5, tw: 4, th: 2.85 },
  ],
  portals: [
    {
      id: 'enter-cabana',
      tx: 10.9,
      ty: 7.4,
      tw: 1.2,
      th: 0.75,
      targetMapId: 'cabana-interior',
      targetTx: 6.5,
      targetTy: 7.5,
      targetDirection: 'up',
      label: 'Entrar na Cabana',
    },
  ],
  interactables: [
    {
      id: 'sign-pracinha',
      label: 'Placa da vila',
      tx: 12.7,
      ty: 12.6,
      radiusPx: 62,
      lines: [
        '↑ Cabana da Vila   → Poço & Feirinha',
        '← Horta Comunitária   ↓ Estrada do Vale',
      ],
    },
    {
      id: 'well-inspect',
      label: 'Poço antigo',
      tx: 18.5,
      ty: 10.3,
      radiusPx: 66,
      lines: ['Água fresca e cristalina. O som da brisa ecoa lá no fundo.'],
    },
    {
      id: 'garden-inspect',
      label: 'Horta da vila',
      tx: 5.5,
      ty: 10.4,
      radiusPx: 74,
      lines: ['Cenouras, trigo e frutinhas crescendo devagar sob o sol.'],
    },
  ],
  playerSpawn: {
    tx: 12,
    ty: 10.6,
    direction: 'down',
  },
  npcs: [
    {
      id: 'npc-mira',
      name: 'Mira',
      character: { path: '/assets/quime/characters/People1.png', index: 1 },
      face: { path: '/assets/quime/faces/People1.png', index: 1 },
      x: 17.2 * TILE,
      y: 10.6 * TILE,
      direction: 'right',
      defaultEmote: 'music',
      personality: 'Observadora, calma e gentil; ama ouvir o som do poço e observar os vaga-lumes.',
      wanderBounds: { minX: 15.8, maxX: 17.6, minY: 9.2, maxY: 11.8 },
      dialogue: [
        'Oi! Que bom te ver passeando pela Pracinha da Cabana.',
        'Se quiser entrar na cabana, a Lina está lá dentro cuidando do chá.',
      ],
      dialogueByTime: {
        manha: [
          { text: 'Bom dia! O vento da manhã traz cheiro de grama molhada.', emote: 'music' },
          {
            text: 'O poço sempre parece mais fresquinho cedo assim.',
            face: { path: '/assets/quime/faces/People1.png', index: 2 },
          },
        ],
        tarde: [
          { text: 'Adoro quando a luz dourada bate nas flores da praça.' },
          {
            text: 'A Lina deixou um bule de chá quente na mesa da cabana.',
            face: { path: '/assets/quime/faces/People1.png', index: 2 },
            emote: 'heart',
          },
        ],
        noite: [
          { text: 'Shhh... já viu os vaga-lumes dançando perto das árvores?', emote: 'heart' },
          { text: 'Os lampiões deixam a vila inteira com cara de abraço.' },
        ],
      },
    },
    {
      id: 'npc-bento',
      name: 'Bento',
      character: { path: '/assets/quime/characters/People1.png', index: 4 },
      face: { path: '/assets/quime/faces/People1.png', index: 4 },
      x: 21.4 * TILE,
      y: 8.1 * TILE,
      direction: 'down',
      defaultEmote: 'exclaim',
      personality: 'Bem-humorado, trabalhador e orgulhoso das maçãs e cenouras da feirinha.',
      wanderBounds: { minX: 20.1, maxX: 22.8, minY: 7.9, maxY: 9.2 },
      dialogue: [
        'Colhi maçãs e cenouras bem cedinho hoje.',
        'Logo mais a gente abre a lojinha da praça de verdade!',
      ],
      dialogueByTime: {
        manha: [
          { text: 'E aí! Chegou na hora certa — as maçãs acabaram de chegar.', emote: 'exclaim' },
          {
            text: 'Ainda quero pintar essa placa de madeira antes do almoço.',
            face: { path: '/assets/quime/faces/People1.png', index: 5 },
          },
        ],
        tarde: [
          { text: 'Que tarde bonita para arrumar as caixas da feirinha.' },
          { text: 'Cenouras fresquinhas são o segredo de uma boa sopa!' },
        ],
        noite: [
          { text: 'Hora de guardar as ferramentas e aproveitar a brisa fria.' },
          {
            text: 'Amanhã cedo tem colheita nova na horta!',
            face: { path: '/assets/quime/faces/People1.png', index: 5 },
            emote: 'music',
          },
        ],
      },
    },
  ],
};
