import JSZip from 'jszip';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  TextRun,
} from 'docx';
import type {
  TimelineEvent,
  Universe,
  VaultNote,
  VisualBoardData,
  WorldEntity,
  WorldMap,
} from '../core/types/vault';
import { escapeXml } from '../shared/utils/craftLogic';

export type BrazilianPrintSize = '14x21' | '16x23' | 'a4';

export interface EditorialManuscriptOptions {
  bookTitle: string;
  author: string;
  includeToc: boolean;
  chapters: VaultNote[];
  entitiesById?: Map<string, WorldEntity>;
}

interface ParsedBlockItem {
  kind: 'h1' | 'h2' | 'h3' | 'quote' | 'bullet' | 'numbered' | 'divider' | 'page_break' | 'paragraph';
  text: string;
}

function slugify(value: string): string {
  return (value || 'item')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'item';
}

function resolveMentionsInHtml(html: string, entitiesById?: Map<string, WorldEntity>): string {
  if (!html || !entitiesById || entitiesById.size === 0) return html;
  return html.replace(
    /<span[^>]*data-type="mention"[^>]*data-id="([^"]+)"[^>]*>[\s\S]*?<\/span>/gi,
    (full, id: string) => {
      const entity = entitiesById.get(id);
      if (!entity) return full;
      return `<span class="mention">${escapeXml(entity.name)}</span>`;
    }
  );
}

function stripTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

export function extractChapterBlocks(
  note: VaultNote,
  entitiesById?: Map<string, WorldEntity>
): ParsedBlockItem[] {
  if (note.richHtml && note.richHtml.trim()) {
    const resolved = resolveMentionsInHtml(note.richHtml, entitiesById);
    const items: ParsedBlockItem[] = [];
    const blockRegex = /<(h1|h2|h3|p|blockquote|li|hr)[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;
    let match: RegExpExecArray | null;
    while ((match = blockRegex.exec(resolved)) !== null) {
      const tag = (match[1] || 'hr').toLowerCase();
      if (tag === 'hr') {
        items.push({ kind: 'divider', text: '' });
        continue;
      }
      const text = stripTags(match[2] || '');
      if (!text) continue;
      if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
        items.push({ kind: tag, text });
      } else if (tag === 'blockquote') {
        items.push({ kind: 'quote', text });
      } else if (tag === 'li') {
        items.push({ kind: 'bullet', text });
      } else {
        items.push({ kind: 'paragraph', text });
      }
    }
    if (items.length > 0) return items;
  }

  const out: ParsedBlockItem[] = [];
  for (const b of note.blocks || []) {
    const text = (b.content || '').trim();
    if (b.type === 'page_break') {
      out.push({ kind: 'page_break', text: '' });
    } else if (b.type === 'divider') {
      out.push({ kind: 'divider', text: '' });
    } else if (!text) {
      continue;
    } else if (b.type === 'h1' || b.type === 'h2' || b.type === 'h3') {
      out.push({ kind: b.type, text });
    } else if (b.type === 'quote' || b.type === 'callout') {
      out.push({ kind: 'quote', text });
    } else if (b.type === 'bullet' || b.type === 'numbered') {
      out.push({ kind: b.type, text });
    } else {
      out.push({ kind: 'paragraph', text });
    }
  }
  return out;
}

/**
 * Clean client-side DOCX export via `docx` package — ready for editing and Amazon KDP.
 */
export async function exportManuscriptToDocx(options: EditorialManuscriptOptions): Promise<Blob> {
  const { bookTitle, author, includeToc, chapters, entitiesById } = options;
  const children: Paragraph[] = [];

  // Title page
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 2800, after: 320 },
      children: [
        new TextRun({
          text: bookTitle || 'Obra Compilada',
          bold: true,
          size: 52,
          font: 'Georgia',
        }),
      ],
    })
  );

  if (author.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 600 },
        children: [
          new TextRun({
            text: author.trim(),
            italics: true,
            size: 28,
            color: '555555',
            font: 'Georgia',
          }),
        ],
      })
    );
  }

  children.push(new Paragraph({ children: [new PageBreak()] }));

  // Table of Contents
  if (includeToc && chapters.length > 1) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 240 },
        children: [new TextRun({ text: 'Sumário', bold: true, size: 32, font: 'Georgia' })],
      })
    );
    chapters.forEach((ch, idx) => {
      children.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: `${idx + 1}. ${ch.title || `Capítulo ${idx + 1}`}`,
              size: 22,
              font: 'Georgia',
            }),
          ],
        })
      );
    });
    children.push(new Paragraph({ children: [new PageBreak()] }));
  }

  // Chapters
  chapters.forEach((ch, idx) => {
    if (idx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 280 },
        children: [
          new TextRun({
            text: ch.title || `Capítulo ${idx + 1}`,
            bold: true,
            size: 34,
            font: 'Georgia',
          }),
        ],
      })
    );

    const blocks = extractChapterBlocks(ch, entitiesById);
    for (const blk of blocks) {
      if (blk.kind === 'page_break') {
        children.push(new Paragraph({ children: [new PageBreak()] }));
      } else if (blk.kind === 'divider') {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 200 },
            children: [new TextRun({ text: '* * *', size: 22, font: 'Georgia' })],
          })
        );
      } else if (blk.kind === 'h1' || blk.kind === 'h2' || blk.kind === 'h3') {
        children.push(
          new Paragraph({
            heading:
              blk.kind === 'h1'
                ? HeadingLevel.HEADING_2
                : blk.kind === 'h2'
                  ? HeadingLevel.HEADING_3
                  : HeadingLevel.HEADING_4,
            spacing: { before: 220, after: 120 },
            children: [new TextRun({ text: blk.text, bold: true, size: 26, font: 'Georgia' })],
          })
        );
      } else if (blk.kind === 'quote') {
        children.push(
          new Paragraph({
            indent: { left: 720, right: 360 },
            spacing: { before: 120, after: 140, line: 300 },
            children: [
              new TextRun({
                text: blk.text,
                italics: true,
                size: 22,
                color: '444444',
                font: 'Georgia',
              }),
            ],
          })
        );
      } else if (blk.kind === 'bullet' || blk.kind === 'numbered') {
        children.push(
          new Paragraph({
            indent: { left: 480 },
            spacing: { after: 100, line: 300 },
            children: [
              new TextRun({
                text: `• ${blk.text}`,
                size: 22,
                font: 'Georgia',
              }),
            ],
          })
        );
      } else {
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: { firstLine: 420 },
            spacing: { after: 140, line: 320 },
            children: [new TextRun({ text: blk.text, size: 23, font: 'Georgia' })],
          })
        );
      }
    }
  });

  const doc = new Document({
    creator: author || 'O-Dirã',
    title: bookTitle || 'Obra Compilada',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

const PRINT_PAGE_DIMENSIONS: Record<BrazilianPrintSize, { css: string; label: string }> = {
  '14x21': { css: '140mm 210mm', label: '14 × 21 cm (Padrão BR / UICLAP)' },
  '16x23': { css: '160mm 230mm', label: '16 × 23 cm (Romance / Clube de Autores)' },
  a4: { css: '210mm 297mm', label: 'A4 (21 × 29,7 cm · Revisão)' },
};

export function buildBrazilianEditorialPrintHtml(
  options: EditorialManuscriptOptions & { pageSize: BrazilianPrintSize }
): string {
  const { bookTitle, author, includeToc, chapters, pageSize, entitiesById } = options;
  const pageSpec = PRINT_PAGE_DIMENSIONS[pageSize];

  const tocHtml =
    includeToc && chapters.length > 1
      ? `<section class="toc">
          <h1>Sumário</h1>
          <ol>
            ${chapters
              .map(
                (ch, i) =>
                  `<li><span>${i + 1}. ${escapeXml(ch.title || `Capítulo ${i + 1}`)}</span></li>`
              )
              .join('')}
          </ol>
        </section>`
      : '';

  const chaptersHtml = chapters
    .map((ch, idx) => {
      const blocks = extractChapterBlocks(ch, entitiesById);
      const body = blocks
        .map((blk) => {
          if (blk.kind === 'page_break') return '<div class="page-break"></div>';
          if (blk.kind === 'divider') return '<p class="scene-break">* * *</p>';
          if (blk.kind === 'h1' || blk.kind === 'h2' || blk.kind === 'h3') {
            return `<${blk.kind}>${escapeXml(blk.text)}</${blk.kind}>`;
          }
          if (blk.kind === 'quote') return `<blockquote>${escapeXml(blk.text)}</blockquote>`;
          if (blk.kind === 'bullet' || blk.kind === 'numbered') {
            return `<p class="list-item">• ${escapeXml(blk.text)}</p>`;
          }
          return `<p>${escapeXml(blk.text)}</p>`;
        })
        .join('\n');

      return `<article class="chapter">
        <h1>${escapeXml(ch.title || `Capítulo ${idx + 1}`)}</h1>
        ${body}
      </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeXml(bookTitle || 'Manuscrito')}</title>
  <style>
    @page {
      size: ${pageSpec.css};
      margin: 18mm 16mm 18mm 20mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: Georgia, "Times New Roman", serif;
      font-size: ${pageSize === '14x21' ? '10.5pt' : '11pt'};
      line-height: 1.55;
      color: #111111;
      background: #ffffff;
      margin: 0;
    }
    .cover {
      min-height: 85vh;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
      page-break-after: always;
      break-after: page;
    }
    .cover h1 {
      font-size: 24pt;
      margin: 0 0 12pt;
      letter-spacing: 0.02em;
    }
    .cover .author {
      font-size: 13pt;
      font-style: italic;
      color: #444444;
    }
    .toc {
      page-break-after: always;
      break-after: page;
    }
    .toc h1 {
      font-size: 16pt;
      margin-bottom: 14pt;
    }
    .toc ol {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .toc li {
      padding: 4pt 0;
      border-bottom: 0.5pt dotted #bbbbbb;
    }
    .chapter {
      page-break-before: always;
      break-before: page;
    }
    .chapter h1 {
      font-size: 16pt;
      margin: 0 0 16pt;
      text-align: center;
      break-after: avoid;
      page-break-after: avoid;
    }
    .chapter h2, .chapter h3 {
      break-after: avoid;
      page-break-after: avoid;
      margin: 14pt 0 6pt;
    }
    .chapter p {
      text-align: justify;
      text-indent: 6mm;
      margin: 0 0 4pt;
      widows: 2;
      orphans: 2;
    }
    .chapter h1 + p,
    .chapter .scene-break + p {
      text-indent: 0;
    }
    .chapter blockquote {
      margin: 10pt 10mm;
      font-style: italic;
      widows: 2;
      orphans: 2;
    }
    .chapter .scene-break {
      text-align: center;
      text-indent: 0;
      margin: 12pt 0;
      letter-spacing: 0.35em;
    }
    .chapter .list-item {
      text-indent: 0;
      padding-left: 5mm;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
  </style>
</head>
<body>
  <section class="cover">
    <h1>${escapeXml(bookTitle || 'Obra Compilada')}</h1>
    ${author.trim() ? `<div class="author">${escapeXml(author.trim())}</div>` : ''}
  </section>
  ${tocHtml}
  ${chaptersHtml}
</body>
</html>`;
}

/**
 * Triggers native browser print dialog using an isolated iframe with exact `@page`
 * dimensions (`140mm 210mm`, `160mm 230mm`, or `210mm 297mm`), chapter breaks, and widows/orphans control.
 */
export function printBrazilianEditorialPdf(
  options: EditorialManuscriptOptions & { pageSize: BrazilianPrintSize }
): void {
  const html = buildBrazilianEditorialPrintHtml(options);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1500);
    }
  }, 200);
}

/**
 * Valid reflowable EPUB 3.0 export generated client-side via JSZip
 * (uncompressed mimetype, container.xml, OPF 3.0, clickable nav.xhtml, XHTML chapters).
 */
export async function exportManuscriptToEpub3(options: EditorialManuscriptOptions): Promise<Blob> {
  const { bookTitle, author, chapters, entitiesById } = options;
  const zip = new JSZip();
  const bookId = `urn:uuid:odira-${Date.now()}`;
  const modifiedIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const safeTitle = escapeXml(bookTitle || 'Obra Compilada');
  const safeAuthor = escapeXml(author.trim() || 'Autor Independente');

  // 1. Uncompressed mimetype (EPUB 3 specification requirement)
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // 2. META-INF/container.xml
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  // 3. Shared editorial stylesheet
  zip.file(
    'OEBPS/styles.css',
    `body { font-family: Georgia, serif; line-height: 1.6; margin: 1.2em; color: #1a1a1a; }
h1 { font-size: 1.6em; margin: 1.2em 0 0.8em; text-align: center; }
h2 { font-size: 1.25em; margin: 1.1em 0 0.5em; }
p { text-align: justify; text-indent: 1.2em; margin: 0 0 0.45em; widows: 2; orphans: 2; }
h1 + p, .scene-break + p { text-indent: 0; }
blockquote { margin: 1em 1.5em; font-style: italic; }
.scene-break { text-align: center; text-indent: 0; margin: 1.2em 0; letter-spacing: 0.3em; }`
  );

  const manifestItems: string[] = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="css" href="styles.css" media-type="text/css"/>`,
  ];
  const spineItems: string[] = [];
  const navEntries: string[] = [];

  chapters.forEach((ch, idx) => {
    const num = idx + 1;
    const fileName = `cap-${String(num).padStart(3, '0')}.xhtml`;
    const chTitle = escapeXml(ch.title || `Capítulo ${num}`);
    const blocks = extractChapterBlocks(ch, entitiesById);

    const bodyHtml = blocks
      .map((blk) => {
        if (blk.kind === 'divider') return '<p class="scene-break">* * *</p>';
        if (blk.kind === 'page_break') return '<hr/>';
        if (blk.kind === 'h1' || blk.kind === 'h2' || blk.kind === 'h3') {
          return `<${blk.kind}>${escapeXml(blk.text)}</${blk.kind}>`;
        }
        if (blk.kind === 'quote') return `<blockquote>${escapeXml(blk.text)}</blockquote>`;
        return `<p>${escapeXml(blk.text)}</p>`;
      })
      .join('\n    ');

    zip.file(
      `OEBPS/${fileName}`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="pt-BR" lang="pt-BR">
<head>
  <meta charset="utf-8"/>
  <title>${chTitle}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <section>
    <h1>${chTitle}</h1>
    ${bodyHtml || '<p></p>'}
  </section>
</body>
</html>`
    );

    manifestItems.push(
      `<item id="cap${num}" href="${fileName}" media-type="application/xhtml+xml"/>`
    );
    spineItems.push(`<itemref idref="cap${num}"/>`);
    navEntries.push(`<li><a href="${fileName}">${chTitle}</a></li>`);
  });

  // 4. EPUB 3 Navigation Document (clickable TOC)
  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="pt-BR" lang="pt-BR">
<head>
  <meta charset="utf-8"/>
  <title>Sumário — ${safeTitle}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Sumário</h1>
    <ol>
      ${navEntries.join('\n      ')}
    </ol>
  </nav>
</body>
</html>`
  );

  // 5. EPUB 3 Package Document (content.opf)
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id" xml:lang="pt-BR">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="pub-id">${bookId}</dc:identifier>
    <dc:title>${safeTitle}</dc:title>
    <dc:creator>${safeAuthor}</dc:creator>
    <dc:language>pt-BR</dc:language>
    <meta property="dcterms:modified">${modifiedIso}</meta>
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine>
    ${spineItems.join('\n    ')}
  </spine>
</package>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/epub+zip',
  });
}

function decodeDataUrl(dataUrl: string): { ext: string; base64: string } | null {
  const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;
  const rawExt = match[1].toLowerCase().replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  return { ext: rawExt, base64: match[2] };
}

export interface UniverseZipBackupOptions {
  universe: Universe;
  chapters: VaultNote[];
  entities: WorldEntity[];
  maps: WorldMap[];
  events: TimelineEvent[];
  visualBoard?: VisualBoardData;
}

/**
 * Zero Lock-in Universe Export (.ZIP):
 * - Chapters as clean Markdown (.md)
 * - Entities, maps, timelines, visual board & theme as open JSON (.json)
 * - Embedded DataURL images extracted as real image files in `imagens/`
 */
export async function exportUniverseToZip(options: UniverseZipBackupOptions): Promise<Blob> {
  const { universe, chapters, entities, maps, events, visualBoard } = options;
  const zip = new JSZip();
  const entitiesById = new Map(entities.map((e) => [e.id, e]));
  let imageCounter = 0;

  const extractImageIfDataUrl = (url: string | undefined, prefix: string): string | undefined => {
    if (!url) return undefined;
    const decoded = decodeDataUrl(url);
    if (!decoded) return url;
    imageCounter += 1;
    const filePath = `imagens/${String(imageCounter).padStart(3, '0')}-${slugify(prefix)}.${decoded.ext}`;
    zip.file(filePath, decoded.base64, { base64: true });
    return filePath;
  };

  // 1. Chapters in Markdown
  chapters.forEach((ch, idx) => {
    const blocks = extractChapterBlocks(ch, entitiesById);
    const mdLines: string[] = [
      `---`,
      `titulo: "${(ch.title || `Capítulo ${idx + 1}`).replace(/"/g, '\\"')}"`,
      `tipo: "${ch.manuscriptKind || 'capitulo'}"`,
      `status: "${ch.properties.status}"`,
      `atualizado_em: "${ch.updatedAt}"`,
      `---`,
      '',
      `# ${ch.title || `Capítulo ${idx + 1}`}`,
      '',
    ];
    for (const blk of blocks) {
      if (blk.kind === 'divider') mdLines.push('---', '');
      else if (blk.kind === 'h1') mdLines.push(`# ${blk.text}`, '');
      else if (blk.kind === 'h2') mdLines.push(`## ${blk.text}`, '');
      else if (blk.kind === 'h3') mdLines.push(`### ${blk.text}`, '');
      else if (blk.kind === 'quote') mdLines.push(`> ${blk.text}`, '');
      else if (blk.kind === 'bullet' || blk.kind === 'numbered') mdLines.push(`- ${blk.text}`);
      else mdLines.push(blk.text, '');
    }
    const fileName = `manuscrito/${String(idx + 1).padStart(3, '0')}-${slugify(ch.title)}.md`;
    zip.file(fileName, mdLines.join('\n').trim() + '\n');
  });

  // 2. Entities with extracted images
  const sanitizedEntities = entities.map((ent) => ({
    ...ent,
    portrait: extractImageIfDataUrl(ent.portrait, `ent-${ent.name}`),
    blocks: ent.blocks.map((blk) =>
      blk.kind === 'gallery'
        ? {
            ...blk,
            images: blk.images.map((img, i) => ({
              ...img,
              url: extractImageIfDataUrl(img.url, `gal-${ent.name}-${i + 1}`) || img.url,
            })),
          }
        : blk
    ),
  }));

  // 3. Maps with extracted images
  const sanitizedMaps = maps.map((m) => ({
    ...m,
    imageUrl: extractImageIfDataUrl(m.imageUrl, `mapa-${m.name}`),
  }));

  // 4. Theme & Universe metadata
  const universeMeta = {
    ...universe,
    worldIdentity: universe.worldIdentity
      ? {
          ...universe.worldIdentity,
          coverImage: extractImageIfDataUrl(universe.worldIdentity.coverImage, 'capa-universo'),
        }
      : undefined,
    theme_json: universe.theme_json
      ? {
          ...universe.theme_json,
          backgroundImage: extractImageIfDataUrl(universe.theme_json.backgroundImage, 'fundo-tema'),
        }
      : undefined,
  };

  zip.file('dados/universo.json', JSON.stringify(universeMeta, null, 2));
  zip.file('dados/entidades.json', JSON.stringify(sanitizedEntities, null, 2));
  zip.file('dados/mapas.json', JSON.stringify(sanitizedMaps, null, 2));
  zip.file(
    'dados/cronologia.json',
    JSON.stringify({ eras: universe.eras, events }, null, 2)
  );
  if (visualBoard) {
    zip.file('dados/quadro-visual.json', JSON.stringify(visualBoard, null, 2));
  }
  if (universeMeta.theme_json) {
    zip.file('dados/tema.json', JSON.stringify(universeMeta.theme_json, null, 2));
  }

  zip.file(
    'README.md',
    `# ${universe.name}\n\nBackup aberto (Zero Lock-in) exportado do **O-Dirã** em ${new Date().toLocaleString('pt-BR')}.\n\n- \`manuscrito/\`: ${chapters.length} capítulo(s)/cena(s) em Markdown\n- \`dados/entidades.json\`: ${entities.length} ficha(s) unificada(s)\n- \`dados/mapas.json\`: ${maps.length} mapa(s)\n- \`dados/cronologia.json\`: ${universe.eras.length} era(s) e ${events.length} evento(s)\n- \`imagens/\`: ${imageCounter} imagem(ns) extraída(s)\n`
  );

  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}
