import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { useCustomization } from '../../core/contexts/CustomizationProvider';
import {
  ArrowLeft,
  ArrowUpRight,
  BookA,
  BookCopy,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudCheck,
  CloudDownload,
  CloudUpload,
  Columns2,
  Download,
  FileDown,
  FilePenLine,
  ImagePlus,
  Languages,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  PanelLeft,
  PanelRight,
  Pencil,
  Plus,
  RotateCw,
  ScrollText,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Type,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Util, type PDFDocumentProxy } from 'pdfjs-dist';
import {
  LIBRARY_STATUS_LABELS,
  type LibraryAnnotation,
  type LibraryBook,
  type LibraryBookshelf,
  type LibraryFileFormat,
  type LibraryPdfViewMode,
  type LibraryReaderTheme,
  type LibraryReadStatus,
  type LibraryWorkspaceData,
} from '../../core/types/vault';
import { deleteBlob, getBlob, saveBlob, triggerBlobDownload } from '../../core/store/blobDb';
import { triggerFileDownload } from '../../core/store/vaultDb';
import {
  deleteAssetFromDrive,
  downloadLibraryBookFromDrive,
  hasDriveConnection,
  uploadLibraryBookToDrive,
} from '../../services/driveService';
import {
  compressImageBlobToCover,
  extractPdfMetaAndCover,
  loadPdfDocument,
  parseEpubBlob,
  parsePlainTextChapters,
  type ParsedReaderChapter,
} from '../../shared/utils/bookParser';
import { convertIncompatibleBookFile, type TargetBookFormat } from '../../shared/utils/bookConverter';
import {
  computeBookProgress,
  detectLibraryFormat,
  LIBRARY_COVER_PALETTE,
  serializeBookNotesToMarkdown,
} from '../../shared/utils/craftLogic';
import {
  fetchOnlineDictionaryEntry,
  lookupDictionaryEntry,
  type QuickDictionaryResult,
} from '../../shared/utils/literaryLogic';
import { formatBytesPt } from '../../shared/utils/formatters';
import { generateId } from '../../shared/utils/vaultLogic';
import { useContextMenu } from '../../shared/ui/ContextMenu';
import { MediaImportModal } from '../../shared/components/MediaImportModal';
import { AccessibleTooltip } from '../../shared/ui';
import {
  computeSpineDimensions,
  estimateRemainingMinutes,
  formatRemainingTime,
  moveBookToShelf,
  removeShelfPreserveBooks,
} from './libraryHelpers';

interface LibraryViewProps {
  data: LibraryWorkspaceData;
  activeBookId: string | null;
  onSelectBook: (id: string | null) => void;
  onUpdateData: (updater: (prev: LibraryWorkspaceData) => LibraryWorkspaceData) => void;
  onNotify: (msg: string) => void;
  uploadSignal?: number;
  focusPage?: number | null;
  onConsumedFocusPage?: () => void;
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
  onOpenInPdfEditor?: (bookId: string) => void;
}

const ANNOTATION_COLORS = ['#60A5FA', '#F59E0B', '#34D399', '#F472B6', '#A78BFA'];

const BOOKMARK_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'Âmbar', hex: '#F59E0B' },
  { name: 'Cobalto', hex: '#3B82F6' },
  { name: 'Esmeralda', hex: '#10B981' },
  { name: 'Rubi', hex: '#EF4444' },
  { name: 'Ametista', hex: '#8B5CF6' },
];

const READER_THEMES: Array<{ id: LibraryReaderTheme; label: string; title: string }> = [
  { id: 'invertido', label: 'Noite', title: 'Inverte PDF branco para leitura escura suave' },
  { id: 'oled', label: 'OLED', title: 'Preto puro para telas OLED' },
  { id: 'escuro', label: 'Suave', title: 'Contraste reduzido escuro' },
  { id: 'sepia', label: 'Sépia', title: 'Filtro sépia quente' },
  { id: 'original', label: 'Original', title: 'Cores originais do arquivo' },
];

export function LibraryView({
  data,
  activeBookId,
  onSelectBook,
  onUpdateData,
  onNotify,
  uploadSignal = 0,
  focusPage = null,
  onConsumedFocusPage,
  onMajorChange,
  firebaseUid = null,
  onExtractExcerptToNote,
  onSaveWordToDictionary,
  onOpenInPdfEditor,
}: LibraryViewProps) {
  const { openMenu } = useContextMenu();
  const settings = useCustomization()?.settings;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastSignalRef = useRef(uploadSignal);

  const [query, setQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | LibraryFileFormat>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LibraryReadStatus>('all');
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [activeShelfId, setActiveShelfId] = useState<string>('all');
  const [creatingShelf, setCreatingShelf] = useState(false);
  const [shelfNameDraft, setShelfNameDraft] = useState('');
  const [convertTarget, setConvertTarget] = useState<TargetBookFormat>('pdf');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'spines' | 'grid' | 'list'>('spines');
  const [dragActive, setDragActive] = useState(false);
  const [draggedBookId, setDraggedBookId] = useState<string | null>(null);
  const [dragOverShelfId, setDragOverShelfId] = useState<string | null | undefined>(undefined);
  const [touchDragGhost, setTouchDragGhost] = useState<{
    bookId: string;
    title: string;
    color: string;
    x: number;
    y: number;
  } | null>(null);
  const touchDragRef = useRef<{
    bookId: string;
    title: string;
    color: string;
    startX: number;
    startY: number;
    active: boolean;
    timer: number | null;
    targetShelfId: string | null | undefined;
    beforeBookId: string | null;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const [importing, setImporting] = useState(false);
  const [editingBook, setEditingBook] = useState<LibraryBook | null>(null);
  const [syncProgress, setSyncProgress] = useState<Record<string, { done: number; total: number }>>({});

  const shelves = useMemo(() => data.shelves || [], [data.shelves]);

  const handleCreateShelf = () => {
    const clean = shelfNameDraft.trim();
    if (!clean) {
      setCreatingShelf(false);
      return;
    }
    const created: LibraryBookshelf = {
      id: generateId('shelf'),
      name: clean,
      woodTone: 'nogueira',
      createdAt: new Date().toISOString(),
    };
    onUpdateData((prev) => ({ ...prev, shelves: [...(prev.shelves || []), created] }));
    setShelfNameDraft('');
    setCreatingShelf(false);
    onNotify(`Prateleira "${clean}" adicionada à estante.`);
  };

  const handleDeleteShelf = (shelfId: string) => {
    const shelfName = shelves.find((s) => s.id === shelfId)?.name || 'Prateleira';
    onUpdateData((prev) => removeShelfPreserveBooks(prev, shelfId));
    if (activeShelfId === shelfId) setActiveShelfId('all');
    onNotify(`"${shelfName}" removida. Livros movidos para a prateleira padrão.`);
  };

  const handleDropBookOnShelf = useCallback(
    (targetShelfId: string | null, beforeBookId?: string | null) => {
      if (!draggedBookId) return;
      onUpdateData((prev) => ({
        ...prev,
        books: moveBookToShelf(prev.books, draggedBookId, targetShelfId, beforeBookId),
      }));
      setDraggedBookId(null);
      setDragOverShelfId(undefined);
    },
    [draggedBookId, onUpdateData]
  );

  const startTouchBookDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>, book: LibraryBook) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (touchDragRef.current?.timer) window.clearTimeout(touchDragRef.current.timer);
      const startX = e.clientX;
      const startY = e.clientY;
      const timer = window.setTimeout(() => {
        const cur = touchDragRef.current;
        if (!cur || cur.bookId !== book.id) return;
        cur.active = true;
        cur.timer = null;
        setDraggedBookId(book.id);
        setTouchDragGhost({
          bookId: book.id,
          title: book.title,
          color: book.coverColor || 'var(--accent-primary)',
          x: cur.startX,
          y: cur.startY,
        });
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(14);
          } catch {
            // ignore
          }
        }
      }, 190);
      touchDragRef.current = {
        bookId: book.id,
        title: book.title,
        color: book.coverColor || 'var(--accent-primary)',
        startX,
        startY,
        active: false,
        timer,
        targetShelfId: undefined,
        beforeBookId: null,
      };
    },
    []
  );

  useEffect(() => {
    const cancelPendingTimer = () => {
      if (touchDragRef.current?.timer) {
        window.clearTimeout(touchDragRef.current.timer);
        touchDragRef.current.timer = null;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const cur = touchDragRef.current;
      if (!cur) return;
      if (!cur.active) {
        const dx = Math.abs(e.clientX - cur.startX);
        const dy = Math.abs(e.clientY - cur.startY);
        if (dx > 10 || dy > 10) {
          cancelPendingTimer();
          touchDragRef.current = null;
        }
        return;
      }
      setTouchDragGhost((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const shelfEl = el?.closest('[data-shelf-id]') as HTMLElement | null;
      const bookEl = el?.closest('[data-book-id]') as HTMLElement | null;
      const rawShelfId = shelfEl?.getAttribute('data-shelf-id') ?? null;
      const targetShelfId = rawShelfId === 'default' ? null : rawShelfId;
      const beforeBookId = bookEl?.getAttribute('data-book-id') ?? null;
      cur.targetShelfId = shelfEl ? targetShelfId : undefined;
      cur.beforeBookId = beforeBookId && beforeBookId !== cur.bookId ? beforeBookId : null;
      setDragOverShelfId(cur.targetShelfId);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (touchDragRef.current?.active) {
        e.preventDefault();
      }
    };

    const finishTouchDrag = () => {
      const cur = touchDragRef.current;
      if (!cur) return;
      cancelPendingTimer();
      const wasActive = cur.active;
      const { bookId, targetShelfId, beforeBookId } = cur;
      touchDragRef.current = null;
      if (wasActive) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 250);
        if (targetShelfId !== undefined) {
          onUpdateData((prev) => ({
            ...prev,
            books: moveBookToShelf(prev.books, bookId, targetShelfId, beforeBookId),
          }));
        }
        setDraggedBookId(null);
        setDragOverShelfId(undefined);
        setTouchDragGhost(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('pointerup', finishTouchDrag);
    window.addEventListener('pointercancel', finishTouchDrag);
    return () => {
      cancelPendingTimer();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('pointerup', finishTouchDrag);
      window.removeEventListener('pointercancel', finishTouchDrag);
    };
  }, [onUpdateData]);

  useEffect(() => {
    if (uploadSignal !== lastSignalRef.current) {
      lastSignalRef.current = uploadSignal;
      fileInputRef.current?.click();
    }
  }, [uploadSignal]);

  const activeBook = useMemo(
    () => data.books.find((b) => b.id === activeBookId) || null,
    [data.books, activeBookId]
  );

  const allCollections = useMemo(() => {
    const set = new Set<string>(data.collections.filter(Boolean));
    for (const b of data.books) {
      if (b.collection?.trim()) set.add(b.collection.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [data.books, data.collections]);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.books.filter((b) => {
      if (formatFilter !== 'all' && b.format !== formatFilter) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (collectionFilter !== 'all' && (b.collection || '') !== collectionFilter) return false;
      if (onlyFavorites && !b.favorite) return false;
      if (q) {
        const hay = `${b.title} ${b.author} ${b.collection} ${b.fileName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.books, formatFilter, statusFilter, collectionFilter, onlyFavorites, query]);

  const updateBook = useCallback(
    (bookId: string, updater: (book: LibraryBook) => LibraryBook) => {
      onUpdateData((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === bookId ? updater(b) : b)),
      }));
    },
    [onUpdateData]
  );

  // Jump directly to a specific page/unit when opened from Highlights or Home view
  useEffect(() => {
    if (!activeBookId || focusPage === null || focusPage === undefined) return;
    const targetBook = data.books.find((b) => b.id === activeBookId);
    if (!targetBook) return;
    const clamped = Math.max(1, Math.min(targetBook.totalUnits || 1, focusPage));
    updateBook(activeBookId, (b) => ({
      ...b,
      currentUnit: clamped,
      status: b.status === 'quero_ler' ? 'lendo' : b.status,
      lastReadAt: new Date().toISOString(),
    }));
    onConsumedFocusPage?.();
  }, [activeBookId, data.books, focusPage, onConsumedFocusPage, updateBook]);

  const syncBookToCloud = useCallback(
    async (book: LibraryBook, explicitBlob?: Blob, silent = false) => {
      if (!firebaseUid || !hasDriveConnection()) {
        if (!silent) onNotify('Conecte sua conta do Google Drive para sincronizar livros.');
        return;
      }
      let blob: Blob | null = explicitBlob ?? null;
      if (!blob && book.blobId) {
        blob = await getBlob(book.blobId);
      }
      if (!blob && book.inlineText !== undefined) {
        blob = new Blob([book.inlineText], { type: 'text/plain;charset=utf-8' });
      }
      if (!blob) {
        if (!silent) onNotify('Arquivo local indisponível para envio ao Google Drive.');
        return;
      }

      setSyncProgress((prev) => ({ ...prev, [book.id]: { done: 0, total: 1 } }));
      try {
        const res = await uploadLibraryBookToDrive({
          bookId: book.id,
          fileName: book.fileName || `${book.title}.${book.format}`,
          blob,
          blobId: book.blobId,
          existingDriveFileId: book.driveFileId,
          userKey: firebaseUid,
        });
        if (res) {
          setSyncProgress((prev) => ({ ...prev, [book.id]: { done: 1, total: 1 } }));
          updateBook(book.id, (b) => ({
            ...b,
            driveFileId: res.driveFileId,
            cloudSyncedAt: res.syncedAt,
          }));
          onMajorChange?.();
          if (!silent) {
            onNotify(`"${book.title}" salvo no Google Drive.`);
          }
        } else if (!silent) {
          onNotify('Conecte sua conta Google com acesso ao Drive para enviar livros.');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Falha ao enviar livro para o Google Drive.';
        if (!silent) onNotify(msg);
      } finally {
        setSyncProgress((prev) => {
          const next = { ...prev };
          delete next[book.id];
          return next;
        });
      }
    },
    [firebaseUid, onMajorChange, onNotify, updateBook]
  );

  const handleImportFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setImporting(true);
      const created: LibraryBook[] = [];
      const toUpload: Array<{ book: LibraryBook; blob: Blob }> = [];
      let failedCount = 0;
      let convertedCount = 0;

      try {
        for (const file of files) {
          try {
            const rawFmt = detectLibraryFormat(file.name, file.type);
            let effectiveFmt: LibraryFileFormat;
            let effectiveBlob: Blob = file;
            let effectiveFileName = file.name;
            let convertedFrom: string | undefined;
            let convertedUnits: number | undefined;

            // Natively support PDF & EPUB; convert incompatible files automatically to PDF or EPUB
            if (rawFmt === 'pdf' || rawFmt === 'epub') {
              effectiveFmt = rawFmt;
            } else {
              const conv = await convertIncompatibleBookFile(file, convertTarget);
              effectiveFmt = conv.format;
              effectiveBlob = conv.blob;
              effectiveFileName = conv.fileName;
              convertedFrom = conv.convertedFrom;
              convertedUnits = conv.totalUnits;
              convertedCount += 1;
            }

            const baseTitle =
              effectiveFileName
                .replace(/\.(pdf|epub|txt|md|markdown)$/i, '')
                .replace(/[_-]+/g, ' ')
                .trim() || 'Sem título';
            const bookId = generateId('book');
            const blobId = `lib_${bookId}`;
            await saveBlob(blobId, effectiveBlob, {
              name: effectiveFileName,
              type: effectiveBlob.type || (effectiveFmt === 'pdf' ? 'application/pdf' : 'application/epub+zip'),
            });

            let title = baseTitle;
            let author = '';
            let totalUnits = convertedUnits || 1;
            let coverDataUrl: string | undefined;
            let inlineText: string | undefined;

            try {
              if (effectiveFmt === 'pdf') {
                const meta = await extractPdfMetaAndCover(effectiveBlob, baseTitle);
                title = meta.title || baseTitle;
                author = meta.author || '';
                totalUnits = Math.max(1, meta.totalUnits || totalUnits);
                coverDataUrl = meta.coverDataUrl;
              } else if (effectiveFmt === 'epub') {
                const parsed = await parseEpubBlob(effectiveBlob, baseTitle);
                title = parsed.meta.title || baseTitle;
                author = parsed.meta.author || '';
                totalUnits = Math.max(1, parsed.meta.totalUnits || totalUnits);
                coverDataUrl = parsed.meta.coverDataUrl;
              } else {
                const text = await effectiveBlob.text();
                const chs = parsePlainTextChapters(text, baseTitle);
                totalUnits = Math.max(1, chs.length);
                if (text.length <= 400_000) inlineText = text;
              }
            } catch {
              // Keep safe fallback metadata even if cover extraction fails
            }

            const colorIndex = (data.books.length + created.length) % LIBRARY_COVER_PALETTE.length;
            const newBook: LibraryBook = {
              id: bookId,
              blobId,
              shelfId: activeShelfId !== 'all' ? activeShelfId : null,
              convertedFrom,
              title,
              author,
              format: effectiveFmt,
              fileName: effectiveFileName,
              fileSize: effectiveBlob.size,
              coverDataUrl,
              coverColor: LIBRARY_COVER_PALETTE[colorIndex].hex,
              totalUnits,
              currentUnit: 1,
              status: 'quero_ler',
              collection: collectionFilter !== 'all' ? collectionFilter : '',
              tags: [],
              favorite: false,
              bookmarks: [],
              annotations: [],
              pdfOverlays: [],
              inlineText,
              addedAt: new Date().toISOString(),
            };
            created.push(newBook);
            toUpload.push({ book: newBook, blob: effectiveBlob });
          } catch {
            failedCount += 1;
          }
        }

        if (created.length > 0) {
          onUpdateData((prev) => ({
            ...prev,
            books: [...created, ...prev.books],
          }));
          onMajorChange?.();
          onNotify(
            convertedCount > 0
              ? `${created.length} livro(s) adicionado(s) (${convertedCount} convertido(s) para ${convertTarget.toUpperCase()}).`
              : created.length === 1
                ? `"${created[0].title}" adicionado.`
                : `${created.length} livros adicionados.`
          );

          // Automatically upload full imported book files to Google Drive (O-DIRÃ Vault/books/) when connected
          if (firebaseUid && hasDriveConnection() && toUpload.length > 0) {
            void (async () => {
              for (const item of toUpload) {
                await syncBookToCloud(item.book, item.blob, true);
              }
            })();
          }
        }
        if (failedCount > 0) {
          onNotify(`${failedCount} arquivo(s) falharam ao importar.`);
        }
      } finally {
        setImporting(false);
      }
    },
    [
      activeShelfId,
      collectionFilter,
      convertTarget,
      data.books.length,
      firebaseUid,
      onMajorChange,
      onNotify,
      onUpdateData,
      syncBookToCloud,
    ]
  );

  const handleDeleteBook = useCallback(
    async (book: LibraryBook) => {
      if (book.blobId) await deleteBlob(book.blobId);
      if (book.driveFileId && hasDriveConnection()) {
        void deleteAssetFromDrive(book.driveFileId).catch(() => undefined);
      }
      if (activeBookId === book.id) onSelectBook(null);
      onUpdateData((prev) => ({
        ...prev,
        books: prev.books.filter((b) => b.id !== book.id),
      }));
      onNotify(`"${book.title}" removido.`);
    },
    [activeBookId, onNotify, onSelectBook, onUpdateData]
  );

  const handleDownloadBook = useCallback(
    async (book: LibraryBook) => {
      if (book.blobId) {
        const blob = await getBlob(book.blobId);
        if (blob) {
          triggerBlobDownload(book.fileName || `${book.title}.${book.format}`, blob);
          return;
        }
      }
      if (book.driveFileId && hasDriveConnection()) {
        onNotify('Baixando livro do Google Drive...');
        try {
          const targetBlobId = book.blobId || `lib_${book.id}`;
          const remoteBlob = await downloadLibraryBookFromDrive({
            driveFileId: book.driveFileId,
            blobId: targetBlobId,
            fileName: book.fileName || `${book.title}.${book.format}`,
            mimeType: book.format === 'pdf' ? 'application/pdf' : 'application/epub+zip',
          });
          if (remoteBlob) {
            triggerBlobDownload(book.fileName || `${book.title}.${book.format}`, remoteBlob);
            return;
          }
        } catch {
          // fallback below
        }
      }
      if (book.inlineText !== undefined) {
        triggerFileDownload(
          book.fileName || `${book.title}.${book.format}`,
          book.inlineText,
          'text/plain;charset=utf-8'
        );
        return;
      }
      onNotify('Arquivo binário não encontrado neste dispositivo.');
    },
    [onNotify]
  );

  const handleExportBookNotes = useCallback((book: LibraryBook) => {
    const md = serializeBookNotesToMarkdown(book);
    triggerFileDownload(`${book.title}-notas.md`, md, 'text/markdown;charset=utf-8');
  }, []);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.length) {
      void handleImportFiles(e.dataTransfer.files);
    }
  };

  if (activeBook) {
    const activeSync = syncProgress[activeBook.id] || null;
    return (
      <BookReaderView
        book={activeBook}
        firebaseUid={firebaseUid}
        syncState={activeSync}
        onSyncToCloud={() => void syncBookToCloud(activeBook)}
        onExtractExcerptToNote={onExtractExcerptToNote}
        onSaveWordToDictionary={onSaveWordToDictionary}
        readerTheme={data.readerTheme}
        readerFontSize={data.readerFontSize}
        readerFontFamily={data.readerFontFamily || 'serif'}
        readerLineHeight={data.readerLineHeight || 1.75}
        pdfViewMode={data.pdfViewMode || settings?.library?.defaultPdfViewMode || 'single'}
        onChangeTheme={(theme) =>
          onUpdateData((prev) => ({ ...prev, readerTheme: theme }))
        }
        onChangeFontSize={(size) =>
          onUpdateData((prev) => ({
            ...prev,
            readerFontSize: Math.max(12, Math.min(28, size)),
          }))
        }
        onChangeFontFamily={(family) =>
          onUpdateData((prev) => ({ ...prev, readerFontFamily: family }))
        }
        onChangeLineHeight={(lh) =>
          onUpdateData((prev) => ({ ...prev, readerLineHeight: lh }))
        }
        onChangePdfViewMode={(mode) =>
          onUpdateData((prev) => ({ ...prev, pdfViewMode: mode }))
        }
        onBack={() => onSelectBook(null)}
        onUpdateBook={(fn) => updateBook(activeBook.id, fn)}
        onDownload={() => void handleDownloadBook(activeBook)}
        onExportNotes={() => handleExportBookNotes(activeBook)}
        onEditMeta={() => setEditingBook(activeBook)}
        onNotify={onNotify}
        onMajorChange={onMajorChange}
        onReattachFile={async (file) => {
          const blobId = activeBook.blobId || `lib_${activeBook.id}`;
          await saveBlob(blobId, file, { name: file.name, type: file.type });
          updateBook(activeBook.id, (b) => ({
            ...b,
            blobId,
            fileName: file.name,
            fileSize: file.size,
          }));
          onMajorChange?.();
          onNotify('Arquivo reanexado.');
          if (firebaseUid) {
            void syncBookToCloud(
              { ...activeBook, blobId, fileName: file.name, fileSize: file.size },
              file,
              true
            );
          }
        }}
      />
    );
  }

  return (
    <div
      className="h-full flex flex-col overflow-hidden bg-transparent relative"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragActive) setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={handleDrop}
      onContextMenu={(e) => {
        if (e.defaultPrevented) return;
        const target = e.target as HTMLElement;
        if (target.closest('input, select, textarea')) return;
        openMenu(
          e,
          [
            {
              id: 'lib_add',
              label: 'Adicionar PDF / EPUB / TXT / MD',
              icon: <Upload className="w-3.5 h-3.5" />,
              onSelect: () => fileInputRef.current?.click(),
            },
            {
              id: 'lib_toggle_view',
              label:
                viewMode === 'spines'
                  ? 'Ver como capas'
                  : viewMode === 'grid'
                    ? 'Ver como lista'
                    : 'Ver como lombadas',
              icon: viewMode === 'grid' ? <List className="w-3.5 h-3.5" /> : <LayoutGrid className="w-3.5 h-3.5" />,
              onSelect: () =>
                setViewMode((v) => (v === 'spines' ? 'grid' : v === 'grid' ? 'list' : 'spines')),
            },
          ],
          'Biblioteca'
        );
      }}
    >
      {/* Hidden multi-file input (accepts any format; incompatible files auto-convert to PDF/EPUB) */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.epub,.txt,.md,.markdown,.html,.htm,.docx,.rtf,.csv,.json,.png,.jpg,.jpeg,application/pdf,application/epub+zip,text/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Slim toolbar */}
      <div className="px-4 sm:px-6 py-3 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[160px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar"
            aria-label="Buscar na biblioteca"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
          />
        </div>

        <select
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value as 'all' | LibraryFileFormat)}
          aria-label="Filtrar formato"
          className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
        >
          <option value="all">Formato</option>
          <option value="pdf">PDF</option>
          <option value="epub">EPUB</option>
          <option value="md">Markdown</option>
          <option value="txt">TXT</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | LibraryReadStatus)}
          aria-label="Filtrar status"
          className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
        >
          <option value="all">Status</option>
          <option value="lendo">Lendo</option>
          <option value="quero_ler">Quero ler</option>
          <option value="lido">Lido</option>
        </select>

        {allCollections.length > 0 && (
          <select
            value={collectionFilter}
            onChange={(e) => setCollectionFilter(e.target.value)}
            aria-label="Filtrar coleção"
            className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
          >
            <option value="all">Coleções</option>
            {allCollections.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          <AccessibleTooltip content="Formato de conversão automática para arquivos incompatíveis" side="bottom">
            <div className="hidden md:flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink-muted)]">
              <span>Converter p/</span>
              <select
                aria-label="Formato de conversão"
                value={convertTarget}
                onChange={(e) => setConvertTarget(e.target.value as TargetBookFormat)}
                className="bg-transparent font-mono font-semibold text-[var(--cg-ink)] focus:outline-none cursor-pointer"
              >
                <option value="pdf" className="bg-[var(--bg-surface)]">PDF</option>
                <option value="epub" className="bg-[var(--bg-surface)]">EPUB</option>
              </select>
            </div>
          </AccessibleTooltip>
          <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)] mr-1">
            {filteredBooks.length}
          </span>
          <AccessibleTooltip content="Filtrar favoritos" side="bottom">
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              aria-label="Filtrar favoritos"
              aria-pressed={onlyFavorites}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                onlyFavorites
                  ? 'border-[var(--cg-accent)] text-[#FBBF24] bg-[var(--cg-accent-soft)]'
                  : 'border-transparent text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <Star className="w-4 h-4" fill={onlyFavorites ? 'currentColor' : 'none'} />
            </button>
          </AccessibleTooltip>
          <div className="inline-flex items-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] p-0.5">
            <AccessibleTooltip content="Lombadas na estante" side="bottom">
              <button
                type="button"
                onClick={() => setViewMode('spines')}
                aria-label="Visualizar como lombadas"
                aria-pressed={viewMode === 'spines'}
                className={`w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                  viewMode === 'spines'
                    ? 'bg-[var(--cg-accent)] text-white'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <BookCopy className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Grade de capas" side="bottom">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Visualizar como capas"
                aria-pressed={viewMode === 'grid'}
                className={`w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[var(--cg-accent)] text-white'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Lista compacta" side="bottom">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="Visualizar como lista"
                aria-pressed={viewMode === 'list'}
                className={`w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[var(--cg-accent)] text-white'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
          </div>
          <AccessibleTooltip
            content="Enviar livro (PDF, EPUB ou outros convertidos automaticamente)"
            side="bottom"
          >
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Adicionar livro"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white text-xs font-medium transition-colors disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Livro</span>
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Bookcase Management Bar */}
      <div className="px-4 sm:px-6 py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)]/50 flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
          Estante · {shelves.length + 1} {shelves.length + 1 === 1 ? 'prateleira' : 'prateleiras'}
        </span>
        {creatingShelf ? (
          <input
            type="text"
            autoFocus
            value={shelfNameDraft}
            onChange={(e) => setShelfNameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateShelf();
              if (e.key === 'Escape') {
                setCreatingShelf(false);
                setShelfNameDraft('');
              }
            }}
            onBlur={handleCreateShelf}
            placeholder="Nome da prateleira..."
            aria-label="Nome da nova prateleira"
            className="px-2.5 py-1 text-xs rounded-md bg-[var(--cg-bg)] border border-[var(--cg-accent)] text-[var(--cg-ink)] focus:outline-none w-44"
          />
        ) : (
          <AccessibleTooltip content="Adicionar nova prateleira à estante" side="bottom">
            <button
              type="button"
              onClick={() => setCreatingShelf(true)}
              aria-label="Nova prateleira"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Nova prateleira</span>
            </button>
          </AccessibleTooltip>
        )}
      </div>

      {/* Main Wooden Bookcase / List */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4">
        {data.books.length === 0 ? (
          <div className="h-full min-h-[260px] flex items-center justify-center">
            <AccessibleTooltip
              content={`PDF, EPUB ou formatos compatíveis (convertidos para ${convertTarget.toUpperCase()})`}
              side="bottom"
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Importar arquivos para a biblioteca"
                className="group flex flex-col items-center justify-center gap-2.5 w-full max-w-xs py-8 px-5 rounded-2xl border border-dashed border-[var(--cg-border)] hover:border-[var(--cg-accent)] bg-[var(--cg-surface)]/60 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <span className="text-sm font-medium text-[var(--cg-ink)]">
                  {importing ? 'Convertendo e importando...' : '+ Adicionar livros'}
                </span>
              </button>
            </AccessibleTooltip>
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="py-20 text-center text-xs text-[var(--cg-ink-muted)]">
            Nenhum livro encontrado com os filtros atuais.
          </div>
        ) : viewMode !== 'list' ? (
          <div
            data-testid="classic-wooden-bookcase"
            className="odira-wooden-bookcase max-w-6xl mx-auto rounded-2xl overflow-hidden"
          >
            {[
              ...shelves.map((s) => ({ id: s.id as string | null, name: s.name, custom: true })),
              { id: null as string | null, name: 'Prateleira Padrão', custom: false },
            ].map((shelfRow) => {
              const shelfBooks = filteredBooks.filter(
                (b) => (b.shelfId || null) === shelfRow.id
              );
              const isDropTarget = dragOverShelfId === shelfRow.id;
              return (
                <section
                  key={shelfRow.id ?? '__default__'}
                  data-shelf-id={shelfRow.id ?? 'default'}
                  onDragOver={(e) => {
                    if (!draggedBookId) return;
                    e.preventDefault();
                    if (dragOverShelfId !== shelfRow.id) setDragOverShelfId(shelfRow.id);
                  }}
                  onDragLeave={(e) => {
                    if (e.currentTarget === e.target) setDragOverShelfId(undefined);
                  }}
                  onDrop={(e) => {
                    if (!draggedBookId) return;
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropBookOnShelf(shelfRow.id);
                  }}
                  className={`relative transition-colors ${
                    isDropTarget ? 'ring-2 ring-inset ring-[var(--cg-accent)]/70 bg-white/[0.03]' : ''
                  }`}
                >
                  {/* Shelf Label Strip */}
                  <div className="px-4 pt-3 pb-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] font-semibold tracking-wide uppercase text-[var(--lib-wood-label)] truncate">
                        {shelfRow.name}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[var(--lib-wood-label-muted)]">
                        ({shelfBooks.length})
                      </span>
                    </div>
                    {shelfRow.custom && shelfRow.id && (
                      <AccessibleTooltip
                        content="Remover prateleira (os livros vão para a prateleira padrão)"
                        side="left"
                      >
                        <button
                          type="button"
                          onClick={() => handleDeleteShelf(shelfRow.id!)}
                          aria-label={`Remover prateleira ${shelfRow.name}`}
                          className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--lib-wood-label-muted)] hover:text-rose-300 hover:bg-black/25 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                    )}
                  </div>

                  {/* Books on this wooden shelf */}
                  {viewMode === 'spines' ? (
                    <div
                      data-testid="wooden-shelf-scroll"
                      className="overflow-x-auto overflow-y-hidden scroll-smooth"
                    >
                      <div className="min-w-full w-max flex flex-col">
                        <div className="px-3 sm:px-5 pt-3 pb-0 flex items-end flex-nowrap gap-1.5 sm:gap-2 min-h-[218px]">
                          {shelfBooks.length === 0 ? (
                            <div className="w-full min-w-[260px] py-12 text-center text-[11px] text-[var(--lib-wood-label-muted)] select-none">
                              Arraste livros para esta prateleira
                            </div>
                          ) : (
                            shelfBooks.map((book) => {
                              const { heightPx, widthPx } = computeSpineDimensions(book);
                              const pct =
                                book.status === 'quero_ler' && book.currentUnit <= 1
                                  ? 0
                                  : computeBookProgress(book);
                              const isSynced = Boolean(book.driveFileId);
                              return (
                                <div
                                  key={book.id}
                                  data-book-id={book.id}
                                  draggable
                                  onPointerDown={(e) => startTouchBookDrag(e, book)}
                                  onDragStart={(e) => {
                                    setDraggedBookId(book.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                    e.dataTransfer.setData('text/plain', book.id);
                                  }}
                                  onDragEnd={() => {
                                    setDraggedBookId(null);
                                    setDragOverShelfId(undefined);
                                  }}
                                  onDragOver={(e) => {
                                    if (!draggedBookId || draggedBookId === book.id) return;
                                    e.preventDefault();
                                  }}
                                  onDrop={(e) => {
                                    if (!draggedBookId || draggedBookId === book.id) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleDropBookOnShelf(shelfRow.id, book.id);
                                  }}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (touchDragRef.current || draggedBookId) return;
                                openMenu(
                                  e,
                                  [
                                    {
                                      id: 'open',
                                      label: 'Ler',
                                      icon: <BookOpen className="w-3.5 h-3.5" />,
                                      onSelect: () => {
                                        updateBook(book.id, (b) => ({
                                          ...b,
                                          lastReadAt: new Date().toISOString(),
                                          status: b.status === 'quero_ler' ? 'lendo' : b.status,
                                        }));
                                        onSelectBook(book.id);
                                      },
                                    },
                                    ...(book.format === 'pdf' && onOpenInPdfEditor
                                      ? [
                                          {
                                            id: 'pdf_edit',
                                            label: 'Abrir no Editor PDF',
                                            icon: <FilePenLine className="w-3.5 h-3.5" />,
                                            onSelect: () => onOpenInPdfEditor(book.id),
                                          },
                                        ]
                                      : []),
                                    {
                                      id: 'edit',
                                      label: 'Capa e detalhes',
                                      icon: <ImagePlus className="w-3.5 h-3.5" />,
                                      onSelect: () => setEditingBook(book),
                                    },
                                    ...(firebaseUid
                                      ? [
                                          {
                                            id: 'cloud_sync',
                                            label: isSynced ? 'Re-sincronizar na nuvem' : 'Sincronizar na nuvem',
                                            icon: <CloudUpload className="w-3.5 h-3.5" />,
                                            onSelect: () => void syncBookToCloud(book),
                                          },
                                        ]
                                      : []),
                                    {
                                      id: 'fav',
                                      label: book.favorite ? 'Remover favorito' : 'Favoritar',
                                      icon: <Star className="w-3.5 h-3.5" />,
                                      onSelect: () =>
                                        updateBook(book.id, (b) => ({ ...b, favorite: !b.favorite })),
                                    },
                                    { type: 'divider', id: 'd_status' },
                                    ...(['quero_ler', 'lendo', 'lido'] as LibraryReadStatus[]).map((st) => ({
                                      id: `st_${st}`,
                                      label: LIBRARY_STATUS_LABELS[st],
                                      active: book.status === st,
                                      onSelect: () => updateBook(book.id, (b) => ({ ...b, status: st })),
                                    })),
                                    { type: 'divider', id: 'd_exp' },
                                    {
                                      id: 'notes',
                                      label: 'Exportar anotações (.md)',
                                      icon: <FileDown className="w-3.5 h-3.5" />,
                                      onSelect: () => handleExportBookNotes(book),
                                    },
                                    {
                                      id: 'dl',
                                      label: 'Baixar original',
                                      icon: <Download className="w-3.5 h-3.5" />,
                                      onSelect: () => void handleDownloadBook(book),
                                    },
                                    { type: 'divider', id: 'd_del' },
                                    {
                                      id: 'del',
                                      label: 'Remover',
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      danger: true,
                                      onSelect: () => void handleDeleteBook(book),
                                    },
                                  ],
                                  book.title
                                );
                              }}
                              style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
                              className={`relative group shrink-0 select-none ${
                                draggedBookId === book.id ? 'opacity-45 scale-95' : ''
                              }`}
                            >
                              <AccessibleTooltip
                                content={`${book.title}${book.author ? ` — ${book.author}` : ''} (${pct}%)`}
                                side="top"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (suppressClickRef.current) return;
                                    updateBook(book.id, (b) => ({
                                      ...b,
                                      lastReadAt: new Date().toISOString(),
                                      status: b.status === 'quero_ler' ? 'lendo' : b.status,
                                    }));
                                    onSelectBook(book.id);
                                  }}
                                  aria-label={`Abrir ${book.title}${book.author ? ` de ${book.author}` : ''}`}
                                  style={{
                                    width: `${widthPx}px`,
                                    height: `${heightPx}px`,
                                    background: `linear-gradient(90deg, rgba(255,255,255,0.16) 0%, ${book.coverColor || 'var(--accent-primary)'} 16%, ${book.coverColor || 'var(--accent-primary)'} 84%, rgba(0,0,0,0.45) 100%)`,
                                    WebkitTouchCallout: 'none',
                                    WebkitUserSelect: 'none',
                                  }}
                                  className="odira-book-spine relative rounded-t-[4px] border border-black/40 shadow-[2px_0_8px_rgba(0,0,0,0.55)] flex flex-col items-center justify-between py-2.5 px-1 text-white overflow-hidden cursor-pointer select-none"
                                >
                                  {/* Classic top & bottom spine bands */}
                                  <span
                                    aria-hidden="true"
                                    className="w-full h-1 rounded-full bg-[var(--lib-spine-trim)] shrink-0"
                                  />
                                  {/* Vertical Title + Author */}
                                  <div
                                    className="flex-1 min-h-0 flex items-center justify-center overflow-hidden py-1"
                                    style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                                  >
                                    <span className="font-editorial text-[11px] font-bold leading-tight tracking-wide text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.75)] line-clamp-2 max-h-full">
                                      {book.title}
                                    </span>
                                  </div>
                                  {book.author && (
                                    <span
                                      className="text-[8.5px] font-medium text-white/80 truncate max-h-14 overflow-hidden"
                                      style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                                    >
                                      {book.author}
                                    </span>
                                  )}
                                  {/* Bottom progress & band */}
                                  <div className="w-full space-y-1 shrink-0">
                                    {pct > 0 && (
                                      <div className="w-full h-1 rounded-full bg-black/35 overflow-hidden">
                                        <div
                                          className="h-full bg-[var(--lib-spine-progress)]"
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                    )}
                                    <span
                                      aria-hidden="true"
                                      className="block w-full h-1 rounded-full bg-[var(--lib-spine-trim)]"
                                    />
                                  </div>
                                </button>
                              </AccessibleTooltip>
                            </div>
                          );
                        })
                      )}
                        </div>
                        {/* Classic Wooden Shelf Plank (expands with horizontal scroll) */}
                        <div aria-hidden="true" className="odira-wooden-plank" />
                      </div>
                    </div>
                  ) : (
                    <>
                    <div className="px-4 sm:px-5 pt-3 pb-2 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 min-h-[180px]">
                      {shelfBooks.length === 0 ? (
                        <div className="col-span-full py-10 text-center text-[11px] text-amber-100/40 select-none">
                          Arraste livros para esta prateleira
                        </div>
                      ) : (
                        shelfBooks.map((book) => {
                          const pct =
                            book.status === 'quero_ler' && book.currentUnit <= 1
                              ? 0
                              : computeBookProgress(book);
                          const remMin = estimateRemainingMinutes(book);
                          const syncing = syncProgress[book.id];
                          const isSynced = Boolean(book.driveFileId);
                          return (
                            <div
                              key={book.id}
                              data-book-id={book.id}
                              draggable
                              onPointerDown={(e) => startTouchBookDrag(e, book)}
                              onDragStart={(e) => {
                                setDraggedBookId(book.id);
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', book.id);
                              }}
                              onDragEnd={() => {
                                setDraggedBookId(null);
                                setDragOverShelfId(undefined);
                              }}
                              onDragOver={(e) => {
                                if (!draggedBookId || draggedBookId === book.id) return;
                                e.preventDefault();
                              }}
                              onDrop={(e) => {
                                if (!draggedBookId || draggedBookId === book.id) return;
                                e.preventDefault();
                                e.stopPropagation();
                                handleDropBookOnShelf(shelfRow.id, book.id);
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (touchDragRef.current || draggedBookId) return;
                                openMenu(
                                  e,
                                  [
                                    {
                                      id: 'open',
                                      label: 'Ler',
                                      icon: <BookOpen className="w-3.5 h-3.5" />,
                                      onSelect: () => {
                                        updateBook(book.id, (b) => ({
                                          ...b,
                                          lastReadAt: new Date().toISOString(),
                                          status: b.status === 'quero_ler' ? 'lendo' : b.status,
                                        }));
                                        onSelectBook(book.id);
                                      },
                                    },
                                    ...(book.format === 'pdf' && onOpenInPdfEditor
                                      ? [
                                          {
                                            id: 'pdf_edit',
                                            label: 'Abrir no Editor PDF',
                                            icon: <FilePenLine className="w-3.5 h-3.5" />,
                                            onSelect: () => onOpenInPdfEditor(book.id),
                                          },
                                        ]
                                      : []),
                                    {
                                      id: 'edit',
                                      label: 'Capa e detalhes',
                                      icon: <ImagePlus className="w-3.5 h-3.5" />,
                                      onSelect: () => setEditingBook(book),
                                    },
                                    {
                                      id: 'del',
                                      label: 'Remover',
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      danger: true,
                                      onSelect: () => void handleDeleteBook(book),
                                    },
                                  ],
                                  book.title
                                );
                              }}
                              style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
                              className={`group flex flex-col gap-1.5 select-none ${
                                draggedBookId === book.id ? 'opacity-45 scale-95' : ''
                              }`}
                            >
                              <div
                                onClick={() => {
                                  if (suppressClickRef.current) return;
                                  updateBook(book.id, (b) => ({
                                    ...b,
                                    lastReadAt: new Date().toISOString(),
                                    status: b.status === 'quero_ler' ? 'lendo' : b.status,
                                  }));
                                  onSelectBook(book.id);
                                }}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    onSelectBook(book.id);
                                  }
                                }}
                                className="relative aspect-[2/3] w-full rounded-xl overflow-hidden border border-white/15 hover:border-[var(--cg-accent)] cursor-pointer transition-transform duration-200 hover:-translate-y-1.5 shadow-md bg-[#141820]"
                              >
                                {book.coverDataUrl ? (
                                  <img
                                    src={book.coverDataUrl}
                                    alt={book.title}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div
                                    className="w-full h-full p-3 flex flex-col justify-between relative"
                                    style={{
                                      background: `linear-gradient(155deg, ${book.coverColor} 0%, #0E1116 100%)`,
                                    }}
                                  >
                                    <div className="text-[10px] font-mono uppercase text-white/60">
                                      {book.format}
                                    </div>
                                    <div className="space-y-1">
                                      <div className="font-editorial text-xs font-semibold text-white line-clamp-4">
                                        {book.title}
                                      </div>
                                      {book.author && (
                                        <div className="text-[10px] text-white/70 truncate">
                                          {book.author}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}
                                {(isSynced || syncing) && (
                                  <div className="absolute top-2 left-2 z-10 px-1.5 py-0.5 rounded-md bg-[#0E1116]/80 border border-white/15 text-[10px] font-mono text-emerald-300 inline-flex items-center gap-1">
                                    {syncing ? (
                                      <Loader2 className="w-3 h-3 animate-spin text-sky-300" />
                                    ) : (
                                      <CloudCheck className="w-3 h-3 text-emerald-400" />
                                    )}
                                  </div>
                                )}
                                <div className="absolute inset-x-0 bottom-0 pt-5 pb-1.5 px-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none">
                                  <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono tabular-nums text-white/85 mb-1">
                                    <span>{pct}%</span>
                                    {remMin !== null && (
                                      <span className="truncate opacity-85">
                                        {formatRemainingTime(remMin)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="h-1 w-full rounded-full bg-white/20 overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-[#818CF8]"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                              <div className="px-0.5 min-w-0">
                                <div className="text-xs font-medium text-amber-50/95 truncate">
                                  {book.title}
                                </div>
                                {book.author && (
                                  <div className="text-[10px] text-amber-100/60 truncate">
                                    {book.author}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                    {/* Classic Wooden Shelf Plank */}
                    <div aria-hidden="true" className="odira-wooden-plank" />
                    </>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-[var(--cg-border)] border border-[var(--cg-border)] rounded-xl overflow-hidden bg-[var(--cg-surface)]">
            {filteredBooks.map((book) => {
              const pct =
                book.status === 'quero_ler' && book.currentUnit <= 1
                  ? 0
                  : computeBookProgress(book);
              const remMin = estimateRemainingMinutes(book);
              const syncing = syncProgress[book.id];
              const isSynced = Boolean(book.driveFileId);
              return (
                <div
                  key={book.id}
                  onClick={() => onSelectBook(book.id)}
                  className="flex items-center gap-3 px-4 py-2.5 hover:bg-[var(--hover-tint)] cursor-pointer transition-colors"
                >
                  <div
                    className="w-8 h-11 rounded overflow-hidden shrink-0 border border-[var(--cg-border)]"
                    style={{ backgroundColor: book.coverColor }}
                  >
                    {book.coverDataUrl && (
                      <img
                        src={book.coverDataUrl}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-medium text-[var(--cg-ink)] truncate">
                        {book.title}
                      </span>
                      {isSynced && (
                        <AccessibleTooltip content="Salvo no Google Drive" side="top">
                          <span
                            aria-label="Salvo no Google Drive"
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono shrink-0"
                          >
                            <CloudCheck className="w-3 h-3" />
                            <span>Drive</span>
                          </span>
                        </AccessibleTooltip>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--cg-ink-muted)] truncate">
                      {[
                        book.author,
                        book.format.toUpperCase(),
                        `${book.currentUnit}/${book.totalUnits}`,
                        `${pct}%`,
                        formatBytesPt(book.fileSize),
                        LIBRARY_STATUS_LABELS[book.status],
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {firebaseUid && (
                      <AccessibleTooltip
                        content={isSynced ? 'Re-sincronizar na nuvem' : 'Sincronizar na nuvem'}
                        side="bottom"
                      >
                        <button
                          type="button"
                          disabled={Boolean(syncing)}
                          aria-label="Sincronizar na nuvem"
                          onClick={(e) => {
                            e.stopPropagation();
                            void syncBookToCloud(book);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] border border-[var(--cg-border)] rounded-md disabled:opacity-50 cursor-pointer"
                        >
                          {syncing ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span className="font-mono">
                                {syncing.done}/{syncing.total}
                              </span>
                            </>
                          ) : (
                            <>
                              <CloudUpload className="w-3 h-3" />
                              <span className="hidden md:inline">
                                {isSynced ? 'Re-sinc.' : 'Nuvem'}
                              </span>
                            </>
                          )}
                        </button>
                      </AccessibleTooltip>
                    )}
                    <AccessibleTooltip content="Capa e detalhes" side="bottom">
                      <button
                        type="button"
                        aria-label="Editar detalhes"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingBook(book);
                        }}
                        className="w-8 h-8 inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] rounded cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Remover livro" side="bottom">
                      <button
                        type="button"
                        aria-label="Remover livro"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteBook(book);
                        }}
                        className="w-8 h-8 inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-rose-400 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating ghost preview while dragging a book by touch on mobile */}
      {touchDragGhost && (
        <div
          aria-hidden="true"
          className="fixed z-50 pointer-events-none px-3 py-2 rounded-lg border border-white/25 shadow-2xl text-white text-xs font-medium max-w-[180px] truncate -translate-x-1/2 -translate-y-full"
          style={{
            left: `${touchDragGhost.x}px`,
            top: `${touchDragGhost.y - 14}px`,
            backgroundColor: touchDragGhost.color,
          }}
        >
          {touchDragGhost.title}
        </div>
      )}

      {/* Drag-and-drop overlay */}
      {dragActive && (
        <div className="absolute inset-0 z-30 bg-[#0E1116]/85 backdrop-blur-xs border-2 border-dashed border-[var(--cg-accent)] flex items-center justify-center pointer-events-none">
          <div className="flex flex-col items-center gap-2 text-[var(--cg-ink)]">
            <Upload className="w-8 h-8 text-[var(--cg-accent-text)]" />
            <span className="text-sm font-medium">Solte PDF, EPUB, MD ou TXT</span>
          </div>
        </div>
      )}

      {/* Cover & metadata modal */}
      {editingBook && (
        <CoverEditModal
          book={editingBook}
          collections={allCollections}
          shelves={shelves}
          onClose={() => setEditingBook(null)}
          onSave={(updated) => {
            updateBook(updated.id, () => updated);
            setEditingBook(null);
            onNotify('Atualizado.');
          }}
        />
      )}
    </div>
  );
}

// --- Edit & Custom Cover Modal ---

function CoverEditModal({
  book,
  collections,
  shelves,
  onClose,
  onSave,
}: {
  book: LibraryBook;
  collections: string[];
  shelves: LibraryBookshelf[];
  onClose: () => void;
  onSave: (updated: LibraryBook) => void;
}) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [collection, setCollection] = useState(book.collection);
  const [shelfId, setShelfId] = useState<string>(book.shelfId || '');
  const [status, setStatus] = useState<LibraryReadStatus>(book.status);
  const [coverColor, setCoverColor] = useState(book.coverColor);
  const [coverDataUrl, setCoverDataUrl] = useState<string | undefined>(book.coverDataUrl);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);

  const handleUploadCover = async (file: File | Blob) => {
    const dataUrl = await compressImageBlobToCover(file, 380);
    if (dataUrl) setCoverDataUrl(dataUrl);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      ...book,
      title: title.trim() || book.title,
      author: author.trim(),
      collection: collection.trim(),
      shelfId: shelfId || null,
      status,
      coverColor,
      coverDataUrl,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Capa e detalhes"
        className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Capa e detalhes</h2>
          <AccessibleTooltip content="Fechar" side="left">
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="w-8 h-8 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>

        <div className="flex gap-4 items-start">
          <div className="w-24 aspect-[2/3] rounded-lg overflow-hidden border border-[var(--border-subtle)] shrink-0 relative">
            {coverDataUrl ? (
              <img src={coverDataUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <div
                className="w-full h-full p-2 flex items-end"
                style={{ background: `linear-gradient(155deg, ${coverColor} 0%, var(--bg-app) 100%)` }}
              >
                <span className="font-editorial text-[10px] text-white/90 line-clamp-3 leading-tight">
                  {title || 'Capa'}
                </span>
              </div>
            )}
          </div>
          <div className="flex-1 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => imgRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--cg-accent)] cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Capa</span>
              </button>
              <AccessibleTooltip content="Importar capa do Google Photos ou Pinterest" side="bottom">
                <button
                  type="button"
                  onClick={() => setMediaModalOpen(true)}
                  aria-label="Importar capa da nuvem"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--cg-accent)] cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              {coverDataUrl && (
                <AccessibleTooltip content="Remover capa" side="bottom">
                  <button
                    type="button"
                    onClick={() => setCoverDataUrl(undefined)}
                    aria-label="Remover capa"
                    className="w-8 h-8 inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-rose-400 rounded-lg border border-[var(--border-subtle)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              )}
              <input
                ref={imgRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadCover(f);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LIBRARY_COVER_PALETTE.map((c) => (
                <AccessibleTooltip key={c.hex} content={c.label} side="top">
                  <button
                    type="button"
                    aria-label={c.label}
                    onClick={() => {
                      setCoverColor(c.hex);
                      setCoverDataUrl(undefined);
                    }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      !coverDataUrl && coverColor === c.hex
                        ? 'border-white scale-110'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                </AccessibleTooltip>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título"
            aria-label="Título"
            className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
          />
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Autor / Criador"
            aria-label="Autor"
            className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
          />
          <select
            value={shelfId}
            onChange={(e) => setShelfId(e.target.value)}
            aria-label="Prateleira"
            className="w-full px-2.5 py-2 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
          >
            <option value="">Prateleira Padrão</option>
            {shelves.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              list="lib-collections-list"
              value={collection}
              onChange={(e) => setCollection(e.target.value)}
              placeholder="Coleção"
              aria-label="Coleção"
              className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
            />
            <datalist id="lib-collections-list">
              {collections.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as LibraryReadStatus)}
              aria-label="Status"
              className="w-full px-2.5 py-2 text-xs rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
            >
              <option value="quero_ler">Quero ler</option>
              <option value="lendo">Lendo</option>
              <option value="lido">Lido</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--hover-tint)] rounded-lg cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 text-xs font-medium text-[var(--accent-contrast)] bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] rounded-lg cursor-pointer"
          >
            Salvar
          </button>
        </div>
      </form>
      <MediaImportModal
        open={mediaModalOpen}
        onClose={() => setMediaModalOpen(false)}
        title="Capa do livro"
        onImport={async (items) => {
          const first = items[0];
          if (!first) return;
          if (first.blob) {
            await handleUploadCover(first.blob);
          } else {
            setCoverDataUrl(first.dataUrl);
          }
        }}
      />
    </div>
  );
}

function PdfCanvasPage({
  pdfDoc,
  pageNumber,
  zoom,
  rotation,
  filterClass,
  onVisible,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  rotation: number;
  filterClass: string;
  onVisible?: (page: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [textSpans, setTextSpans] = useState<
    Array<{ id: string; text: string; left: number; top: number; fontSize: number; scaleX: number }>
  >([]);
  const [cssSize, setCssSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !onVisible) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInView(entry.isIntersecting);
          if (entry.isIntersecting && entry.intersectionRatio > 0.4) {
            onVisible(pageNumber);
          }
        }
      },
      { rootMargin: '600px 0px', threshold: [0, 0.45] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [pageNumber, onVisible]);

  useEffect(() => {
    if (!inView) return;
    const canvas = ref.current;
    if (!canvas) return;
    let active = true;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    (async () => {
      const page = await pdfDoc.getPage(Math.min(pdfDoc.numPages, Math.max(1, pageNumber)));
      if (!active) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale: zoom * dpr, rotation });
      const cssViewport = page.getViewport({ scale: zoom, rotation });
      const cssW = Math.round(viewport.width / dpr);
      const cssH = Math.round(viewport.height / dpr);
      setCssSize({ w: cssW, h: cssH });
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      renderTask = page.render({ canvasContext: ctx, viewport, canvas });
      await renderTask.promise;

      // Build selectable transparent text layer aligned over canvas
      const textContent = await page.getTextContent();
      if (!active) return;
      const spans: Array<{
        id: string;
        text: string;
        left: number;
        top: number;
        fontSize: number;
        scaleX: number;
      }> = [];
      textContent.items.forEach((item, idx) => {
        if (!('str' in item) || !item.str || !item.str.trim()) return;
        const tx = Util.transform(cssViewport.transform, item.transform);
        const fontHeight = Math.max(8, Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 12);
        const targetWidth = (item.width || 0) * zoom;
        const approxRatio = targetWidth > 0 ? Math.max(0.5, Math.min(1.8, targetWidth / Math.max(4, item.str.length * fontHeight * 0.52))) : 1;
        spans.push({
          id: `${pageNumber}_${idx}`,
          text: item.str,
          left: tx[4],
          top: tx[5] - fontHeight * 0.85,
          fontSize: fontHeight,
          scaleX: approxRatio,
        });
      });
      setTextSpans(spans);
    })().catch(() => undefined);
    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, zoom, rotation, inView]);

  return (
    <div
      ref={hostRef}
      data-pdf-page={pageNumber}
      style={cssSize.w ? { width: cssSize.w, height: cssSize.h } : undefined}
      className="relative shadow-2xl rounded-lg overflow-hidden border border-white/10 bg-[#151922] min-h-[260px]"
    >
      <canvas ref={ref} className={`block transition-all ${filterClass}`} />
      {textSpans.length > 0 && (
        <div
          aria-label={`Texto selecionável da página ${pageNumber}`}
          className="absolute inset-0 select-text overflow-hidden"
        >
          {textSpans.map((sp) => (
            <span
              key={sp.id}
              style={{
                position: 'absolute',
                left: `${sp.left}px`,
                top: `${sp.top}px`,
                fontSize: `${sp.fontSize}px`,
                lineHeight: 1,
                transform: `scaleX(${sp.scaleX.toFixed(2)})`,
                transformOrigin: '0 0',
                color: 'transparent',
                whiteSpace: 'pre',
                cursor: 'text',
              }}
              className="selection:bg-sky-400/35"
            >
              {sp.text}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Built-in PdfCraft & EPUB/TXT/MD Reader ---

function BookReaderView({
  book,
  firebaseUid,
  syncState,
  onSyncToCloud,
  onExtractExcerptToNote,
  onSaveWordToDictionary,
  readerTheme,
  readerFontSize,
  readerFontFamily,
  readerLineHeight,
  pdfViewMode,
  onChangeTheme,
  onChangeFontSize,
  onChangeFontFamily,
  onChangeLineHeight,
  onChangePdfViewMode,
  onBack,
  onUpdateBook,
  onDownload,
  onExportNotes,
  onEditMeta,
  onReattachFile,
  onNotify,
  onMajorChange,
}: {
  book: LibraryBook;
  firebaseUid?: string | null;
  syncState?: { done: number; total: number } | null;
  onSyncToCloud?: () => void;
  onExtractExcerptToNote?: (bookTitle: string, excerpt: string) => void;
  onSaveWordToDictionary?: (payload: {
    word: string;
    pos: string;
    translation: string;
    notes: string;
    root?: string;
    example?: string;
  }) => void;
  readerTheme: LibraryReaderTheme;
  readerFontSize: number;
  readerFontFamily: 'serif' | 'sans' | 'mono';
  readerLineHeight: number;
  pdfViewMode: LibraryPdfViewMode;
  onChangeTheme: (t: LibraryReaderTheme) => void;
  onChangeFontSize: (s: number) => void;
  onChangeFontFamily: (f: 'serif' | 'sans' | 'mono') => void;
  onChangeLineHeight: (lh: number) => void;
  onChangePdfViewMode: (m: LibraryPdfViewMode) => void;
  onBack: () => void;
  onUpdateBook: (fn: (b: LibraryBook) => LibraryBook) => void;
  onDownload: () => void;
  onExportNotes: () => void;
  onEditMeta: () => void;
  onReattachFile: (file: File) => Promise<void>;
  onNotify: (msg: string) => void;
  onMajorChange?: () => void;
}) {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [chapters, setChapters] = useState<ParsedReaderChapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingFromCloud, setDownloadingFromCloud] = useState(false);
  const [missingBlob, setMissingBlob] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchExecuted, setSearchExecuted] = useState(false);
  const [activeHitIndex, setActiveHitIndex] = useState(0);
  const [searchHits, setSearchHits] = useState<Array<{ unit: number; snippet: string }>>([]);
  const [unitDraft, setUnitDraft] = useState(String(book.currentUnit || 1));
  const [noteText, setNoteText] = useState('');
  const [quoteText, setQuoteText] = useState('');
  const [noteColor, setNoteColor] = useState(ANNOTATION_COLORS[0]);
  const [bookmarkMenuOpen, setBookmarkMenuOpen] = useState(false);
  const [selectedExcerpt, setSelectedExcerpt] = useState('');
  const [dictResult, setDictResult] = useState<QuickDictionaryResult | null>(null);
  const [dictPos, setDictPos] = useState<{ top: number; left: number } | null>(null);
  const [dictLoadingOnline, setDictLoadingOnline] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const handleReaderSelection = useCallback(() => {
    const sel = window.getSelection();
    const text = sel?.toString().trim() || '';
    if (!text || text.length < 2) {
      return;
    }
    const wordCount = text.split(/\s+/).length;
    if (text.length <= 56 && wordCount <= 4) {
      const lookup = lookupDictionaryEntry(text);
      setDictResult(lookup);
      if (sel && sel.rangeCount > 0) {
        const r = sel.getRangeAt(0).getBoundingClientRect();
        setDictPos({
          top: Math.max(56, Math.min(window.innerHeight - 250, r.bottom + 8)),
          left: Math.max(16, Math.min(window.innerWidth - 340, r.left)),
        });
      }
    } else {
      setDictResult(null);
      setDictPos(null);
    }
    if (text.length >= 4) {
      setSelectedExcerpt(text.slice(0, 600));
    }
  }, []);

  const viewportRef = useRef<HTMLDivElement>(null);
  const reattachRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const restoredScrollRef = useRef(false);

  const currentUnit = Math.max(1, Math.min(book.totalUnits || 1, book.currentUnit || 1));

  useEffect(() => {
    setUnitDraft(String(currentUnit));
  }, [currentUnit]);

  const resolveBookBlob = useCallback(async (): Promise<Blob | null> => {
    if (book.blobId) {
      const local = await getBlob(book.blobId);
      if (local) return local;
    }
    if (book.driveFileId && hasDriveConnection()) {
      setDownloadingFromCloud(true);
      try {
        const targetBlobId = book.blobId || `lib_${book.id}`;
        const remoteBlob = await downloadLibraryBookFromDrive({
          driveFileId: book.driveFileId,
          blobId: targetBlobId,
          fileName: book.fileName || `${book.title}.${book.format}`,
          mimeType: book.format === 'pdf' ? 'application/pdf' : 'application/epub+zip',
        });
        if (remoteBlob) {
          if (!book.blobId) {
            onUpdateBook((b) => ({ ...b, blobId: targetBlobId }));
          }
          onNotify(`"${book.title}" restaurado do Google Drive.`);
          return remoteBlob;
        }
      } catch {
        // Fallback to missingBlob UI
      } finally {
        setDownloadingFromCloud(false);
      }
    }
    return null;
  }, [book.blobId, book.driveFileId, book.fileName, book.format, book.id, book.title, onNotify, onUpdateBook]);

  useEffect(() => {
    let cancelled = false;
    let loadedPdf: PDFDocumentProxy | null = null;
    setLoading(true);
    setMissingBlob(false);
    restoredScrollRef.current = false;

    (async () => {
      if (book.format === 'pdf') {
        const blob = await resolveBookBlob();
        if (!blob) {
          if (!cancelled) {
            setMissingBlob(true);
            setLoading(false);
          }
          return;
        }
        const doc = await loadPdfDocument(blob);
        loadedPdf = doc;
        if (!cancelled) {
          setPdfDoc(doc);
          if (doc.numPages && doc.numPages !== book.totalUnits) {
            onUpdateBook((b) => ({
              ...b,
              totalUnits: doc.numPages,
              lastReadAt: new Date().toISOString(),
            }));
          } else {
            onUpdateBook((b) => ({ ...b, lastReadAt: new Date().toISOString() }));
          }
          setLoading(false);
        }
      } else if (book.format === 'epub') {
        const blob = await resolveBookBlob();
        if (!blob) {
          if (!cancelled) {
            setMissingBlob(true);
            setLoading(false);
          }
          return;
        }
        const parsed = await parseEpubBlob(blob, book.title);
        if (!cancelled) {
          setChapters(parsed.chapters);
          onUpdateBook((b) => ({
            ...b,
            totalUnits: Math.max(1, parsed.chapters.length),
            lastReadAt: new Date().toISOString(),
          }));
          setLoading(false);
        }
      } else {
        let text = book.inlineText;
        if (text === undefined && (book.blobId || (firebaseUid && book.cloudChunkCount))) {
          const blob = await resolveBookBlob();
          if (blob) text = await blob.text();
        }
        if (text === undefined) {
          if (!cancelled) {
            setMissingBlob(true);
            setLoading(false);
          }
          return;
        }
        const parsed = parsePlainTextChapters(text, book.title);
        if (!cancelled) {
          setChapters(parsed);
          onUpdateBook((b) => ({
            ...b,
            totalUnits: Math.max(1, parsed.length),
            lastReadAt: new Date().toISOString(),
          }));
          setLoading(false);
        }
      }
    })().catch(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
      if (loadedPdf) {
        void loadedPdf.cleanup(false).catch(() => undefined);
        void (loadedPdf as { destroy?: () => Promise<void> }).destroy?.().catch(() => undefined);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, book.blobId, book.format, reloadTick]);

  // Restore saved page position when entering PDF scroll mode
  useEffect(() => {
    if (
      !loading &&
      book.format === 'pdf' &&
      pdfDoc &&
      pdfViewMode === 'scroll' &&
      !restoredScrollRef.current &&
      currentUnit > 1
    ) {
      restoredScrollRef.current = true;
      requestAnimationFrame(() => {
        const el = viewportRef.current?.querySelector(`[data-pdf-page="${currentUnit}"]`);
        el?.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
    }
  }, [book.format, currentUnit, loading, pdfDoc, pdfViewMode]);

  const goToUnit = useCallback(
    (next: number, scrollIntoView = true) => {
      const clamped = Math.max(1, Math.min(book.totalUnits || 1, next));
      onUpdateBook((b) => ({
        ...b,
        currentUnit: clamped,
        lastReadAt: new Date().toISOString(),
        status:
          clamped >= b.totalUnits && b.totalUnits > 1
            ? 'lido'
            : b.status === 'quero_ler'
              ? 'lendo'
              : b.status,
      }));
      if (scrollIntoView && book.format === 'pdf' && pdfViewMode === 'scroll') {
        const el = viewportRef.current?.querySelector(`[data-pdf-page="${clamped}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [book.format, book.totalUnits, onUpdateBook, pdfViewMode]
  );

  const handleFitWidth = async () => {
    if (!pdfDoc || !viewportRef.current) return;
    try {
      const page = await pdfDoc.getPage(currentUnit);
      const vp = page.getViewport({ scale: 1, rotation });
      const avail = viewportRef.current.clientWidth - 64;
      const target = pdfViewMode === 'spread' ? (avail - 20) / (vp.width * 2) : avail / vp.width;
      setZoom(Math.max(0.45, Math.min(2.6, Number(target.toFixed(2)))));
    } catch {
      // ignore
    }
  };

  const renderHighlightedText = (text: string, query: string): ReactNode => {
    const q = query.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');
    const parts = text.split(regex);
    if (parts.length <= 1) return text;
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark
          key={idx}
          className="bg-amber-400/35 text-inherit rounded px-0.5 font-medium"
        >
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  const jumpToHit = (idx: number, list = searchHits) => {
    if (list.length === 0) return;
    const safe = ((idx % list.length) + list.length) % list.length;
    setActiveHitIndex(safe);
    goToUnit(list[safe].unit);
  };

  // Run Ctrl+F in-book search across PDF, EPUB, TXT and MD
  const runSearch = async (e?: FormEvent) => {
    e?.preventDefault();
    const q = searchTerm.trim().toLowerCase();
    if (!q) {
      setSearchHits([]);
      setSearchExecuted(false);
      setActiveHitIndex(0);
      return;
    }
    setSearching(true);
    setSearchExecuted(true);
    try {
      const hits: Array<{ unit: number; snippet: string }> = [];
      const collectMatches = (unit: number, fullText: string) => {
        const lower = fullText.toLowerCase();
        let pos = 0;
        let perUnit = 0;
        while (perUnit < 3 && hits.length < 80) {
          const idx = lower.indexOf(q, pos);
          if (idx === -1) break;
          const start = Math.max(0, idx - 35);
          const end = Math.min(fullText.length, idx + q.length + 75);
          const prefix = start > 0 ? '…' : '';
          const suffix = end < fullText.length ? '…' : '';
          hits.push({
            unit,
            snippet: `${prefix}${fullText.slice(start, end).trim()}${suffix}`,
          });
          pos = idx + q.length;
          perUnit += 1;
        }
      };

      if (book.format === 'pdf' && pdfDoc) {
        const maxScan = Math.min(pdfDoc.numPages, 300);
        for (let p = 1; p <= maxScan && hits.length < 80; p++) {
          const page = await pdfDoc.getPage(p);
          const content = await page.getTextContent();
          const text = content.items
            .map((it) => ('str' in it ? it.str : ''))
            .join(' ');
          collectMatches(p, text);
        }
      } else {
        for (let i = 0; i < chapters.length && hits.length < 80; i++) {
          const full = chapters[i].paragraphs.map((p) => p.text).join(' ');
          collectMatches(i + 1, full);
        }
      }
      setSearchHits(hits);
      setActiveHitIndex(0);
      if (hits.length > 0) {
        goToUnit(hits[0].unit);
      }
    } finally {
      setSearching(false);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 30);
        return;
      }
      if (e.key === 'Escape') {
        setAppearanceOpen(false);
        setBookmarkMenuOpen(false);
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const step = book.format === 'pdf' && pdfViewMode === 'spread' ? 2 : 1;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') goToUnit(currentUnit + step);
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') goToUnit(currentUnit - step);
      if (e.key === '+' || e.key === '=') {
        if (book.format === 'pdf') setZoom((z) => Math.min(2.6, +(z + 0.15).toFixed(2)));
        else onChangeFontSize(readerFontSize + 1);
      }
      if (e.key === '-') {
        if (book.format === 'pdf') setZoom((z) => Math.max(0.45, +(z - 0.15).toFixed(2)));
        else onChangeFontSize(readerFontSize - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [book.format, currentUnit, goToUnit, onChangeFontSize, pdfViewMode, readerFontSize]);

  const currentBookmark = book.bookmarks.find((bm) => bm.unit === currentUnit) || null;
  const isBookmarked = Boolean(currentBookmark);

  const upsertBookmarkWithColor = (hexColor: string) => {
    const label =
      book.format === 'pdf'
        ? `Página ${currentUnit}`
        : chapters[currentUnit - 1]?.title || `Capítulo ${currentUnit}`;
    onUpdateBook((b) => {
      const existing = b.bookmarks.find((bm) => bm.unit === currentUnit);
      if (existing) {
        return {
          ...b,
          bookmarks: b.bookmarks.map((bm) =>
            bm.unit === currentUnit ? { ...bm, color: hexColor } : bm
          ),
        };
      }
      return {
        ...b,
        bookmarks: [
          ...b.bookmarks,
          {
            id: generateId('bm'),
            unit: currentUnit,
            label,
            color: hexColor,
            createdAt: new Date().toISOString(),
          },
        ].sort((a, b2) => a.unit - b2.unit),
      };
    });
    setBookmarkMenuOpen(false);
  };

  const removeCurrentBookmark = () => {
    onUpdateBook((b) => ({
      ...b,
      bookmarks: b.bookmarks.filter((bm) => bm.unit !== currentUnit),
    }));
    setBookmarkMenuOpen(false);
  };

  const handleAddAnnotation = (e: FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    const ann: LibraryAnnotation = {
      id: generateId('ann'),
      unit: currentUnit,
      quote: quoteText.trim() || undefined,
      note: noteText.trim(),
      color: noteColor,
      createdAt: new Date().toISOString(),
    };
    onUpdateBook((b) => ({ ...b, annotations: [ann, ...b.annotations] }));
    setNoteText('');
    setQuoteText('');
  };

  const textSurfaceClass =
    readerTheme === 'oled'
      ? 'bg-[#000000] text-[#E5E7EB] border-white/10'
      : readerTheme === 'sepia'
        ? 'bg-[#1D1914] text-[#E9DFCE] border-[var(--cg-border)]'
        : readerTheme === 'original'
          ? 'bg-[#181C24] text-[#EDF2F7] border-[var(--cg-border)]'
          : 'bg-[#11151C] text-[#E2E8F0] border-[var(--cg-border)]';

  const fontClass =
    readerFontFamily === 'mono'
      ? 'font-mono'
      : readerFontFamily === 'sans'
        ? 'font-sans'
        : 'font-editorial';

  const cycleFontFamily = () => {
    const order: Array<'serif' | 'sans' | 'mono'> = ['serif', 'sans', 'mono'];
    const next = order[(order.indexOf(readerFontFamily) + 1) % order.length];
    onChangeFontFamily(next);
  };

  const progressPct =
    book.totalUnits > 0 ? Math.round((currentUnit / book.totalUnits) * 100) : 0;

  const activeChapter = chapters[currentUnit - 1];

  return (
    <div
      className={`h-full flex flex-col overflow-hidden ${
        book.format === 'pdf'
          ? 'bg-[#0B0E13]'
          : readerTheme === 'oled'
            ? 'bg-black'
            : 'bg-[#0B0E13]'
      }`}
    >
      {/* Simplified, Distraction-Free Reader Toolbar */}
      <div
        data-testid="distraction-free-reader-header"
        className="h-11 px-2.5 sm:px-4 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between gap-2 shrink-0 relative"
      >
        <div className="flex items-center gap-1 min-w-0">
          <AccessibleTooltip content="Voltar à estante" side="bottom">
            <button
              type="button"
              onClick={onBack}
              aria-label="Voltar à estante"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content={book.format === 'pdf' ? 'Páginas' : 'Sumário'} side="bottom">
            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              aria-label="Alternar sumário"
              aria-pressed={leftOpen}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg cursor-pointer shrink-0 ${
                leftOpen
                  ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <span className="text-xs font-medium text-[var(--cg-ink)] truncate max-w-[110px] sm:max-w-[220px] px-1">
            {book.title}
          </span>
        </div>

        {/* Clean Unit Navigator */}
        <div className="flex items-center gap-1 shrink-0">
          <AccessibleTooltip content="Página anterior" shortcut="←" side="bottom">
            <button
              type="button"
              onClick={() =>
                goToUnit(currentUnit - (book.format === 'pdf' && pdfViewMode === 'spread' ? 2 : 1))
              }
              disabled={currentUnit <= 1}
              aria-label="Página anterior"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseInt(unitDraft, 10);
              if (Number.isFinite(parsed)) goToUnit(parsed);
            }}
            className="flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]"
          >
            <input
              type="text"
              inputMode="numeric"
              value={unitDraft}
              onChange={(e) => setUnitDraft(e.target.value)}
              aria-label="Ir para página ou capítulo"
              className="w-10 text-center py-0.5 rounded bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
            />
            <span>/ {book.totalUnits}</span>
          </form>
          <AccessibleTooltip content="Próxima página" shortcut="→" side="bottom">
            <button
              type="button"
              onClick={() =>
                goToUnit(currentUnit + (book.format === 'pdf' && pdfViewMode === 'spread' ? 2 : 1))
              }
              disabled={currentUnit >= book.totalUnits}
              aria-label="Próxima página"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>

        {/* Minimal Essential Reading Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <div className="relative">
            <AccessibleTooltip content="Ajustes de leitura e aparência" side="bottom">
              <button
                type="button"
                onClick={() => {
                  setAppearanceOpen((v) => !v);
                  setBookmarkMenuOpen(false);
                }}
                aria-label="Ajustes de leitura"
                aria-expanded={appearanceOpen}
                className={`w-8 h-8 inline-flex items-center justify-center rounded-lg cursor-pointer ${
                  appearanceOpen
                    ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </AccessibleTooltip>

            {appearanceOpen && (
              <div
                role="dialog"
                aria-label="Opções de leitura"
                className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl p-3 space-y-3"
              >
                {book.format === 'pdf' ? (
                  <>
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Modo de página
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { id: 'single' as const, label: 'Única', icon: BookCopy },
                          { id: 'scroll' as const, label: 'Contínua', icon: ScrollText },
                          { id: 'spread' as const, label: 'Dupla', icon: Columns2 },
                        ].map((m) => {
                          const Icon = m.icon;
                          const active = pdfViewMode === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => onChangePdfViewMode(m.id)}
                              className={`py-1.5 px-2 rounded-lg text-[11px] inline-flex flex-col items-center gap-1 border transition-colors cursor-pointer ${
                                active
                                  ? 'border-[var(--accent-primary)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{m.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        <span>Zoom</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          {Math.round(zoom * 100)}%
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <AccessibleTooltip content="Diminuir zoom" side="top">
                          <button
                            type="button"
                            onClick={() => setZoom((z) => Math.max(0.45, +(z - 0.15).toFixed(2)))}
                            aria-label="Diminuir zoom"
                            className="flex-1 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                          >
                            <ZoomOut className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                        <AccessibleTooltip content="Ajustar à largura" side="top">
                          <button
                            type="button"
                            onClick={() => void handleFitWidth()}
                            aria-label="Ajustar à largura"
                            className="flex-1 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                        <AccessibleTooltip content="Aumentar zoom" side="top">
                          <button
                            type="button"
                            onClick={() => setZoom((z) => Math.min(2.6, +(z + 0.15).toFixed(2)))}
                            aria-label="Aumentar zoom"
                            className="flex-1 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                        <AccessibleTooltip content="Girar 90°" side="top">
                          <button
                            type="button"
                            onClick={() => setRotation((r) => (r + 90) % 360)}
                            aria-label="Girar página"
                            className="flex-1 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Tipografia
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={cycleFontFamily}
                          aria-label="Alternar família da fonte"
                          className="flex-1 h-8 px-2 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] inline-flex items-center justify-center gap-1 hover:bg-[var(--hover-tint)] cursor-pointer"
                        >
                          <Type className="w-3.5 h-3.5" />
                          <span className="capitalize">{readerFontFamily}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeFontSize(readerFontSize - 1)}
                          aria-label="Diminuir fonte"
                          className="w-9 h-8 rounded-lg border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                        >
                          A-
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeFontSize(readerFontSize + 1)}
                          aria-label="Aumentar fonte"
                          className="w-9 h-8 rounded-lg border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                        >
                          A+
                        </button>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-[var(--text-secondary)]">Entrelinha</span>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeLineHeight(
                              readerLineHeight >= 2.0 ? 1.45 : +(readerLineHeight + 0.25).toFixed(2)
                            )
                          }
                          aria-label="Alternar entrelinha"
                          className="px-2 py-0.5 text-[11px] font-mono tabular-nums rounded border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                        >
                          {readerLineHeight.toFixed(2)}×
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Tema de leitura
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {READER_THEMES.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onChangeTheme(t.id)}
                            className={`px-2 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
                              readerTheme === t.id
                                ? 'border-[var(--accent-primary)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAppearanceOpen(false);
                      onEditMeta();
                    }}
                    className="flex-1 py-1.5 px-2 rounded-lg text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Detalhes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAppearanceOpen(false);
                      onDownload();
                    }}
                    className="flex-1 py-1.5 px-2 rounded-lg text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Baixar</span>
                  </button>
                  {firebaseUid && onSyncToCloud && (
                    <AccessibleTooltip content="Sincronizar na nuvem" side="top">
                      <button
                        type="button"
                        disabled={Boolean(syncState)}
                        onClick={onSyncToCloud}
                        aria-label="Sincronizar livro na nuvem"
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                      >
                        {syncState ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                        ) : book.cloudChunkCount ? (
                          <CloudCheck className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <CloudUpload className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </AccessibleTooltip>
                  )}
                </div>
              </div>
            )}
          </div>

          <AccessibleTooltip content="Buscar no livro" shortcut="Ctrl+F" side="bottom">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                setTimeout(() => searchInputRef.current?.focus(), 30);
              }}
              aria-label="Buscar no livro"
              aria-pressed={searchOpen}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg cursor-pointer ${
                searchOpen
                  ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
          </AccessibleTooltip>

          <div className="relative">
            <AccessibleTooltip
              content={isBookmarked ? 'Editar ou remover marcador' : 'Marcar página'}
              side="bottom"
            >
              <button
                type="button"
                onClick={() => {
                  setBookmarkMenuOpen((v) => !v);
                  setAppearanceOpen(false);
                }}
                aria-label="Marcar página"
                aria-expanded={bookmarkMenuOpen}
                style={isBookmarked ? { color: currentBookmark?.color || '#F59E0B' } : undefined}
                className={`w-8 h-8 inline-flex items-center justify-center rounded-lg cursor-pointer ${
                  isBookmarked
                    ? 'bg-[var(--hover-tint)]'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)]'
                }`}
              >
                <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
              </button>
            </AccessibleTooltip>

            {bookmarkMenuOpen && (
              <div
                role="menu"
                aria-label="Cor do marcador"
                className="absolute right-0 top-full mt-1.5 z-40 w-48 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl p-2 space-y-2"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] px-1">
                  {isBookmarked ? 'Cor do marcador' : 'Marcar com cor'}
                </div>
                <div className="space-y-0.5">
                  {BOOKMARK_COLORS.map((bc) => {
                    const activeColor = (currentBookmark?.color || '') === bc.hex;
                    return (
                      <button
                        key={bc.hex}
                        type="button"
                        onClick={() => upsertBookmarkWithColor(bc.hex)}
                        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                          activeColor
                            ? 'bg-[var(--hover-tint)] text-[var(--text-primary)] font-medium'
                            : 'text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                          style={{ backgroundColor: bc.hex }}
                        />
                        <span className="flex-1">{bc.name}</span>
                        {activeColor && (
                          <span className="text-[10px] text-[var(--text-secondary)]">ativo</span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {isBookmarked && (
                  <button
                    type="button"
                    onClick={removeCurrentBookmark}
                    className="w-full pt-1.5 mt-1 border-t border-[var(--border-subtle)] text-[11px] text-rose-400 hover:text-rose-300 text-left px-2 py-1 rounded hover:bg-[var(--hover-tint)] cursor-pointer"
                  >
                    Remover marcador desta página
                  </button>
                )}
              </div>
            )}
          </div>

          <AccessibleTooltip content="Marcadores e anotações" side="bottom">
            <button
              type="button"
              onClick={() => setRightOpen((v) => !v)}
              aria-label="Painel de anotações"
              aria-pressed={rightOpen}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg cursor-pointer ${
                rightOpen
                  ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>

        {/* Reading progress hairline */}
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-transparent pointer-events-none">
          <div
            className="h-full bg-[var(--cg-accent)] transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Inline Search Bar */}
      {searchOpen && (
        <div className="px-4 py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)]/95 space-y-2 shrink-0">
          <form onSubmit={(e) => void runSearch(e)} className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-[var(--cg-ink-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                if (!e.target.value.trim()) {
                  setSearchHits([]);
                  setSearchExecuted(false);
                }
              }}
              placeholder="Buscar termo no livro (PDF, EPUB, TXT)..."
              className="flex-1 px-2.5 py-1 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
            />
            {searchHits.length > 0 && (
              <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
                <span>
                  {activeHitIndex + 1}/{searchHits.length}
                </span>
                <AccessibleTooltip content="Ocorrência anterior" side="bottom">
                  <button
                    type="button"
                    onClick={() => jumpToHit(activeHitIndex - 1)}
                    aria-label="Ocorrência anterior"
                    className="w-7 h-7 inline-flex items-center justify-center rounded hover:bg-[var(--hover-tint)] text-[var(--cg-ink)] cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Próxima ocorrência" side="bottom">
                  <button
                    type="button"
                    onClick={() => jumpToHit(activeHitIndex + 1)}
                    aria-label="Próxima ocorrência"
                    className="w-7 h-7 inline-flex items-center justify-center rounded hover:bg-[var(--hover-tint)] text-[var(--cg-ink)] cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            )}
            <button
              type="submit"
              disabled={searching}
              className="px-2.5 py-1 text-xs rounded-lg bg-[var(--cg-accent)] text-white disabled:opacity-50"
            >
              {searching ? '...' : 'Buscar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSearchHits([]);
                setSearchExecuted(false);
              }}
              aria-label="Fechar busca"
              className="p-1 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
          {searchExecuted && !searching && searchHits.length === 0 && (
            <div className="text-[11px] text-[var(--cg-ink-muted)] px-1">
              Nenhum trecho encontrado para &ldquo;{searchTerm}&rdquo;.
            </div>
          )}
          {searchHits.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {searchHits.map((hit, i) => (
                <button
                  key={`${hit.unit}_${i}`}
                  type="button"
                  onClick={() => jumpToHit(i)}
                  className={`shrink-0 max-w-[260px] px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                    i === activeHitIndex
                      ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)]'
                      : 'bg-[var(--cg-surface-soft)] border-[var(--cg-border)] hover:border-[var(--cg-accent)]'
                  }`}
                >
                  <div className="text-[10px] font-mono text-[var(--cg-accent-text)] flex items-center justify-between gap-2">
                    <span>{book.format === 'pdf' ? `Pág. ${hit.unit}` : `Cap. ${hit.unit}`}</span>
                    <span className="opacity-60">#{i + 1}</span>
                  </div>
                  <div className="text-[11px] text-[var(--cg-ink)] truncate">
                    {renderHighlightedText(hit.snippet, searchTerm)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Reader Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {leftOpen && (
          <>
            <div
              className="md:hidden fixed inset-0 z-20 bg-black/50"
              onClick={() => setLeftOpen(false)}
              aria-hidden="true"
            />
            <aside className="fixed inset-y-11 left-0 z-30 md:static w-60 md:w-56 shrink-0 border-r border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-y-auto p-2 space-y-0.5 shadow-2xl md:shadow-none">
            {book.format === 'pdf'
              ? Array.from({ length: book.totalUnits }, (_, i) => i + 1).map((p) => {
                  const pageBm = book.bookmarks.find((bm) => bm.unit === p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => goToUnit(p)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md font-mono tabular-nums ${
                        p === currentUnit
                          ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                          : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04]'
                      }`}
                    >
                      <span>Página {p}</span>
                      {pageBm && (
                        <Bookmark
                          className="w-3 h-3"
                          style={{ color: pageBm.color || '#F59E0B' }}
                          fill="currentColor"
                        />
                      )}
                    </button>
                  );
                })
              : chapters.map((ch, idx) => {
                  const chBm = book.bookmarks.find((bm) => bm.unit === idx + 1);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => goToUnit(idx + 1)}
                      className={`w-full flex items-center justify-between gap-2 text-left px-2.5 py-1.5 text-xs rounded-md ${
                        idx + 1 === currentUnit
                          ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                          : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="truncate">{ch.title}</span>
                      {chBm && (
                        <Bookmark
                          className="w-3 h-3 shrink-0"
                          style={{ color: chBm.color || '#F59E0B' }}
                          fill="currentColor"
                        />
                      )}
                    </button>
                  );
                })}
            </aside>
          </>
        )}

        {/* Center Viewport */}
        <div
          ref={viewportRef}
          onMouseUp={handleReaderSelection}
          className="flex-1 overflow-auto flex justify-center p-4 sm:p-8 relative"
        >
          {/* Floating Dictionary & Quick Translator Popover */}
          {dictResult && (
            <div
              role="dialog"
              aria-label="Dicionário e Tradutor Rápido"
              style={
                dictPos
                  ? { position: 'fixed', top: dictPos.top, left: dictPos.left, zIndex: 50 }
                  : { position: 'fixed', bottom: 64, right: 24, zIndex: 50 }
              }
              className="w-80 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl p-3 space-y-2 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <BookA className="w-3.5 h-3.5 text-[var(--cg-accent-text)] shrink-0" />
                    <span className="font-semibold text-[var(--cg-ink)] truncate">
                      {dictResult.word}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-[var(--cg-accent-text)]">
                    {dictResult.pos}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDictResult(null);
                    setDictPos(null);
                  }}
                  aria-label="Fechar dicionário"
                  className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-[11px] text-[var(--cg-ink)] leading-relaxed">
                {dictResult.definition}
              </p>

              {dictResult.synonyms.length > 0 && (
                <div className="text-[11px] text-[var(--cg-ink-muted)]">
                  <span className="font-medium text-[var(--cg-ink)]">Sinônimos: </span>
                  {dictResult.synonyms.join(', ')}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)]">
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--cg-ink-muted)]">
                  <Languages className="w-3 h-3 text-[var(--cg-accent-text)]" />
                  <span>{dictResult.translationDirection}</span>
                </span>
                <span className="text-[11px] font-medium text-[var(--cg-ink)] truncate">
                  {dictResult.translation}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                <AccessibleTooltip content="Consultar definição e tradução online (Wiktionary/MyMemory)" side="top">
                  <button
                    type="button"
                    disabled={dictLoadingOnline}
                    onClick={async () => {
                      setDictLoadingOnline(true);
                      try {
                        const online = await fetchOnlineDictionaryEntry(dictResult.word);
                        setDictResult(online);
                      } finally {
                        setDictLoadingOnline(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--cg-border)] hover:border-[var(--cg-accent)] text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{dictLoadingOnline ? 'Buscando...' : 'Online'}</span>
                  </button>
                </AccessibleTooltip>

                {onSaveWordToDictionary && (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveWordToDictionary({
                        word: dictResult.word,
                        pos: dictResult.pos,
                        translation: dictResult.translation,
                        notes: dictResult.definition,
                        example: `Extraído de ${book.title}`,
                      });
                      setDictResult(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white text-[11px] font-medium whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Salvar no Dicionário</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Floating selection action pill for text readers */}
          {selectedExcerpt && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161C27] border border-[var(--cg-accent)]/50 shadow-2xl text-xs">
              <span className="max-w-[180px] truncate italic text-[var(--cg-ink-muted)]">
                “{selectedExcerpt}”
              </span>
              {onExtractExcerptToNote && (
                <button
                  type="button"
                  onClick={() => {
                    onExtractExcerptToNote(book.title, selectedExcerpt);
                    setSelectedExcerpt('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--cg-accent)] text-white font-medium hover:bg-[var(--cg-accent-hover)] whitespace-nowrap shrink-0"
                >
                  <span>Extrair trecho</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setQuoteText(selectedExcerpt);
                  setRightOpen(true);
                  setSelectedExcerpt('');
                }}
                className="px-2 py-1 rounded-md bg-white/[0.06] text-[var(--cg-ink)] hover:bg-white/[0.12] whitespace-nowrap shrink-0"
              >
                Citar
              </button>
              <button
                type="button"
                onClick={() => setSelectedExcerpt('')}
                aria-label="Limpar seleção"
                className="p-1 text-[var(--cg-ink-muted)] hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="self-center flex items-center gap-2 text-xs font-mono text-[var(--cg-ink-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>
                {downloadingFromCloud ? 'Baixando blocos da nuvem...' : 'Carregando...'}
              </span>
            </div>
          ) : missingBlob ? (
            <div className="self-center flex flex-col items-center gap-3 text-center max-w-xs">
              <span className="text-xs text-[var(--cg-ink-muted)]">
                Arquivo não armazenado neste navegador.
              </span>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {firebaseUid && book.cloudChunkCount && (
                  <button
                    type="button"
                    onClick={() => setReloadTick((t) => t + 1)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    <span>Baixar da nuvem</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => reattachRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-[var(--cg-accent)] text-white"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Reanexar</span>
                </button>
              </div>
              <input
                ref={reattachRef}
                type="file"
                accept={`.${book.format}`}
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    await onReattachFile(f);
                    setReloadTick((t) => t + 1);
                  }
                  e.target.value = '';
                }}
              />
            </div>
          ) : book.format === 'pdf' && pdfDoc ? (
            pdfViewMode === 'scroll' ? (
              <div className="flex flex-col items-center gap-5 pb-12 h-fit">
                {Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map((p) => (
                  <PdfCanvasPage
                    key={p}
                    pdfDoc={pdfDoc}
                    pageNumber={p}
                    zoom={zoom}
                    rotation={rotation}
                    filterClass=""
                    onVisible={(pg) => {
                      if (pg !== currentUnit) goToUnit(pg, false);
                    }}
                  />
                ))}
              </div>
            ) : pdfViewMode === 'spread' ? (
              <div className="my-auto flex flex-wrap lg:flex-nowrap items-start justify-center gap-4">
                <PdfCanvasPage
                  pdfDoc={pdfDoc}
                  pageNumber={currentUnit}
                  zoom={zoom}
                  rotation={rotation}
                  filterClass=""
                />
                {currentUnit + 1 <= pdfDoc.numPages && (
                  <PdfCanvasPage
                    pdfDoc={pdfDoc}
                    pageNumber={currentUnit + 1}
                    zoom={zoom}
                    rotation={rotation}
                    filterClass=""
                  />
                )}
              </div>
            ) : (
              <div className="my-auto">
                <PdfCanvasPage
                  pdfDoc={pdfDoc}
                  pageNumber={currentUnit}
                  zoom={zoom}
                  rotation={rotation}
                  filterClass=""
                />
              </div>
            )
          ) : (
            <article
              onMouseUp={() => {
                const sel = window.getSelection()?.toString().trim() || '';
                if (sel.length >= 4) {
                  setSelectedExcerpt(sel.slice(0, 600));
                }
              }}
              className={`w-full max-w-2xl h-fit rounded-2xl border px-6 sm:px-12 py-8 sm:py-12 space-y-4 ${textSurfaceClass} ${fontClass}`}
              style={{ fontSize: `${readerFontSize}px`, lineHeight: readerLineHeight }}
            >
              {activeChapter?.paragraphs.map((p, i) => {
                const content =
                  searchOpen && searchTerm.trim()
                    ? renderHighlightedText(p.text, searchTerm)
                    : p.text;
                if (p.kind === 'h1') {
                  return (
                    <h1 key={i} className="font-editorial text-2xl font-semibold pt-2 pb-1">
                      {content}
                    </h1>
                  );
                }
                if (p.kind === 'h2') {
                  return (
                    <h2 key={i} className="font-editorial text-xl font-semibold pt-3">
                      {content}
                    </h2>
                  );
                }
                if (p.kind === 'h3') {
                  return (
                    <h3 key={i} className="font-semibold text-base pt-2">
                      {content}
                    </h3>
                  );
                }
                if (p.kind === 'quote') {
                  return (
                    <blockquote
                      key={i}
                      className="pl-4 border-l border-white/20 italic opacity-85"
                    >
                      {content}
                    </blockquote>
                  );
                }
                return (
                  <p key={i} className="whitespace-pre-line">
                    {content}
                  </p>
                );
              })}
              <div className="pt-6 border-t border-white/10 flex items-center justify-between text-xs font-sans">
                <button
                  type="button"
                  disabled={currentUnit <= 1}
                  onClick={() => goToUnit(currentUnit - 1)}
                  className="inline-flex items-center gap-1 text-[var(--cg-ink-muted)] hover:text-white disabled:opacity-30"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={currentUnit >= book.totalUnits}
                  onClick={() => goToUnit(currentUnit + 1)}
                  className="inline-flex items-center gap-1 text-[var(--cg-ink-muted)] hover:text-white disabled:opacity-30"
                >
                  <span>Próximo</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          )}
        </div>

        {/* Right Bookmarks & Annotations */}
        {rightOpen && (
          <>
            <div
              className="md:hidden fixed inset-0 z-20 bg-black/50"
              onClick={() => setRightOpen(false)}
              aria-hidden="true"
            />
            <aside className="fixed inset-y-11 right-0 z-30 md:static w-72 shrink-0 border-l border-[var(--cg-border)] bg-[var(--cg-surface)] flex flex-col overflow-hidden shadow-2xl md:shadow-none">
            <div className="px-3 py-2.5 border-b border-[var(--cg-border)] flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--cg-ink)]">Anotações</span>
              <AccessibleTooltip content="Exportar anotações (.md)" side="left">
                <button
                  type="button"
                  onClick={onExportNotes}
                  aria-label="Exportar anotações"
                  className="w-7 h-7 inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] rounded cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>

            <form
              onSubmit={handleAddAnnotation}
              className="p-3 border-b border-[var(--cg-border)] space-y-2"
            >
              <input
                type="text"
                value={quoteText}
                onChange={(e) => setQuoteText(e.target.value)}
                placeholder="Trecho (opcional)"
                aria-label="Trecho citado"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              />
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={`Nota (${book.format === 'pdf' ? 'p.' : 'cap.'} ${currentUnit})`}
                aria-label="Nova anotação"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] resize-none"
              />
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {ANNOTATION_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNoteColor(c)}
                      aria-label={`Cor ${c}`}
                      className={`w-4 h-4 rounded-full border cursor-pointer ${
                        noteColor === c ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  {onExtractExcerptToNote && quoteText.trim() && (
                    <AccessibleTooltip content="Extrair trecho para nota" side="top">
                      <button
                        type="button"
                        onClick={() => {
                          const combined = noteText.trim()
                            ? `${quoteText.trim()}\n\n${noteText.trim()}`
                            : quoteText.trim();
                          onExtractExcerptToNote(book.title, combined);
                        }}
                        aria-label="Extrair trecho para nota"
                        className="px-2 py-1 text-[11px] rounded-md border border-[var(--cg-accent)]/40 text-[var(--cg-accent-text)] hover:bg-[var(--cg-accent-soft)] cursor-pointer"
                      >
                        Nota
                      </button>
                    </AccessibleTooltip>
                  )}
                  <AccessibleTooltip content="Salvar anotação" side="top">
                    <button
                      type="submit"
                      aria-label="Salvar anotação"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[var(--cg-accent)] text-[var(--accent-contrast)] cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3 h-3" />
                      <span>Salvar</span>
                    </button>
                  </AccessibleTooltip>
                </div>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {book.bookmarks.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] text-[var(--cg-ink-muted)] font-medium">
                    Marcadores
                  </div>
                  {book.bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded hover:bg-[var(--hover-tint)]"
                    >
                      <button
                        type="button"
                        onClick={() => goToUnit(bm.unit)}
                        className="flex items-center gap-2 min-w-0 truncate text-left text-[var(--cg-ink)] hover:text-[var(--cg-accent-text)] cursor-pointer"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: bm.color || '#F59E0B' }}
                        />
                        <span className="truncate">{bm.label}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBook((b) => ({
                            ...b,
                            bookmarks: b.bookmarks.filter((x) => x.id !== bm.id),
                          }))
                        }
                        aria-label="Remover marcador"
                        className="text-[var(--cg-ink-muted)] hover:text-rose-400 shrink-0 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {book.annotations.map((ann) => {
                const excerptPayload = ann.quote
                  ? `${ann.quote}${ann.note ? `\n\nNota (${book.format === 'pdf' ? 'p.' : 'cap.'} ${ann.unit}): ${ann.note}` : ''}`
                  : ann.note;
                return (
                  <div
                    key={ann.id}
                    className="p-2.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => goToUnit(ann.unit)}
                        className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--cg-ink-muted)] hover:text-[var(--cg-accent-text)] cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: ann.color }}
                        />
                        <span>
                          {book.format === 'pdf' ? 'p.' : 'cap.'} {ann.unit}
                        </span>
                      </button>
                      <div className="flex items-center gap-1">
                        {onExtractExcerptToNote && (
                          <AccessibleTooltip content="Extrair trecho para nota nos Documentos" side="top">
                            <button
                              type="button"
                              onClick={() => onExtractExcerptToNote(book.title, excerptPayload)}
                              aria-label="Extrair trecho para nota"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium text-[var(--cg-accent-text)] hover:bg-[var(--cg-accent-soft)] transition-colors cursor-pointer"
                            >
                              <span>Extrair</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        )}
                        <AccessibleTooltip content="Excluir anotação" side="top">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBook((b) => ({
                                ...b,
                                annotations: b.annotations.filter((x) => x.id !== ann.id),
                              }))
                            }
                            aria-label="Excluir anotação"
                            className="text-[var(--cg-ink-muted)] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                      </div>
                    </div>
                    {ann.quote && (
                      <div className="text-[11px] italic text-[var(--cg-ink-muted)] line-clamp-2">
                        “{ann.quote}”
                      </div>
                    )}
                    <div className="text-xs text-[var(--cg-ink)] whitespace-pre-wrap">
                      {ann.note}
                    </div>
                  </div>
                );
              })}
            </div>
            </aside>
          </>
        )}
      </div>
    </div>
  );
}
