import { lazy, Suspense, useCallback, useState } from 'react';
import type { LibrarySubTool, LibraryWorkspaceData } from '../../core/types/vault';
import { ModuleShell } from '../../shared/ui/ModuleShell';
import { LibraryHomeView } from './LibraryHomeView';
import { LibraryHighlightsView } from './LibraryHighlightsView';

const LibraryView = lazy(() =>
  import('./LibraryView').then((m) => ({ default: m.LibraryView }))
);
const PdfEditorTab = lazy(() =>
  import('./PdfEditorTab').then((m) => ({ default: m.PdfEditorTab }))
);

export interface LibraryModuleViewProps {
  libraryData: LibraryWorkspaceData;
  activeTool: LibrarySubTool;
  onSelectTool: (tool: LibrarySubTool) => void;
  activeBookId: string | null;
  onSelectBook: (id: string | null) => void;
  onUpdateData: (updater: (prev: LibraryWorkspaceData) => LibraryWorkspaceData) => void;
  onNotify: (msg: string) => void;
  onMajorChange?: () => void;
  firebaseUid?: string | null;
  onExtractExcerptToNote?: (bookTitle: string, excerpt: string) => void;
  onSaveWordToDictionary?: (payload: {
    word: string;
    pos: string;
    translation: string;
    notes: string;
    root?: string;
    example?: string;
  }) => void;
}

export function LibraryModuleView({
  libraryData,
  activeTool,
  onSelectTool,
  activeBookId,
  onSelectBook,
  onUpdateData,
  onNotify,
  onMajorChange,
  firebaseUid = null,
  onExtractExcerptToNote,
  onSaveWordToDictionary,
}: LibraryModuleViewProps) {
  const [uploadSignal, setUploadSignal] = useState(0);
  const [focusPage, setFocusPage] = useState<number | null>(null);
  const [pdfEditorBookId, setPdfEditorBookId] = useState<string | null>(null);

  const handleOpenBook = useCallback(
    (bookId: string, page?: number) => {
      onUpdateData((prev) => ({
        ...prev,
        books: prev.books.map((b) =>
          b.id === bookId
            ? {
                ...b,
                ...(page !== undefined
                  ? { currentUnit: Math.max(1, Math.min(b.totalUnits || 1, page)) }
                  : {}),
                status: b.status === 'quero_ler' ? 'lendo' : b.status,
                lastReadAt: new Date().toISOString(),
              }
            : b
        ),
      }));
      if (page !== undefined) setFocusPage(page);
      onSelectBook(bookId);
      onSelectTool('estante');
    },
    [onSelectBook, onSelectTool, onUpdateData]
  );

  const handleTriggerImport = useCallback(() => {
    onSelectBook(null);
    onSelectTool('estante');
    setUploadSignal((n) => n + 1);
  }, [onSelectBook, onSelectTool]);

  const handleOpenInPdfEditor = useCallback(
    (bookId: string) => {
      setPdfEditorBookId(bookId);
      onSelectBook(null);
      onSelectTool('editor_pdf');
    },
    [onSelectBook, onSelectTool]
  );

  const effectiveTool: LibrarySubTool =
    activeBookId ? 'estante' : activeTool || 'inicio';

  return (
    <ModuleShell>
      <div className="flex-1 min-h-0 overflow-hidden">
        {effectiveTool === 'inicio' && (
          <LibraryHomeView
            data={libraryData}
            onSelectTool={onSelectTool}
            onOpenBook={handleOpenBook}
            onTriggerImport={handleTriggerImport}
            onExtractExcerptToNote={onExtractExcerptToNote}
            onNotify={onNotify}
          />
        )}

        {effectiveTool === 'anotacoes' && (
          <LibraryHighlightsView
            data={libraryData}
            onUpdateData={onUpdateData}
            onOpenBookAtPage={handleOpenBook}
            onExtractExcerptToNote={onExtractExcerptToNote}
            onSaveWordToDictionary={onSaveWordToDictionary}
            onNotify={onNotify}
          />
        )}

        {effectiveTool === 'editor_pdf' && (
          <Suspense
            fallback={
              <div className="h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)]">
                Carregando Editor PDF...
              </div>
            }
          >
            <PdfEditorTab
              data={libraryData}
              initialBookId={pdfEditorBookId}
              onUpdateData={onUpdateData}
              onNotify={onNotify}
              onMajorChange={onMajorChange}
            />
          </Suspense>
        )}

        {effectiveTool === 'estante' && (
          <Suspense
            fallback={
              <div className="h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)]">
                Carregando estante e leitor...
              </div>
            }
          >
            <LibraryView
              data={libraryData}
              activeBookId={activeBookId}
              onSelectBook={onSelectBook}
              onUpdateData={onUpdateData}
              onNotify={onNotify}
              uploadSignal={uploadSignal}
              focusPage={focusPage}
              onConsumedFocusPage={() => setFocusPage(null)}
              onMajorChange={onMajorChange}
              firebaseUid={firebaseUid}
              onExtractExcerptToNote={onExtractExcerptToNote}
              onSaveWordToDictionary={onSaveWordToDictionary}
              onOpenInPdfEditor={handleOpenInPdfEditor}
            />
          </Suspense>
        )}
      </div>
    </ModuleShell>
  );
}

export default LibraryModuleView;
