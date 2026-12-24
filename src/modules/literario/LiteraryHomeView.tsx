import { useMemo, type ReactNode } from 'react';
import {
  Book,
  BookOpen,
  FileText,
  GitBranch,
  Globe,
  Plus,
  StickyNote,
} from 'lucide-react';
import type {
  CharacterAvatar,
  ConlangDictionary,
  LibraryWorkspaceData,
  LiterarySubTool,
  TimelineEvent,
  Universe,
  VaultNote,
  WorldBibleEntry,
  WorldMap,
} from '../../core/types/vault';
import { computeBookProgress } from '../../shared/utils/craftLogic';
import { useCustomization } from '../../core/contexts/CustomizationProvider';
import { ModuleFormatConverterButton } from '../../shared/components/ModuleFormatConverter';

interface LiteraryHomeViewProps {
  universe: Universe;
  notes: VaultNote[];
  avatars: CharacterAvatar[];
  events: TimelineEvent[];
  maps: WorldMap[];
  bibleEntries: WorldBibleEntry[];
  conlangDictionaries: ConlangDictionary[];
  libraryData: LibraryWorkspaceData;
  quickNotesCount?: number;
  onSelectTool: (tool: LiterarySubTool) => void;
  onOpenBook: (bookId: string) => void;
  onOpenNote: (noteId: string) => void;
  onCreateDocument: () => void;
}

export function LiteraryHomeView({
  universe,
  notes,
  avatars,
  events,
  maps,
  bibleEntries,
  conlangDictionaries,
  libraryData,
  quickNotesCount = 0,
  onSelectTool,
  onOpenBook,
  onOpenNote,
  onCreateDocument,
}: LiteraryHomeViewProps) {
  const docs = useMemo(
    () =>
      notes
        .filter((n) => n.type !== 'personagem' && n.noteStyle !== 'livre')
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
    [notes]
  );

  const characters = useMemo(
    () => notes.filter((n) => n.type === 'personagem'),
    [notes]
  );

  const recentBooks = useMemo(
    () =>
      [...(libraryData.books || [])]
        .sort((a, b) =>
          (b.lastReadAt || b.addedAt || '').localeCompare(a.lastReadAt || a.addedAt || '')
        )
        .slice(0, 4),
    [libraryData.books]
  );

  const recentDocs = useMemo(() => docs.slice(0, 4), [docs]);

  const worldTotal =
    bibleEntries.length +
    characters.length +
    maps.length +
    events.length +
    conlangDictionaries.reduce((acc, d) => acc + d.entries.length, 0);

  const mindMapCount = libraryData.mindMaps?.length || 0;

  const customization = useCustomization();

  const jump = (tool: LiterarySubTool) => {
    onSelectTool(tool);
  };

  const docConverterSources = useMemo(
    () =>
      docs.slice(0, 30).map((d) => ({
        id: d.id,
        title: d.title,
        content: d.blocks.map((b) => b.content).filter(Boolean).join('\n\n'),
      })),
    [docs]
  );

  const rawToolItems: Array<{ id: LiterarySubTool; label: string; node: ReactNode }> = [
    {
      id: 'biblioteca',
      label: 'Biblioteca',
      node: (
        <button
          type="button"
          onClick={() => jump('biblioteca')}
          aria-label="Abrir Biblioteca"
          className="odira-surface-card group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#F59E0B]/60 overflow-hidden text-left transition-all cursor-pointer flex flex-col"
        >
          <div className="hidden sm:flex h-32 w-full bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-3 items-end justify-center gap-2.5 overflow-hidden">
            {recentBooks.length > 0 ? (
              recentBooks.slice(0, 4).map((b) => (
                <div
                  key={b.id}
                  className="w-14 h-22 rounded-md border border-[var(--cg-border)] overflow-hidden shadow-md shrink-0 group-hover:-translate-y-1 transition-transform"
                  style={{ backgroundColor: b.coverColor || '#F59E0B' }}
                >
                  {b.coverDataUrl ? (
                    <img src={b.coverDataUrl} alt={b.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full p-1.5 flex flex-col justify-between bg-gradient-to-br from-white/20 to-black/35">
                      <span className="text-[8px] font-bold text-white leading-tight line-clamp-3">
                        {b.title}
                      </span>
                      <span className="h-1 w-6 rounded-full bg-white/40" />
                    </div>
                  )}
                </div>
              ))
            ) : (
              <svg viewBox="0 0 180 86" className="w-44 h-22 text-[#F59E0B]" fill="none" aria-hidden="true">
                <rect x="20" y="16" width="24" height="58" rx="4" fill="currentColor" opacity="0.22" stroke="currentColor" strokeWidth="1.4" />
                <rect x="50" y="10" width="28" height="64" rx="4" fill="currentColor" opacity="0.32" stroke="currentColor" strokeWidth="1.4" />
                <rect x="84" y="20" width="24" height="54" rx="4" fill="currentColor" opacity="0.18" stroke="currentColor" strokeWidth="1.4" />
                <rect x="116" y="14" width="24" height="60" rx="4" transform="rotate(-7 116 14)" fill="currentColor" opacity="0.26" stroke="currentColor" strokeWidth="1.4" />
                <line x1="12" y1="76" x2="168" y2="76" stroke="currentColor" strokeWidth="1.5" opacity="0.45" />
              </svg>
            )}
          </div>
          <div className="p-3 sm:p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center shrink-0">
                <Book className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#F59E0B] transition-colors truncate">
                  Biblioteca
                </div>
                <div className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] truncate">
                  Leitor PDF, EPUB e estantes
                </div>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
              {libraryData.books.length}
            </span>
          </div>
        </button>
      ),
    },
    {
      id: 'documentos',
      label: 'Documentos',
      node: (
        <button
          type="button"
          onClick={() => jump('documentos')}
          aria-label="Abrir Documentos"
          className="odira-surface-card group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#F59E0B]/60 overflow-hidden text-left transition-all cursor-pointer flex flex-col"
        >
          <div
            className="hidden sm:flex h-32 w-full bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-4 flex-col justify-center gap-2 overflow-hidden"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, transparent 0px, transparent 21px, color-mix(in srgb, var(--cg-border) 50%, transparent) 21px, color-mix(in srgb, var(--cg-border) 50%, transparent) 22px)',
            }}
          >
            {recentDocs[0] ? (
              <>
                <div className="text-sm font-editorial font-bold text-[var(--cg-ink)] truncate">
                  {recentDocs[0].title}
                </div>
                <p className="text-xs text-[var(--cg-ink-muted)] line-clamp-2 leading-relaxed">
                  {recentDocs[0].summary ||
                    recentDocs[0].blocks.find((b) => b.content?.trim())?.content ||
                    'Continue escrevendo seu manuscrito...'}
                </p>
              </>
            ) : (
              <div className="space-y-2 max-w-[85%] opacity-75">
                <div className="h-2.5 w-28 rounded-full bg-[#F59E0B]/45" />
                <div className="h-2 w-full rounded-full bg-[var(--cg-ink-muted)]/25" />
                <div className="h-2 w-4/5 rounded-full bg-[var(--cg-ink-muted)]/20" />
              </div>
            )}
          </div>
          <div className="p-3 sm:p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#F59E0B] transition-colors truncate">
                  Documentos
                </div>
                <div className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] truncate">
                  Capítulos, notas e manuscritos
                </div>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
              {docs.length}
            </span>
          </div>
        </button>
      ),
    },
    {
      id: 'notas_rapidas',
      label: 'Notas Rápidas',
      node: (
        <button
          type="button"
          onClick={() => jump('notas_rapidas')}
          aria-label="Abrir Notas Rápidas"
          className="odira-surface-card group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#F59E0B]/60 overflow-hidden text-left transition-all cursor-pointer flex flex-col"
        >
          <div className="hidden sm:flex h-32 w-full bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-3 items-center justify-center gap-2 overflow-hidden">
            <svg viewBox="0 0 190 88" className="w-full h-full text-[#F59E0B]" fill="none" aria-hidden="true">
              <rect x="16" y="14" width="68" height="58" rx="8" fill="currentColor" opacity="0.14" stroke="currentColor" strokeWidth="1.3" transform="rotate(-4 16 14)" />
              <line x1="28" y1="30" x2="66" y2="27" stroke="currentColor" strokeWidth="1.6" opacity="0.65" strokeLinecap="round" />
              <line x1="29" y1="41" x2="60" y2="39" stroke="currentColor" strokeWidth="1.4" opacity="0.4" strokeLinecap="round" />
              <rect x="96" y="16" width="76" height="58" rx="8" fill="currentColor" opacity="0.22" stroke="currentColor" strokeWidth="1.4" transform="rotate(3 96 16)" />
              <line x1="108" y1="34" x2="156" y2="36" stroke="currentColor" strokeWidth="1.7" opacity="0.78" strokeLinecap="round" />
              <line x1="107" y1="45" x2="146" y2="47" stroke="currentColor" strokeWidth="1.4" opacity="0.48" strokeLinecap="round" />
              <line x1="106" y1="56" x2="134" y2="57" stroke="currentColor" strokeWidth="1.4" opacity="0.35" strokeLinecap="round" />
            </svg>
          </div>
          <div className="p-3 sm:p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center shrink-0">
                <StickyNote className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#F59E0B] transition-colors truncate">
                  Notas Rápidas
                </div>
                <div className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] truncate">
                  Rascunhos e ideias instantâneas
                </div>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
              {quickNotesCount}
            </span>
          </div>
        </button>
      ),
    },
    {
      id: 'mapa_mental',
      label: 'Mapa Mental',
      node: (
        <button
          type="button"
          onClick={() => jump('mapa_mental')}
          aria-label="Abrir Mapa Mental"
          className="odira-surface-card group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#F59E0B]/60 overflow-hidden text-left transition-all cursor-pointer flex flex-col"
        >
          <div className="hidden sm:flex h-32 w-full bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-3 items-center justify-center overflow-hidden">
            <svg viewBox="0 0 220 92" className="w-full h-full text-[#F59E0B]" fill="none" aria-hidden="true">
              <line x1="110" y1="46" x2="46" y2="24" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
              <line x1="110" y1="46" x2="48" y2="70" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
              <line x1="110" y1="46" x2="174" y2="26" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
              <line x1="110" y1="46" x2="172" y2="68" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
              <rect x="84" y="34" width="52" height="24" rx="7" fill="currentColor" opacity="0.22" stroke="currentColor" strokeWidth="1.5" />
              <rect x="20" y="14" width="44" height="18" rx="5" fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.2" />
              <rect x="22" y="60" width="46" height="18" rx="5" fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.2" />
              <rect x="154" y="16" width="46" height="18" rx="5" fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.2" />
              <rect x="152" y="58" width="44" height="18" rx="5" fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </div>
          <div className="p-3 sm:p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center shrink-0">
                <GitBranch className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#F59E0B] transition-colors truncate">
                  Mapa Mental
                </div>
                <div className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] truncate">
                  Conexões de enredo e ideias
                </div>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
              {mindMapCount}
            </span>
          </div>
        </button>
      ),
    },
    {
      id: 'worldbuilding',
      label: 'WorldBuilding',
      node: (
        <button
          type="button"
          onClick={() => jump('worldbuilding')}
          aria-label="Abrir WorldBuilding"
          className="odira-surface-card group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#F59E0B]/60 overflow-hidden text-left transition-all cursor-pointer flex flex-col"
        >
          <div className="hidden sm:flex h-32 w-full bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-3 items-center justify-center gap-3 overflow-hidden">
            {characters.length > 0 ? (
              characters.slice(0, 3).map((ch) => {
                const av = avatars.find((a) => a.id === ch.avatarId) || null;
                const imgSrc = ch.coverImage || av?.previewDataUrl;
                return (
                  <div key={ch.id} className="flex flex-col items-center gap-1 w-14 shrink-0">
                    <div className="w-12 h-12 rounded-2xl border border-[#F59E0B]/35 bg-[var(--cg-surface)] overflow-hidden flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                      {imgSrc ? (
                        <img src={imgSrc} alt={ch.title} className="w-full h-full object-cover object-top" />
                      ) : (
                        <span className="text-sm font-bold text-[#F59E0B]">
                          {(ch.title || 'P').slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-[var(--cg-ink-muted)] truncate w-full text-center">
                      {ch.title}
                    </span>
                  </div>
                );
              })
            ) : (
              <svg viewBox="0 0 220 96" className="w-full h-full text-[#F59E0B]" fill="none" aria-hidden="true">
                <path d="M14 70 Q58 26 106 54 T206 32" stroke="currentColor" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.55" />
                <circle cx="48" cy="46" r="14" fill="currentColor" opacity="0.14" stroke="currentColor" strokeWidth="1.3" />
                <circle cx="48" cy="46" r="3" fill="currentColor" />
                <circle cx="114" cy="56" r="20" fill="currentColor" opacity="0.1" stroke="currentColor" strokeWidth="1.3" />
                <path d="M114 40 L118 56 L114 72 L110 56 Z" fill="currentColor" opacity="0.7" />
                <circle cx="176" cy="36" r="11" fill="currentColor" opacity="0.18" stroke="currentColor" strokeWidth="1.3" />
                <circle cx="176" cy="36" r="2.5" fill="currentColor" />
              </svg>
            )}
          </div>
          <div className="p-3 sm:p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#F59E0B] transition-colors truncate">
                  WorldBuilding
                </div>
                <div className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] truncate">
                  Bíblia, personagens, mapas, línguas e eras
                </div>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
              {worldTotal}
            </span>
          </div>
        </button>
      ),
    },
  ];

  const orderedToolItems = customization
    ? customization.orderItems('literary_home_cards', rawToolItems, (c) => c.id)
    : rawToolItems;
  const orderedIds = orderedToolItems.map((c) => c.id);

  return (
    <div className="h-full w-full overflow-y-auto bg-transparent px-4 py-4 sm:px-5 sm:py-6 md:px-8 md:py-8">
      <div className="max-w-6xl mx-auto space-y-5 sm:space-y-7 odira-view-enter">
        {/* Header editorial limpa e transparente */}
        <header className="odira-plain-header flex flex-wrap items-end justify-between gap-3 sm:gap-4 bg-transparent">
          <div className="space-y-0.5 sm:space-y-1">
            <h1 className="font-editorial text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[var(--cg-ink)]">
              Estúdio <span className="text-[#F59E0B]">Literário</span>
            </h1>
            <p className="text-[11px] sm:text-sm text-[var(--cg-ink-muted)] font-mono tabular-nums">
              {universe.name} · {libraryData.books.length} livros · {docs.length} docs
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="hidden sm:block">
              <ModuleFormatConverterButton
                domain="document"
                accentHex="#F59E0B"
                existingDocs={docConverterSources}
              />
            </div>
            <button
              type="button"
              onClick={onCreateDocument}
              aria-label="Criar novo documento"
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-semibold bg-[#F59E0B] text-zinc-950 hover:brightness-105 active:scale-[0.98] transition cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2.2} />
              <span>Novo documento</span>
            </button>
          </div>
        </header>

        {/* Grade visual das ferramentas literárias */}
        <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
          {orderedToolItems.map((item) => (
            <div key={item.id} className="h-full">
              {item.node}
            </div>
          ))}
        </section>

        {/* Continuar lendo & escrevendo */}
        {(recentBooks.length > 0 || recentDocs.length > 0) && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {recentBooks.length > 0 && (
              <div className="rounded-2xl odira-surface-card border border-[var(--cg-border)] bg-[var(--cg-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    Leituras recentes
                  </h2>
                  <button
                    type="button"
                    onClick={() => jump('biblioteca')}
                    className="text-xs text-[#F59E0B] hover:underline cursor-pointer"
                  >
                    Ver estante
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {recentBooks.slice(0, 2).map((b) => {
                    const pct = computeBookProgress(b);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onOpenBook(b.id)}
                        className="flex items-center gap-2.5 p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[#F59E0B]/60 text-left transition cursor-pointer"
                      >
                        <div
                          className="w-10 h-14 rounded-md overflow-hidden shrink-0 border border-[var(--cg-border)]"
                          style={{ backgroundColor: b.coverColor || '#F59E0B' }}
                        >
                          {b.coverDataUrl ? (
                            <img src={b.coverDataUrl} alt={b.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/85">
                              <BookOpen className="w-4 h-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                            {b.title}
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--cg-border)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#F59E0B]"
                              style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                            />
                          </div>
                          <div className="text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
                            {pct}% lido
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {recentDocs.length > 0 && (
              <div className="rounded-2xl odira-surface-card border border-[var(--cg-border)] bg-[var(--cg-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                    Escritos recentes
                  </h2>
                  <button
                    type="button"
                    onClick={() => jump('documentos')}
                    className="text-xs text-[#F59E0B] hover:underline cursor-pointer"
                  >
                    Todos
                  </button>
                </div>
                <div className="space-y-1.5">
                  {recentDocs.slice(0, 3).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onOpenNote(d.id)}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] hover:border-[#F59E0B]/60 text-left transition cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-[#F59E0B] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[var(--cg-ink)] truncate">
                          {d.title}
                        </div>
                        {d.summary && (
                          <div className="text-[11px] text-[var(--cg-ink-muted)] truncate">
                            {d.summary}
                          </div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
