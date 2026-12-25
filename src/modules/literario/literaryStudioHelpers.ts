import type {
  ArtModuleId,
  LibrarySubTool,
  LiteraryIdeaTab,
  LiterarySubTool,
  QuickNoteItem,
  TimelineEvent,
  VaultNote,
  WorldBibleEntry,
  WorldBuildingSubTab,
} from '../../core/types/vault';
import type { PrimaryLiteraryModeId } from '../../core/registry/moduleModesRegistry';
import { generateId } from '../../shared/utils/vaultLogic';
import { getBibleCategorySchema } from './modes/worldbuilding/bibleSchemas';

export interface ResolvedLiteraryRoute {
  targetModule: Extract<ArtModuleId, 'literario' | 'biblioteca'>;
  libraryTool?: LibrarySubTool;
  literaryTool: PrimaryLiteraryModeId;
  worldSubTab: WorldBuildingSubTab;
  ideaTab: LiteraryIdeaTab;
}

const WORLD_SUBTAB_SET = new Set<WorldBuildingSubTab>([
  'biblia',
  'personagens',
  'dicionario',
  'mapas',
  'cronologia',
]);

export function resolveLiteraryRoute(
  tool: LiterarySubTool,
  currentWorldSubTab: WorldBuildingSubTab,
  currentIdeaTab: LiteraryIdeaTab
): ResolvedLiteraryRoute {
  if (tool === 'biblioteca') {
    return {
      targetModule: 'biblioteca',
      libraryTool: 'estante',
      literaryTool: 'inicio',
      worldSubTab: currentWorldSubTab,
      ideaTab: currentIdeaTab,
    };
  }
  if (tool === 'worldbuilding') {
    return {
      targetModule: 'literario',
      literaryTool: currentWorldSubTab,
      worldSubTab: currentWorldSubTab,
      ideaTab: currentIdeaTab,
    };
  }
  if (WORLD_SUBTAB_SET.has(tool as WorldBuildingSubTab)) {
    const sub = tool as WorldBuildingSubTab;
    return {
      targetModule: 'literario',
      literaryTool: sub,
      worldSubTab: sub,
      ideaTab: currentIdeaTab,
    };
  }
  if (tool === 'notas_rapidas') {
    return {
      targetModule: 'literario',
      literaryTool: 'ideias',
      worldSubTab: currentWorldSubTab,
      ideaTab: 'notas',
    };
  }
  if (tool === 'mapa_mental') {
    return {
      targetModule: 'literario',
      literaryTool: 'ideias',
      worldSubTab: currentWorldSubTab,
      ideaTab: 'mapa_mental',
    };
  }
  return {
    targetModule: 'literario',
    literaryTool: tool as PrimaryLiteraryModeId,
    worldSubTab: currentWorldSubTab,
    ideaTab: currentIdeaTab,
  };
}

export function countNoteWords(note: VaultNote): number {
  const raw = (note.blocks || [])
    .map((b) => b.content || '')
    .join(' ')
    .replace(/<[^>]+>/g, ' ')
    .trim();
  return raw ? raw.split(/\s+/).length : 0;
}

export function computeManuscriptTotalWords(notes: VaultNote[]): number {
  let total = 0;
  for (const n of notes) {
    if (n.type === 'personagem' || n.noteStyle === 'livre') continue;
    total += countNoteWords(n);
  }
  return total;
}

export interface DailyWritingProgress {
  wordsToday: number;
  dailyGoal: number;
  percent: number;
  remaining: number;
  reached: boolean;
}

export function computeDailyWritingProgress(
  totalWords: number,
  dayBaselineWords: number,
  dailyGoal: number
): DailyWritingProgress {
  const safeGoal = Math.max(50, Math.round(Number.isFinite(dailyGoal) ? dailyGoal : 1000));
  const wordsToday = Math.max(0, totalWords - dayBaselineWords);
  const percent = Math.min(100, Math.round((wordsToday / safeGoal) * 100));
  const remaining = Math.max(0, safeGoal - wordsToday);
  return {
    wordsToday,
    dailyGoal: safeGoal,
    percent,
    remaining,
    reached: wordsToday >= safeGoal,
  };
}

export type CodexItemKind = 'bible' | 'character' | 'event' | 'quicknote';

export interface CodexEntryItem {
  id: string;
  kind: CodexItemKind;
  title: string;
  badge: string;
  summary: string;
  searchHaystack: string;
  wikiLinkLabel?: string;
}

export function buildCodexItems(input: {
  bibleEntries: WorldBibleEntry[];
  notes: VaultNote[];
  events: TimelineEvent[];
  quickNotes: QuickNoteItem[];
}): CodexEntryItem[] {
  const items: CodexEntryItem[] = [];

  for (const entry of input.bibleEntries) {
    const schema = getBibleCategorySchema(entry.category);
    items.push({
      id: entry.id,
      kind: 'bible',
      title: entry.title || 'Sem título',
      badge: schema.shortLabel,
      summary: entry.summary || entry.subtitle || entry.lore.slice(0, 120),
      searchHaystack: `${entry.title} ${entry.subtitle || ''} ${entry.summary} ${entry.lore} ${entry.tags.join(' ')}`.toLowerCase(),
      wikiLinkLabel: entry.title,
    });
  }

  for (const note of input.notes) {
    if (note.type !== 'personagem') continue;
    const role = note.properties.papel || note.characterProfile?.archetype || 'Personagem';
    items.push({
      id: note.id,
      kind: 'character',
      title: note.title || 'Sem nome',
      badge: role,
      summary: note.summary || note.characterProfile?.personality || '',
      searchHaystack: `${note.title} ${(note.aliases || []).join(' ')} ${role} ${note.summary} ${note.characterProfile?.origin || ''}`.toLowerCase(),
      wikiLinkLabel: note.title,
    });
  }

  for (const ev of input.events) {
    items.push({
      id: ev.id,
      kind: 'event',
      title: ev.title || 'Evento',
      badge: ev.dateLabel || String(ev.year),
      summary: ev.description || '',
      searchHaystack: `${ev.title} ${ev.dateLabel} ${ev.description}`.toLowerCase(),
      wikiLinkLabel: ev.title,
    });
  }

  for (const qn of input.quickNotes) {
    const firstLine = (qn.text || '').split('\n')[0]?.trim() || 'Nota rápida';
    items.push({
      id: qn.id,
      kind: 'quicknote',
      title: firstLine.slice(0, 64),
      badge: 'Ideia',
      summary: qn.text,
      searchHaystack: (qn.text || '').toLowerCase(),
    });
  }

  return items;
}

export function filterCodexItems(
  items: CodexEntryItem[],
  query: string,
  kind: CodexItemKind | 'all'
): CodexEntryItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (kind !== 'all' && item.kind !== kind) return false;
    if (q && !item.searchHaystack.includes(q)) return false;
    return true;
  });
}

export interface CharacterMatrixRow {
  id: string;
  name: string;
  role: string;
  status: string;
  origin: string;
  relations: number;
  importance: number;
  note: VaultNote;
}

export type CharacterMatrixSortField = 'name' | 'role' | 'status' | 'origin' | 'relations' | 'importance';

export function buildCharacterMatrixRows(characters: VaultNote[]): CharacterMatrixRow[] {
  return characters.map((ch) => ({
    id: ch.id,
    name: ch.title || 'Sem nome',
    role: ch.properties.papel || ch.characterProfile?.archetype || ch.characterProfile?.occupation || '—',
    status: ch.characterProfile?.status || '—',
    origin: ch.characterProfile?.origin || ch.properties.linhagem || '—',
    relations: ch.characterProfile?.relations?.length || 0,
    importance: ch.properties.importancia ?? 3,
    note: ch,
  }));
}

export function sortCharacterMatrixRows(
  rows: CharacterMatrixRow[],
  sortBy: CharacterMatrixSortField,
  dir: 'asc' | 'desc'
): CharacterMatrixRow[] {
  const factor = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sortBy === 'relations' || sortBy === 'importance') {
      const diff = a[sortBy] - b[sortBy];
      return diff !== 0 ? diff * factor : a.name.localeCompare(b.name, 'pt-BR');
    }
    return a[sortBy].localeCompare(b[sortBy], 'pt-BR') * factor;
  });
}

export const IPA_DIACRITICS_BAR: ReadonlyArray<{ char: string; label: string }> = [
  { char: 'á', label: 'a agudo' },
  { char: 'é', label: 'e agudo' },
  { char: 'í', label: 'i agudo' },
  { char: 'ó', label: 'o agudo' },
  { char: 'ú', label: 'u agudo' },
  { char: 'â', label: 'a circunflexo' },
  { char: 'ê', label: 'e circunflexo' },
  { char: 'ô', label: 'o circunflexo' },
  { char: 'ã', label: 'a til' },
  { char: 'õ', label: 'o til' },
  { char: 'æ', label: 'ligadura ae' },
  { char: 'ø', label: 'o cortado' },
  { char: 'ð', label: 'eth' },
  { char: 'þ', label: 'thorn' },
  { char: 'ʃ', label: 'esh (sh)' },
  { char: 'ʒ', label: 'ezh (zh)' },
  { char: 'θ', label: 'theta (th)' },
  { char: 'ŋ', label: 'eng (ng)' },
  { char: 'ʔ', label: 'oclusiva glotal' },
  { char: 'ˈ', label: 'acento tônico' },
  { char: 'ː', label: 'vogal longa' },
];

export function insertIpaCharAtSelection(
  currentValue: string,
  selectionStart: number | null,
  selectionEnd: number | null,
  char: string
): { nextValue: string; nextCaret: number } {
  const start = selectionStart ?? currentValue.length;
  const end = selectionEnd ?? start;
  const clampedStart = Math.max(0, Math.min(currentValue.length, start));
  const clampedEnd = Math.max(clampedStart, Math.min(currentValue.length, end));
  const nextValue =
    currentValue.slice(0, clampedStart) + char + currentValue.slice(clampedEnd);
  return {
    nextValue,
    nextCaret: clampedStart + char.length,
  };
}

export function buildBibleEntryFromQuickNote(
  qn: QuickNoteItem,
  universeId: string
): WorldBibleEntry {
  const now = new Date().toISOString();
  const lines = qn.text
    .trim()
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const firstLine = (lines[0] || '').replace(/^#+\s*/, '').trim();
  const title =
    firstLine.length > 0 && firstLine.length <= 64
      ? firstLine
      : firstLine.slice(0, 56) || 'Novo verbete';
  const rest = lines.length > 1 ? lines.slice(1).join('\n') : qn.text.trim();

  return {
    id: generateId('wb'),
    universeId,
    category: 'cosmologia',
    title,
    subtitle: 'Promovido de Ideias',
    summary: rest.slice(0, 180),
    lore: qn.text.trim(),
    tags: ['ideia'],
    fields: [],
    linkedEntryIds: [],
    linkedNoteIds: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function buildCharacterFromQuickNote(
  qn: QuickNoteItem,
  universeId: string,
  universeName: string
): VaultNote {
  const now = new Date().toISOString();
  const lines = qn.text
    .trim()
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const firstLine = (lines[0] || '').replace(/^#+\s*/, '').trim();
  const title =
    firstLine.length > 0 && firstLine.length <= 56
      ? firstLine
      : firstLine.slice(0, 48) || 'Novo Personagem';
  const summary = lines.length > 1 ? lines.slice(1).join(' ').slice(0, 260) : qn.text.trim().slice(0, 260);

  return {
    id: generateId('note'),
    universeId,
    title,
    aliases: [],
    type: 'personagem',
    supertags: [],
    summary,
    editorMode: 'documento',
    blocks: [{ id: generateId('b'), type: 'paragraph', content: qn.text.trim(), indent: 0 }],
    properties: {
      status: 'rascunho',
      mundoNome: universeName,
      importancia: 3,
      custom: {},
    },
    characterProfile: {
      personality: summary,
    },
    snapshots: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function shouldCloseOnEscape(
  open: boolean,
  key: string,
  defaultPrevented = false
): boolean {
  return open && !defaultPrevented && key === 'Escape';
}
