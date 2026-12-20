import type { InteriorTileKind, QuimeInteriorMap } from './quimeInteriors';

export type UcnAnimatronicId =
  | 'freddy_php'
  | 'bonnie_sql'
  | 'chica_css'
  | 'foxy_git'
  | 'mangle_react'
  | 'spring_ts'
  | 'puppet_async'
  | 'golden_pdo'
  | 'phantom_dom'
  | 'scrap_rust'
  | 'music_docker'
  | 'endo_jwt';

export const ALL_UCN_ANIMATRONIC_IDS: readonly UcnAnimatronicId[] = [
  'freddy_php',
  'bonnie_sql',
  'chica_css',
  'foxy_git',
  'mangle_react',
  'spring_ts',
  'puppet_async',
  'golden_pdo',
  'phantom_dom',
  'scrap_rust',
  'music_docker',
  'endo_jwt',
] as const;

export type UcnAiArchetype =
  | 'corridor_right'
  | 'corridor_left'
  | 'sprinter_left'
  | 'vent_crawler'
  | 'vent_lure'
  | 'music_box'
  | 'mask_invader'
  | 'flashlight_invader'
  | 'thermal_stalker'
  | 'noise_stalker'
  | 'camera_shy';

export interface UcnAnimatronicDef {
  id: UcnAnimatronicId;
  name: string;
  role: string;
  archetype: UcnAiArchetype;
  color: string;
  baseSpeed: number;
  spawnX: number;
  spawnY: number;
  spawnCamId: string;
  mechanicSummary: string;
  counterHint: string;
}

export const UCN_ANIMATRONICS: UcnAnimatronicDef[] = [
  {
    id: 'freddy_php',
    name: 'Freddy PHP',
    role: 'Vocalista · Corredor Direito',
    archetype: 'corridor_right',
    color: '#D97706',
    baseSpeed: 2.35,
    spawnX: 16,
    spawnY: 5,
    spawnCamId: 'cam_stage',
    mechanicSummary: 'Avança exclusivamente pelo Corredor Leste até a porta direita. Congela se vigiado na câmera e canta Toreador no blecaute!',
    counterHint: 'Vigie-o nas câmeras para congelá-lo ou feche a Porta Direita (E).',
  },
  {
    id: 'bonnie_sql',
    name: 'Bonnie SQL',
    role: 'Guitarrista · Corredor Esquerdo',
    archetype: 'corridor_left',
    color: '#A855F7',
    baseSpeed: 2.45,
    spawnX: 13,
    spawnY: 5,
    spawnCamId: 'cam_stage',
    mechanicSummary: 'Avança em passos rápidos pelo Corredor Oeste. Se encarado no corredor oeste na câmera, causa estática no sinal!',
    counterHint: 'Use a Luz do Salão (L) para retardá-lo e feche a Porta Esquerda (Q).',
  },
  {
    id: 'chica_css',
    name: 'Chica CSS',
    role: 'Cozinha & Corredor Leste',
    archetype: 'corridor_right',
    color: '#FACC15',
    baseSpeed: 2.35,
    spawnX: 6,
    spawnY: 4,
    spawnCamId: 'cam_kitchen',
    mechanicSummary: 'Faz barulho de panelas na Cozinha (+Ruído) antes de marchar pelo Corredor Leste até a porta direita.',
    counterHint: 'Cheque a Cozinha ou ligue Vent. Silenciosa (3) e feche a Porta Direita (E).',
  },
  {
    id: 'foxy_git',
    name: 'Foxy Git',
    role: 'Corredor Oeste · Sprint',
    archetype: 'sprinter_left',
    color: '#EF4444',
    baseSpeed: 2.85,
    spawnX: 28,
    spawnY: 5,
    spawnCamId: 'cam_backstage',
    mechanicSummary: 'Acumula carga fora das câmeras e dispara em SPRINT pelo Corredor Oeste! Se bater na porta fechada, drena -3% de energia e recua.',
    counterHint: 'Vigie os Bastidores nas câmeras ou feche a Porta Esquerda (Q) no sprint!',
  },
  {
    id: 'mangle_react',
    name: 'Mangle React',
    role: 'Infiltração · Duto de Ventilação',
    archetype: 'vent_crawler',
    color: '#EC4899',
    baseSpeed: 2.25,
    spawnX: 26,
    spawnY: 6,
    spawnCamId: 'cam_backstage',
    mechanicSummary: 'Rasteja silenciosamente rumo ao escritório pelos dutos sul, disparando Alerta de Duto ao se aproximar.',
    counterHint: 'Feche a Comporta do Duto (V) assim que o alerta de duto acender.',
  },
  {
    id: 'spring_ts',
    name: 'Spring TS',
    role: 'Duto + Isca Sonora',
    archetype: 'vent_lure',
    color: '#22C55E',
    baseSpeed: 2.4,
    spawnX: 5,
    spawnY: 8,
    spawnCamId: 'cam_kitchen',
    mechanicSummary: 'Avança pelos dutos ignorando portas laterais, mas obedece fortemente à Isca Sonora nas câmeras.',
    counterHint: 'Atraia com a Isca Sonora nas câmeras ou feche a Comporta do Duto (V).',
  },
  {
    id: 'puppet_async',
    name: 'Puppet Async',
    role: 'Caixa Musical · Salão',
    archetype: 'music_box',
    color: '#6366F1',
    baseSpeed: 4.8,
    spawnX: 16,
    spawnY: 9,
    spawnCamId: 'cam_dining',
    mechanicSummary: 'Contido pela Caixa de Música na CAM 1B. Se zerar, sai em alta velocidade ignorando portas e máscara!',
    counterHint: 'Abra as Câmeras (C) e dê corda na Caixa de Música antes de 25%.',
  },
  {
    id: 'golden_pdo',
    name: 'Golden PDO',
    role: 'Aparição Dourada · IT\'S ME',
    archetype: 'mask_invader',
    color: '#FDE047',
    baseSpeed: 0,
    spawnX: 15,
    spawnY: 20,
    spawnCamId: 'office',
    mechanicSummary: 'Materializa-se no escritório piscando "IT\'S ME" na tela com reação rápida obrigatória.',
    counterHint: 'Coloque a Máscara (M) ou abra as Câmeras (C) para bani-lo!',
  },
  {
    id: 'phantom_dom',
    name: 'Phantom DOM',
    role: 'Sombra · Lanterna',
    archetype: 'flashlight_invader',
    color: '#10B981',
    baseSpeed: 2.6,
    spawnX: 18,
    spawnY: 20,
    spawnCamId: 'office',
    mechanicSummary: 'Surge nas sombras drenando bateria por segundo enquanto avança sobre o guarda.',
    counterHint: 'Mantenha a Lanterna (F) apontada/ligada para dissipá-lo.',
  },
  {
    id: 'scrap_rust',
    name: 'Scrap Rust',
    role: 'Sensível ao Calor (>30°C)',
    archetype: 'thermal_stalker',
    color: '#F97316',
    baseSpeed: 2.25,
    spawnX: 5,
    spawnY: 7,
    spawnCamId: 'cam_kitchen',
    mechanicSummary: 'Fica quase dormente abaixo de 27°C, mas entra em combustão acima de 30°C avançando muito rápido!',
    counterHint: 'Ligue o AC (2) ou Ventilador (1) para manter abaixo de 28°C.',
  },
  {
    id: 'music_docker',
    name: 'DJ Docker',
    role: 'Sensível a Ruído (>=3)',
    archetype: 'noise_stalker',
    color: '#38BDF8',
    baseSpeed: 2.25,
    spawnX: 27,
    spawnY: 5,
    spawnCamId: 'cam_backstage',
    mechanicSummary: 'Fica calmo com Ruído <= 2, mas acelera em fúria sonora quando o Ruído chega a 3+.',
    counterHint: 'Ative a Ventilação Silenciosa (3) e evite deixar tudo ligado ao mesmo tempo.',
  },
  {
    id: 'endo_jwt',
    name: 'Endo JWT',
    role: 'Tímido de Câmera',
    archetype: 'camera_shy',
    color: '#94A3B8',
    baseSpeed: 2.45,
    spawnX: 19,
    spawnY: 5,
    spawnCamId: 'cam_stage',
    mechanicSummary: 'Congela totalmente quando observado na câmera ativa, mas acelera se ficar esquecido fora de vista.',
    counterHint: 'Alterne câmeras para travá-lo ou desvie com a Isca Sonora.',
  },
];

export const UCN_ANIMATRONIC_MAP = new Map<UcnAnimatronicId, UcnAnimatronicDef>(
  UCN_ANIMATRONICS.map((item) => [item.id, item])
);

export interface UcnPresetDef {
  id: string;
  label: string;
  desc: string;
  levels: Partial<Record<UcnAnimatronicId, number>>;
}

export const UCN_PRESETS: UcnPresetDef[] = [
  {
    id: 'classica',
    label: 'Noite Clássica',
    desc: 'Os 4 clássicos no nível 5.',
    levels: { freddy_php: 5, bonnie_sql: 5, chica_css: 5, foxy_git: 5 },
  },
  {
    id: 'corredores',
    label: 'Cerco nos Corredores',
    desc: 'Perseguição intensa pelos dois corredores.',
    levels: { freddy_php: 10, bonnie_sql: 10, chica_css: 10, foxy_git: 12, endo_jwt: 8 },
  },
  {
    id: 'dutos',
    label: 'Caos nos Dutos',
    desc: 'Ventilação, calor e ruído no nível 10.',
    levels: { mangle_react: 10, spring_ts: 10, scrap_rust: 10, music_docker: 10 },
  },
  {
    id: 'show_completo',
    label: 'Show Completo',
    desc: '8 animatrônicos no nível 8.',
    levels: {
      freddy_php: 8,
      bonnie_sql: 8,
      chica_css: 8,
      foxy_git: 8,
      mangle_react: 8,
      puppet_async: 8,
      golden_pdo: 8,
      scrap_rust: 8,
    },
  },
  {
    id: 'pesadelo_20',
    label: 'Pesadelo 12/20',
    desc: 'Todos os 12 animatrônicos na dificuldade máxima (20)!',
    levels: {
      freddy_php: 20,
      bonnie_sql: 20,
      chica_css: 20,
      foxy_git: 20,
      mangle_react: 20,
      spring_ts: 20,
      puppet_async: 20,
      golden_pdo: 20,
      phantom_dom: 20,
      scrap_rust: 20,
      music_docker: 20,
      endo_jwt: 20,
    },
  },
];

export function calculateUcnTargetScore(levels: Record<string, number>): number {
  let sum = 0;
  for (const def of UCN_ANIMATRONICS) {
    const lv = Math.max(0, Math.min(20, levels[def.id] ?? 0));
    sum += lv * 10;
  }
  return sum;
}

export function calculateUcnRewardQ(targetScore: number): number {
  if (targetScore <= 0) return 60;
  return Math.round(90 + targetScore * 0.65);
}

// ============================================================================
// ZERO-ALLOCATION GRID COLLISION & BFS FLOW-FIELD PATHFINDER
// ============================================================================

export const UNREACHABLE_DIST = 32767;

const CARDINAL_DIRS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

const DIAGONAL_DIRS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

export function isPizzeriaTileWalkable(
  kind: InteriorTileKind,
  leftDoorClosed: boolean,
  rightDoorClosed: boolean
): boolean {
  if (
    kind === 'floor_checker' ||
    kind === 'floor_stone' ||
    kind === 'floor_metal' ||
    kind === 'rug_exit'
  ) {
    return true;
  }
  if (kind === 'security_door_left') return !leftDoorClosed;
  if (kind === 'security_door_right') return !rightDoorClosed;
  return false;
}

export function populateWalkableGrid(
  map: QuimeInteriorMap,
  leftDoorClosed: boolean,
  rightDoorClosed: boolean,
  outWalkable: Uint8Array
): void {
  const cols = map.width;
  const rows = map.height;
  for (let row = 0; row < rows; row++) {
    const gridRow = map.grid[row];
    const rowOffset = row * cols;
    for (let col = 0; col < cols; col++) {
      outWalkable[rowOffset + col] = isPizzeriaTileWalkable(
        gridRow[col],
        leftDoorClosed,
        rightDoorClosed
      )
        ? 1
        : 0;
    }
  }
}

export function computeBfsFlowField(
  cols: number,
  rows: number,
  walkable: Uint8Array,
  seeds: ReadonlyArray<{ col: number; row: number }>,
  outDist: Int16Array,
  scratchQueue: Int16Array
): void {
  outDist.fill(UNREACHABLE_DIST);
  if (cols <= 0 || rows <= 0 || seeds.length === 0) return;

  let head = 0;
  let tail = 0;

  for (let i = 0; i < seeds.length; i++) {
    const sc = seeds[i].col;
    const sr = seeds[i].row;
    if (sc < 0 || sc >= cols || sr < 0 || sr >= rows) continue;

    const sIdx = sr * cols + sc;
    if (walkable[sIdx] === 1) {
      if (outDist[sIdx] === UNREACHABLE_DIST) {
        outDist[sIdx] = 0;
        scratchQueue[tail++] = sIdx;
      }
      continue;
    }

    // Fallback: seed tile itself is non-walkable -> seed any walkable cardinal neighbor
    for (let d = 0; d < 4; d++) {
      const nc = sc + CARDINAL_DIRS[d][0];
      const nr = sr + CARDINAL_DIRS[d][1];
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = nr * cols + nc;
      if (walkable[nIdx] === 1 && outDist[nIdx] === UNREACHABLE_DIST) {
        outDist[nIdx] = 0;
        scratchQueue[tail++] = nIdx;
      }
    }
  }

  while (head < tail) {
    const curr = scratchQueue[head++];
    const nextD = outDist[curr] + 1;
    const r = (curr / cols) | 0;
    const c = curr - r * cols;

    if (r > 0) {
      const upIdx = curr - cols;
      if (walkable[upIdx] === 1 && outDist[upIdx] > nextD) {
        outDist[upIdx] = nextD;
        scratchQueue[tail++] = upIdx;
      }
    }
    if (r + 1 < rows) {
      const downIdx = curr + cols;
      if (walkable[downIdx] === 1 && outDist[downIdx] > nextD) {
        outDist[downIdx] = nextD;
        scratchQueue[tail++] = downIdx;
      }
    }
    if (c > 0) {
      const leftIdx = curr - 1;
      if (walkable[leftIdx] === 1 && outDist[leftIdx] > nextD) {
        outDist[leftIdx] = nextD;
        scratchQueue[tail++] = leftIdx;
      }
    }
    if (c + 1 < cols) {
      const rightIdx = curr + 1;
      if (walkable[rightIdx] === 1 && outDist[rightIdx] > nextD) {
        outDist[rightIdx] = nextD;
        scratchQueue[tail++] = rightIdx;
      }
    }
  }
}

export function chooseNextFlowStep(
  col: number,
  row: number,
  cols: number,
  rows: number,
  walkable: Uint8Array,
  dist: Int16Array
): { nextCol: number; nextRow: number; reachable: boolean } {
  if (col < 0 || col >= cols || row < 0 || row >= rows) {
    return { nextCol: col, nextRow: row, reachable: false };
  }

  const curIdx = row * cols + col;
  if (dist[curIdx] === 0 && walkable[curIdx] === 1) {
    return { nextCol: col, nextRow: row, reachable: true };
  }

  let bestDist = UNREACHABLE_DIST;
  let bestCol = col;
  let bestRow = row;
  let found = false;

  // 4 cardinal neighbors evaluated first (cardinal wins ties over diagonal)
  for (let d = 0; d < 4; d++) {
    const nc = col + CARDINAL_DIRS[d][0];
    const nr = row + CARDINAL_DIRS[d][1];
    if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
    const nIdx = nr * cols + nc;
    if (walkable[nIdx] !== 1) continue;
    const nDist = dist[nIdx];
    if (nDist < bestDist) {
      bestDist = nDist;
      bestCol = nc;
      bestRow = nr;
      found = true;
    }
  }

  // 4 diagonal neighbors allowed ONLY when BOTH orthogonal adjacents are walkable
  for (let d = 0; d < 4; d++) {
    const dc = DIAGONAL_DIRS[d][0];
    const dr = DIAGONAL_DIRS[d][1];
    const nc = col + dc;
    const nr = row + dr;
    if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
    const nIdx = nr * cols + nc;
    if (walkable[nIdx] !== 1) continue;

    const orthoXIdx = row * cols + nc;
    const orthoYIdx = nr * cols + col;
    if (walkable[orthoXIdx] !== 1 || walkable[orthoYIdx] !== 1) continue;

    const nDist = dist[nIdx];
    if (nDist < bestDist) {
      bestDist = nDist;
      bestCol = nc;
      bestRow = nr;
      found = true;
    }
  }

  return { nextCol: bestCol, nextRow: bestRow, reachable: found };
}

export function hasTileLineOfSight(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cols: number,
  rows: number,
  walkable: Uint8Array
): boolean {
  const startCol = Math.floor(x0);
  const startRow = Math.floor(y0);
  const endCol = Math.floor(x1);
  const endRow = Math.floor(y1);
  if (
    startCol < 0 ||
    startCol >= cols ||
    startRow < 0 ||
    startRow >= rows ||
    endCol < 0 ||
    endCol >= cols ||
    endRow < 0 ||
    endRow >= rows
  ) {
    return false;
  }

  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) {
    return walkable[startRow * cols + startCol] === 1;
  }

  const steps = Math.max(1, Math.ceil(length * 6));
  let prevCol = startCol;
  let prevRow = startRow;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = Math.floor(x0 + dx * t);
    const r = Math.floor(y0 + dy * t);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return false;
    if (walkable[r * cols + c] !== 1) return false;

    // Prevent diagonal corner peeking when crossing both tile axes simultaneously
    if (c !== prevCol && r !== prevRow) {
      if (walkable[prevRow * cols + c] !== 1 || walkable[r * cols + prevCol] !== 1) {
        return false;
      }
    }
    prevCol = c;
    prevRow = r;
  }

  return true;
}
