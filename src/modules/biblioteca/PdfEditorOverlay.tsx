import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eraser,
  FileOutput,
  FilePlus2,
  Highlighter,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  MousePointer2,
  PenTool,
  Redo2,
  RotateCw,
  Save,
  Square,
  Stamp,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfOverlayItem } from '../../core/types/vault';
import {
  applyPdfEditsAndSave,
  extractPdfPages,
  mergePdfBlobs,
  type PdfPagePlanItem,
} from '../../shared/utils/pdfEditor';
import { AccessibleTooltip } from '../../shared/ui';

export type PdfTool =
  | 'select'
  | 'text'
  | 'highlight'
  | 'redact'
  | 'rect'
  | 'ink'
  | 'stamp'
  | 'erase';

const TOOL_COLORS = [
  '#facc15',
  '#38bdf8',
  '#34d399',
  '#fb7185',
  '#f97316',
  '#a78bfa',
  '#111827',
  '#ffffff',
];

const STAMP_PRESETS = ['APROVADO', 'REVISAR', 'IMPORTANTE', 'RASCUNHO', 'CONFIDENCIAL', 'ARQUIVADO'];

interface PdfEditorOverlayProps {
  bookTitle: string;
  bookAuthor: string;
  fileName: string;
  sourceBlob: Blob;
  pdfDoc: PDFDocumentProxy;
  initialPage: number;
  initialOverlays: PdfOverlayItem[];
  embedded?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onClose: () => void;
  onSaveDraftOverlays: (overlays: PdfOverlayItem[]) => void;
  onSaveBakedPdf: (newBlob: Blob, newPageCount: number) => Promise<void>;
  onDownloadBlob: (blob: Blob, fileName: string) => void;
  onNotify: (msg: string) => void;
}

function mkId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function PdfEditorOverlay({
  bookTitle,
  bookAuthor,
  fileName,
  sourceBlob,
  pdfDoc,
  initialPage,
  initialOverlays,
  embedded = false,
  isExpanded = false,
  onToggleExpand,
  onClose,
  onSaveDraftOverlays,
  onSaveBakedPdf,
  onDownloadBlob,
  onNotify,
}: PdfEditorOverlayProps) {
  const [tool, setTool] = useState<PdfTool>('highlight');
  const [color, setColor] = useState('#facc15');
  const [fontSize, setFontSize] = useState(14);
  const [strokeWidth, setStrokeWidth] = useState(2.5);
  const [stampText, setStampText] = useState(STAMP_PRESETS[0]);
  const [zoom, setZoom] = useState(1);
  const [pagesDrawer, setPagesDrawer] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [saving, setSaving] = useState(false);

  const [pagePlan, setPagePlan] = useState<PdfPagePlanItem[]>(() =>
    Array.from({ length: pdfDoc.numPages }, (_, idx) => ({
      id: `pg_${idx}`,
      sourceIndex: idx,
      rotationDelta: 0,
    }))
  );
  const [activeIndex, setActiveIndex] = useState(
    Math.max(0, Math.min(pdfDoc.numPages - 1, initialPage - 1))
  );

  const [overlays, setOverlays] = useState<PdfOverlayItem[]>(initialOverlays);
  const [history, setHistory] = useState<PdfOverlayItem[][]>([initialOverlays]);
  const [histIdx, setHistIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  const [draftBox, setDraftBox] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);
  const [draftInk, setDraftInk] = useState<Array<{ x: number; y: number }> | null>(null);
  const [dragMove, setDragMove] = useState<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [workingBlob, setWorkingBlob] = useState<Blob>(sourceBlob);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 612, h: 792 });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);

  const currentPlanItem = pagePlan[activeIndex] || pagePlan[0];
  const currentPageNumber = activeIndex + 1;

  const commitOverlays = useCallback(
    (next: PdfOverlayItem[]) => {
      setOverlays(next);
      setHistory((prev) => {
        const sliced = prev.slice(0, histIdx + 1);
        return [...sliced, next].slice(-40);
      });
      setHistIdx((prev) => Math.min(39, prev + 1));
    },
    [histIdx]
  );

  const undo = useCallback(() => {
    if (histIdx <= 0) return;
    const ni = histIdx - 1;
    setHistIdx(ni);
    setOverlays(history[ni]);
  }, [histIdx, history]);

  const redo = useCallback(() => {
    if (histIdx >= history.length - 1) return;
    const ni = histIdx + 1;
    setHistIdx(ni);
    setOverlays(history[ni]);
  }, [histIdx, history]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        commitOverlays(overlays.filter((o) => o.id !== selectedId));
        setSelectedId(null);
      } else if (e.key === 'Escape') {
        setSelectedId(null);
        setEditingTextId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, selectedId, overlays, commitOverlays]);

  // Render active PDF page on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentPlanItem) return;
    let active = true;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    (async () => {
      if (currentPlanItem.sourceIndex === 'blank') {
        const w = Math.round(595 * zoom);
        const h = Math.round(842 * zoom);
        canvas.width = w;
        canvas.height = h;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
        }
        if (active) setCanvasSize({ w, h });
        return;
      }
      const pageNum = Math.min(pdfDoc.numPages, Math.max(1, currentPlanItem.sourceIndex + 1));
      const page = await pdfDoc.getPage(pageNum);
      if (!active) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const viewport = page.getViewport({
        scale: zoom * dpr,
        rotation: (page.rotate + currentPlanItem.rotationDelta) % 360,
      });
      const cssW = Math.max(1, Math.round(viewport.width / dpr));
      const cssH = Math.max(1, Math.round(viewport.height / dpr));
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
      if (active) setCanvasSize({ w: cssW, h: cssH });
    })().catch(() => {
      // Ignore canceled render task
    });

    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [pdfDoc, currentPlanItem, zoom]);

  const toNormalized = (e: PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-overlay-input="true"]')) return;
    const pt = toNormalized(e);

    if (tool === 'text') {
      const id = mkId('ov');
      const item: PdfOverlayItem = {
        id,
        page: currentPageNumber,
        kind: 'text',
        x: pt.x,
        y: pt.y,
        text: 'Texto',
        color: color === '#facc15' ? '#111827' : color,
        fontSize,
        opacity: 1,
      };
      commitOverlays([...overlays, item]);
      setSelectedId(id);
      setEditingTextId(id);
      setTool('select');
      return;
    }

    if (tool === 'stamp') {
      const id = mkId('ov');
      const item: PdfOverlayItem = {
        id,
        page: currentPageNumber,
        kind: 'stamp',
        x: pt.x,
        y: pt.y,
        text: stampText,
        color: color === '#ffffff' ? '#ef4444' : color,
        fontSize: Math.max(12, fontSize),
        opacity: 0.9,
      };
      commitOverlays([...overlays, item]);
      setSelectedId(id);
      return;
    }

    if (tool === 'highlight' || tool === 'redact' || tool === 'rect') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftBox({ x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y });
      return;
    }

    if (tool === 'ink') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraftInk([pt]);
      return;
    }

    if (tool === 'select') {
      setSelectedId(null);
      setEditingTextId(null);
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const pt = toNormalized(e);
    if (dragMove) {
      const dx = pt.x - dragMove.startX;
      const dy = pt.y - dragMove.startY;
      setOverlays((prev) =>
        prev.map((o) =>
          o.id === dragMove.id
            ? {
                ...o,
                x: Math.max(0, Math.min(0.96, dragMove.origX + dx)),
                y: Math.max(0, Math.min(0.96, dragMove.origY + dy)),
              }
            : o
        )
      );
      return;
    }
    if (draftBox) {
      setDraftBox((prev) => (prev ? { ...prev, x1: pt.x, y1: pt.y } : null));
    } else if (draftInk) {
      setDraftInk((prev) => {
        if (!prev) return null;
        const last = prev[prev.length - 1];
        if (Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return prev;
        return [...prev, pt];
      });
    }
  };

  const handlePointerUp = () => {
    if (dragMove) {
      commitOverlays(overlays);
      setDragMove(null);
      return;
    }
    if (draftBox) {
      const x = Math.min(draftBox.x0, draftBox.x1);
      const y = Math.min(draftBox.y0, draftBox.y1);
      const width = Math.abs(draftBox.x1 - draftBox.x0);
      const height = Math.abs(draftBox.y1 - draftBox.y0);
      if (width > 0.01 && height > 0.008) {
        const kind = tool === 'redact' ? 'redact' : tool === 'rect' ? 'rect' : 'highlight';
        const item: PdfOverlayItem = {
          id: mkId('ov'),
          page: currentPageNumber,
          kind,
          x,
          y,
          width,
          height,
          color: kind === 'redact' ? (color === '#ffffff' ? '#ffffff' : '#111827') : color,
          opacity: kind === 'highlight' ? 0.4 : 1,
          strokeWidth,
        };
        commitOverlays([...overlays, item]);
      }
      setDraftBox(null);
    }
    if (draftInk) {
      if (draftInk.length >= 2) {
        const item: PdfOverlayItem = {
          id: mkId('ov'),
          page: currentPageNumber,
          kind: 'ink',
          x: 0,
          y: 0,
          color,
          strokeWidth,
          opacity: 1,
          points: draftInk,
        };
        commitOverlays([...overlays, item]);
      }
      setDraftInk(null);
    }
  };

  // Page operations
  const movePage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pagePlan.length) return;
    const next = [...pagePlan];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setPagePlan(next);
    // Remap overlay page numbers
    const pA = index + 1;
    const pB = target + 1;
    commitOverlays(
      overlays.map((o) => (o.page === pA ? { ...o, page: pB } : o.page === pB ? { ...o, page: pA } : o))
    );
    setActiveIndex(target);
  };

  const rotatePage = (index: number) => {
    setPagePlan((prev) =>
      prev.map((p, i) => (i === index ? { ...p, rotationDelta: (p.rotationDelta + 90) % 360 } : p))
    );
  };

  const duplicatePage = (index: number) => {
    const item = pagePlan[index];
    if (!item) return;
    const copy: PdfPagePlanItem = { ...item, id: mkId('pg') };
    const next = [...pagePlan];
    next.splice(index + 1, 0, copy);
    setPagePlan(next);
    const pNum = index + 1;
    commitOverlays(
      overlays.map((o) => (o.page > pNum ? { ...o, page: o.page + 1 } : o))
    );
    setActiveIndex(index + 1);
  };

  const insertBlankPage = (afterIndex: number) => {
    const blank: PdfPagePlanItem = { id: mkId('blank'), sourceIndex: 'blank', rotationDelta: 0 };
    const next = [...pagePlan];
    next.splice(afterIndex + 1, 0, blank);
    setPagePlan(next);
    const pNum = afterIndex + 1;
    commitOverlays(overlays.map((o) => (o.page > pNum ? { ...o, page: o.page + 1 } : o)));
    setActiveIndex(afterIndex + 1);
  };

  const deletePage = (index: number) => {
    if (pagePlan.length <= 1) {
      onNotify('O PDF precisa manter ao menos uma página.');
      return;
    }
    const pNum = index + 1;
    setPagePlan((prev) => prev.filter((_, i) => i !== index));
    commitOverlays(
      overlays
        .filter((o) => o.page !== pNum)
        .map((o) => (o.page > pNum ? { ...o, page: o.page - 1 } : o))
    );
    setActiveIndex(Math.max(0, Math.min(pagePlan.length - 2, index)));
  };

  const handleMergePdf = async (file: File) => {
    setSaving(true);
    try {
      const currentBaked = await applyPdfEditsAndSave(workingBlob, {
        pagePlan,
        overlays,
        metadata: { title: bookTitle, author: bookAuthor },
      });
      const merged = await mergePdfBlobs([currentBaked.blob, file]);
      setWorkingBlob(merged.blob);
      await onSaveBakedPdf(merged.blob, merged.pageCount);
      onNotify(`PDF mesclado (${merged.pageCount} páginas).`);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao mesclar PDF.');
    } finally {
      setSaving(false);
    }
  };

  const handleExtractCurrentPage = async () => {
    setSaving(true);
    try {
      const baked = await applyPdfEditsAndSave(workingBlob, {
        pagePlan,
        overlays,
        metadata: { title: bookTitle, author: bookAuthor },
      });
      const extracted = await extractPdfPages(baked.blob, [currentPageNumber], {
        title: `${bookTitle} - Pág. ${currentPageNumber}`,
        author: bookAuthor,
      });
      const outName = fileName.toLowerCase().endsWith('.pdf')
        ? fileName.replace(/\.pdf$/i, `-pag-${currentPageNumber}.pdf`)
        : `${bookTitle || 'documento'}-pag-${currentPageNumber}.pdf`;
      onDownloadBlob(extracted.blob, outName);
      onNotify(`Página ${currentPageNumber} extraída.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao extrair página.');
    } finally {
      setSaving(false);
    }
  };

  const handleBakeAndSave = async (alsoDownload: boolean) => {
    setSaving(true);
    try {
      const result = await applyPdfEditsAndSave(workingBlob, {
        pagePlan,
        overlays,
        metadata: { title: bookTitle, author: bookAuthor },
      });
      if (alsoDownload) {
        const outName = fileName.toLowerCase().endsWith('.pdf')
          ? fileName.replace(/\.pdf$/i, '-editado.pdf')
          : `${bookTitle || 'documento'}-editado.pdf`;
        onDownloadBlob(result.blob, outName);
      } else {
        await onSaveBakedPdf(result.blob, result.pageCount);
        onClose();
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar PDF editado.');
    } finally {
      setSaving(false);
    }
  };

  const pageOverlays = overlays.filter((o) => o.page === currentPageNumber);
  const scaleFactor = canvasSize.w / 612;

  const toolButtons: Array<{ id: PdfTool; label: string; icon: typeof MousePointer2 }> = [
    { id: 'select', label: 'Selecionar / mover', icon: MousePointer2 },
    { id: 'text', label: 'Inserir texto', icon: Type },
    { id: 'highlight', label: 'Marca-texto', icon: Highlighter },
    { id: 'redact', label: 'Ocultar / tarja', icon: Square },
    { id: 'rect', label: 'Contorno retangular', icon: Copy },
    { id: 'ink', label: 'Caneta livre', icon: PenTool },
    { id: 'stamp', label: 'Carimbo', icon: Stamp },
    { id: 'erase', label: 'Apagar anotação', icon: Eraser },
  ];

  const containerClass =
    embedded && !isExpanded
      ? 'h-full w-full flex flex-col bg-[var(--bg-app)] text-[var(--cg-ink)] overflow-hidden'
      : 'fixed inset-0 z-50 flex flex-col bg-[var(--bg-app)] text-[var(--cg-ink)]';

  return (
    <div className={containerClass}>
      {/* Top Toolbar */}
      <div className="h-12 px-2.5 sm:px-3 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar shrink-0">
        {!embedded && (
          <AccessibleTooltip content="Fechar editor (mantém rascunho)" side="bottom">
            <button
              type="button"
              onClick={() => {
                onSaveDraftOverlays(overlays);
                onClose();
              }}
              aria-label="Fechar editor"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        )}

        {onToggleExpand && (
          <AccessibleTooltip
            content={isExpanded ? 'Restaurar visualização na aba' : 'Expandir editor em tela cheia'}
            side="bottom"
          >
            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={isExpanded ? 'Restaurar visualização' : 'Expandir editor'}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] shrink-0 cursor-pointer"
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </AccessibleTooltip>
        )}

        <span className="hidden sm:inline text-xs font-semibold truncate max-w-[160px]">
          Editor de PDF · {bookTitle}
        </span>

        <div className="hidden sm:block h-5 w-px bg-[var(--cg-border)] mx-0.5 shrink-0" />

        <AccessibleTooltip content="Organizar páginas" side="bottom">
          <button
            type="button"
            onClick={() => setPagesDrawer((v) => !v)}
            aria-label="Organizar páginas"
            aria-pressed={pagesDrawer}
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border shrink-0 cursor-pointer ${
              pagesDrawer
                ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                : 'border-transparent text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
            }`}
          >
            <Layers className="w-4 h-4" />
          </button>
        </AccessibleTooltip>

        {/* Tools */}
        <div className="flex items-center gap-0.5 bg-[var(--cg-surface-soft)] p-0.5 rounded-lg border border-[var(--cg-border)] shrink-0">
          {toolButtons.map((tb) => {
            const Icon = tb.icon;
            const active = tool === tb.id;
            return (
              <AccessibleTooltip key={tb.id} content={tb.label} side="bottom">
                <button
                  type="button"
                  onClick={() => setTool(tb.id)}
                  aria-label={tb.label}
                  className={`w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--cg-accent)] text-[var(--accent-contrast)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            );
          })}
        </div>

        {/* Colors */}
        <div className="flex items-center gap-1 px-1 shrink-0">
          {TOOL_COLORS.map((c) => (
            <AccessibleTooltip key={c} content={`Cor ${c}`} side="bottom">
              <button
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Cor ${c}`}
                className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                  color === c ? 'border-white scale-125' : 'border-white/25'
                }`}
                style={{ backgroundColor: c }}
              />
            </AccessibleTooltip>
          ))}
        </div>

        {tool === 'stamp' && (
          <select
            value={stampText}
            onChange={(e) => setStampText(e.target.value)}
            aria-label="Carimbo"
            className="px-2 py-1 text-[11px] rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]"
          >
            {STAMP_PRESETS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}

        {(tool === 'text' || tool === 'stamp') && (
          <input
            type="number"
            min={8}
            max={48}
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value) || 14)}
            aria-label="Tamanho da fonte"
            className="w-14 px-1.5 py-1 text-[11px] font-mono tabular-nums rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]"
          />
        )}

        {(tool === 'ink' || tool === 'rect') && (
          <input
            type="range"
            min={1}
            max={8}
            step={0.5}
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            aria-label={`Espessura do traço (${strokeWidth}px)`}
            className="w-16 accent-[var(--cg-accent)]"
          />
        )}

        <div className="h-5 w-px bg-[var(--cg-border)] mx-1 shrink-0" />

        <AccessibleTooltip content="Desfazer" shortcut="Ctrl+Z" side="bottom">
          <button
            type="button"
            onClick={undo}
            disabled={histIdx <= 0}
            aria-label="Desfazer"
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-35 cursor-pointer shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
        <AccessibleTooltip content="Refazer" shortcut="Ctrl+Shift+Z" side="bottom">
          <button
            type="button"
            onClick={redo}
            disabled={histIdx >= history.length - 1}
            aria-label="Refazer"
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-35 cursor-pointer shrink-0"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>

        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <select
            value={String(zoom)}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="Zoom"
            className="px-2 py-1 text-[11px] font-mono tabular-nums rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]"
          >
            <option value="0.75">75%</option>
            <option value="1">100%</option>
            <option value="1.1">110%</option>
            <option value="1.35">135%</option>
            <option value="1.6">160%</option>
          </select>

          <input
            ref={mergeInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleMergePdf(f);
              e.target.value = '';
            }}
          />
          <AccessibleTooltip content="Extrair página atual como novo PDF" side="bottom">
            <button
              type="button"
              onClick={() => void handleExtractCurrentPage()}
              disabled={saving}
              aria-label="Extrair página atual"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] disabled:opacity-45 cursor-pointer shrink-0"
            >
              <FileOutput className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Mesclar outro PDF ao final" side="bottom">
            <button
              type="button"
              onClick={() => mergeInputRef.current?.click()}
              disabled={saving}
              aria-label="Mesclar outro PDF ao final"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] disabled:opacity-45 cursor-pointer shrink-0"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Baixar PDF editado" side="bottom">
            <button
              type="button"
              onClick={() => void handleBakeAndSave(true)}
              disabled={saving}
              aria-label="Baixar PDF editado"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] disabled:opacity-45 cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Gravar alterações no PDF da biblioteca" side="bottom">
            <button
              type="button"
              onClick={() => void handleBakeAndSave(false)}
              disabled={saving}
              aria-label="Salvar PDF na biblioteca"
              className="w-8 h-8 sm:w-auto sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-[var(--accent-contrast)] text-xs font-medium disabled:opacity-50 cursor-pointer shrink-0"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Salvar</span>
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Main area */}
      <div className="relative flex-1 flex overflow-hidden">
        {pagesDrawer && (
          <>
            <div
              className="md:hidden fixed inset-0 z-20 bg-black/55"
              onClick={() => setPagesDrawer(false)}
              aria-hidden="true"
            />
            <aside className="fixed inset-y-12 left-0 z-30 md:static w-56 md:w-52 shrink-0 border-r border-[var(--cg-border)] bg-[var(--cg-surface)] flex flex-col overflow-hidden shadow-2xl md:shadow-none">
            <div className="px-3 py-2 border-b border-[var(--cg-border)] flex items-center justify-between text-xs">
              <span className="font-medium tabular-nums">Páginas ({pagePlan.length})</span>
              <AccessibleTooltip content="Inserir página em branco após a atual" side="right">
                <button
                  type="button"
                  onClick={() => insertBlankPage(activeIndex)}
                  aria-label="Inserir página em branco"
                  className="p-1 rounded hover:bg-[var(--cg-surface-soft)] text-[var(--cg-accent-text)] cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {pagePlan.map((p, idx) => {
                const isActive = idx === activeIndex;
                const countOv = overlays.filter((o) => o.page === idx + 1).length;
                return (
                  <div
                    key={p.id}
                    onClick={() => setActiveIndex(idx)}
                    className={`p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                      isActive
                        ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)]'
                        : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/60 hover:border-[var(--cg-ink-muted)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono tabular-nums font-medium">
                        Pág. {idx + 1}
                        {p.sourceIndex === 'blank' ? ' (nova)' : ''}
                      </span>
                      {countOv > 0 && (
                        <span className="text-[10px] font-mono tabular-nums text-[var(--cg-accent-text)]">
                          {countOv}x
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center gap-0.5 text-[var(--cg-ink-muted)]">
                      <AccessibleTooltip content="Mover para cima" side="top">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            movePage(idx, -1);
                          }}
                          disabled={idx === 0}
                          aria-label="Mover página para cima"
                          className="p-1 rounded hover:bg-black/25 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                      <AccessibleTooltip content="Mover para baixo" side="top">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            movePage(idx, 1);
                          }}
                          disabled={idx === pagePlan.length - 1}
                          aria-label="Mover página para baixo"
                          className="p-1 rounded hover:bg-black/25 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                      <AccessibleTooltip content={`Girar 90° (${p.rotationDelta}°)`} side="top">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            rotatePage(idx);
                          }}
                          aria-label={`Girar página 90 graus (${p.rotationDelta} graus)`}
                          className="p-1 rounded hover:bg-black/25 cursor-pointer"
                        >
                          <RotateCw className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                      <AccessibleTooltip content="Duplicar página" side="top">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicatePage(idx);
                          }}
                          aria-label="Duplicar página"
                          className="p-1 rounded hover:bg-black/25 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                      <AccessibleTooltip content="Remover página" side="top">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deletePage(idx);
                          }}
                          aria-label="Remover página"
                          className="p-1 rounded hover:text-[#FCA5A5] hover:bg-black/25 ml-auto cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </AccessibleTooltip>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
          </>
        )}

        {/* Interactive Page Canvas */}
        <div className="flex-1 overflow-auto p-2 sm:p-6 flex items-start justify-center">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className={`relative shadow-2xl border border-white/10 select-none ${
              tool === 'select'
                ? 'cursor-default'
                : tool === 'text'
                  ? 'cursor-text'
                  : tool === 'erase'
                    ? 'cursor-not-allowed'
                    : 'cursor-crosshair'
            }`}
            style={{ width: canvasSize.w, height: canvasSize.h }}
          >
            <canvas ref={canvasRef} className="block" />

            {/* SVG Ink Layer */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
            >
              {pageOverlays
                .filter((o) => o.kind === 'ink' && o.points && o.points.length >= 2)
                .map((o) => (
                  <polyline
                    key={o.id}
                    fill="none"
                    stroke={o.color}
                    strokeWidth={(o.strokeWidth ?? 2.5) * 1.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={tool === 'erase' ? 'pointer-events-auto cursor-pointer' : ''}
                    onClick={() => {
                      if (tool === 'erase') {
                        commitOverlays(overlays.filter((x) => x.id !== o.id));
                      }
                    }}
                    points={o.points!.map((p) => `${p.x * 1000},${p.y * 1000}`).join(' ')}
                  />
                ))}
              {draftInk && draftInk.length >= 2 && (
                <polyline
                  fill="none"
                  stroke={color}
                  strokeWidth={strokeWidth * 1.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={draftInk.map((p) => `${p.x * 1000},${p.y * 1000}`).join(' ')}
                />
              )}
            </svg>

            {/* Box / Text / Stamp overlays */}
            {pageOverlays
              .filter((o) => o.kind !== 'ink')
              .map((ov) => {
                const isSel = selectedId === ov.id;
                const onItemPointerDown = (e: PointerEvent) => {
                  e.stopPropagation();
                  if (tool === 'erase') {
                    commitOverlays(overlays.filter((x) => x.id !== ov.id));
                    return;
                  }
                  setSelectedId(ov.id);
                  if (tool === 'select') {
                    const rect = stageRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    setDragMove({
                      id: ov.id,
                      startX: (e.clientX - rect.left) / rect.width,
                      startY: (e.clientY - rect.top) / rect.height,
                      origX: ov.x,
                      origY: ov.y,
                    });
                  }
                };

                if (ov.kind === 'highlight' || ov.kind === 'redact' || ov.kind === 'rect') {
                  return (
                    <div
                      key={ov.id}
                      onPointerDown={onItemPointerDown}
                      style={{
                        left: `${ov.x * 100}%`,
                        top: `${ov.y * 100}%`,
                        width: `${(ov.width ?? 0.2) * 100}%`,
                        height: `${(ov.height ?? 0.03) * 100}%`,
                        backgroundColor: ov.kind === 'rect' ? 'transparent' : ov.color,
                        opacity: ov.kind === 'highlight' ? 0.42 : 1,
                        border:
                          ov.kind === 'rect'
                            ? `${Math.max(1.5, ov.strokeWidth ?? 2)}px solid ${ov.color}`
                            : isSel
                              ? '2px dashed #38bdf8'
                              : undefined,
                      }}
                      className="absolute cursor-move"
                    />
                  );
                }

                if (ov.kind === 'stamp') {
                  return (
                    <div
                      key={ov.id}
                      onPointerDown={onItemPointerDown}
                      style={{
                        left: `${ov.x * 100}%`,
                        top: `${ov.y * 100}%`,
                        color: ov.color,
                        borderColor: ov.color,
                        backgroundColor: `${ov.color}20`,
                        fontSize: `${Math.max(10, (ov.fontSize ?? 15) * scaleFactor)}px`,
                      }}
                      className={`absolute px-2.5 py-1 border-2 font-bold tracking-wider uppercase whitespace-nowrap cursor-move ${
                        isSel ? 'ring-2 ring-[#38bdf8]' : ''
                      }`}
                    >
                      {ov.text}
                    </div>
                  );
                }

                // text
                const isEditing = editingTextId === ov.id;
                return (
                  <div
                    key={ov.id}
                    onPointerDown={onItemPointerDown}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingTextId(ov.id);
                    }}
                    style={{
                      left: `${ov.x * 100}%`,
                      top: `${ov.y * 100}%`,
                      color: ov.color,
                      fontSize: `${Math.max(9, (ov.fontSize ?? 14) * scaleFactor)}px`,
                    }}
                    className={`absolute leading-tight cursor-move ${
                      isSel ? 'ring-1 ring-[#38bdf8] bg-white/40 px-1 rounded' : ''
                    }`}
                  >
                    {isEditing ? (
                      <div data-overlay-input="true" className="flex items-start gap-1">
                        <textarea
                          autoFocus
                          value={ov.text || ''}
                          onChange={(e) =>
                            setOverlays((prev) =>
                              prev.map((x) => (x.id === ov.id ? { ...x, text: e.target.value } : x))
                            )
                          }
                          onBlur={() => {
                            setEditingTextId(null);
                            commitOverlays(overlays);
                          }}
                          rows={2}
                          className="min-w-[140px] p-1 bg-white text-black border border-[#38bdf8] rounded text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTextId(null);
                            commitOverlays(overlays);
                          }}
                          className="p-1 bg-[#38bdf8] text-white rounded"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <span className="whitespace-pre-wrap">{ov.text}</span>
                    )}
                  </div>
                );
              })}

            {/* Live draft box */}
            {draftBox && (
              <div
                style={{
                  left: `${Math.min(draftBox.x0, draftBox.x1) * 100}%`,
                  top: `${Math.min(draftBox.y0, draftBox.y1) * 100}%`,
                  width: `${Math.abs(draftBox.x1 - draftBox.x0) * 100}%`,
                  height: `${Math.abs(draftBox.y1 - draftBox.y0) * 100}%`,
                  backgroundColor:
                    tool === 'rect'
                      ? 'transparent'
                      : tool === 'redact'
                        ? color === '#ffffff'
                          ? '#ffffff'
                          : '#111827'
                        : color,
                  opacity: tool === 'highlight' ? 0.42 : 0.9,
                  border: tool === 'rect' ? `2px solid ${color}` : undefined,
                }}
                className="absolute pointer-events-none"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
