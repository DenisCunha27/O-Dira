import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilePenLine, FileUp, Loader2, Maximize2 } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { LibraryBook, LibraryWorkspaceData, PdfOverlayItem } from '../../core/types/vault';
import { getBlob, saveBlob, triggerBlobDownload } from '../../core/store/blobDb';
import { downloadLibraryBookFromDrive, hasDriveConnection } from '../../services/driveService';
import { extractPdfMetaAndCover, loadPdfDocument } from '../../shared/utils/bookParser';
import { LIBRARY_COVER_PALETTE } from '../../shared/utils/craftLogic';
import { generateId } from '../../shared/utils/vaultLogic';
import { AccessibleTooltip } from '../../shared/ui';
import { PdfEditorOverlay } from './PdfEditorOverlay';

export interface PdfEditorTabProps {
  data: LibraryWorkspaceData;
  initialBookId: string | null;
  onUpdateData: (updater: (prev: LibraryWorkspaceData) => LibraryWorkspaceData) => void;
  onNotify: (msg: string) => void;
  onMajorChange?: () => void;
}

export function PdfEditorTab({
  data,
  initialBookId,
  onUpdateData,
  onNotify,
  onMajorChange,
}: PdfEditorTabProps) {
  const pdfBooks = useMemo(
    () => data.books.filter((b) => b.format === 'pdf'),
    [data.books]
  );

  const [selectedBookId, setSelectedBookId] = useState<string | null>(() => {
    if (initialBookId && pdfBooks.some((b) => b.id === initialBookId)) {
      return initialBookId;
    }
    return pdfBooks[0]?.id ?? null;
  });

  useEffect(() => {
    if (initialBookId && pdfBooks.some((b) => b.id === initialBookId)) {
      setSelectedBookId(initialBookId);
    }
  }, [initialBookId, pdfBooks]);

  const activeBook = useMemo(
    () => pdfBooks.find((b) => b.id === selectedBookId) || null,
    [pdfBooks, selectedBookId]
  );

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [scratchTitle, setScratchTitle] = useState('Documento PDF');
  const [scratchFileName, setScratchFileName] = useState('documento.pdf');
  const [loading, setLoading] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadBookPdf = useCallback(
    async (book: LibraryBook) => {
      setLoading(true);
      try {
        let blob: Blob | null = null;
        if (book.blobId) {
          blob = await getBlob(book.blobId);
        }
        if (!blob && book.driveFileId && hasDriveConnection()) {
          const targetBlobId = book.blobId || `lib_${book.id}`;
          blob = await downloadLibraryBookFromDrive({
            driveFileId: book.driveFileId,
            blobId: targetBlobId,
            fileName: book.fileName || `${book.title}.pdf`,
            mimeType: 'application/pdf',
          });
        }
        if (!blob) {
          setPdfDoc(null);
          setPdfBlob(null);
          onNotify('Arquivo PDF local não encontrado para este livro.');
          return;
        }
        const doc = await loadPdfDocument(blob);
        setPdfBlob(blob);
        setPdfDoc(doc);
      } catch {
        setPdfDoc(null);
        setPdfBlob(null);
        onNotify('Não foi possível abrir o PDF no editor.');
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    if (!activeBook) return;
    void loadBookPdf(activeBook);
  }, [activeBook, reloadTick, loadBookPdf]);

  const handleOpenLocalFile = async (file: File) => {
    setLoading(true);
    try {
      const doc = await loadPdfDocument(file);
      const baseTitle = file.name.replace(/\.pdf$/i, '').trim() || 'Documento PDF';
      const bookId = generateId('book');
      const blobId = `lib_${bookId}`;
      await saveBlob(blobId, file, { name: file.name, type: 'application/pdf' });

      let title = baseTitle;
      let author = '';
      let totalUnits = doc.numPages || 1;
      let coverDataUrl: string | undefined;

      try {
        const meta = await extractPdfMetaAndCover(file, baseTitle);
        title = meta.title || baseTitle;
        author = meta.author || '';
        totalUnits = Math.max(1, meta.totalUnits || totalUnits);
        coverDataUrl = meta.coverDataUrl;
      } catch {
        // Keep defaults
      }

      const colorIndex = data.books.length % LIBRARY_COVER_PALETTE.length;
      const newBook: LibraryBook = {
        id: bookId,
        blobId,
        shelfId: null,
        title,
        author,
        format: 'pdf',
        fileName: file.name,
        fileSize: file.size,
        coverDataUrl,
        coverColor: LIBRARY_COVER_PALETTE[colorIndex].hex,
        totalUnits,
        currentUnit: 1,
        status: 'quero_ler',
        collection: '',
        tags: [],
        favorite: false,
        bookmarks: [],
        annotations: [],
        pdfOverlays: [],
        addedAt: new Date().toISOString(),
      };

      onUpdateData((prev) => ({
        ...prev,
        books: [newBook, ...prev.books],
      }));
      onMajorChange?.();
      setSelectedBookId(bookId);
      setScratchTitle(title);
      setScratchFileName(file.name);
      setPdfBlob(file);
      setPdfDoc(doc);
      onNotify(`"${title}" aberto no Editor PDF e salvo na Biblioteca.`);
    } catch {
      onNotify('Arquivo PDF inválido ou corrompido.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[var(--bg-app)]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleOpenLocalFile(f);
          e.target.value = '';
        }}
      />

      {/* Compact Selector Header */}
      <div className="h-12 px-3 sm:px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <FilePenLine className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
          <span className="hidden sm:inline text-xs font-semibold text-[var(--text-primary)] shrink-0">
            Editor PDF
          </span>
          {pdfBooks.length > 0 && (
            <select
              value={selectedBookId || ''}
              onChange={(e) => setSelectedBookId(e.target.value || null)}
              aria-label="Selecionar PDF da biblioteca"
              className="max-w-[260px] flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] truncate focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {pdfBooks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.totalUnits} pág.)
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <AccessibleTooltip content="Abrir PDF do dispositivo" side="bottom">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Abrir PDF do dispositivo"
              className="h-8 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--accent-primary)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Abrir PDF</span>
            </button>
          </AccessibleTooltip>

          {pdfDoc && pdfBlob && (
            <AccessibleTooltip content="Expandir editor em tela cheia" side="bottom">
              <button
                type="button"
                onClick={() => setIsExpanded(true)}
                aria-label="Expandir editor em tela cheia"
                className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--accent-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          )}
        </div>
      </div>

      {/* Main Editor Workspace */}
      <div className="flex-1 min-h-0 overflow-hidden relative">
        {loading ? (
          <div className="h-full flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
            <span>Carregando PDF...</span>
          </div>
        ) : pdfDoc && pdfBlob ? (
          <PdfEditorOverlay
            key={`${activeBook?.id || 'scratch'}_${reloadTick}`}
            embedded
            isExpanded={isExpanded}
            onToggleExpand={() => setIsExpanded((v) => !v)}
            bookTitle={activeBook?.title || scratchTitle}
            bookAuthor={activeBook?.author || ''}
            fileName={activeBook?.fileName || scratchFileName}
            sourceBlob={pdfBlob}
            pdfDoc={pdfDoc}
            initialPage={activeBook?.currentUnit || 1}
            initialOverlays={activeBook?.pdfOverlays || []}
            onClose={() => setIsExpanded(false)}
            onSaveDraftOverlays={(overlays: PdfOverlayItem[]) => {
              if (!activeBook) return;
              onUpdateData((prev) => ({
                ...prev,
                books: prev.books.map((b) =>
                  b.id === activeBook.id ? { ...b, pdfOverlays: overlays } : b
                ),
              }));
            }}
            onDownloadBlob={(blob, name) => {
              triggerBlobDownload(name, blob);
              onNotify('PDF baixado.');
            }}
            onNotify={onNotify}
            onSaveBakedPdf={async (newBlob, newPageCount) => {
              if (!activeBook) return;
              const blobId = activeBook.blobId || `lib_${activeBook.id}`;
              await saveBlob(blobId, newBlob, {
                name: activeBook.fileName,
                type: 'application/pdf',
              });
              onUpdateData((prev) => ({
                ...prev,
                books: prev.books.map((b) =>
                  b.id === activeBook.id
                    ? {
                        ...b,
                        blobId,
                        fileSize: newBlob.size,
                        totalUnits: newPageCount,
                        currentUnit: Math.min(b.currentUnit, newPageCount),
                        pdfOverlays: [],
                      }
                    : b
                ),
              }));
              setPdfBlob(newBlob);
              setReloadTick((t) => t + 1);
              onMajorChange?.();
              onNotify('PDF salvo na biblioteca.');
            }}
          />
        ) : (
          <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="w-12 h-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--accent-primary)]">
              <FilePenLine className="w-6 h-6" />
            </div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Editor de PDF
            </h2>
            <AccessibleTooltip content="Selecionar um arquivo PDF para editar" side="bottom">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Selecionar arquivo PDF"
                className="w-10 h-10 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 inline-flex items-center justify-center cursor-pointer"
              >
                <FileUp className="w-4 h-4" />
              </button>
            </AccessibleTooltip>
          </div>
        )}
      </div>
    </div>
  );
}
