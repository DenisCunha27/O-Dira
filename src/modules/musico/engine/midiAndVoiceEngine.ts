/**
 * Web MIDI API hardware controller bridge, FM/Wavetable procedural synthesizer,
 * and Real-Time Voice FX Processor (Formant Shift, Ring Modulator, Cavernous Echo).
 */
import { MusicAudioHub } from './audioHub';

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export interface MidiNoteEvent {
  type: 'noteon' | 'noteoff';
  note: number;
  velocity: number; // 0..1
  channel: number;
  timestamp: number;
}

export interface FmSynthParams {
  fmRatio: number; // e.g. 2.0
  fmDepth: number; // Hz modulation depth, e.g. 140
  wavetableHarmonics: number; // 1..8
  attackSec: number;
  releaseSec: number;
}

export interface VoiceFxParams {
  enabled: boolean;
  formantFreqHz: number; // 400..2600 Hz
  ringModFreqHz: number; // 0..180 Hz (0 = off)
  ringModMix: number; // 0..1
  echoDelaySec: number; // 0.05..0.65 s
  echoFeedback: number; // 0..0.75
  outputGain: number; // 0..1.5
}

export function midiNoteToFreq(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/**
 * Plays a single FM / Wavetable note via Web Audio API with real MIDI velocity.
 */
export function playFmWavetableNote(
  ctx: AudioContext,
  midiNote: number,
  velocity: number,
  params: FmSynthParams,
  durationSec = 0.45
): void {
  const now = ctx.currentTime;
  const freq = midiNoteToFreq(midiNote);
  const vel = Math.max(0.05, Math.min(1, velocity));

  const carrier = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  const env = ctx.createGain();

  // Build custom PeriodicWave wavetable from harmonic count
  const hCount = Math.max(2, Math.min(12, Math.round(params.wavetableHarmonics) + 1));
  const real = new Float32Array(hCount);
  const imag = new Float32Array(hCount);
  for (let i = 1; i < hCount; i++) {
    imag[i] = 1 / Math.pow(i, 1.15);
  }
  const wave = ctx.createPeriodicWave(real, imag);
  carrier.setPeriodicWave(wave);
  carrier.frequency.setValueAtTime(freq, now);

  mod.type = 'sine';
  mod.frequency.setValueAtTime(freq * Math.max(0.25, params.fmRatio), now);
  modGain.gain.setValueAtTime(params.fmDepth * vel, now);

  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(0.22 * vel, now + Math.max(0.005, params.attackSec));
  env.gain.exponentialRampToValueAtTime(
    0.0001,
    now + Math.max(0.05, durationSec + params.releaseSec)
  );

  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(env);
  env.connect(MusicAudioHub.getMasterInput());

  mod.start(now);
  carrier.start(now);
  const stopAt = now + durationSec + params.releaseSec + 0.05;
  mod.stop(stopAt);
  carrier.stop(stopAt);
}

type WebMidiNavigator = Navigator & {
  requestMIDIAccess?: () => Promise<MIDIAccess>;
};

export async function connectWebMidi(
  onDevices: (devices: MidiDeviceInfo[]) => void,
  onNote: (ev: MidiNoteEvent) => void
): Promise<() => void> {
  const nav = navigator as WebMidiNavigator;
  if (typeof nav.requestMIDIAccess !== 'function') {
    onDevices([]);
    return () => undefined;
  }

  try {
    const access = await nav.requestMIDIAccess();

    const bindInputs = () => {
      const list: MidiDeviceInfo[] = [];
      access.inputs.forEach((input) => {
        list.push({
          id: input.id,
          name: input.name || 'Controlador MIDI',
          manufacturer: input.manufacturer || 'USB MIDI',
        });
        input.onmidimessage = (msg) => {
          const data = msg.data;
          if (!data || data.length < 3) return;
          const status = data[0] & 0xf0;
          const channel = data[0] & 0x0f;
          const note = data[1];
          const vel = data[2] / 127;
          if (status === 0x90 && data[2] > 0) {
            onNote({ type: 'noteon', note, velocity: vel, channel, timestamp: performance.now() });
          } else if (status === 0x80 || (status === 0x90 && data[2] === 0)) {
            onNote({ type: 'noteoff', note, velocity: 0, channel, timestamp: performance.now() });
          }
        };
      });
      onDevices(list);
    };

    bindInputs();
    access.onstatechange = bindInputs;

    return () => {
      access.onstatechange = null;
      access.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
    };
  } catch {
    onDevices([]);
    return () => undefined;
  }
}

/**
 * Real-Time Web Audio Voice FX Chain (Formant Filter + Ring Modulator + Cavernous Echo).
 */
export class LiveVoiceFxProcessor {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private formantFilter: BiquadFilterNode | null = null;
  private ringGain: GainNode | null = null;
  private ringOsc: OscillatorNode | null = null;
  private ringDepth: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private cavernLowpass: BiquadFilterNode | null = null;
  private echoFeedback: GainNode | null = null;
  private outGain: GainNode | null = null;
  private startToken = 0;
  private onStoppedCallback: (() => void) | null = null;

  public async start(params: VoiceFxParams, onStopped?: () => void): Promise<boolean> {
    if (this.ctx) {
      if (onStopped) this.onStoppedCallback = onStopped;
      this.update(params);
      return true;
    }
    if (!navigator.mediaDevices?.getUserMedia) return false;
    const token = ++this.startToken;
    this.onStoppedCallback = onStopped ?? null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Abort & immediately release mic if stopped/unmounted while awaiting permission
      if (token !== this.startToken) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      const ctx = MusicAudioHub.getContext();
      const source = ctx.createMediaStreamSource(stream);

      const formant = ctx.createBiquadFilter();
      formant.type = 'peaking';
      formant.Q.value = 3.2;
      formant.gain.value = 9;
      formant.frequency.value = params.formantFreqHz;

      const ringGain = ctx.createGain();
      ringGain.gain.value = 1;
      const ringOsc = ctx.createOscillator();
      ringOsc.type = 'sine';
      ringOsc.frequency.value = Math.max(1, params.ringModFreqHz);
      const ringDepth = ctx.createGain();
      ringDepth.gain.value = params.ringModFreqHz > 0 ? params.ringModMix : 0;
      ringOsc.connect(ringDepth);
      ringDepth.connect(ringGain.gain);
      ringOsc.start();

      const delay = ctx.createDelay(1.5);
      delay.delayTime.value = params.echoDelaySec;
      const feedback = ctx.createGain();
      feedback.gain.value = params.echoFeedback;
      const cavernLowpass = ctx.createBiquadFilter();
      cavernLowpass.type = 'lowpass';
      cavernLowpass.frequency.value = 1600;

      const outGain = ctx.createGain();
      outGain.gain.value = params.outputGain;

      source.connect(formant);
      formant.connect(ringGain);
      ringGain.connect(outGain);
      ringGain.connect(delay);
      delay.connect(cavernLowpass);
      cavernLowpass.connect(feedback);
      feedback.connect(delay);
      cavernLowpass.connect(outGain);
      outGain.connect(MusicAudioHub.getMasterInput());

      this.ctx = ctx;
      this.stream = stream;
      this.sourceNode = source;
      this.formantFilter = formant;
      this.ringGain = ringGain;
      this.ringOsc = ringOsc;
      this.ringDepth = ringDepth;
      this.echoDelay = delay;
      this.cavernLowpass = cavernLowpass;
      this.echoFeedback = feedback;
      this.outGain = outGain;
      MusicAudioHub.claimPlayback('voice', () => this.stop());
      return true;
    } catch {
      return false;
    }
  }

  public update(params: VoiceFxParams): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.formantFilter?.frequency.setTargetAtTime(params.formantFreqHz, now, 0.03);
    this.ringOsc?.frequency.setTargetAtTime(Math.max(1, params.ringModFreqHz), now, 0.03);
    this.ringDepth?.gain.setTargetAtTime(
      params.ringModFreqHz > 0 ? params.ringModMix : 0,
      now,
      0.03
    );
    this.echoDelay?.delayTime.setTargetAtTime(params.echoDelaySec, now, 0.04);
    this.echoFeedback?.gain.setTargetAtTime(params.echoFeedback, now, 0.04);
    this.outGain?.gain.setTargetAtTime(params.outputGain, now, 0.03);
  }

  public stop(): void {
    this.startToken += 1;
    const wasActive = Boolean(this.ctx || this.stream);
    try {
      this.ringOsc?.stop();
      this.ringOsc?.disconnect();
      this.ringDepth?.disconnect();
      this.ringGain?.disconnect();
      this.sourceNode?.disconnect();
      this.formantFilter?.disconnect();
      this.echoDelay?.disconnect();
      this.cavernLowpass?.disconnect();
      this.echoFeedback?.disconnect();
      this.outGain?.disconnect();
      this.stream?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    this.ctx = null;
    this.stream = null;
    this.sourceNode = null;
    this.formantFilter = null;
    this.ringGain = null;
    this.ringOsc = null;
    this.ringDepth = null;
    this.echoDelay = null;
    this.cavernLowpass = null;
    this.echoFeedback = null;
    this.outGain = null;
    const cb = this.onStoppedCallback;
    this.onStoppedCallback = null;
    if (wasActive && cb) {
      try {
        cb();
      } catch {
        // ignore callback errors
      }
    }
    if (MusicAudioHub.getActiveOwner() === 'voice') {
      MusicAudioHub.stopOwner('voice');
    }
  }
}
