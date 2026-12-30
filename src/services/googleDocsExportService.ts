import type {
  UniverseCustomCategory,
  VaultNote,
  WorldEntity,
} from '../core/types/vault';
import { getCategoryMeta } from '../core/entities/entityRegistry';
import { escapeXml } from '../shared/utils/craftLogic';
import { extractChapterBlocks } from './editorialExportService';
import {
  connectGoogleDriveWithCodeClient,
  createGoogleDocInDrive,
  DriveAuthExpiredError,
  type GoogleDocCreateResult,
} from './driveService';
import { DriveReconnectRequiredError } from './firebaseAuth';

export interface GoogleDocExportOutcome {
  ok: boolean;
  result?: GoogleDocCreateResult;
  fallbackHtml?: string;
  reason?: 'auth_required' | 'network_error';
  message: string;
}

function sanitizeRichHtmlForGoogleDocs(
  html: string,
  entitiesById?: Map<string, WorldEntity>
): string {
  const withMentions =
    entitiesById && entitiesById.size > 0
      ? html.replace(
          /<span[^>]*data-type="mention"[^>]*data-id="([^"]+)"[^>]*>[\s\S]*?<\/span>/gi,
          (full, id: string) => {
            const entity = entitiesById.get(id);
            return entity ? `<strong>${escapeXml(entity.name)}</strong>` : full;
          }
        )
      : html;

  return withMentions
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/<p(\s[^>]*)?>/gi, '<p style="font-family: Georgia, serif; font-size: 11.5pt; line-height: 1.6; text-indent: 18pt; margin: 0 0 8pt; text-align: justify;">')
    .replace(/<blockquote(\s[^>]*)?>/gi, '<blockquote style="margin: 10pt 24pt; padding-left: 10pt; border-left: 2pt solid #888888; font-style: italic; color: #333333;">')
    .replace(/<h1(\s[^>]*)?>/gi, '<h2 style="font-family: Georgia, serif; font-size: 16pt; margin: 14pt 0 8pt;">')
    .replace(/<\/h1>/gi, '</h2>')
    .replace(/<h2(\s[^>]*)?>/gi, '<h3 style="font-family: Georgia, serif; font-size: 13.5pt; margin: 12pt 0 6pt;">')
    .replace(/<\/h2>/gi, '</h3>')
    .replace(/<hr\s*\/?>/gi, '<p style="text-align: center; margin: 14pt 0; letter-spacing: 0.3em;">* * *</p>');
}

export function buildManuscriptGoogleDocHtml(params: {
  bookTitle: string;
  author?: string;
  includeToc?: boolean;
  chapters: VaultNote[];
  entitiesById?: Map<string, WorldEntity>;
}): string {
  const { bookTitle, author, includeToc = true, chapters, entitiesById } = params;
  const safeTitle = escapeXml(bookTitle || 'Obra Compilada');
  const safeAuthor = author?.trim() ? escapeXml(author.trim()) : '';

  const tocHtml =
    includeToc && chapters.length > 0
      ? `<section style="page-break-after: always;">
          <h2 style="font-family: Georgia, serif; font-size: 18pt; margin-bottom: 12pt;">Sumário</h2>
          <ol style="font-family: Georgia, serif; font-size: 11pt; line-height: 1.7;">
            ${chapters
              .map((ch, idx) => `<li>${escapeXml(ch.title || `Capítulo ${idx + 1}`)}</li>`)
              .join('')}
          </ol>
        </section>`
      : '';

  const chaptersHtml = chapters
    .map((ch, idx) => {
      const kind = ch.manuscriptKind || 'capitulo';
      const headingTag = kind === 'parte' ? 'h1' : kind === 'cena' ? 'h3' : 'h2';
      const headingStyle =
        kind === 'parte'
          ? 'font-family: Georgia, serif; font-size: 22pt; text-align: center; margin: 24pt 0 14pt;'
          : kind === 'cena'
            ? 'font-family: Georgia, serif; font-size: 13pt; font-style: italic; margin: 18pt 0 8pt;'
            : 'font-family: Georgia, serif; font-size: 17pt; margin: 20pt 0 12pt;';

      const bodyHtml =
        ch.richHtml && ch.richHtml.trim()
          ? sanitizeRichHtmlForGoogleDocs(ch.richHtml, entitiesById)
          : extractChapterBlocks(ch, entitiesById)
              .map((blk) => {
                if (blk.kind === 'page_break') {
                  return '<div style="page-break-before: always;"></div>';
                }
                if (blk.kind === 'divider') {
                  return '<p style="text-align: center; margin: 14pt 0; letter-spacing: 0.3em;">* * *</p>';
                }
                if (blk.kind === 'h1') {
                  return `<h2 style="font-family: Georgia, serif; font-size: 16pt; margin: 14pt 0 8pt;">${escapeXml(blk.text)}</h2>`;
                }
                if (blk.kind === 'h2') {
                  return `<h3 style="font-family: Georgia, serif; font-size: 13.5pt; margin: 12pt 0 6pt;">${escapeXml(blk.text)}</h3>`;
                }
                if (blk.kind === 'h3') {
                  return `<h4 style="font-family: Georgia, serif; font-size: 11.5pt; margin: 10pt 0 4pt;">${escapeXml(blk.text)}</h4>`;
                }
                if (blk.kind === 'quote') {
                  return `<blockquote style="margin: 10pt 24pt; padding-left: 10pt; border-left: 2pt solid #888888; font-style: italic; color: #333333;">${escapeXml(blk.text)}</blockquote>`;
                }
                if (blk.kind === 'bullet') {
                  return `<p style="margin: 4pt 0 4pt 18pt;">• ${escapeXml(blk.text)}</p>`;
                }
                if (blk.kind === 'numbered') {
                  return `<p style="margin: 4pt 0 4pt 18pt;">– ${escapeXml(blk.text)}</p>`;
                }
                return `<p style="font-family: Georgia, serif; font-size: 11.5pt; line-height: 1.6; text-indent: 18pt; margin: 0 0 8pt; text-align: justify;">${escapeXml(blk.text)}</p>`;
              })
              .join('\n');

      const pageBreak = idx > 0 && kind !== 'cena' ? ' style="page-break-before: always;"' : '';
      return `<section${pageBreak}>
        <${headingTag} style="${headingStyle}">${escapeXml(ch.title || `Capítulo ${idx + 1}`)}</${headingTag}>
        ${bodyHtml}
      </section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
</head>
<body style="font-family: Georgia, serif; color: #1a1a1a; max-width: 720px; margin: 0 auto;">
  <section style="text-align: center; padding: 72pt 0 48pt; page-break-after: always;">
    <h1 style="font-size: 26pt; margin: 0 0 12pt;">${safeTitle}</h1>
    ${safeAuthor ? `<p style="font-size: 13pt; color: #4a4a4a; margin: 0;">${safeAuthor}</p>` : ''}
  </section>
  ${tocHtml}
  ${chaptersHtml}
</body>
</html>`;
}

export function buildBibleGoogleDocHtml(params: {
  universeName: string;
  entities: WorldEntity[];
  customCategories?: UniverseCustomCategory[];
}): string {
  const { universeName, entities, customCategories } = params;
  const sorted = [...entities].sort((a, b) => {
    const catA = getCategoryMeta(a.type, customCategories).label;
    const catB = getCategoryMeta(b.type, customCategories).label;
    const byCat = catA.localeCompare(catB, 'pt-BR');
    return byCat !== 0 ? byCat : (a.name || '').localeCompare(b.name || '', 'pt-BR');
  });

  const sectionsHtml = sorted
    .map((ent, idx) => {
      const cat = getCategoryMeta(ent.type, customCategories);
      const palette = ent.fields?.paletteColor || cat.accent;
      const blocksHtml = ent.blocks
        .map((blk) => {
          if (blk.kind === 'attributes') {
            const rows = blk.items
              .filter((it) => it.key.trim() || it.value.trim())
              .map(
                (it) =>
                  `<tr>
                    <td style="padding: 4pt 8pt; border: 1px solid #d4d4d8; font-weight: bold; width: 34%; background: #f8fafc;">${escapeXml(it.key)}</td>
                    <td style="padding: 4pt 8pt; border: 1px solid #d4d4d8;">${escapeXml(it.value || '—')}</td>
                  </tr>`
              )
              .join('');
            if (!rows) return '';
            return `<h3 style="font-size: 12pt; margin: 12pt 0 6pt; color: #334155;">${escapeXml(blk.title)}</h3>
              <table style="width: 100%; border-collapse: collapse; font-size: 10.5pt; margin-bottom: 10pt;">${rows}</table>`;
          }
          if (blk.kind === 'text' || blk.kind === 'toggle') {
            if (!blk.content.trim()) return '';
            return `<h3 style="font-size: 12pt; margin: 12pt 0 6pt; color: #334155;">${escapeXml(blk.title)}</h3>
              <p style="font-size: 11pt; line-height: 1.55; white-space: pre-wrap;">${escapeXml(blk.content)}</p>`;
          }
          return '';
        })
        .join('\n');

      return `<section style="${idx > 0 ? 'page-break-before: always;' : ''}">
        <p style="font-size: 9.5pt; text-transform: uppercase; letter-spacing: 0.12em; color: ${escapeXml(palette)}; margin: 0 0 4pt;">
          ${escapeXml(cat.label)}${ent.status ? ` · ${escapeXml(ent.status)}` : ''}
        </p>
        <h2 style="font-family: Georgia, serif; font-size: 18pt; margin: 0 0 6pt;">${escapeXml(ent.name || 'Sem nome')}</h2>
        ${ent.aliases.length > 0 ? `<p style="font-style: italic; color: #52525b; margin: 0 0 8pt;">${escapeXml(ent.aliases.join(' · '))}</p>` : ''}
        ${ent.summary ? `<p style="font-size: 11pt; line-height: 1.55; margin: 0 0 10pt;">${escapeXml(ent.summary)}</p>` : ''}
        ${blocksHtml}
      </section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Bíblia do Mundo — ${escapeXml(universeName)}</title>
</head>
<body style="font-family: Georgia, serif; color: #1a1a1a; max-width: 720px; margin: 0 auto;">
  <section style="text-align: center; padding: 56pt 0 36pt; page-break-after: always;">
    <h1 style="font-size: 24pt; margin: 0 0 8pt;">Bíblia do Mundo</h1>
    <p style="font-size: 14pt; color: #4a4a4a; margin: 0;">${escapeXml(universeName)}</p>
    <p style="font-size: 10pt; color: #71717a; margin-top: 12pt;">${sorted.length} verbetes ordenados por categoria</p>
  </section>
  ${sectionsHtml}
</body>
</html>`;
}

export async function exportHtmlToGoogleDocs(params: {
  title: string;
  htmlContent: string;
  userKey?: string;
}): Promise<GoogleDocExportOutcome> {
  try {
    const result = await createGoogleDocInDrive({
      title: params.title,
      htmlContent: params.htmlContent,
      userKey: params.userKey,
    });
    return {
      ok: true,
      result,
      message: `Google Doc "${result.name}" criado no Google Drive!`,
    };
  } catch (err) {
    const isAuth =
      err instanceof DriveAuthExpiredError || err instanceof DriveReconnectRequiredError;
    if (isAuth) {
      const freshToken = await connectGoogleDriveWithCodeClient().catch(() => null);
      if (freshToken) {
        try {
          const result = await createGoogleDocInDrive({
            title: params.title,
            htmlContent: params.htmlContent,
            userKey: params.userKey,
            explicitToken: freshToken,
          });
          return {
            ok: true,
            result,
            message: `Google Doc "${result.name}" criado no Google Drive!`,
          };
        } catch {
          // fall through to fallback
        }
      }
      return {
        ok: false,
        reason: 'auth_required',
        fallbackHtml: params.htmlContent,
        message:
          'Conecte sua conta Google Drive nas Configurações para criar o Google Doc automaticamente. Baixamos uma versão HTML formatada como fallback.',
      };
    }

    return {
      ok: false,
      reason: 'network_error',
      fallbackHtml: params.htmlContent,
      message:
        'Não foi possível criar o Google Doc online agora. Baixamos uma versão HTML formatada compatível com Google Docs.',
    };
  }
}
