import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Archive, Network, Palette } from 'lucide-react';
import type {
  AppSettings,
  ArtModuleId,
  CharacterAvatar,
  ConlangDictionary,
  CrossModuleLink,
  GalleryMediaItem,
  LibraryWorkspaceData,
  LiteraryIdeaTab,
  LiterarySubTool,
  MoodBoard,
  QuickNoteItem,
  Scene3DData,
  TimelineEra,
  TimelineEvent,
  Universe,
  UniverseCustomCategory,
  UniverseThemeJson,
  UniverseWorldIdentity,
  VaultFolder,
  VaultNote,
  VisualBoardData,
  WorldBibleEntry,
  WorldBuildingSubTab,
  WorldEntity,
  WorldLocation,
  WorldMap,
} from '../../core/types/vault';
import { DEFAULT_SETTINGS } from '../../core/data/settingsDefaults';
import { generateId } from '../../shared/utils/vaultLogic';
import {
  buildUnifiedEntities,
  type UnifiedBacklink,
} from '../../core/entities/entityRegistry';
import {
  isSafeBackgroundUrl,
  universeThemeToCssVars,
} from '../../core/theme/universeTheme';
import { LiteraryHomeView } from './LiteraryHomeView';
import { UniverseHealthDrawer } from './modes/worldbuilding/UniverseHealthDrawer';
import {
  loadUniverseIdentity,
  saveUniverseIdentity,
  UniverseIdentityModal,
  type UniverseIdentityConfig,
} from './modes/worldbuilding/UniverseIdentityModal';
import type { WorldBuildingTargetKind } from './modes/worldbuilding/worldBuildingWave1Utils';
import {
  buildBibleEntryFromQuickNote,
  buildCharacterFromQuickNote,
  resolveLiteraryRoute,
} from './literaryStudioHelpers';
import { ExportModal, ThemeStudio } from '../../components/domain';
import { Button } from '../../components/ui';

const DocumentsView = lazy(() =>
  import('./modes/documentos/DocumentsView').then((m) => ({ default: m.DocumentsView }))
);
const ModularWorldBiblePanel = lazy(() =>
  import('./modes/worldbuilding/ModularWorldBiblePanel').then((m) => ({
    default: m.ModularWorldBiblePanel,
  }))
);
const WorldBibleView = lazy(() =>
  import('./modes/worldbuilding/tabs/WorldBibleView').then((m) => ({ default: m.WorldBibleView }))
);
const CharactersView = lazy(() =>
  import('./modes/worldbuilding/tabs/CharactersView').then((m) => ({ default: m.CharactersView }))
);
const TimelineView = lazy(() =>
  import('./modes/worldbuilding/tabs/TimelineView').then((m) => ({ default: m.TimelineView }))
);
const FictionalEraTimelineGrid = lazy(() =>
  import('./modes/worldbuilding/tabs/FictionalEraTimelineGrid').then((m) => ({
    default: m.FictionalEraTimelineGrid,
  }))
);
const MapView = lazy(() =>
  import('./modes/worldbuilding/tabs/MapView').then((m) => ({ default: m.MapView }))
);
const InteractiveMapCanvas = lazy(() =>
  import('./modes/worldbuilding/tabs/InteractiveMapCanvas').then((m) => ({
    default: m.InteractiveMapCanvas,
  }))
);
const VisualRelationFlowBoard = lazy(() =>
  import('./modes/worldbuilding/VisualRelationFlowBoard').then((m) => ({
    default: m.VisualRelationFlowBoard,
  }))
);
const ConlangDictionaryView = lazy(() =>
  import('./modes/worldbuilding/tabs/ConlangDictionaryView').then((m) => ({
    default: m.ConlangDictionaryView,
  }))
);
const IdeasHubView = lazy(() =>
  import('./modes/ideias/IdeasHubView').then((m) => ({ default: m.IdeasHubView }))
);

export interface LiteraryModuleViewProps {
  universe: Universe;
  literaryTool: LiterarySubTool;
  literaryIdeaTab?: LiteraryIdeaTab;
  worldSubTab: WorldBuildingSubTab;
  darkMode: boolean;
  settings: AppSettings;
  notes: VaultNote[];
  folders: VaultFolder[];
  avatars: CharacterAvatar[];
  events: TimelineEvent[];
  maps: WorldMap[];
  locations?: WorldLocation[];
  bibleEntries: WorldBibleEntry[];
  entities?: WorldEntity[];
  visualBoard?: VisualBoardData;
  focusedBibleId?: string | null;
  onClearFocusedBibleId?: () => void;
  conlangDictionaries: ConlangDictionary[];
  libraryData: LibraryWorkspaceData;
  activeNoteId: string | null;
  galleryItems: GalleryMediaItem[];
  moodboards: MoodBoard[];
  scenes3d: Scene3DData[];
  crossLinks: CrossModuleLink[];
  quickNotes: QuickNoteItem[];
  onUpdateUniverseIdentity?: (universeId: string, identity: UniverseWorldIdentity) => void;
  onUpdateUniverseTheme?: (theme: UniverseThemeJson | undefined) => void;
  onAddCustomCategory?: (category: UniverseCustomCategory) => void;
  onSaveEntity?: (entity: WorldEntity) => void;
  onDeleteEntity?: (entityId: string) => void;
  onSaveVisualBoard?: (board: VisualBoardData) => void;
  onCreateManuscriptItem?: (
    kind: 'parte' | 'capitulo' | 'cena',
    parentDocId?: string | null,
    folderId?: string | null
  ) => VaultNote;
  onReorderManuscript?: (draggedId: string, targetId: string) => void;
  onChangeLiteraryTool: (tool: LiterarySubTool) => void;
  onChangeLiteraryIdeaTab?: (tab: LiteraryIdeaTab) => void;
  onChangeWorldSubTab: (tab: WorldBuildingSubTab) => void;
  onSelectNote: (id: string | null) => void;
  onUpdateLibrary: (updater: (prev: LibraryWorkspaceData) => LibraryWorkspaceData) => void;
  onCreateDocument: (folderId?: string | null) => void;
  onCreateCharacterNote: (created: VaultNote) => void;
  onCreateLinkedNote: (title: string, initialContent?: string) => string;
  onUpdateNote: (id: string, patch: Partial<VaultNote>) => void;
  onPatchNote?: (id: string, updater: (current: VaultNote) => VaultNote) => void;
  onDeleteNote: (id: string) => void;
  onExportNoteMd: (id: string) => void;
  onCreateFolder: (name: string, parentId?: string | null) => void;
  onDeleteFolder: (folderId: string) => void;
  onSaveEvent: (ev: TimelineEvent) => void;
  onDeleteEvent: (id: string) => void;
  onUpdateEras: (eras: TimelineEra[]) => void;
  onCreateMap: (map: WorldMap) => void;
  onUpdateMap: (mapId: string, updater: (m: WorldMap) => WorldMap) => void;
  onDeleteMap: (mapId: string) => void;
  onSaveBibleEntry: (entry: WorldBibleEntry) => void;
  onPatchBibleEntry?: (id: string, updater: (current: WorldBibleEntry) => WorldBibleEntry) => void;
  onDeleteBibleEntry: (id: string) => void;
  onSaveConlangDict: (dict: ConlangDictionary) => void;
  onPatchConlangDict?: (
    id: string,
    updater: (current: ConlangDictionary) => ConlangDictionary
  ) => void;
  onDeleteConlangDict: (id: string) => void;
  onSaveAvatar: (avatar: CharacterAvatar, isNew: boolean) => void;
  onDeleteAvatar: (id: string) => void;
  onApplyAvatarToNote: (noteId: string, previewDataUrl: string, avatarId?: string) => void;
  onAddQuickNote: (text: string, options?: { moduleTag?: ArtModuleId; color?: string }) => void;
  onUpdateQuickNote: (
    id: string,
    patch: Partial<Pick<QuickNoteItem, 'text' | 'moduleTag' | 'color' | 'pinned'>>
  ) => void;
  onDeleteQuickNote: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function LiteraryModuleView(props: LiteraryModuleViewProps) {
  const {
    universe,
    literaryTool,
    literaryIdeaTab = 'notas',
    worldSubTab,
    darkMode,
    settings,
    notes,
    folders,
    avatars,
    events,
    maps,
    locations = [],
    bibleEntries,
    entities: externalEntities,
    visualBoard,
    focusedBibleId: externalFocusedBibleId,
    onClearFocusedBibleId,
    conlangDictionaries,
    libraryData,
    activeNoteId,
    galleryItems,
    moodboards,
    scenes3d,
    crossLinks,
    quickNotes,
    onUpdateUniverseIdentity,
    onUpdateUniverseTheme,
    onAddCustomCategory,
    onSaveEntity,
    onDeleteEntity,
    onSaveVisualBoard,
    onCreateManuscriptItem,
    onReorderManuscript,
    onChangeLiteraryTool,
    onChangeLiteraryIdeaTab,
    onChangeWorldSubTab,
    onSelectNote,
    onUpdateLibrary,
    onCreateDocument,
    onCreateCharacterNote,
    onCreateLinkedNote,
    onUpdateNote,
    onPatchNote,
    onDeleteNote,
    onExportNoteMd,
    onCreateFolder,
    onDeleteFolder,
    onSaveEvent,
    onDeleteEvent,
    onUpdateEras,
    onCreateMap,
    onUpdateMap,
    onDeleteMap,
    onSaveBibleEntry,
    onPatchBibleEntry,
    onDeleteBibleEntry,
    onSaveConlangDict,
    onPatchConlangDict,
    onDeleteConlangDict,
    onSaveAvatar,
    onDeleteAvatar,
    onApplyAvatarToNote,
    onAddQuickNote,
    onUpdateQuickNote,
    onDeleteQuickNote,
    onNotify,
  } = props;

  const [internalFocusedBibleId, setInternalFocusedBibleId] = useState<string | null>(null);
  const [internalFocusedCharacterId, setInternalFocusedCharacterId] = useState<string | null>(null);
  const [internalFocusedEventId, setInternalFocusedEventId] = useState<string | null>(null);
  const [internalIdeaTab, setInternalIdeaTab] = useState<LiteraryIdeaTab>(literaryIdeaTab);
  const [graphOpen, setGraphOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [themeStudioOpen, setThemeStudioOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [bibleViewMode, setBibleViewMode] = useState<'modular' | 'classico'>('modular');
  const [mapViewMode, setMapViewMode] = useState<'atlas' | 'vetorial'>('atlas');
  const [timelineViewMode, setTimelineViewMode] = useState<'grid' | 'classico'>('grid');

  const unifiedEntities = useMemo(
    () => externalEntities || buildUnifiedEntities([], notes, bibleEntries),
    [externalEntities, notes, bibleEntries]
  );

  const manuscriptChapters = useMemo(
    () =>
      notes
        .filter((n) => n.type !== 'personagem' && n.noteStyle !== 'livre')
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [notes]
  );

  useEffect(() => {
    setInternalIdeaTab(literaryIdeaTab);
  }, [literaryIdeaTab]);

  useEffect(() => {
    if (externalFocusedBibleId) {
      setInternalFocusedBibleId(externalFocusedBibleId);
    }
  }, [externalFocusedBibleId]);

  const [universeIdentity, setUniverseIdentity] = useState<UniverseIdentityConfig>(() => ({
    ...loadUniverseIdentity(universe.id),
    ...(universe.worldIdentity || {}),
  }));

  useEffect(() => {
    setUniverseIdentity({
      ...loadUniverseIdentity(universe.id),
      ...(universe.worldIdentity || {}),
    });
  }, [universe.id, universe.worldIdentity]);

  const handleUpdateIdentity = (next: UniverseIdentityConfig) => {
    setUniverseIdentity(next);
    saveUniverseIdentity(universe.id, next);
    onUpdateUniverseIdentity?.(universe.id, next);
  };

  // Merge No-Code Theme Studio CSS Custom Properties (XSS-safe) with identity accent fallback
  const studioThemeStyle: CSSProperties | undefined = useMemo(() => {
    const themeVars = universeThemeToCssVars(universe.theme_json);
    if (themeVars) return themeVars;
    if (universeIdentity.accentHex) {
      return {
        '--accent-primary': universeIdentity.accentHex,
        '--wb-accent-soft': `color-mix(in srgb, ${universeIdentity.accentHex} 14%, transparent)`,
        '--wb-accent-ring': `color-mix(in srgb, ${universeIdentity.accentHex} 38%, transparent)`,
        '--wb-accent-glow': `color-mix(in srgb, ${universeIdentity.accentHex} 18%, transparent)`,
      } as CSSProperties;
    }
    return undefined;
  }, [universe.theme_json, universeIdentity.accentHex]);

  const focusedBibleId = externalFocusedBibleId || internalFocusedBibleId;
  const characterCount = notes.filter((n) => n.type === 'personagem').length;

  const resolvedRoute = resolveLiteraryRoute(literaryTool, worldSubTab, internalIdeaTab);
  const activeMode = resolvedRoute.literaryTool;
  const activeIdeaTab = onChangeLiteraryIdeaTab ? literaryIdeaTab : internalIdeaTab;

  const handleSetIdeaTab = (tab: LiteraryIdeaTab) => {
    setInternalIdeaTab(tab);
    onChangeLiteraryIdeaTab?.(tab);
  };

  const handleOpenUnifiedEntity = (entityId: string) => {
    setInternalFocusedBibleId(entityId);
    setBibleViewMode('modular');
    onChangeWorldSubTab('biblia');
    onChangeLiteraryTool('biblia');
  };

  const handleNavigateBacklink = (link: UnifiedBacklink) => {
    if (link.kind === 'chapter') {
      onSelectNote(link.targetId);
      onChangeLiteraryTool('documentos');
    } else if (link.kind === 'event') {
      setInternalFocusedEventId(link.targetId);
      onChangeWorldSubTab('cronologia');
      onChangeLiteraryTool('cronologia');
    } else if (link.kind === 'map') {
      onChangeWorldSubTab('mapas');
      onChangeLiteraryTool('mapas');
    } else if (link.kind === 'board') {
      setGraphOpen(true);
    } else {
      handleOpenUnifiedEntity(link.targetId);
    }
  };

  const handleNavigateTarget = (kind: WorldBuildingTargetKind, id: string) => {
    if (kind === 'bible') {
      handleOpenUnifiedEntity(id);
    } else if (kind === 'character') {
      setInternalFocusedCharacterId(id);
      onChangeWorldSubTab('personagens');
      onChangeLiteraryTool('personagens');
    } else if (kind === 'event') {
      setInternalFocusedEventId(id);
      onChangeWorldSubTab('cronologia');
      onChangeLiteraryTool('cronologia');
    } else if (kind === 'map') {
      onChangeWorldSubTab('mapas');
      onChangeLiteraryTool('mapas');
    } else {
      onSelectNote(id);
      onChangeLiteraryTool('documentos');
    }
  };

  const handleOpenLocationOrBible = (_kind: 'location' | 'bible', id: string) => {
    handleOpenUnifiedEntity(id);
  };

  const safeBgUrl = isSafeBackgroundUrl(universe.theme_json?.backgroundImage)
    ? universe.theme_json?.backgroundImage
    : undefined;

  return (
    <div
      style={studioThemeStyle}
      className={`wb-studio relative h-full w-full flex flex-col min-h-0 overflow-hidden ${
        universe.theme_json ? 'odira-universe-themed' : 'bg-transparent'
      }`}
    >
      {/* Safe per-universe background image layer from Theme Studio */}
      {safeBgUrl && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
          <img src={safeBgUrl} alt="" className="w-full h-full object-cover" />
          <div
            className="absolute inset-0 bg-black"
            style={{ opacity: universe.theme_json?.backgroundDim ?? 0.25 }}
          />
        </div>
      )}

      {/* Compact Universe Utility Strip (No-Code Theme, Visual Board, Editorial Export) */}
      <div className="relative z-10 shrink-0 h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[var(--text-primary)] truncate">
          {universe.name} · {unifiedEntities.length} ficha(s)
        </span>
        <div className="flex items-center gap-1">
          <Button size="xs" variant="ghost" onClick={() => setThemeStudioOpen(true)}>
            <Palette className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tema</span>
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setGraphOpen(true)}>
            <Network className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Quadro Visual</span>
          </Button>
          <Button size="xs" variant="accent-soft" onClick={() => setExportModalOpen(true)}>
            <Archive className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exportar BR / ZIP</span>
          </Button>
        </div>
      </div>

      <div className="relative z-10 flex-1 min-h-0 overflow-hidden">
        <Suspense
          fallback={
            <div className="h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)]">
              Carregando ferramenta literária...
            </div>
          }
        >
          {activeMode === 'inicio' && (
            <LiteraryHomeView
              universe={universe}
              universeIdentity={universeIdentity}
              notes={notes}
              avatars={avatars}
              events={events}
              maps={maps}
              bibleEntries={bibleEntries}
              conlangDictionaries={conlangDictionaries}
              libraryData={libraryData}
              quickNotesCount={quickNotes.length}
              dailyWordGoalDefault={settings.literary?.dailyWordGoal ?? 1000}
              onSelectTool={onChangeLiteraryTool}
              onOpenNote={(noteId) => {
                onSelectNote(noteId);
                onChangeLiteraryTool('documentos');
              }}
              onCreateDocument={() => {
                onCreateDocument();
                onChangeLiteraryTool('documentos');
              }}
              onOpenGraph={() => setGraphOpen(true)}
              onOpenHealth={() => setHealthOpen(true)}
              onOpenIdentity={() => setThemeStudioOpen(true)}
            />
          )}

          {activeMode === 'documentos' && (
            <DocumentsView
              universe={universe}
              notes={notes}
              folders={folders}
              activeNoteId={activeNoteId}
              entities={unifiedEntities}
              maps={maps}
              visualBoard={visualBoard}
              dailyWordGoal={settings.literary?.dailyWordGoal ?? 1000}
              onSelectNote={onSelectNote}
              onCreateDocument={onCreateDocument}
              onCreateManuscriptItem={onCreateManuscriptItem}
              onReorderManuscript={onReorderManuscript}
              onSaveEntity={onSaveEntity}
              onOpenEntity={handleOpenUnifiedEntity}
              onUpdateNote={onUpdateNote}
              onDeleteNote={onDeleteNote}
              onCreateFolder={onCreateFolder}
              onDeleteFolder={onDeleteFolder}
              onExportNoteMd={onExportNoteMd}
              onNotify={onNotify}
              locations={locations}
              bibleEntries={bibleEntries}
              events={events}
              quickNotes={quickNotes}
              galleryItems={galleryItems}
              books={libraryData.books}
              crossLinks={crossLinks}
              onNavigateTarget={handleNavigateTarget}
            />
          )}

          {activeMode === 'biblia' && (
            <div className="h-full flex flex-col min-h-0">
              <div className="shrink-0 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-end gap-1">
                <Button
                  size="xs"
                  variant={bibleViewMode === 'modular' ? 'primary' : 'ghost'}
                  onClick={() => setBibleViewMode('modular')}
                >
                  Fichas Modulares
                </Button>
                <Button
                  size="xs"
                  variant={bibleViewMode === 'classico' ? 'primary' : 'ghost'}
                  onClick={() => setBibleViewMode('classico')}
                >
                  Clássico
                </Button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                {bibleViewMode === 'modular' ? (
                  <ModularWorldBiblePanel
                    universeId={universe.id}
                    entities={unifiedEntities}
                    customCategories={universe.customCategories}
                    notes={notes}
                    eras={universe.eras}
                    events={events}
                    maps={maps}
                    visualBoard={visualBoard}
                    selectedEntityId={focusedBibleId}
                    onSelectEntityId={(id) => {
                      setInternalFocusedBibleId(id);
                      if (externalFocusedBibleId && id !== externalFocusedBibleId) {
                        onClearFocusedBibleId?.();
                      }
                    }}
                    onSaveEntity={(ent) => onSaveEntity?.(ent)}
                    onDeleteEntity={(id) => onDeleteEntity?.(id)}
                    onAddCustomCategory={(cat) => onAddCustomCategory?.(cat)}
                    onNavigateBacklink={handleNavigateBacklink}
                    onNotify={onNotify}
                  />
                ) : (
                  <WorldBibleView
                    universeId={universe.id}
                    entries={bibleEntries}
                    notes={notes}
                    events={events}
                    maps={maps}
                    locations={locations}
                    selectedEntryId={focusedBibleId}
                    onSelectEntryId={(id) => {
                      setInternalFocusedBibleId(id);
                      if (externalFocusedBibleId && id !== externalFocusedBibleId) {
                        onClearFocusedBibleId?.();
                      }
                    }}
                    onNavigateTarget={handleNavigateTarget}
                    onSaveEntry={onSaveBibleEntry}
                    onPatchEntry={onPatchBibleEntry}
                    onDeleteEntry={onDeleteBibleEntry}
                    onNotify={onNotify}
                  />
                )}
              </div>
            </div>
          )}

          {activeMode === 'personagens' && (
            <CharactersView
              universeId={universe.id}
              notes={notes}
              avatars={avatars}
              locations={locations}
              bibleEntries={bibleEntries}
              events={events}
              maps={maps}
              focusedCharacterId={internalFocusedCharacterId}
              galleryItems={galleryItems}
              moodboards={moodboards}
              scenes3d={scenes3d}
              crossLinks={crossLinks}
              onSelectNote={(nid) => {
                onSelectNote(nid);
                onChangeLiteraryTool('documentos');
              }}
              onNavigateTarget={handleNavigateTarget}
              onCreateCharacter={() => {
                const now = new Date().toISOString();
                const created: VaultNote = {
                  id: generateId('note'),
                  universeId: universe.id,
                  title: `Personagem ${characterCount + 1}`,
                  aliases: [],
                  type: 'personagem',
                  supertags: [],
                  summary: '',
                  editorMode: 'documento',
                  blocks: [{ id: generateId('b'), type: 'paragraph', content: '', indent: 0 }],
                  properties: {
                    status: 'rascunho',
                    mundoNome: universe.name,
                    importancia: 3,
                    custom: {},
                  },
                  snapshots: [],
                  createdAt: now,
                  updatedAt: now,
                };
                onCreateCharacterNote(created);
                return created;
              }}
              onUpdateNote={onUpdateNote}
              onPatchNote={onPatchNote}
              onDeleteNote={onDeleteNote}
              onSaveAvatar={onSaveAvatar}
              onDeleteAvatar={onDeleteAvatar}
              onApplyAvatarToNote={onApplyAvatarToNote}
              onSaveBibleEntry={onSaveBibleEntry}
              onNotify={onNotify}
            />
          )}

          {activeMode === 'cronologia' && (
            <div className="h-full flex flex-col min-h-0">
              <div className="shrink-0 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-end gap-1">
                <Button
                  size="xs"
                  variant={timelineViewMode === 'grid' ? 'primary' : 'ghost'}
                  onClick={() => setTimelineViewMode('grid')}
                >
                  Eras & Trilhas (Grid)
                </Button>
                <Button
                  size="xs"
                  variant={timelineViewMode === 'classico' ? 'primary' : 'ghost'}
                  onClick={() => setTimelineViewMode('classico')}
                >
                  Crônica Clássica
                </Button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                {timelineViewMode === 'grid' ? (
                  <FictionalEraTimelineGrid
                    universeId={universe.id}
                    eras={universe.eras}
                    events={events}
                    entities={unifiedEntities}
                    onSaveEvent={onSaveEvent}
                    onDeleteEvent={onDeleteEvent}
                    onUpdateEras={onUpdateEras}
                    onOpenEntity={handleOpenUnifiedEntity}
                  />
                ) : (
                  <TimelineView
                    universeId={universe.id}
                    eras={universe.eras}
                    events={events}
                    notes={notes}
                    bibleEntries={bibleEntries}
                    maps={maps}
                    focusedEventId={internalFocusedEventId}
                    settings={settings}
                    onSaveEvent={onSaveEvent}
                    onDeleteEvent={onDeleteEvent}
                    onUpdateEras={onUpdateEras}
                    onSelectNote={(nid) => {
                      onSelectNote(nid);
                      onChangeLiteraryTool('documentos');
                    }}
                    onNavigateTarget={handleNavigateTarget}
                  />
                )}
              </div>
            </div>
          )}

          {activeMode === 'mapas' && (
            <div className="h-full flex flex-col min-h-0">
              <div className="shrink-0 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-end gap-1">
                <Button
                  size="xs"
                  variant={mapViewMode === 'atlas' ? 'primary' : 'ghost'}
                  onClick={() => setMapViewMode('atlas')}
                >
                  Atlas Zoom/Pinch
                </Button>
                <Button
                  size="xs"
                  variant={mapViewMode === 'vetorial' ? 'primary' : 'ghost'}
                  onClick={() => setMapViewMode('vetorial')}
                >
                  Mapa Clássico
                </Button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                {mapViewMode === 'atlas' ? (
                  <InteractiveMapCanvas
                    universeId={universe.id}
                    maps={maps}
                    entities={unifiedEntities}
                    customCategories={universe.customCategories}
                    onCreateMap={onCreateMap}
                    onUpdateMap={onUpdateMap}
                    onDeleteMap={onDeleteMap}
                    onOpenEntity={handleOpenUnifiedEntity}
                  />
                ) : (
                  <MapView
                    universeId={universe.id}
                    maps={maps}
                    notes={notes}
                    locations={locations}
                    bibleEntries={bibleEntries}
                    galleryItems={galleryItems}
                    darkMode={darkMode}
                    settings={settings ?? DEFAULT_SETTINGS}
                    onCreateMap={onCreateMap}
                    onUpdateMap={onUpdateMap}
                    onDeleteMap={onDeleteMap}
                    onSelectNote={(nid) => {
                      onSelectNote(nid);
                      onChangeLiteraryTool('documentos');
                    }}
                    onCreateLinkedNote={onCreateLinkedNote}
                    onOpenLocationOrBible={handleOpenLocationOrBible}
                  />
                )}
              </div>
            </div>
          )}

          {activeMode === 'dicionario' && (
            <ConlangDictionaryView
              universeId={universe.id}
              dictionaries={conlangDictionaries}
              onSaveDictionary={onSaveConlangDict}
              onPatchDictionary={onPatchConlangDict}
              onDeleteDictionary={onDeleteConlangDict}
              onNotify={onNotify}
            />
          )}

          {activeMode === 'ideias' && (
            <IdeasHubView
              activeTab={activeIdeaTab}
              onChangeTab={handleSetIdeaTab}
              quickNotes={quickNotes}
              libraryData={libraryData}
              galleryItems={galleryItems}
              onAddQuickNote={onAddQuickNote}
              onUpdateQuickNote={onUpdateQuickNote}
              onDeleteQuickNote={onDeleteQuickNote}
              onUpdateLibrary={onUpdateLibrary}
              onNotify={onNotify}
              onPromoteToDocument={(qn) => {
                const lines = qn.text.trim().split('\n');
                const firstLine = (lines[0] || '').replace(/^#+\s*/, '').trim();
                const title =
                  firstLine.length > 0 && firstLine.length <= 64
                    ? firstLine
                    : `Nota Rápida — ${firstLine.slice(0, 42) || 'Rascunho'}`;
                const noteId = onCreateLinkedNote(title, qn.text.trim());
                if (noteId) {
                  onSelectNote(noteId);
                  onChangeLiteraryTool('documentos');
                  onNotify(`"${title}" promovido para Manuscrito!`);
                }
              }}
              onPromoteToBible={(qn) => {
                const entry = buildBibleEntryFromQuickNote(qn, universe.id);
                onSaveBibleEntry(entry);
                handleOpenUnifiedEntity(entry.id);
                onNotify(`"${entry.title}" promovido para a Bíblia do Mundo!`);
              }}
              onPromoteToCharacter={(qn) => {
                const ch = buildCharacterFromQuickNote(qn, universe.id, universe.name);
                onCreateCharacterNote(ch);
                setInternalFocusedCharacterId(ch.id);
                onChangeWorldSubTab('personagens');
                onChangeLiteraryTool('personagens');
                onNotify(`"${ch.title}" promovido para Personagens!`);
              }}
            />
          )}
        </Suspense>
      </div>

      {/* Visual Relations, Genealogy & Moodboard Flow Board (@xyflow/react) */}
      {graphOpen && (
        <Suspense fallback={null}>
          <VisualRelationFlowBoard
            open={graphOpen}
            universeName={universe.name}
            entities={unifiedEntities}
            customCategories={universe.customCategories}
            board={visualBoard}
            onSaveBoard={(next) => onSaveVisualBoard?.(next)}
            onOpenEntity={handleOpenUnifiedEntity}
            onClose={() => setGraphOpen(false)}
          />
        </Suspense>
      )}

      {/* No-Code Universe Theme Studio */}
      <ThemeStudio
        open={themeStudioOpen}
        universeName={universe.name}
        theme={universe.theme_json}
        onChange={(next) => onUpdateUniverseTheme?.(next)}
        onClose={() => setThemeStudioOpen(false)}
      />

      {/* Brazilian Editorial Export + Open Universe .ZIP Backup */}
      <ExportModal
        open={exportModalOpen}
        universe={universe}
        chapters={manuscriptChapters}
        entities={unifiedEntities}
        maps={maps}
        events={events}
        visualBoard={visualBoard}
        onClose={() => setExportModalOpen(false)}
        onNotify={onNotify}
      />

      <UniverseHealthDrawer
        open={healthOpen}
        onClose={() => setHealthOpen(false)}
        universeName={universe.name}
        bibleEntries={bibleEntries}
        notes={notes}
        events={events}
        maps={maps}
        onNavigateTarget={handleNavigateTarget}
      />
      <UniverseIdentityModal
        open={identityOpen}
        onClose={() => setIdentityOpen(false)}
        universeName={universe.name}
        identity={universeIdentity}
        onChange={handleUpdateIdentity}
      />
    </div>
  );
}

export default LiteraryModuleView;
