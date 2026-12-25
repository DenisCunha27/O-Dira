import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCustomization } from '../../../../../core/contexts/CustomizationProvider';
import { useBufferedEntityDraft } from '../../../../../core/hooks/useBufferedEntityDraft';
import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  Check,
  Flame,
  Folder,
  Gem,
  ImagePlus,
  Languages,
  LayoutGrid,
  Link2,
  Map as MapIcon,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Shield,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  TimelineEvent,
  VaultNote,
  WorldBibleCategory,
  WorldBibleEntry,
  WorldBibleField,
  WorldBibleLocationMeta,
  WorldLocation,
  WorldMap,
} from '../../../../../core/types/vault';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import {
  organizeBibleEntries,
  type BibleOrganizeMode,
} from '../../../../../shared/utils/literaryLogic';
import { AccessibleTooltip, Button, IconButton, SearchInput } from '../../../../../shared/ui';
import {
  BIBLE_CATEGORY_LIST,
  getBibleCategorySchema,
  type BibleIconName,
} from '../bibleSchemas';
import { BibleDossierView } from './DossierReaderOverlay';
import {
  WbEmptyState,
  WbSectionCard,
  WbSectionHeader,
  WbToolbarIconBtn,
} from '../WorldBuildingPrimitives';
import {
  BIBLE_TEMPLATES,
  collectBacklinksForBibleEntry,
  collectWritingMentions,
  normalizeFolderOnBlur,
  normalizeFolderOnChange,
  resolveNextSelectionAfterDelete,
  resolvePinnedActiveId,
  type BibleTemplatePreset,
  type WorldBuildingTargetKind,
} from '../worldBuildingWave1Utils';

interface WorldBibleViewProps {
  universeId: string;
  entries: WorldBibleEntry[];
  notes: VaultNote[];
  events?: TimelineEvent[];
  maps?: WorldMap[];
  locations?: WorldLocation[];
  selectedEntryId?: string | null;
  onSelectEntryId?: (id: string) => void;
  onNavigateTarget?: (kind: WorldBuildingTargetKind, id: string) => void;
  onSaveEntry: (entry: WorldBibleEntry) => void;
  onPatchEntry?: (id: string, updater: (current: WorldBibleEntry) => WorldBibleEntry) => void;
  onDeleteEntry: (id: string) => void;
  onNotify?: (msg: string) => void;
}

const ICON_BY_NAME: Record<BibleIconName, typeof Sparkles> = {
  User,
  MapPin,
  Shield,
  Gem,
  CalendarClock,
  Sparkles,
  Flame,
  Skull,
  Languages,
  BookOpen,
};

const LOCATION_META_KEYS = new Set<keyof WorldBibleLocationMeta>([
  'kind',
  'region',
  'climate',
  'population',
  'government',
]);

export function WorldBibleView({
  universeId,
  entries,
  notes,
  events = [],
  maps = [],
  locations: _legacyLocations = [],
  selectedEntryId,
  onSelectEntryId,
  onNavigateTarget,
  onSaveEntry,
  onPatchEntry,
  onDeleteEntry,
  onNotify,
}: WorldBibleViewProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string>(entries[0]?.id || '');
  const [catFilter, setCatFilter] = useState<WorldBibleCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [wikiOpen, setWikiOpen] = useState(false);
  const [dossierMode, setDossierMode] = useState(false);
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const custom = useCustomization();
  const defaultOrganize = custom?.settings.literary?.bibleDefaultSort || 'alfabetica';
  const [organizeBy, setOrganizeBy] = useState<BibleOrganizeMode>(defaultOrganize);
  useEffect(() => {
    setOrganizeBy(defaultOrganize);
  }, [defaultOrganize]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customFieldsOpen, setCustomFieldsOpen] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'editor' | 'gallery'>('editor');
  const [draggedEntryId, setDraggedEntryId] = useState<string | null>(null);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => clearTimeout(t);
  }, [confirmDeleteId]);

  const folderNames = useMemo(
    () =>
      Array.from(new Set(entries.map((e) => (e.folder || '').trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'pt-BR')
      ),
    [entries]
  );

  const localEntries = useMemo(
    () =>
      entries
        .filter((e) => e.category === 'local')
        .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')),
    [entries]
  );

  const rawActiveId = selectedEntryId || internalSelectedId;
  const selectId = useCallback(
    (id: string) => {
      setInternalSelectedId(id);
      onSelectEntryId?.(id);
    },
    [onSelectEntryId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((e) => {
        if (catFilter !== 'all' && e.category !== catFilter) return false;
        const ef = (e.folder || '').trim();
        if (folderFilter === 'none' && ef) return false;
        if (folderFilter !== 'all' && folderFilter !== 'none' && ef !== folderFilter) return false;
        if (q) {
          const hay = `${e.title} ${e.subtitle || ''} ${e.summary} ${e.lore} ${e.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  }, [entries, catFilter, folderFilter, query]);

  const categoryLabels = useMemo(() => {
    const map: Record<string, string> = {};
    BIBLE_CATEGORY_LIST.forEach((c) => {
      map[c.id] = c.label;
    });
    return map;
  }, []);

  const organizedGroups = useMemo(
    () => organizeBibleEntries(filtered, organizeBy, categoryLabels),
    [filtered, organizeBy, categoryLabels]
  );

  const pinnedActiveId = useMemo(
    () => resolvePinnedActiveId(entries, filtered, rawActiveId),
    [entries, filtered, rawActiveId]
  );

  // Pin fallback selection immediately so editing title/sort order NEVER jumps to another entry mid-keystroke
  useEffect(() => {
    if (pinnedActiveId && pinnedActiveId !== rawActiveId) {
      setInternalSelectedId(pinnedActiveId);
      onSelectEntryId?.(pinnedActiveId);
    }
  }, [pinnedActiveId, rawActiveId, onSelectEntryId]);

  const activeSource = useMemo(
    () => entries.find((e) => e.id === pinnedActiveId) || null,
    [entries, pinnedActiveId]
  );

  const commitEntryPatch = useCallback(
    (id: string, updater: (current: WorldBibleEntry) => WorldBibleEntry) => {
      if (onPatchEntry) {
        onPatchEntry(id, updater);
        return;
      }
      const latest = entriesRef.current.find((e) => e.id === id);
      if (latest) {
        onSaveEntry(updater(latest));
      }
    },
    [onPatchEntry, onSaveEntry]
  );

  const {
    draft: active,
    patch: patchActiveDraft,
    commitImmediate: commitActiveImmediate,
    patchById: patchEntryById,
    flush: flushActiveDraft,
  } = useBufferedEntityDraft<WorldBibleEntry>({
    entity: activeSource,
    onCommit: commitEntryPatch,
    delayMs: 180,
  });

  const entryBacklinks = useMemo(
    () => (active ? collectBacklinksForBibleEntry(active, entries, notes, events) : []),
    [active, entries, notes, events]
  );

  const writingMentions = useMemo(
    () => (active ? collectWritingMentions(active.title, [], notes) : []),
    [active, notes]
  );

  const handleCreateFromTemplate = (preset: BibleTemplatePreset) => {
    const now = new Date().toISOString();
    const schema = getBibleCategorySchema(preset.category);
    const created: WorldBibleEntry = {
      id: generateId('wb'),
      universeId,
      category: preset.category,
      title: preset.label,
      subtitle: preset.subtitle,
      summary: preset.summary,
      lore: preset.lore,
      tags: [...preset.tags],
      fields: schema.sections.flatMap((s) =>
        s.fields
          .filter((f) => preset.fields[f.key])
          .map((f) => ({ id: generateId('wbf'), label: f.label, value: preset.fields[f.key] }))
      ),
      linkedEntryIds: [],
      linkedNoteIds: [],
      createdAt: now,
      updatedAt: now,
    };
    onSaveEntry(created);
    selectId(created.id);
    setTemplateMenuOpen(false);
    setMobileDrawerOpen(false);
    onNotify?.(`Template "${preset.label}" criado.`);
  };

  const activeSchema = useMemo(
    () => getBibleCategorySchema(active?.category || 'cosmologia'),
    [active?.category]
  );

  const schemaFieldLabelSet = useMemo(() => {
    const set = new Set<string>();
    activeSchema.sections.forEach((sec) => {
      sec.fields.forEach((f) => set.add(f.label.trim().toLowerCase()));
    });
    return set;
  }, [activeSchema]);

  const customFields = useMemo(() => {
    if (!active) return [];
    return (active.fields || []).filter(
      (f) => !schemaFieldLabelSet.has(f.label.trim().toLowerCase())
    );
  }, [active, schemaFieldLabelSet]);

  const childLocations = useMemo(() => {
    if (!active || active.category !== 'local') return [];
    return localEntries.filter((l) => l.locationMeta?.parentLocationId === active.id);
  }, [active, localEntries]);

  const entitySuggestions = useMemo(() => {
    const items: Array<{ label: string; kind: string }> = [];
    notes.forEach((n) => items.push({ label: n.title, kind: n.type }));
    entries.forEach((e) => {
      if (e.id !== active?.id) items.push({ label: e.title, kind: getBibleCategorySchema(e.category).shortLabel });
    });
    return items.filter((i) => i.label.trim().length > 0).slice(0, 40);
  }, [notes, entries, active?.id]);

  const handleCreate = (
    category: WorldBibleCategory = catFilter === 'all' ? 'cosmologia' : catFilter
  ) => {
    const now = new Date().toISOString();
    const schema = getBibleCategorySchema(category);
    const created: WorldBibleEntry = {
      id: generateId('wb'),
      universeId,
      category,
      title: `Novo verbete (${schema.shortLabel})`,
      subtitle: '',
      summary: '',
      lore: '',
      tags: [],
      fields: [],
      linkedNoteIds: [],
      linkedEntryIds: [],
      ...(category === 'local' ? { locationMeta: { parentLocationId: null } } : {}),
      createdAt: now,
      updatedAt: now,
    };
    onSaveEntry(created);
    selectId(created.id);
    onNotify?.('Verbete criado na Bíblia do Mundo.');
  };

  const updateActive = (patch: Partial<WorldBibleEntry>) => {
    if (!active) return;
    patchActiveDraft(patch);
  };

  const updateActiveImmediate = (
    patchOrUpdater: Partial<WorldBibleEntry> | ((cur: WorldBibleEntry) => Partial<WorldBibleEntry>)
  ) => {
    if (!active) return;
    commitActiveImmediate(patchOrUpdater);
  };

  const getSchemaFieldValue = (key: string, label: string): string => {
    if (!active) return '';
    const norm = label.trim().toLowerCase();
    const found = (active.fields || []).find((f) => f.label.trim().toLowerCase() === norm);
    if (found) return found.value;
    if (active.category === 'local' && LOCATION_META_KEYS.has(key as keyof WorldBibleLocationMeta)) {
      const metaVal = active.locationMeta?.[key as keyof WorldBibleLocationMeta];
      return typeof metaVal === 'string' ? metaVal : '';
    }
    return '';
  };

  const updateSchemaFieldValue = (key: string, label: string, value: string) => {
    if (!active) return;
    const norm = label.trim().toLowerCase();
    const currentFields = active.fields || [];
    const existingIndex = currentFields.findIndex((f) => f.label.trim().toLowerCase() === norm);

    let nextFields: WorldBibleField[];
    if (existingIndex >= 0) {
      nextFields = currentFields.map((f, idx) => (idx === existingIndex ? { ...f, value } : f));
    } else {
      nextFields = [...currentFields, { id: generateId('fld'), label, value }];
    }

    const patch: Partial<WorldBibleEntry> = { fields: nextFields };
    if (active.category === 'local' && LOCATION_META_KEYS.has(key as keyof WorldBibleLocationMeta)) {
      patch.locationMeta = {
        ...active.locationMeta,
        [key]: value.trim() || undefined,
      };
    }

    updateActive(patch);
  };

  const handleAddCustomField = () => {
    if (!active) return;
    const next: WorldBibleField = { id: generateId('fld'), label: 'Atributo extra', value: '' };
    updateActiveImmediate((cur) => ({ fields: [...(cur.fields || []), next] }));
    setCustomFieldsOpen(true);
  };

  const handleUpdateField = (fid: string, patch: Partial<WorldBibleField>) => {
    if (!active) return;
    updateActive({
      fields: (active.fields || []).map((f) => (f.id === fid ? { ...f, ...patch } : f)),
    });
  };

  const handleDeleteField = (fid: string) => {
    if (!active) return;
    updateActiveImmediate((cur) => ({
      fields: (cur.fields || []).filter((f) => f.id !== fid),
    }));
  };

  const handleAddTag = () => {
    if (!active) return;
    const clean = tagInput.trim().replace(/^#/, '');
    if (!clean) return;
    if (!active.tags.includes(clean)) {
      updateActiveImmediate((cur) => ({
        tags: cur.tags.includes(clean) ? cur.tags : [...cur.tags, clean],
      }));
    }
    setTagInput('');
  };

  const handleToggleLinkedNote = (noteId: string) => {
    if (!active) return;
    updateActiveImmediate((cur) => {
      const current = cur.linkedNoteIds || [];
      const next = current.includes(noteId)
        ? current.filter((id) => id !== noteId)
        : [...current, noteId];
      return { linkedNoteIds: next };
    });
  };

  const handleToggleLinkedEntry = (entryId: string) => {
    if (!active) return;
    updateActiveImmediate((cur) => {
      const current = cur.linkedEntryIds || [];
      const next = current.includes(entryId)
        ? current.filter((id) => id !== entryId)
        : [...current, entryId];
      return { linkedEntryIds: next };
    });
  };

  const handleCoverUpload = (file: File) => {
    if (!active) return;
    const targetId = active.id;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const nextCover = reader.result;
        patchEntryById(targetId, (cur) => ({
          ...cur,
          coverImage: nextCover,
          updatedAt: new Date().toISOString(),
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const insertWikiLink = (label: string) => {
    if (!active) return;
    updateActiveImmediate((cur) => {
      const suffix =
        cur.lore && !cur.lore.endsWith(' ') && !cur.lore.endsWith('\n') ? ' ' : '';
      return { lore: `${cur.lore || ''}${suffix}[[${label}]] ` };
    });
    setWikiOpen(false);
  };

  const linkedNotesList = useMemo(() => {
    if (!active?.linkedNoteIds?.length) return [];
    const set = new Set(active.linkedNoteIds);
    return notes.filter((n) => set.has(n.id));
  }, [active?.linkedNoteIds, notes]);

  const linkedEntriesList = useMemo(() => {
    if (!active?.linkedEntryIds?.length) return [];
    const set = new Set(active.linkedEntryIds);
    return entries.filter((e) => set.has(e.id));
  }, [active?.linkedEntryIds, entries]);

  return (
    <div className="relative flex h-full min-h-0 bg-transparent">
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}
      <input
        ref={coverRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleCoverUpload(f);
          e.target.value = '';
        }}
      />

      {/* Left sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 md:static shrink-0 border-r border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] flex flex-col min-h-0 transition-all duration-200 ${
          mobileDrawerOpen ? 'translate-x-0 w-72 shadow-2xl' : '-translate-x-full md:translate-x-0'
        } ${sidebarCollapsed ? 'md:w-11' : 'md:w-72'}`}
      >
        {sidebarCollapsed && (
          <div className="hidden md:flex flex-col items-center py-2.5">
            <IconButton
              label="Expandir barra da Bíblia"
              tooltip="Expandir Bíblia"
              onClick={() => setSidebarCollapsed(false)}
            >
              <PanelLeftOpen className="w-4 h-4" />
            </IconButton>
          </div>
        )}
        <div className={`p-2.5 border-b border-[var(--wb-border-hairline)] space-y-2 ${sidebarCollapsed ? 'md:hidden' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              Bíblia ({entries.length})
            </span>
            <div className="flex items-center gap-1 relative">
              <AccessibleTooltip content="Criar novo verbete de lore" side="bottom">
                <Button
                  variant="primary"
                  size="xs"
                  onClick={() => handleCreate()}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Verbete</span>
                </Button>
              </AccessibleTooltip>
              <WbToolbarIconBtn
                label="Criar a partir de template"
                variant="secondary"
                active={templateMenuOpen}
                onClick={() => setTemplateMenuOpen((v) => !v)}
              >
                <Sparkles className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              {templateMenuOpen && (
                <div className="absolute right-0 top-9 z-40 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)] shadow-[var(--shadow-elevated)] p-1.5 space-y-0.5">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    Templates Rápidos
                  </div>
                  {BIBLE_TEMPLATES.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleCreateFromTemplate(preset)}
                      className="w-full flex flex-col items-start px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--wb-accent-soft)] transition cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[var(--text-primary)]">{preset.label}</span>
                      <span className="text-[10px] text-[var(--text-secondary)] truncate w-full">{preset.subtitle}</span>
                    </button>
                  ))}
                </div>
              )}
              <IconButton
                label="Recolher barra da Bíblia"
                tooltip="Recolher barra"
                size="xs"
                className="hidden md:inline-flex"
                onClick={() => setSidebarCollapsed(true)}
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                label="Fechar barra da Bíblia"
                size="xs"
                className="md:hidden"
                onClick={() => setMobileDrawerOpen(false)}
              >
                <X className="w-3.5 h-3.5" />
              </IconButton>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <SearchInput
              uiSize="sm"
              value={query}
              onValueChange={setQuery}
              placeholder="Buscar lore, locais, tags..."
              containerClassName="flex-1 min-w-0"
            />
            <IconButton
              label="Filtros e pastas"
              tooltip="Filtros e pastas"
              size="sm"
              variant="secondary"
              active={filtersOpen || catFilter !== 'all' || folderFilter !== 'all'}
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </IconButton>
            <WbToolbarIconBtn
              label={viewMode === 'gallery' ? 'Voltar ao editor' : 'Modo Galeria de verbetes'}
              variant="secondary"
              active={viewMode === 'gallery'}
              onClick={() => setViewMode((m) => (m === 'gallery' ? 'editor' : 'gallery'))}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>
          </div>

          {/* Organizar verbetes */}
          <div className="flex items-center gap-1" role="group" aria-label="Organizar verbetes da Bíblia">
            {(
              [
                { id: 'alfabetica', label: 'A–Z' },
                { id: 'tipo', label: 'Tipo' },
                { id: 'pasta', label: 'Pasta' },
              ] as const
            ).map((opt) => (
              <Button
                key={opt.id}
                variant="secondary"
                size="xs"
                active={organizeBy === opt.id}
                aria-pressed={organizeBy === opt.id}
                onClick={() => setOrganizeBy(opt.id)}
                className="flex-1"
              >
                {opt.label}
              </Button>
            ))}
          </div>

          {filtersOpen && (
            <div className="space-y-2 pt-1">
              <select
                aria-label="Filtrar por pasta"
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="wb-input-tonal w-full px-2.5 py-1.5 min-h-[36px] text-xs rounded-xl"
              >
                <option value="all">Todas as pastas</option>
                <option value="none">Sem pasta</option>
                {folderNames.map((f) => (
                  <option key={f} value={f}>
                    Pasta: {f}
                  </option>
                ))}
              </select>

              {active && (
                <div className="flex items-center gap-1.5">
                  <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    list="bible-folder-list"
                    value={active.folder || ''}
                    onChange={(e) => updateActive({ folder: normalizeFolderOnChange(e.target.value) })}
                    onBlur={(e) =>
                      updateActiveImmediate({ folder: normalizeFolderOnBlur(e.target.value) })
                    }
                    placeholder="Pasta do verbete..."
                    aria-label="Pasta do verbete selecionado"
                    className="wb-input-tonal w-full px-2.5 py-1.5 min-h-[36px] text-[11px] rounded-xl"
                  />
                  <datalist id="bible-folder-list">
                    {folderNames.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
              )}

              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setCatFilter('all')}
                  className={`px-2 py-1 min-h-[28px] rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
                    catFilter === 'all'
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                      : 'bg-[var(--wb-input-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--wb-border-hairline)]'
                  }`}
                >
                  Tudo
                </button>
                {BIBLE_CATEGORY_LIST.map((cat) => (
                  <AccessibleTooltip key={cat.id} content={cat.label} side="bottom">
                    <button
                      type="button"
                      onClick={() => setCatFilter(cat.id)}
                      className={`px-2 py-1 min-h-[28px] rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
                        catFilter === cat.id
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                          : 'bg-[var(--wb-input-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--wb-border-hairline)]'
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  </AccessibleTooltip>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className={`flex-1 overflow-y-auto p-2 space-y-2.5 odira-scroll ${sidebarCollapsed ? 'md:hidden' : ''}`}>
          {draggedEntryId && folderNames.length > 0 && (
            <div className="p-2 rounded-xl border border-dashed border-[var(--wb-accent-ring)] bg-[var(--wb-accent-soft)]/50 space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                Soltar em pasta
              </div>
              <div className="flex flex-wrap gap-1">
                {['__none__', ...folderNames].map((f) => {
                  const isOver = dragOverFolder === f;
                  return (
                    <div
                      key={f}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverFolder(f);
                      }}
                      onDragLeave={() => setDragOverFolder(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedEntryId) {
                          const nextFolder = f === '__none__' ? undefined : f;
                          patchEntryById(draggedEntryId, (cur) => ({
                            ...cur,
                            folder: nextFolder,
                            updatedAt: new Date().toISOString(),
                          }));
                          onNotify?.(nextFolder ? `Movido para "${nextFolder}".` : 'Removido da pasta.');
                        }
                        setDraggedEntryId(null);
                        setDragOverFolder(null);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-medium border transition ${
                        isOver
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] border-transparent'
                          : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--wb-border-hairline)]'
                      }`}
                    >
                      {f === '__none__' ? 'Sem pasta' : f}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {organizedGroups.map((group) => (
            <div key={group.key} className="space-y-1">
              {organizeBy !== 'alfabetica' && (
                <div className="px-2 pt-1.5 pb-0.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <span className="truncate">{group.label}</span>
                  <span className="font-mono tabular-nums opacity-70">{group.items.length}</span>
                </div>
              )}
              {group.items.map((entry) => {
                const schema = getBibleCategorySchema(entry.category);
                const Icon = ICON_BY_NAME[schema.iconName];
                const sel = active?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', entry.id);
                      setDraggedEntryId(entry.id);
                    }}
                    onDragEnd={() => {
                      setDraggedEntryId(null);
                      setDragOverFolder(null);
                    }}
                    onClick={() => {
                      flushActiveDraft();
                      selectId(entry.id);
                      setViewMode('editor');
                      setMobileDrawerOpen(false);
                    }}
                    className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 min-h-[36px] rounded-xl text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60 ${
                      sel
                        ? 'bg-[var(--wb-accent-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--hover-tint)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {sel && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0.5 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-[var(--accent-primary)]"
                      />
                    )}
                    {entry.coverImage ? (
                      <img
                        src={entry.coverImage}
                        alt={entry.title}
                        className="w-10 h-10 rounded-xl object-cover shrink-0 border border-[var(--wb-border-hairline)]"
                      />
                    ) : (
                      <span
                        className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center border border-[var(--wb-border-hairline)]"
                        style={{ backgroundColor: `${schema.accent}18` }}
                      >
                        <Icon className="w-4 h-4" style={{ color: schema.accent }} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{entry.title || 'Sem título'}</div>
                      <div className="text-[11px] opacity-65 truncate">
                        {organizeBy === 'tipo'
                          ? entry.folder || entry.subtitle || 'Sem pasta'
                          : organizeBy === 'pasta'
                            ? schema.shortLabel
                            : entry.folder
                              ? `${schema.shortLabel} · ${entry.folder}`
                              : schema.shortLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}

          {filtered.length === 0 && (
            <div className="px-3 py-6 text-center space-y-2">
              <div className="text-xs text-[var(--text-secondary)]">Nenhum verbete</div>
              <Button variant="primary" size="xs" onClick={() => handleCreate()}>
                <Plus className="w-3.5 h-3.5" />
                <span>Criar verbete</span>
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Main editor */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="md:hidden px-3 h-11 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 shrink-0">
          <Button
            variant="secondary"
            size="xs"
            onClick={() => setMobileDrawerOpen(true)}
          >
            <PanelLeftOpen className="w-3.5 h-3.5" />
            <span>Bíblia</span>
          </Button>
          <span className="text-xs text-[var(--text-secondary)] truncate">
            {active?.title || 'Sem verbete'}
          </span>
        </div>
        <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 pb-24 odira-scroll">
          {viewMode === 'gallery' ? (
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-editorial text-xl font-semibold text-[var(--text-primary)]">
                  Galeria da Bíblia ({filtered.length})
                </h2>
                <Button variant="secondary" size="xs" onClick={() => setViewMode('editor')}>
                  Voltar ao editor
                </Button>
              </div>
              {filtered.length === 0 ? (
                <WbEmptyState
                  icon={<BookOpen className="w-7 h-7" />}
                  title="Nenhum verbete encontrado"
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filtered.map((entry) => {
                    const schema = getBibleCategorySchema(entry.category);
                    const Icon = ICON_BY_NAME[schema.iconName];
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => {
                          selectId(entry.id);
                          setViewMode('editor');
                        }}
                        className="wb-gallery-card rounded-2xl overflow-hidden text-left flex flex-col cursor-pointer group"
                      >
                        <div className="relative h-36 w-full bg-[var(--bg-app)] overflow-hidden">
                          {entry.coverImage ? (
                            <img
                              src={entry.coverImage}
                              alt={entry.title}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                          ) : (
                            <div
                              className="w-full h-full flex items-center justify-center"
                              style={{
                                background: `radial-gradient(circle at 30% 25%, ${schema.accent}28, transparent 70%)`,
                              }}
                            >
                              <Icon className="w-8 h-8 opacity-75" style={{ color: schema.accent }} />
                            </div>
                          )}
                          <span
                            className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur-md border border-white/10"
                            style={{ backgroundColor: `${schema.accent}24`, color: schema.accent }}
                          >
                            {schema.shortLabel}
                          </span>
                        </div>
                        <div className="p-3.5 space-y-1 flex-1">
                          <div className="font-editorial text-base font-semibold text-[var(--text-primary)] truncate">
                            {entry.title}
                          </div>
                          {entry.subtitle && (
                            <div className="text-[11px] italic text-[var(--text-secondary)] truncate">
                              {entry.subtitle}
                            </div>
                          )}
                          {entry.summary && (
                            <p className="text-xs text-[var(--text-secondary)] line-clamp-2 pt-0.5 leading-relaxed">
                              {entry.summary}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : active && dossierMode ? (
            <BibleDossierView
              entry={active}
              bibleEntries={entries}
              notes={notes}
              events={events}
              maps={maps}
              onNavigateTarget={onNavigateTarget}
              onExitDossier={() => setDossierMode(false)}
            />
          ) : active ? (
            <div className="max-w-3xl mx-auto space-y-5">
              {/* Immersive Editorial Hero Header */}
              <header className="wb-surface-card rounded-2xl overflow-hidden">
                {active.coverImage && (
                  <div className="relative h-44 sm:h-56 w-full overflow-hidden">
                    <img
                      src={active.coverImage}
                      alt={active.title}
                      className="w-full h-full object-cover"
                    />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{ background: 'var(--wb-scrim)' }}
                      aria-hidden="true"
                    />
                    <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                      <WbToolbarIconBtn
                        label="Trocar capa"
                        variant="secondary"
                        onClick={() => coverRef.current?.click()}
                        className="bg-[var(--bg-app)]/75 backdrop-blur-md"
                      >
                        <ImagePlus className="w-4 h-4" />
                      </WbToolbarIconBtn>
                      <WbToolbarIconBtn
                        label="Remover capa"
                        variant="danger"
                        onClick={() => updateActiveImmediate({ coverImage: undefined })}
                        className="bg-[var(--bg-app)]/75 backdrop-blur-md"
                      >
                        <X className="w-4 h-4" />
                      </WbToolbarIconBtn>
                    </div>
                  </div>
                )}

                <div className={`px-4 sm:px-5 pb-5 ${active.coverImage ? 'pt-3 -mt-6 relative z-10' : 'pt-4 sm:pt-5'} space-y-3`}>
                  {/* Top metadata row: category selector + action buttons (never collides on 390px) */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {(() => {
                        const CatIcon = ICON_BY_NAME[activeSchema.iconName];
                        return (
                          <span
                            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl shrink-0 flex items-center justify-center border border-[var(--wb-border-hairline)] shadow-sm backdrop-blur-sm"
                            style={{
                              backgroundColor: `${activeSchema.accent}20`,
                            }}
                          >
                            <CatIcon className="w-4 h-4 sm:w-5 sm:h-5" style={{ color: activeSchema.accent }} />
                          </span>
                        );
                      })()}
                      <select
                        aria-label="Categoria do verbete"
                        value={active.category}
                        onChange={(e) => {
                          const nextCat = e.target.value as WorldBibleCategory;
                          updateActiveImmediate((cur) => ({
                            category: nextCat,
                            ...(nextCat === 'local' && !cur.locationMeta
                              ? { locationMeta: { parentLocationId: null } }
                              : {}),
                          }));
                        }}
                        className="wb-input-tonal min-w-0 max-w-full px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] rounded-lg truncate"
                      >
                        {BIBLE_CATEGORY_LIST.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <WbToolbarIconBtn
                        label="Modo Dossiê"
                        variant="secondary"
                        onClick={() => {
                          flushActiveDraft();
                          setDossierMode(true);
                        }}
                      >
                        <BookOpen className="w-4 h-4 text-[var(--accent-primary)]" />
                      </WbToolbarIconBtn>
                      <WbToolbarIconBtn
                        label={active.coverImage ? 'Trocar capa' : 'Adicionar capa'}
                        variant="secondary"
                        onClick={() => coverRef.current?.click()}
                      >
                        <ImagePlus className="w-4 h-4" />
                      </WbToolbarIconBtn>
                      {confirmDeleteId === active.id ? (
                        <WbToolbarIconBtn
                          label="Confirmar exclusão do verbete"
                          variant="danger"
                          active
                          onClick={() => {
                            const deletingId = active.id;
                            const nextId = resolveNextSelectionAfterDelete(filtered, deletingId);
                            setConfirmDeleteId(null);
                            onDeleteEntry(deletingId);
                            selectId(nextId);
                          }}
                        >
                          <Check className="w-4 h-4 text-rose-400" />
                        </WbToolbarIconBtn>
                      ) : (
                        <WbToolbarIconBtn
                          label="Excluir verbete"
                          variant="danger"
                          onClick={() => setConfirmDeleteId(active.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </WbToolbarIconBtn>
                      )}
                    </div>
                  </div>

                  {/* Full-width editorial Title & Subtitle */}
                  <div className="space-y-1 min-w-0">
                    <input
                      type="text"
                      aria-label="Título do verbete"
                      value={active.title}
                      onChange={(e) => updateActive({ title: e.target.value })}
                      onBlur={flushActiveDraft}
                      placeholder="Título do verbete..."
                      className="w-full bg-transparent font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/45 focus:outline-none"
                    />
                    <input
                      type="text"
                      aria-label="Subtítulo e Epíteto"
                      value={active.subtitle || ''}
                      onChange={(e) => updateActive({ subtitle: e.target.value })}
                      onBlur={flushActiveDraft}
                      placeholder="Subtítulo ou epíteto editorial..."
                      className="w-full bg-transparent italic text-sm text-[var(--text-secondary)] placeholder:text-[var(--text-secondary)]/50 focus:text-[var(--text-primary)] focus:outline-none"
                    />
                  </div>

                  {/* Tags */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--wb-border-hairline)]">
                    <Tag className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    {active.tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full text-[11px] font-medium bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)]"
                      >
                        #{t}
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveImmediate((cur) => ({
                              tags: cur.tags.filter((x) => x !== t),
                            }))
                          }
                          className="p-1 rounded-full opacity-75 hover:opacity-100 hover:text-rose-400 cursor-pointer"
                          aria-label={`Remover tag ${t}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="+ tag"
                      aria-label="Adicionar tag"
                      className="w-24 px-2 py-0.5 text-[11px] rounded-full bg-transparent border border-dashed border-[var(--wb-border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                </div>
              </header>

              {/* Links & Hierarchy (Notas, Verbetes, e Local Pai / Mapa Vinculado quando Local) */}
              <WbSectionCard
                title="Vínculos"
                icon={<Link2 className="w-3.5 h-3.5" />}
                count={linkedNotesList.length + linkedEntriesList.length}
                collapsible
                open={linksOpen}
                onOpenChange={setLinksOpen}
                trailing={
                  active.category === 'local' && active.locationMeta?.linkedMapId ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]">
                      + mapa
                    </span>
                  ) : undefined
                }
                bodyClassName="space-y-3.5"
              >
                {active.category === 'local' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1.5">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> Local Pai (Hierarquia)
                      </span>
                      <select
                        aria-label="Local Pai"
                        value={active.locationMeta?.parentLocationId || ''}
                        onChange={(e) =>
                          updateActiveImmediate((cur) => ({
                            locationMeta: {
                              ...cur.locationMeta,
                              parentLocationId: e.target.value || null,
                            },
                          }))
                        }
                        className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                      >
                        <option value="">Nenhum (raiz)</option>
                        {localEntries
                          .filter((l) => l.id !== active.id)
                          .map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.title}
                            </option>
                          ))}
                      </select>
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center gap-1">
                        <MapIcon className="w-3 h-3" /> Mapa Vinculado
                      </span>
                      <select
                        aria-label="Mapa Vinculado"
                        value={active.locationMeta?.linkedMapId || ''}
                        onChange={(e) =>
                          updateActiveImmediate((cur) => ({
                            locationMeta: {
                              ...cur.locationMeta,
                              linkedMapId: e.target.value || undefined,
                            },
                          }))
                        }
                        className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                      >
                        <option value="">Nenhum mapa vinculado</option>
                        {maps.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Notas & Documentos Vinculados
                    </span>
                    <select
                      aria-label="Adicionar nota vinculada"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleToggleLinkedNote(e.target.value);
                      }}
                      className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                    >
                      <option value="">+ Vincular nota...</option>
                      {notes
                        .filter((n) => !(active.linkedNoteIds || []).includes(n.id))
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.title || 'Sem título'} ({n.type})
                          </option>
                        ))}
                    </select>
                    {linkedNotesList.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {linkedNotesList.map((n) => (
                          <span
                            key={n.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-[var(--wb-input-bg)] border border-[var(--wb-border-hairline)] text-[var(--text-primary)]"
                          >
                            <span className="truncate max-w-[140px]">{n.title || 'Sem título'}</span>
                            <button
                              type="button"
                              onClick={() => handleToggleLinkedNote(n.id)}
                              aria-label={`Desvincular nota ${n.title}`}
                              className="text-[var(--text-secondary)] hover:text-rose-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Verbetes Relacionados
                    </span>
                    <select
                      aria-label="Adicionar verbete vinculado"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleToggleLinkedEntry(e.target.value);
                      }}
                      className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                    >
                      <option value="">+ Vincular verbete...</option>
                      {entries
                        .filter(
                          (e) => e.id !== active.id && !(active.linkedEntryIds || []).includes(e.id)
                        )
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.title} ({getBibleCategorySchema(e.category).shortLabel})
                          </option>
                        ))}
                    </select>
                    {linkedEntriesList.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {linkedEntriesList.map((e) => (
                          <span
                            key={e.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-[var(--wb-input-bg)] border border-[var(--wb-border-hairline)] text-[var(--text-primary)]"
                          >
                            <button
                              type="button"
                              onClick={() => selectId(e.id)}
                              className="truncate max-w-[140px] hover:underline cursor-pointer"
                            >
                              {e.title}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleLinkedEntry(e.id)}
                              aria-label={`Desvincular verbete ${e.title}`}
                              className="text-[var(--text-secondary)] hover:text-rose-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {childLocations.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Sub-locais contidos aqui ({childLocations.length})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {childLocations.map((child) => (
                        <Button
                          key={child.id}
                          variant="secondary"
                          size="xs"
                          onClick={() => selectId(child.id)}
                        >
                          <MapPin className="w-3 h-3 text-emerald-500" />
                          <span>{child.title}</span>
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </WbSectionCard>

              {/* Dynamic Schema Sections */}
              <div className="space-y-4">
                {activeSchema.sections.map((section) => (
                  <WbSectionCard key={section.id} title={section.title}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {section.fields.map((field) => {
                        const val = getSchemaFieldValue(field.key, field.label);
                        return (
                          <label
                            key={field.key}
                            className={`block space-y-1.5 ${field.multiline ? 'sm:col-span-2' : ''}`}
                          >
                            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                              {field.label}
                            </span>
                            {field.multiline ? (
                              <textarea
                                rows={2}
                                value={val}
                                onChange={(e) => updateSchemaFieldValue(field.key, field.label, e.target.value)}
                                onBlur={flushActiveDraft}
                                placeholder={field.placeholder}
                                className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl resize-y"
                              />
                            ) : (
                              <input
                                type="text"
                                value={val}
                                onChange={(e) => updateSchemaFieldValue(field.key, field.label, e.target.value)}
                                onBlur={flushActiveDraft}
                                placeholder={field.placeholder}
                                className="wb-input-tonal w-full px-3 py-2 text-xs rounded-xl"
                              />
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </WbSectionCard>
                ))}
              </div>

              {/* Extra Custom Fields */}
              <WbSectionCard
                title="Campos Extras"
                count={customFields.length}
                collapsible
                open={customFieldsOpen}
                onOpenChange={setCustomFieldsOpen}
                trailing={
                  <WbToolbarIconBtn
                    label="Adicionar campo extra"
                    variant="ghost"
                    onClick={handleAddCustomField}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </WbToolbarIconBtn>
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {customFields.length === 0 ? (
                    <div className="sm:col-span-2 text-xs text-[var(--text-secondary)] py-1">
                      Nenhum campo extra. Clique no botão + para adicionar atributos livres.
                    </div>
                  ) : (
                    customFields.map((field) => (
                      <div
                        key={field.id}
                        className="wb-input-tonal flex items-center gap-2 px-3 py-2 rounded-xl"
                      >
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) => handleUpdateField(field.id, { label: e.target.value })}
                          onBlur={flushActiveDraft}
                          placeholder="Rótulo"
                          aria-label="Rótulo do campo extra"
                          className="w-28 text-[11px] font-medium bg-transparent text-[var(--text-secondary)] focus:text-[var(--text-primary)] focus:outline-none border-r border-[var(--wb-border-hairline)] pr-2"
                        />
                        <input
                          type="text"
                          value={field.value}
                          onChange={(e) => handleUpdateField(field.id, { value: e.target.value })}
                          onBlur={flushActiveDraft}
                          placeholder="Valor..."
                          aria-label="Valor do campo extra"
                          className="flex-1 min-w-0 text-xs bg-transparent text-[var(--text-primary)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteField(field.id)}
                          aria-label="Remover campo"
                          className="text-[var(--text-secondary)] hover:text-rose-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </WbSectionCard>

              {/* Summary */}
              <section className="wb-surface-card rounded-2xl p-4 space-y-2.5">
                <WbSectionHeader title="Resumo" />
                <textarea
                  rows={2}
                  aria-label="Resumo do verbete"
                  value={active.summary}
                  onChange={(e) => updateActive({ summary: e.target.value })}
                  onBlur={flushActiveDraft}
                  placeholder={activeSchema.summaryPlaceholder}
                  className="wb-input-tonal w-full px-3.5 py-2.5 text-xs leading-relaxed rounded-xl resize-y"
                />
              </section>

              {/* Lore + Wiki-link inserter */}
              <section className="wb-surface-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <WbSectionHeader title={activeSchema.loreLabel} className="flex-1 min-w-0" />
                  <div className="relative">
                    <AccessibleTooltip content="Inserir vínculo [[entidade]]" side="left">
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={() => setWikiOpen((v) => !v)}
                      >
                        <Link2 className="w-3 h-3" />
                        <span>[[Link]]</span>
                      </Button>
                    </AccessibleTooltip>
                    {wikiOpen && (
                      <div className="absolute right-0 mt-1.5 z-30 w-60 max-h-56 overflow-y-auto rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] p-1 space-y-0.5 odira-scroll">
                        {entitySuggestions.length === 0 ? (
                          <div className="px-2.5 py-2 text-[11px] text-[var(--text-secondary)]">
                            Nenhuma entidade encontrada
                          </div>
                        ) : (
                          entitySuggestions.map((item, idx) => (
                            <button
                              key={`${item.kind}-${idx}`}
                              type="button"
                              onClick={() => insertWikiLink(item.label)}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-[var(--wb-accent-soft)] text-[var(--text-primary)] cursor-pointer transition-colors"
                            >
                              <span className="truncate">{item.label}</span>
                              <span className="text-[10px] text-[var(--text-secondary)] shrink-0">
                                {item.kind}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <textarea
                  rows={9}
                  aria-label={activeSchema.loreLabel}
                  value={active.lore}
                  onChange={(e) => updateActive({ lore: e.target.value })}
                  onBlur={flushActiveDraft}
                  placeholder={activeSchema.lorePlaceholder}
                  className="wb-input-tonal w-full px-3.5 py-3 text-sm leading-relaxed rounded-xl resize-y"
                />
              </section>

              {/* Backlinks / Onde é citado */}
              {entryBacklinks.length > 0 && (
                <WbSectionCard
                  title="Onde é citado"
                  icon={<Link2 className="w-3.5 h-3.5" />}
                  count={entryBacklinks.length}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {entryBacklinks.map((bl) => (
                      <button
                        key={`${bl.kind}-${bl.id}`}
                        type="button"
                        onClick={() => onNavigateTarget?.(bl.kind, bl.id)}
                        className="wb-surface-card wb-surface-card-interactive rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {bl.title}
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)] truncate">
                            {bl.subtitle}
                          </div>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                      </button>
                    ))}
                  </div>
                </WbSectionCard>
              )}

              {/* Aparições na Escrita (Ponte WorldBuilding <-> WordCraft) */}
              {writingMentions.length > 0 && (
                <WbSectionCard
                  title="Aparições na Escrita"
                  icon={<BookOpen className="w-3.5 h-3.5" />}
                  count={writingMentions.length}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {writingMentions.map((m) => (
                      <button
                        key={m.noteId}
                        type="button"
                        onClick={() => onNavigateTarget?.('note', m.noteId)}
                        className="wb-surface-card wb-surface-card-interactive rounded-xl px-3 py-2.5 text-left space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {m.title}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] shrink-0">
                            {m.count}×
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                          {m.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                </WbSectionCard>
              )}
            </div>
          ) : (
            <WbEmptyState
              className="h-full"
              icon={<BookOpen className="w-7 h-7" />}
              title="Bíblia do Mundo"
              secondary={
                <div className="flex flex-wrap justify-center gap-2">
                  {BIBLE_CATEGORY_LIST.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleCreate(c.id)}
                      className="wb-surface-card wb-surface-card-interactive inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full text-xs font-medium text-[var(--text-primary)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: c.accent }} />
                      <span>{c.shortLabel}</span>
                    </button>
                  ))}
                </div>
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
