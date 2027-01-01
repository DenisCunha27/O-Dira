import type { MapPropInstance, QuimeMapData, TileRef } from '../types';

const MAP_W = 36;
const MAP_H = 24;
const TILE = 48;

const A5 = 'Outside_A5';
const B = 'Outside_B';
const C = 'Outside_C';
const IB = 'Inside_B';

const T = {
  grass: { sheet: A5, tx: 0, ty: 2 } satisfies TileRef,
  grassTuft: { sheet: A5, tx: 4, ty: 2 } satisfies TileRef,
  dirt: { sheet: A5, tx: 1, ty: 2 } satisfies TileRef,
  dirtGrass: { sheet: A5, tx: 5, ty: 2 } satisfies TileRef,
  cobble: { sheet: A5, tx: 0, ty: 3 } satisfies TileRef,
  flagstone: { sheet: A5, tx: 1, ty: 3 } satisfies TileRef,
  warmFlag: { sheet: A5, tx: 1, ty: 4 } satisfies TileRef,
  mossCobble: { sheet: A5, tx: 4, ty: 3 } satisfies TileRef,
  arcadeTile: { sheet: A5, tx: 1, ty: 3, hue: 210 } satisfies TileRef,
  woodWall: { sheet: A5, tx: 2, ty: 0 } satisfies TileRef,
  charWall: { sheet: A5, tx: 2, ty: 0, hue: 335 } satisfies TileRef,
  stoneBase: { sheet: A5, tx: 1, ty: 5 } satisfies TileRef,

  // Details
  smallGrass: { sheet: B, tx: 8, ty: 3 } satisfies TileRef,
  lushGrass: { sheet: B, tx: 9, ty: 3 } satisfies TileRef,
  mossPatch: { sheet: B, tx: 10, ty: 3 } satisfies TileRef,
  flowerYellow: { sheet: B, tx: 8, ty: 4 } satisfies TileRef,
  flowerPurple: { sheet: B, tx: 9, ty: 4 } satisfies TileRef,
  flowerBlue: { sheet: B, tx: 10, ty: 4 } satisfies TileRef,
  flowerOrange: { sheet: B, tx: 11, ty: 4 } satisfies TileRef,
  flowerPink: { sheet: B, tx: 9, ty: 4, hue: 55 } satisfies TileRef,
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

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const hash = (x * 73 + y * 137) % 17;
      if (hash === 0 || hash === 6) g[y][x] = T.grassTuft;
    }
  }

  // Avenida horizontal principal ligando Ala Oeste -> Praça Central -> Ala Leste
  fillRect(g, 5, 11, 26, 2, T.cobble);
  // Caminhos até as duas casas ao norte
  fillRect(g, 7, 8, 2, 3, T.cobble);
  fillRect(g, 18, 8, 2, 3, T.cobble);
  // Estrada sul até a horta e o bosque
  fillRect(g, 17, 15, 2, 7, T.cobble);

  // Praça Central (inspirada no casual)
  fillRect(g, 14, 9, 9, 6, T.flagstone);
  fillRect(g, 15, 10, 7, 4, T.warmFlag);

  // Pátio Oeste dos Tabuleiros (inspirado na Casa de Repouso: Xadrez, Velha, Memória)
  fillRect(g, 4, 11, 7, 5, T.flagstone);
  fillRect(g, 5, 12, 5, 3, T.warmFlag);

  // Pátio Leste do Fliperama, Feirinha e Posto Tático
  fillRect(g, 25, 8, 7, 7, T.mossCobble);
  fillRect(g, 26, 8, 5, 3, T.arcadeTile);

  // Cabana da Vila (Noroeste: x 6..9, y 5..7)
  fillRect(g, 6, 5, 4, 2, T.woodWall);
  fillRect(g, 6, 7, 4, 1, T.stoneBase);

  // Casa da Personagem (Norte da Praça Central — antigo Estúdio Visual: x 17..20, y 5..7)
  fillRect(g, 17, 5, 4, 2, T.charWall);
  fillRect(g, 17, 7, 4, 1, T.stoneBase);

  // Horta Comunitária ao Sul-Oeste
  fillRect(g, 6, 17, 7, 4, T.dirt);
  g[16][7] = T.dirtGrass;
  g[16][10] = T.dirtGrass;

  return g;
}

function buildGroundDetails(): Array<Array<TileRef | null>> {
  const d = emptyGrid(MAP_W, MAP_H);

  // Janelas e porta da Cabana da Vila (Noroeste)
  d[6][6] = { sheet: B, tx: 1, ty: 13 };
  d[6][9] = { sheet: B, tx: 2, ty: 13 };
  d[7][7] = { sheet: B, tx: 2, ty: 15 };

  // Janelas floridas (Hue Shift) e porta da Casa da Personagem (Norte-Centro)
  d[6][17] = { sheet: B, tx: 2, ty: 13, hue: 280 };
  d[6][20] = { sheet: B, tx: 2, ty: 13, hue: 280 };
  d[7][18] = { sheet: B, tx: 2, ty: 15, hue: 330 };

  // Pedras de passo
  d[16][13] = T.stepStone;
  d[17][14] = T.stepPebbles;
  d[10][24] = T.stepStone;

  // Flores variadas (incluindo flores rosadas com Hue Shift!)
  const flowers: Array<[number, number, TileRef]> = [
    [5, 8, T.flowerYellow],
    [10, 8, T.flowerOrange],
    [16, 8, T.flowerPink],
    [21, 8, T.flowerPink],
    [13, 9, T.flowerBlue],
    [23, 9, T.flowerPurple],
    [13, 15, T.flowerYellow],
    [23, 15, T.flowerPink],
    [4, 16, T.flowerBlue],
    [14, 18, T.flowerOrange],
    [21, 18, T.flowerPink],
    [22, 19, T.flowerYellow],
    [26, 16, T.flowerPurple],
    [28, 17, T.flowerBlue],
    [30, 16, T.flowerPink],
  ];
  for (const [x, y, tile] of flowers) {
    d[y][x] = tile;
  }

  // Tufos de grama e cogumelos
  d[4][12] = T.lushGrass;
  d[5][14] = T.smallGrass;
  d[18][4] = T.mushrooms;
  d[20][24] = T.lushGrass;
  d[21][27] = T.mushrooms;
  d[19][31] = T.mossPatch;

  return d;
}

function buildProps(): MapPropInstance[] {
  const props: MapPropInstance[] = [];

  // 1. Telhado verde da Cabana da Vila (x: 6, y: 2.3)
  props.push({
    id: 'roof-cabana-vila',
    sheet: C,
    tx: 8,
    ty: 0,
    tw: 4,
    th: 3,
    x: 6,
    y: 2.3,
    sortYOffset: 132,
  });

  // 2. Telhado coral/rosado (via Hue Shift!) da Casa da Personagem (x: 17, y: 2.3)
  props.push({
    id: 'roof-casa-personagem',
    sheet: C,
    tx: 8,
    ty: 0,
    tw: 4,
    th: 3,
    x: 17,
    y: 2.3,
    hue: 250,
    sortYOffset: 132,
  });

  // 3. Tenda Fliperama Retrô na Ala Leste (Outside_B cols 5..7, rows 3..5 com Hue Shift neon!)
  props.push({
    id: 'arcade-tent',
    sheet: B,
    tx: 5,
    ty: 3,
    tw: 3,
    th: 3,
    x: 27,
    y: 4.8,
    hue: 265,
    sortYOffset: 132,
    shadow: true,
    collision: { ox: 14, oy: 74, w: 116, h: 56 },
  });

  // 4. Estações físicas dos 6 Minigames pela Vila!
  // Pátio Oeste — 3 Mesas de Tabuleiro (Xadrez, Jogo da Velha, Memória)
  props.push(
    {
      id: 'table-chess',
      sheet: IB,
      tx: 3,
      ty: 14,
      tw: 1,
      th: 1,
      x: 5.2,
      y: 12.6,
      hue: 25,
      shadow: true,
      collision: { ox: 4, oy: 14, w: 40, h: 28 },
    },
    {
      id: 'table-tictactoe',
      sheet: IB,
      tx: 4,
      ty: 15,
      tw: 1,
      th: 1,
      x: 7.4,
      y: 12.6,
      shadow: true,
      collision: { ox: 4, oy: 14, w: 40, h: 28 },
    },
    {
      id: 'table-memory',
      sheet: IB,
      tx: 3,
      ty: 15,
      tw: 1,
      th: 1,
      x: 9.6,
      y: 12.6,
      hue: 90,
      shadow: true,
      collision: { ox: 4, oy: 14, w: 40, h: 28 },
    },
    // Ala Leste — Estação Snake, Estação Dino Run e Bancada Campo Minado
    {
      id: 'station-snake',
      sheet: B,
      tx: 8,
      ty: 5,
      tw: 1,
      th: 1,
      x: 26.2,
      y: 8.6,
      hue: 120,
      shadow: true,
      collision: { ox: 8, oy: 18, w: 32, h: 26 },
    },
    {
      id: 'station-dino',
      sheet: B,
      tx: 14,
      ty: 14,
      tw: 1,
      th: 1,
      x: 30.4,
      y: 8.6,
      shadow: true,
      collision: { ox: 8, oy: 18, w: 32, h: 26 },
    },
    {
      id: 'station-minesweeper',
      sheet: B,
      tx: 13,
      ty: 1,
      tw: 1,
      th: 1,
      x: 30.5,
      y: 13.0,
      hue: 195,
      shadow: true,
      collision: { ox: 6, oy: 18, w: 36, h: 26 },
    }
  );

  // 5. Poço central da Praça & Placa de direções
  props.push(
    {
      id: 'plaza-well',
      sheet: B,
      tx: 11,
      ty: 1,
      tw: 1,
      th: 1,
      x: 18,
      y: 11.4,
      shadow: true,
      collision: { ox: 6, oy: 18, w: 36, h: 26 },
    },
    {
      id: 'plaza-sign',
      sheet: B,
      tx: 9,
      ty: 1,
      tw: 1,
      th: 1,
      x: 15.2,
      y: 13.4,
      shadow: true,
      collision: { ox: 16, oy: 26, w: 16, h: 16 },
    }
  );

  // 6. Lampiões da vila
  const lamps: Array<[number, number]> = [
    [10.4, 7.6],
    [16.0, 7.6],
    [21.2, 7.6],
    [13.4, 10.0],
    [23.6, 10.0],
    [25.2, 7.6],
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

  // 7. Caixas de feira (Ala Leste inferior)
  props.push(
    {
      id: 'market-apples',
      sheet: B,
      tx: 15,
      ty: 6,
      tw: 1,
      th: 1,
      x: 25.6,
      y: 13.2,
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
      x: 26.8,
      y: 13.2,
      shadow: true,
      collision: { ox: 4, oy: 14, w: 40, h: 30 },
    },
    {
      id: 'cottage-firewood',
      sheet: B,
      tx: 10,
      ty: 5,
      tw: 1,
      th: 1,
      x: 4.8,
      y: 6.9,
      shadow: true,
      collision: { ox: 6, oy: 18, w: 36, h: 24 },
    }
  );

  // 8. Cercas e plantações da Horta Comunitária (Sul-Oeste)
  for (let fx = 6; fx <= 12; fx++) {
    props.push({
      id: `fence-top-${fx}`,
      sheet: B,
      tx: 10,
      ty: 1,
      tw: 1,
      th: 1,
      x: fx,
      y: 16.2,
      sortYOffset: 42,
      collision: { ox: 2, oy: 18, w: 44, h: 24 },
    });
    props.push({
      id: `fence-bot-${fx}`,
      sheet: B,
      tx: 10,
      ty: 1,
      tw: 1,
      th: 1,
      x: fx,
      y: 21.0,
      sortYOffset: 42,
      collision: { ox: 2, oy: 18, w: 44, h: 24 },
    });
  }
  const crops: Array<[number, number, number]> = [
    [6.5, 17.3, 12],
    [7.8, 17.3, 12],
    [9.1, 17.3, 13],
    [10.4, 17.3, 13],
    [6.5, 19.0, 14],
    [7.8, 19.0, 14],
    [9.1, 19.0, 15],
    [10.4, 19.0, 15],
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

  // 9. Árvores 2x2 contornando a vila (com Hue Shift sutil de primavera e outono!)
  const bigTrees: Array<[number, number, number]> = [
    [1, 0.8, 0],
    [3.5, 0.6, 330],
    [12, 0.8, 0],
    [14.4, 0.7, 260],
    [22.2, 0.8, 260],
    [25, 0.8, 0],
    [31, 0.9, 335],
    [33.2, 3.0, 0],
    [0.8, 5.5, 0],
    [0.8, 14.0, 335],
    [1.2, 19.5, 0],
    [21.5, 19.5, 260],
    [25.5, 18.8, 335],
    [29.5, 19.4, 0],
    [33.0, 16.5, 0],
  ];
  bigTrees.forEach(([x, y, hue], i) => {
    props.push({
      id: `big-tree-${i}`,
      sheet: B,
      tx: 8,
      ty: 6,
      tw: 2,
      th: 2,
      x,
      y,
      hue: hue || undefined,
      sortYOffset: 86,
      shadow: true,
      collision: { ox: 18, oy: 56, w: 60, h: 30 },
    });
  });

  return props;
}

export const VILA_QUIME_MAP: QuimeMapData = {
  id: 'vila-quime-pracinha',
  name: 'Vila do Quimê',
  width: MAP_W,
  height: MAP_H,
  tileSize: TILE,
  tilesets: [
    { id: A5, kind: 'A5', path: '/assets/quime/tilesets/Outside_A5.png', cols: 8, rows: 16, tileSize: TILE },
    { id: B, kind: 'B', path: '/assets/quime/tilesets/Outside_B.png', cols: 16, rows: 16, tileSize: TILE },
    { id: C, kind: 'C', path: '/assets/quime/tilesets/Outside_C.png', cols: 16, rows: 16, tileSize: TILE },
    { id: IB, kind: 'B', path: '/assets/quime/tilesets/Inside_B.png', cols: 16, rows: 16, tileSize: TILE },
  ],
  ground: buildGround(),
  groundDetails: buildGroundDetails(),
  propsYSort: buildProps(),
  overhead: [],
  lightSources: [
    [10.9, 8.2],
    [16.5, 8.2],
    [21.7, 8.2],
    [13.9, 10.6],
    [24.1, 10.6],
    [25.7, 8.2],
    [18.5, 6.5],
    [7.5, 6.5],
  ],
  collisions: [
    // Cabana da Vila (Noroeste)
    { tx: 6, ty: 5, tw: 4, th: 2.85 },
    // Casa da Personagem (Norte da Praça Central)
    { tx: 17, ty: 5, tw: 4, th: 2.85 },
  ],
  portals: [
    {
      id: 'enter-cabana',
      tx: 6.9,
      ty: 7.4,
      tw: 1.2,
      th: 0.75,
      targetMapId: 'cabana-interior',
      targetTx: 6.5,
      targetTy: 7.5,
      targetDirection: 'up',
      label: 'Entrar na Cabana da Vila',
    },
    {
      id: 'enter-casa-personagem',
      tx: 17.9,
      ty: 7.4,
      tw: 1.2,
      th: 0.75,
      targetMapId: 'casa-personagem-interior',
      targetTx: 6.5,
      targetTy: 7.5,
      targetDirection: 'up',
      label: 'Entrar na Casa da Personagem',
    },
  ],
  interactables: [
    {
      id: 'sign-pracinha',
      label: 'Placa da Vila',
      tx: 15.7,
      ty: 13.8,
      radiusPx: 62,
      lines: [
        '↑ Casa da Personagem · ↖ Cabana da Vila',
        '← Pátio dos Tabuleiros (Xadrez, Velha, Memória)',
        '→ Tenda Fliperama (Cobrinha, Dino Run, Campo Minado)',
      ],
    },
    {
      id: 'well-inspect',
      label: 'Poço da Praça',
      tx: 18.5,
      ty: 11.8,
      radiusPx: 66,
      lines: ['Água cristalina refletindo o céu da Vila do Quimê.'],
    },
    // 6 Minigames integrados fisicamente na vila!
    {
      id: 'mg-chess',
      label: 'Xadrez da Praça',
      tx: 5.7,
      ty: 13.1,
      radiusPx: 64,
      minigameId: 'chess',
      lines: [],
    },
    {
      id: 'mg-tictactoe',
      label: 'Jogo da Velha',
      tx: 7.9,
      ty: 13.1,
      radiusPx: 64,
      minigameId: 'tictactoe',
      lines: [],
    },
    {
      id: 'mg-memory',
      label: 'Memória do Vale',
      tx: 10.1,
      ty: 13.1,
      radiusPx: 64,
      minigameId: 'memory',
      lines: [],
    },
    {
      id: 'mg-snake',
      label: 'Lúcia, a Cobrinha',
      tx: 26.7,
      ty: 9.1,
      radiusPx: 66,
      minigameId: 'snake',
      lines: [],
    },
    {
      id: 'mg-dino',
      label: 'Jurassir · Dino Run',
      tx: 30.9,
      ty: 9.1,
      radiusPx: 66,
      minigameId: 'dino',
      lines: [],
    },
    {
      id: 'mg-minesweeper',
      label: 'Campo Minado Tático',
      tx: 31.0,
      ty: 13.5,
      radiusPx: 66,
      minigameId: 'minesweeper',
      lines: [],
    },
  ],
  playerSpawn: {
    tx: 18.5,
    ty: 9.6,
    direction: 'down',
  },
  npcs: [
    {
      id: 'npc-mira',
      name: 'Mira',
      character: { path: '/assets/quime/characters/People1.png', index: 1 },
      face: { path: '/assets/quime/faces/People1.png', index: 1, isExpressionSheet: false },
      x: 20.4 * TILE,
      y: 12.2 * TILE,
      direction: 'left',
      defaultEmote: 'music',
      personality: 'Observadora, calma e gentil; ama a praça, a Casa da Personagem e os vaga-lumes.',
      wanderBounds: { minX: 19.2, maxX: 22.2, minY: 10.5, maxY: 13.8 },
      dialogue: [
        'Sua Casa da Personagem ficou linda ali no norte da praça!',
        'No pátio oeste dá para jogar Xadrez, Velha e Memória.',
      ],
      dialogueByTime: {
        manha: [
          { text: 'Bom dia! Sua casinha com telhado rosado deu outra vida pra praça.', emote: 'heart', mood: 'happy' },
          { text: 'Se quiser relaxar, as mesas de tabuleiro estão livres ali a oeste.', emote: 'music' },
        ],
        tarde: [
          { text: 'Adoro quando o sol da tarde bate nas árvores floridas do bosque.', mood: 'happy' },
          { text: 'Já experimentou a máquina da Cobrinha lá na tenda leste?', emote: 'question' },
        ],
        noite: [
          { text: 'Os vaga-lumes adoram dançar perto do poço nessa hora.', emote: 'heart', mood: 'happy' },
          { text: 'Os lampiões acenderam a vila inteirinha.' },
        ],
      },
    },
    {
      id: 'npc-bento',
      name: 'Bento',
      character: { path: '/assets/quime/characters/People1.png', index: 4 },
      face: { path: '/assets/quime/faces/People1.png', index: 4, isExpressionSheet: false },
      x: 27.6 * TILE,
      y: 12.0 * TILE,
      direction: 'down',
      defaultEmote: 'exclaim',
      personality: 'Bem-humorado, cuida da feirinha e adora bater recorde no fliperama ao lado.',
      wanderBounds: { minX: 26.2, maxX: 29.4, minY: 11.2, maxY: 12.8 },
      dialogue: [
        'Montamos a Tenda Fliperama bem ao lado da feirinha!',
        'Tenta bater meu recorde no Jurassir ou no Campo Minado!',
      ],
      dialogueByTime: {
        manha: [
          { text: 'E aí! Maçãs frescas de um lado e fliperama retrô do outro!', emote: 'exclaim', mood: 'surprised' },
          { text: 'Quase passei dos 500 pontos no Jurassir hoje cedo.', emote: 'sweat' },
        ],
        tarde: [
          { text: 'Entre uma caixa de cenoura e outra eu treino na Cobrinha.', mood: 'happy' },
          { text: 'Cuidado com o barril azul do Campo Minado ali no canto!', emote: 'exclaim' },
        ],
        noite: [
          { text: 'A tenda roxa fica ainda mais estilosa sob a luz dos lampiões.', emote: 'music', mood: 'happy' },
          { text: 'Amanhã cedo tem mais colheita lá na horta sul!' },
        ],
      },
    },
  ],
};
