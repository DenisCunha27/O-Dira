import type {
  LibraryBook,
  LibraryWorkspaceData,
} from '../../core/types/vault';

export interface UnifiedLibraryHighlight {
  id: string;
  kind: 'annotation' | 'bookmark';
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  bookFormat: LibraryBook['format'];
  coverColor: string;
  coverDataUrl?: string;
  page: number;
  text: string;
  note: string;
  color: string;
  createdAt: string;
}

export interface LibraryHighlightFilters {
  query?: string;
  bookId?: string;
  kind?: 'all' | 'annotation' | 'bookmark';
  color?: string;
}

export interface LibraryStats {
  totalBooks: number;
  readingCount: number;
  toReadCount: number;
  completedCount: number;
  totalHighlights: number;
  totalBookmarks: number;
  shelvesCount: number;
}

/**
 * Average reading minutes per unit (PDF page vs EPUB/TXT/MD chapter).
 */
const MINUTES_PER_UNIT: Record<LibraryBook['format'], number> = {
  pdf: 1.5,
  epub: 10,
  txt: 8,
  md: 8,
};

/**
 * Estimates remaining reading time in minutes based on book format, total units,
 * current unit, and status. Returns `null` if totalUnits is invalid (<= 0).
 */
export function estimateRemainingMinutes(book: LibraryBook): number | null {
  const total = book.totalUnits;
  if (!Number.isFinite(total) || total <= 0) return null;
  if (book.status === 'lido') return 0;

  const current =
    book.status === 'quero_ler' && book.currentUnit <= 1
      ? 0
      : Math.max(0, Math.min(total, book.currentUnit));
  const remainingUnits = Math.max(0, total - current);
  if (remainingUnits === 0) return 0;

  const rate = MINUTES_PER_UNIT[book.format] ?? 1.5;
  return Math.max(1, Math.round(remainingUnits * rate));
}

/**
 * Formats estimated reading time cleanly for compact UI badges (e.g. "45 min", "2h 05min").
 */
export function formatRemainingTime(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes <= 0) return 'Concluído';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${String(m).padStart(2, '0')}min`;
}

/**
 * Flattens all annotations (grifos/notas) and bookmarks across all library books,
 * sorted newest first by `createdAt`.
 */
export function collectAllLibraryHighlights(
  books: readonly LibraryBook[]
): UnifiedLibraryHighlight[] {
  const out: UnifiedLibraryHighlight[] = [];

  for (const book of books) {
    for (const ann of book.annotations || []) {
      out.push({
        id: ann.id,
        kind: 'annotation',
        bookId: book.id,
        bookTitle: book.title,
        bookAuthor: book.author || '',
        bookFormat: book.format,
        coverColor: book.coverColor || '#818CF8',
        coverDataUrl: book.coverDataUrl,
        page: ann.unit,
        text: (ann.quote || ann.note || '').trim(),
        note: ann.quote ? (ann.note || '').trim() : '',
        color: ann.color || '#60A5FA',
        createdAt: ann.createdAt || book.addedAt,
      });
    }
    for (const bm of book.bookmarks || []) {
      out.push({
        id: bm.id,
        kind: 'bookmark',
        bookId: book.id,
        bookTitle: book.title,
        bookAuthor: book.author || '',
        bookFormat: book.format,
        coverColor: book.coverColor || '#818CF8',
        coverDataUrl: book.coverDataUrl,
        page: bm.unit,
        text: (bm.label || `Página ${bm.unit}`).trim(),
        note: '',
        color: bm.color || '#F59E0B',
        createdAt: bm.createdAt || book.addedAt,
      });
    }
  }

  out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return out;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deterministic Readwise-style daily highlight resurfacing.
 * Same `daySeed` (e.g. "2026-05-10") yields the same highlight; incrementing
 * `shuffleOffset` cycles cleanly through all highlights.
 */
export function pickResurfacedHighlight(
  highlights: readonly UnifiedLibraryHighlight[],
  daySeed: string,
  shuffleOffset = 0
): UnifiedLibraryHighlight | null {
  if (highlights.length === 0) return null;
  const base = hashSeed(daySeed) % highlights.length;
  const idx = (((base + shuffleOffset) % highlights.length) + highlights.length) % highlights.length;
  return highlights[idx] ?? highlights[0];
}

/**
 * Filters flattened library highlights by text query, bookId, kind, and accent color.
 */
export function filterLibraryHighlights(
  highlights: readonly UnifiedLibraryHighlight[],
  filters: LibraryHighlightFilters
): UnifiedLibraryHighlight[] {
  const q = (filters.query || '').trim().toLowerCase();
  const bookId = filters.bookId && filters.bookId !== 'all' ? filters.bookId : null;
  const kind = filters.kind && filters.kind !== 'all' ? filters.kind : null;
  const color = filters.color && filters.color !== 'all' ? filters.color.toLowerCase() : null;

  return highlights.filter((item) => {
    if (bookId && item.bookId !== bookId) return false;
    if (kind && item.kind !== kind) return false;
    if (color && item.color.toLowerCase() !== color) return false;
    if (q) {
      const hay = `${item.text} ${item.note} ${item.bookTitle} ${item.bookAuthor}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Exports a clean Markdown digest of highlights grouped by book with quotes,
 * page badges, and marginal user notes.
 */
export function exportHighlightsMarkdown(
  highlights: readonly UnifiedLibraryHighlight[],
  title = 'Caderno de Destaques'
): string {
  const lines: string[] = [`# ${title}`, ''];
  if (highlights.length === 0) {
    lines.push('_Nenhum destaque encontrado._');
    return lines.join('\n');
  }

  const byBook = new Map<string, { title: string; author: string; items: UnifiedLibraryHighlight[] }>();
  for (const h of highlights) {
    const bucket = byBook.get(h.bookId) ?? {
      title: h.bookTitle,
      author: h.bookAuthor,
      items: [],
    };
    bucket.items.push(h);
    byBook.set(h.bookId, bucket);
  }

  for (const group of byBook.values()) {
    lines.push(`## ${group.title}${group.author ? ` — ${group.author}` : ''}`, '');
    const sorted = [...group.items].sort((a, b) => a.page - b.page);
    for (const item of sorted) {
      const unitLabel = item.bookFormat === 'pdf' ? `Pág. ${item.page}` : `Cap. ${item.page}`;
      const kindBadge = item.kind === 'bookmark' ? 'Marcador' : 'Destaque';
      if (item.text) {
        lines.push(`> ${item.text.replace(/\r?\n/g, '\n> ')}`);
      }
      lines.push(`- **${kindBadge}** · ${unitLabel}${item.note ? ` — ${item.note}` : ''}`);
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}

/**
 * Computes aggregate Library statistics for dashboards & counters.
 */
export function computeLibraryStats(data: LibraryWorkspaceData): LibraryStats {
  let readingCount = 0;
  let toReadCount = 0;
  let completedCount = 0;
  let totalHighlights = 0;
  let totalBookmarks = 0;

  for (const book of data.books) {
    if (book.status === 'lendo') readingCount += 1;
    else if (book.status === 'quero_ler') toReadCount += 1;
    else if (book.status === 'lido') completedCount += 1;
    totalHighlights += book.annotations?.length || 0;
    totalBookmarks += book.bookmarks?.length || 0;
  }

  return {
    totalBooks: data.books.length,
    readingCount,
    toReadCount,
    completedCount,
    totalHighlights,
    totalBookmarks,
    shelvesCount: data.shelves?.length || 0,
  };
}

/**
 * Picks the Hero "Lendo Agora" book: prefers most recently read book with status === 'lendo',
 * falling back to the most recently opened/added book overall.
 */
export function pickHeroReadingBook(books: readonly LibraryBook[]): LibraryBook | null {
  if (books.length === 0) return null;
  const reading = books.filter((b) => b.status === 'lendo');
  const pool = reading.length > 0 ? reading : books;
  return [...pool].sort((a, b) =>
    (b.lastReadAt || b.addedAt).localeCompare(a.lastReadAt || a.addedAt)
  )[0] ?? null;
}

/**
 * Moves a book to `targetShelfId` (or `null` for the default shelf) and optionally
 * inserts it at `targetBookId` position for drag-and-drop reordering.
 */
export function moveBookToShelf(
  books: readonly LibraryBook[],
  bookId: string,
  targetShelfId: string | null,
  beforeBookId?: string | null
): LibraryBook[] {
  const moving = books.find((b) => b.id === bookId);
  if (!moving) return [...books];
  const updatedBook: LibraryBook = { ...moving, shelfId: targetShelfId };
  const withoutMoving = books.filter((b) => b.id !== bookId);

  if (beforeBookId && beforeBookId !== bookId) {
    const idx = withoutMoving.findIndex((b) => b.id === beforeBookId);
    if (idx >= 0) {
      const next = [...withoutMoving];
      next.splice(idx, 0, updatedBook);
      return next;
    }
  }

  return [...withoutMoving, updatedBook];
}

/**
 * Removes a shelf while preserving every book on it by moving them to the
 * default shelf (`null`) or the first remaining shelf if specified.
 */
export function removeShelfPreserveBooks(
  data: LibraryWorkspaceData,
  shelfId: string,
  fallbackShelfId: string | null = null
): LibraryWorkspaceData {
  const nextShelves = (data.shelves || []).filter((s) => s.id !== shelfId);
  const resolvedFallback =
    fallbackShelfId && nextShelves.some((s) => s.id === fallbackShelfId)
      ? fallbackShelfId
      : null;

  return {
    ...data,
    shelves: nextShelves,
    books: data.books.map((b) =>
      b.shelfId === shelfId ? { ...b, shelfId: resolvedFallback } : b
    ),
  };
}

/**
 * Computes deterministic physical spine dimensions for classic bookshelf rendering.
 */
export function computeSpineDimensions(book: LibraryBook): {
  heightPx: number;
  widthPx: number;
} {
  const h = hashSeed(book.id || book.title);
  const heightPx = 196 + (h % 34); // 196px .. 229px
  const unitsFactor = Math.min(20, Math.floor(Math.max(1, book.totalUnits || 20) / 25));
  const widthPx = Math.min(54, Math.max(36, 36 + unitsFactor)); // 36px .. 54px
  return { heightPx, widthPx };
}
