import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  Columns3,
  Copy,
  Edit3,
  Eye,
  GitFork,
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
import { TimelineRootsCanvas } from './TimelineRootsCanvas';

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

type TimelineLayoutMode = 'horizontal' | 'vertical' | 'parallel';

const CAT_COLORS: Record<TimelineCategory, string> = {
  politica: '#1D4ED8',
  guerra: '#B91C1C',
  descoberta: '#0F766E',
  biografia: '#6D28D9',
  catastrofe: '#C2410C',
  historia: '#B45309',
};

function collectDescendantIds(rootId: string, allEvents: TimelineEvent[]): Set<string> {
  const result = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || result.has(current)) continue;
    result.add(current);
    for (const ev of allEvents) {
      if (ev.parentEventId === current && !result.has(ev.id)) {
        queue.push(ev.id);
      }
    }
  }
  return result;
}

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
  const defaultTimelineLayout: TimelineLayoutMode =
    settings?.timeline.defaultView === 'trilhas' ? 'parallel' : 'horizontal';
  const [layout, setLayout] = useState<TimelineLayoutMode>(defaultTimelineLayout);
  useEffect(() => {
    setLayout(defaultTimelineLayout);
  }, [defaultTimelineLayout]);

  const showImportance = settings?.timeline.showImportance !== false;
  const showCategories = settings?.timeline.showCategories !== false;
  const [eraFilter, setEraFilter] = useState<string>('todas');
  const [catFilter, setCatFilter] = useState<TimelineCategory | 'todas'>('todas');
  const [entityFilter, setEntityFilter] = useState<string>('todos');
  const [search, setSearch] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    focusedEventId || events[0]?.id || null
  );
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

  // Modal create/edit form state
  const [draftId, setDraftId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [year, setYear] = useState('0');
  const [endYear, setEndYear] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [eraId, setEraId] = useState(eras[0]?.id || '');
  const [track, setTrack] = useState('Geral');
  const [parentEventId, setParentEventId] = useState<string>('');
  const [category, setCategory] = useState<TimelineCategory>('historia');
  const [importance, setImportance] = useState(4);
  const [description, setDescription] = useState('');
  const [linkedNoteIds, setLinkedNoteIds] = useState<string[]>([]);
  const [formError, setFormError] = useState('');

  // Editable right-panel / bottom-sheet inspector state
  const [inspTitle, setInspTitle] = useState('');
  const [inspYear, setInspYear] = useState('0');
  const [inspEndYear, setInspEndYear] = useState('');
  const [inspDateLabel, setInspDateLabel] = useState('');
  const [inspEraId, setInspEraId] = useState('');
  const [inspTrack, setInspTrack] = useState('Geral');
  const [inspParentEventId, setInspParentEventId] = useState('');
  const [inspCategory, setInspCategory] = useState<TimelineCategory>('historia');
  const [inspImportance, setInspImportance] = useState(4);
  const [inspDescription, setInspDescription] = useState('');
  const [inspLinkedNoteIds, setInspLinkedNoteIds] = useState<string[]>([]);
  const [inspDescPreview, setInspDescPreview] = useState(false);
  const [inspError, setInspError] = useState('');
  const [inspSavedFlash, setInspSavedFlash] = useState(false);

  // New era form state
  const [newEraName, setNewEraName] = useState('');
  const [newEraStart, setNewEraStart] = useState('361');
  const [newEraEnd, setNewEraEnd] = useState('500');
  const [newEraSuffix, setNewEraSuffix] = useState('DM');

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  // Sync inspector draft whenever selectedEvent changes
  useEffect(() => {
    if (!selectedEvent) return;
    setInspTitle(selectedEvent.title);
    setInspYear(String(selectedEvent.year));
    setInspEndYear(selectedEvent.endYear != null ? String(selectedEvent.endYear) : '');
    setInspDateLabel(selectedEvent.dateLabel);
    setInspEraId(selectedEvent.eraId);
    setInspTrack(selectedEvent.track || 'Geral');
    setInspParentEventId(selectedEvent.parentEventId || '');
    setInspCategory(selectedEvent.category);
    setInspImportance(selectedEvent.importance);
    setInspDescription(selectedEvent.description);
    setInspLinkedNoteIds(selectedEvent.linkedNoteIds);
    setInspError('');
  }, [selectedEvent]);

  const existingTracks = useMemo(() => {
    const set = new Set<string>(['Geral']);
    for (const ev of events) {
      if (ev.track?.trim()) set.add(ev.track.trim());
    }
    return Array.from(set);
  }, [events]);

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
          const haystack = normalizeText(`${ev.title} ${ev.description} ${ev.track || ''}`);
          const mentionsEntity = entityTokens.some((tok) => haystack.includes(tok));
          if (!isLinked && !mentionsEntity) return false;
        }
        if (
          q &&
          !normalizeText(`${ev.title} ${ev.dateLabel} ${ev.description} ${ev.track || ''}`).includes(q)
        ) {
          return false;
        }
        return true;
      })
    );
  }, [events, eraFilter, catFilter, selectedEntityNote, search]);

  const openCreateModal = (presetParent?: TimelineEvent) => {
    setDraftId(null);
    setTitle('');
    setYear(presetParent ? String(presetParent.year + 1) : '245');
    setEndYear('');
    setDateLabel('');
    setEraId(presetParent?.eraId || eras[eras.length - 1]?.id || '');
    setTrack(presetParent?.track || 'Geral');
    setParentEventId(presetParent?.id || '');
    setCategory(presetParent?.category || 'historia');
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
    setTrack(ev.track || 'Geral');
    setParentEventId(ev.parentEventId || '');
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
      track: track.trim() || 'Geral',
      parentEventId: parentEventId || null,
      category,
      importance,
      description: description.trim(),
      linkedNoteIds,
    };
    onSaveEvent(record);
    setSelectedEventId(record.id);
    setEditorOpen(false);
  };

  const isInspectorDirty = useMemo(() => {
    if (!selectedEvent) return false;
    const normEnd = inspEndYear.trim() !== '' ? Number(inspEndYear) : null;
    const origEnd = selectedEvent.endYear ?? null;
    const normParent = inspParentEventId || null;
    const origParent = selectedEvent.parentEventId ?? null;
    const sortedInspNotes = [...inspLinkedNoteIds].sort().join(',');
    const sortedOrigNotes = [...selectedEvent.linkedNoteIds].sort().join(',');
    return (
      inspTitle.trim() !== selectedEvent.title ||
      Number(inspYear) !== selectedEvent.year ||
      normEnd !== origEnd ||
      inspDateLabel.trim() !== selectedEvent.dateLabel ||
      inspEraId !== selectedEvent.eraId ||
      (inspTrack.trim() || 'Geral') !== (selectedEvent.track || 'Geral') ||
      normParent !== origParent ||
      inspCategory !== selectedEvent.category ||
      inspImportance !== selectedEvent.importance ||
      inspDescription !== selectedEvent.description ||
      sortedInspNotes !== sortedOrigNotes
    );
  }, [
    selectedEvent,
    inspTitle,
    inspYear,
    inspEndYear,
    inspDateLabel,
    inspEraId,
    inspTrack,
    inspParentEventId,
    inspCategory,
    inspImportance,
    inspDescription,
    inspLinkedNoteIds,
  ]);

  const handleSaveInspector = (e?: FormEvent) => {
    e?.preventDefault();
    if (!selectedEvent) return;
    if (!inspTitle.trim()) {
      setInspError('O título não pode ficar vazio.');
      return;
    }
    const parsedYear = Number(inspYear);
    if (!Number.isFinite(parsedYear)) {
      setInspError('Informe um ano numérico válido.');
      return;
    }
    const parsedEnd = inspEndYear.trim() !== '' ? Number(inspEndYear) : null;
    if (parsedEnd !== null && (!Number.isFinite(parsedEnd) || parsedEnd < parsedYear)) {
      setInspError('O ano final deve ser maior ou igual ao inicial.');
      return;
    }
    const eraObj = eras.find((er) => er.id === inspEraId);
    const autoLabel =
      inspDateLabel.trim() ||
      `${Math.abs(parsedYear)}${parsedEnd !== null ? `–${Math.abs(parsedEnd)}` : ''} ${
        eraObj?.suffix || (parsedYear < 0 ? 'AC' : 'DC')
      }`;

    onSaveEvent({
      ...selectedEvent,
      title: inspTitle.trim(),
      year: parsedYear,
      endYear: parsedEnd,
      dateLabel: autoLabel,
      eraId: inspEraId || selectedEvent.eraId,
      track: inspTrack.trim() || 'Geral',
      parentEventId: inspParentEventId || null,
      category: inspCategory,
      importance: inspImportance,
      description: inspDescription,
      linkedNoteIds: inspLinkedNoteIds,
    });
    setInspError('');
    setInspSavedFlash(true);
    window.setTimeout(() => setInspSavedFlash(false), 1600);
  };

  const handleForkFromSelected = (ev: TimelineEvent) => {
    const forked: TimelineEvent = {
      id: generateId('ev'),
      universeId,
      title: `Desdobramento: ${ev.title}`,
      year: ev.year + 1,
      endYear: null,
      dateLabel: `${Math.abs(ev.year + 1)} ${
        eras.find((er) => er.id === ev.eraId)?.suffix || (ev.year + 1 < 0 ? 'AC' : 'DC')
      }`,
      eraId: ev.eraId,
      track: ev.track || 'Geral',
      parentEventId: ev.id,
      category: ev.category,
      importance: Math.max(1, ev.importance - 1),
      description: '',
      linkedNoteIds: [],
    };
    onSaveEvent(forked);
    setSelectedEventId(forked.id);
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

  const toggleInspLinkedNote = (id: string) => {
    setInspLinkedNoteIds((prev) =>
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
          label: 'Abrir editor completo',
          icon: <Edit3 className="w-3.5 h-3.5" />,
          onSelect: () => openEditModal(ev),
        },
        {
          id: `tl_fork_${ev.id}`,
          label: 'Criar bifurcação a partir deste marco',
          icon: <GitFork className="w-3.5 h-3.5" />,
          onSelect: () => handleForkFromSelected(ev),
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
          onSelect: () => openCreateModal(),
        },
        {
          id: 'tl_bg_eras',
          label: 'Gerenciar eras',
          onSelect: () => setEraModalOpen(true),
        },
        {
          id: 'tl_bg_orient',
          label:
            layout === 'horizontal'
              ? 'Alternar para Raízes Verticais'
              : 'Alternar para Raízes Horizontais',
          icon:
            layout === 'horizontal' ? (
              <ArrowDown className="w-3.5 h-3.5" />
            ) : (
              <ArrowRight className="w-3.5 h-3.5" />
            ),
          onSelect: () => setLayout((l) => (l === 'horizontal' ? 'vertical' : 'horizontal')),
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
    const eventBacklinks = collectBacklinksForEvent(ev, bibleEntries, notes);
    const forbiddenParents = collectDescendantIds(ev.id, events);
    const candidateParents = sortTimelineEvents(
      events.filter((cand) => !forbiddenParents.has(cand.id))
    );

    return (
      <form onSubmit={handleSaveInspector} className="p-4 sm:p-5 space-y-4">
        {/* Top Actions Strip */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--wb-border-hairline)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: CAT_COLORS[inspCategory] }}
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)] truncate">
              Detalhes do Marco
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <WbToolbarIconBtn
              label="Bifurcar novo marco a partir deste"
              variant="secondary"
              onClick={() => handleForkFromSelected(ev)}
            >
              <GitFork className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>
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
            <WbToolbarIconBtn
              label={`Excluir marco ${ev.title}`}
              variant="danger"
              onClick={() => {
                onDeleteEvent(ev.id);
                setSelectedEventId(null);
                setMobileDetailOpen(false);
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>
          </div>
        </div>

        {/* Title */}
        <div className="space-y-1">
          <label
            htmlFor="insp-title"
            className="block text-[11px] font-medium text-[var(--text-secondary)]"
          >
            Título
          </label>
          <input
            id="insp-title"
            type="text"
            value={inspTitle}
            onChange={(e) => {
              setInspTitle(e.target.value);
              setInspError('');
            }}
            className="wb-input-tonal w-full px-3 py-1.5 text-sm font-editorial font-semibold rounded-xl text-[var(--text-primary)]"
          />
        </div>

        {/* Year / EndYear / DateLabel */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label
              htmlFor="insp-year"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Ano
            </label>
            <input
              id="insp-year"
              type="number"
              value={inspYear}
              onChange={(e) => setInspYear(e.target.value)}
              className="wb-input-tonal w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-xl text-[var(--text-primary)]"
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="insp-end-year"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Ano final (opc.)
            </label>
            <input
              id="insp-end-year"
              type="number"
              value={inspEndYear}
              onChange={(e) => setInspEndYear(e.target.value)}
              placeholder="—"
              className="wb-input-tonal w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-xl text-[var(--text-primary)]"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="insp-date-label"
            className="block text-[11px] font-medium text-[var(--text-secondary)]"
          >
            Rótulo de data
          </label>
          <input
            id="insp-date-label"
            type="text"
            value={inspDateLabel}
            onChange={(e) => setInspDateLabel(e.target.value)}
            placeholder="Ex.: 245 DM"
            className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-xl text-[var(--text-primary)]"
          />
        </div>

        {/* Era & Track */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-1">
            <label
              htmlFor="insp-era"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Era
            </label>
            <select
              id="insp-era"
              value={inspEraId}
              onChange={(e) => setInspEraId(e.target.value)}
              className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-xl text-[var(--text-primary)]"
            >
              {eras.map((er) => (
                <option key={er.id} value={er.id} className="bg-[var(--bg-surface)]">
                  {er.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label
              htmlFor="insp-track"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Trilha / Ramo
            </label>
            <input
              id="insp-track"
              type="text"
              list="timeline-track-suggestions"
              value={inspTrack}
              onChange={(e) => setInspTrack(e.target.value)}
              placeholder="Geral"
              className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-xl text-[var(--text-primary)]"
            />
          </div>
        </div>

        {/* Parent Event (Bifurcation) */}
        <div className="space-y-1">
          <label
            htmlFor="insp-parent"
            className="block text-[11px] font-medium text-[var(--text-secondary)]"
          >
            Bifurcação (marco de origem)
          </label>
          <select
            id="insp-parent"
            value={inspParentEventId}
            onChange={(e) => setInspParentEventId(e.target.value)}
            className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-xl text-[var(--text-primary)]"
          >
            <option value="" className="bg-[var(--bg-surface)]">
              Nenhum (ramo principal)
            </option>
            {candidateParents.map((cand) => (
              <option key={cand.id} value={cand.id} className="bg-[var(--bg-surface)]">
                {cand.dateLabel} · {cand.title}
              </option>
            ))}
          </select>
        </div>

        {/* Category & Importance */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label
              htmlFor="insp-cat"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Categoria
            </label>
            <select
              id="insp-cat"
              value={inspCategory}
              onChange={(e) => setInspCategory(e.target.value as TimelineCategory)}
              className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-xl text-[var(--text-primary)]"
            >
              {(Object.keys(TIMELINE_CATEGORY_LABELS) as TimelineCategory[]).map((c) => (
                <option key={c} value={c} className="bg-[var(--bg-surface)]">
                  {TIMELINE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label
              htmlFor="insp-imp"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Importância
            </label>
            <select
              id="insp-imp"
              value={inspImportance}
              onChange={(e) => setInspImportance(Number(e.target.value))}
              className="wb-input-tonal w-full px-2.5 py-1.5 text-xs rounded-xl text-[var(--text-primary)]"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n} className="bg-[var(--bg-surface)]">
                  {n} / 5
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Description with WikiLink preview toggle */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="insp-desc"
              className="block text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Descrição
            </label>
            <AccessibleTooltip
              content={inspDescPreview ? 'Editar descrição' : 'Pré-visualizar links [[Wiki]]'}
            >
              <button
                type="button"
                onClick={() => setInspDescPreview((p) => !p)}
                aria-label={inspDescPreview ? 'Editar descrição' : 'Pré-visualizar links'}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                {inspDescPreview ? <Edit3 className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                <span>{inspDescPreview ? 'Editar' : 'Preview'}</span>
              </button>
            </AccessibleTooltip>
          </div>
          {inspDescPreview ? (
            <div className="p-2.5 rounded-xl bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap min-h-[74px]">
              {inspDescription ? (
                <WikiLinkText
                  text={inspDescription}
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
            </div>
          ) : (
            <textarea
              id="insp-desc"
              rows={3}
              value={inspDescription}
              onChange={(e) => setInspDescription(e.target.value)}
              placeholder="Descreva os acontecimentos e consequências..."
              className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl text-[var(--text-primary)] leading-relaxed"
            />
          )}
        </div>

        {/* Save Bar */}
        {inspError && <p className="text-xs text-rose-400">{inspError}</p>}
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={!isInspectorDirty}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl transition cursor-pointer ${
              isInspectorDirty
                ? 'text-[var(--accent-contrast)] bg-[var(--accent-primary)] hover:brightness-110 shadow-sm'
                : 'text-[var(--text-secondary)] bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] opacity-65 cursor-default'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {inspSavedFlash
                ? 'Salvo!'
                : isInspectorDirty
                ? 'Salvar alterações'
                : 'Sincronizado'}
            </span>
          </button>
        </div>

        {/* Linked Notes (Editable + Quick Open) */}
        <div className="space-y-2 pt-3 border-t border-[var(--wb-border-hairline)]">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
            Notas e fichas vinculadas ({inspLinkedNoteIds.length})
          </div>
          {inspLinkedNoteIds.length > 0 && (
            <div className="space-y-1">
              {inspLinkedNoteIds.map((nid) => {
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
                    className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] rounded-xl hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer"
                  >
                    <span className="truncate">{n.title}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
          {notes.length > 0 && (
            <div className="max-h-28 overflow-y-auto grid grid-cols-1 gap-1 p-2 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)]">
              {notes.map((n) => (
                <label
                  key={n.id}
                  className="flex items-center gap-1.5 text-[11px] text-[var(--text-primary)] cursor-pointer truncate"
                >
                  <input
                    type="checkbox"
                    checked={inspLinkedNoteIds.includes(n.id)}
                    onChange={() => toggleInspLinkedNote(n.id)}
                    className="accent-[var(--accent-primary)]"
                  />
                  <span className="truncate">{n.title}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Backlinks */}
        {eventBacklinks.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-[var(--wb-border-hairline)]">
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
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] rounded-xl hover:border-[var(--wb-accent-ring)] transition-colors cursor-pointer"
                >
                  <span className="truncate">{bl.title}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}
      </form>
    );
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <datalist id="timeline-track-suggestions">
        {existingTracks.map((tr) => (
          <option key={tr} value={tr} />
        ))}
      </datalist>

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

            {/* Segmented View Toggle: Raízes Horizontais (padrão) / Raízes Verticais / Eras Paralelas */}
            <div
              role="tablist"
              aria-label="Orientação e formato da cronologia"
              className="flex items-center gap-0.5 p-0.5 bg-[var(--bg-app)] rounded-xl border border-[var(--wb-border-hairline)]"
            >
              <AccessibleTooltip content="Raízes horizontais (padrão)" side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={layout === 'horizontal'}
                  aria-label="Raízes horizontais"
                  onClick={() => setLayout('horizontal')}
                  className={`inline-flex items-center justify-center gap-1 px-2 h-7 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    layout === 'horizontal'
                      ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Horizontal</span>
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Raízes verticais" side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={layout === 'vertical'}
                  aria-label="Raízes verticais"
                  onClick={() => setLayout('vertical')}
                  className={`inline-flex items-center justify-center gap-1 px-2 h-7 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    layout === 'vertical'
                      ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Vertical</span>
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Eras Paralelas (Colunas)" side="bottom">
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
                onClick={() => openCreateModal()}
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

      {/* Body + Editable Right Panel */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Character / Entity Lifespan Banner */}
          {selectedEntityNote && sortedEvents.length > 0 && (
            <div className="px-4 sm:px-6 pt-3 shrink-0">
              <div className="wb-surface-card rounded-2xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                      Linha de Vida ·{' '}
                      {selectedEntityNote.type === 'personagem' ? 'Personagem' : 'Local'}
                    </div>
                    <h2 className="font-editorial text-base sm:text-lg font-semibold text-[var(--text-primary)]">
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
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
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
                      <span className="font-mono text-[10px] opacity-75 mr-1.5">
                        {ev.dateLabel}
                      </span>
                      <span>{ev.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {sortedEvents.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-6">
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
                    onClick={() => openCreateModal()}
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
            <div
              onContextMenu={openTimelineBgMenu}
              className="flex-1 overflow-auto p-4 sm:p-6"
            >
              {(() => {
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
                                              <span className="truncate max-w-[110px]">
                                                {ln.title}
                                              </span>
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
              })()}
            </div>
          ) : (
            /* Procedural Organic Roots Timeline (Horizontal by default, toggleable to Vertical) */
            <div className="flex-1 min-h-0 overflow-hidden">
              <TimelineRootsCanvas
                events={sortedEvents}
                eras={eras}
                orientation={layout}
                selectedEventId={selectedEventId}
                categoryColors={CAT_COLORS}
                showCategories={showCategories}
                showImportance={showImportance}
                onSelectEvent={handleSelectEvent}
                onDoubleClickEvent={openEditModal}
                onContextMenuEvent={openEventMenu}
                onContextMenuCanvas={openTimelineBgMenu}
              />
            </div>
          )}
        </div>

        {/* Desktop Editable Side Inspector (>= 768px) */}
        {selectedEvent && (
          <aside
            aria-label="Detalhes editáveis do marco histórico"
            className="hidden md:flex flex-col w-[320px] lg:w-[356px] shrink-0 border-l border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] overflow-y-auto"
          >
            {renderInspectorBody(selectedEvent, false)}
          </aside>
        )}

        {/* Mobile Editable Bottom Sheet (< 768px) */}
        <div className="md:hidden">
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
              <label
                htmlFor="ev-title"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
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
                <label
                  htmlFor="ev-year"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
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
                <label
                  htmlFor="ev-end"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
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
                <label
                  htmlFor="ev-label"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="ev-era"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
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
              <div className="space-y-1">
                <label
                  htmlFor="ev-track"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Trilha / Ramo
                </label>
                <input
                  id="ev-track"
                  type="text"
                  list="timeline-track-suggestions"
                  value={track}
                  onChange={(e) => setTrack(e.target.value)}
                  placeholder="Geral"
                  className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ev-parent"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Bifurcação (marco de origem)
              </label>
              <select
                id="ev-parent"
                value={parentEventId}
                onChange={(e) => setParentEventId(e.target.value)}
                className="wb-input-tonal w-full px-3 py-2 text-sm rounded-xl text-[var(--text-primary)]"
              >
                <option value="" className="bg-[var(--bg-surface)]">
                  Nenhum (ramo principal)
                </option>
                {sortTimelineEvents(events)
                  .filter((cand) => cand.id !== draftId)
                  .map((cand) => (
                    <option key={cand.id} value={cand.id} className="bg-[var(--bg-surface)]">
                      {cand.dateLabel} · {cand.title}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="ev-cat"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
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
                <label
                  htmlFor="ev-imp"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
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
              <label
                htmlFor="ev-desc"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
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
