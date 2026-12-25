import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import type { MusicAlbum, MusicTrack, MusicWorkspaceData } from '../types/vault';
import { getBlob } from '../store/blobDb';
import { AccessibleTooltip, IconButton, RangeSlider } from '../../shared/ui';
import { MusicAudioHub } from '../../modules/musico/engine/audioHub';
import { useCustomization } from './CustomizationProvider';

export interface GlobalAudioContextValue {
  activeVinylId: string | null;
  setActiveVinylId: (albumId: string | null) => void;
  currentTrackIndex: number;
  setCurrentTrackIndex: (index: number) => void;
  activeAlbum: MusicAlbum | null;
  activeAlbumTracks: MusicTrack[];
  currentTrack: MusicTrack | null;
  isPlaying: boolean;
  rpm: '33' | '45';
  setRpm: (rpm: '33' | '45' | ((prev: '33' | '45') => '33' | '45')) => void;
  crackleEnabled: boolean;
  setCrackleEnabled: (enabled: boolean | ((prev: boolean) => boolean)) => void;
  volume: number;
  setVolume: (vol: number) => void;
  currentTimeSec: number;
  durationSec: number;
  playTrack: (albumId: string, trackIndex: number) => Promise<void>;
  togglePlayPause: (targetAlbumId?: string, targetTrackIdx?: number) => Promise<void>;
  playNext: () => Promise<void>;
  playPrev: () => Promise<void>;
  stopAllPlayback: () => void;
  seek: (nextSec: number) => void;
  handleAlbumRemoved: (albumId: string) => void;
  handleTrackRemoved: (albumId: string, trackId: string, removedIndex: number) => Promise<void>;
}

const GlobalAudioContext = createContext<GlobalAudioContextValue | null>(null);

interface GlobalAudioProviderProps {
  musicData: MusicWorkspaceData;
  onNotify: (msg: string) => void;
  children: ReactNode;
}

export function GlobalAudioProvider({
  musicData,
  onNotify,
  children,
}: GlobalAudioProviderProps) {
  const custom = useCustomization();
  const [activeVinylId, setActiveVinylId] = useState<string | null>(
    () => musicData.albums[0]?.id || null
  );
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [rpm, setRpm] = useState<'33' | '45'>('33');
  const [crackleEnabled, setCrackleEnabled] = useState<boolean>(
    () => custom?.settings.music?.vinylCrackleDefault ?? false
  );
  const [volume, setVolume] = useState<number>(0.8);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [durationSec, setDurationSec] = useState<number>(0);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const crackleGainRef = useRef<GainNode | null>(null);

  // Keep latest musicData in ref for async callbacks
  const musicDataRef = useRef(musicData);
  musicDataRef.current = musicData;

  const activeAlbum = useMemo(
    () => musicData.albums.find((a) => a.id === activeVinylId) || musicData.albums[0] || null,
    [musicData.albums, activeVinylId]
  );

  const activeAlbumTracks = useMemo(() => {
    if (!activeAlbum) return [];
    const byId = new Map(musicData.tracks.map((t) => [t.id, t]));
    return activeAlbum.trackIds
      .map((id) => byId.get(id))
      .filter((t): t is MusicTrack => Boolean(t));
  }, [activeAlbum, musicData.tracks]);

  const currentTrack = activeAlbumTracks[currentTrackIndex] || activeAlbumTracks[0] || null;

  // Keep activeVinylId & currentTrackIndex in bounds when switching spaces or modifying albums/tracks
  useEffect(() => {
    if (activeVinylId && !musicData.albums.some((a) => a.id === activeVinylId)) {
      setActiveVinylId(musicData.albums[0]?.id || null);
      setCurrentTrackIndex(0);
      return;
    }
    if (currentTrackIndex > 0 && currentTrackIndex >= activeAlbumTracks.length) {
      setCurrentTrackIndex(0);
    }
  }, [activeVinylId, musicData.albums, activeAlbumTracks.length, currentTrackIndex]);

  // Persistent Vinyl Crackle Web Audio generator routed through MusicAudioHub
  useEffect(() => {
    if (!crackleEnabled || !isPlaying) {
      crackleGainRef.current = null;
      return;
    }
    const ctx = MusicAudioHub.getContext();
    const masterInput = MusicAudioHub.getMasterInput();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      const pop = Math.random() < 0.0012 ? (Math.random() * 2 - 1) * 0.45 : 0;
      const hiss = (Math.random() * 2 - 1) * 0.015;
      ch[i] = pop + hiss;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.value = 0.28;
    src.connect(hp);
    hp.connect(g);
    g.connect(masterInput);
    src.start();
    crackleGainRef.current = g;
    return () => {
      try {
        src.stop();
        src.disconnect();
        hp.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
      crackleGainRef.current = null;
    };
  }, [crackleEnabled, isPlaying]);

  // Sync vinyl crackle default from AppSettings
  const settingsCrackleDefault = custom?.settings.music?.vinylCrackleDefault;

  useEffect(() => {
    if (typeof settingsCrackleDefault === 'boolean') {
      setCrackleEnabled(settingsCrackleDefault);
    }
  }, [settingsCrackleDefault]);

  // Keep HTMLAudioElement volume & RPM playbackRate synced
  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.volume = Math.max(0, Math.min(1, volume));
      audioElRef.current.playbackRate = rpm === '45' ? 1.35 : 1.0;
    }
  }, [volume, rpm]);

  // Cleanup object URL only on full app unmount
  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
      if (MusicAudioHub.getActiveOwner() === 'vinyl') {
        MusicAudioHub.stopOwner('vinyl');
      }
    };
  }, []);

  const pauseVinylOnly = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    setIsPlaying(false);
  }, []);

  const stopAllPlayback = useCallback(() => {
    pauseVinylOnly();
    if (MusicAudioHub.getActiveOwner() === 'vinyl') {
      MusicAudioHub.stopOwner('vinyl');
    }
  }, [pauseVinylOnly]);

  const playTrack = useCallback(
    async (albumId: string, trackIndex: number) => {
      const data = musicDataRef.current;
      const album = data.albums.find((a) => a.id === albumId);
      if (!album) return;
      const byId = new Map(data.tracks.map((t) => [t.id, t]));
      const tracks = album.trackIds
        .map((id) => byId.get(id))
        .filter((t): t is MusicTrack => Boolean(t));
      const track = tracks[trackIndex];
      if (!track) {
        onNotify(
          'Este disco ainda não tem faixas. Vincule áudios offline ou importe do Estúdio.'
        );
        return;
      }

      setActiveVinylId(albumId);
      setCurrentTrackIndex(trackIndex);

      if (track.blobId) {
        const blob = await getBlob(track.blobId);
        if (!blob) {
          onNotify('Áudio offline não encontrado no IndexedDB.');
          setIsPlaying(false);
          return;
        }
        if (activeObjectUrlRef.current) {
          URL.revokeObjectURL(activeObjectUrlRef.current);
          activeObjectUrlRef.current = null;
        }
        const url = URL.createObjectURL(blob);
        activeObjectUrlRef.current = url;
        if (audioElRef.current) {
          MusicAudioHub.claimPlayback('vinyl', pauseVinylOnly);
          audioElRef.current.src = url;
          audioElRef.current.volume = volume;
          audioElRef.current.playbackRate = rpm === '45' ? 1.35 : 1.0;
          await audioElRef.current.play();
          setIsPlaying(true);
        }
        return;
      }

      onNotify('Vincule um arquivo de áudio offline nesta faixa para tocar na vitrola.');
      setIsPlaying(false);
    },
    [volume, rpm, onNotify, pauseVinylOnly]
  );

  const togglePlayPause = useCallback(
    async (targetAlbumId?: string, targetTrackIdx?: number) => {
      const albumId = targetAlbumId ?? activeAlbum?.id;
      if (!albumId) {
        onNotify('Crie ou importe um disco de vinil primeiro.');
        return;
      }
      const trackIdx = targetTrackIdx ?? (albumId === activeVinylId ? currentTrackIndex : 0);
      const isSameTarget = albumId === activeVinylId && trackIdx === currentTrackIndex;

      if (isSameTarget && isPlaying) {
        stopAllPlayback();
        return;
      }

      if (isSameTarget && !isPlaying && currentTrack) {
        if (currentTrack.blobId && audioElRef.current?.src) {
          MusicAudioHub.claimPlayback('vinyl', pauseVinylOnly);
          await audioElRef.current.play();
          setIsPlaying(true);
          return;
        }
      }

      await playTrack(albumId, trackIdx);
    },
    [
      activeAlbum,
      activeVinylId,
      currentTrackIndex,
      isPlaying,
      currentTrack,
      stopAllPlayback,
      playTrack,
      onNotify,
    ]
  );

  const playNext = useCallback(async () => {
    if (!activeAlbum || activeAlbumTracks.length === 0) return;
    const nextIdx = (currentTrackIndex + 1) % activeAlbumTracks.length;
    await playTrack(activeAlbum.id, nextIdx);
  }, [activeAlbum, activeAlbumTracks.length, currentTrackIndex, playTrack]);

  const playPrev = useCallback(async () => {
    if (!activeAlbum || activeAlbumTracks.length === 0) return;
    const prevIdx = (currentTrackIndex - 1 + activeAlbumTracks.length) % activeAlbumTracks.length;
    await playTrack(activeAlbum.id, prevIdx);
  }, [activeAlbum, activeAlbumTracks.length, currentTrackIndex, playTrack]);

  const seek = useCallback(
    (nextSec: number) => {
      setCurrentTimeSec(nextSec);
      if (currentTrack?.blobId && audioElRef.current) {
        audioElRef.current.currentTime = nextSec;
      }
    },
    [currentTrack]
  );

  const handleAlbumRemoved = useCallback(
    (albumId: string) => {
      if (activeVinylId === albumId || activeAlbum?.id === albumId) {
        stopAllPlayback();
        if (audioElRef.current) {
          audioElRef.current.removeAttribute('src');
          audioElRef.current.load();
        }
        setCurrentTimeSec(0);
        setDurationSec(0);
        const remaining = musicDataRef.current.albums.filter((a) => a.id !== albumId);
        setActiveVinylId(remaining[0]?.id || null);
        setCurrentTrackIndex(0);
      }
    },
    [activeVinylId, activeAlbum?.id, stopAllPlayback]
  );

  const handleTrackRemoved = useCallback(
    async (albumId: string, trackId: string, removedIndex: number) => {
      if (activeAlbum?.id !== albumId) return;

      const remainingTracks = activeAlbumTracks.filter((t) => t.id !== trackId);
      const wasCurrent = removedIndex === currentTrackIndex;

      if (removedIndex < currentTrackIndex) {
        setCurrentTrackIndex((prev) => Math.max(0, prev - 1));
        return;
      }

      if (!wasCurrent) return;

      if (remainingTracks.length === 0) {
        stopAllPlayback();
        if (audioElRef.current) {
          audioElRef.current.removeAttribute('src');
          audioElRef.current.load();
        }
        setCurrentTimeSec(0);
        setDurationSec(0);
        setCurrentTrackIndex(0);
        return;
      }

      const nextIndex = Math.min(removedIndex, remainingTracks.length - 1);
      if (isPlaying) {
        // Advance cleanly to next available track after state settles
        const nextTrack = remainingTracks[nextIndex];
        setCurrentTrackIndex(nextIndex);
        if (nextTrack.blobId) {
          const blob = await getBlob(nextTrack.blobId);
          if (blob && audioElRef.current) {
            if (activeObjectUrlRef.current) {
              URL.revokeObjectURL(activeObjectUrlRef.current);
              activeObjectUrlRef.current = null;
            }
            const url = URL.createObjectURL(blob);
            activeObjectUrlRef.current = url;
            MusicAudioHub.claimPlayback('vinyl', pauseVinylOnly);
            audioElRef.current.src = url;
            audioElRef.current.volume = volume;
            audioElRef.current.playbackRate = rpm === '45' ? 1.35 : 1.0;
            await audioElRef.current.play();
            setIsPlaying(true);
            return;
          }
        }
        stopAllPlayback();
      } else {
        setCurrentTrackIndex(nextIndex);
      }
    },
    [
      activeAlbum?.id,
      activeAlbumTracks,
      currentTrackIndex,
      isPlaying,
      volume,
      rpm,
      pauseVinylOnly,
      stopAllPlayback,
    ]
  );

  const value = useMemo<GlobalAudioContextValue>(
    () => ({
      activeVinylId,
      setActiveVinylId,
      currentTrackIndex,
      setCurrentTrackIndex,
      activeAlbum,
      activeAlbumTracks,
      currentTrack,
      isPlaying,
      rpm,
      setRpm,
      crackleEnabled,
      setCrackleEnabled,
      volume,
      setVolume,
      currentTimeSec,
      durationSec,
      playTrack,
      togglePlayPause,
      playNext,
      playPrev,
      stopAllPlayback,
      seek,
      handleAlbumRemoved,
      handleTrackRemoved,
    }),
    [
      activeVinylId,
      currentTrackIndex,
      activeAlbum,
      activeAlbumTracks,
      currentTrack,
      isPlaying,
      rpm,
      crackleEnabled,
      volume,
      currentTimeSec,
      durationSec,
      playTrack,
      togglePlayPause,
      playNext,
      playPrev,
      stopAllPlayback,
      seek,
      handleAlbumRemoved,
      handleTrackRemoved,
    ]
  );

  return (
    <GlobalAudioContext.Provider value={value}>
      {/* Persistent root-level native audio element — never unmounts across tabs/modules */}
      <audio
        ref={audioElRef}
        onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 0)}
        onEnded={() => {
          if (activeAlbum && currentTrackIndex + 1 < activeAlbumTracks.length) {
            void playTrack(activeAlbum.id, currentTrackIndex + 1);
          } else {
            setIsPlaying(false);
            if (MusicAudioHub.getActiveOwner() === 'vinyl') {
              MusicAudioHub.stopOwner('vinyl');
            }
          }
        }}
      />
      {children}
    </GlobalAudioContext.Provider>
  );
}

export function useGlobalAudio(): GlobalAudioContextValue {
  const ctx = useContext(GlobalAudioContext);
  if (!ctx) {
    throw new Error('useGlobalAudio must be used within a GlobalAudioProvider');
  }
  return ctx;
}

interface GlobalMiniPlayerProps {
  onOpenTurntable: () => void;
}

export function GlobalMiniPlayer({ onOpenTurntable }: GlobalMiniPlayerProps) {
  const custom = useCustomization();
  const {
    activeAlbum,
    currentTrack,
    isPlaying,
    rpm,
    currentTimeSec,
    durationSec,
    togglePlayPause,
    playNext,
    playPrev,
    seek,
  } = useGlobalAudio();
  const [collapsed, setCollapsed] = useState(false);

  if (!currentTrack || custom?.settings.music?.showGlobalMiniPlayer === false) return null;

  return (
    <div
      className="fixed bottom-[64px] left-2 right-2 md:bottom-4 md:left-auto md:right-4 z-40 flex flex-col gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/95 px-2.5 py-2 text-[var(--text-primary)] shadow-[var(--shadow-elevated)] backdrop-blur-md transition-[transform,opacity] duration-150 max-w-[calc(100vw-1rem)] md:max-w-[340px] odira-popover-enter"
      role="region"
      aria-label="Mini-Player Global O-DIRÃ"
    >
      <div className="flex items-center gap-2">
        {/* Spinning mini vinyl disc — click to jump straight to Vitrola */}
        <AccessibleTooltip content="Abrir Vitrola" side="top">
          <button
            type="button"
            onClick={onOpenTurntable}
            aria-label="Abrir Vitrola"
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] shadow-md transition hover:scale-105 cursor-pointer"
            style={{
              background: `repeating-radial-gradient(circle at center, ${
                activeAlbum?.vinylColor || '#111827'
              } 0px, #09090b 1.5px, #18181b 3px)`,
              animation: `spin ${rpm === '45' ? '1.35s' : '1.8s'} linear infinite`,
              animationPlayState: isPlaying ? 'running' : 'paused',
            }}
          >
            <div
              className="flex h-4 w-4 items-center justify-center overflow-hidden rounded-full border border-black/40"
              style={{ backgroundColor: activeAlbum?.labelColor || 'var(--accent-primary)' }}
            >
              {activeAlbum?.coverUrl ? (
                <img
                  src={activeAlbum.coverUrl}
                  alt={activeAlbum.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Disc3 className="h-2.5 w-2.5 text-[var(--accent-contrast)]" />
              )}
            </div>
          </button>
        </AccessibleTooltip>

        {!collapsed && (
          <>
            <AccessibleTooltip content="Ir para a Vitrola" side="top">
              <button
                type="button"
                onClick={onOpenTurntable}
                className="flex min-w-0 flex-1 max-w-[140px] flex-col text-left hover:opacity-90 cursor-pointer"
              >
                <span className="truncate text-xs font-semibold leading-tight text-[var(--text-primary)]">
                  {currentTrack.title}
                </span>
                <span className="truncate text-[10px] leading-tight text-[var(--text-secondary)]">
                  {currentTrack.artist || activeAlbum?.artist || 'O-DIRÃ Vitrola'}
                </span>
              </button>
            </AccessibleTooltip>

            <div className="flex items-center gap-1 shrink-0">
              <IconButton
                size="xs"
                variant="ghost"
                label="Faixa anterior"
                onClick={() => void playPrev()}
              >
                <SkipBack className="w-[15px] h-[15px]" strokeWidth={1.75} />
              </IconButton>
              <IconButton
                size="sm"
                variant="primary"
                label={isPlaying ? 'Pausar' : 'Tocar'}
                className="!rounded-full"
                onClick={() => void togglePlayPause()}
              >
                {isPlaying ? (
                  <Pause className="w-[15px] h-[15px]" strokeWidth={1.75} />
                ) : (
                  <Play className="w-[15px] h-[15px]" strokeWidth={1.75} />
                )}
              </IconButton>
              <IconButton
                size="xs"
                variant="ghost"
                label="Próxima faixa"
                onClick={() => void playNext()}
              >
                <SkipForward className="w-[15px] h-[15px]" strokeWidth={1.75} />
              </IconButton>
            </div>
          </>
        )}

        <IconButton
          size="xs"
          variant="ghost"
          label={collapsed ? 'Expandir player' : 'Recolher player'}
          onClick={() => setCollapsed((v) => !v)}
        >
          {collapsed ? (
            <ChevronUp className="w-[15px] h-[15px]" strokeWidth={1.75} />
          ) : (
            <ChevronDown className="w-[15px] h-[15px]" strokeWidth={1.75} />
          )}
        </IconButton>
      </div>

      {!collapsed && durationSec > 0 && (
        <div className="px-0.5">
          <RangeSlider
            min={0}
            max={Math.max(1, durationSec)}
            step={0.5}
            value={Math.min(currentTimeSec, durationSec)}
            aria-label="Progresso da faixa"
            onChange={(e) => seek(Number(e.target.value))}
          />
        </div>
      )}
    </div>
  );
}
