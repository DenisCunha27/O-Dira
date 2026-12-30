import type { PdfOverlayItem } from '../../core/types/vault';

export interface PdfPagePlanItem {
  id: string;
  /** 0-based index in the original PDF, or 'blank' for a new blank page */
  sourceIndex: number | 'blank';
  /** Rotation delta in degrees (0, 90, 180, 270) */
  rotationDelta: number;
}

function hexToRgbChannels(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  const r = Number.isFinite(num) ? ((num >> 16) & 255) / 255 : 0.9;
  const g = Number.isFinite(num) ? ((num >> 8) & 255) / 255 : 0.9;
  const b = Number.isFinite(num) ? (num & 255) / 255 : 0.9;
  return [r, g, b];
}

/**
 * Normalizes text for WinAnsi encoding supported by PDF standard fonts
 * so pdf-lib never crashes on exotic Unicode glyphs/emojis.
 */
function sanitizePdfText(text: string): string {
  return text.replace(/[^\u000A\u0020-\u007E\u00A0-\u00FF]/g, '?');
}

export interface ApplyPdfEditsOptions {
  /** Final page plan (1-based overlays map to final page indices 1..pagePlan.length) */
  pagePlan?: PdfPagePlanItem[];
  overlays: PdfOverlayItem[];
  metadata?: {
    title?: string;
    author?: string;
  };
}

/**
 * Applies page reordering, duplication, deletion, rotation, blank page insertion,
 * and baked vector/text overlays onto a PDF binary using pdf-lib.
 */
export async function applyPdfEditsAndSave(
  sourceData: Blob | ArrayBuffer | Uint8Array,
  options: ApplyPdfEditsOptions
): Promise<{ blob: Blob; pageCount: number }> {
  const bytes =
    sourceData instanceof Blob
      ? new Uint8Array(await sourceData.arrayBuffer())
      : sourceData instanceof Uint8Array
        ? sourceData
        : new Uint8Array(sourceData);

  const { PDFDocument, StandardFonts, degrees, rgb } = await import('pdf-lib');
  const hexToRgb = (hex: string) => {
    const [r, g, b] = hexToRgbChannels(hex);
    return rgb(r, g, b);
  };
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();

  const srcCount = srcDoc.getPageCount();
  const plan: PdfPagePlanItem[] =
    options.pagePlan && options.pagePlan.length > 0
      ? options.pagePlan
      : Array.from({ length: srcCount }, (_, idx) => ({
          id: `p_${idx}`,
          sourceIndex: idx,
          rotationDelta: 0,
        }));

  // Copy all referenced source pages
  const indicesToCopy = plan
    .map((p) => p.sourceIndex)
    .filter((i): i is number => typeof i === 'number' && i >= 0 && i < srcCount);

  let defaultWidth = 595.28; // A4
  let defaultHeight = 841.89;
  if (srcCount > 0) {
    const first = srcDoc.getPage(0).getSize();
    defaultWidth = first.width;
    defaultHeight = first.height;
  }

  for (const item of plan) {
    if (item.sourceIndex === 'blank' || !indicesToCopy.includes(item.sourceIndex)) {
      const blank = outDoc.addPage([defaultWidth, defaultHeight]);
      if (item.rotationDelta) {
        blank.setRotation(degrees(item.rotationDelta % 360));
      }
    } else {
      const [copied] = await outDoc.copyPages(srcDoc, [item.sourceIndex]);
      if (item.rotationDelta) {
        const prevAngle = copied.getRotation().angle || 0;
        copied.setRotation(degrees((prevAngle + item.rotationDelta) % 360));
      }
      outDoc.addPage(copied);
    }
  }

  const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

  // Bake overlays onto their 1-based target pages
  const outPages = outDoc.getPages();
  for (const ov of options.overlays) {
    const pageIdx = ov.page - 1;
    if (pageIdx < 0 || pageIdx >= outPages.length) continue;
    const page = outPages[pageIdx];
    const { width: pw, height: ph } = page.getSize();
    const color = hexToRgb(ov.color || '#facc15');
    const opacity = typeof ov.opacity === 'number' ? Math.max(0.05, Math.min(1, ov.opacity)) : 1;

    if (ov.kind === 'highlight') {
      const rw = Math.max(4, (ov.width ?? 0.2) * pw);
      const rh = Math.max(4, (ov.height ?? 0.03) * ph);
      const rx = ov.x * pw;
      const ry = ph - ov.y * ph - rh;
      page.drawRectangle({
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        color,
        opacity: Math.min(opacity, 0.45),
      });
    } else if (ov.kind === 'redact') {
      const rw = Math.max(4, (ov.width ?? 0.2) * pw);
      const rh = Math.max(4, (ov.height ?? 0.035) * ph);
      const rx = ov.x * pw;
      const ry = ph - ov.y * ph - rh;
      page.drawRectangle({
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        color,
        opacity: 1,
      });
    } else if (ov.kind === 'rect') {
      const rw = Math.max(4, (ov.width ?? 0.18) * pw);
      const rh = Math.max(4, (ov.height ?? 0.1) * ph);
      const rx = ov.x * pw;
      const ry = ph - ov.y * ph - rh;
      page.drawRectangle({
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        borderColor: color,
        borderWidth: Math.max(1, ov.strokeWidth ?? 2),
        borderOpacity: opacity,
        color: undefined,
      });
    } else if (ov.kind === 'text' && ov.text?.trim()) {
      const scale = pw / 612;
      const size = Math.max(7, (ov.fontSize ?? 14) * scale);
      const lines = sanitizePdfText(ov.text).split('\n');
      const tx = ov.x * pw;
      let ty = ph - ov.y * ph - size;
      for (const line of lines) {
        page.drawText(line, {
          x: tx,
          y: ty,
          size,
          font: fontRegular,
          color,
          opacity,
        });
        ty -= size * 1.25;
      }
    } else if (ov.kind === 'stamp' && ov.text?.trim()) {
      const scale = pw / 612;
      const label = sanitizePdfText(ov.text.toUpperCase());
      const size = Math.max(10, (ov.fontSize ?? 15) * scale);
      const textWidth = fontBold.widthOfTextAtSize(label, size);
      const padX = 10 * scale;
      const padY = 6 * scale;
      const boxW = textWidth + padX * 2;
      const boxH = size + padY * 2;
      const bx = ov.x * pw;
      const by = ph - ov.y * ph - boxH;
      page.drawRectangle({
        x: bx,
        y: by,
        width: boxW,
        height: boxH,
        borderColor: color,
        borderWidth: 2 * scale,
        borderOpacity: Math.min(opacity, 0.9),
        color,
        opacity: 0.12,
      });
      page.drawText(label, {
        x: bx + padX,
        y: by + padY + 1,
        size,
        font: fontBold,
        color,
        opacity: Math.min(opacity, 0.95),
      });
    } else if (ov.kind === 'ink' && ov.points && ov.points.length >= 2) {
      const thickness = Math.max(0.8, (ov.strokeWidth ?? 2.5) * (pw / 612));
      for (let i = 1; i < ov.points.length; i++) {
        const p0 = ov.points[i - 1];
        const p1 = ov.points[i];
        page.drawLine({
          start: { x: p0.x * pw, y: ph - p0.y * ph },
          end: { x: p1.x * pw, y: ph - p1.y * ph },
          thickness,
          color,
          opacity,
        });
      }
    }
  }

  if (options.metadata?.title) outDoc.setTitle(sanitizePdfText(options.metadata.title));
  if (options.metadata?.author) outDoc.setAuthor(sanitizePdfText(options.metadata.author));
  outDoc.setProducer('O-Dirã PDF');

  const saved = await outDoc.save();
  const safeCopy = new Uint8Array(saved.byteLength);
  safeCopy.set(saved);
  return {
    blob: new Blob([safeCopy], { type: 'application/pdf' }),
    pageCount: outDoc.getPageCount(),
  };
}

/**
 * Merges multiple PDF binaries into a single PDF Blob in the provided order.
 */
export async function mergePdfBlobs(
  sources: Array<Blob | ArrayBuffer | Uint8Array>
): Promise<{ blob: Blob; pageCount: number }> {
  const { PDFDocument } = await import('pdf-lib');
  const merged = await PDFDocument.create();
  for (const src of sources) {
    const bytes =
      src instanceof Blob
        ? new Uint8Array(await src.arrayBuffer())
        : src instanceof Uint8Array
          ? src
          : new Uint8Array(src);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const indices = doc.getPageIndices();
    const pages = await merged.copyPages(doc, indices);
    pages.forEach((p) => merged.addPage(p));
  }
  const saved = await merged.save();
  const safeCopy = new Uint8Array(saved.byteLength);
  safeCopy.set(saved);
  return {
    blob: new Blob([safeCopy], { type: 'application/pdf' }),
    pageCount: merged.getPageCount(),
  };
}

/**
 * Extracts a specific list of 1-based page numbers into a standalone PDF Blob (PDFCraft split/extract workflow).
 */
export async function extractPdfPages(
  sourceData: Blob | ArrayBuffer | Uint8Array,
  oneBasedPages: number[],
  metadata?: { title?: string; author?: string }
): Promise<{ blob: Blob; pageCount: number }> {
  const bytes =
    sourceData instanceof Blob
      ? new Uint8Array(await sourceData.arrayBuffer())
      : sourceData instanceof Uint8Array
        ? sourceData
        : new Uint8Array(sourceData);
  const { PDFDocument } = await import('pdf-lib');
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = srcDoc.getPageCount();
  const validIndices = Array.from(
    new Set(
      oneBasedPages
        .map((p) => Math.floor(p) - 1)
        .filter((idx) => idx >= 0 && idx < total)
    )
  );
  if (validIndices.length === 0) {
    throw new Error('Nenhuma página válida selecionada para extração.');
  }
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, validIndices);
  copied.forEach((p) => outDoc.addPage(p));
  if (metadata?.title) outDoc.setTitle(sanitizePdfText(metadata.title));
  if (metadata?.author) outDoc.setAuthor(sanitizePdfText(metadata.author));
  outDoc.setProducer('O-Dirã PDF');

  const saved = await outDoc.save();
  const safeCopy = new Uint8Array(saved.byteLength);
  safeCopy.set(saved);
  return {
    blob: new Blob([safeCopy], { type: 'application/pdf' }),
    pageCount: outDoc.getPageCount(),
  };
}
