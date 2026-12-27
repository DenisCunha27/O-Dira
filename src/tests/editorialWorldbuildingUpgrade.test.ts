import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  collectUnifiedBacklinks,
  computeLineDiff,
  createQuickCaptureEntity,
  upsertEntityInVault,
} from '../core/entities/entityRegistry';
import {
  getPresetTheme,
  isSafeBackgroundUrl,
  universeThemeToCssVars,
} from '../core/theme/universeTheme';
import {
  buildBrazilianEditorialPrintHtml,
  exportManuscriptToDocx,
  exportManuscriptToEpub3,
  exportUniverseToZip,
} from '../services/editorialExportService';
import { createEmptyVault } from '../core/data/settingsDefaults';
import type { VaultNote } from '../core/types/vault';

function makeChapter(id: string, title: string, html: string): VaultNote {
  const now = new Date().toISOString();
  return {
    id,
    universeId: 'u1',
    title,
    aliases: [],
    type: 'historia',
    supertags: [],
    summary: 'Resumo do capítulo',
    editorMode: 'documento',
    manuscriptKind: 'capitulo',
    blocks: [{ id: 'b1', type: 'paragraph', content: 'Texto base do capítulo.', indent: 0 }],
    richHtml: html,
    properties: { status: 'rascunho', custom: {} },
    snapshots: [],
    createdAt: now,
    updatedAt: now,
  };
}

describe('O-Dirã Editorial & Worldbuilding Upgrade', () => {
  it('propagates entity edits to linked map pins and collects unified backlinks', () => {
    const base = createEmptyVault();
    const entity = createQuickCaptureEntity('u1', 'Lyra', 'personagem');
    let vault = upsertEntityInVault(
      {
        ...base,
        maps: [
          {
            id: 'map1',
            universeId: 'u1',
            name: 'Arquipélago',
            subtitle: '',
            preset: 'custom',
            scaleUnit: 'km',
            scaleFactor: 100,
            pins: [
              {
                id: 'p1',
                label: 'Lyra',
                x: 40,
                y: 55,
                category: 'cidade',
                region: '',
                description: '',
                entityId: entity.id,
              },
            ],
            routes: [],
            createdAt: new Date().toISOString(),
          },
        ],
      },
      entity
    );

    const renamed = { ...entity, name: 'Lyra Solari', aliases: ['A Navegadora'] };
    vault = upsertEntityInVault(vault, renamed);
    expect(vault.maps[0].pins[0].label).toBe('Lyra Solari');

    const ch = makeChapter(
      'ch1',
      'Capítulo 1',
      `<p>Ela encontrou <span data-type="mention" data-id="${entity.id}">@Lyra Solari</span> no porto.</p>`
    );

    const backlinks = collectUnifiedBacklinks(renamed, {
      notes: [ch],
      events: [
        {
          id: 'ev1',
          universeId: 'u1',
          title: 'Chegada ao Porto',
          year: 1,
          dateLabel: 'Era 1',
          eraId: 'era1',
          track: 'Arco Principal',
          category: 'historia',
          importance: 4,
          description: 'A Navegadora atraca na capital.',
          linkedNoteIds: [],
          entityIds: [entity.id],
        },
      ],
      maps: vault.maps,
      entities: vault.entities || [],
    });

    expect(backlinks.some((b) => b.kind === 'chapter' && b.targetId === 'ch1')).toBe(true);
    expect(backlinks.some((b) => b.kind === 'event' && b.targetId === 'ev1')).toBe(true);
    expect(backlinks.some((b) => b.kind === 'map' && b.targetId === 'map1')).toBe(true);
  });

  it('computes lightweight line diff for chapter snapshots', () => {
    const diff = computeLineDiff('Linha 1\nLinha antiga\nLinha 3', 'Linha 1\nLinha nova\nLinha 3');
    expect(diff.some((d) => d.kind === 'removed' && d.text === 'Linha antiga')).toBe(true);
    expect(diff.some((d) => d.kind === 'added' && d.text === 'Linha nova')).toBe(true);
    expect(diff.filter((d) => d.kind === 'equal').length).toBe(2);
  });

  it('generates XSS-safe CSS custom properties for No-Code Universe Theme Studio', () => {
    const theme = {
      ...getPresetTheme('pergaminho'),
      accent: 'red; background:url(javascript:alert(1))',
    };
    const vars = universeThemeToCssVars(theme) as Record<string, string>;
    expect(vars['--bg-app']).toBe('#EAE0C8');
    // Unsafe color falls back cleanly to hex
    expect(vars['--accent-primary']).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(isSafeBackgroundUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeBackgroundUrl('data:image/png;base64,AAAA')).toBe(true);
  });

  it('exports DOCX, Brazilian editorial print HTML (14x21), EPUB 3 and Zero Lock-in Universe ZIP', async () => {
    const entity = createQuickCaptureEntity('u1', 'Kael', 'personagem');
    const ch = makeChapter(
      'ch1',
      'Prólogo',
      `<p>O vento soprou sobre <span data-type="mention" data-id="${entity.id}">@Kael</span>.</p>`
    );
    const entitiesById = new Map([[entity.id, entity]]);

    const docxBlob = await exportManuscriptToDocx({
      bookTitle: 'Crônicas do Vento',
      author: 'Autora Teste',
      includeToc: true,
      chapters: [ch],
      entitiesById,
    });
    expect(docxBlob.size).toBeGreaterThan(500);

    const printHtml = buildBrazilianEditorialPrintHtml({
      bookTitle: 'Crônicas do Vento',
      author: 'Autora Teste',
      includeToc: true,
      chapters: [ch],
      pageSize: '14x21',
      entitiesById,
    });
    expect(printHtml).toContain('size: 140mm 210mm;');
    expect(printHtml).toContain('widows: 2;');
    expect(printHtml).toContain('orphans: 2;');
    expect(printHtml).toContain('Kael');

    const epubBlob = await exportManuscriptToEpub3({
      bookTitle: 'Crônicas do Vento',
      author: 'Autora Teste',
      includeToc: true,
      chapters: [ch],
      entitiesById,
    });
    const epubZip = await JSZip.loadAsync(await epubBlob.arrayBuffer());
    expect(epubZip.file('mimetype')).toBeTruthy();
    const opf = await epubZip.file('OEBPS/content.opf')?.async('text');
    expect(opf).toContain('version="3.0"');
    const nav = await epubZip.file('OEBPS/nav.xhtml')?.async('text');
    expect(nav).toContain('epub:type="toc"');

    const universeZipBlob = await exportUniverseToZip({
      universe: {
        id: 'u1',
        name: 'Aethel',
        tagline: '',
        genre: 'Fantasia',
        calendarName: 'Era Livre',
        description: '',
        eras: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      chapters: [ch],
      entities: [entity],
      maps: [],
      events: [],
    });
    const uZip = await JSZip.loadAsync(await universeZipBlob.arrayBuffer());
    expect(uZip.file('dados/entidades.json')).toBeTruthy();
    expect(uZip.file('manuscrito/001-prologo.md')).toBeTruthy();
    expect(uZip.file('README.md')).toBeTruthy();
  });
});
