import type { MapPropInstance, QuimeMapData, TileRef } from '../types';

const MAP_W = 32;
const MAP_H = 24;
const TILE = 48;

const OA5 = 'Outside_A5';
const OB = 'Outside_B';
const OC = 'Outside_C';

const T = {
  grass: { sheet: OA5, tx: 0, ty: 2 } satisfies TileRef,
  grassAlt: { sheet: OA5, tx: 4, ty: 2 } satisfies TileRef,
  cobble: { sheet: OA5, tx: 0, ty: 4 } satisfies TileRef,
  stepStone: { sheet: OB, tx: 12, ty: 1 } satisfies TileRef,
  flowerPink: { sheet: OB, tx: 9, ty: 4 } satisfies TileRef,
  flowerBlue: { sheet: OB, tx: 10, ty: 4 } satisfies TileRef,
  flowerGold: { sheet: OB, tx: 11, ty: 4 } satisfies TileRef,
} as const;

function emptyGrid(w: number, h: number): Array<Array<TileRef | null>> {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => null));
}

function buildGround(): Array<Array<TileRef | null>> {
  const g = emptyGrid(MAP_W, MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      g[y][x] = (x * 3 + y * 5) % 7 === 0 ? T.grassAlt : T.grass;
    }
  }
  // Avenida central Sul -> Norte (x=15..16) e alamedas dos lotes (y=9 e y=17)
  for (let y = 3; y < MAP_H; y++) {
    g[y][15] = T.cobble;
    g[y][16] = T.cobble;
  }
  for (let x = 5; x <= 26; x++) {
    g[9][x] = T.cobble;
    g[17][x] = T.cobble;
  }
  return g;
}

function buildGroundDetails(): Array<Array<TileRef | null>> {
  const d = emptyGrid(MAP_W, MAP_H);
  // Entradas de pedra dos 4 lotes
  const entries: ReadonlyArray<[number, number]> = [
    [8, 8],
    [23, 8],
    [8, 16],
    [23, 16],
  ];
  for (const [ex, ey] of entries) {
    d[ey][ex] = T.stepStone;
  }
  // Canteiros floridos da vizinhança
  d[10][12] = T.flowerPink;
  d[10][19] = T.flowerBlue;
  d[18][12] = T.flowerGold;
  d[18][19] = T.flowerPink;
  d[5][14] = T.flowerBlue;
  d[5][17] = T.flowerGold;
  return d;
}

function buildHouseLot(
  prefix: string,
  x: number,
  y: number,
  roofHue: number,
  lotLabel: string
): MapPropInstance[] {
  return [
    // Telhado e fachada estilo chalé MZ (3x3 + parede/porta/janelas)
    {
      id: `${prefix}-roof`,
      sheet: OC,
      tx: 8,
      ty: 3,
      tw: 3,
      th: 3,
      x,
      y,
      hue: roofHue || undefined,
      sortYOffset: 138,
      collision: { ox: 4, oy: 48, w: 136, h: 92 },
    },
    {
      id: `${prefix}-door`,
      sheet: OB,
      tx: 2,
      ty: 14,
      tw: 1,
      th: 2,
      x: x + 1,
      y: y + 1.55,
      hue: roofHue || undefined,
      sortYOffset: 94,
    },
    {
      id: `${prefix}-win-l`,
      sheet: OB,
      tx: 1,
      ty: 14,
      tw: 1,
      th: 2,
      x: x + 0.05,
      y: y + 1.35,
      sortYOffset: 94,
    },
    {
      id: `${prefix}-win-r`,
      sheet: OB,
      tx: 1,
      ty: 14,
      tw: 1,
      th: 2,
      x: x + 1.95,
      y: y + 1.35,
      sortYOffset: 94,
    },
    {
      id: `${prefix}-sign`,
      sheet: OB,
      tx: 9,
      ty: 1,
      tw: 1,
      th: 1,
      x: x + 3.25,
      y: y + 2.4,
      shadow: true,
      objectAction: 'sign',
      description: lotLabel,
      collision: { ox: 10, oy: 20, w: 28, h: 22 },
    },
  ];
}

function buildProps(): MapPropInstance[] {
  const props: MapPropInstance[] = [
    ...buildHouseLot('lot-1', 7, 4.4, 0, 'LOTE 01 — Casa Modelo Aberta (Molde Fase 5B).'),
    ...buildHouseLot('lot-2', 22, 4.4, 155, 'LOTE 02 — Reservado para Morador (Fase 5B).'),
    ...buildHouseLot('lot-3', 7, 12.4, 285, 'LOTE 03 — Reservado para Morador (Fase 5B).'),
    ...buildHouseLot('lot-4', 22, 12.4, 330, 'LOTE 04 — Reservado para Morador (Fase 5B).'),
    // Bancos arborizados da alameda central (sentáveis!)
    {
      id: 'res-bench-north',
      sheet: 'Inside_B',
      tx: 0,
      ty: 14,
      tw: 2,
      th: 1,
      x: 14.5,
      y: 3.2,
      shadow: true,
      objectAction: 'seat',
      collision: { ox: 6, oy: 18, w: 84, h: 24 },
    },
    {
      id: 'res-bench-mid',
      sheet: 'Inside_B',
      tx: 0,
      ty: 14,
      tw: 2,
      th: 1,
      x: 12.2,
      y: 12.8,
      shadow: true,
      objectAction: 'seat',
      collision: { ox: 6, oy: 18, w: 84, h: 24 },
    },
    // Placa de boas-vindas ao Sul
    {
      id: 'res-welcome-sign',
      sheet: OB,
      tx: 9,
      ty: 1,
      tw: 1,
      th: 1,
      x: 17.3,
      y: 20.3,
      shadow: true,
      objectAction: 'sign',
      description: 'ÁREA RESIDENCIAL — Vizinhança do Bosque · Sul: Vila do Quimê.',
      collision: { ox: 10, oy: 20, w: 28, h: 22 },
    },
  ];

  // Postes de luz da vizinhança
  const lampCoords: ReadonlyArray<[string, number, number]> = [
    ['res-lamp-1', 14, 7.6],
    ['res-lamp-2', 17, 7.6],
    ['res-lamp-3', 14, 15.6],
    ['res-lamp-4', 17, 15.6],
  ];
  for (const [id, lx, ly] of lampCoords) {
    props.push({
      id,
      sheet: OB,
      tx: 0,
      ty: 3,
      tw: 1,
      th: 2,
      x: lx,
      y: ly,
      hue: 330,
      collision: { ox: 14, oy: 64, w: 20, h: 22 },
    });
  }

  // Cinturão de árvores do bosque ao redor dos lotes
  const trees: ReadonlyArray<[number, number, number]> = [
    [1, 1, 0], [3.6, 1, 335], [11.5, 1, 120], [18.5, 1, 0], [26.5, 1, 260], [29, 1.2, 0],
    [1, 5, 120], [1, 9.5, 0], [1, 14, 335], [1, 18.5, 0],
    [29, 5.2, 335], [29, 9.8, 0], [29, 14.2, 120], [29, 18.6, 0],
    [4.2, 20.4, 0], [8.5, 20.5, 260], [21.5, 20.5, 335], [26, 20.4, 0],
    [18.5, 12.2, 355],
  ];
  trees.forEach(([tx, ty, hue], idx) => {
    props.push({
      id: `res-tree-${idx + 1}`,
      sheet: OB,
      tx: 8,
      ty: 6,
      tw: 2,
      th: 2,
      x: tx,
      y: ty,
      hue: hue || undefined,
      shadow: true,
      collision: { ox: 22, oy: 58, w: 52, h: 28 },
    });
  });

  return props;
}

export const AREA_RESIDENCIAL_MAP: QuimeMapData = {
  id: 'area-residencial',
  mapId: 'area-residencial',
  ownerUid: null,
  name: 'Área Residencial',
  isIndoor: false,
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
  collisions: [],
  lights: [
    { id: 'res-light-1', x: 14.5, y: 8.2, radius: 112, hue: 0, intensity: 0.46 },
    { id: 'res-light-2', x: 17.5, y: 8.2, radius: 112, hue: 0, intensity: 0.46 },
    { id: 'res-light-3', x: 14.5, y: 16.2, radius: 112, hue: 0, intensity: 0.46 },
    { id: 'res-light-4', x: 17.5, y: 16.2, radius: 112, hue: 0, intensity: 0.46 },
    { id: 'res-light-lot1', x: 8.5, y: 7.4, radius: 96, hue: 25, intensity: 0.4 },
    { id: 'res-light-lot2', x: 23.5, y: 7.4, radius: 96, hue: 25, intensity: 0.4 },
  ],
  portals: [
    {
      id: 'south-to-vila',
      tx: 15,
      ty: 23.1,
      tw: 2,
      th: 0.85,
      targetMapId: 'vila-quime-pracinha',
      targetTx: 18.5,
      targetTy: 1.65,
      targetDirection: 'down',
      label: 'Voltar para Vila do Quimê',
    },
    {
      id: 'enter-casa-padrao',
      tx: 7.9,
      ty: 7.45,
      tw: 1.2,
      th: 0.8,
      targetMapId: 'casa-padrao-interior',
      targetTx: 5.5,
      targetTy: 7.4,
      targetDirection: 'up',
      label: 'Entrar na Casa Modelo',
    },
  ],
  interactables: [
    {
      id: 'int-lot1-sign',
      label: 'Placa do Lote 01',
      tx: 10.75,
      ty: 7.3,
      radiusPx: 68,
      objectAction: 'sign',
      linkedPropId: 'lot-1-sign',
      lines: ['LOTE 01 — Casa Modelo Aberta (Molde oficial para casas dos moradores na Fase 5B).'],
    },
    {
      id: 'int-lot2-sign',
      label: 'Placa do Lote 02',
      tx: 25.75,
      ty: 7.3,
      radiusPx: 68,
      objectAction: 'sign',
      linkedPropId: 'lot-2-sign',
      lines: ['LOTE 02 — Lote residencial preparado para morador online (Fase 5B).'],
    },
    {
      id: 'int-lot3-sign',
      label: 'Placa do Lote 03',
      tx: 10.75,
      ty: 15.3,
      radiusPx: 68,
      objectAction: 'sign',
      linkedPropId: 'lot-3-sign',
      lines: ['LOTE 03 — Lote residencial preparado para morador online (Fase 5B).'],
    },
    {
      id: 'int-lot4-sign',
      label: 'Placa do Lote 04',
      tx: 25.75,
      ty: 15.3,
      radiusPx: 68,
      objectAction: 'sign',
      linkedPropId: 'lot-4-sign',
      lines: ['LOTE 04 — Lote residencial preparado para morador online (Fase 5B).'],
    },
    {
      id: 'int-res-welcome',
      label: 'Placa da Vizinhança',
      tx: 17.8,
      ty: 20.8,
      radiusPx: 68,
      objectAction: 'sign',
      linkedPropId: 'res-welcome-sign',
      lines: ['ÁREA RESIDENCIAL — Vizinhança do Bosque · Sul: Vila do Quimê.'],
    },
    {
      id: 'int-res-bench-north',
      label: 'Sentar no Banco',
      tx: 15.5,
      ty: 3.7,
      radiusPx: 68,
      objectAction: 'seat',
      linkedPropId: 'res-bench-north',
      lines: [],
    },
    {
      id: 'int-res-bench-mid',
      label: 'Sentar no Banco',
      tx: 13.2,
      ty: 13.3,
      radiusPx: 68,
      objectAction: 'seat',
      linkedPropId: 'res-bench-mid',
      lines: [],
    },
  ],
  playerSpawn: {
    tx: 15.5,
    ty: 20.6,
    direction: 'up',
  },
  npcs: [
    {
      id: 'npc-zeladora-bosque',
      name: 'Amélia',
      character: { path: '/assets/quime/characters/People1.png', index: 5 },
      face: { path: '/assets/quime/faces/People1.png', index: 5, isExpressionSheet: false },
      x: 16 * TILE,
      y: 12 * TILE,
      direction: 'down',
      defaultEmote: 'music',
      wanderBounds: { minX: 14.5, maxX: 17.5, minY: 10.5, maxY: 14.5 },
      dialogueByTime: {
        manha: [{ text: 'Bom dia! Os lotes da Área Residencial já estão prontos esperando novos vizinhos. A Casa Modelo no Lote 01 está aberta!', emote: 'heart', mood: 'happy' }],
        tarde: [{ text: 'Adoro caminhar sob as árvores da alameda no fim da tarde. Experimente descansar na cama ou abrir o guarda-roupas da Casa Modelo!' }],
        noite: [{ text: 'As lanternas do bosque deixam a vizinhança tão serena à noite.' }],
      },
    },
  ],
};
