import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useCustomization } from '../../../../../core/contexts/CustomizationProvider';
import { Copy, Download, HelpCircle, Play, Plus, Sparkles, Square, Trash2, Upload, Volume2, VolumeX } from 'lucide-react';
import { AccessibleTooltip } from '../../../../../shared/ui';
import type { MusicSequencerState, SfxAudioItem } from '../../../../../core/types/vault';
import { getBlob, saveBlob, triggerBlobDownload } from '../../../../../core/store/blobDb';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { encodeWav16Bit } from '../../../engine/synthEngine';
import { MusicAudioHub } from '../../../engine/audioHub';
import { RHYTHM_GROOVE_PRESETS, type RhythmGroovePreset } from '../../../musicPresets';

type PatternSlot = 'A' | 'B' | 'C' | 'D';
type DrumKitId = 'lofi_trap' | 'rock_metal' | 'synthwave' | 'chiptune_8bit' | 'epic_taiko';

interface DrumPieceConfig {
  id: string;
  label: string;
  pitchSemitones: number; // -12..+12
  volume: number; // 0..1
  muted: boolean;
  customSampleName?: string;
  customSampleBlobId?: string;
}

// 0 = off, 1 = normal, 2 = accented
type StepState = 0 | 1 | 2;

const DRUM_KITS: Array<{ id: DrumKitId; label: string }> = [
  { id: 'lofi_trap', label: 'Lo-Fi / Trap' },
  { id: 'rock_metal', label: 'Rock / Metal' },
  { id: 'synthwave', label: 'Synthwave' },
  { id: 'chiptune_8bit', label: 'Chiptune 8-bit' },
  { id: 'epic_taiko', label: 'Percussão Épica / Taiko' },
];

const INITIAL_PIECES: DrumPieceConfig[] = [
  { id: 'kick', label: 'Bumbo', pitchSemitones: 0, volume: 0.92, muted: false },
  { id: 'snare', label: 'Caixa', pitchSemitones: 0, volume: 0.84, muted: false },
  { id: 'chh', label: 'Chimbal Fech.', pitchSemitones: 0, volume: 0.68, muted: false },
  { id: 'ohh', label: 'Chimbal Aber.', pitchSemitones: 0, volume: 0.62, muted: false },
  { id: 'clap', label: 'Palmas / Rim', pitchSemitones: 0, volume: 0.74, muted: false },
  { id: 'tom', label: 'Tom / Taiko', pitchSemitones: 0, volume: 0.78, muted: false },
];

function createEmptyGrid(): StepState[][] {
  return INITIAL_PIECES.map(() => Array<StepState>(16).fill(0));
}

function createStarterPatternA(): StepState[][] {
  const g = createEmptyGrid();
  g[0] = [2, 0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 0, 1, 0];
  g[1] = [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1];
  g[2] = [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1];
  g[4] = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
  return g;
}

function triggerSynthDrum(
  ctx: BaseAudioContext,
  destination: AudioNode,
  pieceId: string,
  kit: DrumKitId,
  pitchSemitones: number,
  gainLevel: number,
  time: number,
  customBuffer?: AudioBuffer
) {
  const pitchMult = Math.pow(2, pitchSemitones / 12);
  if (customBuffer) {
    const src = ctx.createBufferSource();
    src.buffer = customBuffer;
    src.playbackRate.setValueAtTime(pitchMult, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainLevel, time);
    src.connect(g);
    g.connect(destination);
    src.start(time);
    return;
  }

  const out = ctx.createGain();
  out.gain.setValueAtTime(Math.max(0.01, gainLevel), time);
  out.connect(destination);

  if (pieceId === 'kick' || pieceId === 'tom') {
    const osc = ctx.createOscillator();
    osc.type = kit === 'chiptune_8bit' ? 'square' : kit === 'rock_metal' ? 'triangle' : 'sine';
    const baseFreq =
      pieceId === 'tom'
        ? kit === 'epic_taiko'
          ? 95
          : 150
        : kit === 'lofi_trap'
          ? 125
          : kit === 'epic_taiko'
            ? 85
            : 145;
    const endFreq = pieceId === 'tom' ? 52 : kit === 'lofi_trap' ? 36 : 44;
    const dur = kit === 'epic_taiko' ? 0.45 : kit === 'lofi_trap' ? 0.34 : 0.22;

    osc.frequency.setValueAtTime(baseFreq * pitchMult, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq * pitchMult), time + dur * 0.8);
    out.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.02);
    return;
  }

  // Noise-based snare / hihat / clap
  const dur = pieceId === 'ohh' ? 0.24 : pieceId === 'snare' ? 0.18 : pieceId === 'clap' ? 0.15 : 0.06;
  const noiseFrames = Math.ceil(ctx.sampleRate * dur);
  const noiseBuf = ctx.createBuffer(1, noiseFrames, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseFrames; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (kit === 'chiptune_8bit' ? (i % 4 < 2 ? 1 : -1) : 1);
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;

  const filter = ctx.createBiquadFilter();
  if (pieceId === 'chh' || pieceId === 'ohh') {
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(Math.min(14000, 6500 * pitchMult), time);
  } else {
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(
      Math.min(10000, (kit === 'synthwave' ? 1400 : 2100) * pitchMult),
      time
    );
  }

  out.gain.exponentialRampToValueAtTime(0.001, time + dur);
  src.connect(filter);
  filter.connect(out);
  src.start(time);
}

export interface SequencerViewProps {
  bpm?: number;
  initialState?: MusicSequencerState;
  onChangeState?: (next: MusicSequencerState) => void;
  sfxItems?: SfxAudioItem[];
  onExportWavToDaw?: (payload: { title: string; blob: Blob; duration: number; bpm: number }) => void;
  onNotify?: (msg: string) => void;
}

export async function renderSequencerStateToWav(
  seq: MusicSequencerState
): Promise<{ blob: Blob; duration: number }> {
  const bpm = Math.max(40, Math.min(240, seq.bpm || 115));
  const swing = seq.swing ?? 12;
  const kit = (seq.kit as DrumKitId) || 'lofi_trap';
  const activeSlot = (seq.activeSlot as PatternSlot) || 'A';
  const pieces = seq.pieces?.length ? seq.pieces : INITIAL_PIECES;
  const grid = seq.patterns?.[activeSlot] || createStarterPatternA();

  const stepSec = 60 / bpm / 4;
  const loops = 2;
  const duration = stepSec * 16 * loops + 0.5;
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);

  const customBuffers: Record<string, AudioBuffer> = {};
  for (const pc of pieces) {
    if (!pc.customSampleBlobId) continue;
    try {
      const blob = await getBlob(pc.customSampleBlobId);
      if (blob) {
        customBuffers[pc.id] = await offline.decodeAudioData(await blob.arrayBuffer());
      }
    } catch {
      // ignore broken custom sample
    }
  }

  for (let loop = 0; loop < loops; loop += 1) {
    for (let step = 0; step < 16; step += 1) {
      const swingSec = step % 2 === 1 ? (swing / 100) * stepSec * 0.45 : 0;
      const time = (loop * 16 + step) * stepSec + swingSec;
      for (let r = 0; r < pieces.length; r += 1) {
        const piece = pieces[r];
        if (!piece || piece.muted) continue;
        const val = grid[r]?.[step] ?? 0;
        if (val === 0) continue;
        triggerSynthDrum(
          offline,
          offline.destination,
          piece.id,
          kit,
          piece.pitchSemitones,
          Math.min(1, piece.volume * (val === 2 ? 1.25 : 0.85)),
          time,
          customBuffers[piece.id]
        );
      }
    }
  }

  const rendered = await offline.startRendering();
  return { blob: encodeWav16Bit(rendered), duration };
}

export function SequencerView({
  bpm: initialBpm,
  initialState,
  onChangeState,
  sfxItems = [],
  onExportWavToDaw,
  onNotify,
}: SequencerViewProps) {
  const custom = useCustomization();
  const defaultBpm = initialBpm ?? Math.max(40, Math.min(240, Number(custom?.settings.music?.defaultBpm ?? 115)));
  const [bpm, setBpm] = useState(() => initialState?.bpm ?? defaultBpm);
  const [swing, setSwing] = useState(() => initialState?.swing ?? 12); // 0..60%
  const [kit, setKit] = useState<DrumKitId>(
    () => (initialState?.kit as DrumKitId | undefined) ?? 'lofi_trap'
  );
  const [activeSlot, setActiveSlot] = useState<PatternSlot>(
    () => (initialState?.activeSlot as PatternSlot | undefined) ?? 'A'
  );
  const [patterns, setPatterns] = useState<Record<PatternSlot, StepState[][]>>(() => {
    const p = initialState?.patterns;
    const toGrid = (g?: number[][]): StepState[][] | null =>
      Array.isArray(g) && g.length > 0
        ? g.map((row) => row.map((v) => (v === 2 ? 2 : v === 1 ? 1 : 0)))
        : null;
    return {
      A: toGrid(p?.A) || createStarterPatternA(),
      B: toGrid(p?.B) || createEmptyGrid(),
      C: toGrid(p?.C) || createEmptyGrid(),
      D: toGrid(p?.D) || createEmptyGrid(),
    };
  });
  const [pieces, setPieces] = useState<DrumPieceConfig[]>(() =>
    initialState?.pieces?.length
      ? initialState.pieces.map((pc) => ({ ...pc }))
      : INITIAL_PIECES
  );

  // Persist Sequencer changes (debounced + flush on unmount)
  const onChangeStateRef = useRef(onChangeState);
  onChangeStateRef.current = onChangeState;
  const didMountSeqRef = useRef(false);
  const seqDirtyRef = useRef(false);
  const latestSeqSnapshotRef = useRef<MusicSequencerState | null>(null);
  latestSeqSnapshotRef.current = {
    bpm,
    swing,
    kit,
    activeSlot,
    patterns: {
      A: patterns.A.map((r) => [...r]),
      B: patterns.B.map((r) => [...r]),
      C: patterns.C.map((r) => [...r]),
      D: patterns.D.map((r) => [...r]),
    },
    pieces: pieces.map((pc) => ({ ...pc })),
    updatedAt: new Date().toISOString(),
  };

  useEffect(() => {
    if (!didMountSeqRef.current) {
      didMountSeqRef.current = true;
      return;
    }
    if (!onChangeStateRef.current) return;
    seqDirtyRef.current = true;
    const t = window.setTimeout(() => {
      seqDirtyRef.current = false;
      if (latestSeqSnapshotRef.current) {
        onChangeStateRef.current?.(latestSeqSnapshotRef.current);
      }
    }, 200);
    return () => window.clearTimeout(t);
  }, [bpm, swing, kit, activeSlot, patterns, pieces]);

  useEffect(() => {
    return () => {
      if (seqDirtyRef.current && latestSeqSnapshotRef.current) {
        onChangeStateRef.current?.(latestSeqSnapshotRef.current);
      }
    };
  }, []);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState<number | null>(null);
  const [rendering, setRendering] = useState(false);

  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const customBuffersRef = useRef<Record<string, AudioBuffer>>({});
  const stateRef = useRef({ patterns, activeSlot, pieces, kit, bpm, swing });
  stateRef.current = { patterns, activeSlot, pieces, kit, bpm, swing };

  const ensureCtx = useCallback(() => {
    const shared = MusicAudioHub.getContext();
    ctxRef.current = shared;
    return shared;
  }, []);

  const stopSequencer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsPlaying(false);
    setCurrentStep(null);
    if (MusicAudioHub.getActiveOwner() === 'sequencer') {
      MusicAudioHub.stopOwner('sequencer');
    }
  }, []);

  useEffect(() => {
    const unregister = MusicAudioHub.registerCleanup('sequencer', stopSequencer);
    const customPieces = pieces.filter((p) => p.customSampleBlobId);
    if (customPieces.length > 0) {
      let alive = true;
      void (async () => {
        for (const pc of customPieces) {
          if (!pc.customSampleBlobId || customBuffersRef.current[pc.id]) continue;
          try {
            const blob = await getBlob(pc.customSampleBlobId);
            if (!blob || !alive) continue;
            const ctx = MusicAudioHub.getContext();
            const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
            if (alive) customBuffersRef.current[pc.id] = decoded;
          } catch {
            // ignore broken sample decode
          }
        }
      })();
      return () => {
        alive = false;
        unregister();
        stopSequencer();
        ctxRef.current = null;
      };
    }

    return () => {
      unregister();
      stopSequencer();
      ctxRef.current = null;
    };
  }, [stopSequencer]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      stopSequencer();
      return;
    }
    const ctx = ensureCtx();
    const masterOut = MusicAudioHub.getMasterInput();
    MusicAudioHub.claimPlayback('sequencer', stopSequencer);
    setIsPlaying(true);
    let step = 0;

    const tick = () => {
      const { patterns: pats, activeSlot: slot, pieces: pcs, kit: curKit, bpm: curBpm, swing: curSwing } =
        stateRef.current;
      const grid = pats[slot];
      setCurrentStep(step);
      const now = ctx.currentTime;

      for (let r = 0; r < pcs.length; r += 1) {
        const piece = pcs[r];
        if (piece.muted) continue;
        const val = grid[r][step];
        if (val === 0) continue;
        const accentMult = val === 2 ? 1.25 : 0.85;
        triggerSynthDrum(
          ctx,
          masterOut,
          piece.id,
          curKit,
          piece.pitchSemitones,
          Math.min(1, piece.volume * accentMult),
          now,
          customBuffersRef.current[piece.id]
        );
      }

      const baseMs = (60 / Math.max(40, Math.min(240, curBpm)) / 4) * 1000;
      const swingOffset = (curSwing / 100) * baseMs * 0.45;
      const delayMs = step % 2 === 0 ? baseMs + swingOffset : Math.max(25, baseMs - swingOffset);
      step = (step + 1) % 16;
      timerRef.current = window.setTimeout(tick, delayMs);
    };

    tick();
  }, [isPlaying, stopSequencer, ensureCtx]);

  const toggleStep = (rowIdx: number, stepIdx: number, accentMode: boolean) => {
    setPatterns((prev) => {
      const grid = prev[activeSlot].map((row) => [...row]);
      const cur = grid[rowIdx][stepIdx];
      if (accentMode) {
        grid[rowIdx][stepIdx] = cur === 2 ? 0 : 2;
      } else {
        grid[rowIdx][stepIdx] = cur === 0 ? 1 : cur === 1 ? 2 : 0;
      }
      return { ...prev, [activeSlot]: grid };
    });
  };

  const handleLoadCustomFile = async (pieceId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ctx = ensureCtx();
      const arr = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      const blobId = generateId('seq_smp');
      await saveBlob(blobId, file, { name: file.name, type: file.type || 'audio/wav' });
      customBuffersRef.current[pieceId] = decoded;
      setPieces((prev) =>
        prev.map((p) =>
          p.id === pieceId ? { ...p, customSampleName: file.name, customSampleBlobId: blobId } : p
        )
      );
      onNotify?.(`Sample "${file.name}" carregado na peça.`);
    } catch {
      onNotify?.('Não foi possível decodificar este arquivo de áudio.');
    }
    e.target.value = '';
  };

  const handleLoadSfxItem = async (pieceId: string, sfxId: string) => {
    const item = sfxItems.find((s) => s.id === sfxId);
    if (!item?.blobId) return;
    try {
      const blob = await getBlob(item.blobId);
      if (!blob) return;
      const ctx = ensureCtx();
      const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
      customBuffersRef.current[pieceId] = decoded;
      setPieces((prev) =>
        prev.map((p) =>
          p.id === pieceId
            ? { ...p, customSampleName: item.name, customSampleBlobId: item.blobId }
            : p
        )
      );
      onNotify?.(`SFX "${item.name}" vinculado ao pad.`);
    } catch {
      onNotify?.('Erro ao carregar SFX no sequenciador.');
    }
  };

  const handleRenderPatternWav = async (sendToDaw: boolean) => {
    setRendering(true);
    try {
      const stepSec = 60 / Math.max(40, Math.min(240, bpm)) / 4;
      const loops = 2;
      const duration = stepSec * 16 * loops + 0.5;
      const sampleRate = 44100;
      const offline = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
      const grid = patterns[activeSlot];

      for (let loop = 0; loop < loops; loop += 1) {
        for (let step = 0; step < 16; step += 1) {
          const swingSec = step % 2 === 1 ? (swing / 100) * stepSec * 0.45 : 0;
          const time = (loop * 16 + step) * stepSec + swingSec;
          for (let r = 0; r < pieces.length; r += 1) {
            const piece = pieces[r];
            if (piece.muted) continue;
            const val = grid[r][step];
            if (val === 0) continue;
            triggerSynthDrum(
              offline,
              offline.destination,
              piece.id,
              kit,
              piece.pitchSemitones,
              Math.min(1, piece.volume * (val === 2 ? 1.25 : 0.85)),
              time,
              customBuffersRef.current[piece.id]
            );
          }
        }
      }

      const rendered = await offline.startRendering();
      const blob = encodeWav16Bit(rendered);
      if (sendToDaw && onExportWavToDaw) {
        onExportWavToDaw({ title: `Beat Pattern ${activeSlot} (${kit})`, blob, duration, bpm });
        onNotify?.(`Pattern ${activeSlot} enviado para a DAW!`);
      } else {
        triggerBlobDownload(`beat-pattern-${activeSlot}-${bpm}bpm.wav`, blob);
        onNotify?.('Pattern exportado como .WAV!');
      }
    } finally {
      setRendering(false);
    }
  };

  const grid = patterns[activeSlot];

  const applyGroovePreset = (preset: RhythmGroovePreset) => {
    setKit(preset.kit);
    setBpm(preset.bpm);
    setSwing(preset.swing);
    setPatterns((prev) => ({
      ...prev,
      [activeSlot]: preset.grid.map((row) => [...row]),
    }));
    onNotify?.(`Ritmo "${preset.label}" carregado no Pattern ${activeSlot} (${preset.bpm} BPM).`);
  };

  return (
    <div className="odira-surface-card odira-tab-enter flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-[var(--cg-ink)]">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <AccessibleTooltip content={isPlaying ? 'Parar batida' : 'Tocar batida'} side="bottom">
            <button
              type="button"
              onClick={togglePlay}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer ${
                isPlaying
                  ? 'bg-rose-500/90 text-white hover:bg-rose-500'
                  : 'bg-[#34D399] text-zinc-950 hover:brightness-105'
              }`}
            >
              {isPlaying ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Parar' : 'Tocar'}
            </button>
          </AccessibleTooltip>

          {/* Pattern A / B / C / D */}
          <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] p-0.5">
            {(['A', 'B', 'C', 'D'] as PatternSlot[]).map((slot) => (
              <AccessibleTooltip key={slot} content={`Selecionar ou alternar para o banco de batida Pattern ${slot}`} side="bottom">
                <button
                  type="button"
                  onClick={() => setActiveSlot(slot)}
                  aria-label={`Pattern ${slot}`}
                  aria-pressed={activeSlot === slot}
                  className={`rounded px-2 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    activeSlot === slot
                      ? 'bg-[#34D399] text-zinc-950'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  {slot}
                </button>
              </AccessibleTooltip>
            ))}
          </div>

          <AccessibleTooltip content="Selecionar timbre do kit de bateria sintetizada" side="bottom">
            <select
              value={kit}
              onChange={(e) => setKit(e.target.value as DrumKitId)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2 py-1.5 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              aria-label="Kit de bateria"
            >
              {DRUM_KITS.map((k) => (
                <option key={k.id} value={k.id}>
                  Kit: {k.label}
                </option>
              ))}
            </select>
          </AccessibleTooltip>

          <AccessibleTooltip content="Velocidade (batidas por minuto) do sequenciador rítmico" side="bottom">
            <label className="flex items-center gap-1 text-[11px] text-[var(--cg-ink-muted)]">
              BPM
              <input
                type="number"
                min={40}
                max={240}
                value={bpm}
                onChange={(e) => setBpm(Math.max(40, Math.min(240, Number(e.target.value) || 115)))}
                aria-label="Andamento BPM do sequenciador"
                className="w-14 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-1.5 py-1 text-xs font-mono tabular-nums text-[var(--cg-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </label>
          </AccessibleTooltip>

          <AccessibleTooltip content="Atrasa levemente os passos pares para dar balanço e groove humano" side="bottom">
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--cg-ink-muted)]">
              Swing {swing}%
              <input
                type="range"
                min={0}
                max={60}
                value={swing}
                onChange={(e) => setSwing(Number(e.target.value))}
                aria-label="Quantidade de swing"
                className="w-20 accent-[#34D399]"
              />
            </label>
          </AccessibleTooltip>
        </div>

        <div className="flex items-center gap-1.5">
          <AccessibleTooltip content="Copiar o Pattern atual para o próximo slot (A→B→C→D)" side="bottom">
            <button
              type="button"
              onClick={() => {
                const order: PatternSlot[] = ['A', 'B', 'C', 'D'];
                const nextSlot = order[(order.indexOf(activeSlot) + 1) % order.length];
                setPatterns((prev) => ({
                  ...prev,
                  [nextSlot]: prev[activeSlot].map((r) => [...r]),
                }));
                setActiveSlot(nextSlot);
                onNotify?.(`Pattern ${activeSlot} copiado para ${nextSlot}.`);
              }}
              aria-label="Copiar Pattern atual para o próximo slot"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] p-1.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Apagar todos os passos marcados no Pattern atual" side="bottom">
            <button
              type="button"
              onClick={() =>
                setPatterns((prev) => ({ ...prev, [activeSlot]: createEmptyGrid() }))
              }
              aria-label="Limpar Pattern atual"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] p-1.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Exportar o loop do Pattern atual como arquivo .WAV" side="bottom">
            <button
              type="button"
              disabled={rendering}
              onClick={() => void handleRenderPatternWav(false)}
              aria-label="Exportar batida em WAV"
              className="flex items-center gap-1 rounded-lg border border-[#34D399]/40 bg-[#34D399]/12 px-2.5 py-1.5 text-xs text-[#34D399] hover:bg-[#34D399]/20 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              WAV
            </button>
          </AccessibleTooltip>

          {onExportWavToDaw && (
            <AccessibleTooltip content="Renderizar e inserir esta batida diretamente na timeline da DAW" side="bottom">
              <button
                type="button"
                disabled={rendering}
                onClick={() => void handleRenderPatternWav(true)}
                aria-label="Enviar batida para a DAW"
                className="flex items-center gap-1 rounded-lg bg-[#34D399] px-2.5 py-1.5 text-xs font-semibold text-zinc-950 hover:brightness-105 disabled:opacity-50 transition-all active:scale-[0.97] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                DAW
              </button>
            </AccessibleTooltip>
          )}
        </div>
      </div>

      {/* Quick Rhythm Presets Strip (Beginner & Fast Prototyping) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] shrink-0">
          <Sparkles className="h-3 w-3 text-[#34D399]" />
          Ritmos:
        </span>
        {RHYTHM_GROOVE_PRESETS.map((preset) => (
          <AccessibleTooltip key={preset.id} content={preset.tip} side="bottom">
            <button
              type="button"
              onClick={() => applyGroovePreset(preset)}
              aria-label={`Carregar ritmo ${preset.label}`}
              className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[#34D399]/60 hover:text-[#34D399] transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          </AccessibleTooltip>
        ))}
        <AccessibleTooltip
          content="Clique: Normal (•) → Acento (!) → Desligado · Shift+clique ou botão direito aplica Acento direto"
          side="left"
        >
          <span
            tabIndex={0}
            aria-label="Como usar os passos do sequenciador"
            className="ml-auto w-6 h-6 inline-flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-help shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </span>
        </AccessibleTooltip>
      </div>

      {/* Step Grid */}
      <div className="flex flex-col gap-1.5 overflow-x-auto">
        {/* Beat Subdivision Guide Row */}
        <div className="flex min-w-[740px] items-center gap-2 px-2 text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
          <div className="w-44 shrink-0">Peça</div>
          <div className="w-28 shrink-0">Afinação / Vol</div>
          <div className="grid flex-1 grid-cols-16 gap-1 text-center">
            {Array.from({ length: 16 }, (_, idx) => (
              <span
                key={idx}
                className={idx % 4 === 0 ? 'font-bold text-[#34D399]' : 'opacity-45'}
              >
                {idx % 4 === 0 ? Math.floor(idx / 4) + 1 : '·'}
              </span>
            ))}
          </div>
        </div>
        {pieces.map((piece, rowIdx) => (
          <div
            key={piece.id}
            className="flex min-w-[740px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)]/70 px-2 py-1.5"
          >
            <div className="flex w-44 shrink-0 items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 truncate">
                <AccessibleTooltip content={piece.muted ? `Reativar som de ${piece.label}` : `Silenciar ${piece.label}`} side="top">
                  <button
                    type="button"
                    onClick={() =>
                      setPieces((prev) =>
                        prev.map((p) => (p.id === piece.id ? { ...p, muted: !p.muted } : p))
                      )
                    }
                    aria-label={piece.muted ? `Desmutar ${piece.label}` : `Mutar ${piece.label}`}
                    aria-pressed={piece.muted}
                    className={`rounded p-1 ${
                      piece.muted ? 'bg-rose-500/20 text-rose-300' : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {piece.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                </AccessibleTooltip>
                <div className="truncate">
                  <div className="truncate text-xs font-medium text-zinc-200">{piece.label}</div>
                  {piece.customSampleName && (
                    <div className="truncate text-[9px] text-amber-300">{piece.customSampleName}</div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <AccessibleTooltip content="Substituir o som desta peça por um arquivo de áudio (.wav/.mp3)" side="top">
                  <label className="cursor-pointer rounded border border-zinc-700 bg-zinc-950 p-1 text-zinc-400 hover:text-zinc-100">
                    <Upload className="h-3 w-3" />
                    <input
                      type="file"
                      accept="audio/*"
                      aria-label={`Carregar sample customizado para ${piece.label}`}
                      className="hidden"
                      onChange={(e) => void handleLoadCustomFile(piece.id, e)}
                    />
                  </label>
                </AccessibleTooltip>
                {sfxItems.length > 0 && (
                  <AccessibleTooltip content="Vincular um efeito salvo na sua biblioteca de SFX a esta peça" side="top">
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) void handleLoadSfxItem(piece.id, e.target.value);
                        e.target.value = '';
                      }}
                      aria-label={`Carregar SFX da biblioteca para ${piece.label}`}
                      className="w-12 rounded border border-zinc-700 bg-zinc-950 px-1 py-0.5 text-[10px] text-zinc-300"
                    >
                      <option value="">SFX</option>
                      {sfxItems.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </AccessibleTooltip>
                )}
              </div>
            </div>

            {/* Pitch & Vol */}
            <div className="flex w-28 shrink-0 flex-col gap-0.5 text-[9px] text-zinc-400">
              <AccessibleTooltip content={`Afinação (em semitons) da peça ${piece.label}`} side="top">
                <label className="flex items-center justify-between gap-1">
                  <span>P {piece.pitchSemitones > 0 ? `+${piece.pitchSemitones}` : piece.pitchSemitones}</span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={piece.pitchSemitones}
                    onChange={(e) =>
                      setPieces((prev) =>
                        prev.map((p) =>
                          p.id === piece.id ? { ...p, pitchSemitones: Number(e.target.value) } : p
                        )
                      )
                    }
                    aria-label={`Afinação em semitons de ${piece.label}`}
                    className="w-16 accent-indigo-500"
                  />
                </label>
              </AccessibleTooltip>
              <AccessibleTooltip content={`Volume individual da peça ${piece.label}`} side="top">
                <label className="flex items-center justify-between gap-1">
                  <span>V {Math.round(piece.volume * 100)}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={piece.volume}
                    onChange={(e) =>
                      setPieces((prev) =>
                        prev.map((p) =>
                          p.id === piece.id ? { ...p, volume: Number(e.target.value) } : p
                        )
                      )
                    }
                    aria-label={`Volume de ${piece.label}`}
                    className="w-16 accent-emerald-500"
                  />
                </label>
              </AccessibleTooltip>
            </div>

            {/* 16 Steps */}
            <div className="grid flex-1 grid-cols-16 gap-1">
              {grid[rowIdx].map((val, stepIdx) => {
                const isGroupAlt = Math.floor(stepIdx / 4) % 2 === 1;
                const isNow = currentStep === stepIdx;
                return (
                  <button
                    key={stepIdx}
                    type="button"
                    onClick={(e) => toggleStep(rowIdx, stepIdx, e.shiftKey)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      toggleStep(rowIdx, stepIdx, true);
                    }}
                    aria-label={`${piece.label} passo ${stepIdx + 1}: ${val === 2 ? 'acento' : val === 1 ? 'normal' : 'desligado'}`}
                    className={`h-9 sm:h-8 rounded border text-[10px] font-bold transition cursor-pointer ${
                      val === 2
                        ? 'border-emerald-300 bg-[#34D399] text-zinc-950 shadow-sm shadow-emerald-400/40'
                        : val === 1
                          ? 'border-emerald-500/70 bg-emerald-600/75 text-white'
                          : isGroupAlt
                            ? 'border-zinc-800 bg-zinc-900/90 text-zinc-600 hover:bg-zinc-800'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-600 hover:bg-zinc-900'
                    } ${isNow ? 'ring-2 ring-emerald-400' : ''}`}
                  >
                    {val === 2 ? '!' : val === 1 ? '•' : ''}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
