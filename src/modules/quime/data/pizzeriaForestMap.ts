import type { FnafCustomPropPlacement } from '../fnaf/fnafTypes';
import type { MapPropInstance, QuimeMapData, TileRef } from '../types';

const MAP_W = 36;
const MAP_H = 26;
const TILE = 48;

const OA5 = 'Outside_A5';
const OB = 'Outside_B';
const OC = 'Outside_C';
const IB = 'Inside_B';

const T = {
  darkGrass: { sheet: OA5, tx: 0, ty: 2, hue: 150 } satisfies TileRef,
  darkGrassAlt: { sheet: OA5, tx: 4, ty: 2, hue: 175 } satisfies TileRef,
  mossFloor: { sheet: OA5, tx: 0, ty: 2, hue: 210 } satisfies TileRef,
  asphalt: { sheet: OA5, tx: 0, ty: 4, hue: 215 } satisfies TileRef,
  crackedDirt: { sheet: OA5, tx: 2, ty: 3, hue: 25 } satisfies TileRef,
  facadeWallL: { sheet: OA5, tx: 5, ty: 0, hue: 335 } satisfies TileRef,
  facadeWallM: { sheet: OA5, tx: 6, ty: 0, hue: 335 } satisfies TileRef,
  facadeWallR: { sheet: OA5, tx: 7, ty: 0, hue: 335 } satisfies TileRef,
  facadeBase: { sheet: OA5, tx: 3, ty: 3, hue: 340 } satisfies TileRef,
  stepStone: { sheet: OB, tx: 12, ty: 1, hue: 200 } satisfies TileRef,
  doormat: { sheet: OB, tx: 11, ty: 5, hue: 345 } satisfies TileRef,
  wildShrub: { sheet: OB, tx: 10, ty: 15, hue: 160 } satisfies TileRef,
} as const;

function emptyGrid(w: number, h: number): Array<Array<TileRef | null>> {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => null));
}

function buildGround(): Array<Array<TileRef | null>> {
  const g = emptyGrid(MAP_W, MAP_H);

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const n = (x * 7 + y * 11) % 9;
      g[y][x] = n === 0 ? T.mossFloor : n % 3 === 0 ? T.darkGrassAlt : T.darkGrass;
    }
  }

  // Trilha de terra/asfalto gasto vindo do Leste (Vila Centro) até a clareira central
  for (let x = 22; x < MAP_W; x++) {
    const offsetY = x > 28 ? 0 : x > 25 ? 1 : 2;
    const ry = 11 + offsetY;
    for (let dy = 0; dy <= 2; dy++) {
      if (g[ry + dy]) {
        g[ry + dy][x] = (x + dy) % 4 === 0 ? T.crackedDirt : T.asphalt;
      }
    }
  }

  // Pátio / estacionamento de asfalto gasto na clareira em frente à Freddy Fazbear's Pizza
  for (let y = 12; y <= 19; y++) {
    for (let x = 10; x <= 25; x++) {
      const border = y === 12 || y === 19 || x === 10 || x === 25;
      g[y][x] = border && (x + y) % 2 === 0 ? T.crackedDirt : T.asphalt;
    }
  }

  // Paredes de alvenaria escura da fachada da Freddy Fazbear's Pizza (x=12..23, y=7..11)
  for (let y = 7; y <= 11; y++) {
    for (let x = 12; x <= 23; x++) {
      if (y === 11) {
        g[y][x] = T.facadeBase;
      } else if (x === 12) {
        g[y][x] = T.facadeWallL;
      } else if (x === 23) {
        g[y][x] = T.facadeWallR;
      } else {
        g[y][x] = T.facadeWallM;
      }
    }
  }

  return g;
}

function buildGroundDetails(): Array<Array<TileRef | null>> {
  const d = emptyGrid(MAP_W, MAP_H);

  // Pedras de transição a Leste rumo à Vila Centro
  for (let x = 31; x < MAP_W; x++) {
    d[11][x] = T.stepStone;
    d[12][x] = T.stepStone;
  }

  // Tapete duplo na entrada principal da pizzaria
  d[12][17] = T.doormat;
  d[12][18] = T.doormat;

  // Vegetação rasteira sombria espalhada pelas bordas da clareira
  const shrubs: ReadonlyArray<[number, number]> = [
    [9, 13], [9, 18], [26, 16], [26, 19], [14, 20], [21, 20], [28, 9], [30, 15],
  ];
  for (const [sx, sy] of shrubs) {
    if (d[sy]) d[sy][sx] = T.wildShrub;
  }

  return d;
}

function buildProps(): MapPropInstance[] {
  const props: MapPropInstance[] = [
    // Telhados modulares escuros da fachada da Freddy Fazbear's Pizza (x=12..23, y=4..7)
    {
      id: 'fazbear-roof-1',
      sheet: OC,
      tx: 8,
      ty: 3,
      tw: 3,
      th: 3,
      x: 12,
      y: 4.2,
      hue: 295,
      shadow: true,
      sortYOffset: 160,
      collision: { ox: 0, oy: 44, w: 144, h: 100 },
    },
    {
      id: 'fazbear-roof-2',
      sheet: OC,
      tx: 8,
      ty: 3,
      tw: 3,
      th: 3,
      x: 15,
      y: 4.2,
      hue: 325,
      shadow: true,
      sortYOffset: 160,
      collision: { ox: 0, oy: 44, w: 144, h: 100 },
    },
    {
      id: 'fazbear-roof-3',
      sheet: OC,
      tx: 8,
      ty: 3,
      tw: 3,
      th: 3,
      x: 18,
      y: 4.2,
      hue: 325,
      shadow: true,
      sortYOffset: 160,
      collision: { ox: 0, oy: 44, w: 144, h: 100 },
    },
    {
      id: 'fazbear-roof-4',
      sheet: OC,
      tx: 8,
      ty: 3,
      tw: 3,
      th: 3,
      x: 21,
      y: 4.2,
      hue: 295,
      shadow: true,
      sortYOffset: 160,
      collision: { ox: 0, oy: 44, w: 144, h: 100 },
    },
    // Portas duplas da entrada principal (x=17..18, y=9.9)
    {
      id: 'fazbear-front-door-l',
      sheet: OB,
      tx: 2,
      ty: 14,
      tw: 1,
      th: 2,
      x: 17,
      y: 9.85,
      hue: 280,
      sortYOffset: 98,
    },
    {
      id: 'fazbear-front-door-r',
      sheet: OB,
      tx: 2,
      ty: 14,
      tw: 1,
      th: 2,
      x: 18,
      y: 9.85,
      hue: 280,
      sortYOffset: 98,
    },
    // Janelas escuras gradeadas da fachada
    {
      id: 'fazbear-win-1',
      sheet: OB,
      tx: 7,
      ty: 12,
      tw: 1,
      th: 2,
      x: 13.2,
      y: 9.3,
      hue: 255,
      sortYOffset: 98,
    },
    {
      id: 'fazbear-win-2',
      sheet: OB,
      tx: 7,
      ty: 12,
      tw: 1,
      th: 2,
      x: 14.8,
      y: 9.3,
      hue: 255,
      sortYOffset: 98,
    },
    {
      id: 'fazbear-win-3',
      sheet: OB,
      tx: 7,
      ty: 12,
      tw: 1,
      th: 2,
      x: 20.2,
      y: 9.3,
      hue: 255,
      sortYOffset: 98,
    },
    {
      id: 'fazbear-win-4',
      sheet: OB,
      tx: 7,
      ty: 12,
      tw: 1,
      th: 2,
      x: 21.8,
      y: 9.3,
      hue: 255,
      sortYOffset: 98,
    },
    // Placa "HELP WANTED" ao lado da entrada
    {
      id: 'fazbear-help-wanted-sign',
      sheet: OB,
      tx: 9,
      ty: 1,
      tw: 1,
      th: 1,
      x: 20.6,
      y: 12.3,
      hue: 335,
      shadow: true,
      objectAction: 'sign',
      description:
        "PRECISA-SE DE GUARDA NOTURNO — Freddy Fazbear's Pizza (12:00 AM às 06:00 AM). Vigie os monitores, economize bateria e bata o ponto no Escritório de Segurança.",
      collision: { ox: 10, oy: 20, w: 28, h: 22 },
    },
    // Placa da trilha Leste -> Vila Centro
    {
      id: 'forest-east-sign',
      sheet: OB,
      tx: 9,
      ty: 1,
      tw: 1,
      th: 1,
      x: 31.5,
      y: 9.8,
      hue: 195,
      shadow: true,
      objectAction: 'sign',
      description: "LESTE → Vila do Quimê · OESTE ← Clareira da Freddy Fazbear's Pizza.",
      collision: { ox: 10, oy: 20, w: 28, h: 22 },
    },
    // Banco gasto no estacionamento
    {
      id: 'forest-parking-bench',
      sheet: IB,
      tx: 0,
      ty: 14,
      tw: 2,
      th: 1,
      x: 11.5,
      y: 17.8,
      hue: 210,
      shadow: true,
      objectAction: 'seat',
      collision: { ox: 6, oy: 18, w: 84, h: 24 },
    },
  ];

  // Postes de estacionamento sombrios
  const lamps: ReadonlyArray<[string, number, number]> = [
    ['forest-lamp-1', 10.6, 11.4],
    ['forest-lamp-2', 24.4, 11.4],
    ['forest-lamp-3', 27.6, 10.0],
    ['forest-lamp-4', 15.2, 18.2],
    ['forest-lamp-5', 20.4, 18.2],
  ];
  for (const [id, lx, ly] of lamps) {
    props.push({
      id,
      sheet: OB,
      tx: 0,
      ty: 3,
      tw: 1,
      th: 2,
      x: lx,
      y: ly,
      hue: 250,
      collision: { ox: 14, oy: 64, w: 20, h: 22 },
    });
  }

  // Floresta densa ao redor de toda a clareira (árvores grandes + pinheiros altos com Hue Shift sombrio)
  const bigTrees: ReadonlyArray<[number, number, number]> = [
    // Cinturão Norte
    [0.5, 0.4, 165], [3.0, 0.6, 220], [5.6, 0.3, 155], [8.2, 0.7, 250], [10.8, 0.5, 165],
    [13.5, 0.4, 220], [16.5, 0.3, 155], [19.5, 0.4, 250], [22.4, 0.5, 165], [25.2, 0.6, 220],
    [28.0, 0.4, 155], [30.8, 0.7, 250], [33.4, 0.5, 165],
    [1.2, 2.8, 220], [4.4, 3.0, 165], [7.6, 2.6, 250], [9.6, 3.4, 155],
    [24.6, 3.2, 165], [27.4, 3.0, 220], [30.4, 3.4, 155], [33.2, 3.2, 250],
    // Cinturão Oeste denso
    [0.6, 5.6, 165], [3.4, 5.8, 250], [6.4, 5.4, 155], [9.0, 6.2, 220],
    [0.8, 8.6, 220], [3.8, 8.8, 165], [6.8, 8.6, 250],
    [0.6, 11.8, 155], [3.6, 12.0, 220], [6.6, 11.8, 165],
    [0.8, 15.0, 250], [3.8, 15.2, 155], [6.8, 15.4, 220],
    [0.6, 18.2, 165], [3.4, 18.6, 250], [6.4, 18.8, 155],
    // Leste (deixando corredor livre y=10..13 para a trilha da Vila!)
    [25.6, 6.0, 250], [28.4, 6.4, 165], [31.6, 6.2, 220], [33.8, 6.8, 155],
    [27.8, 15.4, 165], [30.8, 15.0, 250], [33.4, 14.8, 220],
    [27.2, 18.4, 220], [30.4, 18.6, 155], [33.2, 18.2, 165],
    // Cinturão Sul denso
    [1.0, 21.4, 220], [4.0, 21.8, 165], [7.2, 21.2, 250], [10.4, 21.6, 155],
    [13.6, 21.8, 220], [16.8, 22.0, 165], [20.0, 21.8, 250], [23.2, 21.4, 155],
    [26.4, 21.6, 220], [29.6, 21.8, 165], [32.8, 21.4, 250],
  ];

  bigTrees.forEach(([tx, ty, hue], idx) => {
    props.push({
      id: `pizzeria-forest-tree-${idx + 1}`,
      sheet: OB,
      tx: 8,
      ty: 6,
      tw: 2,
      th: 2,
      x: tx,
      y: ty,
      hue,
      shadow: true,
      collision: { ox: 22, oy: 58, w: 52, h: 28 },
    });
  });

  // Pinheiros altos intercalados para sensação de floresta fechada
  const pines: ReadonlyArray<[number, number, number]> = [
    [8.4, 9.2, 175], [8.2, 13.6, 240], [8.4, 17.6, 160],
    [26.2, 8.2, 175], [29.4, 7.8, 240], [32.8, 8.0, 160],
    [28.8, 13.8, 175], [32.2, 13.8, 240],
    [12.2, 20.4, 160], [23.0, 20.4, 240],
  ];
  pines.forEach(([px, py, hue], idx) => {
    props.push({
      id: `pizzeria-forest-pine-${idx + 1}`,
      sheet: OB,
      tx: 13,
      ty: 3,
      tw: 1,
      th: 2,
      x: px,
      y: py,
      hue,
      shadow: true,
      collision: { ox: 12, oy: 60, w: 24, h: 24 },
    });
  });

  return props;
}

export const PIZZERIA_FOREST_CUSTOM_PROPS: ReadonlyArray<FnafCustomPropPlacement> = [
  {
    id: 'fazbear-neon-marquee',
    kind: 'facade_sign',
    x: 13.5,
    y: 6.7,
    tw: 9,
    th: 2.3,
    sortYOffset: 175,
  },
];

export const PIZZERIA_FOREST_MAP: QuimeMapData = {
  id: 'pizzeria_forest',
  mapId: 'pizzeria_forest',
  ownerUid: null,
  name: 'Floresta da Pizzaria',
  isIndoor: false,
  weather: 'fog',
  width: MAP_W,
  height: MAP_H,
  tileSize: TILE,
  tilesets: [
    { id: 'Outside_A5', kind: 'A5', path: '/assets/quime/tilesets/Outside_A5.png', cols: 8, rows: 16, tileSize: 48 },
    { id: 'Outside_B', kind: 'B', path: '/assets/quime/tilesets/Outside_B.png', cols: 16, rows: 16, tileSize: 48 },
    { id: 'Outside_C', kind: 'C', path: '/assets/quime/tilesets/Outside_C.png', cols: 16, rows: 16, tileSize: 48 },
    { id: 'Inside_B', kind: 'B', path: '/assets/quime/tilesets/Inside_B.png', cols: 16, rows: 16, tileSize: 48 },
  ],
  ground: buildGround(),
  groundDetails: buildGroundDetails(),
  propsYSort: buildProps(),
  overhead: [],
  collisions: [
    // Bloco sólido da construção da fachada (deixando o degrau da porta em y=12 livre)
    { tx: 12, ty: 6, tw: 12, th: 5.5 },
  ],
  lights: [
    // Brilho neon avermelhado/âmbar do letreiro piscante da Freddy Fazbear's Pizza
    { id: 'forest-marquee-glow-l', x: 15.5, y: 8.6, radius: 138, hue: 335, intensity: 0.62 },
    { id: 'forest-marquee-glow-r', x: 20.5, y: 8.6, radius: 138, hue: 10, intensity: 0.62 },
    { id: 'forest-door-light', x: 18.0, y: 12.1, radius: 112, hue: 0, intensity: 0.52 },
    // Postes sombrios do estacionamento e trilha
    { id: 'forest-lamp-l1', x: 11.1, y: 12.2, radius: 104, hue: 250, intensity: 0.38 },
    { id: 'forest-lamp-l2', x: 24.9, y: 12.2, radius: 104, hue: 250, intensity: 0.38 },
    { id: 'forest-lamp-trail', x: 28.1, y: 10.8, radius: 108, hue: 0, intensity: 0.42 },
    { id: 'forest-lamp-s1', x: 15.7, y: 19.0, radius: 96, hue: 0, intensity: 0.35 },
    { id: 'forest-lamp-s2', x: 20.9, y: 19.0, radius: 96, hue: 0, intensity: 0.35 },
  ],
  portals: [
    {
      id: 'east-to-vila',
      tx: 35.05,
      ty: 10.5,
      tw: 0.9,
      th: 2.5,
      targetMapId: 'vila-quime-pracinha',
      targetTx: 1.8,
      targetTy: 9.0,
      targetDirection: 'right',
      label: 'Voltar para Vila do Quimê',
    },
    {
      id: 'enter-fnaf-pizzeria',
      tx: 16.9,
      ty: 11.75,
      tw: 2.2,
      th: 0.85,
      targetMapId: 'fnaf_pizzeria',
      targetTx: 32.0,
      targetTy: 23.2,
      targetDirection: 'up',
      label: "Entrar na Freddy Fazbear's Pizza",
    },
  ],
  interactables: [
    {
      id: 'int-fazbear-help-wanted',
      label: 'Cartaz: Guarda Noturno',
      tx: 21.1,
      ty: 12.8,
      radiusPx: 72,
      objectAction: 'sign',
      linkedPropId: 'fazbear-help-wanted-sign',
      lines: [
        "PRECISA-SE DE GUARDA NOTURNO — Freddy Fazbear's Pizza (12:00 AM – 06:00 AM).",
        'Entre pela porta principal e caminhe até o Escritório de Segurança no sul da pizzaria para iniciar turnos Solo ou Co-op!',
      ],
    },
    {
      id: 'int-forest-east-sign',
      label: 'Placa da Trilha',
      tx: 32.0,
      ty: 10.3,
      radiusPx: 70,
      objectAction: 'sign',
      linkedPropId: 'forest-east-sign',
      lines: ["LESTE → Vila do Quimê · OESTE ← Clareira da Freddy Fazbear's Pizza."],
    },
    {
      id: 'int-forest-bench',
      label: 'Sentar no Banco',
      tx: 12.5,
      ty: 18.3,
      radiusPx: 70,
      objectAction: 'seat',
      linkedPropId: 'forest-parking-bench',
      lines: [],
    },
  ],
  playerSpawn: {
    tx: 33.2,
    ty: 11.6,
    direction: 'left',
  },
  npcs: [
    {
      id: 'npc-ex-guarda-jeremias',
      name: 'Ex-Guarda Jeremias',
      character: { path: '/assets/quime/characters/People1.png', index: 6, hue: 215 },
      face: { path: '/assets/quime/faces/People1.png', index: 6, isExpressionSheet: false },
      x: 23.2 * TILE,
      y: 15.2 * TILE,
      direction: 'left',
      defaultEmote: 'sweat',
      personality: 'ex-guarda noturno assustado mas prestativo que conhece os segredos dos 7 animatrônicos da pizzaria',
      wanderBounds: { minX: 21.5, maxX: 24.5, minY: 14.2, maxY: 17.0 },
      dialogueByTime: {
        manha: [
          {
            text: 'Durante o dia a pizzaria parece inofensiva... você pode entrar, passear pelo palco e até jogar nos fliperamas do Prize Corner.',
            emote: 'sweat',
          },
          {
            text: 'Mas se bater o cartão no Relógio de Ponto lá no Escritório de Segurança, as luzes apagam e o turno da meia-noite começa pra valer!',
          },
        ],
        tarde: [
          {
            text: 'Dica de veterano: nunca esqueça de dar corda na Music Box do Prize Corner no monitor CCTV... e fique de olho na temperatura pro Springtrap não descer pelos dutos!',
            emote: 'exclaim',
            mood: 'surprised',
          },
        ],
        noite: [
          {
            text: 'Ouviu esse zumbido vindo lá de dentro?! Se for encarar o turno até as 6 AM, chame amigos no modo Co-op pra dividir as portas, o terminal e o monitor!',
            emote: 'sweat',
            mood: 'surprised',
          },
        ],
      },
    },
  ],
};
