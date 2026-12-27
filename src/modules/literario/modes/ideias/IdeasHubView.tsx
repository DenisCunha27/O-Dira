import { lazy, Suspense } from 'react';
import { GitBranch, Lightbulb, StickyNote } from 'lucide-react';
import type {
  ArtModuleId,
  GalleryMediaItem,
  LibraryWorkspaceData,
  LiteraryIdeaTab,
  MoodBoard,
  QuickNoteItem,
} from '../../../../core/types/vault';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { AccessibleTooltip } from '../../../../shared/ui';
import { QuickNotesView } from '../notas-rapidas/QuickNotesView';

const MoodBoardView = lazy(() =>
  import('../../../visual/modes/moodboard/MoodBoardView').then((m) => ({
    default: m.MoodBoardView,
  }))
);

interface IdeasHubViewProps {
  activeTab: LiteraryIdeaTab;
  onChangeTab: (tab: LiteraryIdeaTab) => void;
  hideHeader?: boolean;
  quickNotes: QuickNoteItem[];
  libraryData: LibraryWorkspaceData;
  galleryItems: GalleryMediaItem[];
  onAddQuickNote: (text: string, options?: { moduleTag?: ArtModuleId; color?: string }) => void;
  onUpdateQuickNote: (
    id: string,
    patch: Partial<Pick<QuickNoteItem, 'text' | 'moduleTag' | 'color' | 'pinned'>>
  ) => void;
  onDeleteQuickNote: (id: string) => void;
  onUpdateLibrary: (updater: (prev: LibraryWorkspaceData) => LibraryWorkspaceData) => void;
  onPromoteToDocument: (qn: QuickNoteItem) => void;
  onPromoteToBible: (qn: QuickNoteItem) => void;
  onPromoteToCharacter: (qn: QuickNoteItem) => void;
  onNotify: (msg: string) => void;
}

export function IdeasHubView({
  activeTab,
  onChangeTab,
  hideHeader = false,
  quickNotes,
  libraryData,
  galleryItems,
  onAddQuickNote,
  onUpdateQuickNote,
  onDeleteQuickNote,
  onUpdateLibrary,
  onPromoteToDocument,
  onPromoteToBible,
  onPromoteToCharacter,
  onNotify,
}: IdeasHubViewProps) {
  const mindMapCount = libraryData.mindMaps?.length || 0;

  return (
    <div className="wb-studio h-full flex flex-col min-h-0 overflow-hidden bg-transparent">
      {/* Compact single-line Ideas Hub switcher (only when rendered standalone) */}
      {!hideHeader && (
      <div className="h-11 px-3 sm:px-5 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)]/90 backdrop-blur-md flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Lightbulb className="w-4 h-4 text-[var(--accent-primary)] shrink-0" strokeWidth={1.75} />
          <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
            Central de Ideias
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Seções de Ideias"
          className="inline-flex items-center gap-0.5 p-0.5 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] shrink-0"
        >
          <AccessibleTooltip content="Notas rápidas e promoção para Manuscrito, Bíblia ou Personagem" side="bottom">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'notas'}
              aria-label="Notas Rápidas"
              onClick={() => onChangeTab('notas')}
              className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'notas'
                  ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5 shrink-0" />
              <span>Notas</span>
              <span className="font-mono text-[10px] tabular-nums opacity-75">
                {quickNotes.length}
              </span>
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Mapas mentais visuais para conexões de enredo" side="bottom">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'mapa_mental'}
              aria-label="Mapa Mental"
              onClick={() => onChangeTab('mapa_mental')}
              className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'mapa_mental'
                  ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 shrink-0" />
              <span>Mapa Mental</span>
              <span className="font-mono text-[10px] tabular-nums opacity-75">
                {mindMapCount}
              </span>
            </button>
          </AccessibleTooltip>
        </div>
      </div>
      )}

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'notas' ? (
          <QuickNotesView
            notes={quickNotes}
            onAddNote={onAddQuickNote}
            onUpdateNote={onUpdateQuickNote}
            onDeleteNote={onDeleteQuickNote}
            onNotify={onNotify}
            onPromoteToDocument={onPromoteToDocument}
            onPromoteToBible={onPromoteToBible}
            onPromoteToCharacter={onPromoteToCharacter}
          />
        ) : (
          <Suspense
            fallback={
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)]">
                Carregando Mapa Mental...
              </div>
            }
          >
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
          </Suspense>
        )}
      </div>
    </div>
  );
}
