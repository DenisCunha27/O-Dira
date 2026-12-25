import { describe, expect, it } from 'vitest';
import { deepSanitizeVault } from '../shared/utils/assetUrlSanitizer';
import {
  clearMergeRecoveryHistory,
  mergeVaultDeterministic,
  readMergeRecoveryHistory,
} from '../shared/utils/vaultMerge';
import {
  computeMonthWeekSpans,
  createDefaultCalendarData,
  getMonthGrid,
  parseIsoDate,
  shiftTimePreserveDuration,
} from '../shared/utils/calendarLogic';
import {
  linkFirstMentionInText,
  parseMarkdownToNote,
} from '../shared/utils/vaultLogic';
import {
  computeTravelTimes,
  exportConlangToCsv,
  parseCsvToConlangEntries,
  sanitizeInlineHtml,
} from '../shared/utils/literaryLogic';
import {
  createDefaultSynthParams,
  scheduleVoice,
} from '../modules/musico/engine/synthEngine';
import {
  generateFlashcardsFromDocs,
  getNextCardIndexAfterMark,
} from '../modules/pontual/modes/estudos/StudiesHubView';
import type {
  CalendarEvent,
  ConlangDictionary,
  StudyDocument,
  VaultDatabase,
} from '../core/types/vault';

describe('P0-1: deepSanitizeVault scopes local-path stripping to URL/asset keys only', () => {
  it('preserves user prose containing C:\\, file://, /Users/, /home/, ~/ while stripping asset URLs', () => {
    const sample = {
      worldBibleEntries: [
        {
          id: 'wb_1',
          title: 'Pasta ~/docs e C:\\Reinos\\Mapa',
          summary: 'Referência em file:///home/autor/notas.txt',
          lore: 'No terminal digite /home/heroi ou C:\\Users\\Mago\\grimorio.md para abrir.',
          notes: '/Users/dev/anotacao importante',
          coverImage: 'file:///C:/Users/Denis/capa.png',
          imageUrl: 'C:\\Users\\Denis\\Pictures\\mapa.jpg',
          avatarUrl: '/Users/alice/avatar.png',
          thumbDataUrl: '/home/bob/thumb.jpg',
          backupPath: 'D:\\Backups\\vault.json',
          audioUrl: '~/Music/theme.wav',
        },
      ],
      notes: [
        {
          id: 'n_1',
          title: 'Código de exemplo',
          content: 'const dir = "C:\\\\Users\\\\dev"; // file://test',
        },
      ],
    };

    const clean = deepSanitizeVault(sample);
    const entry = clean.worldBibleEntries[0];

    expect(entry.title).toBe(sample.worldBibleEntries[0].title);
    expect(entry.summary).toBe(sample.worldBibleEntries[0].summary);
    expect(entry.lore).toBe(sample.worldBibleEntries[0].lore);
    expect(entry.notes).toBe(sample.worldBibleEntries[0].notes);
    expect(clean.notes[0].content).toBe(sample.notes[0].content);

    expect(entry.coverImage).toBe('');
    expect(entry.imageUrl).toBe('');
    expect(entry.avatarUrl).toBe('');
    expect(entry.thumbDataUrl).toBe('');
    expect(entry.backupPath).toBe('');
    expect(entry.audioUrl).toBe('');
  });
});

describe('P0-2: vaultMerge key-order canonical equality and Pontual LWW merge', () => {
  function makeStorageMock(): Storage {
    const map = new Map<string, string>();
    return {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      getItem: (k: string) => map.get(k) ?? null,
      key: (i: number) => Array.from(map.keys())[i] ?? null,
      removeItem: (k: string) => {
        map.delete(k);
      },
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
  }

  function makeMinimalVault(calOverride: Partial<ReturnType<typeof createDefaultCalendarData>>): VaultDatabase {
    return {
      version: 6,
      activeUniverseId: 'u1',
      universes: [
        {
          id: 'u1',
          name: 'Espaço 1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        } as VaultDatabase['universes'][number],
      ],
      folders: [],
      locations: [],
      worldBibleEntries: [],
      conlangDictionaries: [],
      characterAvatars: [],
      notes: [],
      timelineEvents: [],
      maps: [],
      genealogyTrees: [],
      whiteboards: [],
      standaloneTasks: [],
      inboxItems: [],
      quickNotes: [],
      crossLinks: [],
      calendarData: {
        u1: {
          ...createDefaultCalendarData(),
          ...calOverride,
        },
      },
    } as VaultDatabase;
  }

  it('does not log false recovery conflicts when local and remote objects differ only in key order', () => {
    const origStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      value: makeStorageMock(),
      configurable: true,
    });
    try {
      clearMergeRecoveryHistory();
      const localEv: CalendarEvent = {
        id: 'ev1',
        title: 'Prova',
        date: '2026-05-10',
        allDay: true,
        color: '#3B82F6',
        category: 'prova',
        updatedAt: '2026-05-01T10:00:00.000Z',
      };
      // Same values, different key insertion order
      const remoteEv = {
        updatedAt: '2026-05-01T10:00:00.000Z',
        category: 'prova',
        color: '#3B82F6',
        allDay: true,
        date: '2026-05-10',
        title: 'Prova',
        id: 'ev1',
      } as CalendarEvent;

      mergeVaultDeterministic(
        makeMinimalVault({ events: [localEv] }),
        makeMinimalVault({ events: [remoteEv] })
      );

      expect(readMergeRecoveryHistory()).toHaveLength(0);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        value: origStorage,
        configurable: true,
      });
    }
  });

  it('picks newer remote CalendarEvent when updatedAt is later than local', () => {
    const localEv: CalendarEvent = {
      id: 'ev1',
      title: 'Prova Antiga',
      date: '2026-05-10',
      allDay: true,
      color: '#3B82F6',
      category: 'prova',
      updatedAt: '2026-05-01T10:00:00.000Z',
    };
    const remoteEv: CalendarEvent = {
      ...localEv,
      title: 'Prova Remarcada',
      date: '2026-05-15',
      updatedAt: '2026-05-02T12:00:00.000Z',
    };

    const merged = mergeVaultDeterministic(
      makeMinimalVault({ events: [localEv] }),
      makeMinimalVault({ events: [remoteEv] })
    );

    expect(merged.calendarData?.u1.events[0].title).toBe('Prova Remarcada');
    expect(merged.calendarData?.u1.events[0].date).toBe('2026-05-15');
  });
});

describe('P0-4 & P1-10: StudiesHubView stable flashcard IDs and review-only index', () => {
  const makeDoc = (id: string, title: string, blocks: StudyDocument['blocks']): StudyDocument => ({
    id,
    title,
    subject: 'Biologia',
    date: '2026-05-01',
    summary: '',
    coverColor: '#1E3A5F',
    tags: [],
    status: 'em_andamento',
    blocks,
    createdAt: '2026-05-01T00:00:00.000Z',
    updatedAt: '2026-05-01T00:00:00.000Z',
  });

  it('keeps doc 2 flashcard IDs stable when a heading is inserted into doc 1', () => {
    const doc1Before = makeDoc('doc_a', 'Células', [
      { id: 'b1', type: 'h2', content: 'Mitocôndria', indent: 0 },
      { id: 'b2', type: 'paragraph', content: 'Produz ATP na respiração celular.', indent: 0 },
    ]);
    const doc2 = makeDoc('doc_b', 'Genética', [
      { id: 'b3', type: 'h2', content: 'DNA', indent: 0 },
      { id: 'b4', type: 'paragraph', content: 'Carrega informação hereditária.', indent: 0 },
    ]);

    const cardsBefore = generateFlashcardsFromDocs([doc1Before, doc2]);
    const dnaBefore = cardsBefore.find((c) => c.front === 'DNA');

    const doc1After = makeDoc('doc_a', 'Células', [
      { id: 'b0', type: 'h2', content: 'Membrana', indent: 0 },
      { id: 'b0p', type: 'paragraph', content: 'Delimita a célula.', indent: 0 },
      ...doc1Before.blocks,
    ]);
    const cardsAfter = generateFlashcardsFromDocs([doc1After, doc2]);
    const dnaAfter = cardsAfter.find((c) => c.front === 'DNA');

    expect(dnaBefore).toBeDefined();
    expect(dnaAfter).toBeDefined();
    expect(dnaAfter?.id).toBe(dnaBefore?.id);
  });

  it('does not skip the next card in review-only mode when marking current card remembered', () => {
    expect(getNextCardIndexAfterMark(0, 'remembered', true)).toBe(0);
    expect(getNextCardIndexAfterMark(1, 'remembered', true)).toBe(1);
    expect(getNextCardIndexAfterMark(0, 'review', true)).toBe(1);
    expect(getNextCardIndexAfterMark(0, 'remembered', false)).toBe(1);
  });
});

describe('P1-8: synthEngine scheduleVoice avoids 1.0 gain pop on scheduled note-off', () => {
  it('ramps release from scheduled sustain/peak level instead of default AudioParam value 1.0', () => {
    const setValueCalls: Array<{ value: number; time: number }> = [];
    const makeParam = (initial = 1) => ({
      value: initial,
      setValueAtTime(v: number, t: number) {
        setValueCalls.push({ value: v, time: t });
      },
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
    });

    const gainParam = makeParam(1);
    const mockCtx = {
      currentTime: 0,
      createBiquadFilter: () => ({
        type: 'lowpass',
        frequency: makeParam(1000),
        Q: makeParam(1),
        connect() {},
      }),
      createGain: () => ({
        gain: gainParam,
        connect() {},
      }),
      createOscillator: () => ({
        type: 'sine',
        frequency: makeParam(440),
        detune: makeParam(0),
        connect() {},
        start() {},
        stop() {},
      }),
    } as unknown as BaseAudioContext;

    const params = {
      ...createDefaultSynthParams('electric_piano'),
      volume: 0.5,
      sustain: 0.25,
    };

    // Scheduled in the future (startTime = 1.0, duration = 0.5)
    scheduleVoice(mockCtx, {} as AudioNode, 60, 0.2, params, 1.0, 0.5);

    const releaseAnchor = setValueCalls.find((c) => Math.abs(c.time - 1.5) < 0.001);
    expect(releaseAnchor).toBeDefined();
    // Peak = 0.2 * 0.5 * 0.45 = 0.045; release anchor must NEVER spike to 1.0!
    expect(releaseAnchor!.value).toBeLessThanOrEqual(0.05);
  });
});

describe('P1-15: calendarLogic, vaultLogic, literaryLogic fixes', () => {
  it('parseIsoDate safely handles empty or undefined input without throwing', () => {
    expect(() => parseIsoDate('')).not.toThrow();
    expect(() => parseIsoDate(undefined as unknown as string)).not.toThrow();
  });

  it('computeMonthWeekSpans never overflows 7 columns on malformed dates', () => {
    const week = getMonthGrid(2026, 4, 0, '2026-05-01').slice(0, 7);
    const badEvent: CalendarEvent = {
      id: 'bad',
      title: 'Malformed',
      date: '2026-04-31',
      endDate: week[5].iso,
      allDay: true,
      color: '#3B82F6',
      category: 'evento',
    };
    const spans = computeMonthWeekSpans(week, [badEvent]);
    for (const s of spans) {
      expect(s.startCol).toBeGreaterThanOrEqual(0);
      expect(s.startCol + s.span).toBeLessThanOrEqual(7);
    }
  });

  it('shiftTimePreserveDuration shifts endTime by original event duration', () => {
    expect(shiftTimePreserveDuration('09:00', '10:30', '14:00')).toEqual({
      startTime: '14:00',
      endTime: '15:30',
    });
    expect(shiftTimePreserveDuration('22:00', '23:30', '23:00')).toEqual({
      startTime: '23:00',
      endTime: '23:59',
    });
  });

  it('linkFirstMentionInText links PT-BR accented words cleanly', () => {
    expect(linkFirstMentionInText('A cidade da Água brilha.', 'Água', 'Água')).toBe(
      'A cidade da [[Água]] brilha.'
    );
    expect(linkFirstMentionInText('O idioma Élfico antigo.', 'Élfico', 'Élfico')).toBe(
      'O idioma [[Élfico]] antigo.'
    );
  });

  it('parseMarkdownToNote flushes unclosed EOF code fences instead of dropping text', () => {
    const md = '# Título\n\n```ts\nconst x = 42;\nconsole.log(x);';
    const note = parseMarkdownToNote(md, 'u1');
    const codeBlock = note.blocks.find((b) => b.type === 'code');
    expect(codeBlock).toBeDefined();
    expect(codeBlock?.content).toContain('const x = 42;');
  });

  it('parseCsvToConlangEntries round-trips multiline quoted cells exported by exportConlangToCsv', () => {
    const dict: ConlangDictionary = {
      id: 'c1',
      universeId: 'u1',
      name: 'Valyriano',
      description: '',
      customColumns: [],
      affixes: [],
      entries: [
        {
          id: 'e1',
          word: 'Ael',
          ipa: '/ael/',
          pos: 'Substantivo',
          root: 'ae-',
          translation: 'Luz\nEstrela',
          example: 'Ael shan,\nael mor.',
          notes: 'Linha 1\nLinha 2',
          customValues: {},
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const csv = exportConlangToCsv(dict);
    let seq = 0;
    const parsed = parseCsvToConlangEntries(csv, [], () => `id_${++seq}`);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].word).toBe('Ael');
    expect(parsed[0].translation).toBe('Luz\nEstrela');
    expect(parsed[0].notes).toBe('Linha 1\nLinha 2');
  });

  it('computeTravelTimes formats travel days smoothly without a 24h jump discontinuity', () => {
    // 90 km on foot at 4.5 km/h = 20h; 108 km = 24h (1 dia); 216 km = 48h (2 dias)
    const at20h = computeTravelTimes(90, 'km');
    const at24h = computeTravelTimes(108, 'km');
    const at48h = computeTravelTimes(216, 'km');
    expect(at20h.aPe).toBe('20h');
    expect(at24h.aPe).toBe('1 dia');
    expect(at48h.aPe).toBe('2 dias');
  });

  it('sanitizeInlineHtml strips XSS event handlers and dangerous tags via xssSanitizer', () => {
    const dirty =
      '<span onclick=alert(1) style="color:red">Olá</span><img src=x onerror=alert(1)><svg onload=alert(1)></svg>';
    const clean = sanitizeInlineHtml(dirty);
    expect(clean).not.toMatch(/onclick|onerror|onload|<img|<svg|alert\(/i);
    expect(clean).toContain('Olá');
  });
});
