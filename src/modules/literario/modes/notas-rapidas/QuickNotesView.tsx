import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  FilePlus2,
  Pin,
  Plus,
  StickyNote,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { ArtModuleId, QuickNoteItem } from '../../../../core/types/vault';
import { AccessibleTooltip, IconButton, SearchInput } from '../../../../components/ui';
import { WbEmptyState } from '../worldbuilding/WorldBuildingPrimitives';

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
    <div className="wb-studio h-full flex flex-col min-h-0 overflow-hidden bg-transparent">
      {/* Standardized compact filter toolbar matching Mapa Mental */}
      <div className="shrink-0 h-11 px-3 sm:px-5 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)]/85 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-1 max-w-sm">
          <SearchInput
            uiSize="sm"
            value={query}
            onValueChange={setQuery}
            placeholder="Filtrar notas..."
            containerClassName="flex-1 min-w-0"
          />
          <IconButton
            label={onlyPinned ? 'Mostrar todas as notas' : 'Filtrar apenas fixadas'}
            size="sm"
            variant="secondary"
            active={onlyPinned}
            aria-pressed={onlyPinned}
            onClick={() => setOnlyPinned((v) => !v)}
          >
            <Pin className="w-[15px] h-[15px]" strokeWidth={1.75} />
          </IconButton>
        </div>

        <IconButton
          label="Criar nova nota rápida"
          size="sm"
          variant="primary"
          onClick={handleQuickAdd}
        >
          <Plus className="w-[15px] h-[15px]" strokeWidth={1.75} />
        </IconButton>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-5 pb-20 md:pb-6 odira-scroll">
        <div className="max-w-5xl mx-auto space-y-5">
          {/* Quick Capture Composer */}
          <div
            className="wb-surface-card rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3 shadow-[var(--surface-top-highlight)]"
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
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none resize-none leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--wb-border-hairline)]">
              <div className="flex items-center gap-1.5">
                {NOTE_COLORS.map((c) => (
                  <AccessibleTooltip key={c.id} content={`Cor ${c.label}`} side="top">
                    <button
                      type="button"
                      onClick={() => setDraftColor(c.id)}
                      aria-label={`Cor ${c.label}`}
                      className={`w-4 h-4 rounded-full border-2 transition-transform cursor-pointer ${
                        draftColor === c.id
                          ? 'border-[var(--text-primary)] scale-110'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.id }}
                    />
                  </AccessibleTooltip>
                ))}
              </div>
              <IconButton
                label="Adicionar nota rápida (Ctrl+Enter)"
                size="sm"
                variant="primary"
                disabled={!draft.trim()}
                onClick={handleCreate}
              >
                <Plus className="w-[15px] h-[15px]" strokeWidth={1.75} />
              </IconButton>
            </div>
          </div>

          {/* Notes Grid */}
          {filteredNotes.length === 0 ? (
            <WbEmptyState
              icon={<StickyNote className="w-7 h-7" />}
              title={query || onlyPinned ? 'Nenhuma nota encontrada' : 'Sem notas rápidas'}
              action={
                <IconButton
                  label="Criar nota rápida"
                  size="md"
                  variant="primary"
                  onClick={handleQuickAdd}
                >
                  <Plus className="w-4 h-4" />
                </IconButton>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredNotes.map((note) => {
                const accent = note.color || 'var(--accent-primary)';
                const isCopied = copiedId === note.id;
                return (
                  <article
                    key={note.id}
                    className="wb-surface-card group rounded-2xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] flex flex-col overflow-hidden transition-colors hover:border-[var(--wb-accent-ring)] shadow-[var(--surface-top-highlight)]"
                    style={{ borderTopWidth: 3, borderTopColor: accent }}
                  >
                    <div className="px-3 py-1.5 border-b border-[var(--wb-border-hairline)] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {NOTE_COLORS.map((c) => (
                          <AccessibleTooltip key={c.id} content={`Cor ${c.label}`} side="top">
                            <button
                              type="button"
                              onClick={() => onUpdateNote(note.id, { color: c.id })}
                              aria-label={`Mudar cor para ${c.label}`}
                              className={`w-3.5 h-3.5 rounded-full transition-transform cursor-pointer ${
                                accent === c.id
                                  ? 'ring-1 ring-[var(--text-primary)] scale-110'
                                  : 'opacity-40 hover:opacity-90'
                              }`}
                              style={{ backgroundColor: c.id }}
                            />
                          </AccessibleTooltip>
                        ))}
                      </div>
                      <div className="flex items-center gap-0.5">
                        <IconButton
                          label="Copiar texto da nota"
                          size="xs"
                          variant="ghost"
                          onClick={() => void handleCopy(note)}
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={2} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                          )}
                        </IconButton>

                        {onPromoteToDocument && (
                          <IconButton
                            label="Promover para Manuscrito"
                            size="xs"
                            variant="ghost"
                            disabled={!note.text.trim()}
                            onClick={() => onPromoteToDocument(note)}
                          >
                            <FilePlus2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </IconButton>
                        )}

                        {onPromoteToBible && (
                          <IconButton
                            label="Promover para Bíblia do Mundo"
                            size="xs"
                            variant="ghost"
                            disabled={!note.text.trim()}
                            onClick={() => onPromoteToBible(note)}
                          >
                            <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </IconButton>
                        )}

                        {onPromoteToCharacter && (
                          <IconButton
                            label="Promover para Personagem"
                            size="xs"
                            variant="ghost"
                            disabled={!note.text.trim()}
                            onClick={() => onPromoteToCharacter(note)}
                          >
                            <UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </IconButton>
                        )}

                        <IconButton
                          label={note.pinned ? 'Desafixar nota' : 'Fixar nota'}
                          size="xs"
                          variant="ghost"
                          active={Boolean(note.pinned)}
                          aria-pressed={Boolean(note.pinned)}
                          onClick={() => onUpdateNote(note.id, { pinned: !note.pinned })}
                        >
                          <Pin className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </IconButton>

                        {confirmDeleteId === note.id ? (
                          <IconButton
                            label="Confirmar exclusão"
                            size="xs"
                            variant="danger"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteNote(note.id);
                            }}
                          >
                            <Check className="w-3.5 h-3.5" strokeWidth={2} />
                          </IconButton>
                        ) : (
                          <IconButton
                            label="Excluir nota rápida"
                            size="xs"
                            variant="ghost"
                            onClick={() => setConfirmDeleteId(note.id)}
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-400" strokeWidth={1.75} />
                          </IconButton>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={5}
                      value={note.text}
                      onChange={(e) => onUpdateNote(note.id, { text: e.target.value })}
                      placeholder="Escreva sua nota..."
                      aria-label="Conteúdo da nota rápida"
                      className="w-full flex-1 p-3.5 bg-transparent text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none resize-y leading-relaxed"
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
