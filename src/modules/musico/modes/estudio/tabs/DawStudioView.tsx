import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { useCustomization } from '../../../../../core/contexts/CustomizationProvider';
import { MidiAndVoiceRack } from './MidiAndVoiceRack';
import {
  AudioLines,
  Circle,
  Copy,
  Disc3,
  Download,
  FolderInput,
  Mic,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { getBlob, saveBlob, triggerBlobDownload } from '../../../../../core/store/blobDb';
import type {
  DawTrackData,
  MusicDawState,
  MusicPianoRollState,
  MusicSequencerState,
  MusicTrack,
  SfxAudioItem,
  StudioProject,
} from '../../../../../core/types/vault';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import {
  createDefaultSynthParams,
  encodeWav16Bit,
  renderNotesToWav,
  type SynthPresetId,
} from '../../../engine/synthEngine';
import { MusicAudioHub } from '../../../engine/audioHub';
import { renderStudioTrackToWav } from '../../audio/tabs/SoundCraftTab';
import { renderSequencerStateToWav } from './SequencerView';

export type DawTrackKind = 'synth' | 'drum' | 'audio' | 'mic';
export type SnapDivision = '1/4' | '1/8' | '1/16' | 'tercina';
export type TimeSignature = '4/4' | '3/4' | '6/8';

export interface DawClip {
  id: string;
  name: string;
  startBeat: number;
  lengthBeats: number;
  blobId?: string;
  blob?: Blob;
  color: string;
}

export interface AutomationPoint {
  beat: number;
  value: number; // 0..1
}

export interface DawTrack {
  id: string;
  name: string;
  kind: DawTrackKind;
  color: string;
  muted: boolean;
  solo: boolean;
  armed: boolean;
  volumeDb: number; // -48..+6
  pan: number; // -1..+1
  clips: DawClip[];
  showAutomation: boolean;
  automationLane: 'volume' | 'pan';
  volumeAutomation: AutomationPoint[];
  panAutomation: AutomationPoint[];
}

export interface DawIncomingClip {
  title: string;
  blob: Blob;
  duration: number;
  bpm: number;
}

export interface DawImportSources {
  audioProjects?: StudioProject[];
  pianoRoll?: MusicPianoRollState;
  sequencer?: MusicSequencerState;
  vinylTracks?: MusicTrack[];
  sfxItems?: SfxAudioItem[];
}

export interface DawStudioViewProps {
  initialState?: MusicDawState;
  onChangeState?: (next: MusicDawState) => void;
  incomingClip?: DawIncomingClip | null;
  onConsumeIncomingClip?: () => void;
  importSources?: DawImportSources;
  onPublishToVinyl?: (payload: { title: string; blob: Blob; duration: number; bpm: number }) => void;
  onPublishToSfx?: (payload: { title: string; blob: Blob; duration: number }) => void;
  onNotify?: (msg: string) => void;
}

const TRACK_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#a855f7'];

function dbToGain(db: number): number {
  if (db <= -48) return 0;
  return Math.pow(10, db / 20);
}

function getSnapStepBeats(snap: SnapDivision): number {
  switch (snap) {
    case '1/4':
      return 1;
    case '1/8':
      return 0.5;
    case '1/16':
      return 0.25;
    case 'tercina':
      return 1 / 3;
  }
}

function getBeatsPerBar(ts: TimeSignature): number {
  if (ts === '3/4') return 3;
  if (ts === '6/8') return 6;
  return 4;
}

function serializeDawTracks(tracks: DawTrack[]): DawTrackData[] {
  return tracks.map((t) => ({
    id: t.id,
    name: t.name,
    kind: t.kind,
    color: t.color,
    muted: t.muted,
    solo: t.solo,
    armed: t.armed,
    volumeDb: t.volumeDb,
    pan: t.pan,
    clips: t.clips.map((c) => ({
      id: c.id,
      name: c.name,
      startBeat: c.startBeat,
      lengthBeats: c.lengthBeats,
      ...(c.blobId ? { blobId: c.blobId } : {}),
      color: c.color,
    })),
    showAutomation: t.showAutomation,
    automationLane: t.automationLane,
    volumeAutomation: t.volumeAutomation,
    panAutomation: t.panAutomation,
  }));
}

export function DawStudioView({
  initialState,
  onChangeState,
  incomingClip,
  onConsumeIncomingClip,
  importSources,
  onPublishToVinyl,
  onPublishToSfx,
  onNotify,
}: DawStudioViewProps) {
  const custom = useCustomization();
  const defaultBpm = Math.max(40, Math.min(240, Number(custom?.settings.music?.defaultBpm ?? 120)));
  const defaultMetronome = custom?.settings.music?.metronomeDefaultOn !== false;

  const [projectTitle, setProjectTitle] = useState(
    () => initialState?.projectTitle || 'Projeto O-DIRÃ Studio'
  );
  const [bpm, setBpm] = useState(() => initialState?.bpm ?? defaultBpm);
  const [timeSig, setTimeSig] = useState<TimeSignature>(() => initialState?.timeSig ?? '4/4');
  const [snap, setSnap] = useState<SnapDivision>(() => initialState?.snap ?? '1/4');
  const [zoomX, setZoomX] = useState(() => initialState?.zoomX ?? 36); // px per beat
  const [trackHeight, setTrackHeight] = useState(() => initialState?.trackHeight ?? 64);
  const [bladeMode, setBladeMode] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(
    () => initialState?.metronomeOn ?? defaultMetronome
  );
  const [loopEnabled, setLoopEnabled] = useState(() => initialState?.loopEnabled ?? true);
  const [loopStartBeat, setLoopStartBeat] = useState(() => initialState?.loopStartBeat ?? 0);
  const [loopEndBeat, setLoopEndBeat] = useState(() => initialState?.loopEndBeat ?? 16);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [countInBeat, setCountInBeat] = useState<number | null>(null);
  const [playheadBeat, setPlayheadBeat] = useState(0);
  const [selectedClipRef, setSelectedClipRef] = useState<{ trackId: string; clipId: string } | null>(null);
  const [rendering, setRendering] = useState(false);
  const [meterLevel, setMeterLevel] = useState(0);

  const [tracks, setTracks] = useState<DawTrack[]>(() => {
    if (initialState && Array.isArray(initialState.tracks)) {
      return initialState.tracks.map((t) => ({
        ...t,
        clips: (t.clips || []).map((c) => ({ ...c })),
      }));
    }
    return [
      {
        id: generateId('trk'),
        name: 'Synth Lead',
        kind: 'synth',
        color: '#6366f1',
        muted: false,
        solo: false,
        armed: false,
        volumeDb: -3,
        pan: 0,
        clips: [{ id: generateId('clp'), name: 'Melodia Intro', startBeat: 0, lengthBeats: 8, color: '#6366f1' }],
        showAutomation: false,
        automationLane: 'volume',
        volumeAutomation: [
          { beat: 0, value: 0.75 },
          { beat: 8, value: 0.9 },
          { beat: 16, value: 0.7 },
        ],
        panAutomation: [
          { beat: 0, value: 0.5 },
          { beat: 16, value: 0.5 },
        ],
      },
      {
        id: generateId('trk'),
        name: 'Bateria / Beat',
        kind: 'drum',
        color: '#10b981',
        muted: false,
        solo: false,
        armed: false,
        volumeDb: -2,
        pan: 0,
        clips: [{ id: generateId('clp'), name: 'Groove Principal', startBeat: 0, lengthBeats: 16, color: '#10b981' }],
        showAutomation: false,
        automationLane: 'volume',
        volumeAutomation: [
          { beat: 0, value: 0.85 },
          { beat: 16, value: 0.85 },
        ],
        panAutomation: [
          { beat: 0, value: 0.5 },
          { beat: 16, value: 0.5 },
        ],
      },
      {
        id: generateId('trk'),
        name: 'Voz / Microfone',
        kind: 'mic',
        color: '#ec4899',
        muted: false,
        solo: false,
        armed: true,
        volumeDb: 0,
        pan: 0,
        clips: [],
        showAutomation: false,
        automationLane: 'volume',
        volumeAutomation: [
          { beat: 0, value: 0.8 },
          { beat: 16, value: 0.8 },
        ],
        panAutomation: [
          { beat: 0, value: 0.5 },
          { beat: 16, value: 0.5 },
        ],
      },
    ];
  });

  // Hydrate persisted clip blobs from IndexedDB on mount
  useEffect(() => {
    const missingBlobIds = new Set<string>();
    for (const trk of tracksRef.current) {
      for (const clp of trk.clips) {
        if (clp.blobId && !clp.blob) missingBlobIds.add(clp.blobId);
      }
    }
    if (missingBlobIds.size === 0) return;
    let alive = true;
    void Promise.all(
      Array.from(missingBlobIds).map(async (blobId) => ({
        blobId,
        blob: await getBlob(blobId),
      }))
    ).then((loaded) => {
      if (!alive) return;
      const blobMap = new Map<string, Blob>();
      for (const entry of loaded) {
        if (entry.blob) blobMap.set(entry.blobId, entry.blob);
      }
      if (blobMap.size === 0) return;
      setTracks((prev) =>
        prev.map((t) => ({
          ...t,
          clips: t.clips.map((c) =>
            c.blobId && !c.blob && blobMap.has(c.blobId)
              ? { ...c, blob: blobMap.get(c.blobId) }
              : c
          ),
        }))
      );
    });
    return () => {
      alive = false;
    };
  }, []);

  // Persist DAW state changes (debounced + flush on unmount)
  const onChangeStateRef = useRef(onChangeState);
  onChangeStateRef.current = onChangeState;
  const didMountDawRef = useRef(false);
  const dawDirtyRef = useRef(false);
  const buildDawSnapshot = useCallback(
    (): MusicDawState => ({
      projectTitle,
      bpm,
      timeSig,
      snap,
      zoomX,
      trackHeight,
      metronomeOn,
      loopEnabled,
      loopStartBeat,
      loopEndBeat,
      tracks: serializeDawTracks(tracks),
      updatedAt: new Date().toISOString(),
    }),
    [
      projectTitle,
      bpm,
      timeSig,
      snap,
      zoomX,
      trackHeight,
      metronomeOn,
      loopEnabled,
      loopStartBeat,
      loopEndBeat,
      tracks,
    ]
  );
  const latestDawSnapshotRef = useRef<MusicDawState | null>(null);
  latestDawSnapshotRef.current = buildDawSnapshot();

  useEffect(() => {
    if (!didMountDawRef.current) {
      didMountDawRef.current = true;
      return;
    }
    if (!onChangeStateRef.current) return;
    dawDirtyRef.current = true;
    const t = window.setTimeout(() => {
      dawDirtyRef.current = false;
      if (latestDawSnapshotRef.current) {
        onChangeStateRef.current?.(latestDawSnapshotRef.current);
      }
    }, 220);
    return () => window.clearTimeout(t);
  }, [
    projectTitle,
    bpm,
    timeSig,
    snap,
    zoomX,
    trackHeight,
    metronomeOn,
    loopEnabled,
    loopStartBeat,
    loopEndBeat,
    tracks,
  ]);

  useEffect(() => {
    return () => {
      if (dawDirtyRef.current && latestDawSnapshotRef.current) {
        onChangeStateRef.current?.(latestDawSnapshotRef.current);
      }
    };
  }, []);

  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const lastMetroBeatRef = useRef<number>(-1);
  const playheadBeatRef = useRef<number>(0);
  playheadBeatRef.current = playheadBeat;
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const activeMicStreamRef = useRef<MediaStream | null>(null);
  const recordSessionTokenRef = useRef<number>(0);
  const recordedChunksRef = useRef<Blob[]>([]);
  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const decodedClipsRef = useRef<Map<string, AudioBuffer>>(new Map());
  const hydratingBlobIdsRef = useRef<Set<string>>(new Set());
  const decodingClipKeysRef = useRef<Set<string>>(new Set());
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const trackNodesRef = useRef<Map<string, { gain: GainNode; panner: StereoPannerNode }>>(new Map());
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const beatsPerBar = getBeatsPerBar(timeSig);
  const totalBeats = useMemo(() => {
    const maxClipEnd = tracks.reduce(
      (max, t) => t.clips.reduce((m, c) => Math.max(m, c.startBeat + c.lengthBeats), max),
      32
    );
    return Math.max(32, Math.ceil(maxClipEnd / beatsPerBar) * beatsPerBar);
  }, [tracks, beatsPerBar]);

  const transportLoopRef = useRef({ loopEnabled, loopStartBeat, loopEndBeat, totalBeats, metronomeOn, bpm, beatsPerBar });
  transportLoopRef.current = { loopEnabled, loopStartBeat, loopEndBeat, totalBeats, metronomeOn, bpm, beatsPerBar };

  // Hydrate missing blobs from IndexedDB and decode clip AudioBuffers whenever tracks change
  useEffect(() => {
    let alive = true;
    const missingBlobIds = new Set<string>();
    const toDecode: Array<{ key: string; blob: Blob }> = [];

    for (const trk of tracks) {
      for (const clp of trk.clips) {
        if (clp.blobId && !clp.blob && !hydratingBlobIdsRef.current.has(clp.blobId)) {
          missingBlobIds.add(clp.blobId);
        }
        if (clp.blob) {
          const key = clp.blobId || clp.id;
          if (!decodedClipsRef.current.has(key) && !decodingClipKeysRef.current.has(key)) {
            toDecode.push({ key, blob: clp.blob });
          }
        }
      }
    }

    if (missingBlobIds.size > 0) {
      for (const id of missingBlobIds) hydratingBlobIdsRef.current.add(id);
      void Promise.all(
        Array.from(missingBlobIds).map(async (blobId) => ({
          blobId,
          blob: await getBlob(blobId),
        }))
      ).then((loaded) => {
        if (!alive) return;
        const blobMap = new Map<string, Blob>();
        for (const entry of loaded) {
          if (entry.blob) blobMap.set(entry.blobId, entry.blob);
        }
        if (blobMap.size === 0) return;
        setTracks((prev) =>
          prev.map((t) => ({
            ...t,
            clips: t.clips.map((c) =>
              c.blobId && !c.blob && blobMap.has(c.blobId)
                ? { ...c, blob: blobMap.get(c.blobId) }
                : c
            ),
          }))
        );
      });
    }

    if (toDecode.length > 0) {
      const ctx = MusicAudioHub.getContext();
      for (const item of toDecode) {
        decodingClipKeysRef.current.add(item.key);
        void item.blob
          .arrayBuffer()
          .then((buf) => ctx.decodeAudioData(buf.slice(0)))
          .then((decoded) => {
            if (alive) decodedClipsRef.current.set(item.key, decoded);
          })
          .catch(() => {
            // ignore unsupported/unplayable blob
          })
          .finally(() => {
            decodingClipKeysRef.current.delete(item.key);
          });
      }
    }

    return () => {
      alive = false;
    };
  }, [tracks]);

  // Consume incoming clip from PianoRoll or Sequencer (persist blob to IndexedDB)
  useEffect(() => {
    if (!incomingClip) return;
    const clipBeats = Math.max(2, Math.round((incomingClip.duration / (60 / incomingClip.bpm)) * 4) / 4);
    const color = TRACK_COLORS[tracksRef.current.length % TRACK_COLORS.length];
    const blobId = generateId('daw_clip');
    void saveBlob(blobId, incomingClip.blob, {
      name: `${incomingClip.title}.wav`,
      type: incomingClip.blob.type || 'audio/wav',
    }).catch(() => {});
    const newTrack: DawTrack = {
      id: generateId('trk'),
      name: incomingClip.title,
      kind: 'audio',
      color,
      muted: false,
      solo: false,
      armed: false,
      volumeDb: -2,
      pan: 0,
      clips: [
        {
          id: generateId('clp'),
          name: incomingClip.title,
          startBeat: 0,
          lengthBeats: clipBeats,
          blobId,
          blob: incomingClip.blob,
          color,
        },
      ],
      showAutomation: false,
      automationLane: 'volume',
      volumeAutomation: [
        { beat: 0, value: 0.85 },
        { beat: clipBeats, value: 0.85 },
      ],
      panAutomation: [
        { beat: 0, value: 0.5 },
        { beat: clipBeats, value: 0.5 },
      ],
    };
    setTracks((prev) => [...prev, newTrack]);
    onConsumeIncomingClip?.();
  }, [incomingClip, onConsumeIncomingClip]);

  const ensureCtx = useCallback(() => {
    const shared = MusicAudioHub.getContext();
    ctxRef.current = shared;
    return shared;
  }, []);

  const triggerMetronomeClick = useCallback(
    (accent: boolean) => {
      const ctx = ensureCtx();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = accent ? 1100 : 760;
      g.gain.setValueAtTime(0.18, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
      osc.connect(g);
      g.connect(MusicAudioHub.getMasterInput());
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    },
    [ensureCtx]
  );

  const stopScheduledAudio = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore already stopped sources
      }
    }
    activeSourcesRef.current.clear();
    for (const nodes of trackNodesRef.current.values()) {
      try {
        nodes.gain.disconnect();
        nodes.panner.disconnect();
      } catch {
        // ignore
      }
    }
    trackNodesRef.current.clear();
  }, []);

  const scheduleAudioFromBeat = useCallback(
    (startBeat: number) => {
      const ctx = ensureCtx();
      const masterIn = MusicAudioHub.getMasterInput();
      stopScheduledAudio();

      const currentTracks = tracksRef.current;
      const hasSolo = currentTracks.some((t) => t.solo);
      const beatSec = 60 / Math.max(40, Math.min(240, bpm));
      const now = ctx.currentTime;

      for (const track of currentTracks) {
        const gainNode = ctx.createGain();
        const isAudible = !track.muted && (!hasSolo || track.solo);
        gainNode.gain.setValueAtTime(isAudible ? dbToGain(track.volumeDb) : 0, now);

        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, track.pan)), now);

        gainNode.connect(panner);
        panner.connect(masterIn);
        trackNodesRef.current.set(track.id, { gain: gainNode, panner });

        for (const clip of track.clips) {
          const clipStart = clip.startBeat;
          const clipEnd = clip.startBeat + clip.lengthBeats;
          if (clipEnd <= startBeat) continue;

          const key = clip.blobId || clip.id;
          const audioBuf = decodedClipsRef.current.get(key);
          if (!audioBuf) continue;

          let when = now;
          let offsetSec = 0;
          let durSec = 0;

          if (startBeat <= clipStart) {
            when = now + (clipStart - startBeat) * beatSec;
            offsetSec = 0;
            durSec = Math.min(clip.lengthBeats * beatSec, audioBuf.duration);
          } else {
            when = now;
            offsetSec = (startBeat - clipStart) * beatSec;
            durSec = Math.min(
              (clipEnd - startBeat) * beatSec,
              Math.max(0, audioBuf.duration - offsetSec)
            );
          }

          if (durSec <= 0.01 || offsetSec >= audioBuf.duration) continue;

          const src = ctx.createBufferSource();
          src.buffer = audioBuf;
          src.connect(gainNode);
          src.onended = () => {
            activeSourcesRef.current.delete(src);
            try {
              src.disconnect();
            } catch {
              // ignore
            }
          };
          activeSourcesRef.current.add(src);
          src.start(when, offsetSec, durSec);
        }
      }
    },
    [bpm, ensureCtx, stopScheduledAudio]
  );

  // Update mute / solo / volume / pan in real time during playback
  useEffect(() => {
    if (!isPlaying || trackNodesRef.current.size === 0) return;
    const ctx = ctxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    const hasSolo = tracks.some((t) => t.solo);
    for (const track of tracks) {
      const nodes = trackNodesRef.current.get(track.id);
      if (!nodes) continue;
      const isAudible = !track.muted && (!hasSolo || track.solo);
      nodes.gain.gain.setTargetAtTime(isAudible ? dbToGain(track.volumeDb) : 0, now, 0.015);
      nodes.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, track.pan)), now, 0.015);
    }
  }, [tracks, isPlaying]);

  const stopTransport = useCallback(() => {
    recordSessionTokenRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopScheduledAudio();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (activeMicStreamRef.current) {
      activeMicStreamRef.current.getTracks().forEach((tr) => tr.stop());
      activeMicStreamRef.current = null;
    }
    setIsPlaying(false);
    setIsRecording(false);
    setCountInBeat(null);
    setMeterLevel(0);
    if (MusicAudioHub.getActiveOwner() === 'daw') {
      MusicAudioHub.stopOwner('daw');
    }
  }, [stopScheduledAudio]);

  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      stopTransport();
      return;
    }
    ensureCtx();
    MusicAudioHub.claimPlayback('daw', stopTransport);
    setIsPlaying(true);
    scheduleAudioFromBeat(playheadBeatRef.current);
    lastFrameRef.current = performance.now();
    lastMetroBeatRef.current = -1;

    const tick = (now: number) => {
      const {
        loopEnabled: curLoop,
        loopStartBeat: curLoopStart,
        loopEndBeat: curLoopEnd,
        totalBeats: curTotal,
        metronomeOn: curMetro,
        bpm: curBpm,
        beatsPerBar: curBpb,
      } = transportLoopRef.current;

      const dtSec = (now - lastFrameRef.current) / 1000;
      lastFrameRef.current = now;
      const deltaBeats = (dtSec * curBpm) / 60;

      let next = playheadBeatRef.current + deltaBeats;
      let wrappedToBeat: number | null = null;
      if (curLoop && next >= curLoopEnd) {
        next = curLoopStart;
        wrappedToBeat = curLoopStart;
      } else if (next >= curTotal) {
        next = 0;
        wrappedToBeat = 0;
      }

      playheadBeatRef.current = next;
      setPlayheadBeat(next);

      const wholeBeat = Math.floor(next);
      if (curMetro && wholeBeat !== lastMetroBeatRef.current) {
        lastMetroBeatRef.current = wholeBeat;
        triggerMetronomeClick(wholeBeat % curBpb === 0);
      }
      const livePeak = MusicAudioHub.getPeakLevel();
      setMeterLevel(livePeak > 0.01 ? livePeak : 0.12 + Math.abs(Math.sin(next * 2.4)) * 0.18);

      if (wrappedToBeat !== null) {
        scheduleAudioFromBeat(wrappedToBeat);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [
    isPlaying,
    bpm,
    loopEnabled,
    loopStartBeat,
    loopEndBeat,
    totalBeats,
    metronomeOn,
    beatsPerBar,
    ensureCtx,
    triggerMetronomeClick,
    stopTransport,
    scheduleAudioFromBeat,
  ]);

  // Keyboard shortcuts: Space (Play/Pause), S (Blade), Ctrl+D (Duplicate clip)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey) {
        setBladeMode((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (!selectedClipRef) return;
        e.preventDefault();
        setTracks((prev) =>
          prev.map((t) => {
            if (t.id !== selectedClipRef.trackId) return t;
            const src = t.clips.find((c) => c.id === selectedClipRef.clipId);
            if (!src) return t;
            const dup: DawClip = {
              ...src,
              id: generateId('clp'),
              name: `${src.name} (Cópia)`,
              startBeat: Math.min(totalBeats - 1, src.startBeat + src.lengthBeats),
            };
            return { ...t, clips: [...t.clips, dup] };
          })
        );
        onNotify?.('Clipe duplicado (Ctrl+D).');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlayPause, selectedClipRef, onNotify]);

  useEffect(() => {
    const unregister = MusicAudioHub.registerCleanup('daw', stopTransport);
    return () => {
      unregister();
      stopTransport();
    };
  }, [stopTransport]);

  const startLiveMicRecord = async () => {
    if (isRecording) {
      stopTransport();
      return;
    }
    const armedTrack = tracks.find((t) => t.armed);
    if (!armedTrack) {
      onNotify?.('Arme (R) uma faixa antes de gravar.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      onNotify?.('Microfone indisponível neste navegador.');
      return;
    }
    const sessionToken = ++recordSessionTokenRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (sessionToken !== recordSessionTokenRef.current) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      activeMicStreamRef.current = stream;
      // Metronome count-in (4 beats)
      for (let i = 1; i <= beatsPerBar; i += 1) {
        if (sessionToken !== recordSessionTokenRef.current) {
          stream.getTracks().forEach((tr) => tr.stop());
          if (activeMicStreamRef.current === stream) activeMicStreamRef.current = null;
          setCountInBeat(null);
          return;
        }
        setCountInBeat(i);
        triggerMetronomeClick(i === 1);
        await new Promise((r) => window.setTimeout(r, (60 / bpm) * 1000));
      }
      if (sessionToken !== recordSessionTokenRef.current) {
        stream.getTracks().forEach((tr) => tr.stop());
        if (activeMicStreamRef.current === stream) activeMicStreamRef.current = null;
        setCountInBeat(null);
        return;
      }
      setCountInBeat(null);

      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      const startBeatSnapshot = playheadBeatRef.current;
      const startedAtMs = performance.now();
      const recordingBpm = bpm;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (activeMicStreamRef.current === stream) activeMicStreamRef.current = null;
        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
        const blobId = generateId('daw_mic');
        const clipName = `Take Mic ${new Date().toLocaleTimeString().slice(0, 5)}`;
        void saveBlob(blobId, blob, { name: `${clipName}.webm`, type: 'audio/webm' });
        const beatDelta = playheadBeatRef.current - startBeatSnapshot;
        const elapsedBeats = ((performance.now() - startedAtMs) / 1000) * (recordingBpm / 60);
        const rawLength = beatDelta > 0.25 ? beatDelta : elapsedBeats;
        const newClip: DawClip = {
          id: generateId('clp'),
          name: clipName,
          startBeat: Math.round(startBeatSnapshot * 4) / 4,
          lengthBeats: Math.max(1, Math.round(rawLength * 4) / 4 || 4),
          blobId,
          blob,
          color: armedTrack.color,
        };
        setTracks((prev) =>
          prev.map((t) => (t.id === armedTrack.id ? { ...t, clips: [...t.clips, newClip] } : t))
        );
        onNotify?.('Gravação adicionada à faixa armada!');
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      if (!isPlaying) togglePlayPause();
    } catch {
      setCountInBeat(null);
      onNotify?.('Permissão de microfone negada.');
    }
  };

  const addTrack = (kind: DawTrackKind) => {
    const color = TRACK_COLORS[tracks.length % TRACK_COLORS.length];
    const labels: Record<DawTrackKind, string> = {
      synth: 'Synth / MIDI',
      drum: 'Bateria / Beat',
      audio: 'Áudio / Sample',
      mic: 'Microfone',
    };
    const next: DawTrack = {
      id: generateId('trk'),
      name: `${labels[kind]} ${tracks.length + 1}`,
      kind,
      color,
      muted: false,
      solo: false,
      armed: kind === 'mic',
      volumeDb: -3,
      pan: 0,
      clips: [],
      showAutomation: false,
      automationLane: 'volume',
      volumeAutomation: [
        { beat: 0, value: 0.8 },
        { beat: 16, value: 0.8 },
      ],
      panAutomation: [
        { beat: 0, value: 0.5 },
        { beat: 16, value: 0.5 },
      ],
    };
    setTracks((prev) => [...prev, next]);
  };

  const handleClipClick = (trackId: string, clip: DawClip, clickRatio: number) => {
    setSelectedClipRef({ trackId, clipId: clip.id });
    if (!bladeMode || clip.lengthBeats < 1) return;
    const snapStep = getSnapStepBeats(snap);
    const splitOffset = Math.max(
      snapStep,
      Math.min(clip.lengthBeats - snapStep, Math.round((clickRatio * clip.lengthBeats) / snapStep) * snapStep)
    );
    const leftClip: DawClip = { ...clip, lengthBeats: splitOffset };
    const rightClip: DawClip = {
      ...clip,
      id: generateId('clp'),
      name: `${clip.name} B`,
      startBeat: clip.startBeat + splitOffset,
      lengthBeats: clip.lengthBeats - splitOffset,
    };
    setTracks((prev) =>
      prev.map((t) =>
        t.id === trackId
          ? { ...t, clips: t.clips.flatMap((c) => (c.id === clip.id ? [leftClip, rightClip] : [c])) }
          : t
      )
    );
    onNotify?.('Clipe cortado com Blade (S).');
  };

  const renderMixdownWav = useCallback(async (): Promise<{ blob: Blob; duration: number }> => {
    const sampleRate = 44100;
    const beatSec = 60 / Math.max(40, Math.min(240, bpm));
    const maxBeat = tracks.reduce(
      (acc, t) => Math.max(acc, ...t.clips.map((c) => c.startBeat + c.lengthBeats), 8),
      8
    );
    const duration = Math.max(2, maxBeat * beatSec + 0.4);
    const offline = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
    const hasSolo = tracks.some((t) => t.solo);

    for (const track of tracks) {
      if (track.muted || (hasSolo && !track.solo)) continue;
      const trackGain = offline.createGain();
      trackGain.gain.value = dbToGain(track.volumeDb);
      const panner = offline.createStereoPanner();
      panner.pan.value = track.pan;
      trackGain.connect(panner);
      panner.connect(offline.destination);

      for (const clip of track.clips) {
        const startSec = clip.startBeat * beatSec;
        const lenSec = Math.max(0.1, clip.lengthBeats * beatSec);
        if (clip.blob) {
          try {
            const decoded = await offline.decodeAudioData(await clip.blob.arrayBuffer());
            const src = offline.createBufferSource();
            src.buffer = decoded;
            src.connect(trackGain);
            src.start(startSec, 0, Math.min(lenSec, decoded.duration));
          } catch {
            // fallback if webm cannot decode in offline ctx
          }
        } else {
          // Synthesize musical placeholder stem for MIDI/Drum clips without pre-rendered blob
          const osc = offline.createOscillator();
          osc.type = track.kind === 'drum' ? 'triangle' : 'sawtooth';
          osc.frequency.setValueAtTime(track.kind === 'drum' ? 95 : 220, startSec);
          const env = offline.createGain();
          env.gain.setValueAtTime(0.001, startSec);
          env.gain.linearRampToValueAtTime(0.18, startSec + 0.05);
          env.gain.exponentialRampToValueAtTime(0.001, startSec + lenSec);
          osc.connect(env);
          env.connect(trackGain);
          osc.start(startSec);
          osc.stop(startSec + lenSec + 0.02);
        }
      }
    }

    const rendered = await offline.startRendering();
    return { blob: encodeWav16Bit(rendered), duration };
  }, [tracks, bpm]);

  const handleAction = async (target: 'download' | 'vinyl' | 'sfx') => {
    setRendering(true);
    try {
      const { blob, duration } = await renderMixdownWav();
      const title = projectTitle.trim() || 'Faixa O-DIRÃ';
      if (target === 'download') {
        triggerBlobDownload(`${title.replace(/\s+/g, '_')}-${bpm}bpm.wav`, blob);
        onNotify?.('Mixdown .WAV 16-bit renderizado!');
      } else if (target === 'vinyl') {
        onPublishToVinyl?.({ title, blob, duration, bpm });
      } else if (target === 'sfx') {
        onPublishToSfx?.({ title, blob, duration });
      }
    } finally {
      setRendering(false);
    }
  };

  const timelineWidthPx = useMemo(() => totalBeats * zoomX, [totalBeats, zoomX]);
  const [midiPopoverOpen, setMidiPopoverOpen] = useState(false);
  const [importMenuOpen, setImportMenuOpen] = useState(false);
  const [importingAudio, setImportingAudio] = useState(false);
  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);
  const [addTrackMenuOpen, setAddTrackMenuOpen] = useState(false);
  const hasArmedMic = useMemo(
    () => tracks.some((t) => t.kind === 'mic' && t.armed),
    [tracks]
  );

  const importAudioBlobToDaw = useCallback(
    async (
      blob: Blob,
      rawTitle: string,
      opts?: { targetTrackId?: string; startBeat?: number; durationHint?: number }
    ) => {
      const ctx = ensureCtx();
      const title = rawTitle.replace(/\.[^.]+$/, '').trim() || 'Áudio Importado';
      let duration = opts?.durationHint ?? 0;
      let decoded: AudioBuffer | null = null;
      try {
        const arr = await blob.arrayBuffer();
        decoded = await ctx.decodeAudioData(arr.slice(0));
        duration = decoded.duration;
      } catch {
        if (!duration || duration <= 0) {
          onNotify?.(`Não foi possível decodificar "${title}". Use .mp3, .wav ou .ogg válido.`);
          return;
        }
      }

      const blobId = generateId('daw_clip');
      if (decoded) {
        decodedClipsRef.current.set(blobId, decoded);
      }
      await saveBlob(blobId, blob, {
        name: `${title}.wav`,
        type: blob.type || 'audio/wav',
      });

      const clipBeats = Math.max(
        0.5,
        Math.round((duration / (60 / Math.max(40, Math.min(240, bpm)))) * 4) / 4
      );
      const startBeat = Math.max(0, Math.round((opts?.startBeat ?? 0) * 4) / 4);

      setTracks((prev) => {
        if (opts?.targetTrackId && prev.some((t) => t.id === opts.targetTrackId)) {
          return prev.map((t) => {
            if (t.id !== opts.targetTrackId) return t;
            const newClip: DawClip = {
              id: generateId('clp'),
              name: title,
              startBeat,
              lengthBeats: clipBeats,
              blobId,
              blob,
              color: t.color,
            };
            return { ...t, clips: [...t.clips, newClip] };
          });
        }
        const color = TRACK_COLORS[prev.length % TRACK_COLORS.length];
        const newTrack: DawTrack = {
          id: generateId('trk'),
          name: title,
          kind: 'audio',
          color,
          muted: false,
          solo: false,
          armed: false,
          volumeDb: -2,
          pan: 0,
          clips: [
            {
              id: generateId('clp'),
              name: title,
              startBeat,
              lengthBeats: clipBeats,
              blobId,
              blob,
              color,
            },
          ],
          showAutomation: false,
          automationLane: 'volume',
          volumeAutomation: [
            { beat: 0, value: 0.85 },
            { beat: Math.max(16, startBeat + clipBeats), value: 0.85 },
          ],
          panAutomation: [
            { beat: 0, value: 0.5 },
            { beat: Math.max(16, startBeat + clipBeats), value: 0.5 },
          ],
        };
        return [...prev, newTrack];
      });
      onNotify?.(`"${title}" importado na DAW!`);
    },
    [bpm, ensureCtx, onNotify]
  );

  const handleImportLocalFiles = useCallback(
    async (files: FileList | File[], targetTrackId?: string, startBeat = 0) => {
      const audioFiles = Array.from(files).filter(
        (f) => /\.(mp3|wav|ogg|m4a|flac|webm)$/i.test(f.name) || f.type.startsWith('audio/')
      );
      if (audioFiles.length === 0) {
        onNotify?.('Selecione arquivos de áudio (.mp3, .wav, .ogg, .m4a, .flac).');
        return;
      }
      setImportingAudio(true);
      try {
        for (const file of audioFiles) {
          await importAudioBlobToDaw(file, file.name, { targetTrackId, startBeat });
        }
      } finally {
        setImportingAudio(false);
        setImportMenuOpen(false);
      }
    },
    [importAudioBlobToDaw, onNotify]
  );

  const handleImportFromAudioStudio = useCallback(
    async (proj: StudioProject) => {
      if (!proj.audioTrack?.blobId) return;
      setImportingAudio(true);
      try {
        const rendered = await renderStudioTrackToWav(proj.audioTrack.blobId, proj.audioTrack);
        const blob = rendered?.blob ?? (await getBlob(proj.audioTrack.blobId));
        if (!blob) {
          onNotify?.('Áudio do projeto não encontrado no cofre local.');
          return;
        }
        const title = proj.audioTrack.name || proj.name || 'Áudio & EQ';
        await importAudioBlobToDaw(blob, title, {
          durationHint: rendered?.duration ?? proj.audioTrack.duration,
        });
        setImportMenuOpen(false);
      } finally {
        setImportingAudio(false);
      }
    },
    [importAudioBlobToDaw, onNotify]
  );

  const handleImportFromPianoRoll = useCallback(async () => {
    const pr = importSources?.pianoRoll;
    if (!pr || pr.notes.length === 0) {
      onNotify?.('Adicione notas no Piano-Roll antes de importar.');
      return;
    }
    setImportingAudio(true);
    try {
      const synthParams = {
        ...createDefaultSynthParams(pr.synthParams.presetId as SynthPresetId),
        ...pr.synthParams,
      };
      const { blob, duration } = await renderNotesToWav(pr.notes, synthParams, pr.bpm || bpm, 32);
      await importAudioBlobToDaw(blob, `PianoRoll · ${pr.synthParams.presetId}`, {
        durationHint: duration,
      });
      setImportMenuOpen(false);
    } finally {
      setImportingAudio(false);
    }
  }, [bpm, importAudioBlobToDaw, importSources?.pianoRoll, onNotify]);

  const handleImportFromSequencer = useCallback(async () => {
    const seq = importSources?.sequencer;
    if (!seq) return;
    setImportingAudio(true);
    try {
      const { blob, duration } = await renderSequencerStateToWav(seq);
      await importAudioBlobToDaw(blob, `Beat Pattern ${seq.activeSlot} (${seq.kit})`, {
        durationHint: duration,
      });
      setImportMenuOpen(false);
    } finally {
      setImportingAudio(false);
    }
  }, [importAudioBlobToDaw, importSources?.sequencer]);

  const handleImportFromBlobId = useCallback(
    async (blobId: string | undefined, title: string, durationHint?: number) => {
      if (!blobId) return;
      setImportingAudio(true);
      try {
        const blob = await getBlob(blobId);
        if (!blob) {
          onNotify?.(`Arquivo "${title}" não encontrado no armazenamento local.`);
          return;
        }
        await importAudioBlobToDaw(blob, title, { durationHint });
        setImportMenuOpen(false);
      } finally {
        setImportingAudio(false);
      }
    },
    [importAudioBlobToDaw, onNotify]
  );

  const availableAudioProjects = useMemo(
    () => (importSources?.audioProjects || []).filter((p) => Boolean(p.audioTrack?.blobId)),
    [importSources?.audioProjects]
  );
  const availableVinylTracks = useMemo(
    () => (importSources?.vinylTracks || []).filter((t) => Boolean(t.blobId)),
    [importSources?.vinylTracks]
  );
  const availableSfxItems = useMemo(
    () => (importSources?.sfxItems || []).filter((s) => Boolean(s.blobId)),
    [importSources?.sfxItems]
  );

  return (
    <div className="odira-surface-card mb-20 flex flex-col gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-[var(--cg-ink)]">
      {/* Contextual Voice FX only when a Mic track is armed */}
      {hasArmedMic && <MidiAndVoiceRack mode="voice" onNotify={onNotify} />}

      {/* Single-row Consolidated Transport Bar */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <AccessibleTooltip content="Nome do projeto exibido nas exportações .WAV e Vinil" side="bottom">
            <input
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="h-8 w-48 sm:w-56 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 text-xs font-semibold text-[var(--cg-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              aria-label="Nome do projeto DAW"
            />
          </AccessibleTooltip>

          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] p-0.5">
            <AccessibleTooltip content="Reproduzir ou pausar a timeline (Space)" side="bottom">
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
                className={`h-7 w-8 inline-flex items-center justify-center rounded-md transition-transform active:scale-[0.96] cursor-pointer ${
                  isPlaying
                    ? 'bg-emerald-300 text-zinc-950 shadow-sm'
                    : 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110'
                }`}
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            </AccessibleTooltip>

            <AccessibleTooltip content="Parar reprodução e retornar a agulha para o início" side="bottom">
              <button
                type="button"
                onClick={() => {
                  stopTransport();
                  setPlayheadBeat(0);
                }}
                aria-label="Parar"
                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[var(--cg-ink-muted)] hover:bg-[var(--hover-tint)] hover:text-[var(--cg-ink)] transition-colors cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
              </button>
            </AccessibleTooltip>
          </div>

          <AccessibleTooltip content="Abrir painel de controlador Web MIDI e sintetizador FM" side="bottom">
            <button
              type="button"
              onClick={() => setMidiPopoverOpen((v) => !v)}
              aria-expanded={midiPopoverOpen}
              aria-label="MIDI"
              className={`rounded-lg border px-2 py-1 text-[11px] font-mono font-semibold transition ${
                midiPopoverOpen
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              MIDI
            </button>
          </AccessibleTooltip>

          {midiPopoverOpen && (
            <div className="absolute left-0 top-full z-40 mt-2 w-full max-w-2xl rounded-xl border border-zinc-700 bg-zinc-950 p-2 shadow-2xl">
              <MidiAndVoiceRack mode="daw" onNotify={onNotify} />
            </div>
          )}

          <AccessibleTooltip content="Importar áudios do computador ou de outras abas do Estúdio (Áudio & EQ, Piano-Roll, Sequenciador, Vinis, SFX)" side="bottom">
            <button
              type="button"
              onClick={() => setImportMenuOpen((v) => !v)}
              aria-expanded={importMenuOpen}
              aria-label="Importar áudios"
              disabled={importingAudio}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                importMenuOpen
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
              } disabled:opacity-50`}
            >
              <FolderInput className="h-3.5 w-3.5" />
              {importingAudio ? 'Importando...' : 'Importar'}
            </button>
          </AccessibleTooltip>

          {importMenuOpen && (
            <div className="odira-popover-enter absolute left-0 top-full z-40 mt-2 w-80 sm:w-96 max-h-[70vh] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 shadow-[var(--shadow-elevated)] backdrop-blur-md space-y-3 text-xs text-[var(--cg-ink)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <span className="font-semibold text-[var(--cg-ink)]">Importar Áudio para a DAW</span>
                <label className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#34D399] px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:brightness-105">
                  <Upload className="h-3 w-3" />
                  Do Computador
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
                    multiple
                    aria-label="Importar arquivos de áudio do computador para a DAW"
                    className="hidden"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      if (e.target.files?.length) {
                        void handleImportLocalFiles(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {/* Abas do Estúdio Musical */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Outras Abas do Estúdio
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={importingAudio || !importSources?.pianoRoll?.notes?.length}
                    onClick={() => void handleImportFromPianoRoll()}
                    className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-2 text-left text-[11px] hover:border-[#34D399]/50 disabled:opacity-45 cursor-pointer"
                  >
                    <Music2 className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
                    <span className="truncate">Piano-Roll</span>
                  </button>
                  <button
                    type="button"
                    disabled={importingAudio || !importSources?.sequencer}
                    onClick={() => void handleImportFromSequencer()}
                    className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-2 text-left text-[11px] hover:border-[#34D399]/50 disabled:opacity-45 cursor-pointer"
                  >
                    <AudioLines className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
                    <span className="truncate">Sequenciador</span>
                  </button>
                </div>
              </div>

              {/* Áudio & Equalização */}
              {availableAudioProjects.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    Áudio &amp; Equalização ({availableAudioProjects.length})
                  </div>
                  <div className="flex flex-col gap-1 max-h-28 overflow-y-auto">
                    {availableAudioProjects.map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        disabled={importingAudio}
                        onClick={() => void handleImportFromAudioStudio(proj)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-1.5 text-left text-[11px] hover:border-[#34D399]/50 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <SlidersHorizontal className="h-3 w-3 text-[#34D399] shrink-0" />
                          <span className="truncate">{proj.audioTrack?.name || proj.name}</span>
                        </span>
                        <span className="text-[10px] font-mono text-[var(--cg-ink-muted)] shrink-0">
                          {proj.audioTrack?.duration ? `${proj.audioTrack.duration.toFixed(1)}s` : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Vitrola & Vinis */}
              {availableVinylTracks.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    Vitrola &amp; Vinis ({availableVinylTracks.length})
                  </div>
                  <div className="flex flex-col gap-1 max-h-28 overflow-y-auto">
                    {availableVinylTracks.map((trk) => (
                      <button
                        key={trk.id}
                        type="button"
                        disabled={importingAudio}
                        onClick={() => void handleImportFromBlobId(trk.blobId, trk.title, trk.duration)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-1.5 text-left text-[11px] hover:border-[#34D399]/50 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <Disc3 className="h-3 w-3 text-[#34D399] shrink-0" />
                          <span className="truncate">{trk.title}</span>
                        </span>
                        <span className="text-[10px] text-[var(--cg-ink-muted)] truncate max-w-[90px]">
                          {trk.artist}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Banco de SFX */}
              {availableSfxItems.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    Banco de SFX ({availableSfxItems.length})
                  </div>
                  <div className="flex flex-col gap-1 max-h-28 overflow-y-auto">
                    {availableSfxItems.map((sfx) => (
                      <button
                        key={sfx.id}
                        type="button"
                        disabled={importingAudio}
                        onClick={() => void handleImportFromBlobId(sfx.blobId, sfx.name, sfx.duration)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-1.5 text-left text-[11px] hover:border-[#34D399]/50 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <Sparkles className="h-3 w-3 text-[#34D399] shrink-0" />
                          <span className="truncate">{sfx.name}</span>
                        </span>
                        <span className="text-[10px] font-mono text-[var(--cg-ink-muted)] shrink-0">
                          {sfx.duration.toFixed(1)}s
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="text-[10px] text-[var(--cg-ink-muted)] pt-1 border-t border-[var(--border-subtle)]">
                Dica: também é possível arrastar arquivos .mp3/.wav/.ogg direto sobre qualquer faixa da timeline.
              </div>
            </div>
          )}

          <AccessibleTooltip content="Gravar microfone em uma faixa armada após contagem regressiva (Count-in)" side="bottom">
            <button
              type="button"
              onClick={() => void startLiveMicRecord()}
              aria-label="Rec"
              aria-pressed={isRecording}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium ${
                isRecording
                  ? 'animate-pulse bg-rose-600 text-white'
                  : 'border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
              }`}
            >
              <Circle className="h-3 w-3 fill-current" />
              {countInBeat ? `Count ${countInBeat}` : isRecording ? 'Gravando' : 'Rec'}
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Ativar ou desativar o metrônomo rítmico durante reprodução e gravação" side="bottom">
            <button
              type="button"
              onClick={() => setMetronomeOn((v) => !v)}
              aria-label="Click"
              aria-pressed={metronomeOn}
              className={`rounded-lg border px-2 py-1 text-[11px] ${
                metronomeOn
                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-400'
              }`}
            >
              Click
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Ativar repetição contínua (Loop) no intervalo selecionado de beats" side="bottom">
            <button
              type="button"
              onClick={() => setLoopEnabled((v) => !v)}
              aria-label="Alternar Loop"
              aria-pressed={loopEnabled}
              className={`rounded-lg border p-1.5 ${
                loopEnabled
                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-400'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Velocidade (batidas por minuto) do projeto DAW" side="bottom">
            <label className="flex items-center gap-1 text-[11px] text-zinc-400">
              BPM
              <input
                type="number"
                min={40}
                max={240}
                value={bpm}
                onChange={(e) => setBpm(Math.max(40, Math.min(240, Number(e.target.value) || 120)))}
                aria-label="Andamento BPM da DAW"
                className="w-14 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1 text-xs text-zinc-100"
              />
            </label>
          </AccessibleTooltip>

          <AccessibleTooltip content="Fórmula de compasso exibida na régua de tempo (4/4, 3/4 ou 6/8)" side="bottom">
            <select
              value={timeSig}
              onChange={(e) => setTimeSig(e.target.value as TimeSignature)}
              className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1 text-xs text-zinc-100"
              aria-label="Fórmula de compasso"
            >
              <option value="4/4">4/4</option>
              <option value="3/4">3/4</option>
              <option value="6/8">6/8</option>
            </select>
          </AccessibleTooltip>

          <AccessibleTooltip content="Subdivisão da grade ao criar ou alinhar clipes" side="bottom">
            <select
              value={snap}
              onChange={(e) => setSnap(e.target.value as SnapDivision)}
              className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1 text-xs text-zinc-100"
              aria-label="Snap-to-grid"
            >
              <option value="1/4">Snap 1/4</option>
              <option value="1/8">Snap 1/8</option>
              <option value="1/16">Snap 1/16</option>
              <option value="tercina">Tercina</option>
            </select>
          </AccessibleTooltip>

          <AccessibleTooltip content="Ferramenta Blade / Cortar clipe ao clicar (S)" side="bottom">
            <button
              type="button"
              onClick={() => setBladeMode((v) => !v)}
              aria-label="Ferramenta Blade"
              aria-pressed={bladeMode}
              className={`rounded-lg border p-1.5 ${
                bladeMode
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300'
              }`}
            >
              <Scissors className="h-3.5 w-3.5" />
            </button>
          </AccessibleTooltip>

          <div className="flex items-center gap-0.5">
            <AccessibleTooltip content="Diminuir o zoom horizontal da timeline" side="bottom">
              <button
                type="button"
                onClick={() => setZoomX((z) => Math.max(20, z - 8))}
                aria-label="Diminuir zoom"
                className="rounded border border-zinc-700 bg-zinc-900 p-1 text-zinc-300 hover:bg-zinc-800"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Aumentar o zoom horizontal da timeline" side="bottom">
              <button
                type="button"
                onClick={() => setZoomX((z) => Math.min(80, z + 8))}
                aria-label="Aumentar zoom"
                className="rounded border border-zinc-700 bg-zinc-900 p-1 text-zinc-300 hover:bg-zinc-800"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </AccessibleTooltip>
          </div>
        </div>

        {/* Render & Cross-Module Publish */}
        <div className="flex flex-wrap items-center gap-1.5">
          <AccessibleTooltip content="Renderizar Mixdown .WAV 16-bit offline" side="bottom">
            <button
              type="button"
              disabled={rendering}
              onClick={() => void handleAction('download')}
              className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              .WAV
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Enviar para Coleção de Vinil" side="bottom">
            <button
              type="button"
              disabled={rendering}
              onClick={() => void handleAction('vinyl')}
              className="flex items-center gap-1 rounded-lg bg-[#34D399] px-2 py-1.5 text-[11px] font-semibold text-zinc-950 hover:brightness-105 disabled:opacity-50"
            >
              <Disc3 className="h-3.5 w-3.5" />
              Vinil
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Salvar na Biblioteca de SFX" side="bottom">
            <button
              type="button"
              disabled={rendering}
              onClick={() => void handleAction('sfx')}
              className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              SFX
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Multi-Track Timeline */}
      <div className="overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--cg-bg)] text-[var(--cg-ink)] shadow-inner">
        <div className="min-w-[820px]">
          {/* Measure Ruler + Loop Bar */}
          <div className="flex border-b border-[var(--border-subtle)] bg-[var(--cg-surface-soft)]">
            <div className="relative flex w-56 shrink-0 items-center justify-between border-r border-[var(--border-subtle)] px-2.5 py-1.5 text-[10px] font-semibold tracking-wide text-[var(--cg-ink-muted)]">
              <span className="tabular-nums">FAIXAS ({tracks.length})</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono tabular-nums text-emerald-400 font-semibold">
                  B{(playheadBeat + 1).toFixed(1)}
                </span>
                <AccessibleTooltip content="Adicionar nova faixa (Synth, Bateria, Áudio ou Microfone)" side="bottom">
                  <button
                    type="button"
                    onClick={() => setAddTrackMenuOpen((v) => !v)}
                    aria-expanded={addTrackMenuOpen}
                    aria-label="Abrir menu de adicionar faixa"
                    className="inline-flex items-center gap-0.5 rounded-md bg-[var(--accent-primary)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-contrast)] hover:brightness-110 cursor-pointer transition-all"
                  >
                    <Plus className="h-3 w-3" /> Faixa
                  </button>
                </AccessibleTooltip>
              </div>
              {addTrackMenuOpen && (
                <div className="odira-popover-enter absolute right-1 top-full z-40 mt-1 w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-1.5 shadow-[var(--shadow-elevated)] backdrop-blur-md space-y-0.5 text-[11px] text-[var(--cg-ink)]">
                  <AccessibleTooltip content="Criar faixa de sintetizador/MIDI para melodias" side="right">
                    <button
                      type="button"
                      onClick={() => { addTrack('synth'); setAddTrackMenuOpen(false); }}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--hover-tint)]"
                    >
                      <Plus className="h-3 w-3 text-indigo-400" /> Synth / MIDI
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Criar faixa rítmica de bateria e batidas" side="right">
                    <button
                      type="button"
                      onClick={() => { addTrack('drum'); setAddTrackMenuOpen(false); }}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--hover-tint)]"
                    >
                      <Plus className="h-3 w-3 text-emerald-400" /> Drum / Beat
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Criar faixa para importar ou organizar samples de áudio" side="right">
                    <button
                      type="button"
                      onClick={() => { addTrack('audio'); setAddTrackMenuOpen(false); }}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--hover-tint)]"
                    >
                      <Plus className="h-3 w-3 text-amber-400" /> Audio / Sample
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Criar faixa de microfone para gravar voz ao vivo" side="right">
                    <button
                      type="button"
                      onClick={() => { addTrack('mic'); setAddTrackMenuOpen(false); }}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--hover-tint)]"
                    >
                      <Mic className="h-3 w-3 text-pink-400" /> Voz / Microfone
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Ajustar altura visual das faixas na timeline" side="right">
                    <div className="border-t border-[var(--border-subtle)] pt-1.5 mt-1 px-2 flex items-center justify-between text-[10px] text-[var(--cg-ink-muted)]">
                      <span>Altura</span>
                      <input
                        type="range"
                        min={52}
                        max={96}
                        value={trackHeight}
                        onChange={(e) => setTrackHeight(Number(e.target.value))}
                        aria-label="Altura das faixas"
                        className="w-16 accent-[var(--accent-primary)]"
                      />
                    </div>
                  </AccessibleTooltip>
                </div>
              )}
            </div>
            <AccessibleTooltip content="Clique na régua de compassos para posicionar a agulha de reprodução" side="bottom">
              <div
                className="relative h-8 select-none cursor-ew-resize"
                style={{ width: `${timelineWidthPx}px` }}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const beat = Math.max(0, Math.min(totalBeats, (e.clientX - rect.left) / zoomX));
                  setPlayheadBeat(beat);
                  if (isPlayingRef.current) {
                    scheduleAudioFromBeat(beat);
                  }
                }}
              >
              {/* Loop Region */}
              {loopEnabled && (
                <div
                  aria-label={`Região de loop: batida ${loopStartBeat + 1} até ${loopEndBeat}`}
                  className="absolute top-0 h-2 bg-[var(--accent-primary)]/75 rounded-b-sm"
                  style={{
                    left: `${loopStartBeat * zoomX}px`,
                    width: `${Math.max(zoomX, (loopEndBeat - loopStartBeat) * zoomX)}px`,
                  }}
                />
              )}
              {Array.from({ length: totalBeats }, (_, b) => {
                const isBar = b % beatsPerBar === 0;
                return (
                  <div
                    key={b}
                    className={`absolute bottom-0 border-l pl-1 font-mono tabular-nums ${
                      isBar
                        ? 'top-1.5 border-zinc-400/70 text-[10px] font-semibold text-zinc-100'
                        : 'top-4 border-zinc-700/80 text-[8px] text-zinc-500'
                    }`}
                    style={{ left: `${b * zoomX}px` }}
                  >
                    {isBar ? `${Math.floor(b / beatsPerBar) + 1}` : ''}
                  </div>
                );
              })}
              {/* Playhead Cap & Line */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]"
                style={{ left: `${playheadBeat * zoomX}px` }}
              >
                <div className="w-2.5 h-2.5 -ml-[4px] bg-emerald-400 rotate-45 -mt-0.5 rounded-[1px] shadow-sm" />
              </div>
              </div>
            </AccessibleTooltip>
          </div>

          {/* Tracks */}
          {tracks.map((track, trackIdx) => (
            <div key={track.id} className="border-b border-zinc-800/90 last:border-b-0">
              <div className="flex" style={{ minHeight: `${trackHeight}px` }}>
                {/* Track Header */}
                <div
                  className={`flex w-56 shrink-0 flex-col justify-between gap-1 border-r border-zinc-800 border-l-[3px] p-2 ${
                    trackIdx % 2 === 1 ? 'bg-[#141923]' : 'bg-[#10141D]'
                  }`}
                  style={{ borderLeftColor: track.color }}
                >
                  <div className="flex items-center gap-1.5">
                    <AccessibleTooltip content="Alterar cor de identificação desta faixa" side="top">
                      <input
                        type="color"
                        value={track.color}
                        onChange={(e) =>
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, color: e.target.value } : t))
                          )
                        }
                        aria-label={`Cor da faixa ${track.name}`}
                        className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent"
                      />
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Editar nome desta faixa" side="top">
                      <input
                        type="text"
                        value={track.name}
                        onChange={(e) =>
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, name: e.target.value } : t))
                          )
                        }
                        aria-label={`Nome da faixa ${track.name}`}
                        className="min-w-0 flex-1 rounded bg-transparent px-1 text-xs font-medium text-zinc-100 focus:bg-zinc-950"
                      />
                    </AccessibleTooltip>
                    <AccessibleTooltip content={`Importar arquivo de áudio nesta faixa (${track.name})`} side="top">
                      <label className="cursor-pointer text-zinc-500 hover:text-emerald-400">
                        <Upload className="h-3 w-3" />
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
                          aria-label={`Importar áudio na faixa ${track.name}`}
                          className="hidden"
                          onChange={(e: ChangeEvent<HTMLInputElement>) => {
                            if (e.target.files?.length) {
                              void handleImportLocalFiles(e.target.files, track.id, 0);
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </AccessibleTooltip>
                    <AccessibleTooltip content={`Excluir faixa ${track.name}`} side="top">
                      <button
                        type="button"
                        onClick={() => setTracks((prev) => prev.filter((t) => t.id !== track.id))}
                        aria-label={`Remover faixa ${track.name}`}
                        className="text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </AccessibleTooltip>
                  </div>

                  <div className="flex items-center gap-1">
                    <AccessibleTooltip content={`Mutar (silenciar) a faixa ${track.name}`} side="top">
                      <button
                        type="button"
                        onClick={() =>
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, muted: !t.muted } : t))
                          )
                        }
                        aria-label={`Silenciar faixa ${track.name}`}
                        aria-pressed={track.muted}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          track.muted ? 'bg-rose-600 text-white' : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        M
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content={`Solo (ouvir isoladamente) a faixa ${track.name}`} side="top">
                      <button
                        type="button"
                        onClick={() =>
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, solo: !t.solo } : t))
                          )
                        }
                        aria-label={`Solar faixa ${track.name}`}
                        aria-pressed={track.solo}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          track.solo ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        S
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content={`Armar a faixa ${track.name} para gravação`} side="top">
                      <button
                        type="button"
                        onClick={() =>
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, armed: !t.armed } : t))
                          )
                        }
                        aria-label={`Armar gravação na faixa ${track.name}`}
                        aria-pressed={track.armed}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          track.armed ? 'bg-pink-600 text-white' : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        R
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Abrir curvas de automação de Volume e Pan desta faixa" side="top">
                      <button
                        type="button"
                        onClick={() =>
                          setTracks((prev) =>
                            prev.map((t) =>
                              t.id === track.id ? { ...t, showAutomation: !t.showAutomation } : t
                            )
                          )
                        }
                        aria-label={`Automação da faixa ${track.name}`}
                        aria-pressed={track.showAutomation}
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          track.showAutomation
                            ? 'bg-indigo-600 text-white'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        Auto
                      </button>
                    </AccessibleTooltip>
                    {/* Live level meter */}
                    <div className="ml-auto h-1.5 w-10 overflow-hidden rounded bg-zinc-950">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-75"
                        style={{
                          width: `${
                            track.muted ? 0 : Math.round(meterLevel * dbToGain(track.volumeDb) * 100)
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* dB Fader & Pan */}
                  <div className="flex items-center gap-2 text-[9px] text-zinc-400">
                    <Volume2 className="h-3 w-3 shrink-0" />
                    <AccessibleTooltip content={`Volume da faixa ${track.name} (${track.volumeDb} dB)`} side="top">
                      <input
                        type="range"
                        min={-48}
                        max={6}
                        step={1}
                        value={track.volumeDb}
                        onChange={(e) =>
                          setTracks((prev) =>
                            prev.map((t) =>
                              t.id === track.id ? { ...t, volumeDb: Number(e.target.value) } : t
                            )
                          )
                        }
                        aria-label={`Volume da faixa ${track.name} em dB`}
                        className="w-16 accent-emerald-500"
                      />
                    </AccessibleTooltip>
                    <span className="w-8 font-mono">{track.volumeDb}dB</span>
                    <AccessibleTooltip
                      content={`Pan estéreo (esquerda/centro/direita): ${
                        track.pan === 0
                          ? 'Centro'
                          : track.pan < 0
                            ? `Esquerda ${Math.abs(Math.round(track.pan * 100))}%`
                            : `Direita ${Math.round(track.pan * 100)}%`
                      }`}
                      side="top"
                    >
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.1}
                        value={track.pan}
                        onChange={(e) =>
                          setTracks((prev) =>
                            prev.map((t) =>
                              t.id === track.id ? { ...t, pan: Number(e.target.value) } : t
                            )
                          )
                        }
                        aria-label={`Pan estéreo da faixa ${track.name}`}
                        className="w-12 accent-indigo-500"
                      />
                    </AccessibleTooltip>
                  </div>
                </div>

                {/* Track Clips Lane */}
                <div
                  className={`relative flex-1 transition-colors ${
                    dragOverTrackId === track.id
                      ? 'bg-emerald-500/15 ring-1 ring-inset ring-emerald-400/60'
                      : trackIdx % 2 === 1
                        ? 'bg-[#0F131B]'
                        : 'bg-[#0B0E14]'
                  }`}
                  style={{ width: `${timelineWidthPx}px` }}
                  onDragOver={(e: DragEvent<HTMLDivElement>) => {
                    if (e.dataTransfer.types.includes('Files')) {
                      e.preventDefault();
                      setDragOverTrackId(track.id);
                    }
                  }}
                  onDragLeave={() => {
                    setDragOverTrackId((cur) => (cur === track.id ? null : cur));
                  }}
                  onDrop={(e: DragEvent<HTMLDivElement>) => {
                    e.preventDefault();
                    setDragOverTrackId(null);
                    if (e.dataTransfer.files?.length) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const snapStep = getSnapStepBeats(snap);
                      const rawBeat = Math.max(0, (e.clientX - rect.left) / zoomX);
                      const startBeat = Math.floor(rawBeat / snapStep) * snapStep;
                      void handleImportLocalFiles(e.dataTransfer.files, track.id, startBeat);
                    }
                  }}
                  onDoubleClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const snapStep = getSnapStepBeats(snap);
                    const rawBeat = (e.clientX - rect.left) / zoomX;
                    const startBeat = Math.max(0, Math.floor(rawBeat / snapStep) * snapStep);
                    const newClip: DawClip = {
                      id: generateId('clp'),
                      name: `${track.name} Clipe`,
                      startBeat,
                      lengthBeats: 4,
                      color: track.color,
                    };
                    setTracks((prev) =>
                      prev.map((t) =>
                        t.id === track.id ? { ...t, clips: [...t.clips, newClip] } : t
                      )
                    );
                  }}
                >
                  {/* Grid lines */}
                  {Array.from({ length: totalBeats }, (_, b) => (
                    <div
                      key={b}
                      className={`pointer-events-none absolute top-0 bottom-0 border-l ${
                        b % beatsPerBar === 0 ? 'border-zinc-700/75' : 'border-zinc-800/55'
                      }`}
                      style={{ left: `${b * zoomX}px` }}
                    />
                  ))}

                  {/* Clips */}
                  {track.clips.map((clip) => {
                    const isSelected =
                      selectedClipRef?.trackId === track.id && selectedClipRef?.clipId === clip.id;
                    return (
                      <div
                        key={clip.id}
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          handleClipClick(track.id, clip, (e.clientX - rect.left) / rect.width);
                        }}
                        className={`absolute top-1.5 bottom-1.5 flex cursor-pointer items-center justify-between overflow-hidden rounded-md border px-2 text-[11px] font-medium text-white shadow-sm ${
                          isSelected ? 'ring-2 ring-amber-400' : ''
                        }`}
                        style={{
                          left: `${clip.startBeat * zoomX}px`,
                          width: `${Math.max(24, clip.lengthBeats * zoomX)}px`,
                          backgroundColor: `${clip.color}cc`,
                          borderColor: clip.color,
                        }}
                        aria-label={`Clipe ${clip.name} (${clip.lengthBeats} batidas)`}
                      >
                        <span className="truncate">{clip.name}</span>
                        <div className="flex items-center gap-0.5">
                          <AccessibleTooltip content="Duplicar este clipe logo após o fim dele" side="top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const dup: DawClip = {
                                  ...clip,
                                  id: generateId('clp'),
                                  startBeat: Math.min(totalBeats - 1, clip.startBeat + clip.lengthBeats),
                                };
                                setTracks((prev) =>
                                  prev.map((t) =>
                                    t.id === track.id ? { ...t, clips: [...t.clips, dup] } : t
                                  )
                                );
                              }}
                              aria-label={`Duplicar clipe ${clip.name}`}
                              className="rounded bg-black/30 p-0.5 hover:bg-black/60"
                            >
                              <Copy className="h-2.5 w-2.5" />
                            </button>
                          </AccessibleTooltip>
                          <AccessibleTooltip content="Remover este clipe da faixa" side="top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTracks((prev) =>
                                  prev.map((t) =>
                                    t.id === track.id
                                      ? { ...t, clips: t.clips.filter((c) => c.id !== clip.id) }
                                      : t
                                  )
                                );
                              }}
                              aria-label={`Remover clipe ${clip.name}`}
                              className="rounded bg-black/30 p-0.5 hover:bg-rose-600"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </div>
                    );
                  })}

                  {/* Playhead */}
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 z-10 w-[2px] bg-emerald-400/95 shadow-[0_0_6px_rgba(52,211,153,0.5)]"
                    style={{ left: `${playheadBeat * zoomX}px` }}
                  />
                </div>
              </div>

              {/* Volume & Pan Automation Curve Lane */}
              {track.showAutomation && (
                <div className="flex h-12 border-t border-zinc-800/60 bg-zinc-950">
                  <div className="flex w-56 shrink-0 items-center justify-between border-r border-zinc-800 px-2 text-[10px] text-zinc-400">
                    <span>Automação</span>
                    <AccessibleTooltip content="Alternar entre curva de Volume e curva de Pan L/R" side="top">
                      <select
                        value={track.automationLane}
                        onChange={(e) =>
                          setTracks((prev) =>
                            prev.map((t) =>
                              t.id === track.id
                                ? { ...t, automationLane: e.target.value as 'volume' | 'pan' }
                                : t
                            )
                          )
                        }
                        aria-label={`Parâmetro de automação da faixa ${track.name}`}
                        className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 text-[10px]"
                      >
                        <option value="volume">Volume</option>
                        <option value="pan">Pan (L/R)</option>
                      </select>
                    </AccessibleTooltip>
                  </div>
                  <AccessibleTooltip content="Clique para adicionar pontos na curva de automação ao longo do tempo" side="top">
                    <svg
                      width={timelineWidthPx}
                      height={48}
                      className="cursor-crosshair"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const beat = Math.max(0, Math.min(totalBeats, (e.clientX - rect.left) / zoomX));
                        const val = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
                        setTracks((prev) =>
                          prev.map((t) => {
                            if (t.id !== track.id) return t;
                            const key = t.automationLane === 'volume' ? 'volumeAutomation' : 'panAutomation';
                            const pts = [...t[key], { beat, value: val }].sort((a, b) => a.beat - b.beat);
                            return { ...t, [key]: pts };
                          })
                        );
                      }}
                    >
                      {(() => {
                        const pts =
                          track.automationLane === 'volume'
                            ? track.volumeAutomation
                            : track.panAutomation;
                        const d = pts
                          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.beat * zoomX} ${(1 - p.value) * 44 + 2}`)
                          .join(' ');
                        return (
                          <>
                            <path d={d} fill="none" stroke={track.color} strokeWidth={1.8} />
                            {pts.map((p, idx) => (
                              <circle
                                key={idx}
                                cx={p.beat * zoomX}
                                cy={(1 - p.value) * 44 + 2}
                                r={3}
                                fill="#f8fafc"
                              />
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </AccessibleTooltip>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Loop Range Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-400">
        <span>
          Atalhos: <kbd className="rounded bg-zinc-800 px-1">Space</kbd> Play/Pause ·{' '}
          <kbd className="rounded bg-zinc-800 px-1">S</kbd> Blade ·{' '}
          <kbd className="rounded bg-zinc-800 px-1">Ctrl+D</kbd> Duplicar · Duplo clique cria clipe.
        </span>
        <div className="flex items-center gap-2">
          <span>Loop Beats:</span>
          <AccessibleTooltip content="Beat onde começa o ciclo de Loop" side="top">
            <input
              type="number"
              min={0}
              max={Math.max(0, loopEndBeat - 1)}
              value={loopStartBeat}
              onChange={(e) => {
                const raw = Number(e.target.value) || 0;
                setLoopStartBeat(Math.max(0, Math.min(loopEndBeat - 1, raw)));
              }}
              aria-label="Beat inicial do loop"
              className="w-12 rounded border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-1 py-0.5 text-[var(--cg-ink)]"
            />
          </AccessibleTooltip>
          <span>até</span>
          <AccessibleTooltip content="Beat onde termina o ciclo de Loop" side="top">
            <input
              type="number"
              min={loopStartBeat + 1}
              max={totalBeats}
              value={loopEndBeat}
              onChange={(e) => {
                const raw = Number(e.target.value) || loopStartBeat + 1;
                setLoopEndBeat(Math.min(totalBeats, Math.max(loopStartBeat + 1, raw)));
              }}
              aria-label="Beat final do loop"
              className="w-12 rounded border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-1 py-0.5 text-[var(--cg-ink)]"
            />
          </AccessibleTooltip>
        </div>
      </div>
    </div>
  );
}
