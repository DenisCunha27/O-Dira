import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckSquare,
  FileCode2,
  FileDown,
  FileText,
  Square,
  X,
} from 'lucide-react';
import type { VaultNote } from '../../../../../core/types/vault';
import { computeDocumentStats } from '../../../../../shared/utils/craftLogic';
import {
  compileChaptersToDocxBlob,
  compileChaptersToMarkdown,
  compileChaptersToPdfBlob,
} from '../../../../../shared/utils/literaryLogic';
import { triggerBlobDownload } from '../../../../../core/store/blobDb';
import { triggerFileDownload } from '../../../../../core/store/vaultDb';
import { AccessibleTooltip } from '../../../../../shared/ui';

interface DocumentsCompilerModalProps {
  open: boolean;
  docs: VaultNote[];
  defaultTitle?: string;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function DocumentsCompilerModal({
  open,
  docs,
  defaultTitle = 'Obra Compilada',
  onClose,
  onNotify,
}: DocumentsCompilerModalProps) {
  const [orderedIds, setOrderedIds] = useState<string[]>(() => docs.map((d) => d.id));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(docs.map((d) => d.id)));
  const [bookTitle, setBookTitle] = useState(defaultTitle);
  const [author, setAuthor] = useState('');
  const [includeToc, setIncludeToc] = useState(true);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | 'md' | null>(null);
  const knownDocIdsRef = useRef<Set<string>>(new Set(docs.map((d) => d.id)));
  const wasOpenRef = useRef<boolean>(open);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open) return;

    const currentIds = docs.map((d) => d.id);
    const currentSet = new Set(currentIds);
    const newlyAdded = currentIds.filter((id) => !knownDocIdsRef.current.has(id));
    knownDocIdsRef.current = currentSet;

    if (justOpened) {
      setBookTitle(defaultTitle);
    }
    setOrderedIds((prev) => {
      const kept = prev.filter((id) => currentSet.has(id));
      const keptSet = new Set(kept);
      const missing = currentIds.filter((id) => !keptSet.has(id));
      return missing.length > 0 || kept.length !== prev.length ? [...kept, ...missing] : prev;
    });
    setSelectedIds((prev) => {
      const next = new Set<string>();
      for (const id of prev) {
        if (currentSet.has(id)) next.add(id);
      }
      for (const id of newlyAdded) {
        next.add(id);
      }
      if (justOpened && next.size === 0 && currentIds.length > 0) {
        currentIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }, [open, docs, defaultTitle]);

  const orderedDocs = useMemo(() => {
    const byId = new Map(docs.map((d) => [d.id, d]));
    const list: VaultNote[] = [];
    const seen = new Set<string>();
    for (const id of orderedIds) {
      const d = byId.get(id);
      if (d) {
        list.push(d);
        seen.add(id);
      }
    }
    for (const d of docs) {
      if (!seen.has(d.id)) list.push(d);
    }
    return list;
  }, [docs, orderedIds]);

  const selectedChapters = useMemo(
    () => orderedDocs.filter((d) => selectedIds.has(d.id)),
    [orderedDocs, selectedIds]
  );

  const totalStats = useMemo(() => {
    return selectedChapters.reduce(
      (acc, ch) => {
        const st = computeDocumentStats(ch.title, ch.blocks);
        return {
          words: acc.words + st.words,
          minutes: acc.minutes + st.readingMinutes,
        };
      },
      { words: 0, minutes: 0 }
    );
  }, [selectedChapters]);

  if (!open) return null;

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const ids = orderedDocs.map((d) => d.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const copy = [...ids];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setOrderedIds(copy);
  };

  const safeSlug = (bookTitle.trim() || 'obra-compilada')
    .replace(/[\\/:*?"<>|]/g, '-')
    .slice(0, 60);

  const handleCompile = async (format: 'pdf' | 'docx' | 'md') => {
    if (selectedChapters.length === 0) {
      onNotify('Selecione ao menos um capítulo para compilar.');
      return;
    }
    setExportingFormat(format);
    try {
      const opts = {
        bookTitle: bookTitle.trim() || 'Obra Compilada',
        author: author.trim(),
        includeToc,
        chapters: selectedChapters,
      };
      if (format === 'md') {
        const md = compileChaptersToMarkdown(opts);
        triggerFileDownload(`${safeSlug}.md`, md, 'text/markdown;charset=utf-8');
        onNotify(`Manuscrito compilado em .md (${selectedChapters.length} capítulos).`);
      } else if (format === 'docx') {
        const blob = await compileChaptersToDocxBlob(opts);
        triggerBlobDownload(`${safeSlug}.docx`, blob);
        onNotify(`Manuscrito compilado em .docx (${selectedChapters.length} capítulos).`);
      } else {
        const { blob, pageCount } = await compileChaptersToPdfBlob(opts);
        triggerBlobDownload(`${safeSlug}.pdf`, blob);
        onNotify(`PDF editorial compilado (${pageCount} páginas).`);
      }
      onClose();
    } catch {
      onNotify('Erro ao compilar manuscrito.');
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compilador Editorial"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-2xl rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl flex flex-col max-h-[88vh] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--cg-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--cg-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--cg-ink)]">Compilador Editorial</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar compilador"
            className="p-1 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto flex-1">
          <div className="grid sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--cg-ink-muted)]">Título da Obra</span>
              <input
                type="text"
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="Ex.: Crônicas do Éter"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--cg-ink-muted)]">Autor(a)</span>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Nome de exibição na capa"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--cg-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={includeToc}
                onChange={(e) => setIncludeToc(e.target.checked)}
                className="accent-[var(--cg-accent)]"
              />
              <span>Incluir Sumário (TOC)</span>
            </label>
            <div className="flex items-center gap-2 text-[11px] text-[var(--cg-ink-muted)]">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(orderedDocs.map((d) => d.id)))}
                className="hover:text-[var(--cg-ink)]"
              >
                Marcar todos
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="hover:text-[var(--cg-ink)]"
              >
                Limpar
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] divide-y divide-[var(--cg-border)] max-h-64 overflow-y-auto">
            {orderedDocs.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--cg-ink-muted)]">
                Nenhum capítulo encontrado neste espaço.
              </div>
            ) : (
              orderedDocs.map((doc, idx) => {
                const checked = selectedIds.has(doc.id);
                const stats = computeDocumentStats(doc.title, doc.blocks);
                return (
                  <div
                    key={doc.id}
                    className={`flex items-center gap-2 px-3 py-2 text-xs ${
                      checked ? 'bg-white/[0.02]' : 'opacity-55'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleId(doc.id)}
                      aria-label={checked ? `Desmarcar ${doc.title}` : `Marcar ${doc.title}`}
                      className="text-[var(--cg-accent-text)] shrink-0"
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4 text-[var(--cg-ink-muted)]" />
                      )}
                    </button>
                    <FileText className="w-3.5 h-3.5 shrink-0 text-[var(--cg-ink-muted)]" />
                    <span className="flex-1 min-w-0 truncate font-medium text-[var(--cg-ink)]">
                      {doc.title || 'Sem título'}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                      {stats.words} pal.
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <AccessibleTooltip content="Mover capítulo para cima" side="top">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveItem(idx, -1)}
                          aria-label={`Mover ${doc.title} para cima`}
                          className="p-1 rounded hover:bg-white/[0.06] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                      <AccessibleTooltip content="Mover capítulo para baixo" side="top">
                        <button
                          type="button"
                          disabled={idx === orderedDocs.length - 1}
                          onClick={() => moveItem(idx, 1)}
                          aria-label={`Mover ${doc.title} para baixo`}
                          className="p-1 rounded hover:bg-white/[0.06] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[var(--cg-border)] bg-[var(--cg-surface-soft)] flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
            {selectedChapters.length} cap. · {totalStats.words.toLocaleString('pt-BR')} palavras
          </div>
          <div className="flex items-center gap-2">
            <AccessibleTooltip content="Exporta pacote Markdown compatível com Obsidian preservando [[wiki-links]] e YAML." side="top">
              <button
                type="button"
                disabled={Boolean(exportingFormat)}
                onClick={() => void handleCompile('md')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] hover:border-[var(--cg-accent)] text-xs font-medium text-[var(--cg-ink)] whitespace-nowrap shrink-0"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>.MD</span>
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Exporta manuscrito em Word (.docx) com quebra de página por capítulo." side="top">
              <button
                type="button"
                disabled={Boolean(exportingFormat)}
                onClick={() => void handleCompile('docx')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] hover:border-[var(--cg-accent)] text-xs font-medium text-[var(--cg-ink)] whitespace-nowrap shrink-0"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>.DOCX</span>
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Gera PDF editorial formatado com página de rosto, sumário e numeração." side="top">
              <button
                type="button"
                disabled={Boolean(exportingFormat)}
                onClick={() => void handleCompile('pdf')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-xs font-medium text-white whitespace-nowrap shrink-0"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{exportingFormat === 'pdf' ? 'Gerando...' : 'Compilar .PDF'}</span>
              </button>
            </AccessibleTooltip>
          </div>
        </div>
      </div>
    </div>
  );
}
