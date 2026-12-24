import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import {
  buildWordDocumentHtml,
  buildWordDocumentXml,
  computeBookProgress,
  computeDocumentStats,
  createDefaultLibraryData,
  detectLibraryFormat,
  encodePcmToWav,
  extractSafeReaderParagraphs,
  formatDuration,
  normalizeLibraryData,
  serializeVectorShapesToSvg,
} from './craftLogic';
import type { NoteBlock, StudioVectorShape } from '../../core/types/vault';

describe('Biblioteca & EPUB sanitizer', () => {
  it('detects PDF, EPUB, MD, and TXT formats cleanly', () => {
    assert.equal(detectLibraryFormat('livro.pdf'), 'pdf');
    assert.equal(detectLibraryFormat('romance.EPUB'), 'epub');
    assert.equal(detectLibraryFormat('notas.md'), 'md');
    assert.equal(detectLibraryFormat('rascunho.txt'), 'txt');
    assert.equal(detectLibraryFormat('imagem.png', 'image/png'), null);
  });

  it('computes reading progress safely', () => {
    assert.equal(computeBookProgress({ currentUnit: 50, totalUnits: 200 }), 25);
    assert.equal(computeBookProgress({ currentUnit: 300, totalUnits: 200 }), 100);
    assert.equal(computeBookProgress({ currentUnit: 1, totalUnits: 1 }), 100);
    assert.equal(computeBookProgress({ currentUnit: 0, totalUnits: 10 }), 0);
  });

  it('strips scripts, iframes, styles, and event handlers from EPUB HTML', () => {
    const dirty = `
      <html><head><style>body{color:red}</style></head>
      <body>
        <h1>Capítulo 1</h1>
        <script>alert('xss')</script>
        <iframe src="https://evil.example"></iframe>
        <p onclick="steal()">Texto seguro &amp; limpo.</p>
        <blockquote>Citação importante</blockquote>
      </body></html>
    `;
    const blocks = extractSafeReaderParagraphs(dirty);
    assert.equal(blocks.length, 3);
    assert.deepEqual(blocks[0], { kind: 'h1', text: 'Capítulo 1' });
    assert.deepEqual(blocks[1], { kind: 'p', text: 'Texto seguro & limpo.' });
    assert.deepEqual(blocks[2], { kind: 'quote', text: 'Citação importante' });
    assert.equal(JSON.stringify(blocks).includes('alert'), false);
    assert.equal(JSON.stringify(blocks).includes('evil'), false);
  });
});

describe('WordCraft stats & exports', () => {
  const sampleBlocks: NoteBlock[] = [
    { id: '1', type: 'h1', content: 'Introdução', indent: 0 },
    { id: '2', type: 'paragraph', content: 'Um texto com **negrito** & símbolos <seguros>.', indent: 0 },
    { id: '3', type: 'table', content: '', indent: 0, tableData: [['Col A', 'Col B'], ['1', '2']] },
  ];

  it('counts words, chars, and reading minutes', () => {
    const stats = computeDocumentStats('Ensaio', sampleBlocks);
    assert.ok(stats.words >= 10);
    assert.ok(stats.chars > 30);
    assert.equal(stats.readingMinutes, 1);
  });

  it('escapes XML entities in Word OOXML document', () => {
    const xml = buildWordDocumentXml('Nota <A & B>', sampleBlocks);
    assert.ok(xml.includes('Nota &lt;A &amp; B&gt;'));
    assert.ok(xml.includes('&lt;seguros&gt;'));
    assert.ok(xml.includes('<w:tbl>'));
  });

  it('escapes HTML entities in standalone HTML export', () => {
    const html = buildWordDocumentHtml('<script>x</script>', sampleBlocks);
    assert.equal(html.includes('<script>x</script>'), false);
    assert.ok(html.includes('&lt;script&gt;x&lt;/script&gt;'));
  });
});

describe('VectorCraft & SoundCraft encoders', () => {
  it('serializes vector shapes including stars and paths', () => {
    const shapes: StudioVectorShape[] = [
      {
        id: 's1',
        name: 'Estrela',
        kind: 'star',
        x: 100,
        y: 100,
        width: 120,
        height: 120,
        fill: '#F59E0B',
        stroke: '#FFF',
        strokeWidth: 2,
        opacity: 1,
        rotation: 0,
        sides: 5,
      },
    ];
    const svg = serializeVectorShapesToSvg(shapes, 1080, 1080, '#121720');
    assert.ok(svg.includes('<polygon points="'));
    assert.ok(svg.includes('width="1080"'));
  });

  it('encodes PCM float samples into a valid RIFF/WAVE header buffer', () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const buf = encodePcmToWav([samples], 44100);
    assert.equal(buf.byteLength, 44 + 5 * 2);
    const header = String.fromCharCode(...new Uint8Array(buf, 0, 4));
    const wave = String.fromCharCode(...new Uint8Array(buf, 8, 4));
    assert.equal(header, 'RIFF');
    assert.equal(wave, 'WAVE');
  });

  it('formats durations as m:ss', () => {
    assert.equal(formatDuration(0), '0:00');
    assert.equal(formatDuration(65), '1:05');
    assert.equal(formatDuration(125.9), '2:05');
  });
});

describe('Mapa Mental (Literário) persistence', () => {
  it('initializes default mindMaps and preserves saved boards on normalizeLibraryData', () => {
    const def = createDefaultLibraryData();
    assert.ok(Array.isArray(def.mindMaps) && def.mindMaps.length === 1);
    assert.equal(def.activeMindMapId, def.mindMaps[0].id);

    const customBoard = {
      id: 'mm_custom_1',
      name: 'Arco Principal',
      parentBoardId: null,
      cards: [
        {
          id: 'c1',
          kind: 'note' as const,
          x: 100,
          y: 120,
          width: 240,
          title: 'Prólogo',
          content: 'Conexão com o capítulo 1',
          color: '#1A202C',
        },
      ],
      connectors: [],
      strokes: [],
      updatedAt: '2026-12-12T00:00:00.000Z',
    };

    const normalized = normalizeLibraryData({
      books: [],
      mindMaps: [customBoard],
      activeMindMapId: 'mm_custom_1',
    });

    assert.equal(normalized.mindMaps?.length, 1);
    assert.equal(normalized.mindMaps?.[0].id, 'mm_custom_1');
    assert.equal(normalized.mindMaps?.[0].cards.length, 1);
    assert.equal(normalized.activeMindMapId, 'mm_custom_1');

    const fallbackActive = normalizeLibraryData({
      mindMaps: [customBoard],
      activeMindMapId: 'non_existent',
    });
    assert.equal(fallbackActive.activeMindMapId, 'mm_custom_1');
  });
});
