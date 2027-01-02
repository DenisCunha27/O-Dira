import type { FnafAnimatronicId } from './fnafTypes';

export type FnafAmbienceMode = 'off' | 'forest' | 'exploration' | 'shift' | 'blackout';
export type FnafTerminalSfxKind = 'key' | 'done' | 'reboot' | 'fault' | 'radio';

export interface FnafAudioConfig {
  muted: boolean;
  volume: number;
  gentleMode: boolean;
}

// Melodias de domínio público (relógio de avô e marcha de toureiro), esboço em Hz.
const MUSIC_BOX_HZ: ReadonlyArray<number> = [
  392.0, 523.25, 440.0, 349.23, 392.0, 261.63, 261.63, 293.66,
  329.63, 349.23, 392.0, 440.0, 392.0, 329.63, 293.66, 261.63,
];
const TOREADOR_HZ: ReadonlyArray<number> = [
  392.0, 392.0, 440.0, 392.0, 329.63, 392.0, 523.25, 493.88,
  440.0, 392.0, 329.63, 293.66, 261.63, 329.63, 392.0, 329.63,
];

class FnafAudioController {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private volume = 0.7;
  private gentle = false;
  private ambienceNodes: Array<OscillatorNode | AudioBufferSourceNode> = [];
  private ambienceGain: GainNode | null = null;
  private ambienceTimer: number | null = null;
  private fanNodes: Array<OscillatorNode | AudioBufferSourceNode> = [];
  private fanGain: GainNode | null = null;
  private timers = new Set<number>();
  private active = new Set<OscillatorNode | AudioBufferSourceNode>();
  private noiseBuf: AudioBuffer | null = null;

  configure(cfg: FnafAudioConfig): void {
    this.muted = cfg.muted;
    this.volume = Math.max(0, Math.min(1, cfg.volume));
    this.gentle = cfg.gentleMode;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  private noise(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuf) {
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.noiseBuf;
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    delay = 0,
    pan = 0
  ): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(this.master);
    } else {
      g.connect(this.master);
    }
    this.active.add(osc);
    osc.onended = () => this.active.delete(osc);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private burst(dur: number, peak: number, cutoff: number, delay = 0, type: BiquadFilterType = 'lowpass'): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    this.active.add(src);
    src.onended = () => this.active.delete(src);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  private later(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  private stopList(list: Array<OscillatorNode | AudioBufferSourceNode>): void {
    for (const n of list) {
      try {
        n.stop();
      } catch {
        /* já parado */
      }
    }
    list.length = 0;
  }

  setAmbienceMode(mode: FnafAmbienceMode): void {
    this.stopList(this.ambienceNodes);
    if (this.ambienceTimer !== null) {
      window.clearInterval(this.ambienceTimer);
      this.ambienceTimer = null;
    }
    this.ambienceGain = null;
    if (mode === 'off') return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;

    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(mode === 'blackout' ? 0.02 : 0.05, ctx.currentTime, 0.4);
    g.connect(this.master);
    this.ambienceGain = g;

    const drone = ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = mode === 'shift' ? 55 : mode === 'blackout' ? 38 : 48;
    drone.connect(g);
    drone.start();
    this.ambienceNodes.push(drone);

    const wind = ctx.createBufferSource();
    wind.buffer = this.noise(ctx);
    wind.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = mode === 'forest' ? 600 : 260;
    const wg = ctx.createGain();
    wg.gain.value = mode === 'forest' ? 0.5 : 0.25;
    wind.connect(f);
    f.connect(wg);
    wg.connect(g);
    wind.start();
    this.ambienceNodes.push(wind);

    if (mode === 'forest') {
      this.ambienceTimer = window.setInterval(() => {
        this.tone(1800 + Math.random() * 900, 1400, 0.09, 'sine', 0.02);
      }, 2600);
    } else if (mode === 'shift') {
      this.ambienceTimer = window.setInterval(() => {
        if (Math.random() < 0.4) this.tone(90 + Math.random() * 40, 60, 0.4, 'triangle', 0.03);
      }, 3500);
    }
  }

  setFanActive(active: boolean, silentLevel = 0): void {
    this.stopList(this.fanNodes);
    this.fanGain = null;
    if (!active) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const g = ctx.createGain();
    g.gain.value = 0.05 * (1 - Math.max(0, Math.min(3, silentLevel)) * 0.25);
    g.connect(this.master);
    this.fanGain = g;
    const src = ctx.createBufferSource();
    src.buffer = this.noise(ctx);
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 340;
    src.connect(f);
    f.connect(g);
    src.start();
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 62;
    const hg = ctx.createGain();
    hg.gain.value = 0.2;
    hum.connect(hg);
    hg.connect(g);
    hum.start();
    this.fanNodes.push(src, hum);
  }

  playDoorSlam(closed: boolean): void {
    if (closed) {
      this.tone(120, 40, 0.25, 'square', 0.16);
      this.burst(0.2, 0.3, 900);
      this.tone(70, 50, 0.3, 'triangle', 0.12, 0.08);
    } else {
      this.tone(60, 110, 0.3, 'sawtooth', 0.06);
      this.burst(0.25, 0.12, 500);
    }
  }

  playLightBuzz(dangerReveal: boolean): void {
    this.tone(120, 120, 0.35, 'sawtooth', 0.05);
    this.tone(240, 240, 0.35, 'square', 0.02);
    if (dangerReveal) {
      this.tone(880, 440, 0.4, 'sawtooth', this.gentle ? 0.03 : 0.07, 0.05);
    }
  }

  playFootsteps(pan = 0): void {
    for (let i = 0; i < 4; i += 1) {
      this.tone(90 - i * 6, 45, 0.12, 'triangle', 0.12, i * 0.28, pan);
      this.burst(0.06, 0.08, 400, i * 0.28);
    }
  }

  playKitchenPans(): void {
    const notes = [620, 880, 540, 740, 980];
    notes.forEach((n, i) => {
      this.tone(n, n * 0.9, 0.18, 'square', 0.04, i * 0.13 + Math.random() * 0.04);
      this.burst(0.05, 0.05, 3000, i * 0.13, 'highpass');
    });
  }

  playFoxyRunAndBang(blockedByDoor: boolean): void {
    for (let i = 0; i < 8; i += 1) {
      this.tone(110, 60, 0.1, 'triangle', 0.1, i * 0.1 + i * i * 0.004);
    }
    this.later(900, () => {
      if (blockedByDoor) {
        this.burst(0.35, 0.4, 700);
        this.tone(90, 35, 0.4, 'square', 0.2);
      } else {
        this.burst(0.15, 0.15, 1200);
      }
    });
  }

  playMusicBoxStep(stepIdx: number): void {
    const f = MUSIC_BOX_HZ[((stepIdx % MUSIC_BOX_HZ.length) + MUSIC_BOX_HZ.length) % MUSIC_BOX_HZ.length];
    this.tone(f, f, 0.5, 'sine', 0.06);
    this.tone(f * 2, f * 2, 0.3, 'sine', 0.025);
  }

  playWindClick(): void {
    this.burst(0.03, 0.12, 2500, 0, 'highpass');
    this.tone(1400, 900, 0.04, 'square', 0.03);
  }

  playToreadorStep(stepIdx: number): void {
    const f = TOREADOR_HZ[((stepIdx % TOREADOR_HZ.length) + TOREADOR_HZ.length) % TOREADOR_HZ.length];
    this.tone(f, f, 0.22, 'square', 0.06);
    this.tone(f / 2, f / 2, 0.22, 'triangle', 0.04);
  }

  playCameraBlip(staticBurst = false): void {
    this.tone(1200, 800, 0.05, 'square', 0.03);
    if (staticBurst) this.burst(0.15, 0.12, 4000, 0, 'highpass');
  }

  playAudioLure(): void {
    for (let i = 0; i < 3; i += 1) {
      this.tone(660, 990, 0.18, 'triangle', 0.08, i * 0.24);
    }
  }

  playTerminalSfx(kind: FnafTerminalSfxKind): void {
    switch (kind) {
      case 'key':
        this.tone(900, 700, 0.04, 'square', 0.03);
        break;
      case 'done':
        this.tone(660, 660, 0.08, 'square', 0.05);
        this.tone(990, 990, 0.14, 'square', 0.05, 0.09);
        break;
      case 'reboot':
        [300, 400, 500, 650].forEach((f, i) => this.tone(f, f * 1.1, 0.1, 'square', 0.04, i * 0.12));
        break;
      case 'fault':
        this.tone(220, 110, 0.3, 'sawtooth', 0.07);
        this.tone(200, 100, 0.3, 'square', 0.04, 0.2);
        break;
      case 'radio':
        this.burst(0.18, 0.1, 2000, 0, 'bandpass');
        this.tone(1000, 1000, 0.06, 'sine', 0.04, 0.2);
        break;
    }
  }

  playGoldenHallucination(): void {
    const peak = this.gentle ? 0.03 : 0.07;
    this.tone(1320, 1250, 1.2, 'sine', peak);
    this.tone(1334, 1260, 1.2, 'sine', peak);
    this.burst(0.8, this.gentle ? 0.05 : 0.15, 1500, 0.1, 'bandpass');
  }

  playSixAmBells(): void {
    const bell = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < 6; i += 1) {
      const f = bell[i % bell.length];
      this.tone(f, f, 1.2, 'sine', 0.07, i * 0.5);
      this.tone(f * 2.01, f * 2.01, 0.8, 'sine', 0.025, i * 0.5);
    }
  }

  playPosterHonk(): void {
    // Clássico *HONK!* de brinquedo ao clicar no nariz do Freddy no pôster CELEBRATE!
    this.tone(580, 620, 0.09, 'triangle', 0.1);
    this.tone(1160, 1210, 0.08, 'sawtooth', 0.045);
    this.tone(560, 490, 0.11, 'triangle', 0.09, 0.07);
  }

  playVentThud(pan = 0): void {
    // Pancada metálica oca nos dutos de ventilação (Springtrap rastejando)
    this.tone(145, 58, 0.18, 'triangle', 0.13, 0, pan);
    this.burst(0.09, 0.11, 850, 0, 'bandpass');
    this.tone(132, 52, 0.16, 'triangle', 0.1, 0.22, pan);
  }

  playJumpscare(id: FnafAnimatronicId): void {
    const k = this.gentle ? 0.4 : 1;
    const base: Record<FnafAnimatronicId, number> = {
      freddy: 220,
      bonnie: 330,
      chica: 400,
      foxy: 260,
      puppet: 520,
      golden_freddy: 180,
      springtrap: 150,
    };
    const f = base[id];
    this.burst(0.9, 0.35 * k, 3000);
    this.tone(f * 3, f * 0.5, 0.9, 'sawtooth', 0.18 * k);
    this.tone(f * 3.03, f * 0.48, 0.9, 'square', 0.1 * k);
    this.tone(f * 0.4, 30, 0.8, 'square', 0.14 * k);
  }

  stopAll(): void {
    this.stopList(this.ambienceNodes);
    this.stopList(this.fanNodes);
    if (this.ambienceTimer !== null) {
      window.clearInterval(this.ambienceTimer);
      this.ambienceTimer = null;
    }
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
    for (const n of Array.from(this.active)) {
      try {
        n.stop();
      } catch {
        /* já parado */
      }
    }
    this.active.clear();
    this.ambienceGain = null;
    this.fanGain = null;
  }
}

export const fnafAudio = new FnafAudioController();
export { FnafAudioController };

export const configureFnafAudio = (cfg: FnafAudioConfig): void => fnafAudio.configure(cfg);
export const setFnafAmbienceMode = (m: FnafAmbienceMode): void => fnafAudio.setAmbienceMode(m);
export const stopAllFnafAudio = (): void => fnafAudio.stopAll();
