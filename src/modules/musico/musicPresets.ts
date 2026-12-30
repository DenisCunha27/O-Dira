import type { PianoRollNote, SynthPresetId } from './engine/synthEngine';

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

export interface MelodyStarterPreset {
  id: string;
  label: string;
  tip: string;
  bpm: number;
  scaleId: ScaleGuideId;
  rootPitchClass: number;
  synthPresetId: SynthPresetId;
  notes: Array<Omit<PianoRollNote, 'id'>>;
}

export const MELODY_STARTER_PRESETS: readonly MelodyStarterPreset[] = [
  {
    id: 'pop_heroico',
    label: 'Pop / Aventura',
    tip: 'Progressão clássica I–V–vi–IV em Dó Maior',
    bpm: 118,
    scaleId: 'maior',
    rootPitchClass: 0,
    synthPresetId: 'electric_piano',
    notes: [
      { midi: 60, startStep: 0, durationSteps: 8, velocity: 0.8 },
      { midi: 64, startStep: 0, durationSteps: 8, velocity: 0.74 },
      { midi: 67, startStep: 0, durationSteps: 8, velocity: 0.72 },
      { midi: 72, startStep: 4, durationSteps: 4, velocity: 0.86 },
      { midi: 67, startStep: 8, durationSteps: 8, velocity: 0.8 },
      { midi: 71, startStep: 8, durationSteps: 8, velocity: 0.74 },
      { midi: 74, startStep: 12, durationSteps: 4, velocity: 0.86 },
      { midi: 69, startStep: 16, durationSteps: 8, velocity: 0.8 },
      { midi: 72, startStep: 16, durationSteps: 8, velocity: 0.74 },
      { midi: 76, startStep: 20, durationSteps: 4, velocity: 0.88 },
      { midi: 65, startStep: 24, durationSteps: 8, velocity: 0.8 },
      { midi: 69, startStep: 24, durationSteps: 8, velocity: 0.74 },
      { midi: 72, startStep: 24, durationSteps: 8, velocity: 0.74 },
    ],
  },
  {
    id: 'lofi_chill',
    label: 'Lo-Fi Chill',
    tip: 'Acordes suaves com 7ª em Lá Menor para estudo e diálogos',
    bpm: 84,
    scaleId: 'menor_natural',
    rootPitchClass: 9,
    synthPresetId: 'ethereal_pad',
    notes: [
      { midi: 69, startStep: 0, durationSteps: 8, velocity: 0.76 },
      { midi: 72, startStep: 0, durationSteps: 8, velocity: 0.7 },
      { midi: 76, startStep: 0, durationSteps: 8, velocity: 0.68 },
      { midi: 65, startStep: 8, durationSteps: 8, velocity: 0.76 },
      { midi: 69, startStep: 8, durationSteps: 8, velocity: 0.7 },
      { midi: 72, startStep: 8, durationSteps: 8, velocity: 0.68 },
      { midi: 67, startStep: 16, durationSteps: 8, velocity: 0.76 },
      { midi: 71, startStep: 16, durationSteps: 8, velocity: 0.7 },
      { midi: 74, startStep: 16, durationSteps: 8, velocity: 0.68 },
      { midi: 64, startStep: 24, durationSteps: 8, velocity: 0.76 },
      { midi: 67, startStep: 24, durationSteps: 8, velocity: 0.7 },
      { midi: 71, startStep: 24, durationSteps: 8, velocity: 0.68 },
    ],
  },
  {
    id: 'misterio_tensao',
    label: 'Mistério',
    tip: 'Motivo arpejado em Ré Menor Harmônica para suspense',
    bpm: 96,
    scaleId: 'menor_harmonica',
    rootPitchClass: 2,
    synthPresetId: 'fm_bell',
    notes: [
      { midi: 62, startStep: 0, durationSteps: 4, velocity: 0.85 },
      { midi: 65, startStep: 4, durationSteps: 4, velocity: 0.78 },
      { midi: 69, startStep: 8, durationSteps: 4, velocity: 0.82 },
      { midi: 73, startStep: 12, durationSteps: 4, velocity: 0.9 },
      { midi: 74, startStep: 16, durationSteps: 6, velocity: 0.88 },
      { midi: 69, startStep: 22, durationSteps: 4, velocity: 0.76 },
      { midi: 65, startStep: 26, durationSteps: 6, velocity: 0.8 },
    ],
  },
  {
    id: 'fantasia_dorica',
    label: 'Fantasia RPG',
    tip: 'Tema modal Dórico — ótimo para tavernas, mapas e jornadas',
    bpm: 108,
    scaleId: 'dorica',
    rootPitchClass: 2,
    synthPresetId: 'synth_strings',
    notes: [
      { midi: 62, startStep: 0, durationSteps: 4, velocity: 0.84 },
      { midi: 69, startStep: 4, durationSteps: 4, velocity: 0.82 },
      { midi: 71, startStep: 8, durationSteps: 4, velocity: 0.86 },
      { midi: 69, startStep: 12, durationSteps: 4, velocity: 0.8 },
      { midi: 65, startStep: 16, durationSteps: 4, velocity: 0.82 },
      { midi: 67, startStep: 20, durationSteps: 4, velocity: 0.84 },
      { midi: 64, startStep: 24, durationSteps: 4, velocity: 0.8 },
      { midi: 62, startStep: 28, durationSteps: 4, velocity: 0.86 },
    ],
  },
];

export type GrooveStepVal = 0 | 1 | 2;
export type GrooveKitId =
  | 'lofi_trap'
  | 'rock_metal'
  | 'synthwave'
  | 'chiptune_8bit'
  | 'epic_taiko';

export interface RhythmGroovePreset {
  id: string;
  label: string;
  tip: string;
  kit: GrooveKitId;
  bpm: number;
  swing: number;
  /** 6 rows: kick, snare, chh, ohh, clap, tom x 16 steps */
  grid: GrooveStepVal[][];
}

export const RHYTHM_GROOVE_PRESETS: readonly RhythmGroovePreset[] = [
  {
    id: 'lofi_chill',
    label: 'Lo-Fi Chill',
    tip: 'Batida relaxada com balanço (swing) para cenas calmas',
    kit: 'lofi_trap',
    bpm: 84,
    swing: 22,
    grid: [
      [2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
  },
  {
    id: 'synthwave_drive',
    label: 'Synthwave',
    tip: 'Pulso reto anos 80 (four-on-the-floor) com caixa marcada',
    kit: 'synthwave',
    bpm: 118,
    swing: 0,
    grid: [
      [2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0],
      [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
      [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1],
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2],
    ],
  },
  {
    id: 'rock_energia',
    label: 'Rock / Ação',
    tip: 'Groove enérgico de bateria acústica para ação e movimento',
    kit: 'rock_metal',
    bpm: 132,
    swing: 4,
    grid: [
      [2, 0, 0, 0, 0, 0, 2, 1, 2, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
      [2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2],
    ],
  },
  {
    id: 'batalha_epica',
    label: 'Batalha Épica',
    tip: 'Tambores Taiko pesados para clímax e combates de fantasia',
    kit: 'epic_taiko',
    bpm: 126,
    swing: 0,
    grid: [
      [2, 0, 0, 1, 0, 0, 2, 0, 2, 0, 0, 1, 0, 0, 2, 0],
      [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 1, 1],
      [1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
      [2, 0, 1, 0, 0, 1, 2, 0, 2, 0, 1, 0, 0, 1, 2, 2],
    ],
  },
];
