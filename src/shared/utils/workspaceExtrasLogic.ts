import type {
  ArkAccount,
  ArkanyamonWorkspaceData,
  CasualWorkspaceData,
  GalleryFolder,
  GalleryWorkspaceData,
  MoodBoard,
  MusicWorkspaceData,
  Scene3DData,
  VisualPaintProject,
  VisualWorkspaceData,
} from '../../core/types/vault';
import {
  assignMissingSfxItemFolders,
  createDefaultSfxFolders,
  mergeDefaultSfxFolders,
} from './musicLogic';

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// --- Galeria & Árvore Genealógica ---

export function createDefaultGalleryData(): GalleryWorkspaceData {
  return {
    galleries: [],
    activeGalleryId: null,
    folders: [],
    items: [],
    people: [],
    relations: [],
    viewMode: 'grid',
  };
}

export function normalizeGalleryData(raw?: Partial<GalleryWorkspaceData>): GalleryWorkspaceData {
  if (!raw) return createDefaultGalleryData();
  const viewMode =
    raw.viewMode === 'masonry' || raw.viewMode === 'timeline' || raw.viewMode === 'list'
      ? raw.viewMode
      : 'grid';
  const galleries = Array.isArray(raw.galleries) ? raw.galleries : [];
  const activeGalleryId =
    raw.activeGalleryId && galleries.some((g) => g.id === raw.activeGalleryId)
      ? raw.activeGalleryId
      : null;
  return {
    galleries,
    activeGalleryId,
    folders: Array.isArray(raw.folders) ? raw.folders : [],
    items: Array.isArray(raw.items) ? raw.items : [],
    people: Array.isArray(raw.people) ? raw.people : [],
    relations: Array.isArray(raw.relations) ? raw.relations : [],
    viewMode,
  };
}

export function ensureGalleryFolderPath(
  existingFolders: GalleryFolder[],
  baseParentId: string | null,
  relativePath: string,
  galleryId?: string | null
): { folders: GalleryFolder[]; folderId: string | null; fileName: string } {
  const clean = relativePath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  const segments = clean.split('/').filter((s) => s.length > 0 && s !== '.');
  if (segments.length <= 1) {
    return {
      folders: existingFolders,
      folderId: baseParentId,
      fileName: segments[0] || clean || 'arquivo',
    };
  }
  const fileName = segments[segments.length - 1];
  const dirSegments = segments.slice(0, -1);
  const nextFolders = [...existingFolders];
  let currentParent: string | null = baseParentId;
  const now = new Date().toISOString();

  for (const dirName of dirSegments) {
    const match = nextFolders.find(
      (f) =>
        (f.parentId ?? null) === currentParent &&
        (f.galleryId ?? null) === (galleryId ?? null) &&
        f.name.toLowerCase() === dirName.toLowerCase()
    );
    if (match) {
      currentParent = match.id;
    } else {
      const created: GalleryFolder = {
        id: uid('gf'),
        galleryId: galleryId ?? null,
        name: dirName,
        parentId: currentParent,
        createdAt: now,
      };
      nextFolders.push(created);
      currentParent = created.id;
    }
  }

  return { folders: nextFolders, folderId: currentParent, fileName };
}

export function isSupportedGalleryFile(file: { name: string; type?: string }): 'image' | 'video' | null {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'svg', 'bmp', 'heic', 'heif'].includes(ext)) {
    return 'image';
  }
  if (['mp4', 'webm', 'mov', 'm4v', 'ogg', 'ogv', 'mkv', 'avi'].includes(ext)) {
    return 'video';
  }
  return null;
}

// --- Visual (Galeria, MoodBoard Milanote, Novo Px/Vetor/Personagem, Edição, 3D) ---

export function createDefaultMoodboard(name = 'Quadro Principal'): MoodBoard {
  const now = new Date().toISOString();
  const id = uid('mb');
  return {
    id,
    name,
    description: 'Quadro visual infinito estilo Milanote',
    parentBoardId: null,
    cards: [
      {
        id: uid('mc_col'),
        kind: 'column',
        x: 60,
        y: 60,
        width: 280,
        height: 320,
        title: 'Referências & Ideias',
        content: '',
        color: '#1E293B',
      },
      {
        id: uid('mc_note'),
        kind: 'note',
        x: 380,
        y: 60,
        width: 260,
        title: 'Direção de Arte',
        content: 'Arraste imagens da Galeria, cole tabelas ou conecte notas pelas bolinhas laterais.',
        color: '#16231D',
      },
    ],
    connectors: [],
    strokes: [],
    updatedAt: now,
  };
}

export function createDefaultPaintProject(
  name = 'Tela em Pixel',
  mode: 'pixel' | 'vector' = 'pixel'
): VisualPaintProject {
  const now = new Date().toISOString();
  return {
    id: uid('vp'),
    name,
    mode,
    width: 1200,
    height: 900,
    bgColor: '#FFFFFF',
    layers: [
      {
        id: uid('ly'),
        name: 'Camada 1',
        visible: true,
        opacity: 1,
        strokes: [],
      },
    ],
    vectorShapes: [],
    updatedAt: now,
  };
}

export function createDefaultScene3D(name = 'Estudo de Pose 01'): Scene3DData {
  const now = new Date().toISOString();
  return {
    id: uid('s3d'),
    name,
    bgColor: '#10141C',
    lightAzimuth: 42,
    lightElevation: 55,
    lightIntensity: 1.4,
    cameraPosition: [2.4, 2.0, 3.6],
    cameraTarget: [0, 1.05, 0],
    models: [
      {
        id: uid('m3d'),
        name: 'Manequim Artístico',
        kind: 'mannequin',
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#D8C7B6',
        mass: {
          torso: 1,
          shoulders: 1,
          arms: 1,
          legs: 1,
          hips: 1,
          head: 1,
        },
        joints: {
          neck: [0, 0, 0],
          spine: [0, 0, 0],
          leftShoulder: [-0.05, 0, 0.14],
          leftElbow: [-0.14, 0, 0],
          leftWrist: [0, 0, 0],
          rightShoulder: [-0.05, 0, -0.14],
          rightElbow: [-0.14, 0, 0],
          rightWrist: [0, 0, 0],
          leftHip: [-0.03, 0, 0.04],
          leftKnee: [0.04, 0, 0],
          leftAnkle: [-0.01, 0, 0],
          rightHip: [-0.03, 0, -0.04],
          rightKnee: [0.04, 0, 0],
          rightAnkle: [-0.01, 0, 0],
        },
        leftFingers: { polegar: 15, indicador: 12, medio: 15, anelar: 18, minimo: 22 },
        rightFingers: { polegar: 15, indicador: 12, medio: 15, anelar: 18, minimo: 22 },
      },
    ],
    updatedAt: now,
  };
}

export function createDefaultVisualData(): VisualWorkspaceData {
  const mb = createDefaultMoodboard();
  const pp = createDefaultPaintProject();
  const s3d = createDefaultScene3D();
  return {
    activeTool: 'inicio',
    recentFiles: [],
    moodboards: [mb],
    activeMoodboardId: mb.id,
    paintProjects: [pp],
    activePaintProjectId: pp.id,
    scenes3d: [s3d],
    activeScene3dId: s3d.id,
  };
}

export function normalizeVisualData(raw?: Partial<VisualWorkspaceData> | null): VisualWorkspaceData {
  const def = createDefaultVisualData();
  if (!raw || typeof raw !== 'object') return def;
  const moodboards = Array.isArray(raw.moodboards) && raw.moodboards.length > 0 ? raw.moodboards : def.moodboards;
  const paintProjects =
    Array.isArray(raw.paintProjects) && raw.paintProjects.length > 0
      ? raw.paintProjects
      : def.paintProjects;
  const scenes3d =
    Array.isArray(raw.scenes3d) && raw.scenes3d.length > 0 ? raw.scenes3d : def.scenes3d;

  return {
    activeTool: raw.activeTool || 'inicio',
    recentFiles: Array.isArray(raw.recentFiles) ? raw.recentFiles.slice(0, 16) : [],
    moodboards,
    activeMoodboardId:
      raw.activeMoodboardId && moodboards.some((b) => b.id === raw.activeMoodboardId)
        ? raw.activeMoodboardId
        : moodboards[0].id,
    paintProjects,
    activePaintProjectId:
      raw.activePaintProjectId && paintProjects.some((p) => p.id === raw.activePaintProjectId)
        ? raw.activePaintProjectId
        : paintProjects[0].id,
    scenes3d,
    activeScene3dId:
      raw.activeScene3dId && scenes3d.some((s) => s.id === raw.activeScene3dId)
        ? raw.activeScene3dId
        : scenes3d[0].id,
  };
}

// --- Músico ---

export function createDefaultMusicData(): MusicWorkspaceData {
  const albumId = uid('alb');
  return {
    albums: [
      {
        id: albumId,
        title: 'Primeiro Lado A',
        artist: 'Artista do Espaço',
        vinylColor: '#111827',
        labelColor: '#F59E0B',
        year: String(new Date().getFullYear()),
        genre: 'Original',
        trackIds: [],
        createdAt: new Date().toISOString(),
      },
    ],
    tracks: [],
    playlists: [
      {
        id: uid('pl'),
        name: 'Favoritas do Espaço',
        description: 'Faixas salvas dos álbuns de vinil',
        trackIds: [],
        createdAt: new Date().toISOString(),
      },
    ],
    sfxFolders: createDefaultSfxFolders(),
    sfxItems: [],
    activePlayerTrackId: null,
  };
}

export function normalizeMusicData(raw?: Partial<MusicWorkspaceData> | null): MusicWorkspaceData {
  const def = createDefaultMusicData();
  if (!raw || typeof raw !== 'object') return def;
  const mergedFolders = mergeDefaultSfxFolders(
    Array.isArray(raw.sfxFolders) ? raw.sfxFolders : def.sfxFolders
  );
  const rawItems = Array.isArray(raw.sfxItems) ? raw.sfxItems : [];
  return {
    albums: Array.isArray(raw.albums) && raw.albums.length > 0 ? raw.albums : def.albums,
    tracks: Array.isArray(raw.tracks) ? raw.tracks : [],
    playlists: Array.isArray(raw.playlists) && raw.playlists.length > 0 ? raw.playlists : def.playlists,
    sfxFolders: mergedFolders,
    sfxItems: assignMissingSfxItemFolders(rawItems, mergedFolders),
    activePlayerTrackId: raw.activePlayerTrackId || null,
  };
}

// --- Casual Games ---

export function createDefaultCasualData(): CasualWorkspaceData {
  return {
    highScores: {
      snake: 0,
      dino: 0,
      memoryBestMoves: 0,
      chessWins: 0,
      tttWins: 0,
      fnafNightsCleared: 0,
      fnafBestCustomTotal: 0,
      minesweeperIniciante: null,
      minesweeperIntermediario: null,
      minesweeperExperiente: null,
      fireWaterLevelsCleared: 0,
      neighborShiftsCleared: 0,
      pocketDexCaught: 0,
    },
    unlockedDinoSkins: ['classico'],
    selectedDinoSkin: 'classico',
  };
}

export function normalizeCasualData(raw?: Partial<CasualWorkspaceData> | null): CasualWorkspaceData {
  const def = createDefaultCasualData();
  if (!raw || typeof raw !== 'object') return def;
  return {
    highScores: { ...def.highScores, ...(raw.highScores || {}) },
    unlockedDinoSkins:
      Array.isArray(raw.unlockedDinoSkins) && raw.unlockedDinoSkins.length > 0
        ? raw.unlockedDinoSkins
        : def.unlockedDinoSkins,
    selectedDinoSkin: raw.selectedDinoSkin || 'classico',
    quime: raw.quime,
    ...(raw.gameSaves ? { gameSaves: raw.gameSaves } : {}),
  };
}

// --- Arkanyamon (6 Essências, 8 Franquias, sem pacotes) ---

export const DEFAULT_ARK_ELEMENTS = [
  'Artífize',
  'Silícia',
  'Fervor',
  'Vetor',
  'Distinção',
  'Transição',
];

export const DEFAULT_ARK_RARITIES = [
  'Arkanis',
  'Pokémon',
  'FNaF',
  'Steven Universo',
  'My Little Pony',
  'Ordem Paranormal',
  'Miraculous',
  'Customizadas',
];

export const DEFAULT_ARK_ARCHETYPES = [
  'Especialista',
  'Criatura',
  'Guardião',
  'Entidade',
  'Herói',
  'Vilão',
  'Lendário',
  'Artefato',
];

export const ARK_SIGILS = [
  'orb',
  'star',
  'moon',
  'flame',
  'wave',
  'leaf',
  'eye',
  'crown',
  'sword',
  'shield',
  'wings',
  'crystal',
  'spiral',
  'serpent',
  'sun',
  'key',
] as const;

export function createDefaultArkanyamonData(): ArkanyamonWorkspaceData {
  return {
    accounts: [],
    activeAccountId: '',
    player1AccountId: '',
    player2AccountId: '',
    cards: [],
    decks: [],
    customElements: [...DEFAULT_ARK_ELEMENTS],
    customRarities: [...DEFAULT_ARK_RARITIES],
    audioEnabled: true,
    audioVolume: 0.7,
    arenaAccent: '#4a042e',
  };
}

export function normalizeArkanyamonData(
  raw?: Partial<ArkanyamonWorkspaceData>
): ArkanyamonWorkspaceData {
  if (!raw) return createDefaultArkanyamonData();
  const accounts = Array.isArray(raw.accounts) ? raw.accounts : [];
  const activeAccountId =
    typeof raw.activeAccountId === 'string' && accounts.some((a) => a.id === raw.activeAccountId)
      ? raw.activeAccountId
      : accounts[0]?.id || '';
  const player1AccountId =
    typeof raw.player1AccountId === 'string' && accounts.some((a) => a.id === raw.player1AccountId)
      ? raw.player1AccountId
      : accounts[0]?.id || '';
  const player2AccountId =
    typeof raw.player2AccountId === 'string' &&
    accounts.some((a) => a.id === raw.player2AccountId) &&
    raw.player2AccountId !== player1AccountId
      ? raw.player2AccountId
      : accounts.find((a) => a.id !== player1AccountId)?.id || '';
  return {
    accounts,
    activeAccountId,
    player1AccountId,
    player2AccountId,
    cards: Array.isArray(raw.cards) ? raw.cards : [],
    decks: Array.isArray(raw.decks) ? raw.decks : [],
    customElements: [...DEFAULT_ARK_ELEMENTS],
    customRarities: [...DEFAULT_ARK_RARITIES],
    audioEnabled: raw.audioEnabled !== false,
    audioVolume:
      typeof raw.audioVolume === 'number' && Number.isFinite(raw.audioVolume)
        ? Math.max(0, Math.min(1, raw.audioVolume))
        : 0.7,
    arenaAccent:
      typeof raw.arenaAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.arenaAccent)
        ? raw.arenaAccent
        : '#4a042e',
  };
}

export function transferArkCardBetweenAccounts(
  accounts: ArkAccount[],
  fromId: string,
  toId: string,
  cardId: string,
  quantity = 1
): ArkAccount[] {
  if (fromId === toId || quantity <= 0) return accounts;
  const donor = accounts.find((a) => a.id === fromId);
  const available = donor?.ownedCardIds?.[cardId] || 0;
  if (available < quantity) return accounts;
  return accounts.map((acc) => {
    if (acc.id === fromId) {
      const nextOwned = { ...(acc.ownedCardIds || {}) };
      const rem = (nextOwned[cardId] || 0) - quantity;
      if (rem <= 0) delete nextOwned[cardId];
      else nextOwned[cardId] = rem;
      return { ...acc, ownedCardIds: nextOwned };
    }
    if (acc.id === toId) {
      const nextOwned = { ...(acc.ownedCardIds || {}) };
      nextOwned[cardId] = (nextOwned[cardId] || 0) + quantity;
      return { ...acc, ownedCardIds: nextOwned };
    }
    return acc;
  });
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

