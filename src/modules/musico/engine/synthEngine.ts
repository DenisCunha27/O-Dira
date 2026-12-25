// Native Polyphonic Web Audio Synthesizer & 16-bit WAV Offline Renderer
import { MusicAudioHub } from './audioHub';

export type SynthPresetId =
  | 'electric_piano'
  | 'ethereal_pad'
  | 'sub_bass'
  | 'saw_lead'
  | 'fm_bell'
  | 'fantasy_organ'
  | 'chiptune_8bit'
  | 'synth_strings';

export interface SynthParams {
  presetId: SynthPresetId;
  attack: number; // seconds 0.005..2
  decay: number; // seconds 0.01..2
  sustain: number; // 0..1
  release: number; // seconds 0.01..3
  filterType: 'lowpass' | 'highpass';
  filterFreq: number; // Hz 80..16000
  filterQ: number; // 0.5..18
  vibratoRate: number; // Hz 0..14
  vibratoDepth: number; // cents 0..100
  volume: number; // 0..1
}

export interface SynthPresetSpec {
  id: SynthPresetId;
  label: string;
  oscType: OscillatorType;
  subOscType?: OscillatorType;
  detuneCents?: number;
  fmRatio?: number;
  fmIndex?: number;
  defaults: Omit<SynthParams, 'presetId'>;
}

export const SYNTH_PRESETS: Record<SynthPresetId, SynthPresetSpec> = {
  electric_piano: {
    id: 'electric_piano',
    label: 'Piano Elétrico',
    oscType: 'triangle',
    subOscType: 'sine',
    detuneCents: 4,
    fmRatio: 2,
    fmIndex: 45,
    defaults: {
      attack: 0.01,
      decay: 0.45,
      sustain: 0.25,
      release: 0.55,
      filterType: 'lowpass',
      filterFreq: 3800,
      filterQ: 1.2,
      vibratoRate: 4.5,
      vibratoDepth: 6,
      volume: 0.78,
    },
  },
  ethereal_pad: {
    id: 'ethereal_pad',
    label: 'Pad Etéreo',
    oscType: 'sawtooth',
    subOscType: 'triangle',
    detuneCents: 14,
    defaults: {
      attack: 0.65,
      decay: 0.8,
      sustain: 0.75,
      release: 1.6,
      filterType: 'lowpass',
      filterFreq: 1650,
      filterQ: 2.2,
      vibratoRate: 3.2,
      vibratoDepth: 12,
      volume: 0.62,
    },
  },
  sub_bass: {
    id: 'sub_bass',
    label: 'Bass Sub',
    oscType: 'sine',
    subOscType: 'triangle',
    detuneCents: 2,
    defaults: {
      attack: 0.015,
      decay: 0.28,
      sustain: 0.72,
      release: 0.22,
      filterType: 'lowpass',
      filterFreq: 420,
      filterQ: 2.6,
      vibratoRate: 0,
      vibratoDepth: 0,
      volume: 0.88,
    },
  },
  saw_lead: {
    id: 'saw_lead',
    label: 'Lead Saw',
    oscType: 'sawtooth',
    subOscType: 'square',
    detuneCents: 9,
    defaults: {
      attack: 0.015,
      decay: 0.22,
      sustain: 0.65,
      release: 0.28,
      filterType: 'lowpass',
      filterFreq: 4600,
      filterQ: 4.5,
      vibratoRate: 5.8,
      vibratoDepth: 14,
      volume: 0.7,
    },
  },
  fm_bell: {
    id: 'fm_bell',
    label: 'Sino FM',
    oscType: 'sine',
    fmRatio: 3.5,
    fmIndex: 260,
    defaults: {
      attack: 0.005,
      decay: 0.9,
      sustain: 0.08,
      release: 1.25,
      filterType: 'highpass',
      filterFreq: 220,
      filterQ: 0.8,
      vibratoRate: 2.5,
      vibratoDepth: 4,
      volume: 0.72,
    },
  },
  fantasy_organ: {
    id: 'fantasy_organ',
    label: 'Órgão/Coral Fantasia',
    oscType: 'triangle',
    subOscType: 'sawtooth',
    detuneCents: 7,
    defaults: {
      attack: 0.14,
      decay: 0.35,
      sustain: 0.82,
      release: 0.75,
      filterType: 'lowpass',
      filterFreq: 2400,
      filterQ: 1.8,
      vibratoRate: 5.2,
      vibratoDepth: 10,
      volume: 0.68,
    },
  },
  chiptune_8bit: {
    id: 'chiptune_8bit',
    label: 'Chiptune 8-bit',
    oscType: 'square',
    detuneCents: 0,
    defaults: {
      attack: 0.005,
      decay: 0.12,
      sustain: 0.55,
      release: 0.08,
      filterType: 'lowpass',
      filterFreq: 7200,
      filterQ: 0.7,
      vibratoRate: 7.0,
      vibratoDepth: 16,
      volume: 0.58,
    },
  },
  synth_strings: {
    id: 'synth_strings',
    label: 'Cordas Sintéticas',
    oscType: 'sawtooth',
    subOscType: 'sawtooth',
    detuneCents: 16,
    defaults: {
      attack: 0.38,
      decay: 0.5,
      sustain: 0.8,
      release: 1.0,
      filterType: 'lowpass',
      filterFreq: 2800,
      filterQ: 1.4,
      vibratoRate: 4.8,
      vibratoDepth: 12,
      volume: 0.64,
    },
  },
};

export const SYNTH_PRESET_LIST: SynthPresetSpec[] = Object.values(SYNTH_PRESETS);

export function createDefaultSynthParams(presetId: SynthPresetId = 'electric_piano'): SynthParams {
  return {
    presetId,
    ...SYNTH_PRESETS[presetId].defaults,
  };
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const note = NOTE_NAMES[((midi % 12) + 12) % 12];
  return `${note}${octave}`;
}

export interface PianoRollNote {
  id: string;
  midi: number;
  startStep: number; // in 16th-note steps
  durationSteps: number;
  velocity: number; // 0.1..1
}

interface ActiveVoice {
  stop: (atTime?: number) => void;
}

export function scheduleVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  midi: number,
  velocity: number,
  params: SynthParams,
  startTime: number,
  durationSec?: number
): ActiveVoice {
  const spec = SYNTH_PRESETS[params.presetId] || SYNTH_PRESETS.electric_piano;
  const freq = midiToFreq(midi);

  const filter = ctx.createBiquadFilter();
  filter.type = params.filterType;
  filter.frequency.setValueAtTime(Math.max(60, Math.min(18000, params.filterFreq)), startTime);
  filter.Q.setValueAtTime(Math.max(0.1, Math.min(20, params.filterQ)), startTime);

  const envGain = ctx.createGain();
  const peak = Math.max(0.02, Math.min(1, velocity * params.volume * 0.45));
  const sustainLevel = Math.max(0.0001, peak * params.sustain);
  envGain.gain.setValueAtTime(0.0001, startTime);
  envGain.gain.linearRampToValueAtTime(peak, startTime + Math.max(0.004, params.attack));
  envGain.gain.exponentialRampToValueAtTime(
    sustainLevel,
    startTime + Math.max(0.004, params.attack) + Math.max(0.01, params.decay)
  );

  filter.connect(envGain);
  envGain.connect(destination);

  const osc1 = ctx.createOscillator();
  osc1.type = spec.oscType;
  osc1.frequency.setValueAtTime(freq, startTime);
  osc1.connect(filter);

  const extraNodes: OscillatorNode[] = [];

  if (spec.subOscType) {
    const osc2 = ctx.createOscillator();
    osc2.type = spec.subOscType;
    osc2.frequency.setValueAtTime(
      params.presetId === 'sub_bass' ? freq * 0.5 : freq,
      startTime
    );
    if (spec.detuneCents) {
      osc2.detune.setValueAtTime(spec.detuneCents, startTime);
    }
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.42, startTime);
    osc2.connect(subGain);
    subGain.connect(filter);
    extraNodes.push(osc2);
  }

  if (spec.fmRatio && spec.fmIndex) {
    const modOsc = ctx.createOscillator();
    modOsc.type = 'sine';
    modOsc.frequency.setValueAtTime(freq * spec.fmRatio, startTime);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(spec.fmIndex, startTime);
    modGain.gain.exponentialRampToValueAtTime(
      Math.max(1, spec.fmIndex * 0.15),
      startTime + Math.max(0.05, params.decay)
    );
    modOsc.connect(modGain);
    modGain.connect(osc1.frequency);
    extraNodes.push(modOsc);
  }

  if (params.vibratoRate > 0 && params.vibratoDepth > 0) {
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(params.vibratoRate, startTime);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(params.vibratoDepth, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.detune);
    extraNodes.push(lfo);
  }

  osc1.start(startTime);
  for (const node of extraNodes) {
    node.start(startTime);
  }

  let stopped = false;
  const attackEnd = startTime + Math.max(0.004, params.attack);
  const decayEnd = attackEnd + Math.max(0.01, params.decay);

  const estimateEnvelopeAt = (t: number): number => {
    if (t <= startTime) return 0.0001;
    if (t < attackEnd) {
      const ratio = (t - startTime) / Math.max(0.004, params.attack);
      return Math.max(0.0001, 0.0001 + (peak - 0.0001) * ratio);
    }
    if (t < decayEnd) {
      const ratio = (t - attackEnd) / Math.max(0.01, params.decay);
      return Math.max(0.0001, peak * Math.pow(sustainLevel / Math.max(0.0001, peak), ratio));
    }
    return sustainLevel;
  };

  const stop = (atTime?: number) => {
    if (stopped) return;
    stopped = true;
    const t = atTime ?? ctx.currentTime;
    const rel = Math.max(0.015, params.release);
    const releaseStartLevel = Math.max(0.0001, Math.min(peak, estimateEnvelopeAt(t)));
    try {
      envGain.gain.cancelScheduledValues(t);
      envGain.gain.setValueAtTime(releaseStartLevel, t);
      envGain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
      osc1.stop(t + rel + 0.03);
      for (const node of extraNodes) {
        node.stop(t + rel + 0.03);
      }
    } catch {
      // ignore already-stopped oscillators
    }
  };

  if (durationSec !== undefined) {
    stop(startTime + Math.max(0.03, durationSec));
  }

  return { stop };
}

export class PolySynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeVoices = new Map<number, ActiveVoice>();

  private ensureContext(): AudioContext {
    const sharedCtx = MusicAudioHub.getContext();
    if (!this.ctx || this.ctx !== sharedCtx || !this.masterGain) {
      this.ctx = sharedCtx;
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(MusicAudioHub.getMasterInput());
    }
    return this.ctx;
  }

  getContext(): AudioContext {
    return this.ensureContext();
  }

  noteOn(midi: number, velocity: number, params: SynthParams): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    this.noteOff(midi);
    const voice = scheduleVoice(ctx, this.masterGain, midi, velocity, params, ctx.currentTime);
    this.activeVoices.set(midi, voice);
  }

  noteOff(midi: number): void {
    const existing = this.activeVoices.get(midi);
    if (existing) {
      existing.stop();
      this.activeVoices.delete(midi);
    }
  }

  triggerNote(
    midi: number,
    velocity: number,
    durationSec: number,
    params: SynthParams,
    when?: number
  ): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const startTime = typeof when === 'number' && when >= ctx.currentTime ? when : ctx.currentTime;
    scheduleVoice(ctx, this.masterGain, midi, velocity, params, startTime, durationSec);
  }

  panic(): void {
    for (const voice of this.activeVoices.values()) {
      voice.stop();
    }
    this.activeVoices.clear();
  }

  dispose(): void {
    this.panic();
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // ignore
      }
      this.masterGain = null;
    }
    this.ctx = null;
  }
}

/**
 * Encodes a Web Audio AudioBuffer into a 16-bit PCM .WAV Blob.
 */
export function encodeWav16Bit(audioBuffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c += 1) {
    channels.push(audioBuffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Renders a list of Piano-Roll notes offline into a downloadable 16-bit .WAV Blob.
 */
export async function renderNotesToWav(
  notes: PianoRollNote[],
  params: SynthParams,
  bpm: number,
  totalSteps = 32,
  sampleRate = 44100
): Promise<{ blob: Blob; duration: number }> {
  const stepSec = 60 / Math.max(40, Math.min(240, bpm)) / 4;
  const maxNoteEndStep = notes.reduce(
    (max, n) => Math.max(max, n.startStep + n.durationSteps),
    totalSteps
  );
  const duration = Math.max(1, maxNoteEndStep * stepSec + params.release + 0.35);
  const totalFrames = Math.ceil(duration * sampleRate);

  const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);
  const masterGain = offlineCtx.createGain();
  masterGain.gain.value = 0.85;
  masterGain.connect(offlineCtx.destination);

  for (const note of notes) {
    const startTime = Math.max(0, note.startStep * stepSec);
    const noteDur = Math.max(0.04, note.durationSteps * stepSec);
    scheduleVoice(offlineCtx, masterGain, note.midi, note.velocity, params, startTime, noteDur);
  }

  const rendered = await offlineCtx.startRendering();
  return { blob: encodeWav16Bit(rendered), duration };
}
