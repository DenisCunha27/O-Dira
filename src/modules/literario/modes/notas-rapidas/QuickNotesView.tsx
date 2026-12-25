import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Copy, FilePlus2, Pin, Plus, Search, StickyNote, Trash2, UserPlus, X } from 'lucide-react';
import type { ArtModuleId, QuickNoteItem } from '../../../../core/types/vault';
import { AccessibleTooltip } from '../../../../shared/ui';

interface QuickNotesViewProps {
  notes: QuickNoteItem[];
  onAddNote: (text: string, options?: { moduleTag?: ArtModuleId; color?: string }) => void;
  onUpdateNote: (
    id: string,
    patch: Partial<Pick<QuickNoteItem, 'text' | 'moduleTag' | 'color' | 'pinned'>>
  ) => void;
  onDeleteNote: (id: string) => void;
  onPromoteToDocument?: (note: QuickNoteItem) => void;
  onPromoteToBible?: (note: QuickNoteItem) => void;
  onPromoteToCharacter?: (note: QuickNoteItem) => void;
  onNotify?: (msg: string) => void;
}

const NOTE_COLORS = [
  { id: '#F59E0B', label: 'Âmbar' },
  { id: '#38BDF8', label: 'Céu' },
  { id: '#A855F7', label: 'Roxo' },
  { id: '#34D399', label: 'Esmeralda' },
  { id: '#EC4899', label: 'Rosa' },
  { id: '#94A3B8', label: 'Ardósia' },
];

export function QuickNotesView({
  notes,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onPromoteToDocument,
  onPromoteToBible,
  onPromoteToCharacter,
  onNotify,
}: QuickNotesViewProps) {
  const [query, setQuery] = useState('');
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftColor, setDraftColor] = useState(NOTE_COLORS[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => clearTimeout(t);
  }, [confirmDeleteId]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .filter((n) => (onlyPinned ? Boolean(n.pinned) : true))
      .filter((n) => (!q ? true : (n.text || '').toLowerCase().includes(q)))
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });
  }, [notes, query, onlyPinned]);

  const handleCreate = () => {
    const text = draft.trim();
    if (!text) return;
    onAddNote(text, { moduleTag: 'literario', color: draftColor });
    setDraft('');
  };

  const handleQuickAdd = () => {
    const text = draft.trim() || 'Nova nota rápida';
    onAddNote(text, { moduleTag: 'literario', color: draftColor });
    if (draft.trim()) setDraft('');
  };

  const handleCopy = async (note: QuickNoteItem) => {
    if (!note.text.trim()) return;
    try {
      await navigator.clipboard.writeText(note.text);
      setCopiedId(note.id);
      onNotify?.('Nota copiada para a área de transferência.');
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === note.id ? null : cur));
      }, 1500);
    } catch {
      onNotify?.('Não foi possível copiar o texto.');
    }
  };

  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden bg-transparent">
      {/* Compact Single-Line Header (48px) */}
      <div className="h-12 px-3 sm:px-5 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <StickyNote className="w-4 h-4 text-[#F59E0B] shrink-0" strokeWidth={1.75} />
          <h1 className="text-sm font-semibold text-[var(--cg-ink)] truncate">Notas Rápidas</h1>
          <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)]">
            {notes.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-1 max-w-md justify-end">
          <AccessibleTooltip
            content={onlyPinned ? 'Mostrando apenas fixadas' : 'Filtrar apenas notas fixadas'}
            side="bottom"
          >
            <button
              type="button"
              onClick={() => setOnlyPinned((v) => !v)}
              aria-label="Filtrar notas fixadas"
              aria-pressed={onlyPinned}
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                onlyPinned
                  ? 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#F59E0B]'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Pin className="w-[15px] h-[15px]" strokeWidth={1.75} />
            </button>
          </AccessibleTooltip>

          <div className="relative flex-1 max-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar..."
              aria-label="Filtrar notas rápidas"
              className="w-full h-8 pl-8 pr-7 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[#F59E0B]"
            />
            {query && (
              <AccessibleTooltip content="Limpar filtro" side="bottom">
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </AccessibleTooltip>
            )}
          </div>

          <AccessibleTooltip content="Criar nota rápida em branco" side="bottom">
            <button
              type="button"
              onClick={handleQuickAdd}
              aria-label="Criar nova nota rápida"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-[#F59E0B] text-zinc-950 hover:brightness-105 transition-[transform,opacity] active:scale-[0.96] cursor-pointer shrink-0"
            >
              <Plus className="w-[15px] h-[15px]" strokeWidth={2} />
            </button>
          </AccessibleTooltip>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-5 pb-20 md:pb-6 odira-scroll">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Quick Capture Composer */}
          <div
            className="rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] p-4 space-y-3 shadow-sm"
            style={{ borderTopWidth: 3, borderTopColor: draftColor }}
          >
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && draft.trim()) {
                  e.preventDefault();
                  handleCreate();
                }
              }}
              placeholder="Ideia, trecho ou diálogo... (Ctrl+Enter)"
              aria-label="Nova nota rápida"
              className="w-full bg-transparent text-sm text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)] focus:outline-none resize-none leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--cg-border)]/70">
              <div className="flex items-center gap-1.5">
                {NOTE_COLORS.map((c) => (
                  <AccessibleTooltip key={c.id} content={`Cor ${c.label}`} side="top">
                    <button
                      type="button"
                      onClick={() => setDraftColor(c.id)}
                      aria-label={`Cor ${c.label}`}
                      className={`w-4 h-4 rounded-full border-2 transition-transform cursor-pointer ${
                        draftColor === c.id
                          ? 'border-white scale-115'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.id }}
                    />
                  </AccessibleTooltip>
                ))}
              </div>
              <AccessibleTooltip content="Adicionar nota rápida (Ctrl+Enter)" side="top">
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={!draft.trim()}
                  aria-label="Adicionar nota rápida"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-[#F59E0B] text-zinc-950 hover:brightness-105 disabled:opacity-40 disabled:pointer-events-none transition-[transform,opacity] active:scale-[0.96] cursor-pointer"
                >
                  <Plus className="w-[15px] h-[15px]" strokeWidth={2} />
                </button>
              </AccessibleTooltip>
            </div>
          </div>

          {/* Notes Grid */}
          {filteredNotes.length === 0 ? (
            <div className="py-14 text-center space-y-3 border border-dashed border-[var(--cg-border)] rounded-2xl bg-[var(--cg-surface)]/40">
              <StickyNote className="w-7 h-7 text-[#F59E0B]/70 mx-auto" strokeWidth={1.75} />
              <p className="text-sm font-medium text-[var(--cg-ink)]">
                {query || onlyPinned ? 'Nenhuma nota encontrada' : 'Sem notas rápidas'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredNotes.map((note) => {
                const accent = note.color || '#F59E0B';
                const isCopied = copiedId === note.id;
                return (
                  <article
                    key={note.id}
                    className="group rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] flex flex-col overflow-hidden transition-colors hover:border-white/20 shadow-sm"
                    style={{ borderTopWidth: 3, borderTopColor: accent }}
                  >
                    <div className="px-3 py-1.5 border-b border-[var(--cg-border)]/60 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {NOTE_COLORS.map((c) => (
                          <AccessibleTooltip key={c.id} content={`Cor ${c.label}`} side="top">
                            <button
                              type="button"
                              onClick={() => onUpdateNote(note.id, { color: c.id })}
                              aria-label={`Mudar cor para ${c.label}`}
                              className={`w-3.5 h-3.5 rounded-full transition-transform cursor-pointer ${
                                accent === c.id
                                  ? 'ring-1 ring-white scale-110'
                                  : 'opacity-40 hover:opacity-90'
                              }`}
                              style={{ backgroundColor: c.id }}
                            />
                          </AccessibleTooltip>
                        ))}
                      </div>
                      <div className="flex items-center gap-0.5">
                        <AccessibleTooltip content="Copiar texto" side="top">
                          <button
                            type="button"
                            onClick={() => void handleCopy(note)}
                            aria-label="Copiar texto da nota"
                            className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] transition-colors cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="w-[14px] h-[14px] text-emerald-400" strokeWidth={2} />
                            ) : (
                              <Copy className="w-[14px] h-[14px]" strokeWidth={1.75} />
                            )}
                          </button>
                        </AccessibleTooltip>

                        {onPromoteToDocument && (
                          <AccessibleTooltip content="Promover para Manuscrito" side="top">
                            <button
                              type="button"
                              onClick={() => onPromoteToDocument(note)}
                              disabled={!note.text.trim()}
                              aria-label="Promover nota rápida para Manuscrito"
                              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-[#F59E0B] hover:bg-[#F59E0B]/12 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                            >
                              <FilePlus2 className="w-[14px] h-[14px]" strokeWidth={1.75} />
                            </button>
                          </AccessibleTooltip>
                        )}

                        {onPromoteToBible && (
                          <AccessibleTooltip content="Promover para Verbete da Bíblia" side="top">
                            <button
                              type="button"
                              onClick={() => onPromoteToBible(note)}
                              disabled={!note.text.trim()}
                              aria-label="Promover nota rápida para Bíblia do Mundo"
                              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-amber-400 hover:bg-amber-500/12 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                            >
                              <BookOpen className="w-[14px] h-[14px]" strokeWidth={1.75} />
                            </button>
                          </AccessibleTooltip>
                        )}

                        {onPromoteToCharacter && (
                          <AccessibleTooltip content="Promover para Ficha de Personagem" side="top">
                            <button
                              type="button"
                              onClick={() => onPromoteToCharacter(note)}
                              disabled={!note.text.trim()}
                              aria-label="Promover nota rápida para Personagem"
                              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-sky-400 hover:bg-sky-500/12 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                            >
                              <UserPlus className="w-[14px] h-[14px]" strokeWidth={1.75} />
                            </button>
                          </AccessibleTooltip>
                        )}

                        <AccessibleTooltip
                          content={note.pinned ? 'Desafixar nota' : 'Fixar no topo'}
                          side="top"
                        >
                          <button
                            type="button"
                            onClick={() => onUpdateNote(note.id, { pinned: !note.pinned })}
                            aria-label={note.pinned ? 'Desafixar nota' : 'Fixar nota'}
                            aria-pressed={Boolean(note.pinned)}
                            className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
                              note.pinned
                                ? 'text-[#F59E0B] bg-[#F59E0B]/15'
                                : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)]'
                            }`}
                          >
                            <Pin className="w-[14px] h-[14px]" strokeWidth={1.75} />
                          </button>
                        </AccessibleTooltip>

                        {confirmDeleteId === note.id ? (
                          <AccessibleTooltip content="Confirmar exclusão da nota rápida" side="top">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                onDeleteNote(note.id);
                              }}
                              aria-label="Confirmar exclusão da nota rápida"
                              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-rose-400 bg-rose-500/15 hover:bg-rose-500/25 transition-colors cursor-pointer"
                            >
                              <Check className="w-[14px] h-[14px]" strokeWidth={2} />
                            </button>
                          </AccessibleTooltip>
                        ) : (
                          <AccessibleTooltip content="Excluir nota rápida" side="top">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(note.id)}
                              aria-label="Excluir nota rápida"
                              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--cg-ink-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-[14px] h-[14px]" strokeWidth={1.75} />
                            </button>
                          </AccessibleTooltip>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={5}
                      value={note.text}
                      onChange={(e) => onUpdateNote(note.id, { text: e.target.value })}
                      placeholder="Escreva sua nota..."
                      aria-label="Conteúdo da nota rápida"
                      className="w-full flex-1 p-3.5 bg-transparent text-xs sm:text-sm text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)] focus:outline-none resize-y leading-relaxed"
                    />
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
