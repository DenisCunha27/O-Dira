import { useState } from 'react';
import { ArrowUpRight, Check, Pencil, X } from 'lucide-react';
import type {
  ArtModuleId,
  CalendarSection,
  CalendarWorkspaceData,
  CharacterAvatar,
  GalleryWorkspaceData,
  LibraryWorkspaceData,
  LiterarySubTool,
  MusicSubTool,
  MusicWorkspaceData,
  QuickNoteItem,
  TimelineEvent,
  Universe,
  VaultNote,
  VisualSubTool,
  VisualWorkspaceData,
  WorldBibleEntry,
  WorldMap,
} from '../../core/types/vault';
import { ART_MODULES, getModuleAccentCss } from '../../core/registry/workspaceFormats';
import { AccessibleTooltip } from '../../shared/ui';

export interface BaseHubViewProps {
  universe: Universe;
  userDisplayName: string;
  customDisplayName: string;
  onUpdateCustomDisplayName: (name: string) => void;
  quickNotes: QuickNoteItem[];
  onAddQuickNote: (text: string, options?: { moduleTag?: ArtModuleId; color?: string }) => void;
  onUpdateQuickNote: (id: string, patch: Partial<Pick<QuickNoteItem, 'text' | 'moduleTag' | 'color' | 'pinned'>>) => void;
  onDeleteQuickNote: (id: string) => void;
  notes: VaultNote[];
  avatars: CharacterAvatar[];
  events: TimelineEvent[];
  maps: WorldMap[];
  bibleEntries: WorldBibleEntry[];
  visualData: VisualWorkspaceData;
  galleryData: GalleryWorkspaceData;
  libraryData: LibraryWorkspaceData;
  musicData: MusicWorkspaceData;
  calendarData: CalendarWorkspaceData;
  onJumpToModule: (mod: ArtModuleId) => void;
  onOpenVisualTool: (tool: VisualSubTool) => void;
  onOpenLiteraryTool: (tool: LiterarySubTool) => void;
  onOpenBook: (bookId: string) => void;
  onOpenNote: (noteId: string) => void;
  onCreateNewChapter: () => void;
  onOpenMusicTool: (tool: MusicSubTool) => void;
  onOpenCalendarSection: (sec: CalendarSection) => void;
  onToggleTodo: (todoId: string) => void;
}

const HUB_MODULES = ART_MODULES.filter((m) => m.id !== 'base');

export function BaseHubView({
  universe,
  userDisplayName,
  customDisplayName,
  onUpdateCustomDisplayName,
  onJumpToModule,
}: BaseHubViewProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(customDisplayName || userDisplayName);

  const firstName = (userDisplayName || 'Criador').trim().split(/\s+/)[0] || 'Criador';
  const baseAccent = getModuleAccentCss('base');

  const commitName = () => {
    onUpdateCustomDisplayName(nameDraft.trim());
    setEditingName(false);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-4 sm:px-8 sm:py-10 md:px-12 md:py-12">
      <div className="max-w-5xl mx-auto space-y-4 sm:space-y-10 odira-view-enter">
        {/* Clean Transparent Editorial Greeting Header (Furta-cor Shimmer) */}
        <header className="odira-plain-header bg-transparent border-0 shadow-none p-0 space-y-1.5 sm:space-y-3">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {editingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitName();
                }}
                className="inline-flex items-center gap-2"
              >
                <span className="font-editorial text-4xl sm:text-5xl font-extrabold tracking-tight text-[var(--cg-ink)]">
                  Olá,
                </span>
                <input
                  type="text"
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setNameDraft(customDisplayName || userDisplayName);
                      setEditingName(false);
                    }
                  }}
                  placeholder="Seu nome"
                  aria-label="Editar seu nome"
                  className="font-editorial text-3xl sm:text-4xl font-bold px-2.5 py-0.5 rounded-xl bg-[var(--cg-surface)] border text-[var(--cg-ink)] focus:outline-none max-w-[240px]"
                  style={{ borderColor: baseAccent }}
                />
                <button
                  type="submit"
                  aria-label="Salvar nome"
                  className="p-2 rounded-xl text-white transition cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: baseAccent }}
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(customDisplayName || userDisplayName);
                    setEditingName(false);
                  }}
                  aria-label="Cancelar edição"
                  className="p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <div className="group/name inline-flex items-center gap-2.5 bg-transparent">
                <h1 className="font-editorial text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-[1.06] bg-transparent">
                  <span className="odira-brand-shimmer">Olá, {firstName}</span>
                </h1>
                <AccessibleTooltip content="Alterar nome exibido" side="right">
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(customDisplayName || userDisplayName);
                      setEditingName(true);
                    }}
                    aria-label="Alterar nome exibido"
                    className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] opacity-50 group-hover/name:opacity-100 hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs sm:text-sm text-[var(--cg-ink-muted)]">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: baseAccent }}
            />
            <span className="font-medium text-[var(--cg-ink)]/90 truncate">{universe.name}</span>
            <span className="hidden sm:inline opacity-40">·</span>
            <span className="hidden sm:inline">Escolha um módulo para começar</span>
          </div>
        </header>

        {/* Direct Module Access Buttons Grid (2-col square fit-on-screen on mobile) */}
        <section aria-label="Módulos disponíveis">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {HUB_MODULES.map((mod) => {
              const Icon = mod.icon;
              const modColor = getModuleAccentCss(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  data-testid={`inicio-module-btn-${mod.id}`}
                  onClick={() => onJumpToModule(mod.id)}
                  className="group relative aspect-square sm:aspect-auto flex flex-col items-center justify-center text-center sm:items-stretch sm:justify-between gap-3 sm:gap-5 p-3 sm:p-5 rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:bg-[var(--cg-surface-soft)] sm:text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl cursor-pointer overflow-hidden"
                  style={{
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.03)',
                  }}
                >
                  {/* Subtle top color bar */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[3px] opacity-65 group-hover:opacity-100 transition-opacity"
                    style={{ backgroundColor: modColor }}
                  />

                  <div className="flex items-center justify-center sm:items-start sm:justify-between gap-3">
                    <div
                      className="w-12 h-12 sm:w-11 sm:h-11 rounded-2xl sm:rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${modColor} 16%, transparent)`,
                        color: modColor,
                        border: `1px solid color-mix(in srgb, ${modColor} 32%, transparent)`,
                      }}
                    >
                      <Icon className="w-6 h-6 sm:w-5 sm:h-5" strokeWidth={1.85} />
                    </div>
                    <span className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center text-[var(--cg-ink-muted)] group-hover:text-[var(--cg-ink)] group-hover:bg-white/[0.05] transition-colors">
                      <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>

                  <div className="space-y-1 sm:space-y-1.5">
                    <h2 className="text-sm sm:text-base font-bold tracking-tight text-[var(--cg-ink)] group-hover:text-white transition-colors">
                      {mod.label}
                    </h2>
                    <p className="hidden sm:block text-xs text-[var(--cg-ink-muted)] leading-relaxed line-clamp-2">
                      {mod.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

export default BaseHubView;
