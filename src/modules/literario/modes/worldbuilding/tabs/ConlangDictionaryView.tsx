import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCustomization } from '../../../../../core/contexts/CustomizationProvider';
import { useBufferedEntityDraft } from '../../../../../core/hooks/useBufferedEntityDraft';
import {
  ArrowDownAZ,
  ArrowLeft,
  ArrowRight,
  ArrowUpAZ,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  FileSpreadsheet,
  Keyboard,
  Languages,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Type,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ConlangAffix,
  ConlangCustomColumn,
  ConlangDictionary,
  ConlangEntry,
} from '../../../../../core/types/vault';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import {
  combineAffixesToWord,
  exportConlangToCsv,
  exportConlangToMarkdownTable,
  paginateDictionaryEntries,
  parseCsvToConlangEntries,
  parseMarkdownTableToConlangEntries,
} from '../../../../../shared/utils/literaryLogic';
import { triggerFileDownload } from '../../../../../core/store/vaultDb';
import { AccessibleTooltip } from '../../../../../shared/ui';
import {
  WbBottomSheet,
  WbEditorialRule,
  WbEmptyState,
  WbToolbarIconBtn,
} from '../WorldBuildingPrimitives';
import {
  IPA_DIACRITICS_BAR,
  insertIpaCharAtSelection,
} from '../../../literaryStudioHelpers';
import {
  hasDrawnGlyphs,
  syncUniverseConlangFonts,
} from '../../../../../shared/utils/ttfFontBuilder';
import { ConlangPhonotacticsDrawer } from './ConlangPhonotacticsDrawer';
import { ConlangAlphabetStudioDrawer } from './ConlangAlphabetStudioDrawer';

interface ConlangDictionaryViewProps {
  universeId: string;
  dictionaries: ConlangDictionary[];
  onSaveDictionary: (dict: ConlangDictionary) => void;
  onPatchDictionary?: (
    id: string,
    updater: (current: ConlangDictionary) => ConlangDictionary
  ) => void;
  onDeleteDictionary: (id: string) => void;
  onNotify?: (msg: string) => void;
}

const POS_OPTIONS = [
  'Substantivo',
  'Verbo',
  'Adjetivo',
  'Advérbio',
  'Pronome',
  'Preposição',
  'Conjunção',
  'Expressão',
  'Partícula',
];

type SortField = 'word' | 'pos' | 'translation';
type BuiltinColumnId = 'word' | 'ipa' | 'pos' | 'root' | 'translation' | 'example' | 'notes';

const BUILTIN_COLUMNS: { id: BuiltinColumnId; label: string }[] = [
  { id: 'word', label: 'Palavra / Termo' },
  { id: 'ipa', label: 'IPA' },
  { id: 'pos', label: 'Classe' },
  { id: 'root', label: 'Raiz / Etimologia' },
  { id: 'translation', label: 'Tradução / Significado' },
  { id: 'example', label: 'Exemplo de Uso' },
  { id: 'notes', label: 'Notas' },
];

export function ConlangDictionaryView({
  universeId,
  dictionaries,
  onSaveDictionary,
  onPatchDictionary,
  onDeleteDictionary,
  onNotify,
}: ConlangDictionaryViewProps) {
  const [selectedDictId, setSelectedDictId] = useState<string>(dictionaries[0]?.id || '');
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState('all');
  const [sortField, setSortField] = useState<SortField>('word');
  const [sortAsc, setSortAsc] = useState(true);
  const custom = useCustomization();
  const defaultDictView = custom?.settings.literary?.dictionaryDefaultView || 'tabela';
  const dictPageSize = Math.max(4, Math.min(20, Number(custom?.settings.literary?.dictionaryPageSize ?? 6)));
  const [viewMode, setViewMode] = useState<'tabela' | 'paginas'>(defaultDictView);
  useEffect(() => {
    setViewMode(defaultDictView);
  }, [defaultDictView]);
  const [dictPage, setDictPage] = useState(1);
  const [affixDrawerOpen, setAffixDrawerOpen] = useState(false);
  const [columnsDrawerOpen, setColumnsDrawerOpen] = useState(false);
  const [phonotacticsDrawerOpen, setPhonotacticsDrawerOpen] = useState(false);
  const [alphabetDrawerOpen, setAlphabetDrawerOpen] = useState(false);
  const [ipaBarOpen, setIpaBarOpen] = useState(false);
  const [renamingDict, setRenamingDict] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [newColLabel, setNewColLabel] = useState('');
  const [posCreatorOpen, setPosCreatorOpen] = useState(false);
  const [newPosLabel, setNewPosLabel] = useState('');
  const [pendingPosTarget, setPendingPosTarget] = useState<
    'none' | 'gen' | { entryId: string }
  >('none');
  const lastFocusedInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    syncUniverseConlangFonts(dictionaries);
  }, [dictionaries]);

  const handleInsertIpaSymbol = (char: string) => {
    const el = lastFocusedInputRef.current;
    if (el && el.isConnected && !el.disabled && !el.readOnly) {
      const { nextValue, nextCaret } = insertIpaCharAtSelection(
        el.value,
        el.selectionStart,
        el.selectionEnd,
        char
      );
      const proto =
        el instanceof HTMLTextAreaElement
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) {
        setter.call(el, nextValue);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      el.focus();
      requestAnimationFrame(() => {
        try {
          el.setSelectionRange(nextCaret, nextCaret);
        } catch {
          // ignore non-selectable input types
        }
      });
      return;
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(char);
      onNotify?.(`Símbolo "${char}" copiado. Foque um campo para inserir diretamente.`);
    }
  };

  // Quick combine generator state
  const [genPrefixId, setGenPrefixId] = useState('');
  const [genRootId, setGenRootId] = useState('');
  const [genSuffixId, setGenSuffixId] = useState('');
  const [genTranslation, setGenTranslation] = useState('');
  const [genPos, setGenPos] = useState('Substantivo');

  // New affix form
  const [newAffixKind, setNewAffixKind] = useState<ConlangAffix['kind']>('root');
  const [newAffixForm, setNewAffixForm] = useState('');
  const [newAffixIpa, setNewAffixIpa] = useState('');
  const [newAffixMeaning, setNewAffixMeaning] = useState('');

  const importFileRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<'csv' | 'md'>('csv');
  const dictionariesRef = useRef(dictionaries);
  dictionariesRef.current = dictionaries;

  const activeSource = useMemo(
    () => dictionaries.find((d) => d.id === selectedDictId) || dictionaries[0] || null,
    [dictionaries, selectedDictId]
  );

  const commitDictPatch = useCallback(
    (id: string, updater: (cur: ConlangDictionary) => ConlangDictionary) => {
      if (onPatchDictionary) {
        onPatchDictionary(id, updater);
        return;
      }
      const latest = dictionariesRef.current.find((d) => d.id === id);
      if (latest) onSaveDictionary(updater(latest));
    },
    [onPatchDictionary, onSaveDictionary]
  );

  const {
    draft: active,
    patch: patchDictDraft,
    commitImmediate: commitDictImmediate,
  } = useBufferedEntityDraft<ConlangDictionary>({
    entity: activeSource,
    onCommit: commitDictPatch,
    delayMs: 180,
  });

  const updateActive = (
    updater: (cur: ConlangDictionary) => ConlangDictionary,
    buffered = false
  ) => {
    if (!active) return;
    if (buffered) {
      patchDictDraft(updater(active));
      return;
    }
    commitDictImmediate((cur) => updater(cur));
  };

  const activeWordFontFamily = useMemo(() => {
    const font = active?.alphabetFont;
    if (!font?.applyGlobally || !hasDrawnGlyphs(font)) return undefined;
    return `"${font.fontFamily}", var(--font-editorial, serif)`;
  }, [active?.alphabetFont]);

  const allPosOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushUnique = (val: string) => {
      const trimmed = val.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(trimmed);
    };
    POS_OPTIONS.forEach(pushUnique);
    (active?.customPosOptions || []).forEach(pushUnique);
    (active?.entries || []).forEach((e) => {
      if (e.pos) pushUnique(e.pos);
    });
    return list;
  }, [active?.customPosOptions, active?.entries]);

  const handleAddCustomPos = () => {
    const label = newPosLabel.trim();
    if (!label || !active) return;
    const exists = allPosOptions.some((p) => p.toLowerCase() === label.toLowerCase());
    if (!exists) {
      updateActive((cur) => ({
        ...cur,
        customPosOptions: [...(cur.customPosOptions || []), label],
      }));
    }
    if (pendingPosTarget === 'gen') {
      setGenPos(label);
    } else if (typeof pendingPosTarget === 'object' && pendingPosTarget.entryId) {
      handleUpdateEntry(pendingPosTarget.entryId, { pos: label });
    }
    setNewPosLabel('');
    setPendingPosTarget('none');
    setPosCreatorOpen(false);
    onNotify?.(`Classe gramatical "${label}" adicionada.`);
  };

  const handleRemoveCustomPos = (label: string) => {
    if (!active) return;
    updateActive((cur) => ({
      ...cur,
      customPosOptions: (cur.customPosOptions || []).filter((p) => p !== label),
    }));
  };

  const handleCreateDictionary = () => {
    const now = new Date().toISOString();
    const created: ConlangDictionary = {
      id: generateId('conlang'),
      universeId,
      name: `Idioma ${dictionaries.length + 1}`,
      family: 'Tronco Geral',
      description: '',
      customColumns: [],
      affixes: [],
      entries: [],
      createdAt: now,
      updatedAt: now,
    };
    onSaveDictionary(created);
    setSelectedDictId(created.id);
    onNotify?.('Novo dicionário criado.');
  };

  const handleAddEntry = (preset?: Partial<ConlangEntry>) => {
    if (!active) return;
    const entry: ConlangEntry = {
      id: generateId('wrd'),
      word: preset?.word ?? '',
      ipa: preset?.ipa ?? '',
      pos: preset?.pos ?? 'Substantivo',
      root: preset?.root ?? '',
      translation: preset?.translation ?? '',
      example: preset?.example ?? '',
      notes: preset?.notes ?? '',
      customValues: preset?.customValues ?? {},
      createdAt: new Date().toISOString(),
    };
    updateActive((cur) => ({ ...cur, entries: [entry, ...(cur.entries || [])] }));
  };

  const handleUpdateEntry = (entryId: string, patch: Partial<ConlangEntry>) => {
    updateActive(
      (cur) => ({
        ...cur,
        entries: (cur.entries || []).map((e) => (e.id === entryId ? { ...e, ...patch } : e)),
      }),
      true
    );
  };

  const handleUpdateCustomCell = (entryId: string, colId: string, value: string) => {
    updateActive(
      (cur) => ({
        ...cur,
        entries: (cur.entries || []).map((e) =>
          e.id === entryId
            ? { ...e, customValues: { ...(e.customValues || {}), [colId]: value } }
            : e
        ),
      }),
      true
    );
  };

  const handleDeleteEntry = (entryId: string) => {
    updateActive((cur) => ({
      ...cur,
      entries: (cur.entries || []).filter((e) => e.id !== entryId),
    }));
  };

  const handleAddColumn = () => {
    const label = newColLabel.trim();
    if (!label || !active) return;
    const col: ConlangCustomColumn = { id: generateId('col'), label };
    updateActive((cur) => ({
      ...cur,
      customColumns: [...(cur.customColumns || []), col],
    }));
    setNewColLabel('');
  };

  const handleMoveColumn = (index: number, delta: -1 | 1) => {
    if (!active) return;
    const cols = [...(active.customColumns || [])];
    const target = index + delta;
    if (target < 0 || target >= cols.length) return;
    const [moved] = cols.splice(index, 1);
    cols.splice(target, 0, moved);
    updateActive((cur) => ({ ...cur, customColumns: cols }));
  };

  const handleRemoveColumn = (colId: string) => {
    updateActive((cur) => ({
      ...cur,
      customColumns: (cur.customColumns || []).filter((c) => c.id !== colId),
      entries: (cur.entries || []).map((entry) => {
        if (!entry.customValues || !(colId in entry.customValues)) return entry;
        const { [colId]: _, ...rest } = entry.customValues;
        return { ...entry, customValues: rest };
      }),
    }));
  };

  const hiddenCols = active?.hiddenColumns || [];
  const isBuiltinVisible = (id: BuiltinColumnId) => !hiddenCols.includes(id);

  const handleToggleBuiltinColumn = (id: BuiltinColumnId) => {
    updateActive((cur) => {
      const currentHidden = cur.hiddenColumns || [];
      const nextHidden = currentHidden.includes(id)
        ? currentHidden.filter((c) => c !== id)
        : [...currentHidden, id];
      return { ...cur, hiddenColumns: nextHidden };
    });
  };

  const handleAddAffix = () => {
    const form = newAffixForm.trim();
    if (!form || !active) return;
    const af: ConlangAffix = {
      id: generateId('afx'),
      kind: newAffixKind,
      form,
      ipa: newAffixIpa.trim(),
      meaning: newAffixMeaning.trim(),
    };
    updateActive((cur) => ({ ...cur, affixes: [...(cur.affixes || []), af] }));
    setNewAffixForm('');
    setNewAffixIpa('');
    setNewAffixMeaning('');
  };

  const prefixes = useMemo(
    () => (active?.affixes || []).filter((a) => a.kind === 'prefix'),
    [active]
  );
  const roots = useMemo(
    () => (active?.affixes || []).filter((a) => a.kind === 'root'),
    [active]
  );
  const suffixes = useMemo(
    () => (active?.affixes || []).filter((a) => a.kind === 'suffix'),
    [active]
  );

  const previewCombined = useMemo(() => {
    const pre = prefixes.find((p) => p.id === genPrefixId);
    const rt = roots.find((r) => r.id === genRootId);
    const suf = suffixes.find((s) => s.id === genSuffixId);
    if (!rt) return null;
    const combined = combineAffixesToWord({
      prefix: pre?.form,
      root: rt.form,
      suffix: suf?.form,
    });
    const ipaParts = [pre?.ipa, rt.ipa, suf?.ipa].filter(Boolean).join('');
    const autoMeaning = [pre?.meaning, rt.meaning, suf?.meaning].filter(Boolean).join(' + ');
    return {
      ...combined,
      ipa: ipaParts ? `/${ipaParts.replace(/\//g, '')}/` : '',
      autoMeaning,
    };
  }, [prefixes, roots, suffixes, genPrefixId, genRootId, genSuffixId]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (active?.entries || []).filter((e) => {
      if (posFilter !== 'all' && e.pos !== posFilter) return false;
      if (q) {
        const hay = `${e.word} ${e.ipa} ${e.root} ${e.translation} ${e.example} ${e.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const av = (a[sortField] || '').toLowerCase();
      const bv = (b[sortField] || '').toLowerCase();
      const cmp = av.localeCompare(bv, 'pt-BR');
      return sortAsc ? cmp : -cmp;
    });
  }, [active, query, posFilter, sortField, sortAsc]);

  const paginated = useMemo(
    () => paginateDictionaryEntries(filteredEntries, dictPage, dictPageSize),
    [filteredEntries, dictPage, dictPageSize]
  );

  useEffect(() => {
    setDictPage(1);
  }, [active?.id, query, posFilter]);

  useEffect(() => {
    if (viewMode !== 'paginas') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        setDictPage((p) => Math.max(1, p - 1));
      } else if (e.key === 'ArrowRight') {
        setDictPage((p) => Math.min(paginated.totalPages, p + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, paginated.totalPages]);

  const handleExportCsv = () => {
    if (!active) return;
    const csv = exportConlangToCsv(active);
    const slug = active.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'dicionario';
    triggerFileDownload(`${slug}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify?.('Dicionário exportado em CSV.');
  };

  const handleExportMarkdown = () => {
    if (!active) return;
    const md = exportConlangToMarkdownTable(active);
    const slug = active.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'dicionario';
    triggerFileDownload(`${slug}.md`, md, 'text/markdown;charset=utf-8');
    onNotify?.('Tabela Markdown exportada.');
  };

  const handleImportFile = async (file: File) => {
    if (!active) return;
    const text = await file.text();
    const imported =
      importMode === 'csv'
        ? parseCsvToConlangEntries(text, active.customColumns || [], () => generateId('wrd'))
        : parseMarkdownTableToConlangEntries(text, active.customColumns || [], () => generateId('wrd'));
    if (imported.length === 0) {
      onNotify?.('Nenhuma entrada válida encontrada no arquivo.');
      return;
    }
    updateActive((cur) => ({
      ...cur,
      entries: [...imported, ...(cur.entries || [])],
    }));
    onNotify?.(`${imported.length} palavras importadas!`);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const handleEditEntryInTable = (entryId: string) => {
    setViewMode('tabela');
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLInputElement>(`[data-entry-word-id="${entryId}"]`);
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el.focus();
      }
    });
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortAsc ? (
      <ArrowDownAZ className="w-3 h-3 text-[var(--accent-primary)] shrink-0" />
    ) : (
      <ArrowUpAZ className="w-3 h-3 text-[var(--accent-primary)] shrink-0" />
    );
  };

  const columnsDrawerBody = active ? (
    <div className="p-3.5 space-y-4">
      <div className="flex gap-1.5">
        <input
          type="text"
          value={newColLabel}
          onChange={(e) => setNewColLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAddColumn();
          }}
          placeholder="Ex.: Gênero, Dialeto..."
          className="wb-input-tonal flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70"
        />
        <AccessibleTooltip content="Adicionar coluna personalizada">
          <button
            type="button"
            onClick={handleAddColumn}
            aria-label="Adicionar coluna personalizada"
            className="px-2.5 py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-medium shrink-0 hover:brightness-110 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </AccessibleTooltip>
      </div>

      <div className="space-y-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Colunas Padrão
        </span>
        {BUILTIN_COLUMNS.map((col) => {
          const visible = isBuiltinVisible(col.id);
          return (
            <div
              key={col.id}
              className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--wb-border-hairline)]"
            >
              <span
                className={`text-xs truncate ${
                  visible
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] line-through opacity-60'
                }`}
              >
                {col.label}
              </span>
              <button
                type="button"
                onClick={() => handleToggleBuiltinColumn(col.id)}
                aria-label={visible ? `Remover coluna ${col.label}` : `Restaurar coluna ${col.label}`}
                className={`text-[11px] font-medium px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  visible
                    ? 'text-rose-400 hover:text-rose-300 hover:bg-rose-500/12'
                    : 'text-[var(--accent-primary)] hover:bg-[var(--wb-accent-soft)]'
                }`}
              >
                {visible ? 'Ocultar' : 'Restaurar'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="space-y-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Colunas Extras
        </span>
        {(active.customColumns || []).length === 0 ? (
          <p className="text-[11px] text-[var(--text-secondary)]/80 py-1">
            Nenhuma coluna personalizada criada.
          </p>
        ) : (
          (active.customColumns || []).map((col, idx) => (
            <div
              key={col.id}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--wb-border-hairline)]"
            >
              <input
                type="text"
                value={col.label}
                onChange={(e) =>
                  updateActive((cur) => ({
                    ...cur,
                    customColumns: (cur.customColumns || []).map((c) =>
                      c.id === col.id ? { ...c, label: e.target.value } : c
                    ),
                  }))
                }
                className="flex-1 min-w-0 text-xs bg-transparent text-[var(--text-primary)] focus:outline-none"
              />
              <AccessibleTooltip content="Mover à esquerda">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMoveColumn(idx, -1)}
                  aria-label="Mover coluna à esquerda"
                  className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Mover à direita">
                <button
                  type="button"
                  disabled={idx === (active.customColumns?.length || 0) - 1}
                  onClick={() => handleMoveColumn(idx, 1)}
                  aria-label="Mover coluna à direita"
                  className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowRight className="w-3 h-3" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content={`Remover coluna ${col.label}`}>
                <button
                  type="button"
                  onClick={() => handleRemoveColumn(col.id)}
                  aria-label={`Remover coluna ${col.label}`}
                  className="p-1 rounded text-rose-400 hover:text-rose-300 hover:bg-rose-500/12 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </AccessibleTooltip>
            </div>
          ))
        )}
      </div>

      <div className="pt-2.5 border-t border-[var(--wb-border-hairline)]">
        <button
          type="button"
          onClick={() => {
            setImportMode('md');
            importFileRef.current?.click();
          }}
          className="w-full px-3 py-2 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] hover:border-[var(--wb-accent-ring)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          Importar Tabela Markdown (.md)
        </button>
      </div>
    </div>
  ) : null;

  const affixDrawerBody = active ? (
    <div className="p-3.5 space-y-4">
      {/* Combiner */}
      <div className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] space-y-2.5">
        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Combinador Morfológico
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <select
            aria-label="Prefixo"
            value={genPrefixId}
            onChange={(e) => setGenPrefixId(e.target.value)}
            className="wb-input-tonal px-1.5 py-1.5 text-[11px] rounded-lg text-[var(--text-primary)]"
          >
            <option value="" className="bg-[var(--bg-surface)]">
              Prefixo
            </option>
            {prefixes.map((p) => (
              <option key={p.id} value={p.id} className="bg-[var(--bg-surface)]">
                {p.form}
              </option>
            ))}
          </select>
          <select
            aria-label="Raiz"
            value={genRootId}
            onChange={(e) => setGenRootId(e.target.value)}
            className="wb-input-tonal px-1.5 py-1.5 text-[11px] rounded-lg text-[var(--text-primary)]"
          >
            <option value="" className="bg-[var(--bg-surface)]">
              Raiz*
            </option>
            {roots.map((r) => (
              <option key={r.id} value={r.id} className="bg-[var(--bg-surface)]">
                {r.form}
              </option>
            ))}
          </select>
          <select
            aria-label="Sufixo"
            value={genSuffixId}
            onChange={(e) => setGenSuffixId(e.target.value)}
            className="wb-input-tonal px-1.5 py-1.5 text-[11px] rounded-lg text-[var(--text-primary)]"
          >
            <option value="" className="bg-[var(--bg-surface)]">
              Sufixo
            </option>
            {suffixes.map((s) => (
              <option key={s.id} value={s.id} className="bg-[var(--bg-surface)]">
                {s.form}
              </option>
            ))}
          </select>
        </div>

        {previewCombined && (
          <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--wb-accent-ring)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-editorial text-base font-bold text-[var(--text-primary)]">
                {previewCombined.word}
              </span>
              {previewCombined.ipa && (
                <span className="text-[11px] font-mono text-[var(--accent-primary)]">
                  {previewCombined.ipa}
                </span>
              )}
            </div>
            <div className="text-[10px] text-[var(--text-secondary)]">
              {previewCombined.etymology}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={genPos}
                onChange={(e) => {
                  if (e.target.value === '__create_new__') {
                    setPendingPosTarget('gen');
                    setPosCreatorOpen(true);
                    return;
                  }
                  setGenPos(e.target.value);
                }}
                aria-label="Classe gramatical da palavra combinada"
                className="wb-input-tonal px-2 py-1 text-[11px] rounded-lg text-[var(--text-primary)]"
              >
                {allPosOptions.map((p) => (
                  <option key={p} value={p} className="bg-[var(--bg-surface)]">
                    {p}
                  </option>
                ))}
                <option value="__create_new__" className="bg-[var(--bg-surface)]">
                  + Novo tipo de palavra...
                </option>
              </select>
              <input
                type="text"
                value={genTranslation}
                onChange={(e) => setGenTranslation(e.target.value)}
                placeholder={previewCombined.autoMeaning || 'Tradução...'}
                className="wb-input-tonal px-2 py-1 text-[11px] rounded-lg text-[var(--text-primary)]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                handleAddEntry({
                  word: previewCombined.word,
                  ipa: previewCombined.ipa,
                  pos: genPos,
                  root: previewCombined.etymology,
                  translation: genTranslation.trim() || previewCombined.autoMeaning,
                });
                setGenTranslation('');
                onNotify?.(`"${previewCombined.word}" inserida na tabela.`);
              }}
              className="w-full py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-[11px] font-semibold hover:brightness-110 transition cursor-pointer"
            >
              Inserir na Tabela
            </button>
          </div>
        )}
      </div>

      {/* Add Morpheme */}
      <div className="space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          Cadastrar Morfema
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(['prefix', 'root', 'suffix'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setNewAffixKind(k)}
              className={`py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                newAffixKind === k
                  ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border-[var(--wb-accent-ring)]'
                  : 'bg-[var(--bg-app)] border-[var(--wb-border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {k === 'prefix' ? 'Prefixo' : k === 'root' ? 'Raiz' : 'Sufixo'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            value={newAffixForm}
            onChange={(e) => setNewAffixForm(e.target.value)}
            placeholder="Forma (ex: vel-)"
            className="wb-input-tonal px-2.5 py-1.5 text-xs rounded-lg text-[var(--text-primary)]"
          />
          <input
            type="text"
            value={newAffixIpa}
            onChange={(e) => setNewAffixIpa(e.target.value)}
            placeholder="IPA (ex: vel)"
            className="wb-input-tonal px-2.5 py-1.5 text-xs font-mono rounded-lg text-[var(--text-primary)]"
          />
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={newAffixMeaning}
            onChange={(e) => setNewAffixMeaning(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddAffix();
            }}
            placeholder="Significado..."
            className="wb-input-tonal flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg text-[var(--text-primary)]"
          />
          <button
            type="button"
            onClick={handleAddAffix}
            className="px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-medium shrink-0 hover:brightness-110 transition cursor-pointer"
          >
            Salvar
          </button>
        </div>
      </div>

      {/* Saved Affixes List */}
      <div className="space-y-1.5">
        {(active.affixes || []).map((af) => (
          <div
            key={af.id}
            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] text-[11px]"
          >
            <div className="min-w-0 truncate">
              <span className="font-mono text-[9px] uppercase text-[var(--accent-primary)] mr-1.5">
                {af.kind === 'prefix' ? 'PRE' : af.kind === 'root' ? 'RAIZ' : 'SUF'}
              </span>
              <span className="font-semibold text-[var(--text-primary)]">{af.form}</span>
              {af.meaning && (
                <span className="text-[var(--text-secondary)] ml-1.5">— {af.meaning}</span>
              )}
            </div>
            <AccessibleTooltip content={`Remover afixo ${af.form}`}>
              <button
                type="button"
                onClick={() =>
                  updateActive((cur) => ({
                    ...cur,
                    affixes: (cur.affixes || []).filter((x) => x.id !== af.id),
                  }))
                }
                aria-label={`Remover afixo ${af.form}`}
                className="p-0.5 rounded text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </AccessibleTooltip>
          </div>
        ))}
      </div>
    </div>
  ) : null;

  return (
    <div
      className="flex flex-col h-full min-h-0 bg-transparent relative"
      onFocusCapture={(e) => {
        if (
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement
        ) {
          if (e.target.type !== 'file' && e.target.type !== 'checkbox') {
            lastFocusedInputRef.current = e.target;
          }
        }
      }}
    >
      <input
        ref={importFileRef}
        type="file"
        accept={importMode === 'csv' ? '.csv,.txt' : '.md,.txt'}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportFile(f);
          e.target.value = '';
        }}
      />

      {/* Compact Icon-First Studio Toolbar */}
      <div className="px-3 sm:px-4 py-2 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
            <Languages className="w-4 h-4" />
          </span>

          {renamingDict && active ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={active.name}
                onChange={(e) => updateActive((cur) => ({ ...cur, name: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') setRenamingDict(false);
                }}
                aria-label="Nome do idioma"
                className="wb-input-tonal w-40 px-2.5 py-1 text-xs font-semibold rounded-lg text-[var(--text-primary)]"
              />
              <AccessibleTooltip content="Concluir renomeação">
                <button
                  type="button"
                  onClick={() => setRenamingDict(false)}
                  aria-label="Concluir renomeação"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>
          ) : dictionaries.length > 0 ? (
            <>
              <select
                aria-label="Selecionar idioma ou dialeto"
                value={active?.id || ''}
                onChange={(e) => setSelectedDictId(e.target.value)}
                className="wb-input-tonal px-2.5 py-1.5 text-xs font-semibold rounded-xl text-[var(--text-primary)] max-w-[170px] sm:max-w-[220px] truncate"
              >
                {dictionaries.map((d) => (
                  <option key={d.id} value={d.id} className="bg-[var(--bg-surface)]">
                    {d.name} ({d.entries.length})
                  </option>
                ))}
              </select>
              {active && (
                <WbToolbarIconBtn
                  label="Renomear idioma"
                  onClick={() => setRenamingDict(true)}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </WbToolbarIconBtn>
              )}
            </>
          ) : (
            <span className="font-editorial text-sm font-semibold text-[var(--text-primary)]">
              Dicionário Conlang
            </span>
          )}

          <WbToolbarIconBtn
            label="Criar novo idioma ou dialeto"
            variant="secondary"
            onClick={handleCreateDictionary}
          >
            <Plus className="w-3.5 h-3.5" />
          </WbToolbarIconBtn>
        </div>

        {active && (
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Search & POS Filter */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar termo..."
                aria-label="Buscar palavra no dicionário"
                className="wb-input-tonal w-32 sm:w-44 pl-8 pr-2.5 py-1.5 text-xs rounded-xl text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/75"
              />
            </div>

            <div className="flex items-center gap-1">
              <select
                aria-label="Filtrar por classe gramatical"
                value={posFilter}
                onChange={(e) => setPosFilter(e.target.value)}
                className="wb-input-tonal px-2.5 py-1.5 text-xs rounded-xl text-[var(--text-primary)] max-w-[130px]"
              >
                <option value="all" className="bg-[var(--bg-surface)]">
                  Todas classes
                </option>
                {allPosOptions.map((p) => (
                  <option key={p} value={p} className="bg-[var(--bg-surface)]">
                    {p}
                  </option>
                ))}
              </select>
              <AccessibleTooltip content="Gerenciar ou criar tipos de palavras" side="bottom">
                <button
                  type="button"
                  aria-label="Criar novo tipo de palavra"
                  onClick={() => {
                    setPendingPosTarget('none');
                    setPosCreatorOpen((v) => !v);
                  }}
                  className={`w-7 h-7 inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                    posCreatorOpen
                      ? 'border-[var(--accent-primary)] bg-[var(--wb-accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--wb-border-hairline)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>

            {/* Icon-First Segmented Mode Toggle: Tabela / Páginas */}
            <div
              role="tablist"
              aria-label="Modo de exibição do dicionário"
              className="flex items-center gap-0.5 p-0.5 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] shrink-0"
            >
              <AccessibleTooltip content="Visualização em Tabela" side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'tabela'}
                  aria-label="Visualização em Tabela"
                  onClick={() => setViewMode('tabela')}
                  className={`inline-flex items-center justify-center w-8 h-7 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === 'tabela'
                      ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Visualização em Páginas (Livro)" side="bottom">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'paginas'}
                  aria-label="Visualização em Páginas"
                  onClick={() => setViewMode('paginas')}
                  className={`inline-flex items-center justify-center w-8 h-7 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === 'paginas'
                      ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>

            <WbToolbarIconBtn
              label="Barra IPA e Diacríticos"
              active={ipaBarOpen}
              variant="secondary"
              onClick={() => setIpaBarOpen((v) => !v)}
            >
              <Keyboard className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>

            <WbToolbarIconBtn
              label="Gerador Fonotático de Palavras"
              active={phonotacticsDrawerOpen}
              variant="secondary"
              onClick={() => {
                setPhonotacticsDrawerOpen((v) => !v);
                setAlphabetDrawerOpen(false);
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>

            <WbToolbarIconBtn
              label="Alfabeto & Fonte (.TTF)"
              active={alphabetDrawerOpen}
              variant="secondary"
              onClick={() => {
                setAlphabetDrawerOpen((v) => !v);
                setPhonotacticsDrawerOpen(false);
              }}
            >
              <Type className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>

            <WbToolbarIconBtn
              label="Raízes e Afixos"
              active={affixDrawerOpen}
              variant="secondary"
              onClick={() => {
                setAffixDrawerOpen((v) => !v);
                setColumnsDrawerOpen(false);
              }}
            >
              <Wand2 className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>

            <WbToolbarIconBtn
              label="Gerenciar Colunas"
              active={columnsDrawerOpen}
              variant="secondary"
              onClick={() => {
                setColumnsDrawerOpen((v) => !v);
                setAffixDrawerOpen(false);
              }}
            >
              <Columns3 className="w-3.5 h-3.5" />
            </WbToolbarIconBtn>

            <div className="relative">
              <WbToolbarIconBtn
                label="Importar, exportar ou gerenciar idioma"
                active={moreMenuOpen}
                variant="secondary"
                onClick={() => setMoreMenuOpen((v) => !v)}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </WbToolbarIconBtn>
              {moreMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 z-30 w-48 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] p-1 space-y-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setImportMode('csv');
                      importFileRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--hover-tint)] text-left cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>Importar .CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handleExportCsv();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--hover-tint)] text-left cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>Exportar .CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handleExportMarkdown();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--hover-tint)] text-left cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>Exportar Markdown</span>
                  </button>
                  {dictionaries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onDeleteDictionary(active.id);
                        setSelectedDictId('');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-400 hover:bg-rose-500/12 text-left cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir idioma</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <AccessibleTooltip content="Adicionar nova palavra ao dicionário" side="bottom">
              <button
                type="button"
                onClick={() => handleAddEntry()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 shadow-sm whitespace-nowrap shrink-0 transition cursor-pointer active:scale-[0.97]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Palavra</span>
              </button>
            </AccessibleTooltip>
          </div>
        )}
      </div>

      {/* Collapsible IPA & Diacritics Quick-Insert Bar */}
      {active && ipaBarOpen && (
        <div
          aria-label="Barra rápida de símbolos IPA e diacríticos"
          className="px-3 sm:px-4 py-1.5 border-b border-[var(--wb-border-hairline)] bg-[var(--bg-surface-elevated)]/90 flex items-center gap-1 overflow-x-auto odira-scroll shrink-0"
        >
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] mr-1 shrink-0">
            IPA
          </span>
          {IPA_DIACRITICS_BAR.map((item) => (
            <AccessibleTooltip key={item.char} content={item.label} side="bottom">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleInsertIpaSymbol(item.char)}
                aria-label={`Inserir ${item.label} (${item.char})`}
                className="min-w-[28px] h-7 px-1.5 rounded-lg border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] hover:border-[var(--wb-accent-ring)] hover:bg-[var(--wb-accent-soft)] text-xs font-mono font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] shrink-0 transition cursor-pointer active:scale-[0.95]"
              >
                {item.char}
              </button>
            </AccessibleTooltip>
          ))}
        </div>
      )}

      {/* Main content */}
      {!active ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <WbEmptyState
            icon={<Languages className="w-7 h-7" />}
            title="Dicionário de Idiomas"
            action={
              <button
                type="button"
                onClick={handleCreateDictionary}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Criar primeiro idioma</span>
              </button>
            }
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex overflow-hidden relative">
          {viewMode === 'paginas' ? (
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 pb-24 flex flex-col items-center">
              <div className="wb-surface-card w-full max-w-3xl flex-1 flex flex-col rounded-2xl overflow-hidden">
                {/* Editorial Dictionary Page Header with Guide Words */}
                <div className="px-6 sm:px-8 pt-5 pb-4 bg-[var(--wb-surface-layer)]">
                  <div className="flex items-baseline justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                        {active.name}
                      </div>
                      {paginated.items.length > 0 && (
                        <div className="mt-1 text-base sm:text-lg font-editorial font-bold text-[var(--text-primary)] truncate">
                          {paginated.items[0]?.word || '—'}
                          {paginated.items.length > 1
                            ? ` — ${paginated.items[paginated.items.length - 1]?.word || '—'}`
                            : ''}
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                      p. {paginated.page} / {paginated.totalPages}
                    </div>
                  </div>
                  <div className="mt-3 h-px w-full bg-gradient-to-r from-[var(--wb-accent-ring)] via-[var(--wb-accent-ring)]/40 to-transparent" />
                </div>

                {/* Dictionary Entries List */}
                <div className="flex-1 px-6 sm:px-8 py-5 divide-y divide-[var(--wb-border-hairline)]">
                  {paginated.items.length === 0 ? (
                    <WbEmptyState
                      icon={<BookOpen className="w-7 h-7" />}
                      title="Nenhum verbete nesta página"
                      action={
                        <button
                          type="button"
                          onClick={() => handleAddEntry()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 text-xs font-semibold shadow-sm transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar palavra</span>
                        </button>
                      }
                    />
                  ) : (
                    paginated.items.map((entry, idx) => {
                      const entryNumber = paginated.startIndex + idx + 1;
                      const customEntries = (active.customColumns || [])
                        .map((col) => ({
                          id: col.id,
                          label: col.label,
                          value: entry.customValues?.[col.id] || '',
                        }))
                        .filter((c) => c.value.trim().length > 0);
                      return (
                        <article
                          key={entry.id}
                          className="group/entry py-4 first:pt-1 last:pb-1 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                            <h3
                              className="font-editorial text-xl font-bold text-[var(--text-primary)] tracking-tight"
                              style={activeWordFontFamily ? { fontFamily: activeWordFontFamily } : undefined}
                            >
                              {entry.word || '(Sem termo)'}
                            </h3>
                            {entry.ipa && (
                              <span className="font-mono text-xs text-[var(--accent-primary)]">
                                {entry.ipa.startsWith('/') ? entry.ipa : `/${entry.ipa}/`}
                              </span>
                            )}
                            {entry.pos && (
                              <span className="text-xs italic text-[var(--text-secondary)]">
                                {entry.pos.toLowerCase()}.
                              </span>
                            )}
                            {entry.root && (
                              <span className="text-[11px] text-[var(--text-secondary)]">
                                [raiz: <span className="font-mono">{entry.root}</span>]
                              </span>
                            )}

                            <div className="ml-auto flex items-center gap-1">
                              <span className="text-[10px] font-mono tabular-nums text-[var(--text-secondary)]/60 mr-1">
                                #{entryNumber}
                              </span>
                              <AccessibleTooltip content="Editar verbete na tabela">
                                <button
                                  type="button"
                                  onClick={() => handleEditEntryInTable(entry.id)}
                                  aria-label={`Editar ${entry.word || 'verbete'} na tabela`}
                                  className="p-1 rounded-lg opacity-100 md:opacity-0 md:group-hover/entry:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-[var(--wb-accent-soft)] transition-all cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </AccessibleTooltip>
                              <AccessibleTooltip content="Excluir verbete">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEntry(entry.id)}
                                  aria-label={`Excluir ${entry.word || 'verbete'}`}
                                  className="p-1 rounded-lg opacity-100 md:opacity-0 md:group-hover/entry:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </AccessibleTooltip>
                            </div>
                          </div>

                          <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                            {entry.translation || (
                              <span className="italic text-[var(--text-secondary)]">
                                Sem tradução registrada.
                              </span>
                            )}
                          </p>

                          {entry.example && (
                            <p className="text-xs italic text-[var(--text-secondary)] pl-3 border-l-2 border-[var(--wb-accent-ring)]">
                              “{entry.example}”
                            </p>
                          )}

                          {entry.notes && (
                            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                              <span className="font-semibold not-italic text-[var(--text-primary)]/85">
                                Nota:
                              </span>{' '}
                              {entry.notes}
                            </p>
                          )}

                          {customEntries.length > 0 && (
                            <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                              {customEntries.map((cf) => (
                                <span key={cf.id}>
                                  <strong className="font-medium text-[var(--text-primary)]">
                                    {cf.label}:
                                  </strong>{' '}
                                  {cf.value}
                                </span>
                              ))}
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>

                {paginated.items.length > 0 && (
                  <div className="px-6 sm:px-8">
                    <WbEditorialRule className="my-1" />
                  </div>
                )}

                {/* Page-Turning Footer */}
                <div className="px-6 sm:px-8 py-3 bg-[var(--wb-surface-layer)]/60 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={paginated.page <= 1}
                    onClick={() => setDictPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--wb-accent-ring)] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Anterior</span>
                  </button>

                  <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                    {filteredEntries.length === 0
                      ? '0 verbetes'
                      : `${paginated.startIndex + 1}–${paginated.endIndex} de ${filteredEntries.length} verbetes`}
                  </span>

                  <button
                    type="button"
                    disabled={paginated.page >= paginated.totalPages}
                    onClick={() => setDictPage((p) => Math.min(paginated.totalPages, p + 1))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--wb-accent-ring)] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Spreadsheet Table */
            <div className="flex-1 overflow-auto pb-20">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-20 bg-[var(--bg-surface)] border-b border-[var(--wb-border-hairline)] text-[11px] text-[var(--text-secondary)]">
                  <tr>
                    {isBuiltinVisible('word') && (
                      <th className="sticky left-0 z-30 bg-[var(--bg-surface)] border-r border-[var(--wb-border-hairline)] text-left px-2.5 py-2.5 font-semibold min-w-[140px] group/col">
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleSort('word')}
                            className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] truncate cursor-pointer"
                          >
                            <span>Palavra / Termo</span>
                            {renderSortIcon('word')}
                          </button>
                          <AccessibleTooltip content="Ocultar coluna Palavra / Termo">
                            <button
                              type="button"
                              onClick={() => handleToggleBuiltinColumn('word')}
                              aria-label="Ocultar coluna Palavra / Termo"
                              className="p-0.5 rounded opacity-100 md:opacity-0 md:group-hover/col:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </th>
                    )}
                    {isBuiltinVisible('ipa') && (
                      <th className="text-left px-2.5 py-2.5 font-semibold min-w-[110px] group/col">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate">IPA</span>
                          <AccessibleTooltip content="Ocultar coluna IPA">
                            <button
                              type="button"
                              onClick={() => handleToggleBuiltinColumn('ipa')}
                              aria-label="Ocultar coluna IPA"
                              className="p-0.5 rounded opacity-100 md:opacity-0 md:group-hover/col:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </th>
                    )}
                    {isBuiltinVisible('pos') && (
                      <th className="text-left px-2.5 py-2.5 font-semibold min-w-[125px] group/col">
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleSort('pos')}
                            className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] truncate cursor-pointer"
                          >
                            <span>Classe</span>
                            {renderSortIcon('pos')}
                          </button>
                          <AccessibleTooltip content="Ocultar coluna Classe">
                            <button
                              type="button"
                              onClick={() => handleToggleBuiltinColumn('pos')}
                              aria-label="Ocultar coluna Classe"
                              className="p-0.5 rounded opacity-100 md:opacity-0 md:group-hover/col:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </th>
                    )}
                    {isBuiltinVisible('root') && (
                      <th className="text-left px-2.5 py-2.5 font-semibold min-w-[130px] group/col">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate">Raiz / Etimologia</span>
                          <AccessibleTooltip content="Ocultar coluna Raiz / Etimologia">
                            <button
                              type="button"
                              onClick={() => handleToggleBuiltinColumn('root')}
                              aria-label="Ocultar coluna Raiz / Etimologia"
                              className="p-0.5 rounded opacity-100 md:opacity-0 md:group-hover/col:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </th>
                    )}
                    {isBuiltinVisible('translation') && (
                      <th className="text-left px-2.5 py-2.5 font-semibold min-w-[170px] group/col">
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleSort('translation')}
                            className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] truncate cursor-pointer"
                          >
                            <span>Tradução / Significado</span>
                            {renderSortIcon('translation')}
                          </button>
                          <AccessibleTooltip content="Ocultar coluna Tradução / Significado">
                            <button
                              type="button"
                              onClick={() => handleToggleBuiltinColumn('translation')}
                              aria-label="Ocultar coluna Tradução / Significado"
                              className="p-0.5 rounded opacity-100 md:opacity-0 md:group-hover/col:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </th>
                    )}
                    {isBuiltinVisible('example') && (
                      <th className="text-left px-2.5 py-2.5 font-semibold min-w-[180px] group/col">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate">Exemplo de Uso</span>
                          <AccessibleTooltip content="Ocultar coluna Exemplo de Uso">
                            <button
                              type="button"
                              onClick={() => handleToggleBuiltinColumn('example')}
                              aria-label="Ocultar coluna Exemplo de Uso"
                              className="p-0.5 rounded opacity-100 md:opacity-0 md:group-hover/col:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </th>
                    )}
                    {isBuiltinVisible('notes') && (
                      <th className="text-left px-2.5 py-2.5 font-semibold min-w-[150px] group/col">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate">Notas</span>
                          <AccessibleTooltip content="Ocultar coluna Notas">
                            <button
                              type="button"
                              onClick={() => handleToggleBuiltinColumn('notes')}
                              aria-label="Ocultar coluna Notas"
                              className="p-0.5 rounded opacity-100 md:opacity-0 md:group-hover/col:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </th>
                    )}
                    {(active.customColumns || []).map((col) => (
                      <th
                        key={col.id}
                        className="text-left px-2.5 py-2.5 font-semibold min-w-[130px] group/col"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate">{col.label}</span>
                          <AccessibleTooltip content={`Remover coluna ${col.label}`}>
                            <button
                              type="button"
                              onClick={() => handleRemoveColumn(col.id)}
                              aria-label={`Remover coluna ${col.label}`}
                              className="p-0.5 rounded opacity-100 md:opacity-0 md:group-hover/col:opacity-100 focus-visible:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </AccessibleTooltip>
                        </div>
                      </th>
                    ))}
                    <th className="w-9 px-2 py-2.5" aria-label="Ações" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--wb-border-hairline)]">
                  {filteredEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[var(--hover-tint)] group transition-colors">
                      {isBuiltinVisible('word') && (
                        <td className="sticky left-0 z-10 bg-[var(--bg-surface)] border-r border-[var(--wb-border-hairline)] p-1">
                          <input
                            type="text"
                            data-entry-word-id={entry.id}
                            value={entry.word}
                            onChange={(e) => handleUpdateEntry(entry.id, { word: e.target.value })}
                            placeholder="termo"
                            style={activeWordFontFamily ? { fontFamily: activeWordFontFamily } : undefined}
                            className="w-full px-2 py-1 rounded-md bg-transparent focus:bg-[var(--bg-app)] border border-transparent focus:border-[var(--accent-primary)] font-semibold text-[var(--text-primary)] focus:outline-none"
                          />
                        </td>
                      )}
                      {isBuiltinVisible('ipa') && (
                        <td className="p-1">
                          <input
                            type="text"
                            value={entry.ipa}
                            onChange={(e) => handleUpdateEntry(entry.id, { ipa: e.target.value })}
                            placeholder="/.../"
                            className="w-full px-2 py-1 rounded-md bg-transparent focus:bg-[var(--bg-surface)] border border-transparent focus:border-[var(--accent-primary)] font-mono text-[11px] text-[var(--text-secondary)] focus:text-[var(--text-primary)] focus:outline-none"
                          />
                        </td>
                      )}
                      {isBuiltinVisible('pos') && (
                        <td className="p-1">
                          <select
                            value={entry.pos}
                            onChange={(e) => {
                              if (e.target.value === '__create_new__') {
                                setPendingPosTarget({ entryId: entry.id });
                                setPosCreatorOpen(true);
                                return;
                              }
                              handleUpdateEntry(entry.id, { pos: e.target.value });
                            }}
                            aria-label={`Classe gramatical de ${entry.word || 'palavra'}`}
                            className="w-full px-1.5 py-1 rounded-md bg-transparent focus:bg-[var(--bg-surface)] border border-transparent focus:border-[var(--accent-primary)] text-[var(--text-primary)] focus:outline-none"
                          >
                            {allPosOptions.map((p) => (
                              <option key={p} value={p} className="bg-[var(--bg-surface)]">
                                {p}
                              </option>
                            ))}
                            <option value="__create_new__" className="bg-[var(--bg-surface)]">
                              + Novo tipo de palavra...
                            </option>
                          </select>
                        </td>
                      )}
                      {isBuiltinVisible('root') && (
                        <td className="p-1">
                          <input
                            type="text"
                            value={entry.root}
                            onChange={(e) => handleUpdateEntry(entry.id, { root: e.target.value })}
                            placeholder="raiz..."
                            className="w-full px-2 py-1 rounded-md bg-transparent focus:bg-[var(--bg-surface)] border border-transparent focus:border-[var(--accent-primary)] text-[var(--text-primary)] focus:outline-none"
                          />
                        </td>
                      )}
                      {isBuiltinVisible('translation') && (
                        <td className="p-1">
                          <input
                            type="text"
                            value={entry.translation}
                            onChange={(e) =>
                              handleUpdateEntry(entry.id, { translation: e.target.value })
                            }
                            placeholder="significado..."
                            className="w-full px-2 py-1 rounded-md bg-transparent focus:bg-[var(--bg-surface)] border border-transparent focus:border-[var(--accent-primary)] text-[var(--text-primary)] focus:outline-none"
                          />
                        </td>
                      )}
                      {isBuiltinVisible('example') && (
                        <td className="p-1">
                          <input
                            type="text"
                            value={entry.example}
                            onChange={(e) => handleUpdateEntry(entry.id, { example: e.target.value })}
                            placeholder="frase exemplo..."
                            className="w-full px-2 py-1 rounded-md bg-transparent focus:bg-[var(--bg-surface)] border border-transparent focus:border-[var(--accent-primary)] italic text-[var(--text-primary)] focus:outline-none"
                          />
                        </td>
                      )}
                      {isBuiltinVisible('notes') && (
                        <td className="p-1">
                          <input
                            type="text"
                            value={entry.notes}
                            onChange={(e) => handleUpdateEntry(entry.id, { notes: e.target.value })}
                            placeholder="notas..."
                            className="w-full px-2 py-1 rounded-md bg-transparent focus:bg-[var(--bg-surface)] border border-transparent focus:border-[var(--accent-primary)] text-[var(--text-secondary)] focus:text-[var(--text-primary)] focus:outline-none"
                          />
                        </td>
                      )}
                      {(active.customColumns || []).map((col) => (
                        <td key={col.id} className="p-1">
                          <input
                            type="text"
                            value={entry.customValues?.[col.id] || ''}
                            onChange={(e) =>
                              handleUpdateCustomCell(entry.id, col.id, e.target.value)
                            }
                            placeholder="..."
                            className="w-full px-2 py-1 rounded-md bg-transparent focus:bg-[var(--bg-surface)] border border-transparent focus:border-[var(--accent-primary)] text-[var(--text-primary)] focus:outline-none"
                          />
                        </td>
                      ))}
                      <td className="p-1 text-center">
                        <AccessibleTooltip content="Remover palavra">
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(entry.id)}
                            aria-label={`Remover ${entry.word || 'palavra'}`}
                            className="opacity-100 md:opacity-35 md:group-hover:opacity-100 focus-visible:opacity-100 p-1 rounded-md text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/12 transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                      </td>
                    </tr>
                  ))}

                  {filteredEntries.length === 0 && (
                    <tr>
                      <td
                        colSpan={
                          1 +
                          BUILTIN_COLUMNS.filter((c) => isBuiltinVisible(c.id)).length +
                          (active.customColumns?.length || 0)
                        }
                        className="p-6"
                      >
                        <WbEmptyState
                          icon={<Languages className="w-7 h-7" />}
                          title={
                            (active.entries || []).length === 0
                              ? 'Seu léxico ainda está em branco'
                              : 'Nenhuma palavra encontrada'
                          }
                          action={
                            <button
                              type="button"
                              onClick={() => handleAddEntry()}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 text-xs font-semibold shadow-sm transition cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Adicionar palavra</span>
                            </button>
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Desktop Slide-over Columns Customizer Drawer */}
          {columnsDrawerOpen && (
            <aside className="hidden md:flex flex-col w-72 shrink-0 border-l border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] overflow-y-auto">
              <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--wb-border-hairline)] shrink-0">
                <span className="font-editorial text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Columns3 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Colunas
                </span>
                <AccessibleTooltip content="Fechar painel de colunas">
                  <button
                    type="button"
                    onClick={() => setColumnsDrawerOpen(false)}
                    aria-label="Fechar painel de colunas"
                    className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
              <div className="flex-1 overflow-y-auto">{columnsDrawerBody}</div>
            </aside>
          )}

          {/* Desktop Slide-over Roots & Affixes Generator Drawer */}
          {affixDrawerOpen && (
            <aside className="hidden md:flex flex-col w-80 shrink-0 border-l border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] overflow-y-auto">
              <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--wb-border-hairline)] shrink-0">
                <span className="font-editorial text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Raízes & Afixos
                </span>
                <AccessibleTooltip content="Fechar gerador de afixos">
                  <button
                    type="button"
                    onClick={() => setAffixDrawerOpen(false)}
                    aria-label="Fechar gerador de afixos"
                    className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </AccessibleTooltip>
              </div>
              <div className="flex-1 overflow-y-auto">{affixDrawerBody}</div>
            </aside>
          )}

          {/* Mobile Bottom Sheets (< md) */}
          <div className="md:hidden">
            <WbBottomSheet
              open={columnsDrawerOpen}
              onClose={() => setColumnsDrawerOpen(false)}
              title="Colunas do Dicionário"
              subtitle={active.name}
            >
              {columnsDrawerBody}
            </WbBottomSheet>
            <WbBottomSheet
              open={affixDrawerOpen}
              onClose={() => setAffixDrawerOpen(false)}
              title="Raízes & Afixos"
              subtitle={active.name}
            >
              {affixDrawerBody}
            </WbBottomSheet>
          </div>
        </div>
      )}

      {active && (
        <>
          <ConlangPhonotacticsDrawer
            open={phonotacticsDrawerOpen}
            onClose={() => setPhonotacticsDrawerOpen(false)}
            dictionary={active}
            posOptions={allPosOptions}
            onUpdateDictionary={updateActive}
            onNotify={onNotify}
          />
          <WbBottomSheet
            open={posCreatorOpen}
            onClose={() => {
              setPosCreatorOpen(false);
              setPendingPosTarget('none');
            }}
            title="Tipos de Palavras (Classes Gramaticais)"
            subtitle={`Crie classes personalizadas para ${active.name} (ex: Honorífico, Classificador, Ideofone).`}
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newPosLabel}
                  onChange={(e) => setNewPosLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddCustomPos();
                  }}
                  placeholder="Nome da nova classe gramatical..."
                  aria-label="Nome da nova classe gramatical"
                  autoFocus
                  className="wb-input-tonal flex-1 px-3 py-2 rounded-xl text-xs text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomPos}
                  disabled={!newPosLabel.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar</span>
                </button>
              </div>

              {(active.customPosOptions || []).length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Classes personalizadas deste idioma
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(active.customPosOptions || []).map((pos) => (
                      <span
                        key={pos}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--wb-border-hairline)] bg-[var(--bg-app)] text-xs text-[var(--text-primary)]"
                      >
                        <span>{pos}</span>
                        <AccessibleTooltip content={`Remover "${pos}"`}>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomPos(pos)}
                            aria-label={`Remover classe ${pos}`}
                            className="text-[var(--text-secondary)] hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </AccessibleTooltip>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </WbBottomSheet>
          <ConlangAlphabetStudioDrawer
            open={alphabetDrawerOpen}
            onClose={() => setAlphabetDrawerOpen(false)}
            dictionary={active}
            onUpdateDictionary={updateActive}
            onNotify={onNotify}
          />
        </>
      )}
    </div>
  );
}
