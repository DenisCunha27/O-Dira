import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { ConlangDictionary, NoteBlock, VaultNote, WorldMap } from '../../core/types/vault';
import {
  BOARD_CREATE_OPTION_VALUE,
  blocksToEditorHtml,
  buildMapBreadcrumbs,
  combineAffixesToWord,
  compileChaptersToDocxBlob,
  compileChaptersToMarkdown,
  compileChaptersToPdfBlob,
  computeTravelTimes,
  exportConlangToCsv,
  exportConlangToMarkdownTable,
  isCreateBoardOption,
  lookupDictionaryEntry,
  normalizeLiteraryNavigation,
  organizeBibleEntries,
  paginateBlocksForPreview,
  paginateDictionaryEntries,
  parseCsvToConlangEntries,
  parseMarkdownTableToConlangEntries,
  sanitizeInlineHtml,
} from './literaryLogic';

const sampleBlocks: NoteBlock[] = [
  { id: 'b1', type: 'h1', content: 'A Chegada em Valen', indent: 0 },
  { id: 'b2', type: 'paragraph', content: 'A **aurora** rompeu sobre [[Cidadela de Prata]].', indent: 0 },
  { id: 'b3', type: 'bullet', content: 'Mapa náutico', indent: 0 },
  { id: 'b4', type: 'bullet', content: 'Diário de bordo', indent: 0 },
  { id: 'b5', type: 'quote', content: 'Nada permanece oculto sob duas luas.', indent: 0 },
];

test('blocksToEditorHtml generates continuous semantic markup preserving wiki-links and lists', () => {
  const html = blocksToEditorHtml(sampleBlocks);
  assert.ok(html.includes('<h1 data-block-id="b1" data-block-type="h1">A Chegada em Valen</h1>'));
  assert.ok(html.includes('<strong>aurora</strong>'));
  assert.ok(html.includes('[[Cidadela de Prata]]'));
  assert.ok(html.includes('<ul class="wc-list-bullet">'));
  assert.ok(html.includes('<blockquote data-block-id="b5" data-block-type="quote">'));
});

test('compileChaptersToMarkdown preserves wiki-links, TOC, and YAML frontmatter', () => {
  const ch1: VaultNote = {
    id: 'n1',
    universeId: 'u1',
    title: 'Prólogo',
    aliases: [],
    type: 'historia',
    supertags: [],
    summary: 'Introdução ao reino',
    editorMode: 'documento',
    blocks: sampleBlocks,
    properties: { status: 'rascunho', custom: {} },
    snapshots: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const ch2: VaultNote = { ...ch1, id: 'n2', title: 'Capítulo I', summary: '' };

  const md = compileChaptersToMarkdown({
    bookTitle: 'Crônicas do Éter',
    author: 'E. Silva',
    includeToc: true,
    chapters: [ch1, ch2],
  });

  assert.ok(md.includes('title: "Crônicas do Éter"'));
  assert.ok(md.includes('author: "E. Silva"'));
  assert.ok(md.includes('1. [[Prólogo]]'));
  assert.ok(md.includes('2. [[Capítulo I]]'));
  assert.ok(md.includes('[[Cidadela de Prata]]'));
});

test('compileChaptersToPdfBlob and compileChaptersToDocxBlob produce valid binary blobs', async () => {
  const ch1: VaultNote = {
    id: 'n1',
    universeId: 'u1',
    title: 'Capítulo Um',
    aliases: [],
    type: 'historia',
    supertags: [],
    summary: '',
    editorMode: 'documento',
    blocks: sampleBlocks,
    properties: { status: 'canonico', custom: {} },
    snapshots: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const pdfResult = await compileChaptersToPdfBlob({
    bookTitle: 'Livro Teste',
    author: 'Autora',
    includeToc: true,
    chapters: [ch1, { ...ch1, id: 'n2', title: 'Capítulo Dois' }],
  });
  assert.equal(pdfResult.blob.type, 'application/pdf');
  assert.ok(pdfResult.pageCount >= 4); // Cover + TOC + 2 chapters

  const docxBlob = await compileChaptersToDocxBlob({
    bookTitle: 'Livro Teste',
    author: 'Autora',
    includeToc: true,
    chapters: [ch1],
  });
  assert.ok(docxBlob.size > 500);
});

test('lookupDictionaryEntry resolves known PT and EN words with synonyms and translation', () => {
  const ptRes = lookupDictionaryEntry('Aurora.');
  assert.equal(ptRes.normalized, 'aurora');
  assert.ok(ptRes.synonyms.includes('alvorada'));
  assert.equal(ptRes.translationDirection, 'PT → EN');
  assert.ok(ptRes.translation.includes('dawn'));

  const enRes = lookupDictionaryEntry('Sanctuary');
  assert.equal(enRes.translationDirection, 'EN → PT');
  assert.ok(enRes.translation.includes('santuário'));
});

test('Conlang affix generator, CSV roundtrip, and Markdown table roundtrip work cleanly', () => {
  const combined = combineAffixesToWord({ prefix: 'ka-', root: 'vel', suffix: '-or' });
  assert.equal(combined.word, 'kavelor');
  assert.equal(combined.etymology, 'ka- + vel + -or');

  const dict: ConlangDictionary = {
    id: 'd1',
    universeId: 'u1',
    name: 'Alto Valiano',
    customColumns: [{ id: 'col_tone', label: 'Tom' }],
    affixes: [],
    entries: [
      {
        id: 'e1',
        word: 'kavelor',
        ipa: '/ka.ve.ˈloɾ/',
        pos: 'Substantivo',
        root: 'ka- + vel + -or',
        translation: 'guardião da aurora',
        example: 'Kavelor aen.',
        notes: 'Uso cerimonial',
        customValues: { col_tone: 'Ascendente' },
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  let seq = 0;
  const csv = exportConlangToCsv(dict);
  const fromCsv = parseCsvToConlangEntries(csv, dict.customColumns, () => `c_${++seq}`);
  assert.equal(fromCsv.length, 1);
  assert.equal(fromCsv[0].word, 'kavelor');
  assert.equal(fromCsv[0].customValues.col_tone, 'Ascendente');

  const md = exportConlangToMarkdownTable(dict);
  const fromMd = parseMarkdownTableToConlangEntries(md, dict.customColumns, () => `m_${++seq}`);
  assert.equal(fromMd.length, 1);
  assert.equal(fromMd[0].ipa, '/ka.ve.ˈloɾ/');
  assert.equal(fromMd[0].customValues.col_tone, 'Ascendente');
});

test('computeTravelTimes and buildMapBreadcrumbs calculate scale times and drill-down chain', () => {
  const travel = computeTravelTimes(90, 'km');
  assert.equal(travel.distanceValue, 90);
  assert.equal(travel.aCavalo, '10h');
  assert.equal(travel.aPe, '20h');
  const longTravel = computeTravelTimes(216, 'km');
  assert.equal(longTravel.aPe, '2 dias');

  const maps: WorldMap[] = [
    {
      id: 'm_world',
      universeId: 'u1',
      name: 'Continente Norte',
      subtitle: '',
      preset: 'continent',
      scaleUnit: 'km',
      scaleFactor: 100,
      pins: [],
      routes: [],
      createdAt: '',
    },
    {
      id: 'm_city',
      universeId: 'u1',
      parentMapId: 'm_world',
      name: 'Porto Real',
      subtitle: '',
      preset: 'citadel',
      scaleUnit: 'km',
      scaleFactor: 5,
      pins: [],
      routes: [],
      createdAt: '',
    },
  ];
  const crumbs = buildMapBreadcrumbs(maps, 'm_city');
  assert.deepEqual(crumbs.map((m) => m.id), ['m_world', 'm_city']);
});

test('sanitizeInlineHtml preserves safe inline color/highlight formatting and strips dangerous payloads', () => {
  const colored = sanitizeInlineHtml('<span style="color:#3B82F6; background-color: rgb(254, 240, 138)">Texto</span>');
  assert.ok(colored.includes('color:#3B82F6'));
  assert.ok(colored.includes('background-color:rgb(254, 240, 138)'));

  const legacyFont = sanitizeInlineHtml('<font color="#EF4444">Alerta</font>');
  assert.equal(legacyFont, '<span style="color:#EF4444">Alerta</span>');

  const malicious = sanitizeInlineHtml(
    '<script>alert(1)</script><span onclick="hack()" style="color:#10B981; background:url(javascript:alert(1))">Seguro</span>'
  );
  assert.ok(!malicious.includes('<script'));
  assert.ok(!malicious.includes('onclick'));
  assert.ok(!malicious.includes('javascript:'));
  assert.ok(malicious.includes('color:#10B981'));
});

test('page_break blocks serialize, paginate, and compile across Markdown, DOCX, and PDF', async () => {
  const blocksWithBreak: NoteBlock[] = [
    { id: 'p1', type: 'paragraph', content: 'Primeira página', indent: 0 },
    { id: 'pb1', type: 'page_break', content: '', indent: 0 },
    { id: 'p2', type: 'paragraph', content: 'Segunda página', indent: 0 },
  ];

  const html = blocksToEditorHtml(blocksWithBreak);
  assert.ok(html.includes('data-block-type="page_break"'));
  assert.ok(html.includes('data-action="remove-page-break"'));

  const pages = paginateBlocksForPreview(blocksWithBreak, 40);
  assert.equal(pages.length, 2);
  assert.equal(pages[0][0].content, 'Primeira página');
  assert.equal(pages[1][0].content, 'Segunda página');

  const ch: VaultNote = {
    id: 'n_pb',
    universeId: 'u1',
    title: 'Capítulo Quebrado',
    aliases: [],
    type: 'historia',
    supertags: [],
    summary: '',
    editorMode: 'documento',
    blocks: blocksWithBreak,
    properties: { status: 'rascunho', custom: {} },
    snapshots: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const md = compileChaptersToMarkdown({ bookTitle: 'Livro', author: 'Autor', includeToc: false, chapters: [ch] });
  assert.ok(md.includes('<!-- page-break -->'));

  const pdfRes = await compileChaptersToPdfBlob({ bookTitle: 'Livro', author: 'Autor', includeToc: false, chapters: [ch] });
  assert.ok(pdfRes.pageCount >= 3); // Cover + 2 pages inside chapter

  const docx = await compileChaptersToDocxBlob({ bookTitle: 'Livro', author: 'Autor', includeToc: false, chapters: [ch] });
  assert.ok(docx.size > 400);
});

test('BOARD_CREATE_OPTION_VALUE and normalizeLiteraryNavigation handle board select sentinel and first-class literary modes', () => {
  assert.equal(isCreateBoardOption(BOARD_CREATE_OPTION_VALUE), true);
  assert.equal(isCreateBoardOption('board_1'), false);

  const fromChar = normalizeLiteraryNavigation('personagens', 'biblia');
  assert.equal(fromChar.tool, 'personagens');
  assert.equal(fromChar.worldSubTab, 'personagens');

  const fromWorld = normalizeLiteraryNavigation('worldbuilding', 'mapas');
  assert.equal(fromWorld.tool, 'mapas');
  assert.equal(fromWorld.worldSubTab, 'mapas');

  const fromLibrary = normalizeLiteraryNavigation('biblioteca', 'biblia');
  assert.equal(fromLibrary.tool, 'inicio');
  assert.equal(fromLibrary.redirectModule, 'biblioteca');

  const fromQuickNotes = normalizeLiteraryNavigation('notas_rapidas', 'biblia');
  assert.equal(fromQuickNotes.tool, 'ideias');
  assert.equal(fromQuickNotes.ideaTab, 'notas');
});

test('organizeBibleEntries sorts alphabetically and groups by type or folder', () => {
  const entries = [
    { id: 'e1', title: 'Zéfiro', category: 'magia', folder: 'Arcana' },
    { id: 'e2', title: 'Alvorada', category: 'local', folder: undefined },
    { id: 'e3', title: 'Bastilha', category: 'local', folder: 'Cidades' },
  ];
  const categoryLabels: Record<string, string> = { local: 'Locais', magia: 'Magia' };

  const alpha = organizeBibleEntries(entries, 'alfabetica', categoryLabels);
  assert.equal(alpha.length, 1);
  assert.deepEqual(alpha[0].items.map((e) => e.title), ['Alvorada', 'Bastilha', 'Zéfiro']);

  const byType = organizeBibleEntries(entries, 'tipo', categoryLabels);
  assert.deepEqual(byType.map((g) => g.label), ['Locais', 'Magia']);
  assert.deepEqual(byType[0].items.map((e) => e.title), ['Alvorada', 'Bastilha']);

  const byFolder = organizeBibleEntries(entries, 'pasta', categoryLabels);
  assert.deepEqual(byFolder.map((g) => g.label), ['Arcana', 'Cidades', 'Sem pasta']);
  assert.deepEqual(byFolder[2].items.map((e) => e.title), ['Alvorada']);
});

test('paginateDictionaryEntries slices entries cleanly and clamps out-of-bounds pages', () => {
  const items = Array.from({ length: 13 }, (_, idx) => ({ id: `w_${idx + 1}` }));

  const first = paginateDictionaryEntries(items, 1, 6);
  assert.equal(first.totalPages, 3);
  assert.equal(first.page, 1);
  assert.equal(first.startIndex, 0);
  assert.equal(first.endIndex, 6);
  assert.equal(first.items.length, 6);

  const last = paginateDictionaryEntries(items, 99, 6);
  assert.equal(last.page, 3);
  assert.equal(last.startIndex, 12);
  assert.equal(last.endIndex, 13);
  assert.deepEqual(last.items.map((i) => i.id), ['w_13']);

  const empty = paginateDictionaryEntries([], 4, 6);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.page, 1);
  assert.equal(empty.items.length, 0);
});


