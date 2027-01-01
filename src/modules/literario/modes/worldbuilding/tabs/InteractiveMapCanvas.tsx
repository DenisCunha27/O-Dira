import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import {
  ArrowUpRight,
  Box,
  ChevronRight,
  Compass,
  Eraser,
  Globe,
  Grid,
  Layers,
  Map as MapIcon,
  MapPin as MapPinIcon,
  Orbit,
  Paintbrush,
  Palette,
  Plus,
  Redo2,
  Stamp,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  MapDrawing,
  MapPalette,
  MapPin,
  MapPinCategory,
  MapPreset,
  MapShape,
  MapStamp,
  MapStampKind,
  MapTerrainKind,
  MapTextLabel,
  UniverseCustomCategory,
  WorldEntity,
  WorldMap,
} from '../../../../../core/types/vault';
import { PIN_CATEGORY_LABELS } from '../../../../../core/types/vault';
import { getCategoryMeta } from '../../../../../core/entities/entityRegistry';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import {
  AccessibleTooltip,
  Button,
  IconButton,
  Input,
  Select,
  UiBadge,
} from '../../../../../components/ui';
import { ChromaticTrianglePicker } from '../../../../../shared/ui';
import { WbBottomSheet, WbEmptyState } from '../WorldBuildingPrimitives';
import { MapArtworkSvg } from './MapArtworkSvg';
import { MapGlobe3D, type GlobePinItem } from './MapGlobe3D';
import { MapSolarSystem3D } from './MapSolarSystem3D';

export interface InteractiveMapCanvasProps {
  universeId: string;
  maps: WorldMap[];
  entities: WorldEntity[];
  customCategories?: UniverseCustomCategory[];
  onCreateMap: (map: WorldMap) => void;
  onUpdateMap: (mapId: string, updater: (m: WorldMap) => WorldMap) => void;
  onDeleteMap: (mapId: string) => void;
  onOpenEntity: (entityId: string) => void;
}

const PRESET_OPTIONS: Array<{
  id: MapPreset;
  label: string;
  desc: string;
}> = [
  { id: 'world', label: 'Mapa-Múndi (3D)', desc: 'Globo 3D rotacionável + 2D' },
  { id: 'continent', label: 'Continente', desc: 'Massa continental procedural' },
  { id: 'archipelago', label: 'Arquipélago', desc: 'Ilhas e rotas marítimas' },
  { id: 'citadel', label: 'Cidadela', desc: 'Planta urbana fortificada' },
  { id: 'blank', label: 'Em branco', desc: 'Tela limpa para começar' },
];

const PALETTE_OPTIONS: Array<{ id: MapPalette; label: string; dot: string }> = [
  { id: 'nautico', label: 'Náutico', dot: '#CBD9E6' },
  { id: 'pergaminho', label: 'Pergaminho', dot: '#E5D5B5' },
  { id: 'botanico', label: 'Botânico', dot: '#C4D9CE' },
  { id: 'noturno', label: 'Noturno', dot: '#1E293B' },
];

const UNIT_PRESETS = ['Km', 'Milhas', 'Léguas', 'Dias de viagem'];

type CanvasTool = 'explore' | 'pin' | 'terrain' | 'stamp' | 'label' | 'erase';

const TERRAIN_TOOLS: Array<{ kind: MapTerrainKind; label: string; closed: boolean; swatch: string }> = [
  { kind: 'terra', label: 'Terra', closed: true, swatch: '#EAE5D6' },
  { kind: 'planalto', label: 'Planalto', closed: true, swatch: '#D6CEB8' },
  { kind: 'floresta', label: 'Floresta', closed: true, swatch: '#A6C69F' },
  { kind: 'deserto', label: 'Deserto', closed: true, swatch: '#EBD39A' },
  { kind: 'neve', label: 'Neve', closed: true, swatch: '#F5F8FA' },
  { kind: 'agua', label: 'Lago/Mar', closed: true, swatch: '#B8CFE0' },
  { kind: 'rio', label: 'Rio', closed: false, swatch: '#5B92B8' },
  { kind: 'estrada', label: 'Estrada', closed: false, swatch: '#8D673A' },
  { kind: 'fronteira', label: 'Fronteira', closed: false, swatch: '#B91C1C' },
];

const STAMP_TOOLS: Array<{ kind: MapStampKind; label: string }> = [
  { kind: 'montanha', label: 'Montanha' },
  { kind: 'pico', label: 'Pico' },
  { kind: 'floresta', label: 'Floresta' },
  { kind: 'cidade', label: 'Cidade' },
  { kind: 'castelo', label: 'Castelo' },
  { kind: 'porto', label: 'Porto' },
  { kind: 'farol', label: 'Farol' },
  { kind: 'ruina', label: 'Ruína' },
  { kind: 'vulcao', label: 'Vulcão' },
  { kind: 'navio', label: 'Navio' },
  { kind: 'estrela', label: 'Marco' },
];

const EMPTY_DRAWING: MapDrawing = { shapes: [], stamps: [], labels: [] };

function useDocumentDarkMode(): boolean {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return true;
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setDark(root.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  return dark;
}

export function InteractiveMapCanvas({
  universeId,
  maps,
  entities,
  customCategories,
  onCreateMap,
  onUpdateMap,
  onDeleteMap,
  onOpenEntity,
}: InteractiveMapCanvasProps) {
  const darkMode = useDocumentDarkMode();
  const [activeMapId, setActiveMapId] = useState<string>(maps[0]?.id || '');
  const [activeTool, setActiveTool] = useState<CanvasTool>('explore');
  const [selectedTerrain, setSelectedTerrain] = useState<MapTerrainKind>('terra');
  const [brushWidth, setBrushWidth] = useState<number>(3);
  const [selectedStamp, setSelectedStamp] = useState<MapStampKind>('montanha');
  const [stampSize, setStampSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [labelDraftText, setLabelDraftText] = useState('Região');
  const [labelDraftSize, setLabelDraftSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [liveShape, setLiveShape] = useState<{
    kind: MapTerrainKind;
    points: Array<{ x: number; y: number }>;
    closed: boolean;
  } | null>(null);
  const drawingPointerRef = useRef(false);
  const [undoStack, setUndoStack] = useState<MapDrawing[]>([]);
  const [redoStack, setRedoStack] = useState<MapDrawing[]>([]);
  const [pinColorPickerOpen, setPinColorPickerOpen] = useState(false);

  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [showGrid, setShowGrid] = useState(true);

  // 3D Globe / Solar System view state (defaults to '3d' when active map is a world map)
  const [viewMode, setViewMode] = useState<'2d' | '3d' | 'system'>(() => {
    const first = maps[0];
    return first && (first.isWorldMap || first.preset === 'world') ? '3d' : '2d';
  });

  // Map Creation Modal / Wizard state
  const [createOpen, setCreateOpen] = useState(false);
  const [createParentMapId, setCreateParentMapId] = useState<string | null>(null);
  const [createParentPinId, setCreateParentPinId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newPreset, setNewPreset] = useState<MapPreset>('world');
  const [newIsWorldMap, setNewIsWorldMap] = useState(true);
  const [newPalette, setNewPalette] = useState<MapPalette>('noturno');
  const [newScaleUnit, setNewScaleUnit] = useState('Km');
  const [newScaleFactor, setNewScaleFactor] = useState('100');
  const [newImageUrl, setNewImageUrl] = useState<string | undefined>(undefined);
  const [newDrawing, setNewDrawing] = useState<MapDrawing>(EMPTY_DRAWING);
  const [createError, setCreateError] = useState('');

  const addingPinMode = activeTool === 'pin';
  const setAddingPinMode = (val: boolean | ((prev: boolean) => boolean)) => {
    setActiveTool((prev) => {
      const nextBool = typeof val === 'function' ? val(prev === 'pin') : val;
      return nextBool ? 'pin' : 'explore';
    });
  };

  const fileRef = useRef<HTMLInputElement>(null);

  const entitiesById = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
  const activeMap = useMemo(
    () => maps.find((m) => m.id === activeMapId) || maps[0] || null,
    [maps, activeMapId]
  );

  const isWorldCapable = Boolean(
    activeMap && (activeMap.isWorldMap || activeMap.preset === 'world')
  );
  const is3DActive = Boolean(activeMap && viewMode === '3d');
  const isSystemActive = viewMode === 'system';

  const commitDrawing = (next: MapDrawing) => {
    if (!activeMap) return;
    const prevDrawing = activeMap.drawing || EMPTY_DRAWING;
    setUndoStack((s) => [...s.slice(-24), prevDrawing]);
    setRedoStack([]);
    onUpdateMap(activeMap.id, (m) => ({ ...m, drawing: next }));
  };

  const handleUndo = () => {
    if (!activeMap || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    const current = activeMap.drawing || EMPTY_DRAWING;
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-24), current]);
    onUpdateMap(activeMap.id, (m) => ({ ...m, drawing: previous }));
  };

  const handleRedo = () => {
    if (!activeMap || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const current = activeMap.drawing || EMPTY_DRAWING;
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-24), current]);
    onUpdateMap(activeMap.id, (m) => ({ ...m, drawing: next }));
  };

  const svgCoordsFromClient = (el: HTMLElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.round(((clientX - rect.left) / rect.width) * 12000) / 10;
    const y = Math.round(((clientY - rect.top) / rect.height) * 7600) / 10;
    return {
      x: Math.max(0, Math.min(1200, x)),
      y: Math.max(0, Math.min(760, y)),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'terrain' || !activeMap || is3DActive) return;
    const pt = svgCoordsFromClient(e.currentTarget, e.clientX, e.clientY);
    if (!pt) return;
    const def = TERRAIN_TOOLS.find((t) => t.kind === selectedTerrain);
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingPointerRef.current = true;
    setLiveShape({ kind: selectedTerrain, points: [pt], closed: def?.closed ?? false });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawingPointerRef.current || activeTool !== 'terrain') return;
    const pt = svgCoordsFromClient(e.currentTarget, e.clientX, e.clientY);
    if (!pt) return;
    setLiveShape((prev) => {
      if (!prev) return null;
      const last = prev.points[prev.points.length - 1];
      if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 10) return prev;
      return { ...prev, points: [...prev.points, pt] };
    });
  };

  const handleCanvasPointerUp = () => {
    if (!drawingPointerRef.current) return;
    drawingPointerRef.current = false;
    if (liveShape && liveShape.points.length >= 2 && activeMap) {
      const shape: MapShape = {
        id: generateId('shp'),
        kind: liveShape.kind,
        points: liveShape.points,
        closed: liveShape.closed,
        strokeWidth: brushWidth,
      };
      const cur = activeMap.drawing || EMPTY_DRAWING;
      commitDrawing({ ...cur, shapes: [...cur.shapes, shape] });
    }
    setLiveShape(null);
  };

  const selectMap = (map: WorldMap | undefined) => {
    if (!map) return;
    setActiveMapId(map.id);
    setSelectedPinId(null);
    setActiveTool('explore');
    setUndoStack([]);
    setRedoStack([]);
    setMobileInspectorOpen(false);
    setViewMode(map.isWorldMap || map.preset === 'world' ? '3d' : '2d');
  };

  // Build hierarchical sub-map breadcrumbs
  const breadcrumbs = useMemo(() => {
    const chain: WorldMap[] = [];
    let cur: WorldMap | undefined = activeMap || undefined;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      chain.unshift(cur);
      cur = cur.parentMapId ? maps.find((m) => m.id === cur!.parentMapId) : undefined;
    }
    return chain;
  }, [activeMap, maps]);

  const selectedPin = useMemo(
    () => activeMap?.pins.find((p) => p.id === selectedPinId) || null,
    [activeMap, selectedPinId]
  );

  const openCreateWizard = (opts?: {
    parentMapId?: string | null;
    parentPinId?: string | null;
    initialName?: string;
  }) => {
    setCreateParentMapId(opts?.parentMapId ?? null);
    setCreateParentPinId(opts?.parentPinId ?? null);
    setNewName(opts?.initialName ?? '');
    setNewSubtitle('');
    const defaultPreset: MapPreset = opts?.parentMapId ? 'continent' : 'world';
    setNewPreset(defaultPreset);
    setNewIsWorldMap(defaultPreset === 'world');
    setNewPalette(darkMode ? 'noturno' : 'nautico');
    setNewScaleUnit('Km');
    setNewScaleFactor(defaultPreset === 'world' ? '500' : '100');
    setNewImageUrl(undefined);
    setNewDrawing(EMPTY_DRAWING);
    setCreateError('');
    setCreateOpen(true);
  };

  const handleUploadWizardImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewImageUrl(reader.result);
        if (!newName.trim()) {
          setNewName(file.name.replace(/\.[^.]+$/, ''));
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUploadMapImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const imageUrl = reader.result;
      if (activeMap) {
        onUpdateMap(activeMap.id, (m) => ({
          ...m,
          preset: m.isWorldMap ? 'world' : 'custom',
          imageUrl,
        }));
      } else {
        openCreateWizard({ initialName: file.name.replace(/\.[^.]+$/, '') });
        setNewImageUrl(imageUrl);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCreateMapSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setCreateError('Informe o nome do mapa.');
      return;
    }
    const effectiveIsWorld = newIsWorldMap || newPreset === 'world';
    const effectivePreset: MapPreset = newImageUrl
      ? effectiveIsWorld
        ? 'world'
        : 'custom'
      : newPreset;

    const created: WorldMap = {
      id: generateId('map'),
      universeId,
      parentMapId: createParentMapId,
      name: newName.trim(),
      subtitle:
        newSubtitle.trim() ||
        (effectiveIsWorld
          ? 'Globo 3D do Universo'
          : createParentMapId
          ? 'Sub-mapa detalhado'
          : 'Atlas do Universo'),
      preset: effectivePreset,
      isWorldMap: effectiveIsWorld,
      imageUrl: newImageUrl,
      drawing: { ...newDrawing, palette: newPalette },
      scaleUnit: newScaleUnit.trim() || 'Km',
      scaleFactor: Math.max(1, Number(newScaleFactor) || 100),
      pins: [],
      routes: [],
      createdAt: new Date().toISOString(),
    };

    onCreateMap(created);

    if (createParentMapId && createParentPinId) {
      onUpdateMap(createParentMapId, (m) => ({
        ...m,
        pins: m.pins.map((p) =>
          p.id === createParentPinId ? { ...p, childMapId: created.id } : p
        ),
      }));
    }

    setActiveMapId(created.id);
    setSelectedPinId(null);
    setAddingPinMode(false);
    setViewMode(effectiveIsWorld ? '3d' : '2d');
    setCreateOpen(false);
  };

  const handleStageClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!activeMap || is3DActive || isSystemActive) return;
    if (activeTool === 'stamp') {
      const pt = svgCoordsFromClient(e.currentTarget, e.clientX, e.clientY);
      if (!pt) return;
      const newStamp: MapStamp = {
        id: generateId('stp'),
        kind: selectedStamp,
        x: pt.x,
        y: pt.y,
        size: stampSize,
      };
      const cur = activeMap.drawing || EMPTY_DRAWING;
      commitDrawing({ ...cur, stamps: [...cur.stamps, newStamp] });
      return;
    }
    if (activeTool === 'label') {
      const pt = svgCoordsFromClient(e.currentTarget, e.clientX, e.clientY);
      if (!pt) return;
      const text = labelDraftText.trim() || 'Região';
      const newLabel: MapTextLabel = {
        id: generateId('lbl'),
        text,
        x: pt.x,
        y: pt.y,
        size: labelDraftSize,
      };
      const cur = activeMap.drawing || EMPTY_DRAWING;
      commitDrawing({ ...cur, labels: [...cur.labels, newLabel] });
      return;
    }
    if (!addingPinMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    const pin: MapPin = {
      id: generateId('pin'),
      label: `Local ${activeMap.pins.length + 1}`,
      x: Math.max(1, Math.min(99, x)),
      y: Math.max(1, Math.min(99, y)),
      category: 'cidade',
      region: '',
      description: '',
    };
    onUpdateMap(activeMap.id, (m) => ({ ...m, pins: [...m.pins, pin] }));
    setSelectedPinId(pin.id);
    setAddingPinMode(false);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setMobileInspectorOpen(true);
    }
  };

  const patchPin = (pinId: string, patch: Partial<MapPin>) => {
    if (!activeMap) return;
    onUpdateMap(activeMap.id, (m) => ({
      ...m,
      pins: m.pins.map((p) => (p.id === pinId ? { ...p, ...patch } : p)),
    }));
  };

  const deletePin = (pinId: string) => {
    if (!activeMap) return;
    onUpdateMap(activeMap.id, (m) => ({
      ...m,
      pins: m.pins.filter((p) => p.id !== pinId),
    }));
    setSelectedPinId(null);
    setMobileInspectorOpen(false);
  };

  const linkedEntity = selectedPin
    ? entitiesById.get(
        selectedPin.entityId || selectedPin.linkedBibleEntryId || selectedPin.linkedNoteId || ''
      ) || null
    : null;

  const globePins: GlobePinItem[] = useMemo(() => {
    if (!activeMap) return [];
    return activeMap.pins.map((pin) => {
      const entId = pin.entityId || pin.linkedBibleEntryId || pin.linkedNoteId;
      const liveEnt = entId ? entitiesById.get(entId) : undefined;
      const cat = liveEnt ? getCategoryMeta(liveEnt.type, customCategories) : null;
      return {
        pin,
        displayLabel: liveEnt ? liveEnt.name : pin.label,
        color: pin.color || cat?.accent || '#3B82F6',
        isChildMap: Boolean(pin.childMapId),
      };
    });
  }, [activeMap, entitiesById, customCategories]);

  const pinInspectorBody =
    selectedPin && activeMap ? (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-xs font-semibold text-[var(--text-primary)] block truncate">
              Pin ({selectedPin.x}%, {selectedPin.y}%)
            </span>
            {is3DActive && (
              <span className="text-[10px] text-[var(--accent-primary)]">
                Inspeção em modo 3D (somente leitura)
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {!is3DActive && (
              <IconButton
                label="Remover pin"
                size="xs"
                variant="danger"
                onClick={() => deletePin(selectedPin.id)}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </IconButton>
            )}
            <IconButton
              label="Fechar inspetor"
              size="xs"
              variant="ghost"
              onClick={() => {
                setSelectedPinId(null);
                setMobileInspectorOpen(false);
              }}
            >
              <X className="w-3.5 h-3.5" />
            </IconButton>
          </div>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-[11px] text-[var(--text-secondary)]">Rótulo</span>
          <Input
            uiSize="sm"
            disabled={is3DActive}
            value={linkedEntity ? linkedEntity.name : selectedPin.label}
            onChange={(e) => patchPin(selectedPin.id, { label: e.target.value })}
          />
        </label>

        <label className="block space-y-1 text-xs">
          <span className="text-[11px] text-[var(--text-secondary)]">Categoria</span>
          <Select
            uiSize="sm"
            disabled={is3DActive}
            value={selectedPin.category}
            onChange={(e) =>
              patchPin(selectedPin.id, { category: e.target.value as MapPinCategory })
            }
          >
            {(Object.keys(PIN_CATEGORY_LABELS) as MapPinCategory[]).map((catKey) => (
              <option key={catKey} value={catKey}>
                {PIN_CATEGORY_LABELS[catKey]}
              </option>
            ))}
          </Select>
        </label>

        {!is3DActive && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[11px] text-[var(--text-secondary)]">Cor do marcador</span>
              <button
                type="button"
                onClick={() => setPinColorPickerOpen((v) => !v)}
                aria-label="Escolher cor do marcador"
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[10px] cursor-pointer"
              >
                <span
                  className="w-3 h-3 rounded-full border border-white/40"
                  style={{ backgroundColor: selectedPin.color || '#3B82F6' }}
                />
                <span>{pinColorPickerOpen ? 'Fechar' : 'Alterar'}</span>
              </button>
            </div>
            {pinColorPickerOpen && (
              <div className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                <ChromaticTrianglePicker
                  color={selectedPin.color || '#3B82F6'}
                  onChange={(hex) => patchPin(selectedPin.id, { color: hex })}
                  size={170}
                  compact
                  hideNativePicker
                />
              </div>
            )}
          </div>
        )}

        <label className="block space-y-1 text-xs">
          <span className="text-[11px] text-[var(--text-secondary)]">
            Vincular a Entidade (Ficha Viva)
          </span>
          <Select
            uiSize="sm"
            disabled={is3DActive}
            value={
              selectedPin.entityId ||
              selectedPin.linkedBibleEntryId ||
              selectedPin.linkedNoteId ||
              ''
            }
            onChange={(e) => {
              const id = e.target.value || undefined;
              const ent = id ? entitiesById.get(id) : undefined;
              patchPin(selectedPin.id, {
                entityId: id,
                label: ent ? ent.name : selectedPin.label,
              });
            }}
          >
            <option value="">Sem vínculo de ficha</option>
            {entities.map((ent) => (
              <option key={ent.id} value={ent.id}>
                {ent.name}
              </option>
            ))}
          </Select>
        </label>

        {linkedEntity && (
          <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]/50 space-y-1.5">
            <div className="flex items-center gap-2">
              {linkedEntity.portrait && (
                <img
                  src={linkedEntity.portrait}
                  alt={linkedEntity.name}
                  className="w-8 h-8 rounded object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold truncate">{linkedEntity.name}</div>
                {linkedEntity.status && (
                  <UiBadge className="h-[18px] text-[10px]">{linkedEntity.status}</UiBadge>
                )}
              </div>
            </div>
            {linkedEntity.summary && (
              <p className="text-[11px] text-[var(--text-secondary)] line-clamp-3">
                {linkedEntity.summary}
              </p>
            )}
            <Button
              size="xs"
              variant="accent-soft"
              className="w-full"
              onClick={() => {
                setMobileInspectorOpen(false);
                onOpenEntity(linkedEntity.id);
              }}
            >
              <span>Abrir Ficha Completa</span>
              <ArrowUpRight className="w-3 h-3" />
            </Button>
          </div>
        )}

        <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
          <span className="text-[11px] text-[var(--text-secondary)] block">Sub-mapa Aninhado</span>
          {!is3DActive && (
            <Select
              uiSize="sm"
              value={selectedPin.childMapId || ''}
              onChange={(e) =>
                patchPin(selectedPin.id, { childMapId: e.target.value || undefined })
              }
            >
              <option value="">Nenhum sub-mapa</option>
              {maps
                .filter((m) => m.id !== activeMap.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </Select>
          )}
          <div className="flex gap-1.5">
            {selectedPin.childMapId ? (
              <Button
                size="xs"
                variant="primary"
                className="w-full"
                onClick={() => selectMap(maps.find((m) => m.id === selectedPin.childMapId))}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Entrar no Sub-mapa</span>
              </Button>
            ) : !is3DActive ? (
              <Button
                size="xs"
                variant="secondary"
                className="w-full"
                onClick={() =>
                  openCreateWizard({
                    parentMapId: activeMap.id,
                    parentPinId: selectedPin.id,
                    initialName: selectedPin.label,
                  })
                }
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Criar Sub-mapa deste Pin</span>
              </Button>
            ) : (
              <Button
                size="xs"
                variant="secondary"
                className="w-full"
                onClick={() => setViewMode('2d')}
              >
                <span>Voltar ao 2D para editar</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    ) : null;

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Compact Top Bar */}
      <div className="shrink-0 min-h-[48px] px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {breadcrumbs.map((bm, i) => (
            <span key={bm.id} className="inline-flex items-center gap-1 text-xs">
              {i > 0 && <ChevronRight className="w-3 h-3 text-[var(--text-secondary)]" />}
              <button
                type="button"
                onClick={() => selectMap(bm)}
                className={`font-semibold cursor-pointer truncate max-w-[120px] sm:max-w-none ${
                  bm.id === activeMap?.id
                    ? 'text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {bm.name}
              </button>
            </span>
          ))}
          {maps.length > 0 && (
            <Select
              uiSize="xs"
              aria-label="Selecionar mapa"
              value={activeMap?.id || ''}
              onChange={(e) => selectMap(maps.find((m) => m.id === e.target.value))}
              wrapperClassName="w-36 sm:w-44 ml-1"
            >
              {maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.isWorldMap || m.preset === 'world' ? `🌐 ${m.name}` : m.name}
                </option>
              ))}
            </Select>
          )}
          {activeMap && (
            <span className="hidden xl:inline-flex items-center text-[11px] text-[var(--text-secondary)] tabular-nums ml-1">
              {activeMap.pins.length} {activeMap.pins.length === 1 ? 'pin' : 'pins'} ·{' '}
              {activeMap.scaleFactor} {activeMap.scaleUnit}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 2D / 3D / Sistema Mode Toggle */}
          <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]">
            {activeMap && (
              <>
                <AccessibleTooltip content="Modo 2D (editar mapa, terrenos, carimbos e pins)">
                  <button
                    type="button"
                    aria-label="Modo 2D"
                    onClick={() => setViewMode('2d')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      viewMode === '2d'
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <MapIcon className="w-3 h-3" />
                    <span>2D</span>
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip
                  content={
                    isWorldCapable
                      ? 'Visualizar Mapa-Múndi em Globo 3D'
                      : 'Pré-visualizar mapa em Globo 3D'
                  }
                >
                  <button
                    type="button"
                    aria-label="Modo Globo 3D"
                    onClick={() => {
                      setActiveTool('explore');
                      setViewMode('3d');
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      viewMode === '3d'
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Globe className="w-3 h-3" />
                    <span>3D</span>
                  </button>
                </AccessibleTooltip>
              </>
            )}
            <AccessibleTooltip content="Sistema Interplanetário 3D (planetas e luas orbitando)">
              <button
                type="button"
                aria-label="Modo Sistema Interplanetário 3D"
                onClick={() => {
                  setActiveTool('explore');
                  setViewMode('system');
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  viewMode === 'system'
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Orbit className="w-3 h-3" />
                <span className="hidden sm:inline">Sistema</span>
              </button>
            </AccessibleTooltip>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleUploadMapImage}
          />

          {activeMap && !activeMap.imageUrl && (
            <IconButton
              label={showGrid ? 'Ocultar grade cartográfica' : 'Mostrar grade cartográfica'}
              size="xs"
              variant={showGrid ? 'secondary' : 'ghost'}
              onClick={() => setShowGrid((g) => !g)}
            >
              <Grid className="w-3.5 h-3.5" />
            </IconButton>
          )}

          {activeMap && !is3DActive && (
            <>
              <IconButton
                label="Enviar ou trocar imagem do mapa"
                size="xs"
                variant="secondary"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="w-3.5 h-3.5" />
              </IconButton>
              <Button
                size="xs"
                variant={addingPinMode ? 'primary' : 'secondary'}
                onClick={() => setAddingPinMode((v) => !v)}
              >
                <MapPinIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {addingPinMode ? 'Clique no mapa...' : 'Novo Pin'}
                </span>
              </Button>
            </>
          )}

          <Button size="xs" variant="primary" onClick={() => openCreateWizard()}>
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Novo Mapa</span>
          </Button>

          {activeMap && maps.length > 1 && (
            <IconButton
              label="Excluir mapa atual"
              size="xs"
              variant="danger"
              onClick={() => {
                const next = maps.find((m) => m.id !== activeMap.id);
                onDeleteMap(activeMap.id);
                selectMap(next);
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </IconButton>
          )}
        </div>
      </div>

      {/* Main Stage (2D, 3D Globe, or 3D Solar System) + Pin Inspector */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        <div className="flex-1 min-h-[280px] relative bg-[var(--bg-app)] overflow-hidden">
          {isSystemActive ? (
            <MapSolarSystem3D
              universeId={universeId}
              maps={maps}
              darkMode={darkMode}
              onOpenMap={(mapId) => {
                const found = maps.find((m) => m.id === mapId);
                if (found) {
                  setActiveMapId(found.id);
                  setViewMode('2d');
                }
              }}
            />
          ) : !activeMap ? (
            <div className="h-full flex items-center justify-center p-4">
              <WbEmptyState
                icon={<Globe className="w-7 h-7" />}
                title="Atlas do Universo"
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button variant="primary" size="sm" onClick={() => openCreateWizard()}>
                      <Plus className="w-4 h-4" />
                      <span>Criar Mapa</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => fileRef.current?.click()}
                    >
                      <Upload className="w-4 h-4" />
                      <span>Enviar Imagem</span>
                    </Button>
                  </div>
                }
              />
            </div>
          ) : is3DActive ? (
            <MapGlobe3D
              map={activeMap}
              pins={globePins}
              selectedPinId={selectedPinId}
              darkMode={darkMode}
              showGrid={showGrid}
              showLabels
              showRoutes
              onSelectPin={(pinId) => {
                setSelectedPinId(pinId);
                if (typeof window !== 'undefined' && window.innerWidth < 768) {
                  setMobileInspectorOpen(true);
                }
              }}
              onSwitchTo2D={() => setViewMode('2d')}
            />
          ) : (
            <TransformWrapper
              minScale={0.5}
              maxScale={6}
              initialScale={1}
              wheel={{ step: 0.04, smoothStep: 0.0005 }}
              panning={{ disabled: activeTool === 'terrain' }}
            >
              {({ zoomIn, zoomOut, resetTransform }) => (
                <>
                  {/* Left-Top Zoom Controls */}
                  <div className="absolute top-3 left-3 z-20 flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur p-1 shadow-lg">
                    <IconButton label="Aproximar" size="xs" onClick={() => zoomIn()}>
                      <ZoomIn className="w-3.5 h-3.5" />
                    </IconButton>
                    <IconButton label="Afastar" size="xs" onClick={() => zoomOut()}>
                      <ZoomOut className="w-3.5 h-3.5" />
                    </IconButton>
                    <Button size="xs" variant="ghost" onClick={() => resetTransform()}>
                      100%
                    </Button>
                  </div>

                  {/* Floating 2D Map Drawing Toolbar */}
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-1.5rem)] flex flex-col items-center gap-1.5">
                    {/* Sub-options panel for active drawing tool */}
                    {(activeTool === 'terrain' || activeTool === 'stamp' || activeTool === 'label') && (
                      <div className="flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-xl max-w-[92vw]">
                        {activeTool === 'terrain' && (
                          <>
                            {TERRAIN_TOOLS.map((tt) => (
                              <button
                                key={tt.kind}
                                type="button"
                                onClick={() => setSelectedTerrain(tt.kind)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium border cursor-pointer transition-colors ${
                                  selectedTerrain === tt.kind
                                    ? 'border-[var(--accent-primary)] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/20"
                                  style={{ backgroundColor: tt.swatch }}
                                />
                                <span>{tt.label}</span>
                              </button>
                            ))}
                            <label className="inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary)] pl-1">
                              <span>Esp.</span>
                              <input
                                type="range"
                                min={1}
                                max={10}
                                value={brushWidth}
                                onChange={(e) => setBrushWidth(Number(e.target.value))}
                                className="w-14 accent-[var(--accent-primary)]"
                              />
                            </label>
                          </>
                        )}
                        {activeTool === 'stamp' && (
                          <>
                            {STAMP_TOOLS.map((st) => (
                              <button
                                key={st.kind}
                                type="button"
                                onClick={() => setSelectedStamp(st.kind)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-medium border cursor-pointer transition-colors ${
                                  selectedStamp === st.kind
                                    ? 'border-[var(--accent-primary)] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                            <div className="inline-flex items-center gap-0.5 pl-1 border-l border-[var(--border-subtle)]">
                              {(['sm', 'md', 'lg'] as const).map((sz) => (
                                <button
                                  key={sz}
                                  type="button"
                                  aria-label={`Tamanho ${sz === 'sm' ? 'pequeno' : sz === 'md' ? 'médio' : 'grande'}`}
                                  onClick={() => setStampSize(sz)}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase cursor-pointer ${
                                    stampSize === sz
                                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {sz}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                        {activeTool === 'label' && (
                          <>
                            <input
                              type="text"
                              value={labelDraftText}
                              onChange={(e) => setLabelDraftText(e.target.value)}
                              placeholder="Texto do rótulo..."
                              aria-label="Texto do rótulo no mapa"
                              className="wb-input-tonal px-2 py-1 rounded-lg text-[11px] w-36"
                            />
                            <div className="inline-flex items-center gap-0.5">
                              {(['sm', 'md', 'lg'] as const).map((sz) => (
                                <button
                                  key={sz}
                                  type="button"
                                  onClick={() => setLabelDraftSize(sz)}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase cursor-pointer ${
                                    labelDraftSize === sz
                                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {sz}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Primary Tool Strip */}
                    <div className="flex items-center gap-0.5 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-xl">
                      {(
                        [
                          { id: 'explore', label: 'Explorar', Icon: MapIcon },
                          { id: 'pin', label: 'Pino', Icon: MapPinIcon },
                          { id: 'terrain', label: 'Terreno / Rio / Rota', Icon: Paintbrush },
                          { id: 'stamp', label: 'Carimbos (Stamps)', Icon: Stamp },
                          { id: 'label', label: 'Rótulo de texto', Icon: Type },
                          { id: 'erase', label: 'Borracha', Icon: Eraser },
                        ] as const
                      ).map(({ id, label, Icon }) => (
                        <AccessibleTooltip key={id} content={label}>
                          <button
                            type="button"
                            aria-label={label}
                            onClick={() => setActiveTool(id)}
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              activeTool === id
                                ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                      ))}

                      <div className="w-px h-5 bg-[var(--border-subtle)] mx-0.5" />

                      <AccessibleTooltip content="Desfazer traço">
                        <button
                          type="button"
                          aria-label="Desfazer"
                          disabled={undoStack.length === 0}
                          onClick={handleUndo}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                      <AccessibleTooltip content="Refazer traço">
                        <button
                          type="button"
                          aria-label="Refazer"
                          disabled={redoStack.length === 0}
                          onClick={handleRedo}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                        >
                          <Redo2 className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>

                      <div className="w-px h-5 bg-[var(--border-subtle)] mx-0.5" />

                      {/* Quick Palette Cycle */}
                      <AccessibleTooltip content="Trocar paleta do mapa">
                        <button
                          type="button"
                          aria-label="Trocar paleta do mapa"
                          onClick={() => {
                            const order: MapPalette[] = ['nautico', 'pergaminho', 'botanico', 'noturno'];
                            const curPal = activeMap.drawing?.palette || 'nautico';
                            const nextPal = order[(order.indexOf(curPal) + 1) % order.length];
                            onUpdateMap(activeMap.id, (m) => ({
                              ...m,
                              drawing: { ...(m.drawing || EMPTY_DRAWING), palette: nextPal },
                            }));
                          }}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                        >
                          <Palette className="w-3.5 h-3.5" />
                        </button>
                      </AccessibleTooltip>
                    </div>
                  </div>

                  {addingPinMode && (
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-medium shadow-lg pointer-events-none">
                      Clique em qualquer ponto do mapa para posicionar o pin
                    </div>
                  )}

                  <TransformComponent
                    wrapperClass="!w-full !h-full"
                    contentClass="!w-full !h-full flex items-center justify-center p-2 sm:p-4"
                  >
                    <div
                      onClick={handleStageClick}
                      onPointerDown={handleCanvasPointerDown}
                      onPointerMove={handleCanvasPointerMove}
                      onPointerUp={handleCanvasPointerUp}
                      onPointerCancel={handleCanvasPointerUp}
                      className={`relative inline-block max-w-full ${
                        activeTool === 'pin' || activeTool === 'stamp' || activeTool === 'label' || activeTool === 'terrain'
                          ? 'cursor-crosshair touch-none'
                          : activeTool === 'erase'
                          ? 'cursor-cell'
                          : 'cursor-grab'
                      }`}
                    >
                      {activeMap.imageUrl ? (
                        <img
                          src={activeMap.imageUrl}
                          alt={activeMap.name}
                          draggable={false}
                          className="max-h-[74vh] w-auto select-none block rounded-lg shadow-2xl"
                        />
                      ) : (
                        <div className="w-[min(92vw,960px)] aspect-[1200/760] rounded-lg overflow-hidden shadow-2xl border border-[var(--border-subtle)]">
                          <MapArtworkSvg
                            svgId={`interactive-map-svg-${activeMap.id}`}
                            preset={activeMap.preset}
                            showGrid={showGrid}
                            darkMode={darkMode}
                            scaleUnit={activeMap.scaleUnit}
                            scaleFactor={activeMap.scaleFactor}
                            drawing={activeMap.drawing}
                            liveShape={liveShape}
                            eraserActive={activeTool === 'erase'}
                            onEraseShape={(id) => {
                              const cur = activeMap.drawing || EMPTY_DRAWING;
                              commitDrawing({ ...cur, shapes: cur.shapes.filter((s) => s.id !== id) });
                            }}
                            onEraseStamp={(id) => {
                              const cur = activeMap.drawing || EMPTY_DRAWING;
                              commitDrawing({ ...cur, stamps: cur.stamps.filter((s) => s.id !== id) });
                            }}
                            onEraseLabel={(id) => {
                              const cur = activeMap.drawing || EMPTY_DRAWING;
                              commitDrawing({ ...cur, labels: cur.labels.filter((l) => l.id !== id) });
                            }}
                          />
                        </div>
                      )}

                      {/* Percentage-positioned pins synced to WorldEntity or Sub-map */}
                      {activeMap.pins.map((pin) => {
                        const entId = pin.entityId || pin.linkedBibleEntryId || pin.linkedNoteId;
                        const liveEnt = entId ? entitiesById.get(entId) : undefined;
                        const displayLabel = liveEnt ? liveEnt.name : pin.label;
                        const cat = liveEnt ? getCategoryMeta(liveEnt.type, customCategories) : null;
                        const isSelected = selectedPinId === pin.id;
                        return (
                          <button
                            key={pin.id}
                            type="button"
                            aria-label={`Pino ${displayLabel}`}
                            style={{
                              left: `${pin.x}%`,
                              top: `${pin.y}%`,
                              transform: 'translate(-50%, -100%)',
                            }}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setSelectedPinId(pin.id);
                              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                                setMobileInspectorOpen(true);
                              }
                            }}
                            onDoubleClick={(ev) => {
                              ev.stopPropagation();
                              if (pin.childMapId) {
                                selectMap(maps.find((m) => m.id === pin.childMapId));
                              } else if (liveEnt) {
                                onOpenEntity(liveEnt.id);
                              }
                            }}
                            className="absolute z-10 group flex flex-col items-center cursor-pointer"
                          >
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shadow-lg whitespace-nowrap border transition-transform ${
                                isSelected
                                  ? 'scale-110 bg-[var(--accent-primary)] text-[var(--accent-contrast)] border-white/60'
                                  : 'bg-[var(--bg-surface)]/95 text-[var(--text-primary)] border-[var(--border-subtle)]'
                              }`}
                              style={!isSelected && cat ? { borderColor: cat.accent } : undefined}
                            >
                              {displayLabel}
                              {pin.childMapId ? ' ↳' : ''}
                            </span>
                            <span
                              className="w-2.5 h-2.5 rounded-full border-2 border-white shadow mt-0.5"
                              style={{
                                backgroundColor:
                                  pin.color || cat?.accent || 'var(--accent-primary)',
                              }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </TransformComponent>
                </>
              )}
            </TransformWrapper>
          )}
        </div>

        {/* Desktop Right Inspector */}
        {selectedPin && activeMap && (
          <aside className="hidden md:block w-[300px] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 overflow-y-auto odira-scroll">
            {pinInspectorBody}
          </aside>
        )}
      </div>

      {/* Mobile Inspector Bottom Sheet (< 768px) */}
      {selectedPin && activeMap && (
        <div className="md:hidden">
          <WbBottomSheet
            open={mobileInspectorOpen}
            onClose={() => setMobileInspectorOpen(false)}
            title={linkedEntity ? linkedEntity.name : selectedPin.label}
            subtitle={PIN_CATEGORY_LABELS[selectedPin.category]}
          >
            <div className="p-3.5">{pinInspectorBody}</div>
          </WbBottomSheet>
        </div>
      )}

      {/* Complete Map Creation Modal / Wizard */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form
            onSubmit={handleCreateMapSubmit}
            role="dialog"
            aria-modal="true"
            aria-label="Criar novo mapa"
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-[var(--shadow-elevated)] p-5 sm:p-6 space-y-4 text-[var(--text-primary)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-[var(--accent-primary)]" />
                <h2 className="font-editorial text-lg sm:text-xl font-semibold tracking-tight">
                  {createParentMapId ? 'Novo sub-mapa no atlas' : 'Novo mapa no atlas'}
                </h2>
              </div>
              <IconButton
                label="Fechar modal"
                size="xs"
                variant="ghost"
                onClick={() => setCreateOpen(false)}
              >
                <X className="w-4 h-4" />
              </IconButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="imc-map-name"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Nome do mapa *
                </label>
                <Input
                  id="imc-map-name"
                  uiSize="sm"
                  autoFocus
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setCreateError('');
                  }}
                  placeholder="Ex.: Mundo de Aethelgard"
                />
                {createError && (
                  <p className="text-[11px] text-rose-500 dark:text-rose-400">{createError}</p>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="imc-map-sub"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Subtítulo
                </label>
                <Input
                  id="imc-map-sub"
                  uiSize="sm"
                  value={newSubtitle}
                  onChange={(e) => setNewSubtitle(e.target.value)}
                  placeholder="Ex.: Era das Marés"
                />
              </div>
            </div>

            {/* Preset Selection */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Base cartográfica
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PRESET_OPTIONS.map((opt) => {
                  const active = newPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setNewPreset(opt.id);
                        setNewIsWorldMap(opt.id === 'world');
                        if (opt.id === 'world' && newScaleFactor === '100') {
                          setNewScaleFactor('500');
                        }
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 ring-1 ring-[var(--accent-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-app)]/60 hover:border-[var(--accent-primary)]/50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        {opt.id === 'world' ? (
                          <Globe className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                        ) : (
                          <Box className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </div>
                      <p className="text-[10px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional 3D Globe Toggle (works with custom images too!) */}
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/50 cursor-pointer">
              <input
                type="checkbox"
                checked={newIsWorldMap}
                onChange={(e) => {
                  setNewIsWorldMap(e.target.checked);
                  if (e.target.checked && newPreset !== 'world' && !newImageUrl) {
                    setNewPreset('world');
                  }
                }}
                className="mt-0.5 accent-[var(--accent-primary)]"
              />
              <div className="text-xs">
                <div className="font-semibold text-[var(--text-primary)]">
                  Mapa-Múndi em Globo 3D
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  Projeta o mapa (procedural ou imagem equiretangular) numa esfera 3D rotacionável.
                </div>
              </div>
            </label>

            {/* Palette + Scale */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="imc-map-pal"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Paleta inicial
                </label>
                <div className="flex items-center gap-1.5">
                  {PALETTE_OPTIONS.map((pal) => (
                    <AccessibleTooltip key={pal.id} content={pal.label}>
                      <button
                        type="button"
                        aria-label={`Paleta ${pal.label}`}
                        onClick={() => setNewPalette(pal.id)}
                        className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                          newPalette === pal.id
                            ? 'scale-110 border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/40'
                            : 'border-[var(--border-subtle)]'
                        }`}
                        style={{ backgroundColor: pal.dot }}
                      />
                    </AccessibleTooltip>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="imc-map-scale"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Fator de escala
                </label>
                <Input
                  id="imc-map-scale"
                  uiSize="sm"
                  type="number"
                  min={1}
                  value={newScaleFactor}
                  onChange={(e) => setNewScaleFactor(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="imc-map-unit"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Unidade
                </label>
                <Select
                  id="imc-map-unit"
                  uiSize="sm"
                  value={newScaleUnit}
                  onChange={(e) => setNewScaleUnit(e.target.value)}
                >
                  {UNIT_PRESETS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {/* Optional Custom Image Upload */}
            <div className="space-y-1">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Imagem própria (opcional — substitui o mapa procedural)
              </span>
              <div className="flex items-center gap-2">
                <label className="flex-1 flex items-center justify-center gap-2 px-3 py-2 text-xs rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{newImageUrl ? 'Imagem carregada ✓' : 'Enviar imagem do computador'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadWizardImage}
                    className="hidden"
                  />
                </label>
                {newImageUrl && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setNewImageUrl(undefined)}
                  >
                    Remover
                  </Button>
                )}
              </div>
            </div>

            {/* Editable Pre-Creation Mini-Preview (click to place initial stamps before creating) */}
            {!newImageUrl && (
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Pré-edição rápida (clique no mapa para adicionar carimbos antes de criar)
                  </span>
                  <div className="flex items-center gap-1">
                    <select
                      aria-label="Carimbo inicial"
                      value={selectedStamp}
                      onChange={(e) => setSelectedStamp(e.target.value as MapStampKind)}
                      className="wb-input-tonal px-2 py-0.5 rounded-lg text-[10px] bg-[var(--bg-surface)]"
                    >
                      {STAMP_TOOLS.map((st) => (
                        <option key={st.kind} value={st.kind}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                    <div className="inline-flex items-center gap-0.5">
                      {(['sm', 'md', 'lg'] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setStampSize(sz)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase cursor-pointer ${
                            stampSize === sz
                              ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                              : 'text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                    {newDrawing.stamps.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setNewDrawing((prev) => ({
                            ...prev,
                            stamps: prev.stamps.slice(0, -1),
                          }))
                        }
                        className="px-1.5 py-0.5 rounded text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] cursor-pointer"
                      >
                        Desfazer
                      </button>
                    )}
                  </div>
                </div>
                <div
                  className="w-full aspect-[1200/760] max-h-48 rounded-xl overflow-hidden border border-[var(--border-subtle)] cursor-crosshair"
                  onClick={(e) => {
                    const pt = svgCoordsFromClient(e.currentTarget, e.clientX, e.clientY);
                    if (!pt) return;
                    setNewDrawing((prev) => ({
                      ...prev,
                      palette: newPalette,
                      stamps: [
                        ...prev.stamps,
                        { id: generateId('stp'), kind: selectedStamp, x: pt.x, y: pt.y, size: stampSize },
                      ],
                    }));
                  }}
                >
                  <MapArtworkSvg
                    preset={newPreset}
                    showGrid={false}
                    darkMode={darkMode}
                    scaleUnit={newScaleUnit}
                    scaleFactor={Number(newScaleFactor) || 100}
                    showCompass={false}
                    showScaleBar={false}
                    drawing={{ ...newDrawing, palette: newPalette }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <Button type="button" size="sm" variant="ghost" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" size="sm" variant="primary">
                <Plus className="w-3.5 h-3.5" />
                <span>Criar mapa</span>
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
