import { useMemo, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import {
  ArrowUpRight,
  ChevronRight,
  Layers,
  MapPin as MapPinIcon,
  Plus,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  MapPin,
  UniverseCustomCategory,
  WorldEntity,
  WorldMap,
} from '../../../../../core/types/vault';
import { getCategoryMeta } from '../../../../../core/entities/entityRegistry';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { Button, IconButton, Input, Select, UiBadge } from '../../../../../components/ui';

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
  const [activeMapId, setActiveMapId] = useState<string>(maps[0]?.id || '');
  const [addingPinMode, setAddingPinMode] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [newMapName, setNewMapName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const entitiesById = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
  const activeMap = useMemo(
    () => maps.find((m) => m.id === activeMapId) || maps[0] || null,
    [maps, activeMapId]
  );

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

  const handleUploadMapImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const imageUrl = reader.result;
      if (activeMap) {
        onUpdateMap(activeMap.id, (m) => ({ ...m, preset: 'custom', imageUrl }));
      } else {
        const created: WorldMap = {
          id: generateId('map'),
          universeId,
          name: newMapName.trim() || file.name.replace(/\.[^.]+$/, ''),
          subtitle: 'Mapa do Autor',
          preset: 'custom',
          imageUrl,
          scaleUnit: 'km',
          scaleFactor: 100,
          pins: [],
          routes: [],
          createdAt: new Date().toISOString(),
        };
        onCreateMap(created);
        setActiveMapId(created.id);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCreateMap = (parentMapId?: string | null) => {
    const created: WorldMap = {
      id: generateId('map'),
      universeId,
      parentMapId: parentMapId || null,
      name: newMapName.trim() || (parentMapId ? 'Sub-mapa' : `Mapa ${maps.length + 1}`),
      subtitle: parentMapId ? 'Sub-mapa detalhado' : 'Atlas do Universo',
      preset: 'custom',
      scaleUnit: 'km',
      scaleFactor: 100,
      pins: [],
      routes: [],
      createdAt: new Date().toISOString(),
    };
    onCreateMap(created);
    setActiveMapId(created.id);
    setNewMapName('');
    return created;
  };

  const handleStageClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!addingPinMode || !activeMap) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    const pin: MapPin = {
      id: generateId('pin'),
      label: `Local ${activeMap.pins.length + 1}`,
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
      category: 'cidade',
      region: '',
      description: '',
    };
    onUpdateMap(activeMap.id, (m) => ({ ...m, pins: [...m.pins, pin] }));
    setSelectedPinId(pin.id);
    setAddingPinMode(false);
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
  };

  const linkedEntity = selectedPin
    ? entitiesById.get(
        selectedPin.entityId || selectedPin.linkedBibleEntryId || selectedPin.linkedNoteId || ''
      ) || null
    : null;

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Compact top bar with breadcrumbs, upload, pin toggle */}
      <div className="shrink-0 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {breadcrumbs.map((bm, i) => (
            <span key={bm.id} className="inline-flex items-center gap-1 text-xs">
              {i > 0 && <ChevronRight className="w-3 h-3 text-[var(--text-secondary)]" />}
              <button
                type="button"
                onClick={() => setActiveMapId(bm.id)}
                className={`font-semibold cursor-pointer ${
                  bm.id === activeMap?.id
                    ? 'text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {bm.name}
              </button>
            </span>
          ))}
          <Select
            uiSize="xs"
            value={activeMap?.id || ''}
            onChange={(e) => {
              setActiveMapId(e.target.value);
              setSelectedPinId(null);
            }}
            wrapperClassName="w-40 ml-1"
          >
            {maps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleUploadMapImage}
          />
          <Button size="xs" variant="secondary" onClick={() => fileRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
            <span>Imagem do Mapa</span>
          </Button>
          <Button
            size="xs"
            variant={addingPinMode ? 'primary' : 'secondary'}
            onClick={() => setAddingPinMode((v) => !v)}
            disabled={!activeMap}
          >
            <MapPinIcon className="w-3.5 h-3.5" />
            <span>{addingPinMode ? 'Clique no mapa...' : 'Novo Pin'}</span>
          </Button>
          <Button size="xs" variant="ghost" onClick={() => handleCreateMap(null)}>
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Mapa</span>
          </Button>
          {activeMap && maps.length > 1 && (
            <IconButton
              label="Excluir mapa atual"
              size="xs"
              variant="danger"
              onClick={() => {
                onDeleteMap(activeMap.id);
                setSelectedPinId(null);
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </IconButton>
          )}
        </div>
      </div>

      {/* Main Zoom/Pan Canvas + Pin Inspector */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        <div className="flex-1 min-h-[280px] relative bg-[var(--bg-app)] overflow-hidden">
          {!activeMap ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-xs text-[var(--text-secondary)]">
                Envie a imagem do mapa do seu universo para posicionar pins em (x%, y%) e sub-mapas.
              </p>
              <Button variant="primary" size="sm" onClick={() => fileRef.current?.click()}>
                <Upload className="w-4 h-4" />
                <span>Enviar Mapa</span>
              </Button>
            </div>
          ) : (
            <TransformWrapper minScale={0.5} maxScale={6} initialScale={1} wheel={{ step: 0.12 }}>
              {({ zoomIn, zoomOut, resetTransform }) => (
                <>
                  <div className="absolute top-3 left-3 z-20 flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur p-1">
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

                  <TransformComponent
                    wrapperClass="!w-full !h-full"
                    contentClass="!w-full !h-full flex items-center justify-center"
                  >
                    <div
                      onClick={handleStageClick}
                      className={`relative inline-block max-w-full ${
                        addingPinMode ? 'cursor-crosshair' : 'cursor-grab'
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
                        <div className="w-[720px] h-[460px] rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                          <span>Mapa sem imagem ainda</span>
                          <Button
                            size="xs"
                            variant="accent-soft"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              fileRef.current?.click();
                            }}
                          >
                            Carregar imagem
                          </Button>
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
                            style={{
                              left: `${pin.x}%`,
                              top: `${pin.y}%`,
                              transform: 'translate(-50%, -100%)',
                            }}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setSelectedPinId(pin.id);
                            }}
                            onDoubleClick={(ev) => {
                              ev.stopPropagation();
                              if (pin.childMapId) setActiveMapId(pin.childMapId);
                              else if (liveEnt) onOpenEntity(liveEnt.id);
                            }}
                            className={`absolute z-10 group flex flex-col items-center cursor-pointer`}
                          >
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shadow-lg whitespace-nowrap border transition-transform ${
                                isSelected
                                  ? 'scale-110 bg-[var(--accent-primary)] text-[var(--accent-contrast)] border-white/60'
                                  : 'bg-[var(--bg-surface)]/95 text-[var(--text-primary)] border-[var(--border-subtle)]'
                              }`}
                              style={
                                !isSelected && cat
                                  ? { borderColor: cat.accent }
                                  : undefined
                              }
                            >
                              {displayLabel}
                              {pin.childMapId ? ' ↳' : ''}
                            </span>
                            <span
                              className="w-2.5 h-2.5 rounded-full border-2 border-white shadow mt-0.5"
                              style={{ backgroundColor: cat?.accent || 'var(--accent-primary)' }}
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

        {/* Right inspector for selected pin */}
        {selectedPin && activeMap && (
          <aside className="w-full md:w-[300px] shrink-0 border-t md:border-t-0 md:border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3 overflow-y-auto odira-scroll">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Pin ({selectedPin.x}%, {selectedPin.y}%)
              </span>
              <IconButton
                label="Remover pin"
                size="xs"
                variant="danger"
                onClick={() => deletePin(selectedPin.id)}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </IconButton>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-[11px] text-[var(--text-secondary)]">Rótulo</span>
              <Input
                uiSize="sm"
                value={linkedEntity ? linkedEntity.name : selectedPin.label}
                onChange={(e) => patchPin(selectedPin.id, { label: e.target.value })}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-[11px] text-[var(--text-secondary)]">
                Vincular a Entidade (Ficha Viva)
              </span>
              <Select
                uiSize="sm"
                value={selectedPin.entityId || selectedPin.linkedBibleEntryId || selectedPin.linkedNoteId || ''}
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
                  onClick={() => onOpenEntity(linkedEntity.id)}
                >
                  <span>Abrir Ficha Completa</span>
                  <ArrowUpRight className="w-3 h-3" />
                </Button>
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
              <span className="text-[11px] text-[var(--text-secondary)] block">
                Sub-mapa Aninhado
              </span>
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
              <div className="flex gap-1.5">
                {selectedPin.childMapId ? (
                  <Button
                    size="xs"
                    variant="primary"
                    className="w-full"
                    onClick={() => setActiveMapId(selectedPin.childMapId!)}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Entrar no Sub-mapa</span>
                  </Button>
                ) : (
                  <Button
                    size="xs"
                    variant="secondary"
                    className="w-full"
                    onClick={() => {
                      const sub = handleCreateMap(activeMap.id);
                      patchPin(selectedPin.id, { childMapId: sub.id });
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Criar Sub-mapa deste Pin</span>
                  </Button>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
