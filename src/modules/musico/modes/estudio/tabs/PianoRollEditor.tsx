import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCustomization } from '../../../../../core/contexts/CustomizationProvider';
import { Download, Keyboard, Lock, Play, Plus, SlidersHorizontal, Sparkles, Square, Trash2, Wand2 } from 'lucide-react';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { triggerBlobDownload } from '../../../../../core/store/blobDb';
import type { MusicPianoRollState } from '../../../../../core/types/vault';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { MusicAudioHub } from '../../../engine/audioHub';
import {
  getScaleDegreeLabel,
  MELODY_STARTER_PRESETS,
  SCALE_DEFINITIONS,
  snapMidiToScale,
  type MelodyStarterPreset,
  type ScaleGuideId,
} from '../../../musicPresets';
import {
  createDefaultSynthParams,
  midiToName,
  PolySynthEngine,
  renderNotesToWav,
  SYNTH_PRESET_LIST,
  type PianoRollNote,
  type SynthParams,
  type SynthPresetId,
} from '../../../engine/synthEngine';

type ScaleId = ScaleGuideId;

type ChordStampId = 'single' | 'triad_maj' | 'triad_min' | 'seventh_maj' | 'seventh_min';

const SCALES = SCALE_DEFINITIONS;

const CHORD_STAMPS: Record<ChordStampId, { label: string; offsets: number[] }> = {
  single: { label: 'Nota', offsets: [0] },
  triad_maj: { label: 'Tríade M', offsets: [0, 4, 7] },
  triad_min: { label: 'Tríade m', offsets: [0, 3, 7] },
  seventh_maj: { label: '7ª Maior', offsets: [0, 4, 7, 11] },
  seventh_min: { label: '7ª Menor', offsets: [0, 3, 7, 10] },
};

const ROOT_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

// PC Keyboard mapping: Z–M (C4–B4) and Q–P (C5–E6)
const PC_KEY_TO_MIDI: Record<string, number> = {
  z: 60, // C4
  s: 61,
  x: 62, // D4
  d: 63,
  c: 64, // E4
  v: 65, // F4
  g: 66,
  b: 67, // G4
  h: 68,
  n: 69, // A4
  j: 70,
  m: 71, // B4
  q: 72, // C5
  '2': 73,
  w: 74, // D5
  '3': 75,
  e: 76, // E5
  r: 77, // F5
  '5': 78,
  t: 79, // G5
  '6': 80,
  y: 81, // A5
  '7': 82,
  u: 83, // B5
  i: 84, // C6
  '9': 85,
  o: 86, // D6
  '0': 87,
  p: 88, // E6
};

const PITCHES = Array.from({ length: 25 }, (_, i) => 84 - i); // C6 down to C4
const TOTAL_STEPS = 32;

export interface PianoRollEditorProps {
  bpm?: number;
  initialState?: MusicPianoRollState;
  onChangeState?: (next: MusicPianoRollState) => void;
  onExportWavToDaw?: (payload: { title: string; blob: Blob; duration: number; bpm: number }) => void;
  onNotify?: (msg: string) => void;
}

export function PianoRollEditor({
  bpm: initialBpm,
  initialState,
  onChangeState,
  onExportWavToDaw,
  onNotify,
}: PianoRollEditorProps) {
  const custom = useCustomization();
  const defaultBpm = initialBpm ?? Math.max(40, Math.min(240, Number(custom?.settings.music?.defaultBpm ?? 120)));
  const [bpm, setBpm] = useState(() => initialState?.bpm ?? defaultBpm);
  const [synthParams, setSynthParams] = useState<SynthParams>(() =>
    initialState?.synthParams
      ? {
          ...createDefaultSynthParams(initialState.synthParams.presetId as SynthPresetId),
          ...initialState.synthParams,
        }
      : createDefaultSynthParams('electric_piano')
  );
  const [scaleId, setScaleId] = useState<ScaleId>(
    () => (initialState?.scaleId as ScaleId | undefined) ?? 'maior'
  );
  const [rootPitchClass, setRootPitchClass] = useState<number>(
    () => initialState?.rootPitchClass ?? 0
  ); // C
  const [chordStamp, setChordStamp] = useState<ChordStampId>(
    () => (initialState?.chordStamp as ChordStampId | undefined) ?? 'single'
  );
  const [noteLengthSteps, setNoteLengthSteps] = useState<number>(
    () => initialState?.noteLengthSteps ?? 2
  );
  const [keyboardEnabled, setKeyboardEnabled] = useState<boolean>(
    () => initialState?.keyboardEnabled ?? true
  );
  const [scaleLock, setScaleLock] = useState<boolean>(false);
  const [showProSynth, setShowProSynth] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [activeKeys, setActiveKeys] = useState<Set<number>>(() => new Set());
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadStep, setPlayheadStep] = useState<number | null>(null);
  const [rendering, setRendering] = useState(false);
  const [notes, setNotes] = useState<PianoRollNote[]>(() =>
    initialState && Array.isArray(initialState.notes)
      ? initialState.notes.map((n) => ({ ...n }))
      : [
          { id: generateId('note'), midi: 60, startStep: 0, durationSteps: 4, velocity: 0.85 },
          { id: generateId('note'), midi: 64, startStep: 0, durationSteps: 4, velocity: 0.78 },
          { id: generateId('note'), midi: 67, startStep: 0, durationSteps: 4, velocity: 0.75 },
          { id: generateId('note'), midi: 72, startStep: 4, durationSteps: 4, velocity: 0.88 },
          { id: generateId('note'), midi: 69, startStep: 8, durationSteps: 4, velocity: 0.82 },
          { id: generateId('note'), midi: 67, startStep: 12, durationSteps: 4, velocity: 0.8 },
        ]
  );

  // Persist Piano-Roll changes (debounced + flush on unmount)
  const onChangeStateRef = useRef(onChangeState);
  onChangeStateRef.current = onChangeState;
  const didMountPianoRef = useRef(false);
  const pianoDirtyRef = useRef(false);
  const latestPianoSnapshotRef = useRef<MusicPianoRollState | null>(null);
  latestPianoSnapshotRef.current = {
    bpm,
    synthParams: { ...synthParams },
    scaleId,
    rootPitchClass,
    chordStamp,
    noteLengthSteps,
    keyboardEnabled,
    notes: notes.map((n) => ({ ...n })),
    updatedAt: new Date().toISOString(),
  };

  useEffect(() => {
    if (!didMountPianoRef.current) {
      didMountPianoRef.current = true;
      return;
    }
    if (!onChangeStateRef.current) return;
    pianoDirtyRef.current = true;
    const t = window.setTimeout(() => {
      pianoDirtyRef.current = false;
      if (latestPianoSnapshotRef.current) {
        onChangeStateRef.current?.(latestPianoSnapshotRef.current);
      }
    }, 200);
    return () => window.clearTimeout(t);
  }, [bpm, synthParams, scaleId, rootPitchClass, chordStamp, noteLengthSteps, keyboardEnabled, notes]);

  useEffect(() => {
    return () => {
      if (pianoDirtyRef.current && latestPianoSnapshotRef.current) {
        onChangeStateRef.current?.(latestPianoSnapshotRef.current);
      }
    };
  }, []);

  const synthRef = useRef<PolySynthEngine | null>(null);
  const playTimerRef = useRef<number | null>(null);
  const playSessionTokenRef = useRef<number>(0);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const paramsRef = useRef(synthParams);
  paramsRef.current = synthParams;

  const getSynth = useCallback(() => {
    if (!synthRef.current) synthRef.current = new PolySynthEngine();
    return synthRef.current;
  }, []);

  // PC keyboard live playing (Z–M and Q–P) with window blur note release
  useEffect(() => {
    if (!keyboardEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const midi = PC_KEY_TO_MIDI[e.key.toLowerCase()];
      if (midi === undefined) return;
      getSynth().noteOn(midi, 0.85, paramsRef.current);
      setActiveKeys((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const midi = PC_KEY_TO_MIDI[e.key.toLowerCase()];
      if (midi === undefined) return;
      getSynth().noteOff(midi);
      setActiveKeys((prev) => {
        const next = new Set(prev);
        next.delete(midi);
        return next;
      });
    };
    const onBlur = () => {
      synthRef.current?.panic();
      setActiveKeys((prev) => (prev.size > 0 ? new Set() : prev));
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      synthRef.current?.panic();
    };
  }, [keyboardEnabled, getSynth]);

  const scalePitchClasses = useMemo(() => {
    const intervals = SCALES[scaleId].intervals;
    return new Set(intervals.map((i) => (rootPitchClass + i) % 12));
  }, [scaleId, rootPitchClass]);

  const rafRef = useRef<number | null>(null);

  const stopPlayback = useCallback(() => {
    playSessionTokenRef.current += 1;
    if (playTimerRef.current !== null) {
      window.clearInterval(playTimerRef.current);
      playTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsPlaying(false);
    setPlayheadStep(null);
    synthRef.current?.panic();
    if (MusicAudioHub.getActiveOwner() === 'pianoroll') {
      MusicAudioHub.stopOwner('pianoroll');
    }
  }, []);

  useEffect(() => {
    const unregister = MusicAudioHub.registerCleanup('pianoroll', stopPlayback);
    return () => {
      unregister();
      stopPlayback();
      synthRef.current?.dispose();
    };
  }, [stopPlayback]);

  const togglePlayback = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    const synth = getSynth();
    const ctx = synth.getContext();
    const token = ++playSessionTokenRef.current;
    MusicAudioHub.claimPlayback('pianoroll', stopPlayback);
    void ctx.resume().then(() => {
      if (token !== playSessionTokenRef.current) return;
      setIsPlaying(true);
      const LOOKAHEAD_MS = 25;
      const SCHEDULE_AHEAD_SEC = 0.1;
      const stepSec = 60 / Math.max(40, Math.min(240, bpm)) / 4;
      const playbackStartTime = ctx.currentTime + 0.02;
      let nextStep = 0;
      let nextNoteTime = playbackStartTime;

      const scheduleStep = (stepIndex: number, when: number) => {
        const due = notesRef.current.filter((n) => n.startStep === stepIndex);
        for (const n of due) {
          synth.triggerNote(n.midi, n.velocity, n.durationSteps * stepSec, paramsRef.current, when);
        }
      };

      const scheduler = () => {
        while (nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
          scheduleStep(nextStep, nextNoteTime);
          nextNoteTime += stepSec;
          nextStep = (nextStep + 1) % TOTAL_STEPS;
        }
      };

      scheduler();
      playTimerRef.current = window.setInterval(scheduler, LOOKAHEAD_MS);

      const updatePlayhead = () => {
        const elapsed = Math.max(0, ctx.currentTime - playbackStartTime);
        const currentVisualStep = Math.floor(elapsed / stepSec) % TOTAL_STEPS;
        setPlayheadStep(currentVisualStep);
        rafRef.current = requestAnimationFrame(updatePlayhead);
      };
      rafRef.current = requestAnimationFrame(updatePlayhead);
    });
  }, [isPlaying, bpm, stopPlayback, getSynth]);

  const handleCellClick = (midi: number, step: number) => {
    const resolvedMidi = scaleLock ? snapMidiToScale(midi, rootPitchClass, scaleId) : midi;
    const existing = notes.find(
      (n) => n.midi === resolvedMidi && step >= n.startStep && step < n.startStep + n.durationSteps
    );
    if (existing) {
      setNotes((prev) => prev.filter((n) => n.id !== existing.id));
      return;
    }
    const offsets = CHORD_STAMPS[chordStamp].offsets;
    const newNotes: PianoRollNote[] = [];
    for (const offset of offsets) {
      const rawMidi = resolvedMidi + offset;
      const targetMidi = scaleLock
        ? snapMidiToScale(rawMidi, rootPitchClass, scaleId, 36, 96)
        : rawMidi;
      if (targetMidi > 96 || targetMidi < 36) continue;
      newNotes.push({
        id: generateId('note'),
        midi: targetMidi,
        startStep: step,
        durationSteps: Math.min(noteLengthSteps, TOTAL_STEPS - step),
        velocity: 0.82,
      });
      getSynth().triggerNote(targetMidi, 0.82, 0.28, synthParams);
    }
    setNotes((prev) => [...prev, ...newNotes]);
  };

  const applyMelodyStarter = (preset: MelodyStarterPreset) => {
    setBpm(preset.bpm);
    setScaleId(preset.scaleId);
    setRootPitchClass(preset.rootPitchClass);
    setSynthParams(createDefaultSynthParams(preset.synthPresetId));
    setNotes(preset.notes.map((n) => ({ ...n, id: generateId('note') })));
    onNotify?.(`Preset "${preset.label}" carregado (${preset.bpm} BPM).`);
  };

  const handlePresetChange = (presetId: SynthPresetId) => {
    setSynthParams(createDefaultSynthParams(presetId));
  };

  const handleVelocityChange = (step: number, nextVelocity: number) => {
    const clamped = Math.max(0.1, Math.min(1, nextVelocity));
    setNotes((prev) =>
      prev.map((n) => (n.startStep === step ? { ...n, velocity: clamped } : n))
    );
  };

  const handleRenderWav = async (sendToDaw: boolean) => {
    if (notes.length === 0) {
      onNotify?.('Adicione notas no Piano-Roll antes de renderizar.');
      return;
    }
    setRendering(true);
    try {
      const { blob, duration } = await renderNotesToWav(notes, synthParams, bpm, TOTAL_STEPS);
      const presetLabel =
        SYNTH_PRESET_LIST.find((p) => p.id === synthParams.presetId)?.label || 'Synth';
      if (sendToDaw && onExportWavToDaw) {
        onExportWavToDaw({ title: `PianoRoll · ${presetLabel}`, blob, duration, bpm });
        onNotify?.('Render enviado como clipe para a DAW!');
      } else {
        triggerBlobDownload(`pianoroll-${synthParams.presetId}-${bpm}bpm.wav`, blob);
        onNotify?.('Arquivo .WAV 16-bit exportado!');
      }
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="odira-surface-card odira-tab-enter flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-[var(--cg-ink)]">
      {/* Compact Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <AccessibleTooltip content={isPlaying ? 'Parar loop' : 'Tocar loop'} side="bottom">
            <button
              type="button"
              onClick={togglePlayback}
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

          <AccessibleTooltip content="Escolhe o timbre base do sintetizador polifônico" side="bottom">
            <select
              value={synthParams.presetId}
              onChange={(e) => handlePresetChange(e.target.value as SynthPresetId)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2 py-1.5 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              aria-label="Preset do sintetizador"
            >
              {SYNTH_PRESET_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </AccessibleTooltip>

          <AccessibleTooltip content="Nota fundamental (tônica) para destacar as notas dentro da escala na grade" side="bottom">
            <select
              value={rootPitchClass}
              onChange={(e) => setRootPitchClass(Number(e.target.value))}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2 py-1.5 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              aria-label="Tônica da escala"
            >
              {ROOT_NOTES.map((r, idx) => (
                <option key={r} value={idx}>
                  Tom: {r}
                </option>
              ))}
            </select>
          </AccessibleTooltip>

          <AccessibleTooltip content={SCALES[scaleId].tip} side="bottom">
            <select
              value={scaleId}
              onChange={(e) => setScaleId(e.target.value as ScaleId)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2 py-1.5 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              aria-label="Escala musical"
            >
              {(Object.keys(SCALES) as ScaleId[]).map((id) => (
                <option key={id} value={id}>
                  {SCALES[id].label}
                </option>
              ))}
            </select>
          </AccessibleTooltip>

          <AccessibleTooltip
            content="Trava de Escala (modo iniciante): ajusta automaticamente cliques para notas harmônicas dentro da escala"
            side="bottom"
          >
            <button
              type="button"
              onClick={() => setScaleLock((v) => !v)}
              aria-label="Travar notas na escala"
              aria-pressed={scaleLock}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs transition-colors cursor-pointer ${
                scaleLock
                  ? 'border-[#34D399]/60 bg-[#34D399]/18 text-[#34D399] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Escala</span>
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Carimba nota única ou acorde completo com um clique na grade" side="bottom">
            <select
              value={chordStamp}
              onChange={(e) => setChordStamp(e.target.value as ChordStampId)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2 py-1.5 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              aria-label="Carimbo de acorde"
            >
              {(Object.keys(CHORD_STAMPS) as ChordStampId[]).map((id) => (
                <option key={id} value={id}>
                  Acorde: {CHORD_STAMPS[id].label}
                </option>
              ))}
            </select>
          </AccessibleTooltip>

          <AccessibleTooltip content="Velocidade (batidas por minuto) da reprodução do Piano-Roll" side="bottom">
            <label className="flex items-center gap-1 text-[11px] text-[var(--cg-ink-muted)]">
              BPM
              <input
                type="number"
                min={40}
                max={240}
                value={bpm}
                onChange={(e) => setBpm(Math.max(40, Math.min(240, Number(e.target.value) || 120)))}
                aria-label="Andamento BPM do Piano-Roll"
                className="w-14 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-1.5 py-1 text-xs font-mono tabular-nums text-[var(--cg-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </label>
          </AccessibleTooltip>

          <AccessibleTooltip content="Duração padrão das novas notas inseridas na grade" side="bottom">
            <label className="flex items-center gap-1 text-[11px] text-[var(--cg-ink-muted)]">
              Dur
              <select
                value={noteLengthSteps}
                onChange={(e) => setNoteLengthSteps(Number(e.target.value))}
                aria-label="Duração das notas"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-1.5 py-1 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              >
                <option value={1}>1/16</option>
                <option value={2}>1/8</option>
                <option value={4}>1/4</option>
                <option value={8}>1/2</option>
              </select>
            </label>
          </AccessibleTooltip>
        </div>

        <div className="flex items-center gap-1.5">
          <AccessibleTooltip
            content={showProSynth ? 'Ocultar painel Pro de síntese (ADSR e filtro)' : 'Abrir painel Pro de síntese (ADSR, filtro e vibrato)'}
            side="bottom"
          >
            <button
              type="button"
              onClick={() => setShowProSynth((v) => !v)}
              aria-label="Alternar controles Pro do sintetizador"
              aria-pressed={showProSynth}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs transition-colors cursor-pointer ${
                showProSynth
                  ? 'border-[#34D399]/60 bg-[#34D399]/18 text-[#34D399] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Pro</span>
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip
            content="Ativa o teclado do computador para tocar notas ao vivo (Z–M = C4–B4, Q–P = C5–E6)"
            side="bottom"
          >
            <button
              type="button"
              onClick={() => setKeyboardEnabled((v) => !v)}
              aria-label="Alternar teclado do computador"
              aria-pressed={keyboardEnabled}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs transition-colors cursor-pointer ${
                keyboardEnabled
                  ? 'border-[#34D399]/60 bg-[#34D399]/18 text-[#34D399] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              PC Keys
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Remover todas as notas da grade atual" side="bottom">
            <button
              type="button"
              onClick={() => setNotes([])}
              aria-label="Limpar todas as notas"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] p-1.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Exportar sequência do Piano-Roll como áudio .WAV 16-bit" side="bottom">
            <button
              type="button"
              disabled={rendering}
              onClick={() => void handleRenderWav(false)}
              aria-label="Exportar Piano-Roll em WAV"
              className="flex items-center gap-1 rounded-lg border border-[#34D399]/40 bg-[#34D399]/12 px-2.5 py-1.5 text-xs text-[#34D399] hover:bg-[#34D399]/20 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              WAV
            </button>
          </AccessibleTooltip>

          {onExportWavToDaw && (
            <AccessibleTooltip content="Renderizar e inserir automaticamente como clipe na DAW multipista" side="bottom">
              <button
                type="button"
                disabled={rendering}
                onClick={() => void handleRenderWav(true)}
                aria-label="Enviar melodia para a DAW"
                className="flex items-center gap-1 rounded-lg bg-[#34D399] px-2.5 py-1.5 text-xs font-semibold text-zinc-950 hover:brightness-105 disabled:opacity-50 transition-all active:scale-[0.97] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                DAW
              </button>
            </AccessibleTooltip>
          )}
        </div>
      </div>

      {/* Quick Beginner / Idea Starter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] shrink-0">
          <Sparkles className="h-3 w-3 text-[#34D399]" />
          Ideias:
        </span>
        {MELODY_STARTER_PRESETS.map((preset) => (
          <AccessibleTooltip key={preset.id} content={preset.tip} side="bottom">
            <button
              type="button"
              onClick={() => applyMelodyStarter(preset)}
              aria-label={`Carregar ideia ${preset.label}`}
              className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[#34D399]/60 hover:text-[#34D399] transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          </AccessibleTooltip>
        ))}
        <span className="ml-auto hidden md:inline text-[10px] font-mono text-[var(--text-secondary)] shrink-0">
          {ROOT_NOTES[rootPitchClass]} {SCALES[scaleId].label}
        </span>
      </div>

      {/* Synth ADSR + Filter + Vibrato Strip (Pro Mode) */}
      {showProSynth && (
      <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] p-2.5 text-[11px] sm:grid-cols-4 lg:grid-cols-8">
        <AccessibleTooltip content="Tempo de ataque até a nota atingir o volume máximo após ser tocada" side="bottom">
          <label className="flex flex-col gap-0.5">
            <span className="text-zinc-400">Attack {synthParams.attack.toFixed(2)}s</span>
            <input
              type="range"
              min={0.005}
              max={1.5}
              step={0.005}
              value={synthParams.attack}
              onChange={(e) => setSynthParams((p) => ({ ...p, attack: Number(e.target.value) }))}
              aria-label="Attack do sintetizador"
              className="accent-emerald-400"
            />
          </label>
        </AccessibleTooltip>
        <AccessibleTooltip content="Tempo que o som leva para cair do pico inicial até o nível de sustentação" side="bottom">
          <label className="flex flex-col gap-0.5">
            <span className="text-zinc-400">Decay {synthParams.decay.toFixed(2)}s</span>
            <input
              type="range"
              min={0.02}
              max={1.5}
              step={0.01}
              value={synthParams.decay}
              onChange={(e) => setSynthParams((p) => ({ ...p, decay: Number(e.target.value) }))}
              aria-label="Decay do sintetizador"
              className="accent-emerald-400"
            />
          </label>
        </AccessibleTooltip>
        <AccessibleTooltip content="Volume contínuo mantido enquanto a nota permanece pressionada" side="bottom">
          <label className="flex flex-col gap-0.5">
            <span className="text-zinc-400">Sustain {Math.round(synthParams.sustain * 100)}%</span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.02}
              value={synthParams.sustain}
              onChange={(e) => setSynthParams((p) => ({ ...p, sustain: Number(e.target.value) }))}
              aria-label="Sustain do sintetizador"
              className="accent-emerald-400"
            />
          </label>
        </AccessibleTooltip>
        <AccessibleTooltip content="Cauda sonora depois que a nota é solta" side="bottom">
          <label className="flex flex-col gap-0.5">
            <span className="text-zinc-400">Release {synthParams.release.toFixed(2)}s</span>
            <input
              type="range"
              min={0.02}
              max={2.5}
              step={0.02}
              value={synthParams.release}
              onChange={(e) => setSynthParams((p) => ({ ...p, release: Number(e.target.value) }))}
              aria-label="Release do sintetizador"
              className="accent-emerald-400"
            />
          </label>
        </AccessibleTooltip>
        <AccessibleTooltip content="Modo do filtro: Lowpass corta agudos; Highpass corta graves" side="bottom">
          <label className="flex flex-col gap-0.5">
            <span className="text-zinc-400">Filtro</span>
            <select
              value={synthParams.filterType}
              onChange={(e) =>
                setSynthParams((p) => ({
                  ...p,
                  filterType: e.target.value as 'lowpass' | 'highpass',
                }))
              }
              aria-label="Tipo de filtro do sintetizador"
              className="rounded border border-zinc-700 bg-zinc-950 px-1 py-0.5 text-[11px]"
            >
              <option value="lowpass">Lowpass</option>
              <option value="highpass">Highpass</option>
            </select>
          </label>
        </AccessibleTooltip>
        <AccessibleTooltip content="Frequência de corte do filtro para abrir ou fechar o brilho do som" side="bottom">
          <label className="flex flex-col gap-0.5">
            <span className="text-zinc-400">Cutoff {Math.round(synthParams.filterFreq)}Hz</span>
            <input
              type="range"
              min={120}
              max={12000}
              step={20}
              value={synthParams.filterFreq}
              onChange={(e) => setSynthParams((p) => ({ ...p, filterFreq: Number(e.target.value) }))}
              aria-label="Frequência de corte do filtro"
              className="accent-emerald-400"
            />
          </label>
        </AccessibleTooltip>
        <AccessibleTooltip content="Ressonância (ênfase) aplicada exatamente na frequência de corte do filtro" side="bottom">
          <label className="flex flex-col gap-0.5">
            <span className="text-zinc-400">Res Q {synthParams.filterQ.toFixed(1)}</span>
            <input
              type="range"
              min={0.5}
              max={14}
              step={0.1}
              value={synthParams.filterQ}
              onChange={(e) => setSynthParams((p) => ({ ...p, filterQ: Number(e.target.value) }))}
              aria-label="Ressonância Q do filtro"
              className="accent-emerald-400"
            />
          </label>
        </AccessibleTooltip>
        <AccessibleTooltip content="Oscilação expressiva de afinação (em cents) ao sustentar notas" side="bottom">
          <label className="flex flex-col gap-0.5">
            <span className="text-zinc-400">Vibrato {Math.round(synthParams.vibratoDepth)}c</span>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={synthParams.vibratoDepth}
              onChange={(e) =>
                setSynthParams((p) => ({
                  ...p,
                  vibratoDepth: Number(e.target.value),
                  vibratoRate: p.vibratoRate || 5,
                }))
              }
              aria-label="Profundidade do vibrato"
              className="accent-emerald-400"
            />
          </label>
        </AccessibleTooltip>
      </div>
      )}

      {/* Piano Roll Grid (sem scroll vertical — todas as teclas sempre visíveis) */}
      <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]">
        <div className="min-w-[720px]">
          {PITCHES.map((midi) => {
            const pc = ((midi % 12) + 12) % 12;
            const isBlack = [1, 3, 6, 8, 10].includes(pc);
            const inScale = scalePitchClasses.has(pc);
            const isRoot = pc === rootPitchClass;
            const degreeLabel = getScaleDegreeLabel(midi, rootPitchClass, scaleId);
            const isKeyActive = activeKeys.has(midi);

            return (
              <div key={midi} className="flex h-6 sm:h-5 border-b border-zinc-900/80">
                {/* Piano key with visual scale degree guide */}
                <AccessibleTooltip
                  content={
                    degreeLabel
                      ? `Nota ${midiToName(midi)} · Grau ${degreeLabel} da escala (${isRoot ? 'Tônica' : 'na escala'})`
                      : `Nota ${midiToName(midi)} (fora da escala atual)`
                  }
                  side="right"
                >
                  <button
                    type="button"
                    onMouseDown={() => getSynth().noteOn(midi, 0.85, synthParams)}
                    onMouseUp={() => getSynth().noteOff(midi)}
                    onMouseLeave={() => getSynth().noteOff(midi)}
                    aria-label={`Tecla ${midiToName(midi)}${degreeLabel ? ` grau ${degreeLabel}` : ''}`}
                    className={`flex w-16 shrink-0 items-center justify-between border-r border-zinc-800 px-1.5 text-[10px] font-mono cursor-pointer ${
                      isKeyActive
                        ? 'bg-[#34D399] text-zinc-950 font-semibold'
                        : isRoot
                          ? 'bg-[#34D399]/20 text-[#34D399] font-semibold'
                          : isBlack
                            ? 'bg-zinc-900 text-zinc-400'
                            : 'bg-zinc-800/80 text-zinc-200'
                    }`}
                  >
                    <span>{midiToName(midi)}</span>
                    {degreeLabel && (
                      <span
                        className={`text-[9px] font-mono ${
                          isRoot ? 'text-[#34D399] font-bold' : 'text-emerald-300/65'
                        }`}
                      >
                        {degreeLabel}
                      </span>
                    )}
                  </button>
                </AccessibleTooltip>

                {/* Step cells */}
                <div className="relative grid flex-1 grid-cols-32">
                  {Array.from({ length: TOTAL_STEPS }, (_, step) => {
                    const noteAtCell = notes.find(
                      (n) =>
                        n.midi === midi &&
                        step >= n.startStep &&
                        step < n.startStep + n.durationSteps
                    );
                    const isStart = noteAtCell?.startStep === step;
                    const isBeat = step % 4 === 0;
                    const isPlayhead = playheadStep === step;

                    return (
                      <button
                        key={step}
                        type="button"
                        onClick={() => handleCellClick(midi, step)}
                        aria-label={
                          noteAtCell
                            ? `Remover ${midiToName(midi)} no passo ${step + 1}`
                            : `Inserir ${midiToName(midi)} no passo ${step + 1}`
                        }
                        className={`h-full border-r transition-colors cursor-pointer ${
                          isBeat ? 'border-zinc-700/80' : 'border-zinc-900/60'
                        } ${
                          noteAtCell
                            ? isStart
                              ? 'bg-[#34D399] hover:bg-emerald-300'
                              : 'bg-emerald-500/75 hover:bg-emerald-400'
                            : isPlayhead
                              ? 'bg-emerald-500/20'
                              : isRoot
                                ? 'bg-emerald-500/[0.08] hover:bg-emerald-500/15'
                                : inScale
                                  ? 'bg-zinc-900/55 hover:bg-zinc-800/85'
                                  : 'bg-zinc-950/95 hover:bg-zinc-900/60 opacity-75'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Velocity Bar Editor */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)]/50 p-2">
        <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
          <AccessibleTooltip content="Controla a força com que cada nota é tocada (mais alto = mais intenso)" side="top">
            <span className="flex items-center gap-1 cursor-help">
              <Wand2 className="h-3 w-3 text-[#34D399]" />
              Velocity por Step
            </span>
          </AccessibleTooltip>
          <span className="font-mono tabular-nums">{notes.length} notas</span>
        </div>
        <div className="flex h-12 items-end gap-0.5 pl-16">
          {Array.from({ length: TOTAL_STEPS }, (_, step) => {
            const stepNotes = notes.filter((n) => n.startStep === step);
            const avgVel =
              stepNotes.length > 0
                ? stepNotes.reduce((acc, n) => acc + n.velocity, 0) / stepNotes.length
                : 0;
            return (
              <div
                key={step}
                role="slider"
                aria-label={`Intensidade do passo ${step + 1}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(avgVel * 100)}
                onClick={(e) => {
                  if (stepNotes.length === 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = 1 - (e.clientY - rect.top) / rect.height;
                  handleVelocityChange(step, ratio);
                }}
                className="flex h-full flex-1 cursor-pointer items-end rounded-t bg-zinc-950/80 p-[1px]"
              >
                <div
                  className={`w-full rounded-t transition-all ${
                    playheadStep === step ? 'bg-emerald-300' : 'bg-[#34D399]/75'
                  }`}
                  style={{ height: `${Math.round(avgVel * 100)}%` }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
