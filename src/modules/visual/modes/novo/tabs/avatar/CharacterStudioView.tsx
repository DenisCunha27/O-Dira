import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  Feather,
  FileCode2,
  FlipHorizontal2,
  FolderArchive,
  Glasses,
  Hand,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  Move,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Smile,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  User,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CharacterAvatar,
  CharacterAvatarConfig,
  CharacterExtraPart,
  CharacterExtraPartKind,
  VaultNote,
} from '../../../../../../core/types/vault';
import {
  AVATAR_AGE_DETAILS,
  AVATAR_BACKDROPS,
  AVATAR_BACK_ACCESSORIES,
  AVATAR_BELTS,
  AVATAR_BODY_TYPES,
  AVATAR_BOTTOM_OUTFITS,
  AVATAR_COLLARS,
  AVATAR_EARRINGS,
  AVATAR_EARS,
  AVATAR_EFFECTS,
  AVATAR_EYE_GAZES,
  AVATAR_EYEBROWS,
  AVATAR_EYES,
  AVATAR_FACE_DETAILS,
  AVATAR_FACE_MARKS,
  AVATAR_FACIAL_HAIR,
  AVATAR_FOOT_STYLES,
  AVATAR_FRAMES,
  AVATAR_FULL_PIECES,
  AVATAR_GLASSES,
  AVATAR_GLOVES_OPTIONS,
  AVATAR_HAIR_AHOGE,
  AVATAR_HAIR_BACK,
  AVATAR_HAIR_COLOR_MODES,
  AVATAR_HAIR_FRONT,
  AVATAR_HAIR_SIDE,
  AVATAR_HAIR_STREAKS,
  AVATAR_HEADGEAR,
  AVATAR_HYBRID_FANGS,
  AVATAR_HYBRID_HORNS,
  AVATAR_HYBRID_MARKS,
  AVATAR_HYBRID_TAILS,
  AVATAR_HYBRID_WINGS,
  AVATAR_LEG_DETAILS,
  AVATAR_LIGHT_DIRS,
  AVATAR_MAKEUP,
  AVATAR_MOUTHS,
  AVATAR_NECKLACES,
  AVATAR_NOSES,
  AVATAR_OUTFITS,
  AVATAR_OUTERWEAR,
  AVATAR_PELVIS_SHAPES,
  AVATAR_PROSTHETIC_STYLES,
  AVATAR_PUPILS,
  AVATAR_TORSO_SHAPES,
  CULTURE_FILTER_CHIPS,
  countTotalAvatarOptions,
  createDefaultAvatarConfig,
  EXPRESSION_PRESETS,
  EYE_PALETTE,
  filterAndGroupHairOptions,
  HAIR_LENGTH_FILTERS,
  HAIR_PALETTE,
  HAIR_TYPE_FILTERS,
  LIP_PALETTE,
  normalizeAvatarConfig,
  OUTFIT_PALETTE,
  RIM_LIGHT_PALETTE,
  SKIN_PALETTE,
  type AvatarCategoryKey,
  type AvatarOption,
  type CultureFilterTag,
  type HairLengthCategory,
  type HairTypeCategory,
} from '../../../../../../shared/utils/avatarCatalog';
import {
  EDITABLE_ACCESSORY_SPECS,
  type EditableAccessoryId,
} from '../../../../../../shared/utils/avatarAccessoryDirectEdit';
import { sanitizePartSlug } from '../../../../../../shared/utils/avatarPartExport';
import { triggerBlobDownload } from '../../../../../../core/store/blobDb';
import { prepareStandaloneAvatarSvg } from '../../../../shared/svgVectorImporter';
import {
  buildAvatarPartsZip,
  discoverAvailableAvatarParts,
  extractAvatarPartsSvg,
  MODULAR_PART_CATEGORY_LABELS,
  MODULAR_PART_CATEGORY_ORDER,
  type ModularAvatarPartDef,
  type PartExportFraming,
} from './avatarPartExporter';
import {
  applyLineartDragDeform,
  applyModeMoveDrag,
  applyModeRotateDrag,
  applyMoveArrowStep,
  getMirrorPartId,
  resolveModeTargetKey,
  type SculptPartId,
  type SculptToolMode,
} from '../../../../../../shared/utils/avatarSculpt';
import { mixHex } from '../../../../../../shared/utils/avatarColors';
import { generateId } from '../../../../../../shared/utils/vaultLogic';
import { triggerFileDownload } from '../../../../../../core/store/vaultDb';
import { AccessibleTooltip, ChromaticTrianglePicker } from '../../../../../../shared/ui';
import { AvatarSvg } from './AvatarSvg';
import { AvatarOptionThumb, type ThumbColors, type ThumbKind } from './AvatarOptionThumb';
import { AvatarCameraStage, type CanvasInteractionMode } from './AvatarCameraStage';
import { AvatarPosePanel } from './AvatarPosePanel';
import { AvatarHairCreatorPanel, type HairDrawSettings } from './AvatarHairCreatorPanel';
import { AvatarFineTuneDrawer } from './AvatarFineTuneDrawer';
import { normalizeRigPose, type RigJointId } from '../../../../../../shared/utils/avatarPoseEngine';
import {
  buildAvatarRigManifest,
  renderAvatarSvgToPngBlob,
  serializeRig2dSvg,
} from '../../../../../../shared/utils/avatarRigBridge';
import { MobileCompactToggleButton } from '../../../../shared/MobileCompactToggleButton';
import { downloadImageAsWebp, svgElementToWebpBlob } from '../../../../../../shared/utils/mediaConvert';

interface CharacterStudioViewProps {
  universeId: string;
  avatars: CharacterAvatar[];
  characterNotes: VaultNote[];
  initialLinkedNoteId?: string;
  initialAvatarId?: string;
  initialCharacterName?: string;
  onSaveAvatar: (avatar: CharacterAvatar, isNew: boolean) => void;
  onDeleteAvatar: (id: string) => void;
  onApplyToCharacterNote: (noteId: string, previewDataUrl: string, avatarId?: string) => void;
  onSendToStudio?: (payload: {
    target: 'pixel_anim' | 'vector' | 'video';
    name: string;
    svgText: string;
    pngBlob?: Blob;
    rigJson: string;
  }) => void;
  onCloseStudio?: () => void;
  onNotify: (msg: string) => void;
}

type StudioTab = AvatarCategoryKey | 'poses';

function HairTabIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M5.5 19.5c-1.3-2.1-1.5-5.2-.9-8.1C5.5 6.8 8.4 4 12 4s6.5 2.8 7.4 7.4c.6 2.9.4 6-.9 8.1" />
      <path d="M8.5 11.5c1.5-1.9 3.6-2.7 5.5-2.7 1.7 0 3.2.7 4.2 1.8" />
      <path d="M8.4 13.8c.4 3.1 1.9 5.2 3.6 5.2s3.2-2.1 3.6-5.2" />
    </svg>
  );
}

const TABS: Array<{
  id: StudioTab;
  label: string;
  renderIcon: (cls: string) => React.ReactNode;
}> = [
  { id: 'corpo', label: 'Corpo e Pele', renderIcon: (c) => <User className={c} /> },
  { id: 'cabelo', label: 'Cabelo', renderIcon: (c) => <HairTabIcon className={c} /> },
  { id: 'hibrido', label: 'Híbrido & Fantasia', renderIcon: (c) => <Feather className={c} /> },
  { id: 'rosto', label: 'Rosto', renderIcon: (c) => <Smile className={c} /> },
  { id: 'detalhes', label: 'Detalhes', renderIcon: (c) => <Sparkles className={c} /> },
  { id: 'acessorios', label: 'Roupas & Acessórios', renderIcon: (c) => <Glasses className={c} /> },
  { id: 'poses', label: 'Poses & Rig 2D', renderIcon: (c) => <Move className={c} /> },
  { id: 'cena', label: 'Cena', renderIcon: (c) => <ImageIcon className={c} /> },
];

type LayerTargetKey =
  | 'cabelo_tras'
  | 'cabelo_lados'
  | 'cabelo_franja'
  | 'cabelo_topo';

type HairLayerPartId = 'hair_back' | 'hair_side' | 'hair_front' | 'hair_top';
type HairEditorSubTab = HairLayerPartId;

const HAIR_LAYER_TABS: Array<{
  id: HairLayerPartId;
  label: string;
  layerKey: LayerTargetKey;
}> = [
  { id: 'hair_back', label: 'Traseiro', layerKey: 'cabelo_tras' },
  { id: 'hair_side', label: 'Laterais', layerKey: 'cabelo_lados' },
  { id: 'hair_front', label: 'Franja', layerKey: 'cabelo_franja' },
  { id: 'hair_top', label: 'Topo', layerKey: 'cabelo_topo' },
];

const HAIR_PART_TO_LAYER_KEY: Record<HairLayerPartId, LayerTargetKey> = {
  hair_back: 'cabelo_tras',
  hair_side: 'cabelo_lados',
  hair_front: 'cabelo_franja',
  hair_top: 'cabelo_topo',
};

const ExtraPartAdderContext = createContext<{
  multiPartMode: boolean;
  addExtraPart: (
    kind: CharacterExtraPartKind,
    styleId: string,
    label: string,
    color?: string
  ) => void;
} | null>(null);

interface HarmonicPalette {
  id: string;
  label: string;
  swatches: [string, string, string, string, string];
  patch: Partial<CharacterAvatarConfig>;
}

const HARMONIC_PALETTES: HarmonicPalette[] = [
  {
    id: 'crepusculo_arcano',
    label: 'Crepúsculo Arcano',
    swatches: ['#e8bc96', '#262b5c', '#469ad4', '#1d2432', '#d4ad55'],
    patch: {
      skinColor: '#e8bc96',
      skinShadeColor: '#c48d65',
      hairColor: '#262b5c',
      hairTipColor: '#5ca9d6',
      hairUseGradient: true,
      eyebrowColor: '#1d2247',
      eyeColorLeft: '#469ad4',
      eyeColorRight: '#9c68d4',
      rimLightColor: '#7dd3fc',
      backdropColorA: '#0f1422',
      backdropColorB: '#263459',
    },
  },
  {
    id: 'solar_dourado',
    label: 'Solar Dourado',
    swatches: ['#d19e73', '#7c4524', '#d9a441', '#4f3222', '#d4ad55'],
    patch: {
      skinColor: '#d19e73',
      skinShadeColor: '#a66f46',
      hairColor: '#7c4524',
      hairTipColor: '#e8c78b',
      hairUseGradient: true,
      eyebrowColor: '#5e341e',
      eyeColorLeft: '#d9a441',
      eyeColorRight: '#b87d32',
      rimLightColor: '#fde68a',
      backdropColorA: '#22170e',
      backdropColorB: '#6e4621',
    },
  },
  {
    id: 'bosque_esmeralda',
    label: 'Bosque Esmeralda',
    swatches: ['#f2cfa9', '#14403c', '#2d8a64', '#163024', '#b88332'],
    patch: {
      skinColor: '#f2cfa9',
      skinShadeColor: '#d19b70',
      hairColor: '#14403c',
      hairTipColor: '#3d8f6d',
      hairUseGradient: true,
      eyebrowColor: '#14403c',
      eyeColorLeft: '#2d8a64',
      eyeColorRight: '#34d399',
      rimLightColor: '#86efac',
      backdropColorA: '#0c1d18',
      backdropColorB: '#1f4d3a',
    },
  },
  {
    id: 'cyber_neon',
    label: 'Cyber Neon',
    swatches: ['#f7dfd0', '#14151a', '#22d3ee', '#0f172a', '#ec4899'],
    patch: {
      skinColor: '#f7dfd0',
      skinShadeColor: '#d9b098',
      hairColor: '#14151a',
      hairTipColor: '#22d3ee',
      hairUseGradient: true,
      eyebrowColor: '#14151a',
      eyeColorLeft: '#22d3ee',
      eyeColorRight: '#f472b6',
      rimLightColor: '#22d3ee',
      backdropColorA: '#090b18',
      backdropColorB: '#3b154c',
    },
  },
  {
    id: 'sakura_pastel',
    label: 'Sakura Pastel',
    swatches: ['#fcf0e8', '#d97b8a', '#9c68d4', '#f0ede6', '#be4b7a'],
    patch: {
      skinColor: '#fcf0e8',
      skinShadeColor: '#e2c2b2',
      hairColor: '#d97b8a',
      hairTipColor: '#f472b6',
      hairUseGradient: true,
      eyebrowColor: '#be4b7a',
      eyeColorLeft: '#9c68d4',
      eyeColorRight: '#c75b91',
      rimLightColor: '#fda4af',
      backdropColorA: '#261425',
      backdropColorB: '#6a3055',
    },
  },
  {
    id: 'obsidiana_rubi',
    label: 'Obsidiana Rubi',
    swatches: ['#8d5736', '#14151a', '#b5282e', '#12151e', '#8f242c'],
    patch: {
      skinColor: '#8d5736',
      skinShadeColor: '#63381f',
      hairColor: '#14151a',
      hairTipColor: '#7f1d27',
      hairUseGradient: true,
      eyebrowColor: '#14151a',
      eyeColorLeft: '#b5282e',
      eyeColorRight: '#e11d48',
      rimLightColor: '#fb7185',
      backdropColorA: '#14090d',
      backdropColorB: '#4a121b',
    },
  },
  {
    id: 'artico_prata',
    label: 'Ártico Prata',
    swatches: ['#d6e3f5', '#d5dbe3', '#3165b8', '#2f394a', '#7dd3fc'],
    patch: {
      skinColor: '#d6e3f5',
      skinShadeColor: '#9db4d8',
      hairColor: '#d5dbe3',
      hairTipColor: '#93c5fd',
      hairUseGradient: true,
      eyebrowColor: '#8b95a5',
      eyeColorLeft: '#3165b8',
      eyeColorRight: '#38bdf8',
      rimLightColor: '#93c5fd',
      backdropColorA: '#0b1628',
      backdropColorB: '#284a70',
    },
  },
  {
    id: 'terracota_real',
    label: 'Terracota Real',
    swatches: ['#57311d', '#2e1d14', '#facc15', '#361217', '#d4ad55'],
    patch: {
      skinColor: '#57311d',
      skinShadeColor: '#371d10',
      hairColor: '#2e1d14',
      hairTipColor: '#9e5c2b',
      hairUseGradient: true,
      eyebrowColor: '#242329',
      eyeColorLeft: '#facc15',
      eyeColorRight: '#d9a441',
      rimLightColor: '#fdba74',
      backdropColorA: '#1c0f0c',
      backdropColorB: '#5d2b18',
    },
  },
];

async function rasterizeSvgToPngDataUrl(svgEl: SVGSVGElement, size = 1024): Promise<string> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-sculpt-ui="true"]').forEach((node) => node.remove());
  const vb = (svgEl.getAttribute('viewBox') || '72 24 176 176').split(/\s+/).map(Number);
  const vbW = vb[2] || 176;
  const vbH = vb[3] || 176;
  const scale = size / Math.max(vbW, vbH);
  const outW = Math.round(vbW * scale);
  const outH = Math.round(vbH * scale);
  clone.setAttribute('width', String(outW));
  clone.setAttribute('height', String(outH));
  const xml = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new window.Image();
      const timer = window.setTimeout(() => reject(new Error('Tempo esgotado ao gerar PNG.')), 1500);
      i.onload = () => {
        window.clearTimeout(timer);
        resolve(i);
      };
      i.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Falha ao renderizar PNG.'));
      };
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, outW, outH);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function CharacterStudioView({
  universeId,
  avatars,
  characterNotes,
  initialLinkedNoteId,
  initialAvatarId,
  initialCharacterName,
  onSaveAvatar,
  onDeleteAvatar,
  onApplyToCharacterNote,
  onSendToStudio,
  onCloseStudio,
  onNotify,
}: CharacterStudioViewProps) {
  const initialAvatar =
    avatars.find((a) => initialAvatarId && a.id === initialAvatarId) ||
    avatars.find((a) => initialLinkedNoteId && a.linkedNoteId === initialLinkedNoteId) ||
    (initialLinkedNoteId ? null : avatars[0] || null);
  const initialCfg = useMemo(
    () => (initialAvatar?.config ? normalizeAvatarConfig(initialAvatar.config) : createDefaultAvatarConfig()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [selectedId, setSelectedId] = useState<string | null>(initialAvatar?.id || null);
  const [name, setName] = useState(initialAvatar?.name || initialCharacterName || 'Novo Personagem');
  const [linkedNoteId, setLinkedNoteId] = useState(
    initialAvatar?.linkedNoteId || initialLinkedNoteId || ''
  );
  const [config, setConfig] = useState<CharacterAvatarConfig>(initialCfg);
  const [history, setHistory] = useState<CharacterAvatarConfig[]>([initialCfg]);
  const [histIdx, setHistIdx] = useState(0);
  const [tab, setTab] = useState<StudioTab>('corpo');
  const [selectedAccessory, setSelectedAccessory] = useState<EditableAccessoryId | null>(null);
  const [multiPartMode, setMultiPartMode] = useState(false);
  const [selectedExtraPartId, setSelectedExtraPartId] = useState<string | null>(null);
  const [canvasMode, setCanvasMode] = useState<CanvasInteractionMode>('esculpir');
  const [selectedJoint, setSelectedJoint] = useState<RigJointId | null>('leftForearm');
  const [corpoSubTab, setCorpoSubTab] = useState<'estrutura' | 'anatomia'>('estrutura');
  const [accSubTab, setAccSubTab] = useState<'superior' | 'inferior' | 'acessorios'>('superior');
  const [hairEditorSubTab, setHairEditorSubTab] = useState<HairEditorSubTab>('hair_front');
  const [hairTypeFilter, setHairTypeFilter] = useState<HairTypeCategory | 'todos'>('todos');
  const [hairLengthFilter, setHairLengthFilter] = useState<HairLengthCategory | 'todos'>('todos');
  const [locks, setLocks] = useState<Partial<Record<AvatarCategoryKey, boolean>>>({});
  const [transparentExport, setTransparentExport] = useState(false);
  const [partsModalOpen, setPartsModalOpen] = useState(false);
  const [partsFraming, setPartsFraming] = useState<PartExportFraming>('tight');
  const [availableModularParts, setAvailableModularParts] = useState<ModularAvatarPartDef[]>([]);
  const [selectedPartIds, setSelectedPartIds] = useState<Set<string>>(new Set());
  const [exportingAllParts, setExportingAllParts] = useState(false);
  const [sculptTool, setSculptTool] = useState<SculptToolMode>('deform');
  const [headerMenu, setHeaderMenu] = useState<'salvos' | 'export' | null>(null);
  const [activeSculptPart, setActiveSculptPart] = useState<SculptPartId | null>(null);
  const [hoveredSculptPart, setHoveredSculptPart] = useState<SculptPartId | null>(null);
  const sculptDragRef = useRef<{
    mode: SculptToolMode;
    part: SculptPartId;
    startClientX: number;
    startClientY: number;
    startSvgX: number;
    startSvgY: number;
    moved: boolean;
    origConfig: CharacterAvatarConfig;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const totalOptions = useMemo(() => countTotalAvatarOptions(), []);
  const previewColors = useMemo(
    () => ({
      skin: config.skinColor || '#F0C6A0',
      hair: config.hairColor || '#9E5631',
      eye: config.eyeColorLeft || '#8A4E2D',
      accent: config.headgearColor || '#EFE6D4',
      ink: config.outlineColor || '#2D1C14',
    }),
    [
      config.skinColor,
      config.hairColor,
      config.eyeColorLeft,
      config.headgearColor,
      config.outlineColor,
    ]
  );

  const commitConfig = useCallback(
    (next: CharacterAvatarConfig) => {
      const normalized = normalizeAvatarConfig(next);
      localEditVersionRef.current += 1;
      const sliced = [...history.slice(0, histIdx + 1), normalized].slice(-40);
      setConfig(normalized);
      setHistory(sliced);
      setHistIdx(sliced.length - 1);
    },
    [histIdx, history]
  );

  const resolvedConfig = config;

  const [hairCreatorOpen, setHairCreatorOpen] = useState(false);
  const [hairDrawSettings, setHairDrawSettings] = useState<HairDrawSettings>({
    enabled: false,
    layer: 'front',
    mirror: false,
    width: 18,
    color: '',
  });

  const patch = (partial: Partial<CharacterAvatarConfig>) => {
    commitConfig({ ...config, ...partial });
  };

  const handleCommitHairStroke = (headPoints: Array<{ x: number; y: number }>) => {
    const prev = config.customHairStrands ?? [];
    const nextStrand = {
      id: `draw_${Date.now().toString(36)}`,
      kind: 'freehand' as const,
      layer: hairDrawSettings.layer,
      points: headPoints,
      x: 200,
      y: 140,
      scale: 1,
      rotation: 0,
      width: hairDrawSettings.width,
      color: hairDrawSettings.color || undefined,
      mirror: hairDrawSettings.mirror,
    };
    patch({ customHairStrands: [...prev, nextStrand] });
  };

  const handleSendToStudio = async (target: 'pixel_anim' | 'vector' | 'video' | 'rig_json') => {
    const svgEl = svgRef.current;
    if (!svgEl) {
      onNotify('Renderize o personagem antes de enviar.');
      return;
    }
    const svgText =
      target === 'vector'
        ? prepareStandaloneAvatarSvg(svgEl, {
            stripBackdrop: transparentExport,
            resolveGradients: true,
          })
        : serializeRig2dSvg(svgEl);
    const manifest = buildAvatarRigManifest(name, resolvedConfig);
    const rigJson = JSON.stringify(manifest, null, 2);

    if (target === 'rig_json') {
      const slug = sanitizePartSlug(name || 'personagem');
      triggerFileDownload(`${slug}-rig2d.svg`, svgText, 'image/svg+xml;charset=utf-8');
      triggerFileDownload(`${slug}-rig2d.json`, rigJson, 'application/json;charset=utf-8');
      onNotify('Rig 2D (SVG com ossos/pivôs + manifesto JSON) baixado!');
      return;
    }

    if (!onSendToStudio) {
      onNotify('Estúdio de destino indisponível nesta tela.');
      return;
    }

    let pngBlob: Blob | undefined;
    if (target === 'pixel_anim' || target === 'video') {
      try {
        pngBlob = await renderAvatarSvgToPngBlob(svgEl);
      } catch {
        onNotify('Não foi possível rasterizar o personagem em PNG.');
        return;
      }
    }

    onSendToStudio({
      target,
      name: name || 'Personagem',
      svgText,
      pngBlob,
      rigJson,
    });
  };

  const isPartHidden = (partKey: string) => Boolean(config.hiddenParts?.[partKey]);

  const toggleHidePart = (partKey: string) => {
    const prev = { ...(config.hiddenParts || {}) };
    if (prev[partKey]) {
      delete prev[partKey];
    } else {
      prev[partKey] = true;
    }
    patch({ hiddenParts: prev });
  };

  const patchAndUnhide = (partKey: string, partial: Partial<CharacterAvatarConfig>) => {
    if (config.hiddenParts?.[partKey]) {
      const nextHidden = { ...(config.hiddenParts || {}) };
      delete nextHidden[partKey];
      patch({ ...partial, hiddenParts: nextHidden });
    } else {
      patch(partial);
    }
  };

  const patchLayerTransform = (
    layerKey: LayerTargetKey,
    delta: Partial<{ dx: number; dy: number; scale: number; rotate: number; skewX: number; mirror: boolean }>
  ) => {
    const prevAll = config.layerTransforms || {};
    const prevLayer = prevAll[layerKey] || {};
    patch({
      layerTransforms: {
        ...prevAll,
        [layerKey]: { ...prevLayer, ...delta },
      },
    });
  };

  const undo = useCallback(() => {
    if (histIdx <= 0) return;
    const ni = histIdx - 1;
    setHistIdx(ni);
    setConfig(history[ni]);
  }, [histIdx, history]);

  const redo = useCallback(() => {
    if (histIdx >= history.length - 1) return;
    const ni = histIdx + 1;
    setHistIdx(ni);
    setConfig(history[ni]);
  }, [histIdx, history]);

  const lastSyncedUpdatedAtRef = useRef<string | undefined>(initialAvatar?.updatedAt);
  const savingSelfRef = useRef(false);
  const localEditVersionRef = useRef(0);
  const configRef = useRef(config);
  configRef.current = config;

  // Reset editor when switching universes
  useEffect(() => {
    const first =
      avatars.find((a) => initialAvatarId && a.id === initialAvatarId) ||
      avatars.find((a) => initialLinkedNoteId && a.linkedNoteId === initialLinkedNoteId) ||
      (initialLinkedNoteId ? null : avatars[0] || null);
    const cfg = first?.config ? normalizeAvatarConfig(first.config) : createDefaultAvatarConfig();
    setSelectedId(first?.id || null);
    setName(first?.name || initialCharacterName || 'Novo Personagem');
    setLinkedNoteId(first?.linkedNoteId || initialLinkedNoteId || '');
    setConfig(cfg);
    setHistory([cfg]);
    setHistIdx(0);
    lastSyncedUpdatedAtRef.current = first?.updatedAt;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [universeId]);

  // Keep studio synchronized when the same avatar is edited externally in Literary <-> Visual modes
  // without wiping local undo history or rolling back in-flight edits from our own async handleSave
  useEffect(() => {
    if (!selectedId) return;
    const latest = avatars.find((a) => a.id === selectedId);
    if (!latest) return;
    if (savingSelfRef.current) {
      lastSyncedUpdatedAtRef.current = latest.updatedAt;
      savingSelfRef.current = false;
      return;
    }
    if (latest.updatedAt && latest.updatedAt !== lastSyncedUpdatedAtRef.current) {
      lastSyncedUpdatedAtRef.current = latest.updatedAt;
      const cfg = normalizeAvatarConfig(latest.config);
      setName(latest.name);
      setLinkedNoteId(latest.linkedNoteId || '');
      setConfig(cfg);
      setHistory([cfg]);
      setHistIdx(0);
    }
  }, [avatars, selectedId]);

  const loadAvatar = (av: CharacterAvatar) => {
    const cfg = normalizeAvatarConfig(av.config);
    setSelectedId(av.id);
    setName(av.name);
    setLinkedNoteId(av.linkedNoteId || '');
    setConfig(cfg);
    setHistory([cfg]);
    setHistIdx(0);
    lastSyncedUpdatedAtRef.current = av.updatedAt;
  };

  const handleNewAvatar = () => {
    const fresh = createDefaultAvatarConfig();
    setSelectedId(null);
    setName('Novo Personagem');
    setLinkedNoteId('');
    setConfig(fresh);
    setHistory([fresh]);
    setHistIdx(0);
    setActiveSculptPart(null);
  };

  const handleSave = async () => {
    let previewDataUrl: string | undefined;
    if (svgRef.current) {
      try {
        previewDataUrl = await rasterizeSvgToPngDataUrl(svgRef.current, 320);
      } catch {
        // fallback no preview
      }
    }
    const now = new Date().toISOString();
    const existing = selectedId ? avatars.find((a) => a.id === selectedId) : null;
    const avatar: CharacterAvatar = {
      id: existing?.id || generateId('avatar'),
      universeId,
      name: name.trim() || 'Personagem',
      linkedNoteId: linkedNoteId || undefined,
      config: normalizeAvatarConfig(configRef.current),
      previewDataUrl: previewDataUrl || existing?.previewDataUrl,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    savingSelfRef.current = true;
    lastSyncedUpdatedAtRef.current = now;
    onSaveAvatar(avatar, !existing);
    setSelectedId(avatar.id);
    if (linkedNoteId && previewDataUrl) {
      onApplyToCharacterNote(linkedNoteId, previewDataUrl, avatar.id);
      onNotify(`Avatar "${avatar.name}" salvo e aplicado à ficha.`);
    } else {
      onNotify(`Avatar "${avatar.name}" salvo.`);
    }
  };

  const handleSaveRef = useRef(handleSave);
  handleSaveRef.current = handleSave;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 's') {
        e.preventDefault();
        void handleSaveRef.current();
        return;
      }
      if (inInput) return;
      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if (mod && ((key === 'z' && e.shiftKey) || key === 'y')) {
        e.preventDefault();
        redo();
        return;
      }
      if (
        !mod &&
        activeSculptPart &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        patch(applyMoveArrowStep(activeSculptPart, dx, dy, 2.5, config, e.shiftKey));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [undo, redo, activeSculptPart, config]);

  const [openInlinePicker, setOpenInlinePicker] = useState<string | null>(null);
  const toggleInlinePicker = (key: string) =>
    setOpenInlinePicker((prev) => (prev === key ? null : key));

  const handleExportPng = async () => {
    if (!svgRef.current) return;
    try {
      const webpBlob = await svgElementToWebpBlob(svgRef.current, 1024, 1024);
      await downloadImageAsWebp(
        (name.trim() || 'personagem').replace(/\s+/g, '-').toLowerCase(),
        webpBlob
      );
      onNotify('WebP exportado (1024×1024).');
    } catch {
      onNotify('Falha ao exportar WebP.');
    }
  };

  // Discover modular anatomical limbs & parts whenever Export Parts modal opens + Escape to close
  useEffect(() => {
    if (!partsModalOpen) return;
    if (svgRef.current) {
      const discovered = discoverAvailableAvatarParts(svgRef.current);
      setAvailableModularParts(discovered);
      setSelectedPartIds(
        new Set(discovered.filter((p) => p.id !== 'backdrop').map((p) => p.id))
      );
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPartsModalOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [partsModalOpen]);

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const xml = prepareStandaloneAvatarSvg(svgRef.current, {
      stripBackdrop: transparentExport,
    });
    triggerFileDownload(
      `${sanitizePartSlug(name.trim() || 'personagem')}.svg`,
      xml,
      'image/svg+xml;charset=utf-8'
    );
    onNotify('SVG compatível com Vetor exportado.');
  };

  const rasterizeSvgStringToPngBlob = async (svgText: string, size = 1024): Promise<Blob | null> => {
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        const timer = window.setTimeout(() => reject(new Error('timeout')), 3000);
        el.onload = () => {
          window.clearTimeout(timer);
          resolve(el);
        };
        el.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('load error'));
        };
        el.src = url;
      });
      const nw = img.naturalWidth || size;
      const nh = img.naturalHeight || size;
      const scale = size / Math.max(nw, nh);
      const outW = Math.max(64, Math.round(nw * scale));
      const outH = Math.max(64, Math.round(nh * scale));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.clearRect(0, 0, outW, outH);
      ctx.drawImage(img, 0, 0, outW, outH);
      return await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleExportSinglePart = async (
    partId: string,
    partLabel: string,
    format: 'png' | 'svg'
  ) => {
    if (!svgRef.current) return;
    const extracted = extractAvatarPartsSvg(svgRef.current, [partId], {
      framing: partsFraming,
      size: 512,
    });
    if (!extracted) {
      onNotify(`A parte "${partLabel}" não possui elementos visíveis.`);
      return;
    }
    const base = `${sanitizePartSlug(name.trim() || 'personagem')}-${sanitizePartSlug(partLabel)}`;
    try {
      if (format === 'svg') {
        triggerFileDownload(`${base}.svg`, extracted.svg, 'image/svg+xml;charset=utf-8');
        onNotify(`SVG de "${partLabel}" exportado.`);
        return;
      }
      const pngBlob = await rasterizeSvgStringToPngBlob(extracted.svg, 1024);
      if (pngBlob) {
        triggerBlobDownload(`${base}.png`, pngBlob);
        onNotify(`PNG transparente de "${partLabel}" exportado.`);
      }
    } catch {
      onNotify(`Falha ao exportar "${partLabel}".`);
    }
  };

  const handleExportSelectedCombinedSvg = () => {
    if (!svgRef.current || selectedPartIds.size === 0) return;
    const ids = Array.from(selectedPartIds);
    const extracted = extractAvatarPartsSvg(svgRef.current, ids, {
      framing: partsFraming,
      size: 640,
    });
    if (!extracted) {
      onNotify('Nenhuma forma visível nas partes selecionadas.');
      return;
    }
    const base = sanitizePartSlug(name.trim() || 'personagem');
    triggerFileDownload(
      `${base}-selecao-${ids.length}p.svg`,
      extracted.svg,
      'image/svg+xml;charset=utf-8'
    );
    onNotify(`SVG com ${ids.length} parte(s) exportado.`);
  };

  const handleExportPartsZip = async () => {
    if (!svgRef.current || exportingAllParts) return;
    const targetIds =
      selectedPartIds.size > 0
        ? Array.from(selectedPartIds)
        : availableModularParts.filter((p) => p.id !== 'backdrop').map((p) => p.id);
    if (targetIds.length === 0) return;
    setExportingAllParts(true);
    try {
      const { blob, fileName, manifest } = await buildAvatarPartsZip(
        svgRef.current,
        name.trim() || 'Personagem',
        targetIds,
        { framing: partsFraming, size: 512 }
      );
      triggerBlobDownload(fileName, blob);
      onNotify(`ZIP com ${manifest.parts.length} parte(s) + rig-manifest.json baixado!`);
    } catch {
      onNotify('Falha ao gerar arquivo .ZIP das partes.');
    } finally {
      setExportingAllParts(false);
    }
  };

  const handleSendPartsToVector = (partIds: string[], label: string) => {
    if (!svgRef.current || partIds.length === 0) return;
    if (!onSendToStudio) {
      onNotify('Estúdio Vetorial indisponível nesta tela.');
      return;
    }
    const extracted = extractAvatarPartsSvg(svgRef.current, partIds, {
      framing: partsFraming,
      size: 640,
      resolveGradients: true,
    });
    if (!extracted) {
      onNotify(`Nenhuma forma vetorial visível em "${label}".`);
      return;
    }
    setPartsModalOpen(false);
    onSendToStudio({
      target: 'vector',
      name: `${name.trim() || 'Personagem'} — ${label}`,
      svgText: extracted.svg,
      rigJson: JSON.stringify(buildAvatarRigManifest(name, resolvedConfig), null, 2),
    });
  };

  const handleExportJson = () => {
    triggerFileDownload(
      `${(name.trim() || 'personagem').replace(/\s+/g, '-').toLowerCase()}.avatar.json`,
      JSON.stringify({ name, config }, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleImportJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as {
        name?: string;
        config?: Partial<CharacterAvatarConfig>;
      };
      if (parsed.config && typeof parsed.config === 'object') {
        commitConfig(normalizeAvatarConfig(parsed.config));
        if (parsed.name) setName(parsed.name);
        onNotify('Personagem importado.');
      }
    } catch {
      onNotify('Arquivo JSON inválido.');
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(config));
      onNotify('Código copiado.');
    } catch {
      onNotify('Não foi possível copiar.');
    }
  };

  const toggleLock = (cat: AvatarCategoryKey) => {
    setLocks((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const isCloseup = (config.zoom ?? 1) >= 1.2;
  const toggleCloseup = () => {
    if (isCloseup) {
      patch({ zoom: 1, offsetY: 0 });
    } else {
      patch({ zoom: 1.28, offsetY: 8 });
    }
  };

  const isTransparent = transparentExport || config.backdrop === 'transparente';

  const clientToBustSvg = (clientX: number, clientY: number) => {
    const el = svgRef.current;
    if (!el) return { x: 160, y: 112 };
    const rect = el.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    // Bust portrait viewBox is '72 24 176 176' (respect flipX & zoom)
    const rawX = 72 + nx * 176;
    const rawY = 24 + ny * 176;
    const zoom = config.zoom ?? 1;
    const camY = (config.offsetY ?? 0) * 0.62;
    const ux = 160 + ((rawX - 160) / zoom) * (config.flipX ? -1 : 1);
    const uy = 112 + (rawY - 112 - camY) / zoom;
    return { x: ux, y: uy };
  };

  const isHairLayerEquipped = (partId: HairLayerPartId, cfg: CharacterAvatarConfig = config) => {
    if (partId === 'hair_back') return Boolean(cfg.hairBack && cfg.hairBack !== 'nenhum');
    if (partId === 'hair_side') return Boolean(cfg.hairSide && cfg.hairSide !== 'nenhum');
    if (partId === 'hair_front') return Boolean(cfg.hairFront && cfg.hairFront !== 'nenhum');
    const topVal = cfg.hairTop || cfg.hairAhoge;
    return Boolean(topVal && topVal !== 'nenhum');
  };

  const selectHairSubTab = (next: HairEditorSubTab) => {
    setHairEditorSubTab(next);
    setActiveSculptPart(isHairLayerEquipped(next) ? next : null);
  };

  const resetSculptPart = (partId: SculptPartId, mirror = false) => {
    const nextSculpt = { ...(config.sculptOffsets || {}) };
    const modeKey = resolveModeTargetKey(partId, sculptTool);
    delete nextSculpt[partId];
    if (modeKey !== partId) {
      delete nextSculpt[modeKey];
    }
    if (mirror) {
      const mId = getMirrorPartId(partId);
      if (mId) delete nextSculpt[mId];
    }
    const extra: Partial<CharacterAvatarConfig> = { sculptOffsets: nextSculpt };
    if (partId === 'nose') {
      extra.noseScale = 1;
      extra.noseOffsetY = 0;
    } else if (partId === 'mouth') {
      extra.mouthScale = 1;
      extra.mouthOffsetY = 0;
    } else if (
      partId === 'hair_back' ||
      partId === 'hair_side' ||
      partId === 'hair_front' ||
      partId === 'hair_top'
    ) {
      const layerKey = HAIR_PART_TO_LAYER_KEY[partId];
      if (config.layerTransforms?.[layerKey]) {
        const nextLayers = { ...(config.layerTransforms || {}) };
        delete nextLayers[layerKey];
        extra.layerTransforms = nextLayers;
      }
    }
    patch(extra);
  };

  const handleLineartPointerDown = (partId: SculptPartId, e: ReactPointerEvent<SVGElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const pt = clientToBustSvg(e.clientX, e.clientY);
    setActiveSculptPart(partId);
    sculptDragRef.current = {
      mode: sculptTool,
      part: partId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startSvgX: pt.x,
      startSvgY: pt.y,
      moved: false,
      origConfig: {
        ...config,
        sculptOffsets: { ...(config.sculptOffsets || {}) },
      },
    };
  };

  const handleBustPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = sculptDragRef.current;
    if (!drag) return;
    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dxPx, dyPx) < 3) return;
    drag.moved = true;

    const pt = clientToBustSvg(e.clientX, e.clientY);
    const dx = pt.x - drag.startSvgX;
    const dy = pt.y - drag.startSvgY;

    if (drag.mode === 'move') {
      patch(applyModeMoveDrag(drag.part, dx, dy, drag.origConfig, e.shiftKey));
      return;
    }

    if (drag.mode === 'rotate') {
      patch(
        applyModeRotateDrag(
          drag.part,
          drag.startSvgX,
          drag.startSvgY,
          pt.x,
          pt.y,
          drag.origConfig,
          e.shiftKey
        )
      );
      return;
    }

    patch(
      applyLineartDragDeform(
        drag.part,
        dx,
        dy,
        drag.startSvgX,
        drag.startSvgY,
        drag.origConfig,
        e.shiftKey
      )
    );
  };

  const handleBustPointerUp = () => {
    sculptDragRef.current = null;
  };

  return (
    <div className="h-full flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden bg-transparent pb-20 lg:pb-0">
      {/* Left: Full Left-Half Live Bust Stage + Unified Header */}
      <div className="lg:w-1/2 flex flex-col border-b lg:border-b-0 lg:border-r border-[var(--cg-border)] bg-[var(--cg-surface)]/40 shrink-0 min-w-0 lg:h-full overflow-hidden">
        {/* Top bar — name, history, saved characters, export/options (formerly footer), and save */}
        <div
          data-testid="char-studio-topbar"
          className="relative z-30 px-2.5 sm:px-3.5 py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center gap-1.5 flex-nowrap shrink-0"
        >
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportJson(file);
              e.target.value = '';
            }}
          />

          {onCloseStudio && (
            <AccessibleTooltip content="Voltar à ficha do personagem" side="bottom">
              <button
                type="button"
                onClick={onCloseStudio}
                aria-label="Voltar à ficha"
                className="w-8 h-8 sm:w-auto sm:h-8 sm:px-2.5 inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--cg-border)] text-xs text-[var(--cg-ink-muted)] hover:text-white shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Voltar</span>
              </button>
            </AccessibleTooltip>
          )}

          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome do personagem"
            aria-label="Nome do personagem"
            className="flex-1 min-w-0 h-8 px-2.5 text-xs sm:text-sm font-medium rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
          />

          <AccessibleTooltip content="Desfazer (Ctrl+Z)" side="bottom">
            <button
              type="button"
              onClick={undo}
              disabled={histIdx <= 0}
              aria-label="Desfazer"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-30 transition-colors shrink-0 cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Refazer (Ctrl+Y)" side="bottom">
            <button
              type="button"
              onClick={redo}
              disabled={histIdx >= history.length - 1}
              aria-label="Refazer"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] disabled:opacity-30 transition-colors shrink-0 cursor-pointer"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </AccessibleTooltip>

          {/* Salvos popover (transferred from footer) */}
          <div className="relative shrink-0">
            <AccessibleTooltip content="Personagens salvos e novo personagem" side="bottom">
              <button
                type="button"
                onClick={() => setHeaderMenu((m) => (m === 'salvos' ? null : 'salvos'))}
                aria-expanded={headerMenu === 'salvos'}
                aria-label={`Personagens salvos (${avatars.length})`}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  headerMenu === 'salvos'
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Salvos</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">{avatars.length}</span>
              </button>
            </AccessibleTooltip>

            {headerMenu === 'salvos' && (
              <div className="absolute right-0 top-full mt-1.5 z-50 w-72 sm:w-80 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--cg-ink)]">
                    Personagens salvos ({avatars.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      handleNewAvatar();
                      setHeaderMenu(null);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--cg-accent-soft)] text-[11px] font-medium text-[var(--cg-accent-text)] hover:brightness-110 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Novo</span>
                  </button>
                </div>

                {avatars.length === 0 ? (
                  <p className="text-[11px] text-[var(--cg-ink-muted)] py-2">
                    Personalize e salve personagens para montar o elenco do seu universo.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 gap-2 max-h-60 overflow-y-auto pr-0.5">
                    {avatars.map((av) => {
                      const active = av.id === selectedId;
                      return (
                        <div
                          key={av.id}
                          className={`group relative rounded-lg border overflow-hidden transition-colors ${
                            active
                              ? 'border-[var(--cg-accent)] ring-1 ring-[var(--cg-accent)]/40'
                              : 'border-[var(--cg-border)] hover:border-[var(--cg-ink-muted)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              loadAvatar(av);
                              setHeaderMenu(null);
                            }}
                            title={av.name}
                            className="block w-full text-left bg-[var(--cg-surface-soft)] cursor-pointer"
                          >
                            <div className="aspect-square overflow-hidden">
                              <AvatarSvg config={av.config} name={av.name} className="w-full h-full block" />
                            </div>
                            <div className="px-1 py-0.5 text-[10px] truncate text-[var(--cg-ink)]">
                              {av.name}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteAvatar(av.id);
                              if (selectedId === av.id) setSelectedId(null);
                            }}
                            title="Excluir avatar"
                            aria-label={`Excluir ${av.name}`}
                            className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/75 text-white/75 hover:text-rose-400 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Export, link note, transparent bg & reset popover (transferred from footer) */}
          <div className="relative shrink-0">
            <AccessibleTooltip content="Exportar, vincular ficha e opções" side="bottom">
              <button
                type="button"
                onClick={() => setHeaderMenu((m) => (m === 'export' ? null : 'export'))}
                aria-expanded={headerMenu === 'export'}
                aria-label="Exportar e opções do personagem"
                className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  headerMenu === 'export'
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)]'
                }`}
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
            </AccessibleTooltip>

            {headerMenu === 'export' && (
              <div className="absolute right-0 top-full mt-1.5 z-50 w-64 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl p-2 space-y-1 text-xs">
                {characterNotes.length > 0 && (
                  <div className="px-2 py-1.5 space-y-1 border-b border-[var(--cg-border)]/70 mb-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                      <Link2 className="w-3 h-3" />
                      Vincular à ficha
                    </span>
                    <select
                      value={linkedNoteId}
                      onChange={(e) => setLinkedNoteId(e.target.value)}
                      aria-label="Vincular à ficha de personagem"
                      className="w-full px-2 py-1 text-xs rounded-md bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                    >
                      <option value="">Sem ficha</option>
                      {characterNotes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.title || 'Sem título'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenu(null);
                    void handleExportPng();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--cg-ink)] hover:bg-white/[0.06] text-left cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--cg-ink-muted)]" />
                  <span>Baixar WebP (1024×1024)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenu(null);
                    handleExportSvg();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--cg-ink)] hover:bg-white/[0.06] text-left cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[var(--cg-ink-muted)]" />
                  <span>Baixar vetor SVG</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenu(null);
                    setPartsModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--cg-ink)] hover:bg-white/[0.06] text-left cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-[var(--cg-ink-muted)]" />
                  <span>Exportar partes separadas</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenu(null);
                    handleExportJson();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--cg-ink)] hover:bg-white/[0.06] text-left cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--cg-ink-muted)]" />
                  <span>Exportar JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenu(null);
                    importRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--cg-ink)] hover:bg-white/[0.06] text-left cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[var(--cg-ink-muted)]" />
                  <span>Importar JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenu(null);
                    void handleCopyCode();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--cg-ink)] hover:bg-white/[0.06] text-left cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[var(--cg-ink-muted)]" />
                  <span>Copiar código JSON</span>
                </button>

                <div className="border-t border-[var(--cg-border)]/70 my-1 pt-1 space-y-1">
                  <label className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--cg-ink)] hover:bg-white/[0.06] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={transparentExport}
                      onChange={(e) => setTransparentExport(e.target.checked)}
                      className="accent-[var(--cg-accent)] rounded"
                    />
                    <span>Fundo transparente</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderMenu(null);
                      commitConfig(createDefaultAvatarConfig());
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 text-left cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurar padrão</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <AccessibleTooltip content="Salvar personagem (Ctrl+S)" side="bottom">
            <button
              type="button"
              onClick={() => {
                setHeaderMenu(null);
                void handleSave();
              }}
              aria-label="Salvar personagem"
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white text-xs font-medium transition-colors shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Salvar</span>
            </button>
          </AccessibleTooltip>
        </div>

        {/* Full Left-Half Interactive Bust Preview Stage */}
        <div
          className="flex-1 flex flex-col min-h-[340px] lg:min-h-0 w-full overflow-hidden"
          onPointerDown={() => {
            if (headerMenu) setHeaderMenu(null);
          }}
        >
          <div
            data-testid="char-preview-box"
            onPointerMove={handleBustPointerMove}
            onPointerUp={handleBustPointerUp}
            onPointerCancel={handleBustPointerUp}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) setActiveSculptPart(null);
            }}
            className={`w-full h-full flex-1 overflow-hidden relative touch-none select-none flex items-center justify-center ${
              isTransparent
                ? 'bg-[repeating-conic-gradient(#1f2430_0%_25%,#141821_0%_50%)] bg-[length:16px_16px]'
                : ''
            }`}
            style={
              !isTransparent
                ? {
                    background: `linear-gradient(155deg, ${config.backdropColorA || '#f3ede0'} 0%, ${config.backdropColorB || '#e7dfd0'} 100%)`,
                  }
                : undefined
            }
          >
            <AvatarCameraStage
              svgRef={svgRef}
              config={config}
              name={name}
              transparent={transparentExport}
              canvasMode={canvasMode}
              onChangeCanvasMode={(m) => {
                setCanvasMode(m);
                if (m === 'posar') setTab('poses');
              }}
              selectedJoint={selectedJoint}
              onSelectJoint={setSelectedJoint}
              onChangeRigPose={(nextPose) => patch({ rigPose: nextPose })}
              selectedAccessory={selectedAccessory}
              onSelectAccessory={setSelectedAccessory}
              onChangeAccessoryTransform={(accId, nextXf, commitHistory) => {
                const nextTransforms = {
                  ...(config.accessoryTransforms || {}),
                  [accId]: nextXf,
                };
                if (commitHistory) {
                  patch({ accessoryTransforms: nextTransforms });
                } else {
                  setConfig((prev) => ({ ...prev, accessoryTransforms: nextTransforms }));
                }
              }}
              onRemoveAccessory={(accId) => {
                const field = EDITABLE_ACCESSORY_SPECS[accId].configField;
                patch({ [field]: 'nenhum' } as Partial<CharacterAvatarConfig>);
                setSelectedAccessory(null);
              }}
              selectedExtraPartId={selectedExtraPartId}
              onSelectExtraPart={setSelectedExtraPartId}
              onChangeExtraPart={(partId, partPatch, commitHistory) => {
                const nextList = (config.extraParts ?? []).map((p) =>
                  p.id === partId ? { ...p, ...partPatch } : p
                );
                if (commitHistory) {
                  patch({ extraParts: nextList });
                } else {
                  setConfig((prev) => ({ ...prev, extraParts: nextList }));
                }
              }}
              onSendToStudio={handleSendToStudio}
              hairDrawConfig={{
                enabled: tab === 'cabelo' && hairCreatorOpen && hairDrawSettings.enabled,
                onCommitStroke: handleCommitHairStroke,
              }}
              sculptInteractive={{
                enabled: canvasMode === 'esculpir',
                toolMode: sculptTool,
                activePart: activeSculptPart,
                hoveredPart: hoveredSculptPart,
                soloHairLayer: tab === 'cabelo' ? hairEditorSubTab : null,
                onHoverPart: setHoveredSculptPart,
                onLineartPointerDown: handleLineartPointerDown,
              }}
            />

            {/* Mobile compact single sculpt-mode toggle (top-left, visible only in Esculpir mode) */}
            {canvasMode === 'esculpir' && (
            <div className="md:hidden absolute top-2 left-2">
              <MobileCompactToggleButton
                testId="mobile-char-sculpt-toggle"
                ariaLabel={`Modo de escultura (atual: ${sculptTool}) — toque para alternar, segure para listar`}
                title={
                  sculptTool === 'deform'
                    ? 'Deformar'
                    : sculptTool === 'move'
                    ? 'Mover'
                    : 'Rotacionar'
                }
                active
                widthClass="w-8"
                inactiveClassName="bg-black/65 border-white/15 text-white hover:bg-black/80"
                icon={sculptTool === 'move' ? Move : sculptTool === 'rotate' ? RotateCw : Hand}
                iconClassName="w-3.5 h-3.5"
                onTap={() =>
                  setSculptTool((cur) =>
                    cur === 'deform' ? 'move' : cur === 'move' ? 'rotate' : 'deform'
                  )
                }
                options={[
                  {
                    id: 'deform',
                    label: 'Deformar',
                    icon: Hand,
                    active: sculptTool === 'deform',
                    onSelect: () => setSculptTool('deform'),
                  },
                  {
                    id: 'move',
                    label: 'Mover',
                    icon: Move,
                    active: sculptTool === 'move',
                    onSelect: () => setSculptTool('move'),
                  },
                  {
                    id: 'rotate',
                    label: 'Rotacionar',
                    icon: RotateCw,
                    active: sculptTool === 'rotate',
                    onSelect: () => setSculptTool('rotate'),
                  },
                ]}
              />
            </div>
            )}

            {/* Desktop top-left fixed 3-mode vertical tool strip: Deformar (Mão), Mover, Rotacionar */}
            {canvasMode === 'esculpir' && (
            <div
              role="toolbar"
              aria-label="Modos de edição direta no busto"
              className="hidden md:flex absolute top-12 left-2.5 flex-col items-center gap-1"
            >
              <AccessibleTooltip
                content="Modo deformar · Puxe cada linha para moldar (Shift espelha)"
                side="right"
              >
                <button
                  type="button"
                  onClick={() => setSculptTool('deform')}
                  aria-label="Modo deformar"
                  aria-pressed={sculptTool === 'deform'}
                  className={`p-1.5 rounded-lg border backdrop-blur-sm transition-colors ${
                    sculptTool === 'deform'
                      ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                      : 'bg-black/55 border-white/15 text-white/80 hover:text-white hover:bg-black/75'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>

              <AccessibleTooltip
                content="Modo mover · Arraste para mudar a posição (Shift espelha)"
                side="right"
              >
                <button
                  type="button"
                  onClick={() => setSculptTool('move')}
                  aria-label="Modo mover"
                  aria-pressed={sculptTool === 'move'}
                  className={`p-1.5 rounded-lg border backdrop-blur-sm transition-colors ${
                    sculptTool === 'move'
                      ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                      : 'bg-black/55 border-white/15 text-white/80 hover:text-white hover:bg-black/75'
                  }`}
                >
                  <Move className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>

              <AccessibleTooltip
                content="Modo rotacionar · Arraste para girar a peça (Shift espelha)"
                side="right"
              >
                <button
                  type="button"
                  onClick={() => setSculptTool('rotate')}
                  aria-label="Modo rotacionar"
                  aria-pressed={sculptTool === 'rotate'}
                  className={`p-1.5 rounded-lg border backdrop-blur-sm transition-colors ${
                    sculptTool === 'rotate'
                      ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                      : 'bg-black/55 border-white/15 text-white/80 hover:text-white hover:bg-black/75'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>
            )}

            {/* Mobile compact view toggle (top-right) */}
            <div className="md:hidden absolute top-2 right-2">
              <MobileCompactToggleButton
                testId="mobile-char-view-toggle"
                ariaLabel="Visualização do retrato — toque para aproximar, segure para opções"
                title={isCloseup ? 'Afastar' : 'Close-up'}
                active={Boolean(config.flipX || isCloseup || transparentExport)}
                activeStyle="soft"
                widthClass="w-8"
                inactiveClassName="bg-black/65 border-white/15 text-white hover:bg-black/80"
                icon={isCloseup ? ZoomOut : ZoomIn}
                iconClassName="w-3.5 h-3.5"
                onTap={toggleCloseup}
                options={[
                  {
                    id: 'closeup',
                    label: isCloseup ? 'Voltar ao busto' : 'Close-up rosto',
                    icon: isCloseup ? ZoomOut : ZoomIn,
                    active: isCloseup,
                    onSelect: toggleCloseup,
                  },
                  {
                    id: 'flip',
                    label: 'Espelhar retrato',
                    icon: FlipHorizontal2,
                    active: Boolean(config.flipX),
                    onSelect: () => patch({ flipX: !config.flipX }),
                  },
                  {
                    id: 'transp',
                    label: 'Fundo transparente',
                    icon: ImageIcon,
                    active: transparentExport,
                    onSelect: () => setTransparentExport((v) => !v),
                  },
                ]}
              />
            </div>

            {/* Desktop floating quick-camera controls */}
            <div className="hidden md:flex absolute top-20 right-2.5 items-center gap-1">
              <AccessibleTooltip content={config.flipX ? 'Desespelhar retrato' : 'Espelhar retrato'} side="bottom">
                <button
                  type="button"
                  onClick={() => patch({ flipX: !config.flipX })}
                  aria-label="Espelhar retrato"
                  className={`p-1.5 rounded-lg border backdrop-blur-sm transition-colors ${
                    config.flipX
                      ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                      : 'bg-black/55 border-white/15 text-white/80 hover:text-white hover:bg-black/75'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content={isCloseup ? 'Voltar ao busto' : 'Close-up no rosto'} side="bottom">
                <button
                  type="button"
                  onClick={toggleCloseup}
                  aria-label={isCloseup ? 'Afastar câmera' : 'Aproximar rosto'}
                  className={`p-1.5 rounded-lg border backdrop-blur-sm transition-colors ${
                    isCloseup
                      ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                      : 'bg-black/55 border-white/15 text-white/80 hover:text-white hover:bg-black/75'
                  }`}
                >
                  {isCloseup ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                </button>
              </AccessibleTooltip>
            </div>

            {activeSculptPart && (
              <div className="absolute bottom-2.5 right-2.5 pointer-events-auto">
                <AccessibleTooltip content="Resetar esta parte (Shift reseta o par)" side="top">
                  <button
                    type="button"
                    aria-label="Resetar parte"
                    onClick={(e) => resetSculptPart(activeSculptPart, e.shiftKey)}
                    className="p-1.5 rounded-lg border border-white/15 bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right: Studio Controls */}
      <div className="flex-1 flex flex-col min-w-0 min-h-[420px] lg:min-h-0 lg:overflow-hidden">
        {/* Compact Single-Line Category Tab Bar (fits all 9 icons on 1 row on mobile) */}
        <div className="px-2 sm:px-3.5 py-1.5 sm:py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between gap-2">
          <div
            data-testid="char-category-tablist"
            className="flex flex-nowrap items-center justify-between sm:justify-start gap-0.5 sm:gap-1 min-w-0 w-full sm:w-auto overflow-x-auto no-scrollbar"
            role="tablist"
            aria-label="Categorias do personagem"
          >
            {TABS.map((t) => {
              const active = tab === t.id;
              const isLocked = t.id !== 'poses' && Boolean(locks[t.id]);
              return (
                <AccessibleTooltip key={t.id} content={t.label} side="bottom">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={t.label}
                    onClick={() => {
                      setTab(t.id);
                      if (t.id === 'poses') {
                        setCanvasMode('posar');
                      }
                      if (t.id === 'cabelo') {
                        setActiveSculptPart(isHairLayerEquipped(hairEditorSubTab) ? hairEditorSubTab : null);
                      }
                    }}
                    className={`relative w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/45'
                        : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] border border-transparent'
                    }`}
                  >
                    {t.renderIcon('w-4 h-4')}
                    {isLocked && (
                      <Lock className="w-2.5 h-2.5 absolute top-0.5 right-0.5 opacity-85" />
                    )}
                  </button>
                </AccessibleTooltip>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <AccessibleTooltip
              content="Modo Multi-Peças: clique em qualquer peça para adicionar quantas quiser (ex: 4 olhos independentes)"
              side="bottom"
            >
              <button
                type="button"
                onClick={() => setMultiPartMode((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                  multiPartMode
                    ? 'border-sky-400/70 bg-sky-500/20 text-sky-200'
                    : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <Plus className="w-3 h-3" />
                <span>Multi-Peças</span>
                {(config.extraParts?.length ?? 0) > 0 && (
                  <span className="px-1 rounded bg-sky-500/30 text-sky-100 text-[10px] font-mono">
                    {config.extraParts?.length}
                  </span>
                )}
              </button>
            </AccessibleTooltip>
            <span className="hidden xl:inline text-[11px] text-[var(--cg-ink-muted)] shrink-0 tabular-nums">
              {totalOptions} peças
            </span>
          </div>
        </div>

        {/* Scrollable options area */}
        <ExtraPartAdderContext.Provider
          value={{
            multiPartMode,
            addExtraPart: (kind, styleId, label, color) => {
              const cur = config.extraParts ?? [];
              const sameKindCount = cur.filter((p) => p.kind === kind).length;
              const offsetStep = sameKindCount % 4;
              const newPart: CharacterExtraPart = {
                id: `ep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                kind,
                styleId,
                label: `${label} #${sameKindCount + 1}`,
                dx: Math.round((offsetStep - 1) * 14),
                dy: Math.floor(sameKindCount / 4) * 14,
                sx: 1,
                sy: 1,
                rot: 0,
                flipX: false,
                color,
                opacity: 1,
                layerOrder: kind === 'hairBack' || kind === 'backAccessory' ? 'back' : 'front',
              };
              patch({ extraParts: [...cur, newPart] });
              setSelectedExtraPartId(newPart.id);
              if (canvasMode !== 'esculpir') setCanvasMode('esculpir');
              onNotify(`Peça "${newPart.label}" adicionada! Arraste no canvas para mover.`);
            },
          }}
        >
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {(multiPartMode || (config.extraParts?.length ?? 0) > 0) && (() => {
            const extraList = config.extraParts ?? [];
            const selectedExtra = extraList.find((p) => p.id === selectedExtraPartId) ?? extraList[extraList.length - 1] ?? null;
            const updateExtra = (id: string, p: Partial<CharacterExtraPart>) => {
              patch({
                extraParts: extraList.map((item) => (item.id === id ? { ...item, ...p } : item)),
              });
            };
            return (
              <section className="p-3 rounded-xl border border-sky-500/40 bg-sky-950/20 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-sky-200 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-sky-400" />
                    <span>Peças Extras ({extraList.length})</span>
                  </div>
                  <span className="text-[10px] text-sky-300/80">
                    {multiPartMode ? 'Modo Multi-Peças ATIVO · clique em qualquer peça abaixo para adicionar' : 'Clique no + de qualquer peça para adicionar'}
                  </span>
                </div>

                {extraList.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {extraList.map((ep) => {
                      const sel = selectedExtra?.id === ep.id;
                      return (
                        <button
                          key={ep.id}
                          type="button"
                          onClick={() => {
                            setSelectedExtraPartId(ep.id);
                            if (canvasMode !== 'esculpir') setCanvasMode('esculpir');
                          }}
                          className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                            sel
                              ? 'border-sky-400 bg-sky-500/25 text-white'
                              : 'border-white/15 bg-slate-900/70 text-slate-300 hover:border-sky-400/50'
                          }`}
                        >
                          {ep.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedExtra && (
                  <div className="pt-2 border-t border-sky-500/25 space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <SliderField
                        label="X"
                        value={selectedExtra.dx}
                        min={-140}
                        max={140}
                        step={1}
                        format={(v) => `${v}px`}
                        onChange={(v) => updateExtra(selectedExtra.id, { dx: v })}
                      />
                      <SliderField
                        label="Y"
                        value={selectedExtra.dy}
                        min={-140}
                        max={200}
                        step={1}
                        format={(v) => `${v}px`}
                        onChange={(v) => updateExtra(selectedExtra.id, { dy: v })}
                      />
                      <SliderField
                        label="Escala"
                        value={selectedExtra.sx}
                        min={0.3}
                        max={2.5}
                        step={0.05}
                        format={(v) => `${Math.round(v * 100)}%`}
                        onChange={(v) => updateExtra(selectedExtra.id, { sx: v, sy: v })}
                      />
                      <SliderField
                        label="Rotação"
                        value={selectedExtra.rot}
                        min={-180}
                        max={180}
                        step={2}
                        format={(v) => `${v}°`}
                        onChange={(v) => updateExtra(selectedExtra.id, { rot: v })}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateExtra(selectedExtra.id, { flipX: !selectedExtra.flipX })}
                        className={`px-2 py-1 rounded-lg border text-[11px] cursor-pointer ${
                          selectedExtra.flipX
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-white/15 bg-slate-900 text-slate-300'
                        }`}
                      >
                        Espelhar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateExtra(selectedExtra.id, {
                            layerOrder: selectedExtra.layerOrder === 'back' ? 'front' : 'back',
                          })
                        }
                        className="px-2 py-1 rounded-lg border border-white/15 bg-slate-900 text-[11px] text-slate-300 cursor-pointer"
                      >
                        Camada: {selectedExtra.layerOrder === 'back' ? 'Trás' : 'Frente'}
                      </button>
                      <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/15 bg-slate-900 text-[11px] text-slate-300 cursor-pointer">
                        <span>Cor</span>
                        <input
                          type="color"
                          value={selectedExtra.color || '#ec4899'}
                          onChange={(e) => updateExtra(selectedExtra.id, { color: e.target.value })}
                          className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const clone: CharacterExtraPart = {
                            ...selectedExtra,
                            id: `ep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                            label: `${selectedExtra.label.replace(/\s+#\d+$/, '')} #${extraList.length + 1}`,
                            dx: selectedExtra.dx + 14,
                            dy: selectedExtra.dy + 8,
                          };
                          patch({ extraParts: [...extraList, clone] });
                          setSelectedExtraPartId(clone.id);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-[11px] text-emerald-200 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Duplicar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = extraList.filter((item) => item.id !== selectedExtra.id);
                          patch({ extraParts: next });
                          setSelectedExtraPartId(next[next.length - 1]?.id ?? null);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-500/40 bg-rose-500/15 text-[11px] text-rose-200 cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remover</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            );
          })()}
          {tab === 'corpo' && (
            <>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)]">
                {[
                  { id: 'estrutura' as const, label: 'Estrutura & Pele' },
                  { id: 'anatomia' as const, label: 'Torso, Pernas & Mãos' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setCorpoSubTab(sub.id)}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      corpoSubTab === sub.id
                        ? 'bg-[#EF4444] text-white'
                        : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
              {corpoSubTab === 'anatomia' ? (
                <div className="space-y-4">
                  <OptionSection
                    title="Formato do Torso"
                    options={AVATAR_TORSO_SHAPES}
                    value={resolvedConfig.torsoShape || 'padrao'}
                    onChange={(v) => patch({ torsoShape: v })}
                    columns={3}
                  />
                  <OptionSection
                    title="Formato da Pélvis"
                    options={AVATAR_PELVIS_SHAPES}
                    value={resolvedConfig.pelvisShape || 'padrao'}
                    onChange={(v) => patch({ pelvisShape: v })}
                    columns={4}
                  />
                  <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <SliderField
                      label="Largura do Torso"
                      value={resolvedConfig.torsoWidth ?? 1}
                      min={0.82}
                      max={1.22}
                      step={0.02}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => patch({ torsoWidth: v })}
                    />
                    <SliderField
                      label="Largura do Quadril"
                      value={resolvedConfig.hipWidth ?? 1}
                      min={0.82}
                      max={1.25}
                      step={0.02}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => patch({ hipWidth: v })}
                    />
                    <SliderField
                      label="Comprimento dos Braços"
                      value={resolvedConfig.armLength ?? 1}
                      min={0.85}
                      max={1.16}
                      step={0.02}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => patch({ armLength: v })}
                    />
                    <SliderField
                      label="Tamanho das Mãos"
                      value={resolvedConfig.handSize ?? 1}
                      min={0.8}
                      max={1.24}
                      step={0.02}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => patch({ handSize: v })}
                    />
                    <SliderField
                      label="Comprimento das Pernas"
                      value={resolvedConfig.legLength ?? 1}
                      min={0.85}
                      max={1.16}
                      step={0.02}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => patch({ legLength: v })}
                    />
                    <SliderField
                      label="Espessura das Pernas"
                      value={resolvedConfig.legThickness ?? 1}
                      min={0.8}
                      max={1.25}
                      step={0.02}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => patch({ legThickness: v })}
                    />
                  </section>
                  <OptionSection
                    title="Estilo dos Pés"
                    options={AVATAR_FOOT_STYLES}
                    value={resolvedConfig.footwear || resolvedConfig.footStyle || 'tenis'}
                    onChange={(v) => patch({ footStyle: v, footwear: v })}
                    thumbKind="footwear"
                    previewColors={previewColors}
                    columns={3}
                  />
                  {/* Articulated Prosthetics (Inclusividade) */}
                  <section className="space-y-2 p-2.5 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)]">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-medium text-[var(--cg-ink)]">Próteses Articuladas</h3>
                      <input
                        type="color"
                        aria-label="Cor da prótese"
                        value={config.prostheticColor || '#94a3b8'}
                        onChange={(e) => patch({ prostheticColor: e.target.value })}
                        className="w-6 h-5 rounded border border-[var(--cg-border)] bg-transparent cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['prostheticLeftArm', 'Braço Esq.'],
                          ['prostheticRightArm', 'Braço Dir.'],
                          ['prostheticLeftLeg', 'Perna Esq.'],
                          ['prostheticRightLeg', 'Perna Dir.'],
                        ] as const
                      ).map(([field, lbl]) => (
                        <label key={field} className="space-y-1">
                          <span className="text-[10px] text-[var(--cg-ink-muted)]">{lbl}</span>
                          <select
                            value={(config[field] as string) || 'nenhuma'}
                            onChange={(e) =>
                              patch({ [field]: e.target.value } as Partial<CharacterAvatarConfig>)
                            }
                            className="w-full text-[11px] px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                          >
                            {AVATAR_PROSTHETIC_STYLES.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  </section>
                </div>
              ) : (
                <>
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <SliderField
                  label="Espessura da linha"
                  value={config.outlineWidth ?? 2.2}
                  min={0}
                  max={4.0}
                  step={0.1}
                  format={(v) => `${v.toFixed(1)}px`}
                  onChange={(v) => patch({ outlineWidth: v })}
                />
                <SliderField
                  label="Intensidade das sombras"
                  value={config.shadowIntensity ?? 0.42}
                  min={0}
                  max={1}
                  step={0.02}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => patch({ shadowIntensity: v })}
                />
              </section>
              <OptionSection
                title="Porte físico"
                options={AVATAR_BODY_TYPES}
                value={config.bodyType || 'padrao'}
                onChange={(v) =>
                  patchAndUnhide('body', { bodyType: v as CharacterAvatarConfig['bodyType'] })
                }
                columns={4}
                isHidden={isPartHidden('body')}
                onToggleHidden={() => toggleHidePart('body')}
              />
              <OptionSection
                title="Orelhas"
                options={AVATAR_EARS}
                value={config.ears}
                onChange={(v) => patchAndUnhide('ears', { ears: v })}
                thumbKind="ears"
                previewColors={previewColors}
                isHidden={isPartHidden('ears')}
                onToggleHidden={() => toggleHidePart('ears')}
              />
              </>
              )}

              <section data-testid="char-section-skin" className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-medium text-[var(--cg-ink-muted)]">Tom de pele</h3>
                  <ColorTriggerChip
                    label="Personalizar"
                    value={config.skinColor}
                    open={openInlinePicker === 'skin'}
                    onClick={() => toggleInlinePicker('skin')}
                  />
                </div>
                {openInlinePicker === 'skin' && (
                  <div
                    data-testid="char-triangle-skin"
                    className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80"
                  >
                    <ChromaticTrianglePicker
                      color={config.skinColor}
                      onChange={(v) => patch({ skinColor: v, skinShadeColor: '' })}
                      size={168}
                      swatches={[]}
                      compact
                      hideNativePicker
                    />
                  </div>
                )}
                <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5">
                  {SKIN_PALETTE.map((tone) => {
                    const selected = config.skinColor.toLowerCase() === tone.skin.toLowerCase();
                    return (
                      <AccessibleTooltip key={tone.skin} content={tone.label} side="top">
                        <button
                          type="button"
                          onClick={() => patch({ skinColor: tone.skin, skinShadeColor: tone.shade })}
                          aria-label={`Tom de pele ${tone.label}`}
                          className={`relative aspect-square w-full rounded-md border overflow-hidden transition-colors cursor-pointer bg-[#0B0D11] ${
                            selected
                              ? 'border-red-600 ring-1 ring-red-600'
                              : 'border-[#1F242D] hover:border-[#3A4252]'
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="w-full h-full block">
                            <rect width="24" height="24" fill={tone.skin} />
                            <polygon points="24,0 24,24 0,24" fill={tone.shade} opacity="0.55" />
                          </svg>
                          {selected && (
                            <Check className="w-3 h-3 text-white drop-shadow absolute inset-0 m-auto" />
                          )}
                        </button>
                      </AccessibleTooltip>
                    );
                  })}
                </div>
              </section>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      jawWidth: 0,
                      faceLength: 0,
                      headScale: 1,
                      bodyScale: 1,
                      eyeScale: 1,
                      eyeSpacing: 0,
                      noseScale: 1,
                      mouthScale: 1,
                      sculptOffsets: {},
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink-muted)] hover:text-white transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Resetar proporções</span>
                </button>
              </div>

              <section className="grid grid-cols-1 gap-3.5">
                <SliderField
                  label="Rubor nas bochechas"
                  value={config.blushIntensity}
                  min={0}
                  max={0.85}
                  step={0.05}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => patch({ blushIntensity: v })}
                />
              </section>

              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <ColorTriggerChip
                    label="Cor do rubor"
                    value={config.blushColor}
                    open={openInlinePicker === 'blush'}
                    onClick={() => toggleInlinePicker('blush')}
                  />
                  <ColorTriggerChip
                    label="Cor do contorno"
                    value={config.outlineColor}
                    open={openInlinePicker === 'outline'}
                    onClick={() => toggleInlinePicker('outline')}
                  />
                </div>
                {openInlinePicker === 'blush' && (
                  <div className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80">
                    <ChromaticTrianglePicker
                      color={config.blushColor}
                      onChange={(v) => patch({ blushColor: v })}
                      size={168}
                      swatches={[]}
                      compact
                      hideNativePicker
                    />
                  </div>
                )}
                {openInlinePicker === 'outline' && (
                  <div className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80">
                    <ChromaticTrianglePicker
                      color={config.outlineColor}
                      onChange={(v) => patch({ outlineColor: v })}
                      size={168}
                      swatches={[]}
                      compact
                      hideNativePicker
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'cabelo' && (() => {
            const activeHairLayer = hairEditorSubTab;
            const activeHairLayerMeta =
              HAIR_LAYER_TABS.find((l) => l.id === activeHairLayer) || HAIR_LAYER_TABS[0];
            const activeHairLayerEquipped = isHairLayerEquipped(activeHairLayer);
            const activeLayerTf = config.layerTransforms?.[activeHairLayerMeta.layerKey];
            const activeHairSculpt = config.sculptOffsets?.[activeHairLayer];
            const activeLayerHasEdits = Boolean(
              (activeHairSculpt &&
                ((activeHairSculpt.dx ?? 0) !== 0 ||
                  (activeHairSculpt.dy ?? 0) !== 0 ||
                  (activeHairSculpt.sx ?? 1) !== 1 ||
                  (activeHairSculpt.sy ?? 1) !== 1 ||
                  (activeHairSculpt.rot ?? 0) !== 0)) ||
                (activeLayerTf &&
                  ((activeLayerTf.dx ?? 0) !== 0 ||
                    (activeLayerTf.dy ?? 0) !== 0 ||
                    (activeLayerTf.scale ?? 1) !== 1 ||
                    (activeLayerTf.rotate ?? 0) !== 0 ||
                    (activeLayerTf.skewX ?? 0) !== 0 ||
                    Boolean(activeLayerTf.mirror)))
            );

            const applyHairOption = (
              partId: HairLayerPartId,
              value: string,
              patchObj: Partial<CharacterAvatarConfig>
            ) => {
              patchAndUnhide(partId, patchObj);
              if (value && value !== 'nenhum') {
                setActiveSculptPart(partId);
              } else if (activeSculptPart === partId) {
                setActiveSculptPart(null);
              }
            };

            return (
              <>
                {/* Custom Hair Creator Toggle + Collapsible Fine-Tune Drawer */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setHairCreatorOpen((v) => {
                        if (v) setHairDrawSettings((d) => ({ ...d, enabled: false }));
                        return !v;
                      });
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      hairCreatorOpen
                        ? 'bg-[#EF4444] border-[#EF4444] text-white shadow-xs'
                        : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[#EF4444]/60'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{hairCreatorOpen ? 'Fechar Criador de Cabelo' : 'Criar / Montar Cabelo'}</span>
                  </button>
                </div>

                {hairCreatorOpen && (
                  <AvatarHairCreatorPanel
                    config={config}
                    drawSettings={hairDrawSettings}
                    onChangeDrawSettings={setHairDrawSettings}
                    onPatchConfig={patch}
                  />
                )}

                <AvatarFineTuneDrawer scope="cabelo" config={config} onPatchConfig={patch} />

                {/* 4 Hair Layer Tabs (Cor tab removed & distributed across layers) */}
                <div
                  role="tablist"
                  aria-label="Camadas do cabelo"
                  data-testid="char-hair-layer-tabs"
                  className="grid grid-cols-4 gap-1 p-1 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/70"
                >
                  {HAIR_LAYER_TABS.map((layer) => {
                    const active = hairEditorSubTab === layer.id;
                    const equipped = isHairLayerEquipped(layer.id);
                    const layerHidden = isPartHidden(layer.id);
                    return (
                      <button
                        key={layer.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => selectHairSubTab(layer.id)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border border-[var(--cg-accent)]/45'
                            : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] border border-transparent'
                        }`}
                      >
                        <span className={`truncate ${layerHidden ? 'line-through opacity-60' : ''}`}>
                          {layer.label}
                        </span>
                        {equipped && !layerHidden && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              active ? 'bg-[var(--cg-accent)]' : 'bg-[var(--cg-ink-muted)]/60'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Focused layer quick bar */}
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/45">
                  <span className="text-[11px] text-[var(--cg-ink-muted)] truncate">
                    {activeHairLayerEquipped
                      ? `Editando somente ${activeHairLayerMeta.label} no busto`
                      : `Escolha um estilo de ${activeHairLayerMeta.label.toLowerCase()} abaixo`}
                  </span>
                  {activeHairLayerEquipped && (
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cg-ink-muted)] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(activeLayerTf?.mirror)}
                          onChange={(e) =>
                            patchLayerTransform(activeHairLayerMeta.layerKey, {
                              mirror: e.target.checked,
                            })
                          }
                          className="accent-[var(--cg-accent)]"
                        />
                        <span>Espelhar</span>
                      </label>
                      {activeLayerHasEdits && (
                        <button
                          type="button"
                          onClick={() => resetSculptPart(activeHairLayer, false)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--cg-border)] text-[10px] text-[var(--cg-ink-muted)] hover:text-white"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Zerar</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {hairEditorSubTab === 'hair_back' && (
                  <>
                    <ColorPaletteSection
                      title="Cor Base do Cabelo"
                      colors={HAIR_PALETTE}
                      value={config.hairColor}
                      onChange={(v) =>
                        patch({
                          hairColor: v,
                          eyebrowColor:
                            config.eyebrowColor === config.hairColor ? v : config.eyebrowColor,
                          facialHairColor:
                            config.facialHairColor === config.hairColor ? v : config.facialHairColor,
                        })
                      }
                    />
                    <SliderField
                      label="Altura geral do cabelo"
                      value={config.hairOffsetY}
                      min={-12}
                      max={12}
                      step={1}
                      onChange={(v) => patch({ hairOffsetY: v })}
                    />
                    <HairOrganizedPicker
                      title="Traseiro (Volume & Comprimento)"
                      options={AVATAR_HAIR_BACK}
                      value={config.hairBack}
                      onChange={(v) => applyHairOption('hair_back', v, { hairBack: v })}
                      thumbKind="hairBack"
                      previewColors={previewColors}
                      typeFilter={hairTypeFilter}
                      onTypeFilterChange={setHairTypeFilter}
                      lengthFilter={hairLengthFilter}
                      onLengthFilterChange={setHairLengthFilter}
                      isHidden={isPartHidden('hair_back')}
                      onToggleHidden={() => toggleHidePart('hair_back')}
                    />
                  </>
                )}

                {hairEditorSubTab === 'hair_side' && (
                  <>
                    <OptionSection
                      title="Mecha extra / grisalho"
                      thumbKind="hairStreak"
                      previewColors={previewColors}
                      options={AVATAR_HAIR_STREAKS}
                      value={config.hairStreak || 'nenhum'}
                      onChange={(v) => patchAndUnhide('hair_streak', { hairStreak: v })}
                      isHidden={isPartHidden('hair_streak')}
                      onToggleHidden={() => toggleHidePart('hair_streak')}
                      colorPicker={
                        config.hairStreak && config.hairStreak !== 'nenhum'
                          ? {
                              label: 'Cor da mecha',
                              value:
                                config.hairStreakColor ||
                                config.hairSecondaryColor ||
                                config.hairTipColor,
                              onChange: (v) => patch({ hairStreakColor: v }),
                            }
                          : undefined
                      }
                    />
                    <HairOrganizedPicker
                      title="Mechas Laterais"
                      options={AVATAR_HAIR_SIDE}
                      value={config.hairSide}
                      onChange={(v) => applyHairOption('hair_side', v, { hairSide: v })}
                      thumbKind="hairSide"
                      previewColors={previewColors}
                      typeFilter={hairTypeFilter}
                      onTypeFilterChange={setHairTypeFilter}
                      lengthFilter={hairLengthFilter}
                      onLengthFilterChange={setHairLengthFilter}
                      isHidden={isPartHidden('hair_side')}
                      onToggleHidden={() => toggleHidePart('hair_side')}
                    />
                  </>
                )}

                {hairEditorSubTab === 'hair_front' && (
                  <>
                    {/* Dual Hair Coloring & Painting distributed to Franja */}
                    <section className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/50 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--cg-ink)]">
                          Coloração Dupla &amp; Pintura
                        </span>
                        <ColorTriggerChip
                          label="Cor Secundária"
                          value={config.hairSecondaryColor || config.hairTipColor || '#5ca9d6'}
                          open={openInlinePicker === 'hair_secondary'}
                          onClick={() => toggleInlinePicker('hair_secondary')}
                        />
                      </div>
                      {openInlinePicker === 'hair_secondary' && (
                        <div className="p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80">
                          <ChromaticTrianglePicker
                            color={config.hairSecondaryColor || config.hairTipColor || '#5ca9d6'}
                            onChange={(v) =>
                              patch({
                                hairSecondaryColor: v,
                                hairTipColor: v,
                                hairStreakColor: v,
                                hairColorMode:
                                  (config.hairColorMode || 'solido') === 'solido'
                                    ? 'ombre'
                                    : config.hairColorMode,
                                hairUseGradient:
                                  (config.hairColorMode || 'solido') === 'solido' ||
                                  config.hairColorMode === 'ombre',
                              })
                            }
                            size={168}
                            swatches={[]}
                            compact
                            hideNativePicker
                          />
                        </div>
                      )}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                        {AVATAR_HAIR_COLOR_MODES.map((m) => {
                          const active =
                            (config.hairColorMode ||
                              (config.hairUseGradient ? 'ombre' : 'solido')) === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                patch({
                                  hairColorMode: m.id as CharacterAvatarConfig['hairColorMode'],
                                  hairUseGradient: m.id === 'ombre',
                                })
                              }
                              className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium truncate transition-colors cursor-pointer ${
                                active
                                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                                  : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:border-[var(--cg-ink-muted)]'
                              }`}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                    <HairOrganizedPicker
                      title="Franja Frontal"
                      options={AVATAR_HAIR_FRONT}
                      value={config.hairFront}
                      onChange={(v) => applyHairOption('hair_front', v, { hairFront: v })}
                      thumbKind="hairFront"
                      previewColors={previewColors}
                      typeFilter={hairTypeFilter}
                      onTypeFilterChange={setHairTypeFilter}
                      lengthFilter={hairLengthFilter}
                      onLengthFilterChange={setHairLengthFilter}
                      isHidden={isPartHidden('hair_front')}
                      onToggleHidden={() => toggleHidePart('hair_front')}
                    />
                  </>
                )}

                {hairEditorSubTab === 'hair_top' && (
                  <>
                    <SliderField
                      label="Brilho do cabelo"
                      value={config.hairShine ?? 0}
                      min={0}
                      max={1}
                      step={0.05}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => patch({ hairShine: v })}
                    />
                    <HairOrganizedPicker
                      title="Topo / Coques / Puffs / Ahoge"
                      options={AVATAR_HAIR_AHOGE}
                      value={config.hairTop || config.hairAhoge}
                      onChange={(v) => applyHairOption('hair_top', v, { hairTop: v, hairAhoge: v })}
                      thumbKind="hairAhoge"
                      previewColors={previewColors}
                      typeFilter={hairTypeFilter}
                      onTypeFilterChange={setHairTypeFilter}
                      lengthFilter={hairLengthFilter}
                      onLengthFilterChange={setHairLengthFilter}
                      isHidden={isPartHidden('hair_top')}
                      onToggleHidden={() => toggleHidePart('hair_top')}
                    />
                  </>
                )}
              </>
            );
          })()}

          {tab === 'hibrido' && (
            <>
              <OptionSection
                title="Orelhas (Humanas, Elfo, Animais & Híbridas)"
                options={AVATAR_EARS}
                value={config.ears}
                onChange={(v) => patchAndUnhide('ears', { ears: v })}
                thumbKind="ears"
                previewColors={previewColors}
                isHidden={isPartHidden('ears')}
                onToggleHidden={() => toggleHidePart('ears')}
              />
              <OptionSection
                title="Chifres, Galhadas, Auréola & Coroas"
                extraKind="hybridHorns"
                thumbKind="hybridHorns"
                previewColors={previewColors}
                options={AVATAR_HYBRID_HORNS}
                value={config.hybridHorns || 'nenhum'}
                onChange={(v) => patchAndUnhide('hybrid_horns', { hybridHorns: v })}
                isHidden={isPartHidden('hybrid_horns')}
                onToggleHidden={() => toggleHidePart('hybrid_horns')}
                colorPicker={
                  config.hybridHorns && config.hybridHorns !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.hybridHornsColor || '#d4ad55',
                        onChange: (v) => patch({ hybridHornsColor: v }),
                      }
                    : undefined
                }
              />
              <OptionSection
                title="Asas & Plumas de Ombro (Busto)"
                extraKind="hybridWings"
                thumbKind="hybridWings"
                previewColors={previewColors}
                options={AVATAR_HYBRID_WINGS}
                value={config.hybridWings || 'nenhum'}
                onChange={(v) => patchAndUnhide('hybrid_wings', { hybridWings: v })}
                isHidden={isPartHidden('hybrid_wings')}
                onToggleHidden={() => toggleHidePart('hybrid_wings')}
                colorPicker={
                  config.hybridWings && config.hybridWings !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.hybridWingsColor || '#f0ede6',
                        onChange: (v) => patch({ hybridWingsColor: v }),
                      }
                    : undefined
                }
              />
              <OptionSection
                title="Marcas Místicas & Olhos Extras"
                extraKind="hybridMark"
                thumbKind="hybridMark"
                previewColors={previewColors}
                options={AVATAR_HYBRID_MARKS}
                value={config.hybridMark || 'nenhum'}
                onChange={(v) => patchAndUnhide('hybrid_marks', { hybridMark: v })}
                isHidden={isPartHidden('hybrid_marks')}
                onToggleHidden={() => toggleHidePart('hybrid_marks')}
                colorPicker={
                  config.hybridMark && config.hybridMark !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.hybridMarkColor || '#7dd3fc',
                        onChange: (v) => patch({ hybridMarkColor: v }),
                      }
                    : undefined
                }
              />
              <OptionSection
                title="Presas & Caninos"
                thumbKind="hybridFangs"
                previewColors={previewColors}
                options={AVATAR_HYBRID_FANGS}
                value={config.hybridFangs || 'nenhum'}
                onChange={(v) =>
                  patchAndUnhide('hybrid_fangs', {
                    hybridFangs: v as CharacterAvatarConfig['hybridFangs'],
                  })
                }
                columns={3}
                isHidden={isPartHidden('hybrid_fangs')}
                onToggleHidden={() => toggleHidePart('hybrid_fangs')}
              />
              <OptionSection
                title="Caudas Híbridas"
                thumbKind="hybridTail"
                previewColors={previewColors}
                options={AVATAR_HYBRID_TAILS}
                value={resolvedConfig.hybridTail || 'nenhum'}
                onChange={(v) => patch({ hybridTail: v })}
                columns={4}
                colorPicker={
                  resolvedConfig.hybridTail && resolvedConfig.hybridTail !== 'nenhum'
                    ? {
                        label: 'Cor da cauda',
                        value: resolvedConfig.hybridTailColor || resolvedConfig.hairColor || '#f59e0b',
                        onChange: (v) => patch({ hybridTailColor: v }),
                      }
                    : undefined
                }
              />
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-medium text-[var(--cg-ink-muted)]">
                    Tons de Pele Fantásticos
                  </h3>
                  <ColorTriggerChip
                    label="Personalizar"
                    value={config.skinColor}
                    open={openInlinePicker === 'skin_fantasy'}
                    onClick={() => toggleInlinePicker('skin_fantasy')}
                  />
                </div>
                {openInlinePicker === 'skin_fantasy' && (
                  <div className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80">
                    <ChromaticTrianglePicker
                      color={config.skinColor}
                      onChange={(v) => patch({ skinColor: v, skinShadeColor: '' })}
                      size={168}
                      swatches={[]}
                      compact
                      hideNativePicker
                    />
                  </div>
                )}
                <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                  {SKIN_PALETTE.filter((t) => t.fantasy).map((tone) => {
                    const selected = config.skinColor.toLowerCase() === tone.skin.toLowerCase();
                    return (
                      <AccessibleTooltip key={tone.skin} content={tone.label} side="top">
                        <button
                          type="button"
                          onClick={() => patch({ skinColor: tone.skin, skinShadeColor: tone.shade })}
                          aria-label={`Pele fantástica ${tone.label}`}
                          className={`relative aspect-square w-full rounded-md border overflow-hidden transition-transform ${
                            selected
                              ? 'border-[var(--cg-accent)] scale-105 ring-2 ring-[var(--cg-accent)]/40'
                              : 'border-[var(--cg-border)] hover:scale-105'
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="w-full h-full block">
                            <rect width="24" height="24" fill={tone.skin} />
                            <polygon points="24,0 24,24 0,24" fill={tone.shade} opacity="0.55" />
                          </svg>
                          {selected && (
                            <Check className="w-3 h-3 text-white drop-shadow absolute inset-0 m-auto" />
                          )}
                        </button>
                      </AccessibleTooltip>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {tab === 'rosto' && (
            <>
              <AvatarFineTuneDrawer scope="rosto" config={config} onPatchConfig={patch} />

              {/* 1-click Expression presets */}
              <section className="space-y-2">
                <h3 className="text-xs font-medium text-[var(--cg-ink-muted)] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[var(--cg-accent-text)]" />
                  <span>Expressões rápidas</span>
                </h3>
                <div className="grid grid-cols-4 gap-1.5">
                  {EXPRESSION_PRESETS.map((exp) => (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => patch(exp.patch)}
                      className="px-2 py-1.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[11px] font-medium text-[var(--cg-ink)] hover:border-[var(--cg-accent)] hover:bg-[var(--cg-accent-soft)] hover:text-[var(--cg-accent-text)] transition-colors"
                    >
                      {exp.label}
                    </button>
                  ))}
                </div>
              </section>

              <OptionSection
                title="Olhos"
                options={AVATAR_EYES}
                value={config.eyes}
                onChange={(v) => patchAndUnhide('eyes', { eyes: v })}
                thumbKind="eyes"
                previewColors={previewColors}
                isHidden={isPartHidden('eyes')}
                onToggleHidden={() => toggleHidePart('eyes')}
              />
              <OptionSection
                title="Direção do olhar"
                options={AVATAR_EYE_GAZES}
                value={config.eyeGaze || 'centro'}
                onChange={(v) => patch({ eyeGaze: v as CharacterAvatarConfig['eyeGaze'] })}
                columns={5}
              />
              <OptionSection
                title="Pupila"
                options={AVATAR_PUPILS}
                value={config.pupil}
                onChange={(v) => patch({ pupil: v })}
                thumbKind="pupil"
                previewColors={previewColors}
              />

              <ColorPaletteSection
                title={config.heterochromia ? 'Cor do olho esquerdo' : 'Cor dos olhos'}
                colors={EYE_PALETTE}
                value={config.eyeColorLeft}
                onChange={(v) => patch({ eyeColorLeft: v })}
                rightSlot={
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cg-ink-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.heterochromia}
                      onChange={(e) => patch({ heterochromia: e.target.checked })}
                      className="accent-[var(--cg-accent)]"
                    />
                    <span>Heterocromia</span>
                  </label>
                }
              />
              {config.heterochromia && (
                <ColorPaletteSection
                  title="Cor do olho direito"
                  colors={EYE_PALETTE}
                  value={config.eyeColorRight}
                  onChange={(v) => patch({ eyeColorRight: v })}
                />
              )}

              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SliderField
                  label="Tamanho dos olhos"
                  value={config.eyeScale}
                  min={0.78}
                  max={1.26}
                  step={0.02}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => patch({ eyeScale: v })}
                />
                <SliderField
                  label="Distância dos olhos"
                  value={config.eyeSpacing}
                  min={-12}
                  max={14}
                  step={1}
                  onChange={(v) => patch({ eyeSpacing: v })}
                />
                <SliderField
                  label="Altura dos olhos"
                  value={config.eyeOffsetY}
                  min={-10}
                  max={10}
                  step={1}
                  onChange={(v) => patch({ eyeOffsetY: v })}
                />
                <SliderField
                  label="Inclinação dos olhos"
                  value={config.eyeTilt}
                  min={-12}
                  max={12}
                  step={1}
                  format={(v) => `${v}°`}
                  onChange={(v) => patch({ eyeTilt: v })}
                />
              </section>

              <OptionSection
                title="Sobrancelhas"
                options={AVATAR_EYEBROWS}
                value={config.eyebrows}
                onChange={(v) => patchAndUnhide('eyebrows', { eyebrows: v })}
                thumbKind="eyebrows"
                previewColors={previewColors}
                isHidden={isPartHidden('eyebrows')}
                onToggleHidden={() => toggleHidePart('eyebrows')}
                colorPicker={{
                  label: 'Cor',
                  value: config.eyebrowColor,
                  onChange: (v) => patch({ eyebrowColor: v }),
                }}
              />
              <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <SliderField
                  label="Posição Y sobrancelhas"
                  value={config.eyebrowOffsetY}
                  min={-10}
                  max={10}
                  step={1}
                  onChange={(v) => patch({ eyebrowOffsetY: v })}
                />
                <SliderField
                  label="Escala sobrancelhas"
                  value={config.eyebrowScale ?? 1}
                  min={0.75}
                  max={1.28}
                  step={0.02}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => patch({ eyebrowScale: v })}
                />
                <SliderField
                  label="Inclinação sobrancelhas"
                  value={config.eyebrowTilt ?? 0}
                  min={-14}
                  max={14}
                  step={1}
                  format={(v) => `${v}°`}
                  onChange={(v) => patch({ eyebrowTilt: v })}
                />
              </section>

              <OptionSection
                title="Nariz"
                options={AVATAR_NOSES}
                value={config.nose}
                onChange={(v) => patchAndUnhide('nose', { nose: v })}
                thumbKind="nose"
                previewColors={previewColors}
                isHidden={isPartHidden('nose')}
                onToggleHidden={() => toggleHidePart('nose')}
              />
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SliderField
                  label="Tamanho do nariz"
                  value={config.noseScale ?? 1}
                  min={0.76}
                  max={1.28}
                  step={0.02}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => patch({ noseScale: v })}
                />
                <SliderField
                  label="Altura do nariz"
                  value={config.noseOffsetY ?? 0}
                  min={-8}
                  max={10}
                  step={1}
                  onChange={(v) => patch({ noseOffsetY: v })}
                />
              </section>

              <OptionSection
                title="Boca e lábios"
                options={AVATAR_MOUTHS}
                value={config.mouth}
                onChange={(v) => patchAndUnhide('mouth', { mouth: v })}
                thumbKind="mouth"
                previewColors={previewColors}
                isHidden={isPartHidden('mouth')}
                onToggleHidden={() => toggleHidePart('mouth')}
              />
              <ColorPaletteSection
                title="Cor dos lábios / batom"
                colors={LIP_PALETTE}
                value={config.mouthColor}
                onChange={(v) => patch({ mouthColor: v })}
              />
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SliderField
                  label="Posição Y boca"
                  value={config.mouthOffsetY}
                  min={-8}
                  max={10}
                  step={1}
                  onChange={(v) => patch({ mouthOffsetY: v })}
                />
                <SliderField
                  label="Escala boca"
                  value={config.mouthScale ?? 1}
                  min={0.76}
                  max={1.3}
                  step={0.02}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => patch({ mouthScale: v })}
                />
                <SliderField
                  label="Inclinação boca"
                  value={config.mouthTilt ?? 0}
                  min={-14}
                  max={14}
                  step={1}
                  format={(v) => `${v}°`}
                  onChange={(v) => patch({ mouthTilt: v })}
                />
                <SliderField
                  label="Intensidade lábios"
                  value={config.lipIntensity ?? 0.08}
                  min={0}
                  max={1}
                  step={0.04}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => patch({ lipIntensity: v })}
                />
              </section>
            </>
          )}

          {tab === 'detalhes' && (
            <>
              <OptionSection
                title="Barba e bigode"
                extraKind="facialHair"
                thumbKind="facialHair"
                previewColors={previewColors}
                options={AVATAR_FACIAL_HAIR}
                value={config.facialHair || 'nenhum'}
                onChange={(v) => patchAndUnhide('facial_hair', { facialHair: v })}
                isHidden={isPartHidden('facial_hair')}
                onToggleHidden={() => toggleHidePart('facial_hair')}
                colorPicker={
                  config.facialHair && config.facialHair !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.facialHairColor || config.hairColor,
                        onChange: (v) => patch({ facialHairColor: v }),
                      }
                    : undefined
                }
              />

              <OptionSection
                title="Maquiagem / pintura facial"
                extraKind="makeup"
                thumbKind="makeup"
                previewColors={previewColors}
                options={AVATAR_MAKEUP}
                value={config.makeup || 'nenhum'}
                onChange={(v) => patchAndUnhide('makeup', { makeup: v })}
                isHidden={isPartHidden('makeup')}
                onToggleHidden={() => toggleHidePart('makeup')}
                colorPicker={
                  config.makeup && config.makeup !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.makeupColor || '#241b24',
                        onChange: (v) => patch({ makeupColor: v }),
                      }
                    : undefined
                }
              />
              {config.makeup && config.makeup !== 'nenhum' && (
                <SliderField
                  label="Intensidade da maquiagem"
                  value={config.makeupIntensity ?? 0.5}
                  min={0.15}
                  max={1}
                  step={0.05}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => patch({ makeupIntensity: v })}
                />
              )}

              <OptionSection
                title="Marca principal (cicatriz, runa, vitiligo)"
                thumbKind="faceMark"
                previewColors={previewColors}
                options={AVATAR_FACE_MARKS}
                value={config.faceMark}
                onChange={(v) => patchAndUnhide('face_mark', { faceMark: v })}
                isHidden={isPartHidden('face_mark')}
                onToggleHidden={() => toggleHidePart('face_mark')}
                colorPicker={
                  config.faceMark !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.faceMarkColor,
                        onChange: (v) => patch({ faceMarkColor: v }),
                      }
                    : undefined
                }
              />

              <OptionSection
                title="Detalhe extra (rubor, sardas, piercings)"
                options={AVATAR_FACE_DETAILS}
                value={config.faceDetail || 'nenhum'}
                onChange={(v) => patchAndUnhide('face_detail', { faceDetail: v })}
                thumbKind="faceDetail"
                previewColors={previewColors}
                isHidden={isPartHidden('face_detail')}
                onToggleHidden={() => toggleHidePart('face_detail')}
                colorPicker={
                  config.faceDetail && config.faceDetail !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.faceDetailColor || '#EA8C6B',
                        onChange: (v) => patch({ faceDetailColor: v }),
                      }
                    : undefined
                }
              />

              <OptionSection
                title="Linhas de expressão e idade"
                thumbKind="ageDetail"
                previewColors={previewColors}
                options={AVATAR_AGE_DETAILS}
                value={config.ageDetail || 'jovem'}
                onChange={(v) => patchAndUnhide('age_detail', { ageDetail: v })}
                columns={3}
                isHidden={isPartHidden('age_detail')}
                onToggleHidden={() => toggleHidePart('age_detail')}
              />
            </>
          )}

          {tab === 'acessorios' && (
            <>
              <AvatarFineTuneDrawer
                scope={accSubTab === 'acessorios' ? 'acessorios' : 'roupa'}
                config={config}
                onPatchConfig={patch}
                selectedAccessory={selectedAccessory}
                onSelectAccessory={setSelectedAccessory}
              />

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)]">
                {[
                  { id: 'superior' as const, label: 'Superior & Casacos' },
                  { id: 'inferior' as const, label: 'Calças, Saias & Pés' },
                  { id: 'acessorios' as const, label: 'Óculos & Cabeça' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setAccSubTab(sub.id)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                      accSubTab === sub.id
                        ? 'bg-[#EF4444] text-white'
                        : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
              {accSubTab === 'inferior' && (
                <div className="space-y-4">
                  <OptionSection
                    title="Calças, Shorts & Saias"
                    thumbKind="bottomOutfit"
                    previewColors={previewColors}
                    options={AVATAR_BOTTOM_OUTFITS}
                    value={resolvedConfig.bottomOutfit || 'calca_reta'}
                    onChange={(v) => patch({ bottomOutfit: v })}
                    columns={3}
                    colorPicker={{
                      label: 'Cor principal',
                      value: resolvedConfig.bottomColor || '#1e293b',
                      onChange: (v) => patch({ bottomColor: v }),
                    }}
                  />
                  <OptionSection
                    title="Botas & Calçados"
                    thumbKind="footwear"
                    previewColors={previewColors}
                    options={AVATAR_FOOT_STYLES}
                    value={resolvedConfig.footwear || 'tenis'}
                    onChange={(v) => patch({ footwear: v, footStyle: v })}
                    columns={3}
                    colorPicker={{
                      label: 'Cor principal',
                      value: resolvedConfig.footwearColor || '#f8fafc',
                      onChange: (v) => patch({ footwearColor: v }),
                    }}
                  />
                  <ColorPaletteSection
                    title="Cor secundária (Sola / Cadarço / Fivelas)"
                    colors={OUTFIT_PALETTE.slice(0, 18)}
                    value={resolvedConfig.footwearAccent || '#334155'}
                    onChange={(v) => patch({ footwearAccent: v })}
                  />
                  <OptionSection
                    title="Meias & Detalhes de Perna"
                    thumbKind="legDetail"
                    previewColors={previewColors}
                    options={AVATAR_LEG_DETAILS}
                    value={resolvedConfig.legDetail || 'nenhum'}
                    onChange={(v) => patch({ legDetail: v })}
                    columns={3}
                    colorPicker={
                      resolvedConfig.legDetail && resolvedConfig.legDetail !== 'nenhum'
                        ? {
                            label: 'Cor do detalhe',
                            value: resolvedConfig.legDetailColor || '#e2e8f0',
                            onChange: (v) => patch({ legDetailColor: v }),
                          }
                        : undefined
                    }
                  />
                  <OptionSection
                    title="Cintos & Arnês Peitoral"
                    thumbKind="beltStyle"
                    previewColors={previewColors}
                    options={AVATAR_BELTS}
                    value={resolvedConfig.beltStyle || 'nenhum'}
                    onChange={(v) => patch({ beltStyle: v })}
                    columns={3}
                    colorPicker={
                      resolvedConfig.beltStyle && resolvedConfig.beltStyle !== 'nenhum'
                        ? {
                            label: 'Cor do cinto',
                            value: resolvedConfig.beltColor || '#3b241a',
                            onChange: (v) => patch({ beltColor: v }),
                          }
                        : undefined
                    }
                  />
                  <OptionSection
                    title="Luvas"
                    thumbKind="gloves"
                    previewColors={previewColors}
                    options={AVATAR_GLOVES_OPTIONS}
                    value={resolvedConfig.gloves || 'nenhuma'}
                    onChange={(v) => patch({ gloves: v })}
                    columns={3}
                    colorPicker={
                      resolvedConfig.gloves && resolvedConfig.gloves !== 'nenhuma' && resolvedConfig.gloves !== 'nenhum'
                        ? {
                            label: 'Cor das luvas',
                            value: resolvedConfig.glovesColor || '#1d2432',
                            onChange: (v) => patch({ glovesColor: v }),
                          }
                        : undefined
                    }
                  />
                </div>
              )}
              {accSubTab === 'superior' && (
                <div className="space-y-4">
                  <OptionSection
                    title="Sobretudos, Jaquetas & Capas"
                    thumbKind="outerwear"
                    previewColors={previewColors}
                    options={AVATAR_OUTERWEAR}
                    value={resolvedConfig.outerwear || 'nenhum'}
                    onChange={(v) => patch({ outerwear: v })}
                    columns={3}
                    colorPicker={
                      resolvedConfig.outerwear && resolvedConfig.outerwear !== 'nenhum'
                        ? {
                            label: 'Cor do casaco',
                            value: resolvedConfig.outerwearColor || '#334155',
                            onChange: (v) => patch({ outerwearColor: v }),
                          }
                        : undefined
                    }
                  />
                  <OptionSection
                    title="Vestidos & Peças Inteiras"
                    thumbKind="outfit"
                    previewColors={previewColors}
                    options={AVATAR_FULL_PIECES}
                    value={
                      AVATAR_FULL_PIECES.some((p) => p.id === config.outfit)
                        ? config.outfit
                        : 'nenhum'
                    }
                    onChange={(v) => patchAndUnhide('outfit', { outfit: v })}
                    columns={3}
                  />
                </div>
              )}
              {accSubTab !== 'inferior' && (
                <>
              <OptionSection
                title="Roupas / Camisas"
                options={AVATAR_OUTFITS}
                value={config.outfit}
                onChange={(v) => patchAndUnhide('outfit', { outfit: v })}
                thumbKind="outfit"
                previewColors={previewColors}
                isHidden={isPartHidden('outfit')}
                onToggleHidden={() => toggleHidePart('outfit')}
                colorPicker={{
                  label: 'Cor da roupa',
                  value: config.outfitColor || '#EFE6D4',
                  onChange: (v) => patch({ outfitColor: v }),
                }}
              />
              <ColorPaletteSection
                title="Paleta rápida da roupa"
                colors={OUTFIT_PALETTE}
                value={config.outfitColor || '#EFE6D4'}
                onChange={(v) => patch({ outfitColor: v })}
              />
              <OptionSection
                title="Sobretudos / Camadas (Cardigã, Blazers, Coletes)"
                options={AVATAR_COLLARS}
                value={config.collar}
                onChange={(v) => patchAndUnhide('collar', { collar: v })}
                thumbKind="collar"
                previewColors={previewColors}
                isHidden={isPartHidden('collar')}
                onToggleHidden={() => toggleHidePart('collar')}
                colorPicker={
                  config.collar !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.collarColor || '#EFE6D4',
                        onChange: (v) => patch({ collarColor: v }),
                      }
                    : undefined
                }
              />
              <OptionSection
                title="Véus, Turbantes, Chapéus & Laços"
                options={AVATAR_HEADGEAR}
                value={config.headgear}
                onChange={(v) => {
                  patchAndUnhide('headgear', { headgear: v });
                  if (v !== 'nenhum') setSelectedAccessory('headgear');
                }}
                thumbKind="headgear"
                previewColors={previewColors}
                isHidden={isPartHidden('headgear')}
                onToggleHidden={() => toggleHidePart('headgear')}
                rightSlot={
                  config.headgear !== 'nenhum' ? (
                    <div className="inline-flex items-center rounded-md border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] p-0.5 text-[9.5px]">
                      {(
                        [
                          ['auto', 'Auto'],
                          ['mostrar', 'Mostrar Cabelo'],
                          ['esconder', 'Ocultar Cabelo'],
                        ] as const
                      ).map(([mode, lbl]) => {
                        const activeMode = (config.hideHairUnderHeadgear || 'auto') === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => patch({ hideHairUnderHeadgear: mode })}
                            className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                              activeMode
                                ? 'bg-[#EF4444] text-white font-semibold'
                                : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                            }`}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  ) : undefined
                }
                colorPicker={
                  config.headgear !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.headgearColor,
                        onChange: (v) => patch({ headgearColor: v }),
                      }
                    : undefined
                }
              />
              <OptionSection
                title="Óculos, visor ou máscara"
                options={AVATAR_GLASSES}
                value={config.glasses}
                onChange={(v) => {
                  patchAndUnhide('glasses', { glasses: v });
                  if (v !== 'nenhum') setSelectedAccessory('glasses');
                }}
                thumbKind="glasses"
                previewColors={previewColors}
                isHidden={isPartHidden('glasses')}
                onToggleHidden={() => toggleHidePart('glasses')}
                colorPicker={
                  config.glasses !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.glassesColor,
                        onChange: (v) => patch({ glassesColor: v }),
                      }
                    : undefined
                }
              />
              <OptionSection
                title="Colares, Gravatas & Lenços"
                options={AVATAR_NECKLACES}
                value={config.necklace}
                onChange={(v) => patchAndUnhide('necklace', { necklace: v })}
                thumbKind="necklace"
                previewColors={previewColors}
                isHidden={isPartHidden('necklace')}
                onToggleHidden={() => toggleHidePart('necklace')}
                colorPicker={
                  config.necklace !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.necklaceColor || config.earringsColor,
                        onChange: (v) => patch({ necklaceColor: v }),
                      }
                    : undefined
                }
              />
              <OptionSection
                title="Brincos"
                thumbKind="earrings"
                previewColors={previewColors}
                options={AVATAR_EARRINGS}
                value={config.earrings}
                onChange={(v) => patchAndUnhide('earrings', { earrings: v })}
                isHidden={isPartHidden('earrings')}
                onToggleHidden={() => toggleHidePart('earrings')}
                colorPicker={
                  config.earrings !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.earringsColor,
                        onChange: (v) => patch({ earringsColor: v }),
                      }
                    : undefined
                }
              />
              <OptionSection
                title="Asas, caudas e auras"
                extraKind="backAccessory"
                thumbKind="backAccessory"
                previewColors={previewColors}
                options={AVATAR_BACK_ACCESSORIES}
                value={config.backAccessory}
                onChange={(v) => patchAndUnhide('back_accessory', { backAccessory: v })}
                isHidden={isPartHidden('back_accessory')}
                onToggleHidden={() => toggleHidePart('back_accessory')}
                colorPicker={
                  config.backAccessory !== 'nenhum'
                    ? {
                        label: 'Cor',
                        value: config.backAccessoryColor,
                        onChange: (v) => patch({ backAccessoryColor: v }),
                      }
                    : undefined
                }
              />
              </>
              )}
            </>
          )}

          {tab === 'poses' && (
            <AvatarPosePanel
              pose={normalizeRigPose(config.rigPose)}
              selectedJoint={selectedJoint}
              onSelectJoint={(j) => setSelectedJoint(j)}
              onChangePose={(nextPose) => patch({ rigPose: nextPose })}
              bangsOpacity={config.hairFrontOpacity ?? 1}
              onChangeBangsOpacity={(v) => patch({ hairFrontOpacity: v })}
            />
          )}

          {tab === 'cena' && (
            <>
              <OptionSection
                title="Direção da luz principal"
                options={AVATAR_LIGHT_DIRS}
                value={config.lightDir || 'esquerda'}
                onChange={(v) => patch({ lightDir: v as CharacterAvatarConfig['lightDir'] })}
                columns={5}
              />

              <section className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/50 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--cg-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.rimLight !== false}
                      onChange={(e) => patch({ rimLight: e.target.checked })}
                      className="accent-[var(--cg-accent)]"
                    />
                    <span>Contraluz / Rim Light</span>
                  </label>
                  {config.rimLight !== false && (
                    <ColorTriggerChip
                      label="Cor"
                      value={config.rimLightColor || '#7dd3fc'}
                      open={openInlinePicker === 'rim_light'}
                      onClick={() => toggleInlinePicker('rim_light')}
                    />
                  )}
                </div>
                {config.rimLight !== false && (
                  <>
                    {openInlinePicker === 'rim_light' && (
                      <div className="p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80">
                        <ChromaticTrianglePicker
                          color={config.rimLightColor || '#7dd3fc'}
                          onChange={(v) => patch({ rimLightColor: v })}
                          size={168}
                          swatches={[]}
                          compact
                          hideNativePicker
                        />
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {RIM_LIGHT_PALETTE.map((col) => {
                        const sel = (config.rimLightColor || '').toLowerCase() === col.toLowerCase();
                        return (
                          <button
                            key={col}
                            type="button"
                            onClick={() => patch({ rimLightColor: col })}
                            aria-label={`Contraluz ${col}`}
                            className={`w-6 h-6 rounded-md border overflow-hidden ${
                              sel ? 'border-[var(--cg-accent)] ring-2 ring-[var(--cg-accent)]/40' : 'border-[var(--cg-border)]'
                            }`}
                          >
                            <svg viewBox="0 0 24 24" className="w-full h-full block">
                              <rect width="24" height="24" fill={col} />
                            </svg>
                          </button>
                        );
                      })}
                    </div>
                    <SliderField
                      label="Intensidade da contraluz"
                      value={config.rimLightIntensity ?? 0.58}
                      min={0}
                      max={1}
                      step={0.05}
                      format={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => patch({ rimLightIntensity: v })}
                    />
                  </>
                )}
              </section>

              <OptionSection
                title="Cenário de fundo"
                thumbKind="backdrop"
                previewColors={previewColors}
                options={AVATAR_BACKDROPS}
                value={config.backdrop}
                onChange={(v) => patchAndUnhide('backdrop', { backdrop: v })}
                isHidden={isPartHidden('backdrop')}
                onToggleHidden={() => toggleHidePart('backdrop')}
              />
              {config.backdrop !== 'transparente' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <ColorTriggerChip
                      label="Cor primária"
                      value={config.backdropColorA}
                      open={openInlinePicker === 'bg_a'}
                      onClick={() => toggleInlinePicker('bg_a')}
                    />
                    <ColorTriggerChip
                      label="Cor secundária"
                      value={config.backdropColorB}
                      open={openInlinePicker === 'bg_b'}
                      onClick={() => toggleInlinePicker('bg_b')}
                    />
                  </div>
                  {openInlinePicker === 'bg_a' && (
                    <div className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80">
                      <ChromaticTrianglePicker
                        color={config.backdropColorA}
                        onChange={(v) => patch({ backdropColorA: v })}
                        size={168}
                        swatches={[]}
                        compact
                        hideNativePicker
                      />
                    </div>
                  )}
                  {openInlinePicker === 'bg_b' && (
                    <div className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80">
                      <ChromaticTrianglePicker
                        color={config.backdropColorB}
                        onChange={(v) => patch({ backdropColorB: v })}
                        size={168}
                        swatches={[]}
                        compact
                        hideNativePicker
                      />
                    </div>
                  )}
                </div>
              )}

              <OptionSection
                title="Efeito atmosférico"
                thumbKind="effect"
                previewColors={previewColors}
                options={AVATAR_EFFECTS}
                value={config.effect}
                onChange={(v) => patchAndUnhide('effect', { effect: v })}
                isHidden={isPartHidden('effect')}
                onToggleHidden={() => toggleHidePart('effect')}
              />
              <OptionSection
                title="Moldura"
                thumbKind="frame"
                previewColors={previewColors}
                options={AVATAR_FRAMES}
                value={config.frame}
                onChange={(v) => patchAndUnhide('frame', { frame: v })}
                isHidden={isPartHidden('frame')}
                onToggleHidden={() => toggleHidePart('frame')}
              />

              <section className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/50 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-medium text-[var(--cg-ink-muted)]">Enquadramento</h3>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--cg-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(config.flipX)}
                      onChange={(e) => patch({ flipX: e.target.checked })}
                      className="accent-[var(--cg-accent)]"
                    />
                    <span>Espelhar horizontal</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SliderField
                    label="Zoom"
                    value={config.zoom ?? 1}
                    min={0.85}
                    max={1.45}
                    step={0.02}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => patch({ zoom: v })}
                  />
                  <SliderField
                    label="Posição vertical"
                    value={config.offsetY ?? 0}
                    min={-32}
                    max={32}
                    step={1}
                    onChange={(v) => patch({ offsetY: v })}
                  />
                </div>
              </section>

              <section className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--cg-ink-muted)] mb-1">
                    Balão de fala (opcional)
                  </label>
                  <input
                    type="text"
                    value={config.speechBubble}
                    maxLength={40}
                    onChange={(e) => patch({ speechBubble: e.target.value })}
                    placeholder="Ex: Pela chama antiga..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[var(--cg-ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.nameplate}
                    onChange={(e) => patch({ nameplate: e.target.checked })}
                    className="accent-[var(--cg-accent)]"
                  />
                  <span>Exibir placa com o nome no retrato</span>
                </label>
              </section>
            </>
          )}
        </div>
        </ExtraPartAdderContext.Provider>
      </div>

      {/* Modular Limb & Body Part Export Modal */}
      {partsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Exportar partes e membros separadamente"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPartsModalOpen(false);
          }}
        >
          <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl overflow-hidden">
            {/* Compact Header */}
            <div className="h-12 px-4 border-b border-[var(--cg-border)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 text-[var(--cg-accent)] shrink-0" />
                <h2 className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] truncate">
                  Exportar Partes e Membros
                </h2>
                <span className="text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                  {selectedPartIds.size}/{availableModularParts.length}
                </span>
              </div>
              <AccessibleTooltip content="Fechar (Esc)" side="left">
                <button
                  type="button"
                  onClick={() => setPartsModalOpen(false)}
                  aria-label="Fechar janela de exportação de partes"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
            </div>

            {/* Framing Mode Toggle + Select All / Clear */}
            <div className="px-4 py-2.5 border-b border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div
                role="tablist"
                aria-label="Enquadramento da exportação"
                className="inline-flex items-center p-0.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={partsFraming === 'tight'}
                  onClick={() => setPartsFraming('tight')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    partsFraming === 'tight'
                      ? 'bg-[var(--cg-accent)] text-white'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  Recortado na peça
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={partsFraming === 'full'}
                  onClick={() => setPartsFraming('full')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    partsFraming === 'full'
                      ? 'bg-[var(--cg-accent)] text-white'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  Alinhado ao corpo inteiro
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPartIds(
                      new Set(availableModularParts.filter((p) => p.id !== 'backdrop').map((p) => p.id))
                    )
                  }
                  className="px-2 py-1 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[11px] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer"
                >
                  Selecionar tudo
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPartIds(new Set())}
                  className="px-2 py-1 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                >
                  Limpar
                </button>
              </div>
            </div>

            {/* Grouped Limbs & Body Parts Checklist */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {availableModularParts.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--cg-ink-muted)]">
                  Nenhuma parte visível detectada no personagem atual.
                </div>
              ) : (
                MODULAR_PART_CATEGORY_ORDER.map((catId) => {
                  const items = availableModularParts.filter((p) => p.category === catId);
                  if (items.length === 0) return null;
                  const allCatSelected = items.every((p) => selectedPartIds.has(p.id));
                  return (
                    <div key={catId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                          {MODULAR_PART_CATEGORY_LABELS[catId]} ({items.length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPartIds((prev) => {
                              const next = new Set(prev);
                              for (const item of items) {
                                if (allCatSelected) next.delete(item.id);
                                else next.add(item.id);
                              }
                              return next;
                            });
                          }}
                          className="text-[10px] font-medium text-[var(--cg-accent)] hover:underline cursor-pointer"
                        >
                          {allCatSelected ? 'Desmarcar grupo' : 'Marcar grupo'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {items.map((part) => {
                          const checked = selectedPartIds.has(part.id);
                          return (
                            <div
                              key={part.id}
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
                                checked
                                  ? 'border-[var(--cg-accent)]/55 bg-[var(--cg-accent-soft)]/35'
                                  : 'border-[var(--cg-border)] bg-[var(--cg-bg)]/45'
                              }`}
                            >
                              <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setSelectedPartIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(part.id)) next.delete(part.id);
                                      else next.add(part.id);
                                      return next;
                                    });
                                  }}
                                  className="accent-[var(--cg-accent)] rounded shrink-0"
                                />
                                <span className="text-xs font-medium text-[var(--cg-ink)] truncate">
                                  {part.label}
                                </span>
                              </label>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <AccessibleTooltip content={`Baixar ${part.label} em SVG`} side="top">
                                  <button
                                    type="button"
                                    onClick={() => void handleExportSinglePart(part.id, part.label, 'svg')}
                                    aria-label={`Baixar ${part.label} em SVG`}
                                    className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] transition-colors cursor-pointer"
                                  >
                                    <FileCode2 className="w-3.5 h-3.5" />
                                  </button>
                                </AccessibleTooltip>
                                <AccessibleTooltip content={`Baixar ${part.label} em PNG transparente`} side="top">
                                  <button
                                    type="button"
                                    onClick={() => void handleExportSinglePart(part.id, part.label, 'png')}
                                    aria-label={`Baixar ${part.label} em PNG transparente`}
                                    className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] transition-colors cursor-pointer"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5" />
                                  </button>
                                </AccessibleTooltip>
                                {onSendToStudio && (
                                  <AccessibleTooltip content={`Enviar ${part.label} direto para o Vetor`} side="top">
                                    <button
                                      type="button"
                                      onClick={() => handleSendPartsToVector([part.id], part.label)}
                                      aria-label={`Enviar ${part.label} para o Vetor`}
                                      className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-sky-400 hover:bg-sky-500/15 hover:border-sky-400 transition-colors cursor-pointer"
                                    >
                                      <PenTool className="w-3.5 h-3.5" />
                                    </button>
                                  </AccessibleTooltip>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Batch Export Actions */}
            <div className="px-4 py-3 border-t border-[var(--cg-border)] bg-[var(--cg-surface-soft)]/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                disabled={selectedPartIds.size === 0}
                onClick={handleExportSelectedCombinedSvg}
                aria-label="Baixar partes selecionadas como um SVG"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] text-xs font-medium text-[var(--cg-ink)] hover:border-[var(--cg-accent)] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Selecionadas (SVG)</span>
              </button>

              <div className="flex items-center gap-1.5 flex-wrap">
                {onSendToStudio && (
                  <button
                    type="button"
                    disabled={selectedPartIds.size === 0}
                    onClick={() =>
                      handleSendPartsToVector(
                        Array.from(selectedPartIds),
                        selectedPartIds.size === 1
                          ? availableModularParts.find((p) => selectedPartIds.has(p.id))?.label || 'Parte'
                          : `${selectedPartIds.size} partes`
                      )
                    }
                    aria-label="Enviar partes selecionadas para o Estúdio Vetorial"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-500/45 bg-sky-500/15 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>Enviar p/ Vetor</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={exportingAllParts || availableModularParts.length === 0}
                  onClick={() => void handleExportPartsZip()}
                  aria-label="Baixar todas as partes selecionadas em arquivo ZIP"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white text-xs font-semibold disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <FolderArchive className="w-3.5 h-3.5" />
                  <span>
                    {exportingAllParts
                      ? 'Empacotando...'
                      : selectedPartIds.size > 0
                        ? `Baixar .ZIP (${selectedPartIds.size})`
                        : 'Baixar Tudo (.ZIP)'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


function OptionSection({
  title,
  options,
  value,
  onChange,
  columns,
  rightSlot,
  colorPicker,
  thumbKind,
  extraKind,
  previewColors,
  isHidden,
  onToggleHidden,
}: {
  title: string;
  options: AvatarOption[];
  value: string;
  onChange: (id: string) => void;
  columns?: 3 | 4 | 5;
  rightSlot?: React.ReactNode;
  colorPicker?: {
    label?: string;
    value: string;
    onChange: (hex: string) => void;
  };
  thumbKind?: ThumbKind;
  extraKind?: CharacterExtraPartKind;
  previewColors?: ThumbColors;
  isHidden?: boolean;
  onToggleHidden?: () => void;
}) {
  const [colorOpen, setColorOpen] = useState(false);
  const [cultureFilter, setCultureFilter] = useState<CultureFilterTag>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const hasCultureTags = useMemo(() => options.some((o) => Boolean(o.culture)), [options]);
  const showSearch = options.length >= 16;
  const availableCultures = useMemo(() => {
    if (!hasCultureTags) return [];
    const present = new Set(options.map((o) => o.culture).filter(Boolean));
    return CULTURE_FILTER_CHIPS.filter((ch) => ch.id === 'todos' || present.has(ch.id));
  }, [hasCultureTags, options]);

  const visibleOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return options.filter((opt) => {
      if (opt.id === 'nenhum' || opt.id === 'nenhuma') return !q && cultureFilter === 'todos';
      if (cultureFilter !== 'todos' && opt.culture !== cultureFilter) return false;
      if (q && !opt.label.toLowerCase().includes(q) && !opt.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cultureFilter, options, searchQuery]);

  const adderCtx = useContext(ExtraPartAdderContext);
  const NON_EXTRA_THUMBS = new Set<ThumbKind>([
    'faceShape',
    'collar',
    'backdrop',
    'frame',
    'ageDetail',
    'hybridFangs',
    'hairStreak',
    'legDetail',
    'beltStyle',
    'gloves',
  ]);
  const inferKind: CharacterExtraPartKind | null =
    extraKind ??
    (thumbKind && !NON_EXTRA_THUMBS.has(thumbKind)
      ? (thumbKind as CharacterExtraPartKind)
      : null);

  const isVisualTileGrid = Boolean(thumbKind && previewColors);
  const gridCls = isVisualTileGrid
    ? 'grid-cols-4 sm:grid-cols-5'
    : columns === 5
      ? 'grid-cols-3 sm:grid-cols-5'
      : columns === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : columns === 3
          ? 'grid-cols-2 sm:grid-cols-3'
          : 'grid-cols-3 sm:grid-cols-4';
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="text-xs font-medium text-[var(--cg-ink-muted)] truncate">{title}</h3>
          {onToggleHidden && (
            <AccessibleTooltip
              content={isHidden ? `Mostrar ${title}` : `Esconder ${title}`}
              side="top"
            >
              <button
                type="button"
                onClick={onToggleHidden}
                aria-label={isHidden ? `Mostrar ${title}` : `Esconder ${title}`}
                aria-pressed={Boolean(isHidden)}
                className={`inline-flex items-center justify-center w-5 h-5 rounded-md border transition-colors shrink-0 ${
                  isHidden
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-transparent text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
                }`}
              >
                {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </AccessibleTooltip>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {rightSlot}
          {colorPicker && (
            <ColorTriggerChip
              label={colorPicker.label || 'Cor'}
              value={colorPicker.value}
              open={colorOpen}
              onClick={() => setColorOpen((v) => !v)}
            />
          )}
        </div>
      </div>
      {colorPicker && colorOpen && (
        <div className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80">
          <ChromaticTrianglePicker
            color={colorPicker.value}
            onChange={colorPicker.onChange}
            size={168}
            swatches={[]}
            compact
            hideNativePicker
          />
        </div>
      )}
      {(availableCultures.length > 1 || showSearch) && (
        <div className="space-y-1.5">
          {showSearch && (
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Buscar em ${title.toLowerCase()}...`}
              aria-label={`Buscar em ${title}`}
              className="w-full px-2.5 py-1 rounded-lg text-[11px] bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/70 focus:outline-none focus:border-[#EF4444]/60"
            />
          )}
          {availableCultures.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {availableCultures.map((ch) => {
                const isSel = cultureFilter === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setCultureFilter(ch.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition cursor-pointer ${
                      isSel
                        ? 'bg-[#EF4444]/15 border-[#EF4444] text-[var(--cg-ink)]'
                        : 'bg-[var(--cg-surface-soft)] border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                    }`}
                  >
                    {ch.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      <div className={`grid ${gridCls} gap-1.5 transition-opacity ${isHidden ? 'opacity-50' : ''}`}>
        {visibleOptions.map((opt) => {
          const active = opt.id === value;
          const canAddExtra = Boolean(adderCtx && inferKind && opt.id !== 'nenhum' && opt.id !== 'nenhuma');
          const handleSelect = () => {
            if (canAddExtra && adderCtx?.multiPartMode && inferKind) {
              adderCtx.addExtraPart(inferKind, opt.id, opt.label, colorPicker?.value);
            } else {
              onChange(opt.id);
            }
          };
          return isVisualTileGrid && thumbKind && previewColors ? (
            <div key={opt.id} className="relative group">
              <button
                type="button"
                onClick={handleSelect}
                aria-label={opt.label}
                aria-pressed={active}
                title={opt.label}
                className={`aspect-square w-full p-1 rounded-md border bg-[#0B0D11] flex items-center justify-center transition-colors cursor-pointer ${
                  active
                    ? 'border-red-600 ring-1 ring-red-600'
                    : 'border-[#1F242D] hover:border-[#3A4252]'
                }`}
              >
                <AvatarOptionThumb kind={thumbKind} id={opt.id} colors={previewColors} />
              </button>
              {canAddExtra && inferKind && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    adderCtx?.addExtraPart(inferKind, opt.id, opt.label, colorPicker?.value);
                  }}
                  title={`Adicionar outra peça: ${opt.label}`}
                  aria-label={`Adicionar outra peça: ${opt.label}`}
                  className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 absolute top-0.5 right-0.5 w-4 h-4 rounded bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shadow transition cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ) : (
            <div key={opt.id} className="relative group">
              <button
                type="button"
                onClick={handleSelect}
                className={`w-full px-2 py-1.5 rounded-lg border text-[11px] truncate text-center transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                    : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:border-[var(--cg-ink-muted)]'
                }`}
                title={opt.label}
              >
                <span className="block truncate">{opt.label}</span>
              </button>
              {canAddExtra && inferKind && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    adderCtx?.addExtraPart(inferKind, opt.id, opt.label, colorPicker?.value);
                  }}
                  title={`Adicionar outra peça: ${opt.label}`}
                  aria-label={`Adicionar outra peça: ${opt.label}`}
                  className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 absolute -top-1 -right-1 w-4 h-4 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shadow transition cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function HairOrganizedPicker({
  title,
  options,
  value,
  onChange,
  thumbKind,
  previewColors,
  typeFilter,
  onTypeFilterChange,
  lengthFilter,
  onLengthFilterChange,
  isHidden,
  onToggleHidden,
}: {
  title: string;
  options: AvatarOption[];
  value: string;
  onChange: (id: string) => void;
  thumbKind?: ThumbKind;
  previewColors?: ThumbColors;
  typeFilter: HairTypeCategory | 'todos';
  onTypeFilterChange: (v: HairTypeCategory | 'todos') => void;
  lengthFilter: HairLengthCategory | 'todos';
  onLengthFilterChange: (v: HairLengthCategory | 'todos') => void;
  isHidden?: boolean;
  onToggleHidden?: () => void;
}) {
  const adderCtx = useContext(ExtraPartAdderContext);
  const inferKind: CharacterExtraPartKind | null =
    thumbKind && thumbKind !== 'faceShape' && thumbKind !== 'collar'
      ? (thumbKind as CharacterExtraPartKind)
      : null;

  const noneOpt = options.find((o) => o.id === 'nenhum');

  const isVisualTileGrid = Boolean(thumbKind && previewColors);
  const presentTypes = useMemo(() => {
    const set = new Set<HairTypeCategory>();
    for (const o of options) {
      if (o.hairType) set.add(o.hairType);
    }
    return HAIR_TYPE_FILTERS.filter(
      (f): f is { id: HairTypeCategory; label: string } => f.id !== 'todos' && set.has(f.id)
    );
  }, [options]);

  const presentLengths = useMemo(() => {
    const set = new Set<HairLengthCategory>();
    for (const o of options) {
      if (o.hairLength) set.add(o.hairLength);
    }
    return HAIR_LENGTH_FILTERS.filter(
      (f): f is { id: HairLengthCategory; label: string } => f.id !== 'todos' && set.has(f.id)
    );
  }, [options]);

  const effectiveType =
    typeFilter !== 'todos' && !presentTypes.some((t) => t.id === typeFilter)
      ? 'todos'
      : typeFilter;
  const effectiveLength =
    lengthFilter !== 'todos' && !presentLengths.some((l) => l.id === lengthFilter)
      ? 'todos'
      : lengthFilter;

  const { groups } = useMemo(
    () => filterAndGroupHairOptions(options, effectiveType, effectiveLength),
    [options, effectiveType, effectiveLength]
  );

  return (
    <section className="space-y-3">
      {/* Header with Eye visibility toggle + quick None button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="text-xs font-medium text-[var(--cg-ink-muted)] truncate">{title}</h3>
          {onToggleHidden && (
            <AccessibleTooltip
              content={isHidden ? `Mostrar ${title}` : `Esconder ${title}`}
              side="top"
            >
              <button
                type="button"
                onClick={onToggleHidden}
                aria-label={isHidden ? `Mostrar ${title}` : `Esconder ${title}`}
                aria-pressed={Boolean(isHidden)}
                className={`inline-flex items-center justify-center w-5 h-5 rounded-md border transition-colors shrink-0 ${
                  isHidden
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-transparent text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
                }`}
              >
                {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </AccessibleTooltip>
          )}
        </div>
        {noneOpt && !isVisualTileGrid && (
          <button
            type="button"
            onClick={() => onChange(noneOpt.id)}
            className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors shrink-0 ${
              value === noneOpt.id
                ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                : 'border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
            }`}
          >
            {noneOpt.label}
          </button>
        )}
      </div>

      {/* Type & Length Filters */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filtrar por tipo de cabelo">
          <button
            type="button"
            onClick={() => onTypeFilterChange('todos')}
            aria-pressed={effectiveType === 'todos'}
            className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors ${
              effectiveType === 'todos'
                ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
            }`}
          >
            Todos
          </button>
          {presentTypes.map((tf) => {
            const active = effectiveType === tf.id;
            return (
              <button
                key={tf.id}
                type="button"
                onClick={() => onTypeFilterChange(active ? 'todos' : tf.id)}
                aria-pressed={active}
                className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors ${
                  active
                    ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                {tf.label}
              </button>
            );
          })}
        </div>

        {presentLengths.length > 1 && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filtrar por comprimento">
            <span className="text-[10px] text-[var(--cg-ink-muted)] mr-0.5">Comprimento:</span>
            <button
              type="button"
              onClick={() => onLengthFilterChange('todos')}
              aria-pressed={effectiveLength === 'todos'}
              className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors ${
                effectiveLength === 'todos'
                  ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              Todos
            </button>
            {presentLengths.map((lf) => {
              const active = effectiveLength === lf.id;
              return (
                <button
                  key={lf.id}
                  type="button"
                  onClick={() => onLengthFilterChange(active ? 'todos' : lf.id)}
                  aria-pressed={active}
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors ${
                    active
                      ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                      : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  {lf.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Grouped Hair Options (ordered Short -> Medium -> Long inside each type) */}
      <div className={`space-y-3 transition-opacity ${isHidden ? 'opacity-50' : ''}`}>
        {groups.length === 0 ? (
          <div className="py-4 text-center text-[11px] text-[var(--cg-ink-muted)] border border-dashed border-[var(--cg-border)] rounded-lg">
            Nenhum estilo com esse filtro.{' '}
            <button
              type="button"
              onClick={() => {
                onTypeFilterChange('todos');
                onLengthFilterChange('todos');
              }}
              className="text-[var(--cg-accent-text)] hover:underline"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          groups.map((grp, grpIdx) => {
            const tileOptions =
              isVisualTileGrid && grpIdx === 0 && noneOpt
                ? [noneOpt, ...grp.options]
                : grp.options;
            return (
              <div key={grp.typeId} className="space-y-1.5">
                <h4 className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  {grp.label}
                </h4>
                <div
                  className={
                    isVisualTileGrid
                      ? 'grid grid-cols-4 sm:grid-cols-5 gap-1.5'
                      : 'grid grid-cols-3 sm:grid-cols-4 gap-1.5'
                  }
                >
                  {tileOptions.map((opt) => {
                    const active = opt.id === value;
                    const lenTag =
                      opt.hairLength === 'curto'
                        ? 'Curto'
                        : opt.hairLength === 'medio'
                          ? 'Médio'
                          : opt.hairLength === 'longo'
                            ? 'Longo'
                            : '';
                    const fullTitle = lenTag ? `${opt.label} (${lenTag})` : opt.label;
                    const canAddExtra = Boolean(adderCtx && inferKind && opt.id !== 'nenhum' && opt.id !== 'nenhuma');
                    const handleHairSelect = () => {
                      if (canAddExtra && adderCtx?.multiPartMode && inferKind) {
                        adderCtx.addExtraPart(inferKind, opt.id, opt.label);
                      } else {
                        onChange(opt.id);
                      }
                    };
                    return isVisualTileGrid && thumbKind && previewColors ? (
                      <div key={opt.id} className="relative group">
                        <button
                          type="button"
                          onClick={handleHairSelect}
                          aria-label={opt.label}
                          aria-pressed={active}
                          title={fullTitle}
                          className={`aspect-square w-full p-1 rounded-md border bg-[#0B0D11] flex items-center justify-center transition-colors cursor-pointer ${
                            active
                              ? 'border-red-600 ring-1 ring-red-600'
                              : 'border-[#1F242D] hover:border-[#3A4252]'
                          }`}
                        >
                          <AvatarOptionThumb kind={thumbKind} id={opt.id} colors={previewColors} />
                        </button>
                        {canAddExtra && inferKind && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              adderCtx?.addExtraPart(inferKind, opt.id, opt.label);
                            }}
                            title={`Adicionar outra peça: ${opt.label}`}
                            aria-label={`Adicionar outra peça: ${opt.label}`}
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 absolute top-0.5 right-0.5 w-4 h-4 rounded bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shadow transition cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={handleHairSelect}
                        className={`px-2 py-1.5 rounded-lg border text-[11px] truncate text-center transition-colors ${
                          active
                            ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
                            : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink)] hover:border-[var(--cg-ink-muted)]'
                        }`}
                        title={fullTitle}
                      >
                        <span className="block truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

function ColorPaletteSection({
  title,
  colors,
  value,
  onChange,
  rightSlot,
}: {
  title: string;
  colors: string[];
  value: string;
  onChange: (hex: string) => void;
  rightSlot?: React.ReactNode;
}) {
  const [triangleOpen, setTriangleOpen] = useState(false);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-[var(--cg-ink-muted)]">{title}</h3>
        <div className="flex items-center gap-2">
          {rightSlot}
          <ColorTriggerChip
            label="Personalizar"
            value={value}
            open={triangleOpen}
            onClick={() => setTriangleOpen((v) => !v)}
          />
        </div>
      </div>
      {triangleOpen && (
        <div className="p-2.5 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]/80">
          <ChromaticTrianglePicker
            color={value}
            onChange={onChange}
            size={168}
            swatches={[]}
            compact
            hideNativePicker
          />
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {colors.map((hex) => {
          const selected = value.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              onClick={() => onChange(hex)}
              title={hex}
              aria-label={`Cor ${hex}`}
              className={`relative w-6 h-6 rounded-md border overflow-hidden transition-transform cursor-pointer ${
                selected
                  ? 'border-[var(--cg-accent)] scale-110 ring-2 ring-[var(--cg-accent)]/40'
                  : 'border-[var(--cg-border)] hover:scale-105'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-full h-full block">
                <rect width="24" height="24" fill={hex} />
              </svg>
              {selected && <Check className="w-3 h-3 text-white drop-shadow absolute inset-0 m-auto" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ColorTriggerChip({
  label,
  value,
  open,
  onClick,
}: {
  label: string;
  value: string;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={`${label} (${value.toUpperCase()})`}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] transition-colors cursor-pointer select-none ${
        open
          ? 'border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium'
          : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
      }`}
    >
      <span
        aria-hidden="true"
        className="w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0"
        style={{ backgroundColor: value }}
      />
      <span>{label}</span>
    </button>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[var(--cg-ink-muted)]">{label}</span>
        <span className="text-[var(--cg-ink)] tabular-nums font-mono text-[10px]">
          {format ? format(value) : value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-[var(--cg-accent)] h-1.5 cursor-pointer"
      />
    </label>
  );
}
