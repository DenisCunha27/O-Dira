import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  CheckSquare,
  FilePlus2,
  FileText,
  Pencil,
  Plus,
  StickyNote,
  X,
} from 'lucide-react';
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
import {
  ART_MODULES,
  getModuleAccentCss,
  getUniverseModules,
} from '../../core/registry/workspaceFormats';
import { computeBookProgress } from '../../shared/utils/craftLogic';
import { AccessibleTooltip } from '../../shared/ui';

export interface BaseHubViewProps {
  universe: Universe;
  userDisplayName: string;
  customDisplayName: string;
  onUpdateCustomDisplayName: (name: string) => void;
  quickNotes: QuickNoteItem[];
  onAddQuickNote: (text: string, options?: { moduleTag?: ArtModuleId; color?: string }) => void;
  onUpdateQuickNote: (
    id: string,
    patch: Partial<Pick<QuickNoteItem, 'text' | 'moduleTag' | 'color' | 'pinned'>>
  ) => void;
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
  quickNotes,
  onAddQuickNote,
  notes,
  visualData,
  galleryData,
  libraryData,
  musicData,
  calendarData,
  onJumpToModule,
  onOpenLiteraryTool,
  onOpenBook,
  onOpenNote,
  onCreateNewChapter,
  onOpenCalendarSection,
  onToggleTodo,
}: BaseHubViewProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(customDisplayName || userDisplayName);
  const [quickDraft, setQuickDraft] = useState('');

  const firstName = (userDisplayName || 'Criador').trim().split(/\s+/)[0] || 'Criador';
  const baseAccent = getModuleAccentCss('base');
  const enabledModules = useMemo(() => new Set(getUniverseModules(universe)), [universe]);

  const proseDocs = useMemo(
    () =>
      notes
        .filter((n) => n.type !== 'personagem' && n.noteStyle !== 'livre')
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
    [notes]
  );

  const latestDoc = proseDocs[0] || null;
  const latestBook = useMemo(
    () =>
      [...(libraryData.books || [])].sort((a, b) =>
        (b.lastReadAt || b.addedAt || '').localeCompare(a.lastReadAt || a.addedAt || '')
      )[0] || null,
    [libraryData.books]
  );

  const pendingTodos = useMemo(
    () => (calendarData.todos || []).filter((t) => !t.checked).slice(0, 3),
    [calendarData.todos]
  );

  const topQuickNotes = useMemo(
    () =>
      [...quickNotes]
        .sort((a, b) => {
          if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
          return (b.updatedAt || '').localeCompare(a.updatedAt || '');
        })
        .slice(0, 2),
    [quickNotes]
  );

  const moduleCounts: Record<Exclude<ArtModuleId, 'base'>, string> = {
    visual: `${galleryData.items.length + visualData.moodboards.length + visualData.paintProjects.length}`,
    literario: `${proseDocs.length + libraryData.books.length}`,
    musico: `${musicData.albums.length + musicData.tracks.length + musicData.sfxItems.length}`,
    pontual: `${(calendarData.todos || []).filter((t) => !t.checked).length + (calendarData.events || []).length}`,
  };

  const commitName = () => {
    onUpdateCustomDisplayName(nameDraft.trim());
    setEditingName(false);
  };

  const submitQuickNote = () => {
    const clean = quickDraft.trim();
    if (!clean) return;
    onAddQuickNote(clean, { moduleTag: 'base', color: '#A855F7' });
    setQuickDraft('');
  };

  const showWorkspacePulse =
    Boolean(latestDoc || latestBook) || pendingTodos.length > 0 || quickNotes.length > 0 || enabledModules.size > 1;

  return (
    <div className="h-full overflow-y-auto px-4 pt-4 pb-20 sm:px-8 sm:py-10 md:px-12 md:py-12 odira-scroll">
      <div className="max-w-5xl mx-auto space-y-5 sm:space-y-8 odira-view-enter">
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
                <span className="font-editorial text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--cg-ink)]">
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
                  className="font-editorial text-2xl sm:text-4xl font-bold px-2.5 py-0.5 rounded-xl bg-[var(--cg-surface)] border text-[var(--cg-ink)] focus:outline-none max-w-[220px]"
                  style={{ borderColor: baseAccent }}
                />
                <AccessibleTooltip content="Salvar nome" side="top">
                  <button
                    type="submit"
                    aria-label="Salvar nome"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-white transition-[transform,opacity] cursor-pointer hover:brightness-110 active:scale-[0.96]"
                    style={{ backgroundColor: baseAccent }}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </AccessibleTooltip>
                <AccessibleTooltip content="Cancelar edição" side="top">
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(customDisplayName || userDisplayName);
                      setEditingName(false);
                    }}
                    aria-label="Cancelar edição"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </AccessibleTooltip>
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
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] opacity-55 group-hover/name:opacity-100 hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)] transition-[opacity,color,background-color] cursor-pointer"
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
            {universe.tagline ? (
              <>
                <span className="opacity-40">·</span>
                <span className="truncate">{universe.tagline}</span>
              </>
            ) : null}
          </div>
        </header>

        {/* Direct Module Access Grid (2-col on mobile, 4-col on desktop) */}
        <section aria-label="Módulos disponíveis">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {HUB_MODULES.map((mod) => {
              const Icon = mod.icon;
              const modColor = getModuleAccentCss(mod.id);
              const isEnabled = enabledModules.has(mod.id);
              const count = moduleCounts[mod.id as Exclude<ArtModuleId, 'base'>];
              return (
                <button
                  key={mod.id}
                  type="button"
                  data-testid={`inicio-module-btn-${mod.id}`}
                  onClick={() => onJumpToModule(mod.id)}
                  className={`group relative flex flex-col justify-between gap-3 sm:gap-5 p-3.5 sm:p-5 rounded-2xl border bg-[var(--cg-surface)] hover:bg-[var(--cg-surface-soft)] text-left transition-[transform,border-color,background-color,opacity] duration-200 hover:-translate-y-0.5 cursor-pointer overflow-hidden ${
                    isEnabled ? 'border-[var(--cg-border)]' : 'border-[var(--cg-border)]/70 opacity-85 hover:opacity-100'
                  }`}
                  style={{
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.03)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[3px] opacity-70 group-hover:opacity-100 transition-opacity"
                    style={{ backgroundColor: modColor }}
                  />

                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${modColor} 16%, transparent)`,
                        color: modColor,
                        border: `1px solid color-mix(in srgb, ${modColor} 32%, transparent)`,
                      }}
                    >
                      <Icon className="w-5 h-5" strokeWidth={1.8} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold tabular-nums text-[var(--cg-ink-muted)]">
                        {count}
                      </span>
                      <span className="hidden sm:flex w-7 h-7 rounded-lg items-center justify-center text-[var(--cg-ink-muted)] group-hover:text-[var(--cg-ink)] group-hover:bg-white/[0.05] transition-colors">
                        <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h2 className="text-sm sm:text-base font-bold tracking-tight text-[var(--cg-ink)] transition-colors">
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

        {/* Workspace Pulse: Quick Resume, Today's Todos & Instant Quick Note Capture */}
        {showWorkspacePulse && (
          <section
            aria-label="Pulso do espaço"
            className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4"
          >
            {/* 1. Continuar Escrevendo / Lendo */}
            <div className="odira-surface-card rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-3.5 space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Continuar
                </span>
                <AccessibleTooltip content="Novo capítulo / documento" side="top">
                  <button
                    type="button"
                    onClick={onCreateNewChapter}
                    aria-label="Criar novo documento"
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#F59E0B] hover:bg-[#F59E0B]/15 transition-colors cursor-pointer"
                  >
                    <FilePlus2 className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
              </div>

              <div className="space-y-1.5">
                {latestDoc ? (
                  <button
                    type="button"
                    onClick={() => onOpenNote(latestDoc.id)}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[#F59E0B]/55 text-left transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[#F59E0B] shrink-0" strokeWidth={1.75} />
                    <span className="text-xs font-medium text-[var(--cg-ink)] truncate flex-1">
                      {latestDoc.title || 'Sem título'}
                    </span>
                  </button>
                ) : null}

                {latestBook ? (
                  <button
                    type="button"
                    onClick={() => onOpenBook(latestBook.id)}
                    className="w-full flex items-center justify-between gap-2.5 p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[#F59E0B]/55 text-left transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <BookOpen className="w-4 h-4 text-[#F59E0B] shrink-0" strokeWidth={1.75} />
                      <span className="text-xs font-medium text-[var(--cg-ink)] truncate">
                        {latestBook.title}
                      </span>
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                      {computeBookProgress(latestBook)}%
                    </span>
                  </button>
                ) : null}

                {!latestDoc && !latestBook && (
                  <button
                    type="button"
                    onClick={onCreateNewChapter}
                    className="w-full flex items-center gap-2 p-2.5 rounded-xl border border-dashed border-[var(--cg-border)] text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[#F59E0B]/50 transition-colors cursor-pointer"
                  >
                    <FilePlus2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    <span>Iniciar manuscrito</span>
                  </button>
                )}
              </div>
            </div>

            {/* 2. Afazeres Pendentes */}
            <div className="odira-surface-card rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-3.5 space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Afazeres ({(calendarData.todos || []).filter((t) => !t.checked).length})
                </span>
                <AccessibleTooltip content="Abrir Afazeres no Pontual" side="top">
                  <button
                    type="button"
                    onClick={() => onOpenCalendarSection('cal_tarefas')}
                    aria-label="Abrir Afazeres"
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#38BDF8] hover:bg-[#38BDF8]/15 transition-colors cursor-pointer"
                  >
                    <CheckSquare className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
              </div>

              <div className="space-y-1.5">
                {pendingTodos.length > 0 ? (
                  pendingTodos.map((todo) => (
                    <button
                      key={todo.id}
                      type="button"
                      onClick={() => onToggleTodo(todo.id)}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[#38BDF8]/55 text-left transition-colors cursor-pointer group/todo"
                    >
                      <span className="w-4 h-4 rounded border border-[var(--cg-ink-muted)]/60 group-hover/todo:border-[#38BDF8] flex items-center justify-center shrink-0" />
                      <span className="text-xs text-[var(--cg-ink)] truncate flex-1">
                        {todo.text}
                      </span>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenCalendarSection('cal_tarefas')}
                    className="w-full flex items-center gap-2 p-2.5 rounded-xl border border-dashed border-[var(--cg-border)] text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[#38BDF8]/50 transition-colors cursor-pointer"
                  >
                    <CheckSquare className="w-4 h-4 text-[#38BDF8] shrink-0" />
                    <span>Planejar dia</span>
                  </button>
                )}
              </div>
            </div>

            {/* 3. Captura Rápida */}
            <div className="odira-surface-card rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-3.5 space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Notas Rápidas ({quickNotes.length})
                </span>
                <AccessibleTooltip content="Ver todas as Notas Rápidas" side="top">
                  <button
                    type="button"
                    onClick={() => onOpenLiteraryTool('notas_rapidas')}
                    aria-label="Abrir Notas Rápidas"
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#A855F7] hover:bg-[#A855F7]/15 transition-colors cursor-pointer"
                  >
                    <StickyNote className="w-[15px] h-[15px]" strokeWidth={1.75} />
                  </button>
                </AccessibleTooltip>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitQuickNote();
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={quickDraft}
                  onChange={(e) => setQuickDraft(e.target.value)}
                  placeholder="Ideia rápida..."
                  aria-label="Capturar nota rápida"
                  className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)] focus:outline-none focus:border-[#A855F7]"
                />
                <AccessibleTooltip content="Salvar nota rápida" side="top">
                  <button
                    type="submit"
                    disabled={!quickDraft.trim()}
                    aria-label="Salvar nota rápida"
                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-[#A855F7] text-white hover:brightness-110 disabled:opacity-40 disabled:pointer-events-none transition-opacity cursor-pointer shrink-0"
                  >
                    <Plus className="w-[15px] h-[15px]" strokeWidth={2} />
                  </button>
                </AccessibleTooltip>
              </form>

              {topQuickNotes.length > 0 && (
                <div className="space-y-1">
                  {topQuickNotes.map((qn) => (
                    <button
                      key={qn.id}
                      type="button"
                      onClick={() => onOpenLiteraryTool('notas_rapidas')}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)]/70 text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] truncate transition-colors cursor-pointer"
                    >
                      {qn.text}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default BaseHubView;
