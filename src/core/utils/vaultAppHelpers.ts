import type {
  ConlangDictionary,
  Universe,
  VaultDatabase,
  VaultNote,
  WorldBibleEntry,
} from '../types/vault';
import { computeVaultHash } from '../../services/driveService';
import { normalizeLoadedVault } from '../../services/storageService';
import { mergeVaultDeterministic } from '../../shared/utils/vaultMerge';
import { generateId } from '../../shared/utils/vaultLogic';
import { normalizeCalendarData } from '../../shared/utils/calendarLogic';
import { normalizeLibraryData, normalizeStudioData } from '../../shared/utils/craftLogic';
import {
  normalizeGalleryData,
  normalizeMusicData,
  normalizeVisualData,
} from '../../shared/utils/workspaceExtrasLogic';

/**
 * Merges an incoming BroadcastChannel('vault_saved') snapshot against the current
 * in-memory vault so active typing in this tab is NEVER blindly rolled back.
 */
export function mergeBroadcastVaultUpdate(
  currentVault: VaultDatabase,
  reloadedVault: VaultDatabase
): VaultDatabase {
  return normalizeLoadedVault(mergeVaultDeterministic(currentVault, reloadedVault));
}

/**
 * Guard for clearing `firebasePending` / `pendingDriveSync` after an async Drive upload:
 * only clears pending state if no new local edits occurred while the upload was in flight.
 */
export function shouldClearPendingDriveSync(
  uploadedHash: string,
  currentVault: VaultDatabase
): boolean {
  return computeVaultHash(currentVault) === uploadedHash;
}

/**
 * Functional patch for a WorldBibleEntry inside `setVault(prev => ...)`
 * preventing stale-closure full-object overwrites.
 */
export function patchWorldBibleEntryInVault(
  prev: VaultDatabase,
  id: string,
  updater: (current: WorldBibleEntry) => WorldBibleEntry
): VaultDatabase {
  const list = prev.worldBibleEntries || [];
  let changed = false;
  const nextList = list.map((entry) => {
    if (entry.id !== id) return entry;
    changed = true;
    return updater(entry);
  });
  if (!changed) return prev;
  return {
    ...prev,
    worldBibleEntries: nextList,
  };
}

/**
 * Functional patch for a ConlangDictionary inside `setVault(prev => ...)`.
 */
export function patchConlangDictInVault(
  prev: VaultDatabase,
  id: string,
  updater: (current: ConlangDictionary) => ConlangDictionary
): VaultDatabase {
  const list = prev.conlangDictionaries || [];
  let changed = false;
  const nextList = list.map((dict) => {
    if (dict.id !== id) return dict;
    changed = true;
    return updater(dict);
  });
  if (!changed) return prev;
  return {
    ...prev,
    conlangDictionaries: nextList,
  };
}

/**
 * Functional patch for a VaultNote inside `setVault(prev => ...)`.
 */
export function patchNoteInVault(
  prev: VaultDatabase,
  id: string,
  updater: (current: VaultNote) => VaultNote
): VaultDatabase {
  let changed = false;
  const nextNotes = prev.notes.map((note) => {
    if (note.id !== id) return note;
    changed = true;
    return updater(note);
  });
  if (!changed) return prev;
  return {
    ...prev,
    notes: nextNotes,
  };
}

/**
 * Duplicates a Universe (space) along with all scoped collections while building
 * a complete old->new ID table and remapping internal foreign keys so folders,
 * avatars, character relations, wiki/bible links, map pins, and events stay intact.
 */
export function duplicateUniverseWithRemappedIds(
  prev: VaultDatabase,
  sourceUniverseId: string,
  newUniverseId: string,
  now: string
): VaultDatabase {
  const src = prev.universes.find((u) => u.id === sourceUniverseId);
  if (!src) return prev;

  const copy: Universe = {
    ...structuredClone(src),
    id: newUniverseId,
    name: `${src.name} (Cópia)`,
    createdAt: now,
    updatedAt: now,
  };

  const idMap = new Map<string, string>();
  const remap = (oldId?: string | null): string | undefined => {
    if (!oldId) return undefined;
    return idMap.get(oldId) ?? oldId;
  };
  const remapNullable = (oldId?: string | null): string | null => {
    if (!oldId) return null;
    return idMap.get(oldId) ?? oldId;
  };
  const remapArray = (ids?: string[]): string[] | undefined =>
    ids ? ids.map((itemId) => idMap.get(itemId) ?? itemId) : undefined;

  const cloneWithIds = <T extends { id: string; universeId?: string }>(
    list: T[] | undefined,
    prefix: string
  ): T[] =>
    (list || [])
      .filter((item) => item.universeId === sourceUniverseId)
      .map((item) => {
        const nextId = generateId(prefix);
        idMap.set(item.id, nextId);
        return {
          ...structuredClone(item),
          id: nextId,
          universeId: newUniverseId,
        };
      });

  // Pass 1: allocate all cloned entities and register oldId -> newId mappings
  const clonedFolders = cloneWithIds(prev.folders, 'fld');
  const clonedAvatars = cloneWithIds(prev.characterAvatars, 'av');
  const clonedNotes = cloneWithIds(prev.notes, 'note');
  const clonedLocations = cloneWithIds(prev.locations, 'loc');
  const clonedBibleEntries = cloneWithIds(prev.worldBibleEntries, 'wb');
  const clonedDicts = cloneWithIds(prev.conlangDictionaries, 'dict');
  const clonedEvents = cloneWithIds(prev.timelineEvents, 'ev');
  const clonedMaps = cloneWithIds(prev.maps, 'map');
  const clonedTrees = cloneWithIds(prev.genealogyTrees, 'tree');
  const clonedWhiteboards = cloneWithIds(prev.whiteboards, 'board');
  const clonedTasks = cloneWithIds(prev.standaloneTasks, 'tsk');
  const clonedInbox = cloneWithIds(prev.inboxItems, 'inb');
  const clonedQuickNotes = cloneWithIds(prev.quickNotes, 'qn');
  const clonedCrossLinks = cloneWithIds(prev.crossLinks, 'xlink');

  // Pass 2: remap all internal foreign keys to the newly allocated IDs
  const remappedFolders = clonedFolders.map((f) => ({
    ...f,
    parentId: remapNullable(f.parentId),
  }));

  const remappedAvatars = clonedAvatars.map((av) => ({
    ...av,
    linkedNoteId: av.linkedNoteId ? remap(av.linkedNoteId) : undefined,
  }));

  const remappedNotes = clonedNotes.map((n) => ({
    ...n,
    folderId: n.folderId ? remap(n.folderId) : undefined,
    avatarId: n.avatarId ? remap(n.avatarId) : undefined,
    characterProfile: n.characterProfile
      ? {
          ...n.characterProfile,
          zodiacBibleEntryId: n.characterProfile.zodiacBibleEntryId
            ? remap(n.characterProfile.zodiacBibleEntryId)
            : undefined,
          relations: n.characterProfile.relations?.map((rel) => ({
            ...rel,
            targetNoteId: rel.targetNoteId ? idMap.get(rel.targetNoteId) ?? rel.targetNoteId : '',
          })),
        }
      : undefined,
  }));

  const remappedLocations = clonedLocations.map((loc) => ({
    ...loc,
    parentLocationId: remapNullable(loc.parentLocationId),
    linkedMapId: loc.linkedMapId ? remap(loc.linkedMapId) : undefined,
    linkedNoteIds: remapArray(loc.linkedNoteIds) || [],
  }));

  const remappedBibleEntries = clonedBibleEntries.map((entry) => ({
    ...entry,
    linkedEntryIds: remapArray(entry.linkedEntryIds),
    linkedNoteIds: remapArray(entry.linkedNoteIds),
    locationMeta: entry.locationMeta
      ? {
          ...entry.locationMeta,
          parentLocationId:
            entry.locationMeta.parentLocationId !== undefined
              ? remapNullable(entry.locationMeta.parentLocationId)
              : undefined,
          linkedMapId: entry.locationMeta.linkedMapId
            ? remap(entry.locationMeta.linkedMapId)
            : undefined,
        }
      : undefined,
  }));

  const remappedEvents = clonedEvents.map((ev) => ({
    ...ev,
    linkedNoteIds: remapArray(ev.linkedNoteIds) || [],
  }));

  const remappedMaps = clonedMaps.map((m) => ({
    ...m,
    parentMapId: remapNullable(m.parentMapId),
    pins: (m.pins || []).map((pin) => ({
      ...pin,
      linkedNoteId: pin.linkedNoteId ? remap(pin.linkedNoteId) : undefined,
      linkedBibleEntryId: pin.linkedBibleEntryId ? remap(pin.linkedBibleEntryId) : undefined,
      linkedLocationId: pin.linkedLocationId ? remap(pin.linkedLocationId) : undefined,
      childMapId: pin.childMapId ? remap(pin.childMapId) : undefined,
    })),
  }));

  const remappedCrossLinks = clonedCrossLinks.map((cl) => ({
    ...cl,
    fromId: idMap.get(cl.fromId) ?? cl.fromId,
    toId: idMap.get(cl.toId) ?? cl.toId,
  }));

  return {
    ...prev,
    activeUniverseId: newUniverseId,
    universes: [...prev.universes, copy],
    folders: [...(prev.folders || []), ...remappedFolders],
    characterAvatars: [...(prev.characterAvatars || []), ...remappedAvatars],
    notes: [...prev.notes, ...remappedNotes],
    locations: [...(prev.locations || []), ...remappedLocations],
    worldBibleEntries: [...(prev.worldBibleEntries || []), ...remappedBibleEntries],
    conlangDictionaries: [...(prev.conlangDictionaries || []), ...clonedDicts],
    timelineEvents: [...prev.timelineEvents, ...remappedEvents],
    maps: [...prev.maps, ...remappedMaps],
    genealogyTrees: [...prev.genealogyTrees, ...clonedTrees],
    whiteboards: [...prev.whiteboards, ...clonedWhiteboards],
    standaloneTasks: [...prev.standaloneTasks, ...clonedTasks],
    inboxItems: [...prev.inboxItems, ...clonedInbox],
    quickNotes: [...(prev.quickNotes || []), ...clonedQuickNotes],
    crossLinks: [...(prev.crossLinks || []), ...remappedCrossLinks],
    visualData: {
      ...(prev.visualData || {}),
      [newUniverseId]: structuredClone(normalizeVisualData(prev.visualData?.[sourceUniverseId])),
    },
    musicData: {
      ...(prev.musicData || {}),
      [newUniverseId]: structuredClone(normalizeMusicData(prev.musicData?.[sourceUniverseId])),
    },
    calendarData: {
      ...(prev.calendarData || {}),
      [newUniverseId]: structuredClone(normalizeCalendarData(prev.calendarData?.[sourceUniverseId])),
    },
    libraryData: {
      ...(prev.libraryData || {}),
      [newUniverseId]: structuredClone(normalizeLibraryData(prev.libraryData?.[sourceUniverseId])),
    },
    studioData: {
      ...(prev.studioData || {}),
      [newUniverseId]: structuredClone(normalizeStudioData(prev.studioData?.[sourceUniverseId])),
    },
    galleryData: {
      ...(prev.galleryData || {}),
      [newUniverseId]: structuredClone(normalizeGalleryData(prev.galleryData?.[sourceUniverseId])),
    },
  };
}
