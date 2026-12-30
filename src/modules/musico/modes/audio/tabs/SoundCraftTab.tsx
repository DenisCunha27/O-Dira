import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  Activity,
  AudioLines,
  Download,
  Mic,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Scissors,
  Square,
  Trash2,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { StudioAudioTrackMeta, StudioProject } from '../../../../../core/types/vault';
import { encodePcmToWav, formatDuration } from '../../../../../shared/utils/craftLogic';
import { deleteBlob, getBlob, saveBlob, triggerBlobDownload } from '../../../../../core/store/blobDb';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { useContextMenu } from '../../../../../shared/ui/ContextMenu';
import { AccessibleTooltip, Button, IconButton, RangeSlider } from '../../../../../shared/ui';
import { MusicAudioHub } from '../../../engine/audioHub';

interface SoundCraftTabProps {
  project: StudioProject;
  onUpdate: (patch: Partial<StudioProject>) => void;
  onSendToDaw?: (payload: { title: string; blob: Blob; duration: number; bpm: number }) => void;
  onNotify: (msg: string) => void;
}

/**
 * Renders a StudioAudioTrackMeta (with trim, speed, gain, fade in/out, and 3-band EQ)
 * into a fresh WAV Blob so saved Album tracks & SFX preserve every studio edit.
 */
export async function renderStudioTrackToWav(
  blobId: string,
  track: StudioAudioTrackMeta
): Promise<{ blob: Blob; duration: number } | null> {
  const srcBlob = await getBlob(blobId);
  if (!srcBlob) return null;
  const arr = await srcBlob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodeCtx = new AudioCtx();
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await decodeCtx.decodeAudioData(arr.slice(0));
  } finally {
    void decodeCtx.close().catch(() => {});
  }
  const sr = audioBuffer.sampleRate;
  const safeStart = Math.max(0, Math.min(audioBuffer.duration - 0.05, track.trimStart));
  const safeEnd = Math.max(safeStart + 0.05, Math.min(audioBuffer.duration, track.trimEnd));
  const rawSpan = Math.max(0.05, safeEnd - safeStart);
  const safeSpeed = Math.max(0.5, Math.min(2, track.speed || 1));
  const outDuration = Math.max(0.05, rawSpan / safeSpeed);
  const frameCount = Math.max(1, Math.round(outDuration * sr));

  const offline = new OfflineAudioContext(audioBuffer.numberOfChannels, frameCount, sr);
  const src = offline.createBufferSource();
  src.buffer = audioBuffer;
  src.playbackRate.value = safeSpeed;

  const low = offline.createBiquadFilter();
  low.type = 'lowshelf';
  low.frequency.value = 180;
  low.gain.value = track.eqLow;

  const mid = offline.createBiquadFilter();
  mid.type = 'peaking';
  mid.frequency.value = 1200;
  mid.gain.value = track.eqMid;

  const high = offline.createBiquadFilter();
  high.type = 'highshelf';
  high.frequency.value = 5000;
  high.gain.value = track.eqHigh;

  const gain = offline.createGain();
  if (track.fadeIn > 0) {
    gain.gain.setValueAtTime(0.001, 0);
    gain.gain.linearRampToValueAtTime(track.gain, Math.min(track.fadeIn, outDuration * 0.5));
  } else {
    gain.gain.setValueAtTime(track.gain, 0);
  }
  if (track.fadeOut > 0) {
    const fStart = Math.max(0, outDuration - Math.min(track.fadeOut, outDuration * 0.5));
    gain.gain.setValueAtTime(track.gain, fStart);
    gain.gain.linearRampToValueAtTime(0.001, outDuration);
  }

  src.connect(low).connect(mid).connect(high).connect(gain).connect(offline.destination);
  src.start(0, safeStart, rawSpan);
  const rendered = await offline.startRendering();
  const channels: Float32Array[] = [];
  for (let c = 0; c < rendered.numberOfChannels; c++) {
    channels.push(rendered.getChannelData(c));
  }
  const wav = encodePcmToWav(channels, rendered.sampleRate);
  return {
    blob: new Blob([wav], { type: 'audio/wav' }),
    duration: Number(outDuration.toFixed(2)),
  };
}

export function SoundCraftTab({ project, onUpdate, onSendToDaw, onNotify }: SoundCraftTabProps) {
  const { openMenu } = useContextMenu();
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [waveZoom, setWaveZoom] = useState(1);
  const [hoverMode, setHoverMode] = useState<
    'scrub' | 'trimStart' | 'trimEnd' | 'fadeIn' | 'fadeOut'
  >('scrub');
  const [history, setHistory] = useState<StudioAudioTrackMeta[]>([]);

  const fileRef = useRef<HTMLInputElement>(null);
  const waveRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const liveNodesRef = useRef<{
    gain: GainNode;
    low: BiquadFilterNode;
    mid: BiquadFilterNode;
    high: BiquadFilterNode;
  } | null>(null);
  const rafRef = useRef<number>(0);
  const lastClockRef = useRef<number>(0);
  const playheadRef = useRef<number>(0);
  const liveSpeedRef = useRef<number>(1);
  const liveLoopRef = useRef<boolean>(false);
  const liveTrimRef = useRef<{ start: number; end: number }>({ start: 0, end: 1 });
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef<boolean>(true);
  const waveDragRef = useRef<'scrub' | 'trimStart' | 'trimEnd' | 'fadeIn' | 'fadeOut' | null>(null);

  const track = project.audioTrack;
  liveSpeedRef.current = track?.speed ?? 1;
  liveLoopRef.current = Boolean(track?.loop);
  liveTrimRef.current = {
    start: track?.trimStart ?? 0,
    end: track?.trimEnd ?? audioBuffer?.duration ?? 1,
  };

  const ensureAudioCtx = () => {
    const shared = MusicAudioHub.getContext();
    ctxRef.current = shared;
    return shared;
  };

  const stopPlayback = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // ignore already-stopped nodes
      }
      sourceRef.current = null;
    }
    if (liveNodesRef.current) {
      try {
        liveNodesRef.current.low.disconnect();
        liveNodesRef.current.mid.disconnect();
        liveNodesRef.current.high.disconnect();
        liveNodesRef.current.gain.disconnect();
      } catch {
        // ignore
      }
      liveNodesRef.current = null;
    }
    setPlaying(false);
    if (MusicAudioHub.getActiveOwner() === 'soundcraft') {
      MusicAudioHub.stopOwner('soundcraft');
    }
  }, []);

  // Strict cleanup of AudioBufferSourceNode, live DSP nodes, MediaRecorder, MediaStream tracks & RAF on unmount
  useEffect(() => {
    mountedRef.current = true;
    const unregister = MusicAudioHub.registerCleanup('soundcraft', () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      if (sourceRef.current) {
        try {
          sourceRef.current.onended = null;
          sourceRef.current.stop();
          sourceRef.current.disconnect();
        } catch {
          // ignore
        }
        sourceRef.current = null;
      }
      if (liveNodesRef.current) {
        try {
          liveNodesRef.current.low.disconnect();
          liveNodesRef.current.mid.disconnect();
          liveNodesRef.current.high.disconnect();
          liveNodesRef.current.gain.disconnect();
        } catch {
          // ignore
        }
        liveNodesRef.current = null;
      }
      if (mountedRef.current) {
        setPlaying(false);
      }
    });
    return () => {
      mountedRef.current = false;
      unregister();
      stopPlayback();
      if (recorderRef.current) {
        try {
          recorderRef.current.ondataavailable = null;
          recorderRef.current.onstop = null;
          if (recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
        } catch {
          // ignore
        }
        recorderRef.current = null;
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      ctxRef.current = null;
    };
  }, [stopPlayback]);

  // Apply real-time gain / EQ / pitch-speed / loop tweaks while playing
  useEffect(() => {
    if (!playing || !track || !liveNodesRef.current) return;
    const { gain, low, mid, high } = liveNodesRef.current;
    const now = ctxRef.current?.currentTime ?? 0;
    gain.gain.setTargetAtTime(track.gain, now, 0.02);
    low.gain.setTargetAtTime(track.eqLow, now, 0.02);
    mid.gain.setTargetAtTime(track.eqMid, now, 0.02);
    high.gain.setTargetAtTime(track.eqHigh, now, 0.02);
    if (sourceRef.current) {
      sourceRef.current.playbackRate.setTargetAtTime(track.speed, now, 0.02);
      sourceRef.current.loop = track.loop;
      sourceRef.current.loopStart = track.trimStart;
      sourceRef.current.loopEnd = Math.max(track.trimStart + 0.05, track.trimEnd);
    }
  }, [
    playing,
    track?.gain,
    track?.eqLow,
    track?.eqMid,
    track?.eqHigh,
    track?.speed,
    track?.loop,
    track?.trimStart,
    track?.trimEnd,
    track,
  ]);

  // Load saved blob
  useEffect(() => {
    let active = true;
    stopPlayback();
    if (!track?.blobId) {
      setAudioBuffer(null);
      return;
    }
    (async () => {
      const blob = await getBlob(track.blobId!);
      if (!blob || !active || !mountedRef.current) return;
      const arr = await blob.arrayBuffer();
      if (!active || !mountedRef.current) return;
      const actx = ensureAudioCtx();
      const decoded = await actx.decodeAudioData(arr.slice(0));
      if (active && mountedRef.current) {
        setAudioBuffer(decoded);
        const startPos = track.trimStart || 0;
        playheadRef.current = startPos;
        setPlayhead(startPos);
      }
    })().catch(() => {
      if (active && mountedRef.current) setAudioBuffer(null);
    });
    return () => {
      active = false;
      stopPlayback();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.blobId]);

  // Draw waveform canvas with trim handles & interactive Fade-In / Fade-Out curves
  useEffect(() => {
    const canvas = waveRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0E1116';
    ctx.fillRect(0, 0, w, h);

    // Subtle center line
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (!audioBuffer || !track) return;
    const data = audioBuffer.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / w));
    const mid = h / 2;

    const dur = Math.max(0.01, audioBuffer.duration);
    const startX = (track.trimStart / dur) * w;
    const endX = (track.trimEnd / dur) * w;
    const trimSpanSec = Math.max(0.05, track.trimEnd - track.trimStart);
    const maxFadeSrcSec = trimSpanSec * 0.5;
    const fadeInSrcSec = Math.min(maxFadeSrcSec, Math.max(0, track.fadeIn * track.speed));
    const fadeOutSrcSec = Math.min(maxFadeSrcSec, Math.max(0, track.fadeOut * track.speed));
    const fadeInEndX = startX + (fadeInSrcSec / dur) * w;
    const fadeOutStartX = endX - (fadeOutSrcSec / dur) * w;

    for (let x = 0; x < w; x++) {
      let min = 1;
      let max = -1;
      const base = x * step;
      for (let i = 0; i < step && base + i < data.length; i++) {
        const v = data[base + i];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const inRange = x >= startX && x <= endX;
      // Preview effective fade envelope directly on waveform bars
      let fadeFactor = 1;
      if (inRange && fadeInEndX > startX && x < fadeInEndX) {
        fadeFactor *= Math.max(0.05, (x - startX) / (fadeInEndX - startX));
      }
      if (inRange && fadeOutStartX < endX && x > fadeOutStartX) {
        fadeFactor *= Math.max(0.05, (endX - x) / (endX - fadeOutStartX));
      }
      ctx.fillStyle = inRange ? '#F472B6' : 'rgba(100,116,139,0.28)';
      const ampScale = Math.min(1.25, track.gain) * fadeFactor;
      const yTop = mid - max * mid * 0.88 * ampScale;
      const yBot = mid - min * mid * 0.88 * ampScale;
      ctx.fillRect(x, Math.max(2, yTop), 1.5, Math.max(2, yBot - yTop));
    }

    // Active trimmed region highlight
    ctx.fillStyle = 'rgba(244,114,182,0.12)';
    ctx.fillRect(startX, 0, Math.max(0, endX - startX), h);

    // Shaded triangular Fade-In overlay + curve line
    if (fadeInEndX > startX + 1) {
      ctx.save();
      ctx.fillStyle = 'rgba(249,168,212,0.18)';
      ctx.beginPath();
      ctx.moveTo(startX, 0);
      ctx.lineTo(fadeInEndX, 0);
      ctx.lineTo(startX, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#F9A8D4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(startX, h);
      ctx.lineTo(fadeInEndX, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Shaded triangular Fade-Out overlay + curve line
    if (fadeOutStartX < endX - 1) {
      ctx.save();
      ctx.fillStyle = 'rgba(249,168,212,0.18)';
      ctx.beginPath();
      ctx.moveTo(fadeOutStartX, 0);
      ctx.lineTo(endX, 0);
      ctx.lineTo(endX, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#F9A8D4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fadeOutStartX, 0);
      ctx.lineTo(endX, h);
      ctx.stroke();
      ctx.restore();
    }

    // Trim markers + bottom grab tabs
    ctx.fillStyle = '#EC4899';
    ctx.fillRect(startX, 0, 2.5, h);
    ctx.fillRect(Math.max(0, endX - 2.5), 0, 2.5, h);

    ctx.fillStyle = '#F472B6';
    ctx.fillRect(startX, h - 16, 11, 16);
    ctx.fillRect(Math.max(0, endX - 11), h - 16, 11, 16);

    // Interactive Fade-In / Fade-Out top handles
    const fadeInHandleX = Math.min(endX - 24, Math.max(startX + 13, fadeInEndX));
    const fadeOutHandleX = Math.max(startX + 24, Math.min(endX - 13, fadeOutStartX));

    const drawFadeHandle = (hx: number, active: boolean, label: string) => {
      ctx.save();
      ctx.fillStyle = active ? '#FBCFE8' : '#F472B6';
      ctx.strokeStyle = '#0E1116';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx, 4);
      ctx.lineTo(hx + 7, 11);
      ctx.lineTo(hx, 18);
      ctx.lineTo(hx - 7, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FCE7F3';
      ctx.font = '600 9px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, hx, 29);
      ctx.restore();
    };

    if (endX - startX > 36) {
      drawFadeHandle(
        fadeInHandleX,
        hoverMode === 'fadeIn' || waveDragRef.current === 'fadeIn',
        track.fadeIn > 0 ? `${track.fadeIn.toFixed(1)}s` : 'FI'
      );
      drawFadeHandle(
        fadeOutHandleX,
        hoverMode === 'fadeOut' || waveDragRef.current === 'fadeOut',
        track.fadeOut > 0 ? `${track.fadeOut.toFixed(1)}s` : 'FO'
      );
    }

    // Playhead
    const px = (playhead / dur) * w;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(px - 1, 0, 2, h);
    ctx.beginPath();
    ctx.moveTo(px - 5, 0);
    ctx.lineTo(px + 5, 0);
    ctx.lineTo(px, 7);
    ctx.closePath();
    ctx.fill();
  }, [audioBuffer, hoverMode, playhead, track, waveZoom]);

  const loadAudioBlob = async (blob: Blob, name: string) => {
    if (!mountedRef.current) return;
    try {
      const actx = ensureAudioCtx();
      const arr = await blob.arrayBuffer();
      if (!mountedRef.current) return;
      const decoded = await actx.decodeAudioData(arr.slice(0));
      if (!mountedRef.current) return;
      const blobId = `audio_${project.id}_${Date.now()}`;
      if (track?.blobId) await deleteBlob(track.blobId);
      await saveBlob(blobId, blob);
      if (!mountedRef.current) return;
      const meta: StudioAudioTrackMeta = {
        id: generateId('aud'),
        name,
        blobId,
        duration: decoded.duration,
        trimStart: 0,
        trimEnd: decoded.duration,
        gain: 1,
        fadeIn: 0,
        fadeOut: 0,
        speed: 1,
        eqLow: 0,
        eqMid: 0,
        eqHigh: 0,
        loop: false,
      };
      setAudioBuffer(decoded);
      playheadRef.current = 0;
      setPlayhead(0);
      onUpdate({ audioTrack: meta });
      onNotify(`"${name}" pronto.`);
    } catch {
      if (mountedRef.current) {
        onNotify(`Não foi possível decodificar "${name}". Use MP3, WAV ou OGG válido.`);
      }
    }
  };

  const pushHistory = useCallback(() => {
    if (!track) return;
    setHistory((h) => [...h.slice(-24), { ...track }]);
  }, [track]);

  const undo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    onUpdate({ audioTrack: prev });
  }, [history, onUpdate]);

  const updateTrack = useCallback(
    (patch: Partial<StudioAudioTrackMeta>, record = false) => {
      if (!track) return;
      if (record) pushHistory();
      onUpdate({ audioTrack: { ...track, ...patch } });
    },
    [onUpdate, pushHistory, track]
  );

  // Normalize peak amplitude of decoded AudioBuffer to -1 dBFS (~0.8913) without clipping
  const normalizePeak = useCallback(() => {
    if (!audioBuffer || !track) return;
    const sr = audioBuffer.sampleRate;
    const startIdx = Math.max(0, Math.floor(track.trimStart * sr));
    const endIdx = Math.min(audioBuffer.length, Math.ceil(track.trimEnd * sr));
    let peak = 0;
    for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
      const ch = audioBuffer.getChannelData(c);
      for (let i = startIdx; i < endIdx; i++) {
        const a = Math.abs(ch[i]);
        if (a > peak) peak = a;
      }
    }
    if (peak < 0.001) {
      onNotify('Trecho silencioso — nada para normalizar.');
      return;
    }
    const targetPeakMinus1Db = Math.pow(10, -1 / 20); // -1.0 dBFS ≈ 0.89125
    const rawGain = targetPeakMinus1Db / peak;
    const targetGain = Math.min(2.5, Math.max(0.1, Number(rawGain.toFixed(2))));
    const peakDb = (20 * Math.log10(peak)).toFixed(1);
    updateTrack({ gain: targetGain }, true);
    onNotify(`Ganho normalizado para -1 dBFS (pico ${peakDb} dB → ${Math.round(targetGain * 100)}%).`);
  }, [audioBuffer, onNotify, track, updateTrack]);

  const removeTrack = useCallback(async () => {
    if (!track) return;
    stopPlayback();
    if (track.blobId) await deleteBlob(track.blobId);
    setAudioBuffer(null);
    setHistory([]);
    onUpdate({ audioTrack: undefined });
  }, [onUpdate, stopPlayback, track]);

  const startPlayback = useCallback(() => {
    if (!audioBuffer || !track) return;
    stopPlayback();
    const actx = ensureAudioCtx();
    const src = actx.createBufferSource();
    src.buffer = audioBuffer;
    src.playbackRate.value = track.speed;
    src.loop = track.loop;
    src.loopStart = track.trimStart;
    src.loopEnd = Math.max(track.trimStart + 0.05, track.trimEnd);

    const low = actx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 180;
    low.gain.value = track.eqLow;

    const mid = actx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1200;
    mid.gain.value = track.eqMid;

    const high = actx.createBiquadFilter();
    high.type = 'highshelf';
    high.frequency.value = 5000;
    high.gain.value = track.eqHigh;

    const gainNode = actx.createGain();
    const offset =
      playhead >= track.trimStart && playhead < track.trimEnd ? playhead : track.trimStart;
    const span = Math.max(0.05, (track.trimEnd - offset) / track.speed);
    const now = actx.currentTime;

    if (track.fadeIn > 0 && offset <= track.trimStart + 0.05) {
      gainNode.gain.setValueAtTime(0.001, now);
      gainNode.gain.linearRampToValueAtTime(track.gain, now + Math.min(track.fadeIn, span * 0.5));
    } else {
      gainNode.gain.setValueAtTime(track.gain, now);
    }
    if (track.fadeOut > 0 && !track.loop) {
      const fStart = Math.max(now, now + span - Math.min(track.fadeOut, span * 0.5));
      gainNode.gain.setValueAtTime(track.gain, fStart);
      gainNode.gain.linearRampToValueAtTime(0.001, now + span);
    }

    src.connect(low).connect(mid).connect(high).connect(gainNode).connect(MusicAudioHub.getMasterInput());
    MusicAudioHub.claimPlayback('soundcraft', stopPlayback);
    lastClockRef.current = now;
    playheadRef.current = offset;
    sourceRef.current = src;
    liveNodesRef.current = { gain: gainNode, low, mid, high };
    setPlaying(true);

    if (track.loop) {
      src.start(0, offset);
    } else {
      src.start(0, offset, Math.max(0.05, track.trimEnd - offset));
      src.onended = () => {
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        }
        sourceRef.current = null;
        liveNodesRef.current = null;
        if (mountedRef.current) {
          setPlaying(false);
          playheadRef.current = liveTrimRef.current.start;
          setPlayhead(liveTrimRef.current.start);
        }
        if (MusicAudioHub.getActiveOwner() === 'soundcraft') {
          MusicAudioHub.stopOwner('soundcraft');
        }
      };
    }

    const tick = () => {
      if (!sourceRef.current || !mountedRef.current) return;
      const nowClock = actx.currentTime;
      const dt = Math.max(0, nowClock - lastClockRef.current);
      lastClockRef.current = nowClock;
      const { start, end } = liveTrimRef.current;
      const segLen = Math.max(0.05, end - start);
      const rawNext = playheadRef.current + dt * liveSpeedRef.current;
      const next = liveLoopRef.current
        ? start + ((((rawNext - start) % segLen) + segLen) % segLen)
        : Math.min(end, rawNext);
      playheadRef.current = next;
      setPlayhead(next);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [audioBuffer, playhead, stopPlayback, track]);

  const toggleRecord = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (mediaStreamRef.current === stream) {
          mediaStreamRef.current = null;
        }
        recorderRef.current = null;
        if (!mountedRef.current) return;
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        void loadAudioBlob(blob, `Gravação ${new Date().toLocaleTimeString('pt-BR')}`);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      onNotify('Microfone indisponível neste dispositivo.');
    }
  };

  const handleExportWav = async () => {
    if (!audioBuffer || !track) return;
    const sr = audioBuffer.sampleRate;
    const rawSpan = Math.max(0.05, track.trimEnd - track.trimStart);
    const outDuration = Math.max(0.05, rawSpan / track.speed);
    const frameCount = Math.max(1, Math.round(outDuration * sr));
    const offline = new OfflineAudioContext(audioBuffer.numberOfChannels, frameCount, sr);
    const src = offline.createBufferSource();
    src.buffer = audioBuffer;
    src.playbackRate.value = track.speed;

    const low = offline.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 180;
    low.gain.value = track.eqLow;

    const mid = offline.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1200;
    mid.gain.value = track.eqMid;

    const high = offline.createBiquadFilter();
    high.type = 'highshelf';
    high.frequency.value = 5000;
    high.gain.value = track.eqHigh;

    const gain = offline.createGain();
    if (track.fadeIn > 0) {
      gain.gain.setValueAtTime(0.001, 0);
      gain.gain.linearRampToValueAtTime(track.gain, Math.min(track.fadeIn, outDuration * 0.5));
    } else {
      gain.gain.setValueAtTime(track.gain, 0);
    }
    if (track.fadeOut > 0) {
      const fStart = Math.max(0, outDuration - Math.min(track.fadeOut, outDuration * 0.5));
      gain.gain.setValueAtTime(track.gain, fStart);
      gain.gain.linearRampToValueAtTime(0.001, outDuration);
    }

    src.connect(low).connect(mid).connect(high).connect(gain).connect(offline.destination);
    src.start(0, track.trimStart, rawSpan);
    const rendered = await offline.startRendering();
    const channels: Float32Array[] = [];
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      channels.push(rendered.getChannelData(c));
    }
    const wav = encodePcmToWav(channels, rendered.sampleRate);
    triggerBlobDownload(`${track.name.replace(/\.[^.]+$/, '')}.wav`, new Blob([wav], { type: 'audio/wav' }));
    onNotify('WAV exportado.');
  };

  const handleSendToDaw = async () => {
    if (!audioBuffer || !track || !onSendToDaw) return;
    const title = track.name.replace(/\.[^.]+$/, '') || project.name || 'Áudio Editado';
    if (track.blobId) {
      const rendered = await renderStudioTrackToWav(track.blobId, track);
      if (rendered) {
        onSendToDaw({ title, blob: rendered.blob, duration: rendered.duration, bpm: 120 });
        onNotify(`"${title}" enviado para a DAW!`);
        return;
      }
    }
    const sr = audioBuffer.sampleRate;
    const rawSpan = Math.max(0.05, track.trimEnd - track.trimStart);
    const outDuration = Math.max(0.05, rawSpan / track.speed);
    const frameCount = Math.max(1, Math.round(outDuration * sr));
    const offline = new OfflineAudioContext(audioBuffer.numberOfChannels, frameCount, sr);
    const src = offline.createBufferSource();
    src.buffer = audioBuffer;
    src.playbackRate.value = track.speed;
    src.connect(offline.destination);
    src.start(0, track.trimStart, rawSpan);
    const rendered = await offline.startRendering();
    const channels: Float32Array[] = [];
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      channels.push(rendered.getChannelData(c));
    }
    const wav = encodePcmToWav(channels, rendered.sampleRate);
    onSendToDaw({
      title,
      blob: new Blob([wav], { type: 'audio/wav' }),
      duration: Number(outDuration.toFixed(2)),
      bpm: 120,
    });
    onNotify(`"${title}" enviado para a DAW!`);
  };

  // Keyboard shortcuts (stable listener via ref — zero per-frame listener churn)
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
    const mod = e.metaKey || e.ctrlKey;
    const lower = e.key.toLowerCase();
    if (mod && lower === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (!mod && lower === 'r') {
      e.preventDefault();
      void toggleRecord();
      return;
    }
    if (!audioBuffer || !track) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (playing) stopPlayback();
      else startPlayback();
    } else if (e.key === 'Home') {
      e.preventDefault();
      playheadRef.current = track.trimStart;
      setPlayhead(track.trimStart);
    } else if (e.key === 'End') {
      e.preventDefault();
      playheadRef.current = track.trimEnd;
      setPlayhead(track.trimEnd);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const step = e.shiftKey ? 5 : 1;
      const delta = e.key === 'ArrowLeft' ? -step : step;
      setPlayhead((p) => {
        const next = Math.max(0, Math.min(audioBuffer.duration, +(p + delta).toFixed(2)));
        playheadRef.current = next;
        return next;
      });
    } else if (!mod && lower === 'i') {
      const next = Math.max(0, Math.min(track.trimEnd - 0.1, +playhead.toFixed(2)));
      updateTrack({ trimStart: next }, true);
    } else if (!mod && lower === 'o') {
      const next = Math.min(audioBuffer.duration, Math.max(track.trimStart + 0.1, +playhead.toFixed(2)));
      updateTrack({ trimEnd: next }, true);
    } else if (!mod && lower === 'l') {
      updateTrack({ loop: !track.loop }, true);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const getWaveHit = (clientX: number, clientY: number, el: HTMLCanvasElement) => {
    const rect = el.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const relY = Math.max(0, Math.min(rect.height, clientY - rect.top));
    const ratio = relX / Math.max(1, rect.width);
    const dur = Math.max(0.01, audioBuffer?.duration || 1);
    const time = ratio * dur;
    if (!track) return { mode: 'scrub' as const, time };

    const startPx = (track.trimStart / dur) * rect.width;
    const endPx = (track.trimEnd / dur) * rect.width;
    const trimSpanSec = Math.max(0.05, track.trimEnd - track.trimStart);
    const maxFadeSrcSec = trimSpanSec * 0.5;
    const fadeInSrcSec = Math.min(maxFadeSrcSec, Math.max(0, track.fadeIn * track.speed));
    const fadeOutSrcSec = Math.min(maxFadeSrcSec, Math.max(0, track.fadeOut * track.speed));
    const fadeInPx = startPx + (fadeInSrcSec / dur) * rect.width;
    const fadeOutPx = endPx - (fadeOutSrcSec / dur) * rect.width;

    // Top fade handle hit zone (first 32px vertically)
    if (relY <= 34 && endPx - startPx > 32) {
      const fadeInHandlePx = Math.min(endPx - 20, Math.max(startPx + 12, fadeInPx));
      const fadeOutHandlePx = Math.max(startPx + 20, Math.min(endPx - 12, fadeOutPx));
      const distIn = Math.abs(relX - fadeInHandlePx);
      const distOut = Math.abs(relX - fadeOutHandlePx);
      if (distIn <= 14 && distIn <= distOut) {
        return { mode: 'fadeIn' as const, time };
      }
      if (distOut <= 14) {
        return { mode: 'fadeOut' as const, time };
      }
    }

    const tol = 11;
    if (Math.abs(relX - startPx) <= tol && Math.abs(relX - startPx) <= Math.abs(relX - endPx)) {
      return { mode: 'trimStart' as const, time };
    }
    if (Math.abs(relX - endPx) <= tol) {
      return { mode: 'trimEnd' as const, time };
    }
    return { mode: 'scrub' as const, time };
  };

  const handleWavePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2 || !audioBuffer || !track) return;
    const hit = getWaveHit(e.clientX, e.clientY, e.currentTarget);
    waveDragRef.current = hit.mode;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (
      hit.mode === 'trimStart' ||
      hit.mode === 'trimEnd' ||
      hit.mode === 'fadeIn' ||
      hit.mode === 'fadeOut'
    ) {
      pushHistory();
    } else {
      playheadRef.current = hit.time;
      setPlayhead(hit.time);
    }
  };

  const handleWavePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!audioBuffer || !track) return;
    const drag = waveDragRef.current;
    if (!drag) {
      setHoverMode(getWaveHit(e.clientX, e.clientY, e.currentTarget).mode);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const t = +(ratio * audioBuffer.duration).toFixed(2);
    if (drag === 'trimStart') {
      const next = Math.max(0, Math.min(track.trimEnd - 0.1, t));
      updateTrack({ trimStart: next });
      if (playhead < next) {
        playheadRef.current = next;
        setPlayhead(next);
      }
    } else if (drag === 'trimEnd') {
      const next = Math.min(audioBuffer.duration, Math.max(track.trimStart + 0.1, t));
      updateTrack({ trimEnd: next });
      if (playhead > next) {
        playheadRef.current = next;
        setPlayhead(next);
      }
    } else if (drag === 'fadeIn') {
      const maxFadeSec = Math.min(5, ((track.trimEnd - track.trimStart) / Math.max(0.5, track.speed)) * 0.5);
      const nextFade = Math.max(
        0,
        Math.min(maxFadeSec, +((t - track.trimStart) / Math.max(0.5, track.speed)).toFixed(2))
      );
      updateTrack({ fadeIn: nextFade });
    } else if (drag === 'fadeOut') {
      const maxFadeSec = Math.min(5, ((track.trimEnd - track.trimStart) / Math.max(0.5, track.speed)) * 0.5);
      const nextFade = Math.max(
        0,
        Math.min(maxFadeSec, +((track.trimEnd - t) / Math.max(0.5, track.speed)).toFixed(2))
      );
      updateTrack({ fadeOut: nextFade });
    } else {
      playheadRef.current = t;
      setPlayhead(t);
    }
  };

  const handleWavePointerUp = () => {
    waveDragRef.current = null;
  };

  return (
    <div className="flex-1 flex flex-col bg-[var(--cg-bg)] p-4 sm:p-6">
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadAudioBlob(f, f.name);
          e.target.value = '';
        }}
      />

      <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col justify-center space-y-5">
        {!track || !audioBuffer ? (
          <div className="py-10 flex flex-col sm:flex-row items-stretch justify-center gap-4">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full sm:w-56 min-h-[156px] py-8 px-6 rounded-2xl border border-dashed border-[var(--cg-border)] hover:border-[var(--cg-accent)] bg-[var(--cg-surface)] flex flex-col items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <Upload className="w-6 h-6 text-[var(--cg-accent-text)]" />
              <span className="text-xs font-medium text-[var(--cg-ink)]">Importar áudio</span>
              <span className="text-[10px] font-mono text-[var(--cg-ink-muted)]">MP3 · WAV · OGG</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleRecord()}
              className={`w-full sm:w-56 min-h-[156px] py-8 px-6 rounded-2xl border bg-[var(--cg-surface)] flex flex-col items-center justify-center gap-2.5 transition-colors cursor-pointer ${
                recording
                  ? 'border-[#EF4444] text-[#FCA5A5]'
                  : 'border-[var(--cg-border)] hover:border-[#EF4444]'
              }`}
            >
              {recording ? <Square className="w-6 h-6" /> : <Mic className="w-6 h-6 text-[#F87171]" />}
              <span className="text-xs font-medium text-[var(--cg-ink)]">
                {recording ? 'Parar gravação' : 'Gravar microfone'}
              </span>
              <span className="text-[10px] font-mono text-[var(--cg-ink-muted)]">
                {recording ? 'Gravando ao vivo...' : 'Microfone · WebM'}
              </span>
            </button>
          </div>
        ) : (
          <>
            {/* Track bar */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{track.name}</div>
                <div className="text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
                  {formatDuration(playhead)} / {formatDuration(audioBuffer.duration)}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <AccessibleTooltip content="Desfazer última edição" shortcut="Ctrl+Z" side="bottom">
                  <button
                    type="button"
                    disabled={history.length === 0}
                    onClick={undo}
                    aria-label="Desfazer"
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Diminuir zoom da forma de onda" side="bottom">
                  <button
                    type="button"
                    onClick={() => setWaveZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}
                    disabled={waveZoom <= 1}
                    aria-label="Diminuir zoom da onda"
                    className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <span className="hidden sm:inline text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)] w-7 text-center">
                  {waveZoom}×
                </span>
                <AccessibleTooltip content="Aumentar zoom da forma de onda" side="bottom">
                  <button
                    type="button"
                    onClick={() => setWaveZoom((z) => Math.min(4, +(z + 0.5).toFixed(1)))}
                    disabled={waveZoom >= 4}
                    aria-label="Aumentar zoom da onda"
                    className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Trocar arquivo de áudio" side="bottom">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    aria-label="Trocar áudio"
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content={recording ? 'Parar gravação' : 'Gravar microfone'} shortcut="R" side="bottom">
                  <button
                    type="button"
                    onClick={() => void toggleRecord()}
                    aria-label="Gravar microfone"
                    className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border cursor-pointer ${
                      recording
                        ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                        : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Remover áudio atual" side="bottom">
                  <button
                    type="button"
                    onClick={() => void removeTrack()}
                    aria-label="Remover áudio"
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            </div>

            {/* Interactive Zoomable Waveform with Draggable Trim & Fade-In/Out Handles */}
            <div className="space-y-1">
              <div
                onWheel={(e) => {
                  if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    setWaveZoom((z) =>
                      Math.max(1, Math.min(4, +(z + (e.deltaY < 0 ? 0.5 : -0.5)).toFixed(1)))
                    );
                  }
                }}
                className="overflow-x-auto rounded-xl border border-[var(--cg-border)] bg-[#0E1116]"
              >
                <canvas
                  ref={waveRef}
                  width={Math.round(900 * waveZoom)}
                  height={180}
                  onPointerDown={handleWavePointerDown}
                  onPointerMove={handleWavePointerMove}
                  onPointerUp={handleWavePointerUp}
                  onPointerCancel={handleWavePointerUp}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const hit = getWaveHit(e.clientX, e.clientY, e.currentTarget);
                    const t = +hit.time.toFixed(2);
                    openMenu(
                      e,
                      [
                        {
                          id: 'in',
                          label: `Definir início (${formatDuration(t)})`,
                          icon: <Scissors className="w-3.5 h-3.5" />,
                          shortcut: 'I',
                          onSelect: () =>
                            updateTrack(
                              { trimStart: Math.max(0, Math.min(track.trimEnd - 0.1, t)) },
                              true
                            ),
                        },
                        {
                          id: 'out',
                          label: `Definir fim (${formatDuration(t)})`,
                          icon: <Scissors className="w-3.5 h-3.5" />,
                          shortcut: 'O',
                          onSelect: () =>
                            updateTrack(
                              {
                                trimEnd: Math.min(
                                  audioBuffer.duration,
                                  Math.max(track.trimStart + 0.1, t)
                                ),
                              },
                              true
                            ),
                        },
                        {
                          id: 'reset_trim',
                          label: 'Resetar corte',
                          icon: <RotateCcw className="w-3.5 h-3.5" />,
                          onSelect: () =>
                            updateTrack({ trimStart: 0, trimEnd: audioBuffer.duration }, true),
                        },
                        { type: 'divider', id: 'd1' },
                        {
                          id: 'norm',
                          label: 'Normalizar Ganho (-1 dBFS)',
                          icon: <Activity className="w-3.5 h-3.5" />,
                          onSelect: normalizePeak,
                        },
                        {
                          id: 'loop',
                          label: track.loop ? 'Desativar Pré-escuta em Loop' : 'Ativar Pré-escuta em Loop',
                          icon: <Repeat className="w-3.5 h-3.5" />,
                          shortcut: 'L',
                          onSelect: () => updateTrack({ loop: !track.loop }, true),
                        },
                        {
                          id: 'wav',
                          label: 'Exportar WAV',
                          icon: <Download className="w-3.5 h-3.5" />,
                          onSelect: () => void handleExportWav(),
                        },
                        { type: 'divider', id: 'd2' },
                        {
                          id: 'del',
                          label: 'Remover faixa',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          danger: true,
                          onSelect: () => void removeTrack(),
                        },
                      ],
                      track.name.slice(0, 24)
                    );
                  }}
                  style={{ width: `${waveZoom * 100}%` }}
                  className={`block h-40 touch-none ${
                    hoverMode === 'scrub' ? 'cursor-pointer' : 'cursor-ew-resize'
                  }`}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--cg-ink-muted)] px-1">
                <span>
                  Arraste as barras rosas para cortar (Início/Fim) e os losangos no topo (FI / FO) para ajustar Fade-In e Fade-Out.
                </span>
                <span className="font-mono tabular-nums">
                  Trecho: {formatDuration(track.trimStart)} – {formatDuration(track.trimEnd)}
                </span>
              </div>
            </div>

            {/* Transport */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <AccessibleTooltip content="Pré-escuta em Loop do trecho selecionado" shortcut="L" side="bottom">
                <Button
                  size="md"
                  variant="secondary"
                  active={track.loop}
                  onClick={() => updateTrack({ loop: !track.loop })}
                  aria-label="Pré-escuta em Loop"
                  aria-pressed={track.loop}
                >
                  <Repeat className="w-4 h-4" />
                  <span>Loop</span>
                </Button>
              </AccessibleTooltip>
              <IconButton
                size="md"
                variant="primary"
                onClick={playing ? stopPlayback : startPlayback}
                label={playing ? 'Pausar' : 'Reproduzir'}
                tooltip={playing ? 'Pausar' : 'Reproduzir'}
                shortcut="Espaço"
                className="!w-11 !h-11 !rounded-2xl shadow-md"
              >
                {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              </IconButton>
              <AccessibleTooltip content="Ajusta o volume máximo para -1 dBFS sem distorção (clipping)" side="bottom">
                <Button
                  size="md"
                  variant="secondary"
                  onClick={normalizePeak}
                  aria-label="Normalizar Ganho"
                >
                  <Activity className="w-4 h-4 text-[#F472B6]" />
                  <span>Normalizar -1 dB</span>
                </Button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Baixar áudio editado em WAV 16-bit" side="bottom">
                <Button
                  size="md"
                  variant="secondary"
                  onClick={() => void handleExportWav()}
                  aria-label="Exportar WAV"
                >
                  <Download className="w-4 h-4" />
                  <span>WAV</span>
                </Button>
              </AccessibleTooltip>
              {onSendToDaw && (
                <AccessibleTooltip content="Enviar áudio editado como clipe na DAW multipista" side="bottom">
                  <Button
                    size="md"
                    variant="primary"
                    onClick={() => void handleSendToDaw()}
                    aria-label="Enviar para DAW"
                  >
                    <AudioLines className="w-4 h-4" />
                    <span>Enviar p/ DAW</span>
                  </Button>
                </AccessibleTooltip>
              )}
            </div>

            {/* Grouped Sliders Grid */}
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-3 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Cortes &amp; Fade
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <RangeSlider
                    label="Início"
                    valueLabel={`${track.trimStart.toFixed(1)}s`}
                    min={0}
                    max={Math.max(0, track.trimEnd - 0.1)}
                    step={0.1}
                    value={track.trimStart}
                    resetValue={0}
                    onReset={(v) => updateTrack({ trimStart: v })}
                    onChange={(e) => updateTrack({ trimStart: Number(e.target.value) })}
                  />
                  <RangeSlider
                    label="Fim"
                    valueLabel={`${track.trimEnd.toFixed(1)}s`}
                    min={Math.min(audioBuffer.duration, track.trimStart + 0.1)}
                    max={audioBuffer.duration}
                    step={0.1}
                    value={track.trimEnd}
                    resetValue={audioBuffer.duration}
                    onReset={(v) => updateTrack({ trimEnd: v })}
                    onChange={(e) => updateTrack({ trimEnd: Number(e.target.value) })}
                  />
                  <RangeSlider
                    label="Fade in"
                    valueLabel={`${track.fadeIn.toFixed(1)}s`}
                    min={0}
                    max={5}
                    step={0.1}
                    value={track.fadeIn}
                    resetValue={0}
                    onReset={(v) => updateTrack({ fadeIn: v })}
                    onChange={(e) => updateTrack({ fadeIn: Number(e.target.value) })}
                  />
                  <RangeSlider
                    label="Fade out"
                    valueLabel={`${track.fadeOut.toFixed(1)}s`}
                    min={0}
                    max={5}
                    step={0.1}
                    value={track.fadeOut}
                    resetValue={0}
                    onReset={(v) => updateTrack({ fadeOut: v })}
                    onChange={(e) => updateTrack({ fadeOut: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="space-y-3 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Ganho, Velocidade &amp; EQ
                  </span>
                  <span className="text-[10px] font-mono text-[var(--text-secondary)]">
                    {track.eqLow > 0 ? `+${track.eqLow}` : track.eqLow} /{' '}
                    {track.eqMid > 0 ? `+${track.eqMid}` : track.eqMid} /{' '}
                    {track.eqHigh > 0 ? `+${track.eqHigh}` : track.eqHigh} dB
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <RangeSlider
                    label="Volume / Ganho"
                    valueLabel={`${Math.round(track.gain * 100)}%`}
                    min={0}
                    max={2.5}
                    step={0.05}
                    value={track.gain}
                    resetValue={1}
                    onReset={(v) => updateTrack({ gain: v })}
                    onChange={(e) => updateTrack({ gain: Number(e.target.value) })}
                  />
                  <RangeSlider
                    label="Pitch / Velocidade"
                    valueLabel={`${track.speed.toFixed(2)}×`}
                    min={0.5}
                    max={2}
                    step={0.05}
                    value={track.speed}
                    resetValue={1}
                    onReset={(v) => updateTrack({ speed: v })}
                    onChange={(e) => updateTrack({ speed: Number(e.target.value) })}
                  />
                </div>

                {/* Visual 3-band EQ Curve */}
                <div className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 px-2 flex items-center">
                  <svg viewBox="0 0 180 36" className="w-full h-8 overflow-visible" aria-hidden="true">
                    <line x1="0" y1="18" x2="180" y2="18" stroke="var(--border-subtle)" strokeDasharray="3 3" />
                    <path
                      d={`M 0 ${18 - track.eqLow * 1.1} C 45 ${18 - track.eqLow * 1.1}, 60 ${18 - track.eqMid * 1.1}, 90 ${18 - track.eqMid * 1.1} C 120 ${18 - track.eqMid * 1.1}, 135 ${18 - track.eqHigh * 1.1}, 180 ${18 - track.eqHigh * 1.1}`}
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <circle cx="20" cy={18 - track.eqLow * 1.1} r="2.5" fill="var(--accent-primary)" />
                    <circle cx="90" cy={18 - track.eqMid * 1.1} r="2.5" fill="var(--accent-primary)" />
                    <circle cx="160" cy={18 - track.eqHigh * 1.1} r="2.5" fill="var(--accent-primary)" />
                  </svg>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-1">
                  {(
                    [
                      ['Graves', 'eqLow'],
                      ['Médios', 'eqMid'],
                      ['Agudos', 'eqHigh'],
                    ] as const
                  ).map(([lbl, key]) => (
                    <RangeSlider
                      key={key}
                      label={lbl}
                      valueLabel={`${track[key]} dB`}
                      min={-12}
                      max={12}
                      step={1}
                      value={track[key]}
                      resetValue={0}
                      onReset={(v) => updateTrack({ [key]: v })}
                      onChange={(e) => updateTrack({ [key]: Number(e.target.value) })}
                    />
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
