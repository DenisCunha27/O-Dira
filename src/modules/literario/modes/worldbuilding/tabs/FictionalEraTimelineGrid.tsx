import { useMemo, useState } from 'react';
import { Clock, Plus, Trash2, ArrowUpRight } from 'lucide-react';
import type {
  TimelineCategory,
  TimelineEra,
  TimelineEvent,
  WorldEntity,
} from '../../../../../core/types/vault';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { Button, IconButton, Input, Modal, Select, Textarea, UiBadge } from '../../../../../components/ui';

export interface FictionalEraTimelineGridProps {
  universeId: string;
  eras: TimelineEra[];
  events: TimelineEvent[];
  entities: WorldEntity[];
  onSaveEvent: (ev: TimelineEvent) => void;
  onDeleteEvent: (id: string) => void;
  onUpdateEras: (eras: TimelineEra[]) => void;
  onOpenEntity: (entityId: string) => void;
}

export function FictionalEraTimelineGrid({
  universeId,
  eras,
  events,
  entities,
  onSaveEvent,
  onDeleteEvent,
  onUpdateEras,
  onOpenEntity,
}: FictionalEraTimelineGridProps) {
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [eraModalOpen, setEraModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [dragEventId, setDragEventId] = useState<string | null>(null);

  // Event form fields (free fictional dating & order, no forced Gregorian calendar)
  const [evTitle, setEvTitle] = useState('');
  const [evDateLabel, setEvDateLabel] = useState('');
  const [evEraId, setEvEraId] = useState(eras[0]?.id || '');
  const [evTrack, setEvTrack] = useState('Arco Principal');
  const [evOrder, setEvOrder] = useState(1);
  const [evCategory, setEvCategory] = useState<TimelineCategory>('historia');
  const [evDesc, setEvDesc] = useState('');
  const [evEntityIds, setEvEntityIds] = useState<string[]>([]);

  // New era fields
  const [newEraName, setNewEraName] = useState('');
  const [newEraColor, setNewEraColor] = useState('#3B82F6');
  const [newEraDesc, setNewEraDesc] = useState('');

  const entitiesById = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);

  const effectiveEras = useMemo<TimelineEra[]>(() => {
    if (eras.length > 0) return eras;
    return [
      {
        id: 'era-livre',
        name: 'Era Inicial',
        startYear: 0,
        endYear: 100,
        suffix: '',
        color: '#3B82F6',
        description: 'Era padrão',
      },
    ];
  }, [eras]);

  const tracks = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      set.add((ev.track || 'Arco Principal').trim() || 'Arco Principal');
    }
    if (set.size === 0) set.add('Arco Principal');
    return Array.from(set);
  }, [events]);

  // Point-in-time state milestones indexed by eventId and eraId
  const statesByEventId = useMemo(() => {
    const map = new Map<string, Array<{ entity: WorldEntity; label: string; status?: string; location?: string }>>();
    for (const ent of entities) {
      for (const st of ent.states || []) {
        if (st.eventId) {
          const list = map.get(st.eventId) || [];
          list.push({ entity: ent, label: st.label, status: st.status, location: st.location });
          map.set(st.eventId, list);
        }
      }
    }
    return map;
  }, [entities]);

  const statesByEraId = useMemo(() => {
    const map = new Map<string, Array<{ entity: WorldEntity; label: string; status?: string; location?: string }>>();
    for (const ent of entities) {
      for (const st of ent.states || []) {
        if (st.eraId && !st.eventId) {
          const list = map.get(st.eraId) || [];
          list.push({ entity: ent, label: st.label, status: st.status, location: st.location });
          map.set(st.eraId, list);
        }
      }
    }
    return map;
  }, [entities]);

  const openNewEvent = (presetEraId?: string, presetTrack?: string) => {
    setEditingEventId(null);
    setEvTitle('');
    setEvDateLabel('');
    setEvEraId(presetEraId || effectiveEras[0]?.id || '');
    setEvTrack(presetTrack || tracks[0] || 'Arco Principal');
    setEvOrder(events.length + 1);
    setEvCategory('historia');
    setEvDesc('');
    setEvEntityIds([]);
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: TimelineEvent) => {
    setEditingEventId(ev.id);
    setEvTitle(ev.title);
    setEvDateLabel(ev.dateLabel || '');
    setEvEraId(ev.eraId || effectiveEras[0]?.id || '');
    setEvTrack(ev.track || 'Arco Principal');
    setEvOrder(ev.order ?? ev.year ?? 1);
    setEvCategory(ev.category || 'historia');
    setEvDesc(ev.description || '');
    setEvEntityIds(Array.from(new Set([...(ev.entityIds || []), ...(ev.linkedNoteIds || [])])));
    setEventModalOpen(true);
  };

  const handleSaveEvent = () => {
    if (!evTitle.trim()) return;
    const saved: TimelineEvent = {
      id: editingEventId || generateId('ev'),
      universeId,
      title: evTitle.trim(),
      year: Number(evOrder) || 0,
      order: Number(evOrder) || 0,
      dateLabel: evDateLabel.trim() || `Ordem ${evOrder}`,
      eraId: evEraId || effectiveEras[0]?.id || '',
      track: evTrack.trim() || 'Arco Principal',
      category: evCategory,
      importance: 4,
      description: evDesc.trim(),
      linkedNoteIds: evEntityIds,
      entityIds: evEntityIds,
    };
    onSaveEvent(saved);
    setEventModalOpen(false);
  };

  const handleAddEra = () => {
    if (!newEraName.trim()) return;
    const next: TimelineEra = {
      id: generateId('era'),
      name: newEraName.trim(),
      startYear: eras.length * 100,
      endYear: (eras.length + 1) * 100,
      suffix: '',
      color: newEraColor,
      description: newEraDesc.trim(),
    };
    onUpdateEras([...eras, next]);
    setNewEraName('');
    setNewEraDesc('');
    setEraModalOpen(false);
  };

  const handleDropOnCell = (targetEraId: string, targetTrack: string) => {
    if (!dragEventId) return;
    const ev = events.find((e) => e.id === dragEventId);
    setDragEventId(null);
    if (!ev) return;
    if (ev.eraId === targetEraId && (ev.track || 'Arco Principal') === targetTrack) return;
    onSaveEvent({ ...ev, eraId: targetEraId, track: targetTrack });
  };

  const toggleEntityInEvent = (id: string) => {
    setEvEntityIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const gridColsStyle = {
    gridTemplateColumns: `170px repeat(${effectiveEras.length}, minmax(240px, 1fr))`,
  };

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="shrink-0 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <Clock className="w-4 h-4 text-[var(--accent-primary)]" />
          <span className="font-semibold text-[var(--text-primary)]">
            Cronologia por Eras Ficcionais & Trilhas Paralelas
          </span>
          <UiBadge>{effectiveEras.length} era(s)</UiBadge>
          <UiBadge>{tracks.length} trilha(s)</UiBadge>
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="xs" variant="secondary" onClick={() => setEraModalOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Era</span>
          </Button>
          <Button size="xs" variant="primary" onClick={() => openNewEvent()}>
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Evento</span>
          </Button>
        </div>
      </div>

      {/* Horizontal CSS Grid: Columns = Fictional Eras, Rows = Parallel Character/Arc Tracks */}
      <div className="flex-1 min-h-0 overflow-auto p-4 odira-scroll">
        <div className="grid gap-2 min-w-max" style={gridColsStyle}>
          {/* Header Row */}
          <div className="px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] flex items-center">
            Trilha / Arco
          </div>
          {effectiveEras.map((era) => {
            const eraStates = statesByEraId.get(era.id) || [];
            return (
              <div
                key={era.id}
                className="px-3 py-2.5 rounded-xl border bg-[var(--bg-surface)] space-y-1"
                style={{ borderColor: `color-mix(in srgb, ${era.color} 45%, var(--border-subtle))` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: era.color }}
                    />
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {era.name}
                    </span>
                  </div>
                  {eras.length > 1 && (
                    <IconButton
                      label={`Excluir era ${era.name}`}
                      size="xs"
                      variant="ghost"
                      onClick={() => onUpdateEras(eras.filter((x) => x.id !== era.id))}
                    >
                      <Trash2 className="w-3 h-3 text-rose-400" />
                    </IconButton>
                  )}
                </div>
                {era.description && (
                  <p className="text-[10px] text-[var(--text-secondary)] line-clamp-1">
                    {era.description}
                  </p>
                )}
                {eraStates.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {eraStates.map((st, idx) => (
                      <button
                        key={`${st.entity.id}-${idx}`}
                        type="button"
                        onClick={() => onOpenEntity(st.entity.id)}
                        className="px-1.5 py-0.5 rounded bg-[var(--cg-accent-soft)] text-[10px] text-[var(--cg-accent-text)] cursor-pointer"
                      >
                        {st.entity.name}: {st.status || st.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* Track Swimlanes */}
          {tracks.map((trackName) => (
            <div key={trackName} className="contents">
              <div className="px-3 py-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 flex flex-col justify-between gap-2">
                <div className="text-xs font-semibold text-[var(--text-primary)] break-words">
                  {trackName}
                </div>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => openNewEvent(effectiveEras[0]?.id, trackName)}
                >
                  <Plus className="w-3 h-3" />
                  <span>Evento</span>
                </Button>
              </div>

              {effectiveEras.map((era) => {
                const cellEvents = events
                  .filter(
                    (ev) =>
                      (ev.eraId === era.id || (!ev.eraId && era.id === effectiveEras[0]?.id)) &&
                      ((ev.track || 'Arco Principal').trim() || 'Arco Principal') === trackName
                  )
                  .sort((a, b) => (a.order ?? a.year ?? 0) - (b.order ?? b.year ?? 0));

                return (
                  <div
                    key={`${trackName}::${era.id}`}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropOnCell(era.id, trackName)}
                    className="p-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-app)]/45 min-h-[120px] space-y-2"
                  >
                    {cellEvents.map((ev) => {
                      const linkedIds = Array.from(
                        new Set([...(ev.entityIds || []), ...(ev.linkedNoteIds || [])])
                      );
                      const evStates = statesByEventId.get(ev.id) || [];
                      return (
                        <div
                          key={ev.id}
                          draggable
                          onDragStart={() => setDragEventId(ev.id)}
                          onClick={() => openEditEvent(ev)}
                          className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] shadow-sm space-y-1.5 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] font-mono tabular-nums text-[var(--accent-primary)] font-semibold">
                              {ev.dateLabel || `#${ev.order ?? ev.year}`}
                            </span>
                            <IconButton
                              label="Excluir evento"
                              size="xs"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteEvent(ev.id);
                              }}
                            >
                              <Trash2 className="w-3 h-3 text-rose-400" />
                            </IconButton>
                          </div>
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            {ev.title}
                          </div>
                          {ev.description && (
                            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                              {ev.description}
                            </p>
                          )}

                          {/* Live Entity badges */}
                          {linkedIds.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {linkedIds.map((eid) => {
                                const ent = entitiesById.get(eid);
                                if (!ent) return null;
                                return (
                                  <button
                                    key={eid}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenEntity(ent.id);
                                    }}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
                                  >
                                    <span>{ent.name}</span>
                                    <ArrowUpRight className="w-2.5 h-2.5" />
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Point-in-Time Entity State Milestones */}
                          {evStates.length > 0 && (
                            <div className="pt-1 border-t border-[var(--border-subtle)] space-y-0.5">
                              {evStates.map((st, idx) => (
                                <div
                                  key={`${st.entity.id}-${idx}`}
                                  className="text-[10px] text-amber-300 truncate"
                                >
                                  ● {st.entity.name}: {st.status || st.label}
                                  {st.location ? ` (${st.location})` : ''}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => openNewEvent(era.id, trackName)}
                      className="w-full py-1 rounded-lg text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                    >
                      + Evento aqui
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Event Modal */}
      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editingEventId ? 'Editar Evento' : 'Novo Evento na Cronologia'}
        maxWidthClass="max-w-lg"
        footer={
          <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEventModalOpen(false)}>
              Cancelar
            </Button>
            <Button size="sm" variant="primary" onClick={handleSaveEvent}>
              Salvar Evento
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
            placeholder="Título do evento..."
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs">
              <span className="text-[11px] text-[var(--text-secondary)]">Rótulo de Data Livre</span>
              <Input
                uiSize="sm"
                value={evDateLabel}
                onChange={(e) => setEvDateLabel(e.target.value)}
                placeholder="Ex.: Lua Vermelha, Ano III..."
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[11px] text-[var(--text-secondary)]">Ordem na Era</span>
              <Input
                uiSize="sm"
                type="number"
                value={evOrder}
                onChange={(e) => setEvOrder(Number(e.target.value))}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs">
              <span className="text-[11px] text-[var(--text-secondary)]">Era Ficcional</span>
              <Select uiSize="sm" value={evEraId} onChange={(e) => setEvEraId(e.target.value)}>
                {effectiveEras.map((er) => (
                  <option key={er.id} value={er.id}>
                    {er.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[11px] text-[var(--text-secondary)]">Trilha (Arco / Personagem)</span>
              <Input
                uiSize="sm"
                value={evTrack}
                onChange={(e) => setEvTrack(e.target.value)}
                placeholder="Ex.: Arco de Lyra, Guerra do Norte..."
              />
            </label>
          </div>
          <Textarea
            rows={3}
            value={evDesc}
            onChange={(e) => setEvDesc(e.target.value)}
            placeholder="Descrição do acontecimento..."
          />
          {entities.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] text-[var(--text-secondary)] block">
                Entidades envolvidas (atualiza nome/status automaticamente)
              </span>
              <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto odira-scroll">
                {entities.map((ent) => {
                  const selected = evEntityIds.includes(ent.id);
                  return (
                    <button
                      key={ent.id}
                      type="button"
                      onClick={() => toggleEntityInEvent(ent.id)}
                      className={`px-2 py-0.5 rounded-full text-[11px] border cursor-pointer ${
                        selected
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] border-transparent'
                          : 'bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {ent.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Era Modal */}
      <Modal
        open={eraModalOpen}
        onClose={() => setEraModalOpen(false)}
        title="Nova Era Ficcional"
        maxWidthClass="max-w-sm"
        footer={
          <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEraModalOpen(false)}>
              Cancelar
            </Button>
            <Button size="sm" variant="primary" onClick={handleAddEra}>
              Criar Era
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input
            value={newEraName}
            onChange={(e) => setNewEraName(e.target.value)}
            placeholder="Ex.: Era das Cinzas, Primeira Travessia..."
          />
          <Textarea
            rows={2}
            value={newEraDesc}
            onChange={(e) => setNewEraDesc(e.target.value)}
            placeholder="Descrição curta da era..."
          />
          <label className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Cor da Era</span>
            <input
              type="color"
              value={newEraColor}
              onChange={(e) => setNewEraColor(e.target.value)}
              className="w-8 h-8 rounded bg-transparent cursor-pointer"
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
