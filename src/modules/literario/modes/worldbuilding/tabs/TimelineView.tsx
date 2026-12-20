import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlignLeft,
  ArrowUpRight,
  CalendarClock,
  Columns3,
  Copy,
  Edit3,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  TimelineCategory,
  TimelineEra,
  TimelineEvent,
  VaultNote,
  WorldBibleEntry,
  WorldMap,
} from '../../../../../core/types/vault';
import { TIMELINE_CATEGORY_LABELS } from '../../../../../core/types/vault';
import { generateId, normalizeText, sortTimelineEvents } from '../../../../../shared/utils/vaultLogic';
import { useContextMenu } from '../../../../../shared/ui/ContextMenu';
import { AccessibleTooltip } from '../../../../../shared/ui';
import {
  WbBottomSheet,
  WbEmptyState,
  WbToolbarIconBtn,
} from '../WorldBuildingPrimitives';
import { WikiLinkText } from '../WikiLinkText';
import {
  collectBacklinksForEvent,
  type WorldBuildingTargetKind,
} from '../worldBuildingWave1Utils';

interface TimelineViewProps {
  universeId: string;
  eras: TimelineEra[];
  events: TimelineEvent[];
  notes: VaultNote[];
  bibleEntries?: WorldBibleEntry[];
  maps?: WorldMap[];
  focusedEventId?: string | null;
  settings?: AppSettings;
  onSaveEvent: (event: TimelineEvent) => void;
  onDeleteEvent: (eventId: string) => void;
  onUpdateEras: (eras: TimelineEra[]) => void;
  onSelectNote: (noteId: string) => void;
  onNavigateTarget?: (kind: WorldBuildingTargetKind, id: string) => void;
}

const CAT_COLORS: Record<TimelineCategory, string> = {
  politica: '#1D4ED8',
  guerra: '#B91C1C',
  descoberta: '#0F766E',
  biografia: '#6D28D9',
  catastrofe: '#C2410C',
  historia: '#B45309',
};

export function TimelineView({
  universeId,
  eras,
  events,
  notes,
  bibleEntries = [],
  maps = [],
  focusedEventId,
  settings,
  onSaveEvent,
  onDeleteEvent,
  onUpdateEras,
  onSelectNote,
  onNavigateTarget,
}: TimelineViewProps) {
  const { openMenu } = useContextMenu();
  const defaultTimelineLayout =
    settings?.timeline.defaultView === 'trilhas' ? 'parallel' : 'vertical';
  const [layout, setLayout] = useState<'vertical' | 'parallel'>(defaultTimelineLayout);
  useEffect(() => {
    setLayout(defaultTimelineLayout);
  }, [defaultTimelineLayout]);
  const showImportance = settings?.timeline.showImportance !== false;
  const showCategories = settings?.timeline.showCategories !== false;
  const [eraFilter, setEraFilter] = useState<string>('todas');
  const [catFilter, setCatFilter] = useState<TimelineCategory | 'todas'>('todas');
  const [entityFilter, setEntityFilter] = useState<string>('todos');
  const [search, setSearch] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(focusedEventId || events[0]?.id || null);
  useEffect(() => {
    if (focusedEventId) {
      setSelectedEventId(focusedEventId);
    }
  }, [focusedEventId]);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [eraModalOpen, setEraModalOpen] = useState(false);
  const [draggedEventId, setDraggedEventId] = useState<string | null>(null);
  const [dragOverEraId, setDragOverEraId] = useState<string | null>(null);

  // Event form state
  const [draftId, setDraftId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [year, setYear] = useState('0');
  const [endYear, setEndYear] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [eraId, setEraId] = useState(eras[0]?.id || '');
  const [category, setCategory] = useState<TimelineCategory>('historia');
  const [importance, setImportance] = useState(4);
  const [description, setDescription] = useState('');
  const [linkedNoteIds, setLinkedNoteIds] = useState<string[]>([]);
  const [formError, setFormError] = useState('');

  // New era form state
  const [newEraName, setNewEraName] = useState('');
  const [newEraStart, setNewEraStart] = useState('361');
  const [newEraEnd, setNewEraEnd] = useState('500');
  const [newEraSuffix, setNewEraSuffix] = useState('DM');

  const filterableCharacters = useMemo(
    () =>
      notes
        .filter((n) => n.type === 'personagem')
        .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')),
    [notes]
  );

  const filterableLocations = useMemo(
    () =>
      notes
        .filter((n) => n.type === 'lugar' || n.type === 'mundo')
        .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')),
    [notes]
  );

  const selectedEntityNote = useMemo(
    () => (entityFilter === 'todos' ? null : notes.find((n) => n.id === entityFilter) || null),
    [entityFilter, notes]
  );

  const sortedEvents = useMemo(() => {
    const q = normalizeText(search);
    const entityTokens = selectedEntityNote
      ? [selectedEntityNote.title, ...(selectedEntityNote.aliases || [])]
          .map((s) => normalizeText(s))
          .filter((s) => s.length >= 2)
      : [];

    return sortTimelineEvents(
      events.filter((ev) => {
        if (eraFilter !== 'todas' && ev.eraId !== eraFilter) return false;
        if (catFilter !== 'todas' && ev.category !== catFilter) return false;
        if (selectedEntityNote) {
          const isLinked = ev.linkedNoteIds.includes(selectedEntityNote.id);
          const haystack = normalizeText(`${ev.title} ${ev.description}`);
          const mentionsEntity = entityTokens.some((tok) => haystack.includes(tok));
          if (!isLinked && !mentionsEntity) return false;
        }
        if (
          q &&
          !normalizeText(`${ev.title} ${ev.dateLabel} ${ev.description}`).includes(q)
        ) {
          return false;
        }
        return true;
      })
    );
  }, [events, eraFilter, catFilter, selectedEntityNote, search]);

  const selectedEvent = events.find((e) => e.id === selectedEventId) || null;

  const openCreateModal = () => {
    setDraftId(null);
    setTitle('');
    setYear('245');
    setEndYear('');
    setDateLabel('');
    setEraId(eras[eras.length - 1]?.id || '');
    setCategory('historia');
    setImportance(4);
    setDescription('');
    setLinkedNoteIds([]);
    setFormError('');
    setEditorOpen(true);
  };

  const openEditModal = (ev: TimelineEvent) => {
    setDraftId(ev.id);
    setTitle(ev.title);
    setYear(String(ev.year));
    setEndYear(ev.endYear != null ? String(ev.endYear) : '');
    setDateLabel(ev.dateLabel);
    setEraId(ev.eraId);
    setCategory(ev.category);
    setImportance(ev.importance);
    setDescription(ev.description);
    setLinkedNoteIds(ev.linkedNoteIds);
    setFormError('');
    setEditorOpen(true);
  };

  const handleSubmitEvent = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Informe o título do marco histórico.');
      return;
    }
    const parsedYear = Number(year);
    if (!Number.isFinite(parsedYear)) {
      setFormError('Informe um ano numérico válido (ex.: -120 ou 245).');
      return;
    }
    const parsedEnd = endYear.trim() !== '' ? Number(endYear) : null;
    if (parsedEnd !== null && (!Number.isFinite(parsedEnd) || parsedEnd < parsedYear)) {
      setFormError('O ano final deve ser maior ou igual ao ano inicial.');
      return;
    }
    const eraObj = eras.find((er) => er.id === eraId);
    const autoLabel =
      dateLabel.trim() ||
      `${Math.abs(parsedYear)}${parsedEnd !== null ? `–${Math.abs(parsedEnd)}` : ''} ${
        eraObj?.suffix || (parsedYear < 0 ? 'AC' : 'DC')
      }`;

    const record: TimelineEvent = {
      id: draftId || generateId('ev'),
      universeId,
      title: title.trim(),
      year: parsedYear,
      endYear: parsedEnd,
      dateLabel: autoLabel,
      eraId: eraId || eras[0]?.id || '',
      track: 'Geral',
      category,
      importance,
      description: description.trim(),
      linkedNoteIds,
    };
    onSaveEvent(record);
    setSelectedEventId(record.id);
    setEditorOpen(false);
  };

  const handleAddEra = (e: FormEvent) => {
    e.preventDefault();
    if (!newEraName.trim()) return;
    const s = Number(newEraStart);
    const en = Number(newEraEnd);
    if (!Number.isFinite(s) || !Number.isFinite(en)) return;
    const palette = ['#1D4ED8', '#0F766E', '#B45309', '#6D28D9', '#475569'];
    const created: TimelineEra = {
      id: generateId('era'),
      name: newEraName.trim(),
      startYear: Math.min(s, en),
      endYear: Math.max(s, en),
      suffix: newEraSuffix.trim() || 'DC',
      color: palette[eras.length % palette.length],
      description: '',
    };
    onUpdateEras([...eras, created].sort((a, b) => a.startYear - b.startYear));
    setNewEraName('');
  };

  const toggleLinkedNote = (id: string) => {
    setLinkedNoteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openEventMenu = (e: React.MouseEvent, ev: TimelineEvent) => {
    setSelectedEventId(ev.id);
    const firstNote = ev.linkedNoteIds.map((nid) => notes.find((n) => n.id === nid)).find(Boolean);
    openMenu(
      e,
      [
        {
          id: `tl_edit_${ev.id}`,
          label: 'Editar marco',
          icon: <Edit3 className="w-3.5 h-3.5" />,
          onSelect: () => openEditModal(ev),
        },
        ...(firstNote
          ? [
              {
                id: `tl_note_${ev.id}`,
                label: `Abrir ${firstNote.title}`,
                icon: <ArrowUpRight className="w-3.5 h-3.5" />,
                onSelect: () => onSelectNote(firstNote.id),
              },
            ]
          : []),
        {
          id: `tl_dup_${ev.id}`,
          label: 'Duplicar marco',
          icon: <Copy className="w-3.5 h-3.5" />,
          onSelect: () =>
            onSaveEvent({
              ...ev,
              id: generateId('ev'),
              title: `${ev.title} (cópia)`,
            }),
        },
        { type: 'divider', id: `tl_div_${ev.id}` },
        {
          id: `tl_del_${ev.id}`,
          label: 'Excluir marco',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          danger: true,
          onSelect: () => {
            onDeleteEvent(ev.id);
            if (selectedEventId === ev.id) setSelectedEventId(null);
          },
        },
      ],
      ev.title
    );
  };

  const openTimelineBgMenu = (e: React.MouseEvent) => {
    openMenu(
      e,
      [
        {
          id: 'tl_bg_new',
          label: 'Novo marco histórico',
          icon: <Plus className="w-3.5 h-3.5" />,
          onSelect: openCreateModal,
        },
        {
          id: 'tl_bg_eras',
          label: 'Gerenciar eras',
          onSelect: () => setEraModalOpen(true),
        },
        {
          id: 'tl_bg_switch',
          label: layout === 'vertical' ? 'Alternar para Eras Paralelas' : 'Alternar para Crônica',
          icon: layout === 'vertical' ? <Columns3 className="w-3.5 h-3.5" /> : <AlignLeft className="w-3.5 h-3.5" />,
          onSelect: () => setLayout((l) => (l === 'vertical' ? 'parallel' : 'vertical')),
        },
      ],
      'Cronologia'
    );
  };

  const hasActiveFilters =
    eraFilter !== 'todas' ||
    catFilter !== 'todas' ||
    entityFilter !== 'todos' ||
    search.trim().length > 0;

  const handleSelectEvent = (evId: string) => {
    setSelectedEventId(evId);
    setMobileDetailOpen(true);
  };

  const renderCategoryPill = (cat: TimelineCategory) => {
    const color = CAT_COLORS[cat];
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--wb-border-hairline)] text-[10px] font-medium text-[var(--text-primary)]">
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
        <span>{TIMELINE_CATEGORY_LABELS[cat]}</span>
      </span>
    );
  };

  const handleDuplicateEvent = (ev: TimelineEvent) => {
    const cloned: TimelineEvent = {
      ...ev,
      id: generateId('ev'),
      title: `${ev.title} (cópia)`,
    };
    onSaveEvent(cloned);
    setSelectedEventId(cloned.id);
  };

  const renderInspectorBody = (ev: TimelineEvent, closeSheetOnAction = false) => {
    const eraObj = eras.find((er) => er.id === ev.eraId);
    const eventBacklinks = collectBacklinksForEvent(ev, bibleEntries, notes);
    return (
      <div className="p-5 space-y-5">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span className="font-mono tabular-nums text-[var(--accent-primary)] font-semibold">
              {ev.dateLabel}
            </span>
            {showImportance && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--wb-border-hairline)] text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
                Peso {ev.importance}/5
              </span>
            )}
          </div>
          <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)] leading-snug">
            {ev.title}
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {showCategories && renderCategoryPill(ev.category)}
            {eraObj && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] text-[10px] font-medium text-[var(--text-secondary)]">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: eraObj.color || 'var(--accent-primary)' }}
                  aria-hidden="true"
                />
                <span>{eraObj.name}</span>
              </span>
            )}
          </div>
        </div>

        <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
          {ev.description ? (
            <WikiLinkText
              text={ev.description}
              bibleEntries={bibleEntries}
              notes={notes}
              events={events}
              maps={maps}
              onNavigate={(kind, id) => {
                if (closeSheetOnAction) setMobileDetailOpen(false);
                onNavigateTarget?.(kind, id);
              }}
            />
          ) : (
            'Sem descrição detalhada.'
          )}
        </p>

        {eventBacklinks.length > 0 && (
          <div className="space-y-2 pt-3.5 border-t border-[var(--wb-border-hairline)]">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              Citado em ({eventBacklinks.length})
            </div>
            <div className="space-y-1.5">
              {eventBacklinks.map((bl) => (
                <button
                  key={`${bl.kind}-${bl.id}`}
                  type="button"
                  onClick={() => {
                    if (closeSheetOnAction) setMobileDetailOpen(false);
                    onNavigateTarget?.(bl.kind, bl.id);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-[var(--accent-primary)] bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] rounded-xl hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer"
                >
                  <span className="truncate">{bl.title}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Linked Notes */}
        <div className="space-y-2 pt-3.5 border-t border-[var(--wb-border-hairline)]">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
            Notas e fichas vinculadas
          </div>
          {ev.linkedNoteIds.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]/80">
              Nenhuma nota vinculada a este marco.
            </p>
          ) : (
            <div className="space-y-1.5">
              {ev.linkedNoteIds.map((nid) => {
                const n = notes.find((x) => x.id === nid);
                if (!n) return null;
                return (
                  <button
                    key={nid}
                    type="button"
                    onClick={() => {
                      if (closeSheetOnAction) setMobileDetailOpen(false);
                      onSelectNote(nid);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-[var(--accent-primary)] bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] rounded-xl hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer"
                  >
                    <span className="truncate">{n.title}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 pt-3.5 border-t border-[var(--wb-border-hairline)]">
          <button
            type="button"
            onClick={() => {
              if (closeSheetOnAction) setMobileDetailOpen(false);
              openEditModal(ev);
            }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--text-primary)] bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] rounded-xl hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Editar marco</span>
          </button>
          <WbToolbarIconBtn
            label="Duplicar marco"
            variant="secondary"
            onClick={() => {
              if (closeSheetOnAction) setMobileDetailOpen(false);
              handleDuplicateEvent(ev);
            }}
          >
            <Copy className="w-3.5 h-3.5" />
          </WbToolbarIconBtn>
          <AccessibleTooltip content="Excluir marco histórico">
            <button
              type="button"
              onClick={() => {
                onDeleteEvent(ev.id);
                setSelectedEventId(null);
                setMobileDetailOpen(false);
              }}
              aria-label={`Excluir marco ${ev.title}`}
              className="p-2 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 border border-[var(--wb-border-hairline)] rounded-xl transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </AccessibleTooltip>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Compact Studio Header & Filter Strip */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h1 className="font-editorial text-lg sm:text-xl font-semibold text-[var(--text-primary)] tracking-tight truncate">
              Cronologia
            </h1>
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
              {sortedEvents.length} {sortedEvents.length === 1 ? 'marco' : 'marcos'} · {eras.length}{' '}
              {eras.length === 1 ? 'era' : 'eras'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Collapsible Mobile Filter Toggle */}
            <div className="md:hidden relative">
              <WbToolbarIconBtn
                label="Filtros da cronologia"
                active={mobileFiltersOpen || hasActiveFilters}
                variant="secondary"
                onClick={() => setMobileFiltersOpen((v) => !v)}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              {hasActiveFilters && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--accent-primary)] ring-2 ring-[var(--bg-surface)]"
                />
              )}
            </div>

            {/* Segmented View Toggle: Crônica / Paralelas */}
            <div
              role="tablist"
              aria-label="Formato da cronologia"
              className="flex items-center gap-0.5 p-0.5 bg-[var(--bg-app)] rounded-xl border border-[var(--wb-border-hairline)]"
            >
              <AccessibleTooltip content="Crônica vertical" side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={layout === 'vertical'}
                  aria-label="Crônica vertical"
                  onClick={() => setLayout('vertical')}
                  className={`inline-flex items-center justify-center w-8 h-7 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    layout === 'vertical'
                      ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Eras Paralelas (Comparativo)" side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={layout === 'parallel'}
                  aria-label="Comparativo de Eras Paralelas"
                  onClick={() => setLayout('parallel')}
                  className={`inline-flex items-center justify-center w-8 h-7 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    layout === 'parallel'
                      ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Columns3 className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>

            <WbToolbarIconBtn
              label="Gerenciar eras do calendário"
              variant="secondary"
              onClick={() => setEraModalOpen(true)}
            >
              <Layers className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>

            <AccessibleTooltip content="Novo marco histórico" side="bottom">
              <button
                type="button"
                onClick={openCreateModal}
                aria-label="Novo marco histórico"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] bg-[var(--accent-primary)] hover:brightness-110 rounded-full shadow-sm transition cursor-pointer active:scale-[0.97]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Evento</span>
              </button>
            </AccessibleTooltip>
          </div>
        </div>

        {/* Compact Filter Strip (always visible >= md, collapsible on mobile) */}
        <div
          className={`${
            mobileFiltersOpen ? 'flex' : 'hidden'
          } md:flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--wb-border-hairline)]`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={eraFilter}
              aria-label="Filtrar por era"
              onChange={(e) => setEraFilter(e.target.value)}
              className="wb-input-tonal px-2.5 py-1 text-xs rounded-xl text-[var(--text-primary)]"
            >
              <option value="todas" className="bg-[var(--bg-surface)]">
                Todas as eras
              </option>
              {eras.map((er) => (
                <option key={er.id} value={er.id} className="bg-[var(--bg-surface)]">
                  {er.name} ({er.startYear} a {er.endYear})
                </option>
              ))}
            </select>

            {showCategories && (
              <select
                value={catFilter}
                aria-label="Filtrar por categoria"
                onChange={(e) => setCatFilter(e.target.value as TimelineCategory | 'todas')}
                className="wb-input-tonal px-2.5 py-1 text-xs rounded-xl text-[var(--text-primary)]"
              >
                <option value="todas" className="bg-[var(--bg-surface)]">
                  Todas categorias
                </option>
                {(Object.keys(TIMELINE_CATEGORY_LABELS) as TimelineCategory[]).map((c) => (
                  <option key={c} value={c} className="bg-[var(--bg-surface)]">
                    {TIMELINE_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            )}

            <select
              value={entityFilter}
              aria-label="Filtrar por personagem ou local"
              onChange={(e) => setEntityFilter(e.target.value)}
              className="wb-input-tonal px-2.5 py-1 text-xs rounded-xl text-[var(--text-primary)] max-w-[200px]"
            >
              <option value="todos" className="bg-[var(--bg-surface)]">
                Personagem / Local
              </option>
              {filterableCharacters.length > 0 && (
                <optgroup label="Personagens">
                  {filterableCharacters.map((ch) => (
                    <option key={ch.id} value={ch.id} className="bg-[var(--bg-surface)]">
                      {ch.title}
                    </option>
                  ))}
                </optgroup>
              )}
              {filterableLocations.length > 0 && (
                <optgroup label="Locais & Mundos">
                  {filterableLocations.map((loc) => (
                    <option key={loc.id} value={loc.id} className="bg-[var(--bg-surface)]">
                      {loc.title}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            {entityFilter !== 'todos' && (
              <button
                type="button"
                onClick={() => setEntityFilter('todos')}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-full bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)] hover:brightness-110 transition cursor-pointer"
              >
                <span>{selectedEntityNote?.title}</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="relative flex-1 sm:flex-initial min-w-[160px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar evento..."
              aria-label="Buscar na cronologia"
              className="wb-input-tonal pl-8 pr-3 py-1 text-xs rounded-xl text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/75 w-full sm:w-44"
            />
          </div>
        </div>
      </div>

      {/* Body + Detail Panel */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div onContextMenu={openTimelineBgMenu} className="flex-1 overflow-auto p-4 sm:p-6">
          {/* Character / Entity Lifespan Banner */}
          {selectedEntityNote && sortedEvents.length > 0 && (
            <div className="wb-surface-card rounded-2xl p-4 mb-5 max-w-4xl mx-auto space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                    Linha de Vida · {selectedEntityNote.type === 'personagem' ? 'Personagem' : 'Local'}
                  </div>
                  <h2 className="font-editorial text-lg font-semibold text-[var(--text-primary)]">
                    {selectedEntityNote.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                  <span>{sortedEvents[0]?.dateLabel}</span>
                  <span>→</span>
                  <span>{sortedEvents[sortedEvents.length - 1]?.dateLabel}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] text-[10px] font-semibold">
                    {sortedEvents.length} {sortedEvents.length === 1 ? 'marco' : 'marcos'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
                {sortedEvents.slice(0, 10).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => handleSelectEvent(ev.id)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] whitespace-nowrap border transition cursor-pointer ${
                      ev.id === selectedEventId
                        ? 'bg-[var(--wb-accent-soft)] border-[var(--wb-accent-ring)] text-[var(--accent-primary)] font-medium'
                        : 'bg-[var(--bg-app)]/70 border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-75 mr-1.5">{ev.dateLabel}</span>
                    <span>{ev.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {sortedEvents.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <WbEmptyState
                icon={<CalendarClock className="w-7 h-7" />}
                title={
                  events.length === 0
                    ? 'Nenhum marco histórico registrado'
                    : 'Nenhum marco encontrado com os filtros atuais'
                }
                action={
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--accent-contrast)] bg-[var(--accent-primary)] hover:brightness-110 rounded-full shadow-sm transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar primeiro marco</span>
                  </button>
                }
              />
            </div>
          ) : layout === 'parallel' ? (
            /* Comparative Parallel Eras Side-by-Side Gallery Columns */
            (() => {
              const displayedEras =
                eraFilter === 'todas' ? eras : eras.filter((er) => er.id === eraFilter);
              const knownEraIds = new Set(eras.map((er) => er.id));
              const unassignedEvents = sortedEvents.filter((ev) => !knownEraIds.has(ev.eraId));
              return (
                <div className="flex items-start gap-4 overflow-x-auto pb-24 min-h-full">
                  {displayedEras.map((er) => {
                    const eraEvents = sortedEvents.filter((ev) => ev.eraId === er.id);
                    const eraColor = er.color || 'var(--accent-primary)';
                    const isDropTarget = dragOverEraId === er.id && draggedEventId !== null;
                    return (
                      <section
                        key={er.id}
                        aria-label={`Era ${er.name}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverEraId(er.id);
                        }}
                        onDragLeave={() => setDragOverEraId((cur) => (cur === er.id ? null : cur))}
                        onDrop={(e) => {
                          e.preventDefault();
                          const ev = events.find((x) => x.id === draggedEventId);
                          if (ev && ev.eraId !== er.id) {
                            onSaveEvent({ ...ev, eraId: er.id });
                          }
                          setDraggedEventId(null);
                          setDragOverEraId(null);
                        }}
                        className={`wb-surface-card w-[275px] sm:w-[320px] shrink-0 rounded-2xl overflow-hidden flex flex-col transition-shadow ${
                          isDropTarget ? 'ring-2 ring-[var(--accent-primary)]' : ''
                        }`}
                      >
                        <div
                          className="px-4 py-3.5 border-b border-[var(--wb-border-hairline)] space-y-1.5 relative"
                          style={{
                            borderTop: `3px solid ${eraColor}`,
                            backgroundImage: `linear-gradient(180deg, color-mix(in srgb, ${eraColor} 12%, transparent) 0%, transparent 100%)`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="font-editorial text-base font-semibold text-[var(--text-primary)] truncate">
                              {er.name}
                            </h2>
                            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--wb-border-hairline)] text-[10px] font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                              {eraEvents.length}
                            </span>
                          </div>
                          <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--bg-app)]/70 text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                            {er.startYear} → {er.endYear} {er.suffix}
                          </div>
                          {er.description && (
                            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                              {er.description}
                            </p>
                          )}
                        </div>

                        <div className="p-3 space-y-2.5 flex-1">
                          {eraEvents.length === 0 ? (
                            <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
                              Sem marcos nesta era.
                            </div>
                          ) : (
                            eraEvents.map((ev) => {
                              const isSelected = ev.id === selectedEventId;
                              return (
                                <div
                                  key={ev.id}
                                  role="button"
                                  tabIndex={0}
                                  draggable
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData('text/plain', ev.id);
                                    setDraggedEventId(ev.id);
                                  }}
                                  onDragEnd={() => {
                                    setDraggedEventId(null);
                                    setDragOverEraId(null);
                                  }}
                                  onClick={() => handleSelectEvent(ev.id)}
                                  onDoubleClick={() => openEditModal(ev)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      handleSelectEvent(ev.id);
                                    }
                                  }}
                                  onContextMenu={(e) => openEventMenu(e, ev)}
                                  className={`p-3 rounded-xl text-left transition-all cursor-pointer space-y-1.5 ${
                                    isSelected
                                      ? 'bg-[var(--wb-accent-soft)] ring-1 ring-[var(--wb-accent-ring)]'
                                      : 'bg-[var(--wb-surface-layer)] hover:bg-[var(--wb-surface-hover)]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-[10px]">
                                    <span className="font-mono font-semibold text-[var(--accent-primary)] tabular-nums">
                                      {ev.dateLabel}
                                    </span>
                                    {showCategories && renderCategoryPill(ev.category)}
                                  </div>
                                  <div className="font-editorial text-sm font-semibold text-[var(--text-primary)] leading-snug">
                                    {ev.title}
                                  </div>
                                  {ev.description && (
                                    <p className="text-[11px] text-[var(--text-secondary)] line-clamp-4 whitespace-pre-wrap leading-relaxed">
                                      {ev.description}
                                    </p>
                                  )}
                                  {ev.linkedNoteIds.length > 0 && (
                                    <div className="flex flex-wrap gap-1 pt-1">
                                      {ev.linkedNoteIds.slice(0, 3).map((nid) => {
                                        const ln = notes.find((n) => n.id === nid);
                                        if (!ln) return null;
                                        return (
                                          <button
                                            key={nid}
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onSelectNote(nid);
                                            }}
                                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] text-[10px] font-medium hover:underline cursor-pointer"
                                          >
                                            <span className="truncate max-w-[110px]">{ln.title}</span>
                                            <ArrowUpRight className="w-2.5 h-2.5 shrink-0" />
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </section>
                    );
                  })}

                  {unassignedEvents.length > 0 && (
                    <section className="wb-surface-card w-[275px] sm:w-[320px] shrink-0 rounded-2xl overflow-hidden flex flex-col">
                      <div className="px-4 py-3.5 border-b border-[var(--wb-border-hairline)] bg-[var(--wb-surface-layer)] flex items-center justify-between">
                        <h2 className="font-editorial text-base font-semibold text-[var(--text-primary)]">
                          Sem Era Definida
                        </h2>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--wb-border-hairline)] text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
                          {unassignedEvents.length}
                        </span>
                      </div>
                      <div className="p-3 space-y-2.5">
                        {unassignedEvents.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => handleSelectEvent(ev.id)}
                            onContextMenu={(e) => openEventMenu(e, ev)}
                            className={`w-full p-3 rounded-xl text-left transition-all space-y-1 cursor-pointer ${
                              ev.id === selectedEventId
                                ? 'bg-[var(--wb-accent-soft)] ring-1 ring-[var(--wb-accent-ring)]'
                                : 'bg-[var(--wb-surface-layer)] hover:bg-[var(--wb-surface-hover)]'
                            }`}
                          >
                            <div className="text-[10px] font-mono font-semibold text-[var(--accent-primary)] tabular-nums">
                              {ev.dateLabel}
                            </div>
                            <div className="font-editorial text-sm font-semibold text-[var(--text-primary)]">
                              {ev.title}
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              );
            })()
          ) : (
            /* Editorial Vertical Chronological Spine (Crônica) */
            <div className="max-w-3xl mx-auto pb-24 relative">
              <div
                aria-hidden="true"
                className="absolute left-[11px] sm:left-[15px] top-3 bottom-24 w-px bg-gradient-to-b from-[var(--wb-accent-ring)] via-[var(--wb-border-hairline)] to-transparent"
              />

              <div className="space-y-4">
                {sortedEvents.map((ev, index) => {
                  const eraObj = eras.find((er) => er.id === ev.eraId);
                  const prevEraId = index > 0 ? sortedEvents[index - 1]?.eraId : null;
                  const showEraHeading = Boolean(eraObj) && ev.eraId !== prevEraId;
                  const isSelected = ev.id === selectedEventId;
                  const catColor = CAT_COLORS[ev.category];

                  return (
                    <div key={ev.id} className="space-y-3">
                      {showEraHeading && eraObj && (
                        <div className="relative pl-8 sm:pl-10 pt-3 first:pt-0 flex items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="absolute left-[6px] sm:left-[10px] w-[11px] h-[11px] rounded-full border-2 border-[var(--bg-app)]"
                            style={{ backgroundColor: eraObj.color || 'var(--accent-primary)' }}
                          />
                          <h2 className="font-editorial text-sm sm:text-base font-semibold text-[var(--text-primary)] tracking-tight">
                            {eraObj.name}
                          </h2>
                          <span className="text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
                            {eraObj.startYear}–{eraObj.endYear} {eraObj.suffix}
                          </span>
                          <div className="h-px flex-1 bg-[var(--wb-border-hairline)]" />
                        </div>
                      )}

                      <div className="relative pl-8 sm:pl-10">
                        <span
                          aria-hidden="true"
                          className="absolute left-[7px] sm:left-[11px] top-5 w-[9px] h-[9px] rounded-full transition-transform duration-150"
                          style={{
                            backgroundColor: catColor,
                            boxShadow: isSelected
                              ? `0 0 0 4px ${catColor}38, 0 0 12px ${catColor}70`
                              : `0 0 0 3px ${catColor}22`,
                            transform: isSelected ? 'scale(1.2)' : 'scale(1)',
                          }}
                        />

                        <button
                          type="button"
                          onClick={() => handleSelectEvent(ev.id)}
                          onDoubleClick={() => openEditModal(ev)}
                          onContextMenu={(e) => openEventMenu(e, ev)}
                          className={`wb-surface-card wb-surface-card-interactive w-full text-left px-4 sm:px-5 py-4 rounded-2xl transition-all cursor-pointer space-y-2 ${
                            isSelected
                              ? 'ring-1 ring-[var(--wb-accent-ring)] bg-[var(--wb-accent-soft)]/50'
                              : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-primary)]">
                              {ev.dateLabel}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {showCategories && renderCategoryPill(ev.category)}
                              {showImportance && (
                                <span className="text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
                                  {ev.importance}/5
                                </span>
                              )}
                            </div>
                          </div>

                          <h3 className="font-editorial text-lg font-semibold text-[var(--text-primary)] leading-snug">
                            {ev.title}
                          </h3>

                          {ev.description && (
                            <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                              {ev.description}
                            </p>
                          )}

                          {ev.linkedNoteIds.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {ev.linkedNoteIds.slice(0, 4).map((nid) => {
                                const ln = notes.find((n) => n.id === nid);
                                if (!ln) return null;
                                return (
                                  <span
                                    key={nid}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] text-[10px] text-[var(--text-secondary)]"
                                  >
                                    {ln.title}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Desktop Selected Event Side Inspector */}
        {selectedEvent && (
          <aside
            aria-label="Detalhes do marco histórico"
            className="hidden lg:flex flex-col w-[320px] shrink-0 border-l border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] overflow-y-auto"
          >
            {renderInspectorBody(selectedEvent, false)}
          </aside>
        )}

        {/* Mobile / Tablet Selected Event Bottom Sheet (< lg) */}
        <div className="lg:hidden">
          <WbBottomSheet
            open={mobileDetailOpen && Boolean(selectedEvent)}
            onClose={() => setMobileDetailOpen(false)}
            title={selectedEvent?.title || 'Detalhes do marco'}
            subtitle={selectedEvent?.dateLabel}
          >
            {selectedEvent && renderInspectorBody(selectedEvent, true)}
          </WbBottomSheet>
        </div>
      </div>

      {/* Add/Edit Event Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/50 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditorOpen(false);
          }}
        >
          <form
            onSubmit={handleSubmitEvent}
            role="dialog"
            aria-modal="true"
            aria-label={draftId ? 'Editar marco' : 'Novo marco histórico'}
            className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-[var(--shadow-elevated)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
                {draftId ? 'Editar marco histórico' : 'Novo marco histórico'}
              </h2>
              <AccessibleTooltip content="Fechar modal">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  aria-label="Fechar"
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
            </div>

            <div className="space-y-1">
              <label htmlFor="ev-title" className="block text-xs font-medium text-[var(--text-secondary)]">
                Título
              </label>
              <input
                id="ev-title"
                type="text"
                autoFocus
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setFormError('');
                }}
                placeholder="Ex.: Tratado da Maré Baixa"
                className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="ev-year" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Ano numérico
                </label>
                <input
                  id="ev-year"
                  type="number"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="wb-input-tonal w-full px-3 py-2 text-sm font-mono rounded-xl text-[var(--text-primary)]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="ev-end" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Ano final (opc.)
                </label>
                <input
                  id="ev-end"
                  type="number"
                  value={endYear}
                  onChange={(e) => setEndYear(e.target.value)}
                  placeholder="—"
                  className="wb-input-tonal w-full px-3 py-2 text-sm font-mono rounded-xl text-[var(--text-primary)]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="ev-label" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Rótulo de data
                </label>
                <input
                  id="ev-label"
                  type="text"
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  placeholder="Auto (ex: 245 DM)"
                  className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="ev-era" className="block text-xs font-medium text-[var(--text-secondary)]">
                Era
              </label>
              <select
                id="ev-era"
                value={eraId}
                onChange={(e) => setEraId(e.target.value)}
                className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl text-[var(--text-primary)]"
              >
                {eras.map((er) => (
                  <option key={er.id} value={er.id} className="bg-[var(--bg-surface)]">
                    {er.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="ev-cat" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Categoria
                </label>
                <select
                  id="ev-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TimelineCategory)}
                  className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl text-[var(--text-primary)]"
                >
                  {(Object.keys(TIMELINE_CATEGORY_LABELS) as TimelineCategory[]).map((c) => (
                    <option key={c} value={c} className="bg-[var(--bg-surface)]">
                      {TIMELINE_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="ev-imp" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Importância (1–5)
                </label>
                <select
                  id="ev-imp"
                  value={importance}
                  onChange={(e) => setImportance(Number(e.target.value))}
                  className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl text-[var(--text-primary)]"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n} className="bg-[var(--bg-surface)]">
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="ev-desc" className="block text-xs font-medium text-[var(--text-secondary)]">
                Descrição
              </label>
              <textarea
                id="ev-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Vincular notas
              </span>
              <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)]">
                {notes.map((n) => (
                  <label
                    key={n.id}
                    className="flex items-center gap-1.5 text-xs text-[var(--text-primary)] cursor-pointer truncate"
                  >
                    <input
                      type="checkbox"
                      checked={linkedNoteIds.includes(n.id)}
                      onChange={() => toggleLinkedNote(n.id)}
                      className="accent-[var(--accent-primary)]"
                    />
                    <span className="truncate">{n.title}</span>
                  </label>
                ))}
              </div>
            </div>

            {formError && <p className="text-xs text-rose-400">{formError}</p>}

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--wb-border-hairline)]">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-[var(--accent-contrast)] bg-[var(--accent-primary)] hover:brightness-110 rounded-full shadow-sm transition cursor-pointer"
              >
                Salvar marco
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Era Management Modal */}
      {eraModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/50 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEraModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gerenciar eras do universo"
            className="w-full max-w-md max-h-[88vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-[var(--shadow-elevated)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg font-semibold text-[var(--text-primary)]">
                Eras do calendário
              </h2>
              <AccessibleTooltip content="Fechar modal">
                <button
                  type="button"
                  onClick={() => setEraModalOpen(false)}
                  aria-label="Fechar"
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </AccessibleTooltip>
            </div>

            <div className="divide-y divide-[var(--wb-border-hairline)] border border-[var(--wb-border-hairline)] rounded-xl bg-[var(--bg-app)]">
              {eras.map((er) => (
                <div key={er.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: er.color || 'var(--accent-primary)' }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--text-primary)] truncate">
                        {er.name}
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                        {er.startYear} a {er.endYear} ({er.suffix})
                      </div>
                    </div>
                  </div>
                  {eras.length > 1 && (
                    <AccessibleTooltip content={`Remover era ${er.name}`}>
                      <button
                        type="button"
                        onClick={() => onUpdateEras(eras.filter((x) => x.id !== er.id))}
                        aria-label={`Remover era ${er.name}`}
                        className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddEra}
              className="space-y-2.5 pt-3 border-t border-[var(--wb-border-hairline)]"
            >
              <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                Adicionar nova era
              </div>
              <input
                type="text"
                value={newEraName}
                onChange={(e) => setNewEraName(e.target.value)}
                placeholder="Nome da era"
                className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl text-[var(--text-primary)]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="number"
                  value={newEraStart}
                  onChange={(e) => setNewEraStart(e.target.value)}
                  placeholder="Início"
                  aria-label="Ano inicial da era"
                  className="wb-input-tonal px-2.5 py-2 text-xs font-mono rounded-xl text-[var(--text-primary)]"
                />
                <input
                  type="number"
                  value={newEraEnd}
                  onChange={(e) => setNewEraEnd(e.target.value)}
                  placeholder="Fim"
                  aria-label="Ano final da era"
                  className="wb-input-tonal px-2.5 py-2 text-xs font-mono rounded-xl text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  value={newEraSuffix}
                  onChange={(e) => setNewEraSuffix(e.target.value)}
                  placeholder="Sigla"
                  aria-label="Sigla da era"
                  className="wb-input-tonal px-2.5 py-2 text-xs rounded-xl text-[var(--text-primary)]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-[var(--accent-contrast)] bg-[var(--accent-primary)] hover:brightness-110 rounded-full shadow-sm transition cursor-pointer"
              >
                Adicionar era
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
