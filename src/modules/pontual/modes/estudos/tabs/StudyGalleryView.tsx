import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckSquare,
  Code2,
  Copy,
  FileDown,
  FileText,
  Heading2,
  Image as ImageIcon,
  LayoutGrid,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Palette,
  Pin,
  Plus,
  Quote,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  STUDY_STATUS_LABELS,
  type BlockType,
  type CalendarWorkspaceData,
  type NoteBlock,
  type StudyDocStatus,
  type StudyDocument,
} from '../../../../../core/types/vault';
import {
  STUDY_COVER_COLORS,
  countStudyDocWords,
  formatDateShortPt,
  getStudyDocExcerpt,
  serializeStudyDocToMarkdown,
  toIsoDate,
} from '../../../../../shared/utils/calendarLogic';
import { triggerFileDownload } from '../../../../../core/store/vaultDb';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { useContextMenu } from '../../../../../shared/ui/ContextMenu';
import { WordCraftEditor } from '../../../../literario/modes/documentos/wordcraft/WordCraftEditor';
import { useAiConfig } from '../../../../../core/hooks/useAiConfig';
import { AiOptionalBanner } from '../../../../../shared/components/AiOptionalBanner';
import { AccessibleTooltip } from '../../../../../shared/ui';
import { summarizeStudyDocumentWithAi } from '../studyAiHelpers';

interface StudyGalleryViewProps {
  data: CalendarWorkspaceData;
  activeDocId: string | null;
  onSelectDocId: (id: string | null) => void;
  onUpdateData: (updater: (prev: CalendarWorkspaceData) => CalendarWorkspaceData) => void;
  onOpenProfessor: (profId: string) => void;
  externalCreateTrigger?: number;
}

const APPEND_TOOLS: Array<{ type: BlockType; label: string; icon: typeof Type }> = [
  { type: 'paragraph', label: 'Parágrafo', icon: Type },
  { type: 'h2', label: 'Subtítulo', icon: Heading2 },
  { type: 'bullet', label: 'Lista', icon: List },
  { type: 'numbered', label: 'Lista numerada', icon: ListOrdered },
  { type: 'task', label: 'Tarefa', icon: CheckSquare },
  { type: 'callout', label: 'Destaque', icon: Sparkles },
  { type: 'quote', label: 'Citação', icon: Quote },
  { type: 'code', label: 'Fórmula / Código', icon: Code2 },
  { type: 'table', label: 'Tabela', icon: Table2 },
  { type: 'divider', label: 'Divisor', icon: Minus },
];

export function StudyGalleryView({
  data,
  activeDocId,
  onSelectDocId,
  onUpdateData,
  onOpenProfessor,
  externalCreateTrigger,
}: StudyGalleryViewProps) {
  const { openMenu } = useContextMenu();
  const { ready: aiReady } = useAiConfig();
  const [layout, setLayout] = useState<'gallery' | 'list'>('gallery');
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [profFilter, setProfFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | StudyDocStatus>('');
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [wordCraftMode, setWordCraftMode] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [aiSummarizing, setAiSummarizing] = useState(false);
  const [aiSummaryError, setAiSummaryError] = useState<{ message: string; hint?: string } | null>(null);
  const [showAiBanner, setShowAiBanner] = useState(false);
  const coverFileRef = useRef<HTMLInputElement>(null);
  const activeDocIdRef = useRef<string | null>(null);
  activeDocIdRef.current = activeDocId;

  useEffect(() => {
    setAiSummaryError(null);
    setShowAiBanner(false);
    setAiSummarizing(false);
  }, [activeDocId]);

  useEffect(() => {
    if (aiReady) setShowAiBanner(false);
  }, [aiReady]);

  const handleSummarizeStudyDoc = async (doc: StudyDocument) => {
    if (!aiReady) {
      setShowAiBanner(true);
      setAiSummaryError(null);
      return;
    }
    setShowAiBanner(false);
    setAiSummaryError(null);
    setAiSummarizing(true);
    const targetId = doc.id;
    try {
      const res = await summarizeStudyDocumentWithAi(doc);
      if (activeDocIdRef.current !== targetId) return;
      if (!res.ok || !res.summary) {
        setAiSummaryError({
          message: res.error || 'Não foi possível gerar o resumo do material.',
          hint: res.hint,
        });
        return;
      }
      updateDoc(targetId, { summary: res.summary });
    } finally {
      if (activeDocIdRef.current === targetId) {
        setAiSummarizing(false);
      }
    }
  };

  const profMap = useMemo(
    () => new Map(data.professors.map((p) => [p.id, p])),
    [data.professors]
  );

  const subjects = useMemo(() => {
    const s = new Set<string>();
    for (const d of data.studyDocs) if (d.subject.trim()) s.add(d.subject.trim());
    for (const t of data.timetable) if (t.subject.trim()) s.add(t.subject.trim());
    for (const p of data.professors) if (p.subject.trim()) s.add(p.subject.trim());
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [data.studyDocs, data.timetable, data.professors]);

  const createStudyDoc = (subject = '', professorId?: string) => {
    const now = new Date();
    const iso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
    const stamp = now.toISOString();
    const color =
      STUDY_COVER_COLORS[data.studyDocs.length % STUDY_COVER_COLORS.length].hex;
    const doc: StudyDocument = {
      id: generateId('sdoc'),
      title: 'Sem título',
      subject: subject || subjectFilter || '',
      professorId: professorId || profFilter || undefined,
      date: iso,
      summary: '',
      coverColor: color,
      tags: [],
      status: 'em_andamento',
      blocks: [
        { id: generateId('blk'), type: 'paragraph', content: '', indent: 0 },
      ],
      createdAt: stamp,
      updatedAt: stamp,
    };
    onUpdateData((prev) => ({ ...prev, studyDocs: [doc, ...prev.studyDocs] }));
    onSelectDocId(doc.id);
  };

  const lastTriggerRef = useRef(externalCreateTrigger || 0);
  useEffect(() => {
    if (externalCreateTrigger && externalCreateTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = externalCreateTrigger;
      createStudyDoc();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalCreateTrigger]);

  const updateDoc = (id: string, patch: Partial<StudyDocument>) => {
    onUpdateData((prev) => ({
      ...prev,
      studyDocs: prev.studyDocs.map((d) =>
        d.id === id ? { ...d, ...patch, updatedAt: new Date().toISOString() } : d
      ),
    }));
  };

  const duplicateDoc = (doc: StudyDocument) => {
    const stamp = new Date().toISOString();
    const copy: StudyDocument = {
      ...doc,
      id: generateId('sdoc'),
      title: `${doc.title} (cópia)`,
      pinned: false,
      blocks: doc.blocks.map((b) => ({
        ...b,
        id: generateId('blk'),
        tableData: b.tableData ? b.tableData.map((r) => [...r]) : undefined,
      })),
      createdAt: stamp,
      updatedAt: stamp,
    };
    onUpdateData((prev) => ({ ...prev, studyDocs: [copy, ...prev.studyDocs] }));
  };

  const deleteDoc = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      studyDocs: prev.studyDocs.filter((d) => d.id !== id),
    }));
    if (activeDocId === id) onSelectDocId(null);
  };

  const exportDocMd = (doc: StudyDocument) => {
    const profName = doc.professorId ? profMap.get(doc.professorId)?.name : undefined;
    const md = serializeStudyDocToMarkdown(doc, profName);
    const slug = (doc.title || 'estudo').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60);
    triggerFileDownload(`${slug}.md`, md, 'text/markdown;charset=utf-8');
  };

  const handleCoverUpload = (docId: string, file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateDoc(docId, { coverImage: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...data.studyDocs]
      .filter((d) => {
        if (subjectFilter && d.subject !== subjectFilter) return false;
        if (profFilter && d.professorId !== profFilter) return false;
        if (statusFilter && d.status !== statusFilter) return false;
        if (!q) return true;
        return (
          d.title.toLowerCase().includes(q) ||
          d.subject.toLowerCase().includes(q) ||
          d.summary.toLowerCase().includes(q) ||
          d.tags.some((t) => t.toLowerCase().includes(q)) ||
          d.blocks.some((b) => b.content.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [data.studyDocs, query, subjectFilter, profFilter, statusFilter]);

  const activeDoc = data.studyDocs.find((d) => d.id === activeDocId) || null;

  // Focused Study Document Editor
  if (activeDoc) {
    const words = countStudyDocWords(activeDoc);

    const patchActiveDoc = (transform: (doc: StudyDocument) => StudyDocument) => {
      const targetId = activeDoc.id;
      const nowIso = new Date().toISOString();
      onUpdateData((prev) => ({
        ...prev,
        studyDocs: prev.studyDocs.map((d) =>
          d.id === targetId ? { ...transform(d), updatedAt: nowIso } : d
        ),
      }));
    };

    const updateBlock = (bId: string, patch: Partial<NoteBlock>) => {
      patchActiveDoc((doc) => ({
        ...doc,
        blocks: doc.blocks.map((b) => (b.id === bId ? { ...b, ...patch } : b)),
      }));
    };

    const insertBlockAfter = (afterId: string | null, type: BlockType = 'paragraph') => {
      const created: NoteBlock = {
        id: generateId('blk'),
        type,
        content: '',
        indent: 0,
        checked: type === 'task' ? false : undefined,
        tableData:
          type === 'table'
            ? [
                ['Coluna 1', 'Coluna 2'],
                ['', ''],
              ]
            : undefined,
      };
      patchActiveDoc((doc) => {
        const next = [...doc.blocks];
        if (!afterId) {
          next.push(created);
        } else {
          const idx = next.findIndex((b) => b.id === afterId);
          next.splice(idx < 0 ? next.length : idx + 1, 0, created);
        }
        return { ...doc, blocks: next };
      });
    };

    const moveBlock = (bId: string, delta: -1 | 1) => {
      patchActiveDoc((doc) => {
        const idx = doc.blocks.findIndex((b) => b.id === bId);
        const target = idx + delta;
        if (idx < 0 || target < 0 || target >= doc.blocks.length) return doc;
        const next = [...doc.blocks];
        const [item] = next.splice(idx, 1);
        next.splice(target, 0, item);
        return { ...doc, blocks: next };
      });
    };

    const removeBlock = (bId: string) => {
      patchActiveDoc((doc) => {
        const next = doc.blocks.filter((b) => b.id !== bId);
        return {
          ...doc,
          blocks:
            next.length > 0
              ? next
              : [{ id: generateId('blk'), type: 'paragraph', content: '', indent: 0 }],
        };
      });
    };

    let numberedIdx = 0;

    return (
      <div className="h-full flex flex-col bg-transparent overflow-hidden">
        {/* Top bar */}
        <div className="shrink-0 px-3 sm:px-4 h-11 sm:h-12 border-b border-[var(--cg-border)] flex items-center justify-between gap-2 bg-[var(--cg-surface)]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                setCoverPickerOpen(false);
                onSelectDocId(null);
              }}
              title="Voltar para galeria"
              aria-label="Voltar para galeria"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.05] transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            {!wordCraftMode && (
              <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] truncate">
                {words} palavras
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 relative">
            <AccessibleTooltip content="Gerar resumo estruturado deste material com IA" side="bottom">
              <button
                type="button"
                disabled={aiSummarizing}
                onClick={() => void handleSummarizeStudyDoc(activeDoc)}
                aria-label="Gerar resumo com IA"
                className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[var(--cg-accent-soft)] border border-[var(--cg-accent)]/35 text-[var(--cg-accent-text)] text-xs font-medium hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
              >
                {aiSummarizing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {aiSummarizing ? 'Resumindo...' : 'Resumir com IA'}
                </span>
              </button>
            </AccessibleTooltip>

            <AccessibleTooltip
              content={wordCraftMode ? 'Voltar ao modo blocos' : 'Modo Editor de Página (página + .docx)'}
              side="bottom"
            >
              <button
                type="button"
                onClick={() => setWordCraftMode((v) => !v)}
                aria-label="Modo Editor de Página"
                aria-pressed={wordCraftMode}
                className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  wordCraftMode
                    ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.05]'
                }`}
              >
                <FileText className="w-4 h-4" />
              </button>
            </AccessibleTooltip>

            <button
              type="button"
              onClick={() => setCoverPickerOpen((v) => !v)}
              title="Cor da capa"
              aria-label="Cor da capa"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.05]"
            >
              <Palette className="w-4 h-4" />
            </button>

            {coverPickerOpen && (
              <div className="absolute right-24 top-full mt-1.5 z-30 p-2.5 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)] shadow-xl flex items-center gap-1.5">
                {STUDY_COVER_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => {
                      updateDoc(activeDoc.id, { coverColor: c.hex, coverImage: undefined });
                      setCoverPickerOpen(false);
                    }}
                    title={c.label}
                    aria-label={c.label}
                    style={{ backgroundColor: c.hex }}
                    className={`w-5 h-5 rounded-full transition-transform ${
                      activeDoc.coverColor === c.hex && !activeDoc.coverImage
                        ? 'scale-115 ring-2 ring-white'
                        : 'hover:scale-110'
                    }`}
                  />
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => coverFileRef.current?.click()}
              title="Enviar imagem de capa"
              aria-label="Enviar imagem de capa"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.05]"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
            <input
              ref={coverFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleCoverUpload(activeDoc.id, f);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => updateDoc(activeDoc.id, { pinned: !activeDoc.pinned })}
              title={activeDoc.pinned ? 'Desafixar' : 'Fixar'}
              aria-label={activeDoc.pinned ? 'Desafixar' : 'Fixar'}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-white/[0.05] ${
                activeDoc.pinned ? 'text-[var(--cg-accent-text)]' : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <Pin className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => exportDocMd(activeDoc)}
              title="Exportar Markdown (.md)"
              aria-label="Exportar Markdown"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.05]"
            >
              <FileDown className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => duplicateDoc(activeDoc)}
              title="Duplicar"
              aria-label="Duplicar documento"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.05]"
            >
              <Copy className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => deleteDoc(activeDoc.id)}
              title="Excluir"
              aria-label="Excluir documento"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] hover:bg-white/[0.05]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Document Body */}
        {wordCraftMode ? (
          <WordCraftEditor
            key={activeDoc.id}
            title={activeDoc.title}
            subtitle={[
              activeDoc.subject,
              activeDoc.professorId ? profMap.get(activeDoc.professorId)?.name : '',
              activeDoc.date,
            ]
              .filter(Boolean)
              .join(' · ')}
            blocks={activeDoc.blocks}
            onChangeTitle={(next) => updateDoc(activeDoc.id, { title: next })}
            onChangeBlocks={(next) => updateDoc(activeDoc.id, { blocks: next })}
            onExportMd={() => exportDocMd(activeDoc)}
          />
        ) : (
        <div className="flex-1 min-h-0 overflow-y-auto">
          {/* Subtle atmospheric cover banner */}
          <div
            className="h-32 w-full relative overflow-hidden"
            style={
              activeDoc.coverImage
                ? undefined
                : {
                    background: `linear-gradient(135deg, ${activeDoc.coverColor} 0%, var(--cg-bg) 100%)`,
                  }
            }
          >
            {activeDoc.coverImage && (
              <img
                src={activeDoc.coverImage}
                alt=""
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[var(--cg-bg)] to-transparent" />
            {activeDoc.coverImage && (
              <button
                type="button"
                onClick={() => updateDoc(activeDoc.id, { coverImage: undefined })}
                title="Remover imagem de capa"
                aria-label="Remover imagem de capa"
                className="absolute top-3 right-4 p-1.5 rounded-lg bg-black/55 text-white/80 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-w-3xl mx-auto px-6 pb-20 -mt-5 relative space-y-5">
            <div className="space-y-2">
              <input
                type="text"
                value={activeDoc.title}
                onChange={(e) => updateDoc(activeDoc.id, { title: e.target.value })}
                placeholder="Título"
                aria-label="Título do documento"
                className="w-full font-editorial text-3xl sm:text-4xl font-semibold bg-transparent text-[var(--cg-ink)] focus:outline-none tracking-tight"
              />
              <div className="flex items-start gap-2">
                <textarea
                  rows={
                    activeDoc.summary.includes('\n')
                      ? Math.min(8, activeDoc.summary.split('\n').length + 1)
                      : activeDoc.summary.length > 100
                        ? 3
                        : 1
                  }
                  value={activeDoc.summary}
                  onChange={(e) => updateDoc(activeDoc.id, { summary: e.target.value })}
                  placeholder="Resumo (digite ou gere com IA)"
                  aria-label="Resumo do material de estudo"
                  className="flex-1 bg-transparent text-sm text-[var(--cg-ink-muted)] placeholder:text-[var(--cg-ink-muted)]/45 focus:outline-none resize-none leading-relaxed"
                />
                <AccessibleTooltip content="Gerar ou atualizar resumo com IA" side="left">
                  <button
                    type="button"
                    disabled={aiSummarizing}
                    onClick={() => void handleSummarizeStudyDoc(activeDoc)}
                    aria-label="Gerar ou atualizar resumo com IA"
                    className="mt-0.5 w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--cg-accent-text)] hover:bg-[var(--cg-accent-soft)] disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
                  >
                    {aiSummarizing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                  </button>
                </AccessibleTooltip>
              </div>
              {showAiBanner && !aiReady && (
                <AiOptionalBanner
                  compact
                  message="Ative a IA opcional para resumir automaticamente os blocos deste material."
                />
              )}
              {aiSummaryError && (
                <div className="px-3 py-2 rounded-lg border border-rose-500/25 bg-rose-500/10 text-xs text-rose-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span>{aiSummaryError.message}</span>
                    {aiSummaryError.hint && (
                      <span className="text-rose-200/75 ml-1.5">({aiSummaryError.hint})</span>
                    )}
                  </div>
                  <AccessibleTooltip content="Fechar aviso" side="left">
                    <button
                      type="button"
                      onClick={() => setAiSummaryError(null)}
                      aria-label="Fechar aviso de erro"
                      className="p-0.5 rounded hover:bg-white/10 shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                </div>
              )}
            </div>

            {/* Clean inline metadata strip */}
            <div className="py-3 border-y border-[var(--cg-border)] grid sm:grid-cols-4 gap-2.5 text-xs">
              <div>
                <input
                  type="text"
                  list="study-subjects-list"
                  value={activeDoc.subject}
                  onChange={(e) => updateDoc(activeDoc.id, { subject: e.target.value })}
                  placeholder="Matéria"
                  aria-label="Matéria"
                  className="w-full bg-transparent text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/55 focus:outline-none"
                />
                <datalist id="study-subjects-list">
                  {subjects.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <select
                value={activeDoc.professorId || ''}
                onChange={(e) =>
                  updateDoc(activeDoc.id, { professorId: e.target.value || undefined })
                }
                aria-label="Professor"
                className="bg-transparent text-[var(--cg-ink)] focus:outline-none cursor-pointer"
              >
                <option value="" className="bg-[var(--cg-surface)]">
                  Professor —
                </option>
                {data.professors.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[var(--cg-surface)]">
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={activeDoc.date}
                onChange={(e) => updateDoc(activeDoc.id, { date: e.target.value })}
                aria-label="Data"
                className="bg-transparent font-mono text-[var(--cg-ink-muted)] focus:outline-none"
              />
              <select
                value={activeDoc.status}
                onChange={(e) =>
                  updateDoc(activeDoc.id, { status: e.target.value as StudyDocStatus })
                }
                aria-label="Status"
                className="bg-transparent text-[var(--cg-ink)] focus:outline-none cursor-pointer"
              >
                {(Object.keys(STUDY_STATUS_LABELS) as StudyDocStatus[]).map((st) => (
                  <option key={st} value={st} className="bg-[var(--cg-surface)]">
                    {STUDY_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>

              {/* Inline tag row */}
              <div className="sm:col-span-4 flex flex-wrap items-center gap-2 pt-1.5 border-t border-white/[0.04]">
                {activeDoc.tags.map((tg) => (
                  <span
                    key={tg}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--cg-accent-text)]"
                  >
                    #{tg}
                    <button
                      type="button"
                      onClick={() =>
                        updateDoc(activeDoc.id, {
                          tags: activeDoc.tags.filter((x) => x !== tg),
                        })
                      }
                      aria-label={`Remover tag ${tg}`}
                      className="opacity-60 hover:opacity-100"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && tagDraft.trim()) {
                      e.preventDefault();
                      const clean = tagDraft.trim().replace(/^#/, '');
                      if (!activeDoc.tags.includes(clean)) {
                        updateDoc(activeDoc.id, { tags: [...activeDoc.tags, clean] });
                      }
                      setTagDraft('');
                    }
                  }}
                  placeholder="+tag"
                  aria-label="Adicionar tag"
                  className="w-24 bg-transparent text-[11px] text-[var(--cg-ink-muted)] focus:outline-none"
                />
              </div>
            </div>

            {/* Structured Blocks */}
            <div className="space-y-2">
              {activeDoc.blocks.map((block, bIdx) => {
                if (block.type === 'numbered') numberedIdx += 1;
                else numberedIdx = 0;

                const indentPx = Math.min(4, Math.max(0, block.indent || 0)) * 20;

                return (
                  <div
                    key={block.id}
                    style={{ paddingLeft: `${indentPx}px` }}
                    className="group flex items-start gap-2 rounded-lg hover:bg-white/[0.015] px-1.5 py-0.5 -mx-1.5"
                  >
                    <div className="flex-1 min-w-0">
                      {block.type === 'divider' ? (
                        <hr className="my-3 border-[var(--cg-border)]" />
                      ) : block.type === 'table' && block.tableData ? (
                        <div className="my-2 overflow-x-auto rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)]">
                          <table className="w-full border-collapse text-xs">
                            <tbody>
                              {block.tableData.map((row, rIdx) => (
                                <tr
                                  key={rIdx}
                                  className="border-b border-white/[0.05] last:border-b-0"
                                >
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className={`border-r border-white/[0.05] last:border-r-0 ${
                                        rIdx === 0 ? 'bg-white/[0.03] font-semibold' : ''
                                      }`}
                                    >
                                      <input
                                        type="text"
                                        value={cell}
                                        onChange={(e) => {
                                          const next = block.tableData!.map((r) => [...r]);
                                          next[rIdx][cIdx] = e.target.value;
                                          updateBlock(block.id, { tableData: next });
                                        }}
                                        placeholder="…"
                                        className="w-full px-2.5 py-1.5 bg-transparent text-[var(--cg-ink)] focus:outline-none"
                                      />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div className="flex items-center gap-1 px-2 py-1 border-t border-white/[0.05] text-[10px]">
                            <button
                              type="button"
                              onClick={() => {
                                const cols = block.tableData![0]?.length || 2;
                                updateBlock(block.id, {
                                  tableData: [...block.tableData!, new Array(cols).fill('')],
                                });
                              }}
                              className="px-2 py-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                            >
                              + Linha
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, {
                                  tableData: block.tableData!.map((r, i) => [
                                    ...r,
                                    i === 0 ? `Coluna ${r.length + 1}` : '',
                                  ]),
                                })
                              }
                              className="px-2 py-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                            >
                              + Coluna
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`flex items-start gap-2 ${
                            block.type === 'callout'
                              ? 'p-3 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)] my-1'
                              : block.type === 'quote'
                              ? 'px-3.5 py-2 italic text-[var(--cg-ink-muted)] bg-white/[0.02] rounded-lg my-1'
                              : block.type === 'code'
                              ? 'p-3 rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] font-mono text-xs my-1'
                              : ''
                          }`}
                        >
                          {block.type === 'bullet' && (
                            <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--cg-ink-muted)] shrink-0" />
                          )}
                          {block.type === 'numbered' && (
                            <span className="mt-0.5 text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                              {numberedIdx}.
                            </span>
                          )}
                          {block.type === 'task' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, { checked: !block.checked })
                              }
                              aria-label="Alternar tarefa"
                              className={`mt-1 w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 ${
                                block.checked
                                  ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                                  : 'border-[var(--cg-border)]'
                              }`}
                            >
                              {block.checked && <Check className="w-2.5 h-2.5" />}
                            </button>
                          )}

                          <textarea
                            rows={block.type === 'code' ? 3 : Math.max(1, block.content.split('\n').length)}
                            value={block.content}
                            onChange={(e) =>
                              updateBlock(block.id, { content: e.target.value })
                            }
                            onKeyDown={(e) => {
                              if (
                                e.key === 'Enter' &&
                                !e.shiftKey &&
                                block.type !== 'code'
                              ) {
                                e.preventDefault();
                                const nextType: BlockType =
                                  block.type === 'bullet' ||
                                  block.type === 'numbered' ||
                                  block.type === 'task'
                                    ? block.type
                                    : 'paragraph';
                                insertBlockAfter(block.id, nextType);
                              } else if (
                                e.key === 'Tab' &&
                                (block.type === 'bullet' ||
                                  block.type === 'numbered' ||
                                  block.type === 'task')
                              ) {
                                e.preventDefault();
                                const nextIndent = Math.max(
                                  0,
                                  Math.min(4, (block.indent || 0) + (e.shiftKey ? -1 : 1))
                                );
                                updateBlock(block.id, { indent: nextIndent });
                              } else if (
                                e.key === 'Backspace' &&
                                block.content === '' &&
                                activeDoc.blocks.length > 1
                              ) {
                                e.preventDefault();
                                removeBlock(block.id);
                              }
                            }}
                            placeholder={
                              block.type === 'h1' || block.type === 'h2' || block.type === 'h3'
                                ? 'Subtítulo'
                                : block.type === 'code'
                                ? 'Código ou fórmula...'
                                : 'Escreva...'
                            }
                            className={`w-full bg-transparent focus:outline-none resize-none leading-relaxed ${
                              block.type === 'h1'
                                ? 'font-editorial text-2xl font-semibold text-[var(--cg-ink)] mt-3'
                                : block.type === 'h2'
                                ? 'font-editorial text-xl font-semibold text-[var(--cg-ink)] mt-3'
                                : block.type === 'h3'
                                ? 'font-editorial text-base font-semibold text-[var(--cg-ink)] mt-2'
                                : block.type === 'code'
                                ? 'font-mono text-xs text-[var(--cg-ink)]'
                                : block.type === 'task' && block.checked
                                ? 'text-sm line-through text-[var(--cg-ink-muted)]'
                                : 'text-sm text-[var(--cg-ink)]'
                            }`}
                          />
                        </div>
                      )}
                    </div>

                    <div className="opacity-100 md:opacity-0 md:group-hover:opacity-100 flex items-center gap-0.5 pt-1 shrink-0 transition-opacity">
                      <button
                        type="button"
                        onClick={() => moveBlock(block.id, -1)}
                        disabled={bIdx === 0}
                        title="Mover acima"
                        aria-label="Mover bloco acima"
                        className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-25"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBlock(block.id, 1)}
                        disabled={bIdx === activeDoc.blocks.length - 1}
                        title="Mover abaixo"
                        aria-label="Mover bloco abaixo"
                        className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] disabled:opacity-25"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBlock(block.id)}
                        title="Remover bloco"
                        aria-label="Remover bloco"
                        className="p-0.5 text-[var(--cg-ink-muted)] hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Icon-only quick-append bar */}
            <div className="pt-4 border-t border-white/[0.05] flex items-center gap-1 flex-wrap">
              {APPEND_TOOLS.map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.type}
                    type="button"
                    onClick={() => insertBlockAfter(null, tool.type)}
                    title={tool.label}
                    aria-label={tool.label}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface)] border border-transparent hover:border-[var(--cg-border)] transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        )}
      </div>
    );
  }

  // Study Documents Gallery / List View
  return (
    <div className="h-full overflow-y-auto bg-transparent">
      <div className="max-w-6xl mx-auto px-4 py-4 space-y-4">
        {/* Header & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h1 className="font-editorial text-2xl font-semibold text-[var(--cg-ink)] tracking-tight">
              Estudos
            </h1>
            <span className="font-mono text-xs tabular-nums text-[var(--cg-ink-muted)]">
              {filteredDocs.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--cg-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar..."
                aria-label="Buscar estudos"
                className="w-44 pl-8 pr-3 py-1.5 text-xs rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
            </div>

            {subjects.length > 0 && (
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filtrar por matéria"
                className="px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] focus:outline-none focus:border-[var(--cg-accent)]"
              >
                <option value="">Matérias</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            {data.professors.length > 0 && (
              <select
                value={profFilter}
                onChange={(e) => setProfFilter(e.target.value)}
                aria-label="Filtrar por professor"
                className="px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] focus:outline-none focus:border-[var(--cg-accent)]"
              >
                <option value="">Professores</option>
                {data.professors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | StudyDocStatus)}
              aria-label="Filtrar por status"
              className="px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] focus:outline-none focus:border-[var(--cg-accent)]"
            >
              <option value="">Status</option>
              {(Object.keys(STUDY_STATUS_LABELS) as StudyDocStatus[]).map((st) => (
                <option key={st} value={st}>
                  {STUDY_STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)]">
              <button
                type="button"
                onClick={() => setLayout('gallery')}
                title="Galeria"
                aria-label="Visualização em galeria"
                aria-pressed={layout === 'gallery'}
                className={`w-7 h-7 inline-flex items-center justify-center rounded-lg transition-colors ${
                  layout === 'gallery'
                    ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLayout('list')}
                title="Lista"
                aria-label="Visualização em lista"
                aria-pressed={layout === 'list'}
                className={`w-7 h-7 inline-flex items-center justify-center rounded-lg transition-colors ${
                  layout === 'list'
                    ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => createStudyDoc()}
              title="Novo documento de estudo"
              aria-label="Novo documento de estudo"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-white bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Empty / Gallery / List */}
        {filteredDocs.length === 0 ? (
          <div className="py-20 text-center text-sm text-[var(--cg-ink-muted)]">—</div>
        ) : layout === 'gallery' ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredDocs.map((doc) => {
              const prof = doc.professorId ? profMap.get(doc.professorId) : undefined;
              const excerpt = getStudyDocExcerpt(doc, 95);
              const words = countStudyDocWords(doc);

              return (
                <div
                  key={doc.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectDocId(doc.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onSelectDocId(doc.id);
                  }}
                  onContextMenu={(e) =>
                    openMenu(
                      e,
                      [
                        {
                          id: 'sd_open',
                          label: 'Abrir',
                          onSelect: () => onSelectDocId(doc.id),
                        },
                        {
                          id: 'sd_pin',
                          label: doc.pinned ? 'Desafixar' : 'Fixar',
                          icon: <Pin className="w-3.5 h-3.5" />,
                          onSelect: () => updateDoc(doc.id, { pinned: !doc.pinned }),
                        },
                        {
                          id: 'sd_dup',
                          label: 'Duplicar',
                          icon: <Copy className="w-3.5 h-3.5" />,
                          onSelect: () => duplicateDoc(doc),
                        },
                        {
                          id: 'sd_md',
                          label: 'Exportar Markdown (.md)',
                          icon: <FileDown className="w-3.5 h-3.5" />,
                          onSelect: () => exportDocMd(doc),
                        },
                        { type: 'divider', id: 'sd_d' },
                        {
                          id: 'sd_del',
                          label: 'Excluir',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          danger: true,
                          onSelect: () => deleteDoc(doc.id),
                        },
                      ],
                      doc.title
                    )
                  }
                  className="group rounded-2xl overflow-hidden bg-[var(--cg-surface)] border border-[var(--cg-border)] hover:border-[var(--cg-accent)]/60 transition-colors cursor-pointer flex flex-col"
                >
                  {/* Visual Cover */}
                  <div
                    className="h-28 w-full relative overflow-hidden shrink-0"
                    style={
                      doc.coverImage
                        ? undefined
                        : {
                            background: `linear-gradient(145deg, ${doc.coverColor} 0%, rgba(14,17,22,0.85) 100%)`,
                          }
                    }
                  >
                    {doc.coverImage && (
                      <img
                        src={doc.coverImage}
                        alt=""
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    )}
                    {doc.pinned && (
                      <Pin className="w-3.5 h-3.5 text-white/80 absolute top-2.5 right-2.5" />
                    )}
                    {doc.subject && (
                      <span className="absolute bottom-2.5 left-3.5 text-[11px] font-medium text-white/85 truncate max-w-[85%]">
                        {doc.subject}
                      </span>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <h2 className="font-editorial text-base font-semibold text-[var(--cg-ink)] leading-snug line-clamp-2">
                        {doc.title || 'Sem título'}
                      </h2>
                      {excerpt && (
                        <p className="text-xs text-[var(--cg-ink-muted)] line-clamp-2 leading-relaxed">
                          {excerpt}
                        </p>
                      )}
                    </div>

                    <div className="text-[11px] text-[var(--cg-ink-muted)]/85 truncate flex items-center gap-1">
                      <span className="font-mono tabular-nums">
                        {formatDateShortPt(doc.date)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{STUDY_STATUS_LABELS[doc.status]}</span>
                      {prof && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenProfessor(prof.id);
                            }}
                            className="hover:text-[var(--cg-accent-text)] truncate"
                          >
                            {prof.name}
                          </button>
                        </>
                      )}
                      {words > 0 && !prof && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{words}p</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] divide-y divide-white/[0.05]">
            {filteredDocs.map((doc) => {
              const prof = doc.professorId ? profMap.get(doc.professorId) : undefined;
              const words = countStudyDocWords(doc);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onSelectDocId(doc.id)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.025] transition-colors"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: doc.coverColor }}
                  />
                  <span className="text-sm font-medium text-[var(--cg-ink)] truncate flex-1">
                    {doc.title || 'Sem título'}
                  </span>
                  <span className="text-xs text-[var(--cg-ink-muted)] hidden sm:inline truncate max-w-[160px]">
                    {doc.subject || '—'}
                  </span>
                  {prof && (
                    <span className="text-xs text-[var(--cg-ink-muted)] hidden md:inline truncate max-w-[140px]">
                      {prof.name}
                    </span>
                  )}
                  <span className="text-xs text-[var(--cg-ink-muted)] hidden lg:inline">
                    {STUDY_STATUS_LABELS[doc.status]}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                    {formatDateShortPt(doc.date)} · {words}p
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
