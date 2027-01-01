import { describe, expect, it } from 'vitest';
import { ART_MODULES, getArtModuleMeta } from '../core/registry/workspaceFormats';
import {
  LIBRARY_MODES,
  LITERARY_MODES,
  VISUAL_MODES,
  type PrimaryLiteraryModeId,
} from '../core/registry/moduleModesRegistry';
import {
  computeWritingGoalProgress,
  normalizeLiteraryNavigation,
  sortCharacterMatrix,
  type CharacterMatrixRow,
} from '../shared/utils/literaryLogic';
import {
  closeModuleWindow,
  openModuleWindow,
  resolveInitialOpenModules,
} from '../shared/utils/sidebarWindowsLogic';
import { migrateLegacyModuleId } from '../services/storageService';
import { buildCrossModuleAssetList } from '../services/crossModuleService';
import type { LibraryBook } from '../core/types/vault';

describe('Navigation & Registry Reorganization (Biblioteca + 8 Literary Modes)', () => {
  it('registers all 7 unique ART_MODULES including standalone biblioteca and quime with icon and accent', () => {
    const ids = ART_MODULES.map((m) => m.id);
    expect(ids).toEqual(['base', 'visual', 'literario', 'biblioteca', 'musico', 'pontual', 'quime']);
    expect(new Set(ids).size).toBe(7);

    const bibMeta = getArtModuleMeta('biblioteca');
    expect(bibMeta.id).toBe('biblioteca');
    expect(bibMeta.label).toBe('Biblioteca');
    expect(bibMeta.accentColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(bibMeta.icon).toBeTruthy();
  });

  it('registers LIBRARY_MODES with inicio, estante, anotacoes, and editor_pdf', () => {
    expect(LIBRARY_MODES.map((m) => m.id)).toEqual(['inicio', 'estante', 'anotacoes', 'editor_pdf']);
    for (const mode of LIBRARY_MODES) {
      expect(mode.label.trim().length).toBeGreaterThan(0);
      expect(mode.icon).toBeTruthy();
    }
  });

  it('registers 8 first-class LITERARY_MODES and excludes biblioteca and worldbuilding', () => {
    const expected: PrimaryLiteraryModeId[] = [
      'inicio',
      'documentos',
      'biblia',
      'personagens',
      'cronologia',
      'mapas',
      'dicionario',
      'ideias',
    ];
    const ids = LITERARY_MODES.map((m) => m.id);
    expect(ids).toEqual(expected);
    expect(ids as string[]).not.toContain('biblioteca');
    expect(ids as string[]).not.toContain('worldbuilding');
  });

  it('normalizeLiteraryNavigation maps legacy tools and first-class tools accurately', () => {
    expect(normalizeLiteraryNavigation('worldbuilding', 'mapas')).toEqual({
      tool: 'mapas',
      worldSubTab: 'mapas',
    });
    expect(normalizeLiteraryNavigation('worldbuilding', 'dicionario')).toEqual({
      tool: 'dicionario',
      worldSubTab: 'dicionario',
    });
    expect(normalizeLiteraryNavigation('biblia', 'mapas')).toEqual({
      tool: 'biblia',
      worldSubTab: 'biblia',
    });
    expect(normalizeLiteraryNavigation('personagens', 'biblia')).toEqual({
      tool: 'personagens',
      worldSubTab: 'personagens',
    });
    expect(normalizeLiteraryNavigation('cronologia', 'biblia')).toEqual({
      tool: 'cronologia',
      worldSubTab: 'cronologia',
    });
    expect(normalizeLiteraryNavigation('mapas', 'biblia')).toEqual({
      tool: 'mapas',
      worldSubTab: 'mapas',
    });
    expect(normalizeLiteraryNavigation('dicionario', 'biblia')).toEqual({
      tool: 'dicionario',
      worldSubTab: 'dicionario',
    });
    expect(normalizeLiteraryNavigation('notas_rapidas', 'biblia')).toEqual({
      tool: 'ideias',
      worldSubTab: 'biblia',
      ideaTab: 'notas',
    });
    expect(normalizeLiteraryNavigation('mapa_mental', 'cronologia')).toEqual({
      tool: 'ideias',
      worldSubTab: 'cronologia',
      ideaTab: 'mapa_mental',
    });
    expect(normalizeLiteraryNavigation('biblioteca', 'biblia')).toEqual({
      tool: 'inicio',
      worldSubTab: 'biblia',
      redirectModule: 'biblioteca',
    });
    expect(normalizeLiteraryNavigation('inicio', 'biblia')).toEqual({
      tool: 'inicio',
      worldSubTab: 'biblia',
    });
    expect(normalizeLiteraryNavigation('documentos', 'biblia')).toEqual({
      tool: 'documentos',
      worldSubTab: 'biblia',
    });
    expect(normalizeLiteraryNavigation('ideias', 'biblia')).toEqual({
      tool: 'ideias',
      worldSubTab: 'biblia',
    });
  });

  it('sidebarWindowsLogic opens, initializes, and closes biblioteca cleanly', () => {
    expect(resolveInitialOpenModules('biblioteca')).toEqual(['biblioteca']);
    expect(openModuleWindow([], 'biblioteca')).toEqual(['biblioteca']);
    expect(openModuleWindow(['biblioteca'], 'biblioteca')).toEqual(['biblioteca']);

    const closed = closeModuleWindow(['literario', 'biblioteca'], 'biblioteca', 'biblioteca');
    expect(closed).toEqual({
      openModules: ['literario'],
      nextActive: 'literario',
    });

    const closedLast = closeModuleWindow(['biblioteca'], 'biblioteca', 'biblioteca');
    expect(closedLast).toEqual({
      openModules: [],
      nextActive: 'base',
    });
  });

  it('computeWritingGoalProgress handles partial, exceeded, negative delta, and invalid goals safely', () => {
    expect(computeWritingGoalProgress(1250, 1000, 500)).toEqual({
      writtenToday: 250,
      goal: 500,
      percent: 50,
      remaining: 250,
      reached: false,
    });

    expect(computeWritingGoalProgress(2200, 1000, 500)).toEqual({
      writtenToday: 1200,
      goal: 500,
      percent: 100,
      remaining: 0,
      reached: true,
    });

    expect(computeWritingGoalProgress(900, 1000, 500)).toEqual({
      writtenToday: 0,
      goal: 500,
      percent: 0,
      remaining: 500,
      reached: false,
    });

    expect(computeWritingGoalProgress(1200, 1000, 0)).toEqual({
      writtenToday: 200,
      goal: 0,
      percent: 0,
      remaining: 0,
      reached: false,
    });

    expect(computeWritingGoalProgress(1200, 1000, -100)).toEqual({
      writtenToday: 200,
      goal: 0,
      percent: 0,
      remaining: 0,
      reached: false,
    });
  });

  it('sortCharacterMatrix sorts immutably by name, role, status, and relationsCount in asc/desc order', () => {
    const rows: CharacterMatrixRow[] = [
      { id: 'c1', name: 'Bruno', role: 'Antagonista', status: 'revisao', relationsCount: 5 },
      { id: 'c2', name: 'Álvaro', role: 'Protagonista', status: 'canonico', relationsCount: 2 },
      { id: 'c3', name: 'Clara', role: 'Mentora', status: 'rascunho', relationsCount: 8 },
    ];
    const snapshot = rows.map((r) => r.id);

    expect(sortCharacterMatrix(rows, 'name', 'asc').map((r) => r.name)).toEqual([
      'Álvaro',
      'Bruno',
      'Clara',
    ]);
    expect(sortCharacterMatrix(rows, 'name', 'desc').map((r) => r.name)).toEqual([
      'Clara',
      'Bruno',
      'Álvaro',
    ]);
    expect(sortCharacterMatrix(rows, 'role', 'asc').map((r) => r.role)).toEqual([
      'Antagonista',
      'Mentora',
      'Protagonista',
    ]);
    expect(sortCharacterMatrix(rows, 'status', 'asc').map((r) => r.status)).toEqual([
      'canonico',
      'rascunho',
      'revisao',
    ]);
    expect(sortCharacterMatrix(rows, 'relations', 'desc').map((r) => r.id)).toEqual([
      'c3',
      'c1',
      'c2',
    ]);
    expect(sortCharacterMatrix(rows, 'relations', 'asc').map((r) => r.id)).toEqual([
      'c2',
      'c1',
      'c3',
    ]);

    // Input array was not mutated
    expect(rows.map((r) => r.id)).toEqual(snapshot);
  });

  it('migrateLegacyModuleId preserves biblioteca and migrates cinematico to visual', () => {
    expect(migrateLegacyModuleId('biblioteca')).toBe('biblioteca');
    expect(migrateLegacyModuleId('cinematico')).toBe('visual');
    expect(migrateLegacyModuleId('literario')).toBe('literario');
  });

  it('buildCrossModuleAssetList assigns books to standalone biblioteca module', () => {
    const sampleBook: LibraryBook = {
      id: 'book_1',
      title: 'Duna',
      author: 'Frank Herbert',
      format: 'epub',
      fileName: 'duna.epub',
      fileSize: 1024,
      coverColor: '#818CF8',
      totalUnits: 500,
      currentUnit: 100,
      status: 'lendo',
      collection: 'Sci-Fi',
      tags: [],
      bookmarks: [],
      annotations: [],
      addedAt: '2026-01-01T00:00:00.000Z',
    };
    const assets = buildCrossModuleAssetList({ notes: [], books: [sampleBook] });
    expect(assets).toHaveLength(1);
    expect(assets[0].module).toBe('biblioteca');
    expect(assets[0].kind).toBe('book');
  });

  it('registers Visual modes with Desenho and standalone Estúdio de Personagens', () => {
    const ids = VISUAL_MODES.map((m) => m.id);
    expect(ids).toContain('novo');
    expect(ids).toContain('personagem');
    const desenho = VISUAL_MODES.find((m) => m.id === 'novo');
    const personagem = VISUAL_MODES.find((m) => m.id === 'personagem');
    expect(desenho?.label).toBe('Desenho');
    expect(personagem?.label).toBe('Estúdio de Personagens');
  });
});
