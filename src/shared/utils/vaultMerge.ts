import type {
  AppSettings,
  ArkanyamonWorkspaceData,
  CalendarWorkspaceData,
  CasualGameSaves,
  CasualWorkspaceData,
  GalleryWorkspaceData,
  LibraryWorkspaceData,
  MusicWorkspaceData,
  QuimeEconomyState,
  QuimeNpcMemorySave,
  QuimeSaveData,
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

    const localSerialized = JSON.stringify(localItem);
    const remoteSerialized = JSON.stringify(remoteItem);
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

function mergeMusicSpace(
  spaceId: string,
  localSpace: MusicWorkspaceData | undefined,
  remoteSpace: MusicWorkspaceData | undefined,
  tombstones: Record<string, string>
): MusicWorkspaceData {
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

function mergeArkanyamonSpace(
  spaceId: string,
  localSpace: ArkanyamonWorkspaceData | undefined,
  remoteSpace: ArkanyamonWorkspaceData | undefined,
  tombstones: Record<string, string>
): ArkanyamonWorkspaceData {
  const base = (localSpace ?? remoteSpace) as ArkanyamonWorkspaceData;
  return {
    ...remoteSpace,
    ...localSpace,
    activeAccountId: base.activeAccountId,
    accounts: mergeCollectionById(
      `arkanyamonData.${spaceId}.accounts`,
      localSpace?.accounts,
      remoteSpace?.accounts,
      tombstones
    ),
    cards: mergeCollectionById(
      `arkanyamonData.${spaceId}.cards`,
      localSpace?.cards,
      remoteSpace?.cards,
      tombstones
    ),
    decks: mergeCollectionById(
      `arkanyamonData.${spaceId}.decks`,
      localSpace?.decks,
      remoteSpace?.decks,
      tombstones
    ),
    customElements: mergeStringArray(localSpace?.customElements, remoteSpace?.customElements),
    customRarities: mergeStringArray(localSpace?.customRarities, remoteSpace?.customRarities),
  };
}

function maxOptionalNumber(a?: number | null, b?: number | null): number | null | undefined {
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  return a ?? b;
}

function mergeQuimeNpcMemories(
  localMap: Record<string, QuimeNpcMemorySave> | undefined,
  remoteMap: Record<string, QuimeNpcMemorySave> | undefined,
  localWins: boolean
): Record<string, QuimeNpcMemorySave> {
  const keys = new Set([...Object.keys(remoteMap ?? {}), ...Object.keys(localMap ?? {})]);
  const merged: Record<string, QuimeNpcMemorySave> = {};
  for (const key of keys) {
    const l = localMap?.[key];
    const r = remoteMap?.[key];
    if (!l) {
      if (r) merged[key] = r;
      continue;
    }
    if (!r) {
      merged[key] = l;
      continue;
    }
    const primary = localWins ? l : r;
    const secondary = localWins ? r : l;
    merged[key] = {
      npcId: primary.npcId || secondary.npcId,
      shortMemories: Array.from(
        new Set([...(secondary.shortMemories ?? []), ...(primary.shortMemories ?? [])])
      ).slice(-12),
      longSummary: primary.longSummary || secondary.longSummary || '',
      affinity: Math.max(l.affinity ?? 0, r.affinity ?? 0),
    };
  }
  return merged;
}

function mergeQuimeEconomy(
  localEco: QuimeEconomyState | undefined,
  remoteEco: QuimeEconomyState | undefined,
  localWins: boolean
): QuimeEconomyState | undefined {
  if (!localEco && !remoteEco) return undefined;
  if (!localEco) return remoteEco;
  if (!remoteEco) return localEco;
  const primary = localWins ? localEco : remoteEco;
  const secondary = localWins ? remoteEco : localEco;
  const pSim = primary.pizzeriaSim;
  const sSim = secondary.pizzeriaSim;
  return {
    ...secondary,
    ...primary,
    resources: {
      ...secondary.resources,
      ...primary.resources,
    },
    upgrades: {
      ...secondary.upgrades,
      ...primary.upgrades,
      turboSneakers: Boolean(localEco.upgrades?.turboSneakers || remoteEco.upgrades?.turboSneakers),
      treasureDetector: Boolean(
        localEco.upgrades?.treasureDetector || remoteEco.upgrades?.treasureDetector
      ),
      repelSteps: Math.max(localEco.upgrades?.repelSteps ?? 0, remoteEco.upgrades?.repelSteps ?? 0),
      musicalPopularity: Math.max(
        localEco.upgrades?.musicalPopularity ?? 0,
        remoteEco.upgrades?.musicalPopularity ?? 0
      ),
    },
    buffs: {
      menteAfiadaUntil: Math.max(
        localEco.buffs?.menteAfiadaUntil ?? 0,
        remoteEco.buffs?.menteAfiadaUntil ?? 0
      ),
      nervosDeAcoUntil: Math.max(
        localEco.buffs?.nervosDeAcoUntil ?? 0,
        remoteEco.buffs?.nervosDeAcoUntil ?? 0
      ),
      soulGuardUntil: Math.max(
        localEco.buffs?.soulGuardUntil ?? 0,
        remoteEco.buffs?.soulGuardUntil ?? 0
      ),
    },
    unlockedCosmetics: mergeStringArray(localEco.unlockedCosmetics, remoteEco.unlockedCosmetics),
    unlockedArcadeItems: mergeStringArray(localEco.unlockedArcadeItems, remoteEco.unlockedArcadeItems),
    unlockedTracks: mergeStringArray(localEco.unlockedTracks, remoteEco.unlockedTracks),
    extraItems: {
      ...(secondary.extraItems ?? {}),
      ...(primary.extraItems ?? {}),
    },
    pizzeriaSim:
      pSim || sSim
        ? {
            ...(sSim ?? pSim)!,
            ...(pSim ?? sSim)!,
            unlockedAnimatronics: mergeStringArray(
              localEco.pizzeriaSim?.unlockedAnimatronics,
              remoteEco.pizzeriaSim?.unlockedAnimatronics
            ),
            unlockedTrophies: mergeStringArray(
              localEco.pizzeriaSim?.unlockedTrophies,
              remoteEco.pizzeriaSim?.unlockedTrophies
            ),
            bestUcnScore: Math.max(
              localEco.pizzeriaSim?.bestUcnScore ?? 0,
              remoteEco.pizzeriaSim?.bestUcnScore ?? 0
            ),
            pizzasProducedTotal: Math.max(
              localEco.pizzeriaSim?.pizzasProducedTotal ?? 0,
              remoteEco.pizzeriaSim?.pizzasProducedTotal ?? 0
            ),
            reputationStars: Math.max(
              localEco.pizzeriaSim?.reputationStars ?? 0,
              remoteEco.pizzeriaSim?.reputationStars ?? 0
            ),
            upgrades: {
              stageLevel: Math.max(
                localEco.pizzeriaSim?.upgrades?.stageLevel ?? 1,
                remoteEco.pizzeriaSim?.upgrades?.stageLevel ?? 1
              ),
              tablesLevel: Math.max(
                localEco.pizzeriaSim?.upgrades?.tablesLevel ?? 1,
                remoteEco.pizzeriaSim?.upgrades?.tablesLevel ?? 1
              ),
              kitchenLevel: Math.max(
                localEco.pizzeriaSim?.upgrades?.kitchenLevel ?? 1,
                remoteEco.pizzeriaSim?.upgrades?.kitchenLevel ?? 1
              ),
              securityLevel: Math.max(
                localEco.pizzeriaSim?.upgrades?.securityLevel ?? 1,
                remoteEco.pizzeriaSim?.upgrades?.securityLevel ?? 1
              ),
              autoStaff: Boolean(
                localEco.pizzeriaSim?.upgrades?.autoStaff || remoteEco.pizzeriaSim?.upgrades?.autoStaff
              ),
            },
          }
        : undefined,
  };
}

function mergeQuimeSaveData(
  localQ: QuimeSaveData | undefined,
  remoteQ: QuimeSaveData | undefined
): QuimeSaveData | undefined {
  if (!localQ && !remoteQ) return undefined;
  if (!localQ) return remoteQ;
  if (!remoteQ) return localQ;

  const localTs = localQ.updatedAt || '';
  const remoteTs = remoteQ.updatedAt || '';
  const localWins = localTs >= remoteTs;
  const primary = localWins ? localQ : remoteQ;
  const secondary = localWins ? remoteQ : localQ;

  // Prefer the save that actually chose a starter if the other is still fresh
  const pocketBase =
    !primary.pocket?.starterChosen && secondary.pocket?.starterChosen
      ? secondary.pocket
      : primary.pocket;

  const mergedPocket = {
    ...secondary.pocket,
    ...pocketBase,
    starterChosen: Boolean(localQ.pocket?.starterChosen || remoteQ.pocket?.starterChosen),
    seenIds: mergeStringArray(localQ.pocket?.seenIds, remoteQ.pocket?.seenIds),
    caughtIds: mergeStringArray(localQ.pocket?.caughtIds, remoteQ.pocket?.caughtIds),
    defeatedTrainers: mergeStringArray(
      localQ.pocket?.defeatedTrainers,
      remoteQ.pocket?.defeatedTrainers
    ),
    collectedPickups: mergeStringArray(
      localQ.pocket?.collectedPickups,
      remoteQ.pocket?.collectedPickups
    ),
    badgeNames: mergeStringArray(localQ.pocket?.badgeNames, remoteQ.pocket?.badgeNames),
    badges: Math.max(
      localQ.pocket?.badges ?? 0,
      remoteQ.pocket?.badges ?? 0,
      mergeStringArray(localQ.pocket?.badgeNames, remoteQ.pocket?.badgeNames).length
    ),
  };

  const mergedEconomy = mergeQuimeEconomy(localQ.economy, remoteQ.economy, localWins);

  return {
    ...secondary,
    ...primary,
    pocket: mergedPocket,
    npcMemories: mergeQuimeNpcMemories(localQ.npcMemories, remoteQ.npcMemories, localWins),
    ...(mergedEconomy ? { economy: mergedEconomy } : {}),
    updatedAt: localTs >= remoteTs ? localTs || remoteTs : remoteTs,
  };
}

function mergeCasualGameSaves(
  localSaves: CasualGameSaves | undefined,
  remoteSaves: CasualGameSaves | undefined
): CasualGameSaves | undefined {
  if (!localSaves && !remoteSaves) return undefined;
  if (!localSaves) return remoteSaves;
  if (!remoteSaves) return localSaves;

  const localTs = localSaves.updatedAt || '';
  const remoteTs = remoteSaves.updatedAt || '';
  const primary = localTs >= remoteTs ? localSaves : remoteSaves;
  const secondary = localTs >= remoteTs ? remoteSaves : localSaves;

  const mergedStars: Record<number, number> = { ...(secondary.fireWaterStars ?? {}) };
  for (const [k, v] of Object.entries(primary.fireWaterStars ?? {})) {
    const numKey = Number(k);
    mergedStars[numKey] = Math.max(mergedStars[numKey] ?? 0, v);
  }

  const mergedMines: Record<string, number | null> = { ...(secondary.minesweeperRecords ?? {}) };
  for (const [k, v] of Object.entries(primary.minesweeperRecords ?? {})) {
    const prev = mergedMines[k];
    if (typeof v === 'number' && typeof prev === 'number') {
      mergedMines[k] = Math.min(prev, v);
    } else if (typeof v === 'number') {
      mergedMines[k] = v;
    }
  }

  return {
    ...secondary,
    ...primary,
    fireWaterStars: mergedStars,
    fnafUcnBestPoints: Math.max(
      localSaves.fnafUcnBestPoints ?? 0,
      remoteSaves.fnafUcnBestPoints ?? 0
    ),
    minesweeperRecords: mergedMines,
    updatedAt: localTs >= remoteTs ? localTs || remoteTs : remoteTs,
  };
}

function mergeCasualSpace(
  localSpace: CasualWorkspaceData | undefined,
  remoteSpace: CasualWorkspaceData | undefined
): CasualWorkspaceData {
  const base = (localSpace ?? remoteSpace) as CasualWorkspaceData;
  const localScores = localSpace?.highScores ?? base.highScores;
  const remoteScores = remoteSpace?.highScores ?? base.highScores;
  const mergedQuime = mergeQuimeSaveData(localSpace?.quime, remoteSpace?.quime);
  const mergedGameSaves = mergeCasualGameSaves(localSpace?.gameSaves, remoteSpace?.gameSaves);
  return {
    ...remoteSpace,
    ...localSpace,
    unlockedDinoSkins: mergeStringArray(localSpace?.unlockedDinoSkins, remoteSpace?.unlockedDinoSkins),
    selectedDinoSkin: base.selectedDinoSkin,
    ...(mergedQuime ? { quime: mergedQuime } : {}),
    ...(mergedGameSaves ? { gameSaves: mergedGameSaves } : {}),
    highScores: {
      ...remoteScores,
      ...localScores,
      snake: Math.max(localScores.snake ?? 0, remoteScores.snake ?? 0),
      dino: Math.max(localScores.dino ?? 0, remoteScores.dino ?? 0),
      chessWins: Math.max(localScores.chessWins ?? 0, remoteScores.chessWins ?? 0),
      tttWins: Math.max(localScores.tttWins ?? 0, remoteScores.tttWins ?? 0),
      fnafNightsCleared: maxOptionalNumber(localScores.fnafNightsCleared, remoteScores.fnafNightsCleared) ?? 0,
      fnafBestCustomTotal: maxOptionalNumber(localScores.fnafBestCustomTotal, remoteScores.fnafBestCustomTotal) ?? 0,
      fireWaterLevelsCleared: maxOptionalNumber(localScores.fireWaterLevelsCleared, remoteScores.fireWaterLevelsCleared) ?? 0,
      neighborShiftsCleared: maxOptionalNumber(localScores.neighborShiftsCleared, remoteScores.neighborShiftsCleared) ?? 0,
      pocketDexCaught: maxOptionalNumber(localScores.pocketDexCaught, remoteScores.pocketDexCaught) ?? 0,
      fnfBestScore: maxOptionalNumber(localScores.fnfBestScore, remoteScores.fnfBestScore) ?? 0,
      soulBattleWins: maxOptionalNumber(localScores.soulBattleWins, remoteScores.soulBattleWins) ?? 0,
    },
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
    audio: { ...(secondary.audio ?? {}), ...(primary.audio ?? {}) } as AppSettings['audio'],
    ai: { ...(secondary.ai ?? {}), ...(primary.ai ?? {}) } as AppSettings['ai'],
    accessibility: {
      ...(secondary.accessibility ?? {}),
      ...(primary.accessibility ?? {}),
    } as AppSettings['accessibility'],
    literary: { ...(secondary.literary ?? {}), ...(primary.literary ?? {}) } as AppSettings['literary'],
    visual: { ...(secondary.visual ?? {}), ...(primary.visual ?? {}) } as AppSettings['visual'],
    music: { ...(secondary.music ?? {}), ...(primary.music ?? {}) } as AppSettings['music'],
    casual: { ...(secondary.casual ?? {}), ...(primary.casual ?? {}) } as AppSettings['casual'],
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
    arkanyamonData: mergeSpaceMap(
      localVault.arkanyamonData,
      remoteVault.arkanyamonData,
      (id, l, r) => mergeArkanyamonSpace(id, l, r, tombstones),
      deletedSpaceIds
    ),
    casualData: mergeSpaceMap(
      localVault.casualData,
      remoteVault.casualData,
      (_id, l, r) => mergeCasualSpace(l, r),
      deletedSpaceIds
    ),
  };
}
