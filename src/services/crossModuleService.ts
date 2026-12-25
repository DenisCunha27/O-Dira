// Cross-module integration engine connecting Visual, Literário, Músico,
// and Pontual assets, wiki-links, and Obsidian-style backlinks.

import type {
  ArtModuleId,
  CrossModuleLink,
  GalleryMediaItem,
  LibraryBook,
  MusicAlbum,
  SfxAudioItem,
  MusicTrack,
  StudioProject,
  VaultDatabase,
  VaultNote,
  WorldBibleEntry,
  WorldLocation,
} from '../core/types/vault';
import { generateId } from '../shared/utils/vaultLogic';

export interface CrossModuleAssetRef {
  id: string;
  label: string;
  module: ArtModuleId;
  kind: 'note' | 'character' | 'location' | 'bible' | 'gallery' | 'book' | 'music' | 'sfx' | 'film';
  subtitle?: string;
}

export interface BacklinkMatch {
  noteId: string;
  noteTitle: string;
  noteType: VaultNote['type'];
  snippet: string;
  matchKind: 'wikilink' | 'mention' | 'crosslink';
}

export function buildCrossModuleAssetList(params: {
  notes: VaultNote[];
  locations?: WorldLocation[];
  bibleEntries?: WorldBibleEntry[];
  galleryItems?: GalleryMediaItem[];
  books?: LibraryBook[];
  tracks?: MusicTrack[];
  albums?: MusicAlbum[];
  sfxItems?: SfxAudioItem[];
  studioProjects?: StudioProject[];
}): CrossModuleAssetRef[] {
  const list: CrossModuleAssetRef[] = [];

  for (const n of params.notes) {
    list.push({
      id: n.id,
      label: n.title || 'Sem título',
      module: 'literario',
      kind: n.type === 'personagem' ? 'character' : 'note',
      subtitle: n.type === 'personagem' ? 'Personagem' : 'Documento',
    });
  }

  for (const loc of params.locations || []) {
    list.push({
      id: loc.id,
      label: loc.name,
      module: 'literario',
      kind: 'location',
      subtitle: `Local · ${loc.kind || loc.region || 'Região'}`,
    });
  }

  for (const bible of params.bibleEntries || []) {
    list.push({
      id: bible.id,
      label: bible.title,
      module: 'literario',
      kind: 'bible',
      subtitle: `Bíblia · ${bible.category}`,
    });
  }

  for (const item of params.galleryItems || []) {
    list.push({
      id: item.id,
      label: item.name,
      module: 'visual',
      kind: 'gallery',
      subtitle: `Galeria · ${item.categories?.[0] || item.kind}`,
    });
  }

  for (const book of params.books || []) {
    list.push({
      id: book.id,
      label: book.title,
      module: 'biblioteca',
      kind: 'book',
      subtitle: book.author || 'Biblioteca',
    });
  }

  for (const track of params.tracks || []) {
    list.push({
      id: track.id,
      label: track.title,
      module: 'musico',
      kind: 'music',
      subtitle: 'Faixa Musical',
    });
  }

  for (const sfx of params.sfxItems || []) {
    list.push({
      id: sfx.id,
      label: sfx.name,
      module: 'musico',
      kind: 'sfx',
      subtitle: 'SFX',
    });
  }

  for (const proj of params.studioProjects || []) {
    list.push({
      id: proj.id,
      label: proj.name,
      module: 'visual',
      kind: 'film',
      subtitle: `Vídeo (${proj.aspect})`,
    });
  }

  return list;
}

export function resolveWikiLinkSuggestions(
  query: string,
  assets: CrossModuleAssetRef[],
  maxResults = 10
): CrossModuleAssetRef[] {
  const q = query.trim().toLowerCase();
  if (!q) return assets.slice(0, maxResults);
  const startsWith: CrossModuleAssetRef[] = [];
  const contains: CrossModuleAssetRef[] = [];
  for (const asset of assets) {
    const low = asset.label.toLowerCase();
    if (low.startsWith(q)) startsWith.push(asset);
    else if (low.includes(q)) contains.push(asset);
  }
  return [...startsWith, ...contains].slice(0, maxResults);
}

/**
 * Computes incoming Obsidian-style backlinks referencing `targetTitle` (via `[[Title]]`
 * or plain mention) or `targetId` (via `crossLinks`) across all notes in the space.
 */
export function findBacklinksForTarget(
  notes: VaultNote[],
  targetTitle: string,
  targetId?: string,
  crossLinks: CrossModuleLink[] = []
): BacklinkMatch[] {
  const cleanTitle = targetTitle.trim();
  if (!cleanTitle && !targetId) return [];
  const lowerTitle = cleanTitle.toLowerCase();
  const wikiToken = `[[${lowerTitle}]]`;

  const matches: BacklinkMatch[] = [];
  const seenNoteIds = new Set<string>();

  for (const note of notes) {
    if (targetId && note.id === targetId) continue;
    const textParts = (note.blocks || []).map((b) => b.content || '').filter(Boolean);
    const fullText = textParts.join('\n');
    const lowerText = fullText.toLowerCase();

    if (cleanTitle && lowerText.includes(wikiToken)) {
      const idx = lowerText.indexOf(wikiToken);
      const start = Math.max(0, idx - 36);
      const end = Math.min(fullText.length, idx + wikiToken.length + 54);
      matches.push({
        noteId: note.id,
        noteTitle: note.title,
        noteType: note.type,
        snippet: (start > 0 ? '…' : '') + fullText.slice(start, end).trim() + (end < fullText.length ? '…' : ''),
        matchKind: 'wikilink',
      });
      seenNoteIds.add(note.id);
      continue;
    }

    if (cleanTitle.length >= 3 && lowerText.includes(lowerTitle)) {
      const idx = lowerText.indexOf(lowerTitle);
      const start = Math.max(0, idx - 36);
      const end = Math.min(fullText.length, idx + lowerTitle.length + 54);
      matches.push({
        noteId: note.id,
        noteTitle: note.title,
        noteType: note.type,
        snippet: (start > 0 ? '…' : '') + fullText.slice(start, end).trim() + (end < fullText.length ? '…' : ''),
        matchKind: 'mention',
      });
      seenNoteIds.add(note.id);
    }
  }

  if (targetId) {
    for (const link of crossLinks) {
      const linkedId =
        link.toId === targetId
          ? link.fromId
          : link.fromId === targetId
          ? link.toId
          : null;
      if (!linkedId || seenNoteIds.has(linkedId)) continue;
      const note = notes.find((n) => n.id === linkedId);
      if (note) {
        matches.push({
          noteId: note.id,
          noteTitle: note.title,
          noteType: note.type,
          snippet: link.relation || 'Conexão intermodular',
          matchKind: 'crosslink',
        });
        seenNoteIds.add(note.id);
      }
    }
  }

  return matches;
}

export function createCrossLinkRecord(
  source: { module: ArtModuleId; id: string; label: string },
  target: { module: ArtModuleId; id: string; label: string },
  relation = 'Referência'
): CrossModuleLink {
  return {
    id: generateId('xlink'),
    fromModule: source.module,
    fromId: source.id,
    fromLabel: source.label,
    toModule: target.module,
    toId: target.id,
    toLabel: target.label,
    relation,
    createdAt: new Date().toISOString(),
  };
}

export function appendGalleryItemToVault(
  vault: VaultDatabase,
  spaceId: string,
  item: GalleryMediaItem
): VaultDatabase {
  const current = vault.galleryData?.[spaceId];
  return {
    ...vault,
    galleryData: {
      ...(vault.galleryData || {}),
      [spaceId]: {
        folders: current?.folders || [],
        items: [item, ...(current?.items || [])],
        people: current?.people || [],
        relations: current?.relations || [],
      },
    },
  };
}
