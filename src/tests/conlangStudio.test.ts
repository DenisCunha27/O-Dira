import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PHONOTACTICS,
  generatePhonotacticBatch,
  generatePhonotacticWord,
  parsePhonemeList,
} from '../shared/utils/conlangPhonotactics';
import { buildTtfFromConlangAlphabet } from '../shared/utils/ttfFontBuilder';
import type { ConlangAlphabetFont } from '../core/types/vault';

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
});
