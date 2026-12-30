import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BookMarked,
  CheckSquare,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Printer,
  Square,
} from 'lucide-react';
import type {
  TimelineEvent,
  Universe,
  VaultNote,
  VisualBoardData,
  WorldEntity,
  WorldMap,
} from '../../core/types/vault';
import { computeDocumentStats } from '../../shared/utils/craftLogic';
import { compileChaptersToMarkdown } from '../../shared/utils/literaryLogic';
import {
  exportManuscriptToDocx,
  exportManuscriptToEpub3,
  exportUniverseToZip,
  printBrazilianEditorialPdf,
  type BrazilianPrintSize,
} from '../../services/editorialExportService';
import {
  buildBibleGoogleDocHtml,
  buildManuscriptGoogleDocHtml,
  exportHtmlToGoogleDocs,
} from '../../services/googleDocsExportService';
import { getCategoryMeta } from '../../core/entities/entityRegistry';
import { triggerBlobDownload } from '../../core/store/blobDb';
import { triggerFileDownload } from '../../core/store/vaultDb';
import { Button, Input, Modal, Select } from '../ui';

export type ExportModalMode = 'literario' | 'manuscrito' | 'biblia';

export interface ExportModalProps {
  open: boolean;
  mode?: ExportModalMode;
  universe: Universe;
  chapters: VaultNote[];
  entities: WorldEntity[];
  maps: WorldMap[];
  events: TimelineEvent[];
  visualBoard?: VisualBoardData;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ExportModal({
  open,
  mode = 'manuscrito',
  universe,
  chapters,
  entities,
  maps,
  events,
  visualBoard,
  onClose,
  onNotify,
}: ExportModalProps) {
  const [orderedIds, setOrderedIds] = useState<string[]>(() => chapters.map((c) => c.id));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(chapters.map((c) => c.id)));
  const [bookTitle, setBookTitle] = useState(universe.name || 'Obra Compilada');
  const [author, setAuthor] = useState('');
  const [includeToc, setIncludeToc] = useState(true);
  const [printSize, setPrintSize] = useState<BrazilianPrintSize>('14x21');
  const [busy, setBusy] = useState<string | null>(null);
  const [googleDocUrl, setGoogleDocUrl] = useState<string | null>(null);
  const [googleDocNotice, setGoogleDocNotice] = useState<string | null>(null);

  const entitiesById = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);

  const orderedChapters = useMemo(() => {
    const byId = new Map(chapters.map((c) => [c.id, c]));
    const out: VaultNote[] = [];
    const seen = new Set<string>();
    for (const id of orderedIds) {
      const ch = byId.get(id);
      if (ch) {
        out.push(ch);
        seen.add(id);
      }
    }
    for (const ch of chapters) {
      if (!seen.has(ch.id)) out.push(ch);
    }
    return out;
  }, [chapters, orderedIds]);

  const chosenChapters = useMemo(
    () => orderedChapters.filter((c) => selectedIds.has(c.id)),
    [orderedChapters, selectedIds]
  );

  const totalWords = useMemo(
    () =>
      chosenChapters.reduce(
        (acc, ch) => acc + computeDocumentStats(ch.title, ch.blocks).words,
        0
      ),
    [chosenChapters]
  );

  const safeSlug = (bookTitle.trim() || universe.name || 'obra')
    .replace(/[\\/:*?"<>|]/g, '-')
    .slice(0, 60);

  const move = (idx: number, delta: -1 | 1) => {
    const ids = orderedChapters.map((c) => c.id);
    const target = idx + delta;
    if (target < 0 || target >= ids.length) return;
    const copy = [...ids];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setOrderedIds(copy);
  };

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const runExport = async (
    kind: 'docx' | 'pdf' | 'epub' | 'md' | 'zip' | 'gdocs' | 'bible_md' | 'bible_json' | 'bible_pdf'
  ) => {
    if (
      (kind === 'docx' || kind === 'pdf' || kind === 'epub' || kind === 'md' || (kind === 'gdocs' && mode !== 'biblia')) &&
      chosenChapters.length === 0
    ) {
      onNotify('Selecione ao menos um capítulo para exportar.');
      return;
    }
    setBusy(kind);
    setGoogleDocNotice(null);
    try {
      const opts = {
        bookTitle: bookTitle.trim() || universe.name || 'Obra Compilada',
        author: author.trim(),
        includeToc,
        chapters: chosenChapters,
        entitiesById,
      };
      if (kind === 'gdocs') {
        const isBible = mode === 'biblia';
        const bibleList = entities.filter((e) => e.type !== 'personagem');
        const html = isBible
          ? buildBibleGoogleDocHtml({
              universeName: universe.name,
              entities: bibleList,
              customCategories: universe.customCategories,
            })
          : buildManuscriptGoogleDocHtml(opts);
        const docTitle = isBible ? `Bíblia do Mundo — ${universe.name}` : opts.bookTitle;
        const outcome = await exportHtmlToGoogleDocs({ title: docTitle, htmlContent: html });
        if (outcome.ok && outcome.result) {
          setGoogleDocUrl(outcome.result.webViewLink);
          setGoogleDocNotice(outcome.message);
          onNotify(outcome.message);
          window.open(outcome.result.webViewLink, '_blank', 'noopener,noreferrer');
        } else {
          if (outcome.fallbackHtml) {
            triggerFileDownload(
              `${safeSlug}${isBible ? '-biblia' : ''}-google-docs.html`,
              outcome.fallbackHtml,
              'text/html;charset=utf-8'
            );
          }
          setGoogleDocUrl(null);
          setGoogleDocNotice(outcome.message);
          onNotify(outcome.message);
        }
      } else if (kind === 'bible_md') {
        const bibleList = entities
          .filter((e) => e.type !== 'personagem')
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        const md = [
          `# Bíblia do Mundo — ${universe.name}`,
          '',
          ...bibleList.map((ent) => {
            const cat = getCategoryMeta(ent.type, universe.customCategories);
            const parts = [
              `## ${ent.name} (${cat.label})`,
              ent.summary ? `> ${ent.summary}` : '',
              ...ent.blocks.map((b) => {
                if (b.kind === 'attributes') {
                  return b.items
                    .filter((i) => i.key || i.value)
                    .map((i) => `- **${i.key}:** ${i.value || '—'}`)
                    .join('\n');
                }
                if (b.kind === 'text' || b.kind === 'toggle') {
                  return b.content ? `### ${b.title}\n${b.content}` : '';
                }
                return '';
              }),
            ].filter(Boolean);
            return parts.join('\n\n');
          }),
        ].join('\n\n---\n\n');
        triggerFileDownload(`${safeSlug}-biblia.md`, md, 'text/markdown;charset=utf-8');
        onNotify(`Bíblia exportada em Markdown (${bibleList.length} verbetes).`);
      } else if (kind === 'bible_pdf') {
        const bibleList = entities.filter((e) => e.type !== 'personagem');
        const html = buildBibleGoogleDocHtml({
          universeName: universe.name,
          entities: bibleList,
          customCategories: universe.customCategories,
        });
        const win = window.open('', '_blank', 'noopener,noreferrer');
        if (win) {
          win.document.open();
          win.document.write(html);
          win.document.close();
          setTimeout(() => win.print(), 250);
          onNotify(`Livro da Bíblia pronto para impressão / PDF (${bibleList.length} verbetes).`);
        } else {
          triggerFileDownload(`${safeSlug}-biblia-livro.html`, html, 'text/html;charset=utf-8');
          onNotify('Pop-up bloqueado — baixamos o Livro da Bíblia em HTML imprimível.');
        }
      } else if (kind === 'bible_json') {
        const bibleList = entities.filter((e) => e.type !== 'personagem');
        triggerFileDownload(
          `${safeSlug}-biblia.json`,
          JSON.stringify({ universe: universe.name, entities: bibleList }, null, 2),
          'application/json;charset=utf-8'
        );
        onNotify(`Bíblia exportada em JSON (${bibleList.length} verbetes).`);
      } else if (kind === 'docx') {
        const blob = await exportManuscriptToDocx(opts);
        triggerBlobDownload(`${safeSlug}.docx`, blob);
        onNotify(`DOCX pronto para revisão / KDP (${chosenChapters.length} capítulos).`);
      } else if (kind === 'pdf') {
        printBrazilianEditorialPdf({ ...opts, pageSize: printSize });
        onNotify(`Pré-diagramação BR (${printSize.toUpperCase()}) aberta para salvar em PDF.`);
      } else if (kind === 'epub') {
        const blob = await exportManuscriptToEpub3(opts);
        triggerBlobDownload(`${safeSlug}.epub`, blob);
        onNotify(`EPUB 3 refluível gerado com sumário clicável (${chosenChapters.length} capítulos).`);
      } else if (kind === 'md') {
        const md = compileChaptersToMarkdown(opts);
        triggerFileDownload(`${safeSlug}.md`, md, 'text/markdown;charset=utf-8');
        onNotify(`Markdown compilado (${chosenChapters.length} capítulos).`);
      } else {
        const blob = await exportUniverseToZip({
          universe,
          chapters: orderedChapters,
          entities,
          maps,
          events,
          visualBoard,
        });
        triggerBlobDownload(`${safeSlug}-universo.zip`, blob);
        onNotify('Backup aberto do Universo (.zip) exportado sem lock-in!');
      }
    } catch {
      onNotify('Não foi possível concluir a exportação.');
    } finally {
      setBusy(null);
    }
  };

  const modalTitle =
    mode === 'biblia'
      ? 'Exportação da Bíblia do Mundo'
      : mode === 'literario'
        ? 'Exportação do Estúdio Literário'
        : 'Exportação Editorial BR & Backup Aberto';

  const modalSubtitle =
    mode === 'biblia'
      ? 'Google Docs formatado, Dossiê Markdown, JSON aberto e Backup .ZIP'
      : 'Google Docs, DOCX (KDP), PDF BR (UICLAP / Clube de Autores), EPUB 3 e Universo .ZIP';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {googleDocNotice && (
          <div className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-3 py-2 text-xs flex items-center justify-between gap-2">
            <span className="text-[var(--text-primary)]">{googleDocNotice}</span>
            {googleDocUrl && (
              <a
                href={googleDocUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent-primary)] hover:underline shrink-0"
              >
                <span>Abrir Google Doc</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {mode === 'biblia' ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/40 p-3 text-xs text-[var(--text-secondary)]">
              Serão exportados{' '}
              <strong className="text-[var(--text-primary)]">
                {entities.filter((e) => e.type !== 'personagem').length}
              </strong>{' '}
              verbetes da Bíblia do Mundo de <strong className="text-[var(--text-primary)]">{universe.name}</strong>, ordenados por categoria e nome.
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Button
                variant="primary"
                size="md"
                disabled={busy !== null}
                onClick={() => void runExport('gdocs')}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{busy === 'gdocs' ? 'Criando...' : 'Google Docs'}</span>
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={busy !== null}
                onClick={() => void runExport('bible_pdf')}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Livro PDF</span>
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={busy !== null}
                onClick={() => void runExport('bible_md')}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Dossiê .MD</span>
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={busy !== null}
                onClick={() => void runExport('bible_json')}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>JSON Aberto</span>
              </Button>
            </div>
          </div>
        ) : (
          <>
        <div className="grid sm:grid-cols-3 gap-2.5">
          <label className="space-y-1 text-xs">
            <span className="text-[11px] text-[var(--text-secondary)]">Título da Obra</span>
            <Input
              uiSize="sm"
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-[11px] text-[var(--text-secondary)]">Autor(a)</span>
            <Input
              uiSize="sm"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Nome na folha de rosto"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-[11px] text-[var(--text-secondary)]">Formato PDF BR</span>
            <Select
              uiSize="sm"
              value={printSize}
              onChange={(e) => setPrintSize(e.target.value as BrazilianPrintSize)}
            >
              <option value="14x21">14 × 21 cm (UICLAP / BR)</option>
              <option value="16x23">16 × 23 cm (Clube de Autores)</option>
              <option value="a4">A4 (21 × 29,7 cm)</option>
            </Select>
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={includeToc}
              onChange={(e) => setIncludeToc(e.target.checked)}
              className="accent-[var(--accent-primary)]"
            />
            <span>Incluir Sumário</span>
          </label>
          <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
            {chosenChapters.length} cap. · {totalWords.toLocaleString('pt-BR')} palavras
          </span>
        </div>

        {/* Chapter selection & order */}
        <div className="max-h-48 overflow-y-auto rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] odira-scroll">
          {orderedChapters.length === 0 ? (
            <div className="p-4 text-center text-xs text-[var(--text-secondary)]">
              Nenhum capítulo disponível ainda.
            </div>
          ) : (
            orderedChapters.map((ch, idx) => {
              const checked = selectedIds.has(ch.id);
              return (
                <div
                  key={ch.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-[var(--bg-app)]/40"
                >
                  <button
                    type="button"
                    onClick={() => toggle(ch.id)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    {checked ? (
                      <CheckSquare className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    )}
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {ch.title || `Capítulo ${idx + 1}`}
                    </span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                      aria-label="Mover para cima"
                      className="p-1 rounded hover:bg-[var(--hover-tint)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === orderedChapters.length - 1}
                      onClick={() => move(idx, 1)}
                      aria-label="Mover para baixo"
                      className="p-1 rounded hover:bg-[var(--hover-tint)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Export actions */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
          <Button
            variant="primary"
            size="md"
            disabled={busy !== null}
            onClick={() => void runExport('gdocs')}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{busy === 'gdocs' ? 'Criando...' : 'Google Docs'}</span>
          </Button>
          <Button
            variant="secondary"
            size="md"
            disabled={busy !== null}
            onClick={() => void runExport('docx')}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{busy === 'docx' ? 'Gerando...' : '.DOCX (KDP)'}</span>
          </Button>
          <Button
            variant="secondary"
            size="md"
            disabled={busy !== null}
            onClick={() => void runExport('pdf')}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF BR ({printSize})</span>
          </Button>
          <Button
            variant="secondary"
            size="md"
            disabled={busy !== null}
            onClick={() => void runExport('epub')}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>{busy === 'epub' ? 'Gerando...' : 'EPUB 3'}</span>
          </Button>
          <Button
            variant="secondary"
            size="md"
            disabled={busy !== null}
            onClick={() => void runExport('md')}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Markdown</span>
          </Button>
        </div>
          </>
        )}

        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-[var(--text-secondary)]">
            Zero Lock-in: capítulos em <code>.md</code>, fichas/mapas/timeline em <code>.json</code> e imagens.
          </div>
          <Button
            variant="accent-soft"
            size="sm"
            disabled={busy !== null}
            onClick={() => void runExport('zip')}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{busy === 'zip' ? 'Empacotando...' : 'Exportar Meu Universo (.ZIP)'}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
