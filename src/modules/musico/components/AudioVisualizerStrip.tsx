import { useEffect, useRef, useState } from 'react';
import { Square, Volume2, VolumeX } from 'lucide-react';
import { IconButton, RangeSlider } from '../../../shared/ui';
import {
  AUDIO_OWNER_LABELS,
  MusicAudioHub,
  type MusicAudioOwner,
} from '../engine/audioHub';

export interface AudioVisualizerStripProps {
  className?: string;
}

/**
 * Compact master audio strip with live Canvas 2D waveform, dB/peak meter,
 * active playback source badge, master volume slider, and panic-stop button.
 * Automatically stops its requestAnimationFrame loop when idle or unmounted.
 */
export function AudioVisualizerStrip({ className = '' }: AudioVisualizerStripProps) {
  const [activeOwner, setActiveOwner] = useState<MusicAudioOwner | null>(() =>
    MusicAudioHub.getActiveOwner()
  );
  const [masterVol, setMasterVol] = useState<number>(() => MusicAudioHub.getMasterVolume());
  const [dbText, setDbText] = useState<string>('-∞ dB');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const meterFillRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const waveBufRef = useRef<Uint8Array<ArrayBuffer>>(new Uint8Array(new ArrayBuffer(1024)));

  useEffect(() => {
    const sync = () => {
      setActiveOwner(MusicAudioHub.getActiveOwner());
      setMasterVol(MusicAudioHub.getMasterVolume());
    };
    sync();
    return MusicAudioHub.subscribe(sync);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) return;

    const drawFlat = () => {
      const w = canvas.width;
      const h = canvas.height;
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      g.lineWidth = 1.25;
      g.beginPath();
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
      if (meterFillRef.current) {
        meterFillRef.current.style.width = '0%';
      }
      setDbText('-∞ dB');
    };

    if (!activeOwner) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      drawFlat();
      return;
    }

    let frameCount = 0;
    const cachedAccent =
      getComputedStyle(canvas).getPropertyValue('--accent-primary').trim() || '#34D399';
    const renderFrame = () => {
      const w = canvas.width;
      const h = canvas.height;
      const buf = waveBufRef.current;
      const live = MusicAudioHub.getWaveform(buf);
      const peak = MusicAudioHub.getPeakLevel();

      g.clearRect(0, 0, w, h);

      // Subtle center baseline
      g.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();

      // Waveform trace
      g.strokeStyle = live ? cachedAccent : 'rgba(148, 163, 184, 0.35)';
      g.lineWidth = 1.5;
      g.beginPath();

      const sliceWidth = w / buf.length;
      let x = 0;
      for (let i = 0; i < buf.length; i += 2) {
        const v = buf[i] / 128.0;
        const y = (v * h) / 2;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
        x += sliceWidth * 2;
      }
      g.stroke();

      if (meterFillRef.current) {
        meterFillRef.current.style.width = `${Math.round(peak * 100)}%`;
      }

      frameCount += 1;
      if (frameCount % 6 === 0) {
        if (peak <= 0.002) {
          setDbText('-∞ dB');
        } else {
          const db = Math.max(-60, Math.round(20 * Math.log10(peak)));
          setDbText(`${db} dB`);
        }
      }

      rafRef.current = requestAnimationFrame(renderFrame);
    };

    rafRef.current = requestAnimationFrame(renderFrame);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [activeOwner]);

  const volPercent = Math.round(masterVol * 100);

  return (
    <div
      className={`h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-3 shrink-0 ${className}`}
    >
      {/* Active source badge */}
      <div className="flex items-center gap-1.5 min-w-0 shrink-0">
        <span
          className={`w-2 h-2 rounded-full transition-colors ${
            activeOwner
              ? 'bg-[var(--accent-primary)] animate-pulse'
              : 'bg-[var(--text-secondary)]/35'
          }`}
        />
        <span className="text-[11px] font-medium text-[var(--text-primary)] truncate max-w-[110px]">
          {activeOwner ? AUDIO_OWNER_LABELS[activeOwner] : 'Em espera'}
        </span>
      </div>

      {/* Live Canvas 2D waveform */}
      <div className="flex-1 min-w-[96px] h-6 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 overflow-hidden flex items-center px-1">
        <canvas
          ref={canvasRef}
          width={240}
          height={22}
          className="w-full h-full block"
          aria-label="Forma de onda master"
        />
      </div>

      {/* dB / peak level bar */}
      <div className="hidden sm:flex items-center gap-1.5 w-28 shrink-0">
        <div className="flex-1 h-1.5 rounded-full bg-[var(--border-subtle)] overflow-hidden">
          <div
            ref={meterFillRef}
            className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-75"
            style={{ width: '0%' }}
          />
        </div>
        <span className="text-[10px] font-mono text-[var(--text-secondary)] w-11 text-right tabular-nums">
          {dbText}
        </span>
      </div>

      {/* Master volume slider */}
      <div className="hidden md:flex items-center gap-1.5 w-32 shrink-0">
        <IconButton
          size="xs"
          variant="ghost"
          label={masterVol === 0 ? 'Ativar som master' : 'Silenciar master'}
          onClick={() => MusicAudioHub.setMasterVolume(masterVol === 0 ? 0.85 : 0)}
        >
          {masterVol === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </IconButton>
        <RangeSlider
          aria-label="Volume master do módulo Músico"
          min={0}
          max={100}
          step={1}
          value={volPercent}
          resetValue={85}
          onReset={(v) => MusicAudioHub.setMasterVolume(v / 100)}
          onChange={(e) => MusicAudioHub.setMasterVolume(Number(e.target.value) / 100)}
          className="flex-1"
        />
      </div>

      {/* Panic-stop button */}
      <IconButton
        size="xs"
        variant={activeOwner ? 'danger' : 'ghost'}
        label="Parar todo áudio (Panic Stop)"
        tooltip="Parar todo áudio ativo"
        disabled={!activeOwner}
        onClick={() => MusicAudioHub.stopAll()}
      >
        <Square className="w-3 h-3 fill-current" />
      </IconButton>
    </div>
  );
}
