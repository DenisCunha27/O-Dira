import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Download,
  Eraser,
  MapPin,
  Package,
  Paintbrush,
  Pipette,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { AccessibleTooltip } from '../../../shared/ui';
import { normalizeHue } from '../hueCache';
import { isPortalTargetValid } from '../mapIntegrity';
import { AVAILABLE_TILESETS } from '../storage';
import type {
  Direction,
  EditorLayer,
  EditorTool,
  LiteraryCharacterSummary,
  MapInteractable,
  MapNpcSpawn,
  MapPortal,
  PlayerAppearance,
  QuimeEditorState,
  QuimeMapData,
  TileSelection,
  TimeOfDay,
} from '../types';
import { HueShiftControl } from './HueShiftControl';
import { MzCharacterPicker, MzFacesetPicker } from './MzPickers';

const LAYER_OPTIONS: ReadonlyArray<{ id: EditorLayer; label: string }> = [
  { id: 'ground', label: 'Chão' },
  { id: 'groundDetails', label: 'Detalhes' },
  { id: 'propsYSort', label: 'Props Y' },
  { id: 'overhead', label: 'Acima' },
  { id: 'collisions', label: 'Colisão' },
  { id: 'portals', label: 'Portais' },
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

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-1">
        {AVAILABLE_TILESETS.map((ts) => {
          const active = selection.sheet === ts.id;
          return (
            <button
              key={ts.id}
              type="button"
              onClick={() => onSelect({ sheet: ts.id, tx: 0, ty: 0, tw: 1, th: 1, hue: selection.hue })}
              className={`px-2 h-6 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors ${
                active
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {ts.id.replace('Outside_', 'Ext ').replace('Inside_', 'Int ')}
            </button>
          );
        })}
      </div>

      <div className="rounded-lg border border-[var(--border-subtle)] bg-[#141714] overflow-auto max-h-[280px] p-1">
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
            src={spec.path}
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

      <div
        className="text-[10px] text-[var(--text-secondary)] flex items-center justify-between"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        <span>{spec.id}</span>
        <span>
          ({selection.tx},{selection.ty}) · {selection.tw}×{selection.th}
        </span>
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
  onUpdatePortal,
  onDeletePortal,
  onCreateReturnPortal,
  onUpdateInteractable,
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

  const toolBtn = (active: boolean) =>
    `w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
      active
        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <aside
      className="w-[296px] max-w-[92vw] h-full shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/96 backdrop-blur-md flex flex-col z-30 shadow-2xl"
      aria-label="Editor de Quimê"
      data-testid="quime-editor-panel"
    >
      {/* Header tabs */}
      <div className="h-11 px-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('mapa')}
            className={`px-2.5 h-7 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              tab === 'mapa'
                ? 'bg-emerald-500/20 text-emerald-200'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Mapa
          </button>
          <button
            type="button"
            onClick={() => setTab('personagens')}
            className={`px-2.5 h-7 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              tab === 'personagens'
                ? 'bg-emerald-500/20 text-emerald-200'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Personagens
          </button>
        </div>

        <AccessibleTooltip content="Fechar editor" side="left">
          <button
            type="button"
            aria-label="Fechar editor"
            onClick={onClose}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
          >
            <X className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </button>
        </AccessibleTooltip>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-3 text-xs">
        {tab === 'mapa' ? (
          <>
            {/* Map selector + create */}
            <div className="flex items-center gap-1.5">
              <select
                value={currentMap.id}
                onChange={(e) => {
                  const id = e.target.value;
                  onSelectMap(id);
                  const found = maps.find((m) => m.id === id);
                  if (found) {
                    setGridW(found.width);
                    setGridH(found.height);
                  }
                }}
                aria-label="Selecionar mapa"
                className="flex-1 h-8 px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
              >
                {maps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <AccessibleTooltip content="Novo mapa" side="bottom">
                <button
                  type="button"
                  aria-label="Criar novo mapa"
                  onClick={() => setCreatingMap((v) => !v)}
                  className={toolBtn(creatingMap)}
                >
                  <Plus className="w-[15px] h-[15px]" strokeWidth={1.75} />
                </button>
              </AccessibleTooltip>
              {maps.length > 1 && (
                <AccessibleTooltip content="Excluir mapa atual" side="bottom">
                  <button
                    type="button"
                    aria-label="Excluir mapa atual"
                    onClick={() => onDeleteMap(currentMap.id)}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-red-400/30 bg-red-500/10 text-red-300 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
              )}
            </div>

            {creatingMap && (
              <div className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-1.5">
                <input
                  type="text"
                  value={newMapName}
                  onChange={(e) => setNewMapName(e.target.value)}
                  placeholder="Nome do mapa"
                  className="h-7 px-2 rounded-md border border-[var(--border-subtle)] bg-transparent text-xs text-[var(--text-primary)]"
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onCreateMap(newMapName || 'Novo Mapa', 20, 14, false);
                      setNewMapName('');
                      setCreatingMap(false);
                    }}
                    className="flex-1 h-7 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-semibold cursor-pointer"
                  >
                    Exterior
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateMap(newMapName || 'Nova Sala', 14, 10, true);
                      setNewMapName('');
                      setCreatingMap(false);
                    }}
                    className="flex-1 h-7 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 font-semibold cursor-pointer"
                  >
                    Interior
                  </button>
                </div>
              </div>
            )}

            {/* Layer selector */}
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Camada
              </span>
              <div className="grid grid-cols-3 gap-1">
                {LAYER_OPTIONS.map((layer) => (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => onChangeEditor({ layer: layer.id, placingNpcId: null })}
                    className={`h-7 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                      editor.layer === layer.id
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {layer.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tools & JSON actions */}
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                <AccessibleTooltip content="Pincel" side="bottom">
                  <button
                    type="button"
                    aria-label="Ferramenta pincel"
                    onClick={() => onChangeEditor({ tool: 'brush', placingNpcId: null })}
                    className={toolBtn(editor.tool === 'brush' && !editor.placingNpcId)}
                  >
                    <Paintbrush className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Borracha" side="bottom">
                  <button
                    type="button"
                    aria-label="Ferramenta borracha"
                    onClick={() => onChangeEditor({ tool: 'eraser', placingNpcId: null })}
                    className={toolBtn(editor.tool === 'eraser')}
                  >
                    <Eraser className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Conta-gotas" side="bottom">
                  <button
                    type="button"
                    aria-label="Ferramenta conta-gotas"
                    onClick={() => onChangeEditor({ tool: 'eyedropper', placingNpcId: null })}
                    className={toolBtn(editor.tool === 'eyedropper')}
                  >
                    <Pipette className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Desfazer (Ctrl+Z)" side="bottom">
                  <button
                    type="button"
                    aria-label="Desfazer última ação"
                    disabled={!canUndo}
                    onClick={onUndo}
                    className={`${toolBtn(false)} disabled:opacity-35`}
                  >
                    <Undo2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
              </div>

              <div className="flex items-center gap-1">
                <AccessibleTooltip content="Exportar mapa (.json)" side="bottom">
                  <button
                    type="button"
                    aria-label="Exportar mapa como JSON"
                    onClick={onExportMap}
                    className={toolBtn(false)}
                  >
                    <Download className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Importar mapa (.json)" side="bottom">
                  <button
                    type="button"
                    aria-label="Importar mapa de JSON"
                    onClick={() => fileInputRef.current?.click()}
                    className={toolBtn(false)}
                  >
                    <Upload className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Exportar pacote completo" side="bottom">
                  <button
                    type="button"
                    aria-label="Exportar pacote completo do Quimê"
                    onClick={onExportPackage}
                    className={toolBtn(false)}
                  >
                    <Package className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Restaurar mapas padrão" side="bottom">
                  <button
                    type="button"
                    aria-label="Restaurar mapas padrão"
                    onClick={onResetDefaults}
                    className={toolBtn(false)}
                  >
                    <RotateCcw className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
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

            {/* Tileset palette + Hue Shift */}
            {editor.layer !== 'portals' && (
              <>
                {editor.layer !== 'collisions' && (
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
                  onSelect={(sel) => onChangeEditor({ selection: sel, tool: 'brush', placingNpcId: null })}
                />
              </>
            )}

            {/* Portal links inspector when editing portals */}
            {editor.layer === 'portals' && (
              <div className="flex flex-col gap-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Portais ({(currentMap.portals ?? []).length})
                </div>
                {(currentMap.portals ?? []).length === 0 ? (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Clique no mapa com o pincel para criar um portal.
                  </p>
                ) : (
                  (currentMap.portals ?? []).map((portal) => {
                    const allMapsMap = Object.fromEntries(maps.map((m) => [m.id, m]));
                    const check = isPortalTargetValid(portal, allMapsMap);
                    const targetMap = allMapsMap[portal.targetMapId];
                    return (
                      <div
                        key={portal.id}
                        className={`p-2 rounded-lg border flex flex-col gap-1.5 ${
                          check.valid
                            ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                            : 'border-amber-400/60 bg-amber-500/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-[10px] font-semibold text-sky-300"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            ({Math.floor(portal.tx)},{Math.floor(portal.ty)})
                          </span>
                          <div className="flex items-center gap-1">
                            {!check.valid && (
                              <AccessibleTooltip content={check.reason ?? 'Portal inválido'} side="top">
                                <span className="text-amber-300 inline-flex items-center">
                                  <AlertTriangle className="w-[13px] h-[13px]" strokeWidth={2} />
                                </span>
                              </AccessibleTooltip>
                            )}
                            <AccessibleTooltip content="Criar/atualizar portal de retorno" side="top">
                              <button
                                type="button"
                                aria-label="Criar ou atualizar portal de retorno"
                                onClick={() => onCreateReturnPortal(portal)}
                                disabled={!targetMap}
                                className="w-6 h-6 inline-flex items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-emerald-200 disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowLeftRight className="w-[13px] h-[13px]" strokeWidth={1.75} />
                              </button>
                            </AccessibleTooltip>
                            <AccessibleTooltip content="Excluir portal" side="top">
                              <button
                                type="button"
                                aria-label="Excluir portal"
                                onClick={() => onDeletePortal(portal.id)}
                                className="w-6 h-6 inline-flex items-center justify-center rounded border border-red-400/30 text-red-300 cursor-pointer"
                              >
                                <Trash2 className="w-[13px] h-[13px]" strokeWidth={1.75} />
                              </button>
                            </AccessibleTooltip>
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
                          className="h-7 px-1.5 rounded-md border border-[var(--border-subtle)] bg-[#141714] text-[11px] text-[var(--text-primary)]"
                        >
                          {!targetMap && <option value={portal.targetMapId}>Mapa removido</option>}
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
                            className="w-12 h-6 px-1 rounded border border-[var(--border-subtle)] bg-[#141714] text-center text-[10px]"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          />
                          <input
                            type="number"
                            value={Math.floor(portal.targetTy)}
                            aria-label="Coordenada Y de destino"
                            onChange={(e) => onUpdatePortal(portal.id, { targetTy: Number(e.target.value) })}
                            className="w-12 h-6 px-1 rounded border border-[var(--border-subtle)] bg-[#141714] text-center text-[10px]"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          />
                          <select
                            value={portal.targetDirection}
                            aria-label="Direção de chegada"
                            onChange={(e) => onUpdatePortal(portal.id, { targetDirection: e.target.value as Direction })}
                            className="flex-1 h-6 px-1 rounded border border-[var(--border-subtle)] bg-[#141714] text-[10px]"
                          >
                            <option value="down">Baixo</option>
                            <option value="up">Cima</option>
                            <option value="left">Esq</option>
                            <option value="right">Dir</option>
                          </select>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Active tile descriptions (interactables) */}
            {(currentMap.interactables ?? []).length > 0 && (
              <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/90">
                  Descrições ({(currentMap.interactables ?? []).length})
                </span>
                {(currentMap.interactables ?? []).map((obj) => (
                  <div
                    key={obj.id}
                    className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <input
                        type="text"
                        value={obj.label}
                        aria-label="Título da descrição"
                        onChange={(e) => onUpdateInteractable(obj.id, { label: e.target.value })}
                        className="flex-1 h-6 px-1.5 rounded border border-[var(--border-subtle)] bg-transparent text-[10px] font-semibold"
                      />
                      <button
                        type="button"
                        aria-label="Apagar descrição"
                        onClick={() => onDeleteInteractable(obj.id)}
                        className="w-6 h-6 inline-flex items-center justify-center rounded border border-red-400/30 text-red-300 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-[12px] h-[12px]" strokeWidth={1.75} />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={obj.lines.join('\n')}
                      aria-label="Texto da descrição"
                      onChange={(e) =>
                        onUpdateInteractable(obj.id, {
                          lines: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                        })
                      }
                      className="w-full p-1 rounded border border-[var(--border-subtle)] bg-[#141714] text-[10px] resize-none"
                    />
                    <span className="text-[9px] text-[var(--text-secondary)]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      Tile ({Math.floor(obj.tx)},{Math.floor(obj.ty)})
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Resize grid */}
            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center gap-1.5">
              <span className="text-[10px] text-[var(--text-secondary)]">Grid</span>
              <input
                type="number"
                min={8}
                max={60}
                value={gridW}
                onChange={(e) => setGridW(Number(e.target.value) || currentMap.width)}
                aria-label="Largura do mapa em tiles"
                className="w-12 h-7 px-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-[11px]"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              />
              <span className="text-[10px] text-[var(--text-secondary)]">×</span>
              <input
                type="number"
                min={8}
                max={60}
                value={gridH}
                onChange={(e) => setGridH(Number(e.target.value) || currentMap.height)}
                aria-label="Altura do mapa em tiles"
                className="w-12 h-7 px-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-[11px]"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              />
              <button
                type="button"
                onClick={() => onResizeMap(gridW, gridH)}
                className="ml-auto px-2.5 h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--hover-tint)] text-[11px] font-medium cursor-pointer"
              >
                Aplicar
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Entity switcher */}
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setSelectedEntity('player')}
                className={`px-2 h-7 rounded-md text-[11px] font-semibold border cursor-pointer ${
                  selectedEntity === 'player'
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                Jogador
              </button>
              {currentMap.npcs.map((npc) => (
                <button
                  key={npc.id}
                  type="button"
                  onClick={() => setSelectedEntity(npc.id)}
                  className={`px-2 h-7 rounded-md text-[11px] font-medium border cursor-pointer ${
                    selectedEntity === npc.id
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {npc.name}
                </button>
              ))}
              <AccessibleTooltip content="Adicionar NPC" side="bottom">
                <button
                  type="button"
                  aria-label="Adicionar novo NPC"
                  onClick={onAddNpc}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-dashed border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-emerald-200 cursor-pointer"
                >
                  <Plus className="w-[15px] h-[15px]" strokeWidth={1.75} />
                </button>
              </AccessibleTooltip>
            </div>

            {selectedEntity === 'player' ? (
              <div className="flex flex-col gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                    Nome
                  </span>
                  <input
                    type="text"
                    value={player.name}
                    onChange={(e) => onUpdatePlayer({ ...player, name: e.target.value })}
                    className="h-8 px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                  />
                </label>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                    Sprite MZ
                  </span>
                  <MzCharacterPicker
                    value={player.character}
                    onChange={(character) => onUpdatePlayer({ ...player, character })}
                  />
                  <HueShiftControl
                    hue={player.character.hue}
                    saturation={player.character.saturation}
                    showSaturation
                    onChange={({ hue, saturation }) =>
                      onUpdatePlayer({
                        ...player,
                        character: {
                          ...player.character,
                          hue: hue || undefined,
                          saturation: saturation === 100 ? undefined : saturation,
                        },
                      })
                    }
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                    Faceset MZ (travado)
                  </span>
                  <MzFacesetPicker
                    value={player.face}
                    onChange={(face) => onUpdatePlayer({ ...player, face })}
                  />
                </div>
              </div>
            ) : selectedNpc ? (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={selectedNpc.name}
                    onChange={(e) => onUpdateNpc(selectedNpc.id, { name: e.target.value })}
                    aria-label="Nome do NPC"
                    className="flex-1 h-8 px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                  />
                  <AccessibleTooltip content="Posicionar clicando no mapa" side="bottom">
                    <button
                      type="button"
                      aria-label="Posicionar NPC no mapa"
                      onClick={() =>
                        onChangeEditor({
                          placingNpcId:
                            editor.placingNpcId === selectedNpc.id ? null : selectedNpc.id,
                        })
                      }
                      className={toolBtn(editor.placingNpcId === selectedNpc.id)}
                    >
                      <MapPin className="w-[15px] h-[15px]" strokeWidth={1.75} />
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Remover NPC" side="bottom">
                    <button
                      type="button"
                      aria-label="Remover NPC"
                      onClick={() => {
                        onDeleteNpc(selectedNpc.id);
                        setSelectedEntity('player');
                      }}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-red-400/30 bg-red-500/10 text-red-300 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
                    </button>
                  </AccessibleTooltip>
                </div>

                {literaryCharacters.length > 0 && (
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                      Ficha Literária
                    </span>
                    <select
                      value={npcAssignments[selectedNpc.id] ?? ''}
                      onChange={(e) => onAssignLiterary(selectedNpc.id, e.target.value)}
                      className="h-8 px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                    >
                      <option value="">Padrão local</option>
                      {literaryCharacters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                    Rotina
                  </span>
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
                    className={`px-2 h-6 rounded-md text-[10px] font-semibold border cursor-pointer ${
                      selectedNpc.wanderBounds
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {selectedNpc.wanderBounds ? 'Passeando' : 'Parado'}
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                    Sprite MZ
                  </span>
                  <MzCharacterPicker
                    value={selectedNpc.character}
                    onChange={(character) => onUpdateNpc(selectedNpc.id, { character })}
                  />
                  <HueShiftControl
                    hue={selectedNpc.character.hue}
                    saturation={selectedNpc.character.saturation}
                    showSaturation
                    onChange={({ hue, saturation }) =>
                      onUpdateNpc(selectedNpc.id, {
                        character: {
                          ...selectedNpc.character,
                          hue: hue || undefined,
                          saturation: saturation === 100 ? undefined : saturation,
                        },
                      })
                    }
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                    Faceset MZ (travado)
                  </span>
                  <MzFacesetPicker
                    value={selectedNpc.face}
                    onChange={(face) => onUpdateNpc(selectedNpc.id, { face })}
                  />
                </div>

                {/* Simple dialogues by time of day */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="flex gap-1">
                    {(['manha', 'tarde', 'noite'] as ReadonlyArray<TimeOfDay>).map((tod) => (
                      <button
                        key={tod}
                        type="button"
                        onClick={() => setDialogueTime(tod)}
                        className={`flex-1 h-6 rounded-md text-[10px] font-semibold border cursor-pointer ${
                          dialogueTime === tod
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {tod === 'manha' ? 'Manhã' : tod === 'tarde' ? 'Tarde' : 'Noite'}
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
                    placeholder="Uma fala por linha..."
                    className="w-full p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-primary)] resize-none leading-relaxed"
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
