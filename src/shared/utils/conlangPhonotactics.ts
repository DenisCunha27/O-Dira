import type { ConlangPhonotacticsConfig } from '../../core/types/vault';

export interface PhonotacticPreset {
  id: string;
  label: string;
  config: ConlangPhonotacticsConfig;
}

export const PHONOTACTIC_PRESETS: PhonotacticPreset[] = [
  {
    id: 'elfico',
    label: 'Élfico Fluido',
    config: {
      consonants: ['l', 'r', 'n', 's', 'v', 'th', 'm', 'f', 'h', 'y'],
      vowels: ['a', 'e', 'i', 'ae', 'ea', 'o', 'u'],
      clusters: ['th', 'sl', 'fl', 'vr', 'ly'],
      syllablePatterns: ['CV', 'V', 'CV', 'CVC', 'KV'],
      minSyllables: 2,
      maxSyllables: 4,
      forbiddenSequences: ['hh', 'yy', 'thh', 'aa', 'uu'],
    },
  },
  {
    id: 'runico',
    label: 'Gutural / Rúnico',
    config: {
      consonants: ['k', 'g', 'r', 'd', 't', 'b', 'z', 'kh', 'gh', 'v'],
      vowels: ['a', 'o', 'u', 'e', 'i'],
      clusters: ['kr', 'gr', 'dr', 'sk', 'st', 'zg'],
      syllablePatterns: ['CVC', 'CV', 'KVC', 'VC'],
      minSyllables: 1,
      maxSyllables: 3,
      forbiddenSequences: ['kk', 'gg', 'hh', 'aa'],
    },
  },
  {
    id: 'arcano',
    label: 'Sibilante / Arcano',
    config: {
      consonants: ['s', 'z', 'sh', 'zh', 'x', 'n', 'm', 'k', 't', 'q'],
      vowels: ['i', 'a', 'e', 'u', 'y', 'ai'],
      clusters: ['sh', 'zh', 'ks', 'st', 'zn'],
      syllablePatterns: ['CV', 'CVC', 'KV', 'VC'],
      minSyllables: 2,
      maxSyllables: 3,
      forbiddenSequences: ['ss', 'zz', 'xx', 'qq'],
    },
  },
];

export const DEFAULT_PHONOTACTICS: ConlangPhonotacticsConfig = {
  ...PHONOTACTIC_PRESETS[0].config,
};

export function parsePhonemeList(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function formatPhonemeList(list: string[] | undefined): string {
  return (list || []).join(', ');
}

function pickRandom<T>(arr: T[], rng: () => number): T | undefined {
  if (!arr.length) return undefined;
  const idx = Math.floor(rng() * arr.length) % arr.length;
  return arr[idx];
}

function buildSyllable(
  pattern: string,
  config: ConlangPhonotacticsConfig,
  rng: () => number
): string {
  const consonants = config.consonants.length > 0 ? config.consonants : ['t', 'k', 's', 'n', 'l'];
  const vowels = config.vowels.length > 0 ? config.vowels : ['a', 'e', 'i', 'o', 'u'];
  const clusters =
    config.clusters && config.clusters.length > 0 ? config.clusters : consonants;

  let out = '';
  for (const token of pattern.trim()) {
    if (token === 'C' || token === 'c') {
      out += pickRandom(consonants, rng) || 't';
    } else if (token === 'V' || token === 'v') {
      out += pickRandom(vowels, rng) || 'a';
    } else if (token === 'K' || token === 'k') {
      out += pickRandom(clusters, rng) || 'tr';
    } else {
      out += token;
    }
  }
  return out;
}

export function hasForbiddenSequence(word: string, forbidden: string[] | undefined): boolean {
  if (!forbidden || forbidden.length === 0) return false;
  const lower = word.toLowerCase();
  return forbidden.some((seq) => {
    const clean = seq.trim().toLowerCase();
    return clean.length > 0 && lower.includes(clean);
  });
}

export interface GeneratedWordCandidate {
  word: string;
  syllables: string[];
}

export function generatePhonotacticWord(
  config: ConlangPhonotacticsConfig,
  rng: () => number = Math.random
): GeneratedWordCandidate {
  const patterns =
    config.syllablePatterns.length > 0 ? config.syllablePatterns : ['CV', 'CVC'];
  const minSyl = Math.max(1, Math.min(6, Math.round(config.minSyllables || 1)));
  const maxSyl = Math.max(minSyl, Math.min(6, Math.round(config.maxSyllables || minSyl)));
  const count = minSyl + Math.floor(rng() * (maxSyl - minSyl + 1));

  const syllables: string[] = [];
  for (let i = 0; i < count; i++) {
    const pat = pickRandom(patterns, rng) || 'CV';
    syllables.push(buildSyllable(pat, config, rng));
  }

  return {
    word: syllables.join(''),
    syllables,
  };
}

export function generatePhonotacticBatch(
  config: ConlangPhonotacticsConfig,
  existingWords: string[],
  count = 12,
  rng: () => number = Math.random
): GeneratedWordCandidate[] {
  const targetCount = Math.max(1, Math.min(40, count));
  const seen = new Set(existingWords.map((w) => w.trim().toLowerCase()).filter(Boolean));
  const results: GeneratedWordCandidate[] = [];
  const maxAttempts = targetCount * 20;

  for (let attempt = 0; attempt < maxAttempts && results.length < targetCount; attempt++) {
    const candidate = generatePhonotacticWord(config, rng);
    const key = candidate.word.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    if (hasForbiddenSequence(key, config.forbiddenSequences)) continue;
    seen.add(key);
    results.push(candidate);
  }

  return results;
}
