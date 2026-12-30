import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Check,
  Clock,
  Copy,
  FilePenLine,
  FilePlus2,
  Highlighter,
  Library,
  Quote,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  LibraryBook,
  LibrarySubTool,
  LibraryWorkspaceData,
} from '../../core/types/vault';
import { computeBookProgress } from '../../shared/utils/craftLogic';
import { AccessibleTooltip } from '../../shared/ui';
import {
  collectAllLibraryHighlights,
  computeLibraryStats,
  estimateRemainingMinutes,
  formatRemainingTime,
  pickHeroReadingBook,
  pickResurfacedHighlight,
} from './libraryHelpers';

export interface LibraryHomeViewProps {
  data: LibraryWorkspaceData;
  onSelectTool: (tool: LibrarySubTool) => void;
  onOpenBook: (bookId: string, page?: number) => void;
  onTriggerImport: () => void;
  onExtractExcerptToNote?: (bookTitle: string, excerpt: string) => void;
  onNotify: (msg: string) => void;
}

function getTodaySeed(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function LibraryHomeView({
  data,
  onSelectTool,
  onOpenBook,
  onTriggerImport,
  onExtractExcerptToNote,
  onNotify,
}: LibraryHomeViewProps) {
  const [shuffleOffset, setShuffleOffset] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const stats = useMemo(() => computeLibraryStats(data), [data]);
  const heroBook = useMemo(() => pickHeroReadingBook(data.books), [data.books]);
  const allHighlights = useMemo(
    () => collectAllLibraryHighlights(data.books),
    [data.books]
  );

  const daySeed = useMemo(() => getTodaySeed(), []);
  const dailyHighlight = useMemo(
    () => pickResurfacedHighlight(allHighlights, daySeed, shuffleOffset),
    [allHighlights, daySeed, shuffleOffset]
  );

  const readingQueue = useMemo(
    () =>
      data.books
        .filter((b) => b.status === 'quero_ler' && b.id !== heroBook?.id)
        .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
        .slice(0, 6),
    [data.books, heroBook?.id]
  );

  const otherActiveOrCompleted = useMemo(
    () =>
      data.books
        .filter((b) => b.id !== heroBook?.id && b.status !== 'quero_ler')
        .sort((a, b) =>
          (b.lastReadAt || b.addedAt).localeCompare(a.lastReadAt || a.addedAt)
        )
        .slice(0, 6),
    [data.books, heroBook?.id]
  );

  const handleCopyQuote = async (id: string, text: string, bookTitle: string) => {
    const formatted = `"${text}" — ${bookTitle}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
      onNotify('Citação copiada para a área de transferência.');
    } catch {
      onNotify('Não foi possível copiar a citação.');
    }
  };

  const heroProgress = heroBook
    ? heroBook.status === 'quero_ler' && heroBook.currentUnit <= 1
      ? 0
      : computeBookProgress(heroBook)
    : 0;
  const heroRemMin = heroBook ? estimateRemainingMinutes(heroBook) : null;

  return (
    <div className="h-full overflow-y-auto px-4 py-4 sm:px-6 sm:py-6 md:px-8 md:py-7">
      <div className="max-w-6xl mx-auto space-y-6 pb-20 md:pb-6 odira-view-enter">
        {/* Editorial Single-Row Header */}
        <header className="odira-plain-header flex flex-wrap items-end justify-between gap-3 bg-transparent">
          <div className="space-y-0.5 sm:space-y-1 min-w-0">
            <h1 className="font-editorial text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[var(--cg-ink)]">
              Minha <span className="text-[#818CF8]">Biblioteca</span>
            </h1>
            <p className="text-[11px] sm:text-sm text-[var(--cg-ink-muted)] font-mono tabular-nums">
              {stats.totalBooks} {stats.totalBooks === 1 ? 'livro' : 'livros'} · {stats.readingCount}{' '}
              lendo · {stats.totalHighlights + stats.totalBookmarks}{' '}
              {stats.totalHighlights + stats.totalBookmarks === 1 ? 'destaque' : 'destaques'} ·{' '}
              {stats.shelvesCount} {stats.shelvesCount === 1 ? 'estante' : 'estantes'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <AccessibleTooltip content="Explorar estantes e leitor" side="bottom">
              <button
                type="button"
                onClick={() => onSelectTool('estante')}
                aria-label="Abrir estantes"
                className="h-9 px-3 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#818CF8]/60 text-xs font-medium text-[var(--cg-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Library className="w-3.5 h-3.5 text-[#818CF8]" />
                <span className="hidden sm:inline">Estantes</span>
              </button>
            </AccessibleTooltip>

            <AccessibleTooltip content="Abrir caderno de destaques e citações" side="bottom">
              <button
                type="button"
                onClick={() => onSelectTool('anotacoes')}
                aria-label="Abrir caderno de destaques"
                className="h-9 px-3 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#818CF8]/60 text-xs font-medium text-[var(--cg-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Highlighter className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span className="hidden sm:inline">Destaques</span>
              </button>
            </AccessibleTooltip>

            <AccessibleTooltip content="Abrir Editor PDF dedicado" side="bottom">
              <button
                type="button"
                onClick={() => onSelectTool('editor_pdf')}
                aria-label="Abrir Editor PDF"
                className="h-9 px-3 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--accent-primary)] text-xs font-medium text-[var(--cg-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FilePenLine className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span className="hidden sm:inline">Editor PDF</span>
              </button>
            </AccessibleTooltip>

            <AccessibleTooltip content="Importar PDF, EPUB, TXT ou Markdown" side="bottom">
              <button
                type="button"
                onClick={onTriggerImport}
                aria-label="Importar livro"
                className="h-9 px-3.5 rounded-xl bg-[#818CF8] hover:brightness-110 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-[transform,opacity] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar</span>
              </button>
            </AccessibleTooltip>
          </div>
        </header>

        {/* Empty State when library has 0 books */}
        {data.books.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-[var(--cg-border)] bg-[var(--cg-surface)]/60 p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#818CF8]/15 border border-[#818CF8]/35 text-[#818CF8] flex items-center justify-center">
              <BookMarked className="w-7 h-7" />
            </div>
            <div className="space-y-1 max-w-md">
              <h2 className="text-base sm:text-lg font-semibold text-[var(--cg-ink)]">
                Sua estante digital está pronta
              </h2>
              <p className="text-xs sm:text-sm text-[var(--cg-ink-muted)] leading-relaxed">
                Importe PDFs, EPUBs, Markdown ou textos para ler com temas confortáveis, grifar
                trechos e enviar citações direto para o Estúdio Literário.
              </p>
            </div>
            <button
              type="button"
              onClick={onTriggerImport}
              aria-label="Importar primeiro livro"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#818CF8] hover:brightness-110 text-white text-xs font-semibold transition-[transform,opacity] active:scale-[0.98] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Importar primeiro livro</span>
            </button>
          </section>
        ) : (
          <>
            {/* Top Bento: Hero "Lendo Agora" + Readwise "Destaque do Dia" */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Hero "Lendo Agora" Card */}
              {heroBook && (
                <article
                  data-testid="library-hero-reading"
                  className="lg:col-span-7 rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden flex flex-col sm:flex-row shadow-sm hover:border-[#818CF8]/55 transition-colors"
                >
                  {/* Cover */}
                  <div className="sm:w-44 md:w-48 shrink-0 p-4 flex items-center justify-center bg-[var(--cg-surface-soft)] relative overflow-hidden">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 opacity-25 pointer-events-none"
                      style={{
                        background: `radial-gradient(circle at 50% 45%, ${heroBook.coverColor || '#818CF8'}, transparent 72%)`,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => onOpenBook(heroBook.id)}
                      aria-label={`Continuar lendo ${heroBook.title}`}
                      className="relative w-28 sm:w-32 aspect-[2/3] rounded-xl overflow-hidden border border-white/15 shadow-xl hover:scale-[1.03] transition-transform cursor-pointer"
                    >
                      {heroBook.coverDataUrl ? (
                        <img
                          src={heroBook.coverDataUrl}
                          alt={heroBook.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className="w-full h-full p-3 flex flex-col justify-between text-left"
                          style={{
                            background: `linear-gradient(155deg, ${heroBook.coverColor || '#818CF8'} 0%, #0E1116 100%)`,
                          }}
                        >
                          <span className="text-[9px] font-mono uppercase tracking-wider text-white/65">
                            {heroBook.format}
                          </span>
                          <span className="font-editorial text-xs font-bold text-white line-clamp-4 leading-snug">
                            {heroBook.title}
                          </span>
                        </div>
                      )}
                    </button>
                  </div>

                  {/* Hero Reading Details */}
                  <div className="flex-1 min-w-0 p-4 sm:p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-[#818CF8]/15 text-[#818CF8] border border-[#818CF8]/30">
                          <BookOpen className="w-3 h-3" />
                          <span>{heroBook.status === 'lendo' ? 'Lendo Agora' : 'Aberto Recentemente'}</span>
                        </span>
                        <span className="text-[10px] font-mono uppercase text-[var(--cg-ink-muted)]">
                          {heroBook.format}
                        </span>
                      </div>

                      <h2 className="font-editorial text-lg sm:text-xl font-bold text-[var(--cg-ink)] leading-tight line-clamp-2">
                        {heroBook.title}
                      </h2>
                      {heroBook.author && (
                        <p className="text-xs text-[var(--cg-ink-muted)] truncate">
                          {heroBook.author}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3">
                      {/* Apple Books Progress Strip */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                          <span className="text-[var(--cg-ink)] font-semibold">
                            {heroProgress}% · {heroBook.format === 'pdf' ? 'Pág.' : 'Cap.'}{' '}
                            {heroBook.currentUnit}/{heroBook.totalUnits}
                          </span>
                          {heroRemMin !== null && (
                            <span className="inline-flex items-center gap-1 text-[var(--cg-ink-muted)]">
                              <Clock className="w-3 h-3 text-[#818CF8]" />
                              <span>{formatRemainingTime(heroRemMin)}</span>
                            </span>
                          )}
                        </div>
                        <div className="h-2 rounded-full bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]/60 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#818CF8] to-[#A78BFA] transition-[width] duration-300"
                            style={{ width: `${heroProgress}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
                          {heroBook.annotations.length} grifos · {heroBook.bookmarks.length} marcadores
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenBook(heroBook.id)}
                          aria-label={`Continuar lendo ${heroBook.title}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#818CF8] hover:brightness-110 text-white text-xs font-semibold transition-[transform,opacity] active:scale-[0.98] cursor-pointer"
                        >
                          <span>Continuar Lendo</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )}

              {/* Readwise "Destaque do Dia" Resurfacing Card */}
              <article
                data-testid="library-daily-highlight"
                className="lg:col-span-5 rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span>Destaque do Dia</span>
                  </div>
                  {allHighlights.length > 1 && (
                    <AccessibleTooltip content="Sortear outro destaque" side="left">
                      <button
                        type="button"
                        onClick={() => setShuffleOffset((n) => n + 1)}
                        aria-label="Sortear outro destaque"
                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  )}
                </div>

                {dailyHighlight ? (
                  <>
                    <div
                      className="pl-3.5 border-l-2 space-y-2 my-auto"
                      style={{ borderColor: dailyHighlight.color }}
                    >
                      <blockquote className="font-editorial text-sm sm:text-[15px] text-[var(--cg-ink)] leading-relaxed line-clamp-5">
                        &ldquo;{dailyHighlight.text}&rdquo;
                      </blockquote>
                      {dailyHighlight.note && (
                        <p className="text-xs text-[var(--cg-ink-muted)] italic line-clamp-2">
                          {dailyHighlight.note}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[var(--cg-border)]/70 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                          {dailyHighlight.bookTitle}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
                          {dailyHighlight.bookFormat === 'pdf' ? 'Pág.' : 'Cap.'} {dailyHighlight.page}
                          {dailyHighlight.bookAuthor ? ` · ${dailyHighlight.bookAuthor}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <AccessibleTooltip content="Abrir no livro nesta página" side="top">
                          <button
                            type="button"
                            onClick={() => onOpenBook(dailyHighlight.bookId, dailyHighlight.page)}
                            aria-label={`Abrir ${dailyHighlight.bookTitle} na página ${dailyHighlight.page}`}
                            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[#818CF8] hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>

                        {onExtractExcerptToNote && (
                          <AccessibleTooltip content="Enviar trecho para Literário → Manuscrito" side="top">
                            <button
                              type="button"
                              onClick={() =>
                                onExtractExcerptToNote(
                                  dailyHighlight.bookTitle,
                                  dailyHighlight.note
                                    ? `${dailyHighlight.text}\n\nNota: ${dailyHighlight.note}`
                                    : dailyHighlight.text
                                )
                              }
                              aria-label="Enviar destaque para o Manuscrito"
                              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-emerald-400 hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                            >
                              <FilePlus2 className="w-3.5 h-3.5" />
                            </button>
                          </AccessibleTooltip>
                        )}

                        <AccessibleTooltip content="Copiar citação" side="top">
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyQuote(
                                dailyHighlight.id,
                                dailyHighlight.text,
                                dailyHighlight.bookTitle
                              )
                            }
                            aria-label="Copiar citação"
                            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                          >
                            {copiedId === dailyHighlight.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </AccessibleTooltip>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-6 gap-2 text-[var(--cg-ink-muted)]">
                    <Quote className="w-6 h-6 opacity-35" />
                    <p className="text-xs max-w-[220px]">
                      Grife trechos ou adicione marcadores durante a leitura para revê-los aqui todos os dias.
                    </p>
                  </div>
                )}
              </article>
            </div>

            {/* Dynamic Stat Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { label: 'Lendo', value: stats.readingCount, accent: '#818CF8', action: () => onSelectTool('estante') },
                { label: 'Fila de Leitura', value: stats.toReadCount, accent: '#38BDF8', action: () => onSelectTool('estante') },
                { label: 'Concluídos', value: stats.completedCount, accent: '#34D399', action: () => onSelectTool('estante') },
                {
                  label: 'Destaques',
                  value: stats.totalHighlights + stats.totalBookmarks,
                  accent: '#F59E0B',
                  action: () => onSelectTool('anotacoes'),
                },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={s.action}
                  className="rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#818CF8]/50 px-3.5 py-3 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--cg-ink-muted)]">
                    {s.label}
                  </div>
                  <div
                    className="text-xl sm:text-2xl font-mono font-bold tabular-nums mt-0.5"
                    style={{ color: s.accent }}
                  >
                    {s.value}
                  </div>
                </button>
              ))}
            </div>

            {/* Fila de Leitura (Inbox) */}
            {readingQueue.length > 0 && (
              <BookShelfRow
                title="Fila de Leitura"
                count={stats.toReadCount}
                books={readingQueue}
                onOpenBook={onOpenBook}
                onSeeAll={() => onSelectTool('estante')}
              />
            )}

            {/* Outras Leituras & Concluídos */}
            {otherActiveOrCompleted.length > 0 && (
              <BookShelfRow
                title="Na Estante & Concluídos"
                count={stats.completedCount + Math.max(0, stats.readingCount - 1)}
                books={otherActiveOrCompleted}
                onOpenBook={onOpenBook}
                onSeeAll={() => onSelectTool('estante')}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function BookShelfRow({
  title,
  count,
  books,
  onOpenBook,
  onSeeAll,
}: {
  title: string;
  count: number;
  books: LibraryBook[];
  onOpenBook: (bookId: string) => void;
  onSeeAll: () => void;
}) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
            {title}
          </h3>
          <span className="text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]/75">
            ({count})
          </span>
        </div>
        <button
          type="button"
          onClick={onSeeAll}
          className="text-xs font-medium text-[#818CF8] hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <span>Ver estante</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
        {books.map((book) => {
          const pct =
            book.status === 'quero_ler' && book.currentUnit <= 1
              ? 0
              : computeBookProgress(book);
          const remMin = estimateRemainingMinutes(book);
          return (
            <button
              key={book.id}
              type="button"
              onClick={() => onOpenBook(book.id)}
              aria-label={`Abrir ${book.title}`}
              className="group text-left flex flex-col gap-1.5 cursor-pointer"
            >
              <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden border border-[var(--cg-border)] group-hover:border-[#818CF8] transition-all shadow-sm group-hover:-translate-y-0.5 bg-[var(--cg-surface-soft)]">
                {book.coverDataUrl ? (
                  <img
                    src={book.coverDataUrl}
                    alt={book.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full p-2.5 flex flex-col justify-between"
                    style={{
                      background: `linear-gradient(155deg, ${book.coverColor || '#818CF8'} 0%, #0E1116 100%)`,
                    }}
                  >
                    <span className="text-[9px] font-mono uppercase text-white/60">
                      {book.format}
                    </span>
                    <span className="font-editorial text-xs font-semibold text-white line-clamp-4 leading-snug">
                      {book.title}
                    </span>
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 pt-5 pb-1.5 px-2 bg-gradient-to-t from-black/80 via-black/30 to-transparent">
                  <div className="flex items-center justify-between text-[9px] font-mono tabular-nums text-white/85 mb-0.5">
                    <span>{pct}%</span>
                    {remMin !== null && <span className="truncate">{formatRemainingTime(remMin)}</span>}
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#818CF8]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="text-xs font-medium text-[var(--cg-ink)] truncate">
                {book.title}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
