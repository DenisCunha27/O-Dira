import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { GenealogyMember, GenealogyRelation, TimelineEvent, VaultNote } from '../../core/types/vault';
import {
  computeBacklinksAndUnlinked,
  computeGenealogyLayout,
  computeRouteDistance,
  evaluateFormula,
  extractWikilinks,
  fuzzySearchNotes,
  linkFirstMentionInText,
  parseMarkdownToNote,
  serializeNoteToMarkdown,
  sortTimelineEvents,
} from './vaultLogic';

function makeNote(partial: Partial<VaultNote> & { id: string; title: string }): VaultNote {
  const now = '2026-12-07T10:00:00.000Z';
  return {
    universeId: 'u1',
    aliases: [],
    type: 'nota',
    supertags: [],
    summary: '',
    editorMode: 'documento',
    blocks: [],
    properties: { status: 'canonico', importancia: 3, custom: {} },
    snapshots: [],
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

test('extractWikilinks parses simple links, aliases, and headings', () => {
  const links = extractWikilinks([
    {
      id: 'b1',
      type: 'paragraph',
      indent: 0,
      content: 'Veja [[Lyra Solis]], [[Cidadela de Solis#Torre Norte|a torre]] e [[Crônica das Marés]].',
    },
  ]);
  assert.equal(links.length, 3);
  assert.equal(links[0].target, 'Lyra Solis');
  assert.equal(links[1].target, 'Cidadela de Solis');
  assert.equal(links[1].heading, 'Torre Norte');
  assert.equal(links[1].alias, 'a torre');
  assert.equal(links[2].target, 'Crônica das Marés');
});

test('computeBacklinksAndUnlinked separates direct links and unlinked alias mentions', () => {
  const lyra = makeNote({
    id: 'n1',
    title: 'Lyra Solis',
    aliases: ['A Navegadora'],
  });
  const linkedNote = makeNote({
    id: 'n2',
    title: 'Diário de Bordo',
    blocks: [{ id: 'b1', type: 'paragraph', indent: 0, content: 'Partimos com [[Lyra Solis]].' }],
  });
  const unlinkedNote = makeNote({
    id: 'n3',
    title: 'Relato do Porto',
    blocks: [
      { id: 'b2', type: 'paragraph', indent: 0, content: 'Todos temiam A Navegadora no cais.' },
    ],
  });
  const unrelatedNote = makeNote({
    id: 'n4',
    title: 'Botânica',
    blocks: [{ id: 'b3', type: 'paragraph', indent: 0, content: 'Apenas musgos e líquens.' }],
  });

  const { backlinks, unlinkedMentions } = computeBacklinksAndUnlinked(lyra, [
    lyra,
    linkedNote,
    unlinkedNote,
    unrelatedNote,
  ]);
  assert.equal(backlinks.length, 1);
  assert.equal(backlinks[0].sourceNote.id, 'n2');
  assert.equal(unlinkedMentions.length, 1);
  assert.equal(unlinkedMentions[0].sourceNote.id, 'n3');
  assert.equal(unlinkedMentions[0].matchedTerm, 'A Navegadora');

  const converted = linkFirstMentionInText(
    'Todos temiam A Navegadora no cais.',
    'A Navegadora',
    'Lyra Solis'
  );
  assert.equal(converted, 'Todos temiam [[Lyra Solis|A Navegadora]] no cais.');
});

test('fuzzySearchNotes supports accent folding and title weighting', () => {
  const n1 = makeNote({
    id: '1',
    title: 'Crônica do Sal',
    type: 'historia',
    summary: 'Primeira era de navegações.',
  });
  const n2 = makeNote({
    id: '2',
    title: 'Inventário',
    type: 'nota',
    blocks: [{ id: 'b1', type: 'paragraph', indent: 0, content: 'Cita uma cronica antiga.' }],
  });

  const hits = fuzzySearchNotes('cronica', [n2, n1]);
  assert.equal(hits.length, 2);
  assert.equal(hits[0].note.id, '1');
});

test('serializeNoteToMarkdown and parseMarkdownToNote round-trip cleanly', () => {
  const original = makeNote({
    id: 'n_rt',
    title: 'Arquipélago de Vespera',
    type: 'mundo',
    aliases: ['Ilhas Altas'],
    supertags: ['Cenário', 'Oceano'],
    summary: 'Um mar fragmentado por marés de obsidiana.',
    editorMode: 'outliner',
    properties: {
      status: 'canonico',
      era: 'Era das Marés',
      ano: 142,
      importancia: 5,
      custom: {},
    },
    blocks: [
      { id: '1', type: 'h2', content: 'Geografia', indent: 0 },
      { id: '2', type: 'bullet', content: 'Ilha Norte', indent: 1 },
      { id: '3', type: 'task', content: 'Detalhar correntes marítimas', checked: true, indent: 0 },
    ],
  });

  const md = serializeNoteToMarkdown(original);
  const parsed = parseMarkdownToNote(md, 'u1');
  assert.equal(parsed.title, original.title);
  assert.equal(parsed.type, 'mundo');
  assert.equal(parsed.editorMode, 'outliner');
  assert.deepEqual(parsed.aliases, ['Ilhas Altas']);
  assert.deepEqual(parsed.supertags, ['Cenário', 'Oceano']);
  assert.equal(parsed.properties.ano, 142);
  assert.equal(parsed.blocks.length, 3);
  assert.equal(parsed.blocks[1].indent, 1);
  assert.equal(parsed.blocks[2].checked, true);
});

test('sortTimelineEvents orders negative and positive fictional years', () => {
  const events: TimelineEvent[] = [
    {
      id: 'e1',
      universeId: 'u1',
      title: 'Coroação',
      year: 142,
      dateLabel: '142 DM',
      eraId: 'er2',
      track: 'Solis',
      category: 'politica',
      importance: 5,
      description: '',
      linkedNoteIds: [],
    },
    {
      id: 'e2',
      universeId: 'u1',
      title: 'A Queda Antiga',
      year: -320,
      dateLabel: '320 AM',
      eraId: 'er1',
      track: 'Solis',
      category: 'catastrofe',
      importance: 5,
      description: '',
      linkedNoteIds: [],
    },
    {
      id: 'e3',
      universeId: 'u1',
      title: 'Tratado do Porto',
      year: 0,
      dateLabel: 'Ano Zero',
      eraId: 'er2',
      track: 'Valen',
      category: 'politica',
      importance: 4,
      description: '',
      linkedNoteIds: [],
    },
  ];
  const sorted = sortTimelineEvents(events);
  assert.deepEqual(
    sorted.map((e) => e.id),
    ['e2', 'e3', 'e1']
  );
});

test('evaluateFormula evaluates safe arithmetic expressions and rejects unsafe text', () => {
  assert.equal(evaluateFormula('palavras / 250', { palavras: 500 }), 2);
  assert.equal(evaluateFormula('(importancia * 10) + links', { importancia: 4, links: 3 }), 43);
  assert.equal(evaluateFormula('palavras / 0', { palavras: 100 }), 0);
  assert.equal(evaluateFormula('process.exit(1)', { palavras: 100 }), null);
});

test('computeGenealogyLayout places parents above children with non-overlapping rows', () => {
  const members: GenealogyMember[] = [
    {
      id: 'p1',
      name: 'Alden',
      epithet: '',
      house: 'Solis',
      birthYear: '40',
      deathYear: '112',
      status: 'falecido',
      generation: 0,
      x: 0,
      y: 0,
      color: '#1D4ED8',
      notes: '',
    },
    {
      id: 'p2',
      name: 'Mirela',
      epithet: '',
      house: 'Valen',
      birthYear: '44',
      deathYear: '118',
      status: 'falecido',
      generation: 0,
      x: 0,
      y: 0,
      color: '#15803D',
      notes: '',
    },
    {
      id: 'c1',
      name: 'Lyra',
      epithet: '',
      house: 'Solis',
      birthYear: '78',
      deathYear: '',
      status: 'vivo',
      generation: 0,
      x: 0,
      y: 0,
      color: '#1D4ED8',
      notes: '',
    },
  ];
  const relations: GenealogyRelation[] = [
    { id: 'r1', fromId: 'p1', toId: 'p2', kind: 'uniao' },
    { id: 'r2', fromId: 'p1', toId: 'c1', kind: 'filiacao' },
  ];
  const laidOut = computeGenealogyLayout(members, relations);
  const p1 = laidOut.find((m) => m.id === 'p1')!;
  const p2 = laidOut.find((m) => m.id === 'p2')!;
  const c1 = laidOut.find((m) => m.id === 'c1')!;
  assert.equal(p1.y, p2.y);
  assert.ok(p1.x !== p2.x);
  assert.ok(c1.y > p1.y);
});

test('computeRouteDistance calculates fictional map distances correctly', () => {
  const dist = computeRouteDistance(
    [
      { x: 10, y: 10 },
      { x: 20, y: 10 },
    ],
    15
  );
  assert.equal(dist, 15);
});

test('moveFrameWithChildren moves frame, contained cards, and contained strokes together', async () => {
  const { getItemsInsideFrame, moveFrameWithChildren, snapCoord } = await import('./vaultLogic');
  const items = [
    { id: 'f1', kind: 'frame', x: 100, y: 100, width: 400, height: 300 },
    { id: 'c_in', kind: 'sticky', x: 140, y: 150, width: 160, height: 90 },
    { id: 'f_nested', kind: 'frame', x: 310, y: 160, width: 140, height: 120 },
    { id: 'c_out', kind: 'sticky', x: 620, y: 150, width: 160, height: 90 },
  ];
  const strokes = [
    { id: 's_in', points: [{ x: 150, y: 200 }, { x: 250, y: 260 }] },
    { id: 's_out', points: [{ x: 700, y: 500 }, { x: 780, y: 540 }] },
  ];

  const inside = getItemsInsideFrame(items[0], items);
  assert.deepEqual(inside.sort(), ['c_in', 'f_nested']);

  const moved = moveFrameWithChildren(items, strokes, 'f1', 120, -40, true);
  assert.equal(moved.items.find((i) => i.id === 'f1')!.x, 220);
  assert.equal(moved.items.find((i) => i.id === 'f1')!.y, 60);
  assert.equal(moved.items.find((i) => i.id === 'c_in')!.x, 260);
  assert.equal(moved.items.find((i) => i.id === 'c_in')!.y, 110);
  assert.equal(moved.items.find((i) => i.id === 'f_nested')!.x, 430);
  assert.equal(moved.items.find((i) => i.id === 'c_out')!.x, 620);
  assert.equal(moved.strokes.find((s) => s.id === 's_in')!.points[0].x, 270);
  assert.equal(moved.strokes.find((s) => s.id === 's_out')!.points[0].x, 700);

  const solo = moveFrameWithChildren(items, strokes, 'f1', 50, 50, false);
  assert.equal(solo.items.find((i) => i.id === 'f1')!.x, 150);
  assert.equal(solo.items.find((i) => i.id === 'c_in')!.x, 140);

  assert.equal(snapCoord(53, true, 20), 60);
  assert.equal(snapCoord(53, false, 20), 53);
});

test('createEmptyVault starts without any pre-seeded universe and mergeSettings preserves defaults', async () => {
  const { createEmptyVault, mergeSettings } = await import('../../core/data/settingsDefaults');
  const empty = createEmptyVault();
  assert.equal(empty.version, 4);
  assert.equal(empty.universes.length, 0);
  assert.equal(empty.notes.length, 0);
  assert.equal(empty.maps.length, 0);
  assert.equal(empty.settings?.whiteboard.dragGroupMovesChildren, true);
  assert.equal(empty.settings?.interaction.enableContextMenus, true);

  const merged = mergeSettings({
    identity: { brandName: 'Meu Ateliê', brandSubtitle: 'Notas', brandIcon: 'star', welcomeNote: '' },
    modules: { inicio: true, documentos: true, notas: true, bases: true, worldbuilding: true, personagens: true, cronologia: false, mapas: true, genealogia: true, quadro: true, diario: true, avatar: true, chat: true },
  });
  assert.equal(merged.identity.brandName, 'Meu Ateliê');
  assert.equal(merged.modules.cronologia, false);
  assert.equal(merged.modules.mapas, true);
  assert.equal(merged.editor.enableSlashCommands, true);
});

