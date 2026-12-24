import type {
  DawTrackData,
  GalleryFolder,
  GalleryWorkspaceData,
  MoodBoard,
  MusicDawState,
  MusicPianoRollState,
  MusicSequencerState,
  MusicStudioWorkspaceState,
  MusicWorkspaceData,
  Scene3DData,
  SequencerStepState,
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

export function createDefaultDawTracks(): DawTrackData[] {
  return [
    {
      id: uid('trk'),
      name: 'Synth Lead',
      kind: 'synth',
      color: '#6366f1',
      muted: false,
      solo: false,
      armed: false,
      volumeDb: -3,
      pan: 0,
      clips: [{ id: uid('clp'), name: 'Melodia Intro', startBeat: 0, lengthBeats: 8, color: '#6366f1' }],
      showAutomation: false,
      automationLane: 'volume',
      volumeAutomation: [
        { beat: 0, value: 0.75 },
        { beat: 8, value: 0.9 },
        { beat: 16, value: 0.7 },
      ],
      panAutomation: [
        { beat: 0, value: 0.5 },
        { beat: 16, value: 0.5 },
      ],
    },
    {
      id: uid('trk'),
      name: 'Bateria / Beat',
      kind: 'drum',
      color: '#10b981',
      muted: false,
      solo: false,
      armed: false,
      volumeDb: -2,
      pan: 0,
      clips: [{ id: uid('clp'), name: 'Groove Principal', startBeat: 0, lengthBeats: 16, color: '#10b981' }],
      showAutomation: false,
      automationLane: 'volume',
      volumeAutomation: [
        { beat: 0, value: 0.85 },
        { beat: 16, value: 0.85 },
      ],
      panAutomation: [
        { beat: 0, value: 0.5 },
        { beat: 16, value: 0.5 },
      ],
    },
    {
      id: uid('trk'),
      name: 'Voz / Microfone',
      kind: 'mic',
      color: '#ec4899',
      muted: false,
      solo: false,
      armed: true,
      volumeDb: 0,
      pan: 0,
      clips: [],
      showAutomation: false,
      automationLane: 'volume',
      volumeAutomation: [
        { beat: 0, value: 0.8 },
        { beat: 16, value: 0.8 },
      ],
      panAutomation: [
        { beat: 0, value: 0.5 },
        { beat: 16, value: 0.5 },
      ],
    },
  ];
}

function createDefaultStarterDrumGrid(): SequencerStepState[][] {
  return [
    [2, 0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 0, 1, 0],
    [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1],
    [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
    Array<SequencerStepState>(16).fill(0),
    [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    Array<SequencerStepState>(16).fill(0),
  ];
}

function createEmptyDrumGrid(): SequencerStepState[][] {
  return Array.from({ length: 6 }, () => Array<SequencerStepState>(16).fill(0));
}

export function createDefaultMusicStudioState(defaultBpm = 120): MusicStudioWorkspaceState {
  const daw: MusicDawState = {
    projectTitle: 'Projeto O-DIRÃ Studio',
    bpm: defaultBpm,
    timeSig: '4/4',
    snap: '1/4',
    zoomX: 36,
    trackHeight: 64,
    metronomeOn: true,
    loopEnabled: true,
    loopStartBeat: 0,
    loopEndBeat: 16,
    tracks: createDefaultDawTracks(),
  };
  const pianoRoll: MusicPianoRollState = {
    bpm: defaultBpm,
    synthParams: {
      presetId: 'electric_piano',
      attack: 0.01,
      decay: 0.45,
      sustain: 0.25,
      release: 0.55,
      filterType: 'lowpass',
      filterFreq: 3800,
      filterQ: 1.2,
      vibratoRate: 4.5,
      vibratoDepth: 6,
      volume: 0.78,
    },
    scaleId: 'maior',
    rootPitchClass: 0,
    chordStamp: 'single',
    noteLengthSteps: 2,
    keyboardEnabled: true,
    notes: [
      { id: uid('note'), midi: 60, startStep: 0, durationSteps: 4, velocity: 0.85 },
      { id: uid('note'), midi: 64, startStep: 0, durationSteps: 4, velocity: 0.78 },
      { id: uid('note'), midi: 67, startStep: 0, durationSteps: 4, velocity: 0.75 },
      { id: uid('note'), midi: 72, startStep: 4, durationSteps: 4, velocity: 0.88 },
      { id: uid('note'), midi: 69, startStep: 8, durationSteps: 4, velocity: 0.82 },
      { id: uid('note'), midi: 67, startStep: 12, durationSteps: 4, velocity: 0.8 },
    ],
  };
  const sequencer: MusicSequencerState = {
    bpm: defaultBpm,
    swing: 12,
    kit: 'lofi_trap',
    activeSlot: 'A',
    patterns: {
      A: createDefaultStarterDrumGrid(),
      B: createEmptyDrumGrid(),
      C: createEmptyDrumGrid(),
      D: createEmptyDrumGrid(),
    },
    pieces: [
      { id: 'kick', label: 'Bumbo', pitchSemitones: 0, volume: 0.92, muted: false },
      { id: 'snare', label: 'Caixa', pitchSemitones: 0, volume: 0.84, muted: false },
      { id: 'chh', label: 'Chimbal Fech.', pitchSemitones: 0, volume: 0.68, muted: false },
      { id: 'ohh', label: 'Chimbal Aber.', pitchSemitones: 0, volume: 0.62, muted: false },
      { id: 'clap', label: 'Palmas / Rim', pitchSemitones: 0, volume: 0.74, muted: false },
      { id: 'tom', label: 'Tom / Taiko', pitchSemitones: 0, volume: 0.78, muted: false },
    ],
  };
  return {
    activeTab: 'daw',
    daw,
    pianoRoll,
    sequencer,
  };
}

export function normalizeMusicStudioState(
  raw?: Partial<MusicStudioWorkspaceState> | null
): MusicStudioWorkspaceState {
  const def = createDefaultMusicStudioState();
  if (!raw || typeof raw !== 'object') return def;

  const rawDaw = raw.daw;
  const daw: MusicDawState = rawDaw && typeof rawDaw === 'object'
    ? {
        ...def.daw,
        ...rawDaw,
        tracks: Array.isArray(rawDaw.tracks) ? rawDaw.tracks : def.daw.tracks,
      }
    : def.daw;

  const rawPiano = raw.pianoRoll;
  const pianoRoll: MusicPianoRollState = rawPiano && typeof rawPiano === 'object'
    ? {
        ...def.pianoRoll,
        ...rawPiano,
        notes: Array.isArray(rawPiano.notes) ? rawPiano.notes : def.pianoRoll.notes,
      }
    : def.pianoRoll;

  const rawSeq = raw.sequencer;
  const sequencer: MusicSequencerState = rawSeq && typeof rawSeq === 'object'
    ? {
        ...def.sequencer,
        ...rawSeq,
        patterns:
          rawSeq.patterns && typeof rawSeq.patterns === 'object'
            ? {
                A: Array.isArray(rawSeq.patterns.A) ? rawSeq.patterns.A : def.sequencer.patterns.A,
                B: Array.isArray(rawSeq.patterns.B) ? rawSeq.patterns.B : def.sequencer.patterns.B,
                C: Array.isArray(rawSeq.patterns.C) ? rawSeq.patterns.C : def.sequencer.patterns.C,
                D: Array.isArray(rawSeq.patterns.D) ? rawSeq.patterns.D : def.sequencer.patterns.D,
              }
            : def.sequencer.patterns,
        pieces:
          Array.isArray(rawSeq.pieces) && rawSeq.pieces.length > 0
            ? rawSeq.pieces
            : def.sequencer.pieces,
      }
    : def.sequencer;

  const activeTab =
    raw.activeTab === 'daw' || raw.activeTab === 'pianoroll' || raw.activeTab === 'sequencer'
      ? raw.activeTab
      : 'daw';

  return {
    activeTab,
    daw,
    pianoRoll,
    sequencer,
  };
}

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
    studio: createDefaultMusicStudioState(),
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
    studio: normalizeMusicStudioState(raw.studio),
  };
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

