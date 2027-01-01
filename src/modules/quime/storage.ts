import { CABANA_INTERIOR_MAP } from './data/cabanaInteriorMap';
import { CASA_PERSONAGEM_MAP } from './data/casaPersonagemMap';
import { VILA_QUIME_MAP } from './data/vilaQuimeMap';
import {
  normalizeMapLights,
  removeOrphanedPortals,
  sanitizeMapInteractables,
} from './mapIntegrity';
import type {
  MzGridTilesetSpec,
  PlayerAppearance,
  QuimeMapData,
  QuimeProjectSave,
  TileRef,
} from './types';

const STORAGE_KEY_PREFIX = 'odira_quime_save_v3_';

export const DEFAULT_PLAYER_APPEARANCE: PlayerAppearance = {
  name: 'Viajante',
  character: { path: '/assets/quime/characters/Actor1.png', index: 0 },
  face: { path: '/assets/quime/faces/Actor1.png', index: 0, isExpressionSheet: false },
};

export const AVAILABLE_TILESETS: ReadonlyArray<MzGridTilesetSpec> = [
  { id: 'Outside_A5', kind: 'A5', path: '/assets/quime/tilesets/Outside_A5.png', cols: 8, rows: 16, tileSize: 48 },
  { id: 'Outside_B', kind: 'B', path: '/assets/quime/tilesets/Outside_B.png', cols: 16, rows: 16, tileSize: 48 },
  { id: 'Outside_C', kind: 'C', path: '/assets/quime/tilesets/Outside_C.png', cols: 16, rows: 16, tileSize: 48 },
  { id: 'Inside_A5', kind: 'A5', path: '/assets/quime/tilesets/Inside_A5.png', cols: 8, rows: 16, tileSize: 48 },
  { id: 'Inside_B', kind: 'B', path: '/assets/quime/tilesets/Inside_B.png', cols: 16, rows: 16, tileSize: 48 },
];

export const AVAILABLE_CHARACTER_SHEETS: ReadonlyArray<{ label: string; path: string }> = [
  { label: 'Actor1', path: '/assets/quime/characters/Actor1.png' },
  { label: 'People1', path: '/assets/quime/characters/People1.png' },
  { label: 'Nature', path: '/assets/quime/characters/Nature.png' },
];

export const AVAILABLE_FACESET_SHEETS: ReadonlyArray<{ label: string; path: string }> = [
  { label: 'Actor1', path: '/assets/quime/faces/Actor1.png' },
  { label: 'People1', path: '/assets/quime/faces/People1.png' },
  { label: 'Nature', path: '/assets/quime/faces/Nature.png' },
];

export function cloneData<T>(value: T): T {
  return structuredClone(value);
}

export function createDefaultSave(): QuimeProjectSave {
  return {
    version: 3,
    player: cloneData(DEFAULT_PLAYER_APPEARANCE),
    maps: {
      [VILA_QUIME_MAP.id]: normalizeMapLights(cloneData(VILA_QUIME_MAP)),
      [CASA_PERSONAGEM_MAP.id]: normalizeMapLights(cloneData(CASA_PERSONAGEM_MAP)),
      [CABANA_INTERIOR_MAP.id]: normalizeMapLights(cloneData(CABANA_INTERIOR_MAP)),
    },
    npcAssignments: {},
  };
}

export function loadQuimeSave(workspaceKey: string): QuimeProjectSave {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${workspaceKey}`);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<QuimeProjectSave>;
    if (!parsed || typeof parsed !== 'object' || !parsed.maps || Object.keys(parsed.maps).length === 0) {
      return createDefaultSave();
    }
    const cleanedMaps: Record<string, QuimeMapData> = {};
    for (const [id, m] of Object.entries(parsed.maps)) {
      cleanedMaps[id] = normalizeMapLights(sanitizeMapInteractables(m));
    }
    return {
      version: 1,
      player: parsed.player ?? cloneData(DEFAULT_PLAYER_APPEARANCE),
      maps: removeOrphanedPortals(cleanedMaps),
      npcAssignments: parsed.npcAssignments ?? {},
    };
  } catch {
    return createDefaultSave();
  }
}

export function saveQuimeProject(workspaceKey: string, save: QuimeProjectSave): void {
  try {
    const sanitizedMaps: Record<string, QuimeMapData> = {};
    for (const [id, m] of Object.entries(save.maps)) {
      sanitizedMaps[id] = normalizeMapLights(sanitizeMapInteractables(m));
    }
    const sanitizedSave: QuimeProjectSave = {
      ...save,
      maps: removeOrphanedPortals(sanitizedMaps),
    };
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${workspaceKey}`, JSON.stringify(sanitizedSave));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function readJsonFile<T>(file: File): Promise<T | null> {
  try {
    const text = await file.text();
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function createEmptyGrid(w: number, h: number, fill: TileRef | null = null): Array<Array<TileRef | null>> {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => (fill ? { ...fill } : null)));
}

export function createBlankMap(name: string, width: number, height: number, isIndoor: boolean): QuimeMapData {
  const safeW = Math.max(8, Math.min(60, Math.round(width)));
  const safeH = Math.max(8, Math.min(60, Math.round(height)));
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'novo-mapa';
  const id = `${slug}-${Date.now().toString(36).slice(-4)}`;
  const defaultTile: TileRef = isIndoor
    ? { sheet: 'Inside_A5', tx: 1, ty: 2 }
    : { sheet: 'Outside_A5', tx: 0, ty: 2 };

  return {
    id,
    name: name.trim() || 'Novo Mapa',
    isIndoor,
    lightSources: [],
    width: safeW,
    height: safeH,
    tileSize: 48,
    tilesets: AVAILABLE_TILESETS.map((spec) => ({ ...spec })),
    ground: createEmptyGrid(safeW, safeH, defaultTile),
    groundDetails: createEmptyGrid(safeW, safeH, null),
    propsYSort: [],
    overhead: [],
    collisions: [],
    portals: [],
    interactables: [],
    playerSpawn: {
      tx: Math.floor(safeW / 2),
      ty: Math.floor(safeH / 2),
      direction: 'down',
    },
    npcs: [],
  };
}

export function resizeMapGrid(map: QuimeMapData, newWidth: number, newHeight: number): QuimeMapData {
  const w = Math.max(8, Math.min(60, Math.round(newWidth)));
  const h = Math.max(8, Math.min(60, Math.round(newHeight)));
  const nextGround = createEmptyGrid(w, h, map.isIndoor ? { sheet: 'Inside_A5', tx: 1, ty: 2 } : { sheet: 'Outside_A5', tx: 0, ty: 2 });
  const nextDetails = createEmptyGrid(w, h, null);

  for (let y = 0; y < Math.min(h, map.height); y++) {
    for (let x = 0; x < Math.min(w, map.width); x++) {
      nextGround[y][x] = map.ground[y]?.[x] ?? nextGround[y][x];
      nextDetails[y][x] = map.groundDetails[y]?.[x] ?? null;
    }
  }

  return {
    ...map,
    width: w,
    height: h,
    ground: nextGround,
    groundDetails: nextDetails,
  };
}

export function ensureMapHasTileset(map: QuimeMapData, sheetId: string): QuimeMapData {
  if (map.tilesets.some((t) => t.id === sheetId)) return map;
  const spec = AVAILABLE_TILESETS.find((t) => t.id === sheetId);
  if (!spec) return map;
  return {
    ...map,
    tilesets: [...map.tilesets, { ...spec }],
  };
}
