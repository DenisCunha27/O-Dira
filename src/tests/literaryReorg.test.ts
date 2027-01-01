import { describe, expect, it } from 'vitest';
import { ART_MODULES, getArtModuleMeta } from '../core/registry/workspaceFormats';
import { LIBRARY_MODES, LITERARY_MODES } from '../core/registry/moduleModesRegistry';
import {
  buildBibleEntryFromQuickNote,
  buildCharacterFromQuickNote,
  buildCharacterMatrixRows,
  buildCodexItems,
  computeDailyWritingProgress,
  computeManuscriptTotalWords,
  filterCodexItems,
  insertIpaCharAtSelection,
  resolveLiteraryRoute,
  shouldCloseOnEscape,
  sortCharacterMatrixRows,
} from '../modules/literario/literaryStudioHelpers';
import type { QuickNoteItem, TimelineEvent, VaultNote, WorldBibleEntry } from '../core/types/vault';

function makeNote(overrides: Partial<VaultNote> = {}): VaultNote {
  return {
    id: 'note_1',
    universeId: 'u_1',
    title: 'Capítulo 1',
    aliases: [],
    type: 'nota',
    supertags: [],
    summary: 'Resumo',
    editorMode: 'documento',
    blocks: [{ id: 'b1', type: 'paragraph', content: 'Era uma vez um reino antigo.', indent: 0 }],
    properties: { status: 'rascunho', mundoNome: 'Eldoria', importancia: 3, custom: {} },
    snapshots: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Core Registry Contracts (Biblioteca + 8 Literary Modes)', () => {
  it('registers biblioteca as a first-class ArtModule right after literario', () => {
    const ids = ART_MODULES.map((m) => m.id);
    expect(ids).toEqual(['base', 'visual', 'literario', 'biblioteca', 'musico', 'pontual', 'quime']);
    expect(getArtModuleMeta('biblioteca').accentColor).toBe('#818CF8');
  });

  it('registers LIBRARY_MODES (inicio, estante, anotacoes, editor_pdf) and 8 first-class LITERARY_MODES', () => {
    expect(LIBRARY_MODES.map((m) => m.id)).toEqual(['inicio', 'estante', 'anotacoes', 'editor_pdf']);
    expect(LITERARY_MODES.map((m) => m.id)).toEqual([
      'inicio',
      'documentos',
      'biblia',
      'personagens',
      'cronologia',
      'mapas',
      'dicionario',
      'ideias',
    ]);
  });
});

describe('Literary Routing Compatibility (Legacy & Promoted Modes)', () => {
  it('redirects legacy biblioteca tool to biblioteca module / estante', () => {
    const r = resolveLiteraryRoute('biblioteca', 'biblia', 'notas');
    expect(r.targetModule).toBe('biblioteca');
    expect(r.libraryTool).toBe('estante');
  });

  it('maps legacy worldbuilding to current worldSubTab and keeps worldSubTab synced', () => {
    const r1 = resolveLiteraryRoute('worldbuilding', 'mapas', 'notas');
    expect(r1.targetModule).toBe('literario');
    expect(r1.literaryTool).toBe('mapas');
    expect(r1.worldSubTab).toBe('mapas');

    const r2 = resolveLiteraryRoute('cronologia', 'biblia', 'notas');
    expect(r2.literaryTool).toBe('cronologia');
    expect(r2.worldSubTab).toBe('cronologia');
  });

  it('maps notas_rapidas and mapa_mental to ideias with corresponding ideaTab', () => {
    const r1 = resolveLiteraryRoute('notas_rapidas', 'biblia', 'mapa_mental');
    expect(r1.literaryTool).toBe('ideias');
    expect(r1.ideaTab).toBe('notas');

    const r2 = resolveLiteraryRoute('mapa_mental', 'biblia', 'notas');
    expect(r2.literaryTool).toBe('ideias');
    expect(r2.ideaTab).toBe('mapa_mental');
  });
});

describe('Writing Goal & Manuscript Word Count', () => {
  it('counts words only across prose manuscript notes (excludes characters)', () => {
    const notes = [
      makeNote({ id: 'n1', blocks: [{ id: 'b1', type: 'paragraph', content: 'Um dois três quatro', indent: 0 }] }),
      makeNote({ id: 'n2', blocks: [{ id: 'b2', type: 'paragraph', content: 'Cinco seis', indent: 0 }] }),
      makeNote({
        id: 'c1',
        type: 'personagem',
        blocks: [{ id: 'b3', type: 'paragraph', content: 'Não deve contar', indent: 0 }],
      }),
    ];
    expect(computeManuscriptTotalWords(notes)).toBe(6);
  });

  it('computes daily goal progress cleanly with clamping', () => {
    expect(computeDailyWritingProgress(1450, 1000, 1000)).toEqual({
      wordsToday: 450,
      dailyGoal: 1000,
      percent: 45,
      remaining: 550,
      reached: false,
    });
    expect(computeDailyWritingProgress(2500, 1000, 1000)).toEqual({
      wordsToday: 1500,
      dailyGoal: 1000,
      percent: 100,
      remaining: 0,
      reached: true,
    });
  });
});

describe('Codex Split-Drawer Index & Filter', () => {
  it('indexes and filters bible entries, characters, events, and quick notes', () => {
    const bible: WorldBibleEntry[] = [
      {
        id: 'wb1',
        universeId: 'u_1',
        category: 'local',
        title: 'Valfenda',
        summary: 'Cidade nas montanhas',
        lore: '',
        tags: ['elfos'],
        fields: [],
        createdAt: '',
        updatedAt: '',
      },
    ];
    const notes: VaultNote[] = [
      makeNote({
        id: 'ch1',
        type: 'personagem',
        title: 'Lyra',
        summary: 'Guardiã do portal',
      }),
    ];
    const events: TimelineEvent[] = [
      {
        id: 'ev1',
        universeId: 'u_1',
        title: 'Queda de Valfenda',
        year: 412,
        dateLabel: '412 DC',
        eraId: '',
        track: 'Geral',
        category: 'guerra',
        importance: 5,
        description: 'Batalha final',
        linkedNoteIds: [],
      },
    ];
    const quickNotes: QuickNoteItem[] = [
      { id: 'qn1', text: 'Ideia sobre o portal de Lyra', createdAt: '', updatedAt: '' },
    ];

    const all = buildCodexItems({ bibleEntries: bible, notes, events, quickNotes });
    expect(all).toHaveLength(4);
    expect(filterCodexItems(all, 'valfenda', 'all').map((i) => i.id)).toEqual(['wb1', 'ev1']);
    expect(filterCodexItems(all, '', 'character').map((i) => i.id)).toEqual(['ch1']);
  });
});

describe('Character Matrix Sorting & IPA Insertion & Idea Promotion', () => {
  it('builds and sorts character matrix rows by name, importance, and relationCount', () => {
    const chars = [
      makeNote({
        id: 'c1',
        type: 'personagem',
        title: 'Zara',
        properties: { status: 'canonico', mundoNome: 'X', importancia: 2, papel: 'Vilã', custom: {} },
        characterProfile: { status: 'Ativa', origin: 'Norte', relations: [{ id: 'r1', targetNoteId: 'c2', targetName: 'A', kind: 'Rival', affinity: -50, notes: '' }] },
      }),
      makeNote({
        id: 'c2',
        type: 'personagem',
        title: 'Aelion',
        properties: { status: 'canonico', mundoNome: 'X', importancia: 5, papel: 'Herói', custom: {} },
        characterProfile: { status: 'Ativa', origin: 'Sul', relations: [] },
      }),
    ];
    const rows = buildCharacterMatrixRows(chars);
    expect(sortCharacterMatrixRows(rows, 'name', 'asc').map((r) => r.id)).toEqual(['c2', 'c1']);
    expect(sortCharacterMatrixRows(rows, 'relations', 'desc').map((r) => r.id)).toEqual(['c1', 'c2']);
    expect(sortCharacterMatrixRows(rows, 'importance', 'desc').map((r) => r.id)).toEqual(['c2', 'c1']);
  });

  it('inserts IPA character at exact selection range', () => {
    const res = insertIpaCharAtSelection('kato', 2, 2, 'ʃ');
    expect(res).toEqual({ nextValue: 'kaʃto', nextCaret: 3 });
    const replaceRes = insertIpaCharAtSelection('kato', 1, 3, 'æ');
    expect(replaceRes).toEqual({ nextValue: 'kæo', nextCaret: 2 });
  });

  it('promotes a quick note to a WorldBibleEntry or Character VaultNote cleanly', () => {
    const qn: QuickNoteItem = {
      id: 'qn_1',
      text: 'Ordem da Lua\nSociedade secreta de astrônomos.',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const bible = buildBibleEntryFromQuickNote(qn, 'u_1');
    expect(bible.title).toBe('Ordem da Lua');
    expect(bible.lore).toContain('Sociedade secreta');
    expect(bible.universeId).toBe('u_1');

    const ch = buildCharacterFromQuickNote(qn, 'u_1', 'Eldoria');
    expect(ch.type).toBe('personagem');
    expect(ch.title).toBe('Ordem da Lua');
    expect(ch.summary).toContain('Sociedade secreta');
  });

  it('closes Literary universe modals on unhandled Escape key when open', () => {
    expect(shouldCloseOnEscape(true, 'Escape')).toBe(true);
    expect(shouldCloseOnEscape(false, 'Escape')).toBe(false);
    expect(shouldCloseOnEscape(true, 'Enter')).toBe(false);
    expect(shouldCloseOnEscape(true, 'Escape', true)).toBe(false);
  });
});
