import { lazy, Suspense } from 'react';
import type {
  AppSettings,
  ArtModuleId,
  CharacterAvatar,
  ConlangDictionary,
  CrossModuleLink,
  GalleryMediaItem,
  LibraryWorkspaceData,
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
import { generateId } from '../../shared/utils/vaultLogic';
import { LiteraryHomeView } from './LiteraryHomeView';

const LibraryView = lazy(() =>
  import('./modes/biblioteca/LibraryView').then((m) => ({ default: m.LibraryView }))
);
const DocumentsView = lazy(() =>
  import('./modes/documentos/DocumentsView').then((m) => ({ default: m.DocumentsView }))
);
const WorldBuildingView = lazy(() =>
  import('./modes/worldbuilding/WorldBuildingView').then((m) => ({
    default: m.WorldBuildingView,
  }))
);
const MoodBoardView = lazy(() =>
  import('../visual/modes/moodboard/MoodBoardView').then((m) => ({ default: m.MoodBoardView }))
);
const QuickNotesView = lazy(() =>
  import('./modes/notas-rapidas/QuickNotesView').then((m) => ({ default: m.QuickNotesView }))
);

export interface LiteraryModuleViewProps {
  universe: Universe;
  literaryTool: LiterarySubTool;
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
  activeBookId: string | null;
  activeNoteId: string | null;
  galleryItems: GalleryMediaItem[];
  moodboards: MoodBoard[];
  scenes3d: Scene3DData[];
  crossLinks: CrossModuleLink[];
  quickNotes: QuickNoteItem[];
  firebaseUid?: string | null;
  onUpdateUniverseIdentity?: (universeId: string, identity: UniverseWorldIdentity) => void;
  onChangeLiteraryTool: (tool: LiterarySubTool) => void;
  onChangeWorldSubTab: (tab: WorldBuildingSubTab) => void;
  onSelectBook: (id: string | null) => void;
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
  onCreateLocation?: (loc: WorldLocation) => void;
  onUpdateLocation?: (id: string, patch: Partial<WorldLocation>) => void;
  onDeleteLocation?: (id: string) => void;
  onSaveBibleEntry: (entry: WorldBibleEntry) => void;
  onPatchBibleEntry?: (id: string, updater: (current: WorldBibleEntry) => WorldBibleEntry) => void;
  onDeleteBibleEntry: (id: string) => void;
  onSaveConlangDict: (dict: ConlangDictionary) => void;
  onPatchConlangDict?: (id: string, updater: (current: ConlangDictionary) => ConlangDictionary) => void;
  onDeleteConlangDict: (id: string) => void;
  onSaveWordToDictionary: (payload: {
    word: string;
    pos: string;
    translation: string;
    notes: string;
    root?: string;
    example?: string;
  }) => void;
  onSaveAvatar: (avatar: CharacterAvatar, isNew: boolean) => void;
  onDeleteAvatar: (id: string) => void;
  onApplyAvatarToNote: (noteId: string, previewDataUrl: string, avatarId?: string) => void;
  onAddQuickNote: (text: string, options?: { moduleTag?: ArtModuleId; color?: string }) => void;
  onUpdateQuickNote: (id: string, patch: Partial<Pick<QuickNoteItem, 'text' | 'moduleTag' | 'color' | 'pinned'>>) => void;
  onDeleteQuickNote: (id: string) => void;
  onNotify: (msg: string) => void;
  onMajorChange: () => void;
}

export function LiteraryModuleView(props: LiteraryModuleViewProps) {
  const {
    universe,
    literaryTool,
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
    focusedBibleId,
    onClearFocusedBibleId,
    conlangDictionaries,
    libraryData,
    activeBookId,
    activeNoteId,
    galleryItems,
    moodboards,
    scenes3d,
    crossLinks,
    quickNotes,
    firebaseUid,
    onUpdateUniverseIdentity,
    onChangeLiteraryTool,
    onChangeWorldSubTab,
    onSelectBook,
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
    onSaveWordToDictionary,
    onSaveAvatar,
    onDeleteAvatar,
    onApplyAvatarToNote,
    onAddQuickNote,
    onUpdateQuickNote,
    onDeleteQuickNote,
    onNotify,
    onMajorChange,
  } = props;

  return (
    <Suspense
      fallback={
        <div className="h-full flex items-center justify-center text-xs text-[var(--cg-ink-muted)]">
          Carregando ferramenta literária...
        </div>
      }
    >
      {literaryTool === 'inicio' && (
        <LiteraryHomeView
          universe={universe}
          notes={notes}
          avatars={avatars}
          events={events}
          maps={maps}
          bibleEntries={bibleEntries}
          conlangDictionaries={conlangDictionaries}
          libraryData={libraryData}
          quickNotesCount={quickNotes.length}
          onSelectTool={onChangeLiteraryTool}
          onOpenBook={(bookId) => {
            onSelectBook(bookId);
            onChangeLiteraryTool('biblioteca');
          }}
          onOpenNote={(noteId) => {
            onSelectNote(noteId);
            onChangeLiteraryTool('documentos');
          }}
          onCreateDocument={() => {
            onCreateDocument();
            onChangeLiteraryTool('documentos');
          }}
        />
      )}

      {literaryTool === 'biblioteca' && (
        <LibraryView
          data={libraryData}
          activeBookId={activeBookId}
          onSelectBook={onSelectBook}
          onUpdateData={onUpdateLibrary}
          onNotify={onNotify}
          onMajorChange={onMajorChange}
          firebaseUid={firebaseUid}
          onSaveWordToDictionary={onSaveWordToDictionary}
          onExtractExcerptToNote={(bookTitle: string, excerpt: string) => {
            const noteId = onCreateLinkedNote(
              `Trechos — ${bookTitle}`,
              `> "${excerpt}"\n\n— Extraído de [[${bookTitle}]]`
            );
            if (noteId) {
              onSelectNote(noteId);
              onChangeLiteraryTool('documentos');
              onNotify('Trecho enviado para Documentos!');
            }
          }}
        />
      )}

      {literaryTool === 'documentos' && (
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
          galleryItems={galleryItems}
          books={libraryData.books}
          crossLinks={crossLinks}
        />
      )}

      {(literaryTool === 'worldbuilding' || literaryTool === 'personagens') && (
        <WorldBuildingView
          activeSubTab={literaryTool === 'personagens' ? 'personagens' : worldSubTab}
          onChangeSubTab={onChangeWorldSubTab}
          universe={universe}
          notes={notes}
          avatars={avatars}
          events={events}
          maps={maps}
          locations={locations}
          bibleEntries={bibleEntries}
          focusedBibleId={focusedBibleId}
          onClearFocusedBibleId={onClearFocusedBibleId}
          conlangDictionaries={conlangDictionaries}
          galleryItems={galleryItems}
          moodboards={moodboards}
          scenes3d={scenes3d}
          crossLinks={crossLinks}
          darkMode={darkMode}
          settings={settings}
          onSaveEvent={onSaveEvent}
          onDeleteEvent={onDeleteEvent}
          onUpdateEras={onUpdateEras}
          onSelectNote={(nid) => {
            onSelectNote(nid);
            onChangeLiteraryTool('documentos');
          }}
          onCreateCharacterNote={onCreateCharacterNote}
          onUpdateNote={onUpdateNote}
          onPatchNote={onPatchNote}
          onDeleteNote={onDeleteNote}
          onSaveAvatar={onSaveAvatar}
          onDeleteAvatar={onDeleteAvatar}
          onApplyAvatarToNote={onApplyAvatarToNote}
          onCreateLinkedNote={onCreateLinkedNote}
          onCreateMap={onCreateMap}
          onUpdateMap={onUpdateMap}
          onDeleteMap={onDeleteMap}
          onSaveBibleEntry={onSaveBibleEntry}
          onPatchBibleEntry={onPatchBibleEntry}
          onDeleteBibleEntry={onDeleteBibleEntry}
          onSaveConlangDict={onSaveConlangDict}
          onPatchConlangDict={onPatchConlangDict}
          onDeleteConlangDict={onDeleteConlangDict}
          onUpdateUniverseIdentity={onUpdateUniverseIdentity}
          onNotify={onNotify}
        />
      )}

      {literaryTool === 'notas_rapidas' && (
        <QuickNotesView
          notes={quickNotes}
          onAddNote={onAddQuickNote}
          onUpdateNote={onUpdateQuickNote}
          onDeleteNote={onDeleteQuickNote}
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
              onNotify(`"${title}" convertido em Documento!`);
            }
          }}
        />
      )}

      {literaryTool === 'mapa_mental' && (
        <MoodBoardView
          boards={libraryData.mindMaps || []}
          activeBoardId={libraryData.activeMindMapId || libraryData.mindMaps?.[0]?.id || ''}
          galleryItems={galleryItems}
          boardTitle="Mapa Mental"
          boardIdPrefix="mapa_mental"
          inspectorStorageKey="odira_panel_mapa_mental"
          onSelectBoard={(id) =>
            onUpdateLibrary((prev) => ({
              ...prev,
              activeMindMapId: id,
            }))
          }
          onCreateBoard={(name, parentBoardId = null) => {
            const id = generateId('mm');
            const newBoard: MoodBoard = {
              id,
              name,
              parentBoardId,
              cards: [],
              connectors: [],
              strokes: [],
              updatedAt: new Date().toISOString(),
            };
            onUpdateLibrary((prev) => ({
              ...prev,
              mindMaps: [...(prev.mindMaps || []), newBoard],
              activeMindMapId: id,
            }));
            return id;
          }}
          onUpdateBoard={(boardId, updater) =>
            onUpdateLibrary((prev) => ({
              ...prev,
              mindMaps: (prev.mindMaps || []).map((b) => (b.id === boardId ? updater(b) : b)),
            }))
          }
          onDeleteBoard={(boardId) =>
            onUpdateLibrary((prev) => {
              const rest = (prev.mindMaps || []).filter((b) => b.id !== boardId);
              return {
                ...prev,
                mindMaps: rest,
                activeMindMapId:
                  prev.activeMindMapId === boardId ? rest[0]?.id || '' : prev.activeMindMapId,
              };
            })
          }
          onNotify={onNotify}
        />
      )}
    </Suspense>
  );
}

export default LiteraryModuleView;
