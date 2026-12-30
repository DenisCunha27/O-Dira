import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LibraryBook, LibraryWorkspaceData } from '../core/types/vault';
import {
  collectAllLibraryHighlights,
  computeLibraryStats,
  computeSpineDimensions,
  estimateRemainingMinutes,
  exportHighlightsMarkdown,
  filterLibraryHighlights,
  formatRemainingTime,
  moveBookToShelf,
  pickHeroReadingBook,
  pickResurfacedHighlight,
  removeShelfPreserveBooks,
} from '../modules/biblioteca/libraryHelpers';

function makeBook(overrides: Partial<LibraryBook> = {}): LibraryBook {
  return {
    id: 'book_1',
    title: 'O Nome do Vento',
    author: 'Patrick Rothfuss',
    format: 'pdf',
    fileName: 'nome-do-vento.pdf',
    fileSize: 2_048_000,
    coverColor: '#818CF8',
    totalUnits: 200,
    currentUnit: 50,
    status: 'lendo',
    collection: 'Fantasia',
    tags: ['magia'],
    bookmarks: [],
    annotations: [],
    addedAt: '2026-01-01T10:00:00.000Z',
    lastReadAt: '2026-01-05T15:00:00.000Z',
    ...overrides,
  };
}

describe('Biblioteca: libraryHelpers (TDD)', () => {
  it('estimateRemainingMinutes calculates remaining minutes by format/units and handles edge cases', () => {
    // PDF: ~1.5 min/page -> 150 pages left => ~225 min
    const pdfBook = makeBook({ format: 'pdf', totalUnits: 200, currentUnit: 50, status: 'lendo' });
    const mins = estimateRemainingMinutes(pdfBook);
    expect(mins).not.toBeNull();
    expect(mins!).toBeGreaterThanOrEqual(150);
    expect(mins!).toBeLessThanOrEqual(300);

    // Completed book -> 0 min
    const done = makeBook({ status: 'lido', totalUnits: 200, currentUnit: 200 });
    expect(estimateRemainingMinutes(done)).toBe(0);

    // Unstarted book -> full book remaining
    const toRead = makeBook({ status: 'quero_ler', totalUnits: 100, currentUnit: 1 });
    expect(estimateRemainingMinutes(toRead)!).toBeGreaterThan(0);

    // Invalid totalUnits -> null
    const broken = makeBook({ totalUnits: 0, currentUnit: 0 });
    expect(estimateRemainingMinutes(broken)).toBeNull();

    // Formatting helper
    expect(formatRemainingTime(0)).toBe('Concluído');
    expect(formatRemainingTime(45)).toBe('45 min');
    expect(formatRemainingTime(125)).toBe('2h 05min');
  });

  it('collectAllLibraryHighlights flattens annotations and bookmarks sorted newest first', () => {
    const b1 = makeBook({
      id: 'b1',
      title: 'Duna',
      author: 'Frank Herbert',
      annotations: [
        {
          id: 'a1',
          unit: 42,
          quote: 'O medo é o assassino da mente.',
          note: 'Lema Bene Gesserit',
          color: '#F59E0B',
          createdAt: '2026-02-01T10:00:00.000Z',
        },
      ],
      bookmarks: [
        {
          id: 'bm1',
          unit: 12,
          label: 'Chegada a Arrakis',
          color: '#3B82F6',
          createdAt: '2026-02-03T12:00:00.000Z',
        },
      ],
    });
    const b2 = makeBook({
      id: 'b2',
      title: 'Solaris',
      author: 'Stanisław Lem',
      annotations: [
        {
          id: 'a2',
          unit: 88,
          quote: 'Não queremos conquistar o cosmos.',
          note: 'Tema central',
          color: '#60A5FA',
          createdAt: '2026-02-05T09:00:00.000Z',
        },
      ],
    });

    const items = collectAllLibraryHighlights([b1, b2]);
    expect(items).toHaveLength(3);
    expect(items.map((x) => x.id)).toEqual(['a2', 'bm1', 'a1']);
    expect(items[0]).toMatchObject({
      kind: 'annotation',
      bookId: 'b2',
      bookTitle: 'Solaris',
      bookAuthor: 'Stanisław Lem',
      page: 88,
      text: 'Não queremos conquistar o cosmos.',
      note: 'Tema central',
      color: '#60A5FA',
    });
    expect(items[1]).toMatchObject({
      kind: 'bookmark',
      bookId: 'b1',
      bookTitle: 'Duna',
      page: 12,
      text: 'Chegada a Arrakis',
    });
  });

  it('pickResurfacedHighlight is deterministic for a given daySeed and cycles with shuffle offset', () => {
    const b = makeBook({
      annotations: [
        { id: 'h1', unit: 1, quote: 'Um', note: '', color: '#60A5FA', createdAt: '2026-01-01T00:00:00Z' },
        { id: 'h2', unit: 2, quote: 'Dois', note: '', color: '#F59E0B', createdAt: '2026-01-02T00:00:00Z' },
        { id: 'h3', unit: 3, quote: 'Três', note: '', color: '#34D399', createdAt: '2026-01-03T00:00:00Z' },
      ],
    });
    const all = collectAllLibraryHighlights([b]);
    expect(pickResurfacedHighlight([], '2026-05-10')).toBeNull();

    const first = pickResurfacedHighlight(all, '2026-05-10', 0);
    const sameAgain = pickResurfacedHighlight(all, '2026-05-10', 0);
    const next = pickResurfacedHighlight(all, '2026-05-10', 1);
    expect(first).not.toBeNull();
    expect(first?.id).toBe(sameAgain?.id);
    expect(next?.id).not.toBe(first?.id);
  });

  it('filterLibraryHighlights filters by query, bookId, kind, and color', () => {
    const b1 = makeBook({
      id: 'b1',
      title: 'Duna',
      annotations: [
        { id: 'a1', unit: 10, quote: 'Especiaria melange', note: 'Economia', color: '#F59E0B', createdAt: '2026-01-02T00:00:00Z' },
        { id: 'a2', unit: 20, quote: 'Areia profunda', note: 'Deserto', color: '#60A5FA', createdAt: '2026-01-03T00:00:00Z' },
      ],
      bookmarks: [
        { id: 'bm1', unit: 5, label: 'Prólogo', color: '#F59E0B', createdAt: '2026-01-04T00:00:00Z' },
      ],
    });
    const b2 = makeBook({
      id: 'b2',
      title: 'Fundação',
      annotations: [
        { id: 'a3', unit: 30, quote: 'Psico-história', note: 'Hari Seldon', color: '#F59E0B', createdAt: '2026-01-05T00:00:00Z' },
      ],
    });
    const all = collectAllLibraryHighlights([b1, b2]);

    expect(filterLibraryHighlights(all, { query: 'melange' }).map((x) => x.id)).toEqual(['a1']);
    expect(filterLibraryHighlights(all, { bookId: 'b2' }).map((x) => x.id)).toEqual(['a3']);
    expect(filterLibraryHighlights(all, { kind: 'bookmark' }).map((x) => x.id)).toEqual(['bm1']);
    expect(filterLibraryHighlights(all, { color: '#60A5FA' }).map((x) => x.id)).toEqual(['a2']);
    expect(filterLibraryHighlights(all, { bookId: 'b1', kind: 'annotation', color: '#F59E0B' }).map((x) => x.id)).toEqual(['a1']);
  });

  it('exportHighlightsMarkdown groups highlights by book with quotes, page badges, and user notes', () => {
    const b1 = makeBook({
      id: 'b1',
      title: 'Duna',
      author: 'Frank Herbert',
      annotations: [
        { id: 'a1', unit: 42, quote: 'O medo é o assassino da mente.', note: 'Citação chave', color: '#F59E0B', createdAt: '2026-02-01T10:00:00.000Z' },
      ],
    });
    const all = collectAllLibraryHighlights([b1]);
    const md = exportHighlightsMarkdown(all, 'Meu Caderno');
    expect(md).toContain('# Meu Caderno');
    expect(md).toContain('## Duna');
    expect(md).toContain('Frank Herbert');
    expect(md).toContain('> O medo é o assassino da mente.');
    expect(md).toContain('Pág. 42');
    expect(md).toContain('Citação chave');
  });

  it('computeLibraryStats and pickHeroReadingBook compute accurate counts and active hero book', () => {
    const data: LibraryWorkspaceData = {
      books: [
        makeBook({
          id: 'b_old',
          status: 'lendo',
          lastReadAt: '2026-01-01T10:00:00Z',
          annotations: [{ id: 'a1', unit: 1, quote: 'q', note: 'n', color: '#60A5FA', createdAt: '2026-01-01T00:00:00Z' }],
        }),
        makeBook({
          id: 'b_recent',
          status: 'lendo',
          lastReadAt: '2026-02-10T10:00:00Z',
          bookmarks: [{ id: 'bm1', unit: 2, label: 'cap 2', createdAt: '2026-02-10T00:00:00Z' }],
        }),
        makeBook({ id: 'b_queue', status: 'quero_ler' }),
        makeBook({ id: 'b_done', status: 'lido', currentUnit: 200 }),
      ],
      shelves: [{ id: 's1', name: 'Sci-Fi', createdAt: '2026-01-01T00:00:00Z' }],
      collections: ['Fantasia'],
      readerTheme: 'escuro',
      readerFontSize: 16,
    };

    const stats = computeLibraryStats(data);
    expect(stats).toEqual({
      totalBooks: 4,
      readingCount: 2,
      toReadCount: 1,
      completedCount: 1,
      totalHighlights: 1,
      totalBookmarks: 1,
      shelvesCount: 1,
    });

    const hero = pickHeroReadingBook(data.books);
    expect(hero?.id).toBe('b_recent');
    expect(pickHeroReadingBook([])).toBeNull();
  });

  it('moveBookToShelf reorders and moves books across shelves without data loss', () => {
    const b1 = makeBook({ id: 'b1', shelfId: 's1' });
    const b2 = makeBook({ id: 'b2', shelfId: 's1' });
    const b3 = makeBook({ id: 'b3', shelfId: null });

    const moved = moveBookToShelf([b1, b2, b3], 'b3', 's1', 'b2');
    expect(moved.map((b) => b.id)).toEqual(['b1', 'b3', 'b2']);
    expect(moved.find((b) => b.id === 'b3')?.shelfId).toBe('s1');
  });

  it('removeShelfPreserveBooks removes shelf while moving its books to default shelf (never deletes books)', () => {
    const data: LibraryWorkspaceData = {
      books: [
        makeBook({ id: 'b1', shelfId: 's1' }),
        makeBook({ id: 'b2', shelfId: 's2' }),
        makeBook({ id: 'b3', shelfId: null }),
      ],
      shelves: [
        { id: 's1', name: 'Fantasia', createdAt: '2026-01-01T00:00:00Z' },
        { id: 's2', name: 'Sci-Fi', createdAt: '2026-01-02T00:00:00Z' },
      ],
      collections: [],
      readerTheme: 'escuro',
      readerFontSize: 16,
    };

    const next = removeShelfPreserveBooks(data, 's1');
    expect(next.shelves?.map((s) => s.id)).toEqual(['s2']);
    expect(next.books).toHaveLength(3);
    expect(next.books.find((b) => b.id === 'b1')?.shelfId).toBeNull();
    expect(next.books.find((b) => b.id === 'b2')?.shelfId).toBe('s2');
  });

  it('computeSpineDimensions produces deterministic physical book spine sizes', () => {
    const thin = computeSpineDimensions(makeBook({ id: 'thin_1', totalUnits: 30 }));
    const thick = computeSpineDimensions(makeBook({ id: 'thick_1', totalUnits: 600 }));
    expect(thin.heightPx).toBeGreaterThanOrEqual(196);
    expect(thin.heightPx).toBeLessThanOrEqual(229);
    expect(thick.widthPx).toBeGreaterThan(thin.widthPx);
    expect(computeSpineDimensions(makeBook({ id: 'thin_1', totalUnits: 30 }))).toEqual(thin);
  });
});

describe('Biblioteca: Standalone Module Structure & Hygiene', () => {
  const BIB_ROOT = resolve(process.cwd(), 'src/modules/biblioteca');
  const readBib = (rel: string) => readFileSync(resolve(BIB_ROOT, rel), 'utf8');

  it('ships all standalone module files cleanly migrated with UTF-8 integrity', () => {
    for (const file of [
      'index.tsx',
      'libraryHelpers.ts',
      'LibraryHomeView.tsx',
      'LibraryHighlightsView.tsx',
      'LibraryView.tsx',
      'PdfEditorOverlay.tsx',
      'PdfEditorTab.tsx',
    ]) {
      expect(existsSync(resolve(BIB_ROOT, file))).toBe(true);
    }

    const libView = readBib('LibraryView.tsx');
    const pdfView = readBib('PdfEditorOverlay.tsx');
    const pdfTab = readBib('PdfEditorTab.tsx');
    // No broken relative paths from legacy literario/modes/biblioteca depth
    expect(libView).not.toContain("from '../../../../");
    expect(pdfView).not.toContain("from '../../../../");
    // No UTF-8 mojibake
    expect(libView).not.toContain('Â·');
    expect(pdfView).not.toContain('Â·');
    // Classic bookcase, spines default, simplified reader without embedded PDF editor
    expect(libView).toContain("useState<'spines' | 'grid' | 'list'>('spines')");
    expect(libView).toContain('classic-wooden-bookcase');
    expect(libView).toContain('odira-book-spine');
    expect(libView).toContain('distraction-free-reader-header');
    expect(libView).not.toContain('<PdfEditorOverlay');
    expect(pdfTab).toContain('<PdfEditorOverlay');
    expect(libView).not.toMatch(/<button\b[^>]*\btitle=/);
    // Supports focusPage jump from Highlights / Home
    expect(libView).toContain('focusPage');
    expect(libView).toContain('formatRemainingTime');
  });

  it('new Biblioteca views use AccessibleTooltip + aria-label (no native title on buttons) and 2-step highlight delete', () => {
    const home = readBib('LibraryHomeView.tsx');
    const highlights = readBib('LibraryHighlightsView.tsx');
    const entry = readBib('index.tsx');

    expect(home).toContain('AccessibleTooltip');
    expect(home).not.toMatch(/<button\b[^>]*\btitle=/);
    expect(highlights).toContain('AccessibleTooltip');
    expect(highlights).toContain('confirmDeleteId');
    expect(highlights).not.toMatch(/<button\b[^>]*\btitle=/);
    expect(entry).toContain('export function LibraryModuleView');
    expect(entry).toContain('export default LibraryModuleView');
  });
});
