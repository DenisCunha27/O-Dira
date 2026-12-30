import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PHONOTACTICS,
  generatePhonotacticBatch,
  generatePhonotacticWord,
  parsePhonemeList,
} from '../shared/utils/conlangPhonotactics';
import {
  buildConlangFontStyleCss,
  buildTtfFromConlangAlphabet,
} from '../shared/utils/ttfFontBuilder';
import {
  generateRichConlangBatch,
  generateRichConlangWord,
} from '../shared/utils/literaryLogic';
import type {
  ConlangAffix,
  ConlangAlphabetFont,
  ConlangDictionary,
  ConlangPhonotacticsConfig,
} from '../core/types/vault';

describe('conlangPhonotactics', () => {
  it('parses phoneme lists separated by commas, spaces, or semicolons', () => {
    expect(parsePhonemeList('p, t, k; m n')).toEqual(['p', 't', 'k', 'm', 'n']);
  });

  it('generates words respecting syllable bounds and forbidden sequences', () => {
    const config = {
      consonants: ['t', 'k'],
      vowels: ['a', 'i'],
      clusters: ['tr'],
      syllablePatterns: ['CV'],
      minSyllables: 2,
      maxSyllables: 2,
      forbiddenSequences: ['tt', 'kk'],
    };
    const res = generatePhonotacticWord(config, () => 0.1);
    expect(res.syllables).toHaveLength(2);
    expect(res.word.length).toBeGreaterThanOrEqual(4);

    const batch = generatePhonotacticBatch(config, ['tata'], 6);
    expect(batch.length).toBeGreaterThan(0);
    expect(batch.some((b) => b.word.toLowerCase() === 'tata')).toBe(false);
    for (const item of batch) {
      expect(item.word.toLowerCase()).not.toContain('tt');
      expect(item.word.toLowerCase()).not.toContain('kk');
    }
  });

  it('handles default phonotactics preset cleanly', () => {
    const batch = generatePhonotacticBatch(DEFAULT_PHONOTACTICS, [], 10);
    expect(batch).toHaveLength(10);
  });
});

describe('ttfFontBuilder', () => {
  it('builds a valid SFNT TrueType (.ttf) binary with expected tables and checksum', () => {
    const alphabet: ConlangAlphabetFont = {
      fontFamily: 'Conlang_Test_Elvish',
      displayName: 'Test Elvish',
      strokeWidth: 68,
      updatedAt: '2026-12-28T00:00:00.000Z',
      glyphs: {
        a: {
          char: 'a',
          advanceWidth: 700,
          strokes: [
            {
              points: [
                { x: 200, y: 700 },
                { x: 500, y: 150 },
                { x: 800, y: 700 },
              ],
            },
          ],
        },
        b: {
          char: 'b',
          advanceWidth: 680,
          strokes: [
            {
              points: [{ x: 350, y: 450 }],
            },
          ],
        },
      },
    };

    const bytes = buildTtfFromConlangAlphabet(alphabet);
    expect(bytes.length).toBeGreaterThan(300);

    // SFNT TrueType magic version 0x00010000
    expect(bytes[0]).toBe(0x00);
    expect(bytes[1]).toBe(0x01);
    expect(bytes[2]).toBe(0x00);
    expect(bytes[3]).toBe(0x00);

    // numTables === 10
    const numTables = (bytes[4] << 8) | bytes[5];
    expect(numTables).toBe(10);

    // Verify whole-font checksum + checkSumAdjustment == 0xB1B0AFBA
    let sum = 0;
    for (let i = 0; i < bytes.length; i += 4) {
      const w =
        ((bytes[i] ?? 0) << 24) |
        ((bytes[i + 1] ?? 0) << 16) |
        ((bytes[i + 2] ?? 0) << 8) |
        (bytes[i + 3] ?? 0);
      sum = (sum + w) >>> 0;
    }
    expect(sum >>> 0).toBe(0xb1b0afba);
  });

  it('preserves uppercase, lowercase, and punctuation in TTF and builds global CSS when applyGlobally is true', () => {
    const alphabet: ConlangAlphabetFont = {
      fontFamily: 'Conlang_CaseTest',
      displayName: 'Case Test',
      strokeWidth: 60,
      applyGlobally: true,
      updatedAt: '2026-12-30T00:00:00.000Z',
      glyphs: {
        A: {
          char: 'A',
          advanceWidth: 760,
          strokes: [{ points: [{ x: 200, y: 800 }, { x: 400, y: 160 }, { x: 600, y: 800 }] }],
        },
        a: {
          char: 'a',
          advanceWidth: 640,
          strokes: [{ points: [{ x: 200, y: 500 }, { x: 500, y: 500 }] }],
        },
        '!': {
          char: '!',
          advanceWidth: 360,
          strokes: [{ points: [{ x: 180, y: 200 }, { x: 180, y: 650 }] }],
        },
      },
    };

    const bytes = buildTtfFromConlangAlphabet(alphabet);
    expect(bytes.length).toBeGreaterThan(300);

    const dict: ConlangDictionary = {
      id: 'd1',
      universeId: 'u1',
      name: 'Test',
      customColumns: [],
      affixes: [],
      entries: [],
      alphabetFont: alphabet,
      createdAt: '2026-12-30T00:00:00.000Z',
      updatedAt: '2026-12-30T00:00:00.000Z',
    };

    const css = buildConlangFontStyleCss([dict]);
    expect(css).toContain("@font-face { font-family: 'Conlang_CaseTest'");
    expect(css).toContain('.conlang-font-Conlang_CaseTest');
    expect(css).toContain('--odira-conlang-font');
  });
});

describe('richConlangPhonotactics', () => {
  it('supports onset/coda clusters, affixes with probability, and controlled variation', () => {
    const config: ConlangPhonotacticsConfig = {
      consonants: ['l', 'n'],
      vowels: ['a', 'i'],
      onsetClusters: ['th'],
      codaClusters: ['nd'],
      syllablePatterns: ['OVD'],
      minSyllables: 1,
      maxSyllables: 1,
      forbiddenSequences: ['xx'],
      allowAffixesInGenerator: true,
      affixProbability: 1,
      variationStrength: 0.2,
    };

    const affixes: ConlangAffix[] = [
      { id: 'p1', kind: 'prefix', form: 'el-', meaning: 'estrela' },
      { id: 's1', kind: 'suffix', form: '-or', meaning: 'luz' },
    ];

    const res = generateRichConlangWord(config, affixes, () => 0.1);
    expect(res.word).toBe('elthandor');
    expect(res.appliedPrefix).toBe('el');
    expect(res.appliedSuffix).toBe('or');
    expect(res.etymology).toContain('el-');

    const batch = generateRichConlangBatch(config, ['elthandor'], 2, affixes);
    expect(batch.some((b) => b.word === 'elthandor')).toBe(false);
  });
});
