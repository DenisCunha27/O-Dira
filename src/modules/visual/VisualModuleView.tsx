import { lazy, Suspense, useMemo, useState } from 'react';
import {
  Clock,
  Image as ImageIcon,
  PenTool,
  Trash2,
} from 'lucide-react';
import type {
  ArtModuleId,
  CharacterAvatar,
  GalleryMediaItem,
  GalleryWorkspaceData,
  MoodBoard,
  Scene3DData,
  StudioWorkspaceData,
  VaultNote,
  VisualPaintLayer,
  VisualPaintProject,
  VisualSubTool,
  VisualWorkspaceData,
} from '../../core/types/vault';
import { VISUAL_MODES } from '../../core/registry/moduleModesRegistry';
import { cloneScene3D, detectVisualFormatMode, pushVisualRecentFile } from '../../shared/utils/visualLogic';
import { createStudioProject } from '../../shared/utils/craftLogic';
import { parseSvgToVectorShapes } from './shared/svgVectorImporter';
import { generateId } from '../../shared/utils/vaultLogic';
import { deleteBlobsByIds, saveBlob } from '../../core/store/blobDb';
import { DynamicIcon } from '../../core/registry/IconRegistry';
import { useCustomization } from '../../core/contexts/CustomizationProvider';
import { ModuleFormatConverterButton } from '../../shared/components/ModuleFormatConverter';
import { AccessibleTooltip } from '../../shared/ui';
import { ModuleShell } from '../../shared/ui/ModuleShell';

const GalleryView = lazy(() =>
  import('./modes/galeria/GalleryView').then((m) => ({ default: m.GalleryView }))
);
const MoodBoardView = lazy(() =>
  import('./modes/moodboard/MoodBoardView').then((m) => ({ default: m.MoodBoardView }))
);
const VisualNewView = lazy(() =>
  import('./modes/novo/VisualNewView').then((m) => ({ default: m.VisualNewView }))
);
const CharacterStudioView = lazy(() =>
  import('./modes/novo/tabs/avatar/CharacterStudioView').then((m) => ({
    default: m.CharacterStudioView,
  }))
);
const Visual3DView = lazy(() =>
  import('./modes/3d/Visual3DView').then((m) => ({ default: m.Visual3DView }))
);
const VideoModeView = lazy(() =>
  import('./modes/video/VideoModeView').then((m) => ({ default: m.VideoModeView }))
);

interface VisualModuleViewProps {
  universeId: string;
  visualData: VisualWorkspaceData;
  galleryData: GalleryWorkspaceData;
  studioData: StudioWorkspaceData;
  avatars: CharacterAvatar[];
  characterNotes: VaultNote[];
  onUpdateVisual: (updater: (prev: VisualWorkspaceData) => VisualWorkspaceData) => void;
  onUpdateGallery: (updater: (prev: GalleryWorkspaceData) => GalleryWorkspaceData) => void;
  onUpdateStudio: (updater: (prev: StudioWorkspaceData) => StudioWorkspaceData) => void;
  onSaveAvatar: (avatar: CharacterAvatar, isNew: boolean) => void;
  onDeleteAvatar: (id: string) => void;
  onApplyToCharacterNote: (noteId: string, previewDataUrl: string, avatarId?: string) => void;
  onJumpToModule?: (mod: ArtModuleId) => void;
  onNotify: (msg: string) => void;
  onMajorChange?: () => void;
}

const TOOL_CARDS = VISUAL_MODES.filter(
  (m): m is typeof m & { id: Exclude<VisualSubTool, 'inicio' | 'edicao'> } => m.id !== 'inicio'
).map((m) => ({
  id: m.id,
  label: m.label,
  desc: m.desc || '',
  accent: m.accent || '#EF4444',
  icon: m.icon,
}));

async function blobToSmallThumb(blob: Blob): Promise<string | undefined> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const el = new Image();
      el.onload = () => res(el);
      el.onerror = rej;
      el.src = url;
    });
    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function VisualModuleView({
  universeId,
  visualData,
  galleryData,
  studioData,
  avatars,
  characterNotes,
  onUpdateVisual,
  onUpdateGallery,
  onUpdateStudio,
  onSaveAvatar,
  onDeleteAvatar,
  onApplyToCharacterNote,
  onJumpToModule,
  onNotify,
  onMajorChange,
}: VisualModuleViewProps) {
  const [pixelGalleryItem, setPixelGalleryItem] = useState<GalleryMediaItem | null>(null);
  const [vectorGalleryItem, setVectorGalleryItem] = useState<GalleryMediaItem | null>(null);
  const customization = useCustomization();
  const activeTool =
    visualData.activeTool === 'edicao' ? 'novo' : visualData.activeTool || 'inicio';

  const orderedToolCards = customization
    ? customization.orderItems('visual_home_cards', TOOL_CARDS, (c) => c.id)
    : TOOL_CARDS;

  const setActiveTool = (tool: VisualSubTool) => {
    onUpdateVisual((prev) => ({ ...prev, activeTool: tool }));
  };

  const activeScene = useMemo(
    () =>
      visualData.scenes3d.find((s) => s.id === visualData.activeScene3dId) ||
      visualData.scenes3d[0],
    [visualData.scenes3d, visualData.activeScene3dId]
  );

  const saveImageToGallery = async (payload: {
    name: string;
    blob: Blob;
    mimeType: string;
    width?: number;
    height?: number;
    categories?: string[];
    scene3dData?: Scene3DData;
  }) => {
    const itemId = generateId('gm');
    const blobId = `gal_${itemId}`;
    try {
      await saveBlob(blobId, payload.blob, { name: payload.name, type: payload.mimeType });
    } catch {
      onNotify('Não foi possível salvar a imagem (armazenamento cheio ou indisponível).');
      return;
    }
    const thumbDataUrl = await blobToSmallThumb(payload.blob);

    const newItem: GalleryMediaItem = {
      id: itemId,
      folderId: null,
      name: payload.name,
      relativePath: payload.name,
      kind: 'image',
      mimeType: payload.mimeType,
      size: payload.blob.size,
      blobId,
      thumbDataUrl,
      width: payload.width,
      height: payload.height,
      categories: payload.categories,
      linkedModule: 'visual',
      scene3dData: payload.scene3dData,
      tags: [],
      personIds: [],
      addedAt: new Date().toISOString(),
    };

    onUpdateGallery((prev) => ({
      ...prev,
      items: [newItem, ...prev.items],
    }));
    onUpdateVisual((prev) => ({
      ...prev,
      recentFiles: pushVisualRecentFile(prev.recentFiles, {
        tool: payload.scene3dData ? '3d' : 'galeria',
        targetId: itemId,
        title: payload.name,
        mimeType: payload.mimeType,
        thumbUrl: thumbDataUrl,
      }),
    }));
    onMajorChange?.();
    onNotify(`"${payload.name}" salvo na Galeria!`);
  };

  const handleOpenGalleryItemInEdit = (item: GalleryMediaItem) => {
    const mode = detectVisualFormatMode({ mimeType: item.mimeType, name: item.name });
    if (mode === 'vector') {
      setVectorGalleryItem(item);
      onUpdateVisual((prev) => ({
        ...prev,
        activeTool: 'novo',
        recentFiles: pushVisualRecentFile(prev.recentFiles, {
          tool: 'novo',
          targetId: item.id,
          title: item.name,
          mimeType: item.mimeType,
          thumbUrl: item.thumbDataUrl,
        }),
      }));
      return;
    }
    setPixelGalleryItem(item);
    onUpdateVisual((prev) => ({
      ...prev,
      activeTool: 'novo',
      recentFiles: pushVisualRecentFile(prev.recentFiles, {
        tool: 'novo',
        targetId: item.id,
        title: item.name,
        mimeType: item.mimeType,
        thumbUrl: item.thumbDataUrl,
      }),
    }));
  };

  const handleOpenGalleryItemIn3D = (item: GalleryMediaItem) => {
    if (!item.scene3dData) return;
    const restored = cloneScene3D(item.scene3dData);
    onUpdateVisual((prev) => {
      const exists = prev.scenes3d.some((s) => s.id === restored.id);
      return {
        ...prev,
        activeTool: '3d',
        activeScene3dId: restored.id,
        scenes3d: exists
          ? prev.scenes3d.map((s) => (s.id === restored.id ? restored : s))
          : [restored, ...prev.scenes3d],
        recentFiles: pushVisualRecentFile(prev.recentFiles, {
          tool: '3d',
          targetId: restored.id,
          title: restored.name || item.name,
          thumbUrl: item.thumbDataUrl,
        }),
      };
    });
    onNotify(`Cena 3D "${item.name}" restaurada no editor!`);
  };

  const handleSendCharacterToVideo = async (payload: { name: string; pngBlob: Blob }) => {
    const clipId = generateId('clip');
    const blobId = `char_vid_${clipId}`;
    try {
      await saveBlob(blobId, payload.pngBlob, {
        name: `${payload.name}.png`,
        type: 'image/png',
      });
    } catch {
      onNotify('Não foi possível enviar o personagem (erro ao gravar mídia).');
      return;
    }
    const thumbUrl = await blobToSmallThumb(payload.pngBlob);
    onUpdateStudio((prev) => {
      const targetProj =
        prev.projects.find((p) => p.id === prev.activeProjectId) ||
        prev.projects[0] ||
        createStudioProject(generateId('st'), 'Animação de Personagem');
      const newClip = {
        id: clipId,
        name: payload.name || 'Personagem',
        kind: 'image' as const,
        blobId,
        thumbUrl,
        duration: 4,
        trimStart: 0,
        trimEnd: 4,
        filter: 'none' as const,
        speed: 1,
        fit: 'contain' as const,
      };
      const exists = prev.projects.some((p) => p.id === targetProj.id);
      const nextProjects = exists
        ? prev.projects.map((p) =>
            p.id === targetProj.id
              ? { ...p, filmClips: [...p.filmClips, newClip], updatedAt: new Date().toISOString() }
              : p
          )
        : [{ ...targetProj, filmClips: [newClip] }, ...prev.projects];
      return {
        ...prev,
        activeProjectId: targetProj.id,
        projects: nextProjects,
      };
    });
    setActiveTool('video');
    onNotify(`"${payload.name}" enviado para o Estúdio de Vídeo/VFX!`);
  };

  return (
    <ModuleShell>
      {/* Sub-Tool Viewport */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <Suspense
          fallback={
            <div className="h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)]">
              Carregando ferramenta visual...
            </div>
          }
        >
        {activeTool === 'inicio' && (
          <div className="h-full overflow-y-auto px-4 py-4 sm:px-5 sm:py-6 md:px-8 md:py-8">
            <div className="max-w-6xl mx-auto space-y-5 sm:space-y-7 odira-view-enter">
              {/* Transparent Editorial Header */}
              <header className="odira-plain-header flex flex-wrap items-end justify-between gap-3 sm:gap-4 bg-transparent">
                <div className="space-y-0.5 sm:space-y-1">
                  <h1 className="font-editorial text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[var(--cg-ink)]">
                    Estúdio <span className="text-[#EF4444]">Visual</span>
                  </h1>
                  <p className="text-[11px] sm:text-sm text-[var(--cg-ink-muted)] font-mono tabular-nums">
                    {galleryData.items.length} imagens · {visualData.moodboards.length} moodboards · {visualData.scenes3d.length} cenas 3D · {studioData.projects.length} vídeos
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <ModuleFormatConverterButton domain="image" accentHex="#EF4444" onNotify={onNotify} />
                  <button
                    type="button"
                    onClick={() => setActiveTool('novo')}
                    aria-label="Criar novo desenho ou personagem"
                    className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-semibold bg-[#EF4444] text-white hover:brightness-110 active:scale-[0.98] transition-[transform,opacity] cursor-pointer shrink-0"
                  >
                    <PenTool className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span>Novo desenho</span>
                  </button>
                </div>
              </header>

              {/* 6 Visual Tools Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-4 items-stretch">
                {orderedToolCards.map((card) => {
                  const cMeta = customization?.getElementMeta(`visual_card:${card.id}`, {
                    label: card.label,
                    description: card.desc,
                  });
                  if (cMeta?.hidden) return null;
                  const Icon = card.icon;
                  const countLabel =
                    card.id === 'galeria'
                      ? `${galleryData.items.length}`
                      : card.id === 'moodboard'
                        ? `${visualData.moodboards.length}`
                        : card.id === 'novo'
                          ? `${visualData.paintProjects.length}`
                          : card.id === 'personagem'
                            ? `${avatars.length}`
                            : card.id === 'video'
                              ? `${studioData.projects.length}`
                              : card.id === '3d'
                                ? `${visualData.scenes3d.length}`
                                : null;

                  const countUnit =
                    card.id === 'galeria'
                      ? 'mídias'
                      : card.id === 'moodboard'
                        ? 'quadros'
                        : card.id === 'novo'
                          ? 'projetos'
                          : card.id === 'personagem'
                            ? 'personagens'
                            : card.id === 'video'
                              ? 'vídeos'
                              : 'cenas';

                  const galleryThumbs = galleryData.items
                    .filter((it) => Boolean(it.thumbDataUrl))
                    .slice(0, 3);

                  const cardTheme =
                    card.id === 'galeria'
                      ? {
                          glow: 'radial-gradient(circle at 22% 18%, rgba(239,68,68,0.22), transparent 58%), radial-gradient(circle at 86% 84%, rgba(245,158,11,0.16), transparent 55%)',
                          badge: 'Acervo',
                          accent: '#EF4444',
                        }
                      : card.id === 'moodboard'
                        ? {
                            glow: 'radial-gradient(circle at 80% 20%, rgba(244,63,94,0.22), transparent 56%), radial-gradient(circle at 18% 82%, rgba(251,146,60,0.16), transparent 55%)',
                            badge: 'Conexões',
                            accent: '#F43F5E',
                          }
                        : card.id === 'novo'
                          ? {
                              glow: 'radial-gradient(circle at 25% 80%, rgba(239,68,68,0.2), transparent 55%), radial-gradient(circle at 78% 18%, rgba(168,85,247,0.18), transparent 58%)',
                              badge: 'Ateliê',
                              accent: '#FB7185',
                            }
                          : card.id === 'personagem'
                            ? {
                                glow: 'radial-gradient(circle at 50% 22%, rgba(245,158,11,0.26), transparent 58%), radial-gradient(circle at 82% 84%, rgba(239,68,68,0.18), transparent 55%)',
                                badge: 'Personagens',
                                accent: '#F59E0B',
                              }
                            : card.id === 'video'
                              ? {
                                  glow: 'radial-gradient(circle at 22% 22%, rgba(244,114,182,0.24), transparent 58%), radial-gradient(circle at 82% 80%, rgba(239,68,68,0.18), transparent 55%)',
                                  badge: 'Timeline',
                                  accent: '#F472B6',
                                }
                              : {
                                  glow: 'radial-gradient(circle at 50% 22%, rgba(244,63,94,0.22), transparent 58%), radial-gradient(circle at 82% 85%, rgba(56,189,248,0.18), transparent 55%)',
                                  badge: 'Espacial',
                                  accent: '#F97316',
                                };

                  return (
                    <div
                      key={card.id}
                      className="h-full w-full flex"
                    >
                      <AccessibleTooltip
                        title={cMeta?.label || card.label}
                        content={card.desc}
                        side="top"
                      >
                        <button
                          type="button"
                          onClick={() => setActiveTool(card.id)}
                          aria-label={cMeta?.label || card.label}
                          data-custom-id={`visual_card:${card.id}`}
                          data-custom-label={card.label}
                          data-custom-icon="palette"
                          style={cMeta?.style}
                          className="odira-surface-card w-full h-full min-h-[76px] sm:min-h-[228px] text-left rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#EF4444]/65 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/20 overflow-hidden transition-all duration-200 group flex flex-col cursor-pointer"
                        >
                          {/* Bespoke Visual Preview Stage (hidden on mobile to keep shortcuts compact) */}
                          <div
                            className="hidden sm:flex relative h-36 w-full shrink-0 bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-3.5 items-center justify-center overflow-hidden"
                            style={{ backgroundImage: cardTheme.glow }}
                          >
                            <span
                              className="absolute top-2.5 left-3 text-[9px] font-semibold uppercase tracking-[0.14em] px-1.5 py-0.5 rounded bg-black/25 backdrop-blur-xs border border-white/10 text-white/80 z-10"
                            >
                              {cardTheme.badge}
                            </span>

                            {card.id === 'galeria' &&
                              (galleryThumbs.length > 0 ? (
                                <div className="relative w-full h-full flex items-end justify-center pt-3">
                                  {galleryThumbs.map((it, idx) => (
                                    <div
                                      key={it.id}
                                      className="w-20 h-24 rounded-xl overflow-hidden border-2 border-white/20 bg-[var(--cg-surface)] shadow-lg transition-transform duration-300 group-hover:-translate-y-1.5"
                                      style={{
                                        marginLeft: idx === 0 ? 0 : '-14px',
                                        zIndex: idx === 1 ? 3 : idx + 1,
                                        transform:
                                          idx === 0
                                            ? 'rotate(-7deg) translateY(4px)'
                                            : idx === 2
                                              ? 'rotate(7deg) translateY(4px)'
                                              : 'translateY(-2px)',
                                      }}
                                    >
                                      <img
                                        src={it.thumbDataUrl}
                                        alt={it.name}
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <svg viewBox="0 0 220 112" className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]" fill="none" aria-hidden="true">
                                  {/* Contact-sheet polaroid gallery */}
                                  <g transform="rotate(-7 54 60)">
                                    <rect x="20" y="24" width="60" height="72" rx="8" fill="#18181B" stroke="#EF4444" strokeOpacity="0.45" strokeWidth="1.2" />
                                    <rect x="26" y="30" width="48" height="44" rx="5" fill="#EF4444" fillOpacity="0.22" />
                                    <circle cx="40" cy="46" r="6" fill="#FBBF24" fillOpacity="0.85" />
                                    <path d="M26 68 L44 52 L57 63 L65 56 L74 68 Z" fill="#EF4444" fillOpacity="0.55" />
                                  </g>
                                  <g transform="rotate(6 164 60)">
                                    <rect x="136" y="24" width="60" height="72" rx="8" fill="#18181B" stroke="#F59E0B" strokeOpacity="0.45" strokeWidth="1.2" />
                                    <rect x="142" y="30" width="48" height="44" rx="5" fill="#F59E0B" fillOpacity="0.18" />
                                    <path d="M142 68 Q164 42 190 66 L190 74 L142 74 Z" fill="#FB7185" fillOpacity="0.5" />
                                  </g>
                                  <g>
                                    <rect x="74" y="14" width="72" height="84" rx="10" fill="#111318" stroke="#F87171" strokeOpacity="0.8" strokeWidth="1.4" />
                                    <rect x="81" y="21" width="58" height="54" rx="6" fill="url(#visGalGrad)" />
                                    <circle cx="122" cy="37" r="7" fill="#FEF08A" fillOpacity="0.9" />
                                    <path d="M81 71 L101 49 L116 62 L127 52 L139 71 Z" fill="#7F1D1D" fillOpacity="0.72" />
                                    <rect x="88" y="82" width="30" height="4" rx="2" fill="#F87171" fillOpacity="0.5" />
                                    <rect x="123" y="82" width="10" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.25" />
                                  </g>
                                  <defs>
                                    <linearGradient id="visGalGrad" x1="81" y1="21" x2="139" y2="75" gradientUnits="userSpaceOnUse">
                                      <stop stopColor="#EF4444" stopOpacity="0.5" />
                                      <stop offset="1" stopColor="#F59E0B" stopOpacity="0.22" />
                                    </linearGradient>
                                  </defs>
                                </svg>
                              ))}

                            {card.id === 'moodboard' && (
                              <svg viewBox="0 0 220 112" className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]" fill="none" aria-hidden="true">
                                {/* Subtle dot-grid canvas */}
                                <g fill="#FFFFFF" fillOpacity="0.14">
                                  <circle cx="24" cy="22" r="1" /><circle cx="48" cy="22" r="1" /><circle cx="72" cy="22" r="1" /><circle cx="96" cy="22" r="1" /><circle cx="120" cy="22" r="1" /><circle cx="144" cy="22" r="1" /><circle cx="168" cy="22" r="1" /><circle cx="192" cy="22" r="1" />
                                  <circle cx="24" cy="54" r="1" /><circle cx="48" cy="54" r="1" /><circle cx="72" cy="54" r="1" /><circle cx="96" cy="54" r="1" /><circle cx="120" cy="54" r="1" /><circle cx="144" cy="54" r="1" /><circle cx="168" cy="54" r="1" /><circle cx="192" cy="54" r="1" />
                                  <circle cx="24" cy="86" r="1" /><circle cx="48" cy="86" r="1" /><circle cx="72" cy="86" r="1" /><circle cx="96" cy="86" r="1" /><circle cx="120" cy="86" r="1" /><circle cx="144" cy="86" r="1" /><circle cx="168" cy="86" r="1" /><circle cx="192" cy="86" r="1" />
                                </g>
                                {/* Connector threads */}
                                <path d="M74 44 C94 44 96 66 116 66" stroke="#FB7185" strokeWidth="1.6" strokeDasharray="3 3" />
                                <path d="M164 62 C178 62 178 38 188 38" stroke="#FBBF24" strokeWidth="1.5" opacity="0.8" />
                                {/* Pinned visual swatch card */}
                                <g transform="rotate(-3 46 46)">
                                  <rect x="18" y="22" width="58" height="48" rx="8" fill="#18181B" stroke="#F43F5E" strokeOpacity="0.7" strokeWidth="1.3" />
                                  <rect x="24" y="28" width="46" height="24" rx="4" fill="#F43F5E" fillOpacity="0.32" />
                                  <circle cx="30" cy="60" r="4" fill="#F43F5E" />
                                  <circle cx="42" cy="60" r="4" fill="#FB923C" />
                                  <circle cx="54" cy="60" r="4" fill="#FDE047" />
                                  <circle cx="47" cy="22" r="3" fill="#FDA4AF" />
                                </g>
                                {/* Sticky note card */}
                                <g transform="rotate(3 140 66)">
                                  <rect x="112" y="42" width="58" height="48" rx="8" fill="#FEF08A" fillOpacity="0.18" stroke="#FBBF24" strokeOpacity="0.75" strokeWidth="1.3" />
                                  <line x1="121" y1="56" x2="158" y2="56" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.85" />
                                  <line x1="121" y1="65" x2="150" y2="65" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.55" />
                                  <line x1="121" y1="74" x2="142" y2="74" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.4" />
                                  <circle cx="141" cy="42" r="3" fill="#FBBF24" />
                                </g>
                                {/* Color orb node */}
                                <circle cx="192" cy="36" r="14" fill="#FB7185" fillOpacity="0.28" stroke="#FB7185" strokeWidth="1.4" />
                                <circle cx="192" cy="36" r="6" fill="#FDA4AF" />
                                {/* Bottom tag pill */}
                                <rect x="28" y="82" width="60" height="14" rx="5" fill="#18181B" stroke="#FFFFFF" strokeOpacity="0.16" />
                                <rect x="36" y="87" width="34" height="4" rx="2" fill="#FB7185" fillOpacity="0.65" />
                              </svg>
                            )}

                            {card.id === 'novo' && (
                              <svg viewBox="0 0 220 112" className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]" fill="none" aria-hidden="true">
                                {/* Atelier artboard */}
                                <rect x="26" y="16" width="168" height="82" rx="12" fill="#111318" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.2" />
                                {/* Bezier calligraphic brush stroke */}
                                <path d="M42 74 C68 24, 108 86, 148 34 C160 19, 174 28, 180 42" stroke="url(#visNovoStroke)" strokeWidth="4" strokeLinecap="round" />
                                {/* Tangent handle & anchor nodes */}
                                <line x1="50" y1="64" x2="92" y2="24" stroke="#F472B6" strokeWidth="1.1" strokeDasharray="3 2" opacity="0.7" />
                                <circle cx="50" cy="64" r="3" fill="#F472B6" />
                                <circle cx="92" cy="24" r="3" fill="#F472B6" />
                                <rect x="66" y="40" width="8" height="8" rx="2" fill="#FFFFFF" stroke="#EF4444" strokeWidth="1.5" />
                                <rect x="144" y="30" width="8" height="8" rx="2" fill="#FFFFFF" stroke="#A855F7" strokeWidth="1.5" />
                                {/* Stylus nib silhouette */}
                                <g transform="translate(154 50) rotate(-32)">
                                  <path d="M0 0 L18 -6 L24 0 L18 6 Z" fill="#FCA5A5" stroke="#EF4444" strokeWidth="1.2" />
                                  <circle cx="11" cy="0" r="2" fill="#111318" />
                                </g>
                                {/* Mini palette strip */}
                                <rect x="38" y="81" width="66" height="10" rx="5" fill="#1E2028" />
                                <circle cx="48" cy="86" r="3" fill="#EF4444" />
                                <circle cx="59" cy="86" r="3" fill="#F59E0B" />
                                <circle cx="70" cy="86" r="3" fill="#A855F7" />
                                <circle cx="81" cy="86" r="3" fill="#38BDF8" />
                                <circle cx="92" cy="86" r="3" fill="#F8FAFC" />
                                <defs>
                                  <linearGradient id="visNovoStroke" x1="42" y1="74" x2="180" y2="34" gradientUnits="userSpaceOnUse">
                                    <stop stopColor="#EF4444" />
                                    <stop offset="0.55" stopColor="#FB7185" />
                                    <stop offset="1" stopColor="#C084FC" />
                                  </linearGradient>
                                </defs>
                              </svg>
                            )}

                            {card.id === 'personagem' && (
                              <svg viewBox="0 0 220 112" className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]" fill="none" aria-hidden="true">
                                <circle cx="110" cy="36" r="16" fill="#F59E0B" fillOpacity="0.34" stroke="#FBBF24" strokeWidth="1.6" />
                                <path d="M84 96 C84 68 96 58 110 58 C124 58 136 68 136 96" fill="#EF4444" fillOpacity="0.22" stroke="#FBBF24" strokeWidth="1.6" strokeLinecap="round" />
                                <line x1="110" y1="52" x2="110" y2="88" stroke="#38BDF8" strokeWidth="1.4" strokeDasharray="3 2" />
                                <circle cx="110" cy="58" r="3" fill="#38BDF8" />
                                <circle cx="92" cy="74" r="2.6" fill="#FBBF24" />
                                <circle cx="128" cy="74" r="2.6" fill="#FBBF24" />
                              </svg>
                            )}

                            {card.id === '3d' && (
                              <svg viewBox="0 0 220 112" className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]" fill="none" aria-hidden="true">
                                {/* Perspective floor grid */}
                                <path d="M22 92 L198 92 M36 80 L184 80 M52 70 L168 70" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1" />
                                <path d="M110 66 L110 98 M84 68 L58 98 M136 68 L162 98 M64 70 L28 96 M156 70 L192 96" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="1" />
                                {/* Floating shaded isometric prism */}
                                <g className="transition-transform duration-300 group-hover:-translate-y-1">
                                  <polygon points="110,14 152,34 110,54 68,34" fill="#FB7185" fillOpacity="0.45" stroke="#FDA4AF" strokeWidth="1.4" />
                                  <polygon points="68,34 110,54 110,86 68,66" fill="#EF4444" fillOpacity="0.26" stroke="#F87171" strokeWidth="1.4" />
                                  <polygon points="152,34 110,54 110,86 152,66" fill="#38BDF8" fillOpacity="0.24" stroke="#7DD3FC" strokeWidth="1.4" />
                                  {/* Inner wireframe core */}
                                  <polygon points="110,28 130,38 110,48 90,38" fill="#FFFFFF" fillOpacity="0.18" />
                                  <line x1="110" y1="14" x2="110" y2="86" stroke="#FFFFFF" strokeOpacity="0.35" strokeDasharray="2 2" />
                                </g>
                                {/* Axis gizmo */}
                                <g transform="translate(178 30)">
                                  <line x1="0" y1="0" x2="14" y2="0" stroke="#EF4444" strokeWidth="1.8" strokeLinecap="round" />
                                  <line x1="0" y1="0" x2="0" y2="-14" stroke="#22C55E" strokeWidth="1.8" strokeLinecap="round" />
                                  <line x1="0" y1="0" x2="-9" y2="9" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" />
                                  <circle cx="0" cy="0" r="2.2" fill="#FFFFFF" />
                                </g>
                              </svg>
                            )}

                            {card.id === 'video' && (
                              <div className="w-full h-full flex flex-col justify-end gap-2 pt-4">
                                <div className="grid grid-cols-5 gap-1.5">
                                  {[0, 1, 2, 3, 4].map((idx) => (
                                    <div
                                      key={idx}
                                      className="h-12 rounded-lg border border-[#F472B6]/35 group-hover:border-[#F472B6]/70 transition-colors"
                                      style={{
                                        backgroundColor:
                                          idx % 2 === 0 ? 'rgba(244,114,182,0.24)' : 'rgba(239,68,68,0.14)',
                                      }}
                                    />
                                  ))}
                                </div>
                                <div className="relative h-2 rounded-full bg-[var(--cg-border)] overflow-hidden">
                                  <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#F472B6] to-[#EF4444]" />
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Card Footer */}
                          <div className="p-3 sm:p-4 flex-1 w-full flex items-center justify-between gap-2 sm:gap-2.5">
                            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                              <div
                                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/10 shadow-xs"
                                style={{ backgroundColor: `${cardTheme.accent}22`, color: cardTheme.accent }}
                              >
                                {cMeta?.override?.icon ? (
                                  <DynamicIcon name={cMeta.override.icon} className="w-4 h-4" />
                                ) : (
                                  <Icon className="w-4 h-4" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#EF4444] transition-colors truncate">
                                  {cMeta?.label || card.label}
                                </div>
                                {customization?.settings.chrome.showCardDescriptions && (
                                  <p className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] mt-0.5 line-clamp-1">
                                    {card.desc}
                                  </p>
                                )}
                              </div>
                            </div>
                            {countLabel !== null && (
                              <div className="text-right shrink-0">
                                <div className="text-xs sm:text-sm font-mono font-bold tabular-nums text-[var(--cg-ink)] leading-none">
                                  {countLabel}
                                </div>
                                <div className="hidden sm:block text-[9px] uppercase tracking-wider text-[var(--cg-ink-muted)] mt-0.5">
                                  {countUnit}
                                </div>
                              </div>
                            )}
                          </div>
                        </button>
                      </AccessibleTooltip>
                    </div>
                  );
                })}
              </div>

              {/* Recent Files Section */}
              <section className="space-y-3 pb-16 md:pb-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    <Clock className="w-3.5 h-3.5 text-[#EF4444]" />
                    <span>Abertos recentemente</span>
                  </div>
                  {visualData.recentFiles.length > 0 && (
                    <AccessibleTooltip content="Limpar histórico de recentes" side="left">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateVisual((prev) => ({
                            ...prev,
                            recentFiles: [],
                          }))
                        }
                        aria-label="Limpar lista de abertos recentemente"
                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-rose-400 hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </AccessibleTooltip>
                  )}
                </div>

                {visualData.recentFiles.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--cg-border)] bg-[var(--cg-surface)]/50 p-6 text-center text-xs text-[var(--cg-ink-muted)]">
                    Nenhum arquivo recente.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {visualData.recentFiles.map((rf) => (
                      <button
                        key={rf.id}
                        type="button"
                        onClick={() => {
                          if (rf.tool === 'edicao' || rf.tool === 'novo') {
                            const proj = visualData.paintProjects.find((p) => p.id === rf.targetId);
                            if (proj) {
                              onUpdateVisual((prev) => ({
                                ...prev,
                                activeTool: 'novo',
                                activePaintProjectId: proj.id,
                              }));
                              return;
                            }
                            const found = galleryData.items.find((i) => i.id === rf.targetId);
                            if (found) handleOpenGalleryItemInEdit(found);
                            else setActiveTool('novo');
                          } else if (rf.tool === 'moodboard') {
                            const board = visualData.moodboards.find((b) => b.id === rf.targetId);
                            onUpdateVisual((prev) => ({
                              ...prev,
                              activeTool: 'moodboard',
                              ...(board ? { activeMoodboardId: board.id } : {}),
                            }));
                          } else if (rf.tool === '3d') {
                            const scene = visualData.scenes3d.find((s) => s.id === rf.targetId);
                            if (scene) {
                              onUpdateVisual((prev) => ({
                                ...prev,
                                activeTool: '3d',
                                activeScene3dId: scene.id,
                              }));
                              return;
                            }
                            const found = galleryData.items.find((i) => i.id === rf.targetId);
                            if (found?.scene3dData) handleOpenGalleryItemIn3D(found);
                            else setActiveTool('3d');
                          } else if (rf.tool === 'personagem') {
                            setActiveTool('personagem');
                          } else {
                            setActiveTool(rf.tool);
                          }
                        }}
                        className="odira-surface-card group rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#EF4444]/60 overflow-hidden text-left transition-[transform,border-color] cursor-pointer"
                      >
                        <div className="aspect-video bg-[var(--cg-surface-soft)] flex items-center justify-center overflow-hidden">
                          {rf.thumbUrl ? (
                            <img
                              src={rf.thumbUrl}
                              alt={rf.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-[var(--cg-ink-muted)] opacity-40" />
                          )}
                        </div>
                        <div className="p-2.5">
                          <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                            {rf.title}
                          </div>
                          <div className="text-[10px] text-[var(--cg-ink-muted)] uppercase font-mono">
                            {rf.tool}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTool === 'galeria' && (
          <GalleryView
            data={galleryData}
            onUpdateData={onUpdateGallery}
            onNotify={onNotify}
            onEditInVisual={handleOpenGalleryItemInEdit}
            onOpenIn3D={handleOpenGalleryItemIn3D}
            onMajorChange={onMajorChange}
          />
        )}

        {activeTool === 'moodboard' && (
          <MoodBoardView
            boards={visualData.moodboards}
            activeBoardId={visualData.activeMoodboardId}
            galleryItems={galleryData.items}
            onSelectBoard={(id) =>
              onUpdateVisual((prev) => ({
                ...prev,
                activeMoodboardId: id,
                recentFiles: pushVisualRecentFile(prev.recentFiles, {
                  tool: 'moodboard',
                  targetId: id,
                  title: prev.moodboards.find((b) => b.id === id)?.name || 'MoodBoard',
                }),
              }))
            }
            onCreateBoard={(name, parentBoardId = null) => {
              const id = generateId('mb');
              const newBoard: MoodBoard = {
                id,
                name,
                parentBoardId,
                cards: [],
                connectors: [],
                strokes: [],
                updatedAt: new Date().toISOString(),
              };
              onUpdateVisual((prev) => ({
                ...prev,
                moodboards: [...prev.moodboards, newBoard],
              }));
              return id;
            }}
            onUpdateBoard={(boardId, updater) =>
              onUpdateVisual((prev) => ({
                ...prev,
                moodboards: prev.moodboards.map((b) => (b.id === boardId ? updater(b) : b)),
              }))
            }
            onDeleteBoard={(boardId) =>
              onUpdateVisual((prev) => {
                const rest = prev.moodboards.filter((b) => b.id !== boardId);
                return {
                  ...prev,
                  moodboards: rest,
                  activeMoodboardId:
                    prev.activeMoodboardId === boardId ? rest[0]?.id || '' : prev.activeMoodboardId,
                };
              })
            }
            onJumpToModule={onJumpToModule}
            onNotify={onNotify}
          />
        )}

        {activeTool === 'novo' && (
          <VisualNewView
            universeId={universeId}
            paintProjects={visualData.paintProjects}
            activePaintProjectId={visualData.activePaintProjectId}
            avatars={avatars}
            characterNotes={characterNotes}
            galleryItems={galleryData.items}
            initialVectorGalleryItem={vectorGalleryItem}
            onConsumedVectorGalleryItem={() => setVectorGalleryItem(null)}
            initialPixelGalleryItem={pixelGalleryItem}
            onConsumedPixelGalleryItem={() => setPixelGalleryItem(null)}
            onUpdatePaintProject={(id, updater) =>
              onUpdateVisual((prev) => ({
                ...prev,
                paintProjects: prev.paintProjects.map((p) => (p.id === id ? updater(p) : p)),
              }))
            }
            onCreatePaintProject={(mode, width, height, name) => {
              const id = generateId('vpx');
              const proj: VisualPaintProject = {
                id,
                name,
                mode,
                width,
                height,
                bgColor: '#FFFFFF',
                layers: [
                  {
                    id: generateId('lyr'),
                    name: 'Camada 1',
                    visible: true,
                    opacity: 1,
                    strokes: [],
                  },
                ],
                vectorShapes: [],
                updatedAt: new Date().toISOString(),
              };
              onUpdateVisual((prev) => ({
                ...prev,
                paintProjects: [proj, ...prev.paintProjects],
                activePaintProjectId: id,
                recentFiles: pushVisualRecentFile(prev.recentFiles, {
                  tool: 'novo',
                  targetId: id,
                  title: name,
                }),
              }));
              return id;
            }}
            onSelectPaintProject={(id) =>
              onUpdateVisual((prev) => ({ ...prev, activePaintProjectId: id }))
            }
            onDeletePaintProject={(id) => {
              const target = visualData.paintProjects.find((p) => p.id === id);
              if (!target || visualData.paintProjects.length <= 1) return;
              const usedByOthers = new Set<string>();
              for (const p of visualData.paintProjects) {
                if (p.id === id) continue;
                for (const l of p.layers) {
                  if (l.rasterBlobId) usedByOthers.add(l.rasterBlobId);
                }
              }
              const orphanBlobs = target.layers
                .map((l) => l.rasterBlobId)
                .filter((b): b is string => typeof b === 'string' && b.length > 0 && !usedByOthers.has(b));
              if (orphanBlobs.length > 0) {
                void deleteBlobsByIds(orphanBlobs);
              }
              onUpdateVisual((prev) => {
                if (prev.paintProjects.length <= 1) return prev;
                const nextProjects = prev.paintProjects.filter((p) => p.id !== id);
                if (nextProjects.length === 0) return prev;
                return {
                  ...prev,
                  paintProjects: nextProjects,
                  activePaintProjectId:
                    prev.activePaintProjectId === id ? nextProjects[0].id : prev.activePaintProjectId,
                  recentFiles: prev.recentFiles.filter((rf) => rf.targetId !== id),
                };
              });
              onNotify(`Tela "${target.name}" excluída.`);
            }}
            onSaveAvatar={onSaveAvatar}
            onDeleteAvatar={onDeleteAvatar}
            onApplyToCharacterNote={onApplyToCharacterNote}
            onSaveImageToGallery={(p) => saveImageToGallery(p)}
            onSendCharacterToVideo={handleSendCharacterToVideo}
            onNotify={onNotify}
          />
        )}

        {activeTool === 'personagem' && (
          <div className="w-full h-full flex flex-col min-h-0">
            <CharacterStudioView
              universeId={universeId}
              avatars={avatars}
              characterNotes={characterNotes}
              galleryItems={galleryData.items}
              onSaveAvatar={(avatar, isNew) => {
                onSaveAvatar(avatar, isNew);
                if (avatar.previewDataUrl) {
                  fetch(avatar.previewDataUrl)
                    .then((r) => r.blob())
                    .then((blob) =>
                      saveImageToGallery({
                        name: `${avatar.name || 'Personagem'}.png`,
                        blob,
                        mimeType: 'image/png',
                        categories: ['Personagem', 'Picrew / Gacha'],
                      })
                    )
                    .catch(() => {});
                }
              }}
              onDeleteAvatar={onDeleteAvatar}
              onApplyToCharacterNote={onApplyToCharacterNote}
              onSendToStudio={async ({ target, name, svgText, pngBlob, exportMode, layeredParts }) => {
                if (target === 'video') {
                  if (pngBlob) {
                    await handleSendCharacterToVideo({ name, pngBlob });
                  } else {
                    onNotify('Estúdio de Vídeo indisponível.');
                  }
                  return;
                }
                if (target === 'vector') {
                  const existingVec = visualData.paintProjects.find((p) => p.mode === 'vector');
                  const targetW = existingVec?.width ?? 640;
                  const targetH = existingVec?.height ?? 1280;
                  const parsed = parseSvgToVectorShapes(svgText, {
                    width: targetW,
                    height: targetH,
                    fitRatio: 0.88,
                  });
                  if (parsed.shapes.length === 0) {
                    onNotify('Nenhuma forma vetorial encontrada para enviar.');
                    return;
                  }
                  const targetId = existingVec?.id ?? generateId('vpx');
                  onUpdateVisual((prev) => {
                    const hasExisting = prev.paintProjects.some((p) => p.id === targetId);
                    const nextProjects = hasExisting
                      ? prev.paintProjects.map((p) =>
                          p.id === targetId
                            ? {
                                ...p,
                                vectorShapes: [...(p.vectorShapes || []), ...parsed.shapes],
                                updatedAt: new Date().toISOString(),
                              }
                            : p
                        )
                      : [
                          {
                            id: targetId,
                            name: `${name} (Vetor)`,
                            mode: 'vector' as const,
                            width: targetW,
                            height: targetH,
                            bgColor: '#FFFFFF',
                            layers: [
                              {
                                id: generateId('lyr'),
                                name: 'Camada 1',
                                visible: true,
                                opacity: 1,
                                strokes: [],
                              },
                            ],
                            vectorShapes: parsed.shapes,
                            updatedAt: new Date().toISOString(),
                          },
                          ...prev.paintProjects,
                        ];
                    return {
                      ...prev,
                      activeTool: 'novo',
                      activePaintProjectId: targetId,
                      paintProjects: nextProjects,
                    };
                  });
                  onNotify(`"${name}" adicionado ao Desenho Vetorial (${parsed.shapes.length} forma(s))!`);
                  return;
                }
                if (target === 'pixel_anim') {
                  const existingPix = visualData.paintProjects.find((p) => p.mode === 'pixel');
                  const targetId = existingPix?.id ?? generateId('vpx');
                  const groupName = name.trim() || 'Personagem';
                  try {
                    const layersToAdd: VisualPaintLayer[] = [];
                    if (exportMode === 'layered_group' && layeredParts && layeredParts.length > 0) {
                      const groupId = generateId('grp');
                      layersToAdd.push({
                        id: groupId,
                        name: groupName,
                        visible: true,
                        locked: false,
                        opacity: 1,
                        isGroup: true,
                        collapsed: false,
                        strokes: [],
                      });
                      for (let i = 0; i < layeredParts.length; i++) {
                        const part = layeredParts[i];
                        if (!part.pngBlob) continue;
                        const partBlobId = `pxr_char_${targetId}_${Date.now().toString(36)}_${i}`;
                        await saveBlob(partBlobId, part.pngBlob, {
                          name: `${groupName}-${part.id}.png`,
                          type: 'image/png',
                        });
                        layersToAdd.push({
                          id: generateId('lyr'),
                          name: part.label,
                          visible: true,
                          locked: false,
                          opacity: 1,
                          blendMode: 'source-over' as const,
                          groupId,
                          rasterBlobId: partBlobId,
                          strokes: [],
                        });
                      }
                    } else if (pngBlob) {
                      const rasterBlobId = `pxr_char_${targetId}_${Date.now().toString(36)}`;
                      await saveBlob(rasterBlobId, pngBlob, {
                        name: `${groupName}.png`,
                        type: 'image/png',
                      });
                      layersToAdd.push({
                        id: generateId('lyr'),
                        name: groupName,
                        visible: true,
                        locked: false,
                        opacity: 1,
                        blendMode: 'source-over' as const,
                        rasterBlobId,
                        strokes: [],
                      });
                    }
                    if (layersToAdd.length === 0) {
                      onNotify('Nenhuma camada gerada para o Desenho Pixel.');
                      return;
                    }
                    onUpdateVisual((prev) => {
                      const hasExisting = prev.paintProjects.some((p) => p.id === targetId);
                      const nextProjects = hasExisting
                        ? prev.paintProjects.map((p) =>
                            p.id === targetId
                              ? {
                                  ...p,
                                  layers: [...p.layers, ...layersToAdd],
                                  updatedAt: new Date().toISOString(),
                                }
                              : p
                          )
                        : [
                            {
                              id: targetId,
                              name: `${groupName} (Pixel)`,
                              mode: 'pixel' as const,
                              width: 640,
                              height: 1280,
                              bgColor: '#FFFFFF',
                              layers: layersToAdd,
                              vectorShapes: [],
                              updatedAt: new Date().toISOString(),
                            },
                            ...prev.paintProjects,
                          ];
                      return {
                        ...prev,
                        activeTool: 'novo',
                        activePaintProjectId: targetId,
                        paintProjects: nextProjects,
                      };
                    });
                    onNotify(
                      exportMode === 'layered_group'
                        ? `Grupo "${groupName}" (${layersToAdd.length - 1} peças) enviado para o Desenho Pixel!`
                        : `"${groupName}" adicionado como nova camada no Desenho Pixel!`
                    );
                  } catch {
                    onNotify('Não foi possível enviar o personagem para o Desenho Pixel.');
                  }
                }
              }}
              onNotify={onNotify}
            />
          </div>
        )}

        {activeTool === '3d' && activeScene && (
          <Visual3DView
            key={activeScene.id}
            sceneData={activeScene}
            galleryItems={galleryData.items}
            onUpdateScene={(next) =>
              onUpdateVisual((prev) => ({
                ...prev,
                scenes3d: prev.scenes3d.map((s) => (s.id === next.id ? next : s)),
              }))
            }
            onSaveToGallery={async (payload) => {
              await saveImageToGallery({
                ...payload,
                categories: ['Referência 3D'],
              });
            }}
            onNotify={onNotify}
          />
        )}

        {activeTool === 'video' && (
          <VideoModeView
            studioData={studioData}
            onUpdateStudio={onUpdateStudio}
            onNotify={onNotify}
          />
        )}
        </Suspense>
      </div>
    </ModuleShell>
  );
}
