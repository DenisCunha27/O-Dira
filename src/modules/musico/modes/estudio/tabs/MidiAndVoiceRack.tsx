import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Piano, Radio } from 'lucide-react';
import {
  connectWebMidi,
  LiveVoiceFxProcessor,
  playFmWavetableNote,
  type FmSynthParams,
  type MidiDeviceInfo,
  type MidiNoteEvent,
  type VoiceFxParams,
} from '../../../engine/midiAndVoiceEngine';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { MusicAudioHub } from '../../../engine/audioHub';

export interface MidiAndVoiceRackProps {
  mode?: 'daw' | 'voice';
  onMidiNoteRecorded?: (ev: MidiNoteEvent) => void;
  onNotify?: (msg: string) => void;
}

export function MidiAndVoiceRack({
  mode = 'daw',
  onMidiNoteRecorded,
  onNotify,
}: MidiAndVoiceRackProps) {
  const [devices, setDevices] = useState<MidiDeviceInfo[]>([]);
  const [lastNote, setLastNote] = useState<string>('—');
  const [fmParams, setFmParams] = useState<FmSynthParams>({
    fmRatio: 2.0,
    fmDepth: 120,
    wavetableHarmonics: 5,
    attackSec: 0.015,
    releaseSec: 0.25,
  });

  const [voiceFx, setVoiceFx] = useState<VoiceFxParams>({
    enabled: false,
    formantFreqHz: 1100,
    ringModFreqHz: 0,
    ringModMix: 0.45,
    echoDelaySec: 0.28,
    echoFeedback: 0.35,
    outputGain: 0.85,
  });

  const voiceProcRef = useRef<LiveVoiceFxProcessor | null>(null);
  const fmParamsRef = useRef(fmParams);
  fmParamsRef.current = fmParams;
  const onMidiNoteRecordedRef = useRef(onMidiNoteRecorded);
  onMidiNoteRecordedRef.current = onMidiNoteRecorded;

  const [midiConnected, setMidiConnected] = useState(false);
  const [midiConnecting, setMidiConnecting] = useState(false);
  const midiCleanupRef = useRef<(() => void) | null>(null);
  const isFirefox =
    typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent || '');

  useEffect(() => {
    return () => {
      midiCleanupRef.current?.();
      midiCleanupRef.current = null;
    };
  }, []);

  const handleConnectMidiClick = async () => {
    if (midiConnecting) return;
    setMidiConnecting(true);
    try {
      midiCleanupRef.current?.();
      const cleanup = await connectWebMidi(setDevices, (ev) => {
        if (ev.type === 'noteon') {
          setLastNote(`MIDI ${ev.note} (${Math.round(ev.velocity * 100)}%)`);
          const ctx = MusicAudioHub.getContext();
          playFmWavetableNote(ctx, ev.note, ev.velocity, fmParamsRef.current);
          onMidiNoteRecordedRef.current?.(ev);
        }
      });
      midiCleanupRef.current = cleanup;
      setMidiConnected(true);
      onNotify?.(
        'Web MIDI ativado! Dica: teclados Bluetooth MIDI podem ter latência de 10–30 ms; prefira cabo USB para gravação precisa.'
      );
    } finally {
      setMidiConnecting(false);
    }
  };

  useEffect(() => {
    voiceProcRef.current?.update(voiceFx);
  }, [voiceFx]);

  useEffect(() => {
    return () => {
      voiceProcRef.current?.stop();
    };
  }, []);

  const toggleVoiceFx = async () => {
    if (voiceFx.enabled) {
      voiceProcRef.current?.stop();
      setVoiceFx((p) => ({ ...p, enabled: false }));
      return;
    }
    if (!voiceProcRef.current) voiceProcRef.current = new LiveVoiceFxProcessor();
    const ok = await voiceProcRef.current.start({ ...voiceFx, enabled: true }, () => {
      setVoiceFx((p) => (p.enabled ? { ...p, enabled: false } : p));
    });
    if (ok) {
      setVoiceFx((p) => ({ ...p, enabled: true }));
      onNotify?.('Rack de Voz ao Vivo ativado (use fones para evitar microfonia).');
    } else {
      onNotify?.('Microfone indisponível ou permissão negada.');
    }
  };

  return (
    <div className="px-3 py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)]/90 flex flex-wrap items-center justify-between gap-3 text-[11px]">
      {mode === 'daw' && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--cg-accent)]">
            <Piano className="w-3.5 h-3.5" /> Web MIDI & FM Synth
          </span>
          <AccessibleTooltip
            content="Conecta teclado ou controlador USB/Bluetooth via Web MIDI para tocar o sintetizador FM em tempo real"
            side="bottom"
          >
            <button
              type="button"
              onClick={() => void handleConnectMidiClick()}
              disabled={midiConnecting}
              aria-label="Conectar teclado ou controlador MIDI"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border border-[var(--cg-accent)]/50 bg-[var(--cg-accent)]/15 text-[var(--cg-accent)] hover:bg-[var(--cg-accent)]/25 transition cursor-pointer disabled:opacity-50"
            >
              {midiConnecting
                ? 'Conectando...'
                : midiConnected
                  ? 'Reconectar Teclado MIDI'
                  : 'Conectar Teclado MIDI'}
            </button>
          </AccessibleTooltip>
          <span className="px-2 py-0.5 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] font-mono text-[10px] text-[var(--cg-ink-muted)]">
            {devices.length > 0 ? `${devices[0].name} (${devices.length})` : 'Aguardando MIDI'} · {lastNote}
          </span>
          <AccessibleTooltip
            content="Bluetooth MIDI adiciona 10–30 ms de latência; prefira cabo USB MIDI para gravação com precisão rítmica"
            side="bottom"
          >
            <span
              tabIndex={0}
              className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-400/30 text-[10px] text-amber-200 cursor-help"
            >
              BT MIDI: latência 10–30 ms
            </span>
          </AccessibleTooltip>
          {isFirefox && (
            <AccessibleTooltip
              content="No Firefox, autorize o Site Permission Add-On exibido ao conectar seu dispositivo MIDI"
              side="bottom"
            >
              <span
                tabIndex={0}
                className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-400/30 text-[10px] text-sky-200 cursor-help"
              >
                Firefox: aceite o Site Permission Add-On para Web MIDI
              </span>
            </AccessibleTooltip>
          )}
          <AccessibleTooltip
            content="Razão de frequência entre moduladora e portadora na síntese FM (altera os harmônicos do timbre)"
            side="bottom"
          >
            <label className="inline-flex items-center gap-1 text-[10px] text-[var(--cg-ink-muted)]">
              FM Ratio
              <input
                type="range"
                min={0.5}
                max={6}
                step={0.5}
                value={fmParams.fmRatio}
                onChange={(e) => setFmParams((p) => ({ ...p, fmRatio: parseFloat(e.target.value) }))}
                aria-label="Razão FM do sintetizador MIDI"
                className="w-16 accent-[var(--cg-accent)]"
              />
            </label>
          </AccessibleTooltip>
          <AccessibleTooltip
            content="Intensidade da modulação FM aplicada ao oscilador principal"
            side="bottom"
          >
            <label className="inline-flex items-center gap-1 text-[10px] text-[var(--cg-ink-muted)]">
              Depth
              <input
                type="range"
                min={0}
                max={400}
                step={10}
                value={fmParams.fmDepth}
                onChange={(e) => setFmParams((p) => ({ ...p, fmDepth: parseFloat(e.target.value) }))}
                aria-label="Profundidade de modulação FM"
                className="w-16 accent-[var(--cg-accent)]"
              />
            </label>
          </AccessibleTooltip>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <AccessibleTooltip content="Ativa processamento ao vivo do microfone com efeitos de formante, ring modulator e eco" side="bottom">
          <button
            type="button"
            onClick={() => void toggleVoiceFx()}
            aria-label="Ativar ou desativar efeitos de voz ao vivo"
            aria-pressed={voiceFx.enabled}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border transition ${
              voiceFx.enabled
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
            }`}
          >
            {voiceFx.enabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            <span>Voice FX</span>
          </button>
        </AccessibleTooltip>

        <AccessibleTooltip content="Frequência central do filtro de formantes (muda o timbre vocal entre grave e metálico)" side="bottom">
          <label className="inline-flex items-center gap-1 text-[10px] text-[var(--cg-ink-muted)]">
            Formant
            <input
              type="range"
              min={400}
              max={2600}
              step={50}
              value={voiceFx.formantFreqHz}
              onChange={(e) =>
                setVoiceFx((p) => ({ ...p, formantFreqHz: parseFloat(e.target.value) }))
              }
              aria-label="Frequência Formant da voz"
              className="w-16 accent-[var(--cg-accent)]"
            />
          </label>
        </AccessibleTooltip>

        <AccessibleTooltip content="Modulação em anel (Ring Modulator) para timbre robótico ou experimental (0 Hz desliga)" side="bottom">
          <label className="inline-flex items-center gap-1 text-[10px] text-[var(--cg-ink-muted)]">
            <Radio className="w-3 h-3" /> Ring
            <input
              type="range"
              min={0}
              max={160}
              step={5}
              value={voiceFx.ringModFreqHz}
              onChange={(e) =>
                setVoiceFx((p) => ({ ...p, ringModFreqHz: parseFloat(e.target.value) }))
              }
              aria-label="Frequência do Ring Modulator"
              className="w-16 accent-[var(--cg-accent)]"
            />
          </label>
        </AccessibleTooltip>

        <AccessibleTooltip content="Quantidade de repetições (feedback) do eco aplicado à voz ao vivo" side="bottom">
          <label className="inline-flex items-center gap-1 text-[10px] text-[var(--cg-ink-muted)]">
            Eco
            <input
              type="range"
              min={0}
              max={0.75}
              step={0.05}
              value={voiceFx.echoFeedback}
              onChange={(e) =>
                setVoiceFx((p) => ({ ...p, echoFeedback: parseFloat(e.target.value) }))
              }
              aria-label="Feedback do eco na voz"
              className="w-16 accent-[var(--cg-accent)]"
            />
          </label>
        </AccessibleTooltip>
      </div>
    </div>
  );
}
