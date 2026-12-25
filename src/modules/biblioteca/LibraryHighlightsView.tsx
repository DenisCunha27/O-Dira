import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  Bookmark,
  BookOpen,
  Check,
  Copy,
  FileDown,
  FilePlus2,
  Highlighter,
  Languages,
  Quote,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { LibraryWorkspaceData } from '../../core/types/vault';
import { triggerFileDownload } from '../../core/store/vaultDb';
import { AccessibleTooltip } from '../../shared/ui';
import {
  collectAllLibraryHighlights,
  exportHighlightsMarkdown,
  filterLibraryHighlights,
  type UnifiedLibraryHighlight,
} from './libraryHelpers';

export interface LibraryHighlightsViewProps {
  data: LibraryWorkspaceData;
  onUpdateData: (updater: (prev: LibraryWorkspaceData) => LibraryWorkspaceData) => void;
  onOpenBookAtPage: (bookId: string, page: number) => void;
  onExtractExcerptToNote?: (bookTitle: string, excerpt: string) => void;
  onSaveWordToDictionary?: (payload: {
    word: string;
    pos: string;
    translation: string;
    notes: string;
    root?: string;
    example?: string;
  }) => void;
  onNotify: (msg: string) => void;
}

const SWATCH_COLORS = ['#60A5FA', '#F59E0B', '#34D399', '#F472B6', '#A78BFA', '#3B82F6', '#EF4444'];

export function LibraryHighlightsView({
  data,
  onUpdateData,
  onOpenBookAtPage,
  onExtractExcerptToNote,
  onSaveWordToDictionary,
  onNotify,
}: LibraryHighlightsViewProps) {
  const [query, setQuery] = useState('');
  const [bookId, setBookId] = useState('all');
  const [kind, setKind] = useState<'all' | 'annotation' | 'bookmark'>('all');
  const [color, setColor] = useState('all');
  const [sortBy, setSortBy] = useState<'recent' | 'book'>('recent');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const confirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

  const allHighlights = useMemo(
    () => collectAllLibraryHighlights(data.books),
    [data.books]
  );

  const booksWithHighlights = useMemo(() => {
    const ids = new Set(allHighlights.map((h) => h.bookId));
    return data.books.filter((b) => ids.has(b.id));
  }, [allHighlights, data.books]);

  const activeColors = useMemo(() => {
    const used = new Set(allHighlights.map((h) => h.color.toUpperCase()));
    const list = SWATCH_COLORS.filter((hex) => used.has(hex.toUpperCase()));
    return list.length > 0 ? list : SWATCH_COLORS.slice(0, 5);
  }, [allHighlights]);

  const filtered = useMemo(() => {
    const list = filterLibraryHighlights(allHighlights, { query, bookId, kind, color });
    if (sortBy === 'book') {
      return [...list].sort((a, b) => {
        const cmp = a.bookTitle.localeCompare(b.bookTitle, 'pt-BR');
        return cmp !== 0 ? cmp : a.page - b.page;
      });
    }
    return list;
  }, [allHighlights, bookId, color, kind, query, sortBy]);

  const handleExportMd = () => {
    const md = exportHighlightsMarkdown(filtered, 'Caderno de Destaques — Biblioteca');
    triggerFileDownload('caderno-destaques.md', md, 'text/markdown;charset=utf-8');
    onNotify(`${filtered.length} destaque(s) exportado(s) em Markdown.`);
  };

  const handleCopy = async (item: UnifiedLibraryHighlight) => {
    const text = item.note
      ? `"${item.text}"\nNota: ${item.note}\n— ${item.bookTitle} (${item.bookFormat === 'pdf' ? 'Pág.' : 'Cap.'} ${item.page})`
      : `"${item.text}" — ${item.bookTitle} (${item.bookFormat === 'pdf' ? 'Pág.' : 'Cap.'} ${item.page})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((p) => (p === item.id ? null : p)), 1800);
      onNotify('Destaque copiado.');
    } catch {
      onNotify('Não foi possível copiar o destaque.');
    }
  };

  const handleDeleteClick = (item: UnifiedLibraryHighlight) => {
    if (confirmDeleteId !== item.id) {
      setConfirmDeleteId(item.id);
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = window.setTimeout(() => {
        confirmTimerRef.current = null;
        setConfirmDeleteId(null);
      }, 3200);
      return;
    }

    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
    setConfirmDeleteId(null);
    onUpdateData((prev) => ({
      ...prev,
      books: prev.books.map((b) => {
        if (b.id !== item.bookId) return b;
        return item.kind === 'annotation'
          ? { ...b, annotations: b.annotations.filter((a) => a.id !== item.id) }
          : { ...b, bookmarks: b.bookmarks.filter((bm) => bm.id !== item.id) };
      }),
    }));
    onNotify(item.kind === 'annotation' ? 'Grifo removido.' : 'Marcador removido.');
  };

  const handleSendToDictionary = (item: UnifiedLibraryHighlight) => {
    if (!onSaveWordToDictionary) return;
    const rawTerm = item.text.trim().split(/\s+/).slice(0, 3).join(' ').replace(/[.,;:!?"""'']/g, '');
    const word = rawTerm || item.bookTitle;
    onSaveWordToDictionary({
      word,
      pos: 'termo',
      translation: item.note || item.text.slice(0, 120),
      notes: `Extraído de "${item.bookTitle}" (${item.bookFormat === 'pdf' ? 'Pág.' : 'Cap.'} ${item.page})`,
      example: item.text,
    });
  };

  const hasActiveFilters = Boolean(query.trim() || bookId !== 'all' || kind !== 'all' || color !== 'all');

  return (
    <div className="h-full flex flex-col overflow-hidden bg-transparent">
      {/* Compact Single-Line 46px Toolbar */}
      <div className="h-12 px-3 sm:px-5 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto no-scrollbar">
        <div className="relative flex-1 min-w-[140px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar citações e notas..."
            aria-label="Buscar destaques e citações"
            className="w-full h-8 pl-8 pr-3 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[#818CF8]"
          />
        </div>

        {/* Kind Filter Pills */}
        <div
          role="tablist"
          aria-label="Tipo de destaque"
          className="inline-flex items-center p-0.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] shrink-0"
        >
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'annotation', label: 'Grifos' },
              { id: 'bookmark', label: 'Marcadores' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={kind === opt.id}
              onClick={() => setKind(opt.id)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                kind === opt.id
                  ? 'bg-[#818CF8] text-white'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Book Filter */}
        {booksWithHighlights.length > 0 && (
          <select
            value={bookId}
            onChange={(e) => setBookId(e.target.value)}
            aria-label="Filtrar por livro"
            className="h-8 px-2 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] max-w-[160px] shrink-0"
          >
            <option value="all">Todos os livros</option>
            {booksWithHighlights.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        )}

        {/* Color Swatches */}
        <div className="hidden md:flex items-center gap-1 px-1 shrink-0" role="group" aria-label="Filtrar por cor">
          {activeColors.map((hex) => {
            const active = color.toLowerCase() === hex.toLowerCase();
            return (
              <AccessibleTooltip key={hex} content={active ? 'Limpar filtro de cor' : `Filtrar cor ${hex}`} side="bottom">
                <button
                  type="button"
                  onClick={() => setColor((prev) => (prev.toLowerCase() === hex.toLowerCase() ? 'all' : hex))}
                  aria-label={`Filtrar por cor ${hex}`}
                  aria-pressed={active}
                  className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                    active ? 'border-white scale-125 ring-2 ring-[#818CF8]/60' : 'border-white/25 hover:scale-110'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              </AccessibleTooltip>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-1 shrink-0">
          {hasActiveFilters && (
            <AccessibleTooltip content="Limpar filtros" side="bottom">
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setBookId('all');
                  setKind('all');
                  setColor('all');
                }}
                aria-label="Limpar filtros de destaques"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          )}

          <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)] px-1">
            {filtered.length}
          </span>

          <AccessibleTooltip
            content={sortBy === 'recent' ? 'Ordenado por mais recentes (clicar p/ ordenar por livro)' : 'Ordenado por livro e página (clicar p/ mais recentes)'}
            side="bottom"
          >
            <button
              type="button"
              onClick={() => setSortBy((s) => (s === 'recent' ? 'book' : 'recent'))}
              aria-label="Alternar ordenação dos destaques"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
            >
              <ArrowDownUp className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Exportar destaques filtrados em Markdown (.md)" side="bottom">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportMd}
              aria-label="Exportar destaques em Markdown"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[#818CF8] text-[var(--cg-ink)] disabled:opacity-40 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Highlights Cards Grid */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 pb-20 md:pb-6">
        {allHighlights.length === 0 ? (
          <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center gap-3 max-w-sm mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] flex items-center justify-center">
              <Quote className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[var(--cg-ink)]">
                Nenhum destaque salvo ainda
              </h2>
              <p className="text-xs text-[var(--cg-ink-muted)] leading-relaxed">
                Abra um livro na aba Estantes para grifar trechos, registrar notas marginais e
                marcar páginas — tudo aparece unificado aqui.
              </p>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-xs text-[var(--cg-ink-muted)]">
            Nenhum destaque corresponde aos filtros selecionados.
          </div>
        ) : (
          <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filtered.map((item) => {
              const isConfirming = confirmDeleteId === item.id;
              return (
                <article
                  key={`${item.kind}_${item.bookId}_${item.id}`}
                  className="group rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#818CF8]/55 overflow-hidden flex flex-col transition-colors"
                >
                  {/* Colored Top Accent Strip */}
                  <div className="h-1 w-full" style={{ backgroundColor: item.color }} />

                  <div className="p-4 flex-1 flex flex-col gap-3">
                    {/* Book Attribution + Page Pill */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                          {item.bookTitle}
                        </div>
                        {item.bookAuthor && (
                          <div className="text-[10.5px] text-[var(--cg-ink-muted)] truncate">
                            {item.bookAuthor}
                          </div>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] shrink-0">
                        {item.kind === 'bookmark' ? (
                          <Bookmark className="w-2.5 h-2.5" style={{ color: item.color }} />
                        ) : (
                          <Highlighter className="w-2.5 h-2.5" style={{ color: item.color }} />
                        )}
                        <span>
                          {item.bookFormat === 'pdf' ? 'Pág.' : 'Cap.'} {item.page}
                        </span>
                      </span>
                    </div>

                    {/* Quote + Marginal Note */}
                    <div className="space-y-2 flex-1">
                      <blockquote
                        className="pl-3 border-l-2 font-editorial text-xs sm:text-[13px] text-[var(--cg-ink)] leading-relaxed whitespace-pre-wrap break-words"
                        style={{ borderColor: item.color }}
                      >
                        {item.text}
                      </blockquote>
                      {item.note && (
                        <p className="text-[11.5px] text-[var(--cg-ink-muted)] bg-[var(--cg-surface-soft)]/70 rounded-lg px-2.5 py-1.5 leading-relaxed">
                          {item.note}
                        </p>
                      )}
                    </div>

                    {/* Icon-First Action Bar */}
                    <div className="pt-2.5 border-t border-[var(--cg-border)]/70 flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)]/75">
                        {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                      </span>

                      <div className="flex items-center gap-0.5">
                        <AccessibleTooltip content="Abrir livro na página exata" side="top">
                          <button
                            type="button"
                            onClick={() => onOpenBookAtPage(item.bookId, item.page)}
                            aria-label={`Abrir ${item.bookTitle} na página ${item.page}`}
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
                                  item.bookTitle,
                                  item.note ? `${item.text}\n\nNota: ${item.note}` : item.text
                                )
                              }
                              aria-label="Enviar trecho para o Manuscrito"
                              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-emerald-400 hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                            >
                              <FilePlus2 className="w-3.5 h-3.5" />
                            </button>
                          </AccessibleTooltip>
                        )}

                        {onSaveWordToDictionary && (
                          <AccessibleTooltip content="Salvar termo no Literário → Dicionário" side="top">
                            <button
                              type="button"
                              onClick={() => handleSendToDictionary(item)}
                              aria-label="Salvar termo no Dicionário Literário"
                              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-amber-400 hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                            >
                              <Languages className="w-3.5 h-3.5" />
                            </button>
                          </AccessibleTooltip>
                        )}

                        <AccessibleTooltip content="Copiar citação" side="top">
                          <button
                            type="button"
                            onClick={() => void handleCopy(item)}
                            aria-label="Copiar citação"
                            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </AccessibleTooltip>

                        <AccessibleTooltip
                          content={isConfirming ? 'Clique novamente para confirmar exclusão' : 'Excluir destaque'}
                          side="top"
                        >
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(item)}
                            aria-label={
                              isConfirming
                                ? `Confirmar exclusão do destaque de ${item.bookTitle}`
                                : `Excluir destaque de ${item.bookTitle}`
                            }
                            className={`h-7 rounded-lg inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                              isConfirming
                                ? 'px-2 bg-rose-500/20 border border-rose-500/50 text-rose-300 text-[10px] font-semibold'
                                : 'w-7 text-[var(--cg-ink-muted)] hover:text-rose-400 hover:bg-[var(--cg-surface-soft)]'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {isConfirming && <span>Confirmar</span>}
                          </button>
                        </AccessibleTooltip>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
