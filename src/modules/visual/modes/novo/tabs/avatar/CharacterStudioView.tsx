/**
 * CharacterStudioView — Full Gacha Nebula Character Creator integrated into O-Dirã.
 * Modular, strict TypeScript (no any), semantic --cg-* tokens, icon-only accessible controls,
 * 52 Gacha Nebula asset banks (7,300+ items), 631 authentic poses, multi-layer c1-c5 coloring,
 * per-part Adjust transforms, Undo/Redo, Presets, Randomizer, Save/Link, WebP/SVG/ZIP/Studio export.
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
  Check,
  Copy,
  Dices,
  Download,
  Feather,
  FileCode2,
  FolderArchive,
  Glasses,
  Image as ImageIcon,
  Link2,
  Lock,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Shirt,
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
  normalizeGachaNebulaConfig,
  randomizeGachaNebulaConfig,
  type GachaAdjustableSlotId,
  type GachaColorLayerKey,
  type GachaNebulaConfig,
  type GachaPartAdjustment,
  type GachaPartCategoryKey,
  type GachaRigPartName,
  type GachaSlotColors,
} from '../../../../../../shared/utils/gachaNebulaTypes';
import type { GachaCanvasMode } from '../../../../../../shared/utils/gachaDirectEdit';
import { useGachaNebulaAssets } from '../../../../../../shared/utils/gachaNebulaLoader';
import { generateId } from '../../../../../../shared/utils/vaultLogic';
import { triggerBlobDownload } from '../../../../../../core/store/blobDb';
import { triggerFileDownload } from '../../../../../../core/store/vaultDb';
import { AccessibleTooltip } from '../../../../../../shared/ui';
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
import { GachaPoseBrowser } from './GachaPoseBrowser';
import { cloneSvgWithInlinedImages } from './gachaSvgExportHelper';

export interface CharacterStudioViewProps {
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

type StudioTabId = 'base' | 'cabelo' | 'rosto' | 'roupas' | 'acessorios' | 'extras' | 'cena';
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
  { id: 'cena', label: 'Cena', renderIcon: (c) => <ImageIcon className={c} /> },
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
  // Carry over basic legacy palette when upgrading a pre-Nebula avatar
  if (raw?.skinColor) {
    baseGacha.skinColor = raw.skinColor;
    baseGacha.skinOutline = deriveDarkOutline(raw.skinColor, 0.58);
  }
  if (raw?.hairColor) {
    baseGacha.hairColors = {
      ...baseGacha.hairColors,
      c1: raw.hairColor,
      c2: deriveDarkOutline(raw.hairColor, 0.36),
      c5: raw.hairTipColor || baseGacha.hairColors.c5,
    };
  }
  if (raw?.eyeColorLeft) {
    baseGacha.eyeLeftColors = {
      ...baseGacha.eyeLeftColors,
      c1: raw.eyeColorLeft,
      c2: deriveDarkOutline(raw.eyeColorLeft, 0.3),
    };
    baseGacha.eyeRightColors = { ...baseGacha.eyeLeftColors };
  }
  if (raw?.outfitColor) {
    baseGacha.shirtColors = makeSlotColors(raw.outfitColor, undefined, raw.outfitAccent);
  }
  return {
    ...normalized,
    gachaNebula: baseGacha,
  };
}

function SubTabPills<T extends string>({
  items,
  active,
  onSelect,
}: {
  items: ReadonlyArray<{ id: T; label: string; count?: number }>;
  active: T;
  onSelect: (id: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1" role="tablist">
      {items.map((item) => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(item.id)}
            className="px-2 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer inline-flex items-center gap-1"
            style={{
              backgroundColor: isActive ? 'var(--cg-accent)' : 'var(--cg-surface-soft)',
              borderColor: isActive ? 'var(--cg-accent)' : 'var(--cg-border)',
              color: isActive ? '#ffffff' : 'var(--cg-ink)',
            }}
          >
            <span>{item.label}</span>
            {item.count !== undefined ? (
              <span
                className="text-[10px] opacity-75"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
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
  const { manifest, poses } = useGachaNebulaAssets(['headShape', 'frontHair', 'rearHair', 'eyeLeft', 'mouth', 'shirt', 'pantsThigh', 'shoes']);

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

  const [editingId, setEditingId] = useState<string | null>(() => initialRecord?.id ?? null);
  const [name, setName] = useState<string>(
    () => initialRecord?.name ?? initialCharacterName ?? 'Novo Personagem'
  );
  const [linkedNoteId, setLinkedNoteId] = useState<string>(
    () => initialRecord?.linkedNoteId ?? initialLinkedNoteId ?? ''
  );
  const [config, setConfig] = useState<CharacterAvatarConfig>(() =>
    ensureGachaConfig(initialRecord?.config)
  );

  const [history, setHistory] = useState<CharacterAvatarConfig[]>([]);
  const [future, setFuture] = useState<CharacterAvatarConfig[]>([]);
  const [activeTab, setActiveTab] = useState<StudioTabId>('base');
  const [transparentExport, setTransparentExport] = useState(false);
  const [canvasMode, setCanvasMode] = useState<GachaCanvasMode>('editar');
  const [selectedSlot, setSelectedSlot] = useState<GachaAdjustableSlotId | null>(null);
  const [selectedRigPart, setSelectedRigPart] = useState<GachaRigPartName | null>(null);

  // Sub-tabs per main tab
  const [baseSub, setBaseSub] = useState<'poses' | 'cabeca' | 'maos'>('poses');
  const [hairSub, setHairSub] = useState<'frontHair' | 'rearHair' | 'backHair' | 'ponytail' | 'ponytail2' | 'sideHairLeft' | 'sideHairRight' | 'ahoge'>('frontHair');
  const [faceSub, setFaceSub] = useState<'eyes' | 'pupils' | 'eyeHighlight' | 'eyebrows' | 'mouth' | 'nose' | 'blush' | 'faceShadow' | 'ears'>('eyes');
  const [clothSub, setClothSub] = useState<'shirt' | 'shirtExtra' | 'jacket' | 'shirtLogo' | 'sleeves' | 'shoulder' | 'wrist' | 'gloves' | 'pants' | 'socks' | 'thighAcc' | 'knee' | 'shoes'>('shirt');
  const [accSub, setAccSub] = useState<'hat' | 'glasses' | 'headAcc1' | 'headAcc2' | 'faceAcc1' | 'faceAcc2' | 'scarf' | 'belt'>('hat');
  const [extraSub, setExtraSub] = useState<'cape' | 'wings' | 'tail' | 'weaponRight' | 'weaponLeft' | 'shield' | 'fx' | 'emote' | 'pet'>('wings');

  // Popovers & modals
  const [savedOpen, setSavedOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [randLocks, setRandLocks] = useState<Partial<Record<RandLockKey, boolean>>>({});
  const [randOpen, setRandOpen] = useState(false);
  const [partsModalOpen, setPartsModalOpen] = useState(false);
  const [availableParts, setAvailableParts] = useState<ModularAvatarPartDef[]>([]);
  const [selectedPartIds, setSelectedPartIds] = useState<Set<string>>(new Set());
  const [partFraming, setPartFraming] = useState<PartExportFraming>('tight');
  const [saving, setSaving] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const savingSelfRef = useRef(false);

  // Sync only when switching to a genuinely different avatar outside self-save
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

  // Global Escape closes popovers/modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSavedOpen(false);
        setExportOpen(false);
        setRandOpen(false);
        setPartsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const gacha = useMemo(
    () => normalizeGachaNebulaConfig(config.gachaNebula),
    [config.gachaNebula]
  );

  const countOf = useCallback(
    (cat: GachaPartCategoryKey, fallback: number) => manifest?.categories[cat]?.count ?? fallback,
    [manifest]
  );

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { poses: poses?.length ?? manifest?.poseCount ?? 631 };
    if (manifest) {
      for (const [k, meta] of Object.entries(manifest.categories)) {
        map[k] = meta.count;
      }
    }
    return map;
  }, [manifest, poses]);

  const commitConfig = useCallback((updater: (prev: CharacterAvatarConfig) => CharacterAvatarConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-39), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const preDragSnapshotRef = useRef<CharacterAvatarConfig | null>(null);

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

  const updateAdjustment = useCallback(
    (slotId: GachaAdjustableSlotId, adj: GachaPartAdjustment) => {
      commitConfig((prev) => {
        const cur = normalizeGachaNebulaConfig(prev.gachaNebula);
        return {
          ...prev,
          gachaNebula: {
            ...cur,
            adjustments: {
              ...cur.adjustments,
              [slotId]: adj,
            },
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
        return {
          ...prev,
          gachaNebula: { ...cur, adjustments: nextAdj },
        };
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

  const renderPreviewDataUrl = useCallback(async (): Promise<string | undefined> => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    try {
      const inlined = await cloneSvgWithInlinedImages(svg);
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
      const previewDataUrl = await renderPreviewDataUrl();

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

      if (linkedNoteId && record.previewDataUrl) {
        onApplyToCharacterNote(linkedNoteId, record.previewDataUrl, id);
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

  // Keyboard shortcuts Ctrl+Z / Ctrl+Y / Ctrl+S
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
    setSavedOpen(false);
  }, []);

  const handleNewCharacter = useCallback(() => {
    setEditingId(null);
    setName('Novo Personagem');
    setLinkedNoteId('');
    setConfig(ensureGachaConfig(createDefaultAvatarConfig()));
    setHistory([]);
    setFuture([]);
    setSavedOpen(false);
  }, []);

  const handleRandomize = useCallback(() => {
    updateGacha(randomizeGachaNebulaConfig(gacha, categoryCounts, randLocks));
  }, [updateGacha, gacha, categoryCounts, randLocks]);

  const handleExportWebp = useCallback(async () => {
    const svg = svgRef.current;
    if (!svg) return;
    setExportOpen(false);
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
    setExportOpen(false);
    const inlined = await cloneSvgWithInlinedImages(svg);
    const standalone = prepareStandaloneAvatarSvg(inlined, { stripBackdrop: transparentExport });
    triggerFileDownload(
      `${sanitizePartSlug(name || 'personagem')}.svg`,
      standalone,
      'image/svg+xml;charset=utf-8'
    );
    onNotify('SVG independente exportado.');
  }, [name, transparentExport, onNotify]);

  const handleOpenPartsModal = useCallback(async () => {
    const svg = svgRef.current;
    if (!svg) return;
    setExportOpen(false);
    const inlined = await cloneSvgWithInlinedImages(svg);
    const rawSvg = prepareStandaloneAvatarSvg(inlined, { stripBackdrop: true });
    const parts = discoverAvailableAvatarParts(rawSvg);
    setAvailableParts(parts);
    setSelectedPartIds(new Set(parts.map((p) => p.id)));
    setPartsModalOpen(true);
  }, []);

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

  const handleSendPartToVector = useCallback(async () => {
    const svg = svgRef.current;
    if (!svg || !onSendToStudio || selectedPartIds.size === 0) return;
    const inlined = await cloneSvgWithInlinedImages(svg);
    const rawSvg = prepareStandaloneAvatarSvg(inlined, { stripBackdrop: true });
    const extracted = extractAvatarPartsSvg(rawSvg, Array.from(selectedPartIds), {
      framing: partFraming,
    });
    if (!extracted) return;
    const rigJson = JSON.stringify(buildAvatarRigManifest(name || 'personagem', config), null, 2);
    onSendToStudio({
      target: 'vector',
      name: `${name || 'Personagem'} (Partes)`,
      svgText: extracted.svg,
      rigJson,
    });
    setPartsModalOpen(false);
  }, [selectedPartIds, partFraming, name, config, onSendToStudio]);

  const handleSendToStudio = useCallback(
    async (target: 'pixel_anim' | 'vector' | 'video' | 'rig_json') => {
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
      const svgText = prepareStandaloneAvatarSvg(inlined, { stripBackdrop: true });
      const pngBlob =
        target === 'pixel_anim' || target === 'video'
          ? await renderAvatarSvgToPngBlob(inlined, 640, 1280)
          : undefined;
      onSendToStudio({
        target,
        name: name || 'Personagem',
        svgText,
        pngBlob,
        rigJson,
      });
    },
    [name, config, onSendToStudio, onNotify]
  );

  const handleExportJson = useCallback(() => {
    setExportOpen(false);
    const payload = JSON.stringify({ name, config }, null, 2);
    triggerFileDownload(
      `${sanitizePartSlug(name || 'personagem')}.json`,
      payload,
      'application/json;charset=utf-8'
    );
    onNotify('JSON do personagem baixado.');
  }, [name, config, onNotify]);

  const handleCopyJson = useCallback(async () => {
    setExportOpen(false);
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

  // ==================== INSPECTOR TAB CONTENT ====================

  const renderBaseTab = () => (
    <div className="space-y-3">
      {/* Compact Randomizer bar (no presets — direct canvas drag handles posing & styling) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-ink-muted)]">
            Base & Sorteio
          </span>
          <div className="flex items-center gap-1">
            <AccessibleTooltip content="Travas do sorteio">
              <button
                type="button"
                aria-label="Travas do sorteio"
                onClick={() => setRandOpen((v) => !v)}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer"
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
            <AccessibleTooltip content="Sortear personagem aleatório">
              <button
                type="button"
                aria-label="Sortear personagem aleatório"
                onClick={handleRandomize}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer"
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
                ['pose', 'Pose'],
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
      </div>

      {/* Skin color editor */}
      <GachaColorEditor
        label="Pele"
        colors={{ c1: gacha.skinColor, c2: gacha.skinOutline, c3: gacha.skinColor }}
        layers={TWO_LAYERS}
        palette={SKIN_SWATCHES}
        onChange={(next) =>
          updateGacha({ skinColor: next.c1, skinOutline: next.c2 })
        }
        onAutoOutline={() =>
          updateGacha({ skinOutline: deriveDarkOutline(gacha.skinColor, 0.58) })
        }
      />

      <SubTabPills
        active={baseSub}
        onSelect={setBaseSub}
        items={[
          { id: 'poses', label: 'Poses', count: categoryCounts.poses },
          { id: 'cabeca', label: 'Cabeça', count: countOf('headShape', 31) },
          { id: 'maos', label: 'Mãos', count: countOf('hands', 64) },
        ]}
      />

      {baseSub === 'poses' ? (
        <GachaPoseBrowser
          poseIndex={gacha.poseIndex}
          totalPoses={categoryCounts.poses}
          flipX={gacha.flipX}
          bodyScale={gacha.bodyScale}
          headScale={gacha.headScale}
          shadow={gacha.shadow}
          shadowOpacity={gacha.shadowOpacity}
          onSelectPose={(poseIndex) => updateGacha({ poseIndex })}
          onToggleFlipX={() => updateGacha({ flipX: !gacha.flipX })}
          onChangeBodyScale={(bodyScale) => updateGacha({ bodyScale })}
          onChangeHeadScale={(headScale) => updateGacha({ headScale })}
          onChangeShadow={(shadow) => updateGacha({ shadow })}
          onChangeShadowOpacity={(shadowOpacity) => updateGacha({ shadowOpacity })}
        />
      ) : null}

      {baseSub === 'cabeca' ? (
        <>
          <GachaAdjustPanel
            slotId="head"
            slotLabel="Cabeça"
            adjustment={gacha.adjustments.head}
            onChange={(adj) => updateAdjustment('head', adj)}
            onReset={() => resetAdjustment('head')}
          />
          <GachaAssetGrid
            category="headShape"
            label="Formato da Cabeça"
            totalCount={countOf('headShape', 31)}
            value={gacha.headShape}
            allowNone={false}
            colors={{ c1: gacha.skinColor, c2: gacha.skinOutline, c3: gacha.skinColor }}
            onChange={(headShape) => updateGacha({ headShape })}
          />
        </>
      ) : null}

      {baseSub === 'maos' ? (
        <div className="space-y-3">
          <GachaAssetGrid
            category="hands"
            label="Mão Esquerda (Frente)"
            totalCount={countOf('hands', 64)}
            value={gacha.handLeft}
            allowNone={false}
            colors={{ c1: gacha.skinColor, c2: gacha.skinOutline, c3: gacha.skinColor }}
            onChange={(handLeft) => updateGacha({ handLeft })}
          />
          <GachaAssetGrid
            category="hands"
            label="Mão Direita (Trás)"
            totalCount={countOf('hands', 64)}
            value={gacha.handRight}
            allowNone={false}
            colors={{ c1: gacha.skinColor, c2: gacha.skinOutline, c3: gacha.skinColor }}
            onChange={(handRight) => updateGacha({ handRight })}
          />
        </div>
      ) : null}
    </div>
  );

  const renderHairTab = () => {
    const hairMap: Record<
      typeof hairSub,
      { cat: GachaPartCategoryKey; label: string; slot: GachaAdjustableSlotId; val: number; fallback: number; set: (v: number) => void }
    > = {
      frontHair: { cat: 'frontHair', label: 'Franja', slot: 'frontHair', val: gacha.frontHair, fallback: 425, set: (frontHair) => updateGacha({ frontHair }) },
      rearHair: { cat: 'rearHair', label: 'Traseiro', slot: 'rearHair', val: gacha.rearHair, fallback: 360, set: (rearHair) => updateGacha({ rearHair }) },
      backHair: { cat: 'backHair', label: 'Fundo', slot: 'backHair', val: gacha.backHair, fallback: 147, set: (backHair) => updateGacha({ backHair }) },
      ponytail: { cat: 'ponytail', label: 'Rabo 1', slot: 'ponytail', val: gacha.ponytail, fallback: 138, set: (ponytail) => updateGacha({ ponytail }) },
      ponytail2: { cat: 'ponytail', label: 'Rabo 2', slot: 'ponytail2', val: gacha.ponytail2, fallback: 138, set: (ponytail2) => updateGacha({ ponytail2 }) },
      sideHairLeft: { cat: 'sideHair', label: 'Lateral E', slot: 'sideHairLeft', val: gacha.sideHairLeft, fallback: 73, set: (sideHairLeft) => updateGacha({ sideHairLeft }) },
      sideHairRight: { cat: 'sideHair', label: 'Lateral D', slot: 'sideHairRight', val: gacha.sideHairRight, fallback: 73, set: (sideHairRight) => updateGacha({ sideHairRight }) },
      ahoge: { cat: 'ahoge', label: 'Ahoge', slot: 'ahoge', val: gacha.ahoge, fallback: 70, set: (ahoge) => updateGacha({ ahoge }) },
    };
    const cur = hairMap[hairSub];

    return (
      <div className="space-y-3">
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

        <SubTabPills
          active={hairSub}
          onSelect={setHairSub}
          items={[
            { id: 'frontHair', label: 'Franja', count: countOf('frontHair', 425) },
            { id: 'rearHair', label: 'Traseiro', count: countOf('rearHair', 360) },
            { id: 'backHair', label: 'Fundo', count: countOf('backHair', 147) },
            { id: 'ponytail', label: 'Rabo 1', count: countOf('ponytail', 138) },
            { id: 'ponytail2', label: 'Rabo 2' },
            { id: 'sideHairLeft', label: 'Lateral E', count: countOf('sideHair', 73) },
            { id: 'sideHairRight', label: 'Lateral D' },
            { id: 'ahoge', label: 'Ahoge', count: countOf('ahoge', 70) },
          ]}
        />

        <GachaAdjustPanel
          slotId={cur.slot}
          slotLabel={cur.label}
          adjustment={gacha.adjustments[cur.slot]}
          hidden={Boolean(gacha.hiddenSlots?.[cur.slot])}
          onChange={(adj) => updateAdjustment(cur.slot, adj)}
          onToggleHidden={() => toggleSlotHidden(cur.slot)}
          onReset={() => resetAdjustment(cur.slot)}
        />

        <GachaAssetGrid
          category={cur.cat}
          label={cur.label}
          totalCount={countOf(cur.cat, cur.fallback)}
          value={cur.val}
          colors={gacha.hairColors}
          onChange={cur.set}
        />
      </div>
    );
  };

  const renderFaceTab = () => (
    <div className="space-y-3">
      <SubTabPills
        active={faceSub}
        onSelect={setFaceSub}
        items={[
          { id: 'eyes', label: 'Olhos', count: countOf('eyeLeft', 210) },
          { id: 'pupils', label: 'Pupilas', count: countOf('pupils', 140) },
          { id: 'eyeHighlight', label: 'Brilho', count: countOf('eyeHighlight', 34) },
          { id: 'eyebrows', label: 'Sobrancelhas', count: countOf('eyebrows', 126) },
          { id: 'mouth', label: 'Boca', count: countOf('mouth', 358) },
          { id: 'nose', label: 'Nariz', count: countOf('nose', 57) },
          { id: 'blush', label: 'Blush', count: countOf('blush', 58) },
          { id: 'faceShadow', label: 'Sombra', count: countOf('faceShadow', 30) },
          { id: 'ears', label: 'Orelhas', count: countOf('ears', 83) },
        ]}
      />

      {faceSub === 'eyes' ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--cg-ink-muted)]">Heterocromia / Olhos independentes</span>
            <button
              type="button"
              onClick={() => updateGacha({ linkEyes: !gacha.linkEyes })}
              className="px-2 py-1 text-[11px] rounded-md border cursor-pointer"
              style={{
                backgroundColor: !gacha.linkEyes ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                borderColor: !gacha.linkEyes ? 'var(--cg-accent)' : 'var(--cg-border)',
                color: !gacha.linkEyes ? 'var(--cg-accent-text)' : 'var(--cg-ink)',
              }}
            >
              {gacha.linkEyes ? 'Vinculados' : 'Independentes'}
            </button>
          </div>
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
          <GachaAdjustPanel
            slotId="eyeLeft"
            slotLabel="Olho Esquerdo"
            adjustment={gacha.adjustments.eyeLeft}
            hidden={Boolean(gacha.hiddenSlots?.eyeLeft)}
            onChange={(adj) => updateAdjustment('eyeLeft', adj)}
            onToggleHidden={() => toggleSlotHidden('eyeLeft')}
            onReset={() => resetAdjustment('eyeLeft')}
          />
          <GachaAssetGrid
            category="eyeLeft"
            label={gacha.linkEyes ? 'Olhos' : 'Olho Esquerdo'}
            totalCount={countOf('eyeLeft', 210)}
            value={gacha.eyeLeft}
            colors={gacha.eyeLeftColors}
            onChange={(v) => updateGacha(gacha.linkEyes ? { eyeLeft: v, eyeRight: v } : { eyeLeft: v })}
          />
          {!gacha.linkEyes ? (
            <GachaAssetGrid
              category="eyeRight"
              label="Olho Direito"
              totalCount={countOf('eyeRight', 210)}
              value={gacha.eyeRight}
              colors={gacha.eyeRightColors}
              onChange={(eyeRight) => updateGacha({ eyeRight })}
            />
          ) : null}
        </>
      ) : null}

      {faceSub === 'pupils' ? (
        <>
          <GachaColorEditor
            label="Cor das Pupilas"
            colors={gacha.pupilLeftColors}
            layers={THREE_LAYERS}
            palette={EYE_PALETTE}
            onChange={(c) => updateGacha({ pupilLeftColors: c, pupilRightColors: c })}
          />
          <GachaAdjustPanel
            slotId="pupilLeft"
            slotLabel="Pupila"
            adjustment={gacha.adjustments.pupilLeft}
            hidden={Boolean(gacha.hiddenSlots?.pupilLeft)}
            onChange={(adj) => {
              updateAdjustment('pupilLeft', adj);
              if (gacha.linkEyes) updateAdjustment('pupilRight', adj);
            }}
            onToggleHidden={() => toggleSlotHidden('pupilLeft')}
            onReset={() => {
              resetAdjustment('pupilLeft');
              resetAdjustment('pupilRight');
            }}
          />
          <GachaAssetGrid
            category="pupils"
            label="Pupilas"
            totalCount={countOf('pupils', 140)}
            value={gacha.pupilLeft}
            colors={gacha.pupilLeftColors}
            onChange={(v) => updateGacha({ pupilLeft: v, pupilRight: v })}
          />
        </>
      ) : null}

      {faceSub === 'eyeHighlight' ? (
        <>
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
            label="Brilho nos Olhos"
            totalCount={countOf('eyeHighlight', 34)}
            value={gacha.eyeHighlight}
            colors={{ c1: '#ffffff', c2: '#ffffff', c3: '#ffffff' }}
            onChange={(eyeHighlight) => updateGacha({ eyeHighlight })}
          />
        </>
      ) : null}

      {faceSub === 'eyebrows' ? (
        <>
          <GachaColorEditor
            label="Sobrancelhas"
            colors={gacha.eyebrowColors}
            layers={TWO_LAYERS}
            palette={HAIR_PALETTE}
            onChange={(eyebrowColors) => updateGacha({ eyebrowColors })}
          />
          <GachaAdjustPanel
            slotId="eyebrowLeft"
            slotLabel="Sobrancelhas"
            adjustment={gacha.adjustments.eyebrowLeft}
            hidden={Boolean(gacha.hiddenSlots?.eyebrowLeft)}
            onChange={(adj) => {
              updateAdjustment('eyebrowLeft', adj);
              updateAdjustment('eyebrowRight', adj);
            }}
            onToggleHidden={() => toggleSlotHidden('eyebrowLeft')}
            onReset={() => {
              resetAdjustment('eyebrowLeft');
              resetAdjustment('eyebrowRight');
            }}
          />
          <GachaAssetGrid
            category="eyebrows"
            label="Sobrancelhas"
            totalCount={countOf('eyebrows', 126)}
            value={gacha.eyebrowLeft}
            colors={gacha.eyebrowColors}
            onChange={(v) => updateGacha({ eyebrowLeft: v, eyebrowRight: v })}
          />
        </>
      ) : null}

      {faceSub === 'mouth' ? (
        <>
          <GachaColorEditor
            label="Boca"
            colors={gacha.mouthColors}
            layers={THREE_LAYERS}
            palette={LIP_PALETTE}
            onChange={(mouthColors) => updateGacha({ mouthColors })}
          />
          <GachaAdjustPanel
            slotId="mouth"
            slotLabel="Boca"
            adjustment={gacha.adjustments.mouth}
            hidden={Boolean(gacha.hiddenSlots?.mouth)}
            onChange={(adj) => updateAdjustment('mouth', adj)}
            onToggleHidden={() => toggleSlotHidden('mouth')}
            onReset={() => resetAdjustment('mouth')}
          />
          <GachaAssetGrid
            category="mouth"
            label="Boca / Expressão"
            totalCount={countOf('mouth', 358)}
            value={gacha.mouth}
            colors={gacha.mouthColors}
            onChange={(mouth) => updateGacha({ mouth })}
          />
        </>
      ) : null}

      {faceSub === 'nose' ? (
        <>
          <GachaColorEditor
            label="Nariz"
            colors={gacha.noseColors}
            layers={TWO_LAYERS}
            palette={SKIN_SWATCHES}
            onChange={(noseColors) => updateGacha({ noseColors })}
          />
          <GachaAdjustPanel
            slotId="nose"
            slotLabel="Nariz"
            adjustment={gacha.adjustments.nose}
            hidden={Boolean(gacha.hiddenSlots?.nose)}
            onChange={(adj) => updateAdjustment('nose', adj)}
            onToggleHidden={() => toggleSlotHidden('nose')}
            onReset={() => resetAdjustment('nose')}
          />
          <GachaAssetGrid
            category="nose"
            label="Nariz"
            totalCount={countOf('nose', 57)}
            value={gacha.nose}
            colors={gacha.noseColors}
            onChange={(nose) => updateGacha({ nose })}
          />
        </>
      ) : null}

      {faceSub === 'blush' ? (
        <>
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
            label="Blush / Rubor"
            totalCount={countOf('blush', 58)}
            value={gacha.blush}
            colors={{ c1: gacha.blushColor, c2: gacha.blushColor, c3: gacha.blushColor }}
            onChange={(blush) => updateGacha({ blush })}
          />
        </>
      ) : null}

      {faceSub === 'faceShadow' ? (
        <>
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
            colors={{ c1: '#1a1530', c2: '#1a1530', c3: '#1a1530' }}
            onChange={(faceShadow) => updateGacha({ faceShadow })}
          />
        </>
      ) : null}

      {faceSub === 'ears' ? (
        <>
          <GachaColorEditor
            label="Orelhas"
            colors={gacha.earColors}
            layers={THREE_LAYERS}
            palette={SKIN_SWATCHES}
            onChange={(earColors) => updateGacha({ earColors })}
          />
          <GachaAssetGrid
            category="ears"
            label="Orelhas"
            totalCount={countOf('ears', 83)}
            value={gacha.earLeft}
            colors={gacha.earColors}
            onChange={(v) => updateGacha({ earLeft: v, earRight: v })}
          />
        </>
      ) : null}
    </div>
  );

  const renderClothesTab = () => {
    const map: Record<
      typeof clothSub,
      { cat: GachaPartCategoryKey; label: string; val: number; fallback: number; colors: GachaSlotColors; setVal: (v: number) => void; setCol: (c: GachaSlotColors) => void }
    > = {
      shirt: { cat: 'shirt', label: 'Camisa', val: gacha.shirt, fallback: 324, colors: gacha.shirtColors, setVal: (shirt) => updateGacha({ shirt }), setCol: (shirtColors) => updateGacha({ shirtColors }) },
      shirtExtra: { cat: 'shirtExtra', label: 'Camisa 2', val: gacha.shirtExtra, fallback: 309, colors: gacha.shirtExtraColors, setVal: (shirtExtra) => updateGacha({ shirtExtra }), setCol: (shirtExtraColors) => updateGacha({ shirtExtraColors }) },
      jacket: { cat: 'jacket', label: 'Jaqueta', val: gacha.jacket, fallback: 151, colors: gacha.jacketColors, setVal: (jacket) => updateGacha({ jacket }), setCol: (jacketColors) => updateGacha({ jacketColors }) },
      shirtLogo: { cat: 'shirtLogo', label: 'Estampa', val: gacha.shirtLogo, fallback: 94, colors: gacha.shirtLogoColors, setVal: (shirtLogo) => updateGacha({ shirtLogo }), setCol: (shirtLogoColors) => updateGacha({ shirtLogoColors }) },
      sleeves: { cat: 'sleevesUpper', label: 'Mangas', val: gacha.sleeves, fallback: 184, colors: gacha.sleevesColors, setVal: (sleeves) => updateGacha({ sleeves }), setCol: (sleevesColors) => updateGacha({ sleevesColors }) },
      shoulder: { cat: 'shoulder', label: 'Ombreira', val: gacha.shoulder, fallback: 42, colors: gacha.shoulderColors, setVal: (shoulder) => updateGacha({ shoulder }), setCol: (shoulderColors) => updateGacha({ shoulderColors }) },
      wrist: { cat: 'wrist', label: 'Pulso', val: gacha.wrist, fallback: 57, colors: gacha.wristColors, setVal: (wrist) => updateGacha({ wrist }), setCol: (wristColors) => updateGacha({ wristColors }) },
      gloves: { cat: 'gloves', label: 'Luvas', val: gacha.gloves, fallback: 20, colors: gacha.glovesColors, setVal: (gloves) => updateGacha({ gloves }), setCol: (glovesColors) => updateGacha({ glovesColors }) },
      pants: { cat: 'pantsThigh', label: 'Calças', val: gacha.pants, fallback: 90, colors: gacha.pantsColors, setVal: (pants) => updateGacha({ pants }), setCol: (pantsColors) => updateGacha({ pantsColors }) },
      socks: { cat: 'socksLeg', label: 'Meias', val: gacha.socks, fallback: 170, colors: gacha.socksColors, setVal: (socks) => updateGacha({ socks }), setCol: (socksColors) => updateGacha({ socksColors }) },
      thighAcc: { cat: 'thighAcc', label: 'Coxa', val: gacha.thighAcc, fallback: 24, colors: gacha.thighAccColors, setVal: (thighAcc) => updateGacha({ thighAcc }), setCol: (thighAccColors) => updateGacha({ thighAccColors }) },
      knee: { cat: 'knee', label: 'Joelho', val: gacha.knee, fallback: 39, colors: gacha.kneeColors, setVal: (knee) => updateGacha({ knee }), setCol: (kneeColors) => updateGacha({ kneeColors }) },
      shoes: { cat: 'shoes', label: 'Sapatos', val: gacha.shoes, fallback: 152, colors: gacha.shoesColors, setVal: (shoes) => updateGacha({ shoes }), setCol: (shoesColors) => updateGacha({ shoesColors }) },
    };
    const cur = map[clothSub];

    return (
      <div className="space-y-3">
        <SubTabPills
          active={clothSub}
          onSelect={setClothSub}
          items={[
            { id: 'shirt', label: 'Camisa', count: countOf('shirt', 324) },
            { id: 'shirtExtra', label: 'Camisa 2', count: countOf('shirtExtra', 309) },
            { id: 'jacket', label: 'Jaqueta', count: countOf('jacket', 151) },
            { id: 'shirtLogo', label: 'Estampa', count: countOf('shirtLogo', 94) },
            { id: 'sleeves', label: 'Mangas', count: countOf('sleevesUpper', 184) },
            { id: 'shoulder', label: 'Ombreira', count: countOf('shoulder', 42) },
            { id: 'wrist', label: 'Pulso', count: countOf('wrist', 57) },
            { id: 'gloves', label: 'Luvas', count: 20 },
            { id: 'pants', label: 'Calças', count: countOf('pantsThigh', 90) },
            { id: 'socks', label: 'Meias', count: countOf('socksLeg', 170) },
            { id: 'thighAcc', label: 'Coxa', count: countOf('thighAcc', 24) },
            { id: 'knee', label: 'Joelho', count: countOf('knee', 39) },
            { id: 'shoes', label: 'Sapatos', count: countOf('shoes', 152) },
          ]}
        />

        <GachaColorEditor
          label={`Cores: ${cur.label}`}
          colors={cur.colors}
          layers={THREE_LAYERS}
          palette={OUTFIT_PALETTE}
          onChange={cur.setCol}
        />

        <GachaAssetGrid
          category={cur.cat}
          label={cur.label}
          totalCount={countOf(cur.cat, cur.fallback)}
          value={cur.val}
          colors={cur.colors}
          onChange={cur.setVal}
        />
      </div>
    );
  };

  const renderAccessoriesTab = () => {
    const map: Record<
      typeof accSub,
      { cat: GachaPartCategoryKey; slot: GachaAdjustableSlotId; label: string; val: number; fallback: number; colors: GachaSlotColors; setVal: (v: number) => void; setCol: (c: GachaSlotColors) => void }
    > = {
      hat: { cat: 'hat', slot: 'hat', label: 'Chapéu', val: gacha.hat, fallback: 191, colors: gacha.hatColors, setVal: (hat) => updateGacha({ hat }), setCol: (hatColors) => updateGacha({ hatColors }) },
      glasses: { cat: 'glasses', slot: 'glasses', label: 'Óculos', val: gacha.glasses, fallback: 91, colors: gacha.glassesColors, setVal: (glasses) => updateGacha({ glasses }), setCol: (glassesColors) => updateGacha({ glassesColors }) },
      headAcc1: { cat: 'headAcc', slot: 'headAcc1', label: 'Cabeça 1', val: gacha.headAcc1, fallback: 534, colors: gacha.headAcc1Colors, setVal: (headAcc1) => updateGacha({ headAcc1 }), setCol: (headAcc1Colors) => updateGacha({ headAcc1Colors }) },
      headAcc2: { cat: 'headAcc', slot: 'headAcc2', label: 'Cabeça 2', val: gacha.headAcc2, fallback: 534, colors: gacha.headAcc2Colors, setVal: (headAcc2) => updateGacha({ headAcc2 }), setCol: (headAcc2Colors) => updateGacha({ headAcc2Colors }) },
      faceAcc1: { cat: 'faceAcc', slot: 'faceAcc1', label: 'Rosto 1', val: gacha.faceAcc1, fallback: 266, colors: gacha.faceAcc1Colors, setVal: (faceAcc1) => updateGacha({ faceAcc1 }), setCol: (faceAcc1Colors) => updateGacha({ faceAcc1Colors }) },
      faceAcc2: { cat: 'faceAcc', slot: 'faceAcc2', label: 'Rosto 2', val: gacha.faceAcc2, fallback: 266, colors: gacha.faceAcc2Colors, setVal: (faceAcc2) => updateGacha({ faceAcc2 }), setCol: (faceAcc2Colors) => updateGacha({ faceAcc2Colors }) },
      scarf: { cat: 'scarf', slot: 'scarf', label: 'Cachecol', val: gacha.scarf, fallback: 255, colors: gacha.scarfColors, setVal: (scarf) => updateGacha({ scarf }), setCol: (scarfColors) => updateGacha({ scarfColors }) },
      belt: { cat: 'belt', slot: 'belt', label: 'Cinto / Saia', val: gacha.belt, fallback: 241, colors: gacha.beltColors, setVal: (belt) => updateGacha({ belt }), setCol: (beltColors) => updateGacha({ beltColors }) },
    };
    const cur = map[accSub];

    return (
      <div className="space-y-3">
        <SubTabPills
          active={accSub}
          onSelect={setAccSub}
          items={[
            { id: 'hat', label: 'Chapéu', count: countOf('hat', 191) },
            { id: 'glasses', label: 'Óculos', count: countOf('glasses', 91) },
            { id: 'headAcc1', label: 'Cabeça 1', count: countOf('headAcc', 534) },
            { id: 'headAcc2', label: 'Cabeça 2' },
            { id: 'faceAcc1', label: 'Rosto 1', count: countOf('faceAcc', 266) },
            { id: 'faceAcc2', label: 'Rosto 2' },
            { id: 'scarf', label: 'Cachecol', count: countOf('scarf', 255) },
            { id: 'belt', label: 'Cinto/Saia', count: countOf('belt', 241) },
          ]}
        />

        <GachaColorEditor
          label={`Cores: ${cur.label}`}
          colors={cur.colors}
          layers={THREE_LAYERS}
          palette={OUTFIT_PALETTE}
          onChange={cur.setCol}
        />

        <GachaAdjustPanel
          slotId={cur.slot}
          slotLabel={cur.label}
          adjustment={gacha.adjustments[cur.slot]}
          hidden={Boolean(gacha.hiddenSlots?.[cur.slot])}
          onChange={(adj) => updateAdjustment(cur.slot, adj)}
          onToggleHidden={() => toggleSlotHidden(cur.slot)}
          onReset={() => resetAdjustment(cur.slot)}
        />

        <GachaAssetGrid
          category={cur.cat}
          label={cur.label}
          totalCount={countOf(cur.cat, cur.fallback)}
          value={cur.val}
          colors={cur.colors}
          onChange={cur.setVal}
        />
      </div>
    );
  };

  const renderExtrasTab = () => {
    const map: Record<
      typeof extraSub,
      { cat: GachaPartCategoryKey; slot: GachaAdjustableSlotId; label: string; val: number; fallback: number; colors: GachaSlotColors; setVal: (v: number) => void; setCol?: (c: GachaSlotColors) => void }
    > = {
      wings: { cat: 'wings', slot: 'wings', label: 'Asas', val: gacha.wings, fallback: 84, colors: gacha.wingsColors, setVal: (wings) => updateGacha({ wings }), setCol: (wingsColors) => updateGacha({ wingsColors }) },
      cape: { cat: 'cape', slot: 'cape', label: 'Capa', val: gacha.cape, fallback: 97, colors: gacha.capeColors, setVal: (cape) => updateGacha({ cape }), setCol: (capeColors) => updateGacha({ capeColors }) },
      tail: { cat: 'tail', slot: 'tail', label: 'Cauda', val: gacha.tail, fallback: 132, colors: gacha.tailColors, setVal: (tail) => updateGacha({ tail }), setCol: (tailColors) => updateGacha({ tailColors }) },
      weaponRight: { cat: 'weapon', slot: 'weaponRight', label: 'Arma Dir.', val: gacha.weaponRight, fallback: 425, colors: gacha.weaponRightColors, setVal: (weaponRight) => updateGacha({ weaponRight }), setCol: (weaponRightColors) => updateGacha({ weaponRightColors }) },
      weaponLeft: { cat: 'weapon', slot: 'weaponLeft', label: 'Arma Esq.', val: gacha.weaponLeft, fallback: 425, colors: gacha.weaponLeftColors, setVal: (weaponLeft) => updateGacha({ weaponLeft }), setCol: (weaponLeftColors) => updateGacha({ weaponLeftColors }) },
      shield: { cat: 'shield', slot: 'shield', label: 'Escudo', val: gacha.shield, fallback: 61, colors: gacha.shieldColors, setVal: (shield) => updateGacha({ shield }), setCol: (shieldColors) => updateGacha({ shieldColors }) },
      fx: { cat: 'fx', slot: 'fx', label: 'Efeito FX', val: gacha.fx, fallback: 27, colors: gacha.fxColors, setVal: (fx) => updateGacha({ fx }), setCol: (fxColors) => updateGacha({ fxColors }) },
      emote: { cat: 'emote', slot: 'emote', label: 'Emote', val: gacha.emote, fallback: 32, colors: { c1: '#ffffff', c2: '#111111', c3: '#ffffff' }, setVal: (emote) => updateGacha({ emote }) },
      pet: { cat: 'pet', slot: 'pet', label: 'Pet', val: gacha.pet, fallback: 246, colors: gacha.petColors, setVal: (pet) => updateGacha({ pet }), setCol: (petColors) => updateGacha({ petColors }) },
    };
    const cur = map[extraSub];

    return (
      <div className="space-y-3">
        <SubTabPills
          active={extraSub}
          onSelect={setExtraSub}
          items={[
            { id: 'wings', label: 'Asas', count: countOf('wings', 84) },
            { id: 'cape', label: 'Capa', count: countOf('cape', 97) },
            { id: 'tail', label: 'Cauda', count: countOf('tail', 132) },
            { id: 'weaponRight', label: 'Arma D', count: countOf('weapon', 425) },
            { id: 'weaponLeft', label: 'Arma E' },
            { id: 'shield', label: 'Escudo', count: countOf('shield', 61) },
            { id: 'fx', label: 'FX', count: countOf('fx', 27) },
            { id: 'emote', label: 'Emote', count: countOf('emote', 32) },
            { id: 'pet', label: 'Pet', count: countOf('pet', 246) },
          ]}
        />

        {cur.setCol ? (
          <GachaColorEditor
            label={`Cores: ${cur.label}`}
            colors={cur.colors}
            layers={extraSub === 'pet' ? [...THREE_LAYERS, { key: 'c4', label: 'Extra' }] : THREE_LAYERS}
            palette={OUTFIT_PALETTE}
            onChange={cur.setCol}
          />
        ) : null}

        <GachaAdjustPanel
          slotId={cur.slot}
          slotLabel={cur.label}
          adjustment={gacha.adjustments[cur.slot]}
          hidden={Boolean(gacha.hiddenSlots?.[cur.slot])}
          onChange={(adj) => updateAdjustment(cur.slot, adj)}
          onToggleHidden={() => toggleSlotHidden(cur.slot)}
          onReset={() => resetAdjustment(cur.slot)}
        />

        <GachaAssetGrid
          category={cur.cat}
          label={cur.label}
          totalCount={countOf(cur.cat, cur.fallback)}
          value={cur.val}
          colors={cur.colors}
          onChange={cur.setVal}
        />
      </div>
    );
  };

  const renderSceneTab = () => (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-ink-muted)]">
          Fundo do Palco
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {BACKDROP_SWATCHES.map((bg) => {
            const active =
              bg.id === 'transparente'
                ? config.backdrop === 'transparente'
                : config.backdrop !== 'transparente' &&
                  config.backdropColorA === bg.a &&
                  config.backdropColorB === bg.b;
            return (
              <button
                key={bg.id}
                type="button"
                onClick={() =>
                  commitConfig((prev) => ({
                    ...prev,
                    backdrop: bg.id,
                    backdropColorA: bg.a,
                    backdropColorB: bg.b,
                  }))
                }
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer"
                style={{
                  backgroundColor: 'var(--cg-surface-soft)',
                  borderColor: active ? 'var(--cg-accent)' : 'var(--cg-border)',
                  color: 'var(--cg-ink)',
                }}
              >
                <span
                  className="w-4 h-4 rounded-sm shrink-0 border border-white/15"
                  style={{
                    background:
                      bg.id === 'transparente'
                        ? 'repeating-conic-gradient(#64748b 0% 25%, #1e293b 0% 50%) 50%/8px 8px'
                        : `linear-gradient(180deg, ${bg.a}, ${bg.b})`,
                  }}
                />
                <span className="truncate">{bg.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <GachaColorEditor
        label="Cores do Gradiente de Fundo"
        colors={{
          c1: config.backdropColorA || '#141925',
          c2: config.backdropColorB || '#0B0E16',
          c3: config.backdropColorA || '#141925',
        }}
        layers={[
          { key: 'c1', label: 'Topo' },
          { key: 'c2', label: 'Base' },
        ]}
        onChange={(next) =>
          commitConfig((prev) => ({
            ...prev,
            backdrop: 'solido',
            backdropColorA: next.c1,
            backdropColorB: next.c2,
          }))
        }
      />

      {characterNotes.length > 0 ? (
        <div
          className="p-2.5 rounded-lg border space-y-1.5"
          style={{ backgroundColor: 'var(--cg-surface-soft)', borderColor: 'var(--cg-border)' }}
        >
          <label
            htmlFor="gacha-link-note"
            className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--cg-ink-muted)]"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Vincular à Ficha de Personagem</span>
          </label>
          <select
            id="gacha-link-note"
            value={linkedNoteId}
            onChange={(e) => setLinkedNoteId(e.target.value)}
            className="w-full h-8 px-2 text-xs rounded-md border outline-none"
            style={{
              backgroundColor: 'var(--cg-surface)',
              borderColor: 'var(--cg-border)',
              color: 'var(--cg-ink)',
            }}
          >
            <option value="">Sem vínculo</option>
            {characterNotes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title || 'Sem título'}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );

  // ==================== RENDER ====================

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--cg-bg)', color: 'var(--cg-ink)' }}
    >
      {/* Compact single-line header */}
      <header
        data-testid="char-studio-topbar"
        className="h-11 shrink-0 px-2.5 border-b flex items-center justify-between gap-2 flex-nowrap"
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
            className="h-8 px-2.5 text-xs font-medium rounded-md border outline-none min-w-0 w-full max-w-[220px]"
            style={{
              backgroundColor: 'var(--cg-surface-soft)',
              borderColor: 'var(--cg-border)',
              color: 'var(--cg-ink)',
            }}
          />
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

          <AccessibleTooltip content="Resetar personagem">
            <button
              type="button"
              aria-label="Resetar personagem"
              onClick={() => updateGacha(createDefaultGachaNebulaConfig())}
              className="w-8 h-8 inline-flex items-center justify-center rounded-md border cursor-pointer"
              style={{ borderColor: 'var(--cg-border)', color: 'var(--cg-ink)' }}
            >
              <RotateCcw className="w-[15px] h-[15px]" />
            </button>
          </AccessibleTooltip>

          {/* Saved avatars popover */}
          <div className="relative">
            <AccessibleTooltip content={`Personagens salvos (${universeAvatars.length})`}>
              <button
                type="button"
                aria-label="Personagens salvos"
                aria-expanded={savedOpen}
                onClick={() => {
                  setSavedOpen((v) => !v);
                  setExportOpen(false);
                }}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md border cursor-pointer"
                style={{
                  backgroundColor: savedOpen ? 'var(--cg-accent-soft)' : 'transparent',
                  borderColor: 'var(--cg-border)',
                  color: savedOpen ? 'var(--cg-accent-text)' : 'var(--cg-ink)',
                }}
              >
                <Users className="w-[15px] h-[15px]" />
              </button>
            </AccessibleTooltip>

            {savedOpen ? (
              <div
                className="absolute right-0 top-10 z-30 w-72 max-h-80 overflow-y-auto rounded-xl border p-2 shadow-2xl space-y-1.5"
                style={{ backgroundColor: 'var(--cg-surface)', borderColor: 'var(--cg-border)' }}
              >
                <div className="flex items-center justify-between px-1 pb-1 border-b" style={{ borderColor: 'var(--cg-border)' }}>
                  <span className="text-xs font-semibold">Salvos ({universeAvatars.length})</span>
                  <AccessibleTooltip content="Novo personagem">
                    <button
                      type="button"
                      aria-label="Novo personagem"
                      onClick={handleNewCharacter}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-md cursor-pointer"
                      style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                </div>
                {universeAvatars.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--cg-ink-muted)]">
                    Nenhum personagem salvo
                  </div>
                ) : (
                  universeAvatars.map((av) => (
                    <div
                      key={av.id}
                      className="group flex items-center gap-2 p-1.5 rounded-lg border cursor-pointer"
                      style={{
                        backgroundColor: av.id === editingId ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                        borderColor: av.id === editingId ? 'var(--cg-accent)' : 'var(--cg-border)',
                      }}
                      onClick={() => handleLoadSaved(av)}
                    >
                      <div className="w-9 h-9 rounded-md overflow-hidden shrink-0 bg-black/20">
                        {av.previewDataUrl ? (
                          <img src={av.previewDataUrl} alt={av.name} className="w-full h-full object-cover" />
                        ) : (
                          <AvatarSvg config={av.config} name={av.name} className="w-full h-full" />
                        )}
                      </div>
                      <span className="text-xs font-medium truncate flex-1">{av.name}</span>
                      <AccessibleTooltip content="Excluir personagem">
                        <button
                          type="button"
                          aria-label={`Excluir ${av.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteAvatar(av.id);
                            if (editingId === av.id) setEditingId(null);
                          }}
                          className="w-7 h-7 inline-flex items-center justify-center rounded-md opacity-100 md:opacity-0 md:group-hover:opacity-100 text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </div>

          {/* Export / Import popover */}
          <div className="relative">
            <AccessibleTooltip content="Exportar / Importar">
              <button
                type="button"
                aria-label="Exportar e importar"
                aria-expanded={exportOpen}
                onClick={() => {
                  setExportOpen((v) => !v);
                  setSavedOpen(false);
                }}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md border cursor-pointer"
                style={{
                  backgroundColor: exportOpen ? 'var(--cg-accent-soft)' : 'transparent',
                  borderColor: 'var(--cg-border)',
                  color: exportOpen ? 'var(--cg-accent-text)' : 'var(--cg-ink)',
                }}
              >
                <Download className="w-[15px] h-[15px]" />
              </button>
            </AccessibleTooltip>

            {exportOpen ? (
              <div
                className="absolute right-0 top-10 z-30 w-52 rounded-xl border p-1.5 shadow-2xl flex flex-col gap-0.5"
                style={{ backgroundColor: 'var(--cg-surface)', borderColor: 'var(--cg-border)' }}
              >
                <button
                  type="button"
                  onClick={() => void handleExportWebp()}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-left hover:bg-white/5 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Baixar WebP (1024px)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportSvg()}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-left hover:bg-white/5 cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>Baixar SVG</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenPartsModal()}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-left hover:bg-white/5 cursor-pointer"
                >
                  <FolderArchive className="w-3.5 h-3.5" />
                  <span>Exportar Partes (.zip)</span>
                </button>
                <div className="my-1 border-t" style={{ borderColor: 'var(--cg-border)' }} />
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-left hover:bg-white/5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-left hover:bg-white/5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-left hover:bg-white/5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importar JSON</span>
                </button>
              </div>
            ) : null}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportJsonFile}
          />

          <AccessibleTooltip content="Salvar personagem (Ctrl+S)">
            <button
              type="button"
              aria-label="Salvar personagem"
              disabled={saving}
              onClick={() => void handleSave()}
              className="w-8 h-8 inline-flex items-center justify-center rounded-md cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
            >
              {saving ? <Sparkles className="w-[15px] h-[15px]" /> : <Save className="w-[15px] h-[15px]" />}
            </button>
          </AccessibleTooltip>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden pb-20 lg:pb-0">
        {/* Left: Interactive Gacha Nebula Stage */}
        <section className="w-full lg:w-[46%] xl:w-[48%] h-[320px] sm:h-[380px] lg:h-full shrink-0 border-b lg:border-b-0 lg:border-r" style={{ borderColor: 'var(--cg-border)' }}>
          <GachaNebulaStage
            svgRef={svgRef}
            config={config}
            name={name}
            transparent={transparentExport}
            canvasMode={canvasMode}
            selectedSlot={selectedSlot}
            selectedRigPart={selectedRigPart}
            onChangeCanvasMode={(nextMode) => {
              setCanvasMode(nextMode);
              if (nextMode !== 'editar') setSelectedSlot(null);
              if (nextMode !== 'posar') setSelectedRigPart(null);
            }}
            onSelectSlot={setSelectedSlot}
            onSelectRigPart={setSelectedRigPart}
            onPatchGacha={updateGacha}
            onToggleTransparent={() => setTransparentExport((v) => !v)}
            onToggleFlipX={() => updateGacha({ flipX: !gacha.flipX })}
            onSendToStudio={onSendToStudio ? (t) => void handleSendToStudio(t) : undefined}
          />
        </section>

        {/* Right: Category Tabs & Inspector */}
        <section className="flex-1 min-h-0 flex flex-col" style={{ backgroundColor: 'var(--cg-surface)' }}>
          {/* Primary Category Tab Bar */}
          <nav
            aria-label="Categorias do criador"
            className="shrink-0 px-2 py-1.5 border-b flex items-center gap-1 overflow-x-auto"
            style={{ borderColor: 'var(--cg-border)' }}
            role="tablist"
          >
            {MAIN_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className="px-2.5 h-8 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium shrink-0 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--cg-accent)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--cg-ink-muted)',
                  }}
                >
                  {tab.renderIcon('w-[15px] h-[15px]')}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Scrollable Inspector Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3">
            {activeTab === 'base' ? renderBaseTab() : null}
            {activeTab === 'cabelo' ? renderHairTab() : null}
            {activeTab === 'rosto' ? renderFaceTab() : null}
            {activeTab === 'roupas' ? renderClothesTab() : null}
            {activeTab === 'acessorios' ? renderAccessoriesTab() : null}
            {activeTab === 'extras' ? renderExtrasTab() : null}
            {activeTab === 'cena' ? renderSceneTab() : null}
          </div>
        </section>
      </div>

      {/* Modular Parts Export Modal */}
      {partsModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setPartsModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-xl border shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'var(--cg-surface)', borderColor: 'var(--cg-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--cg-border)' }}
            >
              <span className="text-xs font-semibold">
                Exportar Partes Modulares ({selectedPartIds.size}/{availableParts.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPartFraming((f) => (f === 'tight' ? 'full' : 'tight'))}
                  className="px-2 py-1 text-[11px] rounded border cursor-pointer"
                  style={{ borderColor: 'var(--cg-border)', color: 'var(--cg-ink)' }}
                >
                  {partFraming === 'tight' ? 'Recorte justo' : 'Canvas inteiro'}
                </button>
                <AccessibleTooltip content="Fechar">
                  <button
                    type="button"
                    aria-label="Fechar modal"
                    onClick={() => setPartsModalOpen(false)}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-md cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </AccessibleTooltip>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {MODULAR_PART_CATEGORY_ORDER.map((cat) => {
                const items = availableParts.filter((p) => p.category === cat);
                if (items.length === 0) return null;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cg-ink-muted)]">
                      {MODULAR_PART_CATEGORY_LABELS[cat]}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((part) => {
                        const checked = selectedPartIds.has(part.id);
                        return (
                          <button
                            key={part.id}
                            type="button"
                            onClick={() =>
                              setSelectedPartIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(part.id)) next.delete(part.id);
                                else next.add(part.id);
                                return next;
                              })
                            }
                            className="px-2 py-1 text-xs rounded-md border inline-flex items-center gap-1 cursor-pointer"
                            style={{
                              backgroundColor: checked ? 'var(--cg-accent-soft)' : 'var(--cg-surface-soft)',
                              borderColor: checked ? 'var(--cg-accent)' : 'var(--cg-border)',
                              color: checked ? 'var(--cg-accent-text)' : 'var(--cg-ink)',
                            }}
                          >
                            {checked ? <Check className="w-3 h-3" /> : null}
                            <span>{part.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              className="px-3.5 py-2.5 border-t flex items-center justify-end gap-2"
              style={{ borderColor: 'var(--cg-border)' }}
            >
              {onSendToStudio ? (
                <button
                  type="button"
                  disabled={selectedPartIds.size === 0}
                  onClick={() => void handleSendPartToVector()}
                  className="px-3 h-8 text-xs font-medium rounded-md border disabled:opacity-40 cursor-pointer"
                  style={{ borderColor: 'var(--cg-border)', color: 'var(--cg-ink)' }}
                >
                  Enviar ao VectorCraft
                </button>
              ) : null}
              <button
                type="button"
                disabled={selectedPartIds.size === 0}
                onClick={() => void handleDownloadPartsZip()}
                className="px-3 h-8 text-xs font-medium rounded-md disabled:opacity-40 cursor-pointer"
                style={{ backgroundColor: 'var(--cg-accent)', color: '#ffffff' }}
              >
                Baixar ZIP
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
