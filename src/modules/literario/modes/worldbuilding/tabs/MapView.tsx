import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type MouseEvent,
} from 'react';
import {
  Anchor,
  Aperture,
  ArrowUpRight,
  BookOpen,
  Castle,
  ChevronRight,
  Compass,
  Copy,
  Crown,
  Download,
  Eraser,
  Flame,
  Globe,
  Grid,
  Home,
  Image as ImageIcon,
  Landmark,
  Layers,
  Map as MapIcon,
  MapPin as MapPinIcon,
  Maximize,
  Mountain,
  Paintbrush,
  PanelRight,
  Plus,
  Ruler,
  Stamp,
  Swords,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AppSettings,
  GalleryMediaItem,
  MapCustomLayer,
  MapDrawing,
  MapPalette,
  MapPin,
  MapPinCategory,
  MapPreset,
  MapRoute,
  MapShape,
  MapStamp,
  MapStampKind,
  MapTerrainKind,
  MapTextLabel,
  VaultNote,
  WorldBibleEntry,
  WorldLocation,
  WorldMap,
} from '../../../../../core/types/vault';
import { PIN_CATEGORY_LABELS } from '../../../../../core/types/vault';
import { computeRouteDistance, generateId } from '../../../../../shared/utils/vaultLogic';
import {
  buildMapBreadcrumbs,
  computeTravelTimes,
  DEFAULT_MAP_LAYERS,
} from '../../../../../shared/utils/literaryLogic';
import { triggerFileDownload } from '../../../../../core/store/vaultDb';
import { MapArtworkSvg } from './MapArtworkSvg';
import { MapGlobe3D } from './MapGlobe3D';
import { useContextMenu } from '../../../../../shared/ui/ContextMenu';
import { useTouchPinchPan } from '../../../../../core/hooks/useTouchPinchPan';
import { AccessibleTooltip } from '../../../../../shared/ui';
import {
  WbBottomSheet,
  WbEmptyState,
  WbSectionCard,
  WbToolbarIconBtn,
} from '../WorldBuildingPrimitives';

interface MapViewProps {
  universeId: string;
  maps: WorldMap[];
  notes: VaultNote[];
  locations?: WorldLocation[];
  bibleEntries?: WorldBibleEntry[];
  galleryItems?: GalleryMediaItem[];
  darkMode: boolean;
  settings: AppSettings;
  onUpdateMap: (mapId: string, updater: (map: WorldMap) => WorldMap) => void;
  onCreateMap: (map: WorldMap) => void;
  onDeleteMap: (mapId: string) => void;
  onSelectNote: (noteId: string) => void;
  onCreateLinkedNote: (title: string, initialContent?: string) => string;
  onOpenLocationOrBible?: (kind: 'location' | 'bible', id: string) => void;
}

type MapTool = 'explore' | 'add_pin' | 'measure' | 'draw';
type DrawSubTool = 'terrain' | 'stamp' | 'label' | 'erase';

const PIN_COLORS: Record<MapPinCategory, string> = {
  capital: '#1D4ED8',
  cidade: '#0F766E',
  vila: '#059669',
  templo: '#D97706',
  porto: '#0369A1',
  ruina: '#6D28D9',
  fortaleza: '#334155',
  portal: '#9333EA',
  santuario: '#B45309',
  natureza: '#15803D',
  batalha: '#B91C1C',
};

const TERRAIN_TOOLS: Array<{
  kind: MapTerrainKind;
  label: string;
  closed: boolean;
  swatch: string;
}> = [
  { kind: 'terra', label: 'Ilha / Terra', closed: true, swatch: '#EAE5D6' },
  { kind: 'planalto', label: 'Planalto', closed: true, swatch: '#D6CEB8' },
  { kind: 'floresta', label: 'Floresta', closed: true, swatch: '#A6C69F' },
  { kind: 'deserto', label: 'Deserto', closed: true, swatch: '#EBD39A' },
  { kind: 'neve', label: 'Neve / Gelo', closed: true, swatch: '#F5F8FA' },
  { kind: 'agua', label: 'Lago / Mar', closed: true, swatch: '#B8CFE0' },
  { kind: 'rio', label: 'Rio', closed: false, swatch: '#5B92B8' },
  { kind: 'estrada', label: 'Estrada', closed: false, swatch: '#8D673A' },
  { kind: 'fronteira', label: 'Fronteira', closed: false, swatch: '#B91C1C' },
];

const STAMP_TOOLS: Array<{ kind: MapStampKind; label: string }> = [
  { kind: 'montanha', label: 'Montanhas' },
  { kind: 'pico', label: 'Pico nevado' },
  { kind: 'floresta', label: 'Pinheiros' },
  { kind: 'cidade', label: 'Cidade' },
  { kind: 'castelo', label: 'Castelo' },
  { kind: 'porto', label: 'Porto' },
  { kind: 'farol', label: 'Farol' },
  { kind: 'ruina', label: 'Ruína' },
  { kind: 'vulcao', label: 'Vulcão' },
  { kind: 'navio', label: 'Navio' },
  { kind: 'estrela', label: 'Marco' },
];

const PALETTE_OPTIONS: Array<{ id: MapPalette; label: string; dot: string }> = [
  { id: 'nautico', label: 'Náutico', dot: '#CBD9E6' },
  { id: 'pergaminho', label: 'Pergaminho', dot: '#E5D5B5' },
  { id: 'botanico', label: 'Botânico', dot: '#C4D9CE' },
  { id: 'noturno', label: 'Noturno', dot: '#1E293B' },
];

const EMPTY_DRAWING: MapDrawing = { shapes: [], stamps: [], labels: [] };

function PinGlyph({ category }: { category: MapPinCategory }) {
  const cls = 'w-3.5 h-3.5 text-white';
  switch (category) {
    case 'capital':
      return <Crown className={cls} />;
    case 'vila':
      return <Home className={cls} />;
    case 'templo':
      return <Flame className={cls} />;
    case 'porto':
      return <Anchor className={cls} />;
    case 'fortaleza':
      return <Castle className={cls} />;
    case 'portal':
      return <Aperture className={cls} />;
    case 'ruina':
      return <Landmark className={cls} />;
    case 'natureza':
      return <Mountain className={cls} />;
    case 'batalha':
      return <Swords className={cls} />;
    case 'santuario':
      return <Compass className={cls} />;
    default:
      return <MapPinIcon className={cls} />;
  }
}

export function MapView({
  universeId,
  maps,
  notes,
  locations = [],
  bibleEntries = [],
  galleryItems = [],
  darkMode,
  settings,
  onUpdateMap,
  onCreateMap,
  onDeleteMap,
  onSelectNote,
  onCreateLinkedNote,
  onOpenLocationOrBible,
}: MapViewProps) {
  const { openMenu } = useContextMenu();
  const [activeMapId, setActiveMapId] = useState<string>(maps[0]?.id || '');
  const [newLayerName, setNewLayerName] = useState('');
  const [newMapParentPinId, setNewMapParentPinId] = useState<string | null>(null);
  const [newMapParentMapId, setNewMapParentMapId] = useState<string | null>(null);
  const [tool, setTool] = useState<MapTool>('explore');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const touchPinchPan = useTouchPinchPan({
    onPinchZoom: useCallback((scaleDelta: number) => {
      setZoom((z) => Math.max(0.7, Math.min(2.8, +(z * scaleDelta).toFixed(2))));
    }, []),
    onPan: useCallback((dx: number, dy: number) => {
      setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
    }, []),
  });
  const [panning, setPanning] = useState<{ startX: number; startY: number; ox: number; oy: number } | null>(null);
  const [draggingPinId, setDraggingPinId] = useState<string | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(maps[0]?.pins[0]?.id || null);

  // Visual Map Creator state
  const [drawSubTool, setDrawSubTool] = useState<DrawSubTool>('terrain');
  const [terrainKind, setTerrainKind] = useState<MapTerrainKind>('terra');
  const [stampKind, setStampKind] = useState<MapStampKind>('montanha');
  const [elementSize, setElementSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [livePoints, setLivePoints] = useState<Array<{ x: number; y: number }> | null>(null);
  const [drawUndo, setDrawUndo] = useState<MapDrawing[]>([]);
  const [pendingLabel, setPendingLabel] = useState<{ x: number; y: number; text: string } | null>(null);

  // Layers
  const [showLayers, setShowLayers] = useState(false);
  const [showGrid, setShowGrid] = useState(settings.maps.defaultShowGrid);
  const [showRoutes, setShowRoutes] = useState(settings.maps.defaultShowRoutes);
  const [showLabels, setShowLabels] = useState(settings.maps.defaultShowLabels);
  const [layerPolitical, setLayerPolitical] = useState(true);
  const [layerRelief, setLayerRelief] = useState(true);
  const [layerTradeRoutes, setLayerTradeRoutes] = useState(true);
  const [hiddenCats, setHiddenCats] = useState<Set<MapPinCategory>>(new Set());
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);

  // Measure / Route drawing
  const [measurePoints, setMeasurePoints] = useState<Array<{ x: number; y: number }>>([]);
  const [measureHoverPos, setMeasureHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [routeName, setRouteName] = useState('');
  const [routeKind, setRouteKind] = useState<MapRoute['kind']>('maritima');

  // New map modal & mobile inspector
  const [viewMode, setViewMode] = useState<'2d' | '3d'>(() =>
    maps[0]?.isWorldMap || maps[0]?.preset === 'world' ? '3d' : '2d'
  );
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [newMapOpen, setNewMapOpen] = useState(false);
  const [newMapName, setNewMapName] = useState('');
  const [newMapSub, setNewMapSub] = useState('');
  const [newMapPreset, setNewMapPreset] = useState<MapPreset>('blank');
  const [newMapIsWorld, setNewMapIsWorld] = useState(false);
  const [newMapPalette, setNewMapPalette] = useState<MapPalette>('noturno');
  const defaultUnit =
    !settings.maps.defaultScaleUnit || /^l[eé]guas?$/i.test(settings.maps.defaultScaleUnit.trim())
      ? 'Km'
      : settings.maps.defaultScaleUnit;
  const [newMapUnit, setNewMapUnit] = useState(defaultUnit);
  const [newMapScale, setNewMapScale] = useState('25');
  const [newMapImage, setNewMapImage] = useState<string | undefined>(undefined);
  const [mapError, setMapError] = useState('');

  const stageRef = useRef<HTMLDivElement>(null);
  const replaceImgRef = useRef<HTMLInputElement>(null);
  const emptyUploadImgRef = useRef<HTMLInputElement>(null);

  const rawActiveMap = maps.find((m) => m.id === activeMapId) || maps[0] || null;
  const activeMap = useMemo(() => {
    if (!rawActiveMap) return null;
    const unit =
      !rawActiveMap.scaleUnit || /^l[eé]guas?$/i.test(rawActiveMap.scaleUnit.trim())
        ? defaultUnit
        : rawActiveMap.scaleUnit;
    return unit === rawActiveMap.scaleUnit ? rawActiveMap : { ...rawActiveMap, scaleUnit: unit };
  }, [rawActiveMap, defaultUnit]);
  const activeDrawing: MapDrawing = activeMap?.drawing || EMPTY_DRAWING;
  const selectedPin = activeMap?.pins.find((p) => p.id === selectedPinId) || null;
  const activeTerrainMeta = TERRAIN_TOOLS.find((t) => t.kind === terrainKind) || TERRAIN_TOOLS[0];

  const breadcrumbs = useMemo(
    () => (activeMap ? buildMapBreadcrumbs(maps, activeMap.id) : []),
    [maps, activeMap]
  );

  const mapLayers: MapCustomLayer[] = useMemo(() => {
    if (activeMap?.customLayers && activeMap.customLayers.length > 0) {
      return activeMap.customLayers;
    }
    return DEFAULT_MAP_LAYERS;
  }, [activeMap?.customLayers]);

  const hiddenLayerIds = useMemo(
    () => new Set(mapLayers.filter((l) => !l.visible).map((l) => l.id)),
    [mapLayers]
  );

  const customLayerVisible = (layerId?: string): boolean => {
    if (!layerId) return true;
    return !hiddenLayerIds.has(layerId);
  };

  const bordersLayerVisible =
    !hiddenLayerIds.has('layer_borders') && layerPolitical;
  const routesLayerVisible =
    !hiddenLayerIds.has('layer_routes') && layerTradeRoutes;
  const biomesLayerVisible =
    !hiddenLayerIds.has('layer_biomes') && layerRelief;

  const isShapeVisibleByLayer = (kind: MapTerrainKind): boolean => {
    if (kind === 'fronteira') return bordersLayerVisible;
    if (kind === 'estrada') return routesLayerVisible;
    return biomesLayerVisible;
  };

  const isStampVisibleByLayer = (kind: MapStampKind): boolean => {
    if (kind === 'porto' || kind === 'navio') return routesLayerVisible;
    if (kind === 'montanha' || kind === 'pico' || kind === 'floresta' || kind === 'vulcao') {
      return biomesLayerVisible;
    }
    return bordersLayerVisible;
  };

  const isRouteVisibleByLayer = (rt: MapRoute): boolean => {
    if (rt.layerId && !customLayerVisible(rt.layerId)) return false;
    if (rt.kind === 'fronteira') return bordersLayerVisible;
    return routesLayerVisible;
  };

  const isPinVisibleByLayer = (pin: MapPin): boolean => {
    if (pin.layerId && !customLayerVisible(pin.layerId)) return false;
    if (pin.category === 'natureza') return biomesLayerVisible;
    if (pin.category === 'porto') return routesLayerVisible;
    return bordersLayerVisible;
  };

  const filteredDrawing: MapDrawing = {
    palette: activeDrawing.palette,
    shapes: activeDrawing.shapes.filter((s) => isShapeVisibleByLayer(s.kind)),
    stamps: activeDrawing.stamps.filter((st) => isStampVisibleByLayer(st.kind)),
    labels: bordersLayerVisible ? activeDrawing.labels : [],
  };

  const visibleRoutes = (activeMap?.routes || []).filter(
    (rt) => showRoutes && isRouteVisibleByLayer(rt)
  );

  const visiblePins = (activeMap?.pins || []).filter(
    (p) => !hiddenCats.has(p.category) && isPinVisibleByLayer(p)
  );

  const clientToMapPercent = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 50, y: 50 };
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    return {
      x: Math.round(Math.max(2, Math.min(98, x)) * 10) / 10,
      y: Math.round(Math.max(2, Math.min(98, y)) * 10) / 10,
    };
  };

  const clientToSvgCoords = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 600, y: 380 };
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 1200;
    const y = ((clientY - rect.top) / rect.height) * 760;
    return {
      x: Math.round(Math.max(26, Math.min(1174, x))),
      y: Math.round(Math.max(26, Math.min(734, y))),
    };
  };

  const commitDrawing = (updater: (cur: MapDrawing) => MapDrawing) => {
    if (!activeMap) return;
    const prev = activeMap.drawing || { shapes: [], stamps: [], labels: [] };
    setDrawUndo((stack) => [...stack.slice(-19), prev]);
    onUpdateMap(activeMap.id, (m) => ({
      ...m,
      drawing: updater(m.drawing || { shapes: [], stamps: [], labels: [] }),
    }));
  };

  const handleUndoDraw = () => {
    if (!activeMap || drawUndo.length === 0) return;
    const last = drawUndo[drawUndo.length - 1];
    setDrawUndo((s) => s.slice(0, -1));
    onUpdateMap(activeMap.id, (m) => ({ ...m, drawing: last }));
  };

  const addPinAt = (pos: { x: number; y: number }) => {
    if (!activeMap) return;
    const created: MapPin = {
      id: generateId('pin'),
      label: `Novo local ${activeMap.pins.length + 1}`,
      x: pos.x,
      y: pos.y,
      category: 'cidade',
      region: 'Região a definir',
      description: '',
    };
    onUpdateMap(activeMap.id, (m) => ({ ...m, pins: [...m.pins, created] }));
    setSelectedPinId(created.id);
  };

  const handleStageMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (!activeMap || e.button !== 0) return;

    if (tool === 'draw' && !activeMap.imageUrl) {
      const pt = clientToSvgCoords(e.clientX, e.clientY);
      if (drawSubTool === 'terrain') {
        setLivePoints([pt]);
      } else if (drawSubTool === 'stamp') {
        const st: MapStamp = {
          id: generateId('ms'),
          kind: stampKind,
          x: pt.x,
          y: pt.y,
          size: elementSize,
        };
        commitDrawing((cur) => ({ ...cur, stamps: [...cur.stamps, st] }));
      } else if (drawSubTool === 'label') {
        setPendingLabel({ x: pt.x, y: pt.y, text: '' });
      }
      return;
    }

    if (tool === 'add_pin') {
      addPinAt(clientToMapPercent(e.clientX, e.clientY));
      setTool('explore');
      return;
    }

    if (tool === 'measure') {
      const pos = clientToMapPercent(e.clientX, e.clientY);
      setMeasurePoints((prev) => [...prev, pos]);
      return;
    }

    setPanning({ startX: e.clientX, startY: e.clientY, ox: pan.x, oy: pan.y });
  };

  const handleViewportMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (tool === 'measure' && measurePoints.length > 0) {
      setMeasureHoverPos(clientToMapPercent(e.clientX, e.clientY));
    }

    if (livePoints && tool === 'draw' && drawSubTool === 'terrain') {
      const pt = clientToSvgCoords(e.clientX, e.clientY);
      setLivePoints((prev) => {
        if (!prev || prev.length === 0) return [pt];
        const last = prev[prev.length - 1];
        if (Math.hypot(pt.x - last.x, pt.y - last.y) < 12) return prev;
        return [...prev, pt];
      });
      return;
    }

    if (draggingPinId && activeMap) {
      const pos = clientToMapPercent(e.clientX, e.clientY);
      onUpdateMap(activeMap.id, (m) => ({
        ...m,
        pins: m.pins.map((p) => (p.id === draggingPinId ? { ...p, x: pos.x, y: pos.y } : p)),
      }));
      return;
    }
    if (panning) {
      setPan({
        x: panning.ox + (e.clientX - panning.startX),
        y: panning.oy + (e.clientY - panning.startY),
      });
    }
  };

  const handleViewportMouseUp = () => {
    if (livePoints && tool === 'draw' && drawSubTool === 'terrain') {
      const minPts = activeTerrainMeta.closed ? 3 : 2;
      if (livePoints.length >= minPts) {
        const created: MapShape = {
          id: generateId('msh'),
          kind: terrainKind,
          points: livePoints,
          closed: activeTerrainMeta.closed,
        };
        commitDrawing((cur) => ({ ...cur, shapes: [...cur.shapes, created] }));
      }
      setLivePoints(null);
    }
    setPanning(null);
    setDraggingPinId(null);
  };

  const handleStageContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    if (!activeMap) return;
    const pct = clientToMapPercent(e.clientX, e.clientY);
    const svgPt = clientToSvgCoords(e.clientX, e.clientY);
    openMenu(
      e,
      [
        {
          id: 'add-pin-here',
          label: 'Adicionar pino aqui',
          icon: <MapPinIcon className="w-3.5 h-3.5" />,
          onSelect: () => addPinAt(pct),
        },
        {
          id: 'measure-here',
          label: 'Medir / traçar rota a partir daqui',
          icon: <Ruler className="w-3.5 h-3.5" />,
          onSelect: () => {
            setTool('measure');
            setMeasurePoints([pct]);
          },
        },
        ...(!activeMap.imageUrl && settings.maps.enableVisualCreator
          ? ([
              { type: 'divider', id: 'd1' },
              {
                id: 'stamp-mtn',
                label: 'Carimbar montanhas aqui',
                icon: <Mountain className="w-3.5 h-3.5" />,
                onSelect: () =>
                  commitDrawing((cur) => ({
                    ...cur,
                    stamps: [
                      ...cur.stamps,
                      { id: generateId('ms'), kind: 'montanha', x: svgPt.x, y: svgPt.y, size: 'md' },
                    ],
                  })),
              },
              {
                id: 'stamp-city',
                label: 'Carimbar cidade aqui',
                icon: <Castle className="w-3.5 h-3.5" />,
                onSelect: () =>
                  commitDrawing((cur) => ({
                    ...cur,
                    stamps: [
                      ...cur.stamps,
                      { id: generateId('ms'), kind: 'cidade', x: svgPt.x, y: svgPt.y, size: 'md' },
                    ],
                  })),
              },
              {
                id: 'label-here',
                label: 'Escrever nome de região aqui',
                icon: <Type className="w-3.5 h-3.5" />,
                onSelect: () => {
                  setTool('draw');
                  setDrawSubTool('label');
                  setPendingLabel({ x: svgPt.x, y: svgPt.y, text: '' });
                },
              },
              {
                id: 'toggle-draw',
                label: tool === 'draw' ? 'Sair do modo Desenhar' : 'Abrir criador visual de mapa',
                icon: <Paintbrush className="w-3.5 h-3.5" />,
                onSelect: () => setTool(tool === 'draw' ? 'explore' : 'draw'),
              },
            ] as const)
          : []),
        { type: 'divider', id: 'd2' },
        {
          id: 'toggle-grid',
          label: showGrid ? 'Ocultar grade cartográfica' : 'Mostrar grade cartográfica',
          icon: <Grid className="w-3.5 h-3.5" />,
          onSelect: () => setShowGrid((g) => !g),
        },
        {
          id: 'reset-cam',
          label: 'Centralizar mapa',
          icon: <Maximize className="w-3.5 h-3.5" />,
          onSelect: () => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          },
        },
      ],
      `${pct.x.toFixed(1)}°L · ${pct.y.toFixed(1)}°N`
    );
  };

  const handlePinContextMenu = (e: MouseEvent, pin: MapPin) => {
    if (!activeMap) return;
    openMenu(
      e,
      [
        ...(pin.childMapId
          ? [
              {
                id: 'open-submap',
                label: 'Abrir submapa vinculado',
                icon: <ArrowUpRight className="w-3.5 h-3.5" />,
                onSelect: () => {
                  setActiveMapId(pin.childMapId!);
                  setSelectedPinId(null);
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                },
              },
            ]
          : []),
        pin.linkedNoteId
          ? {
              id: 'open-note',
              label: 'Abrir nota vinculada',
              icon: <ArrowUpRight className="w-3.5 h-3.5" />,
              onSelect: () => onSelectNote(pin.linkedNoteId!),
            }
          : {
              id: 'create-note',
              label: 'Criar nota para este local',
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => {
                const nid = onCreateLinkedNote(
                  pin.label,
                  pin.description || `Localização em ${pin.region}.`
                );
                onUpdateMap(activeMap.id, (m) => ({
                  ...m,
                  pins: m.pins.map((p) => (p.id === pin.id ? { ...p, linkedNoteId: nid } : p)),
                }));
              },
            },
        {
          id: 'dup-pin',
          label: 'Duplicar pino',
          icon: <Copy className="w-3.5 h-3.5" />,
          onSelect: () => {
            const copy: MapPin = {
              ...pin,
              id: generateId('pin'),
              label: `${pin.label} (cópia)`,
              x: Math.min(96, pin.x + 3.5),
              y: Math.min(96, pin.y + 3.5),
            };
            onUpdateMap(activeMap.id, (m) => ({ ...m, pins: [...m.pins, copy] }));
            setSelectedPinId(copy.id);
          },
        },
        {
          type: 'swatches',
          id: 'cat-swatches',
          label: 'Categoria rápida',
          swatches: (Object.keys(PIN_CATEGORY_LABELS) as MapPinCategory[]).map((cat) => ({
            id: cat,
            title: PIN_CATEGORY_LABELS[cat],
            color: PIN_COLORS[cat],
            active: pin.category === cat,
            onSelect: () =>
              onUpdateMap(activeMap.id, (m) => ({
                ...m,
                pins: m.pins.map((p) => (p.id === pin.id ? { ...p, category: cat } : p)),
              })),
          })),
        },
        { type: 'divider', id: 'dp' },
        {
          id: 'del-pin',
          label: 'Excluir pino',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          danger: true,
          onSelect: () => {
            onUpdateMap(activeMap.id, (m) => ({
              ...m,
              pins: m.pins.filter((p) => p.id !== pin.id),
            }));
            if (selectedPinId === pin.id) setSelectedPinId(null);
          },
        },
      ],
      pin.label
    );
  };

  const handleExportSvg = () => {
    if (!activeMap) return;
    const svgEl = document.getElementById(`map-svg-${activeMap.id}`);
    if (!svgEl) return;
    const serialized = new XMLSerializer().serializeToString(svgEl);
    const slug = activeMap.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(`${slug || 'mapa'}.svg`, serialized, 'image/svg+xml;charset=utf-8');
  };

  const saveMeasuredRoute = () => {
    if (!activeMap || measurePoints.length < 2) return;
    const rt: MapRoute = {
      id: generateId('rt'),
      name: routeName.trim() || `Rota ${activeMap.routes.length + 1}`,
      kind: routeKind,
      points: measurePoints,
    };
    onUpdateMap(activeMap.id, (m) => ({ ...m, routes: [...m.routes, rt] }));
    setMeasurePoints([]);
    setRouteName('');
    setTool('explore');
  };

  const handleUploadNewImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewMapImage(reader.result);
        setNewMapPreset('custom');
        if (!newMapOpen) {
          setNewMapName(file.name.replace(/\.[^.]+$/, '') || 'Novo mapa');
          setNewMapOpen(true);
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleReplaceCurrentImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeMap) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateMap(activeMap.id, (m) => ({
          ...m,
          preset: 'custom',
          imageUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCreateMapSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newMapName.trim()) {
      setMapError('Informe o nome do mapa.');
      return;
    }
    const effectiveIsWorld = newMapIsWorld || newMapPreset === 'world';
    const created: WorldMap = {
      id: generateId('map'),
      universeId,
      parentMapId: newMapParentMapId,
      name: newMapName.trim(),
      subtitle:
        newMapSub.trim() ||
        (effectiveIsWorld ? 'Globo 3D do universo' : 'Carta personalizada do universo'),
      preset: newMapImage ? (effectiveIsWorld ? 'world' : 'custom') : newMapPreset,
      isWorldMap: effectiveIsWorld,
      imageUrl: newMapImage,
      drawing: { palette: newMapPalette, shapes: [], stamps: [], labels: [] },
      scaleUnit: newMapUnit.trim() || defaultUnit || 'Km',
      scaleFactor: Math.max(1, Number(newMapScale) || 20),
      customLayers: DEFAULT_MAP_LAYERS.map((l) => ({ ...l })),
      pins: [],
      routes: [],
      createdAt: new Date().toISOString(),
    };
    onCreateMap(created);
    if (newMapParentMapId && newMapParentPinId) {
      onUpdateMap(newMapParentMapId, (parent) => ({
        ...parent,
        pins: parent.pins.map((p) =>
          p.id === newMapParentPinId ? { ...p, childMapId: created.id } : p
        ),
      }));
    }
    setActiveMapId(created.id);
    setViewMode(effectiveIsWorld ? '3d' : '2d');
    setNewMapParentMapId(null);
    setNewMapParentPinId(null);
    setSelectedPinId(null);
    setDrawUndo([]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    if (!effectiveIsWorld && created.preset === 'blank' && settings.maps.enableVisualCreator) {
      setTool('draw');
    } else {
      setTool('explore');
    }
    setNewMapName('');
    setNewMapSub('');
    setNewMapImage(undefined);
    setNewMapIsWorld(false);
    setMapError('');
    setNewMapOpen(false);
  };

  const toggleCustomLayer = (layerId: string) => {
    if (!activeMap) return;
    const base =
      activeMap.customLayers && activeMap.customLayers.length > 0
        ? activeMap.customLayers
        : DEFAULT_MAP_LAYERS;
    const next = base.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l));
    onUpdateMap(activeMap.id, (m) => ({ ...m, customLayers: next }));
  };

  const addCustomLayer = () => {
    if (!activeMap || !newLayerName.trim()) return;
    const base =
      activeMap.customLayers && activeMap.customLayers.length > 0
        ? activeMap.customLayers
        : DEFAULT_MAP_LAYERS;
    const layer: MapCustomLayer = {
      id: generateId('lyr'),
      name: newLayerName.trim(),
      kind: 'custom',
      visible: true,
      color: '#38BDF8',
    };
    onUpdateMap(activeMap.id, (m) => ({ ...m, customLayers: [...base, layer] }));
    setNewLayerName('');
  };

  const removeCustomLayer = (layerId: string) => {
    if (!activeMap) return;
    const base =
      activeMap.customLayers && activeMap.customLayers.length > 0
        ? activeMap.customLayers
        : DEFAULT_MAP_LAYERS;
    onUpdateMap(activeMap.id, (m) => ({
      ...m,
      customLayers: base.filter((l) => l.id !== layerId),
    }));
  };

  const toggleCat = (c: MapPinCategory) => {
    setHiddenCats((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  };

  const measuredDistance = activeMap
    ? computeRouteDistance(measurePoints, activeMap.scaleFactor)
    : 0;
  const activeRulerDistance =
    measurePoints.length >= 2
      ? measuredDistance
      : measurePoints.length === 1 && measureHoverPos && activeMap
      ? computeRouteDistance([measurePoints[0], measureHoverPos], activeMap.scaleFactor)
      : 0;
  const travelEstimates = activeMap
    ? computeTravelTimes(activeRulerDistance, activeMap.scaleUnit)
    : null;

  const hasDesktopInspectorContent = Boolean(
    activeMap &&
      (Boolean(selectedPin) ||
        activeMap.pins.length > 0 ||
        activeMap.routes.length > 0 ||
        Boolean(activeMap.imageUrl) ||
        activeDrawing.shapes.length > 0 ||
        activeDrawing.stamps.length > 0 ||
        activeDrawing.labels.length > 0 ||
        tool === 'measure')
  );

  const inspectorContent = activeMap ? (
    <>
      {selectedPin && (
        <>
          {/* Card 1: Identidade do Pino */}
          <WbSectionCard
            title={
              settings.maps.showCoordinates
                ? `${selectedPin.x.toFixed(1)}°L · ${selectedPin.y.toFixed(1)}°N`
                : 'Identidade do Pino'
            }
            icon={<MapPinIcon className="w-3.5 h-3.5" />}
            trailing={
              <AccessibleTooltip content="Fechar detalhes do pino">
                <button
                  type="button"
                  onClick={() => setSelectedPinId(null)}
                  aria-label="Fechar detalhes do pino"
                  className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            }
            bodyClassName="p-3.5 space-y-3 text-xs"
          >
            <div>
              <label htmlFor="pin-name" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Nome do local
              </label>
              <input
                id="pin-name"
                type="text"
                value={selectedPin.label}
                onChange={(e) =>
                  onUpdateMap(activeMap.id, (m) => ({
                    ...m,
                    pins: m.pins.map((p) =>
                      p.id === selectedPin.id ? { ...p, label: e.target.value } : p
                    ),
                  }))
                }
                className="wb-input-tonal w-full px-2.5 py-1.5 text-sm font-medium rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="pin-cat" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  Categoria
                </label>
                <select
                  id="pin-cat"
                  value={selectedPin.category}
                  onChange={(e) =>
                    onUpdateMap(activeMap.id, (m) => ({
                      ...m,
                      pins: m.pins.map((p) =>
                        p.id === selectedPin.id
                          ? { ...p, category: e.target.value as MapPinCategory }
                          : p
                      ),
                    }))
                  }
                  className="wb-input-tonal w-full px-2 py-1.5 text-xs rounded-lg"
                >
                  {(Object.keys(PIN_CATEGORY_LABELS) as MapPinCategory[]).map((c) => (
                    <option key={c} value={c} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      {PIN_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pin-reg" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  Região
                </label>
                <input
                  id="pin-reg"
                  type="text"
                  value={selectedPin.region}
                  onChange={(e) =>
                    onUpdateMap(activeMap.id, (m) => ({
                      ...m,
                      pins: m.pins.map((p) =>
                        p.id === selectedPin.id ? { ...p, region: e.target.value } : p
                      ),
                    }))
                  }
                  className="wb-input-tonal w-full px-2 py-1.5 text-xs rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pin-desc" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Descrição cartográfica
              </label>
              <textarea
                id="pin-desc"
                rows={3}
                value={selectedPin.description}
                onChange={(e) =>
                  onUpdateMap(activeMap.id, (m) => ({
                    ...m,
                    pins: m.pins.map((p) =>
                      p.id === selectedPin.id ? { ...p, description: e.target.value } : p
                    ),
                  }))
                }
                className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-lg resize-none"
              />
            </div>
          </WbSectionCard>

          {/* Card 2: Camada & Vínculos */}
          <WbSectionCard
            title="Camada & Vínculos"
            icon={<Layers className="w-3.5 h-3.5" />}
            bodyClassName="p-3.5 space-y-2.5 text-xs"
          >
            <div className="flex items-center gap-2">
              <AccessibleTooltip content="Cor personalizada do pino">
                <input
                  type="color"
                  aria-label="Cor personalizada do pino"
                  value={selectedPin.color || PIN_COLORS[selectedPin.category]}
                  onChange={(e) =>
                    onUpdateMap(activeMap.id, (m) => ({
                      ...m,
                      pins: m.pins.map((p) =>
                        p.id === selectedPin.id ? { ...p, color: e.target.value } : p
                      ),
                    }))
                  }
                  className="w-8 h-8 rounded-lg cursor-pointer border border-[var(--wb-border-hairline)] bg-transparent p-0.5 shrink-0"
                />
              </AccessibleTooltip>
              <select
                aria-label="Camada do pino"
                value={selectedPin.layerId || ''}
                onChange={(e) =>
                  onUpdateMap(activeMap.id, (m) => ({
                    ...m,
                    pins: m.pins.map((p) =>
                      p.id === selectedPin.id
                        ? { ...p, layerId: e.target.value || undefined }
                        : p
                    ),
                  }))
                }
                className="wb-input-tonal flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg"
              >
                <option value="" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                  Camada automática
                </option>
                {mapLayers.map((l) => (
                  <option key={l.id} value={l.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <select
                aria-label="Submapa (drill-down)"
                value={selectedPin.childMapId || ''}
                onChange={(e) =>
                  onUpdateMap(activeMap.id, (m) => ({
                    ...m,
                    pins: m.pins.map((p) =>
                      p.id === selectedPin.id
                        ? { ...p, childMapId: e.target.value || undefined }
                        : p
                    ),
                  }))
                }
                className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-lg"
              >
                <option value="" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                  Sem submapa
                </option>
                {maps
                  .filter((m) => m.id !== activeMap.id)
                  .map((m) => (
                    <option key={m.id} value={m.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      Submapa: {m.name}
                    </option>
                  ))}
              </select>

              {selectedPin.childMapId ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveMapId(selectedPin.childMapId!);
                    setSelectedPinId(null);
                    setMobileInspectorOpen(false);
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer"
                >
                  <span>Entrar no submapa</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <AccessibleTooltip content="Cria um submapa vinculado para detalhar este ponto" side="top">
                  <button
                    type="button"
                    onClick={() => {
                      setNewMapParentMapId(activeMap.id);
                      setNewMapParentPinId(selectedPin.id);
                      setNewMapName(selectedPin.label);
                      setMobileInspectorOpen(false);
                      setNewMapOpen(true);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-emerald-500 dark:text-emerald-400 border border-emerald-500/35 rounded-lg hover:bg-emerald-500/10 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Criar submapa aqui</span>
                  </button>
                </AccessibleTooltip>
              )}
            </div>

            {(() => {
              const localBibleEntries = bibleEntries.filter((b) => b.category === 'local');
              const bibleLocalIds = new Set(localBibleEntries.map((b) => b.id));
              const unmigratedLocations = locations.filter((l) => !bibleLocalIds.has(l.id));
              const currentLinkedId =
                selectedPin.linkedBibleEntryId || selectedPin.linkedLocationId || '';

              return (
                <div className="space-y-1.5">
                  {(localBibleEntries.length > 0 || unmigratedLocations.length > 0) && (
                    <select
                      aria-label="Local da Bíblia vinculado"
                      value={currentLinkedId}
                      onChange={(e) =>
                        onUpdateMap(activeMap.id, (m) => ({
                          ...m,
                          pins: m.pins.map((p) =>
                            p.id === selectedPin.id
                              ? {
                                  ...p,
                                  linkedBibleEntryId: e.target.value || undefined,
                                  linkedLocationId: undefined,
                                }
                              : p
                          ),
                        }))
                      }
                      className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-lg"
                    >
                      <option value="" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                        Sem Local vinculado
                      </option>
                      {localBibleEntries.map((b) => (
                        <option key={b.id} value={b.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                          Local: {b.title}
                        </option>
                      ))}
                      {unmigratedLocations.map((l) => (
                        <option key={l.id} value={l.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                          Local (legado): {l.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {bibleEntries.length > 0 && (
                    <select
                      aria-label="Verbete da Bíblia vinculado"
                      value={selectedPin.linkedBibleEntryId || ''}
                      onChange={(e) =>
                        onUpdateMap(activeMap.id, (m) => ({
                          ...m,
                          pins: m.pins.map((p) =>
                            p.id === selectedPin.id
                              ? { ...p, linkedBibleEntryId: e.target.value || undefined }
                              : p
                          ),
                        }))
                      }
                      className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-lg"
                    >
                      <option value="" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                        Sem verbete da Bíblia
                      </option>
                      {bibleEntries.map((b) => (
                        <option key={b.id} value={b.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                          Bíblia: {b.title}
                        </option>
                      ))}
                    </select>
                  )}

                  {(selectedPin.linkedLocationId || selectedPin.linkedBibleEntryId) &&
                    onOpenLocationOrBible && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = selectedPin.linkedBibleEntryId || selectedPin.linkedLocationId;
                          if (targetId) {
                            setMobileInspectorOpen(false);
                            onOpenLocationOrBible('bible', targetId);
                          }
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] border border-[var(--wb-accent-ring)] bg-[var(--wb-accent-soft)] rounded-lg hover:brightness-110 transition-all cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Abrir na Bíblia</span>
                      </button>
                    )}
                </div>
              );
            })()}

            {galleryItems.filter((g) => g.kind === 'image').length > 0 && (
              <div>
                <div className="text-[10px] text-[var(--text-secondary)] mb-1 flex items-center gap-1">
                  <ImageIcon className="w-3 h-3" /> Imagem da Galeria
                </div>
                <select
                  aria-label="Imagem da galeria para o pino"
                  value={selectedPin.linkedGalleryItemId || ''}
                  onChange={(e) => {
                    const gItem = galleryItems.find((g) => g.id === e.target.value);
                    onUpdateMap(activeMap.id, (m) => ({
                      ...m,
                      pins: m.pins.map((p) =>
                        p.id === selectedPin.id
                          ? {
                              ...p,
                              linkedGalleryItemId: gItem?.id || undefined,
                              linkedImageUrl: gItem?.thumbDataUrl || undefined,
                            }
                          : p
                      ),
                    }));
                  }}
                  className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-lg"
                >
                  <option value="" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    Sem imagem vinculada
                  </option>
                  {galleryItems
                    .filter((g) => g.kind === 'image')
                    .map((g) => (
                      <option key={g.id} value={g.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                        {g.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <select
              id="pin-note"
              aria-label="Nota vinculada"
              value={selectedPin.linkedNoteId || ''}
              onChange={(e) =>
                onUpdateMap(activeMap.id, (m) => ({
                  ...m,
                  pins: m.pins.map((p) =>
                    p.id === selectedPin.id
                      ? { ...p, linkedNoteId: e.target.value || undefined }
                      : p
                  ),
                }))
              }
              className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-lg"
            >
              <option value="" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                Sem nota vinculada
              </option>
              {notes.map((n) => (
                <option key={n.id} value={n.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                  Nota: {n.title}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2 pt-1">
              {selectedPin.linkedNoteId ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileInspectorOpen(false);
                    onSelectNote(selectedPin.linkedNoteId!);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 rounded-lg transition-all cursor-pointer"
                >
                  Abrir nota
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const newId = onCreateLinkedNote(
                      selectedPin.label,
                      selectedPin.description || `Localização em ${selectedPin.region}.`
                    );
                    onUpdateMap(activeMap.id, (m) => ({
                      ...m,
                      pins: m.pins.map((p) =>
                        p.id === selectedPin.id ? { ...p, linkedNoteId: newId } : p
                      ),
                    }));
                  }}
                  className="flex-1 px-3 py-2 text-xs font-medium text-[var(--accent-primary)] border border-[var(--wb-accent-ring)] bg-[var(--wb-accent-soft)] rounded-lg hover:brightness-110 transition-all cursor-pointer"
                >
                  Criar nota vinculada
                </button>
              )}

              <AccessibleTooltip content={`Excluir pino ${selectedPin.label}`}>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateMap(activeMap.id, (m) => ({
                      ...m,
                      pins: m.pins.filter((p) => p.id !== selectedPin.id),
                    }));
                    setSelectedPinId(null);
                  }}
                  aria-label={`Excluir pino ${selectedPin.label}`}
                  className="p-2 text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/10 border border-[var(--wb-border-hairline)] rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
            </div>
          </WbSectionCard>
        </>
      )}

      {/* Card 3: Índice & Rotas */}
      <WbSectionCard
        title="Índice & Rotas"
        icon={<Compass className="w-3.5 h-3.5" />}
        count={activeMap.pins.length + activeMap.routes.length}
        bodyClassName="p-3.5 space-y-3.5"
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
            <span>Locais</span>
            <span className="font-mono tabular-nums">{activeMap.pins.length}</span>
          </div>
          {activeMap.pins.length === 0 ? (
            <div className="text-xs text-[var(--text-secondary)] opacity-70">Nenhum pino marcado.</div>
          ) : (
            <div className="space-y-1">
              {activeMap.pins.map((p) => {
                const pinColor = p.color || PIN_COLORS[p.category] || '#1D4ED8';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPinId(p.id)}
                    onContextMenu={(e) => handlePinContextMenu(e, p)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-lg text-left transition-colors cursor-pointer ${
                      p.id === selectedPinId
                        ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)] font-medium'
                        : 'text-[var(--text-primary)] border border-transparent hover:bg-[var(--wb-surface-hover)]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: pinColor }}
                      />
                      <span className="truncate">{p.label}</span>
                    </span>
                    <span className="text-[10px] text-[var(--text-secondary)] shrink-0">
                      {PIN_CATEGORY_LABELS[p.category]}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {activeMap.routes.length > 0 && (
          <div className="space-y-1.5 pt-3 border-t border-[var(--wb-border-hairline)]">
            <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
              <span>Rotas salvas</span>
              <span className="font-mono tabular-nums">{activeMap.routes.length}</span>
            </div>
            <div className="space-y-1.5">
              {activeMap.routes.map((rt) => (
                <div
                  key={rt.id}
                  className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-[var(--wb-input-bg)] border border-[var(--wb-border-hairline)]"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--text-primary)] truncate">{rt.name}</div>
                    <div className="text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
                      {computeRouteDistance(rt.points, activeMap.scaleFactor)} {activeMap.scaleUnit}
                    </div>
                  </div>
                  <AccessibleTooltip content={`Remover rota ${rt.name}`}>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMap(activeMap.id, (m) => ({
                          ...m,
                          routes: m.routes.filter((x) => x.id !== rt.id),
                        }))
                      }
                      aria-label={`Remover rota ${rt.name}`}
                      className="p-1 rounded-md text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                </div>
              ))}
            </div>
          </div>
        )}
      </WbSectionCard>

      {/* Map Maintenance Actions */}
      <div className="px-1 space-y-2">
        {!activeMap.imageUrl &&
          (activeDrawing.shapes.length > 0 ||
            activeDrawing.stamps.length > 0 ||
            activeDrawing.labels.length > 0) && (
            <div className="wb-surface-card rounded-xl p-3 space-y-1.5">
              <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                Desenho: {activeDrawing.shapes.length} terrenos · {activeDrawing.stamps.length}{' '}
                carimbos · {activeDrawing.labels.length} rótulos
              </div>
              <button
                type="button"
                onClick={() =>
                  commitDrawing((cur) => ({
                    palette: cur.palette,
                    shapes: [],
                    stamps: [],
                    labels: [],
                  }))
                }
                className="text-xs text-[var(--text-secondary)] hover:text-rose-500 hover:underline cursor-pointer"
              >
                Limpar camada desenhada
              </button>
            </div>
          )}

        {activeMap.imageUrl && (
          <button
            type="button"
            onClick={() =>
              onUpdateMap(activeMap.id, (m) => ({ ...m, imageUrl: undefined, preset: 'blank' }))
            }
            className="block text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline text-left cursor-pointer"
          >
            Remover imagem e usar criador vetorial
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            const next = maps.find((m) => m.id !== activeMap.id);
            onDeleteMap(activeMap.id);
            setActiveMapId(next?.id || '');
            setMobileInspectorOpen(false);
          }}
          className="block text-xs text-rose-500 dark:text-rose-400 hover:underline pt-1 text-left cursor-pointer"
        >
          Excluir este mapa
        </button>
      </div>
    </>
  ) : null;

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[var(--bg-app)]">
      {/* Compact 48px Studio Toolbar */}
      <div className="min-h-[48px] px-3 sm:px-4 py-1.5 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="min-w-0">
            {breadcrumbs.length > 1 && (
              <nav
                aria-label="Hierarquia de mapas"
                className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)] leading-none mb-0.5 overflow-x-auto no-scrollbar"
              >
                {breadcrumbs.map((bm, idx) => (
                  <span key={bm.id} className="inline-flex items-center gap-1 shrink-0">
                    {idx > 0 && <ChevronRight className="w-2.5 h-2.5 opacity-60" />}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMapId(bm.id);
                        setSelectedPinId(null);
                        setZoom(1);
                        setPan({ x: 0, y: 0 });
                      }}
                      className={`hover:text-[var(--text-primary)] transition-colors cursor-pointer ${
                        bm.id === activeMap?.id ? 'font-semibold text-[var(--accent-primary)]' : ''
                      }`}
                    >
                      {bm.name}
                    </button>
                  </span>
                ))}
              </nav>
            )}
            <div className="flex items-center gap-2.5 min-w-0">
              {maps.length > 0 ? (
                <select
                  value={activeMap?.id || ''}
                  aria-label="Selecionar mapa"
                  onChange={(e) => {
                    const nextMap = maps.find((m) => m.id === e.target.value);
                    setActiveMapId(e.target.value);
                    setViewMode(nextMap?.isWorldMap || nextMap?.preset === 'world' ? '3d' : '2d');
                    setSelectedPinId(null);
                    setMeasurePoints([]);
                    setDrawUndo([]);
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="font-editorial text-base sm:text-lg font-semibold bg-transparent text-[var(--text-primary)] focus:outline-none cursor-pointer truncate max-w-[180px] sm:max-w-[260px]"
                >
                  {maps.map((m) => (
                    <option
                      key={m.id}
                      value={m.id}
                      className="bg-[var(--bg-surface)] text-[var(--text-primary)] text-sm font-sans"
                    >
                      {m.name}
                    </option>
                  ))}
                </select>
              ) : (
                <h1 className="font-editorial text-base sm:text-lg font-semibold text-[var(--text-primary)] truncate">
                  Atlas
                </h1>
              )}
              {activeMap && (
                <span className="hidden md:inline-flex items-center text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                  {activeMap.pins.length} {activeMap.pins.length === 1 ? 'local' : 'locais'} ·{' '}
                  {activeMap.routes.length} {activeMap.routes.length === 1 ? 'rota' : 'rotas'} ·{' '}
                  {activeMap.scaleFactor} {activeMap.scaleUnit}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeMap && (
            <div className="flex items-center gap-0.5 p-0.5 bg-[var(--wb-input-bg)] rounded-xl border border-[var(--wb-border-hairline)]">
              <WbToolbarIconBtn
                label="Modo 2D (editar)"
                active={viewMode === '2d'}
                onClick={() => setViewMode('2d')}
              >
                <MapIcon className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              <WbToolbarIconBtn
                label="Modo Globo 3D (somente visualização)"
                active={viewMode === '3d'}
                onClick={() => {
                  setTool('explore');
                  setMeasurePoints([]);
                  setViewMode('3d');
                }}
              >
                <Globe className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
            </div>
          )}

          {activeMap && viewMode === '2d' && (
            <div className="flex items-center gap-0.5 p-0.5 bg-[var(--wb-input-bg)] rounded-xl border border-[var(--wb-border-hairline)]">
              <WbToolbarIconBtn
                label="Explorar mapa"
                active={tool === 'explore'}
                onClick={() => setTool('explore')}
              >
                <Compass className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              <WbToolbarIconBtn
                label="Adicionar pino"
                active={tool === 'add_pin'}
                onClick={() => setTool('add_pin')}
              >
                <MapPinIcon className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              <WbToolbarIconBtn
                label="Régua — medir distâncias ou traçar rota"
                active={tool === 'measure'}
                onClick={() => {
                  if (tool === 'measure') {
                    setTool('explore');
                    setMeasurePoints([]);
                    setMeasureHoverPos(null);
                  } else {
                    setTool('measure');
                    setMeasurePoints([]);
                    setMeasureHoverPos(null);
                  }
                }}
              >
                <Ruler className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              {settings.maps.enableVisualCreator && !activeMap.imageUrl && (
                <WbToolbarIconBtn
                  label="Desenhar mapa"
                  active={tool === 'draw'}
                  onClick={() => setTool(tool === 'draw' ? 'explore' : 'draw')}
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                </WbToolbarIconBtn>
              )}
            </div>
          )}

          {activeMap && (
            <div className="relative">
              <WbToolbarIconBtn
                label="Camadas do mapa"
                variant="secondary"
                active={showLayers || !layerPolitical || !layerRelief || !layerTradeRoutes}
                onClick={() => setShowLayers((v) => !v)}
              >
                <Layers className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              {showLayers && (
                <div className="absolute right-0 mt-1.5 z-30 w-72 max-w-[calc(100vw-2rem)] p-3.5 bg-[var(--bg-surface-elevated)] border border-[var(--wb-border-hairline)] rounded-2xl shadow-[var(--shadow-elevated)] space-y-3 text-xs text-[var(--text-primary)]">
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Camadas Personalizadas
                    </div>
                    {mapLayers.map((lyr) => (
                      <div key={lyr.id} className="flex items-center justify-between gap-2 py-0.5">
                        <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={lyr.visible}
                            onChange={() => toggleCustomLayer(lyr.id)}
                            className="accent-[var(--accent-primary)]"
                          />
                          <span className="truncate">{lyr.name}</span>
                        </label>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: lyr.color }}
                          />
                          {lyr.kind === 'custom' && (
                            <AccessibleTooltip content={`Excluir camada ${lyr.name}`}>
                              <button
                                type="button"
                                onClick={() => removeCustomLayer(lyr.id)}
                                aria-label={`Excluir camada ${lyr.name}`}
                                className="p-0.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </AccessibleTooltip>
                          )}
                        </div>
                      </div>
                    ))}
                    <div className="flex gap-1.5 pt-1">
                      <input
                        type="text"
                        value={newLayerName}
                        onChange={(e) => setNewLayerName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') addCustomLayer();
                        }}
                        placeholder="+ Nova camada..."
                        className="wb-input-tonal flex-1 min-w-0 px-2.5 py-1 text-[11px] rounded-lg"
                      />
                      <AccessibleTooltip content="Adicionar camada">
                        <button
                          type="button"
                          onClick={addCustomLayer}
                          aria-label="Adicionar camada"
                          className="px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[11px] font-medium hover:brightness-110 transition-all cursor-pointer"
                        >
                          +
                        </button>
                      </AccessibleTooltip>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--wb-border-hairline)] space-y-1.5">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showGrid}
                        onChange={(e) => setShowGrid(e.target.checked)}
                        className="accent-[var(--accent-primary)]"
                      />
                      <span>Grade cartográfica</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showRoutes}
                        onChange={(e) => setShowRoutes(e.target.checked)}
                        className="accent-[var(--accent-primary)]"
                      />
                      <span>Traçados de rotas</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showLabels}
                        onChange={(e) => setShowLabels(e.target.checked)}
                        className="accent-[var(--accent-primary)]"
                      />
                      <span>Rótulos de pinos</span>
                    </label>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--wb-border-hairline)] grid grid-cols-2 gap-1.5">
                    {(Object.keys(PIN_CATEGORY_LABELS) as MapPinCategory[]).map((c) => (
                      <label key={c} className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={!hiddenCats.has(c)}
                          onChange={() => toggleCat(c)}
                          className="accent-[var(--accent-primary)]"
                        />
                        <span className="truncate">{PIN_CATEGORY_LABELS[c]}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <input
            ref={replaceImgRef}
            type="file"
            accept="image/*"
            onChange={handleReplaceCurrentImage}
            className="hidden"
          />
          <input
            ref={emptyUploadImgRef}
            type="file"
            accept="image/*"
            onChange={handleUploadNewImage}
            className="hidden"
          />
          {activeMap && (
            <WbToolbarIconBtn
              label="Enviar imagem de mapa"
              variant="secondary"
              onClick={() => replaceImgRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>
          )}

          {activeMap && (
            <div className="lg:hidden">
              <WbToolbarIconBtn
                label="Inspetor do mapa"
                variant="secondary"
                active={mobileInspectorOpen}
                onClick={() => setMobileInspectorOpen((v) => !v)}
              >
                <PanelRight className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
            </div>
          )}

          <WbToolbarIconBtn
            label="Novo mapa"
            variant="primary"
            onClick={() => setNewMapOpen(true)}
          >
            <Plus className="w-3.5 h-3.5" />
          </WbToolbarIconBtn>
        </div>
      </div>

      {/* Visual Map Creator Single-Row Studio Draw Dock */}
      {activeMap && tool === 'draw' && !activeMap.imageUrl && settings.maps.enableVisualCreator && (
        <div className="px-3 sm:px-4 py-1.5 border-b border-[var(--wb-border-hairline)] bg-[var(--wb-surface-layer)] flex items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {/* Subtool selector */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--wb-input-bg)] shrink-0">
              {(
                [
                  { id: 'terrain', label: 'Terreno / Rio', icon: Paintbrush },
                  { id: 'stamp', label: 'Carimbos', icon: Stamp },
                  { id: 'label', label: 'Texto', icon: Type },
                  { id: 'erase', label: 'Apagar', icon: Eraser },
                ] as const
              ).map((sub) => {
                const Icon = sub.icon;
                return (
                  <WbToolbarIconBtn
                    key={sub.id}
                    label={sub.label}
                    active={drawSubTool === sub.id}
                    onClick={() => setDrawSubTool(sub.id)}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </WbToolbarIconBtn>
                );
              })}
            </div>

            {drawSubTool === 'terrain' && (
              <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                {TERRAIN_TOOLS.map((tt) => (
                  <button
                    key={tt.kind}
                    type="button"
                    onClick={() => setTerrainKind(tt.kind)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border whitespace-nowrap transition-colors cursor-pointer ${
                      terrainKind === tt.kind
                        ? 'border-[var(--wb-accent-ring)] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] font-semibold'
                        : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: tt.swatch }}
                      className={`w-2.5 h-2.5 border border-black/25 shrink-0 ${
                        tt.closed ? 'rounded-xs' : 'rounded-full'
                      }`}
                    />
                    {tt.label}
                  </button>
                ))}
              </div>
            )}

            {drawSubTool === 'stamp' && (
              <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                <select
                  aria-label="Escolher carimbo cartográfico"
                  value={stampKind}
                  onChange={(e) => setStampKind(e.target.value as MapStampKind)}
                  className="wb-input-tonal px-2.5 py-1 text-[11px] rounded-lg shrink-0"
                >
                  {STAMP_TOOLS.map((st) => (
                    <option key={st.kind} value={st.kind} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      {st.label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-0.5 border border-[var(--wb-border-hairline)] rounded-lg p-0.5 bg-[var(--wb-input-bg)] shrink-0">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setElementSize(sz)}
                      className={`px-2 py-0.5 text-[10px] font-medium rounded-md transition-colors cursor-pointer ${
                        elementSize === sz
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {sz === 'sm' ? 'P' : sz === 'md' ? 'M' : 'G'}
                    </button>
                  ))}
                </div>
                <span className="hidden sm:inline text-[11px] text-[var(--text-secondary)] pl-1 truncate">
                  Clique no mapa para carimbar
                </span>
              </div>
            )}

            {drawSubTool === 'label' && (
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center gap-0.5 border border-[var(--wb-border-hairline)] rounded-lg p-0.5 bg-[var(--wb-input-bg)]">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setElementSize(sz)}
                      className={`px-2 py-0.5 text-[10px] font-medium rounded-md transition-colors cursor-pointer ${
                        elementSize === sz
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {sz === 'sm' ? 'P' : sz === 'md' ? 'M' : 'G'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right palette + undo + SVG export */}
          <div className="flex items-center gap-1.5 shrink-0">
            <AccessibleTooltip content="Paleta de cores do mapa">
              <select
                aria-label="Paleta de cores do mapa"
                value={activeDrawing.palette || 'noturno'}
                onChange={(e) =>
                  commitDrawing((cur) => ({ ...cur, palette: e.target.value as MapPalette }))
                }
                className="wb-input-tonal px-2 py-1 text-[11px] rounded-lg cursor-pointer"
              >
                {PALETTE_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    {p.label}
                  </option>
                ))}
              </select>
            </AccessibleTooltip>
            <WbToolbarIconBtn
              label="Desfazer desenho"
              variant="secondary"
              disabled={drawUndo.length === 0}
              onClick={handleUndoDraw}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>
            <WbToolbarIconBtn
              label="Baixar mapa como SVG"
              variant="secondary"
              onClick={handleExportSvg}
            >
              <Download className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>
          </div>
        </div>
      )}

      {/* Main Map Stage + Inspector */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {!activeMap ? (
          <div className="flex-1 flex items-center justify-center">
            <WbEmptyState
              icon={<Compass className="w-7 h-7" />}
              title="Atlas em branco"
              action={
                <>
                  <button
                    type="button"
                    onClick={() => setNewMapOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 shadow-sm transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Novo mapa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => emptyUploadImgRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--wb-border-hairline)] hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Enviar imagem</span>
                  </button>
                </>
              }
            />
          </div>
        ) : viewMode === '3d' ? (
          <div className="relative flex-1 overflow-hidden bg-[var(--bg-app)]">
            <MapGlobe3D
              map={activeMap}
              pins={visiblePins.map((pin) => ({
                pin,
                displayLabel: pin.label,
                color: pin.color || PIN_COLORS[pin.category] || '#1D4ED8',
                isChildMap: Boolean(pin.childMapId),
              }))}
              selectedPinId={selectedPinId}
              darkMode={darkMode}
              showGrid={showGrid}
              showLabels={showLabels}
              showRoutes={showRoutes}
              filteredDrawing={filteredDrawing}
              visibleRoutes={visibleRoutes}
              onSelectPin={(pinId) => {
                setSelectedPinId(pinId);
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setMobileInspectorOpen(true);
                }
              }}
              onSwitchTo2D={() => setViewMode('2d')}
            />
          </div>
        ) : (
          <div
            data-testid="map-viewport"
            {...touchPinchPan.touchHandlers}
            onMouseMove={handleViewportMouseMove}
            onMouseUp={handleViewportMouseUp}
            onMouseLeave={handleViewportMouseUp}
            onWheel={(e) => {
              e.preventDefault();
              const clamped = Math.max(-80, Math.min(80, e.deltaY));
              const factor = Math.exp(-clamped * 0.0015);
              setZoom((z) => Math.max(0.7, Math.min(2.8, +(z * factor).toFixed(3))));
            }}
            className={`relative flex-1 overflow-hidden bg-[var(--bg-app)] flex items-center justify-center touch-none ${
              tool === 'add_pin' || tool === 'measure' || (tool === 'draw' && drawSubTool !== 'erase')
                ? 'cursor-crosshair'
                : tool === 'draw' && drawSubTool === 'erase'
                ? 'cursor-pointer'
                : panning
                ? 'cursor-grabbing'
                : 'cursor-grab'
            }`}
          >
            {tool === 'measure' && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[calc(100%-1.5rem)]">
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-3 py-1.5 text-xs bg-[var(--bg-surface-elevated)]/95 backdrop-blur-md border border-[var(--wb-border-hairline)] text-[var(--text-primary)] rounded-xl shadow-[var(--shadow-elevated)]">
                  <Ruler className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                  <span className="font-mono tabular-nums font-semibold text-[var(--accent-primary)]">
                    {activeRulerDistance} {activeMap.scaleUnit}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    ({measurePoints.length === 0 ? 'clique 2 pts' : `${measurePoints.length} pts`})
                  </span>
                  <div className="flex items-center gap-1 pl-2 border-l border-[var(--wb-border-hairline)]">
                    <span className="hidden sm:inline text-[10px] text-[var(--text-secondary)]">
                      Escala/10%:
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={activeMap.scaleFactor}
                      aria-label="Escala por 10% do mapa"
                      onChange={(e) => {
                        const nextScale = Math.max(1, Number(e.target.value) || 1);
                        onUpdateMap(activeMap.id, (m) => ({ ...m, scaleFactor: nextScale }));
                      }}
                      className="wb-input-tonal w-12 sm:w-14 px-1.5 py-0.5 text-[11px] font-mono rounded-md"
                    />
                    <input
                      type="text"
                      value={activeMap.scaleUnit}
                      aria-label="Unidade de escala"
                      onChange={(e) =>
                        onUpdateMap(activeMap.id, (m) => ({
                          ...m,
                          scaleUnit: e.target.value || 'Km',
                        }))
                      }
                      className="wb-input-tonal w-11 sm:w-14 px-1.5 py-0.5 text-[11px] rounded-md"
                    />
                  </div>
                  {measurePoints.length >= 2 && (
                    <>
                      <input
                        type="text"
                        value={routeName}
                        onChange={(e) => setRouteName(e.target.value)}
                        placeholder="Nome da rota..."
                        className="wb-input-tonal px-2 py-1 text-xs rounded-md w-28 sm:w-32"
                      />
                      <select
                        value={routeKind}
                        onChange={(e) => setRouteKind(e.target.value as MapRoute['kind'])}
                        className="wb-input-tonal px-2 py-1 text-xs rounded-md"
                      >
                        <option value="maritima" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                          Marítima
                        </option>
                        <option value="terrestre" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                          Terrestre
                        </option>
                        <option value="fronteira" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                          Fronteira
                        </option>
                      </select>
                      <button
                        type="button"
                        onClick={saveMeasuredRoute}
                        className="px-2.5 py-1 text-xs font-medium bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Salvar rota
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMeasurePoints([]);
                      setMeasureHoverPos(null);
                      setTool('explore');
                    }}
                    className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-1 cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>

                {travelEstimates && activeRulerDistance > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3 py-1 rounded-lg bg-[var(--bg-surface-elevated)]/95 backdrop-blur-md border border-[var(--wb-border-hairline)] text-[11px] text-[var(--text-secondary)] shadow-[var(--shadow-elevated)] font-mono tabular-nums">
                    <span>
                      A pé: <strong className="text-[var(--text-primary)]">{travelEstimates.aPe}</strong>
                    </span>
                    <span>
                      Cavalo: <strong className="text-[var(--text-primary)]">{travelEstimates.aCavalo}</strong>
                    </span>
                    <span>
                      Carruagem: <strong className="text-[var(--text-primary)]">{travelEstimates.carruagem}</strong>
                    </span>
                    <span>
                      Navio: <strong className="text-[var(--text-primary)]">{travelEstimates.barco}</strong>
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Pending region label inline popover */}
            {pendingLabel && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = pendingLabel.text.trim();
                  if (clean) {
                    const lbl: MapTextLabel = {
                      id: generateId('ml'),
                      text: clean,
                      x: pendingLabel.x,
                      y: pendingLabel.y,
                      size: elementSize,
                      italic: true,
                    };
                    commitDrawing((cur) => ({ ...cur, labels: [...cur.labels, lbl] }));
                  }
                  setPendingLabel(null);
                }}
                className="absolute top-12 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 p-2 bg-[var(--bg-surface-elevated)] border border-[var(--wb-border-hairline)] rounded-xl shadow-[var(--shadow-elevated)] text-xs"
              >
                <input
                  type="text"
                  autoFocus
                  value={pendingLabel.text}
                  onChange={(e) => setPendingLabel({ ...pendingLabel, text: e.target.value })}
                  placeholder="Nome da região ou mar..."
                  className="wb-input-tonal px-2.5 py-1 text-xs rounded-lg w-48"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 text-xs font-medium bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 rounded-lg cursor-pointer"
                >
                  Colocar
                </button>
                <AccessibleTooltip content="Cancelar rótulo">
                  <button
                    type="button"
                    onClick={() => setPendingLabel(null)}
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label="Cancelar rótulo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </form>
            )}

            {/* Transformed Map Stage */}
            <div
              ref={stageRef}
              onMouseDown={handleStageMouseDown}
              onContextMenu={handleStageContextMenu}
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
              className="relative w-[92%] max-w-[1040px] aspect-[1200/760] shadow-xl rounded-sm overflow-visible transition-transform duration-75"
            >
              <div className="absolute inset-0 rounded-sm overflow-hidden">
                {activeMap.imageUrl ? (
                  <img
                    src={activeMap.imageUrl}
                    alt={activeMap.name}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover select-none"
                  />
                ) : (
                  <MapArtworkSvg
                    svgId={`map-svg-${activeMap.id}`}
                    preset={activeMap.preset}
                    showGrid={showGrid}
                    darkMode={darkMode}
                    scaleUnit={activeMap.scaleUnit}
                    scaleFactor={activeMap.scaleFactor}
                    showCompass={settings.maps.showCompass}
                    showScaleBar={settings.maps.showScaleBar}
                    drawing={filteredDrawing}
                    liveShape={
                      livePoints
                        ? { kind: terrainKind, points: livePoints, closed: activeTerrainMeta.closed }
                        : null
                    }
                    eraserActive={tool === 'draw' && drawSubTool === 'erase'}
                    onEraseShape={(id) =>
                      commitDrawing((cur) => ({
                        ...cur,
                        shapes: cur.shapes.filter((s) => s.id !== id),
                      }))
                    }
                    onEraseStamp={(id) =>
                      commitDrawing((cur) => ({
                        ...cur,
                        stamps: cur.stamps.filter((s) => s.id !== id),
                      }))
                    }
                    onEraseLabel={(id) =>
                      commitDrawing((cur) => ({
                        ...cur,
                        labels: cur.labels.filter((l) => l.id !== id),
                      }))
                    }
                  />
                )}
              </div>

              {/* Saved Routes + Live Measurement Overlay */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {visibleRoutes.map((rt) => {
                  const pts = rt.points.map((p) => `${p.x},${p.y}`).join(' ');
                  return (
                    <polyline
                      key={rt.id}
                      points={pts}
                      fill="none"
                      stroke={
                        rt.kind === 'maritima'
                          ? '#1D4ED8'
                          : rt.kind === 'terrestre'
                          ? '#B45309'
                          : '#B91C1C'
                      }
                      strokeWidth="0.42"
                      strokeDasharray={rt.kind === 'maritima' ? '1.2 0.8' : rt.kind === 'fronteira' ? '2 1' : undefined}
                      opacity="0.85"
                    />
                  );
                })}

                {measurePoints.length > 0 && (
                  <>
                    <polyline
                      points={measurePoints.map((p) => `${p.x},${p.y}`).join(' ')}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="0.55"
                      strokeDasharray="1.2 0.7"
                    />
                    {tool === 'measure' && measureHoverPos && (
                      <line
                        x1={measurePoints[measurePoints.length - 1].x}
                        y1={measurePoints[measurePoints.length - 1].y}
                        x2={measureHoverPos.x}
                        y2={measureHoverPos.y}
                        stroke="#F59E0B"
                        strokeWidth="0.45"
                        strokeDasharray="1 0.8"
                        opacity="0.7"
                      />
                    )}
                    {measurePoints.map((p, idx) => (
                      <circle
                        key={idx}
                        cx={p.x}
                        cy={p.y}
                        r="0.75"
                        fill="#F59E0B"
                        stroke="#0B111A"
                        strokeWidth="0.22"
                      />
                    ))}
                  </>
                )}
              </svg>

              {/* Live Ruler Distance Tooltip on the line */}
              {tool === 'measure' && measurePoints.length > 0 && (() => {
                const activePts =
                  measurePoints.length >= 2
                    ? measurePoints
                    : measureHoverPos
                    ? [measurePoints[0], measureHoverPos]
                    : null;
                if (!activePts || activePts.length < 2) return null;
                const a = activePts[activePts.length - 2];
                const b = activePts[activePts.length - 1];
                const midX = (a.x + b.x) / 2;
                const midY = (a.y + b.y) / 2;
                const dist = computeRouteDistance(activePts, activeMap.scaleFactor);
                return (
                  <div
                    style={{
                      left: `${midX}%`,
                      top: `${midY}%`,
                      transform: `translate(-50%, -130%) scale(${1 / Math.sqrt(zoom)})`,
                    }}
                    className="absolute z-30 pointer-events-none px-2 py-0.5 rounded-md bg-[var(--bg-surface-elevated)]/95 border border-amber-400/60 text-amber-400 font-mono text-[11px] font-semibold shadow-lg whitespace-nowrap"
                  >
                    {dist} {activeMap.scaleUnit}
                  </div>
                );
              })()}

              {/* Interactive Pins + Hover Popover Preview Card */}
              {visiblePins.map((pin) => {
                const isSelected = pin.id === selectedPinId;
                const isHovered = pin.id === hoveredPinId && !draggingPinId && tool !== 'draw';
                const bg = pin.color || PIN_COLORS[pin.category] || '#1D4ED8';
                const linkedNote = pin.linkedNoteId
                  ? notes.find((n) => n.id === pin.linkedNoteId) || null
                  : null;
                const linkedLocation = pin.linkedLocationId
                  ? locations.find((l) => l.id === pin.linkedLocationId) || null
                  : null;
                const targetBibleId = pin.linkedBibleEntryId || pin.linkedLocationId;
                const linkedBible = targetBibleId
                  ? bibleEntries.find((b) => b.id === targetBibleId) || null
                  : null;
                const childMap = pin.childMapId
                  ? maps.find((m) => m.id === pin.childMapId) || null
                  : null;
                const galleryThumb =
                  pin.linkedImageUrl ||
                  (pin.linkedGalleryItemId
                    ? galleryItems.find((g) => g.id === pin.linkedGalleryItemId)?.thumbDataUrl
                    : undefined);
                const excerpt =
                  linkedLocation?.summary?.trim() ||
                  linkedBible?.summary?.trim() ||
                  linkedNote?.summary?.trim() ||
                  linkedNote?.blocks.find((blk) => blk.content.trim())?.content.trim() ||
                  pin.description.trim() ||
                  'Sem descrição cadastrada.';
                const pinTags = linkedNote?.supertags || [];

                return (
                  <div
                    key={pin.id}
                    onMouseEnter={() => setHoveredPinId(pin.id)}
                    onMouseLeave={() =>
                      setHoveredPinId((cur) => (cur === pin.id ? null : cur))
                    }
                    style={{
                      left: `${pin.x}%`,
                      top: `${pin.y}%`,
                      transform: `translate(-50%, -50%) scale(${1 / Math.sqrt(zoom)})`,
                      pointerEvents: tool === 'draw' ? 'none' : 'auto',
                      opacity: tool === 'draw' ? 0.55 : 1,
                    }}
                    className={`group absolute flex flex-col items-center ${
                      isHovered ? 'z-30' : 'z-10'
                    }`}
                  >
                    {/* Editorial Smart Pin Preview Card (edge-aware placement) */}
                    {isHovered && (
                      <div
                        role="tooltip"
                        className={`absolute ${
                          pin.y < 32 ? 'top-full mt-2.5' : 'bottom-full mb-2.5'
                        } w-64 rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)]/98 shadow-[var(--shadow-elevated)] overflow-hidden text-left backdrop-blur-md`}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        {(linkedBible?.coverImage || galleryThumb) && (
                          <div className="relative h-24 w-full overflow-hidden">
                            <img
                              src={linkedBible?.coverImage || galleryThumb || ''}
                              alt={pin.label}
                              className="w-full h-full object-cover"
                            />
                            <div
                              className="absolute inset-0 pointer-events-none"
                              style={{ background: 'var(--wb-scrim)' }}
                            />
                            <span
                              style={{ backgroundColor: bg }}
                              className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-[0.08em] text-white shadow-sm"
                            >
                              {PIN_CATEGORY_LABELS[pin.category]}
                            </span>
                          </div>
                        )}
                        <div className="p-3 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-editorial text-sm font-semibold text-[var(--text-primary)] truncate">
                                {pin.label}
                              </div>
                              <div className="text-[10px] text-[var(--text-secondary)] truncate">
                                {pin.region || 'Região indefinida'} ·{' '}
                                {PIN_CATEGORY_LABELS[pin.category]}
                              </div>
                            </div>
                            {!(linkedBible?.coverImage || galleryThumb) && (
                              <span
                                style={{ backgroundColor: bg }}
                                className="w-2.5 h-2.5 rounded-full shrink-0 mt-1"
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] line-clamp-3 leading-relaxed">
                            {linkedBible?.summary?.trim() || excerpt}
                          </p>
                          {pinTags.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {pinTags.slice(0, 4).map((tg) => (
                                <span
                                  key={tg}
                                  className="px-1.5 py-0.5 rounded bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] text-[10px] font-mono"
                                >
                                  #{tg}
                                </span>
                              ))}
                            </div>
                          )}
                          {childMap && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMapId(childMap.id);
                                setSelectedPinId(null);
                                setZoom(1);
                                setPan({ x: 0, y: 0 });
                              }}
                              className="w-full mt-1 pt-1.5 border-t border-[var(--wb-border-hairline)] inline-flex items-center justify-between text-[11px] font-medium text-emerald-500 dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              <span>Abrir submapa: {childMap.name}</span>
                              <ArrowUpRight className="w-3 h-3 shrink-0" />
                            </button>
                          )}
                          {(linkedLocation || linkedBible) && onOpenLocationOrBible && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (linkedLocation) onOpenLocationOrBible('location', linkedLocation.id);
                                else if (linkedBible) onOpenLocationOrBible('bible', linkedBible.id);
                              }}
                              className="w-full pt-1 border-t border-[var(--wb-border-hairline)] inline-flex items-center justify-between text-[11px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                            >
                              <span>
                                Abrir {linkedLocation ? `Local: ${linkedLocation.name}` : `Bíblia: ${linkedBible?.title}`}
                              </span>
                              <BookOpen className="w-3 h-3 shrink-0" />
                            </button>
                          )}
                          {linkedNote && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectNote(linkedNote.id);
                              }}
                              className="w-full pt-1 border-t border-[var(--wb-border-hairline)] inline-flex items-center justify-between text-[11px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                            >
                              <span>Abrir nota: {linkedNote.title}</span>
                              <ArrowUpRight className="w-3 h-3 shrink-0" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      aria-label={`Pino ${pin.label}`}
                      onContextMenu={(e) => handlePinContextMenu(e, pin)}
                      onMouseDown={(e) => {
                        if (tool === 'draw') return;
                        e.stopPropagation();
                        if (tool !== 'explore' || e.button !== 0) return;
                        setSelectedPinId(pin.id);
                        setDraggingPinId(pin.id);
                      }}
                      onClick={(e) => {
                        if (tool === 'draw') return;
                        e.stopPropagation();
                        setSelectedPinId(pin.id);
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                          setMobileInspectorOpen(true);
                        }
                      }}
                      onDoubleClick={(e) => {
                        if (tool === 'draw') return;
                        e.stopPropagation();
                        if (pin.childMapId) {
                          setActiveMapId(pin.childMapId);
                          setSelectedPinId(null);
                          setZoom(1);
                          setPan({ x: 0, y: 0 });
                        } else if ((pin.linkedBibleEntryId || pin.linkedLocationId) && onOpenLocationOrBible) {
                          onOpenLocationOrBible('bible', (pin.linkedBibleEntryId || pin.linkedLocationId)!);
                        } else if (pin.linkedNoteId) {
                          onSelectNote(pin.linkedNoteId);
                        }
                      }}
                      className="flex flex-col items-center focus:outline-none cursor-pointer"
                    >
                      <span
                        style={{ backgroundColor: bg }}
                        className={`w-7 h-7 rounded-full flex items-center justify-center border-2 border-[var(--bg-surface)] shadow-md transition-transform ${
                          isSelected ? 'scale-125 ring-2 ring-[var(--accent-primary)]' : 'group-hover:scale-110'
                        } ${pin.childMapId ? 'ring-2 ring-emerald-400/70' : ''}`}
                      >
                        <PinGlyph category={pin.category} />
                      </span>
                      {showLabels && (
                        <span
                          className={`mt-1 px-1.5 py-0.5 text-[11px] font-medium rounded-md whitespace-nowrap shadow-xs ${
                            isSelected
                              ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                              : 'bg-[var(--bg-surface-elevated)]/92 text-[var(--text-primary)] border border-[var(--wb-border-hairline)]'
                          }`}
                        >
                          {pin.label}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Bottom Floating Zoom Controls */}
            <div className="absolute bottom-4 left-4 z-20 flex items-center gap-0.5 p-1 bg-[var(--bg-surface-elevated)]/95 backdrop-blur-md border border-[var(--wb-border-hairline)] rounded-xl shadow-[var(--shadow-elevated)]">
              <AccessibleTooltip content="Afastar mapa">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.2).toFixed(2)))}
                  aria-label="Afastar mapa"
                  className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <span className="text-[11px] font-mono tabular-nums px-1.5 text-[var(--text-primary)]">
                {Math.round(zoom * 100)}%
              </span>
              <AccessibleTooltip content="Aproximar mapa">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.8, +(z + 0.2).toFixed(2)))}
                  aria-label="Aproximar mapa"
                  className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Ajustar à tela">
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  aria-label="Centralizar mapa"
                  className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-lg transition-colors cursor-pointer"
                >
                  <Maximize className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>
          </div>
        )}

        {/* Desktop Right Side Pin & Routes Inspector */}
        {hasDesktopInspectorContent && (
          <aside
            aria-label="Inspetor do mapa"
            className="hidden lg:flex flex-col w-[300px] shrink-0 border-l border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] overflow-y-auto p-3.5 space-y-3.5"
          >
            {inspectorContent}
          </aside>
        )}
      </div>

      {/* Mobile / Tablet Inspector Bottom Sheet (< lg) */}
      {activeMap && (
        <div className="lg:hidden">
          <WbBottomSheet
            open={mobileInspectorOpen}
            onClose={() => setMobileInspectorOpen(false)}
            title={selectedPin ? selectedPin.label : activeMap.name}
            subtitle={
              selectedPin
                ? `${PIN_CATEGORY_LABELS[selectedPin.category]}${selectedPin.region ? ` · ${selectedPin.region}` : ''}`
                : `${activeMap.pins.length} ${activeMap.pins.length === 1 ? 'local' : 'locais'} · ${activeMap.routes.length} ${activeMap.routes.length === 1 ? 'rota' : 'rotas'}`
            }
          >
            <div className="p-3.5 space-y-3.5">{inspectorContent}</div>
          </WbBottomSheet>
        </div>
      )}

      {/* Create New Map Modal */}
      {newMapOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/50 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setNewMapOpen(false);
          }}
        >
          <form
            onSubmit={handleCreateMapSubmit}
            role="dialog"
            aria-modal="true"
            aria-label="Criar novo mapa"
            className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--wb-border-hairline)] rounded-2xl shadow-[var(--shadow-elevated)] p-6 space-y-4 text-[var(--text-primary)]"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-editorial text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                Novo mapa no atlas
              </h2>
              <AccessibleTooltip content="Fechar">
                <button
                  type="button"
                  onClick={() => setNewMapOpen(false)}
                  aria-label="Fechar"
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
            </div>

            <div className="space-y-1">
              <label htmlFor="nm-name" className="block text-xs font-medium text-[var(--text-secondary)]">
                Nome da carta
              </label>
              <input
                id="nm-name"
                type="text"
                autoFocus
                value={newMapName}
                onChange={(e) => {
                  setNewMapName(e.target.value);
                  setMapError('');
                }}
                placeholder="Ex.: Continente de Alvor"
                className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl"
              />
              {mapError && <p className="text-xs text-rose-500 dark:text-rose-400">{mapError}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="nm-sub" className="block text-xs font-medium text-[var(--text-secondary)]">
                Subtítulo
              </label>
              <input
                id="nm-sub"
                type="text"
                value={newMapSub}
                onChange={(e) => setNewMapSub(e.target.value)}
                placeholder="Ex.: Fronteiras do século III"
                className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="nm-preset" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Base cartográfica
                </label>
                <select
                  id="nm-preset"
                  value={newMapPreset}
                  onChange={(e) => {
                    const next = e.target.value as MapPreset;
                    setNewMapPreset(next);
                    setNewMapIsWorld(next === 'world');
                  }}
                  className="wb-input-tonal w-full px-2.5 py-2 text-xs rounded-xl"
                >
                  <option value="world" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    Mapa-Múndi (Globo 3D)
                  </option>
                  <option value="blank" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    Folha em branco (desenhar)
                  </option>
                  <option value="continent" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    Continente base
                  </option>
                  <option value="archipelago" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    Arquipélago base
                  </option>
                  <option value="citadel" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                    Planta urbana / Cidadela
                  </option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="nm-pal" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Estilo de papel
                </label>
                <select
                  id="nm-pal"
                  value={newMapPalette}
                  onChange={(e) => setNewMapPalette(e.target.value as MapPalette)}
                  className="wb-input-tonal w-full px-2.5 py-2 text-xs rounded-xl"
                >
                  {PALETTE_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Ou enviar imagem própria (opcional)
              </span>
              <label className="flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--wb-input-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{newMapImage ? 'Imagem carregada' : 'Escolher arquivo de imagem'}</span>
                <input type="file" accept="image/*" onChange={handleUploadNewImage} className="hidden" />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="nm-scale" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Escala (por 10% larg.)
                </label>
                <input
                  id="nm-scale"
                  type="number"
                  value={newMapScale}
                  onChange={(e) => setNewMapScale(e.target.value)}
                  className="wb-input-tonal w-full px-3 py-1.5 text-xs font-mono rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="nm-unit" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Unidade
                </label>
                <input
                  id="nm-unit"
                  type="text"
                  value={newMapUnit}
                  onChange={(e) => setNewMapUnit(e.target.value)}
                  className="wb-input-tonal w-full px-3 py-1.5 text-xs rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--wb-border-hairline)]">
              <button
                type="button"
                onClick={() => setNewMapOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 rounded-xl shadow-sm transition-all cursor-pointer"
              >
                Criar mapa
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
