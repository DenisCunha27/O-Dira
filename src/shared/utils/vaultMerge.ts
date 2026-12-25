import { normalizeMusicStudioState } from './workspaceExtrasLogic';
import type {
  AppSettings,
  CalendarWorkspaceData,
  GalleryWorkspaceData,
  LibraryWorkspaceData,
  MusicWorkspaceData,
  StudioWorkspaceData,
  VaultDatabase,
  VaultMergeRecoveryItem,
  VisualWorkspaceData,
} from '../../core/types/vault';

export const MERGE_RECOVERY_STORAGE_KEY = 'odira_vault_merge_recovery_v1';
const MAX_RECOVERY_ITEMS = 50;

interface MergeableRecord {
  id: string;
  updatedAt?: string;
  createdAt?: string;
  addedAt?: string;
  lastReadAt?: string;
  openedAt?: string;
  title?: string;
  name?: string;
  label?: string;
  text?: string;
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted/SSR environments
  }
  return null;
}

export function readMergeRecoveryHistory(): VaultMergeRecoveryItem[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(MERGE_RECOVERY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VaultMergeRecoveryItem[]) : [];
  } catch {
    return [];
  }
}

export function clearMergeRecoveryHistory(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(MERGE_RECOVERY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function appendMergeRecoveryEntry(entry: VaultMergeRecoveryItem): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const current = readMergeRecoveryHistory();
    const next = [...current, entry].slice(-MAX_RECOVERY_ITEMS);
    storage.setItem(MERGE_RECOVERY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota or serialization errors
  }
}

function getRecordTimestamp(item: MergeableRecord): string {
  return (
    item.updatedAt ||
    item.lastReadAt ||
    item.openedAt ||
    item.createdAt ||
    item.addedAt ||
    ''
  );
}

function getRecordTitle(item: MergeableRecord): string {
  return item.title || item.name || item.label || item.text || item.id;
}

function mergeTombstones(
  localTombstones: Record<string, string> = {},
  remoteTombstones: Record<string, string> = {}
): Record<string, string> {
  const merged: Record<string, string> = {};
  const keys = new Set([...Object.keys(remoteTombstones), ...Object.keys(localTombstones)]);
  for (const key of keys) {
    const localTs = localTombstones[key] || '';
    const remoteTs = remoteTombstones[key] || '';
    const winner = localTs >= remoteTs ? localTs : remoteTs;
    if (winner) {
      merged[key] = winner;
    }
  }
  return merged;
}

function isTombstoned(
  tombstones: Record<string, string>,
  collection: string,
  item: MergeableRecord
): boolean {
  const key = `${collection}:${item.id}`;
  const deletedAt = tombstones[key];
  if (!deletedAt) return false;
  const itemTs = getRecordTimestamp(item);
  return deletedAt >= itemTs;
}

function canonicalizeForCompare(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalizeForCompare);
  const obj = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    const prop = obj[key];
    if (prop !== undefined) {
      sorted[key] = canonicalizeForCompare(prop);
    }
  }
  return sorted;
}

function stableStringify(value: unknown): string {
  return JSON.stringify(canonicalizeForCompare(value));
}

function mergeCollectionById<T extends MergeableRecord>(
  collection: string,
  localList: T[] | undefined,
  remoteList: T[] | undefined,
  tombstones: Record<string, string>
): T[] {
  const localItems = localList ?? [];
  const remoteItems = remoteList ?? [];
  const map = new Map<string, T>();

  for (const item of remoteItems) {
    if (!isTombstoned(tombstones, collection, item)) {
      map.set(item.id, item);
    }
  }

  for (const localItem of localItems) {
    if (isTombstoned(tombstones, collection, localItem)) {
      continue;
    }
    const remoteItem = map.get(localItem.id);
    if (!remoteItem) {
      map.set(localItem.id, localItem);
      continue;
    }

    const localSerialized = stableStringify(localItem);
    const remoteSerialized = stableStringify(remoteItem);
    if (localSerialized === remoteSerialized) {
      map.set(localItem.id, localItem);
      continue;
    }

    const localTs = getRecordTimestamp(localItem);
    const remoteTs = getRecordTimestamp(remoteItem);
    const localWins = localTs >= remoteTs;
    const winner = localWins ? localItem : remoteItem;
    const loser = localWins ? remoteItem : localItem;

    appendMergeRecoveryEntry({
      id: `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      collection,
      entityId: localItem.id,
      title: getRecordTitle(loser),
      overwrittenAt: new Date().toISOString(),
      winnerUpdatedAt: localWins ? localTs : remoteTs,
      source: localWins ? 'remote' : 'local',
      snapshot: loser,
    });

    map.set(localItem.id, winner);
  }

  return Array.from(map.values());
}

function mergeStringArray(localArr?: string[], remoteArr?: string[]): string[] {
  return Array.from(new Set([...(remoteArr ?? []), ...(localArr ?? [])]));
}

function mergeSpaceMap<T>(
  localMap: Record<string, T> | undefined,
  remoteMap: Record<string, T> | undefined,
  mergeSpace: (spaceId: string, localSpace?: T, remoteSpace?: T) => T,
  deletedSpaceIds?: Set<string>
): Record<string, T> | undefined {
  if (!localMap && !remoteMap) return undefined;
  const spaceIds = new Set([...Object.keys(remoteMap ?? {}), ...Object.keys(localMap ?? {})]);
  const result: Record<string, T> = {};
  for (const spaceId of spaceIds) {
    if (deletedSpaceIds?.has(spaceId)) continue;
    result[spaceId] = mergeSpace(spaceId, localMap?.[spaceId], remoteMap?.[spaceId]);
  }
  return result;
}

function mergeVisualSpace(
  spaceId: string,
  localSpace: VisualWorkspaceData | undefined,
  remoteSpace: VisualWorkspaceData | undefined,
  tombstones: Record<string, string>
): VisualWorkspaceData {
  const base = (localSpace ?? remoteSpace) as VisualWorkspaceData;
  return {
    ...remoteSpace,
    ...localSpace,
    activeTool: base.activeTool,
    activeMoodboardId: base.activeMoodboardId,
    activePaintProjectId: base.activePaintProjectId,
    activeScene3dId: base.activeScene3dId,
    recentFiles: mergeCollectionById(
      `visualData.${spaceId}.recentFiles`,
      localSpace?.recentFiles,
      remoteSpace?.recentFiles,
      tombstones
    ),
    moodboards: mergeCollectionById(
      `visualData.${spaceId}.moodboards`,
      localSpace?.moodboards,
      remoteSpace?.moodboards,
      tombstones
    ),
    paintProjects: mergeCollectionById(
      `visualData.${spaceId}.paintProjects`,
      localSpace?.paintProjects,
      remoteSpace?.paintProjects,
      tombstones
    ),
    scenes3d: mergeCollectionById(
      `visualData.${spaceId}.scenes3d`,
      localSpace?.scenes3d,
      remoteSpace?.scenes3d,
      tombstones
    ),
  };
}

function pickNewerStudioSlice<T extends { updatedAt?: string }>(
  localSlice: T | undefined,
  remoteSlice: T | undefined
): T | undefined {
  if (!localSlice) return remoteSlice;
  if (!remoteSlice) return localSlice;
  const localTs = localSlice.updatedAt || '';
  const remoteTs = remoteSlice.updatedAt || '';
  return localTs >= remoteTs ? localSlice : remoteSlice;
}

function mergeMusicSpace(
  spaceId: string,
  localSpace: MusicWorkspaceData | undefined,
  remoteSpace: MusicWorkspaceData | undefined,
  tombstones: Record<string, string>
): MusicWorkspaceData {
  const localStudio = localSpace?.studio;
  const remoteStudio = remoteSpace?.studio;
  const mergedStudio =
    localStudio || remoteStudio
      ? normalizeMusicStudioState({
          activeTab: localStudio?.activeTab ?? remoteStudio?.activeTab ?? 'daw',
          daw: pickNewerStudioSlice(localStudio?.daw, remoteStudio?.daw),
          pianoRoll: pickNewerStudioSlice(localStudio?.pianoRoll, remoteStudio?.pianoRoll),
          sequencer: pickNewerStudioSlice(localStudio?.sequencer, remoteStudio?.sequencer),
        })
      : undefined;

  return {
    ...remoteSpace,
    ...localSpace,
    albums: mergeCollectionById(
      `musicData.${spaceId}.albums`,
      localSpace?.albums,
      remoteSpace?.albums,
      tombstones
    ),
    tracks: mergeCollectionById(
      `musicData.${spaceId}.tracks`,
      localSpace?.tracks,
      remoteSpace?.tracks,
      tombstones
    ),
    playlists: mergeCollectionById(
      `musicData.${spaceId}.playlists`,
      localSpace?.playlists,
      remoteSpace?.playlists,
      tombstones
    ),
    sfxFolders: mergeCollectionById(
      `musicData.${spaceId}.sfxFolders`,
      localSpace?.sfxFolders,
      remoteSpace?.sfxFolders,
      tombstones
    ),
    sfxItems: mergeCollectionById(
      `musicData.${spaceId}.sfxItems`,
      localSpace?.sfxItems,
      remoteSpace?.sfxItems,
      tombstones
    ),
    ...(mergedStudio ? { studio: mergedStudio } : {}),
  };
}

function mergeLibrarySpace(
  spaceId: string,
  localSpace: LibraryWorkspaceData | undefined,
  remoteSpace: LibraryWorkspaceData | undefined,
  tombstones: Record<string, string>
): LibraryWorkspaceData {
  const base = (localSpace ?? remoteSpace) as LibraryWorkspaceData;
  return {
    ...remoteSpace,
    ...localSpace,
    readerTheme: base.readerTheme,
    readerFontSize: base.readerFontSize,
    books: mergeCollectionById(
      `libraryData.${spaceId}.books`,
      localSpace?.books,
      remoteSpace?.books,
      tombstones
    ),
    shelves: mergeCollectionById(
      `libraryData.${spaceId}.shelves`,
      localSpace?.shelves,
      remoteSpace?.shelves,
      tombstones
    ),
    mindMaps: mergeCollectionById(
      `libraryData.${spaceId}.mindMaps`,
      localSpace?.mindMaps,
      remoteSpace?.mindMaps,
      tombstones
    ),
    collections: mergeStringArray(localSpace?.collections, remoteSpace?.collections),
  };
}

function mergeGallerySpace(
  spaceId: string,
  localSpace: GalleryWorkspaceData | undefined,
  remoteSpace: GalleryWorkspaceData | undefined,
  tombstones: Record<string, string>
): GalleryWorkspaceData {
  return {
    ...remoteSpace,
    ...localSpace,
    galleries: mergeCollectionById(
      `galleryData.${spaceId}.galleries`,
      localSpace?.galleries,
      remoteSpace?.galleries,
      tombstones
    ),
    folders: mergeCollectionById(
      `galleryData.${spaceId}.folders`,
      localSpace?.folders,
      remoteSpace?.folders,
      tombstones
    ),
    items: mergeCollectionById(
      `galleryData.${spaceId}.items`,
      localSpace?.items,
      remoteSpace?.items,
      tombstones
    ),
    people: mergeCollectionById(
      `galleryData.${spaceId}.people`,
      localSpace?.people,
      remoteSpace?.people,
      tombstones
    ),
    relations: mergeCollectionById(
      `galleryData.${spaceId}.relations`,
      localSpace?.relations,
      remoteSpace?.relations,
      tombstones
    ),
  };
}

function mergeCalendarSpace(
  spaceId: string,
  localSpace: CalendarWorkspaceData | undefined,
  remoteSpace: CalendarWorkspaceData | undefined,
  tombstones: Record<string, string>
): CalendarWorkspaceData {
  const base = (localSpace ?? remoteSpace) as CalendarWorkspaceData;
  return {
    ...remoteSpace,
    ...localSpace,
    firstDayOfWeek: base.firstDayOfWeek,
    events: mergeCollectionById(
      `calendarData.${spaceId}.events`,
      localSpace?.events,
      remoteSpace?.events,
      tombstones
    ),
    todos: mergeCollectionById(
      `calendarData.${spaceId}.todos`,
      localSpace?.todos,
      remoteSpace?.todos,
      tombstones
    ),
    timeSlots: mergeCollectionById(
      `calendarData.${spaceId}.timeSlots`,
      localSpace?.timeSlots,
      remoteSpace?.timeSlots,
      tombstones
    ),
    timetable: mergeCollectionById(
      `calendarData.${spaceId}.timetable`,
      localSpace?.timetable,
      remoteSpace?.timetable,
      tombstones
    ),
    professors: mergeCollectionById(
      `calendarData.${spaceId}.professors`,
      localSpace?.professors,
      remoteSpace?.professors,
      tombstones
    ),
    studyDocs: mergeCollectionById(
      `calendarData.${spaceId}.studyDocs`,
      localSpace?.studyDocs,
      remoteSpace?.studyDocs,
      tombstones
    ),
    flashcardReviews: (() => {
      const mergedReviews: NonNullable<CalendarWorkspaceData['flashcardReviews']> = {
        ...(remoteSpace?.flashcardReviews || {}),
      };
      for (const [cardId, localEntry] of Object.entries(localSpace?.flashcardReviews || {})) {
        const remoteEntry = mergedReviews[cardId];
        if (!remoteEntry || (localEntry.lastReviewAt || 0) >= (remoteEntry.lastReviewAt || 0)) {
          mergedReviews[cardId] = localEntry;
        }
      }
      return mergedReviews;
    })(),
    blackboardPhotos: mergeCollectionById(
      `calendarData.${spaceId}.blackboardPhotos`,
      localSpace?.blackboardPhotos,
      remoteSpace?.blackboardPhotos,
      tombstones
    ),
    aiFlashcards: mergeCollectionById(
      `calendarData.${spaceId}.aiFlashcards`,
      localSpace?.aiFlashcards,
      remoteSpace?.aiFlashcards,
      tombstones
    ),
  };
}

function mergeStudioSpace(
  spaceId: string,
  localSpace: StudioWorkspaceData | undefined,
  remoteSpace: StudioWorkspaceData | undefined,
  tombstones: Record<string, string>
): StudioWorkspaceData {
  const base = (localSpace ?? remoteSpace) as StudioWorkspaceData;
  return {
    ...remoteSpace,
    ...localSpace,
    activeProjectId: base.activeProjectId,
    projects: mergeCollectionById(
      `studioData.${spaceId}.projects`,
      localSpace?.projects,
      remoteSpace?.projects,
      tombstones
    ),
  };
}


function mergeAppSettings(
  localSettings: AppSettings | undefined,
  remoteSettings: AppSettings | undefined
): AppSettings | undefined {
  if (!localSettings && !remoteSettings) return undefined;
  if (!localSettings) return remoteSettings;
  if (!remoteSettings) return localSettings;

  const localTs = localSettings.updatedAt || '';
  const remoteTs = remoteSettings.updatedAt || '';
  const localWins = localTs >= remoteTs;
  const primary = localWins ? localSettings : remoteSettings;
  const secondary = localWins ? remoteSettings : localSettings;

  return {
    ...secondary,
    ...primary,
    identity: { ...secondary.identity, ...primary.identity },
    theme: { ...secondary.theme, ...primary.theme },
    icons: {
      sections: { ...secondary.icons?.sections, ...primary.icons?.sections },
      entities: { ...secondary.icons?.entities, ...primary.icons?.entities },
      entityColors: { ...secondary.icons?.entityColors, ...primary.icons?.entityColors },
    },
    labels: {
      sections: { ...(secondary.labels?.sections ?? {}), ...(primary.labels?.sections ?? {}) },
      entitiesSingular: {
        ...(secondary.labels?.entitiesSingular ?? {}),
        ...(primary.labels?.entitiesSingular ?? {}),
      },
      entitiesPlural: {
        ...(secondary.labels?.entitiesPlural ?? {}),
        ...(primary.labels?.entitiesPlural ?? {}),
      },
      statuses: { ...(secondary.labels?.statuses ?? {}), ...(primary.labels?.statuses ?? {}) },
    },
    modules: { ...secondary.modules, ...primary.modules },
    chrome: { ...secondary.chrome, ...primary.chrome },
    home: { ...secondary.home, ...primary.home },
    editor: { ...secondary.editor, ...primary.editor },
    databases: { ...secondary.databases, ...primary.databases },
    timeline: { ...secondary.timeline, ...primary.timeline },
    maps: { ...secondary.maps, ...primary.maps },
    genealogy: { ...secondary.genealogy, ...primary.genealogy },
    whiteboard: { ...secondary.whiteboard, ...primary.whiteboard },
    interaction: { ...secondary.interaction, ...primary.interaction },
    cloud: { ...(secondary.cloud ?? {}), ...(primary.cloud ?? {}) } as AppSettings['cloud'],
    library: { ...(secondary.library ?? {}), ...(primary.library ?? {}) } as AppSettings['library'],
    accessibility: {
      ...(secondary.accessibility ?? {}),
      ...(primary.accessibility ?? {}),
    } as AppSettings['accessibility'],
    literary: { ...(secondary.literary ?? {}), ...(primary.literary ?? {}) } as AppSettings['literary'],
    visual: { ...(secondary.visual ?? {}), ...(primary.visual ?? {}) } as AppSettings['visual'],
    music: { ...(secondary.music ?? {}), ...(primary.music ?? {}) } as AppSettings['music'],
    background: primary.background ?? secondary.background,
    perWorkspaceBackgrounds: {
      ...(secondary.perWorkspaceBackgrounds ?? {}),
      ...(primary.perWorkspaceBackgrounds ?? {}),
    },
    customElements: {
      ...(secondary.customElements ?? {}),
      ...(primary.customElements ?? {}),
    },
    elementOrder: {
      ...(secondary.elementOrder ?? {}),
      ...(primary.elementOrder ?? {}),
    },
    updatedAt: localTs >= remoteTs ? localTs || remoteTs || undefined : remoteTs,
  };
}

/**
 * Deterministically merges local and remote VaultDatabase snapshots using:
 * - Tombstone union (max ISO timestamp per `${collection}:${id}`) to prevent resurrection
 * - Last-Write-Wins (LWW) by `updatedAt` (with `createdAt`/`addedAt` fallback)
 * - Circular recovery buffer (`odira_vault_merge_recovery_v1`) when divergent edits overwrite a version
 */
export function mergeVaultDeterministic(
  localVault: VaultDatabase,
  remoteVault: VaultDatabase
): VaultDatabase {
  const tombstones = mergeTombstones(localVault.tombstones, remoteVault.tombstones);
  const mergedUniverses = mergeCollectionById(
    'universes',
    localVault.universes,
    remoteVault.universes,
    tombstones
  );
  const liveUniverseIds = new Set(mergedUniverses.map((u) => u.id));
  const deletedSpaceIds = new Set<string>();
  for (const key of Object.keys(tombstones)) {
    if (key.startsWith('universes:')) {
      const spaceId = key.slice('universes:'.length);
      if (spaceId && !liveUniverseIds.has(spaceId)) {
        deletedSpaceIds.add(spaceId);
      }
    }
  }

  const nextActiveUniverseId = liveUniverseIds.has(localVault.activeUniverseId)
    ? localVault.activeUniverseId
    : liveUniverseIds.has(remoteVault.activeUniverseId)
      ? remoteVault.activeUniverseId
      : mergedUniverses[0]?.id || '';

  return {
    ...remoteVault,
    ...localVault,
    activeUniverseId: nextActiveUniverseId,
    tombstones,
    settings: mergeAppSettings(localVault.settings, remoteVault.settings),
    universes: mergedUniverses,
    folders: mergeCollectionById('folders', localVault.folders, remoteVault.folders, tombstones),
    locations: mergeCollectionById('locations', localVault.locations, remoteVault.locations, tombstones),
    worldBibleEntries: mergeCollectionById(
      'worldBibleEntries',
      localVault.worldBibleEntries,
      remoteVault.worldBibleEntries,
      tombstones
    ),
    conlangDictionaries: mergeCollectionById(
      'conlangDictionaries',
      localVault.conlangDictionaries,
      remoteVault.conlangDictionaries,
      tombstones
    ),
    characterAvatars: mergeCollectionById(
      'characterAvatars',
      localVault.characterAvatars,
      remoteVault.characterAvatars,
      tombstones
    ),
    notes: mergeCollectionById('notes', localVault.notes, remoteVault.notes, tombstones),
    timelineEvents: mergeCollectionById(
      'timelineEvents',
      localVault.timelineEvents,
      remoteVault.timelineEvents,
      tombstones
    ),
    maps: mergeCollectionById('maps', localVault.maps, remoteVault.maps, tombstones),
    genealogyTrees: mergeCollectionById(
      'genealogyTrees',
      localVault.genealogyTrees,
      remoteVault.genealogyTrees,
      tombstones
    ),
    whiteboards: mergeCollectionById(
      'whiteboards',
      localVault.whiteboards,
      remoteVault.whiteboards,
      tombstones
    ),
    standaloneTasks: mergeCollectionById(
      'standaloneTasks',
      localVault.standaloneTasks,
      remoteVault.standaloneTasks,
      tombstones
    ),
    inboxItems: mergeCollectionById(
      'inboxItems',
      localVault.inboxItems,
      remoteVault.inboxItems,
      tombstones
    ),
    quickNotes: mergeCollectionById(
      'quickNotes',
      localVault.quickNotes,
      remoteVault.quickNotes,
      tombstones
    ),
    crossLinks: mergeCollectionById(
      'crossLinks',
      localVault.crossLinks,
      remoteVault.crossLinks,
      tombstones
    ),
    visualData: mergeSpaceMap(
      localVault.visualData,
      remoteVault.visualData,
      (id, l, r) => mergeVisualSpace(id, l, r, tombstones),
      deletedSpaceIds
    ),
    musicData: mergeSpaceMap(
      localVault.musicData,
      remoteVault.musicData,
      (id, l, r) => mergeMusicSpace(id, l, r, tombstones),
      deletedSpaceIds
    ),
    libraryData: mergeSpaceMap(
      localVault.libraryData,
      remoteVault.libraryData,
      (id, l, r) => mergeLibrarySpace(id, l, r, tombstones),
      deletedSpaceIds
    ),
    galleryData: mergeSpaceMap(
      localVault.galleryData,
      remoteVault.galleryData,
      (id, l, r) => mergeGallerySpace(id, l, r, tombstones),
      deletedSpaceIds
    ),
    calendarData: mergeSpaceMap(
      localVault.calendarData,
      remoteVault.calendarData,
      (id, l, r) => mergeCalendarSpace(id, l, r, tombstones),
      deletedSpaceIds
    ),
    studioData: mergeSpaceMap(
      localVault.studioData,
      remoteVault.studioData,
      (id, l, r) => mergeStudioSpace(id, l, r, tombstones),
      deletedSpaceIds
    ),
  };
}
