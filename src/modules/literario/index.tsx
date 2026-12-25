import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react';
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
  UniverseWorldIdentity,
  VaultFolder,
  VaultNote,
  WorldBibleEntry,
  WorldBuildingSubTab,
  WorldLocation,
  WorldMap,
} from '../../core/types/vault';
import { DEFAULT_SETTINGS } from '../../core/data/settingsDefaults';
import { generateId } from '../../shared/utils/vaultLogic';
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

const DocumentsView = lazy(() =>
  import('./modes/documentos/DocumentsView').then((m) => ({ default: m.DocumentsView }))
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
const MapView = lazy(() =>
  import('./modes/worldbuilding/tabs/MapView').then((m) => ({ default: m.MapView }))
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

  const studioAccentStyle: CSSProperties | undefined = universeIdentity.accentHex
    ? ({
        '--accent-primary': universeIdentity.accentHex,
        '--wb-accent-soft': `color-mix(in srgb, ${universeIdentity.accentHex} 14%, transparent)`,
        '--wb-accent-ring': `color-mix(in srgb, ${universeIdentity.accentHex} 38%, transparent)`,
        '--wb-accent-glow': `color-mix(in srgb, ${universeIdentity.accentHex} 18%, transparent)`,
      } as CSSProperties)
    : undefined;

  const focusedBibleId = externalFocusedBibleId || internalFocusedBibleId;
  const characterCount = notes.filter((n) => n.type === 'personagem').length;

  const resolvedRoute = resolveLiteraryRoute(literaryTool, worldSubTab, internalIdeaTab);
  const activeMode = resolvedRoute.literaryTool;
  const activeIdeaTab = onChangeLiteraryIdeaTab ? literaryIdeaTab : internalIdeaTab;

  const handleSetIdeaTab = (tab: LiteraryIdeaTab) => {
    setInternalIdeaTab(tab);
    onChangeLiteraryIdeaTab?.(tab);
  };

  const handleNavigateTarget = (kind: WorldBuildingTargetKind, id: string) => {
    if (kind === 'bible') {
      setInternalFocusedBibleId(id);
      onChangeWorldSubTab('biblia');
      onChangeLiteraryTool('biblia');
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
    setInternalFocusedBibleId(id);
    onChangeWorldSubTab('biblia');
    onChangeLiteraryTool('biblia');
  };

  return (
    <div style={studioAccentStyle} className="wb-studio h-full w-full flex flex-col min-h-0 overflow-hidden bg-transparent">
      <div className="flex-1 min-h-0 overflow-hidden">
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
              notes={notes}
              folders={folders}
              activeNoteId={activeNoteId}
              onSelectNote={onSelectNote}
              onCreateDocument={onCreateDocument}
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

          {activeMode === 'mapas' && (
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
                setInternalFocusedBibleId(entry.id);
                onChangeWorldSubTab('biblia');
                onChangeLiteraryTool('biblia');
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
