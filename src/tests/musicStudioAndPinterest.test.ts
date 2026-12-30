import { describe, expect, it } from 'vitest';
import {
  getScaleDegreeLabel,
  MELODY_STARTER_PRESETS,
  RHYTHM_GROOVE_PRESETS,
  snapMidiToScale,
} from '../modules/musico/musicPresets';
import {
  createDefaultMusicData,
  normalizeMusicData,
  normalizeMusicStudioState,
} from '../shared/utils/workspaceExtrasLogic';
import {
  extractPinsFromBoardHtml,
  isAllowedPinimgHost,
  isAllowedPinterestHost,
  normalizePinimgUrl,
  parsePinterestUrl,
} from '../../api/pinterest-board';
import { mergeVaultDeterministic } from '../shared/utils/vaultMerge';
import { createEmptyVault } from '../core/data/settingsDefaults';

describe('Music Studio DAW / Piano-Roll / Sequencer persistence', () => {
  it('preserves explicit empty notes and tracks instead of re-injecting starter defaults', () => {
    const normalized = normalizeMusicData({
      studio: {
        activeTab: 'pianoroll',
        daw: {
          projectTitle: 'Meu Beat',
          bpm: 132,
          timeSig: '4/4',
          snap: '1/8',
          zoomX: 40,
          trackHeight: 64,
          metronomeOn: false,
          loopEnabled: true,
          loopStartBeat: 0,
          loopEndBeat: 8,
          tracks: [],
        },
        pianoRoll: {
          bpm: 132,
          synthParams: {
            presetId: 'ethereal_pad',
            attack: 0.02,
            decay: 0.3,
            sustain: 0.7,
            release: 0.4,
            filterType: 'lowpass',
            filterFreq: 3200,
            filterQ: 1.2,
            vibratoRate: 4,
            vibratoDepth: 8,
            volume: 0.8,
          },
          scaleId: 'menor_natural',
          rootPitchClass: 9,
          chordStamp: 'triad_min',
          noteLengthSteps: 4,
          keyboardEnabled: true,
          notes: [],
        },
        sequencer: {
          bpm: 132,
          swing: 18,
          kit: 'synthwave',
          activeSlot: 'B',
          patterns: {
            A: [[0, 0]],
            B: [[1, 0]],
            C: [[0, 0]],
            D: [[0, 0]],
          },
          pieces: [
            { id: 'kick', label: 'Bumbo', pitchSemitones: -2, volume: 0.9, muted: false },
          ],
        },
      },
    });

    expect(normalized.studio?.activeTab).toBe('pianoroll');
    expect(normalized.studio?.daw.tracks).toEqual([]);
    expect(normalized.studio?.pianoRoll.notes).toEqual([]);
    expect(normalized.studio?.sequencer.activeSlot).toBe('B');
    expect(normalized.studio?.sequencer.kit).toBe('synthwave');
  });

  it('provides starter defaults when studio state is missing', () => {
    const def = normalizeMusicStudioState(undefined);
    expect(def.activeTab).toBe('daw');
    expect(def.daw.tracks.length).toBeGreaterThan(0);
    expect(def.pianoRoll.notes.length).toBeGreaterThan(0);
    expect(def.sequencer.pieces.length).toBe(6);
  });

  it('merges music studio sub-editors independently by updatedAt', () => {
    const baseA = createEmptyVault();
    const baseB = createEmptyVault();
    const musA = createDefaultMusicData();
    const musB = createDefaultMusicData();

    musA.studio = {
      ...musA.studio!,
      pianoRoll: {
        ...musA.studio!.pianoRoll,
        bpm: 140,
        updatedAt: '2026-04-10T12:00:00.000Z',
      },
      sequencer: {
        ...musA.studio!.sequencer,
        kit: 'lofi_trap',
        updatedAt: '2026-04-10T10:00:00.000Z',
      },
    };
    musB.studio = {
      ...musB.studio!,
      pianoRoll: {
        ...musB.studio!.pianoRoll,
        bpm: 95,
        updatedAt: '2026-04-10T09:00:00.000Z',
      },
      sequencer: {
        ...musB.studio!.sequencer,
        kit: 'epic_taiko',
        updatedAt: '2026-04-10T13:00:00.000Z',
      },
    };

    baseA.musicData = { esp1: musA };
    baseB.musicData = { esp1: musB };

    const merged = mergeVaultDeterministic(baseA, baseB);
    expect(merged.musicData?.esp1?.studio?.pianoRoll.bpm).toBe(140);
    expect(merged.musicData?.esp1?.studio?.sequencer.kit).toBe('epic_taiko');
  });
});

describe('Pinterest board URL parsing and HTML extraction', () => {
  it('validates allowed Pinterest and pinimg hosts strictly', () => {
    expect(isAllowedPinterestHost('www.pinterest.com')).toBe(true);
    expect(isAllowedPinterestHost('br.pinterest.com')).toBe(true);
    expect(isAllowedPinterestHost('pin.it')).toBe(true);
    expect(isAllowedPinterestHost('evil-pinterest.com')).toBe(false);

    expect(isAllowedPinimgHost('i.pinimg.com')).toBe(true);
    expect(isAllowedPinimgHost('s.pinimg.com')).toBe(true);
    expect(isAllowedPinimgHost('pinimg.com.evil.org')).toBe(false);
  });

  it('parses board, section, pin, and short links accurately', () => {
    expect(parsePinterestUrl('https://br.pinterest.com/artista/referencias-cyberpunk/')).toEqual({
      kind: 'board',
      username: 'artista',
      boardSlug: 'referencias-cyberpunk',
      sectionSlug: undefined,
      normalizedUrl: 'https://www.pinterest.com/artista/referencias-cyberpunk/',
    });

    expect(parsePinterestUrl('https://www.pinterest.com/artista/pasta/subpasta/')).toEqual({
      kind: 'section',
      username: 'artista',
      boardSlug: 'pasta',
      sectionSlug: 'subpasta',
      normalizedUrl: 'https://www.pinterest.com/artista/pasta/subpasta/',
    });

    expect(parsePinterestUrl('https://www.pinterest.com/pin/123456789/')).toEqual({
      kind: 'pin',
      pinId: '123456789',
      normalizedUrl: 'https://www.pinterest.com/pin/123456789/',
    });

    expect(parsePinterestUrl('https://pin.it/abc123')?.kind).toBe('short');
    expect(parsePinterestUrl('https://example.com/foo/bar')).toBeNull();
  });

  it('normalizes pinimg URLs and extracts pins + metadata from __PWS_INITIAL_PROPS__', () => {
    expect(normalizePinimgUrl('http://i.pinimg.com/236x/aa/bb/cc.jpg', '736x')).toBe(
      'https://i.pinimg.com/736x/aa/bb/cc.jpg'
    );

    const html = `
      <html><head><title>Referências | Pinterest</title></head><body>
      <script id="__PWS_INITIAL_PROPS__" type="application/json">${JSON.stringify({
        board: { type: 'board', id: '998877', name: 'Cenários Fantasia', pin_count: 42 },
        bookmarks: ['cursor_abc'],
        pins: [
          {
            type: 'pin',
            id: '111',
            title: 'Castelo',
            images: { orig: { url: 'https://i.pinimg.com/originals/11/22/33.jpg' } },
          },
        ],
      })}</script>
      </body></html>
    `;
    const extracted = extractPinsFromBoardHtml(html);
    expect(extracted.boardId).toBe('998877');
    expect(extracted.boardName).toBe('Cenários Fantasia');
    expect(extracted.totalPinCount).toBe(42);
    expect(extracted.bookmark).toBe('cursor_abc');
    expect(extracted.pins).toHaveLength(1);
    expect(extracted.pins[0].imageUrl).toBe('https://i.pinimg.com/736x/11/22/33.jpg');
  });
});

describe('Músico: Noob-to-Pro Scale Guides & Quick Presets', () => {
  it('computes accurate scale degree labels and snaps out-of-scale notes cleanly', () => {
    // C Major: C=I, D=ii, E=iii, F=IV, G=V, C#=null
    expect(getScaleDegreeLabel(60, 0, 'maior')).toBe('I');
    expect(getScaleDegreeLabel(64, 0, 'maior')).toBe('iii');
    expect(getScaleDegreeLabel(67, 0, 'maior')).toBe('V');
    expect(getScaleDegreeLabel(61, 0, 'maior')).toBeNull();

    // Snapping C#4 (61) in C Major moves to D4 (62) or C4 (60), both in C major
    const snapped = snapMidiToScale(61, 0, 'maior');
    expect(getScaleDegreeLabel(snapped, 0, 'maior')).not.toBeNull();
    expect(snapMidiToScale(60, 0, 'maior')).toBe(60);
  });

  it('ships valid melody and rhythm presets ready for one-click loading', () => {
    expect(MELODY_STARTER_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of MELODY_STARTER_PRESETS) {
      expect(preset.notes.length).toBeGreaterThan(0);
      expect(preset.bpm).toBeGreaterThanOrEqual(60);
    }
    expect(RHYTHM_GROOVE_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const groove of RHYTHM_GROOVE_PRESETS) {
      expect(groove.grid).toHaveLength(6);
      for (const row of groove.grid) {
        expect(row).toHaveLength(16);
      }
    }
  });
});
