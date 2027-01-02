import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  AudioLines,
  Bell,
  Bomb,
  Disc3,
  Download,
  ExternalLink,
  Flame,
  Folder,
  FolderPlus,
  Footprints,
  Heart,
  Home,
  Link2,
  Mic,
  MousePointerClick,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  SkipBack,
  SkipForward,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  Volume2,
  Wand2,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import type {
  DawTrackData,
  MusicAlbum,
  MusicDawState,
  MusicPianoRollState,
  MusicSequencerState,
  MusicSubTool,
  MusicTrack,
  MusicWorkspaceData,
  SfxAudioItem,
  SfxIconId,
  StudioWorkspaceData,
} from '../../core/types/vault';
import {
  MUSIC_MODES,
  MUSIC_STUDIO_SUBTABS_REGISTRY,
  type MusicStudioSubViewId,
} from '../../core/registry/moduleModesRegistry';
import {
  assignMissingSfxItemFolders,
  getCatalogSfxWithFolders,
  mergeDefaultSfxFolders,
  normalizeMusicSubTool,
  renderProceduralSfxWav,
  resolveSfxFolderIdForCategory,
  SFX_DATABASE_PORTALS,
} from '../../shared/utils/musicLogic';
import { deleteBlob, getBlob, saveBlob, triggerBlobDownload } from '../../core/store/blobDb';
import { generateId } from '../../shared/utils/vaultLogic';
import { AccessibleTooltip, Button, IconButton } from '../../shared/ui';
import { ListenPartyBar } from '../../shared/components/P2pCoopWidgets';
import { useGlobalAudio } from '../../core/contexts/GlobalAudioContext';
import { DawStudioView } from './modes/estudio/tabs/DawStudioView';
import { PianoRollEditor } from './modes/estudio/tabs/PianoRollEditor';
import { SequencerView } from './modes/estudio/tabs/SequencerView';
import { normalizeMusicStudioState } from '../../shared/utils/workspaceExtrasLogic';
import { MusicHomeView } from './MusicHomeView';
import { AudioModeView } from './modes/audio/AudioModeView';
import { ModuleShell } from '../../shared/ui/ModuleShell';
import { MusicAudioHub } from './engine/audioHub';
import { AudioVisualizerStrip } from './components/AudioVisualizerStrip';
import { AiSfxGeneratorPanel } from './components/AiSfxGeneratorPanel';

interface MusicModuleViewProps {
  data: MusicWorkspaceData;
  studioData: StudioWorkspaceData;
  activeTool: MusicSubTool;
  onChangeTool: (tool: MusicSubTool) => void;
  onUpdateData: (updater: (prev: MusicWorkspaceData) => MusicWorkspaceData) => void;
  onUpdateStudio: (updater: (prev: StudioWorkspaceData) => StudioWorkspaceData) => void;
  onNotify: (msg: string) => void;
  onMajorChange?: () => void;
}

type StudioSubView = MusicStudioSubViewId;

const MUSIC_TABS = MUSIC_MODES;

const VINYL_COLORS = ['#111827', '#1E1B4B', '#3F1D2B', '#0F2922', '#292524', '#172554'];
const LABEL_COLORS = ['#F59E0B', '#EC4899', '#3B82F6', '#EC4899', '#A855F7', '#EF4444'];

export function renderSfxGlyph(iconId: SfxIconId, className = 'w-4 h-4') {
  switch (iconId) {
    case 'explosion':
      return <Bomb className={className} />;
    case 'sword':
      return <Swords className={className} />;
    case 'spark':
      return <Sparkles className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'footstep':
      return <Footprints className={className} />;
    case 'water':
      return <Waves className={className} />;
    case 'fire':
      return <Flame className={className} />;
    case 'thunder':
      return <Zap className={className} />;
    case 'bell':
      return <Bell className={className} />;
    case 'magic':
      return <Wand2 className={className} />;
    case 'laser':
      return <Zap className={className} />;
    case 'click':
      return <MousePointerClick className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'skull':
      return <Skull className={className} />;
    case 'music':
    default:
      return <Music2 className={className} />;
  }
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function parseOfflineFilename(filename: string): { trackNumber: number | null; cleanTitle: string } {
  const withoutExt = filename.replace(/\.[^.]+$/, '').trim();
  const match = withoutExt.match(/^(\d{1,2})\s*[-._)]\s*(.+)$/);
  if (match) {
    return { trackNumber: Number(match[1]), cleanTitle: match[2].trim() };
  }
  return { trackNumber: null, cleanTitle: withoutExt };
}

function VinylTonearmSvg({ playing }: { playing: boolean }) {
  return (
    <svg
      viewBox="0 0 64 164"
      aria-hidden="true"
      className="pointer-events-none h-44 w-16 select-none overflow-visible drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]"
    >
      <circle cx="36" cy="24" r="15" fill="#18181b" stroke="#52525b" strokeWidth="1.5" />
      <circle cx="36" cy="24" r="9" fill="#09090b" stroke="#71717a" strokeWidth="1.2" />
      <g
        style={{
          transformOrigin: '36px 24px',
          transform: playing ? 'rotate(24deg)' : 'rotate(-4deg)',
          transition: 'transform 620ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <rect x="31" y="3" width="10" height="12" rx="2.5" fill="#a1a1aa" stroke="#e4e4e7" strokeWidth="0.8" />
        <circle cx="36" cy="24" r="5" fill="#d4d4d8" stroke="#27272a" strokeWidth="1.2" />
        <path
          d="M 36 24 L 36 98 Q 36 112 24 124"
          fill="none"
          stroke="#e4e4e7"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <g transform="translate(21, 126) rotate(24)">
          <rect x="-5" y="-2" width="10" height="18" rx="2" fill="#18181b" stroke="#a1a1aa" strokeWidth="1" />
          <rect x="-2.5" y="14" width="5" height="5" rx="1" fill="#F472B6" />
          <line x1="0" y1="19" x2="0" y2="23" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}

export function MusicModuleView({
  data,
  studioData,
  activeTool,
  onChangeTool,
  onUpdateData,
  onUpdateStudio,
  onNotify,
  onMajorChange,
}: MusicModuleViewProps) {
  // Persisted Studio sub-views & editor states
  const studioState = useMemo(() => normalizeMusicStudioState(data.studio), [data.studio]);
  const studioView: StudioSubView = studioState.activeTab || 'daw';

  const setStudioView = useCallback(
    (nextTab: StudioSubView) => {
      onUpdateData((prev) => {
        const cur = normalizeMusicStudioState(prev.studio);
        return { ...prev, studio: { ...cur, activeTab: nextTab } };
      });
    },
    [onUpdateData]
  );

  const handleUpdateDawState = useCallback(
    (nextDaw: MusicDawState) => {
      onUpdateData((prev) => {
        const cur = normalizeMusicStudioState(prev.studio);
        return { ...prev, studio: { ...cur, daw: nextDaw } };
      });
    },
    [onUpdateData]
  );

  const handleUpdatePianoRollState = useCallback(
    (nextPianoRoll: MusicPianoRollState) => {
      onUpdateData((prev) => {
        const cur = normalizeMusicStudioState(prev.studio);
        return { ...prev, studio: { ...cur, pianoRoll: nextPianoRoll } };
      });
    },
    [onUpdateData]
  );

  const handleUpdateSequencerState = useCallback(
    (nextSequencer: MusicSequencerState) => {
      onUpdateData((prev) => {
        const cur = normalizeMusicStudioState(prev.studio);
        return { ...prev, studio: { ...cur, sequencer: nextSequencer } };
      });
    },
    [onUpdateData]
  );

  const handleExportClipToDaw = useCallback(
    async (clip: { title: string; blob: Blob; duration: number; bpm: number }) => {
      const blobId = generateId('daw_clip');
      await saveBlob(blobId, clip.blob, {
        name: `${clip.title}.wav`,
        type: clip.blob.type || 'audio/wav',
      });
      const clipBeats = Math.max(
        2,
        Math.round((clip.duration / (60 / Math.max(40, clip.bpm || 120))) * 4) / 4
      );
      const colors = ['#6366f1', '#EC4899', '#f59e0b', '#ec4899', '#06b6d4', '#a855f7'];
      onUpdateData((prev) => {
        const cur = normalizeMusicStudioState(prev.studio);
        const existingTracks = cur.daw.tracks || [];
        const color = colors[existingTracks.length % colors.length];
        const newTrack: DawTrackData = {
          id: generateId('trk'),
          name: clip.title,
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
              name: clip.title,
              startBeat: 0,
              lengthBeats: clipBeats,
              blobId,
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
        return {
          ...prev,
          studio: {
            ...cur,
            activeTab: 'daw',
            daw: {
              ...cur.daw,
              tracks: [...existingTracks, newTrack],
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
      onMajorChange?.();
      onChangeTool('estudio');
    },
    [onUpdateData, onMajorChange, onChangeTool]
  );

  // Persistent Global Audio Engine (lives at App.tsx root)
  const {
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
    seek: handleSeek,
    handleAlbumRemoved,
    handleTrackRemoved,
  } = useGlobalAudio();

  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newAlbumArtist, setNewAlbumArtist] = useState('');
  const [dragOverAlbumId, setDragOverAlbumId] = useState<string | null>(null);
  const [confirmDeleteAlbumId, setConfirmDeleteAlbumId] = useState<string | null>(null);

  const effectiveTool = useMemo(() => normalizeMusicSubTool(activeTool), [activeTool]);

  // Unified SFX Folders & Catalog
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');

  const sfxFolders = useMemo(
    () => mergeDefaultSfxFolders(data.sfxFolders),
    [data.sfxFolders]
  );

  const assignedSavedSfx = useMemo(
    () => assignMissingSfxItemFolders(data.sfxItems, sfxFolders),
    [data.sfxItems, sfxFolders]
  );

  const catalogSfx = useMemo(
    () => getCatalogSfxWithFolders(sfxFolders),
    [sfxFolders]
  );

  // Delete entire Vinyl Album + all linked IndexedDB audio blobs
  const handleDeleteVinyl = useCallback(
    async (album: MusicAlbum) => {
      const albumTrackIds = new Set(album.trackIds);
      const tracksToDelete = data.tracks.filter(
        (t) => albumTrackIds.has(t.id) || t.albumId === album.id
      );

      for (const trk of tracksToDelete) {
        if (trk.blobId) {
          try {
            await deleteBlob(trk.blobId);
          } catch {
            // ignore missing blob
          }
        }
      }

      handleAlbumRemoved(album.id);
      onUpdateData((prev) => ({
        ...prev,
        albums: prev.albums.filter((a) => a.id !== album.id),
        tracks: prev.tracks.filter((t) => !albumTrackIds.has(t.id) && t.albumId !== album.id),
      }));
      setConfirmDeleteAlbumId(null);
      onMajorChange?.();
      onNotify(`Disco "${album.title}" removido da coleção e do cofre.`);
    },
    [data.tracks, handleAlbumRemoved, onUpdateData, onMajorChange, onNotify]
  );

  // Delete single Track from Vinyl Album + IndexedDB blob cleanup + queue update
  const handleDeleteTrack = useCallback(
    async (albumId: string, track: MusicTrack, index: number) => {
      if (track.blobId) {
        try {
          await deleteBlob(track.blobId);
        } catch {
          // ignore missing blob
        }
      }

      await handleTrackRemoved(albumId, track.id, index);
      onUpdateData((prev) => ({
        ...prev,
        albums: prev.albums.map((a) =>
          a.id === albumId
            ? { ...a, trackIds: a.trackIds.filter((id) => id !== track.id) }
            : a
        ),
        tracks: prev.tracks.filter((t) => t.id !== track.id),
      }));
      onMajorChange?.();
      onNotify(`Faixa "${track.title}" removida.`);
    },
    [handleTrackRemoved, onUpdateData, onMajorChange, onNotify]
  );

  // Offline Local Audio Binding (multi-file & drag-drop)
  const bindOfflineFilesToAlbum = useCallback(
    async (albumId: string, files: FileList | File[]) => {
      const audioFiles = Array.from(files).filter((f) => /\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name) || f.type.startsWith('audio/'));
      if (audioFiles.length === 0) {
        onNotify('Selecione arquivos .mp3, .wav ou .ogg.');
        return;
      }
      const album = data.albums.find((a) => a.id === albumId);
      if (!album) return;

      const prepared: Array<{
        blobId: string;
        fileName: string;
        trackNumber: number | null;
        cleanTitle: string;
      }> = [];

      for (const file of audioFiles) {
        const blobId = generateId('trk_blob');
        await saveBlob(blobId, file, { name: file.name, type: file.type || 'audio/mpeg' });
        const { trackNumber, cleanTitle } = parseOfflineFilename(file.name);
        prepared.push({ blobId, fileName: file.name, trackNumber, cleanTitle });
      }

      onUpdateData((prev) => {
        const currentAlbum = prev.albums.find((a) => a.id === albumId);
        if (!currentAlbum) return prev;
        const updatedTracks = [...prev.tracks];
        const newTrackIds = [...currentAlbum.trackIds];
        const albumTracks = currentAlbum.trackIds
          .map((id) => updatedTracks.find((t) => t.id === id))
          .filter((t): t is MusicTrack => Boolean(t));

        for (const item of prepared) {
          let matched: MusicTrack | undefined;
          if (item.trackNumber && item.trackNumber >= 1 && item.trackNumber <= albumTracks.length) {
            matched = albumTracks[item.trackNumber - 1];
          }
          if (!matched) {
            const low = item.cleanTitle.toLowerCase();
            matched = albumTracks.find(
              (t) => t.title.toLowerCase().includes(low) || low.includes(t.title.toLowerCase())
            );
          }

          if (matched) {
            const idx = updatedTracks.findIndex((t) => t.id === matched.id);
            if (idx >= 0) {
              updatedTracks[idx] = { ...updatedTracks[idx], blobId: item.blobId };
            }
          } else {
            const created: MusicTrack = {
              id: generateId('trk'),
              albumId,
              title: item.cleanTitle || item.fileName,
              artist: currentAlbum.artist || 'Artista Local',
              duration: 0,
              blobId: item.blobId,
              source: 'upload',
              addedAt: new Date().toISOString(),
            };
            updatedTracks.push(created);
            newTrackIds.push(created.id);
          }
        }

        return {
          ...prev,
          tracks: updatedTracks,
          albums: prev.albums.map((a) => (a.id === albumId ? { ...a, trackIds: newTrackIds } : a)),
        };
      });
      onMajorChange?.();
      onNotify(`${audioFiles.length} áudio(s) offline vinculados ao vinil "${album.title}"!`);
    },
    [data.albums, onUpdateData, onMajorChange, onNotify]
  );

  const handlePublishToVinyl = useCallback(
    async (payload: { title: string; blob: Blob; duration: number; bpm: number }) => {
      const blobId = generateId('daw_vinyl');
      await saveBlob(blobId, payload.blob, { name: `${payload.title}.wav`, type: 'audio/wav' });
      const targetAlbumId = activeAlbum?.id || generateId('alb');
      const trackId = generateId('trk');
      const now = new Date().toISOString();

      onUpdateData((prev) => {
        const exists = prev.albums.some((a) => a.id === targetAlbumId);
        const newTrack: MusicTrack = {
          id: trackId,
          albumId: targetAlbumId,
          title: payload.title,
          artist: 'O-DIRÃ Studio',
          duration: Math.round(payload.duration),
          blobId,
          bpm: payload.bpm,
          source: 'estudio',
          addedAt: now,
        };
        const albums = exists
          ? prev.albums.map((a) =>
              a.id === targetAlbumId ? { ...a, trackIds: [...a.trackIds, trackId] } : a
            )
          : [
              {
                id: targetAlbumId,
                title: 'Produções do Estúdio',
                artist: 'O-DIRÃ Studio',
                vinylColor: VINYL_COLORS[0],
                labelColor: LABEL_COLORS[0],
                year: String(new Date().getFullYear()),
                genre: 'Original',
                trackIds: [trackId],
                createdAt: now,
              },
              ...prev.albums,
            ];
        return { ...prev, albums, tracks: [...prev.tracks, newTrack] };
      });
      setActiveVinylId(targetAlbumId);
      onMajorChange?.();
      onNotify(`"${payload.title}" enviada para a Coleção de Vinil!`);
    },
    [activeAlbum, onUpdateData, onMajorChange, onNotify]
  );

  const handleSaveSfxToLibrary = useCallback(
    async (payload: {
      name: string;
      blob: Blob;
      duration: number;
      category?: string;
      iconId?: SfxIconId;
      folderId?: string | null;
    }) => {
      const blobId = generateId('sfx_blob');
      await saveBlob(blobId, payload.blob, { name: `${payload.name}.wav`, type: 'audio/wav' });
      const resolvedFolderId =
        payload.folderId ??
        selectedFolderId ??
        resolveSfxFolderIdForCategory(payload.category || 'Estúdio', sfxFolders);
      const item: SfxAudioItem = {
        id: generateId('sfx'),
        name: payload.name,
        folderId: resolvedFolderId,
        iconId: payload.iconId || 'spark',
        color: '#F472B6',
        blobId,
        duration: Number(payload.duration.toFixed(2)),
        source: 'estudio',
        category: payload.category || 'Estúdio',
        createdAt: new Date().toISOString(),
      };
      onUpdateData((prev) => ({
        ...prev,
        sfxFolders: mergeDefaultSfxFolders(prev.sfxFolders),
        sfxItems: [item, ...prev.sfxItems],
      }));
      onMajorChange?.();
      onNotify(`SFX "${payload.name}" salvo na pasta de SFX!`);
    },
    [selectedFolderId, sfxFolders, onUpdateData, onMajorChange, onNotify]
  );

  const handleSendVinylTrackToDaw = useCallback(
    async (track: MusicTrack) => {
      if (!track.blobId) {
        onNotify('Vincule um arquivo de áudio offline a esta faixa para enviá-la à DAW.');
        return;
      }
      const blob = await getBlob(track.blobId);
      if (!blob) {
        onNotify('Arquivo local da faixa não encontrado.');
        return;
      }
      await handleExportClipToDaw({
        title: track.title,
        blob,
        duration: track.duration || 8,
        bpm: track.bpm || studioState.daw.bpm || 120,
      });
      onNotify(`"${track.title}" enviada como clipe na DAW!`);
    },
    [handleExportClipToDaw, onNotify, studioState.daw.bpm]
  );

  const handleUpdateAlbumSceneLink = useCallback(
    (albumId: string, sceneRef: string) => {
      onUpdateData((prev) => ({
        ...prev,
        albums: prev.albums.map((a) =>
          a.id === albumId ? { ...a, linkedSceneRef: sceneRef } : a
        ),
      }));
    },
    [onUpdateData]
  );

  const handleCreateVinyl = () => {
    const title = newAlbumTitle.trim();
    if (!title) return;
    const id = generateId('alb');
    const album: MusicAlbum = {
      id,
      title,
      artist: newAlbumArtist.trim() || 'Artista Independente',
      vinylColor: VINYL_COLORS[data.albums.length % VINYL_COLORS.length],
      labelColor: LABEL_COLORS[data.albums.length % LABEL_COLORS.length],
      year: String(new Date().getFullYear()),
      genre: 'Vinil',
      trackIds: [],
      createdAt: new Date().toISOString(),
    };
    onUpdateData((prev) => ({ ...prev, albums: [album, ...prev.albums] }));
    setActiveVinylId(id);
    setNewAlbumTitle('');
    setNewAlbumArtist('');
    onMajorChange?.();
    onNotify(`Disco "${title}" adicionado à estante!`);
  };

  const sfxPreviewSrcRef = useRef<AudioBufferSourceNode | null>(null);

  const stopSfxPreview = useCallback(() => {
    const src = sfxPreviewSrcRef.current;
    sfxPreviewSrcRef.current = null;
    if (src) {
      src.onended = null;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    if (MusicAudioHub.getActiveOwner() === 'sfx') {
      MusicAudioHub.stopOwner('sfx');
    }
  }, []);

  useEffect(() => {
    const unregister = MusicAudioHub.registerCleanup('sfx', () => {
      const src = sfxPreviewSrcRef.current;
      sfxPreviewSrcRef.current = null;
      if (src) {
        src.onended = null;
        try {
          src.stop();
          src.disconnect();
        } catch {
          // ignore
        }
      }
    });
    return () => {
      unregister();
      stopSfxPreview();
    };
  }, [stopSfxPreview]);

  const playSfxPreviewBlob = useCallback(
    async (blob: Blob) => {
      stopSfxPreview();
      try {
        const ctx = MusicAudioHub.getContext();
        const arrayBuf = await blob.arrayBuffer();
        const audioBuf = await ctx.decodeAudioData(arrayBuf);
        const src = ctx.createBufferSource();
        src.buffer = audioBuf;
        src.connect(MusicAudioHub.getMasterInput());
        src.onended = () => {
          if (sfxPreviewSrcRef.current === src) {
            sfxPreviewSrcRef.current = null;
          }
          if (MusicAudioHub.getActiveOwner() === 'sfx') {
            MusicAudioHub.stopOwner('sfx');
          }
        };
        MusicAudioHub.claimPlayback('sfx', stopSfxPreview);
        sfxPreviewSrcRef.current = src;
        src.start();
      } catch {
        onNotify('Não foi possível reproduzir a prévia deste efeito sonoro.');
      }
    },
    [stopSfxPreview, onNotify]
  );

  const handlePreviewOnlineSfx = async (item: (typeof catalogSfx)[number]) => {
    const { blob } = renderProceduralSfxWav(item.synthKind);
    await playSfxPreviewBlob(blob);
  };

  const filteredFolderSfx = useMemo(
    () =>
      selectedFolderId
        ? assignedSavedSfx.filter((s) => s.folderId === selectedFolderId)
        : assignedSavedSfx,
    [assignedSavedSfx, selectedFolderId]
  );

  const filteredCatalogSfx = useMemo(
    () =>
      selectedFolderId
        ? catalogSfx.filter((s) => s.folderId === selectedFolderId)
        : catalogSfx,
    [catalogSfx, selectedFolderId]
  );

  const activeTabMeta = MUSIC_TABS.find((t) => t.id === effectiveTool) || MUSIC_TABS[0];
  // Stable space-scoped key derived from the space's anchor records so switching universes
  // remounts DAW / PianoRoll / Sequencer cleanly without flushing Universe A state into Universe B.
  const studioSpaceKey = useMemo(() => {
    const oldestStudioProjId =
      studioData.projects.length > 0
        ? studioData.projects[studioData.projects.length - 1].id
        : '';
    const oldestPlaylistId =
      data.playlists.length > 0 ? data.playlists[data.playlists.length - 1].id : '';
    return `${oldestStudioProjId || 'studio'}_${oldestPlaylistId || 'music'}`;
  }, [studioData.projects, data.playlists]);

  return (
    <ModuleShell
      className="text-[var(--cg-ink)]"
      header={
        <div className="hidden md:flex h-12 px-4 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <activeTabMeta.icon className="h-4 w-4 text-[#F472B6] shrink-0" />
          <span className="text-sm font-semibold tracking-tight text-[var(--cg-ink)] truncate">
            {activeTabMeta.label}
          </span>
          <span className="text-xs text-[var(--cg-ink-muted)] truncate">
            · {activeTabMeta.desc}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
          <ListenPartyBar displayName="Vitrola O-DIRÃ" />
          {/* Mini unified playback indicator */}
          {currentTrack && (
            <div className="flex items-center gap-1.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] px-2 py-1 text-xs shrink-0">
              <AccessibleTooltip content={isPlaying ? 'Pausar vinil atual no mini-player' : 'Retomar reprodução do vinil atual'} side="bottom">
                <button
                  type="button"
                  onClick={() => void togglePlayPause()}
                  aria-label={isPlaying ? 'Pausar vinil' : 'Tocar vinil'}
                  className="rounded-full bg-[#F472B6] p-1 text-zinc-950 hover:brightness-105 cursor-pointer transition-transform active:scale-[0.95] shrink-0"
                >
                  {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
              </AccessibleTooltip>
              <span className="hidden sm:inline max-w-[140px] truncate font-medium text-[var(--cg-ink)]">{currentTrack.title}</span>
              {isPlaying && (
                <span className="flex items-end gap-0.5 h-3 shrink-0" aria-hidden="true">
                  <span className="w-0.5 bg-[#F472B6] h-2" />
                  <span className="w-0.5 bg-[#F472B6] h-3" />
                  <span className="w-0.5 bg-[#F472B6] h-1.5" />
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      }
    >
      {effectiveTool !== 'inicio' && <AudioVisualizerStrip />}

      {effectiveTool === 'audio' ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden odira-tab-enter">
          <AudioModeView
            studioData={studioData}
            onUpdateStudio={onUpdateStudio}
            onSendToDaw={(clip) => void handleExportClipToDaw(clip)}
            onNotify={onNotify}
          />
        </div>
      ) : (
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pt-3 pb-20 sm:p-4 md:pb-6 flex flex-col gap-3 odira-scroll">

      {/* ==================== TAB 0: INÍCIO ==================== */}
      {effectiveTool === 'inicio' && (
        <div className="odira-tab-enter">
          <MusicHomeView
            data={data}
            activeVinylId={activeVinylId}
            isPlaying={isPlaying}
            onSelectTool={onChangeTool}
            onOpenStudioSubView={(view) => {
              setStudioView(view);
              onChangeTool('estudio');
            }}
            onPlayAlbum={(album) => {
              void togglePlayPause(album.id, 0);
            }}
          />
        </div>
      )}

      {/* ==================== TAB 1: ESTÚDIO MUSICAL ==================== */}
      {effectiveTool === 'estudio' && (
        <div className="odira-tab-enter flex flex-col gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 self-start rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            {MUSIC_STUDIO_SUBTABS_REGISTRY.map((sub) => {
              const Icon = sub.icon;
              const isSelected = studioView === sub.id;
              return (
                <AccessibleTooltip key={sub.id} content={sub.tip} side="bottom">
                  <button
                    type="button"
                    onClick={() => setStudioView(sub.id)}
                    aria-label={`${sub.label}: ${sub.sub}`}
                    aria-pressed={isSelected}
                    className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-[transform,background-color,border-color,color] duration-150 cursor-pointer active:scale-[0.98] ${
                      isSelected
                        ? 'bg-[#F472B6]/16 text-[var(--cg-ink)] shadow-xs border border-[#F472B6]/40'
                        : 'border border-transparent text-[var(--cg-ink-muted)] hover:bg-[var(--hover-tint)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                        isSelected ? 'bg-[#F472B6] text-zinc-950' : 'bg-[#F472B6]/12 text-[#F472B6]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="leading-tight">
                      <span className="block text-xs font-semibold whitespace-nowrap">{sub.label}</span>
                      <span className="block text-[10px] opacity-75 whitespace-nowrap">{sub.sub}</span>
                    </span>
                  </button>
                </AccessibleTooltip>
              );
            })}
          </div>

          {studioView === 'daw' && (
            <DawStudioView
              key={`daw_${studioSpaceKey}`}
              initialState={studioState.daw}
              onChangeState={handleUpdateDawState}
              importSources={{
                audioProjects: studioData.projects,
                pianoRoll: studioState.pianoRoll,
                sequencer: studioState.sequencer,
                vinylTracks: data.tracks,
                sfxItems: data.sfxItems,
              }}
              onPublishToVinyl={(p) => void handlePublishToVinyl(p)}
              onPublishToSfx={(p) =>
                void handleSaveSfxToLibrary({
                  name: p.title,
                  blob: p.blob,
                  duration: p.duration,
                  category: 'DAW',
                  iconId: 'music',
                })
              }
              onNotify={onNotify}
            />
          )}

          {studioView === 'pianoroll' && (
            <PianoRollEditor
              key={`pr_${studioSpaceKey}`}
              initialState={studioState.pianoRoll}
              onChangeState={handleUpdatePianoRollState}
              onExportWavToDaw={(clip) => void handleExportClipToDaw(clip)}
              onNotify={onNotify}
            />
          )}

          {studioView === 'sequencer' && (
            <SequencerView
              key={`seq_${studioSpaceKey}`}
              initialState={studioState.sequencer}
              onChangeState={handleUpdateSequencerState}
              sfxItems={data.sfxItems}
              onExportWavToDaw={(clip) => void handleExportClipToDaw(clip)}
              onNotify={onNotify}
            />
          )}

        </div>
      )}

      {/* ==================== TAB 2: VITROLA & ÁLBUNS (VINIL) ==================== */}
      {effectiveTool === 'albuns' && (
        <div className="odira-tab-enter grid grid-cols-1 gap-4 lg:grid-cols-[380px_1fr]">
          {/* Redesigned Interactive Turntable */}
          <div className="odira-surface-card flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#F472B6]">O-DIRÃ Vitrola</div>
                <div className="truncate text-sm font-bold text-[var(--cg-ink)]">
                  {activeAlbum?.title || 'Selecione um Vinil'}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <AccessibleTooltip content="Velocidade de rotação do prato" side="bottom">
                  <button
                    type="button"
                    onClick={() => setRpm((r) => (r === '33' ? '45' : '33'))}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2 py-1 text-[10px] font-mono text-[#F472B6] hover:border-[#F472B6]/40 transition-colors cursor-pointer"
                  >
                    {rpm === '33' ? '33⅓ RPM' : '45 RPM'}
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Ruído analógico de vinil (Web Audio)" side="bottom">
                  <button
                    type="button"
                    onClick={() => setCrackleEnabled((v) => !v)}
                    className={`rounded-lg border px-2 py-1 text-[10px] transition-colors cursor-pointer ${
                      crackleEnabled
                        ? 'border-[#F472B6]/50 bg-[#F472B6]/18 text-[#F472B6] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    Crackle
                  </button>
                </AccessibleTooltip>
              </div>
            </div>

            {/* Platter + Grooved Vinyl + Articulated Tonearm */}
            <div className="relative mx-auto flex h-60 w-60 items-center justify-center rounded-full border-4 border-zinc-800 bg-[radial-gradient(circle_at_center,#27272a_0%,#18181b_55%,#09090b_100%)] shadow-inner">
              <div
                className="relative flex h-52 w-52 items-center justify-center rounded-full border border-zinc-700/60 shadow-2xl"
                style={{
                  background: `repeating-radial-gradient(circle at center, ${
                    activeAlbum?.vinylColor || '#111827'
                  } 0px, #09090b 2px, #18181b 4px)`,
                  animation: `spin ${rpm === '45' ? '1.35s' : '1.8s'} linear infinite`,
                  animationPlayState: isPlaying ? 'running' : 'paused',
                }}
              >
                {/* Circular Album Art Label */}
                <div
                  className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-zinc-900 shadow-md"
                  style={{ backgroundColor: activeAlbum?.labelColor || '#F472B6' }}
                >
                  {activeAlbum?.coverUrl ? (
                    <img
                      src={activeAlbum.coverUrl}
                      alt={activeAlbum.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Disc3 className="h-7 w-7 text-zinc-950/70" />
                  )}
                </div>
                <div className="absolute h-3 w-3 rounded-full border border-zinc-600 bg-zinc-200" />
              </div>

              {/* Articulated Tonearm */}
              <div className="absolute -top-2 -right-5">
                <VinylTonearmSvg playing={isPlaying} />
              </div>
            </div>

            {/* Track Info & Seek Bar */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="truncate font-semibold text-[var(--cg-ink)]">
                  {currentTrack?.title || 'Nenhuma faixa selecionada'}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-[var(--cg-ink-muted)]">
                  {formatTime(currentTimeSec)} / {formatTime(durationSec || currentTrack?.duration || 0)}
                </span>
              </div>
              <AccessibleTooltip content="Arraste para avançar ou retroceder na faixa atual" side="top">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, durationSec || currentTrack?.duration || 100)}
                  step={0.5}
                  value={Math.min(currentTimeSec, Math.max(1, durationSec || currentTrack?.duration || 100))}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label="Linha do tempo da faixa"
                  className="w-full accent-[#F472B6]"
                />
              </AccessibleTooltip>
            </div>

            {/* Transport & Volume */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <AccessibleTooltip content="Voltar para a faixa anterior do vinil" side="bottom">
                  <button
                    type="button"
                    onClick={() => void playPrev()}
                    aria-label="Faixa anterior"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] p-2 text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content={isPlaying ? 'Pausar o disco na Vitrola' : 'Tocar o disco selecionado na Vitrola'} side="bottom">
                  <button
                    type="button"
                    onClick={() => void togglePlayPause()}
                    aria-label={isPlaying ? 'Parar Vinil' : 'Tocar Vinil'}
                    className="flex items-center gap-1.5 rounded-lg bg-[#F472B6] px-4 py-2 text-xs font-bold text-zinc-950 hover:brightness-105 transition-all active:scale-[0.97] cursor-pointer"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {isPlaying ? 'Parar Vinil' : 'Tocar Vinil'}
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Avançar para a próxima faixa do vinil" side="bottom">
                  <button
                    type="button"
                    onClick={() => void playNext()}
                    aria-label="Próxima faixa"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] p-2 text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>
                </AccessibleTooltip>
              </div>

              <div className="flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-[var(--cg-ink-muted)]" />
                <AccessibleTooltip content={`Volume da Vitrola (${Math.round(volume * 100)}%)`} side="top">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="Volume da Vitrola"
                    className="w-20 accent-[#F472B6]"
                  />
                </AccessibleTooltip>
              </div>
            </div>
          </div>

          {/* Right: Vinyl Shelf + Active Album Tracklist & Offline Audio Binding */}
          <div className="flex flex-col gap-3">
            {/* Create Vinyl Bar */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-3">
              <AccessibleTooltip content="Digite o título do novo álbum ou disco de vinil" side="bottom">
                <input
                  type="text"
                  value={newAlbumTitle}
                  onChange={(e) => setNewAlbumTitle(e.target.value)}
                  placeholder="Nome do novo disco de vinil..."
                  aria-label="Nome do novo disco de vinil"
                  className="min-w-[160px] flex-1 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] px-3 py-2 text-xs text-[var(--cg-ink)]"
                />
              </AccessibleTooltip>
              <AccessibleTooltip content="Nome do artista ou banda do disco" side="bottom">
                <input
                  type="text"
                  value={newAlbumArtist}
                  onChange={(e) => setNewAlbumArtist(e.target.value)}
                  placeholder="Artista"
                  aria-label="Artista do novo disco"
                  className="w-36 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] px-3 py-2 text-xs text-[var(--cg-ink)]"
                />
              </AccessibleTooltip>
              <AccessibleTooltip content="Adicionar um novo disco de vinil à estante" side="bottom">
                <button
                  type="button"
                  onClick={handleCreateVinyl}
                  aria-label="Criar novo vinil"
                  className="flex items-center gap-1.5 rounded-xl bg-[#F472B6] px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:brightness-105 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Novo Vinil
                </button>
              </AccessibleTooltip>
            </div>

            {/* Shelf Cards with Vinyl Peeking Out */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.albums.map((album) => {
                const isSelected = activeAlbum?.id === album.id;
                const isThisPlaying = isSelected && isPlaying;
                return (
                  <div
                    key={album.id}
                    onClick={() => {
                      setActiveVinylId(album.id);
                      setCurrentTrackIndex(0);
                    }}
                    onDragOver={(e: DragEvent<HTMLDivElement>) => {
                      e.preventDefault();
                      setDragOverAlbumId(album.id);
                    }}
                    onDragLeave={() => setDragOverAlbumId(null)}
                    onDrop={(e: DragEvent<HTMLDivElement>) => {
                      e.preventDefault();
                      setDragOverAlbumId(null);
                      if (e.dataTransfer.files?.length) {
                        void bindOfflineFilesToAlbum(album.id, e.dataTransfer.files);
                      }
                    }}
                    className={`odira-surface-card group relative flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition ${
                      dragOverAlbumId === album.id
                        ? 'border-pink-400 bg-pink-500/15'
                        : isSelected
                          ? 'border-[#F472B6]/70 bg-[#F472B6]/10'
                          : 'border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#F472B6]/45'
                    }`}
                  >
                    {/* Album sleeve with vinyl peeking out */}
                    <div className="relative h-16 w-20 shrink-0">
                      <div
                        className="absolute top-1 right-0 h-14 w-14 rounded-full border border-zinc-700 transition-transform group-hover:translate-x-1.5"
                        style={{
                          background: `radial-gradient(circle, ${album.labelColor} 0%, ${album.labelColor} 28%, ${album.vinylColor} 30%, #09090b 100%)`,
                        }}
                      />
                      <div className="relative z-10 flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] shadow-md">
                        {album.coverUrl ? (
                          <img src={album.coverUrl} alt={album.title} className="h-full w-full object-cover" />
                        ) : (
                          <Disc3 className="h-6 w-6 text-[#F472B6]/75" />
                        )}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-[var(--cg-ink)]">{album.title}</div>
                      <div className="truncate text-[11px] text-[var(--cg-ink-muted)]">{album.artist}</div>
                      {album.linkedSceneRef && (
                        <div className="mt-0.5 inline-flex items-center gap-1 max-w-full rounded-md bg-[#F472B6]/12 px-1.5 py-0.5 text-[10px] text-[#F472B6]">
                          <Link2 className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">{album.linkedSceneRef}</span>
                        </div>
                      )}
                      <div className="mt-1.5 flex items-center gap-1 whitespace-nowrap">
                        <AccessibleTooltip
                          content={isThisPlaying ? `Pausar ${album.title}` : `Reproduzir ${album.title} na Vitrola`}
                          side="top"
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void togglePlayPause(album.id, isSelected ? currentTrackIndex : 0);
                            }}
                            aria-label={isThisPlaying ? `Pausar ${album.title}` : `Tocar ${album.title}`}
                            className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                              isThisPlaying
                                ? 'bg-rose-600 text-white'
                                : 'bg-[#F472B6] text-zinc-950 hover:brightness-105'
                            }`}
                          >
                            {isThisPlaying ? <Pause className="h-2.5 w-2.5 shrink-0" /> : <Play className="h-2.5 w-2.5 shrink-0" />}
                            {isThisPlaying ? 'Parar' : 'Tocar'}
                          </button>
                        </AccessibleTooltip>
                        <AccessibleTooltip content="Importar arquivos .mp3, .wav ou .ogg locais para salvar offline neste disco" side="top">
                          <label
                            onClick={(e) => e.stopPropagation()}
                            className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] px-1.5 py-0.5 text-[10px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] whitespace-nowrap shrink-0"
                          >
                            <Upload className="h-2.5 w-2.5 shrink-0" />
                            Offline
                            <input
                              type="file"
                              accept="audio/*,.mp3,.wav,.ogg"
                              multiple
                              aria-label={`Vincular áudios offline ao disco ${album.title}`}
                              className="hidden"
                              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                                if (e.target.files?.length) {
                                  void bindOfflineFilesToAlbum(album.id, e.target.files);
                                }
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </AccessibleTooltip>
                        {confirmDeleteAlbumId === album.id ? (
                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <AccessibleTooltip content="Confirmar exclusão permanente deste vinil e de suas faixas" side="top">
                              <button
                                type="button"
                                onClick={() => void handleDeleteVinyl(album)}
                                aria-label={`Confirmar exclusão do disco ${album.title}`}
                                className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                              >
                                Excluir?
                              </button>
                            </AccessibleTooltip>
                            <AccessibleTooltip content="Cancelar exclusão do disco" side="top">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAlbumId(null)}
                                aria-label="Cancelar exclusão do disco"
                                className="rounded border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] px-1.5 py-0.5 text-[10px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                              >
                                Não
                              </button>
                            </AccessibleTooltip>
                          </div>
                        ) : (
                          <AccessibleTooltip content="Remover disco de vinil" side="top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteAlbumId(album.id);
                              }}
                              className="rounded border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] p-1 text-[var(--cg-ink-muted)] hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-400 shrink-0"
                              aria-label={`Remover disco ${album.title}`}
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          </AccessibleTooltip>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Album Tracklist & Offline Dropzone */}
            {activeAlbum && (
              <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cg-border)] pb-2">
                  <span className="text-xs font-semibold text-[var(--cg-ink)]">
                    Faixas de &ldquo;{activeAlbum.title}&rdquo; ({activeAlbumTracks.length})
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AccessibleTooltip
                      content="Vincular esta trilha sonora a uma obra, capítulo, cena ou personagem"
                      side="bottom"
                    >
                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-1">
                        <Link2 className="h-3 w-3 text-[#F472B6] shrink-0" />
                        <input
                          type="text"
                          value={activeAlbum.linkedSceneRef || ''}
                          onChange={(e) => handleUpdateAlbumSceneLink(activeAlbum.id, e.target.value)}
                          placeholder="Vincular obra / cena..."
                          aria-label="Vincular trilha a obra ou cena"
                          className="w-36 sm:w-44 bg-transparent text-[11px] text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)] focus:outline-none"
                        />
                      </div>
                    </AccessibleTooltip>
                    <AccessibleTooltip content="Adicionar músicas do computador (.mp3/.wav/.ogg) à lista de faixas deste álbum" side="left">
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#F472B6]/40 bg-[#F472B6]/12 px-2.5 py-1 text-[11px] font-medium text-[#F472B6] hover:bg-[#F472B6]/20">
                        <Upload className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Vincular Áudios Offline</span>
                        <span className="sm:hidden">Áudios</span>
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.ogg"
                          multiple
                          aria-label={`Vincular áudios offline ao álbum ${activeAlbum.title}`}
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files?.length) {
                              void bindOfflineFilesToAlbum(activeAlbum.id, e.target.files);
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </AccessibleTooltip>
                  </div>
                </div>

                {activeAlbumTracks.length === 0 ? (
                  <div className="py-5 text-center text-xs text-[var(--cg-ink-muted)]">
                    Arraste arquivos .mp3/.wav/.ogg sobre o disco ou clique em &ldquo;Vincular Áudios Offline&rdquo;.
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {activeAlbumTracks.map((trk, idx) => {
                      const isCur = idx === currentTrackIndex && activeAlbum.id === activeVinylId;
                      return (
                        <div
                          key={trk.id}
                          onClick={() => void togglePlayPause(activeAlbum.id, idx)}
                          className={`group flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs transition ${
                            isCur
                              ? 'bg-[#F472B6]/16 text-[var(--cg-ink)] font-semibold'
                              : 'hover:bg-[var(--cg-surface-soft)] text-[var(--cg-ink)]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="w-5 font-mono text-[10px] text-[var(--cg-ink-muted)] tabular-nums">{idx + 1}.</span>
                            <span className="truncate font-medium">{trk.title}</span>
                            {trk.blobId && (
                              <span className="text-[10px] font-medium text-[#F472B6]">
                                · Offline
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {isCur && isPlaying && (
                              <span className="flex h-3 items-end gap-0.5">
                                <span className="h-2 w-0.5 animate-pulse bg-[#F472B6]" />
                                <span className="h-3 w-0.5 animate-pulse bg-[#F472B6]" />
                                <span className="h-1.5 w-0.5 animate-pulse bg-[#F472B6]" />
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-[var(--cg-ink-muted)] tabular-nums">
                              {trk.duration ? formatTime(trk.duration) : '--:--'}
                            </span>
                            {trk.blobId && (
                              <AccessibleTooltip content="Abrir faixa como clipe na DAW multipista" side="left">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleSendVinylTrackToDaw(trk);
                                  }}
                                  className="rounded p-1 text-[var(--cg-ink-muted)] opacity-75 transition hover:bg-[#F472B6]/20 hover:text-[#F472B6] group-hover:opacity-100 cursor-pointer"
                                  aria-label={`Enviar faixa ${trk.title} para a DAW`}
                                >
                                  <AudioLines className="h-3 w-3" />
                                </button>
                              </AccessibleTooltip>
                            )}
                            <AccessibleTooltip content="Remover faixa" side="left">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDeleteTrack(activeAlbum.id, trk, idx);
                                }}
                                className="rounded p-1 text-[var(--cg-ink-muted)] opacity-70 transition hover:bg-rose-500/20 hover:text-rose-400 group-hover:opacity-100 cursor-pointer"
                                aria-label={`Remover faixa ${trk.title}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </AccessibleTooltip>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: BANCO & PASTAS DE SFX (UNIFICADO) ==================== */}
      {effectiveTool === 'banco_sfx' && (
        <div className="odira-tab-enter flex flex-col gap-4">
          {/* AI & Manual Procedural SFX Synthesizer */}
          <AiSfxGeneratorPanel
            onSaveSfx={handleSaveSfxToLibrary}
            onNotify={onNotify}
          />

          {/* Tasteful, Prominent Sound-Bank Portal Strip */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {SFX_DATABASE_PORTALS.map((portal) => (
              <a
                key={portal.url}
                href={portal.url}
                target="_blank"
                rel="noreferrer"
                className="group flex items-start justify-between gap-2.5 rounded-xl border border-[#F472B6]/30 bg-[var(--bg-surface)] px-3 py-2.5 hover:border-[#F472B6]/70 hover:bg-[#F472B6]/[0.06] transition-all"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#F472B6] shrink-0" aria-hidden="true" />
                    <span className="truncate text-xs font-semibold text-[var(--cg-ink)] group-hover:text-[#F472B6] transition-colors">
                      {portal.name}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--cg-ink-muted)]">
                    {portal.desc}
                  </p>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#F472B6] opacity-75 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all mt-0.5" />
              </a>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-[240px_1fr]">
            {/* Left Folder Tree (Auto-populated default category folders + custom folders) */}
            <div className="flex flex-col gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 self-start">
              <div className="flex items-center gap-1.5 pb-1">
                <AccessibleTooltip content="Nome da nova pasta para organizar seus efeitos sonoros" side="top">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const name = newFolderName.trim();
                        if (!name) return;
                        onUpdateData((prev) => ({
                          ...prev,
                          sfxFolders: [
                            ...mergeDefaultSfxFolders(prev.sfxFolders),
                            {
                              id: generateId('sfxf'),
                              name,
                              parentId: null,
                              color: '#F472B6',
                              createdAt: new Date().toISOString(),
                            },
                          ],
                        }));
                        setNewFolderName('');
                      }
                    }}
                    placeholder="Nova pasta..."
                    aria-label="Nome da nova pasta de SFX"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] px-2.5 py-1.5 text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[#F472B6]"
                  />
                </AccessibleTooltip>
                <AccessibleTooltip content="Criar nova pasta de efeitos sonoros" side="top">
                  <button
                    type="button"
                    onClick={() => {
                      const name = newFolderName.trim();
                      if (!name) return;
                      onUpdateData((prev) => ({
                        ...prev,
                        sfxFolders: [
                          ...mergeDefaultSfxFolders(prev.sfxFolders),
                          {
                            id: generateId('sfxf'),
                            name,
                            parentId: null,
                            color: '#F472B6',
                            createdAt: new Date().toISOString(),
                          },
                        ],
                      }));
                      setNewFolderName('');
                    }}
                    aria-label="Criar pasta de SFX"
                    className="rounded-lg bg-[#F472B6] p-1.5 text-zinc-950 hover:brightness-105 cursor-pointer transition-transform active:scale-[0.96]"
                  >
                    <FolderPlus className="h-4 w-4" />
                  </button>
                </AccessibleTooltip>
              </div>

              <button
                type="button"
                onClick={() => setSelectedFolderId(null)}
                aria-pressed={selectedFolderId === null}
                className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                  selectedFolderId === null
                    ? 'bg-[#F472B6]/16 text-[#F472B6] font-semibold'
                    : 'text-[var(--cg-ink-muted)] hover:bg-[var(--hover-tint)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <span className="truncate">Todos os SFX</span>
                <span className="text-[10px] font-mono tabular-nums opacity-75">
                  {assignedSavedSfx.length + catalogSfx.length}
                </span>
              </button>

              {sfxFolders.map((f) => {
                const count =
                  assignedSavedSfx.filter((s) => s.folderId === f.id).length +
                  catalogSfx.filter((s) => s.folderId === f.id).length;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFolderId(f.id)}
                    aria-pressed={selectedFolderId === f.id}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      selectedFolderId === f.id
                        ? 'bg-[#F472B6]/16 text-[#F472B6] font-semibold'
                        : 'text-[var(--cg-ink-muted)] hover:bg-[var(--hover-tint)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: f.color }} />
                      <span className="truncate">{f.name}</span>
                    </span>
                    <span className="text-[10px] font-mono tabular-nums opacity-70 shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Unified Center Grid: Saved SFX + Pre-assigned Catalog SFX */}
            <div className="flex flex-col gap-4">
              {filteredFolderSfx.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                      Biblioteca Salva ({filteredFolderSfx.length})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredFolderSfx.map((sfx, idx) => (
                      <div
                        key={sfx.id}
                        className="odira-surface-card group flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#F472B6]/45 p-2.5 transition"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-[#F472B6]/14 text-[#F472B6] flex items-center justify-center shrink-0">
                            {renderSfxGlyph(sfx.iconId, 'h-4 w-4')}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[var(--cg-ink)]">{sfx.name}</div>
                            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[var(--cg-ink-muted)] font-mono tabular-nums">
                              <span>{sfx.category} · {sfx.duration.toFixed(1)}s</span>
                              <span className="flex items-end gap-[2px] h-2 opacity-60" aria-hidden="true">
                                {[50, 90, 60, 80, 45].map((h, i) => (
                                  <span
                                    key={i}
                                    className="w-[2px] rounded-full bg-[#F472B6]"
                                    style={{ height: `${((h + idx * 13) % 70) + 30}%` }}
                                  />
                                ))}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <IconButton
                            size="xs"
                            variant="secondary"
                            label={`Tocar ${sfx.name}`}
                            tooltip={`Tocar efeito sonoro ${sfx.name}`}
                            onClick={async () => {
                              if (!sfx.blobId) return;
                              const blob = await getBlob(sfx.blobId);
                              if (blob) await playSfxPreviewBlob(blob);
                            }}
                            className="text-[var(--accent-primary)]"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </IconButton>
                          <IconButton
                            size="xs"
                            variant="secondary"
                            label={`Baixar ${sfx.name} em WAV`}
                            tooltip={`Baixar ${sfx.name} como .WAV`}
                            onClick={async () => {
                              if (!sfx.blobId) return;
                              const blob = await getBlob(sfx.blobId);
                              if (blob) triggerBlobDownload(`${sfx.name}.wav`, blob);
                            }}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </IconButton>
                          <IconButton
                            size="xs"
                            variant="danger"
                            label={`Excluir ${sfx.name} da biblioteca`}
                            tooltip={`Excluir ${sfx.name} da biblioteca`}
                            onClick={async () => {
                              if (sfx.blobId) await deleteBlob(sfx.blobId);
                              onUpdateData((prev) => ({
                                ...prev,
                                sfxItems: prev.sfxItems.filter((i) => i.id !== sfx.id),
                              }));
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </IconButton>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {filteredCatalogSfx.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                      Sintetizador Procedural ({filteredCatalogSfx.length})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredCatalogSfx.map((item, idx) => (
                      <div
                        key={item.id}
                        className="odira-surface-card group flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#F472B6]/45 p-2.5 transition"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-[#F472B6]/14 text-[#F472B6] flex items-center justify-center shrink-0">
                            {renderSfxGlyph(item.iconId, 'h-4 w-4')}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[var(--cg-ink)]">{item.name}</div>
                            <div className="mt-0.5 flex items-center gap-2">
                              <span className="truncate text-[10px] text-[var(--cg-ink-muted)]">{item.category}</span>
                              <span className="flex items-end gap-[2px] h-2 opacity-60 group-hover:opacity-100 transition-opacity" aria-hidden="true">
                                {[40, 85, 55, 100, 65, 35, 75].map((h, i) => (
                                  <span
                                    key={i}
                                    className="w-[2px] rounded-full bg-[#F472B6]"
                                    style={{ height: `${((h + idx * 17) % 75) + 25}%` }}
                                  />
                                ))}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <AccessibleTooltip content={`Ouvir prévia sintetizada de ${item.name}`} side="top">
                            <button
                              type="button"
                              onClick={() => void handlePreviewOnlineSfx(item)}
                              aria-label={`Ouvir ${item.name}`}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--cg-surface-soft)] p-1.5 text-[#F472B6] hover:border-[#F472B6]/50 cursor-pointer"
                            >
                              <Play className="h-3.5 w-3.5" />
                            </button>
                          </AccessibleTooltip>
                          <AccessibleTooltip content={`Salvar ${item.name} nesta pasta`} side="top">
                            <button
                              type="button"
                              onClick={() => {
                                const { blob, duration } = renderProceduralSfxWav(item.synthKind);
                                void handleSaveSfxToLibrary({
                                  name: item.name,
                                  blob,
                                  duration,
                                  category: item.category,
                                  iconId: item.iconId,
                                  folderId: item.folderId,
                                });
                              }}
                              aria-label={`Salvar ${item.name} na pasta`}
                              className="rounded-lg bg-[#F472B6] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 hover:brightness-105 cursor-pointer transition-transform active:scale-[0.97]"
                            >
                              Salvar
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {filteredFolderSfx.length === 0 && filteredCatalogSfx.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 p-8 text-center gap-2">
                  <div className="w-11 h-11 rounded-xl bg-[#F472B6]/12 text-[#F472B6] flex items-center justify-center">
                    <Folder className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-[var(--cg-ink)]">Pasta vazia</p>
                  <p className="text-xs text-[var(--cg-ink-muted)] max-w-xs">
                    Salve efeitos sintetizados, exporte do Estúdio ou baixe sons gratuitos nos portais acima.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
      )}
    </ModuleShell>
  );
}
