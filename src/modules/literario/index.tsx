import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Archive, GitBranch, StickyNote } from 'lucide-react';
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
import { generateId } from '../../shared/utils/vaultLogic';
import {
  buildUnifiedEntities,
  type UnifiedBacklink,
} from '../../core/entities/entityRegistry';
import { syncUniverseConlangFonts } from '../../shared/utils/ttfFontBuilder';
import {
  isSafeBackgroundUrl,
  universeThemeToCssVars,
} from '../../core/theme/universeTheme';
import { LiteraryHomeView } from './LiteraryHomeView';
import { UniverseGraphModal } from './modes/worldbuilding/UniverseGraphModal';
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
import { ExportModal } from '../../components/domain';
import { IconButton, SegmentedTabs } from '../../components/ui';

const DocumentsView = lazy(() =>
  import('./modes/documentos/DocumentsView').then((m) => ({ default: m.DocumentsView }))
);
const ModularWorldBiblePanel = lazy(() =>
  import('./modes/worldbuilding/ModularWorldBiblePanel').then((m) => ({
    default: m.ModularWorldBiblePanel,
  }))
);
const CharactersView = lazy(() =>
  import('./modes/worldbuilding/tabs/CharactersView').then((m) => ({ default: m.CharactersView }))
);
const FictionalEraTimelineGrid = lazy(() =>
  import('./modes/worldbuilding/tabs/FictionalEraTimelineGrid').then((m) => ({
    default: m.FictionalEraTimelineGrid,
  }))
);
const InteractiveMapCanvas = lazy(() =>
  import('./modes/worldbuilding/tabs/InteractiveMapCanvas').then((m) => ({
    default: m.InteractiveMapCanvas,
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

const MODE_LABELS: Record<string, string> = {
  inicio: 'Início',
  documentos: 'Manuscrito',
  biblia: 'Bíblia do Mundo',
  personagens: 'Personagens',
  cronologia: 'Cronologia',
  mapas: 'Mapas',
  dicionario: 'Dicionário',
  ideias: 'Ideias',
};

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
    onAddCustomCategory,
    onSaveEntity,
    onDeleteEntity,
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
  const [internalIdeaTab, setInternalIdeaTab] = useState<LiteraryIdeaTab>(literaryIdeaTab);
  const [graphOpen, setGraphOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const unifiedEntities = useMemo(
    () => externalEntities || buildUnifiedEntities([], notes, bibleEntries),
    [externalEntities, notes, bibleEntries]
  );

  useEffect(() => {
    syncUniverseConlangFonts(conlangDictionaries);
  }, [conlangDictionaries]);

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

  // Apply No-Code Universe Theme (configured in Settings) safely via CSS Custom Properties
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
  const modeTitle = MODE_LABELS[activeMode] || 'Literário';

  const handleSetIdeaTab = (tab: LiteraryIdeaTab) => {
    setInternalIdeaTab(tab);
    onChangeLiteraryIdeaTab?.(tab);
  };

  const handleOpenUnifiedEntity = (entityId: string) => {
    const found = unifiedEntities.find((e) => e.id === entityId);
    if (found?.type === 'personagem') {
      setInternalFocusedCharacterId(entityId);
      onChangeWorldSubTab('personagens');
      onChangeLiteraryTool('personagens');
      return;
    }
    setInternalFocusedBibleId(entityId);
    onChangeWorldSubTab('biblia');
    onChangeLiteraryTool('biblia');
  };

  const handleNavigateBacklink = (link: UnifiedBacklink) => {
    if (link.kind === 'chapter') {
      onSelectNote(link.targetId);
      onChangeLiteraryTool('documentos');
    } else if (link.kind === 'event') {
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
      {/* Safe per-universe background image layer from Settings Theme Studio */}
      {safeBgUrl && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
          <img src={safeBgUrl} alt="" className="w-full h-full object-cover" />
          <div
            className="absolute inset-0 bg-black"
            style={{ opacity: universe.theme_json?.backgroundDim ?? 0.25 }}
          />
        </div>
      )}

      {/* Single unified compact header (44px): mode name on left, export icon with ARIA on right */}
      <header className="relative z-10 shrink-0 h-11 px-3.5 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)]/95 flex items-center justify-between gap-2">
        <h1 className="font-editorial text-sm font-semibold text-[var(--text-primary)] truncate">
          {modeTitle}
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          {activeMode === 'ideias' && (
            <SegmentedTabs
              size="xs"
              value={activeIdeaTab}
              onChange={handleSetIdeaTab}
              items={[
                {
                  id: 'notas',
                  label: 'Notas',
                  icon: <StickyNote className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  badge: quickNotes.length,
                },
                {
                  id: 'mapa_mental',
                  label: 'Mapa Mental',
                  icon: <GitBranch className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  badge: libraryData.mindMaps?.length || 0,
                },
              ]}
            />
          )}
          <IconButton
            label="Exportar BR / ZIP"
            tooltip="Exportar BR (DOCX, PDF, EPUB 3) e Backup .ZIP"
            size="sm"
            variant="accent-soft"
            onClick={() => setExportModalOpen(true)}
          >
            <Archive className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </IconButton>
        </div>
      </header>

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
              onOpenIdentity={() => setIdentityOpen(true)}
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
              conlangDictionaries={conlangDictionaries}
              onNavigateTarget={handleNavigateTarget}
            />
          )}

          {activeMode === 'biblia' && (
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
              onOpenCharacter={(charId) => {
                setInternalFocusedCharacterId(charId);
                onChangeWorldSubTab('personagens');
                onChangeLiteraryTool('personagens');
              }}
              onNotify={onNotify}
            />
          )}

          {activeMode === 'personagens' && (
            <CharactersView
              universeId={universe.id}
              notes={notes}
              avatars={avatars}
              locations={locations}
              bibleEntries={bibleEntries}
              entities={unifiedEntities}
              customCategories={universe.customCategories}
              eras={universe.eras}
              visualBoard={visualBoard}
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
              onNavigateBacklink={handleNavigateBacklink}
              onSaveEntity={(ent) => onSaveEntity?.(ent)}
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
          )}

          {activeMode === 'mapas' && (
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
              hideHeader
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

      <UniverseGraphModal
        open={graphOpen}
        onClose={() => setGraphOpen(false)}
        universeName={universe.name}
        bibleEntries={bibleEntries}
        notes={notes}
        events={events}
        maps={maps}
        onNavigateTarget={handleNavigateTarget}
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
