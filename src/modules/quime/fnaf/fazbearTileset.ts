import type { FnafAnimatronicId } from './fnafTypes';
import {
  createOffscreenCanvas,
  ditherArea,
  drawAnimatronicWorldSprite,
  drawFnafCustomProp,
  px,
} from './fnafSprites';

export const FAZBEAR_TILESET_ID = 'Fazbear_B' as const;
export const FAZBEAR_TILESET_VIRTUAL_PATH = 'procedural:Fazbear_B' as const;

export const FAZBEAR_TILE_SIZE = 48 as const;
export const FAZBEAR_TILESET_COLS = 16 as const;
export const FAZBEAR_TILESET_ROWS = 16 as const;
export const FAZBEAR_TILESET_PIXEL_SIZE = 768 as const;

export interface FazbearTileCoordEntry {
  readonly tx: number;
  readonly ty: number;
  readonly tw: number;
  readonly th: number;
  readonly description: string;
}

/**
 * Mapeamento oficial documentado de coordenadas (tx, ty, tw, th) na folha procedural Fazbear_B (768x768px, tiles 48x48px)
 * para uso no Editor de Mapas do Quimê e nos mapas da pizzaria Fazbear.
 */
export const FAZBEAR_TILE_COORDS = {
  // --- Linha ty=0: Pisos e Paredes (1x1 = 48x48px) ---
  floorCheckerClassic: {
    tx: 0,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Piso xadrez P&B clássico',
  },
  floorCheckerDark: {
    tx: 1,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Piso xadrez P&B variante escura',
  },
  floorCheckerRedBlack: {
    tx: 2,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Piso xadrez vermelho/preto',
  },
  floorCheckerBluePurple: {
    tx: 3,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Piso xadrez azul-roxo/preto',
  },
  floorStageRedWood: {
    tx: 4,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Madeira vermelha de palco',
  },
  floorVentGrate: {
    tx: 5,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Grade metálica de duto',
  },
  floorKitchenIndustrial: {
    tx: 6,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Piso industrial sujo de cozinha',
  },
  floorReceptionStarCarpet: {
    tx: 7,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Carpete vermelho estrelado de recepção',
  },
  wallFazbearTopDark: {
    tx: 8,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Topo de parede escura Fazbear',
  },
  wallFazbearFrontStripe: {
    tx: 9,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Parede frontal Fazbear com faixa xadrez vermelha/branca/preta e rodapé escuro',
  },
  wallVentMetal: {
    tx: 10,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Parede de duto metálico',
  },
  hazardStripeYellowBlack: {
    tx: 11,
    ty: 0,
    tw: 1,
    th: 1,
    description: 'Faixa de alerta amarela/preta',
  },

  // --- Linha ty=1: Pôsteres, Painéis, Cadeiras, Props 1x1 e Bancadas 2x1 ---
  posterCelebrate: {
    tx: 0,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Pôster CELEBRATE! (Freddy/Bonnie/Chica)',
  },
  posterLetsParty: {
    tx: 1,
    ty: 1,
    tw: 1,
    th: 1,
    description: "Pôster LET'S PARTY!",
  },
  posterRules: {
    tx: 2,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Pôster RULES',
  },
  posterItsMeGold: {
    tx: 3,
    ty: 1,
    tw: 1,
    th: 1,
    description: "Pôster IT'S ME dourado",
  },
  doorPanelLeft: {
    tx: 4,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Painel de porta/luz esq. (botão vermelho topo + branco base)',
  },
  doorPanelRight: {
    tx: 5,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Painel de porta/luz dir.',
  },
  partyChairRed: {
    tx: 6,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Cadeira de festa vermelha',
  },
  partyChairPurple: {
    tx: 7,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Cadeira de festa roxa',
  },
  officeSwivelChair: {
    tx: 8,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Cadeira giratória de escritório',
  },
  pizzaBoxesAndCupcake: {
    tx: 9,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Caixas de pizza empilhadas + Mr. Cupcake',
  },
  hangingCeilingWires: {
    tx: 10,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Fios pendurados de teto',
  },
  standaloneCrtMonitor: {
    tx: 11,
    ty: 1,
    tw: 1,
    th: 1,
    description: 'Monitor CRT avulso',
  },
  ventHatchLock: {
    tx: 12,
    ty: 1,
    tw: 2,
    th: 1,
    description: 'Comporta/trava de duto (2x1)',
  },
  endoskeletonWorkbench: {
    tx: 14,
    ty: 1,
    tw: 2,
    th: 1,
    description: 'Bancada de endoesqueleto (2x1)',
  },

  // --- Linhas ty=2..3: Grandes Estruturas e Mobiliário (th=2) ---
  showStageCurtain: {
    tx: 0,
    ty: 2,
    tw: 3,
    th: 2,
    description: 'Cortina vermelha de palco Show Stage com holofotes (3x2)',
  },
  pirateCoveCurtain: {
    tx: 3,
    ty: 2,
    tw: 3,
    th: 2,
    description: 'Cortina roxa estrelada da Pirate Cove (3x2)',
  },
  partyTable: {
    tx: 6,
    ty: 2,
    tw: 2,
    th: 2,
    description: 'Mesa de festa com toalha branca, confetes e chapéus cônicos (2x2)',
  },
  prizeCounterMusicBox: {
    tx: 8,
    ty: 2,
    tw: 2,
    th: 2,
    description: 'Balcão + Caixa de Música Prize Box (2x2)',
  },
  securityOfficeDesk: {
    tx: 10,
    ty: 2,
    tw: 2,
    th: 2,
    description: 'Mesa do Escritório de Segurança com 3 CRTs, ventilador e refri (2x2)',
  },
  partsServiceShelf: {
    tx: 12,
    ty: 2,
    tw: 2,
    th: 2,
    description: 'Estante de cabeças/peças de reposição Parts & Service (2x2)',
  },
  kitchenIndustrialStove: {
    tx: 14,
    ty: 2,
    tw: 2,
    th: 2,
    description: 'Fogão/forno industrial de pizza + panelas Kitchen (2x2)',
  },

  // --- Linhas ty=4..5: Objetos Altos (1x2 = 48x96px) ---
  arcadeFazbearRed: {
    tx: 0,
    ty: 4,
    tw: 1,
    th: 2,
    description: 'Fliperama Fazbear vermelho (1x2)',
  },
  arcadeFoxyPurpleBlue: {
    tx: 1,
    ty: 4,
    tw: 1,
    th: 2,
    description: 'Fliperama Foxy roxo/azul (1x2)',
  },
  arcadeChicaYellowGreen: {
    tx: 2,
    ty: 4,
    tw: 1,
    th: 2,
    description: 'Fliperama Chica amarelo/verde (1x2)',
  },
  steelDoorLeftOpen: {
    tx: 3,
    ty: 4,
    tw: 1,
    th: 2,
    description: 'Porta de aço esquerda aberta/batente (1x2)',
  },
  steelDoorRightOpen: {
    tx: 4,
    ty: 4,
    tw: 1,
    th: 2,
    description: 'Porta de aço direita aberta/batente (1x2)',
  },
  freddyMaskStand: {
    tx: 5,
    ty: 4,
    tw: 1,
    th: 2,
    description: 'Suporte com Máscara do Freddy (1x2)',
  },
  serviceTerminal: {
    tx: 6,
    ty: 4,
    tw: 1,
    th: 2,
    description: 'Terminal de Serviço verde-fósforo (1x2)',
  },
  punchClock: {
    tx: 7,
    ty: 4,
    tw: 1,
    th: 2,
    description: 'Relógio de Ponto metálico (1x2)',
  },
  stageSpeakerColumn: {
    tx: 8,
    ty: 4,
    tw: 1,
    th: 2,
    description: 'Coluna de caixas de som de palco (1x2)',
  },

  // --- Linhas ty=6..7: Estátuas / Personagens Colocáveis no Editor (1x2 = 48x96px) ---
  animatronicFreddy: {
    tx: 0,
    ty: 6,
    tw: 1,
    th: 2,
    description: 'Freddy Fazbear (1x2)',
  },
  animatronicBonnie: {
    tx: 1,
    ty: 6,
    tw: 1,
    th: 2,
    description: 'Bonnie (1x2)',
  },
  animatronicChica: {
    tx: 2,
    ty: 6,
    tw: 1,
    th: 2,
    description: 'Chica (1x2)',
  },
  animatronicFoxy: {
    tx: 3,
    ty: 6,
    tw: 1,
    th: 2,
    description: 'Foxy (1x2)',
  },
  animatronicPuppet: {
    tx: 4,
    ty: 6,
    tw: 1,
    th: 2,
    description: 'The Puppet (1x2)',
  },
  animatronicGoldenFreddy: {
    tx: 5,
    ty: 6,
    tw: 1,
    th: 2,
    description: 'Golden Freddy (1x2)',
  },
  animatronicSpringtrap: {
    tx: 6,
    ty: 6,
    tw: 1,
    th: 2,
    description: 'Springtrap (1x2)',
  },
} as const satisfies Record<string, FazbearTileCoordEntry>;

let cachedTilesetCanvas: HTMLCanvasElement | null = null;
let cachedTilesetDataUrl: string | null = null;

function withTileClip(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  tw: number,
  th: number,
  fn: (x: number, y: number, w: number, h: number) => void
): void {
  const x = tx * FAZBEAR_TILE_SIZE;
  const y = ty * FAZBEAR_TILE_SIZE;
  const w = tw * FAZBEAR_TILE_SIZE;
  const h = th * FAZBEAR_TILE_SIZE;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  fn(x, y, w, h);
  ctx.restore();
}

function paintCheckerTile48(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lightMain: string,
  lightHi: string,
  lightShadow: string,
  darkMain: string,
  darkHi: string,
  grout: string
): void {
  // Grade 4x4 de ladrilhos cerâmicos 12x12px (encaixe contínuo perfeito entre tiles 48x48)
  const sub = 12;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const sx = x + col * sub;
      const sy = y + row * sub;
      const isLight = (row + col) % 2 === 0;
      px(ctx, sx, sy, sub, sub, grout);
      if (isLight) {
        px(ctx, sx + 1, sy + 1, sub - 2, sub - 2, lightMain);
        px(ctx, sx + 1, sy + 1, sub - 3, 1, lightHi);
        px(ctx, sx + 1, sy + 1, 1, sub - 3, lightHi);
        px(ctx, sx + 2, sy + sub - 2, sub - 3, 1, lightShadow);
        ditherArea(ctx, sx + 7, sy + 7, 3, 3, lightShadow, 1, (row + col) % 2);
      } else {
        px(ctx, sx + 1, sy + 1, sub - 2, sub - 2, darkMain);
        px(ctx, sx + 1, sy + 1, sub - 4, 1, darkHi);
      }
    }
  }
}

function paintFloorAndWallRow0(ctx: CanvasRenderingContext2D): void {
  // (0,0) Piso xadrez P&B clássico
  withTileClip(ctx, 0, 0, 1, 1, (x, y) => {
    paintCheckerTile48(ctx, x, y, '#E2E8F0', '#F8FAFC', '#CBD5E1', '#1E222D', '#2D3342', '#0F1117');
  });

  // (1,0) Piso xadrez P&B variante escura (corredores em penumbra)
  withTileClip(ctx, 1, 0, 1, 1, (x, y) => {
    paintCheckerTile48(ctx, x, y, '#8E99AB', '#AAB5C7', '#6E788A', '#12141C', '#1D202B', '#090A0F');
  });

  // (2,0) Piso xadrez vermelho/preto
  withTileClip(ctx, 2, 0, 1, 1, (x, y) => {
    paintCheckerTile48(ctx, x, y, '#B91C1C', '#DC2626', '#881313', '#18131A', '#27202B', '#0B090D');
  });

  // (3,0) Piso xadrez azul-roxo/preto
  withTileClip(ctx, 3, 0, 1, 1, (x, y) => {
    paintCheckerTile48(ctx, x, y, '#4F46E5', '#6366F1', '#3730A3', '#131122', '#201D38', '#090812');
  });

  // (4,0) Madeira vermelha de palco (tábuas envernizadas contínuas com veios de 1px)
  withTileClip(ctx, 4, 0, 1, 1, (x, y, w, h) => {
    px(ctx, x, y, w, h, '#69261E');
    const plankH = 8;
    for (let row = 0; row < 6; row += 1) {
      const py0 = y + row * plankH;
      px(ctx, x, py0, w, 1, '#3A130E');
      px(ctx, x, py0 + 1, w, 1, '#8C372B');
      ditherArea(ctx, x, py0 + 3, w, 2, '#7A2E24', 2, row % 2);
      const jointX = x + ((row * 19 + 8) % 40) + 4;
      px(ctx, jointX, py0 + 1, 1, plankH - 1, '#3A130E');
      px(ctx, jointX + 2, py0 + 2, 1, 1, '#260B08');
      px(ctx, jointX - 3, py0 + 5, 1, 1, '#260B08');
    }
  });

  // (5,0) Grade metálica de duto
  withTileClip(ctx, 5, 0, 1, 1, (x, y, w, h) => {
    px(ctx, x, y, w, h, '#090B10');
    // Moldura de aço escovado
    px(ctx, x, y, w, 4, '#475569');
    px(ctx, x, y + h - 4, w, 4, '#334155');
    px(ctx, x, y, 4, h, '#475569');
    px(ctx, x + w - 4, y, 4, h, '#334155');
    px(ctx, x + 1, y + 1, w - 2, 1, '#94A3B8');
    // Grelha perfurada interna e barra central
    for (let gy = y + 6; gy < y + h - 5; gy += 4) {
      px(ctx, x + 5, gy, w - 10, 2, '#334155');
      px(ctx, x + 5, gy, w - 10, 1, '#64748B');
    }
    px(ctx, x + 23, y + 4, 2, h - 8, '#475569');
    // Rebites nos 4 cantos
    for (const [rx, ry] of [
      [x + 2, y + 2],
      [x + w - 3, y + 2],
      [x + 2, y + h - 3],
      [x + w - 3, y + h - 3],
    ] as const) {
      px(ctx, rx, ry, 2, 2, '#CBD5E1');
    }
  });

  // (6,0) Piso industrial sujo de cozinha
  withTileClip(ctx, 6, 0, 1, 1, (x, y, w, h) => {
    px(ctx, x, y, w, h, '#3B3F46');
    const cell = 16;
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const cx0 = x + c * cell;
        const cy0 = y + r * cell;
        px(ctx, cx0, cy0, cell, 1, '#26292E');
        px(ctx, cx0, cy0, 1, cell, '#26292E');
        px(ctx, cx0 + 1, cy0 + 1, cell - 2, 1, '#4B5059');
        ditherArea(ctx, cx0 + 3, cy0 + 3, cell - 6, cell - 6, '#32363D', 2, (r + c) % 2);
      }
    }
    // Manchas de gordura, rachadura fina e ralo central metálico
    ditherArea(ctx, x + 6, y + 8, 9, 7, '#27251F', 1, 0);
    ditherArea(ctx, x + 31, y + 28, 10, 8, '#27251F', 1, 1);
    px(ctx, x + 11, y + 34, 6, 1, '#1F2126');
    px(ctx, x + 16, y + 35, 3, 1, '#1F2126');
    // Pequeno ralo industrial
    px(ctx, x + 20, y + 20, 8, 8, '#181A1F');
    for (let gx = x + 21; gx <= x + 26; gx += 2) {
      px(ctx, gx, y + 21, 1, 6, '#64748B');
    }
  });

  // (7,0) Carpete vermelho estrelado de recepção
  withTileClip(ctx, 7, 0, 1, 1, (x, y, w, h) => {
    px(ctx, x, y, w, h, '#6B1220');
    ditherArea(ctx, x, y, w, h, '#821729', 2, 0);
    ditherArea(ctx, x + 1, y + 1, w - 2, h - 2, '#570D19', 4, 1);
    // Estrelas douradas e confetes tecidos no carpete
    const drawCarpetStar = (sx: number, sy: number, col: string): void => {
      px(ctx, sx, sy - 2, 1, 5, col);
      px(ctx, sx - 2, sy, 5, 1, col);
      px(ctx, sx - 1, sy - 1, 3, 3, col);
      px(ctx, sx, sy, 1, 1, '#FEF9C3');
    };
    drawCarpetStar(x + 12, y + 12, '#EAB308');
    drawCarpetStar(x + 36, y + 34, '#EAB308');
    px(ctx, x + 33, y + 10, 2, 2, '#38BDF8');
    px(ctx, x + 14, y + 36, 2, 2, '#A855F7');
    px(ctx, x + 24, y + 22, 2, 2, '#F472B6');
  });

  // (8,0) Topo de parede escura Fazbear
  withTileClip(ctx, 8, 0, 1, 1, (x, y, w, h) => {
    px(ctx, x, y, w, h, '#14111D');
    px(ctx, x, y, w, 3, '#2B243D');
    px(ctx, x, y + h - 4, w, 4, '#241E33');
    px(ctx, x, y + h - 1, w, 1, '#09070E');
    ditherArea(ctx, x + 2, y + 6, w - 4, h - 12, '#1B1626', 2, 0);
  });

  // (9,0) Parede frontal Fazbear (cinza-arroxeada com a icônica faixa xadrez vermelha/branca/preta no meio e rodapé escuro!)
  withTileClip(ctx, 9, 0, 1, 1, (x, y, w) => {
    // Metade superior cinza-arroxeada texturizada
    px(ctx, x, y, w, 20, '#4B445E');
    px(ctx, x, y, w, 2, '#62597A');
    ditherArea(ctx, x, y + 3, w, 16, '#423B54', 2, 0);

    // Icônica faixa xadrez Fazbear vermelha / branca / preta no meio (y+20..y+30)
    px(ctx, x, y + 20, w, 1, '#B91C1C');
    const sq = 4;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        const cx0 = x + col * sq;
        const cy0 = y + 21 + row * sq;
        const mod = (col + row) % 3;
        const colHex = mod === 0 ? '#F8FAFC' : mod === 1 ? '#111116' : '#DC2626';
        px(ctx, cx0, cy0, sq, sq, colHex);
      }
    }
    px(ctx, x, y + 29, w, 1, '#991B1B');

    // Parede inferior mais escura + rodapé escuro frisado
    px(ctx, x, y + 30, w, 11, '#322D40');
    ditherArea(ctx, x, y + 31, w, 9, '#2A2536', 2, 1);
    px(ctx, x, y + 41, w, 7, '#16131F');
    px(ctx, x, y + 41, w, 1, '#473F59');
    px(ctx, x, y + 47, w, 1, '#09070D');
  });

  // (10,0) Parede de duto metálico
  withTileClip(ctx, 10, 0, 1, 1, (x, y, w, h) => {
    px(ctx, x, y, w, h, '#3F4754');
    px(ctx, x, y, w, 2, '#64748B');
    px(ctx, x + 23, y, 2, h, '#252A33');
    px(ctx, x + 25, y, 1, h, '#64748B');
    // Aletas estampadas e rebites
    for (let ly = y + 10; ly <= y + 32; ly += 6) {
      px(ctx, x + 5, ly, 14, 2, '#252A33');
      px(ctx, x + 5, ly + 2, 14, 1, '#64748B');
      px(ctx, x + 29, ly, 14, 2, '#252A33');
      px(ctx, x + 29, ly + 2, 14, 1, '#64748B');
    }
    px(ctx, x, y + 42, w, 6, '#252A33');
    px(ctx, x, y + 42, w, 1, '#64748B');
  });

  // (11,0) Faixa de alerta amarela/preta
  withTileClip(ctx, 11, 0, 1, 1, (x, y, w, h) => {
    px(ctx, x, y, w, h, '#18181B');
    // Listras diagonais nítidas de 1px/2px contínuas (período 16px divide 48px exatamente!)
    for (let py0 = 0; py0 < h; py0 += 1) {
      for (let px0 = 0; px0 < w; px0 += 1) {
        const band = (px0 + py0) % 16;
        if (band < 8) {
          const shade = band === 0 ? '#FEF08A' : band === 7 ? '#CA8A04' : '#EAB308';
          px(ctx, x + px0, y + py0, 1, 1, shade);
        }
      }
    }
    // Frisos metálicos de borda superior/inferior
    px(ctx, x, y, w, 3, '#3F3F46');
    px(ctx, x, y + 2, w, 1, '#71717A');
    px(ctx, x, y + h - 3, w, 3, '#27272A');
  });
}

function paintPartyChair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  seatMain: string,
  seatHi: string,
  seatDark: string,
  starCol: string
): void {
  // Sombra no chão
  px(ctx, x + 12, y + 40, 24, 5, 'rgba(8, 6, 14, 0.34)');
  // Pernas cromadas/escuras
  px(ctx, x + 14, y + 28, 3, 14, '#1F2937');
  px(ctx, x + 15, y + 28, 1, 13, '#94A3B8');
  px(ctx, x + 31, y + 28, 3, 14, '#1F2937');
  px(ctx, x + 32, y + 28, 1, 13, '#94A3B8');
  px(ctx, x + 16, y + 26, 2, 12, '#334155');
  px(ctx, x + 30, y + 26, 2, 12, '#334155');

  // Assento acolchoado
  px(ctx, x + 12, y + 24, 24, 8, '#0F0D16');
  px(ctx, x + 13, y + 25, 22, 6, seatDark);
  px(ctx, x + 14, y + 25, 20, 4, seatMain);
  px(ctx, x + 15, y + 25, 16, 1, seatHi);

  // Hastes do encosto
  px(ctx, x + 15, y + 18, 2, 7, '#64748B');
  px(ctx, x + 31, y + 18, 2, 7, '#64748B');

  // Encosto arredondado com estrela festiva no centro
  px(ctx, x + 13, y + 7, 22, 13, '#0F0D16');
  px(ctx, x + 14, y + 8, 20, 11, seatMain);
  px(ctx, x + 16, y + 8, 16, 2, seatHi);
  px(ctx, x + 14, y + 17, 20, 2, seatDark);
  // Estrela central
  px(ctx, x + 23, y + 11, 2, 5, starCol);
  px(ctx, x + 21, y + 13, 6, 1, starCol);
}

function paintPropsRow1(ctx: CanvasRenderingContext2D): void {
  // (0,1)..(3,1) Pôsteres: CELEBRATE!, LET'S PARTY!, RULES, IT'S ME dourado
  for (let variant = 0; variant < 4; variant += 1) {
    withTileClip(ctx, variant, 1, 1, 1, () => {
      drawFnafCustomProp(
        ctx,
        {
          id: `tile_poster_${variant}`,
          kind: 'wall_poster',
          x: variant,
          y: 1,
          tw: 1,
          th: 1,
          variant,
        },
        FAZBEAR_TILE_SIZE,
        0
      );
    });
  }

  // (4,1) Painel de porta/luz esq. & (5,1) Painel de porta/luz dir.
  withTileClip(ctx, 4, 1, 1, 1, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_panel_l', kind: 'door_panel_left', x: 4, y: 1, tw: 1, th: 1 },
      FAZBEAR_TILE_SIZE,
      0,
      { leftDoorClosed: true, leftLightOn: false }
    );
  });
  withTileClip(ctx, 5, 1, 1, 1, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_panel_r', kind: 'door_panel_right', x: 5, y: 1, tw: 1, th: 1 },
      FAZBEAR_TILE_SIZE,
      0,
      { rightDoorClosed: true, rightLightOn: false }
    );
  });

  // (6,1) Cadeira de festa vermelha
  withTileClip(ctx, 6, 1, 1, 1, (x, y) => {
    paintPartyChair(ctx, x, y, '#DC2626', '#FCA5A5', '#991B1B', '#FDE047');
  });

  // (7,1) Cadeira de festa roxa
  withTileClip(ctx, 7, 1, 1, 1, (x, y) => {
    paintPartyChair(ctx, x, y, '#7C3AED', '#C4B5FD', '#4C1D95', '#FDE047');
  });

  // (8,1) Cadeira giratória de escritório
  withTileClip(ctx, 8, 1, 1, 1, (x, y) => {
    px(ctx, x + 11, y + 41, 26, 4, 'rgba(8, 6, 14, 0.36)');
    // Base estrela de 5 rodízios + pistão central
    px(ctx, x + 22, y + 32, 4, 9, '#1F2937');
    px(ctx, x + 23, y + 32, 2, 8, '#64748B');
    px(ctx, x + 13, y + 39, 22, 2, '#374151');
    for (const wx of [x + 12, x + 18, x + 23, x + 28, x + 34]) {
      px(ctx, wx, y + 41, 3, 3, '#09090D');
      px(ctx, wx + 1, y + 41, 1, 1, '#94A3B8');
    }
    // Apoios de braço + assento e encosto estofado escuro
    px(ctx, x + 10, y + 20, 4, 10, '#18181B');
    px(ctx, x + 34, y + 20, 4, 10, '#18181B');
    px(ctx, x + 12, y + 26, 24, 7, '#09090D');
    px(ctx, x + 13, y + 27, 22, 5, '#27272A');
    px(ctx, x + 14, y + 7, 20, 20, '#09090D');
    px(ctx, x + 15, y + 8, 18, 18, '#27272A');
    px(ctx, x + 17, y + 9, 14, 3, '#3F3F46');
    // Costuras horizontais do couro
    px(ctx, x + 16, y + 14, 16, 1, '#18181B');
    px(ctx, x + 16, y + 19, 16, 1, '#18181B');
  });

  // (9,1) Caixas de pizza empilhadas + Mr. Cupcake
  withTileClip(ctx, 9, 1, 1, 1, (x, y) => {
    px(ctx, x + 5, y + 41, 38, 4, 'rgba(8, 6, 14, 0.34)');
    // 3 caixas de pizza Fazbear empilhadas
    for (let bi = 0; bi < 3; bi += 1) {
      const bx = x + 6 + (bi % 2) * 2;
      const by = y + 35 - bi * 6;
      px(ctx, bx, by, 26, 7, '#451A03');
      px(ctx, bx + 1, by + 1, 24, 5, '#D6B88D');
      px(ctx, bx + 1, by + 1, 24, 2, '#EFE2CC');
      px(ctx, bx + 4, by + 3, 18, 2, '#DC2626');
      ditherArea(ctx, bx + 6, by + 3, 14, 1, '#F8FAFC', 1, 0);
    }
    // Mr. Cupcake rosa no topo / ao lado das caixas!
    const cx = x + 31;
    const cy = y + 25;
    px(ctx, cx, cy + 12, 12, 3, '#64748B');
    px(ctx, cx + 1, cy + 12, 10, 1, '#F1F5F9');
    px(ctx, cx + 2, cy + 8, 8, 4, '#92400E');
    px(ctx, cx + 4, cy + 8, 1, 4, '#D97706');
    px(ctx, cx + 7, cy + 8, 1, 4, '#D97706');
    px(ctx, cx + 1, cy + 3, 10, 6, '#9D174D');
    px(ctx, cx + 2, cy + 3, 8, 5, '#F472B6');
    px(ctx, cx + 3, cy + 2, 6, 2, '#FBCFE8');
    // Olhos amarelos + vela listrada acesa
    px(ctx, cx + 3, cy + 5, 2, 2, '#FACC15');
    px(ctx, cx + 7, cy + 5, 2, 2, '#FACC15');
    px(ctx, cx + 4, cy + 6, 1, 1, '#0F172A');
    px(ctx, cx + 7, cy + 6, 1, 1, '#0F172A');
    px(ctx, cx + 5, cy - 2, 2, 4, '#F8FAFC');
    px(ctx, cx + 5, cy, 2, 1, '#EF4444');
    px(ctx, cx + 5, cy - 5, 2, 3, '#F97316');
    px(ctx, cx + 5, cy - 4, 1, 2, '#FEF08A');
  });

  // (10,1) Fios pendurados de teto
  withTileClip(ctx, 10, 1, 1, 1, (x, y) => {
    // Placa de conduíte no teto
    px(ctx, x + 12, y, 24, 4, '#18181B');
    px(ctx, x + 14, y + 1, 20, 2, '#52525B');
    // Cabos serpenteando em 1px/2px com pontas de cobre expostas
    const cables = [
      { ox: 16, len: 29, col: '#1F2937', tip: '#F59E0B' },
      { ox: 21, len: 36, col: '#991B1B', tip: '#FDE047' },
      { ox: 26, len: 24, col: '#1D4ED8', tip: '#E2E8F0' },
      { ox: 31, len: 33, col: '#374151', tip: '#F97316' },
    ];
    for (const c of cables) {
      for (let wy = 4; wy < c.len; wy += 1) {
        const sway = Math.round(Math.sin(wy * 0.28 + c.ox) * 1.4);
        px(ctx, x + c.ox + sway, y + wy, 2, 1, c.col);
      }
      const endSway = Math.round(Math.sin(c.len * 0.28 + c.ox) * 1.4);
      px(ctx, x + c.ox + endSway, y + c.len, 1, 3, c.tip);
    }
  });

  // (11,1) Monitor CRT avulso
  withTileClip(ctx, 11, 1, 1, 1, (x, y) => {
    px(ctx, x + 10, y + 39, 28, 4, 'rgba(8, 6, 14, 0.35)');
    // Base giratória do CRT
    px(ctx, x + 15, y + 36, 18, 4, '#27272A');
    px(ctx, x + 19, y + 34, 10, 3, '#3F3F46');
    // Carcaça robusta CRT
    px(ctx, x + 9, y + 8, 30, 27, '#09090D');
    px(ctx, x + 10, y + 9, 28, 25, '#52525B');
    px(ctx, x + 11, y + 10, 26, 20, '#3F3F46');
    // Tela curvada com barras de estática verde-azulada
    px(ctx, x + 13, y + 12, 22, 16, '#09151C');
    ditherArea(ctx, x + 14, y + 13, 20, 14, 'rgba(56, 189, 248, 0.22)', 1, 0);
    px(ctx, x + 15, y + 17, 18, 2, 'rgba(186, 230, 253, 0.38)');
    px(ctx, x + 15, y + 14, 6, 1, '#FFFFFF');
    // Botões e LED verde
    px(ctx, x + 14, y + 31, 3, 2, '#18181B');
    px(ctx, x + 19, y + 31, 3, 2, '#18181B');
    px(ctx, x + 33, y + 31, 2, 2, '#22C55E');
  });

  // (12,1..13,1) Comporta/trava de duto (tw=2, th=1)
  withTileClip(ctx, 12, 1, 2, 1, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_vent_hatch', kind: 'vent_hatch', x: 12, y: 1, tw: 2, th: 1 },
      FAZBEAR_TILE_SIZE,
      0,
      { ventSealed: true }
    );
  });

  // (14,1..15,1) Bancada de endoesqueleto (tw=2, th=1 = 96x48px)
  withTileClip(ctx, 14, 1, 2, 1, (x, y, w, h) => {
    // Sombra e pernas pesadas de aço da bancada
    px(ctx, x + 4, y + h - 5, w - 8, 4, 'rgba(8, 6, 14, 0.38)');
    px(ctx, x + 6, y + 26, 5, 19, '#1F2937');
    px(ctx, x + w - 11, y + 26, 5, 19, '#1F2937');
    px(ctx, x + 11, y + 35, w - 22, 3, '#334155');

    // Tampo metálico industrial manchado de óleo
    px(ctx, x + 3, y + 14, w - 6, 15, '#0F172A');
    px(ctx, x + 4, y + 15, w - 8, 12, '#475569');
    px(ctx, x + 4, y + 15, w - 8, 2, '#94A3B8');
    ditherArea(ctx, x + 10, y + 18, 24, 7, '#334155', 1, 0);

    // Endoesqueleto metálico deitado sobre a bancada (crânio + costelas + braço articulado)
    const ex = x + 14;
    const ey = y + 12;
    // Crânio de endoesqueleto com olhos brilhantes e dentes
    px(ctx, ex, ey, 13, 11, '#1E293B');
    px(ctx, ex + 1, ey + 1, 11, 9, '#94A3B8');
    px(ctx, ex + 2, ey + 3, 3, 3, '#090D16');
    px(ctx, ex + 7, ey + 3, 3, 3, '#090D16');
    px(ctx, ex + 3, ey + 4, 1, 1, '#38BDF8');
    px(ctx, ex + 8, ey + 4, 1, 1, '#38BDF8');
    px(ctx, ex + 11, ey + 3, 2, 5, '#E2E8F0');
    // Coluna e caixa torácica metálica
    px(ctx, ex + 13, ey + 4, 26, 3, '#64748B');
    for (let rx = ex + 16; rx <= ex + 34; rx += 4) {
      px(ctx, rx, ey + 1, 2, 9, '#CBD5E1');
      px(ctx, rx, ey + 1, 1, 4, '#FFFFFF');
    }
    // Pelve e cabos coloridos saindo
    px(ctx, ex + 38, ey + 2, 6, 7, '#475569');
    px(ctx, ex + 44, ey + 3, 7, 1, '#DC2626');
    px(ctx, ex + 44, ey + 6, 9, 1, '#2563EB');

    // Ferramentas à direita (chave inglesa prateada + chave de fenda vermelha)
    px(ctx, x + w - 24, y + 18, 12, 2, '#E2E8F0');
    px(ctx, x + w - 25, y + 17, 2, 4, '#94A3B8');
    px(ctx, x + w - 20, y + 22, 6, 3, '#DC2626');
    px(ctx, x + w - 14, y + 23, 6, 1, '#CBD5E1');
  });
}

function paintStructuresRows2To3(ctx: CanvasRenderingContext2D): void {
  // (0,2) tw=3, th=2: Cortina vermelha de palco Show Stage com holofotes
  withTileClip(ctx, 0, 2, 3, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_show_stage', kind: 'show_stage_curtain', x: 0, y: 2, tw: 3, th: 2 },
      FAZBEAR_TILE_SIZE,
      0
    );
  });

  // (3,2) tw=3, th=2: Cortina roxa estrelada da Pirate Cove
  withTileClip(ctx, 3, 2, 3, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_pirate_cove', kind: 'pirate_cove_curtain', x: 3, y: 2, tw: 3, th: 2 },
      FAZBEAR_TILE_SIZE,
      0,
      { foxyStage: 1 }
    );
  });

  // (6,2) tw=2, th=2: Mesa de festa com toalha branca, confetes e chapéus cônicos
  withTileClip(ctx, 6, 2, 2, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_party_table', kind: 'party_table', x: 6, y: 2, tw: 2, th: 2 },
      FAZBEAR_TILE_SIZE,
      0
    );
  });

  // (8,2) tw=2, th=2: Balcão + Caixa de Música (Prize Box)
  withTileClip(ctx, 8, 2, 2, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_prize_box', kind: 'prize_box', x: 8, y: 2, tw: 2, th: 2 },
      FAZBEAR_TILE_SIZE,
      0,
      { musicBoxCharge: 100 }
    );
  });

  // (10,2) tw=2, th=2: Mesa do Escritório de Segurança (3 monitores CRT, ventilador e copo de refri)
  withTileClip(ctx, 10, 2, 2, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_office_desk', kind: 'office_desk', x: 10, y: 2, tw: 2, th: 2 },
      FAZBEAR_TILE_SIZE,
      0.2,
      { fanOn: true }
    );
  });

  // (12,2) tw=2, th=2: Estante de cabeças/peças de reposição (Parts & Service, 96x96px)
  withTileClip(ctx, 12, 2, 2, 2, (x, y, w, h) => {
    px(ctx, x + 4, y + h - 6, w - 8, 5, 'rgba(8, 6, 14, 0.4)');
    // Fundo sombrio da estante metálica industrial
    px(ctx, x + 6, y + 6, w - 12, h - 10, '#11131A');
    // Colunas verticais de aço perfurado
    px(ctx, x + 5, y + 4, 4, h - 8, '#334155');
    px(ctx, x + 6, y + 4, 1, h - 8, '#94A3B8');
    px(ctx, x + w - 9, y + 4, 4, h - 8, '#334155');
    px(ctx, x + w - 8, y + 4, 1, h - 8, '#94A3B8');

    const shelfYs = [y + 30, y + 58, y + 86];
    for (const sy of shelfYs) {
      px(ctx, x + 5, sy, w - 10, 4, '#1E293B');
      px(ctx, x + 6, sy, w - 12, 2, '#64748B');
    }

    // Prateleira 1 (topo): Cabeça vazia do Freddy + Cabeça vazia do Bonnie
    // Freddy shell
    const fhX = x + 16;
    const fhY = y + 13;
    px(ctx, fhX + 5, fhY - 4, 8, 4, '#15141E');
    px(ctx, fhX - 2, fhY, 4, 4, '#542D19');
    px(ctx, fhX + 16, fhY, 4, 4, '#542D19');
    px(ctx, fhX, fhY + 1, 18, 16, '#160D09');
    px(ctx, fhX + 1, fhY + 2, 16, 14, '#7A4628');
    px(ctx, fhX + 3, fhY + 10, 12, 5, '#C79265');
    px(ctx, fhX + 3, fhY + 5, 4, 3, '#050508');
    px(ctx, fhX + 11, fhY + 5, 4, 3, '#050508');

    // Bonnie shell
    const bhX = x + 54;
    const bhY = y + 14;
    px(ctx, bhX + 2, bhY - 7, 4, 8, '#5750A3');
    px(ctx, bhX + 12, bhY - 6, 4, 7, '#5750A3');
    px(ctx, bhX, bhY, 18, 16, '#120F29');
    px(ctx, bhX + 1, bhY + 1, 16, 14, '#5750A3');
    px(ctx, bhX + 3, bhY + 9, 12, 5, '#B7B1EB');
    px(ctx, bhX + 3, bhY + 4, 4, 3, '#050508');
    px(ctx, bhX + 11, bhY + 4, 4, 3, '#050508');

    // Prateleira 2 (meio): Cabeça da Chica + Crânio de Endoesqueleto + Braço solto
    const chX = x + 15;
    const chY = y + 41;
    px(ctx, chX + 6, chY - 3, 6, 3, '#FACC43');
    px(ctx, chX, chY, 17, 16, '#211505');
    px(ctx, chX + 1, chY + 1, 15, 14, '#E6B31E');
    px(ctx, chX + 5, chY + 9, 7, 5, '#EA6A15');
    px(ctx, chX + 3, chY + 4, 4, 3, '#050508');
    px(ctx, chX + 10, chY + 4, 4, 3, '#050508');

    // Crânio metálico de endoesqueleto com 1 olho aceso
    const ekX = x + 42;
    const ekY = y + 43;
    px(ctx, ekX, ekY, 13, 14, '#1E293B');
    px(ctx, ekX + 1, ekY + 1, 11, 12, '#94A3B8');
    px(ctx, ekX + 2, ekY + 3, 3, 3, '#090D16');
    px(ctx, ekX + 8, ekY + 3, 3, 3, '#090D16');
    px(ctx, ekX + 9, ekY + 4, 1, 1, '#EF4444');
    px(ctx, ekX + 3, ekY + 9, 7, 3, '#E2E8F0');

    // Braço robótico pendurado
    px(ctx, x + 63, y + 47, 16, 5, '#542D19');
    px(ctx, x + 78, y + 48, 5, 8, '#94A3B8');

    // Prateleira 3 (base): Caixas de peças, engrenagens e chicotes de fios
    px(ctx, x + 14, y + 70, 24, 15, '#292524');
    px(ctx, x + 15, y + 71, 22, 13, '#57534E');
    px(ctx, x + 19, y + 76, 14, 2, '#EAB308');
    px(ctx, x + 48, y + 73, 28, 12, '#1E293B');
    px(ctx, x + 52, y + 69, 4, 5, '#DC2626');
    px(ctx, x + 60, y + 68, 8, 6, '#94A3B8');
  });

  // (14,2) tw=2, th=2: Fogão/forno industrial de pizza + panelas (Kitchen, 96x96px)
  withTileClip(ctx, 14, 2, 2, 2, (x, y, w, h) => {
    px(ctx, x + 3, y + h - 5, w - 6, 4, 'rgba(8, 6, 14, 0.38)');

    // Coifa de inox superior + barra de pendurar panelas
    px(ctx, x + 4, y + 4, w - 8, 14, '#1E293B');
    px(ctx, x + 5, y + 5, w - 10, 11, '#64748B');
    px(ctx, x + 5, y + 5, w - 10, 2, '#CBD5E1');
    px(ctx, x + 8, y + 19, w - 16, 2, '#334155');

    // Panelas de cobre e aço inox penduradas abaixo da coifa!
    // Frigideira de cobre à esquerda
    px(ctx, x + 16, y + 20, 2, 5, '#94A3B8');
    px(ctx, x + 12, y + 25, 10, 10, '#7C2D12');
    px(ctx, x + 13, y + 26, 8, 8, '#EA580C');
    px(ctx, x + 15, y + 27, 3, 2, '#FDBA74');
    // Caçarola de aço no meio
    px(ctx, x + 43, y + 20, 2, 6, '#94A3B8');
    px(ctx, x + 39, y + 26, 10, 8, '#334155');
    px(ctx, x + 40, y + 27, 8, 6, '#94A3B8');
    // Concha/utensílio à direita
    px(ctx, x + 70, y + 20, 2, 11, '#CBD5E1');
    px(ctx, x + 68, y + 31, 6, 4, '#94A3B8');

    // Corpo principal de aço inox: Fogão 4 bocas à esquerda + Forno duplo de pizza à direita
    const bodyY = y + 42;
    const bodyH = h - 46;
    px(ctx, x + 4, bodyY, w - 8, bodyH, '#0F172A');
    px(ctx, x + 5, bodyY + 1, w - 10, bodyH - 2, '#64748B');
    px(ctx, x + 5, bodyY + 1, w - 10, 3, '#CBD5E1');
    px(ctx, x + 45, bodyY + 1, 2, bodyH - 2, '#1E293B');

    // Lado esquerdo: Cooktop industrial com chamas azuis + caldeirão grande de molho
    px(ctx, x + 8, bodyY + 5, 34, 6, '#1E293B');
    px(ctx, x + 12, bodyY + 6, 8, 2, '#38BDF8');
    px(ctx, x + 28, bodyY + 6, 8, 2, '#38BDF8');
    // Caldeirão inox sobre a boca esquerda
    px(ctx, x + 10, bodyY - 6, 14, 12, '#1E293B');
    px(ctx, x + 11, bodyY - 5, 12, 10, '#94A3B8');
    px(ctx, x + 12, bodyY - 5, 3, 9, '#E2E8F0');
    px(ctx, x + 9, bodyY - 7, 16, 2, '#CBD5E1');
    // Botões giratórios e porta inferior
    for (let kx = x + 10; kx <= x + 36; kx += 6) {
      px(ctx, kx, bodyY + 14, 3, 3, '#0F172A');
      px(ctx, kx + 1, bodyY + 14, 1, 2, '#EF4444');
    }
    px(ctx, x + 9, bodyY + 21, 32, 23, '#334155');
    px(ctx, x + 11, bodyY + 23, 28, 19, '#475569');
    px(ctx, x + 14, bodyY + 25, 22, 2, '#CBD5E1');

    // Lado direito: Forno de Pizza Deck Duplo com fresta incandescente âmbar e pizza assando!
    for (let deck = 0; deck < 2; deck += 1) {
      const dy = bodyY + 6 + deck * 21;
      px(ctx, x + 50, dy, 36, 17, '#1E293B');
      px(ctx, x + 51, dy + 1, 34, 15, '#475569');
      // Visor de vidro aquecido laranja/âmbar com pizza dentro
      px(ctx, x + 54, dy + 4, 24, 7, '#451A03');
      px(ctx, x + 55, dy + 5, 22, 5, deck === 0 ? '#F97316' : '#B45309');
      if (deck === 0) {
        px(ctx, x + 58, dy + 7, 16, 2, '#FDE047');
        px(ctx, x + 61, dy + 7, 2, 1, '#DC2626');
        px(ctx, x + 68, dy + 7, 2, 1, '#DC2626');
      }
      // Puxador tubular e termômetro/LED
      px(ctx, x + 54, dy + 12, 24, 2, '#E2E8F0');
      px(ctx, x + 81, dy + 5, 3, 3, '#22C55E');
      px(ctx, x + 81, dy + 10, 3, 3, '#EF4444');
    }
  });
}

function paintTallObjectsRows4To5(ctx: CanvasRenderingContext2D): void {
  // (0,4) Fliperama Fazbear vermelho (1x2)
  // (1,4) Fliperama Foxy roxo/azul (1x2)
  // (2,4) Fliperama Chica amarelo/verde (1x2)
  for (let variant = 0; variant < 3; variant += 1) {
    withTileClip(ctx, variant, 4, 1, 2, () => {
      drawFnafCustomProp(
        ctx,
        {
          id: `tile_arcade_${variant}`,
          kind: 'arcade_machine',
          x: variant,
          y: 4,
          tw: 1,
          th: 2,
          variant,
        },
        FAZBEAR_TILE_SIZE,
        variant * 0.7
      );
    });
  }

  // (3,4) Porta de aço esquerda aberta/batente (1x2)
  withTileClip(ctx, 3, 4, 1, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_door_l', kind: 'steel_door_left', x: 3, y: 4, tw: 1, th: 2 },
      FAZBEAR_TILE_SIZE,
      0,
      { leftDoorClosed: false }
    );
  });

  // (4,4) Porta de aço direita aberta/batente (1x2)
  withTileClip(ctx, 4, 4, 1, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_door_r', kind: 'steel_door_right', x: 4, y: 4, tw: 1, th: 2 },
      FAZBEAR_TILE_SIZE,
      0,
      { rightDoorClosed: false }
    );
  });

  // (5,4) Suporte com Máscara do Freddy (1x2)
  withTileClip(ctx, 5, 4, 1, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_mask_stand', kind: 'freddy_mask_stand', x: 5, y: 4, tw: 1, th: 2 },
      FAZBEAR_TILE_SIZE,
      0
    );
  });

  // (6,4) Terminal de Serviço verde-fósforo (1x2)
  withTileClip(ctx, 6, 4, 1, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_service_term', kind: 'service_terminal', x: 6, y: 4, tw: 1, th: 2 },
      FAZBEAR_TILE_SIZE,
      0
    );
  });

  // (7,4) Relógio de Ponto metálico (1x2)
  withTileClip(ctx, 7, 4, 1, 2, () => {
    drawFnafCustomProp(
      ctx,
      { id: 'tile_punch_clock', kind: 'punch_clock', x: 7, y: 4, tw: 1, th: 2 },
      FAZBEAR_TILE_SIZE,
      0
    );
  });

  // (8,4) Coluna de caixas de som de palco (1x2 = 48x96px)
  withTileClip(ctx, 8, 4, 1, 2, (x, y, w, h) => {
    px(ctx, x + 6, y + h - 5, w - 12, 4, 'rgba(8, 6, 14, 0.4)');

    // Caixa superior (Corneta tweeter + médio) e Caixa inferior Subwoofer empilhadas
    const drawCabinet = (cy: number, ch: number, isSub: boolean): void => {
      px(ctx, x + 7, cy, w - 14, ch, '#09090D');
      px(ctx, x + 8, cy + 1, w - 16, ch - 2, '#1F2430');
      px(ctx, x + 9, cy + 1, w - 18, 1, '#475569');
      // Cantoneiras metálicas reforçadas de palco
      for (const [cx0, cy0] of [
        [x + 8, cy + 1],
        [x + w - 11, cy + 1],
        [x + 8, cy + ch - 4],
        [x + w - 11, cy + ch - 4],
      ] as const) {
        px(ctx, cx0, cy0, 3, 3, '#64748B');
      }
      // Tela acústica preta com textura dither fina
      px(ctx, x + 11, cy + 4, w - 22, ch - 8, '#11131A');
      ditherArea(ctx, x + 12, cy + 5, w - 24, ch - 10, '#1B1F2B', 1, 0);

      const midX = x + Math.round(w / 2);
      if (!isSub) {
        // Corneta tweeter retangular no topo + cone médio embaixo
        px(ctx, x + 14, cy + 7, w - 28, 7, '#07080C');
        px(ctx, x + 16, cy + 9, w - 32, 3, '#334155');
        px(ctx, midX - 7, cy + 18, 14, 14, '#07080C');
        px(ctx, midX - 5, cy + 20, 10, 10, '#272D3B');
        px(ctx, midX - 2, cy + 23, 4, 4, '#64748B');
        px(ctx, midX - 1, cy + 23, 1, 1, '#CBD5E1');
      } else {
        // Cone grande de subwoofer + dutos de grave + LED verde/amarelo
        px(ctx, midX - 10, cy + 8, 20, 20, '#07080C');
        px(ctx, midX - 8, cy + 10, 16, 16, '#272D3B');
        px(ctx, midX - 6, cy + 12, 12, 12, '#181C26');
        px(ctx, midX - 3, cy + 15, 6, 6, '#475569');
        px(ctx, midX - 2, cy + 16, 2, 2, '#E2E8F0');
        // Dutos reflex inferiores
        px(ctx, x + 13, cy + ch - 10, 6, 4, '#050608');
        px(ctx, x + w - 19, cy + ch - 10, 6, 4, '#050608');
        px(ctx, x + w - 14, cy + 5, 2, 2, '#22C55E');
      }
    };

    drawCabinet(y + 8, 38, false);
    drawCabinet(y + 47, 45, true);
  });
}

function paintAnimatronicStatuesRows6To7(ctx: CanvasRenderingContext2D): void {
  const order: ReadonlyArray<FnafAnimatronicId> = [
    'freddy',
    'bonnie',
    'chica',
    'foxy',
    'puppet',
    'golden_freddy',
    'springtrap',
  ];

  for (let idx = 0; idx < order.length; idx += 1) {
    const id = order[idx];
    withTileClip(ctx, idx, 6, 1, 2, (x, y, w, h) => {
      // Pequeno disco de palco sutil sob os pés para posicionamento claro no Editor de Mapas
      const footX = x + Math.round(w / 2);
      const footY = y + h - 8;
      px(ctx, footX - 18, footY - 2, 36, 6, 'rgba(15, 23, 42, 0.35)');
      px(ctx, footX - 16, footY - 1, 32, 4, '#27272A');
      px(ctx, footX - 14, footY - 1, 28, 1, '#52525B');

      drawAnimatronicWorldSprite(ctx, id, footX, footY, {
        pose: id === 'golden_freddy' ? 'slumped' : 'idle',
        step: 0,
      });
    });
  }
}

function buildFazbearTilesetCanvas(): HTMLCanvasElement | null {
  const canvas = createOffscreenCanvas(FAZBEAR_TILESET_PIXEL_SIZE, FAZBEAR_TILESET_PIXEL_SIZE);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, FAZBEAR_TILESET_PIXEL_SIZE, FAZBEAR_TILESET_PIXEL_SIZE);

  paintFloorAndWallRow0(ctx);
  paintPropsRow1(ctx);
  paintStructuresRows2To3(ctx);
  paintTallObjectsRows4To5(ctx);
  paintAnimatronicStatuesRows6To7(ctx);

  return canvas;
}

export function getFazbearTilesetCanvas(): HTMLCanvasElement | null {
  if (cachedTilesetCanvas) return cachedTilesetCanvas;
  cachedTilesetCanvas = buildFazbearTilesetCanvas();
  return cachedTilesetCanvas;
}

export function getFazbearTilesetDataUrl(): string {
  if (cachedTilesetDataUrl !== null) return cachedTilesetDataUrl;
  const canvas = getFazbearTilesetCanvas();
  if (!canvas) return '';
  const url = canvas.toDataURL('image/png');
  cachedTilesetDataUrl = url;
  return url;
}
