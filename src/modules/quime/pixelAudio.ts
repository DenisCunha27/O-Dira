/**
 * Sintetizador 8-bit Pixel/Arcade leve via Web Audio API (zero dependências externas).
 * Provê SFX unificados para os minigames, interações diegéticas do mundo e loop ambiente da Jukebox.
 */

let sharedCtx: AudioContext | null = null;
let sfxMuted = false;
let jukeboxTimer: number | null = null;
let jukeboxActive = false;
let jukeboxStep = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => undefined);
  }
  return sharedCtx;
}

export function isQuimeAudioMuted(): boolean {
  return sfxMuted;
}

export function setQuimeAudioMuted(muted: boolean): void {
  sfxMuted = muted;
  if (muted && jukeboxActive) {
    stopQuimeJukebox();
  }
}

export function toggleQuimeAudioMuted(): boolean {
  setQuimeAudioMuted(!sfxMuted);
  return sfxMuted;
}

export type PixelSfxKind =
  | 'click'
  | 'move'
  | 'pickup'
  | 'combo'
  | 'hit'
  | 'boom'
  | 'win'
  | 'flag'
  | 'flip'
  | 'jump'
  | 'sleep';

export function playPixelSfx(kind: PixelSfxKind): void {
  if (sfxMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const tone = (
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'square',
    gainPeak = 0.06,
    delay = 0
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + delay);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + delay + duration);
    }
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.linearRampToValueAtTime(gainPeak, now + delay + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.01);
  };

  switch (kind) {
    case 'click':
      tone(520, 620, 0.045, 'square', 0.04);
      break;
    case 'move':
      tone(340, 410, 0.05, 'triangle', 0.05);
      break;
    case 'flip':
      tone(440, 660, 0.06, 'triangle', 0.05);
      break;
    case 'flag':
      tone(587, 784, 0.07, 'square', 0.045);
      break;
    case 'jump':
      tone(280, 580, 0.11, 'square', 0.05);
      break;
    case 'pickup':
      tone(587, 880, 0.07, 'square', 0.05);
      tone(880, 1175, 0.09, 'square', 0.05, 0.06);
      break;
    case 'combo':
      tone(523, 659, 0.06, 'square', 0.05);
      tone(659, 784, 0.06, 'square', 0.05, 0.055);
      tone(784, 1046, 0.1, 'square', 0.055, 0.11);
      break;
    case 'hit':
      tone(190, 75, 0.14, 'sawtooth', 0.07);
      break;
    case 'boom':
      tone(140, 42, 0.24, 'sawtooth', 0.08);
      tone(95, 36, 0.28, 'square', 0.05, 0.03);
      break;
    case 'win':
      tone(523.25, 523.25, 0.08, 'square', 0.055, 0);
      tone(659.25, 659.25, 0.08, 'square', 0.055, 0.09);
      tone(783.99, 783.99, 0.08, 'square', 0.055, 0.18);
      tone(1046.5, 1046.5, 0.22, 'square', 0.06, 0.27);
      break;
    case 'sleep':
      tone(440, 330, 0.18, 'triangle', 0.05, 0);
      tone(330, 261.6, 0.26, 'triangle', 0.045, 0.18);
      break;
  }
}

// Melodia cozy pentatônica em loop leve para a Jukebox diegética da vila/casas
const COZY_MELODY_HZ: ReadonlyArray<number> = [
  261.63, 329.63, 392.0, 523.25, 440.0, 392.0, 329.63, 293.66,
  349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 329.63,
];

export function isQuimeJukeboxPlaying(): boolean {
  return jukeboxActive;
}

export function stopQuimeJukebox(): void {
  jukeboxActive = false;
  if (jukeboxTimer !== null) {
    window.clearInterval(jukeboxTimer);
    jukeboxTimer = null;
  }
}

export function toggleQuimeJukebox(): boolean {
  if (jukeboxActive) {
    stopQuimeJukebox();
    return false;
  }
  if (sfxMuted) sfxMuted = false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  jukeboxActive = true;
  jukeboxStep = 0;

  const playNote = () => {
    if (!jukeboxActive || sfxMuted) return;
    const c = getAudioContext();
    if (!c) return;
    const freq = COZY_MELODY_HZ[jukeboxStep % COZY_MELODY_HZ.length];
    jukeboxStep += 1;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  };

  playNote();
  jukeboxTimer = window.setInterval(playNote, 380);
  return true;
}
