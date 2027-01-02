import type { MusicSubTool, SfxAudioItem, SfxFolder, SfxIconId } from '../../core/types/vault';
import { encodePcmToWav } from './craftLogic';

export interface SfxIconMeta {
  id: SfxIconId;
  label: string;
  color: string;
}

export const SFX_ICON_OPTIONS: SfxIconMeta[] = [
  { id: 'explosion', label: 'Explosão', color: '#EF4444' },
  { id: 'sword', label: 'Espada / Combate', color: '#F97316' },
  { id: 'spark', label: 'Faísca / Energia', color: '#FACC15' },
  { id: 'wind', label: 'Vento / Atmosfera', color: '#38BDF8' },
  { id: 'footstep', label: 'Passos', color: '#A3A3A3' },
  { id: 'water', label: 'Água / Chuva', color: '#0EA5E9' },
  { id: 'fire', label: 'Fogo', color: '#FB923C' },
  { id: 'thunder', label: 'Trovão', color: '#A855F7' },
  { id: 'bell', label: 'Sino / Alarme', color: '#FBBF24' },
  { id: 'magic', label: 'Magia', color: '#C084FC' },
  { id: 'laser', label: 'Laser / Sci-Fi', color: '#22D3EE' },
  { id: 'click', label: 'Interface / Clique', color: '#34D399' },
  { id: 'heart', label: 'Cura / Batida', color: '#F472B6' },
  { id: 'skull', label: 'Sombrio / Impacto', color: '#94A3B8' },
  { id: 'music', label: 'Nota / Acorde', color: '#60A5FA' },
];

export type OnlineSfxCategory =
  | 'Impactos'
  | 'Magia'
  | 'Natureza'
  | 'Interface'
  | 'Combate'
  | 'Atmosfera'
  | 'Sci-Fi';

export interface OnlineSfxCatalogItem {
  id: string;
  name: string;
  category: OnlineSfxCategory;
  iconId: SfxIconId;
  color: string;
  durationSec: number;
  description: string;
  sourceLabel: string;
  externalSearchUrl: string;
  synthKind:
    | 'explosion'
    | 'sword'
    | 'magic'
    | 'thunder'
    | 'laser'
    | 'click'
    | 'bell'
    | 'water'
    | 'wind'
    | 'fire'
    | 'footstep'
    | 'heal'
    | 'dark_boom'
    | 'chime'
    | 'whoosh';
}

export const SFX_ONLINE_CATALOG: OnlineSfxCatalogItem[] = [
  {
    id: 'sfx_cat_explosion',
    name: 'Explosão Cinematográfica',
    category: 'Impactos',
    iconId: 'explosion',
    color: '#EF4444',
    durationSec: 1.4,
    description: 'Sub-grave impactante com cauda de ruído filtrado.',
    sourceLabel: 'Freesound CC0 · Banco O-Dirã',
    externalSearchUrl: 'https://freesound.org/search/?q=explosion+cc0&f=license:%22Creative+Commons+0%22',
    synthKind: 'explosion',
  },
  {
    id: 'sfx_cat_sword',
    name: 'Lâmina Desembainhada',
    category: 'Combate',
    iconId: 'sword',
    color: '#F97316',
    durationSec: 0.55,
    description: 'Raspagem metálica aguda ideal para ação e RPG.',
    sourceLabel: 'OpenGameArt CC0 · Banco O-Dirã',
    externalSearchUrl: 'https://freesound.org/search/?q=sword+slash+cc0',
    synthKind: 'sword',
  },
  {
    id: 'sfx_cat_magic',
    name: 'Feitiço Arcano Brilhante',
    category: 'Magia',
    iconId: 'magic',
    color: '#C084FC',
    durationSec: 1.2,
    description: 'Arpejo cristalino ascendente com shimmer harmônico.',
    sourceLabel: 'Wikimedia / O-Dirã Synth',
    externalSearchUrl: 'https://freesound.org/search/?q=magic+spell+sparkle+cc0',
    synthKind: 'magic',
  },
  {
    id: 'sfx_cat_thunder',
    name: 'Trovão Distante',
    category: 'Natureza',
    iconId: 'thunder',
    color: '#A855F7',
    durationSec: 2.1,
    description: 'Estrondo atmosférico profundo de tempestade.',
    sourceLabel: 'BBC Sound Effects / O-Dirã',
    externalSearchUrl: 'https://sound-effects.bbcrewind.co.uk/search?q=thunder',
    synthKind: 'thunder',
  },
  {
    id: 'sfx_cat_laser',
    name: 'Disparo Plasma Sci-Fi',
    category: 'Sci-Fi',
    iconId: 'laser',
    color: '#22D3EE',
    durationSec: 0.42,
    description: 'Varredura rápida de frequência sintética futurista.',
    sourceLabel: 'Kenney CC0 · Banco O-Dirã',
    externalSearchUrl: 'https://freesound.org/search/?q=laser+sci-fi+cc0',
    synthKind: 'laser',
  },
  {
    id: 'sfx_cat_click',
    name: 'Clique Tátil de Interface',
    category: 'Interface',
    iconId: 'click',
    color: '#F472B6',
    durationSec: 0.14,
    description: 'Pulso limpo e preciso para menus e botões.',
    sourceLabel: 'Freesound CC0 · Banco O-Dirã',
    externalSearchUrl: 'https://freesound.org/search/?q=ui+click+cc0',
    synthKind: 'click',
  },
  {
    id: 'sfx_cat_bell',
    name: 'Sino de Santuário',
    category: 'Atmosfera',
    iconId: 'bell',
    color: '#FBBF24',
    durationSec: 1.8,
    description: 'Badalada metálica com ressonância longa.',
    sourceLabel: 'Wikimedia Commons CC0',
    externalSearchUrl: 'https://freesound.org/search/?q=church+bell+cc0',
    synthKind: 'bell',
  },
  {
    id: 'sfx_cat_water',
    name: 'Gota & Ressonância Aquática',
    category: 'Natureza',
    iconId: 'water',
    color: '#0EA5E9',
    durationSec: 0.65,
    description: 'Gota cristalina em caverna ou superfície líquida.',
    sourceLabel: 'Pixabay / O-Dirã Synth',
    externalSearchUrl: 'https://freesound.org/search/?q=water+drop+cc0',
    synthKind: 'water',
  },
  {
    id: 'sfx_cat_wind',
    name: 'Vento Ártico Soprando',
    category: 'Atmosfera',
    iconId: 'wind',
    color: '#38BDF8',
    durationSec: 2.4,
    description: 'Brisa filtrada com modulação contínua suave.',
    sourceLabel: 'BBC Sound Effects / O-Dirã',
    externalSearchUrl: 'https://sound-effects.bbcrewind.co.uk/search?q=wind',
    synthKind: 'wind',
  },
  {
    id: 'sfx_cat_fire',
    name: 'Labareda / Fogueira',
    category: 'Natureza',
    iconId: 'fire',
    color: '#FB923C',
    durationSec: 1.5,
    description: 'Crepitação orgânica e calor sonoro.',
    sourceLabel: 'Freesound CC0 · Banco O-Dirã',
    externalSearchUrl: 'https://freesound.org/search/?q=fire+crackling+cc0',
    synthKind: 'fire',
  },
  {
    id: 'sfx_cat_footstep',
    name: 'Passos em Pedra',
    category: 'Combate',
    iconId: 'footstep',
    color: '#A3A3A3',
    durationSec: 0.9,
    description: 'Sequência cadenciada de 3 passos firmes.',
    sourceLabel: 'OpenGameArt CC0 · Banco O-Dirã',
    externalSearchUrl: 'https://freesound.org/search/?q=footsteps+stone+cc0',
    synthKind: 'footstep',
  },
  {
    id: 'sfx_cat_heal',
    name: 'Aura de Cura & Vitória',
    category: 'Magia',
    iconId: 'heart',
    color: '#F472B6',
    durationSec: 1.0,
    description: 'Acorde ascendente cálido de restauração.',
    sourceLabel: 'Kenney CC0 · Banco O-Dirã',
    externalSearchUrl: 'https://freesound.org/search/?q=heal+chime+cc0',
    synthKind: 'heal',
  },
  {
    id: 'sfx_cat_dark',
    name: 'Impacto Sombrio Sub-Bass',
    category: 'Impactos',
    iconId: 'skull',
    color: '#94A3B8',
    durationSec: 1.5,
    description: 'Batida grave dramática para trailers e cenas tensas.',
    sourceLabel: 'Freesound CC0 · Banco O-Dirã',
    externalSearchUrl: 'https://freesound.org/search/?q=cinematic+boom+cc0',
    synthKind: 'dark_boom',
  },
  {
    id: 'sfx_cat_chime',
    name: 'Sinos de Cristal',
    category: 'Interface',
    iconId: 'spark',
    color: '#FACC15',
    durationSec: 0.95,
    description: 'Notificação delicada de item desbloqueado.',
    sourceLabel: 'O-Dirã Synth Lab',
    externalSearchUrl: 'https://freesound.org/search/?q=crystal+chime+cc0',
    synthKind: 'chime',
  },
  {
    id: 'sfx_cat_whoosh',
    name: 'Transição Whoosh Rápido',
    category: 'Atmosfera',
    iconId: 'wind',
    color: '#60A5FA',
    durationSec: 0.55,
    description: 'Passagem de ar ideal para cortes de vídeo e cenas.',
    sourceLabel: 'O-Dirã Synth Lab',
    externalSearchUrl: 'https://freesound.org/search/?q=whoosh+transition+cc0',
    synthKind: 'whoosh',
  },
];

export const SFX_DATABASE_PORTALS = [
  {
    name: 'Freesound (CC0)',
    url: 'https://freesound.org/search/?q=&f=license:%22Creative+Commons+0%22',
    desc: 'Maior biblioteca colaborativa de SFX em domínio público.',
  },
  {
    name: 'BBC Sound Effects',
    url: 'https://sound-effects.bbcrewind.co.uk/',
    desc: 'Mais de 33.000 gravações históricas, urbanas e naturais.',
  },
  {
    name: 'OpenGameArt Audio',
    url: 'https://opengameart.org/art-search-advanced?field_art_type_tid%5B%5D=13',
    desc: 'Efeitos sonoros e trilhas open-source para jogos e animações.',
  },
  {
    name: 'Kenney Audio Assets',
    url: 'https://kenney.nl/assets?q=audio',
    desc: 'Pacotes CC0 completos de UI, impacto, passos e RPG.',
  },
];

function computeWaveformBars(samples: Float32Array, barCount = 32): number[] {
  const step = Math.max(1, Math.floor(samples.length / barCount));
  const bars: number[] = [];
  for (let i = 0; i < barCount; i++) {
    let peak = 0;
    const start = i * step;
    const end = Math.min(samples.length, start + step);
    for (let j = start; j < end; j++) {
      const v = Math.abs(samples[j]);
      if (v > peak) peak = v;
    }
    bars.push(Math.max(0.08, Math.min(1, peak)));
  }
  return bars;
}

/**
 * Generates real PCM audio & encodes as a WAV Blob for any catalog SFX preset.
 */
export function renderProceduralSfxWav(
  synthKind: OnlineSfxCatalogItem['synthKind'],
  durationSec = 1.2,
  sampleRate = 22050
): { blob: Blob; duration: number; waveformBars: number[] } {
  const len = Math.max(2048, Math.round(durationSec * sampleRate));
  const data = new Float32Array(len);

  let noiseSeed = 1234567;
  const nextNoise = () => {
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    return (noiseSeed / 0xffffffff) * 2 - 1;
  };

  let lowpass = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const p = i / len;
    const white = nextNoise();
    let sample = 0;

    switch (synthKind) {
      case 'explosion': {
        const env = Math.exp(-t * 3.4);
        const sub = Math.sin(2 * Math.PI * (95 * Math.exp(-t * 2.5) + 28) * t) * 0.65;
        lowpass = lowpass * 0.86 + white * 0.14;
        sample = (sub + lowpass * 1.1) * env;
        break;
      }
      case 'sword': {
        const env = Math.sin(Math.min(1, p * 4) * Math.PI * 0.5) * Math.exp(-t * 6.5);
        const ring =
          Math.sin(2 * Math.PI * (1850 + t * 900) * t) * 0.35 +
          Math.sin(2 * Math.PI * 3120 * t) * 0.2;
        sample = (ring + white * 0.35) * env;
        break;
      }
      case 'magic': {
        const env = Math.exp(-t * 2.2) * Math.min(1, t * 25);
        const step = Math.floor(t * 10);
        const freqs = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
        const f = freqs[step % freqs.length];
        sample =
          (Math.sin(2 * Math.PI * f * t) * 0.45 +
            Math.sin(2 * Math.PI * f * 2 * t) * 0.25 +
            Math.sin(2 * Math.PI * (f + 4) * t) * 0.18) *
          env;
        break;
      }
      case 'thunder': {
        const env = Math.sin(Math.min(1, p * 2.5) * Math.PI * 0.5) * Math.exp(-t * 1.45);
        lowpass = lowpass * 0.94 + white * 0.06;
        const rumble = Math.sin(2 * Math.PI * 42 * t) * 0.35;
        sample = (lowpass * 1.8 + rumble) * env;
        break;
      }
      case 'laser': {
        const env = Math.exp(-t * 8.0);
        const f = 1400 * Math.exp(-t * 5.8) + 120;
        sample = Math.sin(2 * Math.PI * f * t) * 0.7 * env;
        break;
      }
      case 'click': {
        const env = Math.exp(-t * 45);
        sample = (Math.sin(2 * Math.PI * 1200 * t) * 0.5 + white * 0.25) * env;
        break;
      }
      case 'bell': {
        const env = Math.exp(-t * 1.9);
        sample =
          (Math.sin(2 * Math.PI * 440 * t) * 0.45 +
            Math.sin(2 * Math.PI * 880 * t) * 0.25 +
            Math.sin(2 * Math.PI * 1318 * t) * 0.15 +
            Math.sin(2 * Math.PI * 1760 * t) * 0.08) *
          env;
        break;
      }
      case 'water': {
        const env = Math.exp(-t * 7.5);
        const f = 420 + t * 1450;
        sample = Math.sin(2 * Math.PI * f * t) * 0.7 * env;
        break;
      }
      case 'wind': {
        const swell = 0.4 + 0.6 * Math.sin(Math.PI * p);
        lowpass = lowpass * 0.92 + white * 0.08;
        sample = lowpass * 1.3 * swell;
        break;
      }
      case 'fire': {
        const env = Math.sin(Math.PI * p);
        lowpass = lowpass * 0.8 + white * 0.2;
        const pop = Math.abs(white) > 0.95 ? white * 0.7 : 0;
        sample = (lowpass * 0.6 + pop) * env;
        break;
      }
      case 'footstep': {
        const localT = t % 0.3;
        const env = Math.exp(-localT * 28);
        lowpass = lowpass * 0.75 + white * 0.25;
        sample = (Math.sin(2 * Math.PI * 110 * localT) * 0.45 + lowpass * 0.5) * env;
        break;
      }
      case 'heal': {
        const env = Math.exp(-t * 2.4) * Math.min(1, t * 20);
        sample =
          (Math.sin(2 * Math.PI * 523.25 * t) * 0.35 +
            Math.sin(2 * Math.PI * 659.25 * t) * 0.3 +
            Math.sin(2 * Math.PI * 783.99 * t) * 0.25) *
          env;
        break;
      }
      case 'dark_boom': {
        const env = Math.exp(-t * 2.2);
        const f = 110 * Math.exp(-t * 3.0) + 34;
        sample = Math.tanh(Math.sin(2 * Math.PI * f * t) * 1.8) * 0.75 * env;
        break;
      }
      case 'chime': {
        const env = Math.exp(-t * 3.8);
        sample =
          (Math.sin(2 * Math.PI * 1046.5 * t) * 0.4 +
            Math.sin(2 * Math.PI * 1567.98 * t) * 0.3 +
            Math.sin(2 * Math.PI * 2093 * t) * 0.2) *
          env;
        break;
      }
      case 'whoosh': {
        const env = Math.sin(Math.PI * p);
        lowpass = lowpass * (0.95 - p * 0.25) + white * (0.05 + p * 0.25);
        sample = lowpass * 1.4 * env;
        break;
      }
    }
    data[i] = Math.max(-0.98, Math.min(0.98, sample));
  }

  const wavBuffer = encodePcmToWav([data], sampleRate);
  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  return {
    blob,
    duration: Number((len / sampleRate).toFixed(2)),
    waveformBars: computeWaveformBars(data),
  };
}

export type MusicalScaleId = 'maior' | 'menor' | 'pentatonica' | 'lofi';

export interface MusicalScaleMeta {
  id: MusicalScaleId;
  label: string;
  notes: string[];
  freqs: number[];
}

export const MUSICAL_SCALES: MusicalScaleMeta[] = [
  {
    id: 'maior',
    label: 'Maior',
    notes: ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'],
    freqs: [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5],
  },
  {
    id: 'menor',
    label: 'Menor',
    notes: ['C5', 'D5', 'Eb5', 'F5', 'G5', 'Ab5', 'Bb5', 'C6'],
    freqs: [523.25, 587.33, 622.25, 698.46, 783.99, 830.61, 932.33, 1046.5],
  },
  {
    id: 'pentatonica',
    label: 'Pentatônica',
    notes: ['C5', 'D5', 'E5', 'G5', 'A5', 'C6'],
    freqs: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
  },
  {
    id: 'lofi',
    label: 'Lo-fi',
    notes: ['A4', 'C5', 'D5', 'E5', 'G5', 'B5'],
    freqs: [440.0, 523.25, 587.33, 659.25, 783.99, 987.77],
  },
];

export function clampBpm(raw: number, fallback = 112): number {
  if (!Number.isFinite(raw) || raw <= 0) return fallback;
  return Math.max(60, Math.min(200, Math.round(raw)));
}

export function clampSwing(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(65, Math.round(raw)));
}

/**
 * Returns the onset time (in seconds) of a 16th-note step with MPC/FL-style swing.
 * Even steps sit strictly on the grid; odd off-beat steps shift late by up to 65% of a step.
 */
export function getSwingStepTimeSec(
  stepIndex: number,
  stepDur: number,
  swingPercent: number
): number {
  const safeSwing = clampSwing(swingPercent);
  const swingDelay = stepIndex % 2 === 1 ? stepDur * (safeSwing / 100) : 0;
  return stepIndex * stepDur + swingDelay;
}

/**
 * Duration (in ms) from `stepIndex` to `stepIndex + 1`, preserving exact overall BPM.
 */
export function getSwingStepDelayMs(
  stepIndex: number,
  bpm: number,
  swingPercent: number
): number {
  const safeBpm = clampBpm(bpm, 112);
  const stepDur = 60 / safeBpm / 4;
  const ratio = clampSwing(swingPercent) / 100;
  const factor = stepIndex % 2 === 0 ? 1 + ratio : 1 - ratio;
  return Math.max(20, Math.round(stepDur * factor * 1000));
}

const MELODIC_DEGREE_PATTERN = [0, 1, 2, 3, 4, 2, 3, 1];

/**
 * Maps any sequencer step on melodic rows (0 = Lead, 1 = Harmony) to a consonant note
 * inside the chosen musical scale.
 */
export function getScaleNoteForStep(
  scaleId: MusicalScaleId,
  melodicRow: 0 | 1,
  stepIndex: number
): { freq: number; note: string } {
  const scale = MUSICAL_SCALES.find((s) => s.id === scaleId) || MUSICAL_SCALES[0];
  const baseDegree = MELODIC_DEGREE_PATTERN[Math.floor(stepIndex / 2) % MELODIC_DEGREE_PATTERN.length];
  const degree = melodicRow === 0 ? baseDegree % scale.freqs.length : (baseDegree + 2) % scale.freqs.length;
  return {
    freq: scale.freqs[degree] ?? 523.25,
    note: scale.notes[degree] ?? 'C5',
  };
}

export interface BeatPatternRenderOptions {
  swing?: number; // 0..65 (%)
  scale?: MusicalScaleId;
  trackVolumes?: number[]; // per-row 0..1.2
  trackPans?: number[]; // per-row -1..1
}

/**
 * Generates a short musical synth chord/beat loop WAV from BPM, step toggles, and optional swing/scale/mix.
 */
export function renderBeatPatternWav(
  steps: boolean[][],
  bpm = 110,
  sampleRate = 22050,
  options?: BeatPatternRenderOptions
): { blob: Blob; duration: number } {
  const safeBpm = clampBpm(bpm, 110);
  const safeSwing = clampSwing(options?.swing ?? 0);
  const scaleId: MusicalScaleId = options?.scale ?? 'maior';
  const trackVolumes = options?.trackVolumes;
  const trackPans = options?.trackPans;

  const totalSteps = Math.max(8, steps[0]?.length || 16);
  const stepDur = 60 / safeBpm / 4; // 16th notes
  const totalSec = totalSteps * stepDur + 0.3;
  const len = Math.round(totalSec * sampleRate);
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);

  let noiseSeed = 987654321;
  const nextNoise = () => {
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    return (noiseSeed / 0xffffffff) * 2 - 1;
  };

  const drumFreqs = [62, 185, 6400]; // Kick, Snare, Hi-Hat

  for (let s = 0; s < totalSteps; s++) {
    const onsetSec = getSwingStepTimeSec(s, stepDur, safeSwing);
    const startIdx = Math.min(len - 1, Math.max(0, Math.round(onsetSec * sampleRate)));

    for (let r = 0; r < steps.length; r++) {
      if (!steps[r]?.[s]) continue;
      const rowVol = Math.max(0, Math.min(1.5, trackVolumes?.[r] ?? 1));
      if (rowVol <= 0.001) continue;
      const rawPan = Math.max(-1, Math.min(1, trackPans?.[r] ?? 0));
      const panAngle = ((rawPan + 1) * Math.PI) / 4;
      const gainL = Math.cos(panAngle) * rowVol;
      const gainR = Math.sin(panAngle) * rowVol;

      const voiceDur = r === 2 ? 0.08 : 0.28;
      const voiceLen = Math.min(len - startIdx, Math.round(voiceDur * sampleRate));
      const baseF =
        r < 3
          ? drumFreqs[r] || 440
          : getScaleNoteForStep(scaleId, r === 3 ? 0 : 1, s).freq;
      let prevNoise = 0;
      for (let k = 0; k < voiceLen; k++) {
        const t = k / sampleRate;
        const white = nextNoise();
        let v = 0;
        if (r === 0) {
          // Punchy 808-style kick
          const env = Math.exp(-t * 13);
          v = Math.sin(2 * Math.PI * (baseF + 95 * Math.exp(-t * 28)) * t) * 0.7 * env;
        } else if (r === 1) {
          // Crisp snare (tonal body + white noise snap)
          const bodyEnv = Math.exp(-t * 20);
          const noiseEnv = Math.exp(-t * 16);
          v = Math.sin(2 * Math.PI * baseF * t) * 0.34 * bodyEnv + white * 0.42 * noiseEnv;
        } else if (r === 2) {
          // High-passed crisp hi-hat
          const hp = white - prevNoise;
          prevNoise = white;
          const env = Math.exp(-t * 48);
          v = hp * 0.36 * env;
        } else {
          // Warm synth chime mapped to selected scale
          const attack = Math.min(1, t * 90);
          const env = attack * Math.exp(-t * (scaleId === 'lofi' ? 7.5 : 9.5));
          const harmonic = scaleId === 'lofi' ? 0.05 : 0.09;
          v =
            (Math.sin(2 * Math.PI * baseF * t) * 0.28 +
              Math.sin(2 * Math.PI * baseF * 2 * t) * harmonic) *
            env;
        }
        const idx = startIdx + k;
        outL[idx] = Math.max(-0.95, Math.min(0.95, outL[idx] + v * gainL));
        outR[idx] = Math.max(-0.95, Math.min(0.95, outR[idx] + v * gainR));
      }
    }
  }

  const wavBuffer = encodePcmToWav([outL, outR], sampleRate);
  return {
    blob: new Blob([wavBuffer], { type: 'audio/wav' }),
    duration: Number(totalSec.toFixed(2)),
  };
}

export type RhythmPresetId = 'lofi' | 'house' | 'trap' | 'synthwave' | 'chiptune';

export interface SequencerRhythmPreset {
  id: RhythmPresetId;
  label: string;
  description: string;
  bpm: number;
  swing: number;
  scale: MusicalScaleId;
  grid: boolean[][];
  volumes: number[];
  pans: number[];
}

function patternFromBits(bits: string): boolean[] {
  return bits
    .replace(/\s+/g, '')
    .split('')
    .map((ch) => ch === '1');
}

export const SEQUENCER_RHYTHM_PRESETS: SequencerRhythmPreset[] = [
  {
    id: 'lofi',
    label: 'Lo-fi',
    description: 'Boom-bap relaxado com swing acentuado e harmonia suave.',
    bpm: 82,
    swing: 32,
    scale: 'lofi',
    grid: [
      patternFromBits('1000 0010 0100 0000'),
      patternFromBits('0000 1000 0000 1001'),
      patternFromBits('1010 1010 1010 1010'),
      patternFromBits('1000 0010 0010 0000'),
      patternFromBits('0000 1000 0000 0100'),
    ],
    volumes: [0.9, 0.78, 0.58, 0.76, 0.68],
    pans: [0, -0.08, 0.22, -0.25, 0.25],
  },
  {
    id: 'house',
    label: 'House',
    description: 'Four-on-the-floor pulsante com chimbal aberto no contratempo.',
    bpm: 124,
    swing: 12,
    scale: 'menor',
    grid: [
      patternFromBits('1000 1000 1000 1000'),
      patternFromBits('0000 1000 0000 1000'),
      patternFromBits('0010 0010 0010 0011'),
      patternFromBits('1001 0010 0001 0010'),
      patternFromBits('0000 0000 1000 0000'),
    ],
    volumes: [1.0, 0.85, 0.74, 0.8, 0.72],
    pans: [0, 0, 0.2, -0.2, 0.22],
  },
  {
    id: 'trap',
    label: 'Trap',
    description: 'Bumbo 808 sincopado, caixa no tempo 3 e rolls rápidos de chimbal.',
    bpm: 140,
    swing: 8,
    scale: 'menor',
    grid: [
      patternFromBits('1000 0001 0010 0000'),
      patternFromBits('0000 0000 1000 0000'),
      patternFromBits('1110 1011 1010 1111'),
      patternFromBits('1000 0010 0000 1000'),
      patternFromBits('0000 1000 0000 0010'),
    ],
    volumes: [1.05, 0.9, 0.7, 0.78, 0.66],
    pans: [0, -0.05, 0.15, -0.18, 0.24],
  },
  {
    id: 'synthwave',
    label: 'Synthwave',
    description: 'Pulso retrô dos anos 80 com arpejo melódico brilhante.',
    bpm: 108,
    swing: 4,
    scale: 'maior',
    grid: [
      patternFromBits('1000 1000 1000 1010'),
      patternFromBits('0000 1000 0000 1000'),
      patternFromBits('1010 1010 1010 1010'),
      patternFromBits('1010 0100 1010 0101'),
      patternFromBits('1000 0000 1000 0000'),
    ],
    volumes: [0.95, 0.88, 0.68, 0.85, 0.78],
    pans: [0, 0, 0.16, -0.26, 0.26],
  },
  {
    id: 'chiptune',
    label: 'Chiptune',
    description: 'Groove 8-bit ágil em escala pentatônica sem swing.',
    bpm: 136,
    swing: 0,
    scale: 'pentatonica',
    grid: [
      patternFromBits('1001 0010 1001 0000'),
      patternFromBits('0000 1000 0000 1000'),
      patternFromBits('1101 1101 1101 1101'),
      patternFromBits('1010 1100 1010 1011'),
      patternFromBits('0100 0010 0100 0010'),
    ],
    volumes: [0.92, 0.82, 0.65, 0.88, 0.75],
    pans: [0, -0.1, 0.18, -0.2, 0.2],
  },
];

export function cloneSequencerGrid(grid: boolean[][]): boolean[][] {
  return grid.map((row) => [...row]);
}

/**
 * Generates a musical random 16-step pattern tailored to the channel role
 * (0: Kick, 1: Snare, 2: Hi-hat, 3: Melody, 4: Harmony).
 */
export function generateRandomRowPattern(
  rowIndex: number,
  stepCount = 16,
  rng: () => number = Math.random
): boolean[] {
  const safeCount = Math.max(8, stepCount);
  const row: boolean[] = Array.from({ length: safeCount }, (_, step) => {
    const r = rng();
    if (rowIndex === 0) {
      // Kick favors downbeats
      if (step === 0) return r < 0.92;
      if (step % 4 === 0) return r < 0.62;
      return r < 0.18;
    }
    if (rowIndex === 1) {
      // Snare favors beats 2 & 4 (steps 4 & 12)
      if (step === 4 || step === 12) return r < 0.88;
      return r < 0.14;
    }
    if (rowIndex === 2) {
      // Hi-hat denser on 8th notes
      if (step % 2 === 0) return r < 0.72;
      return r < 0.34;
    }
    if (rowIndex === 3) {
      // Melody balanced syncopation
      return r < (step % 2 === 0 ? 0.42 : 0.26);
    }
    // Harmony sparse pads/accents
    return r < (step % 4 === 0 ? 0.48 : 0.14);
  });

  if (!row.some(Boolean)) {
    const anchor = rowIndex === 1 ? Math.min(4, safeCount - 1) : 0;
    row[anchor] = true;
  }
  return row;
}

/**
 * Peak-normalizes multi-channel PCM audio to targetPeak (default 0.94 ≈ -0.5 dBFS).
 */
export function normalizePcmChannels(
  channels: Float32Array[],
  targetPeak = 0.94
): { channels: Float32Array[]; peakBefore: number; gainApplied: number } {
  const safeTarget = Math.max(0.1, Math.min(0.99, targetPeak));
  let peak = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const v = Math.abs(ch[i]);
      if (v > peak) peak = v;
    }
  }
  if (peak < 1e-6) {
    return {
      channels: channels.map((ch) => new Float32Array(ch)),
      peakBefore: peak,
      gainApplied: 1,
    };
  }
  const gain = safeTarget / peak;
  const normalized = channels.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      out[i] = Math.max(-0.99, Math.min(0.99, ch[i] * gain));
    }
    return out;
  });
  return {
    channels: normalized,
    peakBefore: Number(peak.toFixed(4)),
    gainApplied: Number(gain.toFixed(4)),
  };
}

const DAW_PITCH_FREQS = [
  523.25, 493.88, 466.16, 440.0, 415.3, 392.0, 369.99, 349.23, 329.63, 311.13, 293.66, 261.63,
];

function nearestDawPitchIndex(freq: number): number {
  let normalized = freq;
  while (normalized > 540) normalized /= 2;
  while (normalized < 250) normalized *= 2;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < DAW_PITCH_FREQS.length; i++) {
    const dist = Math.abs(DAW_PITCH_FREQS[i] - normalized);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export interface SequencerToDawNote {
  pitchIdx: number;
  step: number;
  velocity: number;
}

/**
 * Converts active steps from the 5x16 sequencer matrix into DAW Piano-Roll MIDI notes
 * respecting the active musical scale.
 */
export function buildDawNotesFromSequencer(
  grid: boolean[][],
  scaleId: MusicalScaleId
): SequencerToDawNote[] {
  const notes: SequencerToDawNote[] = [];
  const melodyRow = grid[3] ?? [];
  const harmonyRow = grid[4] ?? [];
  const totalSteps = Math.min(16, Math.max(melodyRow.length, harmonyRow.length, grid[0]?.length ?? 16));

  for (let s = 0; s < totalSteps; s++) {
    if (melodyRow[s]) {
      const { freq } = getScaleNoteForStep(scaleId, 0, s);
      notes.push({ pitchIdx: nearestDawPitchIndex(freq), step: s, velocity: 0.9 });
    }
    if (harmonyRow[s]) {
      const { freq } = getScaleNoteForStep(scaleId, 1, s);
      const pitchIdx = nearestDawPitchIndex(freq);
      if (!notes.some((n) => n.step === s && n.pitchIdx === pitchIdx)) {
        notes.push({ pitchIdx, step: s, velocity: 0.76 });
      }
    }
  }

  // Fallback: if user only programmed drums, map kick/snare groove to bass notes so DAW track isn't empty
  if (notes.length === 0) {
    const kickRow = grid[0] ?? [];
    const snareRow = grid[1] ?? [];
    for (let s = 0; s < totalSteps; s++) {
      if (kickRow[s]) {
        notes.push({ pitchIdx: 11, step: s, velocity: 0.92 });
      } else if (snareRow[s]) {
        notes.push({ pitchIdx: 5, step: s, velocity: 0.8 });
      }
    }
  }

  return notes;
}

export function extractYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    let vid = '';
    if (u.hostname.includes('youtu.be')) {
      vid = u.pathname.replace('/', '').split('/')[0];
    } else if (u.hostname.includes('youtube.com')) {
      vid = u.searchParams.get('v') || '';
      if (!vid && u.pathname.startsWith('/embed/')) {
        vid = u.pathname.split('/')[2] || '';
      }
    }
    return vid ? `https://www.youtube.com/embed/${encodeURIComponent(vid)}` : null;
  } catch {
    return null;
  }
}

export interface DefaultSfxFolderSpec {
  id: string;
  category: OnlineSfxCategory;
  name: string;
  color: string;
}

export const DEFAULT_SFX_FOLDER_SPECS: DefaultSfxFolderSpec[] = [
  { id: 'sf_cat_impactos', category: 'Impactos', name: 'Impactos', color: '#EF4444' },
  { id: 'sf_cat_combate', category: 'Combate', name: 'Combate', color: '#F97316' },
  { id: 'sf_cat_magia', category: 'Magia', name: 'Magia', color: '#C084FC' },
  { id: 'sf_cat_natureza', category: 'Natureza', name: 'Natureza', color: '#0EA5E9' },
  { id: 'sf_cat_interface', category: 'Interface', name: 'Interface', color: '#34D399' },
  { id: 'sf_cat_atmosfera', category: 'Atmosfera', name: 'Atmosfera', color: '#38BDF8' },
  { id: 'sf_cat_scifi', category: 'Sci-Fi', name: 'Sci-Fi', color: '#22D3EE' },
];

export function createDefaultSfxFolders(createdAt = new Date().toISOString()): SfxFolder[] {
  return DEFAULT_SFX_FOLDER_SPECS.map((spec) => ({
    id: spec.id,
    name: spec.name,
    parentId: null,
    color: spec.color,
    createdAt,
  }));
}

function normalizeFolderKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Ensures all 7 canonical SFX category folders exist alongside any custom user folders.
 */
export function mergeDefaultSfxFolders(
  existingFolders?: SfxFolder[] | null,
  createdAt = new Date().toISOString()
): SfxFolder[] {
  const existing = Array.isArray(existingFolders) ? existingFolders : [];
  const defaults = createDefaultSfxFolders(createdAt);
  const byKey = new Map<string, SfxFolder>();

  const result: SfxFolder[] = [];
  for (const spec of defaults) {
    const match = existing.find(
      (f) => f.id === spec.id || normalizeFolderKey(f.name) === normalizeFolderKey(spec.name)
    );
    const chosen = match || spec;
    result.push(chosen);
    byKey.set(chosen.id, chosen);
    byKey.set(normalizeFolderKey(chosen.name), chosen);
  }

  for (const folder of existing) {
    if (byKey.has(folder.id) || byKey.has(normalizeFolderKey(folder.name))) continue;
    result.push(folder);
    byKey.set(folder.id, folder);
  }

  return result;
}

export function resolveSfxFolderIdForCategory(
  category: string | undefined,
  folders: SfxFolder[]
): string | null {
  if (folders.length === 0) return null;
  if (!category) return folders[0]?.id ?? null;

  const targetKey = normalizeFolderKey(category);
  const directSpec = DEFAULT_SFX_FOLDER_SPECS.find(
    (s) => normalizeFolderKey(s.category) === targetKey || normalizeFolderKey(s.name) === targetKey
  );
  if (directSpec) {
    const byId = folders.find((f) => f.id === directSpec.id);
    if (byId) return byId.id;
  }

  const byName = folders.find((f) => normalizeFolderKey(f.name) === targetKey);
  if (byName) return byName.id;

  const partial = folders.find((f) => {
    const fKey = normalizeFolderKey(f.name);
    return fKey.includes(targetKey) || targetKey.includes(fKey);
  });
  if (partial) return partial.id;

  return folders[0]?.id ?? null;
}

export interface CatalogSfxAssignedItem extends OnlineSfxCatalogItem {
  folderId: string;
}

/**
 * Returns every pre-existing online/procedural SFX catalog item pre-assigned to a matching folder.
 */
export function getCatalogSfxWithFolders(folders: SfxFolder[]): CatalogSfxAssignedItem[] {
  const resolvedFolders = mergeDefaultSfxFolders(folders);
  return SFX_ONLINE_CATALOG.map((item) => ({
    ...item,
    folderId:
      resolveSfxFolderIdForCategory(item.category, resolvedFolders) ??
      resolvedFolders[0]?.id ??
      'sf_cat_impactos',
  }));
}

/**
 * Ensures pre-existing saved SFX items without a valid folderId are automatically placed into a matching folder.
 */
export function assignMissingSfxItemFolders(
  items: SfxAudioItem[],
  folders: SfxFolder[]
): SfxAudioItem[] {
  const resolvedFolders = mergeDefaultSfxFolders(folders);
  const validFolderIds = new Set(resolvedFolders.map((f) => f.id));
  return items.map((item) => {
    if (item.folderId && validFolderIds.has(item.folderId)) return item;
    return {
      ...item,
      folderId: resolveSfxFolderIdForCategory(item.category, resolvedFolders),
    };
  });
}

export function normalizeMusicSubTool(tool: MusicSubTool): MusicSubTool {
  return tool === 'sfx_pasta' ? 'banco_sfx' : tool;
}

export type ProceduralSfxCategory =
  | 'efeitos'
  | 'interface'
  | 'combate'
  | 'ambiente'
  | 'magia';

export type ProceduralSfxWaveform = 'sine' | 'square' | 'sawtooth' | 'triangle';

export interface ProceduralSfxRecipe {
  name: string;
  category: ProceduralSfxCategory;
  iconId: SfxIconId;
  waveform: ProceduralSfxWaveform;
  startFreq: number;
  endFreq: number;
  duration: number;
  attack: number;
  decay: number;
  noiseMix: number;
  filterFreq: number;
  filterQ: number;
  modRate: number;
  modDepth: number;
  pitchSteps?: number[];
  gain: number;
}

const VALID_SFX_CATEGORIES: ReadonlySet<ProceduralSfxCategory> = new Set([
  'efeitos',
  'interface',
  'combate',
  'ambiente',
  'magia',
]);

const VALID_SFX_WAVEFORMS: ReadonlySet<ProceduralSfxWaveform> = new Set([
  'sine',
  'square',
  'sawtooth',
  'triangle',
]);

const VALID_SFX_ICON_IDS: ReadonlySet<SfxIconId> = new Set(
  SFX_ICON_OPTIONS.map((opt) => opt.id)
);

export const DEFAULT_PROCEDURAL_SFX_RECIPE: ProceduralSfxRecipe = {
  name: 'Moeda 8-bit',
  category: 'interface',
  iconId: 'spark',
  waveform: 'square',
  startFreq: 988,
  endFreq: 1319,
  duration: 0.28,
  attack: 0.005,
  decay: 0.26,
  noiseMix: 0,
  filterFreq: 6800,
  filterQ: 1.2,
  modRate: 0,
  modDepth: 0,
  pitchSteps: [1, 1.335],
  gain: 0.72,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function mapProceduralCategoryToFolderCategory(
  category: ProceduralSfxCategory
): OnlineSfxCategory {
  switch (category) {
    case 'interface':
      return 'Interface';
    case 'combate':
      return 'Combate';
    case 'ambiente':
      return 'Atmosfera';
    case 'magia':
      return 'Magia';
    case 'efeitos':
    default:
      return 'Impactos';
  }
}

/**
 * Sanitizes and clamps any raw AI/user JSON into a safe ProceduralSfxRecipe.
 */
export function sanitizeProceduralSfxRecipe(
  raw: unknown,
  fallbackName = 'SFX Procedural'
): ProceduralSfxRecipe {
  const obj =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  const rawName =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim().slice(0, 48)
      : fallbackName.trim().slice(0, 48) || DEFAULT_PROCEDURAL_SFX_RECIPE.name;

  const category: ProceduralSfxCategory =
    typeof obj.category === 'string' &&
    VALID_SFX_CATEGORIES.has(obj.category as ProceduralSfxCategory)
      ? (obj.category as ProceduralSfxCategory)
      : 'efeitos';

  const iconId: SfxIconId =
    typeof obj.iconId === 'string' &&
    VALID_SFX_ICON_IDS.has(obj.iconId as SfxIconId)
      ? (obj.iconId as SfxIconId)
      : 'spark';

  const waveform: ProceduralSfxWaveform =
    typeof obj.waveform === 'string' &&
    VALID_SFX_WAVEFORMS.has(obj.waveform as ProceduralSfxWaveform)
      ? (obj.waveform as ProceduralSfxWaveform)
      : 'triangle';

  const duration = Number(clampNumber(obj.duration, 0.05, 3.0, 0.5).toFixed(2));
  const attack = Number(
    clampNumber(obj.attack, 0.001, Math.min(1.5, duration * 0.8), 0.01).toFixed(3)
  );
  const decay = Number(clampNumber(obj.decay, 0.02, 3.0, Math.max(0.05, duration - attack)).toFixed(3));

  let pitchSteps: number[] | undefined;
  if (Array.isArray(obj.pitchSteps) && obj.pitchSteps.length > 0) {
    const cleaned = obj.pitchSteps
      .slice(0, 16)
      .map((v) => Number(clampNumber(v, 0.25, 4.0, 1).toFixed(3)))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (cleaned.length > 0) {
      pitchSteps = cleaned;
    }
  }

  return {
    name: rawName,
    category,
    iconId,
    waveform,
    startFreq: Math.round(clampNumber(obj.startFreq, 25, 8000, 440)),
    endFreq: Math.round(clampNumber(obj.endFreq, 25, 8000, 220)),
    duration,
    attack,
    decay,
    noiseMix: Number(clampNumber(obj.noiseMix, 0, 1, 0.1).toFixed(2)),
    filterFreq: Math.round(clampNumber(obj.filterFreq, 80, 16000, 4200)),
    filterQ: Number(clampNumber(obj.filterQ, 0.1, 20, 1.2).toFixed(2)),
    modRate: Number(clampNumber(obj.modRate, 0, 80, 0).toFixed(1)),
    modDepth: Math.round(clampNumber(obj.modDepth, 0, 1200, 0)),
    ...(pitchSteps ? { pitchSteps } : {}),
    gain: Number(clampNumber(obj.gain, 0.1, 1.0, 0.75).toFixed(2)),
  };
}

function buildDeterministicNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(512, Math.ceil(durationSec * sampleRate));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);
  let seed = 2463534242;
  for (let i = 0; i < length; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    channel[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

function scheduleRecipeOnContext(
  ctx: BaseAudioContext,
  destination: AudioNode,
  rawRecipe: ProceduralSfxRecipe,
  startTime: number
): { stop: () => void; endTime: number } {
  const recipe = sanitizeProceduralSfxRecipe(rawRecipe, rawRecipe.name);
  const dur = recipe.duration;
  const endTime = startTime + dur;
  const safeAttack = Math.min(recipe.attack, dur * 0.8);
  const decayEnd = Math.min(endTime, startTime + safeAttack + Math.max(0.02, recipe.decay));

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(recipe.filterFreq, startTime);
  filter.Q.setValueAtTime(recipe.filterQ, startTime);

  const envGain = ctx.createGain();
  envGain.gain.setValueAtTime(0.0001, startTime);
  envGain.gain.linearRampToValueAtTime(recipe.gain, startTime + safeAttack);
  envGain.gain.exponentialRampToValueAtTime(0.0008, Math.max(startTime + safeAttack + 0.01, decayEnd));
  envGain.gain.linearRampToValueAtTime(0.0001, endTime);

  filter.connect(envGain);
  envGain.connect(destination);

  const osc = ctx.createOscillator();
  osc.type = recipe.waveform;

  const steps = recipe.pitchSteps;
  if (steps && steps.length > 1) {
    const stepDur = dur / steps.length;
    for (let i = 0; i < steps.length; i++) {
      const freq = Math.max(25, Math.min(12000, recipe.startFreq * steps[i]));
      osc.frequency.setValueAtTime(freq, startTime + i * stepDur);
    }
  } else {
    const safeStart = Math.max(25, recipe.startFreq);
    const safeEnd = Math.max(25, recipe.endFreq);
    osc.frequency.setValueAtTime(safeStart, startTime);
    if (Math.abs(safeEnd - safeStart) > 0.5) {
      osc.frequency.exponentialRampToValueAtTime(safeEnd, endTime);
    }
  }

  let lfo: OscillatorNode | null = null;
  let lfoGain: GainNode | null = null;
  if (recipe.modRate > 0.05 && recipe.modDepth > 0.5) {
    lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(recipe.modRate, startTime);
    lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(recipe.modDepth, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start(startTime);
    lfo.stop(endTime + 0.02);
  }

  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(Math.max(0.05, 1 - recipe.noiseMix * 0.65), startTime);
  osc.connect(oscGain);
  oscGain.connect(filter);
  osc.start(startTime);
  osc.stop(endTime + 0.02);

  let noiseSrc: AudioBufferSourceNode | null = null;
  let noiseGain: GainNode | null = null;
  if (recipe.noiseMix > 0.005) {
    noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = buildDeterministicNoiseBuffer(ctx, dur + 0.05);
    noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(recipe.noiseMix * 0.85, startTime);
    noiseSrc.connect(noiseGain);
    noiseGain.connect(filter);
    noiseSrc.start(startTime);
    noiseSrc.stop(endTime + 0.02);
  }

  const stop = () => {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // ignore
    }
    if (lfo) {
      try {
        lfo.stop();
        lfo.disconnect();
      } catch {
        // ignore
      }
    }
    if (noiseSrc) {
      try {
        noiseSrc.stop();
        noiseSrc.disconnect();
      } catch {
        // ignore
      }
    }
    try {
      oscGain.disconnect();
      lfoGain?.disconnect();
      noiseGain?.disconnect();
      filter.disconnect();
      envGain.disconnect();
    } catch {
      // ignore
    }
  };

  return { stop, endTime };
}

/**
 * Immediate Web Audio API preview for a ProceduralSfxRecipe.
 */
export function playCustomProceduralSfxLive(
  recipe: ProceduralSfxRecipe,
  ctx: AudioContext,
  destination?: AudioNode,
  onEnded?: () => void
): { stop: () => void } {
  const safeRecipe = sanitizeProceduralSfxRecipe(recipe, recipe.name);
  const now = ctx.currentTime + 0.005;
  const scheduled = scheduleRecipeOnContext(ctx, destination ?? ctx.destination, safeRecipe, now);

  let finished = false;
  const timer = window.setTimeout(() => {
    if (!finished) {
      finished = true;
      scheduled.stop();
      onEnded?.();
    }
  }, Math.ceil((safeRecipe.duration + 0.08) * 1000));

  return {
    stop: () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      scheduled.stop();
    },
  };
}

function renderCustomProceduralSfxPcmFallback(
  recipe: ProceduralSfxRecipe,
  sampleRate = 22050
): { blob: Blob; duration: number } {
  const len = Math.max(1024, Math.round(recipe.duration * sampleRate));
  const data = new Float32Array(len);
  let phase = 0;
  let noiseSeed = 2463534242;
  let lp = 0;
  const lpAlpha = Math.max(0.02, Math.min(0.98, recipe.filterFreq / (sampleRate * 0.5)));

  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const p = i / len;
    let freq = recipe.startFreq + (recipe.endFreq - recipe.startFreq) * p;
    if (recipe.pitchSteps && recipe.pitchSteps.length > 1) {
      const idx = Math.min(
        recipe.pitchSteps.length - 1,
        Math.floor(p * recipe.pitchSteps.length)
      );
      freq = recipe.startFreq * recipe.pitchSteps[idx];
    }
    if (recipe.modRate > 0 && recipe.modDepth > 0) {
      freq += Math.sin(2 * Math.PI * recipe.modRate * t) * recipe.modDepth;
    }
    freq = Math.max(20, Math.min(sampleRate * 0.45, freq));
    phase += (2 * Math.PI * freq) / sampleRate;

    let oscVal = Math.sin(phase);
    if (recipe.waveform === 'square') {
      oscVal = Math.sin(phase) >= 0 ? 1 : -1;
    } else if (recipe.waveform === 'sawtooth') {
      oscVal = ((phase / Math.PI) % 2) - 1;
    } else if (recipe.waveform === 'triangle') {
      oscVal = (2 / Math.PI) * Math.asin(Math.sin(phase));
    }

    noiseSeed ^= noiseSeed << 13;
    noiseSeed ^= noiseSeed >>> 17;
    noiseSeed ^= noiseSeed << 5;
    const white = ((noiseSeed >>> 0) / 0xffffffff) * 2 - 1;

    const mixed = oscVal * (1 - recipe.noiseMix * 0.65) + white * recipe.noiseMix * 0.85;
    lp = lp + lpAlpha * (mixed - lp);

    const attackEnv = recipe.attack > 0 ? Math.min(1, t / recipe.attack) : 1;
    const decayT = Math.max(0, t - recipe.attack);
    const decayEnv = Math.exp((-decayT / Math.max(0.02, recipe.decay)) * 4.5);
    const tailFade = p > 0.94 ? (1 - p) / 0.06 : 1;
    const sample = lp * recipe.gain * attackEnv * decayEnv * tailFade;
    data[i] = Math.max(-0.98, Math.min(0.98, sample));
  }

  const wavBuffer = encodePcmToWav([data], sampleRate);
  return {
    blob: new Blob([wavBuffer], { type: 'audio/wav' }),
    duration: Number((len / sampleRate).toFixed(2)),
  };
}

/**
 * Renders a customizable ProceduralSfxRecipe to a real WAV Blob using OfflineAudioContext
 * (with deterministic PCM fallback in non-WebAudio environments).
 */
export async function renderCustomProceduralSfxWav(
  rawRecipe: ProceduralSfxRecipe,
  sampleRate = 44100
): Promise<{ blob: Blob; duration: number }> {
  const recipe = sanitizeProceduralSfxRecipe(rawRecipe, rawRecipe.name);

  if (typeof OfflineAudioContext === 'undefined') {
    return renderCustomProceduralSfxPcmFallback(recipe, Math.min(sampleRate, 22050));
  }

  try {
    const length = Math.max(1024, Math.ceil((recipe.duration + 0.02) * sampleRate));
    const offlineCtx = new OfflineAudioContext(1, length, sampleRate);
    scheduleRecipeOnContext(offlineCtx, offlineCtx.destination, recipe, 0);
    const rendered = await offlineCtx.startRendering();
    const channelData = rendered.getChannelData(0);
    const safeOut = new Float32Array(channelData.length);
    for (let i = 0; i < channelData.length; i++) {
      safeOut[i] = Math.max(-0.98, Math.min(0.98, channelData[i]));
    }
    const wavBuffer = encodePcmToWav([safeOut], sampleRate);
    return {
      blob: new Blob([wavBuffer], { type: 'audio/wav' }),
      duration: Number(recipe.duration.toFixed(2)),
    };
  } catch {
    return renderCustomProceduralSfxPcmFallback(recipe, Math.min(sampleRate, 22050));
  }
}

