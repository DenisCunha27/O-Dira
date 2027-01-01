export type ScaleGuideId =
  | 'maior'
  | 'menor_natural'
  | 'menor_harmonica'
  | 'dorica'
  | 'frigia'
  | 'lidia'
  | 'pentatonica';

export interface ScaleDefinition {
  label: string;
  intervals: readonly number[];
  degrees: readonly string[];
  tip: string;
}

export const SCALE_DEFINITIONS: Record<ScaleGuideId, ScaleDefinition> = {
  maior: {
    label: 'Maior',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    degrees: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
    tip: 'Brilhante e heroica — ótima para temas principais e pop.',
  },
  menor_natural: {
    label: 'Menor Natural',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    degrees: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
    tip: 'Melancólica e cinematográfica — ideal para drama e lo-fi.',
  },
  menor_harmonica: {
    label: 'Menor Harmônica',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    degrees: ['i', 'ii°', 'III+', 'iv', 'V', 'VI', 'vii°'],
    tip: 'Dramática e tensa — clássica para vilões e mistério.',
  },
  dorica: {
    label: 'Dórica',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    degrees: ['i', 'ii', 'III', 'IV', 'v', 'vi°', 'VII'],
    tip: 'Nostálgica e medieval — perfeita para fantasia e RPG.',
  },
  frigia: {
    label: 'Frígia',
    intervals: [0, 1, 3, 5, 7, 8, 10],
    degrees: ['i', 'II', 'III', 'iv', 'v°', 'VI', 'vii'],
    tip: 'Sombria e exótica — gera tensão imediata em cenas de ação.',
  },
  lidia: {
    label: 'Lídia',
    intervals: [0, 2, 4, 6, 7, 9, 11],
    degrees: ['I', 'II', 'iii', '#iv°', 'V', 'vi', 'vii'],
    tip: 'Sonhadora e mágica — muito usada em filmes de aventura.',
  },
  pentatonica: {
    label: 'Pentatônica',
    intervals: [0, 2, 4, 7, 9],
    degrees: ['1', '2', '3', '5', '6'],
    tip: 'A mais fácil para iniciantes: quase toda combinação soa harmônica.',
  },
};

/**
 * Returns the Roman numeral / scale degree label for a MIDI note in the given key & scale,
 * or `null` if the note lies outside the scale.
 */
export function getScaleDegreeLabel(
  midi: number,
  rootPitchClass: number,
  scaleId: ScaleGuideId
): string | null {
  const def = SCALE_DEFINITIONS[scaleId];
  if (!def) return null;
  const semitone = (((midi - rootPitchClass) % 12) + 12) % 12;
  const idx = def.intervals.indexOf(semitone);
  return idx >= 0 ? (def.degrees[idx] ?? null) : null;
}

/**
 * Snaps a MIDI pitch to the nearest pitch belonging to the active scale
 * (beginner-friendly Scale Lock helper).
 */
export function snapMidiToScale(
  midi: number,
  rootPitchClass: number,
  scaleId: ScaleGuideId,
  minMidi = 60,
  maxMidi = 84
): number {
  const def = SCALE_DEFINITIONS[scaleId];
  if (!def) return Math.max(minMidi, Math.min(maxMidi, midi));
  const allowed = new Set(def.intervals.map((iv) => (rootPitchClass + iv) % 12));
  const clamped = Math.max(minMidi, Math.min(maxMidi, midi));
  if (allowed.has(((clamped % 12) + 12) % 12)) return clamped;

  for (let delta = 1; delta <= 6; delta += 1) {
    const up = clamped + delta;
    if (up <= maxMidi && allowed.has(((up % 12) + 12) % 12)) return up;
    const down = clamped - delta;
    if (down >= minMidi && allowed.has(((down % 12) + 12) % 12)) return down;
  }
  return clamped;
}
