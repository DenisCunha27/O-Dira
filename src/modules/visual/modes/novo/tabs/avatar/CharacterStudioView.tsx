/**
 * CharacterStudioView — Full Gacha Nebula Character Creator integrated into O-Dirã.
 * Organized collapsible sections across ALL tabs, dense compact previews, unlimited multi-piece
 * extra layers (+ button on every asset), direct canvas drag + tight bbox gizmo, and hierarchical FK rig posing.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  Copy,
  Dices,
  Download,
  Eye,
  Feather,
  FileCode2,
  FolderArchive,
  Glasses,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  PersonStanding,
  PictureInPicture2,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Shirt,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  CharacterAvatar,
  CharacterAvatarConfig,
  GalleryMediaItem,
  VaultNote,
} from '../../../../../../core/types/vault';
import {
  createDefaultAvatarConfig,
  EYE_PALETTE,
  HAIR_PALETTE,
  LIP_PALETTE,
  normalizeAvatarConfig,
  OUTFIT_PALETTE,
  SKIN_PALETTE,
} from '../../../../../../shared/utils/avatarCatalog';
import {
  createDefaultGachaNebulaConfig,
  deriveDarkOutline,
  makeSlotColors,
  normalizeGachaInclusiveConfig,
  normalizeGachaNebulaConfig,
  randomizeGachaNebulaConfig,
  type GachaAdjustableSlotId,
  type GachaColorLayerKey,
  type GachaExtraCapeId,
  type GachaExtraItem,
  type GachaExtraTailId,
  type GachaInclusiveConfig,
  type GachaNebulaConfig,
  type GachaPartAdjustment,
  type GachaPartCategoryKey,
  type GachaRigPartName,
  type GachaSlotColors,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import { SEATED_WHEELCHAIR_RIG_OVERRIDES } from '../../../../../../shared/utils/gachaBodyRig';
import {
  GachaAccessibilityControls,
  GachaBodyDiversityControls,
  GachaExtraFantasySelector,
  GachaFaceInclusiveDetails,
  GachaHandRingsControls,
} from './GachaInclusivePanel';
import {
  createQuickPose,
  loadQuickPoses,
  saveQuickPoses,
  type GachaQuickPose,
} from '../../../../../../shared/utils/gachaQuickPoses';
import {
  loadCustomGachaAssets,
  parseSvgForCustomAsset,
  saveCustomGachaAssets,
  type CustomGachaVectorAsset,
} from '../../../../../../shared/utils/gachaCustomAssets';
import { ReferenceImagePopup } from '../../../../shared/ReferenceImagePopup';
import { CharacterSavedTab } from './CharacterSavedTab';
import { CharacterExportTab } from './CharacterExportTab';
import {
  getDefaultExtraAnchor,
  getSlotAdjustment,
  type GachaCanvasMode,
} from '../../../../../../shared/utils/gachaDirectEdit';
import { useGachaNebulaAssets } from '../../../../../../shared/utils/gachaNebulaLoader';
import { generateId } from '../../../../../../shared/utils/vaultLogic';
import { triggerBlobDownload } from '../../../../../../core/store/blobDb';
import { triggerFileDownload } from '../../../../../../core/store/vaultDb';
import { AccessibleTooltip } from '../../../../../../shared/ui';
import { prepareStandaloneAvatarSvg } from '../../../../shared/svgVectorImporter';
import {
  buildAvatarPartsZip,
  buildLayeredCharacterExport,
  discoverAvailableAvatarParts,
  extractAvatarPartsSvg,
  type ModularAvatarPartDef,
  type PartExportFraming,
} from './avatarPartExporter';
import {
  buildAvatarRigManifest,
  renderAvatarSvgToPngBlob,
  serializeRig2dSvg,
} from '../../../../../../shared/utils/avatarRigBridge';
import { downloadImageAsWebp, svgElementToWebpBlob } from '../../../../../../shared/utils/mediaConvert';
import { sanitizePartSlug } from '../../../../../../shared/utils/avatarPartExport';
import { AvatarSvg } from './AvatarSvg';
import { GachaNebulaStage } from './GachaNebulaStage';
import { GachaAssetGrid } from './GachaAssetGrid';
import { GachaColorEditor } from './GachaColorEditor';
import { GachaAdjustPanel } from './GachaAdjustPanel';
import { cloneSvgWithInlinedImages } from './gachaSvgExportHelper';

export interface CharacterStudioViewProps {
  universeId: string;
  avatars: CharacterAvatar[];
  characterNotes: VaultNote[];
  galleryItems?: GalleryMediaItem[];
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
    exportMode?: 'image' | 'layered_group';
    layeredParts?: Array<{ id: string; label: string; svgText: string; pngBlob?: Blob }>;
  }) => void;
  onCloseStudio?: () => void;
  onNotify: (msg: string) => void;
}

type MainStudioMode = 'salvos' | 'estudio' | 'exportacao';
type StudioTabId = 'base' | 'cabelo' | 'rosto' | 'roupas' | 'acessorios' | 'extras' | 'poses';
type RandLockKey = 'hair' | 'face' | 'clothes' | 'accessories' | 'colors' | 'pose';

function HairIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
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

const MAIN_TABS: ReadonlyArray<{
  id: StudioTabId;
  label: string;
  renderIcon: (cls: string) => ReactNode;
}> = [
  { id: 'base', label: 'Base', renderIcon: (c) => <User className={c} /> },
  { id: 'cabelo', label: 'Cabelo', renderIcon: (c) => <HairIcon className={c} /> },
  { id: 'rosto', label: 'Rosto', renderIcon: (c) => <Smile className={c} /> },
  { id: 'roupas', label: 'Roupas', renderIcon: (c) => <Shirt className={c} /> },
  { id: 'acessorios', label: 'Acessórios', renderIcon: (c) => <Glasses className={c} /> },
  { id: 'extras', label: 'Extras', renderIcon: (c) => <Feather className={c} /> },
  { id: 'poses', label: 'Poses', renderIcon: (c) => <PersonStanding className={c} /> },
];

const SKIN_SWATCHES = SKIN_PALETTE.map((s) => s.skin);
const DEFAULT_HAIR_LAYERS: ReadonlyArray<{ key: GachaColorLayerKey; label: string }> = [
  { key: 'c1', label: 'Base' },
  { key: 'c5', label: 'Ponta' },
  { key: 'c3', label: 'Brilho' },
  { key: 'c2', label: 'Contorno' },
  { key: 'c4', label: 'Detalhe' },
];
const EYE_LAYERS: ReadonlyArray<{ key: GachaColorLayerKey; label: string }> = [
  { key: 'c1', label: 'Íris' },
  { key: 'c2', label: 'Contorno' },
  { key: 'c3', label: 'Esclera' },
  { key: 'c4', label: 'Sub-íris' },
];
const TWO_LAYERS: ReadonlyArray<{ key: GachaColorLayerKey; label: string }> = [
  { key: 'c1', label: 'Cor' },
  { key: 'c2', label: 'Contorno' },
];
const THREE_LAYERS: ReadonlyArray<{ key: GachaColorLayerKey; label: string }> = [
  { key: 'c1', label: 'Base' },
  { key: 'c2', label: 'Contorno' },
  { key: 'c3', label: 'Detalhe' },
];

const BACKDROP_SWATCHES: ReadonlyArray<{ id: string; label: string; a: string; b: string }> = [
  { id: 'estrelar', label: 'Estrelar', a: '#171D2E', b: '#0B0E16' },
  { id: 'aurora', label: 'Aurora', a: '#1B2A4A', b: '#0F172A' },
  { id: 'roxo', label: 'Nebula', a: '#2A1B4A', b: '#100A1F' },
  { id: 'carmesim', label: 'Carmesim', a: '#3A1520', b: '#13070B' },
  { id: 'esmeralda', label: 'Floresta', a: '#12332A', b: '#071411' },
  { id: 'pergaminho', label: 'Claro', a: '#F1EAE0', b: '#DFD3C3' },
  { id: 'transparente', label: 'Transparente', a: '#141925', b: '#0B0E16' },
];

function ensureGachaConfig(raw?: Partial<CharacterAvatarConfig>): CharacterAvatarConfig {
  const normalized = normalizeAvatarConfig(raw ?? createDefaultAvatarConfig());
  if (normalized.gachaNebula) {
    return normalized;
  }
  const baseGacha = createDefaultGachaNebulaConfig();
  if (!raw) {
    return {
      ...normalized,
      backdrop: 'solido',
      backdropColorA: '#171D2E',
      backdropColorB: '#0a0c13',
      gachaNebula: baseGacha,
    };
  }
  if (raw.skinColor) {
    baseGacha.skinColor = raw.skinColor;
    baseGacha.skinOutline = deriveDarkOutline(raw.skinColor, 0.58);
  }
  if (raw.hairColor) {
    baseGacha.hairColors = {
      ...baseGacha.hairColors,
      c1: raw.hairColor,
      c2: deriveDarkOutline(raw.hairColor, 0.36),
      c5: raw.hairTipColor || baseGacha.hairColors.c5,
    };
  }
  if (raw.eyeColorLeft) {
    baseGacha.eyeLeftColors = {
      ...baseGacha.eyeLeftColors,
      c1: raw.eyeColorLeft,
      c2: deriveDarkOutline(raw.eyeColorLeft, 0.3),
    };
    baseGacha.eyeRightColors = { ...baseGacha.eyeLeftColors };
  }
  if (raw.outfitColor) {
    baseGacha.shirtColors = makeSlotColors(raw.outfitColor, undefined, raw.outfitAccent);
  }
  return {
    ...normalized,
    gachaNebula: baseGacha,
  };
}

/** Compact 2D draggable gaze pad + X/Y sliders for controlling where both eyes look */
function EyeGazeControl({
  x,
  y,
  onChange,
}: {
  x: number;
  y: number;
  onChange: (nextX: number, nextY: number, commit: boolean) => void;
}) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClient = (clientX: number, clientY: number, commit: boolean) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));
    const gx = Math.round(nx * 10 * 10) / 10;
    const gy = Math.round(ny * 8 * 10) / 10;
    onChange(gx, gy, commit);
  };

  const pctX = ((x + 10) / 20) * 100;
  const pctY = ((y + 8) / 16) * 100;
  const isCentered = x === 0 && y === 0;

  return (
    <div
      className="flex items-center gap-2.5 p-2 rounded-lg border"
      style={{
        backgroundColor: 'var(--cg-surface-soft)',
        borderColor: 'var(--cg-border)',
      }}
    >
      <div
        ref={padRef}
        role="slider"
        aria-label="Direção do olhar dos olhos"
        aria-valuetext={`X ${x}, Y ${y}`}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClient(e.clientX, e.clientY, false);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClient(e.clientX, e.clientY, false);
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          updateFromClient(e.clientX, e.clientY, true);
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        className="relative w-[76px] h-[54px] shrink-0 rounded-md border touch-none cursor-crosshair select-none overflow-hidden"
        style={{
          backgroundColor: 'var(--cg-bg)',
          borderColor: 'var(--cg-border)',
        }}
      >
        <div
          className="absolute left-1/2 top-0 bottom-0 w-px pointer-events-none opacity-30"
          style={{ backgroundColor: 'var(--cg-ink-muted)' }}
        />
        <div
          className="absolute top-1/2 left-0 right-0 h-px pointer-events-none opacity-30"
          style={{ backgroundColor: 'var(--cg-ink-muted)' }}
        />
        <div
          className="absolute w-3.5 h-3.5 rounded-full border-2 pointer-events-none -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${pctX}%`,
            top: `${pctY}%`,
            backgroundColor: 'var(--cg-accent)',
            borderColor: '#ffffff',
          }}
        />
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-medium text-[var(--cg-ink)]">Olhar</span>
          <div className="flex items-center gap-1">
            <span
              className="text-[10px] text-[var(--cg-ink-muted)]"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {x.toFixed(1)}, {y.toFixed(1)}
            </span>
            {!isCentered ? (
              <AccessibleTooltip content="Centralizar olhar">
                <button
                  type="button"
                  aria-label="Centralizar olhar"
                  onClick={() => onChange(0, 0, true)}
                  className="w-5 h-5 inline-flex items-center justify-center rounded cursor-pointer"
                  style={{ color: 'var(--cg-ink-muted)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </AccessibleTooltip>
            ) : null}
          </div>
        </div>
        <label className="flex items-center gap-1.5 text-[10px]">
          <span className="w-3 text-[var(--cg-ink-muted)]">X</span>
          <input
            type="range"
            min={-10}
            max={10}
            step={0.5}
            value={x}
            aria-label="Direção horizontal do olhar"
            onChange={(e) => onChange(Number(e.target.value), y, true)}
            className="flex-1 min-w-0 accent-[var(--cg-accent)]"
          />
        </label>
        <label className="flex items-center gap-1.5 text-[10px]">
          <span className="w-3 text-[var(--cg-ink-muted)]">Y</span>
          <input
            type="range"
            min={-8}
            max={8}
            step={0.5}
            value={y}
            aria-label="Direção vertical do olhar"
            onChange={(e) => onChange(x, Number(e.target.value), true)}
            className="flex-1 min-w-0 accent-[var(--cg-accent)]"
          />
        </label>
      </div>
    </div>
  );
}

/** Compact, scannable collapsible section shared across all creator tabs */
function StudioSection({
  title,
  valueBadge,
  totalCount,
  open,
  onToggle,
  onClear,
  children,
}: {
  title: string;
  valueBadge?: string;
  totalCount?: number;
  open: boolean;
  onToggle: () => void;
  onClear?: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="rounded-lg border overflow-hidden"
      style={{
        backgroundColor: 'var(--cg-surface-soft)',
        borderColor: open ? 'color-mix(in srgb, var(--cg-accent) 45%, var(--cg-border))' : 'var(--cg-border)',
      }}
    >
      <div className="flex items-center justify-between gap-1 px-2.5 h-8">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${open ? 'rotate-0' : '-rotate-90'}`}
            style={{ color: 'var(--cg-ink-muted)' }}
          />
          <span className="text-xs font-semibold truncate text-[var(--cg-ink)]">{title}</span>
          {totalCount !== undefined ? (
            <span
              className="text-[10px] text-[var(--cg-ink-muted)] shrink-0"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              ({totalCount})
            </span>
          ) : null}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {valueBadge ? (
            <span
              className="px-1.5 py-0.5 rounded text-[10px] font-mono"
              style={{
                backgroundColor: valueBadge === '—' ? 'transparent' : 'var(--cg-accent-soft)',
                color: valueBadge === '—' ? 'var(--cg-ink-muted)' : 'var(--cg-accent-text)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {valueBadge}
            </span>
          ) : null}
          {onClear ? (
            <AccessibleTooltip content={`Limpar ${title}`}>
              <button
                type="button"
                aria-label={`Limpar ${title}`}
                onClick={onClear}
                className="w-6 h-6 inline-flex items-center justify-center rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
              >
                <Ban className="w-3 h-3" />
              </button>
            </AccessibleTooltip>
          ) : null}
        </div>
      </div>

      {open ? (
        <div
          className="px-2.5 pb-2.5 pt-2 border-t space-y-2"
          style={{ borderColor: 'var(--cg-border)', backgroundColor: 'var(--cg-surface)' }}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

const DEFAULT_OPEN_SECTIONS: Record<string, boolean> = {
  // Base
  'base:headShape': true,
  'base:handLeft': true,
  // Cabelo
  'hair:frontHair': true,
  // Rosto
  'face:eyes': true,
  // Roupas
  'cloth:shirt': true,
  // Acessórios
  'acc:hat': true,
  // Extras
  'extra:wings': true,
};

interface CharStudioDraft {
  editingId: string | null;
  name: string;
  linkedNoteId: string;
  config: CharacterAvatarConfig;
  activeTab: StudioTabId;
  canvasMode: GachaCanvasMode;
  openSections?: Record<string, boolean>;
}

function getDraftStorageKey(
  universeId: string,
  initialAvatarId?: string,
  initialLinkedNoteId?: string
): string {
  return `odira_char_studio_draft_v1:${universeId}:${initialAvatarId || initialLinkedNoteId || 'workspace'}`;
}

function readStudioDraft(key: string): CharStudioDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CharStudioDraft> | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.config) return null;
    const validTabs: StudioTabId[] = ['base', 'cabelo', 'rosto', 'roupas', 'acessorios', 'extras', 'poses'];
    const parsedTab = parsed.activeTab && validTabs.includes(parsed.activeTab) ? parsed.activeTab : 'base';
    return {
      editingId: typeof parsed.editingId === 'string' ? parsed.editingId : null,
      name: typeof parsed.name === 'string' ? parsed.name : 'Novo Personagem',
      linkedNoteId: typeof parsed.linkedNoteId === 'string' ? parsed.linkedNoteId : '',
      config: ensureGachaConfig(parsed.config),
      activeTab: parsedTab,
      canvasMode: parsed.canvasMode ?? 'editar',
      openSections: parsed.openSections,
    };
  } catch {
    return null;
  }
}

function writeStudioDraft(key: string, draft: CharStudioDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // ignore quota / private mode errors
  }
}

export function CharacterStudioView({
  universeId,
  avatars,
  characterNotes,
  galleryItems = [],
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
  const { manifest } = useGachaNebulaAssets([
    'headShape',
    'hands',
    'frontHair',
    'rearHair',
    'eyeLeft',
    'mouth',
    'shirt',
    'pantsThigh',
    'shoes',
  ]);

  const universeAvatars = useMemo(
    () => avatars.filter((a) => a.universeId === universeId),
    [avatars, universeId]
  );

  const initialRecord = useMemo(() => {
    if (initialAvatarId) {
      const found = universeAvatars.find((a) => a.id === initialAvatarId);
      if (found) return found;
    }
    if (initialLinkedNoteId) {
      const linked = universeAvatars.find((a) => a.linkedNoteId === initialLinkedNoteId);
      if (linked) return linked;
    }
    return null;
  }, [initialAvatarId, initialLinkedNoteId, universeAvatars]);

  const draftKey = useMemo(
    () => getDraftStorageKey(universeId, initialAvatarId, initialLinkedNoteId),
    [universeId, initialAvatarId, initialLinkedNoteId]
  );

  const initialDraft = useMemo(() => readStudioDraft(draftKey), [draftKey]);

  const [editingId, setEditingId] = useState<string | null>(
    () => initialDraft?.editingId ?? initialRecord?.id ?? null
  );
  const [name, setName] = useState<string>(
    () => initialDraft?.name ?? initialRecord?.name ?? initialCharacterName ?? 'Novo Personagem'
  );
  const [linkedNoteId, setLinkedNoteId] = useState<string>(
    () => initialDraft?.linkedNoteId ?? initialRecord?.linkedNoteId ?? initialLinkedNoteId ?? ''
  );
  const [config, setConfig] = useState<CharacterAvatarConfig>(() =>
    initialDraft?.config ? ensureGachaConfig(initialDraft.config) : ensureGachaConfig(initialRecord?.config)
  );

  const [history, setHistory] = useState<CharacterAvatarConfig[]>([]);
  const [future, setFuture] = useState<CharacterAvatarConfig[]>([]);
  const [activeTab, setActiveTab] = useState<StudioTabId>(() => initialDraft?.activeTab ?? 'base');
  const [transparentExport, setTransparentExport] = useState(false);
  const [canvasMode, setCanvasMode] = useState<GachaCanvasMode>(
    () => initialDraft?.canvasMode ?? 'editar'
  );
  const [selectedSlot, setSelectedSlot] = useState<GachaAdjustableSlotId | null>(null);
  const [selectedExtraId, setSelectedExtraId] = useState<string | null>(null);
  const [selectedRigPart, setSelectedRigPart] = useState<GachaRigPartName | null>(null);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>(
    () => initialDraft?.openSections ?? DEFAULT_OPEN_SECTIONS
  );
  const [extrasDrawerOpen, setExtrasDrawerOpen] = useState(true);

  const [mainMode, setMainMode] = useState<MainStudioMode>('estudio');
  const [refSpawnSignal, setRefSpawnSignal] = useState(0);
  const [quickPoses, setQuickPoses] = useState<GachaQuickPose[]>(() => loadQuickPoses());
  const [quickPoseDraftName, setQuickPoseDraftName] = useState('');
  const [customAssets, setCustomAssets] = useState<CustomGachaVectorAsset[]>(() => loadCustomGachaAssets());
  const [randLocks, setRandLocks] = useState<Partial<Record<RandLockKey, boolean>>>({});
  const [randOpen, setRandOpen] = useState(false);
  const [availableParts, setAvailableParts] = useState<ModularAvatarPartDef[]>([]);
  const [selectedPartIds, setSelectedPartIds] = useState<Set<string>>(new Set());
  const [partFraming, setPartFraming] = useState<PartExportFraming>('tight');
  const [saving, setSaving] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const customSvgInputRef = useRef<HTMLInputElement | null>(null);
  const savingSelfRef = useRef(false);
  const preDragSnapshotRef = useRef<CharacterAvatarConfig | null>(null);
  const latestDraftRef = useRef<CharStudioDraft>({
    editingId,
    name,
    linkedNoteId,
    config,
    activeTab,
    canvasMode,
    openSections,
  });

  latestDraftRef.current = {
    editingId,
    name,
    linkedNoteId,
    config,
    activeTab,
    canvasMode,
    openSections,
  };

  // Persist current draft continuously (debounced) + flush immediately on tab switch / unmount / page unload
  useEffect(() => {
    const timer = window.setTimeout(() => {
      writeStudioDraft(draftKey, latestDraftRef.current);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [draftKey, editingId, name, linkedNoteId, config, activeTab, canvasMode, openSections]);

  useEffect(() => {
    const flush = () => writeStudioDraft(draftKey, latestDraftRef.current);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, [draftKey]);

  const toggleSection = useCallback((key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  useEffect(() => {
    if (savingSelfRef.current) {
      savingSelfRef.current = false;
      return;
    }
    if (!initialRecord) return;
    if (initialRecord.id !== editingId) {
      setEditingId(initialRecord.id);
      setName(initialRecord.name);
      setLinkedNoteId(initialRecord.linkedNoteId ?? '');
      setConfig(ensureGachaConfig(initialRecord.config));
      setHistory([]);
      setFuture([]);
    }
  }, [initialRecord, editingId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const gacha = useMemo(
    () => normalizeGachaNebulaConfig(config.gachaNebula),
    [config.gachaNebula]
  );

  const inclusive = useMemo(
    () => normalizeGachaInclusiveConfig(gacha.inclusive),
    [gacha.inclusive]
  );

  const countOf = useCallback(
    (cat: GachaPartCategoryKey, fallback: number) => manifest?.categories[cat]?.count ?? fallback,
    [manifest]
  );

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { poses: 1 };
    if (manifest) {
      for (const [k, meta] of Object.entries(manifest.categories)) {
        map[k] = meta.count;
      }
    }
    return map;
  }, [manifest]);

  const commitConfig = useCallback((updater: (prev: CharacterAvatarConfig) => CharacterAvatarConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-39), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const updateGacha = useCallback(
    (patch: Partial<GachaNebulaConfig>, commitHistory = true) => {
      if (!commitHistory) {
        setConfig((prev) => {
          if (!preDragSnapshotRef.current) {
            preDragSnapshotRef.current = prev;
          }
          return {
            ...prev,
            gachaNebula: {
              ...normalizeGachaNebulaConfig(prev.gachaNebula),
              ...patch,
            },
          };
        });
        return;
      }

      const snap = preDragSnapshotRef.current;
      preDragSnapshotRef.current = null;
      if (snap) {
        setHistory((h) => [...h.slice(-39), snap]);
        setFuture([]);
        setConfig((prev) => ({
          ...prev,
          gachaNebula: {
            ...normalizeGachaNebulaConfig(prev.gachaNebula),
            ...patch,
          },
        }));
        return;
      }

      commitConfig((prev) => ({
        ...prev,
        gachaNebula: {
          ...normalizeGachaNebulaConfig(prev.gachaNebula),
          ...patch,
        },
      }));
    },
    [commitConfig]
  );

  const updateInclusive = useCallback(
    (patch: Partial<GachaInclusiveConfig>) => {
      const cur = normalizeGachaInclusiveConfig(gacha.inclusive);
      updateGacha({
        inclusive: {
          ...cur,
          ...patch,
          prosthesis: patch.prosthesis
            ? { ...cur.prosthesis, ...patch.prosthesis }
            : cur.prosthesis,
        },
      });
    },
    [gacha.inclusive, updateGacha]
  );

  const handleApplySeatedPose = useCallback(() => {
    updateGacha({
      rigOverrides: {
        ...(gacha.rigOverrides ?? {}),
        ...SEATED_WHEELCHAIR_RIG_OVERRIDES,
      },
    });
    onNotify('Pose sentada aplicada para cadeira de rodas.');
  }, [gacha.rigOverrides, updateGacha, onNotify]);

  const handleAddExtraLimb = useCallback(
    (kind: 'arm' | 'leg' | 'eye' | 'wing', frameOverride?: number) => {
      const existingCount = (gacha.extraItems ?? []).filter((it) => it.limbKind === kind).length;
      const offsetStep = existingCount * 14;
      let newItem: GachaExtraItem;
      if (kind === 'eye') {
        newItem = {
          id: generateId('gex'),
          category: 'eyeLeft',
          frameIndex: frameOverride ?? Math.max(1, gacha.eyeLeft),
          label: `Olho Extra #${existingCount + 1}`,
          anchor: 'head',
          rigPart: 'head',
          limbKind: 'eye',
          layerOrder: 'front',
          colors: { ...gacha.eyeLeftColors },
          limbSecondaryColors: { ...gacha.pupilLeftColors },
          pupilFrameIndex: gacha.pupilLeft,
          independentPupil: false,
          pupilDx: 0,
          pupilDy: 0,
          pupilScale: 1,
          dx: offsetStep,
          dy: -16 - existingCount * 8,
          sx: 0.85,
          sy: 0.85,
          rot: 0,
          flipX: false,
          opacity: 1,
        };
      } else if (kind === 'arm') {
        newItem = {
          id: generateId('gex'),
          category: 'hands',
          frameIndex: frameOverride ?? Math.max(1, gacha.handLeft),
          label: `Braço Extra #${existingCount + 1}`,
          anchor: 'body',
          rigPart: existingCount % 2 === 0 ? 'shoulder' : 'backshoulder',
          limbKind: 'arm',
          layerOrder: 'front',
          colors: { c1: gacha.skinColor, c2: gacha.skinOutline, c3: gacha.skinColor },
          limbSecondaryColors: { ...gacha.sleevesColors },
          dx: existingCount % 2 === 0 ? -18 - offsetStep : 18 + offsetStep,
          dy: 16,
          sx: 0.95,
          sy: 0.95,
          rot: existingCount % 2 === 0 ? 18 : -18,
          flipX: existingCount % 2 === 1,
          opacity: 1,
        };
      } else if (kind === 'leg') {
        newItem = {
          id: generateId('gex'),
          category: 'shoes',
          frameIndex: frameOverride ?? Math.max(1, gacha.shoes),
          label: `Perna Extra #${existingCount + 1}`,
          anchor: 'body',
          rigPart: existingCount % 2 === 0 ? 'thigh' : 'backthigh',
          limbKind: 'leg',
          layerOrder: 'back',
          colors: { c1: gacha.skinColor, c2: gacha.skinOutline, c3: gacha.skinColor },
          limbSecondaryColors: { ...gacha.pantsColors },
          dx: existingCount % 2 === 0 ? -16 - offsetStep : 16 + offsetStep,
          dy: 4,
          sx: 0.95,
          sy: 0.95,
          rot: existingCount % 2 === 0 ? 12 : -12,
          flipX: existingCount % 2 === 1,
          opacity: 1,
        };
      } else {
        newItem = {
          id: generateId('gex'),
          category: 'wings',
          frameIndex: frameOverride ?? Math.max(1, gacha.wings),
          label: `Asa Extra #${existingCount + 1}`,
          anchor: 'back',
          rigPart: 'wings',
          limbKind: 'wing',
          layerOrder: 'back',
          colors: { ...gacha.wingsColors },
          dx: existingCount % 2 === 0 ? -24 - offsetStep : 24 + offsetStep,
          dy: -10,
          sx: 0.9,
          sy: 0.9,
          rot: existingCount % 2 === 0 ? -10 : 10,
          flipX: existingCount % 2 === 1,
          opacity: 1,
        };
      }
      updateGacha({ extraItems: [...(gacha.extraItems ?? []), newItem] }, true);
      setCanvasMode('editar');
      setSelectedSlot(null);
      setSelectedExtraId(newItem.id);
      setExtrasDrawerOpen(true);
      onNotify(`${newItem.label} adicionado! Arraste no palco ou personalize a cor.`);
    },
    [gacha, updateGacha, onNotify]
  );

  const handleAddCustomVectorAsset = useCallback(
    (asset: CustomGachaVectorAsset) => {
      setCustomAssets((prev) => {
        const next = [asset, ...prev.filter((a) => a.id !== asset.id)];
        saveCustomGachaAssets(next);
        return next;
      });
      const newItem: GachaExtraItem = {
        id: generateId('gex'),
        category: asset.category,
        frameIndex: 1,
        label: asset.name,
        anchor: getDefaultExtraAnchor(asset.category),
        rigPart: getDefaultExtraAnchor(asset.category) === 'head' ? 'head' : 'body',
        layerOrder: 'front',
        colors: { c1: '#ffffff', c2: '#111111', c3: '#ffffff' },
        customAssetId: asset.id,
        customSvg: asset.svgInner,
        customViewBox: asset.viewBox,
        dx: 0,
        dy: 0,
        sx: 0.85,
        sy: 0.85,
        rot: 0,
        flipX: false,
        opacity: 1,
      };
      updateGacha({ extraItems: [...(gacha.extraItems ?? []), newItem] }, true);
      setCanvasMode('editar');
      setSelectedSlot(null);
      setSelectedExtraId(newItem.id);
      setExtrasDrawerOpen(true);
    },
    [gacha.extraItems, updateGacha]
  );

  const handleSetSlotColorOverride = useCallback(
    (slotId: GachaAdjustableSlotId, colors: GachaSlotColors | null) => {
      const next = { ...(gacha.slotColorOverrides ?? {}) };
      if (colors === null) {
        delete next[slotId];
      } else {
        next[slotId] = colors;
      }
      updateGacha({ slotColorOverrides: next }, true);
    },
    [gacha.slotColorOverrides, updateGacha]
  );

  const handleAddExtraItem = useCallback(
    (category: GachaPartCategoryKey, label: string, frameIndex: number, colors: GachaSlotColors) => {
      const anchor = getDefaultExtraAnchor(category);
      const newItem: GachaExtraItem = {
        id: generateId('gex'),
        category,
        frameIndex,
        label: `${label} #${frameIndex}`,
        anchor,
        layerOrder: anchor === 'back' ? 'back' : 'front',
        colors: { ...colors },
        dx: 0,
        dy: 0,
        sx: 0.8,
        sy: 0.8,
        rot: 0,
        flipX: false,
        opacity: 1,
      };
      updateGacha({ extraItems: [...(gacha.extraItems ?? []), newItem] }, true);
      setCanvasMode('editar');
      setSelectedSlot(null);
      setSelectedExtraId(newItem.id);
      setExtrasDrawerOpen(true);
      onNotify(`Peça extra adicionada: ${newItem.label}`);
    },
    [gacha.extraItems, updateGacha, onNotify]
  );

  const updateExtraItem = useCallback(
    (id: string, patch: Partial<GachaExtraItem>) => {
      updateGacha(
        {
          extraItems: (gacha.extraItems ?? []).map((it) =>
            it.id === id ? { ...it, ...patch } : it
          ),
        },
        true
      );
    },
    [gacha.extraItems, updateGacha]
  );

  const removeExtraItem = useCallback(
    (id: string) => {
      updateGacha(
        { extraItems: (gacha.extraItems ?? []).filter((it) => it.id !== id) },
        true
      );
      if (selectedExtraId === id) setSelectedExtraId(null);
    },
    [gacha.extraItems, selectedExtraId, updateGacha]
  );

  const updateAdjustment = useCallback(
    (slotId: GachaAdjustableSlotId, adj: GachaPartAdjustment) => {
      commitConfig((prev) => {
        const cur = normalizeGachaNebulaConfig(prev.gachaNebula);
        return {
          ...prev,
          gachaNebula: {
            ...cur,
            adjustments: { ...cur.adjustments, [slotId]: adj },
          },
        };
      });
    },
    [commitConfig]
  );

  const resetAdjustment = useCallback(
    (slotId: GachaAdjustableSlotId) => {
      commitConfig((prev) => {
        const cur = normalizeGachaNebulaConfig(prev.gachaNebula);
        const nextAdj = { ...cur.adjustments };
        delete nextAdj[slotId];
        return { ...prev, gachaNebula: { ...cur, adjustments: nextAdj } };
      });
    },
    [commitConfig]
  );

  const toggleSlotHidden = useCallback(
    (slotId: GachaAdjustableSlotId) => {
      commitConfig((prev) => {
        const cur = normalizeGachaNebulaConfig(prev.gachaNebula);
        const curHidden = cur.hiddenSlots ?? {};
        return {
          ...prev,
          gachaNebula: {
            ...cur,
            hiddenSlots: { ...curHidden, [slotId]: !curHidden[slotId] },
          },
        };
      });
    },
    [commitConfig]
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setConfig((cur) => {
        setFuture((f) => [cur, ...f.slice(0, 39)]);
        return prev;
      });
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setConfig((cur) => {
        setHistory((h) => [...h.slice(-39), cur]);
        return next;
      });
      return f.slice(1);
    });
  }, []);

  const renderPreviewDataUrl = useCallback(async (bustOnly = false): Promise<string | undefined> => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    try {
      const inlined = await cloneSvgWithInlinedImages(svg);
      if (bustOnly) {
        inlined.setAttribute('viewBox', '30 16 260 270');
      }
      const blob = await svgElementToWebpBlob(inlined, 320, 320);
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    } catch {
      return undefined;
    }
  }, []);

  const handleSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const isNew = !editingId;
      const id = editingId ?? generateId('avatar');
      const existing = universeAvatars.find((a) => a.id === id);
      const previewDataUrl = await renderPreviewDataUrl(false);
      const bustPreviewDataUrl = linkedNoteId ? await renderPreviewDataUrl(true) : undefined;

      const record: CharacterAvatar = {
        id,
        universeId,
        name: name.trim() || 'Personagem',
        linkedNoteId: linkedNoteId || undefined,
        config,
        previewDataUrl: previewDataUrl || existing?.previewDataUrl,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      savingSelfRef.current = true;
      onSaveAvatar(record, isNew);
      setEditingId(id);

      const noteThumb = bustPreviewDataUrl || record.previewDataUrl;
      if (linkedNoteId && noteThumb) {
        onApplyToCharacterNote(linkedNoteId, noteThumb, id);
      }
      onNotify(isNew ? 'Personagem criado e salvo.' : 'Personagem atualizado.');
    } finally {
      setSaving(false);
    }
  }, [
    saving,
    editingId,
    universeAvatars,
    renderPreviewDataUrl,
    universeId,
    name,
    linkedNoteId,
    config,
    onSaveAvatar,
    onApplyToCharacterNote,
    onNotify,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          void handleSave();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo, handleSave]);

  const handleLoadSaved = useCallback((av: CharacterAvatar) => {
    setEditingId(av.id);
    setName(av.name);
    setLinkedNoteId(av.linkedNoteId ?? '');
    setConfig(ensureGachaConfig(av.config));
    setHistory([]);
    setFuture([]);
    setMainMode('estudio');
  }, []);

  const handleNewCharacter = useCallback(() => {
    setEditingId(null);
    setName('Novo Personagem');
    setLinkedNoteId('');
    setConfig(ensureGachaConfig());
    setHistory([]);
    setFuture([]);
    setMainMode('estudio');
  }, []);

  const handleDuplicateVariant = useCallback(
    (source: CharacterAvatar, variantName: string) => {
      const now = new Date().toISOString();
      const id = generateId('avatar');
      const record: CharacterAvatar = {
        ...source,
        id,
        name: variantName,
        createdAt: now,
        updatedAt: now,
      };
      onSaveAvatar(record, true);
      onNotify(`Variante "${variantName}" criada.`);
    },
    [onSaveAvatar, onNotify]
  );

  const handleLinkNote = useCallback(
    async (avatar: CharacterAvatar | null, noteId: string) => {
      const targetId = avatar?.id ?? editingId ?? undefined;
      if (!avatar || avatar.id === editingId) {
        setLinkedNoteId(noteId);
      }
      if (avatar) {
        const updated: CharacterAvatar = {
          ...avatar,
          linkedNoteId: noteId || undefined,
          updatedAt: new Date().toISOString(),
        };
        onSaveAvatar(updated, false);
      }
      if (!noteId) {
        onNotify('Vínculo com ficha removido.');
        return;
      }
      const bustDataUrl = (await renderPreviewDataUrl(true)) ?? avatar?.previewDataUrl;
      if (bustDataUrl) {
        onApplyToCharacterNote(noteId, bustDataUrl, targetId);
        onNotify('Personagem vinculada à ficha (miniatura do busto aplicada).');
      } else {
        onNotify('Personagem vinculada à ficha.');
      }
    },
    [editingId, onSaveAvatar, renderPreviewDataUrl, onApplyToCharacterNote, onNotify]
  );

  const handleRandomize = useCallback(() => {
    updateGacha(randomizeGachaNebulaConfig(gacha, categoryCounts, { ...randLocks, pose: true }));
  }, [updateGacha, gacha, categoryCounts, randLocks]);

  const handleExportWebp = useCallback(async () => {
    const svg = svgRef.current;
    if (!svg) return;
    try {
      const inlined = await cloneSvgWithInlinedImages(svg);
      const blob = await svgElementToWebpBlob(inlined, 1024, 1024);
      await downloadImageAsWebp(`${sanitizePartSlug(name || 'personagem')}.webp`, blob);
      onNotify('Imagem WebP 1024×1024 exportada.');
    } catch {
      onNotify('Falha ao exportar imagem WebP.');
    }
  }, [name, onNotify]);

  const handleExportSvg = useCallback(async () => {
    const svg = svgRef.current;
    if (!svg) return;
    const inlined = await cloneSvgWithInlinedImages(svg);
    const standalone = prepareStandaloneAvatarSvg(inlined, { stripBackdrop: transparentExport });
    triggerFileDownload(
      `${sanitizePartSlug(name || 'personagem')}.svg`,
      standalone,
      'image/svg+xml;charset=utf-8'
    );
    onNotify('SVG independente exportado.');
  }, [name, transparentExport, onNotify]);

  const handleRefreshAvailableParts = useCallback(async () => {
    const svg = svgRef.current;
    if (!svg) return;
    const inlined = await cloneSvgWithInlinedImages(svg);
    const rawSvg = prepareStandaloneAvatarSvg(inlined, { stripBackdrop: true });
    const parts = discoverAvailableAvatarParts(rawSvg);
    setAvailableParts(parts);
    setSelectedPartIds((prev) => {
      if (prev.size === 0) return new Set(parts.map((p) => p.id));
      const validIds = new Set(parts.map((p) => p.id));
      const kept = Array.from(prev).filter((id) => validIds.has(id));
      return new Set(kept.length > 0 ? kept : parts.map((p) => p.id));
    });
  }, []);

  useEffect(() => {
    if (mainMode !== 'exportacao') return;
    const timer = window.setTimeout(() => {
      void handleRefreshAvailableParts();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [mainMode, handleRefreshAvailableParts]);

  const handleDownloadPartsZip = useCallback(async () => {
    const svg = svgRef.current;
    if (!svg || selectedPartIds.size === 0) return;
    const inlined = await cloneSvgWithInlinedImages(svg);
    const rawSvg = prepareStandaloneAvatarSvg(inlined, { stripBackdrop: true });
    const result = await buildAvatarPartsZip(rawSvg, name || 'personagem', Array.from(selectedPartIds), {
      framing: partFraming,
    });
    triggerBlobDownload(result.fileName, result.blob);
    onNotify('Pacote ZIP com partes modulares baixado.');
  }, [selectedPartIds, name, partFraming, onNotify]);

  const handleSendToStudio = useCallback(
    async (
      target: 'pixel_anim' | 'vector' | 'video' | 'rig_json',
      exportMode: 'image' | 'layered_group' = 'image'
    ) => {
      const svg = svgRef.current;
      if (!svg) return;
      const inlined = await cloneSvgWithInlinedImages(svg);
      const rigJson = JSON.stringify(buildAvatarRigManifest(name || 'personagem', config), null, 2);

      if (target === 'rig_json') {
        const rigSvg = serializeRig2dSvg(inlined);
        triggerFileDownload(
          `${sanitizePartSlug(name || 'personagem')}-rig.svg`,
          rigSvg,
          'image/svg+xml;charset=utf-8'
        );
        triggerFileDownload(
          `${sanitizePartSlug(name || 'personagem')}-rig.json`,
          rigJson,
          'application/json;charset=utf-8'
        );
        onNotify('Rig 2D (SVG + Manifesto JSON) exportado.');
        return;
      }

      if (!onSendToStudio) return;
      const rawSvg = prepareStandaloneAvatarSvg(inlined, { stripBackdrop: true });
      const charName = name.trim() || 'Personagem';

      if (exportMode === 'layered_group' && (target === 'vector' || target === 'pixel_anim')) {
        const discovered =
          availableParts.length > 0 ? availableParts : discoverAvailableAvatarParts(rawSvg);
        const idsToExport =
          selectedPartIds.size > 0
            ? Array.from(selectedPartIds)
            : discovered.map((p) => p.id);
        const bundle = buildLayeredCharacterExport(rawSvg, charName, idsToExport);
        const layeredParts: Array<{ id: string; label: string; svgText: string; pngBlob?: Blob }> = [];

        if (target === 'pixel_anim') {
          for (const part of bundle.parts) {
            const parser = new DOMParser();
            const doc = parser.parseFromString(part.svg, 'image/svg+xml');
            const partSvgEl = doc.documentElement as unknown as SVGSVGElement;
            const partBlob = await renderAvatarSvgToPngBlob(partSvgEl, 640, 1280).catch(() => undefined);
            layeredParts.push({
              id: part.id,
              label: part.label,
              svgText: part.svg,
              pngBlob: partBlob,
            });
          }
        } else {
          for (const part of bundle.parts) {
            layeredParts.push({
              id: part.id,
              label: part.label,
              svgText: part.svg,
            });
          }
        }

        const pngBlob =
          target === 'pixel_anim'
            ? await renderAvatarSvgToPngBlob(inlined, 640, 1280)
            : undefined;
        onSendToStudio({
          target,
          name: charName,
          svgText: bundle.groupedSvg,
          pngBlob,
          rigJson,
          exportMode: 'layered_group',
          layeredParts,
        });
        return;
      }

      const svgText =
        selectedPartIds.size > 0 && selectedPartIds.size < availableParts.length
          ? (extractAvatarPartsSvg(rawSvg, Array.from(selectedPartIds), { framing: partFraming })?.svg ?? rawSvg)
          : rawSvg;
      const pngBlob =
        target === 'pixel_anim' || target === 'video'
          ? await renderAvatarSvgToPngBlob(inlined, 640, 1280)
          : undefined;
      onSendToStudio({ target, name: charName, svgText, pngBlob, rigJson, exportMode: 'image' });
    },
    [name, config, onSendToStudio, onNotify, availableParts, selectedPartIds, partFraming]
  );

  const handleExportJson = useCallback(() => {
    const payload = JSON.stringify({ name, config }, null, 2);
    triggerFileDownload(
      `${sanitizePartSlug(name || 'personagem')}.json`,
      payload,
      'application/json;charset=utf-8'
    );
    onNotify('JSON do personagem baixado.');
  }, [name, config, onNotify]);

  const handleCopyJson = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify({ name, config }));
      onNotify('JSON copiado para a área de transferência.');
    } catch {
      onNotify('Não foi possível copiar o JSON.');
    }
  }, [name, config, onNotify]);

  const handleImportJsonFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}')) as {
            name?: string;
            config?: Partial<CharacterAvatarConfig>;
          };
          if (parsed.name) setName(parsed.name);
          if (parsed.config) {
            commitConfig(() => ensureGachaConfig(parsed.config));
          }
          onNotify('Personagem importado com sucesso.');
        } catch {
          onNotify('Arquivo JSON inválido.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    },
    [commitConfig, onNotify]
  );

  // ==================== EXTRA ITEMS MANAGER ====================

  const extraItems = gacha.extraItems ?? [];
  const selectedExtra = selectedExtraId
    ? extraItems.find((it) => it.id === selectedExtraId) ?? null
    : null;

  const renderExtraItemsBar = () => {
    if (extraItems.length === 0) return null;
    return (
      <div
        className="mb-2.5 rounded-lg border overflow-hidden"
        style={{ backgroundColor: 'var(--cg-surface-soft)', borderColor: 'var(--cg-accent)' }}
      >
        <button
          type="button"
          onClick={() => setExtrasDrawerOpen((v) => !v)}
          className="w-full px-2.5 h-8 flex items-center justify-between text-xs font-semibold cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--cg-accent-text)]" />
            <span>Peças Extras ({extraItems.length})</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${extrasDrawerOpen ? 'rotate-0' : '-rotate-90'}`}
          />
        </button>

        {extrasDrawerOpen ? (
          <div
            className="p-2 border-t space-y-2"
            style={{ borderColor: 'var(--cg-border)', backgroundColor: 'var(--cg-surface)' }}
          >
            <div className="flex flex-wrap gap-1">
              {extraItems.map((it) => {
                const active = it.id === selectedExtraId;
                return (
                  <div
                    key={it.id}
                    className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md border text-[11px]"
                    style={{
                      backgroundColor: active ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                      borderColor: active ? 'var(--cg-accent)' : 'var(--cg-border)',
                      color: active ? 'var(--cg-accent-text)' : 'var(--cg-ink)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCanvasMode('editar');
                        setSelectedSlot(null);
                        setSelectedExtraId(it.id);
                      }}
                      className="cursor-pointer truncate max-w-[120px]"
                    >
                      {it.label}
                    </button>
                    <AccessibleTooltip content={it.layerOrder === 'front' ? 'Frente → Trás' : 'Trás → Frente'}>
                      <button
                        type="button"
                        aria-label="Alternar ordem frente/trás"
                        onClick={() =>
                          updateExtraItem(it.id, {
                            layerOrder: it.layerOrder === 'front' ? 'back' : 'front',
                          })
                        }
                        className="w-5 h-5 inline-flex items-center justify-center rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                      >
                        <Layers className="w-3 h-3" />
                      </button>
                    </AccessibleTooltip>
                    <AccessibleTooltip content={`Remover ${it.label}`}>
                      <button
                        type="button"
                        aria-label={`Remover ${it.label}`}
                        onClick={() => removeExtraItem(it.id)}
                        className="w-5 h-5 inline-flex items-center justify-center rounded text-red-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </AccessibleTooltip>
                  </div>
                );
              })}
            </div>

            {selectedExtra ? (
              <div className="space-y-2">
                <GachaColorEditor
                  label={`Cor: ${selectedExtra.label}`}
                  colors={selectedExtra.colors}
                  layers={selectedExtra.limbKind === 'eye' ? EYE_LAYERS : THREE_LAYERS}
                  palette={
                    selectedExtra.limbKind === 'eye'
                      ? EYE_PALETTE
                      : selectedExtra.limbKind === 'arm' || selectedExtra.limbKind === 'leg'
                        ? SKIN_SWATCHES
                        : OUTFIT_PALETTE
                  }
                  onChange={(colors) => updateExtraItem(selectedExtra.id, { colors })}
                />

                {selectedExtra.limbKind === 'arm' || selectedExtra.limbKind === 'leg' ? (
                  <GachaColorEditor
                    label={`Cor Roupa: ${selectedExtra.label}`}
                    colors={
                      selectedExtra.limbSecondaryColors ??
                      (selectedExtra.limbKind === 'arm' ? gacha.sleevesColors : gacha.pantsColors)
                    }
                    layers={THREE_LAYERS}
                    palette={OUTFIT_PALETTE}
                    onChange={(limbSecondaryColors) =>
                      updateExtraItem(selectedExtra.id, { limbSecondaryColors })
                    }
                  />
                ) : null}

                {selectedExtra.limbKind === 'eye' ? (
                  <div className="p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[var(--cg-ink)]">
                        Mover pupila individualmente
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(selectedExtra.independentPupil)}
                        onClick={() =>
                          updateExtraItem(selectedExtra.id, {
                            independentPupil: !selectedExtra.independentPupil,
                          })
                        }
                        className="px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: selectedExtra.independentPupil
                            ? 'var(--cg-accent)'
                            : 'var(--cg-surface)',
                          borderColor: selectedExtra.independentPupil
                            ? 'var(--cg-accent)'
                            : 'var(--cg-border)',
                          color: selectedExtra.independentPupil ? '#ffffff' : 'var(--cg-ink-muted)',
                        }}
                      >
                        {selectedExtra.independentPupil ? 'Individual' : 'Em conjunto'}
                      </button>
                    </div>
                    {selectedExtra.independentPupil ? (
                      <div className="space-y-1.5 text-[11px]">
                        <label className="flex items-center gap-2">
                          <span className="w-12 text-[var(--cg-ink-muted)]">Pupila X</span>
                          <input
                            type="range"
                            min={-10}
                            max={10}
                            step={0.5}
                            value={selectedExtra.pupilDx ?? 0}
                            aria-label="Posição X da pupila do olho extra"
                            onChange={(e) =>
                              updateExtraItem(selectedExtra.id, { pupilDx: Number(e.target.value) })
                            }
                            className="flex-1 accent-[var(--cg-accent)]"
                          />
                          <span className="w-8 text-right font-mono tabular-nums text-[var(--cg-ink-muted)]">
                            {selectedExtra.pupilDx ?? 0}
                          </span>
                        </label>
                        <label className="flex items-center gap-2">
                          <span className="w-12 text-[var(--cg-ink-muted)]">Pupila Y</span>
                          <input
                            type="range"
                            min={-8}
                            max={8}
                            step={0.5}
                            value={selectedExtra.pupilDy ?? 0}
                            aria-label="Posição Y da pupila do olho extra"
                            onChange={(e) =>
                              updateExtraItem(selectedExtra.id, { pupilDy: Number(e.target.value) })
                            }
                            className="flex-1 accent-[var(--cg-accent)]"
                          />
                          <span className="w-8 text-right font-mono tabular-nums text-[var(--cg-ink-muted)]">
                            {selectedExtra.pupilDy ?? 0}
                          </span>
                        </label>
                        <label className="flex items-center gap-2">
                          <span className="w-12 text-[var(--cg-ink-muted)]">Escala</span>
                          <input
                            type="range"
                            min={0.45}
                            max={1.6}
                            step={0.05}
                            value={selectedExtra.pupilScale ?? 1}
                            aria-label="Escala da pupila do olho extra"
                            onChange={(e) =>
                              updateExtraItem(selectedExtra.id, {
                                pupilScale: Number(e.target.value),
                              })
                            }
                            className="flex-1 accent-[var(--cg-accent)]"
                          />
                          <span className="w-8 text-right font-mono tabular-nums text-[var(--cg-ink-muted)]">
                            {Math.round((selectedExtra.pupilScale ?? 1) * 100)}%
                          </span>
                        </label>
                      </div>
                    ) : (
                      <p className="text-[10px] text-[var(--cg-ink-muted)]">
                        Acompanhando automaticamente o olhar dos olhos originais.
                      </p>
                    )}
                    <GachaColorEditor
                      label={`Pupila: ${selectedExtra.label}`}
                      colors={selectedExtra.limbSecondaryColors ?? gacha.pupilLeftColors}
                      layers={THREE_LAYERS}
                      palette={EYE_PALETTE}
                      onChange={(limbSecondaryColors) =>
                        updateExtraItem(selectedExtra.id, { limbSecondaryColors })
                      }
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  };

  // ==================== ORGANIZED TABS ====================

  const renderBaseTab = () => {
    const skinColors: GachaSlotColors = { c1: gacha.skinColor, c2: gacha.skinOutline, c3: gacha.skinColor };
    return (
      <div className="space-y-2.5">
        {/* Compact Randomizer & Proportions bar (no pose presets!) */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-ink-muted)]">
            Base, Cabeça & Mãos
          </span>
          <div className="flex items-center gap-1">
            <AccessibleTooltip content="Travas do sorteio">
              <button
                type="button"
                aria-label="Travas do sorteio"
                onClick={() => setRandOpen((v) => !v)}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md border cursor-pointer"
                style={{
                  backgroundColor: randOpen ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                  borderColor: 'var(--cg-border)',
                  color: randOpen ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                }}
              >
                {Object.values(randLocks).some(Boolean) ? (
                  <Lock className="w-[14px] h-[14px]" />
                ) : (
                  <Unlock className="w-[14px] h-[14px]" />
                )}
              </button>
            </AccessibleTooltip>
            <AccessibleTooltip content="Sortear personagem">
              <button
                type="button"
                aria-label="Sortear personagem"
                onClick={handleRandomize}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md border cursor-pointer"
                style={{
                  backgroundColor: 'var(--cg-accent)',
                  borderColor: 'var(--cg-accent)',
                  color: '#ffffff',
                }}
              >
                <Dices className="w-[15px] h-[15px]" />
              </button>
            </AccessibleTooltip>
          </div>
        </div>

        {randOpen ? (
          <div
            className="flex flex-wrap gap-1 p-2 rounded-lg border"
            style={{ backgroundColor: 'var(--cg-surface-soft)', borderColor: 'var(--cg-border)' }}
          >
            {(
              [
                ['hair', 'Cabelo'],
                ['face', 'Rosto'],
                ['clothes', 'Roupas'],
                ['accessories', 'Acessórios'],
                ['colors', 'Cores'],
              ] as ReadonlyArray<readonly [RandLockKey, string]>
            ).map(([k, lbl]) => {
              const locked = Boolean(randLocks[k]);
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setRandLocks((prev) => ({ ...prev, [k]: !prev[k] }))}
                  className="px-2 py-0.5 text-[11px] rounded border inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: locked ? 'var(--cg-accent-soft)' : 'var(--cg-surface)',
                    borderColor: locked ? 'var(--cg-accent)' : 'var(--cg-border)',
                    color: locked ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                  }}
                >
                  {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  {lbl}
                </button>
              );
            })}
          </div>
        ) : null}

        <GachaColorEditor
          label="Pele"
          colors={skinColors}
          layers={TWO_LAYERS}
          palette={SKIN_SWATCHES}
          onChange={(next) => updateGacha({ skinColor: next.c1, skinOutline: next.c2 })}
          onAutoOutline={() => updateGacha({ skinOutline: deriveDarkOutline(gacha.skinColor, 0.58) })}
        />

        {/* Compact Proportions & Ground Shadow */}
        <div
          className="grid grid-cols-2 gap-x-3 gap-y-1.5 p-2 rounded-lg border text-[11px]"
          style={{ backgroundColor: 'var(--cg-surface-soft)', borderColor: 'var(--cg-border)' }}
        >
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--cg-ink-muted)] shrink-0">Corpo</span>
            <input
              type="range"
              min={0.75}
              max={1.3}
              step={0.02}
              value={gacha.bodyScale}
              aria-label="Escala do corpo"
              onChange={(e) => updateGacha({ bodyScale: Number(e.target.value) })}
              className="flex-1 min-w-0 accent-[var(--cg-accent)]"
            />
            <span className="w-8 text-right tabular-nums text-[var(--cg-ink-muted)]">
              {Math.round(gacha.bodyScale * 100)}%
            </span>
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--cg-ink-muted)] shrink-0">Cabeça</span>
            <input
              type="range"
              min={0.75}
              max={1.3}
              step={0.02}
              value={gacha.headScale}
              aria-label="Escala da cabeça"
              onChange={(e) => updateGacha({ headScale: Number(e.target.value) })}
              className="flex-1 min-w-0 accent-[var(--cg-accent)]"
            />
            <span className="w-8 text-right tabular-nums text-[var(--cg-ink-muted)]">
              {Math.round(gacha.headScale * 100)}%
            </span>
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--cg-ink-muted)] shrink-0">Sombra</span>
            <input
              type="range"
              min={0}
              max={20}
              step={1}
              value={gacha.shadow}
              aria-label="Estilo da sombra no chão"
              onChange={(e) => updateGacha({ shadow: Number(e.target.value) })}
              className="flex-1 min-w-0 accent-[var(--cg-accent)]"
            />
            <span className="w-8 text-right tabular-nums text-[var(--cg-ink-muted)]">
              {gacha.shadow > 0 ? `#${gacha.shadow}` : 'Off'}
            </span>
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--cg-ink-muted)] shrink-0">Opac.</span>
            <input
              type="range"
              min={0}
              max={0.85}
              step={0.05}
              value={gacha.shadowOpacity}
              aria-label="Opacidade da sombra no chão"
              onChange={(e) => updateGacha({ shadowOpacity: Number(e.target.value) })}
              className="flex-1 min-w-0 accent-[var(--cg-accent)]"
            />
            <span className="w-8 text-right tabular-nums text-[var(--cg-ink-muted)]">
              {Math.round(gacha.shadowOpacity * 100)}%
            </span>
          </label>
        </div>

        {/* Extra Limbs (Task 1 & 10) */}
        <StudioSection
          title="Membros Extras (Braços, Pernas, Olhos, Asas)"
          valueBadge={
            extraItems.filter((it) => Boolean(it.limbKind)).length > 0
              ? String(extraItems.filter((it) => Boolean(it.limbKind)).length)
              : '—'
          }
          open={openSections['base:extraLimbs'] ?? true}
          onToggle={() => toggleSection('base:extraLimbs')}
        >
          <p className="text-[11px] text-[var(--cg-ink-muted)]">
            Adicione membros extras totalmente articulados com o esqueleto, cor independente e pupilas sincronizadas ou individuais.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => handleAddExtraLimb('arm')}
              className="h-8 px-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] inline-flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
              <span>Braço</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddExtraLimb('leg')}
              className="h-8 px-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] inline-flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
              <span>Perna</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddExtraLimb('eye')}
              className="h-8 px-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] inline-flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
              <span>Olho</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddExtraLimb('wing')}
              className="h-8 px-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[var(--cg-accent)] inline-flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--cg-accent)]" />
              <span>Asa</span>
            </button>
          </div>
        </StudioSection>

        {/* Optional Individual Color per Limb (Task 12) */}
        <StudioSection
          title="Cor Individual por Membro (Opcional)"
          valueBadge={
            Object.keys(gacha.slotColorOverrides ?? {}).length > 0
              ? String(Object.keys(gacha.slotColorOverrides ?? {}).length)
              : '—'
          }
          open={Boolean(openSections['base:limbColors'])}
          onToggle={() => toggleSection('base:limbColors')}
        >
          <div className="space-y-1.5">
            {(
              [
                ['headSkin', 'Cabeça'],
                ['torsoSkin', 'Torso Superior'],
                ['torsoLowerSkin', 'Torso Inferior'],
                ['armLeftSkin', 'Braço Esq.'],
                ['armRightSkin', 'Braço Dir.'],
                ['forearmLeft', 'Antebraço Esq.'],
                ['forearmRight', 'Antebraço Dir.'],
                ['handLeft', 'Mão Esq.'],
                ['handRight', 'Mão Dir.'],
                ['thighLeftSkin', 'Coxa Esq.'],
                ['thighRightSkin', 'Coxa Dir.'],
                ['footLeftSkin', 'Perna/Pé Esq.'],
                ['footRightSkin', 'Perna/Pé Dir.'],
              ] as ReadonlyArray<readonly [GachaAdjustableSlotId, string]>
            ).map(([slotId, slotLbl]) => {
              const override = gacha.slotColorOverrides?.[slotId];
              return (
                <div key={slotId} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[var(--cg-ink)]">{slotLbl}</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleSetSlotColorOverride(slotId, override ? null : { ...skinColors })
                      }
                      className="px-2 py-0.5 rounded-md border text-[10px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: override ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                        borderColor: override ? 'var(--cg-accent)' : 'var(--cg-border)',
                        color: override ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                      }}
                    >
                      {override ? 'Personalizada (Reset)' : 'Usar Padrão'}
                    </button>
                  </div>
                  {override ? (
                    <GachaColorEditor
                      label={slotLbl}
                      colors={override}
                      layers={TWO_LAYERS}
                      palette={SKIN_SWATCHES}
                      onChange={(next) => handleSetSlotColorOverride(slotId, next)}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </StudioSection>

        {/* Custom Vector Assets from VectorCraft (Task 9) */}
        <StudioSection
          title="Peças Personalizadas (Vetor ↔ Personagem)"
          valueBadge={customAssets.length > 0 ? String(customAssets.length) : '—'}
          open={Boolean(openSections['base:customVector'])}
          onToggle={() => toggleSection('base:customVector')}
        >
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => customSvgInputRef.current?.click()}
                className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar SVG do Vetor</span>
              </button>
              <input
                ref={customSvgInputRef}
                type="file"
                accept="image/svg+xml,.svg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const parsed = parseSvgForCustomAsset(
                      String(reader.result || ''),
                      file.name.replace(/\.svg$/i, ''),
                      'headAcc'
                    );
                    if (!parsed) {
                      onNotify('Arquivo SVG inválido.');
                      return;
                    }
                    handleAddCustomVectorAsset(parsed);
                    onNotify(`Peça vetorial "${parsed.name}" adicionada!`);
                  };
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
            </div>
            {customAssets.length > 0 ? (
              <div className="grid grid-cols-2 gap-1.5">
                {customAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="flex items-center justify-between gap-1.5 p-1.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]"
                  >
                    <button
                      type="button"
                      onClick={() => handleAddCustomVectorAsset(asset)}
                      className="flex-1 min-w-0 text-left text-[11px] font-medium text-[var(--cg-ink)] truncate cursor-pointer"
                    >
                      + {asset.name}
                    </button>
                    <AccessibleTooltip content="Remover da biblioteca">
                      <button
                        type="button"
                        aria-label={`Remover asset ${asset.name}`}
                        onClick={() => {
                          const next = customAssets.filter((a) => a.id !== asset.id);
                          setCustomAssets(next);
                          saveCustomGachaAssets(next);
                        }}
                        className="w-5 h-5 inline-flex items-center justify-center rounded text-red-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </AccessibleTooltip>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-[var(--cg-ink-muted)]">
                Importe qualquer arquivo `.svg` exportado do modo Vetor para usar como peça manipulável.
              </p>
            )}
          </div>
        </StudioSection>

        {/* Decoupled Bust Contour & Split Torso */}
        <StudioSection
          title="Busto & Tronco"
          valueBadge={inclusive.bustContour !== 'nenhum' ? inclusive.bustContour : '—'}
          open={openSections['base:bodyDiversity'] ?? true}
          onToggle={() => toggleSection('base:bodyDiversity')}
        >
          <GachaBodyDiversityControls
            inclusive={inclusive}
            onPatchInclusive={updateInclusive}
            slotAdjust={{
              adjustments: gacha.adjustments,
              hiddenSlots: gacha.hiddenSlots,
              onChange: updateAdjustment,
              onToggleHidden: toggleSlotHidden,
              onReset: resetAdjustment,
            }}
          />
        </StudioSection>

        {/* Head Shape directly in Base tab */}
        <StudioSection
          title="Formato da Cabeça"
          valueBadge={`#${gacha.headShape}`}
          totalCount={countOf('headShape', 31)}
          open={Boolean(openSections['base:headShape'])}
          onToggle={() => toggleSection('base:headShape')}
        >
          <GachaAdjustPanel
            slotId="head"
            slotLabel="Cabeça"
            adjustment={gacha.adjustments.head}
            onChange={(adj) => updateAdjustment('head', adj)}
            onReset={() => resetAdjustment('head')}
          />
          <GachaAssetGrid
            category="headShape"
            label="Cabeça"
            totalCount={countOf('headShape', 31)}
            value={gacha.headShape}
            allowNone={false}
            compactHeader
            colors={skinColors}
            onChange={(headShape) => updateGacha({ headShape })}
          />
        </StudioSection>

        {/* Left & Right Hands (split Forearm + Palm/Hand) directly in Base tab */}
        <StudioSection
          title="Mão & Antebraço Esq. (Frente)"
          valueBadge={`#${gacha.handLeft}`}
          totalCount={countOf('hands', 64)}
          open={Boolean(openSections['base:handLeft'])}
          onToggle={() => toggleSection('base:handLeft')}
        >
          <GachaAdjustPanel
            slotId="forearmLeft"
            slotLabel="Antebraço Esq."
            adjustment={getSlotAdjustment(gacha.adjustments, 'forearmLeft')}
            hidden={Boolean(gacha.hiddenSlots?.forearmLeft)}
            onChange={(adj) => updateAdjustment('forearmLeft', adj)}
            onToggleHidden={() => toggleSlotHidden('forearmLeft')}
            onReset={() => resetAdjustment('forearmLeft')}
          />
          <GachaAdjustPanel
            slotId="handLeft"
            slotLabel="Mão Esq."
            adjustment={getSlotAdjustment(gacha.adjustments, 'handLeft')}
            hidden={Boolean(gacha.hiddenSlots?.handLeft)}
            onChange={(adj) => updateAdjustment('handLeft', adj)}
            onToggleHidden={() => toggleSlotHidden('handLeft')}
            onReset={() => resetAdjustment('handLeft')}
          />
          <GachaAssetGrid
            category="hands"
            label="Mão Esq."
            totalCount={countOf('hands', 64)}
            value={gacha.handLeft}
            allowNone={false}
            compactHeader
            colors={skinColors}
            onChange={(handLeft) => updateGacha({ handLeft })}
          />
        </StudioSection>

        <StudioSection
          title="Mão & Antebraço Dir. (Trás)"
          valueBadge={`#${gacha.handRight}`}
          totalCount={countOf('hands', 64)}
          open={Boolean(openSections['base:handRight'])}
          onToggle={() => toggleSection('base:handRight')}
        >
          <GachaAdjustPanel
            slotId="forearmRight"
            slotLabel="Antebraço Dir."
            adjustment={getSlotAdjustment(gacha.adjustments, 'forearmRight')}
            hidden={Boolean(gacha.hiddenSlots?.forearmRight)}
            onChange={(adj) => updateAdjustment('forearmRight', adj)}
            onToggleHidden={() => toggleSlotHidden('forearmRight')}
            onReset={() => resetAdjustment('forearmRight')}
          />
          <GachaAdjustPanel
            slotId="handRight"
            slotLabel="Mão Dir."
            adjustment={getSlotAdjustment(gacha.adjustments, 'handRight')}
            hidden={Boolean(gacha.hiddenSlots?.handRight)}
            onChange={(adj) => updateAdjustment('handRight', adj)}
            onToggleHidden={() => toggleSlotHidden('handRight')}
            onReset={() => resetAdjustment('handRight')}
          />
          <GachaAssetGrid
            category="hands"
            label="Mão Dir."
            totalCount={countOf('hands', 64)}
            value={gacha.handRight}
            allowNone={false}
            compactHeader
            colors={skinColors}
            onChange={(handRight) => updateGacha({ handRight })}
          />
        </StudioSection>
      </div>
    );
  };

  const renderHairTab = () => {
    const sections: ReadonlyArray<{
      key: string;
      cat: GachaPartCategoryKey;
      slot: GachaAdjustableSlotId;
      label: string;
      val: number;
      fallback: number;
      set: (v: number) => void;
    }> = [
      { key: 'hair:frontHair', cat: 'frontHair', slot: 'frontHair', label: 'Franja', val: gacha.frontHair, fallback: 425, set: (frontHair) => updateGacha({ frontHair }) },
      { key: 'hair:rearHair', cat: 'rearHair', slot: 'rearHair', label: 'Cabelo Traseiro', val: gacha.rearHair, fallback: 360, set: (rearHair) => updateGacha({ rearHair }) },
      { key: 'hair:backHair', cat: 'backHair', slot: 'backHair', label: 'Cabelo de Fundo', val: gacha.backHair, fallback: 147, set: (backHair) => updateGacha({ backHair }) },
      { key: 'hair:ponytail', cat: 'ponytail', slot: 'ponytail', label: 'Rabo de Cavalo 1', val: gacha.ponytail, fallback: 138, set: (ponytail) => updateGacha({ ponytail }) },
      { key: 'hair:ponytail2', cat: 'ponytail', slot: 'ponytail2', label: 'Rabo de Cavalo 2', val: gacha.ponytail2, fallback: 138, set: (ponytail2) => updateGacha({ ponytail2 }) },
      { key: 'hair:sideHairLeft', cat: 'sideHair', slot: 'sideHairLeft', label: 'Mecha Lateral Esq.', val: gacha.sideHairLeft, fallback: 73, set: (sideHairLeft) => updateGacha({ sideHairLeft }) },
      { key: 'hair:sideHairRight', cat: 'sideHair', slot: 'sideHairRight', label: 'Mecha Lateral Dir.', val: gacha.sideHairRight, fallback: 73, set: (sideHairRight) => updateGacha({ sideHairRight }) },
      { key: 'hair:ahoge', cat: 'ahoge', slot: 'ahoge', label: 'Ahoge (Topo)', val: gacha.ahoge, fallback: 70, set: (ahoge) => updateGacha({ ahoge }) },
    ];

    return (
      <div className="space-y-2">
        <GachaColorEditor
          label="Cores do Cabelo"
          colors={gacha.hairColors}
          layers={DEFAULT_HAIR_LAYERS}
          palette={HAIR_PALETTE}
          onChange={(hairColors) => updateGacha({ hairColors })}
          extraControl={
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-[var(--cg-ink-muted)] shrink-0">Degradê</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={gacha.hairFadeOpacity}
                aria-label="Opacidade do degradê do cabelo"
                onChange={(e) => updateGacha({ hairFadeOpacity: Number(e.target.value) })}
                className="flex-1 accent-[var(--cg-accent)]"
              />
              <span className="w-8 text-right tabular-nums text-[var(--cg-ink-muted)]">
                {Math.round(gacha.hairFadeOpacity * 100)}%
              </span>
            </div>
          }
        />

        {sections.map((sec) => (
          <StudioSection
            key={sec.key}
            title={sec.label}
            valueBadge={sec.val > 0 ? `#${sec.val}` : '—'}
            totalCount={countOf(sec.cat, sec.fallback)}
            open={Boolean(openSections[sec.key])}
            onToggle={() => toggleSection(sec.key)}
            onClear={sec.val > 0 ? () => sec.set(0) : undefined}
          >
            <GachaAdjustPanel
              slotId={sec.slot}
              slotLabel={sec.label}
              adjustment={getSlotAdjustment(gacha.adjustments, sec.slot)}
              hidden={Boolean(gacha.hiddenSlots?.[sec.slot])}
              onChange={(adj) => updateAdjustment(sec.slot, adj)}
              onToggleHidden={() => toggleSlotHidden(sec.slot)}
              onReset={() => resetAdjustment(sec.slot)}
            />
            <GachaAssetGrid
              category={sec.cat}
              label={sec.label}
              totalCount={countOf(sec.cat, sec.fallback)}
              value={sec.val}
              compactHeader
              colors={gacha.hairColors}
              onChange={sec.set}
              onAddExtra={(idx) => handleAddExtraItem(sec.cat, sec.label, idx, gacha.hairColors)}
            />
          </StudioSection>
        ))}
      </div>
    );
  };

  const renderFaceTab = () => (
    <div className="space-y-2">
      <StudioSection
        title="Detalhes Finos (Anisocoria, Vitiligo, Presas, Aparelho)"
        open={Boolean(openSections['face:inclusive'])}
        onToggle={() => toggleSection('face:inclusive')}
      >
        <GachaFaceInclusiveDetails
          inclusive={inclusive}
          onPatchInclusive={updateInclusive}
          slotAdjust={{
            adjustments: gacha.adjustments,
            hiddenSlots: gacha.hiddenSlots,
            onChange: updateAdjustment,
            onToggleHidden: toggleSlotHidden,
            onReset: resetAdjustment,
          }}
        />
      </StudioSection>

      <StudioSection
        title="Olhos"
        valueBadge={gacha.eyeLeft > 0 ? `#${gacha.eyeLeft}` : '—'}
        totalCount={countOf('eyeLeft', 210)}
        open={Boolean(openSections['face:eyes'])}
        onToggle={() => toggleSection('face:eyes')}
        onClear={gacha.eyeLeft > 0 ? () => updateGacha({ eyeLeft: 0, eyeRight: 0 }) : undefined}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--cg-ink-muted)]">Heterocromia & Olhos Extras</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleAddExtraLimb('eye')}
              className="px-2 py-0.5 text-[11px] rounded border inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: 'var(--cg-surface-soft)',
                borderColor: 'var(--cg-border)',
                color: 'var(--cg-ink)',
              }}
            >
              <Plus className="w-3 h-3 text-[var(--cg-accent)]" />
              <span>Olho Extra</span>
            </button>
            <button
              type="button"
              onClick={() => updateGacha({ linkEyes: !gacha.linkEyes })}
              className="px-2 py-0.5 text-[11px] rounded border cursor-pointer"
              style={{
                backgroundColor: !gacha.linkEyes ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                borderColor: !gacha.linkEyes ? 'var(--cg-accent)' : 'var(--cg-border)',
                color: !gacha.linkEyes ? 'var(--cg-accent-text)' : 'var(--cg-ink)',
              }}
            >
              {gacha.linkEyes ? 'Vinculados' : 'Independentes'}
            </button>
          </div>
        </div>
        <EyeGazeControl
          x={gacha.eyeGazeX ?? 0}
          y={gacha.eyeGazeY ?? 0}
          onChange={(eyeGazeX, eyeGazeY, commit) => updateGacha({ eyeGazeX, eyeGazeY }, commit)}
        />
        <GachaColorEditor
          label={gacha.linkEyes ? 'Cor dos Olhos' : 'Olho Esquerdo'}
          colors={gacha.eyeLeftColors}
          layers={EYE_LAYERS}
          palette={EYE_PALETTE}
          onChange={(eyeLeftColors) =>
            updateGacha(
              gacha.linkEyes
                ? { eyeLeftColors, eyeRightColors: eyeLeftColors }
                : { eyeLeftColors }
            )
          }
        />
        {!gacha.linkEyes ? (
          <GachaColorEditor
            label="Olho Direito"
            colors={gacha.eyeRightColors}
            layers={EYE_LAYERS}
            palette={EYE_PALETTE}
            onChange={(eyeRightColors) => updateGacha({ eyeRightColors })}
          />
        ) : null}
        <GachaAssetGrid
          category="eyeLeft"
          label={gacha.linkEyes ? 'Olhos' : 'Olho Esq.'}
          totalCount={countOf('eyeLeft', 210)}
          value={gacha.eyeLeft}
          compactHeader
          colors={gacha.eyeLeftColors}
          onChange={(v) => updateGacha(gacha.linkEyes ? { eyeLeft: v, eyeRight: v } : { eyeLeft: v })}
          onAddExtra={(idx) => handleAddExtraLimb('eye', idx)}
        />
        {!gacha.linkEyes ? (
          <GachaAssetGrid
            category="eyeRight"
            label="Olho Dir."
            totalCount={countOf('eyeRight', 210)}
            value={gacha.eyeRight}
            colors={gacha.eyeRightColors}
            onChange={(eyeRight) => updateGacha({ eyeRight })}
          />
        ) : null}
      </StudioSection>

      <StudioSection
        title="Pupilas"
        valueBadge={gacha.pupilLeft > 0 ? `#${gacha.pupilLeft}` : '—'}
        totalCount={countOf('pupils', 140)}
        open={Boolean(openSections['face:pupils'])}
        onToggle={() => toggleSection('face:pupils')}
        onClear={gacha.pupilLeft > 0 ? () => updateGacha({ pupilLeft: 0, pupilRight: 0 }) : undefined}
      >
        <GachaColorEditor
          label="Cor das Pupilas"
          colors={gacha.pupilLeftColors}
          layers={THREE_LAYERS}
          palette={EYE_PALETTE}
          onChange={(c) => updateGacha({ pupilLeftColors: c, pupilRightColors: c })}
        />
        <GachaAssetGrid
          category="pupils"
          label="Pupilas"
          totalCount={countOf('pupils', 140)}
          value={gacha.pupilLeft}
          compactHeader
          colors={gacha.pupilLeftColors}
          onChange={(v) => updateGacha({ pupilLeft: v, pupilRight: v })}
          onAddExtra={(idx) => handleAddExtraItem('pupils', 'Pupila', idx, gacha.pupilLeftColors)}
        />
      </StudioSection>

      <StudioSection
        title="Brilho dos Olhos"
        valueBadge={gacha.eyeHighlight > 0 ? `#${gacha.eyeHighlight}` : '—'}
        totalCount={countOf('eyeHighlight', 34)}
        open={Boolean(openSections['face:eyeHighlight'])}
        onToggle={() => toggleSection('face:eyeHighlight')}
        onClear={gacha.eyeHighlight > 0 ? () => updateGacha({ eyeHighlight: 0 }) : undefined}
      >
        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-[var(--cg-ink-muted)]">Opacidade</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={gacha.eyeHighlightOpacity}
            aria-label="Opacidade do brilho dos olhos"
            onChange={(e) => updateGacha({ eyeHighlightOpacity: Number(e.target.value) })}
            className="flex-1 accent-[var(--cg-accent)]"
          />
          <span className="w-8 text-right tabular-nums text-[var(--cg-ink-muted)]">
            {Math.round(gacha.eyeHighlightOpacity * 100)}%
          </span>
        </div>
        <GachaAssetGrid
          category="eyeHighlight"
          label="Brilho"
          totalCount={countOf('eyeHighlight', 34)}
          value={gacha.eyeHighlight}
          compactHeader
          colors={{ c1: '#ffffff', c2: '#ffffff', c3: '#ffffff' }}
          onChange={(eyeHighlight) => updateGacha({ eyeHighlight })}
        />
      </StudioSection>

      <StudioSection
        title="Sobrancelhas"
        valueBadge={gacha.eyebrowLeft > 0 ? `#${gacha.eyebrowLeft}` : '—'}
        totalCount={countOf('eyebrows', 126)}
        open={Boolean(openSections['face:eyebrows'])}
        onToggle={() => toggleSection('face:eyebrows')}
        onClear={gacha.eyebrowLeft > 0 ? () => updateGacha({ eyebrowLeft: 0, eyebrowRight: 0 }) : undefined}
      >
        <GachaColorEditor
          label="Sobrancelhas"
          colors={gacha.eyebrowColors}
          layers={TWO_LAYERS}
          palette={HAIR_PALETTE}
          onChange={(eyebrowColors) => updateGacha({ eyebrowColors })}
        />
        <GachaAssetGrid
          category="eyebrows"
          label="Sobrancelha"
          totalCount={countOf('eyebrows', 126)}
          value={gacha.eyebrowLeft}
          compactHeader
          colors={gacha.eyebrowColors}
          onChange={(v) => updateGacha({ eyebrowLeft: v, eyebrowRight: v })}
          onAddExtra={(idx) => handleAddExtraItem('eyebrows', 'Sobrancelha', idx, gacha.eyebrowColors)}
        />
      </StudioSection>

      <StudioSection
        title="Boca / Expressão"
        valueBadge={gacha.mouth > 0 ? `#${gacha.mouth}` : '—'}
        totalCount={countOf('mouth', 358)}
        open={Boolean(openSections['face:mouth'])}
        onToggle={() => toggleSection('face:mouth')}
        onClear={gacha.mouth > 0 ? () => updateGacha({ mouth: 0 }) : undefined}
      >
        <GachaColorEditor
          label="Boca"
          colors={gacha.mouthColors}
          layers={THREE_LAYERS}
          palette={LIP_PALETTE}
          onChange={(mouthColors) => updateGacha({ mouthColors })}
        />
        <GachaAssetGrid
          category="mouth"
          label="Boca"
          totalCount={countOf('mouth', 358)}
          value={gacha.mouth}
          compactHeader
          colors={gacha.mouthColors}
          onChange={(mouth) => updateGacha({ mouth })}
          onAddExtra={(idx) => handleAddExtraItem('mouth', 'Boca', idx, gacha.mouthColors)}
        />
      </StudioSection>

      <StudioSection
        title="Nariz"
        valueBadge={gacha.nose > 0 ? `#${gacha.nose}` : '—'}
        totalCount={countOf('nose', 57)}
        open={Boolean(openSections['face:nose'])}
        onToggle={() => toggleSection('face:nose')}
        onClear={gacha.nose > 0 ? () => updateGacha({ nose: 0 }) : undefined}
      >
        <GachaColorEditor
          label="Nariz"
          colors={gacha.noseColors}
          layers={TWO_LAYERS}
          palette={SKIN_SWATCHES}
          onChange={(noseColors) => updateGacha({ noseColors })}
        />
        <GachaAssetGrid
          category="nose"
          label="Nariz"
          totalCount={countOf('nose', 57)}
          value={gacha.nose}
          compactHeader
          colors={gacha.noseColors}
          onChange={(nose) => updateGacha({ nose })}
        />
      </StudioSection>

      <StudioSection
        title="Blush / Rubor"
        valueBadge={gacha.blush > 0 ? `#${gacha.blush}` : '—'}
        totalCount={countOf('blush', 58)}
        open={Boolean(openSections['face:blush'])}
        onToggle={() => toggleSection('face:blush')}
        onClear={gacha.blush > 0 ? () => updateGacha({ blush: 0 }) : undefined}
      >
        <GachaColorEditor
          label="Blush"
          colors={{ c1: gacha.blushColor, c2: gacha.blushColor, c3: gacha.blushColor }}
          layers={[{ key: 'c1', label: 'Cor' }]}
          palette={LIP_PALETTE}
          onChange={(c) => updateGacha({ blushColor: c.c1 })}
          extraControl={
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-[var(--cg-ink-muted)]">Intensidade</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={gacha.blushOpacity}
                aria-label="Intensidade do blush"
                onChange={(e) => updateGacha({ blushOpacity: Number(e.target.value) })}
                className="flex-1 accent-[var(--cg-accent)]"
              />
              <span className="w-8 text-right tabular-nums text-[var(--cg-ink-muted)]">
                {Math.round(gacha.blushOpacity * 100)}%
              </span>
            </div>
          }
        />
        <GachaAssetGrid
          category="blush"
          label="Blush"
          totalCount={countOf('blush', 58)}
          value={gacha.blush}
          compactHeader
          colors={{ c1: gacha.blushColor, c2: gacha.blushColor, c3: gacha.blushColor }}
          onChange={(blush) => updateGacha({ blush })}
          onAddExtra={(idx) =>
            handleAddExtraItem('blush', 'Blush', idx, {
              c1: gacha.blushColor,
              c2: gacha.blushColor,
              c3: gacha.blushColor,
            })
          }
        />
      </StudioSection>

      <StudioSection
        title="Sombra Facial"
        valueBadge={gacha.faceShadow > 0 ? `#${gacha.faceShadow}` : '—'}
        totalCount={countOf('faceShadow', 30)}
        open={Boolean(openSections['face:faceShadow'])}
        onToggle={() => toggleSection('face:faceShadow')}
        onClear={gacha.faceShadow > 0 ? () => updateGacha({ faceShadow: 0 }) : undefined}
      >
        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-[var(--cg-ink-muted)]">Intensidade</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={gacha.faceShadowOpacity}
            aria-label="Intensidade da sombra facial"
            onChange={(e) => updateGacha({ faceShadowOpacity: Number(e.target.value) })}
            className="flex-1 accent-[var(--cg-accent)]"
          />
          <span className="w-8 text-right tabular-nums text-[var(--cg-ink-muted)]">
            {Math.round(gacha.faceShadowOpacity * 100)}%
          </span>
        </div>
        <GachaAssetGrid
          category="faceShadow"
          label="Sombra Facial"
          totalCount={countOf('faceShadow', 30)}
          value={gacha.faceShadow}
          compactHeader
          colors={{ c1: '#1a1530', c2: '#1a1530', c3: '#1a1530' }}
          onChange={(faceShadow) => updateGacha({ faceShadow })}
        />
      </StudioSection>

      <StudioSection
        title="Orelhas"
        valueBadge={gacha.earLeft > 0 ? `#${gacha.earLeft}` : '—'}
        totalCount={countOf('ears', 83)}
        open={Boolean(openSections['face:ears'])}
        onToggle={() => toggleSection('face:ears')}
        onClear={gacha.earLeft > 0 ? () => updateGacha({ earLeft: 0, earRight: 0 }) : undefined}
      >
        <GachaColorEditor
          label="Orelhas (Ambas)"
          colors={gacha.earColors}
          layers={THREE_LAYERS}
          palette={SKIN_SWATCHES}
          onChange={(earColors) => updateGacha({ earColors })}
        />
        <div className="flex flex-wrap gap-1.5">
          {(['earLeft', 'earRight'] as const).map((sideSlot) => {
            const sideLabel = sideSlot === 'earLeft' ? 'Orelha Esq.' : 'Orelha Dir.';
            const ov = gacha.slotColorOverrides?.[sideSlot];
            return (
              <button
                key={sideSlot}
                type="button"
                onClick={() => handleSetSlotColorOverride(sideSlot, ov ? null : { ...gacha.earColors })}
                className="px-2 py-0.5 text-[10px] rounded border cursor-pointer"
                style={{
                  backgroundColor: ov ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                  borderColor: ov ? 'var(--cg-accent)' : 'var(--cg-border)',
                  color: ov ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                }}
              >
                {ov ? `${sideLabel}: Cor Própria (Reset)` : `+ Cor ${sideLabel}`}
              </button>
            );
          })}
        </div>
        {gacha.slotColorOverrides?.earLeft ? (
          <GachaColorEditor
            label="Cor: Orelha Esq."
            colors={gacha.slotColorOverrides.earLeft}
            layers={THREE_LAYERS}
            palette={SKIN_SWATCHES}
            onChange={(c) => handleSetSlotColorOverride('earLeft', c)}
          />
        ) : null}
        {gacha.slotColorOverrides?.earRight ? (
          <GachaColorEditor
            label="Cor: Orelha Dir."
            colors={gacha.slotColorOverrides.earRight}
            layers={THREE_LAYERS}
            palette={SKIN_SWATCHES}
            onChange={(c) => handleSetSlotColorOverride('earRight', c)}
          />
        ) : null}
        <GachaAssetGrid
          category="ears"
          label="Orelhas"
          totalCount={countOf('ears', 83)}
          value={gacha.earLeft}
          compactHeader
          colors={gacha.earColors}
          onChange={(v) => updateGacha({ earLeft: v, earRight: v })}
          onAddExtra={(idx) => handleAddExtraItem('ears', 'Orelha', idx, gacha.earColors)}
        />
      </StudioSection>
    </div>
  );

  const renderClothesTab = () => {
    const items: ReadonlyArray<{
      key: string;
      cat: GachaPartCategoryKey;
      slot: GachaAdjustableSlotId;
      rightSlot?: GachaAdjustableSlotId;
      label: string;
      val: number;
      fallback: number;
      colors: GachaSlotColors;
      setVal: (v: number) => void;
      setCol: (c: GachaSlotColors) => void;
    }> = [
      { key: 'cloth:shirt', cat: 'shirt', slot: 'shirt', label: 'Camisa', val: gacha.shirt, fallback: 324, colors: gacha.shirtColors, setVal: (shirt) => updateGacha({ shirt }), setCol: (shirtColors) => updateGacha({ shirtColors }) },
      { key: 'cloth:shirtExtra', cat: 'shirtExtra', slot: 'shirtExtra', label: 'Camisa 2', val: gacha.shirtExtra, fallback: 309, colors: gacha.shirtExtraColors, setVal: (shirtExtra) => updateGacha({ shirtExtra }), setCol: (shirtExtraColors) => updateGacha({ shirtExtraColors }) },
      { key: 'cloth:jacket', cat: 'jacket', slot: 'jacket', label: 'Jaqueta', val: gacha.jacket, fallback: 151, colors: gacha.jacketColors, setVal: (jacket) => updateGacha({ jacket }), setCol: (jacketColors) => updateGacha({ jacketColors }) },
      { key: 'cloth:shirtLogo', cat: 'shirtLogo', slot: 'shirtLogo', label: 'Estampa', val: gacha.shirtLogo, fallback: 94, colors: gacha.shirtLogoColors, setVal: (shirtLogo) => updateGacha({ shirtLogo }), setCol: (shirtLogoColors) => updateGacha({ shirtLogoColors }) },
      { key: 'cloth:sleeves', cat: 'sleevesUpper', slot: 'sleevesLeft', rightSlot: 'sleevesRight', label: 'Mangas', val: gacha.sleeves, fallback: 184, colors: gacha.sleevesColors, setVal: (sleeves) => updateGacha({ sleeves }), setCol: (sleevesColors) => updateGacha({ sleevesColors }) },
      { key: 'cloth:shoulder', cat: 'shoulder', slot: 'shoulderLeft', rightSlot: 'shoulderRight', label: 'Ombreiras', val: gacha.shoulder, fallback: 42, colors: gacha.shoulderColors, setVal: (shoulder) => updateGacha({ shoulder }), setCol: (shoulderColors) => updateGacha({ shoulderColors }) },
      { key: 'cloth:wrist', cat: 'wrist', slot: 'wristLeft', rightSlot: 'wristRight', label: 'Pulsos', val: gacha.wrist, fallback: 57, colors: gacha.wristColors, setVal: (wrist) => updateGacha({ wrist }), setCol: (wristColors) => updateGacha({ wristColors }) },
      { key: 'cloth:gloves', cat: 'gloves', slot: 'glovesLeft', rightSlot: 'glovesRight', label: 'Luvas', val: gacha.gloves, fallback: 20, colors: gacha.glovesColors, setVal: (gloves) => updateGacha({ gloves }), setCol: (glovesColors) => updateGacha({ glovesColors }) },
      { key: 'cloth:pants', cat: 'pantsThigh', slot: 'pantsThighLeft', rightSlot: 'pantsThighRight', label: 'Calças', val: gacha.pants, fallback: 90, colors: gacha.pantsColors, setVal: (pants) => updateGacha({ pants }), setCol: (pantsColors) => updateGacha({ pantsColors }) },
      { key: 'cloth:socks', cat: 'socksLeg', slot: 'socksLegLeft', rightSlot: 'socksLegRight', label: 'Meias', val: gacha.socks, fallback: 170, colors: gacha.socksColors, setVal: (socks) => updateGacha({ socks }), setCol: (socksColors) => updateGacha({ socksColors }) },
      { key: 'cloth:thighAcc', cat: 'thighAcc', slot: 'thighAccLeft', rightSlot: 'thighAccRight', label: 'Acessório Coxa', val: gacha.thighAcc, fallback: 24, colors: gacha.thighAccColors, setVal: (thighAcc) => updateGacha({ thighAcc }), setCol: (thighAccColors) => updateGacha({ thighAccColors }) },
      { key: 'cloth:knee', cat: 'knee', slot: 'kneeLeft', rightSlot: 'kneeRight', label: 'Joelheiras', val: gacha.knee, fallback: 39, colors: gacha.kneeColors, setVal: (knee) => updateGacha({ knee }), setCol: (kneeColors) => updateGacha({ kneeColors }) },
      { key: 'cloth:shoes', cat: 'shoes', slot: 'shoeLeft', rightSlot: 'shoeRight', label: 'Sapatos', val: gacha.shoes, fallback: 152, colors: gacha.shoesColors, setVal: (shoes) => updateGacha({ shoes }), setCol: (shoesColors) => updateGacha({ shoesColors }) },
    ];

    return (
      <div className="space-y-2">
        {items.map((item) => (
          <StudioSection
            key={item.key}
            title={item.label}
            valueBadge={item.val > 0 ? `#${item.val}` : '—'}
            totalCount={countOf(item.cat, item.fallback)}
            open={Boolean(openSections[item.key])}
            onToggle={() => toggleSection(item.key)}
            onClear={item.val > 0 ? () => item.setVal(0) : undefined}
          >
            <GachaColorEditor
              label={`Cores: ${item.label}`}
              colors={item.colors}
              layers={THREE_LAYERS}
              palette={OUTFIT_PALETTE}
              onChange={item.setCol}
            />
            {item.rightSlot ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {([
                    [item.slot, `${item.label} Esq.`],
                    [item.rightSlot, `${item.label} Dir.`],
                  ] as const).map(([sideSlot, sideLabel]) => {
                    const ov = gacha.slotColorOverrides?.[sideSlot];
                    return (
                      <button
                        key={sideSlot}
                        type="button"
                        onClick={() => handleSetSlotColorOverride(sideSlot, ov ? null : { ...item.colors })}
                        className="px-2 py-0.5 text-[10px] rounded border cursor-pointer"
                        style={{
                          backgroundColor: ov ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                          borderColor: ov ? 'var(--cg-accent)' : 'var(--cg-border)',
                          color: ov ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                        }}
                      >
                        {ov ? `${sideLabel}: Cor Própria (Reset)` : `+ Cor ${sideLabel}`}
                      </button>
                    );
                  })}
                </div>
                {gacha.slotColorOverrides?.[item.slot] ? (
                  <GachaColorEditor
                    label={`Cor: ${item.label} Esq.`}
                    colors={gacha.slotColorOverrides[item.slot]!}
                    layers={THREE_LAYERS}
                    palette={OUTFIT_PALETTE}
                    onChange={(c) => handleSetSlotColorOverride(item.slot, c)}
                  />
                ) : null}
                {gacha.slotColorOverrides?.[item.rightSlot] ? (
                  <GachaColorEditor
                    label={`Cor: ${item.label} Dir.`}
                    colors={gacha.slotColorOverrides[item.rightSlot]!}
                    layers={THREE_LAYERS}
                    palette={OUTFIT_PALETTE}
                    onChange={(c) => handleSetSlotColorOverride(item.rightSlot!, c)}
                  />
                ) : null}
              </div>
            ) : null}
            <GachaAdjustPanel
              slotId={item.slot}
              slotLabel={item.label}
              adjustment={getSlotAdjustment(gacha.adjustments, item.slot)}
              hidden={Boolean(gacha.hiddenSlots?.[item.slot])}
              onChange={(adj) => updateAdjustment(item.slot, adj)}
              onToggleHidden={() => toggleSlotHidden(item.slot)}
              onReset={() => resetAdjustment(item.slot)}
            />
            <GachaAssetGrid
              category={item.cat}
              label={item.label}
              totalCount={countOf(item.cat, item.fallback)}
              value={item.val}
              compactHeader
              colors={item.colors}
              onChange={item.setVal}
              onAddExtra={(idx) => handleAddExtraItem(item.cat, item.label, idx, item.colors)}
            />
          </StudioSection>
        ))}
      </div>
    );
  };

  const renderAccessoriesTab = () => {
    const items: ReadonlyArray<{
      key: string;
      cat: GachaPartCategoryKey;
      slot: GachaAdjustableSlotId;
      label: string;
      val: number;
      fallback: number;
      colors: GachaSlotColors;
      setVal: (v: number) => void;
      setCol: (c: GachaSlotColors) => void;
    }> = [
      { key: 'acc:hat', cat: 'hat', slot: 'hat', label: 'Chapéu', val: gacha.hat, fallback: 191, colors: gacha.hatColors, setVal: (hat) => updateGacha({ hat }), setCol: (hatColors) => updateGacha({ hatColors }) },
      { key: 'acc:glasses', cat: 'glasses', slot: 'glasses', label: 'Óculos', val: gacha.glasses, fallback: 91, colors: gacha.glassesColors, setVal: (glasses) => updateGacha({ glasses }), setCol: (glassesColors) => updateGacha({ glassesColors }) },
      { key: 'acc:headAcc1', cat: 'headAcc', slot: 'headAcc1', label: 'Cabeça 1', val: gacha.headAcc1, fallback: 534, colors: gacha.headAcc1Colors, setVal: (headAcc1) => updateGacha({ headAcc1 }), setCol: (headAcc1Colors) => updateGacha({ headAcc1Colors }) },
      { key: 'acc:headAcc2', cat: 'headAcc', slot: 'headAcc2', label: 'Cabeça 2', val: gacha.headAcc2, fallback: 534, colors: gacha.headAcc2Colors, setVal: (headAcc2) => updateGacha({ headAcc2 }), setCol: (headAcc2Colors) => updateGacha({ headAcc2Colors }) },
      { key: 'acc:faceAcc1', cat: 'faceAcc', slot: 'faceAcc1', label: 'Rosto 1', val: gacha.faceAcc1, fallback: 266, colors: gacha.faceAcc1Colors, setVal: (faceAcc1) => updateGacha({ faceAcc1 }), setCol: (faceAcc1Colors) => updateGacha({ faceAcc1Colors }) },
      { key: 'acc:faceAcc2', cat: 'faceAcc', slot: 'faceAcc2', label: 'Rosto 2', val: gacha.faceAcc2, fallback: 266, colors: gacha.faceAcc2Colors, setVal: (faceAcc2) => updateGacha({ faceAcc2 }), setCol: (faceAcc2Colors) => updateGacha({ faceAcc2Colors }) },
      { key: 'acc:scarf', cat: 'scarf', slot: 'scarf', label: 'Cachecol / Colar', val: gacha.scarf, fallback: 255, colors: gacha.scarfColors, setVal: (scarf) => updateGacha({ scarf }), setCol: (scarfColors) => updateGacha({ scarfColors }) },
      { key: 'acc:belt', cat: 'belt', slot: 'belt', label: 'Cinto / Saia', val: gacha.belt, fallback: 241, colors: gacha.beltColors, setVal: (belt) => updateGacha({ belt }), setCol: (beltColors) => updateGacha({ beltColors }) },
    ];

    return (
      <div className="space-y-2">
        <StudioSection
          title="Anéis"
          valueBadge={inclusive.rings !== 'nenhum' ? inclusive.rings : '—'}
          open={openSections['acc:rings'] ?? true}
          onToggle={() => toggleSection('acc:rings')}
          onClear={inclusive.rings !== 'nenhum' ? () => updateInclusive({ rings: 'nenhum' }) : undefined}
        >
          <GachaHandRingsControls
            inclusive={inclusive}
            onPatchInclusive={updateInclusive}
            slotAdjust={{
              adjustments: gacha.adjustments,
              hiddenSlots: gacha.hiddenSlots,
              onChange: updateAdjustment,
              onToggleHidden: toggleSlotHidden,
              onReset: resetAdjustment,
            }}
          />
        </StudioSection>

        <StudioSection
          title="Acessibilidade (Cadeira, Próteses, Muletas, Auditivo)"
          open={openSections['acc:accessibility'] ?? false}
          onToggle={() => toggleSection('acc:accessibility')}
        >
          <GachaAccessibilityControls
            inclusive={inclusive}
            onPatchInclusive={updateInclusive}
            onApplySeatedPose={handleApplySeatedPose}
            slotAdjust={{
              adjustments: gacha.adjustments,
              hiddenSlots: gacha.hiddenSlots,
              onChange: updateAdjustment,
              onToggleHidden: toggleSlotHidden,
              onReset: resetAdjustment,
            }}
          />
        </StudioSection>

        {items.map((item) => (
          <StudioSection
            key={item.key}
            title={item.label}
            valueBadge={item.val > 0 ? `#${item.val}` : '—'}
            totalCount={countOf(item.cat, item.fallback)}
            open={Boolean(openSections[item.key])}
            onToggle={() => toggleSection(item.key)}
            onClear={item.val > 0 ? () => item.setVal(0) : undefined}
          >
            <GachaColorEditor
              label={`Cores: ${item.label}`}
              colors={item.colors}
              layers={THREE_LAYERS}
              palette={OUTFIT_PALETTE}
              onChange={item.setCol}
            />
            <GachaAdjustPanel
              slotId={item.slot}
              slotLabel={item.label}
              adjustment={getSlotAdjustment(gacha.adjustments, item.slot)}
              hidden={Boolean(gacha.hiddenSlots?.[item.slot])}
              onChange={(adj) => updateAdjustment(item.slot, adj)}
              onToggleHidden={() => toggleSlotHidden(item.slot)}
              onReset={() => resetAdjustment(item.slot)}
            />
            <GachaAssetGrid
              category={item.cat}
              label={item.label}
              totalCount={countOf(item.cat, item.fallback)}
              value={item.val}
              compactHeader
              colors={item.colors}
              onChange={item.setVal}
              onAddExtra={(idx) => handleAddExtraItem(item.cat, item.label, idx, item.colors)}
            />
          </StudioSection>
        ))}
      </div>
    );
  };

  const renderExtrasTab = () => {
    const items: ReadonlyArray<{
      key: string;
      cat: GachaPartCategoryKey;
      slot: GachaAdjustableSlotId;
      label: string;
      val: number;
      fallback: number;
      colors: GachaSlotColors;
      setVal: (v: number) => void;
      setCol?: (c: GachaSlotColors) => void;
      extraLayers?: ReadonlyArray<{ key: GachaColorLayerKey; label: string }>;
    }> = [
      { key: 'extra:wings', cat: 'wings', slot: 'wings', label: 'Asas', val: gacha.wings, fallback: 84, colors: gacha.wingsColors, setVal: (wings) => updateGacha({ wings }), setCol: (wingsColors) => updateGacha({ wingsColors }) },
      { key: 'extra:cape', cat: 'cape', slot: 'cape', label: 'Capa', val: gacha.cape, fallback: 97, colors: gacha.capeColors, setVal: (cape) => updateGacha({ cape }), setCol: (capeColors) => updateGacha({ capeColors }) },
      { key: 'extra:tail', cat: 'tail', slot: 'tail', label: 'Cauda', val: gacha.tail, fallback: 132, colors: gacha.tailColors, setVal: (tail) => updateGacha({ tail }), setCol: (tailColors) => updateGacha({ tailColors }) },
      { key: 'extra:weaponRight', cat: 'weapon', slot: 'weaponRight', label: 'Arma Dir.', val: gacha.weaponRight, fallback: 425, colors: gacha.weaponRightColors, setVal: (weaponRight) => updateGacha({ weaponRight }), setCol: (weaponRightColors) => updateGacha({ weaponRightColors }) },
      { key: 'extra:weaponLeft', cat: 'weapon', slot: 'weaponLeft', label: 'Arma Esq.', val: gacha.weaponLeft, fallback: 425, colors: gacha.weaponLeftColors, setVal: (weaponLeft) => updateGacha({ weaponLeft }), setCol: (weaponLeftColors) => updateGacha({ weaponLeftColors }) },
      { key: 'extra:shield', cat: 'shield', slot: 'shield', label: 'Escudo', val: gacha.shield, fallback: 61, colors: gacha.shieldColors, setVal: (shield) => updateGacha({ shield }), setCol: (shieldColors) => updateGacha({ shieldColors }) },
      { key: 'extra:fx', cat: 'fx', slot: 'fx', label: 'Efeito FX', val: gacha.fx, fallback: 27, colors: gacha.fxColors, setVal: (fx) => updateGacha({ fx }), setCol: (fxColors) => updateGacha({ fxColors }) },
      { key: 'extra:emote', cat: 'emote', slot: 'emote', label: 'Emote', val: gacha.emote, fallback: 32, colors: { c1: '#ffffff', c2: '#111111', c3: '#ffffff' }, setVal: (emote) => updateGacha({ emote }) },
      { key: 'extra:pet', cat: 'pet', slot: 'pet', label: 'Pet', val: gacha.pet, fallback: 246, colors: gacha.petColors, setVal: (pet) => updateGacha({ pet }), setCol: (petColors) => updateGacha({ petColors }), extraLayers: [...THREE_LAYERS, { key: 'c4', label: 'Extra' }] },
    ];

    return (
      <div className="space-y-2">
        {items.map((item) => (
          <StudioSection
            key={item.key}
            title={item.label}
            valueBadge={item.val > 0 ? `#${item.val}` : '—'}
            totalCount={countOf(item.cat, item.fallback)}
            open={Boolean(openSections[item.key])}
            onToggle={() => toggleSection(item.key)}
            onClear={item.val > 0 ? () => item.setVal(0) : undefined}
          >
            {item.setCol ? (
              <GachaColorEditor
                label={`Cores: ${item.label}`}
                colors={item.colors}
                layers={item.extraLayers ?? THREE_LAYERS}
                palette={OUTFIT_PALETTE}
                onChange={item.setCol}
              />
            ) : null}
            {item.cat === 'wings' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]">
                  <span className="text-[11px] font-medium text-[var(--cg-ink)]">
                    Estado das Asas
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateGacha({ wingsState: 'aberta' })}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer"
                      style={{
                        backgroundColor:
                          (gacha.wingsState ?? 'aberta') === 'aberta'
                            ? 'var(--cg-accent)'
                            : 'var(--cg-surface)',
                        borderColor:
                          (gacha.wingsState ?? 'aberta') === 'aberta'
                            ? 'var(--cg-accent)'
                            : 'var(--cg-border)',
                        color:
                          (gacha.wingsState ?? 'aberta') === 'aberta'
                            ? '#ffffff'
                            : 'var(--cg-ink-muted)',
                      }}
                    >
                      Aberta
                    </button>
                    <button
                      type="button"
                      onClick={() => updateGacha({ wingsState: 'fechada' })}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer"
                      style={{
                        backgroundColor:
                          gacha.wingsState === 'fechada'
                            ? 'var(--cg-accent)'
                            : 'var(--cg-surface)',
                        borderColor:
                          gacha.wingsState === 'fechada'
                            ? 'var(--cg-accent)'
                            : 'var(--cg-border)',
                        color:
                          gacha.wingsState === 'fechada' ? '#ffffff' : 'var(--cg-ink-muted)',
                      }}
                    >
                      Fechada
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddExtraLimb('wing')}
                      className="px-2 py-1 text-[11px] font-medium rounded-md border inline-flex items-center gap-1 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--cg-surface)',
                        borderColor: 'var(--cg-border)',
                        color: 'var(--cg-ink)',
                      }}
                    >
                      <Plus className="w-3 h-3 text-[var(--cg-accent)]" />
                      <span>Extra</span>
                    </button>
                  </div>
                </div>
                <p className="text-[10px] text-[var(--cg-ink-muted)]">
                  Dica: clique em cada asa no palco para editar individualmente, ou segure Shift para editar as 2 juntas.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(['wingsLeft', 'wingsRight'] as const).map((sideSlot) => {
                    const sideLabel = sideSlot === 'wingsLeft' ? 'Asa Esq.' : 'Asa Dir.';
                    const ov = gacha.slotColorOverrides?.[sideSlot];
                    return (
                      <button
                        key={sideSlot}
                        type="button"
                        onClick={() => handleSetSlotColorOverride(sideSlot, ov ? null : { ...gacha.wingsColors })}
                        className="px-2 py-0.5 text-[10px] rounded border cursor-pointer"
                        style={{
                          backgroundColor: ov ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                          borderColor: ov ? 'var(--cg-accent)' : 'var(--cg-border)',
                          color: ov ? 'var(--cg-accent-text)' : 'var(--cg-ink-muted)',
                        }}
                      >
                        {ov ? `${sideLabel}: Cor Própria (Reset)` : `+ Cor ${sideLabel}`}
                      </button>
                    );
                  })}
                </div>
                {gacha.slotColorOverrides?.wingsLeft ? (
                  <GachaColorEditor
                    label="Cor: Asa Esq."
                    colors={gacha.slotColorOverrides.wingsLeft}
                    layers={THREE_LAYERS}
                    palette={OUTFIT_PALETTE}
                    onChange={(c) => handleSetSlotColorOverride('wingsLeft', c)}
                  />
                ) : null}
                {gacha.slotColorOverrides?.wingsRight ? (
                  <GachaColorEditor
                    label="Cor: Asa Dir."
                    colors={gacha.slotColorOverrides.wingsRight}
                    layers={THREE_LAYERS}
                    palette={OUTFIT_PALETTE}
                    onChange={(c) => handleSetSlotColorOverride('wingsRight', c)}
                  />
                ) : null}
                <GachaAdjustPanel
                  slotId="wingsLeft"
                  slotLabel="Asa Esq."
                  adjustment={getSlotAdjustment(gacha.adjustments, 'wingsLeft')}
                  hidden={Boolean(gacha.hiddenSlots?.wingsLeft)}
                  onChange={(adj) => updateAdjustment('wingsLeft', adj)}
                  onToggleHidden={() => toggleSlotHidden('wingsLeft')}
                  onReset={() => resetAdjustment('wingsLeft')}
                />
                <GachaAdjustPanel
                  slotId="wingsRight"
                  slotLabel="Asa Dir."
                  adjustment={getSlotAdjustment(gacha.adjustments, 'wingsRight')}
                  hidden={Boolean(gacha.hiddenSlots?.wingsRight)}
                  onChange={(adj) => updateAdjustment('wingsRight', adj)}
                  onToggleHidden={() => toggleSlotHidden('wingsRight')}
                  onReset={() => resetAdjustment('wingsRight')}
                />
              </div>
            ) : item.cat === 'cape' ? (
              <GachaExtraFantasySelector
                kind="cape"
                value={inclusive.extraCape}
                onChange={(v) => updateInclusive({ extraCape: v as GachaExtraCapeId })}
              />
            ) : item.cat === 'tail' ? (
              <GachaExtraFantasySelector
                kind="tail"
                value={inclusive.extraTail}
                onChange={(v) => updateInclusive({ extraTail: v as GachaExtraTailId })}
              />
            ) : null}
            {item.cat !== 'wings' ? (
              <GachaAdjustPanel
                slotId={item.slot}
                slotLabel={item.label}
                adjustment={getSlotAdjustment(gacha.adjustments, item.slot)}
                hidden={Boolean(gacha.hiddenSlots?.[item.slot])}
                onChange={(adj) => updateAdjustment(item.slot, adj)}
                onToggleHidden={() => toggleSlotHidden(item.slot)}
                onReset={() => resetAdjustment(item.slot)}
              />
            ) : null}
            <GachaAssetGrid
              category={item.cat}
              label={item.label}
              totalCount={countOf(item.cat, item.fallback)}
              value={item.val}
              compactHeader
              colors={item.colors}
              onChange={item.setVal}
              onAddExtra={(idx) =>
                item.cat === 'wings'
                  ? handleAddExtraLimb('wing', idx)
                  : handleAddExtraItem(item.cat, item.label, idx, item.colors)
              }
            />
          </StudioSection>
        ))}
      </div>
    );
  };

  const renderPosesTab = () => (
    <div className="space-y-3">
      <div className="space-y-1">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-ink-muted)]">
          Poses Rápidas
        </span>
        <p className="text-[11px] text-[var(--cg-ink-muted)]">
          Aplique a Pose Padrão ou T-Pose, ou salve a pose atual do rig para reutilizar rapidamente.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const label = quickPoseDraftName.trim() || `Pose #${quickPoses.filter((p) => !p.builtIn).length + 1}`;
          const created = createQuickPose(label, gacha.poseIndex, gacha.rigOverrides);
          const next = [...quickPoses, created];
          setQuickPoses(next);
          saveQuickPoses(next);
          setQuickPoseDraftName('');
          onNotify(`Pose rápida "${label}" salva.`);
        }}
        className="flex items-center gap-1.5"
      >
        <input
          type="text"
          value={quickPoseDraftName}
          onChange={(e) => setQuickPoseDraftName(e.target.value)}
          placeholder="Nome da pose atual..."
          aria-label="Nome da pose rápida"
          className="flex-1 h-8 px-2.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-bg)] text-xs text-[var(--cg-ink)]"
        />
        <button
          type="submit"
          className="h-8 px-3 rounded-lg inline-flex items-center gap-1 text-xs font-medium cursor-pointer shrink-0"
          style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Salvar Pose</span>
        </button>
      </form>

      <div className="grid grid-cols-2 gap-1.5">
        {quickPoses.map((pose) => (
          <div
            key={pose.id}
            className="flex items-center justify-between gap-1.5 p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)]"
          >
            <button
              type="button"
              onClick={() => {
                updateGacha(
                  {
                    poseIndex: pose.poseIndex,
                    rigOverrides: { ...pose.rigOverrides },
                  },
                  true
                );
                onNotify(`Pose aplicada: ${pose.name}`);
              }}
              className="flex-1 min-w-0 text-left cursor-pointer"
            >
              <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                {pose.name}
              </div>
              <div className="text-[10px] text-[var(--cg-ink-muted)]">
                {pose.builtIn ? 'Base' : `${Object.keys(pose.rigOverrides).length} ossos`}
              </div>
            </button>
            {!pose.builtIn ? (
              <AccessibleTooltip content={`Excluir pose ${pose.name}`}>
                <button
                  type="button"
                  aria-label={`Excluir pose ${pose.name}`}
                  onClick={() => {
                    const next = quickPoses.filter((p) => p.id !== pose.id);
                    setQuickPoses(next);
                    saveQuickPoses(next);
                  }}
                  className="w-6 h-6 rounded-md inline-flex items-center justify-center text-red-400 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );

  // ==================== RENDER ====================

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--cg-bg)', color: 'var(--cg-ink)' }}
    >
      {/* Compact single-line header with 3 main tabs: Salvos | Estúdio | Exportação */}
      <header
        data-testid="char-studio-topbar"
        className="h-11 shrink-0 px-2 border-b flex items-center justify-between gap-1.5 flex-nowrap"
        style={{ backgroundColor: 'var(--cg-surface)', borderColor: 'var(--cg-border)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {onCloseStudio ? (
            <AccessibleTooltip content="Voltar">
              <button
                type="button"
                aria-label="Voltar"
                onClick={onCloseStudio}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md border shrink-0 cursor-pointer"
                style={{ borderColor: 'var(--cg-border)', color: 'var(--cg-ink)' }}
              >
                <ArrowLeft className="w-[16px] h-[16px]" />
              </button>
            </AccessibleTooltip>
          ) : null}

          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Nome do personagem"
            placeholder="Nome do personagem"
            className="h-8 px-2 text-xs font-medium rounded-md border outline-none min-w-0 w-full max-w-[160px] sm:max-w-[200px]"
            style={{
              backgroundColor: 'var(--cg-surface-soft)',
              borderColor: 'var(--cg-border)',
              color: 'var(--cg-ink)',
            }}
          />

          {/* 3 Main Studio Tabs: Salvos | Estúdio | Exportação (icon-only on mobile, compact on desktop) */}
          <nav
            aria-label="Abas principais do Estúdio de Personagens"
            role="tablist"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg border shrink-0"
            style={{
              backgroundColor: 'var(--cg-surface-soft)',
              borderColor: 'var(--cg-border)',
            }}
          >
            {(
              [
                { id: 'salvos', label: `Salvos (${universeAvatars.length})`, short: 'Salvos', icon: <Users className="w-3.5 h-3.5" /> },
                { id: 'estudio', label: 'Estúdio', short: 'Estúdio', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
                { id: 'exportacao', label: 'Exportação', short: 'Exportar', icon: <Download className="w-3.5 h-3.5" /> },
              ] as const
            ).map((tab) => {
              const active = mainMode === tab.id;
              return (
                <AccessibleTooltip key={tab.id} content={tab.label} side="bottom">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={tab.label}
                    onClick={() => setMainMode(tab.id)}
                    className="h-7 px-2 rounded-md inline-flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--cg-accent)' : 'transparent',
                      color: active ? '#ffffff' : 'var(--cg-ink-muted)',
                    }}
                  >
                    {tab.icon}
                    <span className="hidden md:inline">{tab.short}</span>
                  </button>
                </AccessibleTooltip>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <AccessibleTooltip content="Desfazer (Ctrl+Z)">
            <button
              type="button"
              aria-label="Desfazer"
              disabled={history.length === 0}
              onClick={handleUndo}
              className="w-8 h-8 inline-flex items-center justify-center rounded-md border disabled:opacity-35 cursor-pointer"
              style={{ borderColor: 'var(--cg-border)', color: 'var(--cg-ink)' }}
            >
              <Undo2 className="w-[15px] h-[15px]" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Refazer (Ctrl+Y)">
            <button
              type="button"
              aria-label="Refazer"
              disabled={future.length === 0}
              onClick={handleRedo}
              className="w-8 h-8 inline-flex items-center justify-center rounded-md border disabled:opacity-35 cursor-pointer"
              style={{ borderColor: 'var(--cg-border)', color: 'var(--cg-ink)' }}
            >
              <Redo2 className="w-[15px] h-[15px]" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Abrir janela flutuante de imagem de referência">
            <button
              type="button"
              aria-label="Imagem de referência"
              onClick={() => setRefSpawnSignal((s) => s + 1)}
              className="w-8 h-8 inline-flex items-center justify-center rounded-md border cursor-pointer"
              style={{ borderColor: 'var(--cg-border)', color: 'var(--cg-ink)' }}
            >
              <PictureInPicture2 className="w-[15px] h-[15px]" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Resetar personagem">
            <button
              type="button"
              aria-label="Resetar personagem"
              onClick={() => updateGacha(createDefaultGachaNebulaConfig())}
              className="w-8 h-8 hidden sm:inline-flex items-center justify-center rounded-md border cursor-pointer"
              style={{ borderColor: 'var(--cg-border)', color: 'var(--cg-ink)' }}
            >
              <RotateCcw className="w-[15px] h-[15px]" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Salvar personagem (Ctrl+S)">
            <button
              type="button"
              aria-label="Salvar personagem"
              disabled={saving}
              onClick={() => void handleSave()}
              className="w-8 h-8 inline-flex items-center justify-center rounded-md cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
            >
              {saving ? (
                <Sparkles className="w-[15px] h-[15px]" />
              ) : (
                <Save className="w-[15px] h-[15px]" />
              )}
            </button>
          </AccessibleTooltip>
        </div>
      </header>

      {/* Main Mode 1: Salvos */}
      {mainMode === 'salvos' ? (
        <CharacterSavedTab
          svgRef={svgRef}
          avatars={universeAvatars}
          activeAvatarId={editingId}
          currentName={name}
          currentConfig={config}
          currentLinkedNoteId={linkedNoteId}
          characterNotes={characterNotes}
          onSelectForStudio={handleLoadSaved}
          onNewCharacter={handleNewCharacter}
          onDeleteAvatar={(id) => {
            onDeleteAvatar(id);
            if (editingId === id) setEditingId(null);
          }}
          onDuplicateVariant={handleDuplicateVariant}
          onLinkNote={(av, noteId) => void handleLinkNote(av, noteId)}
          onApplyGachaToCurrent={(nextGacha, label, newName) => {
            if (newName) setName(newName);
            updateGacha(nextGacha, true);
            onNotify(`Aplicado: ${label}`);
          }}
          onNotify={onNotify}
        />
      ) : null}

      {/* Main Mode 2: Estúdio */}
      {mainMode === 'estudio' ? (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* Left: Interactive Gacha Nebula Stage */}
          <section
            className="w-full lg:w-[46%] xl:w-[48%] h-[320px] sm:h-[380px] lg:h-full shrink-0 border-b lg:border-b-0 lg:border-r"
            style={{ borderColor: 'var(--cg-border)' }}
          >
            <GachaNebulaStage
              svgRef={svgRef}
              config={config}
              name={name}
              transparent={transparentExport}
              canvasMode={canvasMode}
              selectedSlot={selectedSlot}
              selectedExtraId={selectedExtraId}
              selectedRigPart={selectedRigPart}
              onChangeCanvasMode={(nextMode) => {
                setCanvasMode(nextMode);
                if (nextMode !== 'editar') {
                  setSelectedSlot(null);
                  setSelectedExtraId(null);
                }
                if (nextMode !== 'posar') setSelectedRigPart(null);
              }}
              onSelectSlot={setSelectedSlot}
              onSelectExtra={setSelectedExtraId}
              onSelectRigPart={setSelectedRigPart}
              onPatchGacha={updateGacha}
              onToggleTransparent={() => setTransparentExport((v) => !v)}
              onToggleFlipX={() => updateGacha({ flipX: !gacha.flipX })}
              onSendToStudio={onSendToStudio ? (t) => void handleSendToStudio(t, 'layered_group') : undefined}
            />
          </section>

          {/* Right: Icon-only Category Tabs & Inspector (mobile-safe without black scrollbar bar) */}
          <section
            className="flex-1 lg:min-h-0 flex flex-col"
            style={{ backgroundColor: 'var(--cg-surface)' }}
          >
            <nav
              aria-label="Categorias do criador"
              className="shrink-0 px-2 py-1.5 border-b flex items-center justify-around sm:justify-start gap-1 overflow-x-auto no-scrollbar"
              style={{
                borderColor: 'var(--cg-border)',
                backgroundColor: 'var(--cg-surface)',
              }}
              role="tablist"
            >
              {MAIN_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <AccessibleTooltip key={tab.id} content={tab.label} side="bottom">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={tab.label}
                      onClick={() => setActiveTab(tab.id)}
                      className="w-9 h-8 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--cg-accent)' : 'transparent',
                        color: active ? '#ffffff' : 'var(--cg-ink-muted)',
                      }}
                    >
                      {tab.renderIcon('w-[16px] h-[16px]')}
                    </button>
                  </AccessibleTooltip>
                );
              })}
            </nav>

            <div className="flex-1 lg:min-h-0 lg:overflow-y-auto p-2.5 pb-16 lg:pb-4">
              {renderExtraItemsBar()}
              {activeTab === 'base' ? renderBaseTab() : null}
              {activeTab === 'cabelo' ? renderHairTab() : null}
              {activeTab === 'rosto' ? renderFaceTab() : null}
              {activeTab === 'roupas' ? renderClothesTab() : null}
              {activeTab === 'acessorios' ? renderAccessoriesTab() : null}
              {activeTab === 'extras' ? renderExtrasTab() : null}
              {activeTab === 'poses' ? renderPosesTab() : null}
            </div>
          </section>
        </div>
      ) : null}

      {/* Main Mode 3: Exportação */}
      {mainMode === 'exportacao' ? (
        <CharacterExportTab
          svgRef={svgRef}
          name={name}
          config={config}
          transparentExport={transparentExport}
          onToggleTransparent={() => setTransparentExport((v) => !v)}
          onPatchConfig={commitConfig}
          availableParts={availableParts}
          selectedPartIds={selectedPartIds}
          onTogglePartId={(id) =>
            setSelectedPartIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            })
          }
          onSelectAllParts={() => setSelectedPartIds(new Set(availableParts.map((p) => p.id)))}
          onClearAllParts={() => setSelectedPartIds(new Set())}
          onRefreshParts={() => void handleRefreshAvailableParts()}
          partFraming={partFraming}
          onChangeFraming={setPartFraming}
          onExportWebp={() => void handleExportWebp()}
          onExportSvg={() => void handleExportSvg()}
          onDownloadPartsZip={() => void handleDownloadPartsZip()}
          onExportJson={handleExportJson}
          onCopyJson={() => void handleCopyJson()}
          onImportJsonFile={handleImportJsonFile}
          onSendToStudio={
            onSendToStudio
              ? (target, mode) => void handleSendToStudio(target, mode)
              : undefined
          }
          onApplyImportedCode={(nextGacha, importedName) => {
            if (importedName) setName(importedName);
            updateGacha(nextGacha, true);
            setMainMode('estudio');
          }}
          onAddCustomVectorAsset={handleAddCustomVectorAsset}
          onNotify={onNotify}
        />
      ) : null}

      {/* Floating Reference Image Popup (Task 19) */}
      <ReferenceImagePopup spawnSignal={refSpawnSignal} galleryItems={galleryItems} />
    </div>
  );
}
