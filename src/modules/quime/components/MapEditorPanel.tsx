import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BrickWall,
  DoorOpen,
  Download,
  Eraser,
  Feather,
  Flame,
  Grid2x2,
  Layers,
  MapPin,
  MousePointer,
  Package,
  Paintbrush,
  Pipette,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trees,
  Undo2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { normalizeHue, normalizeRotation } from '../hueCache';
import { ACTION_DEFAULT_LABELS, isPortalTargetValid } from '../mapIntegrity';
import { MINIGAME_REGISTRY } from '../minigames/MinigameHostModal';
import { resolveTilesetPreviewUrl } from '../mzAssets';
import { AVAILABLE_TILESETS } from '../storage';
import type {
  Direction,
  EditorLayer,
  LiteraryCharacterSummary,
  MapInteractable,
  MapLightObject,
  MapNpcSpawn,
  MapPortal,
  MapPropInstance,
  MinigameId,
  ObjectActionKind,
  PlayerAppearance,
  QuimeEditorState,
  QuimeMapData,
  TileSelection,
  TimeOfDay,
} from '../types';
import { HueShiftControl } from './HueShiftControl';
import { CharacterAppearanceStudio } from './MzPickers';
import { PixelIconButton, PixelMinigameIcon } from './PixelUi';

const LAYER_ICONS: ReadonlyArray<{
  id: EditorLayer;
  label: string;
  render: () => React.ReactNode;
}> = [
  { id: 'ground', label: 'Camada: Chão', render: () => <Grid2x2 className="w-[14px] h-[14px]" strokeWidth={2} /> },
  { id: 'groundDetails', label: 'Camada: Detalhes de Chão', render: () => <Sparkles className="w-[14px] h-[14px]" strokeWidth={2} /> },
  { id: 'propsYSort', label: 'Camada: Objetos Y-Sort', render: () => <Trees className="w-[14px] h-[14px]" strokeWidth={2} /> },
  { id: 'lights', label: 'Camada: Fontes de Luz', render: () => <Flame className="w-[14px] h-[14px]" strokeWidth={2} /> },
  { id: 'overhead', label: 'Camada: Acima do Jogador', render: () => <Layers className="w-[14px] h-[14px]" strokeWidth={2} /> },
  { id: 'collisions', label: 'Camada: Colisões', render: () => <ShieldAlert className="w-[14px] h-[14px]" strokeWidth={2} /> },
  { id: 'portals', label: 'Camada: Portais', render: () => <DoorOpen className="w-[14px] h-[14px]" strokeWidth={2} /> },
];

export interface MapEditorPanelProps {
  maps: QuimeMapData[];
  currentMap: QuimeMapData;
  editor: QuimeEditorState;
  canUndo: boolean;
  player: PlayerAppearance;
  literaryCharacters: LiteraryCharacterSummary[];
  npcAssignments: Record<string, string>;
  onClose: () => void;
  onSelectMap: (mapId: string) => void;
  onCreateMap: (name: string, w: number, h: number, isIndoor: boolean) => void;
  onDeleteMap: (mapId: string) => void;
  onResizeMap: (w: number, h: number) => void;
  onSolidifyAllProps: () => void;
  onUpdateProp: (propId: string, patch: Partial<MapPropInstance>) => void;
  onDeleteProp: (propId: string) => void;
  onBindPropMinigame: (prop: MapPropInstance, gameId: MinigameId | null) => void;
  onBindPropAction: (prop: MapPropInstance, action: ObjectActionKind) => void;
  onBindPropDescription: (prop: MapPropInstance, text: string) => void;
  onUpdateLight: (lightId: string, patch: Partial<MapLightObject>) => void;
  onDeleteLight: (lightId: string) => void;
  onUpdatePortal: (portalId: string, patch: Partial<MapPortal>) => void;
  onDeletePortal: (portalId: string) => void;
  onCreateReturnPortal: (portal: MapPortal) => void;
  onUpdateInteractable: (id: string, patch: Partial<MapInteractable>) => void;
  onDeleteInteractable: (id: string) => void;
  onChangeEditor: (patch: Partial<QuimeEditorState>) => void;
  onUndo: () => void;
  onExportMap: () => void;
  onImportMap: (file: File) => void;
  onExportPackage: () => void;
  onResetDefaults: () => void;
  onUpdatePlayer: (next: PlayerAppearance) => void;
  onAddNpc: () => void;
  onUpdateNpc: (npcId: string, patch: Partial<MapNpcSpawn>) => void;
  onDeleteNpc: (npcId: string) => void;
  onAssignLiterary: (npcId: string, charId: string) => void;
}

function PropSpriteThumb({ prop }: { prop: MapPropInstance }) {
  const spec = AVAILABLE_TILESETS.find((t) => t.id === prop.sheet);
  if (!spec) return null;
  const activeHue = normalizeHue(prop.hue);
  const previewUrl = resolveTilesetPreviewUrl(spec);
  return (
    <div className="w-12 h-12 p-1 quime-pixel-slot flex items-center justify-center overflow-hidden shrink-0">
      <div
        style={{
          width: `${prop.tw * 48}px`,
          height: `${prop.th * 48}px`,
          backgroundImage: previewUrl ? `url(${previewUrl})` : undefined,
          backgroundPosition: `-${prop.tx * 48}px -${prop.ty * 48}px`,
          backgroundSize: `${spec.cols * 48}px ${spec.rows * 48}px`,
          imageRendering: 'pixelated',
          transform: `scale(${Math.min(1, 40 / Math.max(prop.tw * 48, prop.th * 48))})`,
          transformOrigin: 'center',
          filter: activeHue ? `hue-rotate(${activeHue}deg)` : undefined,
        }}
      />
    </div>
  );
}

function TilesetPalette({
  selection,
  onSelect,
}: {
  selection: TileSelection;
  onSelect: (next: TileSelection) => void;
}) {
  const [dragStart, setDragStart] = useState<{ tx: number; ty: number } | null>(null);
  const spec = AVAILABLE_TILESETS.find((t) => t.id === selection.sheet) ?? AVAILABLE_TILESETS[0];

  const getCellFromEvent = (e: React.PointerEvent<HTMLDivElement>): { tx: number; ty: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cellW = rect.width / spec.cols;
    const cellH = rect.height / spec.rows;
    const tx = Math.max(0, Math.min(spec.cols - 1, Math.floor((e.clientX - rect.left) / cellW)));
    const ty = Math.max(0, Math.min(spec.rows - 1, Math.floor((e.clientY - rect.top) / cellH)));
    return { tx, ty };
  };

  const applyDrag = (a: { tx: number; ty: number }, b: { tx: number; ty: number }) => {
    const minX = Math.min(a.tx, b.tx);
    const minY = Math.min(a.ty, b.ty);
    const maxX = Math.max(a.tx, b.tx);
    const maxY = Math.max(a.ty, b.ty);
    onSelect({
      sheet: spec.id,
      tx: minX,
      ty: minY,
      tw: maxX - minX + 1,
      th: maxY - minY + 1,
      hue: selection.hue,
    });
  };

  const isSelectedSheet = selection.sheet === spec.id;
  const activeHue = normalizeHue(selection.hue);
  const previewUrl = resolveTilesetPreviewUrl(spec);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-6 gap-1">
        {AVAILABLE_TILESETS.map((ts) => {
          const active = selection.sheet === ts.id;
          const shortCode = ts.id
            .replace('Outside_', 'E·')
            .replace('Inside_', 'I·')
            .replace('Fazbear_', 'F·');
          return (
            <button
              key={ts.id}
              type="button"
              aria-label={`Tileset ${ts.id}`}
              onClick={() => onSelect({ sheet: ts.id, tx: 0, ty: 0, tw: 1, th: 1, hue: selection.hue })}
              className={`h-6 text-[9px] font-bold cursor-pointer ${
                active ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              {shortCode}
            </button>
          );
        })}
      </div>

      <div className="quime-pixel-slot overflow-auto max-h-[250px] p-1">
        <div
          className="relative select-none touch-none cursor-crosshair"
          style={{ width: `${spec.cols * 24}px`, height: `${spec.rows * 24}px` }}
          onPointerDown={(e) => {
            const cell = getCellFromEvent(e);
            setDragStart(cell);
            applyDrag(cell, cell);
          }}
          onPointerMove={(e) => {
            if (!dragStart) return;
            applyDrag(dragStart, getCellFromEvent(e));
          }}
          onPointerUp={() => setDragStart(null)}
          onPointerLeave={() => setDragStart(null)}
        >
          <img
            src={previewUrl || spec.path}
            alt={spec.id}
            draggable={false}
            className="w-full h-full block pointer-events-none"
            style={{
              imageRendering: 'pixelated',
              filter: activeHue ? `hue-rotate(${activeHue}deg)` : undefined,
            }}
          />
          {isSelectedSheet && (
            <div
              className="pointer-events-none absolute border-2 border-emerald-400 bg-emerald-400/20"
              style={{
                left: `${selection.tx * 24}px`,
                top: `${selection.ty * 24}px`,
                width: `${selection.tw * 24}px`,
                height: `${selection.th * 24}px`,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function MapEditorPanel({
  maps,
  currentMap,
  editor,
  canUndo,
  player,
  literaryCharacters,
  npcAssignments,
  onClose,
  onSelectMap,
  onCreateMap,
  onDeleteMap,
  onResizeMap,
  onSolidifyAllProps,
  onUpdateProp,
  onDeleteProp,
  onBindPropMinigame,
  onBindPropAction,
  onBindPropDescription,
  onUpdateLight,
  onDeleteLight,
  onUpdatePortal,
  onDeletePortal,
  onCreateReturnPortal,
  onDeleteInteractable,
  onChangeEditor,
  onUndo,
  onExportMap,
  onImportMap,
  onExportPackage,
  onResetDefaults,
  onUpdatePlayer,
  onAddNpc,
  onUpdateNpc,
  onDeleteNpc,
  onAssignLiterary,
}: MapEditorPanelProps) {
  const [tab, setTab] = useState<'mapa' | 'personagens'>('mapa');
  const [selectedEntity, setSelectedEntity] = useState<'player' | string>('player');
  const [dialogueTime, setDialogueTime] = useState<TimeOfDay>('manha');
  const [gridW, setGridW] = useState(currentMap.width);
  const [gridH, setGridH] = useState(currentMap.height);
  const [newMapName, setNewMapName] = useState('');
  const [creatingMap, setCreatingMap] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedNpc =
    selectedEntity === 'player'
      ? null
      : currentMap.npcs.find((n) => n.id === selectedEntity) ?? null;

  const selectedProp = editor.selectedPropId
    ? currentMap.propsYSort.find((p) => p.id === editor.selectedPropId) ?? null
    : null;

  const linkedInteractable = selectedProp
    ? (currentMap.interactables ?? []).find(
        (i) =>
          i.linkedPropId === selectedProp.id ||
          (Math.abs(i.tx - (selectedProp.x + selectedProp.tw * 0.5)) < 0.8 &&
            Math.abs(i.ty - (selectedProp.y + selectedProp.th * 0.5)) < 0.8)
      ) ?? null
    : null;

  const selectedLight = editor.selectedLightId
    ? (currentMap.lights ?? []).find((l) => l.id === editor.selectedLightId) ?? null
    : null;

  return (
    <aside
      className="quime-pixel-root w-[304px] max-w-[92vw] h-full shrink-0 quime-pixel-panel flex flex-col z-30 text-amber-50"
      aria-label="Editor Visual de Quimê"
      data-testid="quime-editor-panel"
    >
      {/* Visual Top Bar (Icon Tabs + Close) */}
      <div className="h-11 px-2.5 border-b-2 border-[#090705] bg-[#120d0a] flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <PixelIconButton
            label="Editor de Mapa e Objetos"
            active={tab === 'mapa'}
            size="sm"
            onClick={() => setTab('mapa')}
          >
            <Grid2x2 className="w-[14px] h-[14px]" strokeWidth={2} />
          </PixelIconButton>
          <PixelIconButton
            label="Criador de Personagens e NPCs"
            active={tab === 'personagens'}
            size="sm"
            onClick={() => setTab('personagens')}
          >
            <Users className="w-[14px] h-[14px]" strokeWidth={2} />
          </PixelIconButton>
        </div>

        <PixelIconButton
          label="Fechar editor"
          size="sm"
          tooltipSide="left"
          onClick={onClose}
        >
          <X className="w-[14px] h-[14px]" strokeWidth={2} />
        </PixelIconButton>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 flex flex-col gap-2.5 text-xs">
        {tab === 'mapa' ? (
          <>
            {/* Map chips + Create / Delete */}
            <div className="flex items-center gap-1 flex-wrap">
              {maps.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelectMap(m.id);
                    setGridW(m.width);
                    setGridH(m.height);
                  }}
                  className={`px-2 h-7 text-[10px] font-bold uppercase cursor-pointer truncate max-w-[116px] ${
                    m.id === currentMap.id
                      ? 'quime-pixel-btn quime-pixel-btn-active'
                      : 'quime-pixel-btn'
                  }`}
                >
                  {m.name}
                </button>
              ))}
              {!currentMap.id.startsWith('house:') && (
                <PixelIconButton
                  label="Novo mapa"
                  active={creatingMap}
                  size="sm"
                  onClick={() => setCreatingMap((v) => !v)}
                >
                  <Plus className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
              )}
              {maps.length > 1 && !currentMap.id.startsWith('house:') && (
                <PixelIconButton
                  label="Excluir mapa atual"
                  danger
                  size="sm"
                  onClick={() => onDeleteMap(currentMap.id)}
                >
                  <Trash2 className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
              )}
            </div>

            {creatingMap && (
              <div className="p-2 quime-pixel-panel-dark flex flex-col gap-1.5">
                <input
                  type="text"
                  value={newMapName}
                  onChange={(e) => setNewMapName(e.target.value)}
                  placeholder="NOME DO MAPA"
                  className="h-7 px-2 quime-pixel-input"
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onCreateMap(newMapName || 'Novo Mapa', 24, 16, false);
                      setNewMapName('');
                      setCreatingMap(false);
                    }}
                    className="flex-1 h-7 quime-pixel-btn quime-pixel-btn-active text-[10px] font-bold cursor-pointer"
                  >
                    EXT
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateMap(newMapName || 'Interior', 14, 10, true);
                      setNewMapName('');
                      setCreatingMap(false);
                    }}
                    className="flex-1 h-7 quime-pixel-btn text-[10px] font-bold cursor-pointer"
                  >
                    INT
                  </button>
                </div>
              </div>
            )}

            {/* Icon-only Layer Selector */}
            <div className="grid grid-cols-7 gap-1 p-1 quime-pixel-panel-dark">
              {LAYER_ICONS.map((layer) => (
                <PixelIconButton
                  key={layer.id}
                  label={layer.label}
                  active={editor.layer === layer.id}
                  size="sm"
                  onClick={() =>
                    onChangeEditor({
                      layer: layer.id,
                      placingNpcId: null,
                      selectedLightId: layer.id === 'lights' ? editor.selectedLightId : null,
                    })
                  }
                >
                  {layer.render()}
                </PixelIconButton>
              ))}
            </div>

            {/* Icon-only Tools & File Actions */}
            <div className="flex items-center justify-between gap-1 p-1 quime-pixel-panel-dark">
              <div className="flex items-center gap-1">
                <PixelIconButton
                  label="Selecionar / Arrastar (Shift = livre em pixels)"
                  active={editor.tool === 'select'}
                  size="sm"
                  onClick={() => onChangeEditor({ tool: 'select', placingNpcId: null })}
                >
                  <MousePointer className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
                <PixelIconButton
                  label="Pincel (Shift = livre em pixels)"
                  active={editor.tool === 'brush' && !editor.placingNpcId}
                  size="sm"
                  onClick={() => onChangeEditor({ tool: 'brush', placingNpcId: null })}
                >
                  <Paintbrush className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
                <PixelIconButton
                  label="Borracha"
                  active={editor.tool === 'eraser'}
                  size="sm"
                  onClick={() => onChangeEditor({ tool: 'eraser', placingNpcId: null })}
                >
                  <Eraser className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
                <PixelIconButton
                  label="Conta-gotas"
                  active={editor.tool === 'eyedropper'}
                  size="sm"
                  onClick={() => onChangeEditor({ tool: 'eyedropper', placingNpcId: null })}
                >
                  <Pipette className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
                <PixelIconButton
                  label="Desfazer (Ctrl+Z)"
                  size="sm"
                  disabled={!canUndo}
                  onClick={onUndo}
                >
                  <Undo2 className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
              </div>

              <div className="flex items-center gap-1">
                <PixelIconButton
                  label="Solidificar objetos do mapa"
                  size="sm"
                  onClick={onSolidifyAllProps}
                >
                  <BrickWall className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
                <PixelIconButton label="Exportar mapa (.json)" size="sm" onClick={onExportMap}>
                  <Download className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
                <PixelIconButton
                  label="Importar mapa (.json)"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
                <PixelIconButton label="Exportar pacote" size="sm" onClick={onExportPackage}>
                  <Package className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
                <PixelIconButton label="Restaurar vila oficial" size="sm" onClick={onResetDefaults}>
                  <RotateCcw className="w-[13px] h-[13px]" strokeWidth={2} />
                </PixelIconButton>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportMap(file);
                  e.target.value = '';
                }}
              />
            </div>

            {/* VISUAL INSPECTOR: Selected Prop (Minigame Bind, Solidity, Hue, Description, Delete) */}
            {selectedProp && (
              <div className="p-2 quime-pixel-panel-dark flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <PropSpriteThumb prop={selectedProp} />
                  <div className="flex-1 min-w-0">
                    <div
                      className="text-[10px] font-bold text-emerald-300"
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      X:{Math.round(selectedProp.x * 48)}px Y:{Math.round(selectedProp.y * 48)}px
                    </div>
                    <div className="flex items-center gap-1 mt-1">
                      <PixelIconButton
                        label={selectedProp.collision ? 'Objeto sólido (clique p/ tornar livre)' : 'Objeto livre (clique p/ solidificar)'}
                        active={Boolean(selectedProp.collision)}
                        size="sm"
                        onClick={() =>
                          onUpdateProp(selectedProp.id, {
                            collision: selectedProp.collision
                              ? undefined
                              : {
                                  ox: 8,
                                  oy: Math.max(14, (selectedProp.th - 1) * 48 + 16),
                                  w: Math.max(24, selectedProp.tw * 48 - 16),
                                  h: 24,
                                },
                          })
                        }
                      >
                        {selectedProp.collision ? (
                          <BrickWall className="w-[13px] h-[13px]" strokeWidth={2} />
                        ) : (
                          <Feather className="w-[13px] h-[13px]" strokeWidth={2} />
                        )}
                      </PixelIconButton>
                      <PixelIconButton
                        label="Excluir objeto selecionado"
                        danger
                        size="sm"
                        onClick={() => onDeleteProp(selectedProp.id)}
                      >
                        <Trash2 className="w-[13px] h-[13px]" strokeWidth={2} />
                      </PixelIconButton>
                    </div>
                  </div>
                </div>

                {/* Rotation Control (45° snap buttons + free 0°–360° slider + atalho R) */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Girar -45°"
                    onClick={() =>
                      onUpdateProp(selectedProp.id, {
                        rotation: normalizeRotation((selectedProp.rotation ?? 0) - 45) || undefined,
                      })
                    }
                    className="w-6 h-6 quime-pixel-btn text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    ↺
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={1}
                    value={normalizeRotation(selectedProp.rotation)}
                    aria-label="Rotação do objeto (0 a 360 graus)"
                    onChange={(e) =>
                      onUpdateProp(selectedProp.id, {
                        rotation: normalizeRotation(Number(e.target.value)) || undefined,
                      })
                    }
                    className="flex-1 h-1.5 accent-emerald-400 cursor-pointer"
                  />
                  <button
                    type="button"
                    aria-label="Girar +45°"
                    onClick={() =>
                      onUpdateProp(selectedProp.id, {
                        rotation: normalizeRotation((selectedProp.rotation ?? 0) + 45) || undefined,
                      })
                    }
                    className="w-6 h-6 quime-pixel-btn text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    ↻
                  </button>
                  <span
                    className="text-[9px] font-bold text-amber-200/80 w-7 text-right shrink-0"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {normalizeRotation(selectedProp.rotation)}°
                  </span>
                </div>

                {/* Diegetic Object Action Picker */}
                <div className="grid grid-cols-7 gap-1">
                  {([
                    ['none', '∅'],
                    ['wardrobe', 'GR'],
                    ['bed', 'CM'],
                    ['minigame', 'MG'],
                    ['seat', 'ST'],
                    ['jukebox', '♫'],
                    ['sign', 'PL'],
                  ] as ReadonlyArray<[ObjectActionKind, string]>).map(([act, code]) => {
                    const activeAct: ObjectActionKind =
                      selectedProp.objectAction ??
                      linkedInteractable?.objectAction ??
                      (linkedInteractable?.minigameId ? 'minigame' : 'none');
                    return (
                      <button
                        key={act}
                        type="button"
                        aria-label={`Ação: ${ACTION_DEFAULT_LABELS[act]}`}
                        title={ACTION_DEFAULT_LABELS[act]}
                        onClick={() => onBindPropAction(selectedProp, act)}
                        className={`h-6 text-[9px] font-bold cursor-pointer ${
                          activeAct === act
                            ? 'quime-pixel-btn quime-pixel-btn-active'
                            : 'quime-pixel-btn'
                        }`}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>

                {/* Visual Minigame Icon Attachment Picker */}
                <div className="grid grid-cols-7 gap-1">
                  <PixelIconButton
                    label="Sem minigame vinculado"
                    active={!linkedInteractable?.minigameId}
                    size="sm"
                    onClick={() => onBindPropMinigame(selectedProp, null)}
                  >
                    <PixelMinigameIcon gameId="none" className="w-3.5 h-3.5" />
                  </PixelIconButton>
                  {MINIGAME_REGISTRY.map((g) => (
                    <PixelIconButton
                      key={g.id}
                      label={`Vincular: ${g.title}`}
                      active={linkedInteractable?.minigameId === g.id}
                      size="sm"
                      onClick={() => onBindPropMinigame(selectedProp, g.id)}
                    >
                      <PixelMinigameIcon gameId={g.id} className="w-4 h-4" />
                    </PixelIconButton>
                  ))}
                </div>

                <HueShiftControl
                  hue={selectedProp.hue}
                  onChange={({ hue }) =>
                    onUpdateProp(selectedProp.id, { hue: hue || undefined })
                  }
                />

                {!linkedInteractable?.minigameId && (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={selectedProp.description ?? linkedInteractable?.lines[0] ?? ''}
                      onChange={(e) => onBindPropDescription(selectedProp, e.target.value)}
                      placeholder="DESCRIÇÃO AO INTERAGIR..."
                      aria-label="Descrição do objeto selecionado"
                      className="flex-1 min-w-0 h-7 px-2 quime-pixel-input"
                    />
                    {(selectedProp.description || linkedInteractable?.lines[0]) && (
                      <PixelIconButton
                        label="Remover descrição do objeto"
                        danger
                        size="sm"
                        onClick={() => onBindPropDescription(selectedProp, '')}
                      >
                        <Trash2 className="w-[12px] h-[12px]" strokeWidth={2} />
                      </PixelIconButton>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* VISUAL INSPECTOR: Light Source Category */}
            {(editor.layer === 'lights' || selectedLight) && (
              <div className="p-2 quime-pixel-panel-dark flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-amber-300 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" strokeWidth={2} />
                    LUZES ({(currentMap.lights ?? []).length})
                  </span>
                  {selectedLight && (
                    <PixelIconButton
                      label="Excluir fonte de luz"
                      danger
                      size="sm"
                      onClick={() => onDeleteLight(selectedLight.id)}
                    >
                      <Trash2 className="w-[12px] h-[12px]" strokeWidth={2} />
                    </PixelIconButton>
                  )}
                </div>

                {selectedLight ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-bold uppercase text-amber-200/80 w-10">RAIO</span>
                      <input
                        type="range"
                        min={48}
                        max={220}
                        step={4}
                        value={selectedLight.radius}
                        aria-label="Raio da fonte de luz"
                        onChange={(e) =>
                          onUpdateLight(selectedLight.id, { radius: Number(e.target.value) })
                        }
                        className="flex-1 h-1.5 accent-amber-300 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-bold uppercase text-amber-200/80 w-10">FORÇA</span>
                      <input
                        type="range"
                        min={15}
                        max={85}
                        step={5}
                        value={Math.round((selectedLight.intensity ?? 0.44) * 100)}
                        aria-label="Intensidade da luz"
                        onChange={(e) =>
                          onUpdateLight(selectedLight.id, {
                            intensity: Number(e.target.value) / 100,
                          })
                        }
                        className="flex-1 h-1.5 accent-amber-300 cursor-pointer"
                      />
                    </div>
                    <HueShiftControl
                      hue={selectedLight.hue}
                      onChange={({ hue }) =>
                        onUpdateLight(selectedLight.id, { hue: hue || undefined })
                      }
                    />
                  </>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {(currentMap.lights ?? []).map((l, idx) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => onChangeEditor({ selectedLightId: l.id })}
                        className="px-2 h-6 quime-pixel-btn text-[10px] font-bold cursor-pointer"
                      >
                        L{idx + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tileset Palette + Brush Hue Shift */}
            {editor.layer !== 'portals' && editor.layer !== 'lights' && (
              <>
                {editor.layer !== 'collisions' && !selectedProp && (
                  <HueShiftControl
                    hue={editor.selection.hue}
                    onChange={({ hue }) =>
                      onChangeEditor({
                        selection: { ...editor.selection, hue: hue || undefined },
                      })
                    }
                  />
                )}
                <TilesetPalette
                  selection={editor.selection}
                  onSelect={(sel) =>
                    onChangeEditor({
                      selection: sel,
                      tool: 'brush',
                      placingNpcId: null,
                      selectedPropId: null,
                    })
                  }
                />
              </>
            )}

            {/* Portal Inspector */}
            {editor.layer === 'portals' && (
              <div className="flex flex-col gap-2">
                {(currentMap.portals ?? []).map((portal) => {
                  const allMapsMap = Object.fromEntries(maps.map((m) => [m.id, m]));
                  const check = isPortalTargetValid(portal, allMapsMap);
                  const targetMap = allMapsMap[portal.targetMapId];
                  return (
                    <div
                      key={portal.id}
                      className={`p-2 flex flex-col gap-1.5 ${
                        check.valid ? 'quime-pixel-slot' : 'quime-pixel-btn-danger'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="text-[10px] font-bold text-sky-300"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          ({Math.floor(portal.tx)},{Math.floor(portal.ty)})
                        </span>
                        <div className="flex items-center gap-1">
                          {!check.valid && (
                            <AlertTriangle className="w-[13px] h-[13px] text-amber-300" strokeWidth={2} />
                          )}
                          <PixelIconButton
                            label="Criar/atualizar portal de retorno"
                            size="sm"
                            disabled={!targetMap}
                            onClick={() => onCreateReturnPortal(portal)}
                          >
                            <ArrowLeftRight className="w-[12px] h-[12px]" strokeWidth={2} />
                          </PixelIconButton>
                          <PixelIconButton
                            label="Excluir portal"
                            danger
                            size="sm"
                            onClick={() => onDeletePortal(portal.id)}
                          >
                            <Trash2 className="w-[12px] h-[12px]" strokeWidth={2} />
                          </PixelIconButton>
                        </div>
                      </div>
                      <select
                        value={portal.targetMapId}
                        aria-label="Mapa destino do portal"
                        onChange={(e) => {
                          const nextId = e.target.value;
                          const nextMap = allMapsMap[nextId];
                          onUpdatePortal(portal.id, {
                            targetMapId: nextId,
                            targetTx: nextMap ? Math.min(nextMap.width - 1, Math.floor(portal.targetTx)) : 0,
                            targetTy: nextMap ? Math.min(nextMap.height - 1, Math.floor(portal.targetTy)) : 0,
                            label: nextMap ? `Ir para ${nextMap.name}` : portal.label,
                          });
                        }}
                        className="h-7 px-1.5 quime-pixel-input"
                      >
                        {!targetMap && <option value={portal.targetMapId}>MAPA REMOVIDO</option>}
                        {maps.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={Math.floor(portal.targetTx)}
                          aria-label="Coordenada X de destino"
                          onChange={(e) => onUpdatePortal(portal.id, { targetTx: Number(e.target.value) })}
                          className="w-12 h-7 px-1 quime-pixel-input text-center"
                        />
                        <input
                          type="number"
                          value={Math.floor(portal.targetTy)}
                          aria-label="Coordenada Y de destino"
                          onChange={(e) => onUpdatePortal(portal.id, { targetTy: Number(e.target.value) })}
                          className="w-12 h-7 px-1 quime-pixel-input text-center"
                        />
                        <select
                          value={portal.targetDirection}
                          aria-label="Direção de chegada"
                          onChange={(e) =>
                            onUpdatePortal(portal.id, { targetDirection: e.target.value as Direction })
                          }
                          className="flex-1 h-7 px-1 quime-pixel-input"
                        >
                          <option value="down">↓</option>
                          <option value="up">↑</option>
                          <option value="left">←</option>
                          <option value="right">→</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Orphan / Standalone Interactables Badges */}
            {(currentMap.interactables ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1 border-t-2 border-[#090705]">
                {(currentMap.interactables ?? []).map((obj) => (
                  <div
                    key={obj.id}
                    className="inline-flex items-center gap-1 px-1.5 h-6 quime-pixel-slot text-[9px]"
                  >
                    {obj.minigameId && (
                      <PixelMinigameIcon gameId={obj.minigameId} className="w-3 h-3" />
                    )}
                    <span className="truncate max-w-[90px]">{obj.label}</span>
                    <button
                      type="button"
                      aria-label={`Remover vínculo ${obj.label}`}
                      onClick={() => onDeleteInteractable(obj.id)}
                      className="text-red-300 hover:text-red-200 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Compact Grid Resize */}
            <div className="pt-2 border-t-2 border-[#090705] flex items-center gap-1.5">
              <input
                type="number"
                min={8}
                max={60}
                value={gridW}
                onChange={(e) => setGridW(Number(e.target.value) || currentMap.width)}
                aria-label="Largura do grid"
                className="w-12 h-7 px-1 quime-pixel-input text-center"
              />
              <span className="text-[10px]">×</span>
              <input
                type="number"
                min={8}
                max={60}
                value={gridH}
                onChange={(e) => setGridH(Number(e.target.value) || currentMap.height)}
                aria-label="Altura do grid"
                className="w-12 h-7 px-1 quime-pixel-input text-center"
              />
              <button
                type="button"
                onClick={() => onResizeMap(gridW, gridH)}
                className="ml-auto px-2.5 h-7 quime-pixel-btn text-[10px] font-bold cursor-pointer"
              >
                GRID
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Entity chips */}
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setSelectedEntity('player')}
                className={`px-2 h-7 text-[10px] font-bold cursor-pointer ${
                  selectedEntity === 'player'
                    ? 'quime-pixel-btn quime-pixel-btn-active'
                    : 'quime-pixel-btn'
                }`}
              >
                JOGADOR
              </button>
              {currentMap.npcs.map((npc) => (
                <button
                  key={npc.id}
                  type="button"
                  onClick={() => setSelectedEntity(npc.id)}
                  className={`px-2 h-7 text-[10px] font-bold cursor-pointer ${
                    selectedEntity === npc.id
                      ? 'quime-pixel-btn quime-pixel-btn-active'
                      : 'quime-pixel-btn'
                  }`}
                >
                  {npc.name}
                </button>
              ))}
              <PixelIconButton label="Novo NPC" size="sm" onClick={onAddNpc}>
                <Plus className="w-[13px] h-[13px]" strokeWidth={2} />
              </PixelIconButton>
            </div>

            {selectedEntity === 'player' ? (
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  value={player.name}
                  aria-label="Nome da personagem"
                  onChange={(e) => onUpdatePlayer({ ...player, name: e.target.value })}
                  className="h-8 px-2 quime-pixel-input"
                />
                <CharacterAppearanceStudio
                  character={player.character}
                  face={player.face}
                  onChange={({ character, face }) =>
                    onUpdatePlayer({ ...player, character, face })
                  }
                />
              </div>
            ) : selectedNpc ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={selectedNpc.name}
                    onChange={(e) => onUpdateNpc(selectedNpc.id, { name: e.target.value })}
                    aria-label="Nome do NPC"
                    className="flex-1 h-8 px-2 quime-pixel-input"
                  />
                  <PixelIconButton
                    label="Posicionar clicando no mapa"
                    active={editor.placingNpcId === selectedNpc.id}
                    size="sm"
                    onClick={() =>
                      onChangeEditor({
                        placingNpcId:
                          editor.placingNpcId === selectedNpc.id ? null : selectedNpc.id,
                      })
                    }
                  >
                    <MapPin className="w-[13px] h-[13px]" strokeWidth={2} />
                  </PixelIconButton>
                  <PixelIconButton
                    label="Remover NPC"
                    danger
                    size="sm"
                    onClick={() => {
                      onDeleteNpc(selectedNpc.id);
                      setSelectedEntity('player');
                    }}
                  >
                    <Trash2 className="w-[13px] h-[13px]" strokeWidth={2} />
                  </PixelIconButton>
                </div>

                {literaryCharacters.length > 0 && (
                  <select
                    value={npcAssignments[selectedNpc.id] ?? ''}
                    aria-label="Vincular ficha do Literário"
                    onChange={(e) => onAssignLiterary(selectedNpc.id, e.target.value)}
                    className="h-7 px-2 quime-pixel-input"
                  >
                    <option value="">NPC LOCAL</option>
                    {literaryCharacters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (selectedNpc.wanderBounds) {
                      onUpdateNpc(selectedNpc.id, { wanderBounds: undefined });
                    } else {
                      const tx = selectedNpc.x / 48;
                      const ty = selectedNpc.y / 48;
                      onUpdateNpc(selectedNpc.id, {
                        wanderBounds: {
                          minX: Math.max(1, tx - 1.5),
                          maxX: Math.min(currentMap.width - 1, tx + 1.5),
                          minY: Math.max(1, ty - 1.2),
                          maxY: Math.min(currentMap.height - 1, ty + 1.2),
                        },
                      });
                    }
                  }}
                  className={`h-7 text-[10px] font-bold cursor-pointer ${
                    selectedNpc.wanderBounds
                      ? 'quime-pixel-btn quime-pixel-btn-active'
                      : 'quime-pixel-btn'
                  }`}
                >
                  {selectedNpc.wanderBounds ? 'ROTINA: PASSEANDO' : 'ROTINA: PARADO'}
                </button>

                <CharacterAppearanceStudio
                  character={selectedNpc.character}
                  face={selectedNpc.face}
                  onChange={({ character, face }) =>
                    onUpdateNpc(selectedNpc.id, { character, face })
                  }
                />

                {/* Dialogues by period */}
                <div className="flex flex-col gap-1 pt-2 border-t-2 border-[#090705]">
                  <div className="flex gap-1">
                    {(['manha', 'tarde', 'noite'] as ReadonlyArray<TimeOfDay>).map((tod) => (
                      <button
                        key={tod}
                        type="button"
                        onClick={() => setDialogueTime(tod)}
                        className={`flex-1 h-6 text-[9px] font-bold cursor-pointer ${
                          dialogueTime === tod
                            ? 'quime-pixel-btn quime-pixel-btn-active'
                            : 'quime-pixel-btn'
                        }`}
                      >
                        {tod === 'manha' ? 'MANHÃ' : tod === 'tarde' ? 'TARDE' : 'NOITE'}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={3}
                    value={(selectedNpc.dialogueByTime?.[dialogueTime] ?? [])
                      .map((l) => l.text)
                      .join('\n')}
                    onChange={(e) => {
                      const lines = e.target.value
                        .split('\n')
                        .map((text) => ({ text }))
                        .filter((l) => l.text.trim().length > 0);
                      onUpdateNpc(selectedNpc.id, {
                        dialogueByTime: {
                          ...(selectedNpc.dialogueByTime ?? {}),
                          [dialogueTime]: lines,
                        },
                      });
                    }}
                    placeholder="UMA FALA POR LINHA..."
                    className="w-full p-2 quime-pixel-input resize-none leading-tight"
                  />
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </aside>
  );
}
