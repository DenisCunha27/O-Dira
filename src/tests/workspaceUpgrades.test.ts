import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  convertDocumentText,
  extractGreetingFirstName,
  hexToHsv,
  hsvToHex,
  mimeToImageFormat,
  replaceFileExtension,
  resolveEffectiveDisplayName,
  toWebpFilename,
} from '../shared/utils/mediaConvert';
import {
  createQuickNoteItem,
  mergeDefaultOrder,
  moveItemByStep,
  sortAndFilterQuickNotes,
} from '../shared/utils/reorderLogic';
import { createEmptyVault, DEFAULT_SETTINGS } from '../core/data/settingsDefaults';
import { createDefaultStudioData } from '../shared/utils/craftLogic';
import { normalizeLoadedVault } from '../services/storageService';
import type { VaultDatabase } from '../core/types/vault';

describe('Custom Display Name & Greeting helpers', () => {
  it('prefers customDisplayName over Google account name and email', () => {
    assert.equal(
      resolveEffectiveDisplayName('Mestre Dirã', 'João Silva', 'joao@gmail.com'),
      'Mestre Dirã'
    );
    assert.equal(
      extractGreetingFirstName(resolveEffectiveDisplayName('Mestre Dirã', 'João Silva', 'joao@gmail.com')),
      'Mestre'
    );
  });

  it('falls back to Google account name, email, and Criador', () => {
    assert.equal(resolveEffectiveDisplayName('   ', 'Ana Clara', 'ana@gmail.com'), 'Ana Clara');
    assert.equal(extractGreetingFirstName(resolveEffectiveDisplayName('', null, 'maria.eduarda@gmail.com')), 'Maria');
    assert.equal(resolveEffectiveDisplayName('', '', ''), 'Criador');
  });
});

describe('WebP automatic naming & document converter helpers', () => {
  it('rewrites raster filenames cleanly to .webp', () => {
    assert.equal(toWebpFilename('retrato-final.png'), 'retrato-final.webp');
    assert.equal(toWebpFilename('cena_render.JPEG'), 'cena_render.webp');
    assert.equal(toWebpFilename('sem-extensao'), 'sem-extensao.webp');
    assert.equal(replaceFileExtension('musica.wav', 'webm'), 'musica.webm');
    assert.equal(mimeToImageFormat('image/png'), 'png');
    assert.equal(mimeToImageFormat('image/jpeg'), 'jpeg');
  });

  it('converts between Markdown, TXT, HTML, JSON, and CSV cleanly', () => {
    const md = '# Título\n\nTexto **forte** e simples.';
    const txtRes = convertDocumentText(md, 'md', 'txt', 'Nota');
    assert.equal(txtRes.extension, 'txt');
    assert.match(txtRes.text, /Texto forte e simples\./);

    const htmlRes = convertDocumentText(md, 'md', 'html', 'Minha Nota');
    assert.equal(htmlRes.extension, 'html');
    assert.match(htmlRes.text, /<h1>Título<\/h1>/);

    const jsonRes = convertDocumentText(md, 'md', 'json', 'Minha Nota');
    const parsed = JSON.parse(jsonRes.text);
    assert.equal(parsed.title, 'Minha Nota');
    assert.equal(parsed.lines.length, 2);

    const csvRes = convertDocumentText('Linha 1\nLinha 2', 'txt', 'csv', 'CSV');
    assert.equal(csvRes.text, 'linha,conteudo\n1,"Linha 1"\n2,"Linha 2"');
  });
});

describe('HSV Color Wheel math', () => {
  it('round-trips pure primary and custom hex colors accurately', () => {
    assert.equal(hsvToHex(0, 1, 1), '#ff0000');
    assert.equal(hsvToHex(120, 1, 1), '#00ff00');
    assert.equal(hsvToHex(240, 1, 1), '#0000ff');
    assert.equal(hsvToHex(0, 0, 1), '#ffffff');

    const hsv = hexToHsv('#ff0000');
    assert.equal(hsv.h, 0);
    assert.equal(Math.round(hsv.s * 100), 100);
    assert.equal(Math.round(hsv.v * 100), 100);
  });
});

describe('Drag-and-drop / Reorder mode & Quick Notes helpers', () => {
  it('moves elements left/right safely without mutating input', () => {
    const orig = ['a', 'b', 'c'];
    assert.deepEqual(moveItemByStep(orig, 'b', 'prev'), ['b', 'a', 'c']);
    assert.deepEqual(moveItemByStep(orig, 'b', 'next'), ['a', 'c', 'b']);
    assert.deepEqual(moveItemByStep(orig, 'a', 'prev'), ['a', 'b', 'c']);
    assert.deepEqual(orig, ['a', 'b', 'c']);
  });

  it('merges saved custom element orders with newly added widget ids', () => {
    assert.deepEqual(mergeDefaultOrder(['c', 'a'], ['a', 'b', 'c', 'd']), ['c', 'a', 'b', 'd']);
  });

  it('keeps pinned quick notes on top and filters cleanly across all modules', () => {
    const n1 = createQuickNoteItem('Ideia visual', {
      id: 'q1',
      universeId: 'u1',
      moduleTag: 'visual',
      pinned: false,
    });
    const n2 = createQuickNoteItem('Nota global', {
      id: 'q2',
      universeId: 'u1',
      moduleTag: 'base',
      pinned: true,
    });
    const n3 = createQuickNoteItem('Outro universo', {
      id: 'q3',
      universeId: 'u2',
      moduleTag: 'musico',
      pinned: true,
    });

    const allU1 = sortAndFilterQuickNotes([n1, n2, n3], 'u1', 'all');
    assert.deepEqual(
      allU1.map((n) => n.id),
      ['q2', 'q1']
    );

    const visualOnly = sortAndFilterQuickNotes([n1, n2, n3], 'u1', 'visual');
    assert.deepEqual(
      visualOnly.map((n) => n.id),
      ['q1']
    );
  });

  it('migrates legacy cinematico universes and preserves studioData on vault load', () => {
    const baseVault = createEmptyVault(DEFAULT_SETTINGS);
    const legacyStudio = createDefaultStudioData();
    legacyStudio.projects[0].name = 'Meu Filme Legado';

    const rawVault = {
      ...baseVault,
      schemaVersion: 5,
      universes: [
        {
          id: 'u_cin',
          name: 'Curta',
          kind: 'cinematico',
          modules: ['base', 'cinematico'],
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      studioData: { u_cin: legacyStudio },
      quickNotes: [
        {
          id: 'qn_1',
          universeId: 'u_cin',
          text: 'Cena 1',
          moduleTag: 'cinematico',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      crossLinks: [
        {
          id: 'cl_1',
          fromModule: 'cinematico',
          fromId: 'proj_1',
          fromLabel: 'Projeto',
          toModule: 'musico',
          toId: 'trk_1',
          toLabel: 'Trilha',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      settings: {
        ...DEFAULT_SETTINGS,
        elementOrder: {
          cinematic_home_modes: ['video', 'sound'],
          cinematic_home_projects: ['proj_1'],
          visual_home_cards: ['galeria', 'video'],
        },
      },
    } as unknown as VaultDatabase;

    const migrated = normalizeLoadedVault(rawVault);
    assert.equal(migrated.schemaVersion, 6);
    assert.equal((migrated.universes[0] as unknown as Record<string, unknown>).kind, undefined);
    assert.equal((migrated.universes[0] as unknown as Record<string, unknown>).modules, undefined);
    assert.equal(migrated.studioData?.u_cin.projects[0].name, 'Meu Filme Legado');
    assert.equal(migrated.quickNotes?.[0].moduleTag, 'visual');
    assert.equal(migrated.crossLinks?.[0].fromModule, 'visual');
    assert.equal(migrated.settings?.elementOrder?.cinematic_home_modes, undefined);
    assert.equal(migrated.settings?.elementOrder?.cinematic_home_projects, undefined);
    assert.deepEqual(migrated.settings?.elementOrder?.visual_home_cards, ['galeria', 'video']);
  });
});
