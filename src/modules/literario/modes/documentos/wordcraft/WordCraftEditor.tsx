import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { useCustomization } from '../../../../../core/contexts/CustomizationProvider';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Code,
  FileCode2,
  FileDown,
  FileText,
  Focus,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  MapPin,
  MessageSquare,
  Minus,
  Printer,
  Quote,
  RemoveFormatting,
  Replace,
  Reply,
  ScrollText,
  Search,
  SeparatorHorizontal,
  Sparkles,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { BlockType, DocComment, DocCommentReply, NoteBlock } from '../../../../../core/types/vault';
import {
  resolveWikiLinkSuggestions,
  type CrossModuleAssetRef,
} from '../../../../../services/crossModuleService';
import {
  buildWordDocumentHtml,
  computeDocumentStats,
  exportBlocksToDocxBlob,
} from '../../../../../shared/utils/craftLogic';
import {
  blocksToEditorHtml,
  parseDomContainerToBlocks,
} from '../../../../../shared/utils/literaryLogic';
import { triggerBlobDownload } from '../../../../../core/store/blobDb';
import { triggerFileDownload } from '../../../../../core/store/vaultDb';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { useContextMenu, type ContextMenuEntry } from '../../../../../shared/ui/ContextMenu';
import { AccessibleTooltip } from '../../../../../shared/ui';

interface WordCraftEditorProps {
  noteId?: string;
  title: string;
  subtitle?: string;
  blocks: NoteBlock[];
  comments?: DocComment[];
  onChangeTitle: (next: string) => void;
  onChangeBlocks: (next: NoteBlock[]) => void;
  onChangeComments?: (next: DocComment[]) => void;
  onExportMd?: () => void;
  onOpenCompiler?: () => void;
  onExitWordCraft?: () => void;
  onNotify?: (msg: string) => void;
  wikiAssets?: CrossModuleAssetRef[];
  onFocusModeChange?: (active: boolean) => void;
}

type TextAlign = 'left' | 'center' | 'right';
type PageWidth = 'a4' | 'largo' | 'estreito';
type DocumentLayoutMode = 'continuo' | 'pagina';

interface SlashCommandItem {
  type: BlockType;
  label: string;
  shortcut?: string;
  keywords: string;
  icon: typeof FileText;
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  { type: 'paragraph', label: 'Parágrafo', keywords: 'texto paragrafo p', icon: FileText },
  { type: 'h1', label: 'Título 1', shortcut: '# ', keywords: 'h1 titulo 1 heading', icon: Heading1 },
  { type: 'h2', label: 'Título 2', shortcut: '## ', keywords: 'h2 titulo 2 subtitulo', icon: Heading2 },
  { type: 'h3', label: 'Título 3', shortcut: '### ', keywords: 'h3 titulo 3', icon: Heading3 },
  { type: 'bullet', label: 'Lista', shortcut: '- ', keywords: 'lista bullet topicos', icon: List },
  { type: 'numbered', label: 'Numerada', keywords: 'numerada ordenada lista', icon: ListOrdered },
  { type: 'task', label: 'Checklist', shortcut: '[] ', keywords: 'tarefa todo checklist', icon: CheckSquare },
  { type: 'quote', label: 'Citação', shortcut: '> ', keywords: 'citacao quote epigrafe', icon: Quote },
  { type: 'callout', label: 'Destaque', keywords: 'callout destaque aviso nota', icon: Lightbulb },
  { type: 'code', label: 'Código', keywords: 'codigo code mono', icon: Code },
  { type: 'table', label: 'Tabela', keywords: 'tabela table grade', icon: Table2 },
  { type: 'divider', label: 'Divisor', keywords: 'divisor linha hr', icon: Minus },
  { type: 'page_break', label: 'Quebra de página', shortcut: 'Ctrl+Enter', keywords: 'quebra pagina page break', icon: SeparatorHorizontal },
];

const TEXT_COLOR_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Cinza Claro', value: '#E2E8F0' },
  { label: 'Grafite', value: '#475569' },
  { label: 'Azul', value: '#3B82F6' },
  { label: 'Ciano', value: '#06B6D4' },
  { label: 'Esmeralda', value: '#10B981' },
  { label: 'Âmbar', value: '#F59E0B' },
  { label: 'Coral', value: '#EF4444' },
  { label: 'Rosa', value: '#EC4899' },
  { label: 'Violeta', value: '#8B5CF6' },
];

const HIGHLIGHT_COLOR_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Âmbar', value: 'rgba(250, 204, 21, 0.35)' },
  { label: 'Esmeralda', value: 'rgba(16, 185, 129, 0.28)' },
  { label: 'Azul', value: 'rgba(59, 130, 246, 0.28)' },
  { label: 'Rosa', value: 'rgba(236, 72, 153, 0.28)' },
  { label: 'Violeta', value: 'rgba(139, 92, 246, 0.30)' },
];

const LAYOUT_MODE_STORAGE_KEY = 'odira_wordcraft_layout_mode';
const PAGE_GAP_PX = 24;
const PAGE_TOP_PAD = 42;
const PAGE_BOTTOM_PAD = 56;

function normalizeSearchStr(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Replaces occurrences of `query` ONLY inside text segments of an HTML string,
 * never inside HTML tags or attribute names/values (e.g. `style`, `class`, `span`).
 */
export function replaceTextInHtmlSafely(
  html: string,
  query: string,
  replacement: string
): string {
  if (!html || !query) return html;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(escaped, 'gi');
  return html
    .split(/(<[^>]+>)/g)
    .map((part) => (part.startsWith('<') && part.endsWith('>') ? part : part.replace(re, replacement)))
    .join('');
}

function findAncestorBlockEl(node: Node | null, root: HTMLElement | null): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (cur.nodeType === 1) {
      const el = cur as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (
        el.hasAttribute('data-block-type') ||
        ['p', 'h1', 'h2', 'h3', 'blockquote', 'li', 'pre', 'div', 'table', 'hr'].includes(tag)
      ) {
        if (tag === 'div' && el === root) return null;
        return el;
      }
    }
    cur = cur.parentNode;
  }
  return null;
}

export function WordCraftEditor({
  noteId = 'default',
  title,
  subtitle,
  blocks,
  comments: externalComments,
  onChangeTitle,
  onChangeBlocks,
  onChangeComments,
  onExportMd,
  onOpenCompiler,
  onExitWordCraft,
  onNotify,
  wikiAssets = [],
  onFocusModeChange,
}: WordCraftEditorProps) {
  const { openMenu } = useContextMenu();
  const editorSurfaceRef = useRef<HTMLDivElement | null>(null);
  const paperScrollRef = useRef<HTMLDivElement | null>(null);
  const pageSheetContainerRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedBlocksRef = useRef<NoteBlock[] | null>(null);
  const lastNoteIdRef = useRef<string>(noteId);
  const blocksRef = useRef<NoteBlock[]>(blocks);
  blocksRef.current = blocks;

  const custom = useCustomization();
  const showWordCount = custom?.settings.editor.showWordCount !== false;
  const spellCheckEnabled = custom?.settings.editor.spellCheck !== false;
  const enableSlashCommands = custom?.settings.editor.enableSlashCommands !== false;
  const enableWikilinkAutocomplete = custom?.settings.editor.enableWikilinkAutocomplete !== false;

  const [pageWidth, setPageWidth] = useState<PageWidth>('a4');
  const [layoutMode, setLayoutMode] = useState<DocumentLayoutMode>(() => {
    try {
      return window.localStorage.getItem(LAYOUT_MODE_STORAGE_KEY) === 'pagina'
        ? 'pagina'
        : 'continuo';
    } catch {
      return 'continuo';
    }
  });
  const [visualPageCount, setVisualPageCount] = useState(1);
  const [fontMode, setFontMode] = useState<'sans' | 'serif' | 'mono'>('serif');
  const [fontSizePx, setFontSizePx] = useState(16);
  const [focusMode, setFocusMode] = useState(false);

  const [textColorMenuOpen, setTextColorMenuOpen] = useState(false);
  const [activeTextColor, setActiveTextColor] = useState('#3B82F6');
  const [highlightMenuOpen, setHighlightMenuOpen] = useState(false);
  const [activeHighlightColor, setActiveHighlightColor] = useState('rgba(250, 204, 21, 0.35)');

  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [outlineOpen, setOutlineOpen] = useState(false);

  // Marginal Comments state
  const [localComments, setLocalComments] = useState<DocComment[]>([]);
  const comments = externalComments ?? localComments;
  const setComments = useCallback(
    (next: DocComment[]) => {
      if (onChangeComments) onChangeComments(next);
      else setLocalComments(next);
    },
    [onChangeComments]
  );
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentFilter, setCommentFilter] = useState<'all' | 'open' | 'resolved'>('open');
  const [draftCommentQuote, setDraftCommentQuote] = useState('');
  const [draftCommentBlockId, setDraftCommentBlockId] = useState<string | undefined>(undefined);
  const [draftCommentText, setDraftCommentText] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Floating selection action bar ("Comentar trecho" + quick formatting)
  const [selectionBar, setSelectionBar] = useState<{
    top: number;
    left: number;
    quote: string;
    blockId?: string;
  } | null>(null);

  // Popover menus anchored to caret
  const [wikiMenu, setWikiMenu] = useState<{
    query: string;
    top: number;
    left: number;
    textNode: Text;
    startOffset: number;
    endOffset: number;
  } | null>(null);
  const [wikiIndex, setWikiIndex] = useState(0);

  const [slashMenu, setSlashMenu] = useState<{
    query: string;
    top: number;
    left: number;
    blockEl: HTMLElement;
  } | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Sync HTML into contentEditable ONLY when switching notes or external blocks change
  const forceSyncDomFromBlocks = useCallback((sourceBlocks: NoteBlock[]) => {
    const el = editorSurfaceRef.current;
    if (!el) return;
    el.innerHTML = blocksToEditorHtml(sourceBlocks);
  }, []);

  useEffect(() => {
    const switchingNote = lastNoteIdRef.current !== noteId;
    const isSelfEmission = lastEmittedBlocksRef.current === blocks;
    if (switchingNote) {
      lastNoteIdRef.current = noteId;
      forceSyncDomFromBlocks(blocks);
      setWikiMenu(null);
      setSlashMenu(null);
      setSelectionBar(null);
      return;
    }
    if (!isSelfEmission) {
      const el = editorSurfaceRef.current;
      const incomingHtml = blocksToEditorHtml(blocks);
      // Avoid clobbering active DOM/caret when external re-renders (e.g. sync/merge)
      // produce a new blocks array reference with identical rendered content.
      if (el && el.innerHTML === incomingHtml) {
        lastEmittedBlocksRef.current = blocks;
        return;
      }
      forceSyncDomFromBlocks(blocks);
      setWikiMenu(null);
      setSlashMenu(null);
      setSelectionBar(null);
    }
  }, [noteId, blocks, forceSyncDomFromBlocks]);

  const emitBlocksFromDom = useCallback(() => {
    const el = editorSurfaceRef.current;
    if (!el) return;
    const parsed = parseDomContainerToBlocks(el, () => generateId('blk'), blocksRef.current);
    lastEmittedBlocksRef.current = parsed;
    onChangeBlocks(parsed);
  }, [onChangeBlocks]);

  useEffect(() => {
    onFocusModeChange?.(focusMode);
  }, [focusMode, onFocusModeChange]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LAYOUT_MODE_STORAGE_KEY, layoutMode);
    } catch {
      // Ignore storage errors
    }
  }, [layoutMode]);

  const pageHeightPx = pageWidth === 'estreito' ? 920 : pageWidth === 'a4' ? 1040 : 960;

  const recomputePagination = useCallback(() => {
    const surface = editorSurfaceRef.current;
    const container = pageSheetContainerRef.current;
    if (!surface) return;

    const children = Array.from(surface.children) as HTMLElement[];
    for (const child of children) {
      if (child.hasAttribute('data-page-pushed')) {
        child.style.marginTop = '';
        child.removeAttribute('data-page-pushed');
      }
    }

    if (layoutMode !== 'pagina' || !container) {
      setVisualPageCount(1);
      return;
    }

    const stride = pageHeightPx + PAGE_GAP_PX;
    const containerRect = container.getBoundingClientRect();
    const rects = children.map((child) => child.getBoundingClientRect());

    let pageIdx = 0;
    let extra = 0;
    let forceNextPage = false;
    let lastBreakPageIdx = 0;
    let maxBottom = PAGE_TOP_PAD;

    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const top = rects[i].top - containerRect.top + extra;
      const h = rects[i].height;
      const isPageBreak = child.getAttribute('data-block-type') === 'page_break';

      const naturalPage = Math.max(
        pageIdx,
        Math.floor(Math.max(0, top - PAGE_TOP_PAD) / stride)
      );
      const naturalPageBottom = naturalPage * stride + pageHeightPx - PAGE_BOTTOM_PAD;

      if (isPageBreak) {
        const breakPage = Math.max(
          pageIdx,
          Math.floor(Math.max(0, top) / stride)
        );
        lastBreakPageIdx = breakPage;
        forceNextPage = true;
        maxBottom = Math.max(maxBottom, top + h);
        continue;
      }

      const singlePageContentLimit = pageHeightPx - PAGE_TOP_PAD - PAGE_BOTTOM_PAD;
      const inGapOrTopMargin = top < naturalPage * stride + PAGE_TOP_PAD - 2;
      const overflowsCurrentPage =
        top + h > naturalPageBottom &&
        top > naturalPage * stride + PAGE_TOP_PAD + 14 &&
        h < singlePageContentLimit;

      if (forceNextPage || inGapOrTopMargin || overflowsCurrentPage) {
        const targetPage = forceNextPage
          ? Math.max(lastBreakPageIdx + 1, naturalPage)
          : inGapOrTopMargin
          ? naturalPage
          : naturalPage + 1;
        const targetTop = targetPage * stride + PAGE_TOP_PAD;
        const delta = Math.max(0, Math.round(targetTop - top));
        if (delta > 0) {
          child.style.marginTop = `${delta}px`;
          child.setAttribute('data-page-pushed', 'true');
          extra += delta;
        }
        pageIdx = targetPage;
        forceNextPage = false;
        maxBottom = Math.max(maxBottom, targetTop + h);
      } else {
        pageIdx = naturalPage;
        maxBottom = Math.max(maxBottom, top + h);
      }
    }

    const neededPages = Math.max(
      1,
      forceNextPage ? lastBreakPageIdx + 2 : pageIdx + 1,
      Math.ceil((maxBottom + PAGE_BOTTOM_PAD) / stride)
    );
    setVisualPageCount(neededPages);
  }, [layoutMode, pageHeightPx]);

  useLayoutEffect(() => {
    recomputePagination();
  }, [recomputePagination, blocks, fontSizePx, fontMode, pageWidth, title, subtitle]);

  useEffect(() => {
    const surface = editorSurfaceRef.current;
    if (!surface || layoutMode !== 'pagina' || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => recomputePagination());
    });
    ro.observe(surface);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [layoutMode, recomputePagination]);

  const stats = useMemo(() => computeDocumentStats(title, blocks), [title, blocks]);

  const headings = useMemo(
    () => blocks.filter((b) => b.type === 'h1' || b.type === 'h2' || b.type === 'h3'),
    [blocks]
  );

  const wikiSuggestions = useMemo(
    () => (wikiMenu ? resolveWikiLinkSuggestions(wikiMenu.query, wikiAssets, 8) : []),
    [wikiMenu, wikiAssets]
  );

  const slashResults = useMemo(() => {
    if (!slashMenu) return [];
    const q = normalizeSearchStr(slashMenu.query.trim());
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (c) => normalizeSearchStr(c.label).includes(q) || normalizeSearchStr(c.keywords).includes(q)
    );
  }, [slashMenu]);

  const filteredComments = useMemo(() => {
    if (commentFilter === 'open') return comments.filter((c) => !c.resolved);
    if (commentFilter === 'resolved') return comments.filter((c) => Boolean(c.resolved));
    return comments;
  }, [comments, commentFilter]);

  const openCommentsCount = useMemo(() => comments.filter((c) => !c.resolved).length, [comments]);

  const getRelativeCaretCoords = (range: Range): { top: number; left: number } => {
    const paper = paperScrollRef.current;
    const rect = range.getBoundingClientRect();
    const fallbackRect = editorSurfaceRef.current?.getBoundingClientRect();
    const baseRect = paper?.getBoundingClientRect();
    const r = rect.width || rect.height ? rect : fallbackRect;
    if (!r || !baseRect) return { top: 80, left: 60 };
    return {
      top: r.bottom - baseRect.top + (paper?.scrollTop || 0) + 6,
      left: Math.max(16, Math.min(r.left - baseRect.left, baseRect.width - 260)),
    };
  };

  const inspectCaretAndSelection = useCallback(() => {
    const surface = editorSurfaceRef.current;
    const sel = window.getSelection();
    if (!surface || !sel || sel.rangeCount === 0) {
      setSelectionBar(null);
      return;
    }
    const range = sel.getRangeAt(0);
    if (!surface.contains(range.commonAncestorContainer)) {
      setSelectionBar(null);
      return;
    }

    // 1. Floating comment bar when user highlights text
    if (!sel.isCollapsed) {
      const text = sel.toString().trim();
      if (text.length >= 2) {
        const blockEl = findAncestorBlockEl(range.startContainer, surface);
        const blockId = blockEl?.getAttribute('data-block-id') || undefined;
        const rect = range.getBoundingClientRect();
        const paper = paperScrollRef.current;
        const paperRect = paper?.getBoundingClientRect();
        if (paperRect) {
          setSelectionBar({
            top: Math.max(8, rect.top - paperRect.top + (paper?.scrollTop || 0) - 42),
            left: Math.max(16, Math.min(rect.left - paperRect.left, paperRect.width - 240)),
            quote: text.slice(0, 220),
            blockId,
          });
        }
      } else {
        setSelectionBar(null);
      }
      setWikiMenu(null);
      return;
    }

    setSelectionBar(null);

    // 2. Detect [[wiki-link]] or /slash command before collapsed caret
    const anchor = range.startContainer;
    if (anchor.nodeType === 3) {
      const txtNode = anchor as Text;
      const before = (txtNode.textContent || '').slice(0, range.startOffset);
      const wikiMatch = enableWikilinkAutocomplete
        ? before.match(/\[\[([^[\]\n]{0,44})$/)
        : null;
      if (wikiMatch) {
        const coords = getRelativeCaretCoords(range);
        setWikiMenu({
          query: wikiMatch[1],
          top: coords.top,
          left: coords.left,
          textNode: txtNode,
          startOffset: range.startOffset - wikiMatch[0].length,
          endOffset: range.startOffset,
        });
        setWikiIndex(0);
        setSlashMenu(null);
        return;
      }
    }
    setWikiMenu(null);

    const blockEl = findAncestorBlockEl(range.startContainer, surface);
    if (enableSlashCommands && blockEl && blockEl.tagName.toLowerCase() !== 'pre') {
      const blockText = (blockEl.textContent || '').trim();
      if (blockText.startsWith('/') && blockText.length <= 24 && !blockText.includes(' ')) {
        const coords = getRelativeCaretCoords(range);
        setSlashMenu({
          query: blockText.slice(1),
          top: coords.top,
          left: coords.left,
          blockEl,
        });
        setSlashIndex(0);
        return;
      }
    }
    setSlashMenu(null);
  }, [enableSlashCommands, enableWikilinkAutocomplete]);

  const insertWikiSuggestion = (asset: CrossModuleAssetRef) => {
    if (!wikiMenu) return;
    const { textNode, startOffset, endOffset } = wikiMenu;
    const raw = textNode.textContent || '';
    const insertion = `[[${asset.label}]] `;
    const nextText = raw.slice(0, startOffset) + insertion + raw.slice(endOffset);
    textNode.textContent = nextText;

    const sel = window.getSelection();
    if (sel) {
      const r = document.createRange();
      const caretPos = startOffset + insertion.length;
      r.setStart(textNode, caretPos);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    setWikiMenu(null);
    emitBlocksFromDom();
  };

  const applyFormatCommand = (command: string, value?: string) => {
    editorSurfaceRef.current?.focus();
    try {
      if (command === 'foreColor' || command === 'hiliteColor') {
        document.execCommand('styleWithCSS', false, 'true');
      }
      document.execCommand(command, false, value);
    } catch {
      // Ignore unsupported execCommand in test headless DOM
    }
    emitBlocksFromDom();
  };

  const toggleInlineCode = () => {
    const surface = editorSurfaceRef.current;
    const sel = window.getSelection();
    if (!surface || !sel || sel.rangeCount === 0) return;
    surface.focus();
    const range = sel.getRangeAt(0);
    if (!surface.contains(range.commonAncestorContainer)) return;

    const existingCode =
      (range.startContainer.nodeType === 1
        ? (range.startContainer as HTMLElement)
        : range.startContainer.parentElement
      )?.closest('code');
    if (existingCode && surface.contains(existingCode)) {
      const txt = document.createTextNode(existingCode.textContent || '');
      existingCode.replaceWith(txt);
      const r = document.createRange();
      r.selectNodeContents(txt);
      sel.removeAllRanges();
      sel.addRange(r);
      emitBlocksFromDom();
      return;
    }

    if (range.collapsed) return;
    const code = document.createElement('code');
    code.className = 'wc-inline-code';
    code.textContent = range.toString();
    range.deleteContents();
    range.insertNode(code);
    const r = document.createRange();
    r.selectNodeContents(code);
    sel.removeAllRanges();
    sel.addRange(r);
    emitBlocksFromDom();
  };

  const applyClearFormatting = () => {
    editorSurfaceRef.current?.focus();
    try {
      document.execCommand('removeFormat');
    } catch {
      // Ignore
    }
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const parentCode = (
        sel.getRangeAt(0).commonAncestorContainer.nodeType === 1
          ? (sel.getRangeAt(0).commonAncestorContainer as HTMLElement)
          : sel.getRangeAt(0).commonAncestorContainer.parentElement
      )?.closest('code');
      if (parentCode && editorSurfaceRef.current?.contains(parentCode)) {
        parentCode.replaceWith(document.createTextNode(parentCode.textContent || ''));
      }
    }
    emitBlocksFromDom();
  };

  const insertPageBreak = (replaceBlockEl?: HTMLElement | null) => {
    const surface = editorSurfaceRef.current;
    if (!surface) return;
    surface.focus();
    const sel = window.getSelection();
    const targetEl =
      replaceBlockEl ||
      slashMenu?.blockEl ||
      (sel && sel.rangeCount > 0 ? findAncestorBlockEl(sel.getRangeAt(0).startContainer, surface) : null);

    const pb = document.createElement('div');
    pb.setAttribute('data-block-id', generateId('blk'));
    pb.setAttribute('data-block-type', 'page_break');
    pb.setAttribute('contenteditable', 'false');
    pb.className = 'wc-page-break';
    pb.innerHTML =
      '<span>Quebra de página · Ctrl+Enter</span><button type="button" data-action="remove-page-break" title="Remover quebra de página" aria-label="Remover quebra de página">×</button>';

    const nextP = document.createElement('p');
    nextP.setAttribute('data-block-id', generateId('blk'));
    nextP.setAttribute('data-block-type', 'paragraph');
    nextP.innerHTML = '<br>';

    if (targetEl && targetEl.parentNode === surface) {
      if (replaceBlockEl) {
        targetEl.replaceWith(pb);
        pb.after(nextP);
      } else {
        targetEl.after(pb);
        pb.after(nextP);
      }
    } else {
      surface.appendChild(pb);
      surface.appendChild(nextP);
    }

    const r = document.createRange();
    r.setStart(nextP, 0);
    r.collapse(true);
    sel?.removeAllRanges();
    sel?.addRange(r);
    setSlashMenu(null);
    emitBlocksFromDom();
    requestAnimationFrame(() => {
      nextP.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const convertActiveBlockType = (type: BlockType, clearSlash = false) => {
    const surface = editorSurfaceRef.current;
    if (!surface) return;
    surface.focus();
    const sel = window.getSelection();
    const targetEl =
      slashMenu?.blockEl ||
      (sel && sel.rangeCount > 0 ? findAncestorBlockEl(sel.getRangeAt(0).startContainer, surface) : null);

    if (clearSlash && targetEl) {
      targetEl.textContent = '';
    }

    if (type === 'page_break') {
      insertPageBreak(clearSlash ? targetEl : null);
      return;
    }

    if (type === 'divider') {
      const hr = document.createElement('hr');
      hr.setAttribute('data-block-id', generateId('blk'));
      hr.setAttribute('data-block-type', 'divider');
      hr.className = 'wc-divider';
      const p = document.createElement('p');
      p.setAttribute('data-block-id', generateId('blk'));
      p.setAttribute('data-block-type', 'paragraph');
      p.innerHTML = '<br>';
      if (targetEl && targetEl.parentNode === surface) {
        targetEl.after(hr);
        hr.after(p);
      } else {
        surface.appendChild(hr);
        surface.appendChild(p);
      }
      const r = document.createRange();
      r.setStart(p, 0);
      r.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(r);
      setSlashMenu(null);
      emitBlocksFromDom();
      return;
    }

    if (type === 'table') {
      const tbl = document.createElement('table');
      tbl.setAttribute('data-block-id', generateId('blk'));
      tbl.setAttribute('data-block-type', 'table');
      tbl.className = 'wc-table';
      tbl.innerHTML =
        '<tbody><tr><th>Coluna 1</th><th>Coluna 2</th><th>Coluna 3</th></tr><tr><td></td><td></td><td></td></tr></tbody>';
      const p = document.createElement('p');
      p.setAttribute('data-block-id', generateId('blk'));
      p.setAttribute('data-block-type', 'paragraph');
      p.innerHTML = '<br>';
      if (targetEl && targetEl.parentNode === surface) {
        targetEl.after(tbl);
        tbl.after(p);
      } else {
        surface.appendChild(tbl);
        surface.appendChild(p);
      }
      setSlashMenu(null);
      emitBlocksFromDom();
      return;
    }

    if (type === 'bullet') {
      document.execCommand('insertUnorderedList');
      setSlashMenu(null);
      emitBlocksFromDom();
      return;
    }
    if (type === 'numbered') {
      document.execCommand('insertOrderedList');
      setSlashMenu(null);
      emitBlocksFromDom();
      return;
    }

    const tagMap: Record<string, string> = {
      paragraph: 'p',
      h1: 'h1',
      h2: 'h2',
      h3: 'h3',
      quote: 'blockquote',
      callout: 'div',
      code: 'pre',
      task: 'div',
    };
    const nextTag = tagMap[type] || 'p';

    if (targetEl && targetEl.parentNode === surface) {
      const replacement = document.createElement(nextTag);
      replacement.setAttribute(
        'data-block-id',
        targetEl.getAttribute('data-block-id') || generateId('blk')
      );
      replacement.setAttribute('data-block-type', type);
      if (type === 'callout') replacement.className = 'wc-callout';
      if (type === 'code') replacement.className = 'wc-code';
      if (type === 'task') {
        replacement.className = 'wc-task-line';
        replacement.setAttribute('data-checked', 'false');
      }
      replacement.innerHTML = targetEl.innerHTML || '<br>';
      targetEl.replaceWith(replacement);

      const r = document.createRange();
      r.selectNodeContents(replacement);
      r.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(r);
    } else {
      document.execCommand('formatBlock', false, nextTag.toUpperCase());
    }

    setSlashMenu(null);
    emitBlocksFromDom();
  };

  const applyAlignment = (align: TextAlign) => {
    const surface = editorSurfaceRef.current;
    if (!surface) return;
    surface.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const blockEl = findAncestorBlockEl(sel.getRangeAt(0).startContainer, surface);
      if (blockEl) {
        blockEl.setAttribute('data-align', align);
        blockEl.style.textAlign = align;
        emitBlocksFromDom();
        return;
      }
    }
    document.execCommand(
      align === 'center' ? 'justifyCenter' : align === 'right' ? 'justifyRight' : 'justifyLeft'
    );
    emitBlocksFromDom();
  };

  const handleSurfaceKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    // 1. Wiki-link autocomplete navigation
    if (wikiMenu && wikiSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setWikiIndex((i) => (i + 1) % wikiSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setWikiIndex((i) => (i - 1 + wikiSuggestions.length) % wikiSuggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertWikiSuggestion(wikiSuggestions[wikiIndex] || wikiSuggestions[0]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setWikiMenu(null);
        return;
      }
    }

    // 2. Slash menu navigation
    if (slashMenu && slashResults.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % slashResults.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + slashResults.length) % slashResults.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = slashResults[slashIndex] || slashResults[0];
        convertActiveBlockType(chosen.type, true);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMenu(null);
        return;
      }
    }

    // 3. Keyboard shortcuts (Ctrl+Enter page break, Ctrl+B / I / U)
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === 'Enter') {
      e.preventDefault();
      insertPageBreak();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        applyFormatCommand('bold');
        return;
      }
      if (k === 'i') {
        e.preventDefault();
        applyFormatCommand('italic');
        return;
      }
      if (k === 'u') {
        e.preventDefault();
        applyFormatCommand('underline');
        return;
      }
    }

    // Backspace at the start of a block right after a page break deletes the page break
    if (e.key === 'Backspace') {
      const surface = editorSurfaceRef.current;
      const sel = window.getSelection();
      if (surface && sel && sel.rangeCount > 0 && sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        const blockEl = findAncestorBlockEl(range.startContainer, surface);
        if (
          blockEl &&
          blockEl.previousElementSibling?.getAttribute('data-block-type') === 'page_break'
        ) {
          const preCaret = document.createRange();
          preCaret.selectNodeContents(blockEl);
          preCaret.setEnd(range.startContainer, range.startOffset);
          if (preCaret.toString().length === 0) {
            e.preventDefault();
            blockEl.previousElementSibling.remove();
            emitBlocksFromDom();
            return;
          }
        }
      }
    }

    // 4. Live Markdown shortcuts on Space ("# ", "## ", "### ", "- ", "> ")
    if (e.key === ' ') {
      const surface = editorSurfaceRef.current;
      const sel = window.getSelection();
      if (surface && sel && sel.rangeCount > 0 && sel.isCollapsed) {
        const blockEl = findAncestorBlockEl(sel.getRangeAt(0).startContainer, surface);
        const text = (blockEl?.textContent || '').trim();
        const shortcutType: BlockType | null =
          text === '#'
            ? 'h1'
            : text === '##'
            ? 'h2'
            : text === '###'
            ? 'h3'
            : text === '>'
            ? 'quote'
            : text === '-'
            ? 'bullet'
            : text === '[]'
            ? 'task'
            : null;
        if (shortcutType && blockEl) {
          e.preventDefault();
          blockEl.textContent = '';
          convertActiveBlockType(shortcutType, false);
          return;
        }
      }
    }

    // 5. After pressing Enter inside a Heading, revert the newly created line to Paragraph
    if (e.key === 'Enter' && !e.shiftKey) {
      const surface = editorSurfaceRef.current;
      const sel = window.getSelection();
      if (surface && sel && sel.rangeCount > 0) {
        const blockEl = findAncestorBlockEl(sel.getRangeAt(0).startContainer, surface);
        const tag = blockEl?.tagName.toLowerCase();
        if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
          requestAnimationFrame(() => {
            const nextSel = window.getSelection();
            if (nextSel && nextSel.rangeCount > 0) {
              const curEl = findAncestorBlockEl(nextSel.getRangeAt(0).startContainer, surface);
              if (curEl && curEl !== blockEl && curEl.tagName.toLowerCase() === tag) {
                const p = document.createElement('p');
                p.setAttribute('data-block-id', generateId('blk'));
                p.setAttribute('data-block-type', 'paragraph');
                p.innerHTML = curEl.innerHTML || '<br>';
                curEl.replaceWith(p);
                const r = document.createRange();
                r.setStart(p, 0);
                r.collapse(true);
                nextSel.removeAllRanges();
                nextSel.addRange(r);
                emitBlocksFromDom();
              }
            }
          });
        }
      }
    }
  };

  const handleSurfaceClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const removeBreakBtn = target.closest('[data-action="remove-page-break"]') as HTMLElement | null;
    if (removeBreakBtn) {
      e.preventDefault();
      e.stopPropagation();
      const breakEl = removeBreakBtn.closest('[data-block-type="page_break"]');
      breakEl?.remove();
      emitBlocksFromDom();
      return;
    }
    const taskEl = target.closest('.wc-task-line') as HTMLElement | null;
    if (taskEl) {
      const rect = taskEl.getBoundingClientRect();
      if (e.clientX - rect.left < 28) {
        const cur = taskEl.getAttribute('data-checked') === 'true';
        taskEl.setAttribute('data-checked', cur ? 'false' : 'true');
        emitBlocksFromDom();
      }
    }
    inspectCaretAndSelection();
  };

  const openNewMarginalComment = (quoteText?: string, blockId?: string) => {
    setDraftCommentQuote(quoteText || '');
    setDraftCommentBlockId(blockId);
    setDraftCommentText('');
    setCommentsOpen(true);
    setSelectionBar(null);
  };

  const submitMarginalComment = () => {
    const text = draftCommentText.trim();
    if (!text) return;
    const created: DocComment = {
      id: generateId('cmt'),
      blockId: draftCommentBlockId,
      quote: draftCommentQuote || undefined,
      author: 'Revisor',
      text,
      resolved: false,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    setComments([created, ...comments]);
    setDraftCommentText('');
    setDraftCommentQuote('');
    setDraftCommentBlockId(undefined);
    onNotify?.('Nota de revisão adicionada.');
  };

  const submitReply = (commentId: string) => {
    const replyText = (replyDrafts[commentId] || '').trim();
    if (!replyText) return;
    const reply: DocCommentReply = {
      id: generateId('rep'),
      author: 'Autor',
      text: replyText,
      createdAt: new Date().toISOString(),
    };
    setComments(
      comments.map((c) =>
        c.id === commentId ? { ...c, replies: [...(c.replies || []), reply] } : c
      )
    );
    setReplyDrafts((prev) => ({ ...prev, [commentId]: '' }));
  };

  const toggleResolveComment = (commentId: string) => {
    setComments(
      comments.map((c) => (c.id === commentId ? { ...c, resolved: !c.resolved } : c))
    );
  };

  const deleteComment = (commentId: string) => {
    setComments(comments.filter((c) => c.id !== commentId));
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'gi');
    const nextBlocks = blocks.map((b) => ({
      ...b,
      content: b.content ? b.content.replace(re, replaceText) : b.content,
      html: b.html ? replaceTextInHtmlSafely(b.html, findQuery, replaceText) : undefined,
    }));
    lastEmittedBlocksRef.current = nextBlocks;
    onChangeBlocks(nextBlocks);
    forceSyncDomFromBlocks(nextBlocks);
    onNotify?.('Substituído no documento.');
  };

  const handleExportDocx = async () => {
    const blob = await exportBlocksToDocxBlob(title || 'documento', blocks);
    const slug = (title || 'documento').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60);
    triggerBlobDownload(`${slug}.docx`, blob);
    onNotify?.('Exportado em .docx');
  };

  const handleExportHtml = () => {
    const html = buildWordDocumentHtml(title || 'documento', blocks);
    const slug = (title || 'documento').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60);
    triggerFileDownload(`${slug}.html`, html, 'text/html;charset=utf-8');
    onNotify?.('Exportado em .html');
  };

  const handleExportMarkdown = () => {
    if (onExportMd) {
      onExportMd();
      return;
    }
    const lines: string[] = [`# ${title || 'Documento'}`, ''];
    for (const b of blocks) {
      if (b.type === 'h1') lines.push(`# ${b.content}`);
      else if (b.type === 'h2') lines.push(`## ${b.content}`);
      else if (b.type === 'h3') lines.push(`### ${b.content}`);
      else if (b.type === 'bullet') lines.push(`- ${b.content}`);
      else if (b.type === 'numbered') lines.push(`1. ${b.content}`);
      else if (b.type === 'task') lines.push(`- [${b.checked ? 'x' : ' '}] ${b.content}`);
      else if (b.type === 'quote') lines.push(`> ${b.content}`);
      else if (b.type === 'callout') lines.push(`> **Nota:** ${b.content}`);
      else if (b.type === 'code') lines.push('```', b.content, '```');
      else if (b.type === 'divider') lines.push('---');
      else if (b.type === 'page_break') lines.push('\n<!-- page-break -->\n---');
      else lines.push(b.content);
      lines.push('');
    }
    const slug = (title || 'documento').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60);
    triggerFileDownload(`${slug}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
    onNotify?.('Exportado em .md');
  };

  const handleImportFile = async (file: File) => {
    const text = await file.text();
    const lines = text.split(/\r?\n/);
    const nextBlocks: NoteBlock[] = lines
      .map((line): NoteBlock | null => {
        const t = line.trimEnd();
        if (!t) return null;
        if (t.startsWith('# ')) return { id: generateId('blk'), type: 'h1', content: t.slice(2), indent: 0 };
        if (t.startsWith('## ')) return { id: generateId('blk'), type: 'h2', content: t.slice(3), indent: 0 };
        if (t.startsWith('### ')) return { id: generateId('blk'), type: 'h3', content: t.slice(4), indent: 0 };
        if (t.startsWith('> ')) return { id: generateId('blk'), type: 'quote', content: t.slice(2), indent: 0 };
        if (t.startsWith('- ')) return { id: generateId('blk'), type: 'bullet', content: t.slice(2), indent: 0 };
        return { id: generateId('blk'), type: 'paragraph', content: t, indent: 0 };
      })
      .filter((x): x is NoteBlock => x !== null);
    const finalBlocks = nextBlocks.length
      ? nextBlocks
      : [{ id: generateId('blk'), type: 'paragraph' as const, content: '', indent: 0 }];
    onChangeBlocks(finalBlocks);
    forceSyncDomFromBlocks(finalBlocks);
    onNotify?.(`"${file.name}" importado.`);
  };

  const insertWikiLinkTrigger = () => {
    const surface = editorSurfaceRef.current;
    if (!surface) return;
    surface.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const selectedText = sel.toString().trim();
    if (selectedText) {
      document.execCommand('insertText', false, `[[${selectedText}]]`);
      emitBlocksFromDom();
    } else {
      document.execCommand('insertText', false, '[[');
      requestAnimationFrame(() => inspectCaretAndSelection());
    }
  };

  const handleEditorContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.shiftKey) return;
    const sel = window.getSelection();
    const selectedQuote = sel && !sel.isCollapsed ? sel.toString().trim() : '';
    const entries: ContextMenuEntry[] = [
      ...(selectedQuote
        ? [
            {
              id: 'ctx_comment_sel',
              label: 'Adicionar comentário marginal',
              icon: <MessageSquare className="w-3.5 h-3.5" />,
              onSelect: () => openNewMarginalComment(selectedQuote),
            } as ContextMenuEntry,
            { type: 'divider', id: 'ctx_div_c' } as ContextMenuEntry,
          ]
        : []),
      {
        id: 'ctx_h2',
        label: 'Converter em Título (H2)',
        icon: <Heading2 className="w-3.5 h-3.5" />,
        onSelect: () => convertActiveBlockType('h2'),
      },
      {
        id: 'ctx_quote',
        label: 'Converter em Citação',
        icon: <Quote className="w-3.5 h-3.5" />,
        onSelect: () => convertActiveBlockType('quote'),
      },
      {
        id: 'ctx_callout',
        label: 'Bloco de Destaque',
        icon: <Lightbulb className="w-3.5 h-3.5" />,
        onSelect: () => convertActiveBlockType('callout'),
      },
      {
        id: 'ctx_page_break',
        label: 'Quebra de página (Ctrl+Enter)',
        icon: <SeparatorHorizontal className="w-3.5 h-3.5" />,
        onSelect: () => insertPageBreak(),
      },
      {
        id: 'ctx_wiki',
        label: 'Inserir [[Wiki-Link]]',
        icon: <Link2 className="w-3.5 h-3.5" />,
        onSelect: insertWikiLinkTrigger,
      },
    ];
    openMenu(e, entries, 'Editor');
  };

  const pageMaxW =
    pageWidth === 'estreito' ? 'max-w-[660px]' : pageWidth === 'a4' ? 'max-w-[820px]' : 'max-w-[1040px]';
  const fontCls =
    fontMode === 'serif'
      ? 'font-[Georgia,Cambria,"Times_New_Roman",serif]'
      : fontMode === 'mono'
      ? 'font-mono'
      : 'font-sans';

  return (
    <div className="flex flex-col h-full min-h-0 bg-[var(--cg-bg)]">
      {/* Compact Google Docs-style Toolbar */}
      <div
        className={`border-b border-[var(--cg-border)] bg-[var(--cg-surface)] px-2.5 sm:px-3 py-1.5 flex flex-nowrap md:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar transition-opacity duration-200 ${
          focusMode ? 'opacity-20 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-0.5 pr-1.5 border-r border-[var(--cg-border)]">
          <AccessibleTooltip content="Título 1" side="bottom">
            <button type="button" onClick={() => convertActiveBlockType('h1')} aria-label="Título 1" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Heading1 className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Título 2" side="bottom">
            <button type="button" onClick={() => convertActiveBlockType('h2')} aria-label="Título 2" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Heading2 className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Título 3" side="bottom">
            <button type="button" onClick={() => convertActiveBlockType('h3')} aria-label="Título 3" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Heading3 className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Parágrafo normal" side="bottom">
            <button type="button" onClick={() => convertActiveBlockType('paragraph')} aria-label="Parágrafo" className="px-1.5 py-1 rounded text-[11px] font-medium hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              P
            </button>
          </AccessibleTooltip>
        </div>

        <div className="flex items-center gap-0.5 pr-1.5 border-r border-[var(--cg-border)] relative">
          <AccessibleTooltip content="Negrito (Ctrl+B)" side="bottom">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => applyFormatCommand('bold')} aria-label="Negrito" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Bold className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Itálico (Ctrl+I)" side="bottom">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => applyFormatCommand('italic')} aria-label="Itálico" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Italic className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Sublinhado (Ctrl+U)" side="bottom">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => applyFormatCommand('underline')} aria-label="Sublinhado" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Underline className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Tachado" side="bottom">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => applyFormatCommand('strikeThrough')} aria-label="Tachado" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Strikethrough className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Código inline" side="bottom">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={toggleInlineCode} aria-label="Código inline" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Code className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          {/* Text Color Popover */}
          <div className="relative">
            <AccessibleTooltip content="Cor do texto" side="bottom">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setTextColorMenuOpen((v) => !v);
                  setHighlightMenuOpen(false);
                }}
                aria-label="Cor do texto"
                className={`p-1.5 rounded hover:bg-white/[0.06] flex flex-col items-center justify-center ${
                  textColorMenuOpen ? 'bg-white/[0.08] text-[var(--cg-ink)]' : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <Baseline className="w-3.5 h-3.5" />
                <span className="w-3.5 h-0.5 rounded-full -mt-0.5" style={{ backgroundColor: activeTextColor }} />
              </button>
            </AccessibleTooltip>
            {textColorMenuOpen && (
              <div
                onMouseDown={(e) => e.preventDefault()}
                className="fixed md:absolute top-auto md:top-full left-4 md:left-0 mt-1.5 z-40 w-48 p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl space-y-2"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Cor do texto
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {TEXT_COLOR_PRESETS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      aria-label={`Cor ${c.label}`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setActiveTextColor(c.value);
                        applyFormatCommand('foreColor', c.value);
                        setTextColorMenuOpen(false);
                      }}
                      className="w-6 h-6 rounded-md border border-white/15 hover:scale-110 transition-transform"
                      style={{ backgroundColor: c.value }}
                    />
                  ))}
                  <label
                    title="Cor personalizada"
                    className="w-6 h-6 rounded-md border border-dashed border-[var(--cg-border)] flex items-center justify-center text-[10px] text-[var(--cg-ink-muted)] cursor-pointer hover:border-[var(--cg-accent)] overflow-hidden"
                  >
                    +
                    <input
                      type="color"
                      value={activeTextColor}
                      onChange={(e) => {
                        setActiveTextColor(e.target.value);
                        applyFormatCommand('foreColor', e.target.value);
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyFormatCommand('removeFormat');
                    setTextColorMenuOpen(false);
                  }}
                  className="w-full py-1 rounded text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]"
                >
                  Restaurar cor padrão
                </button>
              </div>
            )}
          </div>

          {/* Highlight Color Popover */}
          <div className="relative">
            <AccessibleTooltip content="Cor de destaque" side="bottom">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setHighlightMenuOpen((v) => !v);
                  setTextColorMenuOpen(false);
                }}
                aria-label="Destacar"
                className={`p-1.5 rounded hover:bg-white/[0.06] ${
                  highlightMenuOpen ? 'bg-white/[0.08] text-[var(--cg-ink)]' : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <Highlighter className="w-3.5 h-3.5" />
              </button>
            </AccessibleTooltip>
            {highlightMenuOpen && (
              <div
                onMouseDown={(e) => e.preventDefault()}
                className="fixed md:absolute top-auto md:top-full left-4 md:left-0 mt-1.5 z-40 w-44 p-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl space-y-2"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
                  Marca-texto
                </div>
                <div className="flex items-center gap-1.5">
                  {HIGHLIGHT_COLOR_PRESETS.map((h) => (
                    <button
                      key={h.label}
                      type="button"
                      title={h.label}
                      aria-label={`Destaque ${h.label}`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setActiveHighlightColor(h.value);
                        applyFormatCommand('hiliteColor', h.value);
                        setHighlightMenuOpen(false);
                      }}
                      className="w-6 h-6 rounded-md border border-white/15 hover:scale-110 transition-transform"
                      style={{ backgroundColor: h.value }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyFormatCommand('hiliteColor', 'transparent');
                    setHighlightMenuOpen(false);
                  }}
                  className="w-full py-1 rounded text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]"
                >
                  Sem destaque
                </button>
              </div>
            )}
          </div>

          <AccessibleTooltip content="Limpar formatação" side="bottom">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={applyClearFormatting} aria-label="Limpar formatação" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <RemoveFormatting className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        </div>

        <div className="flex items-center gap-0.5 pr-1.5 border-r border-[var(--cg-border)]">
          <AccessibleTooltip content="Alinhar à esquerda" side="bottom">
            <button type="button" onClick={() => applyAlignment('left')} aria-label="Alinhar à esquerda" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Centralizar" side="bottom">
            <button type="button" onClick={() => applyAlignment('center')} aria-label="Centralizar" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Alinhar à direita" side="bottom">
            <button type="button" onClick={() => applyAlignment('right')} aria-label="Alinhar à direita" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <AlignRight className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        </div>

        <div className="flex items-center gap-0.5 pr-1.5 border-r border-[var(--cg-border)]">
          <AccessibleTooltip content="Lista com marcadores" side="bottom">
            <button type="button" onClick={() => convertActiveBlockType('bullet')} aria-label="Lista" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <List className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Lista numerada" side="bottom">
            <button type="button" onClick={() => convertActiveBlockType('numbered')} aria-label="Lista numerada" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Checklist" side="bottom">
            <button type="button" onClick={() => convertActiveBlockType('task')} aria-label="Checklist" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <CheckSquare className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Citação" side="bottom">
            <button type="button" onClick={() => convertActiveBlockType('quote')} aria-label="Citação" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Quote className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Callout / Destaque" side="bottom">
            <button type="button" onClick={() => convertActiveBlockType('callout')} aria-label="Callout" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Lightbulb className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Quebra de página (Ctrl+Enter)" side="bottom">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insertPageBreak()} aria-label="Quebra de página" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <SeparatorHorizontal className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Inserir [[Wiki-link]]" side="bottom">
            <button type="button" onClick={insertWikiLinkTrigger} aria-label="Inserir Wiki-link" className="p-1.5 rounded hover:bg-white/[0.06] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]">
              <Link2 className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
        </div>

        {/* Typography, Width & Page Format */}
        <div className="flex items-center gap-1 pr-1.5 border-r border-[var(--cg-border)]">
          <select
            aria-label="Fonte"
            value={fontMode}
            onChange={(e) => setFontMode(e.target.value as 'sans' | 'serif' | 'mono')}
            className="px-1.5 py-1 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink)] focus:outline-none"
          >
            <option value="serif">Serif</option>
            <option value="sans">Sans</option>
            <option value="mono">Mono</option>
          </select>
          <select
            aria-label="Tamanho"
            value={fontSizePx}
            onChange={(e) => setFontSizePx(Number(e.target.value))}
            className="px-1.5 py-1 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink)] focus:outline-none tabular-nums"
          >
            {[14, 15, 16, 17, 18, 20].map((s) => (
              <option key={s} value={s}>{s}px</option>
            ))}
          </select>
          <select
            aria-label="Largura da página"
            value={pageWidth}
            onChange={(e) => setPageWidth(e.target.value as PageWidth)}
            className="px-1.5 py-1 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink)] focus:outline-none"
          >
            <option value="estreito">Estreito</option>
            <option value="a4">A4</option>
            <option value="largo">Largo</option>
          </select>

          <div
            className="inline-flex items-center rounded-md border border-[var(--cg-border)] bg-[var(--cg-bg)] p-0.5"
            role="group"
            aria-label="Formato do documento"
          >
            <button
              type="button"
              onClick={() => setLayoutMode('continuo')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                layoutMode === 'continuo'
                  ? 'bg-[var(--cg-accent)] text-white'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <ScrollText className="w-3 h-3" />
              <span>Contínuo</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('pagina')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                layoutMode === 'pagina'
                  ? 'bg-[var(--cg-accent)] text-white'
                  : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <FileText className="w-3 h-3" />
              <span>Página</span>
            </button>
          </div>
        </div>

        {/* Utility actions */}
        <div className="flex items-center gap-1 ml-auto">
          <AccessibleTooltip content="Estrutura do documento (Títulos)" side="bottom">
            <button
              type="button"
              onClick={() => setOutlineOpen((v) => !v)}
              aria-label="Sumário"
              className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 ${
                outlineOpen ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]' : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              Índice
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Notas de revisão marginais" side="bottom">
            <button
              type="button"
              onClick={() => setCommentsOpen((v) => !v)}
              aria-label="Comentários marginais"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 ${
                commentsOpen ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]' : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Notas</span>
              {openCommentsCount > 0 && (
                <span className="font-mono text-[10px] tabular-nums opacity-80">({openCommentsCount})</span>
              )}
            </button>
          </AccessibleTooltip>

          {onOpenCompiler && (
            <AccessibleTooltip content="Compilar múltiplos capítulos em PDF, DOCX ou Markdown" side="bottom">
              <button
                type="button"
                onClick={onOpenCompiler}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white text-[11px] font-medium whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Compilar</span>
              </button>
            </AccessibleTooltip>
          )}

          <AccessibleTooltip content="Localizar e substituir" side="bottom">
            <button
              type="button"
              onClick={() => setFindOpen((v) => !v)}
              aria-label="Localizar"
              className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Importar .txt ou .md" side="bottom">
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              aria-label="Importar texto"
              className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <input
            ref={importInputRef}
            type="file"
            accept=".txt,.md"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile(f);
              e.target.value = '';
            }}
          />

          <AccessibleTooltip content="Exportar .docx" side="bottom">
            <button type="button" onClick={() => void handleExportDocx()} aria-label="Exportar DOCX" className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]">
              <FileDown className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Exportar .md" side="bottom">
            <button type="button" onClick={handleExportMarkdown} aria-label="Exportar Markdown" className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]">
              <FileCode2 className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>
          <AccessibleTooltip content="Exportar .html / Imprimir" side="bottom">
            <button type="button" onClick={handleExportHtml} aria-label="Exportar HTML" className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]">
              <Printer className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          <AccessibleTooltip content="Modo Foco (atenua painéis laterais)" side="bottom">
            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              aria-label="Modo Foco"
              className={`p-1.5 rounded ${
                focusMode ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]' : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Focus className="w-3.5 h-3.5" />
            </button>
          </AccessibleTooltip>

          {onExitWordCraft && (
            <button
              type="button"
              onClick={onExitWordCraft}
              aria-label="Fechar editor"
              className="p-1.5 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Find & Replace Drawer */}
      {findOpen && (
        <div className="border-b border-[var(--cg-border)] bg-[var(--cg-surface-soft)] px-4 py-2 flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Localizar..."
            className="px-2.5 py-1 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none"
          />
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Substituir por..."
            className="px-2.5 py-1 rounded bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleReplaceAll}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--cg-accent)] text-white font-medium"
          >
            <Replace className="w-3 h-3" />
            <span>Substituir tudo</span>
          </button>
          <button type="button" onClick={() => setFindOpen(false)} aria-label="Fechar busca" className="ml-auto p-1 text-[var(--cg-ink-muted)]">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area: Optional Outline + Continuous Paper + Optional Marginal Comments */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {outlineOpen && (
          <aside className="absolute inset-y-0 left-0 z-20 sm:static w-52 shrink-0 border-r border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-y-auto p-3 space-y-1.5 shadow-xl sm:shadow-none">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
              Estrutura
            </div>
            {headings.length === 0 ? (
              <p className="text-[11px] text-[var(--cg-ink-muted)]">Use H1, H2 ou H3 para gerar índice.</p>
            ) : (
              headings.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    const el = editorSurfaceRef.current?.querySelector(`[data-block-id="${h.id}"]`);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  style={{ paddingLeft: h.type === 'h1' ? 6 : h.type === 'h2' ? 14 : 22 }}
                  className="block w-full text-left py-1 pr-2 rounded text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04] truncate"
                >
                  {h.content || 'Título vazio'}
                </button>
              ))
            )}
          </aside>
        )}

        {/* Centered Google Docs Page Scroll Surface */}
        <div
          ref={paperScrollRef}
          onContextMenu={handleEditorContextMenu}
          className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 py-6 relative bg-[var(--cg-bg)]"
        >
          {/* Floating selection popover ("Comentar trecho") */}
          {selectionBar && (
            <div
              style={{ top: selectionBar.top, left: selectionBar.left }}
              className="absolute z-30 flex items-center gap-1 px-1.5 py-1 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-xl"
            >
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  openNewMarginalComment(selectionBar.quote, selectionBar.blockId);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[var(--cg-accent)] text-white hover:bg-[var(--cg-accent-hover)] whitespace-nowrap shrink-0"
              >
                <MessageSquare className="w-3 h-3" />
                <span>Comentar trecho</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyFormatCommand('hiliteColor', activeHighlightColor);
                  setSelectionBar(null);
                }}
                aria-label="Destacar seleção"
                className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]"
              >
                <Highlighter className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Caret-anchored [[Wiki-link]] autocomplete */}
          {wikiMenu && (
            <div
              style={{ top: wikiMenu.top, left: wikiMenu.left }}
              className="absolute z-30 w-64 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl overflow-hidden"
            >
              <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[var(--cg-ink-muted)] border-b border-[var(--cg-border)]">
                Link para documento ou entidade
              </div>
              {wikiSuggestions.length === 0 ? (
                <div className="px-3 py-2 text-xs text-[var(--cg-ink-muted)]">Nenhuma correspondência.</div>
              ) : (
                <div className="max-h-52 overflow-y-auto">
                  {wikiSuggestions.map((asset, idx) => (
                    <button
                      key={`${asset.kind}_${asset.id}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        insertWikiSuggestion(asset);
                      }}
                      className={`w-full px-2.5 py-1.5 flex items-center gap-2 text-left text-xs ${
                        idx === wikiIndex ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-ink)]' : 'hover:bg-white/[0.04] text-[var(--cg-ink-muted)]'
                      }`}
                    >
                      {asset.kind === 'character' ? (
                        <User className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                      ) : asset.kind === 'location' ? (
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 shrink-0 text-[var(--cg-accent-text)]" />
                      )}
                      <span className="truncate flex-1 font-medium text-[var(--cg-ink)]">{asset.label}</span>
                      <span className="text-[10px] opacity-65 shrink-0">{asset.subtitle}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Caret-anchored /Slash command menu */}
          {slashMenu && slashResults.length > 0 && (
            <div
              style={{ top: slashMenu.top, left: slashMenu.left }}
              className="absolute z-30 w-56 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-2xl max-h-64 overflow-y-auto"
            >
              {slashResults.map((cmd, idx) => {
                const Icon = cmd.icon;
                return (
                  <button
                    key={cmd.type}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      convertActiveBlockType(cmd.type, true);
                    }}
                    className={`w-full px-2.5 py-1.5 flex items-center gap-2 text-left text-xs ${
                      idx === slashIndex ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-ink)]' : 'hover:bg-white/[0.04] text-[var(--cg-ink-muted)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0 text-[var(--cg-accent-text)]" />
                    <span className="flex-1 text-[var(--cg-ink)] font-medium">{cmd.label}</span>
                    {cmd.shortcut && <span className="font-mono text-[10px] opacity-55">{cmd.shortcut}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {/* Document Sheet Container (Continuous vs Fixed-Dimension Paginated Sheets) */}
          <div
            ref={pageSheetContainerRef}
            data-layout-mode={layoutMode}
            style={
              layoutMode === 'pagina'
                ? {
                    minHeight: `${
                      visualPageCount * pageHeightPx +
                      Math.max(0, visualPageCount - 1) * PAGE_GAP_PX
                    }px`,
                  }
                : undefined
            }
            className={
              layoutMode === 'pagina'
                ? `${pageMaxW} mx-auto relative px-6 sm:px-14 pt-10 pb-14`
                : `${pageMaxW} mx-auto rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-xl px-6 sm:px-14 py-10 min-h-[78vh]`
            }
          >
            {layoutMode === 'pagina' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 flex flex-col"
                style={{ gap: `${PAGE_GAP_PX}px` }}
              >
                {Array.from({ length: visualPageCount }).map((_, idx) => (
                  <div
                    key={idx}
                    data-testid={`wordcraft-page-sheet-${idx + 1}`}
                    style={{ height: `${pageHeightPx}px` }}
                    className="w-full shrink-0 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] shadow-xl relative overflow-hidden"
                  >
                    <div className="absolute bottom-3.5 inset-x-8 sm:inset-x-14 flex items-center justify-between text-[10px] font-mono text-[var(--cg-ink-muted)]/60 border-t border-[var(--cg-border)]/40 pt-2">
                      <span className="truncate max-w-[60%]">{title || 'Documento'}</span>
                      <span>
                        Página {idx + 1} de {visualPageCount}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className={layoutMode === 'pagina' ? 'relative z-10' : ''}>
              <input
                type="text"
                value={title}
                onChange={(e) => onChangeTitle(e.target.value)}
                placeholder="Título do documento..."
                aria-label="Título do documento"
                className={`w-full bg-transparent text-2xl sm:text-3xl font-bold text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/40 focus:outline-none mb-1 ${fontCls}`}
              />
              {subtitle && (
                <div className="text-xs text-[var(--cg-ink-muted)] mb-5 pb-3 border-b border-[var(--cg-border)]/60">
                  {subtitle}
                </div>
              )}
              {!subtitle && <div className="mb-5 border-b border-[var(--cg-border)]/40" />}

              {/* Unified Continuous Editable Prose Surface */}
              <div
                ref={editorSurfaceRef}
                contentEditable
                suppressContentEditableWarning
                spellCheck={spellCheckEnabled}
                role="textbox"
                aria-multiline="true"
                aria-label="Corpo contínuo do documento"
                data-testid="wordcraft-continuous-editor"
                onInput={() => {
                  emitBlocksFromDom();
                  inspectCaretAndSelection();
                }}
                onKeyDown={handleSurfaceKeyDown}
                onKeyUp={inspectCaretAndSelection}
                onMouseUp={inspectCaretAndSelection}
                onClick={handleSurfaceClick}
                style={{ fontSize: `${fontSizePx}px`, lineHeight: 1.78 }}
                className={`wc-continuous-surface outline-none min-h-[55vh] text-[var(--cg-ink)] ${fontCls} [&>p]:mb-3 [&>h1]:text-2xl [&>h1]:font-bold [&>h1]:mt-6 [&>h1]:mb-3 [&>h2]:text-xl [&>h2]:font-semibold [&>h2]:mt-5 [&>h2]:mb-2.5 [&>h3]:text-lg [&>h3]:font-semibold [&>h3]:mt-4 [&>h3]:mb-2 [&>blockquote]:border-l-2 [&>blockquote]:border-[var(--cg-accent)] [&>blockquote]:pl-4 [&>blockquote]:italic [&>blockquote]:text-[var(--cg-ink-muted)] [&>blockquote]:my-3 [&>ul]:list-disc [&>ul]:pl-6 [&>ul]:my-2.5 [&>ol]:list-decimal [&>ol]:pl-6 [&>ol]:my-2.5 [&_.wc-callout]:rounded-lg [&_.wc-callout]:border [&_.wc-callout]:border-[var(--cg-border)] [&_.wc-callout]:bg-[var(--cg-surface-soft)] [&_.wc-callout]:px-3.5 [&_.wc-callout]:py-2.5 [&_.wc-callout]:my-3 [&_.wc-code]:rounded-lg [&_.wc-code]:bg-black/30 [&_.wc-code]:p-3 [&_.wc-code]:font-mono [&_.wc-code]:text-sm [&_.wc-code]:my-3 [&_.wc-inline-code]:rounded [&_.wc-inline-code]:bg-white/10 [&_.wc-inline-code]:px-1.5 [&_.wc-inline-code]:py-0.5 [&_.wc-inline-code]:font-mono [&_.wc-inline-code]:text-[0.88em] [&_.wc-divider]:border-t [&_.wc-divider]:border-[var(--cg-border)] [&_.wc-divider]:my-5 [&_.wc-page-break]:my-4 [&_.wc-page-break]:py-1.5 [&_.wc-page-break]:px-3 [&_.wc-page-break]:rounded-md [&_.wc-page-break]:border [&_.wc-page-break]:border-dashed [&_.wc-page-break]:border-[var(--cg-accent)]/40 [&_.wc-page-break]:bg-[var(--cg-accent-soft)]/40 [&_.wc-page-break]:flex [&_.wc-page-break]:items-center [&_.wc-page-break]:justify-between [&_.wc-page-break]:text-[10px] [&_.wc-page-break]:font-mono [&_.wc-page-break]:uppercase [&_.wc-page-break]:tracking-wider [&_.wc-page-break]:text-[var(--cg-accent-text)] [&_.wc-page-break_button]:opacity-70 [&_.wc-page-break_button]:hover:opacity-100 [&_.wc-page-break_button]:px-1.5 [&_.wc-table]:w-full [&_.wc-table]:border-collapse [&_.wc-table]:my-3 [&_.wc-table_th]:border [&_.wc-table_th]:border-[var(--cg-border)] [&_.wc-table_th]:bg-[var(--cg-surface-soft)] [&_.wc-table_th]:px-2.5 [&_.wc-table_th]:py-1.5 [&_.wc-table_td]:border [&_.wc-table_td]:border-[var(--cg-border)] [&_.wc-table_td]:px-2.5 [&_.wc-table_td]:py-1.5 [&_.wc-wikilink]:text-[var(--cg-accent-text)] [&_.wc-wikilink]:font-medium [&_.wc-highlight]:bg-amber-400/30 [&_.wc-highlight]:px-0.5 [&_.wc-highlight]:rounded [&_.wc-task-line]:pl-6 [&_.wc-task-line]:relative [&_.wc-task-line]:my-1.5`}
              />
            </div>
          </div>
        </div>

        {/* Right Marginal Comments Panel */}
        {commentsOpen && (
          <aside className="w-72 shrink-0 border-l border-[var(--cg-border)] bg-[var(--cg-surface)] flex flex-col min-h-0">
            <div className="px-3 py-2.5 border-b border-[var(--cg-border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[var(--cg-accent-text)]" />
                <span className="text-xs font-semibold text-[var(--cg-ink)]">Notas de Revisão</span>
              </div>
              <div className="flex items-center gap-1">
                <select
                  aria-label="Filtrar comentários"
                  value={commentFilter}
                  onChange={(e) => setCommentFilter(e.target.value as 'all' | 'open' | 'resolved')}
                  className="bg-[var(--cg-bg)] border border-[var(--cg-border)] rounded px-1.5 py-0.5 text-[10px] text-[var(--cg-ink)]"
                >
                  <option value="open">Abertas</option>
                  <option value="resolved">Resolvidas</option>
                  <option value="all">Todas</option>
                </select>
                <button
                  type="button"
                  onClick={() => setCommentsOpen(false)}
                  aria-label="Fechar notas de revisão"
                  className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* New comment composer */}
            <div className="p-3 border-b border-[var(--cg-border)] space-y-2 bg-[var(--cg-bg)]/40">
              {draftCommentQuote && (
                <div className="px-2 py-1 rounded border-l-2 border-[var(--cg-accent)] bg-[var(--cg-accent-soft)] text-[11px] italic text-[var(--cg-ink)] line-clamp-2">
                  "{draftCommentQuote}"
                </div>
              )}
              <textarea
                rows={2}
                value={draftCommentText}
                onChange={(e) => setDraftCommentText(e.target.value)}
                placeholder={
                  draftCommentQuote
                    ? 'Escreva seu comentário sobre este trecho...'
                    : 'Adicionar nota marginal ao documento...'
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)] resize-none"
              />
              <div className="flex items-center justify-end gap-1.5">
                {draftCommentQuote && (
                  <button
                    type="button"
                    onClick={() => setDraftCommentQuote('')}
                    className="px-2 py-1 rounded text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                  >
                    Limpar trecho
                  </button>
                )}
                <button
                  type="button"
                  disabled={!draftCommentText.trim()}
                  onClick={submitMarginalComment}
                  className="px-2.5 py-1 rounded bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] disabled:opacity-40 text-white text-[11px] font-medium"
                >
                  Comentar
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {filteredComments.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--cg-ink-muted)]">
                  Selecione um trecho no texto ou escreva acima para registrar revisão.
                </div>
              ) : (
                filteredComments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-lg border p-2.5 space-y-2 text-xs ${
                      c.resolved
                        ? 'border-[var(--cg-border)]/50 bg-[var(--cg-bg)]/40 opacity-65'
                        : 'border-[var(--cg-border)] bg-[var(--cg-bg)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-[11px] text-[var(--cg-ink)]">
                        {c.author || 'Revisor'}
                      </span>
                      <div className="flex items-center gap-1">
                        <AccessibleTooltip content={c.resolved ? 'Reabrir comentário' : 'Marcar como resolvido'} side="top">
                          <button
                            type="button"
                            onClick={() => toggleResolveComment(c.id)}
                            aria-label={c.resolved ? 'Reabrir comentário' : 'Resolver comentário'}
                            className={`p-1 rounded ${
                              c.resolved
                                ? 'text-emerald-400 hover:bg-emerald-500/10'
                                : 'text-[var(--cg-ink-muted)] hover:text-emerald-400 hover:bg-white/[0.06]'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                        <button
                          type="button"
                          onClick={() => deleteComment(c.id)}
                          aria-label="Excluir comentário"
                          className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {c.quote && (
                      <div className="px-2 py-1 rounded border-l-2 border-amber-400/70 bg-amber-400/10 text-[11px] italic text-[var(--cg-ink-muted)]">
                        "{c.quote}"
                      </div>
                    )}

                    <p className="text-[var(--cg-ink)] leading-relaxed">{c.text}</p>

                    {(c.replies || []).length > 0 && (
                      <div className="pl-2.5 border-l border-[var(--cg-border)] space-y-1.5 pt-1">
                        {(c.replies || []).map((rep) => (
                          <div key={rep.id} className="text-[11px]">
                            <span className="font-medium text-[var(--cg-ink)]">{rep.author}: </span>
                            <span className="text-[var(--cg-ink-muted)]">{rep.text}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-1 pt-1">
                      <input
                        type="text"
                        value={replyDrafts[c.id] || ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') submitReply(c.id);
                        }}
                        placeholder="Responder..."
                        className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[11px] text-[var(--cg-ink)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => submitReply(c.id)}
                        aria-label="Enviar resposta"
                        className="p-1 rounded bg-[var(--cg-surface-soft)] hover:bg-[var(--cg-accent)] hover:text-white text-[var(--cg-ink-muted)]"
                      >
                        <Reply className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Status Footer */}
      {showWordCount && (
      <div
        className={`border-t border-[var(--cg-border)] bg-[var(--cg-surface)] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--cg-ink-muted)] transition-opacity duration-200 ${
          focusMode ? 'opacity-20 hover:opacity-100' : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span>{stats.words.toLocaleString('pt-BR')} palavras</span>
          <span>{stats.chars.toLocaleString('pt-BR')} car.</span>
          <span>~{stats.readingMinutes} min leitura</span>
          {layoutMode === 'pagina' && (
            <span className="text-[var(--cg-accent-text)]">
              {visualPageCount} {visualPageCount === 1 ? 'página' : 'páginas'}
            </span>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
