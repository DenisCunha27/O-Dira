import { CollapsibleInspectorPanel } from '../../../../../shared/ui';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Crosshair,
  Diamond,
  Download,
  Film,
  ImagePlus,
  Magnet,
  Move,
  Palette,
  PanelRightClose,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  StudioColorLut,
  StudioFilmClip,
  StudioFilmFilter,
  StudioFilmKeyframe,
  StudioFilmTransition,
  StudioKeyframeEasing,
  StudioProject,
  StudioSubtitleStyle,
} from '../../../../../core/types/vault';
import {
  computeTimelineLayout,
  findClipAtTime,
  formatTimecode,
  getClipEffectiveDuration,
  reorderById,
  splitClipAtTimelineTime,
  trimClipEdge,
} from '../../../../../shared/utils/studioLogic';
import { deleteBlob, getBlob, saveBlob, triggerBlobDownload } from '../../../../../core/store/blobDb';
import {
  collectReclaimableBlobIds,
  diffBlobIds,
  pickSupportedWebmMimeType,
} from '../../../shared/visualModuleHelpers';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { useContextMenu } from '../../../../../shared/ui/ContextMenu';
import {
  COLOR_LUT_LIST,
  COLOR_LUT_SPECS,
  EasingCurveMini,
  KEYFRAME_EASING_LIST,
  KEYFRAME_EASING_SPECS,
  VfxMotionPanel,
  interpolateClipKeyframes,
} from '../components/VfxMotionPanel';

interface FilmCraftTabProps {
  project: StudioProject;
  onUpdate: (patch: Partial<StudioProject>) => void;
  onNotify: (msg: string) => void;
}

const FILTER_CSS: Record<StudioFilmFilter, string> = {
  none: '',
  bw: 'grayscale(100%) contrast(120%)',
  warm: 'sepia(28%) saturate(120%) brightness(104%)',
  cool: 'hue-rotate(14deg) saturate(92%) contrast(110%)',
  cinematic: 'contrast(118%) saturate(88%) brightness(94%)',
  vhs: 'contrast(130%) saturate(140%) hue-rotate(5deg)',
  glitch: 'invert(8%) contrast(150%)',
  neon: 'saturate(200%) contrast(130%) brightness(110%)',
};

const TRANSITION_LABELS: Record<StudioFilmTransition, string> = {
  none: 'Corte seco',
  fade: 'Fade',
  dissolve: 'Dissolve',
  slide: 'Wipe',
};

interface AnimatedTitlePreset {
  id: string;
  label: string;
  bgColor: string;
  textColor: string;
  fontSize: number;
  transition: StudioFilmTransition;
  filter: StudioFilmFilter;
  vfxChroma: number;
  keyframes: StudioFilmKeyframe[];
}

const ANIMATED_TITLE_PRESETS: AnimatedTitlePreset[] = [
  {
    id: 'kinetic-fade',
    label: 'Fade Cinético',
    bgColor: '#0B1020',
    textColor: '#F8FAFC',
    fontSize: 60,
    transition: 'fade',
    filter: 'none',
    vfxChroma: 0,
    keyframes: [
      { timeOffset: 0, x: 0, y: 4, scale: 0.92, rotation: 0, opacity: 0, anchorX: 50, anchorY: 50, easing: 'ease-out' },
      { timeOffset: 0.25, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, anchorX: 50, anchorY: 50, easing: 'ease-in-out' },
      { timeOffset: 1, x: 0, y: 0, scale: 1.05, rotation: 0, opacity: 1, anchorX: 50, anchorY: 50, easing: 'linear' },
    ],
  },
  {
    id: 'lower-slide',
    label: 'Slide Inferior',
    bgColor: '#111827',
    textColor: '#E2E8F0',
    fontSize: 44,
    transition: 'slide',
    filter: 'none',
    vfxChroma: 0,
    keyframes: [
      { timeOffset: 0, x: 0, y: 24, scale: 1, rotation: 0, opacity: 0, anchorX: 50, anchorY: 50, easing: 'ease-out' },
      { timeOffset: 0.22, x: 0, y: 12, scale: 1, rotation: 0, opacity: 1, anchorX: 50, anchorY: 50, easing: 'ease-in-out' },
      { timeOffset: 1, x: 0, y: 12, scale: 1, rotation: 0, opacity: 1, anchorX: 50, anchorY: 50, easing: 'linear' },
    ],
  },
  {
    id: 'editorial-card',
    label: 'Cartão Editorial',
    bgColor: '#1C1917',
    textColor: '#F5E6C8',
    fontSize: 54,
    transition: 'dissolve',
    filter: 'warm',
    vfxChroma: 0,
    keyframes: [
      { timeOffset: 0, x: 0, y: 0, scale: 1.06, rotation: 0, opacity: 0, anchorX: 50, anchorY: 50, easing: 'ease-out' },
      { timeOffset: 0.3, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, anchorX: 50, anchorY: 50, easing: 'ease-in-out' },
      { timeOffset: 1, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, anchorX: 50, anchorY: 50, easing: 'linear' },
    ],
  },
  {
    id: 'neon-glitch',
    label: 'Neon Glitch',
    bgColor: '#090614',
    textColor: '#38BDF8',
    fontSize: 62,
    transition: 'none',
    filter: 'neon',
    vfxChroma: 6,
    keyframes: [
      { timeOffset: 0, x: -3, y: 0, scale: 1.08, rotation: -1, opacity: 0.4, anchorX: 50, anchorY: 50, easing: 'linear' },
      { timeOffset: 0.14, x: 2, y: -1, scale: 0.98, rotation: 1, opacity: 1, anchorX: 50, anchorY: 50, easing: 'ease-out' },
      { timeOffset: 0.28, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, anchorX: 50, anchorY: 50, easing: 'ease-in-out' },
      { timeOffset: 1, x: 0, y: 0, scale: 1.02, rotation: 0, opacity: 1, anchorX: 50, anchorY: 50, easing: 'linear' },
    ],
  },
];

const SPEED_PRESETS = [0.5, 1, 1.5, 2, 4] as const;

const CAPTION_STYLE_LABELS: Record<StudioSubtitleStyle, string> = {
  classic: 'Clássico',
  outline: 'Contorno',
  box: 'Caixa',
  highlight: 'Destaque',
};

function buildClipFilterCss(c: StudioFilmClip, chromaFilterUrl?: string): string {
  const parts: string[] = [];
  const base = FILTER_CSS[c.filter];
  if (base) parts.push(base);
  const lut = COLOR_LUT_SPECS[c.vfxLut ?? 'none'];
  if (lut.cssFilter) parts.push(lut.cssFilter);
  const br = c.brightness ?? 100;
  const ct = c.contrast ?? 100;
  const st = c.saturate ?? 100;
  if (br !== 100) parts.push(`brightness(${br}%)`);
  if (ct !== 100) parts.push(`contrast(${ct}%)`);
  if (st !== 100) parts.push(`saturate(${st}%)`);
  if (c.vfxBlur && c.vfxBlur > 0) parts.push(`blur(${c.vfxBlur}px)`);
  if (chromaFilterUrl && c.vfxChroma && c.vfxChroma > 0) parts.push(`url(${chromaFilterUrl})`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function createGrainTileCanvas(): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const tctx = tile.getContext('2d');
  if (tctx) {
    const imgData = tctx.createImageData(128, 128);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 256);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    tctx.putImageData(imgData, 0, 0);
  }
  return tile;
}

async function createMediaThumbnail(file: File): Promise<string | undefined> {
  try {
    const url = URL.createObjectURL(file);
    if (file.type.startsWith('image/')) {
      const dataUrl = await new Promise<string | undefined>((resolve) => {
        let settled = false;
        const img = new Image();
        const finish = (res: string | undefined) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          URL.revokeObjectURL(url);
          resolve(res);
        };
        const timer = window.setTimeout(() => finish(undefined), 5000);
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = 128;
          c.height = 72;
          const ctx = c.getContext('2d');
          if (ctx) {
            const s = Math.max(c.width / img.width, c.height / img.height);
            ctx.drawImage(
              img,
              (c.width - img.width * s) / 2,
              (c.height - img.height * s) / 2,
              img.width * s,
              img.height * s
            );
            finish(c.toDataURL('image/jpeg', 0.65));
          } else {
            finish(undefined);
          }
        };
        img.onerror = () => finish(undefined);
        img.src = url;
      });
      return dataUrl;
    }
    if (file.type.startsWith('video/')) {
      const dataUrl = await new Promise<string | undefined>((resolve) => {
        let settled = false;
        const v = document.createElement('video');
        v.muted = true;
        v.preload = 'metadata';
        const finish = (res: string | undefined) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          v.pause();
          v.removeAttribute('src');
          v.load();
          URL.revokeObjectURL(url);
          resolve(res);
        };
        const captureFrame = () => {
          const c = document.createElement('canvas');
          c.width = 128;
          c.height = 72;
          const ctx = c.getContext('2d');
          if (ctx && v.videoWidth && v.videoHeight) {
            const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
            ctx.drawImage(
              v,
              (c.width - v.videoWidth * s) / 2,
              (c.height - v.videoHeight * s) / 2,
              v.videoWidth * s,
              v.videoHeight * s
            );
            finish(c.toDataURL('image/jpeg', 0.65));
          } else {
            finish(undefined);
          }
        };
        const timer = window.setTimeout(() => finish(undefined), 5000);
        v.onloadeddata = () => {
          const target = Number.isFinite(v.duration) && v.duration > 0 ? Math.min(0.2, v.duration) : 0;
          if (target <= 0.01) {
            captureFrame();
          } else {
            v.currentTime = target;
          }
        };
        v.onseeked = captureFrame;
        v.onerror = () => finish(undefined);
        v.src = url;
      });
      return dataUrl;
    }
    URL.revokeObjectURL(url);
  } catch {
    return undefined;
  }
  return undefined;
}

export function FilmCraftTab({ project, onUpdate, onNotify }: FilmCraftTabProps) {
  const { openMenu } = useContextMenu();
  const clips = project.filmClips;
  const clipsRef = useRef(clips);
  clipsRef.current = clips;

  const [selectedId, setSelectedId] = useState<string | null>(clips[0]?.id || null);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [pxPerSec, setPxPerSec] = useState(56);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'clip' | 'color'>('clip');
  const [vfxMode, setVfxMode] = useState(false);
  const [dragClipId, setDragClipId] = useState<string | null>(null);
  const [dropClipId, setDropClipId] = useState<string | null>(null);
  const [history, setHistory] = useState<StudioFilmClip[][]>([]);
  const [future, setFuture] = useState<StudioFilmClip[][]>([]);

  // Phase 5.4: Snapping, Razor (Blade), On-Canvas Transform Overlay, Keyframe selection
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapGuideTime, setSnapGuideTime] = useState<number | null>(null);
  const [razorMode, setRazorMode] = useState(false);
  const [razorHoverTime, setRazorHoverTime] = useState<number | null>(null);
  const [showTransformOverlay, setShowTransformOverlay] = useState(true);
  const [isTransformingCanvas, setIsTransformingCanvas] = useState(false);
  const [selectedKfIdx, setSelectedKfIdx] = useState(0);

  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const previewStageRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;
  const rafRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);

  // Phase 3: lifecycle & resource tracking refs for strict unmount cleanup
  const mountedRef = useRef(true);
  const exportCancelledRef = useRef(false);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const exportVideoRef = useRef<HTMLVideoElement | null>(null);

  const trimDragRef = useRef<{
    clipId: string;
    edge: 'left' | 'right';
    startX: number;
    spanStart: number;
    origEffectiveDur: number;
    origClip: StudioFilmClip;
  } | null>(null);

  const canvasTransformDragRef = useRef<{
    mode: 'scale' | 'rotate' | 'anchor';
    clipId: string;
    stageRect: DOMRect;
    anchorScreenX: number;
    anchorScreenY: number;
    startDist: number;
    startAngle: number;
    startScale: number;
    startRotation: number;
    kfIndex: number | null;
  } | null>(null);

  const scrubRef = useRef(false);
  const scrubRafRef = useRef<number | null>(null);
  const scrubClientXRef = useRef<number>(0);
  const [vuLevels, setVuLevels] = useState<{ l: number; r: number }>({ l: 0, r: 0 });

  const { spans, totalDuration } = useMemo(() => computeTimelineLayout(clips), [clips]);
  const spansRef = useRef(spans);
  spansRef.current = spans;
  const totalDurationRef = useRef(totalDuration);
  totalDurationRef.current = totalDuration;

  const activeHit = useMemo(() => findClipAtTime(clips, playhead), [clips, playhead]);
  const previewClip = activeHit?.span.clip || null;
  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedId) || previewClip || clips[0] || null,
    [clips, previewClip, selectedId]
  );

  // Animated stereo VU meter during playback
  useEffect(() => {
    if (!playing) {
      setVuLevels({ l: 0, r: 0 });
      return;
    }
    let rafId = 0;
    const tick = (now: number) => {
      const hasAudio = previewClip ? !previewClip.muted && (previewClip.volume ?? 1) > 0 : false;
      if (!hasAudio) {
        setVuLevels({ l: 4, r: 4 });
      } else {
        const vol = previewClip ? Math.min(1, previewClip.volume ?? 1) : 0.85;
        const t = now * 0.008;
        const l = Math.min(
          100,
          Math.max(12, Math.round((48 + Math.sin(t * 1.7) * 24 + Math.cos(t * 3.1) * 18) * vol))
        );
        const r = Math.min(
          100,
          Math.max(12, Math.round((46 + Math.cos(t * 1.5) * 25 + Math.sin(t * 2.9) * 17) * vol))
        );
        setVuLevels({ l, r });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, previewClip]);

  // Phase 3: Guaranteed cleanup of RAF, video element, MediaRecorder, and MediaStream on unmount
  const mediaUrlsRef = useRef<Record<string, string>>({});
  const pendingDeleteBlobsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      exportCancelledRef.current = true;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      const v = videoRef.current;
      if (v) {
        v.pause();
        v.removeAttribute('src');
        v.load();
      }
      const ev = exportVideoRef.current;
      if (ev) {
        ev.pause();
        ev.removeAttribute('src');
        ev.load();
        exportVideoRef.current = null;
      }
      const rec = activeRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // recorder already stopping
        }
      }
      activeRecorderRef.current = null;
      const stream = activeStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        activeStreamRef.current = null;
      }
      Object.values(mediaUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      mediaUrlsRef.current = {};
      // Reclaim any deleted clip blobs no longer referenced by active clips on unmount
      const reclaimable = collectReclaimableBlobIds(
        pendingDeleteBlobsRef.current,
        clipsRef.current,
        [],
        []
      );
      reclaimable.forEach((blobId) => {
        pendingDeleteBlobsRef.current.delete(blobId);
        void deleteBlob(blobId);
      });
    };
  }, []);

  // Clamp playhead when clips shorten/remove
  useEffect(() => {
    if (playhead > totalDuration) {
      setPlayhead(Math.max(0, totalDuration));
    }
  }, [playhead, totalDuration]);

  // Hydrate object URLs keyed by clip.blobId (shared after split!)
  const blobIdsKey = useMemo(
    () =>
      Array.from(new Set(clips.map((c) => c.blobId).filter(Boolean)))
        .sort()
        .join('|'),
    [clips]
  );

  useEffect(() => {
    let active = true;
    const nextIds = blobIdsKey ? blobIdsKey.split('|') : [];
    const { added, removed } = diffBlobIds(Object.keys(mediaUrlsRef.current), nextIds);

    if (removed.length > 0) {
      const updated = { ...mediaUrlsRef.current };
      for (const blobId of removed) {
        if (updated[blobId]) {
          URL.revokeObjectURL(updated[blobId]);
          delete updated[blobId];
        }
      }
      mediaUrlsRef.current = updated;
      setMediaUrls(updated);
    }

    if (added.length === 0) return () => { active = false; };

    (async () => {
      const created: Record<string, string> = {};
      for (const blobId of added) {
        const blob = await getBlob(blobId);
        if (!active) break;
        if (blob) {
          created[blobId] = URL.createObjectURL(blob);
        }
      }
      if (!active) {
        Object.values(created).forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      if (Object.keys(created).length > 0) {
        const merged = { ...mediaUrlsRef.current, ...created };
        mediaUrlsRef.current = merged;
        setMediaUrls(merged);
      }
    })();

    return () => {
      active = false;
    };
  }, [blobIdsKey]);

  // Garbage-collect deferred deleted clip blobs once evicted from undo/redo history
  useEffect(() => {
    if (pendingDeleteBlobsRef.current.size === 0) return;
    const reclaimable = collectReclaimableBlobIds(
      pendingDeleteBlobsRef.current,
      clips,
      history,
      future
    );
    for (const blobId of reclaimable) {
      pendingDeleteBlobsRef.current.delete(blobId);
      void deleteBlob(blobId);
    }
  }, [clips, history, future]);

  const pushHistory = useCallback((snap: StudioFilmClip[]) => {
    setHistory((h) => [...h.slice(-29), snap]);
    setFuture([]);
  }, []);

  const commitClips = useCallback(
    (next: StudioFilmClip[], record = true) => {
      if (record) pushHistory(clipsRef.current);
      onUpdate({ filmClips: next });
    },
    [onUpdate, pushHistory]
  );

  const undo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [clipsRef.current, ...f.slice(0, 29)]);
    onUpdate({ filmClips: prev });
  }, [history, onUpdate]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-29), clipsRef.current]);
    onUpdate({ filmClips: next });
  }, [future, onUpdate]);

  // Magnetic snapping helper for timeline boundaries & playhead
  const snapTimelineTime = useCallback(
    (
      rawSec: number,
      opts?: { includePlayhead?: boolean; excludeClipId?: string }
    ): { snapped: number; guide: number | null } => {
      if (!snapEnabled) return { snapped: rawSec, guide: null };
      const thresholdSec = 10 / Math.max(16, pxPerSec);
      const candidates: number[] = [0, totalDurationRef.current];
      for (const sp of spansRef.current) {
        if (opts?.excludeClipId && sp.clip.id === opts.excludeClipId) continue;
        candidates.push(sp.start, sp.end);
      }
      if (opts?.includePlayhead) {
        candidates.push(playheadRef.current);
      }
      let bestDist = thresholdSec;
      let bestTarget: number | null = null;
      for (const cand of candidates) {
        const d = Math.abs(rawSec - cand);
        if (d <= bestDist) {
          bestDist = d;
          bestTarget = cand;
        }
      }
      if (bestTarget !== null) {
        return { snapped: bestTarget, guide: bestTarget };
      }
      return { snapped: rawSec, guide: null };
    },
    [pxPerSec, snapEnabled]
  );

  // Continuous RAF timeline playback clock
  useEffect(() => {
    if (!playing || totalDuration <= 0) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      videoRef.current?.pause();
      return;
    }
    if (playheadRef.current >= totalDuration - 0.03) {
      setPlayhead(0);
      playheadRef.current = 0;
    }
    lastFrameRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      const next = playheadRef.current + dt;
      if (next >= totalDuration) {
        setPlayhead(totalDuration);
        setPlaying(false);
        rafRef.current = 0;
        return;
      }
      playheadRef.current = next;
      setPlayhead(next);
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [playing, totalDuration]);

  // Sync HTMLVideoElement currentTime, speed, volume, and mute smoothly
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !previewClip || previewClip.kind !== 'video' || !activeHit) return;
    v.playbackRate = Math.max(0.25, Math.min(4, previewClip.speed || 1));
    v.muted = Boolean(previewClip.muted);
    v.volume = Math.max(0, Math.min(1, previewClip.volume ?? 1));

    const drift = Math.abs(v.currentTime - activeHit.sourceTime);
    if (!playing) {
      v.pause();
      if (Number.isFinite(activeHit.sourceTime) && drift > 0.04) {
        try {
          v.currentTime = activeHit.sourceTime;
        } catch {
          // video metadata still loading
        }
      }
    } else {
      if (drift > 0.35 && Number.isFinite(activeHit.sourceTime)) {
        try {
          v.currentTime = activeHit.sourceTime;
        } catch {
          // ignore
        }
      }
      if (v.paused) void v.play().catch(() => {});
    }
  }, [activeHit, playing, previewClip]);

  const handleAddFiles = async (files: FileList) => {
    const added: StudioFilmClip[] = [];
    for (const file of Array.from(files)) {
      const id = generateId('clip');
      const blobId = `film_${project.id}_${id}`;
      if (file.type.startsWith('video/')) {
        await saveBlob(blobId, file);
        const [dur, thumbUrl] = await Promise.all([
          new Promise<number>((resolve) => {
            let settled = false;
            const v = document.createElement('video');
            const url = URL.createObjectURL(file);
            v.preload = 'metadata';
            const finish = (d: number) => {
              if (settled) return;
              settled = true;
              window.clearTimeout(timer);
              v.pause();
              v.removeAttribute('src');
              v.load();
              URL.revokeObjectURL(url);
              resolve(d);
            };
            const timer = window.setTimeout(() => finish(5), 5000);
            v.onloadedmetadata = () => {
              const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 5;
              finish(d);
            };
            v.onerror = () => finish(5);
            v.src = url;
          }),
          createMediaThumbnail(file),
        ]);
        added.push({
          id,
          name: file.name,
          kind: 'video',
          blobId,
          thumbUrl,
          duration: +dur.toFixed(2),
          trimStart: 0,
          trimEnd: +dur.toFixed(2),
          filter: 'none',
          speed: 1,
          volume: 1,
          muted: false,
          brightness: 100,
          contrast: 100,
          saturate: 100,
          opacity: 1,
          scale: 1,
          rotation: 0,
          anchorX: 50,
          anchorY: 50,
          fit: 'cover',
          transition: 'none',
          transitionDuration: 0.4,
        });
      } else if (file.type.startsWith('image/')) {
        await saveBlob(blobId, file);
        const thumbUrl = await createMediaThumbnail(file);
        added.push({
          id,
          name: file.name,
          kind: 'image',
          blobId,
          thumbUrl,
          duration: 3,
          trimStart: 0,
          trimEnd: 3,
          filter: 'none',
          speed: 1,
          brightness: 100,
          contrast: 100,
          saturate: 100,
          opacity: 1,
          scale: 1,
          rotation: 0,
          anchorX: 50,
          anchorY: 50,
          fit: 'cover',
          transition: 'fade',
          transitionDuration: 0.35,
        });
      }
    }
    if (added.length > 0 && mountedRef.current) {
      commitClips([...clipsRef.current, ...added]);
      setSelectedId(added[0].id);
      onNotify(`${added.length} clipe(s) adicionado(s).`);
    }
  };

  const addTitleCard = () => {
    const clip: StudioFilmClip = {
      id: generateId('clip'),
      name: 'Título',
      kind: 'title',
      duration: 3,
      trimStart: 0,
      trimEnd: 3,
      text: project.name || 'Cena',
      textColor: '#F8FAFC',
      bgColor: '#141923',
      filter: 'none',
      speed: 1,
      opacity: 1,
      scale: 1,
      rotation: 0,
      anchorX: 50,
      anchorY: 50,
      fontSize: 56,
      transition: 'fade',
      transitionDuration: 0.4,
    };
    commitClips([...clipsRef.current, clip]);
    setSelectedId(clip.id);
    setPlayhead(totalDuration + 0.05);
  };

  const updateClip = useCallback(
    (id: string, patch: Partial<StudioFilmClip>, record = false) => {
      if (record) pushHistory(clipsRef.current);
      onUpdate({
        filmClips: clipsRef.current.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      });
    },
    [onUpdate, pushHistory]
  );

  const splitAtExactTimelineTime = useCallback(
    (timeSec: number, label = 'Clipe cortado com a Lâmina.') => {
      const res = splitClipAtTimelineTime(clipsRef.current, timeSec, () => generateId('clip'));
      if (res.createdId) {
        commitClips(res.clips);
        setSelectedId(res.createdId);
        setPlayhead(timeSec);
        onNotify(label);
        return true;
      }
      onNotify('Ponto muito próximo da borda do clipe para cortar.');
      return false;
    },
    [commitClips, onNotify]
  );

  const splitAtPlayheadOrMid = useCallback(
    (fallbackClip?: StudioFilmClip | null) => {
      const cur = clipsRef.current;
      const res = splitClipAtTimelineTime(cur, playheadRef.current, () => generateId('clip'));
      if (res.createdId) {
        commitClips(res.clips);
        setSelectedId(res.createdId);
        onNotify('Clipe dividido no cursor.');
        return;
      }
      const target = fallbackClip || selectedClip;
      if (!target) return;
      const midSpan = computeTimelineLayout(cur).spans.find((s) => s.clip.id === target.id);
      if (!midSpan) return;
      const midRes = splitClipAtTimelineTime(
        cur,
        (midSpan.start + midSpan.end) / 2,
        () => generateId('clip')
      );
      if (midRes.createdId) {
        commitClips(midRes.clips);
        setSelectedId(midRes.createdId);
        onNotify('Clipe dividido ao meio.');
      } else {
        onNotify('Clipe curto demais para dividir.');
      }
    },
    [commitClips, onNotify, selectedClip]
  );

  const duplicateClip = useCallback(
    (clip: StudioFilmClip) => {
      const idx = clipsRef.current.findIndex((c) => c.id === clip.id);
      const copy: StudioFilmClip = {
        ...clip,
        id: generateId('clip'),
        name: `${clip.name} cópia`,
      };
      const next = [...clipsRef.current];
      next.splice(idx >= 0 ? idx + 1 : next.length, 0, copy);
      commitClips(next);
      setSelectedId(copy.id);
    },
    [commitClips]
  );

  const moveClip = useCallback(
    (id: string, delta: -1 | 1) => {
      const idx = clipsRef.current.findIndex((c) => c.id === id);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= clipsRef.current.length) return;
      const next = [...clipsRef.current];
      const [m] = next.splice(idx, 1);
      next.splice(target, 0, m);
      commitClips(next);
    },
    [commitClips]
  );

  const removeClip = useCallback(
    async (clip: StudioFilmClip) => {
      if (clip.blobId) {
        pendingDeleteBlobsRef.current.add(clip.blobId);
      }
      const next = clipsRef.current.filter((c) => c.id !== clip.id);
      commitClips(next);
      setSelectedId(next[0]?.id || null);
    },
    [commitClips]
  );

  const trimInOutAtPlayhead = useCallback(
    (edge: 'in' | 'out') => {
      const hit = findClipAtTime(clipsRef.current, playheadRef.current);
      if (!hit) return;
      const c = hit.span.clip;
      if (edge === 'in') {
        const nextStart = Math.max(0, Math.min(c.trimEnd - 0.3, hit.sourceTime));
        updateClip(c.id, { trimStart: +nextStart.toFixed(2) }, true);
        setPlayhead(hit.span.start);
      } else {
        const nextEnd = Math.max(c.trimStart + 0.3, Math.min(c.duration, hit.sourceTime));
        updateClip(c.id, { trimEnd: +nextEnd.toFixed(2) }, true);
      }
    },
    [updateClip]
  );

  // Keyboard shortcuts (Space, J/K/L, Arrows, B razor, S split, I/O trim, M mute, Ctrl+Z/Y/D, Del, Esc)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();

      if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && k === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && k === 'd' && selectedClip) {
        e.preventDefault();
        duplicateClip(selectedClip);
        return;
      }
      if (e.key === 'Escape') {
        setRazorMode(false);
        setRazorHoverTime(null);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (clipsRef.current.length > 0) setPlaying((p) => !p);
        return;
      }
      if (k === 'b' && !mod) {
        e.preventDefault();
        setRazorMode((prev) => {
          const next = !prev;
          if (!next) setRazorHoverTime(null);
          onNotify(next ? 'Ferramenta Lâmina ativada (clique em um clipe para cortar).' : 'Ferramenta Lâmina desativada.');
          return next;
        });
        return;
      }
      if (k === 'k') {
        e.preventDefault();
        setPlaying(false);
      } else if (k === 'l') {
        e.preventDefault();
        if (clipsRef.current.length > 0) setPlaying(true);
      } else if (k === 'j') {
        e.preventDefault();
        setPlaying(false);
        setPlayhead((t) => Math.max(0, +(t - 2).toFixed(2)));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        const step = e.shiftKey ? 1 : 0.1;
        setPlayhead((t) => Math.max(0, +(t - step).toFixed(2)));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        const step = e.shiftKey ? 1 : 0.1;
        setPlayhead((t) => Math.min(totalDuration, +(t + step).toFixed(2)));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setPlayhead(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setPlayhead(totalDuration);
      } else if (k === 's' && !mod) {
        e.preventDefault();
        splitAtPlayheadOrMid(selectedClip);
      } else if (k === 'i' && !mod) {
        e.preventDefault();
        trimInOutAtPlayhead('in');
      } else if (k === 'o' && !mod) {
        e.preventDefault();
        trimInOutAtPlayhead('out');
      } else if (k === 'm' && !mod && selectedClip?.kind === 'video') {
        e.preventDefault();
        updateClip(selectedClip.id, { muted: !selectedClip.muted }, true);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClip) {
        e.preventDefault();
        void removeClip(selectedClip);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    duplicateClip,
    onNotify,
    redo,
    removeClip,
    selectedClip,
    splitAtPlayheadOrMid,
    totalDuration,
    trimInOutAtPlayhead,
    undo,
    updateClip,
  ]);

  // Global trim drag & on-canvas transform drag pointer move/up
  useEffect(() => {
    const onMove = (e: globalThis.PointerEvent) => {
      // 1. Timeline clip edge trim with magnetic snapping
      const td = trimDragRef.current;
      if (td) {
        const dxPx = e.clientX - td.startX;
        let deltaTimelineSec = dxPx / pxPerSec;
        const speed = td.origClip.speed || 1;

        if (snapEnabled) {
          const rawTargetTime =
            td.edge === 'right'
              ? td.spanStart + td.origEffectiveDur + deltaTimelineSec
              : td.spanStart + deltaTimelineSec;
          const { snapped, guide } = snapTimelineTime(rawTargetTime, {
            includePlayhead: true,
            excludeClipId: td.clipId,
          });
          if (guide !== null) {
            deltaTimelineSec =
              td.edge === 'right'
                ? snapped - (td.spanStart + td.origEffectiveDur)
                : snapped - td.spanStart;
            setSnapGuideTime(guide);
          } else {
            setSnapGuideTime(null);
          }
        } else {
          setSnapGuideTime(null);
        }

        const deltaSourceSec = deltaTimelineSec * speed;
        const updated = trimClipEdge(td.origClip, td.edge, deltaSourceSec);
        onUpdate({
          filmClips: clipsRef.current.map((c) => (c.id === updated.id ? updated : c)),
        });
        return;
      }

      // 2. Interactive on-canvas transform drag (scale / rotate / anchor crosshair)
      const cd = canvasTransformDragRef.current;
      if (cd) {
        const targetClip = clipsRef.current.find((c) => c.id === cd.clipId);
        if (!targetClip) return;

        const patchClipOrKeyframe = (patch: {
          scale?: number;
          rotation?: number;
          anchorX?: number;
          anchorY?: number;
        }) => {
          const clipPatch: Partial<StudioFilmClip> = { ...patch };
          if (cd.kfIndex !== null && targetClip.keyframes && targetClip.keyframes[cd.kfIndex]) {
            const sorted = [...targetClip.keyframes].sort((a, b) => a.timeOffset - b.timeOffset);
            clipPatch.keyframes = sorted.map((kf, idx) =>
              idx === cd.kfIndex ? { ...kf, ...patch } : kf
            );
          }
          onUpdate({
            filmClips: clipsRef.current.map((c) =>
              c.id === cd.clipId ? { ...c, ...clipPatch } : c
            ),
          });
        };

        if (cd.mode === 'scale') {
          const curDist = Math.max(
            8,
            Math.hypot(e.clientX - cd.anchorScreenX, e.clientY - cd.anchorScreenY)
          );
          const ratio = curDist / Math.max(8, cd.startDist);
          const nextScale = +Math.max(0.3, Math.min(2.5, cd.startScale * ratio)).toFixed(2);
          patchClipOrKeyframe({ scale: nextScale });
        } else if (cd.mode === 'rotate') {
          const curAngle = Math.atan2(e.clientY - cd.anchorScreenY, e.clientX - cd.anchorScreenX);
          const deltaDeg = ((curAngle - cd.startAngle) * 180) / Math.PI;
          let nextRot = cd.startRotation + deltaDeg;
          // Normalize into -180..180
          while (nextRot > 180) nextRot -= 360;
          while (nextRot < -180) nextRot += 360;
          if (e.shiftKey) {
            nextRot = Math.round(nextRot / 15) * 15;
          } else {
            nextRot = Math.round(nextRot);
          }
          patchClipOrKeyframe({ rotation: nextRot });
        } else if (cd.mode === 'anchor') {
          const ax = Math.max(
            0,
            Math.min(100, Math.round(((e.clientX - cd.stageRect.left) / cd.stageRect.width) * 100))
          );
          const ay = Math.max(
            0,
            Math.min(100, Math.round(((e.clientY - cd.stageRect.top) / cd.stageRect.height) * 100))
          );
          patchClipOrKeyframe({ anchorX: ax, anchorY: ay });
        }
      }
      if (scrubRef.current) {
        scrubClientXRef.current = e.clientX;
        if (scrubRafRef.current === null) {
          scrubRafRef.current = requestAnimationFrame(() => {
            scrubRafRef.current = null;
            const el = trackRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const x = scrubClientXRef.current - rect.left + el.scrollLeft - 16;
            const rawSec = Math.max(0, Math.min(totalDurationRef.current, x / pxPerSec));
            const { snapped, guide } = snapTimelineTime(rawSec, { includePlayhead: false });
            setSnapGuideTime(guide);
            setPlayhead(snapped);
            const hit = findClipAtTime(clipsRef.current, snapped);
            if (hit) setSelectedId(hit.span.clip.id);
          });
        }
      }
    };

    const onUp = () => {
      if (trimDragRef.current || scrubRef.current) {
        setSnapGuideTime(null);
      }
      if (scrubRafRef.current !== null) {
        cancelAnimationFrame(scrubRafRef.current);
        scrubRafRef.current = null;
      }
      if (canvasTransformDragRef.current) {
        canvasTransformDragRef.current = null;
        setIsTransformingCanvas(false);
      }
      trimDragRef.current = null;
      scrubRef.current = false;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      if (scrubRafRef.current !== null) {
        cancelAnimationFrame(scrubRafRef.current);
        scrubRafRef.current = null;
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [onUpdate, pxPerSec, snapEnabled, snapTimelineTime]);

  // Native non-passive Ctrl/Meta+Wheel timeline zoom listener
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onNativeWheel = (e: globalThis.WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setPxPerSec((z) => Math.max(24, Math.min(140, Math.round(z - e.deltaY * 0.15))));
      }
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  const seekFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft - 16;
    const rawSec = Math.max(0, Math.min(totalDuration, x / pxPerSec));
    const { snapped, guide } = snapTimelineTime(rawSec, { includePlayhead: false });
    setSnapGuideTime(guide);
    setPlayhead(snapped);
    const hit = findClipAtTime(clipsRef.current, snapped);
    if (hit) setSelectedId(hit.span.clip.id);
  };

  const handleRulerPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setPlaying(false);
    scrubRef.current = true;
    scrubClientXRef.current = e.clientX;
    seekFromClientX(e.clientX);
  };

  const handleRulerPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!scrubRef.current) return;
    scrubClientXRef.current = e.clientX;
    if (scrubRafRef.current === null) {
      scrubRafRef.current = requestAnimationFrame(() => {
        scrubRafRef.current = null;
        seekFromClientX(scrubClientXRef.current);
      });
    }
  };

  const handleDropClip = (e: DragEvent, targetId: string) => {
    e.preventDefault();
    if (!dragClipId || dragClipId === targetId) {
      setDragClipId(null);
      setDropClipId(null);
      return;
    }
    commitClips(reorderById(clipsRef.current, dragClipId, targetId, 'before'));
    setDragClipId(null);
    setDropClipId(null);
  };

  const addKeyframeForClip = (c: StudioFilmClip) => {
    const targetSpan = spansRef.current.find((s) => s.clip.id === c.id);
    const existingKfs = [...(c.keyframes || [])].sort((a, b) => a.timeOffset - b.timeOffset);
    const tNorm =
      targetSpan && playheadRef.current >= targetSpan.start && playheadRef.current <= targetSpan.end
        ? +Math.max(
            0,
            Math.min(
              1,
              (playheadRef.current - targetSpan.start) / Math.max(0.01, targetSpan.effectiveDuration)
            )
          ).toFixed(2)
        : existingKfs.length === 0
        ? 0
        : 0.5;
    const xf = interpolateClipKeyframes(c, tNorm);
    const nextKf: StudioFilmKeyframe = {
      timeOffset: tNorm,
      x: +xf.x.toFixed(1),
      y: +xf.y.toFixed(1),
      scale: +xf.scale.toFixed(2),
      rotation: Math.round(xf.rotation),
      opacity: +xf.opacity.toFixed(2),
      anchorX: Math.round(xf.anchorX),
      anchorY: Math.round(xf.anchorY),
      easing: 'ease-in-out',
    };
    const existingIdx = existingKfs.findIndex((k) => Math.abs(k.timeOffset - tNorm) < 0.03);
    const merged =
      existingIdx >= 0
        ? existingKfs.map((k, i) => (i === existingIdx ? nextKf : k))
        : [...existingKfs, nextKf].sort((a, b) => a.timeOffset - b.timeOffset);
    updateClip(c.id, { keyframes: merged }, true);
    onNotify(`Keyframe adicionado em ${Math.round(tNorm * 100)}% do clipe.`);
  };

  const applyQuickEffectToClip = (c: StudioFilmClip) => {
    const cycle: Array<{ label: string; patch: Partial<StudioFilmClip> }> = [
      {
        label: 'Cinema Teal & Orange',
        patch: { filter: 'cinematic', vfxLut: 'cinema', vfxVignette: 28, contrast: 108 },
      },
      {
        label: 'Noir Dramático',
        patch: { filter: 'bw', vfxLut: 'noir', vfxVignette: 42, contrast: 118, vfxGrain: 18 },
      },
      {
        label: 'Neon Glitch',
        patch: { filter: 'neon', vfxLut: 'cyber', vfxChroma: 5, vfxVignette: 20 },
      },
    ];
    const currentIdx = cycle.findIndex((p) => p.patch.filter === c.filter);
    const next = cycle[(currentIdx + 1) % cycle.length];
    updateClip(c.id, next.patch, true);
    onNotify(`Efeito rápido aplicado: ${next.label}.`);
  };

  const openClipContextMenu = (e: ReactMouseEvent, c: StudioFilmClip) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(c.id);
    openMenu(
      e,
      [
        {
          id: 'split',
          label: 'Dividir Clipe',
          icon: <Scissors className="w-3.5 h-3.5" />,
          shortcut: 'B',
          onSelect: () => splitAtPlayheadOrMid(c),
        },
        {
          id: 'dup',
          label: 'Duplicar Clipe',
          icon: <Copy className="w-3.5 h-3.5" />,
          shortcut: 'Ctrl+D',
          onSelect: () => duplicateClip(c),
        },
        {
          id: 'add_kf',
          label: 'Adicionar Keyframe',
          icon: <Diamond className="w-3.5 h-3.5" />,
          onSelect: () => addKeyframeForClip(c),
        },
        {
          id: 'quick_fx',
          label: 'Aplicar Efeito Rápido',
          icon: <Sparkles className="w-3.5 h-3.5" />,
          onSelect: () => applyQuickEffectToClip(c),
        },
        { type: 'divider', id: 'd_mv' },
        {
          id: 'left',
          label: 'Mover à esquerda',
          icon: <ChevronLeft className="w-3.5 h-3.5" />,
          onSelect: () => moveClip(c.id, -1),
        },
        {
          id: 'right',
          label: 'Mover à direita',
          icon: <ChevronRight className="w-3.5 h-3.5" />,
          onSelect: () => moveClip(c.id, 1),
        },
        ...(c.kind === 'video'
          ? [
              {
                id: 'mute',
                label: c.muted ? 'Ativar áudio' : 'Silenciar',
                icon: c.muted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />,
                shortcut: 'M',
                onSelect: () => updateClip(c.id, { muted: !c.muted }, true),
              },
            ]
          : []),
        {
          id: 'reset_fx',
          label: 'Resetar cor, VFX e escala',
          icon: <RotateCcw className="w-3.5 h-3.5" />,
          onSelect: () =>
            updateClip(
              c.id,
              {
                filter: 'none',
                brightness: 100,
                contrast: 100,
                saturate: 100,
                opacity: 1,
                scale: 1,
                rotation: 0,
                anchorX: 50,
                anchorY: 50,
                vfxVignette: 0,
                vfxChroma: 0,
                vfxBlur: 0,
                vfxGrain: 0,
                vfxLut: 'none',
              },
              true
            ),
        },
        { type: 'divider', id: 'd_del' },
        {
          id: 'del',
          label: 'Excluir',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          shortcut: 'Del',
          danger: true,
          onSelect: () => void removeClip(c),
        },
      ],
      c.kind === 'title' ? c.text || 'Título' : c.name
    );
  };

  const handleExportWebM = async () => {
    if (clips.length === 0) return;
    if (typeof MediaRecorder === 'undefined') {
      onNotify('Exportação WebM não suportada neste navegador.');
      return;
    }
    exportCancelledRef.current = false;
    setExportProgress(0);
    setPlaying(false);

    let stream: MediaStream | null = null;
    let rec: MediaRecorder | null = null;

    try {
      const maxDim = 720;
      const ratio = Math.min(maxDim / project.width, maxDim / project.height, 1);
      const cw = Math.max(320, Math.round(project.width * ratio));
      const ch = Math.max(320, Math.round(project.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const grainTile = createGrainTileCanvas();

      stream = canvas.captureStream(24);
      activeStreamRef.current = stream;

      const mime = pickSupportedWebmMimeType();
      try {
        rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      } catch {
        onNotify('Formato de vídeo WebM não suportado neste dispositivo.');
        return;
      }
      activeRecorderRef.current = rec;

      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const done = new Promise<Blob>((resolve) => {
        if (!rec) {
          resolve(new Blob([], { type: 'video/webm' }));
          return;
        }
        rec.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });
      rec.start();

      const drawCaption = (
        text: string,
        pos: 'top' | 'center' | 'bottom' = 'bottom',
        style: StudioSubtitleStyle = 'classic',
        progress01 = 0
      ) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        ctx.save();
        ctx.filter = 'none';
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        const fs = Math.max(16, Math.round(cw * 0.042));
        ctx.font = `700 ${fs}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const y = pos === 'top' ? ch * 0.12 : pos === 'center' ? ch * 0.5 : ch * 0.87;

        if (style === 'outline') {
          ctx.lineJoin = 'round';
          ctx.lineWidth = Math.max(4, Math.round(fs * 0.22));
          ctx.strokeStyle = '#000000';
          ctx.shadowColor = 'rgba(0,0,0,0.65)';
          ctx.shadowBlur = 4;
          ctx.strokeText(trimmed, cw / 2, y);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(trimmed, cw / 2, y);
        } else if (style === 'box') {
          const metrics = ctx.measureText(trimmed);
          const padX = Math.round(fs * 0.65);
          const padY = Math.round(fs * 0.36);
          const bw = metrics.width + padX * 2;
          const bh = fs + padY * 2;
          drawRoundedRectPath(ctx, cw / 2 - bw / 2, y - bh / 2, bw, bh, Math.round(fs * 0.35));
          ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(trimmed, cw / 2, y);
        } else if (style === 'highlight') {
          const words = trimmed.split(/\s+/);
          const activeIdx = Math.min(
            words.length - 1,
            Math.max(0, Math.floor(progress01 * words.length))
          );
          const spaceW = ctx.measureText(' ').width;
          const wordWidths = words.map((w) => ctx.measureText(w).width);
          const totalW =
            wordWidths.reduce((acc, w) => acc + w, 0) + spaceW * Math.max(0, words.length - 1);
          const padX = Math.round(fs * 0.5);
          const padY = Math.round(fs * 0.34);
          const bgW = totalW + padX * 2;
          const bgH = fs + padY * 2;
          drawRoundedRectPath(ctx, cw / 2 - bgW / 2, y - bgH / 2, bgW, bgH, Math.round(fs * 0.35));
          ctx.fillStyle = 'rgba(9, 12, 16, 0.68)';
          ctx.fill();

          ctx.textAlign = 'left';
          let cursorX = cw / 2 - totalW / 2;
          for (let i = 0; i < words.length; i++) {
            const w = words[i];
            const ww = wordWidths[i];
            if (i === activeIdx) {
              const hPadX = Math.round(fs * 0.22);
              const hPadY = Math.round(fs * 0.2);
              drawRoundedRectPath(
                ctx,
                cursorX - hPadX,
                y - fs / 2 - hPadY,
                ww + hPadX * 2,
                fs + hPadY * 2,
                Math.round(fs * 0.22)
              );
              ctx.fillStyle = '#FACC15';
              ctx.fill();
              ctx.fillStyle = '#0F172A';
              ctx.fillText(w, cursorX, y);
            } else {
              ctx.fillStyle = i < activeIdx ? '#FFFFFF' : 'rgba(255, 255, 255, 0.62)';
              ctx.fillText(w, cursorX, y);
            }
            cursorX += ww + spaceW;
          }
        } else {
          ctx.shadowColor = 'rgba(0,0,0,0.88)';
          ctx.shadowBlur = 10;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(trimmed, cw / 2, y);
        }
        ctx.restore();
      };

      const drawVfxPostPass = (clip: StudioFilmClip) => {
        // 1. Chromatic aberration pixel RGB channel shift
        const chroma = clip.vfxChroma ?? 0;
        if (chroma > 0) {
          const shift = Math.max(1, Math.round((chroma / 100) * Math.max(3, cw * 0.012)));
          try {
            const frame = ctx.getImageData(0, 0, cw, ch);
            const src = new Uint8ClampedArray(frame.data);
            const dst = frame.data;
            for (let y = 0; y < ch; y++) {
              const row = y * cw;
              for (let x = 0; x < cw; x++) {
                const idx = (row + x) * 4;
                const rx = Math.max(0, x - shift);
                const bx = Math.min(cw - 1, x + shift);
                dst[idx] = src[(row + rx) * 4];
                dst[idx + 2] = src[(row + bx) * 4 + 2];
              }
            }
            ctx.putImageData(frame, 0, 0);
          } catch {
            // Fallback subtle chromatic edge wash if canvas readback is unavailable
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            ctx.fillStyle = `rgba(239, 68, 68, ${(chroma / 100) * 0.12})`;
            ctx.fillRect(0, 0, cw, ch);
            ctx.restore();
          }
        }

        // 2. Color LUT tint overlay
        const lutSpec = COLOR_LUT_SPECS[clip.vfxLut ?? 'none'];
        if (lutSpec.canvasStops && lutSpec.canvasStops.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = lutSpec.blendMode ?? 'soft-light';
          ctx.globalAlpha = lutSpec.overlayOpacity ?? 0.75;
          const grad = lutSpec.canvasRadial
            ? ctx.createRadialGradient(cw / 2, ch / 2, cw * 0.12, cw / 2, ch / 2, Math.max(cw, ch) * 0.65)
            : ctx.createLinearGradient(0, 0, cw, ch);
          for (const [stop, color] of lutSpec.canvasStops) {
            grad.addColorStop(stop, color);
          }
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, cw, ch);
          ctx.restore();
        }

        // 3. Film Grain overlay
        const grain = clip.vfxGrain ?? 0;
        if (grain > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'overlay';
          ctx.globalAlpha = (grain / 100) * 0.34;
          const ox = -Math.floor(Math.random() * 64);
          const oy = -Math.floor(Math.random() * 64);
          for (let gx = ox; gx < cw; gx += 128) {
            for (let gy = oy; gy < ch; gy += 128) {
              ctx.drawImage(grainTile, gx, gy);
            }
          }
          ctx.restore();
        }

        // 4. Vignette overlay
        const vignette = clip.vfxVignette ?? 0;
        if (vignette > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          const innerR = Math.max(cw, ch) * Math.max(0.12, 0.48 - (vignette / 100) * 0.28);
          const outerR = Math.hypot(cw / 2, ch / 2);
          const vg = ctx.createRadialGradient(cw / 2, ch / 2, innerR, cw / 2, ch / 2, outerR);
          vg.addColorStop(0, 'rgba(0,0,0,0)');
          vg.addColorStop(1, `rgba(0,0,0,${((vignette / 100) * 0.92).toFixed(2)})`);
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, cw, ch);
          ctx.restore();
        }
      };

      const drawFrameTransform = (
        clip: StudioFilmClip,
        elapsedSec: number,
        segSec: number,
        drawContent: () => void
      ) => {
        const progress01 = Math.max(0, Math.min(1, elapsedSec / Math.max(0.01, segSec)));
        const xf = interpolateClipKeyframes(clip, progress01);
        const transDur = Math.min(clip.transitionDuration ?? 0.4, segSec * 0.45);
        let alpha = xf.opacity;
        let offsetX = 0;
        if (clip.transition === 'fade' || clip.transition === 'dissolve') {
          if (elapsedSec < transDur) alpha *= elapsedSec / Math.max(0.01, transDur);
          if (clip.transition === 'fade' && segSec - elapsedSec < transDur) {
            alpha *= (segSec - elapsedSec) / Math.max(0.01, transDur);
          }
        } else if (clip.transition === 'slide' && elapsedSec < transDur) {
          const p = elapsedSec / Math.max(0.01, transDur);
          offsetX = cw * (1 - p) * 0.35;
          alpha *= p;
        }

        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, cw, ch);

        const pivotX = (xf.anchorX / 100) * cw;
        const pivotY = (xf.anchorY / 100) * ch;
        const kfOffsetX = (xf.x / 100) * cw;
        const kfOffsetY = (xf.y / 100) * ch;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.filter = buildClipFilterCss(clip);
        ctx.translate(pivotX + offsetX + kfOffsetX, pivotY + kfOffsetY);
        if (xf.rotation) ctx.rotate((xf.rotation * Math.PI) / 180);
        if (xf.scale !== 1) ctx.scale(xf.scale, xf.scale);
        ctx.translate(cw / 2 - pivotX, ch / 2 - pivotY);
        drawContent();
        ctx.restore();

        drawVfxPostPass(clip);

        if (clip.caption) {
          drawCaption(
            clip.caption,
            clip.captionPos || 'bottom',
            clip.captionStyle || 'classic',
            progress01
          );
        }
        if (project.filmTitleOverlay) {
          drawCaption(project.filmTitleOverlay, 'bottom', 'classic', progress01);
        }
      };

      let elapsedTotal = 0;
      for (const clip of clips) {
        if (exportCancelledRef.current || !mountedRef.current) break;
        const segSec = Math.max(0.3, (clip.trimEnd - clip.trimStart) / (clip.speed || 1));
        const ms = segSec * 1000;
        const start = performance.now();
        const url = clip.blobId ? mediaUrls[clip.blobId] : undefined;

        if (clip.kind === 'title') {
          while (performance.now() - start < ms && !exportCancelledRef.current && mountedRef.current) {
            const elSec = (performance.now() - start) / 1000;
            drawFrameTransform(clip, elSec, segSec, () => {
              ctx.fillStyle = clip.bgColor || '#141923';
              ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
              ctx.fillStyle = clip.textColor || '#FFFFFF';
              const fs = Math.round(((clip.fontSize || 56) / 720) * cw);
              ctx.font = `700 ${Math.max(18, fs)}px "Plus Jakarta Sans", sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(clip.text || '', 0, 0);
            });
            if (mountedRef.current) {
              setExportProgress(
                Math.min(99, Math.round(((elapsedTotal + elSec) / Math.max(0.1, totalDuration)) * 100))
              );
            }
            await new Promise((r) => window.setTimeout(r, 42));
          }
        } else if (clip.kind === 'image' && url) {
          const img = await new Promise<HTMLImageElement | null>((resolve) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => resolve(null);
            el.src = url;
          });
          while (performance.now() - start < ms && !exportCancelledRef.current && mountedRef.current) {
            const elSec = (performance.now() - start) / 1000;
            drawFrameTransform(clip, elSec, segSec, () => {
              if (!img) return;
              const s =
                clip.fit === 'contain'
                  ? Math.min(cw / img.width, ch / img.height)
                  : Math.max(cw / img.width, ch / img.height);
              ctx.drawImage(img, (-img.width * s) / 2, (-img.height * s) / 2, img.width * s, img.height * s);
            });
            if (mountedRef.current) {
              setExportProgress(
                Math.min(99, Math.round(((elapsedTotal + elSec) / Math.max(0.1, totalDuration)) * 100))
              );
            }
            await new Promise((r) => window.setTimeout(r, 42));
          }
        } else if (clip.kind === 'video' && url) {
          const v = document.createElement('video');
          exportVideoRef.current = v;
          try {
            v.src = url;
            v.muted = true;
            v.playsInline = true;
            v.preload = 'auto';
            // Wait for loadedmetadata before seeking to trimStart so the seek is not ignored
            await new Promise<void>((resolve) => {
              if (v.readyState >= 1) {
                resolve();
                return;
              }
              const timer = window.setTimeout(resolve, 4000);
              const doneMeta = () => {
                window.clearTimeout(timer);
                resolve();
              };
              v.addEventListener('loadedmetadata', doneMeta, { once: true });
              v.addEventListener('error', doneMeta, { once: true });
            });
            if (clip.trimStart > 0.01) {
              await new Promise<void>((resolve) => {
                const timer = window.setTimeout(resolve, 1500);
                const doneSeek = () => {
                  window.clearTimeout(timer);
                  resolve();
                };
                v.addEventListener('seeked', doneSeek, { once: true });
                try {
                  v.currentTime = clip.trimStart;
                } catch {
                  doneSeek();
                }
              });
            }
            v.playbackRate = Math.max(0.25, Math.min(4, clip.speed || 1));
            await v.play().catch(() => {});
            while (performance.now() - start < ms && !exportCancelledRef.current && mountedRef.current) {
              const elSec = (performance.now() - start) / 1000;
              drawFrameTransform(clip, elSec, segSec, () => {
                if (!v.videoWidth || !v.videoHeight) return;
                const s =
                  clip.fit === 'contain'
                    ? Math.min(cw / v.videoWidth, ch / v.videoHeight)
                    : Math.max(cw / v.videoWidth, ch / v.videoHeight);
                ctx.drawImage(
                  v,
                  (-v.videoWidth * s) / 2,
                  (-v.videoHeight * s) / 2,
                  v.videoWidth * s,
                  v.videoHeight * s
                );
              });
              if (mountedRef.current) {
                setExportProgress(
                  Math.min(99, Math.round(((elapsedTotal + elSec) / Math.max(0.1, totalDuration)) * 100))
                );
              }
              await new Promise((r) => window.setTimeout(r, 42));
            }
          } finally {
            v.pause();
            v.removeAttribute('src');
            v.load();
            if (exportVideoRef.current === v) exportVideoRef.current = null;
          }
        }
        elapsedTotal += segSec;
      }

      if (rec.state !== 'inactive') {
        rec.stop();
      }
      const out = await done;
      if (!exportCancelledRef.current && mountedRef.current && out.size > 0) {
        triggerBlobDownload(`${project.name || 'video'}.webm`, out);
        onNotify('WebM exportado com VFX e legendas.');
      }
    } finally {
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      if (activeRecorderRef.current === rec) activeRecorderRef.current = null;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (activeStreamRef.current === stream) activeStreamRef.current = null;
      if (mountedRef.current) setExportProgress(null);
    }
  };

  // Current normalized progress within active preview clip (0..1)
  const clipProgress01 = useMemo(() => {
    if (!activeHit) return 0;
    return Math.max(
      0,
      Math.min(1, activeHit.localOffset / Math.max(0.01, activeHit.span.effectiveDuration))
    );
  }, [activeHit]);

  // Real-time keyframe interpolated transform for preview stage
  const liveTransform = useMemo(() => {
    if (!previewClip) {
      return { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, anchorX: 50, anchorY: 50 };
    }
    return interpolateClipKeyframes(previewClip, clipProgress01);
  }, [clipProgress01, previewClip]);

  // Compute live transition + keyframe + VFX filter CSS for preview stage
  const previewTransitionStyle = useMemo(() => {
    if (!previewClip || !activeHit) return {};
    const seg = activeHit.span.effectiveDuration;
    const t = activeHit.localOffset;
    const td = Math.min(previewClip.transitionDuration ?? 0.4, seg * 0.45);
    let opacity = liveTransform.opacity;
    let tx = liveTransform.x;
    const ty = liveTransform.y;
    if (playing) {
      if (previewClip.transition === 'fade' || previewClip.transition === 'dissolve') {
        if (t < td) opacity *= t / Math.max(0.01, td);
        if (previewClip.transition === 'fade' && seg - t < td) {
          opacity *= (seg - t) / Math.max(0.01, td);
        }
      } else if (previewClip.transition === 'slide' && t < td) {
        const p = t / Math.max(0.01, td);
        tx += (1 - p) * 28;
        opacity *= p;
      }
    }
    return {
      opacity: Math.max(0, Math.min(1, opacity)),
      transformOrigin: `${liveTransform.anchorX}% ${liveTransform.anchorY}%`,
      transform: `translate(${tx.toFixed(1)}%, ${ty.toFixed(1)}%) scale(${liveTransform.scale}) rotate(${liveTransform.rotation}deg)`,
      filter: buildClipFilterCss(previewClip, '#filmcraft-preview-chroma'),
    };
  }, [activeHit, liveTransform, playing, previewClip]);

  // Helper to start interactive on-canvas drag (scale / rotate / anchor)
  const startCanvasTransformDrag = (
    e: PointerEvent<HTMLElement>,
    mode: 'scale' | 'rotate' | 'anchor'
  ) => {
    if (!previewClip || !previewStageRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    setPlaying(false);
    setSelectedId(previewClip.id);
    pushHistory(clipsRef.current);

    const stageRect = previewStageRef.current.getBoundingClientRect();
    const anchorScreenX =
      stageRect.left + ((liveTransform.anchorX + liveTransform.x) / 100) * stageRect.width;
    const anchorScreenY =
      stageRect.top + ((liveTransform.anchorY + liveTransform.y) / 100) * stageRect.height;

    // Check if there is an existing keyframe near the current playhead offset
    let matchedKfIdx: number | null = null;
    if (previewClip.keyframes && previewClip.keyframes.length > 0) {
      const sorted = [...previewClip.keyframes].sort((a, b) => a.timeOffset - b.timeOffset);
      const found = sorted.findIndex((kf) => Math.abs(kf.timeOffset - clipProgress01) < 0.06);
      if (found >= 0) matchedKfIdx = found;
    }

    canvasTransformDragRef.current = {
      mode,
      clipId: previewClip.id,
      stageRect,
      anchorScreenX,
      anchorScreenY,
      startDist: Math.max(8, Math.hypot(e.clientX - anchorScreenX, e.clientY - anchorScreenY)),
      startAngle: Math.atan2(e.clientY - anchorScreenY, e.clientX - anchorScreenX),
      startScale: liveTransform.scale,
      startRotation: liveTransform.rotation,
      kfIndex: matchedKfIdx,
    };
    setIsTransformingCanvas(true);
  };

  // Keyframe helpers for Inspector
  const selectedKeyframes = useMemo<StudioFilmKeyframe[]>(() => {
    if (!selectedClip?.keyframes || selectedClip.keyframes.length === 0) return [];
    return [...selectedClip.keyframes].sort((a, b) => a.timeOffset - b.timeOffset);
  }, [selectedClip?.keyframes]);

  const safeSelectedKfIdx =
    selectedKeyframes.length > 0 ? Math.min(selectedKfIdx, selectedKeyframes.length - 1) : -1;
  const activeInspectorKf = safeSelectedKfIdx >= 0 ? selectedKeyframes[safeSelectedKfIdx] : null;

  const handleAddKeyframeAtPlayhead = () => {
    if (!selectedClip) return;
    const targetSpan = spans.find((s) => s.clip.id === selectedClip.id);
    const tNorm =
      targetSpan && playhead >= targetSpan.start && playhead <= targetSpan.end
        ? +Math.max(
            0,
            Math.min(1, (playhead - targetSpan.start) / Math.max(0.01, targetSpan.effectiveDuration))
          ).toFixed(2)
        : selectedKeyframes.length === 0
        ? 0
        : 1;
    const xf = interpolateClipKeyframes(selectedClip, tNorm);
    const nextKf: StudioFilmKeyframe = {
      timeOffset: tNorm,
      x: +xf.x.toFixed(1),
      y: +xf.y.toFixed(1),
      scale: +xf.scale.toFixed(2),
      rotation: Math.round(xf.rotation),
      opacity: +xf.opacity.toFixed(2),
      anchorX: Math.round(xf.anchorX),
      anchorY: Math.round(xf.anchorY),
      easing: activeInspectorKf?.easing ?? 'ease-in-out',
    };
    const existingIdx = selectedKeyframes.findIndex((k) => Math.abs(k.timeOffset - tNorm) < 0.03);
    const merged =
      existingIdx >= 0
        ? selectedKeyframes.map((k, i) => (i === existingIdx ? nextKf : k))
        : [...selectedKeyframes, nextKf].sort((a, b) => a.timeOffset - b.timeOffset);
    updateClip(selectedClip.id, { keyframes: merged }, true);
    const idx = merged.findIndex((k) => Math.abs(k.timeOffset - tNorm) < 0.005);
    setSelectedKfIdx(Math.max(0, idx));
    onNotify(`Keyframe em ${Math.round(tNorm * 100)}% salvo.`);
  };

  const handleSetInspectorKfEasing = (easing: StudioKeyframeEasing) => {
    if (!selectedClip || safeSelectedKfIdx < 0) return;
    const updated = selectedKeyframes.map((k, i) => {
      if (i === safeSelectedKfIdx) return { ...k, easing };
      if (safeSelectedKfIdx === 0 && i === 1 && selectedKeyframes.length === 2) {
        return { ...k, easing };
      }
      return k;
    });
    updateClip(selectedClip.id, { keyframes: updated }, true);
  };

  const handleDeleteInspectorKf = () => {
    if (!selectedClip || safeSelectedKfIdx < 0) return;
    const updated = selectedKeyframes.filter((_, i) => i !== safeSelectedKfIdx);
    updateClip(selectedClip.id, { keyframes: updated }, true);
    setSelectedKfIdx(Math.max(0, safeSelectedKfIdx - 1));
  };

  // Ruler ticks
  const rulerWidth = Math.max(520, Math.ceil((totalDuration + 4) * pxPerSec));
  const tickStep = pxPerSec >= 90 ? 0.5 : pxPerSec >= 40 ? 1 : 2;
  const ticks: number[] = [];
  for (let t = 0; t <= Math.ceil(totalDuration + 4); t = +(t + tickStep).toFixed(2)) {
    ticks.push(t);
  }

  const clipUrl = previewClip?.blobId ? mediaUrls[previewClip.blobId] : undefined;
  const previewChromaShiftPx = +(((previewClip?.vfxChroma ?? 0) / 100) * 6).toFixed(2);
  const previewLutSpec = COLOR_LUT_SPECS[previewClip?.vfxLut ?? 'none'];

  const inspectorBody = selectedClip ? (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <input
          type="text"
          value={selectedClip.name}
          onChange={(e) => updateClip(selectedClip.id, { name: e.target.value })}
          aria-label="Nome do clipe"
          className="font-semibold bg-transparent truncate flex-1 min-w-0 focus:outline-none focus:bg-[var(--cg-surface-soft)] px-1.5 py-0.5 rounded-md text-[var(--cg-ink)]"
        />
        <button
          type="button"
          onClick={() =>
            updateClip(
              selectedClip.id,
              {
                filter: 'none',
                brightness: 100,
                contrast: 100,
                saturate: 100,
                opacity: 1,
                scale: 1,
                rotation: 0,
                anchorX: 50,
                anchorY: 50,
                vfxVignette: 0,
                vfxChroma: 0,
                vfxBlur: 0,
                vfxGrain: 0,
                vfxLut: 'none',
              },
              true
            )
          }
          title="Resetar ajustes"
          aria-label="Resetar ajustes do clipe"
          className="p-1 rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {inspectorTab === 'clip' ? (
        <div className="space-y-3">
          {/* Title Card fields */}
          {selectedClip.kind === 'title' && (
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
              <input
                type="text"
                value={selectedClip.text || ''}
                onChange={(e) => updateClip(selectedClip.id, { text: e.target.value })}
                aria-label="Texto do cartão"
                placeholder="Texto do título"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)] text-[var(--cg-ink)]"
              />
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--cg-ink-muted)]">
                <label className="flex items-center gap-1.5">
                  <span>Fundo</span>
                  <input
                    type="color"
                    value={selectedClip.bgColor || '#141923'}
                    onChange={(e) => updateClip(selectedClip.id, { bgColor: e.target.value })}
                    className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>Texto</span>
                  <input
                    type="color"
                    value={selectedClip.textColor || '#F8FAFC'}
                    onChange={(e) => updateClip(selectedClip.id, { textColor: e.target.value })}
                    className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Tamanho</span>
                  <span className="font-mono tabular-nums">{selectedClip.fontSize || 56}px</span>
                </div>
                <input
                  type="range"
                  min={22}
                  max={110}
                  value={selectedClip.fontSize || 56}
                  onChange={(e) => updateClip(selectedClip.id, { fontSize: Number(e.target.value) })}
                  className="w-full accent-[var(--cg-accent)]"
                />
              </label>
              <div className="space-y-1 pt-0.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Presets de Título
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {ANIMATED_TITLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        updateClip(
                          selectedClip.id,
                          {
                            bgColor: preset.bgColor,
                            textColor: preset.textColor,
                            fontSize: preset.fontSize,
                            transition: preset.transition,
                            filter: preset.filter,
                            vfxChroma: preset.vfxChroma,
                            keyframes: preset.keyframes,
                          },
                          true
                        );
                        onNotify(`Preset de título "${preset.label}" aplicado.`);
                      }}
                      className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[10px] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] hover:text-[var(--cg-accent-text)] transition-colors text-left truncate cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Timing, Trim & Speed (0.5x - 4x) */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
              {selectedClip.kind === 'video' ? (
                <>
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)]">
                    <span className="text-[var(--cg-ink-muted)]">In</span>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      max={Math.max(0, +(selectedClip.trimEnd - 0.3).toFixed(1))}
                      value={+selectedClip.trimStart.toFixed(1)}
                      onChange={(e) =>
                        updateClip(selectedClip.id, {
                          trimStart: Math.max(0, Math.min(selectedClip.trimEnd - 0.3, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-12 bg-transparent text-right focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)]">
                    <span className="text-[var(--cg-ink-muted)]">Out</span>
                    <input
                      type="number"
                      step={0.1}
                      min={+(selectedClip.trimStart + 0.3).toFixed(1)}
                      max={+selectedClip.duration.toFixed(1)}
                      value={+selectedClip.trimEnd.toFixed(1)}
                      onChange={(e) =>
                        updateClip(selectedClip.id, {
                          trimEnd: Math.max(
                            selectedClip.trimStart + 0.3,
                            Math.min(selectedClip.duration, Number(e.target.value) || selectedClip.duration)
                          ),
                        })
                      }
                      className="w-12 bg-transparent text-right focus:outline-none"
                    />
                  </label>
                </>
              ) : (
                <label className="col-span-2 flex items-center justify-between px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--cg-ink-muted)]">Duração (s)</span>
                  <input
                    type="number"
                    step={0.5}
                    min={0.5}
                    max={60}
                    value={+(selectedClip.trimEnd - selectedClip.trimStart).toFixed(1)}
                    onChange={(e) => {
                      const dur = Math.max(0.5, Math.min(60, Number(e.target.value) || 1));
                      updateClip(selectedClip.id, {
                        duration: Math.max(selectedClip.duration, dur),
                        trimStart: 0,
                        trimEnd: dur,
                      });
                    }}
                    className="w-14 bg-transparent text-right focus:outline-none"
                  />
                </label>
              )}
            </div>

            {/* Speed Control: 0.5x to 4x Preset Chips + Fine Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--cg-ink-muted)]">Velocidade</span>
                <span className="font-mono tabular-nums text-[var(--cg-ink)]">
                  {(selectedClip.speed || 1).toFixed(2)}× · {getClipEffectiveDuration(selectedClip).toFixed(1)}s
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {SPEED_PRESETS.map((sp) => {
                  const isActive = Math.abs((selectedClip.speed || 1) - sp) < 0.02;
                  return (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => updateClip(selectedClip.id, { speed: sp }, true)}
                      className={`py-0.5 rounded-md border font-mono text-[10px] transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      {sp}x
                    </button>
                  );
                })}
              </div>
              <input
                type="range"
                min={0.5}
                max={4}
                step={0.05}
                aria-label="Controle fino de velocidade"
                value={Math.max(0.5, Math.min(4, selectedClip.speed || 1))}
                onPointerDown={() => pushHistory(clipsRef.current)}
                onChange={(e) => updateClip(selectedClip.id, { speed: Number(e.target.value) })}
                className="w-full accent-[var(--cg-accent)]"
              />
            </div>

            {/* Transition */}
            <select
              value={selectedClip.transition || 'none'}
              onChange={(e) =>
                updateClip(selectedClip.id, { transition: e.target.value as StudioFilmTransition }, true)
              }
              aria-label="Transição"
              className="w-full px-2 py-1.5 text-[11px] rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)] text-[var(--cg-ink)]"
            >
              {(Object.keys(TRANSITION_LABELS) as StudioFilmTransition[]).map((tr) => (
                <option key={tr} value={tr}>
                  Transição: {TRANSITION_LABELS[tr]}
                </option>
              ))}
            </select>

            {selectedClip.transition && selectedClip.transition !== 'none' && (
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">Duração da transição</span>
                  <span className="font-mono tabular-nums">{(selectedClip.transitionDuration ?? 0.4).toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.5}
                  step={0.1}
                  value={selectedClip.transitionDuration ?? 0.4}
                  onChange={(e) =>
                    updateClip(selectedClip.id, { transitionDuration: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--cg-accent)]"
                />
              </label>
            )}
          </div>

          {/* Audio for video clips */}
          {selectedClip.kind === 'video' && (
            <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--cg-ink-muted)]">Áudio</span>
                <button
                  type="button"
                  onClick={() => updateClip(selectedClip.id, { muted: !selectedClip.muted }, true)}
                  title="Silenciar (M)"
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] cursor-pointer ${
                    selectedClip.muted
                      ? 'border-[#F87171]/50 text-[#FCA5A5]'
                      : 'border-[var(--border-subtle)] text-[var(--cg-ink-muted)]'
                  }`}
                >
                  {selectedClip.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  <span>{selectedClip.muted ? 'Mudo' : `${Math.round((selectedClip.volume ?? 1) * 100)}%`}</span>
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                disabled={Boolean(selectedClip.muted)}
                value={Math.round((selectedClip.volume ?? 1) * 100)}
                onChange={(e) => updateClip(selectedClip.id, { volume: Number(e.target.value) / 100 })}
                className="w-full accent-[var(--cg-accent)] disabled:opacity-35"
              />
            </div>
          )}

          {/* Per-clip Dynamic Captions & Style Presets */}
          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="text-[11px] text-[var(--cg-ink-muted)]">Legenda dinâmica do clipe</div>
            <input
              type="text"
              value={selectedClip.caption || ''}
              onChange={(e) => updateClip(selectedClip.id, { caption: e.target.value })}
              placeholder="Texto neste clipe..."
              aria-label="Legenda do clipe"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)] text-[var(--cg-ink)]"
            />
            {selectedClip.caption && (
              <>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['top', 'Topo'],
                      ['center', 'Centro'],
                      ['bottom', 'Base'],
                    ] as const
                  ).map(([pos, lbl]) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => updateClip(selectedClip.id, { captionPos: pos })}
                      className={`py-0.5 text-[10px] rounded-md border cursor-pointer ${
                        (selectedClip.captionPos || 'bottom') === pos
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1 pt-0.5">
                  {(Object.keys(CAPTION_STYLE_LABELS) as StudioSubtitleStyle[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateClip(selectedClip.id, { captionStyle: st }, true)}
                      className={`py-1 px-1.5 text-[10px] rounded-md border transition-colors cursor-pointer ${
                        (selectedClip.captionStyle || 'classic') === st
                          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                          : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                      }`}
                    >
                      {CAPTION_STYLE_LABELS[st]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Color LUTs & Basic Grade */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="text-[11px] font-medium text-[var(--cg-ink)] inline-flex items-center gap-1">
              <Palette className="w-3 h-3 text-[var(--cg-accent)]" /> LUTs &amp; Cor
            </div>
            <div className="grid grid-cols-3 gap-1">
              {COLOR_LUT_LIST.map((lutId: StudioColorLut) => {
                const spec = COLOR_LUT_SPECS[lutId];
                const active = (selectedClip.vfxLut ?? 'none') === lutId;
                return (
                  <button
                    key={lutId}
                    type="button"
                    onClick={() => updateClip(selectedClip.id, { vfxLut: lutId }, true)}
                    title={spec.label}
                    className={`flex items-center gap-1 px-1.5 py-1 rounded-md border text-[10px] cursor-pointer ${
                      active
                        ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                      style={{
                        background: `linear-gradient(135deg, ${spec.swatch[0]}, ${spec.swatch[1]})`,
                      }}
                    />
                    <span className="truncate">{spec.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {(
              [
                ['brightness', 'Brilho', 50, 160, 100, '%'],
                ['contrast', 'Contraste', 50, 160, 100, '%'],
                ['saturate', 'Saturação', 0, 200, 100, '%'],
              ] as const
            ).map(([key, lbl, min, max, def, unit]) => (
              <label key={key} className="block space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--cg-ink-muted)]">{lbl}</span>
                  <span className="font-mono tabular-nums">{selectedClip[key] ?? def}{unit}</span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={selectedClip[key] ?? def}
                  onChange={(e) => updateClip(selectedClip.id, { [key]: Number(e.target.value) })}
                  className="w-full accent-[var(--cg-accent)]"
                />
              </label>
            ))}
          </div>

          {/* Real-Time VFX Stack */}
          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="text-[11px] font-medium text-[var(--cg-ink)] inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[var(--cg-accent)]" /> Efeitos VFX
            </div>
            {(
              [
                ['vfxVignette', 'Vinheta', 0, 100, 1, 45, '%'],
                ['vfxChroma', 'Ab. Cromática', 0, 100, 1, 35, '%'],
                ['vfxBlur', 'Desfoque', 0, 20, 0.5, 4, 'px'],
                ['vfxGrain', 'Grão de Filme', 0, 100, 1, 35, '%'],
              ] as const
            ).map(([key, lbl, min, max, step, onVal, unit]) => {
              const val = selectedClip[key] ?? 0;
              return (
                <div key={key} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--cg-ink-muted)]">
                      <input
                        type="checkbox"
                        checked={val > 0}
                        onChange={(e) =>
                          updateClip(selectedClip.id, { [key]: e.target.checked ? onVal : 0 }, true)
                        }
                        className="accent-[var(--cg-accent)]"
                      />
                      <span>{lbl}</span>
                    </label>
                    <span className="font-mono tabular-nums">
                      {val}
                      {unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={val}
                    onChange={(e) => updateClip(selectedClip.id, { [key]: Number(e.target.value) })}
                    className="w-full accent-[var(--cg-accent)]"
                  />
                </div>
              );
            })}
          </div>

          {/* Transform & Anchor Point */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateClip(
                    selectedClip.id,
                    { fit: selectedClip.fit === 'contain' ? 'cover' : 'contain' },
                    true
                  )
                }
                className="flex-1 py-1 text-[10px] rounded-md bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)] hover:border-[var(--cg-accent)] cursor-pointer"
              >
                {selectedClip.fit === 'contain' ? 'Conter' : 'Preencher'}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateClip(selectedClip.id, { rotation: ((selectedClip.rotation || 0) + 90) % 360 }, true)
                }
                title="Girar 90°"
                aria-label="Girar 90 graus"
                className="inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded-md bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)] hover:border-[var(--cg-accent)] cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                <span className="font-mono">{selectedClip.rotation || 0}°</span>
              </button>
            </div>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--cg-ink-muted)]">Zoom</span>
                <span className="font-mono tabular-nums">{Math.round((selectedClip.scale ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={250}
                value={Math.round((selectedClip.scale ?? 1) * 100)}
                onChange={(e) => updateClip(selectedClip.id, { scale: Number(e.target.value) / 100 })}
                className="w-full accent-[var(--cg-accent)]"
              />
            </label>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--cg-ink-muted)]">Opacidade</span>
                <span className="font-mono tabular-nums">{Math.round((selectedClip.opacity ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round((selectedClip.opacity ?? 1) * 100)}
                onChange={(e) => updateClip(selectedClip.id, { opacity: Number(e.target.value) / 100 })}
                className="w-full accent-[var(--cg-accent)]"
              />
            </label>

            <div className="flex items-center justify-between text-[10px] text-[var(--cg-ink-muted)] pt-0.5">
              <span className="inline-flex items-center gap-1">
                <Crosshair className="w-3 h-3 text-[#F59E0B]" />
                Âncora ({selectedClip.anchorX ?? 50}%, {selectedClip.anchorY ?? 50}%)
              </span>
              <button
                type="button"
                onClick={() => updateClip(selectedClip.id, { anchorX: 50, anchorY: 50 }, true)}
                className="px-1.5 py-0.5 rounded-md border border-[var(--border-subtle)] hover:text-[var(--cg-ink)] cursor-pointer"
              >
                Centralizar
              </button>
            </div>
          </div>

          {/* Keyframes & Cubic Easing Curves */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--cg-ink)] inline-flex items-center gap-1">
                <Diamond className="w-3 h-3 text-[var(--cg-accent)]" /> Keyframes ({selectedKeyframes.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleAddKeyframeAtPlayhead}
                  title="Adicionar keyframe na posição atual"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] hover:bg-[var(--cg-accent)] hover:text-white text-[10px] font-medium cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>KF</span>
                </button>
                {activeInspectorKf && (
                  <button
                    type="button"
                    onClick={handleDeleteInspectorKf}
                    title="Remover keyframe selecionado"
                    aria-label="Remover keyframe"
                    className="p-0.5 rounded text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {selectedKeyframes.length > 0 && (
              <>
                <div className="flex flex-wrap gap-1">
                  {selectedKeyframes.map((kf, idx) => (
                    <button
                      key={`${kf.timeOffset}_${idx}`}
                      type="button"
                      onClick={() => {
                        setSelectedKfIdx(idx);
                        const sp = spans.find((s) => s.clip.id === selectedClip.id);
                        if (sp) {
                          setPlaying(false);
                          setPlayhead(sp.start + kf.timeOffset * sp.effectiveDuration);
                        }
                      }}
                      className={`px-1.5 py-0.5 rounded-md border font-mono text-[10px] cursor-pointer ${
                        idx === safeSelectedKfIdx
                          ? 'border-[#FACC15] bg-[#FACC15]/15 text-[#FDE047]'
                          : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)]'
                      }`}
                    >
                      {Math.round(kf.timeOffset * 100)}%
                    </button>
                  ))}
                </div>
                {activeInspectorKf && (
                  <div className="grid grid-cols-2 gap-1">
                    {KEYFRAME_EASING_LIST.map((easeId) => {
                      const isSel = (activeInspectorKf.easing ?? 'linear') === easeId;
                      return (
                        <button
                          key={easeId}
                          type="button"
                          onClick={() => handleSetInspectorKfEasing(easeId)}
                          className={`flex items-center gap-1 px-1.5 py-1 rounded-md border text-left cursor-pointer ${
                            isSel
                              ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                              : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                          }`}
                        >
                          <EasingCurveMini easing={easeId} active={isSel} />
                          <span className="text-[10px] truncate">
                            {KEYFRAME_EASING_SPECS[easeId].label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  ) : (
    <div className="py-10 text-center text-[11px] font-mono text-[var(--cg-ink-muted)]">—</div>
  );

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden bg-transparent select-none relative">
      <input
        ref={fileRef}
        type="file"
        multiple
        accept="video/*,image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleAddFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Main Column: Preview + Transport + Multi-row Timeline */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* Clean Mode Switch: Edição Ágil | Motion & VFX */}
        <div className="px-2.5 sm:px-3 py-1.5 min-h-11 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)] max-w-full overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setVfxMode(false)}
              className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                !vfxMode
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-xs'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              Edição &amp; Timeline
            </button>
            <button
              type="button"
              onClick={() => setVfxMode(true)}
              className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                vfxMode
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-xs'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)]'
              }`}
            >
              Motion &amp; VFX<span className="hidden sm:inline"> (2.5D / Keyframes)</span>
            </button>
          </div>
          <span className="hidden sm:inline font-mono text-[11px] text-[var(--cg-ink-muted)] tabular-nums">
            {project.width}×{project.height}
          </span>
        </div>

        {vfxMode ? (
          <VfxMotionPanel
            clipName={selectedClip?.name || project.name}
            clip={selectedClip}
            clipUrl={selectedClip?.blobId ? mediaUrls[selectedClip.blobId] : undefined}
            aspectRatio={
              project.width === project.height
                ? '1:1'
                : project.height > project.width
                ? '9:16'
                : project.width / project.height > 2
                ? '21:9'
                : '16:9'
            }
            onChangeAspectRatio={(r) => {
              const dims =
                r === '9:16'
                  ? { width: 720, height: 1280 }
                  : r === '1:1'
                  ? { width: 1080, height: 1080 }
                  : r === '21:9'
                  ? { width: 1680, height: 720 }
                  : { width: 1280, height: 720 };
              onUpdate(dims);
              onNotify(`Proporção ajustada para ${r} (${dims.width}×${dims.height}).`);
            }}
            onApplyAutoCaption={(txt) => {
              if (selectedClip) {
                updateClip(selectedClip.id, { caption: txt }, true);
                onNotify('Legenda automática aplicada ao clipe selecionado.');
              } else {
                onUpdate({ filmTitleOverlay: txt });
                onNotify('Legenda global aplicada ao projeto.');
              }
            }}
            onUpdateClip={(patch, record) => {
              if (selectedClip) {
                updateClip(selectedClip.id, patch, record);
              }
            }}
            onNotify={onNotify}
          />
        ) : (
        <>
        {/* Preview Stage */}
        <div
          onContextMenu={(e) => {
            if (previewClip) openClipContextMenu(e, previewClip);
          }}
          className="flex-1 min-h-[160px] flex items-center justify-center p-2.5 sm:p-4 overflow-hidden relative"
        >
          {/* Inline SVG filter for live chromatic aberration on preview stage */}
          <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
            <defs>
              <filter id="filmcraft-preview-chroma" colorInterpolationFilters="sRGB">
                <feColorMatrix
                  in="SourceGraphic"
                  type="matrix"
                  values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                  result="r"
                />
                <feOffset in="r" dx={-previewChromaShiftPx} dy="0" result="rShift" />
                <feColorMatrix
                  in="SourceGraphic"
                  type="matrix"
                  values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                  result="g"
                />
                <feColorMatrix
                  in="SourceGraphic"
                  type="matrix"
                  values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                  result="b"
                />
                <feOffset in="b" dx={previewChromaShiftPx} dy="0" result="bShift" />
                <feBlend in="rShift" in2="g" mode="screen" result="rg" />
                <feBlend in="rg" in2="bShift" mode="screen" />
              </filter>
            </defs>
          </svg>

          <div
            ref={previewStageRef}
            className="relative max-w-full max-h-[210px] sm:max-h-[360px] lg:max-h-[420px] rounded-xl overflow-hidden border border-white/12 shadow-2xl flex items-center justify-center bg-black"
            style={{
              aspectRatio: `${project.width} / ${project.height}`,
              ...(project.height >= project.width
                ? { height: '100%', width: 'auto' }
                : { width: 'min(100%, 740px)', height: 'auto' }),
            }}
          >
            {!previewClip ? (
              <div className="flex flex-col items-center gap-3 text-[var(--cg-ink-muted)] p-6">
                <Film className="w-7 h-7 opacity-60" />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--cg-accent)] text-white"
                  >
                    Adicionar mídia
                  </button>
                  <button
                    type="button"
                    onClick={addTitleCard}
                    className="px-3 py-1.5 text-xs rounded-lg bg-[#1B222C] border border-[var(--cg-border)] text-[#EDF2F7]"
                  >
                    Título
                  </button>
                </div>
              </div>
            ) : previewClip.kind === 'title' ? (
              <div
                className="w-full h-full flex items-center justify-center p-6 text-center"
                style={{
                  backgroundColor: previewClip.bgColor || '#141923',
                  ...previewTransitionStyle,
                }}
              >
                <span
                  className="font-editorial font-semibold leading-tight"
                  style={{
                    color: previewClip.textColor || '#F8FAFC',
                    fontSize: `${Math.max(18, Math.round((previewClip.fontSize || 56) * 0.55))}px`,
                  }}
                >
                  {previewClip.text || 'Título'}
                </span>
              </div>
            ) : previewClip.kind === 'image' ? (
              clipUrl ? (
                <img
                  src={clipUrl}
                  alt={previewClip.name}
                  draggable={false}
                  style={previewTransitionStyle}
                  className={`w-full h-full ${previewClip.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)] bg-[#0E1116]">
                  {previewClip.name}
                </div>
              )
            ) : clipUrl ? (
              <video
                ref={videoRef}
                src={clipUrl}
                playsInline
                style={previewTransitionStyle}
                className={`w-full h-full ${previewClip.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)] bg-[#0E1116]">
                {previewClip.name}
              </div>
            )}

            {/* Real-Time Color LUT Overlay */}
            {previewClip && previewLutSpec.overlayGradient && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: previewLutSpec.overlayGradient,
                  mixBlendMode: previewLutSpec.cssBlendMode,
                  opacity: previewLutSpec.overlayOpacity ?? 0.75,
                }}
              />
            )}

            {/* Real-Time Film Grain Overlay */}
            {previewClip && (previewClip.vfxGrain ?? 0) > 0 && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  opacity: ((previewClip.vfxGrain ?? 0) / 100) * 0.52,
                  mixBlendMode: 'overlay',
                  backgroundImage:
                    'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 0), radial-gradient(rgba(15,23,42,0.55) 1px, transparent 0)',
                  backgroundSize: '6px 6px',
                  backgroundPosition: `${Math.round(playhead * 41) % 6}px ${Math.round(playhead * 59) % 6}px, 3px 3px`,
                }}
              />
            )}

            {/* Real-Time Vignette Overlay */}
            {previewClip && (previewClip.vfxVignette ?? 0) > 0 && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: `radial-gradient(ellipse at center, transparent ${Math.max(
                    16,
                    72 - (previewClip.vfxVignette ?? 0) * 0.45
                  )}%, rgba(0,0,0,${(((previewClip.vfxVignette ?? 0) / 100) * 0.92).toFixed(2)}) 100%)`,
                }}
              />
            )}

            {/* Interactive On-Canvas Transform Overlay (Scale Corners + Top Rotation Knob + Draggable Anchor Crosshair) */}
            {previewClip && !playing && showTransformOverlay && (
              <div className="absolute inset-0 pointer-events-none z-10">
                {/* Transformable Bounding Box */}
                <div
                  className="absolute inset-[10%] border border-dashed border-[#38BDF8]/80 rounded-sm pointer-events-none"
                  style={{
                    transformOrigin: `${liveTransform.anchorX}% ${liveTransform.anchorY}%`,
                    transform: `translate(${liveTransform.x.toFixed(1)}%, ${liveTransform.y.toFixed(1)}%) scale(${liveTransform.scale}) rotate(${liveTransform.rotation}deg)`,
                  }}
                >
                  {/* Top Rotation Knob Handle */}
                  <div className="absolute left-1/2 -top-7 -translate-x-1/2 flex flex-col items-center pointer-events-auto">
                    <button
                      type="button"
                      onPointerDown={(e) => startCanvasTransformDrag(e, 'rotate')}
                      title="Arrastar para girar (Shift = 15°)"
                      aria-label="Alça de rotação no canvas"
                      className="w-5 h-5 rounded-full bg-[#38BDF8] text-[#090C10] border border-white shadow flex items-center justify-center cursor-grab active:cursor-grabbing hover:scale-110 transition-transform"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                    <div className="w-px h-2 bg-[#38BDF8]" />
                  </div>

                  {/* 4 Corner Scale Handles */}
                  {(
                    [
                      ['nw', '-top-1.5 -left-1.5 cursor-nwse-resize'],
                      ['ne', '-top-1.5 -right-1.5 cursor-nesw-resize'],
                      ['sw', '-bottom-1.5 -left-1.5 cursor-nesw-resize'],
                      ['se', '-bottom-1.5 -right-1.5 cursor-nwse-resize'],
                    ] as const
                  ).map(([corner, posClass]) => (
                    <button
                      key={corner}
                      type="button"
                      onPointerDown={(e) => startCanvasTransformDrag(e, 'scale')}
                      title="Arrastar para escalar"
                      aria-label={`Alça de escala ${corner}`}
                      className={`absolute w-3 h-3 rounded-[2px] bg-white border-2 border-[#38BDF8] shadow pointer-events-auto hover:scale-125 transition-transform ${posClass}`}
                    />
                  ))}
                </div>

                {/* Draggable Anchor Point Crosshair */}
                <button
                  type="button"
                  onPointerDown={(e) => startCanvasTransformDrag(e, 'anchor')}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    updateClip(previewClip.id, { anchorX: 50, anchorY: 50 }, true);
                    onNotify('Ponto de âncora centralizado (50%, 50%).');
                  }}
                  title="Arrastar ponto de âncora (duplo clique centraliza)"
                  aria-label="Ponto de âncora"
                  style={{
                    left: `${Math.max(4, Math.min(96, liveTransform.anchorX + liveTransform.x))}%`,
                    top: `${Math.max(4, Math.min(96, liveTransform.anchorY + liveTransform.y))}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-black/45 border border-[#F59E0B] text-[#F59E0B] flex items-center justify-center cursor-move pointer-events-auto shadow hover:scale-110 transition-transform"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                </button>

                {/* Live Transform HUD Readout */}
                {isTransformingCanvas && (
                  <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 border border-[#38BDF8]/40 text-[10px] font-mono text-[#E0F2FE] tabular-nums">
                    {Math.round(liveTransform.scale * 100)}% · {Math.round(liveTransform.rotation)}° · Âncora{' '}
                    {Math.round(liveTransform.anchorX)}%,{Math.round(liveTransform.anchorY)}%
                  </div>
                )}
              </div>
            )}

            {/* Per-clip Dynamic Caption Overlay (classic / outline / box / highlight) */}
            {previewClip?.caption && (() => {
              const style: StudioSubtitleStyle = previewClip.captionStyle || 'classic';
              const posClass =
                previewClip.captionPos === 'top'
                  ? 'top-4'
                  : previewClip.captionPos === 'center'
                  ? 'top-1/2 -translate-y-1/2'
                  : 'bottom-10';
              const words = previewClip.caption.trim().split(/\s+/);
              const activeWordIdx = Math.min(
                words.length - 1,
                Math.max(0, Math.floor(clipProgress01 * words.length))
              );

              return (
                <div className={`absolute inset-x-4 text-center pointer-events-none z-20 ${posClass}`}>
                  {style === 'outline' ? (
                    <span
                      className="text-base font-extrabold tracking-wide text-white"
                      style={{
                        WebkitTextStroke: '1.5px #000000',
                        textShadow:
                          '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 3px 8px rgba(0,0,0,0.9)',
                      }}
                    >
                      {previewClip.caption}
                    </span>
                  ) : style === 'box' ? (
                    <span className="inline-block px-3 py-1 rounded-lg bg-black/75 backdrop-blur-sm border border-white/15 text-sm font-semibold text-white shadow-lg">
                      {previewClip.caption}
                    </span>
                  ) : style === 'highlight' ? (
                    <span className="inline-flex flex-wrap items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-[#090C10]/70 backdrop-blur-xs">
                      {words.map((word, idx) => (
                        <span
                          key={`${word}_${idx}`}
                          className={`text-sm font-bold transition-all duration-150 ${
                            idx === activeWordIdx
                              ? 'px-1.5 py-0.5 rounded bg-[#FACC15] text-[#0F172A] scale-105 shadow'
                              : idx < activeWordIdx
                              ? 'text-white'
                              : 'text-white/60'
                          }`}
                        >
                          {word}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 text-sm font-semibold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                      {previewClip.caption}
                    </span>
                  )}
                </div>
              );
            })()}

            {/* Global fixed overlay */}
            {project.filmTitleOverlay && (
              <div className="absolute bottom-3 inset-x-4 text-center pointer-events-none z-20">
                <span className="text-xs font-semibold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                  {project.filmTitleOverlay}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Transport & Quick Edit Bar */}
        <div className="px-2 sm:px-3 py-1.5 border-t border-[var(--cg-border)] bg-[var(--cg-surface)] flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full py-0.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Adicionar vídeo ou imagem"
              aria-label="Adicionar mídia"
              className="p-2 rounded-lg bg-[#0E1116] border border-[var(--cg-border)] hover:border-[var(--cg-accent)] shrink-0"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={addTitleCard}
              title="Cartão de título"
              aria-label="Cartão de título"
              className="p-2 rounded-lg bg-[#0E1116] border border-[var(--cg-border)] hover:border-[var(--cg-accent)] shrink-0"
            >
              <Type className="w-4 h-4" />
            </button>
            <div className="w-px h-5 bg-[var(--cg-border)] mx-0.5 shrink-0" />

            {/* Razor / Blade Mode Toggle (Shortcut B) */}
            <button
              type="button"
              onClick={() => {
                setRazorMode((prev) => {
                  const next = !prev;
                  if (!next) setRazorHoverTime(null);
                  return next;
                });
              }}
              title="Ferramenta Lâmina — clique no clipe para cortar (B)"
              aria-label="Ferramenta Lâmina"
              aria-pressed={razorMode}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors shrink-0 ${
                razorMode
                  ? 'border-[#F43F5E] bg-[#F43F5E]/20 text-[#FDA4AF]'
                  : 'border-[var(--cg-border)] bg-[#0E1116] text-[var(--cg-ink-muted)] hover:text-white'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lâmina</span>
              <span className="font-mono text-[9px] opacity-75">B</span>
            </button>

            {/* Magnetic Snapping Toggle */}
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              title={snapEnabled ? 'Ímã Magnético ativo (Snapping)' : 'Ímã Magnético desativado'}
              aria-label="Ímã Magnético"
              aria-pressed={snapEnabled}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors shrink-0 ${
                snapEnabled
                  ? 'border-[#F59E0B]/70 bg-[#F59E0B]/15 text-[#FCD34D]'
                  : 'border-[var(--cg-border)] bg-[#0E1116] text-[var(--cg-ink-muted)] hover:text-white'
              }`}
            >
              <Magnet className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Ímã</span>
            </button>

            {/* On-Canvas Transform Overlay Toggle */}
            <button
              type="button"
              onClick={() => setShowTransformOverlay((v) => !v)}
              title="Mostrar/ocultar controles transformáveis no canvas"
              aria-label="Controles no canvas"
              aria-pressed={showTransformOverlay}
              className={`p-2 rounded-lg border transition-colors shrink-0 ${
                showTransformOverlay
                  ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#7DD3FC]'
                  : 'border-transparent text-[var(--cg-ink-muted)] hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => splitAtPlayheadOrMid(selectedClip)}
              title="Dividir no cursor (S)"
              aria-label="Dividir clipe no cursor"
              className="inline-flex px-2 py-1.5 rounded-lg text-[11px] font-mono text-[var(--cg-ink-muted)] hover:text-white hover:bg-white/[0.05] disabled:opacity-30 whitespace-nowrap shrink-0"
            >
              Cortar<span className="hidden sm:inline">&nbsp;(S)</span>
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && duplicateClip(selectedClip)}
              title="Duplicar (Ctrl+D)"
              aria-label="Duplicar clipe"
              className="inline-flex p-2 rounded-lg text-[var(--cg-ink-muted)] hover:text-white hover:bg-white/[0.05] disabled:opacity-30 shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && void removeClip(selectedClip)}
              title="Remover (Del)"
              aria-label="Remover clipe"
              className="p-2 rounded-lg text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] disabled:opacity-30 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-5 bg-[var(--cg-border)] mx-0.5 shrink-0" />
            <button
              type="button"
              disabled={history.length === 0}
              onClick={undo}
              title="Desfazer (Ctrl+Z)"
              aria-label="Desfazer"
              className="inline-flex p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-white disabled:opacity-30 shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={future.length === 0}
              onClick={redo}
              title="Refazer (Ctrl+Shift+Z)"
              aria-label="Refazer"
              className="inline-flex p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-white disabled:opacity-30 shrink-0"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Center playback controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={clips.length === 0}
              onClick={() => {
                setPlaying(false);
                setPlayhead(0);
              }}
              title="Início (Home)"
              aria-label="Ir ao início"
              className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] disabled:opacity-30 cursor-pointer transition-colors"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={clips.length === 0}
              onClick={() => setPlaying((v) => !v)}
              title={playing ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)'}
              aria-label={playing ? 'Pausar' : 'Reproduzir'}
              className="w-9 h-9 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] flex items-center justify-center shadow-sm hover:brightness-110 active:scale-[0.96] transition-all cursor-pointer disabled:opacity-40"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              disabled={clips.length === 0}
              onClick={() => {
                setPlaying(false);
                setPlayhead(totalDuration);
              }}
              title="Fim (End)"
              aria-label="Ir ao fim"
              className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] disabled:opacity-30 cursor-pointer transition-colors"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <span className="ml-1.5 px-2 py-0.5 rounded-md bg-[var(--cg-surface-soft)] border border-[var(--border-subtle)] text-[11px] font-mono tabular-nums text-[var(--cg-ink)]">
              {formatTimecode(playhead)}
              <span className="text-[var(--cg-ink-muted)]"> / {formatTimecode(totalDuration)}</span>
            </span>
            {/* Stereo VU Audio Level Meter */}
            <div
              className="hidden sm:flex flex-col gap-0.5 ml-2 px-1.5 py-1 rounded-md bg-[#0E1116] border border-[var(--cg-border)]"
              title="Medidor de nível de áudio estéreo (VU)"
              aria-label="Medidor de nível de áudio estéreo"
            >
              {(
                [
                  ['L', vuLevels.l],
                  ['R', vuLevels.r],
                ] as const
              ).map(([ch, level]) => (
                <div key={ch} className="flex items-center gap-1">
                  <span className="text-[8px] font-mono text-[var(--cg-ink-muted)] w-2">{ch}</span>
                  <div className="w-16 h-1.5 rounded-full bg-white/[0.06] overflow-hidden flex gap-px">
                    {Array.from({ length: 12 }).map((_, seg) => {
                      const threshold = ((seg + 1) / 12) * 100;
                      const lit = level >= threshold - 4;
                      const color =
                        seg >= 10
                          ? 'bg-rose-500'
                          : seg >= 7
                          ? 'bg-amber-400'
                          : 'bg-emerald-400';
                      return (
                        <span
                          key={seg}
                          className={`flex-1 h-full rounded-[1px] transition-opacity duration-75 ${
                            lit ? `${color} opacity-95` : 'bg-white/10 opacity-30'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right actions: zoom, fixed caption, mobile inspector, export */}
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={project.filmTitleOverlay || ''}
              onChange={(e) => onUpdate({ filmTitleOverlay: e.target.value })}
              placeholder="Legenda fixa"
              aria-label="Legenda fixa"
              className="hidden xl:block w-32 px-2 py-1 text-xs rounded-lg bg-[#0E1116] border border-[var(--cg-border)]"
            />
            <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-[#0E1116] border border-[var(--cg-border)]">
              <button
                type="button"
                onClick={() => setPxPerSec((z) => Math.max(24, z - 12))}
                title="Diminuir zoom da timeline"
                aria-label="Diminuir zoom da timeline"
                className="p-1 text-[var(--cg-ink-muted)] hover:text-white"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setPxPerSec((z) => Math.min(140, z + 12))}
                title="Aumentar zoom da timeline"
                aria-label="Aumentar zoom da timeline"
                className="p-1 text-[var(--cg-ink-muted)] hover:text-white"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              title="Ajustes do clipe"
              aria-label="Ajustes do clipe"
              className="md:hidden p-2 rounded-lg bg-[#0E1116] border border-[var(--cg-border)] text-[var(--cg-accent-text)]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={clips.length === 0 || exportProgress !== null}
              onClick={() => void handleExportWebM()}
              title="Exportar vídeo (.webm)"
              aria-label="Exportar WebM"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] hover:bg-[var(--cg-accent)] hover:text-white disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportProgress !== null ? `${exportProgress}%` : 'WebM'}</span>
            </button>
          </div>
        </div>

        {/* Interactive Scrubbable Multi-Track Timeline */}
        <div
          ref={trackRef}
          className="h-36 sm:h-40 border-t border-[var(--cg-border)] bg-[#0D1016] overflow-x-auto overflow-y-hidden touch-pan-x relative shrink-0"
        >
          <div className="relative h-full px-4" style={{ width: `${rulerWidth + 32}px` }}>
            {/* Time Ruler (click/drag to scrub) */}
            <div
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              className="h-7 border-b border-zinc-700/80 bg-[#121620] -mx-4 px-4 relative cursor-ew-resize touch-none"
              role="slider"
              aria-label="Linha do tempo"
              aria-valuemin={0}
              aria-valuemax={Math.round(totalDuration * 10) / 10}
              aria-valuenow={Math.round(playhead * 10) / 10}
              tabIndex={0}
            >
              {ticks.map((t) => {
                const isMajor = Math.abs(t - Math.round(t)) < 0.01;
                return (
                  <div
                    key={t}
                    style={{ left: `${16 + t * pxPerSec}px` }}
                    className="absolute bottom-0 flex flex-col items-start pointer-events-none"
                  >
                    {isMajor && (
                      <span className="text-[9.5px] font-mono font-semibold text-zinc-300 pl-1 leading-none mb-0.5 tabular-nums">
                        {t}s
                      </span>
                    )}
                    <div
                      className={`w-px ${isMajor ? 'h-3 bg-zinc-400/80' : 'h-1.5 bg-zinc-700'}`}
                    />
                  </div>
                );
              })}
            </div>

            {/* Video / Media Track */}
            <div className="relative h-16 mt-2.5 flex items-center rounded-lg bg-[#11151E] border border-zinc-800/70 px-0.5">
              {spans.map(({ clip: c, start, effectiveDuration }) => {
                const widthPx = Math.max(44, effectiveDuration * pxPerSec);
                const active = selectedClip?.id === c.id;
                const isDrop = dropClipId === c.id && dragClipId !== c.id;
                const kindLabel = c.kind === 'image' ? 'imagem' : c.kind === 'video' ? 'vídeo' : 'título';

                return (
                  <div
                    key={c.id}
                    draggable={!razorMode}
                    onDragStart={(e) => {
                      if (trimDragRef.current || razorMode) {
                        e.preventDefault();
                        return;
                      }
                      setDragClipId(c.id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropClipId(c.id);
                    }}
                    onDragLeave={() => setDropClipId(null)}
                    onDrop={(e) => handleDropClip(e, c.id)}
                    onDragEnd={() => {
                      setDragClipId(null);
                      setDropClipId(null);
                    }}
                    onPointerMove={(e) => {
                      if (!razorMode) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                      const rawCut = start + ratio * effectiveDuration;
                      const { snapped } = snapTimelineTime(rawCut, { includePlayhead: true });
                      setRazorHoverTime(
                        Math.max(start + 0.05, Math.min(start + effectiveDuration - 0.05, snapped))
                      );
                    }}
                    onPointerLeave={() => {
                      if (razorMode) setRazorHoverTime(null);
                    }}
                    onClick={(e) => {
                      if (razorMode) {
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                        const rawCut = start + ratio * effectiveDuration;
                        const { snapped } = snapTimelineTime(rawCut, { includePlayhead: true });
                        const cutTime = Math.max(
                          start + 0.05,
                          Math.min(start + effectiveDuration - 0.05, snapped)
                        );
                        setRazorHoverTime(null);
                        splitAtExactTimelineTime(cutTime);
                        return;
                      }
                      setSelectedId(c.id);
                      if (!playing && (playhead < start || playhead > start + effectiveDuration)) {
                        setPlayhead(start);
                      }
                    }}
                    onContextMenu={(e) => openClipContextMenu(e, c)}
                    style={{ width: `${widthPx}px` }}
                    className={`relative h-15 rounded-lg border overflow-hidden shrink-0 transition-colors group mr-0.5 ${
                      razorMode ? 'cursor-crosshair' : 'cursor-pointer'
                    } ${
                      isDrop
                        ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/60'
                        : active
                        ? 'border-[var(--cg-accent)] bg-[#1A2438]'
                        : 'border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-white/25'
                    }`}
                  >
                    {/* Thumbnail background preview */}
                    {c.thumbUrl && (
                      <div
                        className="absolute inset-0 bg-repeat-x bg-cover opacity-35 pointer-events-none"
                        style={{
                          backgroundImage: `url(${c.thumbUrl})`,
                          backgroundSize: 'auto 100%',
                        }}
                      />
                    )}
                    {c.kind === 'title' && (
                      <div
                        className="absolute inset-0 opacity-45 pointer-events-none"
                        style={{ backgroundColor: c.bgColor || '#141923' }}
                      />
                    )}

                    {/* Left trim drag handle */}
                    <div
                      role="button"
                      tabIndex={-1}
                      aria-label={`Aparar início de ${c.name}`}
                      title="Arrastar para aparar início"
                      onPointerDown={(e) => {
                        if (razorMode) return;
                        e.stopPropagation();
                        setSelectedId(c.id);
                        pushHistory(clipsRef.current);
                        trimDragRef.current = {
                          clipId: c.id,
                          edge: 'left',
                          startX: e.clientX,
                          spanStart: start,
                          origEffectiveDur: effectiveDuration,
                          origClip: { ...c },
                        };
                      }}
                      className={`absolute inset-y-0 left-0 w-2 z-10 cursor-ew-resize flex items-center justify-center ${
                        active ? 'bg-[var(--cg-accent)]/80' : 'bg-white/0 group-hover:bg-white/25'
                      }`}
                    >
                      <span className="w-0.5 h-5 rounded bg-white/80 opacity-0 group-hover:opacity-100" />
                    </div>

                    {/* Right trim drag handle */}
                    <div
                      role="button"
                      tabIndex={-1}
                      aria-label={`Aparar fim de ${c.name}`}
                      title="Arrastar para aparar fim"
                      onPointerDown={(e) => {
                        if (razorMode) return;
                        e.stopPropagation();
                        setSelectedId(c.id);
                        pushHistory(clipsRef.current);
                        trimDragRef.current = {
                          clipId: c.id,
                          edge: 'right',
                          startX: e.clientX,
                          spanStart: start,
                          origEffectiveDur: effectiveDuration,
                          origClip: { ...c },
                        };
                      }}
                      className={`absolute inset-y-0 right-0 w-2 z-10 cursor-ew-resize flex items-center justify-center ${
                        active ? 'bg-[var(--cg-accent)]/80' : 'bg-white/0 group-hover:bg-white/25'
                      }`}
                    >
                      <span className="w-0.5 h-5 rounded bg-white/80 opacity-0 group-hover:opacity-100" />
                    </div>

                    {/* Keyframe diamonds preview on clip bar */}
                    {c.keyframes && c.keyframes.length > 0 && (
                      <div className="absolute bottom-1 inset-x-2.5 h-2 pointer-events-none z-10">
                        {c.keyframes.map((kf, kfIdx) => (
                          <span
                            key={`${c.id}_kf_${kfIdx}`}
                            style={{ left: `${kf.timeOffset * 100}%` }}
                            className="absolute bottom-0 w-1.5 h-1.5 -ml-[3px] rotate-45 bg-[#FACC15] shadow"
                          />
                        ))}
                      </div>
                    )}

                    {/* Clip label & meta */}
                    <div className="relative z-0 h-full px-3 py-1.5 flex flex-col justify-between overflow-hidden pointer-events-none">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-[11px] font-medium leading-tight text-white truncate drop-shadow">
                          {c.kind === 'title' ? c.text || 'Título' : c.name}
                        </span>
                        {c.muted && <VolumeX className="w-2.5 h-2.5 text-[#FCA5A5] shrink-0" />}
                      </div>
                      <span className="text-[10px] font-mono leading-tight text-[#CBD5E1]/85 tabular-nums truncate whitespace-nowrap drop-shadow">
                        {effectiveDuration.toFixed(1)}s · {kindLabel}
                        {c.speed !== 1 ? ` · ${c.speed}×` : ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Captions / Subtitle Secondary Track */}
            <div className="relative h-6 mt-2 flex items-center">
              {spans.map(({ clip: c, effectiveDuration }) => {
                const widthPx = Math.max(44, effectiveDuration * pxPerSec);
                return (
                  <div
                    key={`cap_${c.id}`}
                    style={{ width: `${widthPx}px` }}
                    onClick={() => {
                      setSelectedId(c.id);
                      setInspectorOpen(true);
                    }}
                    className={`h-5 mr-0.5 rounded px-1.5 flex items-center overflow-hidden shrink-0 cursor-pointer text-[10px] ${
                      c.caption
                        ? 'bg-[#312E81]/60 border border-[#6366F1]/50 text-[#E0E7FF]'
                        : 'bg-white/[0.02] border border-dashed border-white/[0.06] text-transparent hover:text-[#64748B]'
                    }`}
                  >
                    <span className="truncate">{c.caption || '+ legenda'}</span>
                  </div>
                );
              })}
            </div>

            {/* Crisp Magnetic Snap Guide Line */}
            {snapGuideTime !== null && (
              <div
                style={{ left: `${16 + snapGuideTime * pxPerSec}px` }}
                className="absolute top-0 h-[142px] w-[1.5px] bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.9)] z-30 pointer-events-none"
              >
                <span className="absolute top-0.5 left-1 px-1 py-0.2 rounded bg-[#F59E0B] text-[#090C10] text-[8px] font-mono font-bold whitespace-nowrap">
                  {formatTimecode(snapGuideTime)}
                </span>
              </div>
            )}

            {/* Razor Tool Hover Cut Preview Line */}
            {razorMode && razorHoverTime !== null && (
              <div
                style={{ left: `${16 + razorHoverTime * pxPerSec}px` }}
                className="absolute top-7 h-[108px] w-0 border-l-2 border-dashed border-[#F43F5E] z-30 pointer-events-none"
              >
                <span className="absolute -top-4 -translate-x-1/2 px-1 rounded bg-[#F43F5E] text-white text-[8px] font-mono font-semibold whitespace-nowrap">
                  ✂ {formatTimecode(razorHoverTime)}
                </span>
              </div>
            )}

            {/* Vertical Playhead Line bounded cleanly across Ruler & Tracks */}
            <div
              style={{ left: `${16 + playhead * pxPerSec}px` }}
              className="absolute top-0 h-[142px] w-[2px] bg-[var(--accent-primary)] shadow-[0_0_8px_rgba(96,165,250,0.8)] z-20 pointer-events-none rounded-b"
            >
              <div className="w-3 h-3 -ml-[5px] bg-[var(--accent-primary)] rotate-45 -mt-0.5 rounded-[1.5px] ring-1 ring-white/50 shadow" />
            </div>
          </div>
        </div>
        </>
        )}
      </div>

      {/* Clip Inspector (Visual 2-Tab Sibling Header + Mobile Sheet) */}
      <CollapsibleInspectorPanel
        title="Inspetor de Vídeo"
        side="right"
        widthClass="w-72"
        storageKey="odira_panel_film"
        hideHeader
        hideMobileTrigger={!vfxMode}
        mobileOpen={inspectorOpen}
        onMobileOpenChange={setInspectorOpen}
      >
        {({ onCollapse, isMobile }) => (
          <div className="p-3.5">
            <div className="flex items-center justify-between gap-1.5 pb-2.5 mb-2.5 border-b border-[var(--border-subtle)]">
              <div role="tablist" aria-label="Abas do inspetor de vídeo" className="flex items-center gap-1 min-w-0 flex-1">
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === 'clip'}
                  onClick={() => setInspectorTab('clip')}
                  className={`flex-1 min-w-0 px-2 py-1.5 rounded-lg text-[10.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    inspectorTab === 'clip'
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/45'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] border border-transparent'
                  }`}
                >
                  Clipe &amp; Tempo
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === 'color'}
                  onClick={() => setInspectorTab('color')}
                  className={`flex-1 min-w-0 px-2 py-1.5 rounded-lg text-[10.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    inspectorTab === 'color'
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/45'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] border border-transparent'
                  }`}
                >
                  Cor &amp; Efeitos
                </button>
              </div>
              <button
                type="button"
                onClick={onCollapse}
                aria-label={isMobile ? 'Fechar inspetor' : 'Recolher inspetor'}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer shrink-0"
              >
                {isMobile ? (
                  <X className="w-[15px] h-[15px]" strokeWidth={1.75} />
                ) : (
                  <PanelRightClose className="w-[15px] h-[15px]" strokeWidth={1.75} />
                )}
              </button>
            </div>
            {inspectorBody}
          </div>
        )}
      </CollapsibleInspectorPanel>
    </div>
  );
}
