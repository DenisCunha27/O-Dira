import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  Box,
  Calendar,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ArtModuleId,
  GalleryFolder,
  GalleryMediaItem,
  GalleryWorkspaceData,
  GenealogyMember,
  LifeStatus,
  MuseumGallery,
} from '../../../../core/types/vault';
import { ART_MODULES } from '../../../../core/registry/workspaceFormats';
import { canRestore3DFromGalleryItem } from '../../../../shared/utils/visualLogic';
import { deleteBlob, getBlob, saveBlob, triggerBlobDownload } from '../../../../core/store/blobDb';
import { downloadImageAsWebp } from '../../../../shared/utils/mediaConvert';
import {
  downloadVisualMediaFromDrive,
  hasDriveConnection,
  uploadVisualMediaToDrive,
} from '../../../../services/driveService';
import {
  ensureGalleryFolderPath,
  isSupportedGalleryFile,
} from '../../../../shared/utils/workspaceExtrasLogic';
import {
  canMoveFolder,
  FOLDER_COLORS,
  getFolderChildren,
  getFolderDescendantIds,
  getFolderPath,
} from '../../../../shared/utils/folderLogic';
import { formatBytesPt } from '../../../../shared/utils/formatters';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { MediaImportModal } from '../../../../shared/components/MediaImportModal';
import { AccessibleTooltip } from '../../../../shared/ui';
import { MobileCompactToggleButton } from '../../shared/MobileCompactToggleButton';
import { parseCategoriesInput } from '../../shared/visualModuleHelpers';

export type GalleryTab = 'midia' | 'pessoas';

interface GalleryViewProps {
  data: GalleryWorkspaceData;
  activeTab?: GalleryTab;
  onChangeTab?: (tab: GalleryTab) => void;
  activeFolderId?: string | null;
  onSelectFolder?: (id: string | null) => void;
  onUpdateData: (updater: (prev: GalleryWorkspaceData) => GalleryWorkspaceData) => void;
  onNotify: (msg: string) => void;
  onEditInVisual?: (item: GalleryMediaItem) => void;
  onOpenIn3D?: (item: GalleryMediaItem) => void;
  onMajorChange?: () => void;
}

async function generateImageThumb(
  blob: Blob,
  maxDim = 360
): Promise<{ dataUrl?: string; width?: number; height?: number }> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const w = img.naturalWidth || 1;
    const h = img.naturalHeight || 1;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { width: w, height: h };
    ctx.drawImage(img, 0, 0, cw, ch);
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.72), width: w, height: h };
  } catch {
    return {};
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function generateVideoThumb(
  blob: Blob
): Promise<{ dataUrl?: string; duration?: number; width?: number; height?: number }> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, 2500);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('video err'));
      };
    });
    if (video.duration && Number.isFinite(video.duration) && video.duration > 0.5) {
      video.currentTime = Math.min(1, video.duration * 0.2);
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 900);
        video.onseeked = () => {
          window.clearTimeout(timer);
          resolve();
        };
      });
    }
    const w = video.videoWidth || 320;
    const h = video.videoHeight || 180;
    const scale = Math.min(1, 360 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    let dataUrl: string | undefined;
    if (ctx && video.videoWidth > 0) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    }
    return {
      dataUrl,
      duration: Number.isFinite(video.duration) ? Math.round(video.duration) : undefined,
      width: video.videoWidth || undefined,
      height: video.videoHeight || undefined,
    };
  } catch {
    return {};
  } finally {
    video.onloadeddata = null;
    video.onerror = null;
    video.onseeked = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

interface DroppedFileEntry {
  file: File;
  relativePath: string;
}

type FsEntry = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (cb: (f: File) => void, err?: () => void) => void;
  createReader?: () => {
    readEntries: (cb: (entries: FsEntry[]) => void, err?: () => void) => void;
  };
};

async function collectEntriesRecursive(entry: FsEntry, prefix = ''): Promise<DroppedFileEntry[]> {
  if (entry.isFile && entry.file) {
    return new Promise((resolve) => {
      entry.file!(
        (f) => resolve([{ file: f, relativePath: prefix ? `${prefix}/${f.name}` : f.name }]),
        () => resolve([])
      );
    });
  }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const allChildren: FsEntry[] = [];
    while (true) {
      const batch = await new Promise<FsEntry[]>((resolve) => {
        reader.readEntries(
          (res) => resolve(res),
          () => resolve([])
        );
      });
      if (batch.length === 0) break;
      allChildren.push(...batch);
    }
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    const nested: DroppedFileEntry[] = [];
    for (const child of allChildren) {
      const sub = await collectEntriesRecursive(child, nextPrefix);
      nested.push(...sub);
    }
    return nested;
  }
  return [];
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const PERSON_COLORS = [
  '#38bdf8',
  '#818cf8',
  '#34d399',
  '#fb7185',
  '#fbbf24',
  '#c084fc',
  '#f97316',
  '#94a3b8',
];

export function GalleryView({
  data,
  activeTab: controlledTab,
  onChangeTab,
  activeFolderId: controlledFolderId,
  onSelectFolder,
  onUpdateData,
  onNotify,
  onEditInVisual,
  onOpenIn3D,
  onMajorChange,
}: GalleryViewProps) {
  const [internalTab, setInternalTab] = useState<GalleryTab>('midia');
  const [internalFolderId, setInternalFolderId] = useState<string | null>(null);
  const tab = controlledTab ?? internalTab;
  const setTab = onChangeTab ?? setInternalTab;
  const currentFolderId = controlledFolderId !== undefined ? controlledFolderId : internalFolderId;
  const setCurrentFolderId = onSelectFolder ?? setInternalFolderId;

  const [query, setQuery] = useState('');
  const [peopleQuery, setPeopleQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'image' | 'video'>('all');
  const [personFilter, setPersonFilter] = useState<string>('all');
  const [includeSubfolders, setIncludeSubfolders] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [mediaModalInitialTab, setMediaModalInitialTab] = useState<'pinterest' | 'google_photos' | 'upload'>('pinterest');
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingGallery, setCreatingGallery] = useState(false);
  const [newGalleryName, setNewGalleryName] = useState('');
  const [editingPerson, setEditingPerson] = useState<GenealogyMember | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const cancelCreateGalleryRef = useRef(false);
  const viewMode = data.viewMode || 'grid';
  const galleries = useMemo(() => data.galleries || [], [data.galleries]);
  const activeGalleryId = data.activeGalleryId ?? null;

  const setActiveGalleryId = (gid: string | null) => {
    onUpdateData((prev) => ({ ...prev, activeGalleryId: gid }));
    setCurrentFolderId(null);
  };

  const handleCreateGallery = () => {
    if (cancelCreateGalleryRef.current) {
      cancelCreateGalleryRef.current = false;
      setNewGalleryName('');
      setCreatingGallery(false);
      return;
    }
    const clean = newGalleryName.trim();
    if (!clean) {
      setCreatingGallery(false);
      return;
    }
    const created: MuseumGallery = {
      id: generateId('mgal'),
      name: clean,
      createdAt: new Date().toISOString(),
    };
    onUpdateData((prev) => ({
      ...prev,
      galleries: [...(prev.galleries || []), created],
      activeGalleryId: created.id,
    }));
    setCurrentFolderId(null);
    setNewGalleryName('');
    setCreatingGallery(false);
    onNotify(`Galeria "${clean}" criada no Museu.`);
  };

  const handleDeleteGallery = (gid: string) => {
    onUpdateData((prev) => ({
      ...prev,
      galleries: (prev.galleries || []).filter((g) => g.id !== gid),
      activeGalleryId: prev.activeGalleryId === gid ? null : prev.activeGalleryId,
      items: prev.items.map((i) => (i.galleryId === gid ? { ...i, galleryId: null } : i)),
      folders: prev.folders.map((f) => (f.galleryId === gid ? { ...f, galleryId: null } : f)),
    }));
    setCurrentFolderId(null);
  };

  const scopedFolders = useMemo(
    () =>
      activeGalleryId
        ? data.folders.filter((f) => f.galleryId === activeGalleryId)
        : data.folders,
    [data.folders, activeGalleryId]
  );

  const breadcrumb = useMemo(
    () => getFolderPath(scopedFolders, currentFolderId),
    [scopedFolders, currentFolderId]
  );

  const childFolders = useMemo(
    () => getFolderChildren(scopedFolders, currentFolderId),
    [scopedFolders, currentFolderId]
  );

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isFiltering = Boolean(q || kindFilter !== 'all' || personFilter !== 'all' || includeSubfolders);
    const allowedFolders =
      currentFolderId === null
        ? null
        : includeSubfolders || personFilter !== 'all' || q
          ? new Set([currentFolderId, ...getFolderDescendantIds(scopedFolders, currentFolderId)])
          : new Set([currentFolderId]);

    return data.items
      .filter((it) => {
        if (activeGalleryId && it.galleryId !== activeGalleryId) return false;
        if (currentFolderId === null) {
          if (!isFiltering && it.folderId !== null) return false;
        } else if (allowedFolders && !allowedFolders.has(it.folderId || '')) {
          return false;
        }
        if (kindFilter !== 'all' && it.kind !== kindFilter) return false;
        if (personFilter !== 'all' && !it.personIds.includes(personFilter)) return false;
        if (q) {
          const hay = `${it.name} ${it.relativePath} ${it.description || ''} ${it.location || ''} ${it.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.takenAt || b.addedAt).localeCompare(a.takenAt || a.addedAt));
  }, [
    activeGalleryId,
    currentFolderId,
    scopedFolders,
    data.items,
    includeSubfolders,
    kindFilter,
    personFilter,
    query,
  ]);

  const countFolderItems = useCallback(
    (folderId: string) => {
      const ids = getFolderDescendantIds(data.folders, folderId);
      ids.add(folderId);
      return data.items.filter((i) => i.folderId && ids.has(i.folderId)).length;
    },
    [data.folders, data.items]
  );

  const ingestEntries = useCallback(
    async (entries: DroppedFileEntry[], baseFolderId: string | null) => {
      const valid = entries
        .map((e) => ({ ...e, kind: isSupportedGalleryFile(e.file) }))
        .filter((e): e is DroppedFileEntry & { kind: 'image' | 'video' } => e.kind !== null);
      if (valid.length === 0) {
        onNotify('Nenhuma foto ou vídeo compatível encontrado.');
        return;
      }

      setUploading({ done: 0, total: valid.length });
      let workingFolders = [...data.folders];
      const createdItems: GalleryMediaItem[] = [];
      const toUpload: Array<{ itemId: string; blobId: string; file: File; name: string }> = [];

      try {
        for (let i = 0; i < valid.length; i++) {
          const entry = valid[i];
          setUploading({ done: i, total: valid.length });
          try {
            const prevFolderIds = new Set(workingFolders.map((f) => f.id));
            const pathRes = ensureGalleryFolderPath(
              workingFolders,
              baseFolderId,
              entry.relativePath
            );
            workingFolders = pathRes.folders.map((f) =>
              !prevFolderIds.has(f.id) && activeGalleryId
                ? { ...f, galleryId: activeGalleryId }
                : f
            );
            const itemId = generateId('gm');
            const blobId = `gal_${itemId}`;
            const mime =
              entry.file.type || (entry.kind === 'video' ? 'video/mp4' : 'image/jpeg');
            await saveBlob(blobId, entry.file, { name: pathRes.fileName, type: mime });

            const meta =
              entry.kind === 'image'
                ? await generateImageThumb(entry.file)
                : await generateVideoThumb(entry.file);

            const takenAt = entry.file.lastModified
              ? new Date(entry.file.lastModified).toISOString()
              : new Date().toISOString();

            createdItems.push({
              id: itemId,
              galleryId: activeGalleryId,
              folderId: pathRes.folderId,
              name: pathRes.fileName,
              relativePath: entry.relativePath,
              kind: entry.kind,
              mimeType: mime,
              size: entry.file.size,
              blobId,
              thumbDataUrl: meta.dataUrl,
              width: meta.width,
              height: meta.height,
              duration:
                'duration' in meta && typeof meta.duration === 'number' ? meta.duration : undefined,
              takenAt,
              tags: [],
              personIds: personFilter !== 'all' ? [personFilter] : [],
              favorite: false,
              addedAt: new Date().toISOString(),
            });
            toUpload.push({ itemId, blobId, file: entry.file, name: pathRes.fileName });
          } catch {
            // Skip broken file without aborting entire folder upload
          }
        }

        if (createdItems.length > 0) {
          const finalFolders = workingFolders;
          onUpdateData((prev) => {
            const knownIds = new Set(prev.folders.map((f) => f.id));
            const newFolders = finalFolders.filter((f) => !knownIds.has(f.id));
            return {
              ...prev,
              folders: [...prev.folders, ...newFolders],
              items: [...createdItems, ...prev.items],
            };
          });
          onMajorChange?.();
          onNotify(
            createdItems.length === 1
              ? `"${createdItems[0].name}" adicionado à galeria.`
              : `${createdItems.length} arquivo(s) importado(s) preservando pastas.`
          );

          if (hasDriveConnection() && toUpload.length > 0) {
            void (async () => {
              for (const entry of toUpload) {
                try {
                  const uploaded = await uploadVisualMediaToDrive({
                    fileName: entry.name,
                    blob: entry.file,
                    blobId: entry.blobId,
                  });
                  if (uploaded?.driveFileId) {
                    onUpdateData((prev) => ({
                      ...prev,
                      items: prev.items.map((it) =>
                        it.id === entry.itemId ? { ...it, driveFileId: uploaded.driveFileId } : it
                      ),
                    }));
                  }
                } catch {
                  // Keep local IndexedDB copy safely
                }
              }
            })();
          }
        }
      } finally {
        setUploading(null);
      }
    },
    [activeGalleryId, data.folders, onMajorChange, onNotify, onUpdateData, personFilter]
  );

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const draggedItemId = e.dataTransfer.getData('application/x-gallery-item');
    if (draggedItemId) return;

    const dtItems = e.dataTransfer.items;
    if (dtItems && dtItems.length > 0) {
      const entries: DroppedFileEntry[] = [];
      let usedEntryApi = false;
      for (let i = 0; i < dtItems.length; i++) {
        const it = dtItems[i] as DataTransferItem & { webkitGetAsEntry?: () => FsEntry | null };
        const fsEntry = it.webkitGetAsEntry?.();
        if (fsEntry) {
          usedEntryApi = true;
          const found = await collectEntriesRecursive(fsEntry);
          entries.push(...found);
        }
      }
      if (usedEntryApi && entries.length > 0) {
        await ingestEntries(entries, currentFolderId);
        return;
      }
    }

    if (e.dataTransfer.files?.length) {
      const files = Array.from(e.dataTransfer.files).map((f) => ({
        file: f,
        relativePath: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
      }));
      await ingestEntries(files, currentFolderId);
    }
  };

  const handleCreateFolder = (e: FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    const folder: GalleryFolder = {
      id: generateId('gf'),
      galleryId: activeGalleryId,
      name: clean,
      parentId: currentFolderId,
      createdAt: new Date().toISOString(),
    };
    onUpdateData((prev) => ({ ...prev, folders: [...prev.folders, folder] }));
    onMajorChange?.();
    setNewFolderName('');
    setNewFolderOpen(false);
  };

  const handleDeleteFolder = async (folder: GalleryFolder) => {
    const desc = getFolderDescendantIds(data.folders, folder.id);
    desc.add(folder.id);
    const victimItems = data.items.filter((i) => i.folderId && desc.has(i.folderId));
    for (const v of victimItems) {
      await deleteBlob(v.blobId);
    }
    onUpdateData((prev) => ({
      ...prev,
      folders: prev.folders.filter((f) => !desc.has(f.id)),
      items: prev.items.filter((i) => !i.folderId || !desc.has(i.folderId)),
    }));
    if (currentFolderId && desc.has(currentFolderId)) setCurrentFolderId(folder.parentId);
    onMajorChange?.();
    onNotify(`Pasta "${folder.name}" removida.`);
  };

  const handleDeleteItem = async (item: GalleryMediaItem) => {
    await deleteBlob(item.blobId);
    if (lightboxId === item.id) setLightboxId(null);
    onUpdateData((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== item.id),
    }));
    onNotify(`"${item.name}" removido.`);
  };

  const handleMoveItemToFolder = (itemId: string, targetFolderId: string | null) => {
    onUpdateData((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === itemId ? { ...i, folderId: targetFolderId } : i)),
    }));
  };

  const handleMoveFolder = (folderId: string, targetParentId: string | null) => {
    if (!canMoveFolder(data.folders, folderId, targetParentId)) return;
    onUpdateData((prev) => ({
      ...prev,
      folders: prev.folders.map((f) =>
        f.id === folderId ? { ...f, parentId: targetParentId } : f
      ),
    }));
  };

  // Timeline grouping
  const timelineGroups = useMemo(() => {
    const map = new Map<string, GalleryMediaItem[]>();
    for (const item of visibleItems) {
      const iso = item.takenAt || item.addedAt;
      const dt = new Date(iso);
      const label = Number.isFinite(dt.getTime())
        ? new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(dt)
        : 'Sem data';
      const arr = map.get(label);
      if (arr) arr.push(item);
      else map.set(label, [item]);
    }
    return Array.from(map.entries());
  }, [visibleItems]);

  const lightboxIndex = useMemo(
    () => (lightboxId ? visibleItems.findIndex((i) => i.id === lightboxId) : -1),
    [lightboxId, visibleItems]
  );

  return (
    <div
      className="h-full flex flex-col overflow-hidden bg-transparent relative"
      onDragOver={(e) => {
        if (tab !== 'midia') return;
        e.preventDefault();
        if (!dragActive && !e.dataTransfer.types.includes('application/x-gallery-item')) {
          setDragActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={(e) => {
        if (tab === 'midia') void handleDrop(e);
      }}
    >
      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            const list = Array.from(e.target.files).map((f) => ({
              file: f,
              relativePath: f.name,
            }));
            void ingestEntries(list, currentFolderId);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            const list = Array.from(e.target.files).map((f) => ({
              file: f,
              relativePath:
                (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
            }));
            void ingestEntries(list, currentFolderId);
          }
          e.target.value = '';
        }}
      />

      {/* Mobile Collapsed Single Top Bar: Galerias + Folder Breadcrumb */}
      <div
        data-testid="mobile-gallery-header"
        className="md:hidden h-11 px-2.5 border-b border-[var(--cg-border)] bg-[var(--cg-surface)]/80 flex items-center gap-1.5 shrink-0"
      >
        {creatingGallery ? (
          <input
            type="text"
            autoFocus
            value={newGalleryName}
            onChange={(e) => setNewGalleryName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                cancelCreateGalleryRef.current = false;
                handleCreateGallery();
              }
              if (e.key === 'Escape') {
                cancelCreateGalleryRef.current = true;
                setCreatingGallery(false);
                setNewGalleryName('');
              }
            }}
            onBlur={handleCreateGallery}
            placeholder="Nome da galeria..."
            className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-accent)] text-[var(--cg-ink)] focus:outline-none"
          />
        ) : (
          <>
            <label className="relative inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/35 text-[11px] font-medium max-w-[148px] shrink-0 cursor-pointer">
              <span className="truncate">
                {activeGalleryId === null
                  ? `Galerias (${data.items.length})`
                  : `${galleries.find((g) => g.id === activeGalleryId)?.name || 'Galeria'} (${data.items.filter((i) => i.galleryId === activeGalleryId).length})`}
              </span>
              <ChevronDown className="w-3 h-3 shrink-0 opacity-80" />
              <select
                value={activeGalleryId ?? '__all__'}
                onChange={(e) =>
                  setActiveGalleryId(e.target.value === '__all__' ? null : e.target.value)
                }
                aria-label="Selecionar galeria"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                <option value="__all__">Todas as galerias ({data.items.length})</option>
                {galleries.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({data.items.filter((i) => i.galleryId === g.id).length})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setCreatingGallery(true)}
              aria-label="Nova galeria"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06] shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            {activeGalleryId !== null && (
              <button
                type="button"
                onClick={() => handleDeleteGallery(activeGalleryId)}
                aria-label="Remover galeria atual"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-rose-400 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {tab === 'midia' && (
              <>
                <span className="w-px h-4 bg-[var(--cg-border)] shrink-0" />
                <div className="flex-1 min-w-0 flex items-center gap-0.5 text-[11px] overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setCurrentFolderId(null)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      const iid = e.dataTransfer.getData('application/x-gallery-item');
                      const fid = e.dataTransfer.getData('application/x-gallery-folder');
                      if (iid) handleMoveItemToFolder(iid, null);
                      if (fid) handleMoveFolder(fid, null);
                    }}
                    className={`px-1.5 py-0.5 rounded whitespace-nowrap ${
                      currentFolderId === null
                        ? 'text-[var(--cg-ink)] font-medium'
                        : 'text-[var(--cg-ink-muted)]'
                    }`}
                  >
                    Raiz
                  </button>
                  {breadcrumb.map((f) => (
                    <div key={f.id} className="inline-flex items-center gap-0.5 shrink-0">
                      <ChevronRight className="w-3 h-3 text-[var(--cg-ink-muted)]" />
                      <button
                        type="button"
                        onClick={() => setCurrentFolderId(f.id)}
                        className={`px-1.5 py-0.5 rounded whitespace-nowrap ${
                          f.id === currentFolderId
                            ? 'text-[var(--cg-ink)] font-medium'
                            : 'text-[var(--cg-ink-muted)]'
                        }`}
                      >
                        {f.name}
                      </button>
                    </div>
                  ))}
                </div>
                <span className="font-mono text-[10px] tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                  {visibleItems.length}
                </span>
              </>
            )}
          </>
        )}
      </div>

      {/* Desktop Museu: Galerias Strip */}
      <div className="hidden md:flex px-4 py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)]/60 items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        <button
          type="button"
          onClick={() => setActiveGalleryId(null)}
          className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
            activeGalleryId === null
              ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/35'
              : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04] border border-transparent'
          }`}
        >
          Todas as galerias ({data.items.length})
        </button>
        {galleries.map((g) => {
          const count = data.items.filter((i) => i.galleryId === g.id).length;
          const active = activeGalleryId === g.id;
          return (
            <div key={g.id} className="inline-flex items-center group">
              <button
                type="button"
                onClick={() => setActiveGalleryId(g.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/35'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                {g.name} <span className="font-mono text-[10px] opacity-65">({count})</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteGallery(g.id)}
                title="Remover galeria"
                aria-label={`Remover galeria ${g.name}`}
                className="opacity-100 md:opacity-0 md:group-hover:opacity-100 p-0.5 text-[var(--cg-ink-muted)] hover:text-rose-400"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
        {creatingGallery ? (
          <input
            type="text"
            autoFocus
            value={newGalleryName}
            onChange={(e) => setNewGalleryName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                cancelCreateGalleryRef.current = false;
                handleCreateGallery();
              }
              if (e.key === 'Escape') {
                cancelCreateGalleryRef.current = true;
                setCreatingGallery(false);
                setNewGalleryName('');
              }
            }}
            onBlur={handleCreateGallery}
            placeholder="Nome da galeria..."
            className="px-2 py-1 text-xs rounded-md bg-[var(--cg-bg)] border border-[var(--cg-accent)] text-[var(--cg-ink)] focus:outline-none w-36"
          />
        ) : (
          <button
            type="button"
            onClick={() => setCreatingGallery(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04] whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>Nova galeria</span>
          </button>
        )}
      </div>

      {/* Desktop Top Navigation & Controls (Standardized across Mídia, Pessoas) */}
      <div className="hidden md:flex min-h-[54px] px-4 py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex-wrap items-center gap-2.5 shrink-0">
        {/* Sub-mode switcher: Mídia, Pessoas */}
        <div className="flex items-center bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] rounded-lg p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('midia')}
            className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              tab === 'midia'
                ? 'bg-[var(--cg-accent)] text-white shadow-xs'
                : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Mídia</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('pessoas')}
            className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              tab === 'pessoas'
                ? 'bg-[var(--cg-accent)] text-white shadow-xs'
                : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Pessoas</span>
          </button>
        </div>

        {tab === 'midia' && (
          <>
            <div className="relative flex-1 min-w-[160px] max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar fotos e vídeos..."
                className="w-full h-8 pl-8 pr-3 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
            </div>

            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as 'all' | 'image' | 'video')}
              aria-label="Tipo de mídia"
              className="h-8 px-2.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
            >
              <option value="all">Tudo</option>
              <option value="image">Fotos</option>
              <option value="video">Vídeos</option>
            </select>

            {data.people.length > 0 && (
              <select
                value={personFilter}
                onChange={(e) => setPersonFilter(e.target.value)}
                aria-label="Filtrar por pessoa"
                className="h-8 px-2.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] max-w-[140px]"
              >
                <option value="all">Todas pessoas</option>
                {data.people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <div className="ml-auto flex items-center gap-1.5">
              <span className="hidden xl:inline text-xs font-mono text-[var(--cg-ink-muted)] tabular-nums mr-1">
                {visibleItems.length} {visibleItems.length === 1 ? 'item' : 'itens'}
              </span>
              <AccessibleTooltip
                content={`Alternar visualização (atual: ${viewMode === 'grid' ? 'Grade' : viewMode === 'timeline' ? 'Linha do tempo' : 'Lista'})`}
                side="bottom"
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdateData((prev) => ({
                      ...prev,
                      viewMode:
                        viewMode === 'grid'
                          ? 'timeline'
                          : viewMode === 'timeline'
                            ? 'list'
                            : 'grid',
                    }))
                  }
                  aria-label="Alternar modo de visualização"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] cursor-pointer"
                >
                  {viewMode === 'timeline' ? (
                    <Calendar className="w-3.5 h-3.5" />
                  ) : viewMode === 'list' ? (
                    <List className="w-3.5 h-3.5" />
                  ) : (
                    <LayoutGrid className="w-3.5 h-3.5" />
                  )}
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Criar nova pasta" side="bottom">
                <button
                  type="button"
                  onClick={() => setNewFolderOpen(true)}
                  aria-label="Nova pasta"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Importar do Google Photos (fotos ou álbuns)" side="bottom">
                <button
                  type="button"
                  onClick={() => {
                    setMediaModalInitialTab('google_photos');
                    setMediaModalOpen(true);
                  }}
                  aria-label="Importar do Google Photos"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[#60A5FA] hover:border-[#2563EB] cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Importar por URL / Pinterest" side="bottom">
                <button
                  type="button"
                  onClick={() => {
                    setMediaModalInitialTab('pinterest');
                    setMediaModalOpen(true);
                  }}
                  aria-label="Importar por URL ou Pinterest"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Enviar pasta inteira (preserva subpastas)" side="bottom">
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  aria-label="Enviar pasta inteira"
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer"
                >
                  <Folder className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Pasta</span>
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Enviar fotos ou vídeos do dispositivo" side="bottom">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Enviar arquivos"
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white text-xs font-medium cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Enviar</span>
                </button>
              </AccessibleTooltip>
            </div>
          </>
        )}

        {tab === 'pessoas' && (
          <>
            <div className="relative flex-1 min-w-[160px] max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)]" />
              <input
                type="text"
                value={peopleQuery}
                onChange={(e) => setPeopleQuery(e.target.value)}
                placeholder="Buscar pessoas ou famílias..."
                className="w-full h-8 pl-8 pr-3 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
            </div>

            <div className="ml-auto flex items-center gap-2">
              <span className="text-xs font-mono text-[var(--cg-ink-muted)] tabular-nums shrink-0">
                {data.people.length} {data.people.length === 1 ? 'pessoa' : 'pessoas'}
              </span>
              <button
                type="button"
                onClick={() =>
                  setEditingPerson({
                    id: generateId('person'),
                    name: '',
                    epithet: '',
                    house: '',
                    birthYear: '',
                    deathYear: '',
                    status: 'vivo',
                    generation: 0,
                    x: 160 + (data.people.length % 5) * 210,
                    y: 120 + Math.floor(data.people.length / 5) * 160,
                    color: PERSON_COLORS[data.people.length % PERSON_COLORS.length],
                    notes: '',
                  })
                }
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white text-xs font-medium cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Nova pessoa</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Upload Progress Strip */}
      {uploading && (
        <div className="px-4 py-1.5 border-b border-[var(--cg-border)] bg-[var(--cg-accent-soft)] flex items-center gap-3 text-xs">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--cg-accent-text)]" />
          <span className="text-[var(--cg-ink)] font-mono tabular-nums">
            Importando {uploading.done}/{uploading.total}...
          </span>
          <div className="flex-1 h-1.5 rounded-full bg-black/30 overflow-hidden">
            <div
              className="h-full bg-[var(--cg-accent)] transition-all"
              style={{
                width: `${Math.round((uploading.done / Math.max(1, uploading.total)) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 1: MEDIA & NESTED FOLDERS */}
      {tab === 'midia' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Desktop Folder Breadcrumb (collapsed into mobile-gallery-header on < md) */}
          <div className="hidden md:flex px-4 py-2 border-b border-[var(--cg-border)]/70 items-center gap-1 text-xs overflow-x-auto shrink-0 bg-[var(--cg-surface)]/40">
            <button
              type="button"
              onClick={() => setCurrentFolderId(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const iid = e.dataTransfer.getData('application/x-gallery-item');
                const fid = e.dataTransfer.getData('application/x-gallery-folder');
                if (iid) handleMoveItemToFolder(iid, null);
                if (fid) handleMoveFolder(fid, null);
              }}
              className={`px-2 py-0.5 rounded hover:bg-[var(--cg-surface-soft)] ${
                currentFolderId === null
                  ? 'text-[var(--cg-ink)] font-medium'
                  : 'text-[var(--cg-ink-muted)]'
              }`}
            >
              Raiz
            </button>
            {breadcrumb.map((f) => (
              <div key={f.id} className="inline-flex items-center gap-1 shrink-0">
                <ChevronRight className="w-3 h-3 text-[var(--cg-ink-muted)]" />
                <button
                  type="button"
                  onClick={() => setCurrentFolderId(f.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const iid = e.dataTransfer.getData('application/x-gallery-item');
                    const fid = e.dataTransfer.getData('application/x-gallery-folder');
                    if (iid) handleMoveItemToFolder(iid, f.id);
                    if (fid) handleMoveFolder(fid, f.id);
                  }}
                  className={`px-2 py-0.5 rounded hover:bg-[var(--cg-surface-soft)] ${
                    f.id === currentFolderId
                      ? 'text-[var(--cg-ink)] font-medium'
                      : 'text-[var(--cg-ink-muted)]'
                  }`}
                >
                  {f.name}
                </button>
              </div>
            ))}

            <div className="ml-auto flex items-center gap-2 shrink-0 text-[11px] text-[var(--cg-ink-muted)]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSubfolders}
                  onChange={(e) => setIncludeSubfolders(e.target.checked)}
                  className="accent-[var(--cg-accent)]"
                />
                <span>Incluir subpastas</span>
              </label>
              <span className="font-mono tabular-nums">{visibleItems.length}</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
            {/* Inline new folder form */}
            {newFolderOpen && (
              <form
                onSubmit={handleCreateFolder}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-accent)]/50 max-w-md"
              >
                <FolderPlus className="w-4 h-4 text-[var(--cg-accent-text)]" />
                <input
                  autoFocus
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Nome da pasta..."
                  className="flex-1 bg-transparent text-xs text-[var(--cg-ink)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-[var(--cg-accent)] text-white text-xs"
                >
                  Criar
                </button>
                <button
                  type="button"
                  onClick={() => setNewFolderOpen(false)}
                  className="p-1 text-[var(--cg-ink-muted)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            )}

            {/* Subfolders grid — compact square grid on mobile, enlarged tabbed folder cards on sm+ */}
            {childFolders.length > 0 && (
              <div
                data-testid="gallery-folders-grid"
                className="grid grid-cols-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5"
              >
                {childFolders.map((folder) => {
                  const total = countFolderItems(folder.id);
                  const folderAccent = folder.color || '#EF4444';
                  const descIds = getFolderDescendantIds(data.folders, folder.id);
                  descIds.add(folder.id);
                  const previews = data.items
                    .filter((it) => it.folderId && descIds.has(it.folderId) && Boolean(it.thumbDataUrl))
                    .slice(0, 3);
                  const isDropTarget = dragOverFolderId === folder.id;

                  return (
                    <div
                      key={folder.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-gallery-folder', folder.id);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverFolderId !== folder.id) setDragOverFolderId(folder.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverFolderId === folder.id) setDragOverFolderId(null);
                      }}
                      onDrop={(e) => {
                        e.stopPropagation();
                        setDragOverFolderId(null);
                        const iid = e.dataTransfer.getData('application/x-gallery-item');
                        const fid = e.dataTransfer.getData('application/x-gallery-folder');
                        if (iid) handleMoveItemToFolder(iid, folder.id);
                        if (fid && fid !== folder.id) handleMoveFolder(fid, folder.id);
                      }}
                      onClick={() => setCurrentFolderId(folder.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setCurrentFolderId(folder.id);
                        }
                      }}
                      aria-label={`Abrir pasta ${folder.name} (${total} itens)`}
                      className={`group relative pt-2.5 sm:pt-4 cursor-pointer select-none transition-transform duration-200 hover:-translate-y-1 ${
                        isDropTarget ? 'scale-[1.03]' : ''
                      }`}
                    >
                      {/* Protruding Top Folder Tab */}
                      <div
                        className="absolute top-0 left-0 w-[46%] h-3 sm:h-5 rounded-t-lg sm:rounded-t-xl border-t border-l border-r transition-colors"
                        style={{
                          backgroundColor: `${folderAccent}33`,
                          borderColor: isDropTarget ? folderAccent : `${folderAccent}66`,
                        }}
                      />

                      {/* Back Folder Pocket + Peeking Thumbnails (square on mobile) */}
                      <div
                        className="relative aspect-square sm:aspect-auto flex flex-col rounded-b-xl rounded-tr-xl sm:rounded-b-2xl sm:rounded-tr-2xl border overflow-hidden shadow-md sm:shadow-lg transition-all"
                        style={{
                          backgroundColor: 'var(--cg-surface)',
                          borderColor: isDropTarget ? folderAccent : `${folderAccent}55`,
                          boxShadow: isDropTarget ? `0 0 0 2px ${folderAccent}66` : undefined,
                        }}
                      >
                        {/* Inner Thumbnail Pocket */}
                        <div
                          className="flex-1 min-h-0 sm:flex-none sm:h-40 px-1.5 pt-1.5 pb-1 sm:px-3 sm:pt-3 sm:pb-2 flex items-end justify-center gap-1 sm:gap-2 overflow-hidden relative"
                          style={{
                            background: `linear-gradient(180deg, ${folderAccent}22 0%, ${folderAccent}0a 100%)`,
                          }}
                        >
                          {previews.length > 0 ? (
                            <div className="w-full h-full flex items-end justify-center gap-1 sm:gap-1.5">
                              {previews.map((prevItem, idx) => (
                                <div
                                  key={prevItem.id}
                                  className="flex-1 h-[92%] rounded-t-md sm:rounded-t-xl overflow-hidden border border-white/15 bg-black/40 shadow-sm transition-transform duration-200 group-hover:-translate-y-1.5"
                                  style={{
                                    transform:
                                      previews.length === 3
                                        ? idx === 0
                                          ? 'rotate(-3deg)'
                                          : idx === 2
                                            ? 'rotate(3deg)'
                                            : 'translateY(-4px)'
                                        : undefined,
                                  }}
                                >
                                  <img
                                    src={prevItem.thumbDataUrl}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="w-full h-full flex items-center justify-center opacity-50">
                              <Folder
                                className="w-8 h-8 sm:w-14 sm:h-14"
                                style={{ color: folderAccent }}
                                strokeWidth={1.35}
                              />
                            </div>
                          )}

                          <AccessibleTooltip content="Excluir pasta" side="top">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteFolder(folder);
                              }}
                              aria-label={`Excluir pasta ${folder.name}`}
                              className="opacity-100 md:opacity-0 md:group-hover:opacity-100 absolute top-1.5 right-1.5 sm:top-2 sm:right-2 p-1 sm:p-1.5 rounded-lg bg-black/70 text-white/80 hover:text-rose-400 transition-opacity cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                            </button>
                          </AccessibleTooltip>
                        </div>

                        {/* Front Folder Flap */}
                        <div
                          className="px-2 py-1.5 sm:px-4 sm:py-3 border-t flex items-center justify-between gap-1 sm:gap-2 shrink-0"
                          style={{
                            borderColor: `${folderAccent}38`,
                            background: `linear-gradient(180deg, ${folderAccent}18 0%, transparent 100%)`,
                          }}
                        >
                          <span className="text-[11px] sm:text-sm font-semibold text-[var(--cg-ink)] truncate">
                            {folder.name}
                          </span>
                          <span className="text-[10px] sm:text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                            {total}
                            <span className="hidden sm:inline"> {total === 1 ? 'item' : 'itens'}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Empty state */}
            {data.items.length === 0 && childFolders.length === 0 ? (
              <div className="min-h-[340px] flex items-center justify-center">
                <div className="flex flex-col items-center gap-4 p-8 rounded-2xl border border-dashed border-[var(--cg-border)] bg-[var(--cg-surface)]/50 max-w-md text-center">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] flex items-center justify-center">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => folderInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--cg-accent)] text-white text-xs font-medium hover:bg-[var(--cg-accent-hover)] cursor-pointer"
                    >
                      <Folder className="w-4 h-4" />
                      <span>Enviar pasta inteira</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Arquivos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMediaModalInitialTab('google_photos');
                        setMediaModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#2563EB]/40 bg-[#2563EB]/12 text-xs text-[#93C5FD] hover:border-[#2563EB] cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Google Photos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMediaModalInitialTab('pinterest');
                        setMediaModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer"
                    >
                      <Link2 className="w-4 h-4" />
                      <span>URL / Pinterest</span>
                    </button>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--cg-ink-muted)]">
                    Arraste pastas ou arquivos · Fotos, Vídeos & Álbuns
                  </span>
                </div>
              </div>
            ) : visibleItems.length === 0 && childFolders.length === 0 ? (
              <div className="py-16 text-center text-xs text-[var(--cg-ink-muted)]">—</div>
            ) : viewMode === 'timeline' ? (
              <div className="space-y-6">
                {timelineGroups.map(([monthLabel, list]) => (
                  <div key={monthLabel} className="space-y-2.5">
                    <h4 className="text-xs font-semibold capitalize text-[var(--cg-ink-muted)] sticky top-0 bg-[var(--cg-bg)]/90 py-1 z-10">
                      {monthLabel} ({list.length})
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                      {list.map((item) => (
                        <MediaTile
                          key={item.id}
                          item={item}
                          people={data.people}
                          onOpen={() => setLightboxId(item.id)}
                          onDelete={() => void handleDeleteItem(item)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : viewMode === 'list' ? (
              <div className="divide-y divide-[var(--cg-border)] border border-[var(--cg-border)] rounded-xl overflow-hidden bg-[var(--cg-surface)]">
                {visibleItems.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setLightboxId(item.id)}
                    className="flex items-center gap-3 px-3.5 py-2 hover:bg-[var(--cg-surface-soft)] cursor-pointer text-xs"
                  >
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-black/40 border border-[var(--cg-border)] shrink-0 flex items-center justify-center">
                      {item.thumbDataUrl ? (
                        <img src={item.thumbDataUrl} alt="" className="w-full h-full object-cover" />
                      ) : item.kind === 'video' ? (
                        <Film className="w-4 h-4 text-[var(--cg-ink-muted)]" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-[var(--cg-ink-muted)]" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-[var(--cg-ink)] truncate">{item.name}</div>
                      <div className="text-[11px] font-mono text-[var(--cg-ink-muted)] truncate">
                        {item.kind === 'video' ? `Vídeo · ${formatDuration(item.duration)}` : 'Foto'} ·{' '}
                        {formatBytesPt(item.size)}
                        {item.personIds.length > 0 ? ` · ${item.personIds.length} pessoa(s)` : ''}
                      </div>
                    </div>
                    <AccessibleTooltip content="Excluir item" side="left">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteItem(item);
                        }}
                        aria-label={`Excluir ${item.name}`}
                        className="p-1.5 text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5">
                {visibleItems.map((item) => (
                  <MediaTile
                    key={item.id}
                    item={item}
                    people={data.people}
                    onOpen={() => setLightboxId(item.id)}
                    onDelete={() => void handleDeleteItem(item)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PEOPLE DIRECTORY — Revamped Editorial Portrait Cards */}
      {tab === 'pessoas' && (
        <div className="flex-1 overflow-y-auto p-5 sm:p-7">
          {data.people.length === 0 ? (
            <div className="h-full min-h-[340px] flex flex-col items-center justify-center gap-4 text-center">
              <div className="w-16 h-16 rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] flex items-center justify-center text-[var(--cg-ink-muted)]">
                <Users className="w-7 h-7" />
              </div>
              <div className="space-y-1 max-w-xs">
                <div className="text-sm font-semibold text-[var(--cg-ink)]">
                  Nenhuma pessoa cadastrada
                </div>
                <p className="text-xs text-[var(--cg-ink-muted)]">
                  Adicione pessoas para organizar retratos e vincular mídias na Galeria.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingPerson({
                    id: generateId('person'),
                    name: '',
                    epithet: '',
                    house: '',
                    birthYear: '',
                    deathYear: '',
                    status: 'vivo',
                    generation: 0,
                    x: 200,
                    y: 140,
                    color: PERSON_COLORS[0],
                    notes: '',
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--cg-accent)] text-white text-xs font-medium cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Cadastrar primeira pessoa</span>
              </button>
            </div>
          ) : (
            <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {data.people
                .filter((p) => {
                  const q = peopleQuery.trim().toLowerCase();
                  if (!q) return true;
                  return `${p.name} ${p.epithet} ${p.house} ${p.notes}`.toLowerCase().includes(q);
                })
                .map((person) => {
                  const photoCount = data.items.filter((i) => i.personIds.includes(person.id)).length;
                  const relCount = data.relations.filter(
                    (r) => r.fromId === person.id || r.toId === person.id
                  ).length;
                  const accent = person.color || '#38bdf8';

                  return (
                    <article
                      key={person.id}
                      className="group rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)]/60 overflow-hidden transition-all shadow-sm hover:shadow-lg flex flex-col"
                    >
                      {/* Editorial Color Banner */}
                      <div
                        className="h-16 relative overflow-hidden"
                        style={{
                          background: `linear-gradient(135deg, ${accent}55 0%, ${accent}15 65%, transparent 100%)`,
                        }}
                      >
                        {person.house && (
                          <span className="absolute top-2.5 left-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink)]/80 bg-black/25 px-2 py-0.5 rounded-md backdrop-blur-xs">
                            {person.house}
                          </span>
                        )}
                        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                          <AccessibleTooltip content="Editar dados da pessoa" side="top">
                            <button
                              type="button"
                              onClick={() => setEditingPerson(person)}
                              aria-label={`Editar ${person.name}`}
                              className="p-1.5 rounded-lg bg-black/40 text-white/90 hover:bg-black/65 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </AccessibleTooltip>
                          <AccessibleTooltip content="Remover pessoa" side="top">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateData((prev) => ({
                                  ...prev,
                                  people: prev.people.filter((p) => p.id !== person.id),
                                  relations: prev.relations.filter(
                                    (r) => r.fromId !== person.id && r.toId !== person.id
                                  ),
                                  items: prev.items.map((it) => ({
                                    ...it,
                                    personIds: it.personIds.filter((id) => id !== person.id),
                                  })),
                                }))
                              }
                              aria-label={`Remover ${person.name}`}
                              className="p-1.5 rounded-lg bg-black/40 text-white/80 hover:text-rose-400 hover:bg-black/65 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </div>

                      {/* Overlapping Portrait & Identity */}
                      <div className="px-4 pb-4 -mt-9 flex-1 flex flex-col">
                        <div className="flex items-end gap-3 mb-3">
                          <div
                            className="w-18 h-18 rounded-2xl overflow-hidden border-[3px] shadow-md flex items-center justify-center text-xl font-bold text-white shrink-0 bg-[var(--cg-surface)]"
                            style={{
                              borderColor: accent,
                              backgroundColor: `${accent}2b`,
                            }}
                          >
                            {person.portraitUrl ? (
                              <img
                                src={person.portraitUrl}
                                alt={person.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              (person.name || '?').slice(0, 1).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 pb-0.5">
                            <h3 className="text-sm font-bold text-[var(--cg-ink)] truncate leading-tight">
                              {person.name || 'Sem nome'}
                            </h3>
                            {person.epithet && (
                              <p className="text-[11px] text-[var(--cg-ink-muted)] truncate mt-0.5">
                                {person.epithet}
                              </p>
                            )}
                          </div>
                        </div>

                        {person.notes && (
                          <p className="text-[11px] text-[var(--cg-ink-muted)] line-clamp-2 mb-3 leading-relaxed">
                            {person.notes}
                          </p>
                        )}

                        <div className="mt-auto pt-2.5 border-t border-[var(--cg-border)]/70 flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-2.5 text-[var(--cg-ink-muted)] font-mono tabular-nums">
                            {person.birthYear && (
                              <span>
                                {person.birthYear}
                                {person.deathYear ? `–${person.deathYear}` : ''}
                              </span>
                            )}
                            <span>{relCount} vínculo(s)</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setPersonFilter(person.id);
                              setIncludeSubfolders(true);
                              setTab('midia');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--cg-accent-text)] hover:underline cursor-pointer"
                          >
                            <ImageIcon className="w-3 h-3" />
                            <span>{photoCount} mídia(s)</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Drag drop overlay */}
      {dragActive && (
        <div className="absolute inset-0 z-40 bg-[#0b0e14]/85 border-2 border-dashed border-[var(--cg-accent)] flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-8 h-8 text-[var(--cg-accent-text)]" />
          <span className="text-sm font-medium text-[var(--cg-ink)]">
            Solte fotos, vídeos ou pastas inteiras
          </span>
        </div>
      )}

      {/* Lightbox */}
      {lightboxIndex >= 0 && visibleItems[lightboxIndex] && (
        <GalleryLightbox
          item={visibleItems[lightboxIndex]}
          people={data.people}
          folders={scopedFolders}
          hasPrev={lightboxIndex > 0}
          hasNext={lightboxIndex < visibleItems.length - 1}
          onPrev={() => setLightboxId(visibleItems[lightboxIndex - 1].id)}
          onNext={() => setLightboxId(visibleItems[lightboxIndex + 1].id)}
          onClose={() => setLightboxId(null)}
          onEditInVisual={
            onEditInVisual
              ? () => {
                  const current = visibleItems[lightboxIndex];
                  setLightboxId(null);
                  onEditInVisual(current);
                }
              : undefined
          }
          onOpenIn3D={
            onOpenIn3D && canRestore3DFromGalleryItem(visibleItems[lightboxIndex])
              ? () => {
                  const current = visibleItems[lightboxIndex];
                  setLightboxId(null);
                  onOpenIn3D(current);
                }
              : undefined
          }
          onUpdateItem={(fn) =>
            onUpdateData((prev) => ({
              ...prev,
              items: prev.items.map((x) =>
                x.id === visibleItems[lightboxIndex].id ? fn(x) : x
              ),
            }))
          }
          onDelete={() => void handleDeleteItem(visibleItems[lightboxIndex])}
        />
      )}

      {/* Person editor modal */}
      {editingPerson && (
        <PersonEditModal
          person={editingPerson}
          onClose={() => setEditingPerson(null)}
          onSave={(saved) => {
            onUpdateData((prev) => {
              const exists = prev.people.some((p) => p.id === saved.id);
              return {
                ...prev,
                people: exists
                  ? prev.people.map((p) => (p.id === saved.id ? saved : p))
                  : [...prev.people, saved],
              };
            });
            onMajorChange?.();
            setEditingPerson(null);
          }}
        />
      )}

      {/* Pinterest / Google Photos / Upload import modal */}
      <MediaImportModal
        open={mediaModalOpen}
        onClose={() => setMediaModalOpen(false)}
        multiple
        includeVideos
        initialTab={mediaModalInitialTab}
        title="Importar para Galeria"
        onImport={async (imported) => {
          let targetFolderId = currentFolderId;
          let createdFolder: GalleryFolder | null = null;
          const albumName = imported.find((imp) => imp.albumName)?.albumName?.trim();
          if (albumName) {
            const existing = data.folders.find(
              (f) =>
                f.parentId === currentFolderId &&
                f.name.toLowerCase() === albumName.toLowerCase()
            );
            if (existing) {
              targetFolderId = existing.id;
            } else {
              createdFolder = {
                id: generateId('gf'),
                galleryId: activeGalleryId,
                name: albumName,
                parentId: currentFolderId,
                color: imported.some((imp) => imp.source === 'pinterest') ? '#E60023' : '#3B82F6',
                createdAt: new Date().toISOString(),
              };
              targetFolderId = createdFolder.id;
            }
          }

          const created: GalleryMediaItem[] = [];
          for (const imp of imported) {
            const itemId = generateId('gm');
            const blobId = `gal_${itemId}`;
            const kind: 'image' | 'video' = imp.mimeType.startsWith('video/') ? 'video' : 'image';
            let size = 0;
            let thumbDataUrl: string | undefined = kind === 'image' ? imp.dataUrl : undefined;
            if (imp.blob) {
              size = imp.blob.size;
              await saveBlob(blobId, imp.blob, { name: imp.name, type: imp.mimeType });
              if (kind === 'image') {
                const t = await generateImageThumb(imp.blob);
                if (t.dataUrl) thumbDataUrl = t.dataUrl;
              } else {
                const t = await generateVideoThumb(imp.blob);
                if (t.dataUrl) thumbDataUrl = t.dataUrl;
              }
            }
            created.push({
              id: itemId,
              galleryId: activeGalleryId,
              folderId: targetFolderId,
              name: imp.name,
              relativePath: albumName ? `${albumName}/${imp.name}` : imp.name,
              kind,
              mimeType: imp.mimeType,
              size,
              blobId,
              thumbDataUrl,
              tags:
                imp.source === 'pinterest'
                  ? ['pinterest']
                  : imp.source === 'google_photos'
                    ? ['google-photos']
                    : ['importado'],
              personIds: [],
              addedAt: new Date().toISOString(),
            });
          }
          if (created.length > 0) {
            onUpdateData((prev) => ({
              ...prev,
              folders: createdFolder ? [...prev.folders, createdFolder] : prev.folders,
              items: [...created, ...prev.items],
            }));
            onMajorChange?.();
            onNotify(
              createdFolder
                ? `${created.length} mídia(s) importada(s) no álbum "${createdFolder.name}".`
                : `${created.length} mídia(s) importada(s).`
            );
          }
        }}
      />

      {/* Mobile Compact Bottom Bar (Thumb-Friendly) */}
      <div
        data-testid="mobile-gallery-bottombar"
        className="md:hidden px-2.5 py-1.5 border-t border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center gap-1.5 shrink-0"
      >
        <MobileCompactToggleButton
          testId="mobile-gallery-tab-toggle"
          ariaLabel="Alternar aba da Galeria (toque alterna · segure lista)"
          title={tab === 'midia' ? 'Mídia' : 'Pessoas'}
          active
          activeStyle="soft"
          widthClass="w-9"
          heightClass="h-9"
          iconClassName="w-4 h-4"
          icon={tab === 'pessoas' ? Users : ImageIcon}
          onTap={() => setTab(tab === 'midia' ? 'pessoas' : 'midia')}
          options={[
            {
              id: 'midia',
              label: 'Mídia',
              icon: ImageIcon,
              active: tab === 'midia',
              onSelect: () => setTab('midia'),
            },
            {
              id: 'pessoas',
              label: 'Pessoas',
              icon: Users,
              active: tab === 'pessoas',
              onSelect: () => setTab('pessoas'),
            },
          ]}
        />

        {tab === 'midia' && (
          <>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar..."
                aria-label="Buscar fotos e vídeos"
                className="w-full h-9 pl-8 pr-2.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              />
            </div>

            <MobileCompactToggleButton
              testId="mobile-gallery-filter-toggle"
              ariaLabel="Visualização e filtros (toque alterna visualização · segure filtros)"
              title="Visualização e filtros"
              active={kindFilter !== 'all' || personFilter !== 'all'}
              activeStyle="outline"
              widthClass="w-9"
              heightClass="h-9"
              iconClassName="w-4 h-4"
              icon={viewMode === 'timeline' ? Calendar : viewMode === 'list' ? List : LayoutGrid}
              onTap={() =>
                onUpdateData((prev) => ({
                  ...prev,
                  viewMode:
                    viewMode === 'grid'
                      ? 'timeline'
                      : viewMode === 'timeline'
                        ? 'list'
                        : 'grid',
                }))
              }
              options={[
                {
                  id: 'view-grid',
                  label: 'Grade',
                  icon: LayoutGrid,
                  active: viewMode === 'grid',
                  onSelect: () => onUpdateData((prev) => ({ ...prev, viewMode: 'grid' })),
                },
                {
                  id: 'view-timeline',
                  label: 'Linha do tempo',
                  icon: Calendar,
                  active: viewMode === 'timeline',
                  onSelect: () => onUpdateData((prev) => ({ ...prev, viewMode: 'timeline' })),
                },
                {
                  id: 'view-list',
                  label: 'Lista',
                  icon: List,
                  active: viewMode === 'list',
                  onSelect: () => onUpdateData((prev) => ({ ...prev, viewMode: 'list' })),
                },
                {
                  id: 'kind-all',
                  label: 'Tudo',
                  icon: SlidersHorizontal,
                  active: kindFilter === 'all',
                  onSelect: () => setKindFilter('all'),
                },
                {
                  id: 'kind-image',
                  label: 'Fotos',
                  icon: ImageIcon,
                  active: kindFilter === 'image',
                  onSelect: () => setKindFilter('image'),
                },
                {
                  id: 'kind-video',
                  label: 'Vídeos',
                  icon: Film,
                  active: kindFilter === 'video',
                  onSelect: () => setKindFilter('video'),
                },
              ]}
            />

            <MobileCompactToggleButton
              testId="mobile-gallery-add-toggle"
              ariaLabel="Enviar ou importar mídia (toque envia · segure opções)"
              title="Enviar ou importar"
              active
              activeStyle="solid"
              widthClass="w-9"
              heightClass="h-9"
              iconClassName="w-4 h-4"
              icon={Upload}
              onTap={() => fileInputRef.current?.click()}
              options={[
                {
                  id: 'upload-files',
                  label: 'Enviar arquivos',
                  icon: Upload,
                  active: false,
                  onSelect: () => fileInputRef.current?.click(),
                },
                {
                  id: 'upload-folder',
                  label: 'Enviar pasta',
                  icon: Folder,
                  active: false,
                  onSelect: () => folderInputRef.current?.click(),
                },
                {
                  id: 'new-folder',
                  label: 'Nova pasta',
                  icon: FolderPlus,
                  active: false,
                  onSelect: () => setNewFolderOpen(true),
                },
                {
                  id: 'google-photos',
                  label: 'Google Photos',
                  icon: Camera,
                  active: false,
                  onSelect: () => {
                    setMediaModalInitialTab('google_photos');
                    setMediaModalOpen(true);
                  },
                },
                {
                  id: 'pinterest-url',
                  label: 'URL / Pinterest',
                  icon: Link2,
                  active: false,
                  onSelect: () => {
                    setMediaModalInitialTab('pinterest');
                    setMediaModalOpen(true);
                  },
                },
              ]}
            />
          </>
        )}

        {tab === 'pessoas' && (
          <>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)]" />
              <input
                type="text"
                value={peopleQuery}
                onChange={(e) => setPeopleQuery(e.target.value)}
                placeholder="Filtrar pessoas..."
                aria-label="Filtrar pessoas ou famílias"
                className="w-full h-9 pl-8 pr-2.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingPerson({
                  id: generateId('person'),
                  name: '',
                  epithet: '',
                  house: '',
                  birthYear: '',
                  deathYear: '',
                  status: 'vivo',
                  generation: 0,
                  x: 160 + (data.people.length % 5) * 210,
                  y: 120 + Math.floor(data.people.length / 5) * 160,
                  color: PERSON_COLORS[data.people.length % PERSON_COLORS.length],
                  notes: '',
                })
              }
              aria-label="Nova pessoa"
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-[var(--cg-accent)] text-white cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function MediaTile({
  item,
  people,
  onOpen,
  onDelete,
}: {
  item: GalleryMediaItem;
  people: GenealogyMember[];
  onOpen: () => void;
  onDelete: () => void;
}) {
  const taggedCount = item.personIds.filter((id) => people.some((p) => p.id === id)).length;
  return (
    <div
      draggable
      onDragStart={(e) => e.dataTransfer.setData('application/x-gallery-item', item.id)}
      onClick={onOpen}
      className="group relative aspect-square rounded-xl overflow-hidden border border-[var(--cg-border)] hover:border-[var(--cg-accent)] bg-[#11151d] cursor-pointer transition-all"
    >
      {item.thumbDataUrl ? (
        <img
          src={item.thumbDataUrl}
          alt={item.name}
          loading="lazy"
          style={item.rotation ? { transform: `rotate(${item.rotation}deg)` } : undefined}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[var(--cg-ink-muted)]">
          {item.kind === 'video' ? <Film className="w-7 h-7 opacity-50" /> : <ImageIcon className="w-7 h-7 opacity-50" />}
        </div>
      )}

      {item.kind === 'video' && (
        <div className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
          <Play className="w-2.5 h-2.5" fill="currentColor" />
          <span>{formatDuration(item.duration)}</span>
        </div>
      )}

      {taggedCount > 0 && (
        <div className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white/90">
          <Users className="w-2.5 h-2.5" />
          <span>{taggedCount}</span>
        </div>
      )}

      <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
        <AccessibleTooltip content="Excluir item" side="top">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            aria-label={`Excluir ${item.name}`}
            className="p-1 rounded-md bg-black/75 text-white/80 hover:text-[#fca5a5] cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </AccessibleTooltip>
      </div>
    </div>
  );
}

function GalleryLightbox({
  item,
  people,
  folders,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  onEditInVisual,
  onOpenIn3D,
  onUpdateItem,
  onDelete,
}: {
  item: GalleryMediaItem;
  people: GenealogyMember[];
  folders: GalleryFolder[];
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onEditInVisual?: () => void;
  onOpenIn3D?: () => void;
  onUpdateItem: (fn: (i: GalleryMediaItem) => GalleryMediaItem) => void;
  onDelete: () => void;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [infoOpen, setInfoOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [categoriesDraft, setCategoriesDraft] = useState(() => (item.categories || []).join(', '));
  const categoriesFocusedRef = useRef(false);
  const touchStartXRef = useRef<number | null>(null);
  const itemMetaRef = useRef({ name: item.name, thumbDataUrl: item.thumbDataUrl });
  itemMetaRef.current = { name: item.name, thumbDataUrl: item.thumbDataUrl };

  useEffect(() => {
    if (!categoriesFocusedRef.current) {
      setCategoriesDraft((item.categories || []).join(', '));
    }
  }, [item.id, item.categories]);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    setLoading(true);
    (async () => {
      let blob = await getBlob(item.blobId);
      if (!blob && item.driveFileId && hasDriveConnection()) {
        blob = await downloadVisualMediaFromDrive({
          driveFileId: item.driveFileId,
          blobId: item.blobId,
          fileName: itemMetaRef.current.name,
          mimeType: item.mimeType,
        });
      }
      if (active && blob) {
        url = URL.createObjectURL(blob);
        setObjectUrl(url);
      } else if (active) {
        setObjectUrl(itemMetaRef.current.thumbDataUrl || null);
      }
      if (active) setLoading(false);
    })().catch(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.blobId, item.driveFileId, item.mimeType]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev) onPrev();
      if (e.key === 'ArrowRight' && hasNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasNext, hasPrev, onClose, onNext, onPrev]);

  const handleDownload = async () => {
    let blob = await getBlob(item.blobId);
    if (!blob && item.driveFileId && hasDriveConnection()) {
      blob = await downloadVisualMediaFromDrive({
        driveFileId: item.driveFileId,
        blobId: item.blobId,
        fileName: item.name,
        mimeType: item.mimeType,
      });
    }
    if (blob) {
      if (item.kind === 'image' && item.mimeType !== 'image/svg+xml' && !/\.svg$/i.test(item.name)) {
        await downloadImageAsWebp(item.name, blob);
      } else {
        triggerBlobDownload(item.name, blob);
      }
    }
  };

  const isQuarterRotated = ((item.rotation || 0) % 180) !== 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex flex-col">
      <div className="h-12 px-2.5 sm:px-4 flex items-center justify-between gap-2 border-b border-white/10 text-white shrink-0">
        <span className="text-xs font-medium truncate min-w-0 flex-1">{item.name}</span>
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {onOpenIn3D && (
            <button
              type="button"
              onClick={onOpenIn3D}
              aria-label="Abrir em 3D"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white text-[11px] font-medium cursor-pointer"
            >
              <Box className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Abrir em 3D</span>
            </button>
          )}
          {onEditInVisual && item.kind === 'image' && (
            <button
              type="button"
              onClick={onEditInVisual}
              aria-label="Editar imagem"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Editar</span>
            </button>
          )}
          {item.kind === 'image' && (
            <AccessibleTooltip content="Girar 90° no sentido horário" side="bottom">
              <button
                type="button"
                onClick={() =>
                  onUpdateItem((x) => ({ ...x, rotation: ((x.rotation || 0) + 90) % 360 }))
                }
                aria-label="Girar 90 graus"
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </AccessibleTooltip>
          )}
          <AccessibleTooltip content="Baixar arquivo" side="bottom">
            <button
              type="button"
              onClick={() => void handleDownload()}
              aria-label="Baixar arquivo"
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Detalhes, categorias e pessoas" side="bottom">
            <button
              type="button"
              onClick={() => setInfoOpen((v) => !v)}
              aria-label="Alternar painel de detalhes"
              aria-pressed={infoOpen}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                infoOpen
                  ? 'bg-white/15 text-[var(--cg-accent-text)]'
                  : 'hover:bg-white/10'
              }`}
            >
              <Tag className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Excluir item" side="bottom">
            <button
              type="button"
              onClick={onDelete}
              aria-label="Excluir item"
              className="p-1.5 rounded-lg hover:bg-white/10 hover:text-[#fca5a5] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Fechar visualização (Esc)" side="bottom">
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div
          className="flex-1 min-w-0 min-h-0 relative flex items-center justify-center p-2 sm:p-4 overflow-hidden"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const startX = touchStartXRef.current;
            touchStartXRef.current = null;
            if (startX === null) return;
            const endX = e.changedTouches[0]?.clientX;
            if (typeof endX !== 'number') return;
            const dx = endX - startX;
            if (dx > 52 && hasPrev) onPrev();
            else if (dx < -52 && hasNext) onNext();
          }}
        >
          {hasPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="Foto anterior"
              className="absolute left-2 sm:left-3 z-10 p-2 sm:p-2.5 rounded-full bg-black/60 text-white hover:bg-black/85 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-white/70">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : !objectUrl ? (
            <span className="text-xs text-white/60">Mídia indisponível.</span>
          ) : item.kind === 'video' ? (
            <video
              src={objectUrl}
              controls
              autoPlay
              playsInline
              className="max-w-full max-h-full rounded-lg shadow-2xl"
            />
          ) : (
            <img
              src={objectUrl}
              alt={item.name}
              style={item.rotation ? { transform: `rotate(${item.rotation}deg)` } : undefined}
              className={`${
                isQuarterRotated
                  ? 'max-w-[min(100%,68vh)] max-h-[min(100%,88vw)] md:max-h-[min(100%,58vw)]'
                  : 'max-w-full max-h-full'
              } object-contain rounded-lg transition-transform select-none`}
            />
          )}
          {hasNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Próxima foto"
              className="absolute right-2 sm:right-3 z-10 p-2 sm:p-2.5 rounded-full bg-black/60 text-white hover:bg-black/85 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {infoOpen && (
          <aside className="fixed inset-x-0 bottom-0 max-h-[65vh] z-20 border-t border-white/15 rounded-t-2xl shadow-2xl md:static md:w-80 md:max-h-none md:border-t-0 md:border-l md:rounded-none md:shadow-none shrink-0 bg-[#11151d] p-4 overflow-y-auto space-y-3.5 text-xs text-[var(--cg-ink)]">
            <div className="md:hidden flex items-center justify-between pb-2 border-b border-white/10">
              <span className="text-xs font-semibold text-white">Detalhes</span>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                aria-label="Fechar detalhes"
                className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-[var(--cg-ink-muted)] block">Nome do arquivo</label>
              <input
                type="text"
                value={item.name}
                onChange={(e) => onUpdateItem((x) => ({ ...x, name: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-white/10 text-white"
              />
              <div className="text-[11px] font-mono text-[var(--cg-ink-muted)] pt-0.5">
                {formatBytesPt(item.size)}
                {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                {item.mimeType ? ` · ${item.mimeType}` : ''}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--cg-ink-muted)] block">Autoria</label>
              <input
                type="text"
                value={item.author || ''}
                onChange={(e) => onUpdateItem((x) => ({ ...x, author: e.target.value }))}
                placeholder="Nome do artista / referência..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--cg-ink-muted)] block">Categorias (separadas por vírgula)</label>
              <input
                type="text"
                value={categoriesDraft}
                onFocus={() => {
                  categoriesFocusedRef.current = true;
                }}
                onChange={(e) => setCategoriesDraft(e.target.value)}
                onBlur={() => {
                  categoriesFocusedRef.current = false;
                  const parsed = parseCategoriesInput(categoriesDraft);
                  setCategoriesDraft(parsed.join(', '));
                  onUpdateItem((x) => ({ ...x, categories: parsed }));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                placeholder="anatomia, paleta, cenário..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--cg-ink-muted)] block">Integração com módulo</label>
              <select
                value={item.linkedModule || ''}
                onChange={(e) =>
                  onUpdateItem((x) => ({
                    ...x,
                    linkedModule: (e.target.value || undefined) as ArtModuleId | undefined,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-white/10 text-white"
              >
                <option value="">Sem vínculo direto</option>
                {ART_MODULES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--cg-ink-muted)] block">Pasta</label>
              <select
                value={item.folderId || ''}
                onChange={(e) => onUpdateItem((x) => ({ ...x, folderId: e.target.value || null }))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-white/10 text-white"
              >
                <option value="">Raiz</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--cg-ink-muted)] block">Descrição</label>
              <textarea
                rows={3}
                value={item.description || ''}
                onChange={(e) => onUpdateItem((x) => ({ ...x, description: e.target.value }))}
                placeholder="Notas, observações ou referência..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-white/10 text-white resize-none"
              />
            </div>

            <div className="space-y-2">
              <div className="text-[11px] text-[var(--cg-ink-muted)]">
                Pessoas marcadas ({item.personIds.length})
              </div>
              {people.length === 0 ? (
                <div className="text-[11px] text-[var(--cg-ink-muted)] opacity-75">
                  Cadastre pessoas na aba Pessoas.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {people.map((p) => {
                    const active = item.personIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onUpdateItem((x) => ({
                            ...x,
                            personIds: active
                              ? x.personIds.filter((id) => id !== p.id)
                              : [...x.personIds, p.id],
                          }))
                        }
                        className={`px-2 py-1 rounded-lg border text-[11px] transition-colors ${
                          active
                            ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                            : 'border-white/10 bg-[#0b0e14] text-white/70 hover:text-white'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function PersonEditModal({
  person,
  onClose,
  onSave,
}: {
  person: GenealogyMember;
  onClose: () => void;
  onSave: (saved: GenealogyMember) => void;
}) {
  const [draft, setDraft] = useState<GenealogyMember>(person);
  const photoRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) return;
    onSave({ ...draft, name: draft.name.trim() });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] p-5 space-y-3.5 text-xs"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--cg-ink)]">Pessoa</h3>
          <button type="button" onClick={onClose} className="p-1 text-[var(--cg-ink-muted)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => photoRef.current?.click()}
            className="w-16 h-16 rounded-full overflow-hidden border-2 flex items-center justify-center shrink-0 text-white text-lg font-semibold"
            style={{ borderColor: draft.color, backgroundColor: `${draft.color}30` }}
            title="Enviar retrato"
          >
            {draft.portraitUrl ? (
              <img src={draft.portraitUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              (draft.name || '+').slice(0, 1).toUpperCase()
            )}
          </button>
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                const t = await generateImageThumb(f, 220);
                if (t.dataUrl) setDraft((d) => ({ ...d, portraitUrl: t.dataUrl }));
              }
              e.target.value = '';
            }}
          />
          <div className="flex-1 flex flex-wrap gap-1.5">
            {FOLDER_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, color: hex }))}
                className={`w-5 h-5 rounded-full border-2 ${
                  draft.color === hex ? 'border-white scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>

        <input
          autoFocus
          required
          type="text"
          value={draft.name}
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          placeholder="Nome completo"
          className="w-full px-3 py-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={draft.epithet}
            onChange={(e) => setDraft((d) => ({ ...d, epithet: e.target.value }))}
            placeholder="Apelido / parentesco"
            className="px-3 py-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
          />
          <input
            type="text"
            value={draft.house}
            onChange={(e) => setDraft((d) => ({ ...d, house: e.target.value }))}
            placeholder="Família / ramo"
            className="px-3 py-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            value={draft.birthYear}
            onChange={(e) => setDraft((d) => ({ ...d, birthYear: e.target.value }))}
            placeholder="Nascimento"
            className="px-2.5 py-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
          />
          <input
            type="text"
            value={draft.deathYear}
            onChange={(e) => setDraft((d) => ({ ...d, deathYear: e.target.value }))}
            placeholder="Falecimento"
            className="px-2.5 py-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
          />
          <select
            value={draft.status}
            onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value as LifeStatus }))}
            className="px-2 py-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
          >
            <option value="vivo">Vivo(a)</option>
            <option value="falecido">Falecido(a)</option>
            <option value="desconhecido">Outro</option>
          </select>
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="text-[var(--cg-ink-muted)]">Geração (0 = raiz)</label>
          <input
            type="number"
            min={-5}
            max={12}
            value={draft.generation}
            onChange={(e) => setDraft((d) => ({ ...d, generation: Number(e.target.value) || 0 }))}
            className="w-20 px-2.5 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] font-mono"
          />
        </div>
        <textarea
          rows={2}
          value={draft.notes}
          onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
          placeholder="Notas biográficas..."
          className="w-full px-3 py-2 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] resize-none"
        />

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--cg-border)]">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-[var(--cg-border)] text-[var(--cg-ink-muted)]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg bg-[var(--cg-accent)] text-white font-medium"
          >
            Salvar
          </button>
        </div>
      </form>
    </div>
  );
}

