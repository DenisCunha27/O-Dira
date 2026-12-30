import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Mention from '@tiptap/extension-mention';
import Placeholder from '@tiptap/extension-placeholder';
import type { Range } from '@tiptap/core';
import {
  Bold,
  BookOpen,
  Clock,
  Code,
  EyeOff,
  FileDown,
  FileText,
  Focus,
  Heading1,
  Heading2,
  Heading3,
  History,
  Infinity as InfinityIcon,
  Italic,
  List,
  ListOrdered,
  Minus,
  Moon,
  PanelRight,
  Plus,
  Quote,
  Strikethrough,
  Sun,
} from 'lucide-react';
import type {
  ConlangDictionary,
  NoteBlock,
  UniverseCustomCategory,
  WorldEntity,
} from '../../../../../core/types/vault';
import { getCategoryMeta } from '../../../../../core/entities/entityRegistry';
import { saveChapterDraft } from '../../../../../core/store/draftDb';
import { blocksToEditorHtml, parseDomContainerToBlocks } from '../../../../../shared/utils/literaryLogic';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { IconButton } from '../../../../../components/ui';
import { MentionPopover } from '../../../../../components/domain';

interface MentionMenuState {
  query: string;
  range: Range;
  rect: { top: number; left: number; bottom: number };
  selectedIndex: number;
}

export type ManuscriptPageMode = 'pagina' | 'infinita';
export type ManuscriptPageBg = 'claro' | 'escuro' | 'invisivel';

const PAGE_MODE_KEY = 'odira_manuscript_page_mode_v1';
const PAGE_BG_KEY = 'odira_manuscript_page_bg_v1';

export interface TipTapManuscriptEditorProps {
  noteId: string;
  universeId: string;
  richHtml?: string;
  blocks: NoteBlock[];
  entities: WorldEntity[];
  conlangDictionaries?: ConlangDictionary[];
  customCategories?: UniverseCustomCategory[];
  focusMode: boolean;
  splitOpen: boolean;
  snapshotCount: number;
  onCommitContent: (richHtml: string, blocks: NoteBlock[]) => void;
  onQuickCaptureEntity: (name: string) => WorldEntity;
  onOpenEntity: (entityId: string) => void;
  onToggleFocus: () => void;
  onToggleSplit: () => void;
  onOpenSnapshots: () => void;
  onOpenExport: () => void;
  insertMentionRef?: React.MutableRefObject<((entity: WorldEntity) => void) | null>;
}

function countWordsFromText(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export function TipTapManuscriptEditor({
  noteId,
  universeId,
  richHtml,
  blocks,
  entities,
  conlangDictionaries = [],
  customCategories,
  focusMode,
  splitOpen,
  snapshotCount,
  onCommitContent,
  onQuickCaptureEntity,
  onOpenEntity,
  onToggleFocus,
  onToggleSplit,
  onOpenSnapshots,
  onOpenExport,
  insertMentionRef,
}: TipTapManuscriptEditorProps) {
  const entitiesRef = useRef<WorldEntity[]>(entities);
  entitiesRef.current = entities;
  const entitiesById = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);

  const [mentionMenu, setMentionMenu] = useState<MentionMenuState | null>(null);
  const [bubbleRect, setBubbleRect] = useState<{ top: number; left: number } | null>(null);
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [hoverRect, setHoverRect] = useState<{
    top: number;
    left: number;
    bottom: number;
    right: number;
  } | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [wordCount, setWordCount] = useState(0);
  const [activeConlangFont, setActiveConlangFont] = useState<string>('');
  const [pageMode, setPageMode] = useState<ManuscriptPageMode>(() => {
    try {
      const saved = localStorage.getItem(PAGE_MODE_KEY);
      if (saved === 'pagina' || saved === 'infinita') return saved;
    } catch {
      // ignore
    }
    return 'pagina';
  });
  const [pageBg, setPageBg] = useState<ManuscriptPageBg>(() => {
    try {
      const saved = localStorage.getItem(PAGE_BG_KEY);
      if (saved === 'claro' || saved === 'escuro' || saved === 'invisivel') return saved;
    } catch {
      // ignore
    }
    return 'escuro';
  });

  const handleSetPageMode = (next: ManuscriptPageMode) => {
    setPageMode(next);
    try {
      localStorage.setItem(PAGE_MODE_KEY, next);
    } catch {
      // ignore
    }
  };

  const handleSetPageBg = (next: ManuscriptPageBg) => {
    setPageBg(next);
    try {
      localStorage.setItem(PAGE_BG_KEY, next);
    } catch {
      // ignore
    }
  };

  const availableConlangFonts = useMemo(
    () =>
      conlangDictionaries
        .filter(
          (d) =>
            d.alphabetFont &&
            Object.values(d.alphabetFont.glyphs || {}).some((g) => g.strokes.length > 0)
        )
        .map((d) => ({
          id: d.id,
          fontFamily: d.alphabetFont!.fontFamily,
          label: d.alphabetFont!.displayName || d.name,
        })),
    [conlangDictionaries]
  );

  const commitTimerRef = useRef<number | null>(null);
  const lastNoteIdRef = useRef<string>(noteId);
  const pageSurfaceRef = useRef<HTMLDivElement | null>(null);
  const [a4PageCount, setA4PageCount] = useState(1);
  const mentionMenuRef = useRef<MentionMenuState | null>(null);
  mentionMenuRef.current = mentionMenu;
  const quickCaptureRef = useRef(onQuickCaptureEntity);
  quickCaptureRef.current = onQuickCaptureEntity;

  const initialHtml = useMemo(
    () => (richHtml && richHtml.trim() ? richHtml : blocksToEditorHtml(blocks)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [noteId]
  );

  const filteredSuggestions = useMemo(() => {
    if (!mentionMenu) return [];
    const q = mentionMenu.query.trim().toLowerCase();
    const list = entities.filter((e) => {
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.aliases.some((a) => a.toLowerCase().includes(q)) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    return list.slice(0, 7);
  }, [entities, mentionMenu]);

  const canQuickCapture = useMemo(() => {
    if (!mentionMenu) return false;
    const q = mentionMenu.query.trim();
    if (q.length < 2) return false;
    return !entities.some(
      (e) =>
        e.name.toLowerCase() === q.toLowerCase() ||
        e.aliases.some((a) => a.toLowerCase() === q.toLowerCase())
    );
  }, [entities, mentionMenu]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: 'Escreva seu capítulo aqui… Digite @ para mencionar ou criar uma ficha em 1 clique.',
      }),
      Mention.configure({
        HTMLAttributes: {
          class: 'odira-mention-chip',
        },
        renderLabel({ node }) {
          const id = String(node.attrs.id || '');
          const live = entitiesRef.current.find((e) => e.id === id);
          return `@${live ? live.name : String(node.attrs.label || id)}`;
        },
        suggestion: {
          char: '@',
          allowSpaces: true,
          render: () => ({
            onStart: (props) => {
              const rect = props.clientRect?.();
              if (!rect) return;
              setMentionMenu({
                query: props.query,
                range: props.range,
                rect: { top: rect.top, left: rect.left, bottom: rect.bottom },
                selectedIndex: 0,
              });
            },
            onUpdate: (props) => {
              const rect = props.clientRect?.();
              if (!rect) return;
              setMentionMenu((prev) => ({
                query: props.query,
                range: props.range,
                rect: { top: rect.top, left: rect.left, bottom: rect.bottom },
                selectedIndex: prev ? Math.min(prev.selectedIndex, 7) : 0,
              }));
            },
            onKeyDown: (props) => {
              const menu = mentionMenuRef.current;
              if (!menu) return false;
              if (props.event.key === 'Escape') {
                setMentionMenu(null);
                return true;
              }
              if (props.event.key === 'ArrowDown') {
                setMentionMenu((prev) =>
                  prev ? { ...prev, selectedIndex: prev.selectedIndex + 1 } : null
                );
                return true;
              }
              if (props.event.key === 'ArrowUp') {
                setMentionMenu((prev) =>
                  prev ? { ...prev, selectedIndex: Math.max(0, prev.selectedIndex - 1) } : null
                );
                return true;
              }
              return false;
            },
            onExit: () => {
              setMentionMenu(null);
            },
          }),
        },
      }),
    ],
    content: initialHtml,
    onCreate: ({ editor: ed }) => {
      setWordCount(countWordsFromText(ed.getText()));
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const { empty, from, to } = ed.state.selection;
      if (empty || from === to) {
        setBubbleRect(null);
        return;
      }
      try {
        const start = ed.view.coordsAtPos(from);
        const end = ed.view.coordsAtPos(to);
        setBubbleRect({
          top: Math.max(12, Math.min(start.top, end.top) - 44),
          left: Math.max(16, (start.left + end.left) / 2),
        });
      } catch {
        setBubbleRect(null);
      }
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      setWordCount(countWordsFromText(ed.getText()));
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
      }
      const capturedNoteId = noteId;
      commitTimerRef.current = window.setTimeout(() => {
        // 1. Resilient async IndexedDB chapter draft save
        const nowIso = new Date().toISOString();
        void saveChapterDraft({
          noteId: capturedNoteId,
          universeId,
          title: '',
          richHtml: html,
          updatedAt: nowIso,
        }).then((ok) => {
          if (ok) setDraftSavedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        });

        // 2. Sync to NoteBlock[] for full backwards compatibility
        const temp = document.createElement('div');
        temp.innerHTML = html;
        const parsedBlocks = parseDomContainerToBlocks(temp, () => generateId('b'), blocks);
        onCommitContent(html, parsedBlocks);
      }, 220);
    },
  });

  // Switch document content when noteId changes
  useEffect(() => {
    if (!editor || lastNoteIdRef.current === noteId) return;
    lastNoteIdRef.current = noteId;
    const nextHtml = richHtml && richHtml.trim() ? richHtml : blocksToEditorHtml(blocks);
    editor.commands.setContent(nextHtml, { emitUpdate: false });
    setWordCount(countWordsFromText(editor.getText()));
    setBubbleRect(null);
    setMentionMenu(null);
  }, [editor, noteId, richHtml, blocks]);

  // Reflect live entity name updates inside rendered mention chips automatically
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const chips = dom.querySelectorAll<HTMLElement>('span[data-type="mention"][data-id]');
    chips.forEach((chip) => {
      const id = chip.getAttribute('data-id');
      if (!id) return;
      const live = entitiesById.get(id);
      if (live) {
        const expected = `@${live.name}`;
        if (chip.textContent !== expected) {
          chip.textContent = expected;
        }
      }
    });
  }, [editor, entitiesById]);

  // Track finite A4 page count when in 'pagina' mode (1123px per A4 sheet)
  useEffect(() => {
    const el = pageSurfaceRef.current;
    if (!el || pageMode !== 'pagina' || typeof ResizeObserver === 'undefined') {
      setA4PageCount(1);
      return;
    }
    const updatePages = () => {
      const h = el.scrollHeight || 1123;
      setA4PageCount(Math.max(1, Math.ceil(h / 1123)));
    };
    updatePages();
    const ro = new ResizeObserver(updatePages);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageMode, noteId, wordCount]);

  // Expose mention insertion for SplitLorePanel
  useEffect(() => {
    if (!insertMentionRef) return;
    insertMentionRef.current = (entity: WorldEntity) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .insertContent([
          { type: 'mention', attrs: { id: entity.id, label: entity.name } },
          { type: 'text', text: ' ' },
        ])
        .run();
    };
    return () => {
      insertMentionRef.current = null;
    };
  }, [editor, insertMentionRef]);

  const selectMentionEntity = useCallback(
    (entity: WorldEntity) => {
      if (!editor || !mentionMenu) return;
      editor
        .chain()
        .focus()
        .insertContentAt(mentionMenu.range, [
          { type: 'mention', attrs: { id: entity.id, label: entity.name } },
          { type: 'text', text: ' ' },
        ])
        .run();
      setMentionMenu(null);
    },
    [editor, mentionMenu]
  );

  const handleQuickCaptureFromMenu = useCallback(() => {
    if (!mentionMenu) return;
    const created = quickCaptureRef.current(mentionMenu.query.trim());
    selectMentionEntity(created);
  }, [mentionMenu, selectMentionEntity]);

  const handleEditorPointerEvent = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
      'span[data-type="mention"][data-id]'
    );
    if (!target) return;
    const id = target.getAttribute('data-id');
    if (!id || !entitiesById.has(id)) return;
    const rect = target.getBoundingClientRect();
    setHoveredEntityId(id);
    setHoverRect({
      top: rect.top,
      left: rect.left,
      bottom: rect.bottom,
      right: rect.right,
    });
  };

  const readingMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const hoveredEntity = hoveredEntityId ? entitiesById.get(hoveredEntityId) || null : null;

  const pageSurfaceClass =
    pageBg === 'claro'
      ? 'odira-page-claro'
      : pageBg === 'invisivel'
        ? 'odira-page-invisivel'
        : 'odira-page-escuro';

  const pageDimensionClass =
    pageMode === 'pagina'
      ? 'odira-page-a4 rounded-xl border px-5 py-8 sm:px-14 sm:py-14'
      : `odira-page-infinita ${focusMode ? 'max-w-2xl' : 'max-w-3xl'} rounded-xl border px-4 py-6 sm:px-10 sm:py-8`;

  return (
    <div className="h-full flex flex-col min-h-0 bg-transparent relative">
      {/* Compact editorial toolbar */}
      <div className="shrink-0 min-h-[44px] px-3 py-1 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {editor && (
            <>
              <IconButton
                label="Negrito"
                size="xs"
                active={editor.isActive('bold')}
                onClick={() => editor.chain().focus().toggleBold().run()}
              >
                <Bold className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                label="Itálico"
                size="xs"
                active={editor.isActive('italic')}
                onClick={() => editor.chain().focus().toggleItalic().run()}
              >
                <Italic className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                label="Tachado"
                size="xs"
                active={editor.isActive('strike')}
                onClick={() => editor.chain().focus().toggleStrike().run()}
              >
                <Strikethrough className="w-3.5 h-3.5" />
              </IconButton>
              <span className="w-px h-4 bg-[var(--border-subtle)] mx-1" />
              <IconButton
                label="Título 1"
                size="xs"
                active={editor.isActive('heading', { level: 1 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              >
                <Heading1 className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                label="Título 2"
                size="xs"
                active={editor.isActive('heading', { level: 2 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              >
                <Heading2 className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                label="Título 3"
                size="xs"
                active={editor.isActive('heading', { level: 3 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              >
                <Heading3 className="w-3.5 h-3.5" />
              </IconButton>
              <span className="w-px h-4 bg-[var(--border-subtle)] mx-1" />
              <IconButton
                label="Lista"
                size="xs"
                active={editor.isActive('bulletList')}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
              >
                <List className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                label="Lista numerada"
                size="xs"
                active={editor.isActive('orderedList')}
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
              >
                <ListOrdered className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                label="Citação"
                size="xs"
                active={editor.isActive('blockquote')}
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
              >
                <Quote className="w-3.5 h-3.5" />
              </IconButton>
              <IconButton
                label="Divisor de cena"
                size="xs"
                onClick={() => editor.chain().focus().setHorizontalRule().run()}
              >
                <Minus className="w-3.5 h-3.5" />
              </IconButton>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {availableConlangFonts.length > 0 && (
            <select
              aria-label="Fonte do manuscrito (Conlang)"
              value={activeConlangFont}
              onChange={(e) => setActiveConlangFont(e.target.value)}
              className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[11px] font-medium text-[var(--text-primary)] max-w-[140px] truncate"
            >
              <option value="">Fonte Padrão</option>
              {availableConlangFonts.map((f) => (
                <option key={f.id} value={f.fontFamily}>
                  {f.label}
                </option>
              ))}
            </select>
          )}
          <div
            role="group"
            aria-label="Modo de página"
            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]/70 p-0.5"
          >
            <IconButton
              label="Modo Página (A4)"
              size="xs"
              active={pageMode === 'pagina'}
              onClick={() => handleSetPageMode('pagina')}
            >
              <FileText className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton
              label="Modo Página Infinita"
              size="xs"
              active={pageMode === 'infinita'}
              onClick={() => handleSetPageMode('infinita')}
            >
              <InfinityIcon className="w-3.5 h-3.5" />
            </IconButton>
          </div>
          <div
            role="group"
            aria-label="Fundo da página"
            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]/70 p-0.5"
          >
            <IconButton
              label="Fundo Claro (Papel)"
              size="xs"
              active={pageBg === 'claro'}
              onClick={() => handleSetPageBg('claro')}
            >
              <Sun className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton
              label="Fundo Escuro"
              size="xs"
              active={pageBg === 'escuro'}
              onClick={() => handleSetPageBg('escuro')}
            >
              <Moon className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton
              label="Fundo Invisível"
              size="xs"
              active={pageBg === 'invisivel'}
              onClick={() => handleSetPageBg('invisivel')}
            >
              <EyeOff className="w-3.5 h-3.5" />
            </IconButton>
          </div>
          <IconButton
            label={`Snapshots (${snapshotCount})`}
            size="xs"
            variant="ghost"
            onClick={onOpenSnapshots}
          >
            <History className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            label="Exportação Editorial BR & Google Docs"
            size="xs"
            variant="ghost"
            onClick={onOpenExport}
          >
            <FileDown className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            label={splitOpen ? 'Fechar Split View de Fichas' : 'Abrir Split View de Fichas'}
            size="xs"
            active={splitOpen}
            onClick={onToggleSplit}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            label={focusMode ? 'Sair do Modo Foco' : 'Modo Foco'}
            size="xs"
            active={focusMode}
            onClick={onToggleFocus}
          >
            <Focus className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      </div>

      {/* Main distraction-free writing canvas (A4 Page or Infinite scroll) */}
      <div
        className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-8 py-6 odira-scroll"
        onMouseOver={handleEditorPointerEvent}
        onClick={handleEditorPointerEvent}
      >
        <div
          ref={pageSurfaceRef}
          className={`mx-auto transition-colors duration-150 ${pageDimensionClass} ${pageSurfaceClass}`}
        >
          {pageMode === 'pagina' && a4PageCount > 1 &&
            Array.from({ length: a4PageCount - 1 }, (_, idx) => (
              <div
                key={idx}
                aria-hidden="true"
                className="odira-a4-break-guide"
                style={{ top: `${(idx + 1) * 1123}px` }}
              >
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono uppercase tracking-widest text-[var(--text-secondary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  Página {idx + 2} · A4
                </span>
              </div>
            ))}
          <div
            className="odira-tiptap-editor"
            style={{
              fontFamily: activeConlangFont
                ? `"${activeConlangFont}", sans-serif`
                : undefined,
            }}
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* Status bar: words, reading time, page mode, IndexedDB autosave */}
      <div className="shrink-0 h-9 px-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span className="inline-flex items-center gap-1">
            <BookOpen className="w-3 h-3" />
            {wordCount.toLocaleString('pt-BR')} palavras
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3" />~{readingMinutes} min
          </span>
          {draftSavedAt && (
            <span className="hidden sm:inline text-emerald-400/90">
              IndexedDB · {draftSavedAt}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider opacity-80">
          <span>
            {pageMode === 'pagina'
              ? `Página A4 (${a4PageCount} ${a4PageCount === 1 ? 'pág.' : 'págs.'})`
              : 'Infinita'}
          </span>
          <span>·</span>
          <span>{pageBg}</span>
        </div>
      </div>

      {/* Floating Bubble Menu on text selection */}
      {editor && bubbleRect && !mentionMenu && (
        <div
          style={{
            top: bubbleRect.top,
            left: bubbleRect.left,
            transform: 'translateX(-50%)',
          }}
          onMouseDown={(e) => e.preventDefault()}
          className="fixed z-[95] flex items-center gap-0.5 px-1.5 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-[var(--shadow-elevated)]"
        >
          <IconButton
            label="Negrito"
            size="xs"
            active={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            label="Itálico"
            size="xs"
            active={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            label="Tachado"
            size="xs"
            active={editor.isActive('strike')}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            label="Código"
            size="xs"
            active={editor.isActive('code')}
            onClick={() => editor.chain().focus().toggleCode().run()}
          >
            <Code className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            label="Citação"
            size="xs"
            active={editor.isActive('blockquote')}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      )}

      {/* @Mention + 1-Click Quick-Capture Suggestion Popover */}
      {mentionMenu && (
        <div
          style={{
            top: Math.min(mentionMenu.rect.bottom + 6, (typeof window !== 'undefined' ? window.innerHeight : 720) - 240),
            left: Math.min(mentionMenu.rect.left, (typeof window !== 'undefined' ? window.innerWidth : 1024) - 270),
          }}
          className="fixed z-[105] w-64 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-[var(--shadow-elevated)] p-1.5 space-y-0.5"
        >
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Mencionar @Entidade
          </div>
          {filteredSuggestions.map((ent, idx) => {
            const cat = getCategoryMeta(ent.type, customCategories);
            const active = idx === mentionMenu.selectedIndex % Math.max(1, filteredSuggestions.length);
            return (
              <button
                key={ent.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectMentionEntity(ent);
                }}
                className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left text-xs cursor-pointer ${
                  active
                    ? 'bg-[var(--cg-accent-soft)] text-[var(--text-primary)]'
                    : 'hover:bg-[var(--hover-tint)] text-[var(--text-primary)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{ent.name}</div>
                  {ent.aliases.length > 0 && (
                    <div className="text-[10px] text-[var(--text-secondary)] truncate">
                      {ent.aliases.join(', ')}
                    </div>
                  )}
                </div>
                <span
                  className="text-[10px] font-medium shrink-0"
                  style={{ color: cat.accent }}
                >
                  {cat.label}
                </span>
              </button>
            );
          })}

          {canQuickCapture && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleQuickCaptureFromMenu();
              }}
              className="w-full px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-left text-xs font-semibold bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/25 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Quick-Capture: criar “{mentionMenu.query.trim()}”</span>
            </button>
          )}

          {filteredSuggestions.length === 0 && !canQuickCapture && (
            <div className="px-2 py-2 text-[11px] text-[var(--text-secondary)]">
              Digite 2+ letras para criar uma ficha rápida.
            </div>
          )}
        </div>
      )}

      {/* Hover / Tap Mention Preview Card */}
      <MentionPopover
        entity={hoveredEntity}
        anchorRect={hoverRect}
        customCategories={customCategories}
        onClose={() => {
          setHoveredEntityId(null);
          setHoverRect(null);
        }}
        onOpenEntity={onOpenEntity}
      />
    </div>
  );
}
